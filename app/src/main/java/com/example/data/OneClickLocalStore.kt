package com.example.data

import android.content.Context
import android.content.SharedPreferences
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

class OneClickLocalStore(context: Context) {
    private val appContext = context.applicationContext
    private val prefs: SharedPreferences =
        appContext.getSharedPreferences("oneclick_portal_store", Context.MODE_PRIVATE)

    private val _requests = MutableStateFlow(loadRequests())
    val requests: StateFlow<List<NewConnectionRequest>> = _requests.asStateFlow()

    private val _payments = MutableStateFlow(loadPayments())
    val payments: StateFlow<List<UtrPaymentSubmission>> = _payments.asStateFlow()

    private val _tickets = MutableStateFlow(loadTickets())
    val tickets: StateFlow<List<SupportTicket>> = _tickets.asStateFlow()

    private val _alerts = MutableStateFlow(loadAlerts())
    val alerts: StateFlow<List<PushAlert>> = _alerts.asStateFlow()

    fun addBooking(
        fullName: String,
        mobileNumber: String,
        email: String,
        fullAddress: String,
        pinCode: String,
        selectedPlanName: String,
        gpsLocation: String = "",
        mapsUrl: String = "",
        latitude: Double? = null,
        longitude: Double? = null,
        kycDocs: KycDocuments = KycDocuments()
    ): NewConnectionRequest {
        val isRenewal = selectedPlanName.contains("Renew", ignoreCase = true)
        val trId = if (isRenewal) "RENEW/${(100000..999999).random()}" else "NEWBOOK300/${(100000..999999).random()}"
        val docId = trId.replace("/", "_")
        val req = NewConnectionRequest(
            id = docId,
            trackingId = trId,
            fullName = fullName.trim(),
            mobileNumber = mobileNumber.trim(),
            email = email.trim(),
            fullAddress = fullAddress.trim(),
            pinCode = pinCode.trim().ifBlank { OneClickCatalog.DEFAULT_PIN_CODE },
            bookingUtr = "",
            selectedPlanName = selectedPlanName.trim(),
            bookingType = if (isRenewal) "renewal" else "new_connection",
            status = "Order Received",
            gpsLocation = gpsLocation,
            mapsUrl = mapsUrl,
            latitude = latitude,
            longitude = longitude,
            kycDocs = kycDocs,
            createdAtMillis = System.currentTimeMillis()
        )
        val updated = listOf(req) + _requests.value
        _requests.value = updated
        saveRequests(updated)
        return req
    }

    fun attachBookingUtr(requestId: String, utrNumber: String) {
        val cleanUtr = utrNumber.trim()
        val updatedRequests = _requests.value.map { req ->
            if (req.id == requestId) req.copy(bookingUtr = cleanUtr) else req
        }
        _requests.value = updatedRequests
        saveRequests(updatedRequests)

        val matched = updatedRequests.firstOrNull { it.id == requestId }
        addPayment(
            customerName = matched?.fullName ?: "New Subscriber",
            mobileNumber = matched?.mobileNumber.orEmpty(),
            customerEmail = matched?.email.orEmpty(),
            planName = "₹300 Booking • ${matched?.selectedPlanName ?: "Fiber Connection"}",
            amount = OneClickCatalog.BOOKING_FEE_AMOUNT,
            utrNumber = cleanUtr
        )
    }

    fun addPayment(
        customerName: String,
        mobileNumber: String,
        customerEmail: String,
        planName: String,
        amount: Double,
        utrNumber: String
    ): UtrPaymentSubmission {
        val pay = UtrPaymentSubmission(
            id = "pay_${UUID.randomUUID().toString().take(8)}",
            customerName = customerName.trim().ifBlank { "Customer" },
            mobileNumber = mobileNumber.trim(),
            customerEmail = customerEmail.trim(),
            planName = planName.trim(),
            amount = amount,
            utrNumber = utrNumber.trim(),
            upiIdUsed = OneClickCatalog.OFFICIAL_UPI_ID,
            status = PaymentStatus.PENDING.name,
            createdAtMillis = System.currentTimeMillis()
        )
        val updated = listOf(pay) + _payments.value
        _payments.value = updated
        savePayments(updated)
        return pay
    }

    fun addTicket(
        customerName: String,
        mobileNumber: String,
        issueType: String,
        description: String
    ): SupportTicket {
        val tkt = SupportTicket(
            id = "tkt_${UUID.randomUUID().toString().take(8)}",
            customerName = customerName.trim().ifBlank { "Subscriber" },
            mobileNumber = mobileNumber.trim(),
            issueType = issueType.trim(),
            description = description.trim(),
            status = TicketStatus.OPEN.name,
            createdAtMillis = System.currentTimeMillis()
        )
        val updated = listOf(tkt) + _tickets.value
        _tickets.value = updated
        saveTickets(updated)
        return tkt
    }

    fun updateConnectionStatus(id: String, status: ConnectionStatus) {
        val updated = _requests.value.map { if (it.id == id) it.copy(status = status.name) else it }
        _requests.value = updated
        saveRequests(updated)
    }

    fun updatePaymentStatus(id: String, status: PaymentStatus) {
        val updated = _payments.value.map { if (it.id == id) it.copy(status = status.name) else it }
        _payments.value = updated
        savePayments(updated)
    }

    fun updateTicketStatus(id: String, status: TicketStatus) {
        val updated = _tickets.value.map { if (it.id == id) it.copy(status = status.name) else it }
        _tickets.value = updated
        saveTickets(updated)
    }

    fun addAlert(title: String, body: String) {
        addAlert(
            PushAlert(
                id = "alert_${System.currentTimeMillis()}",
                title = title.trim(),
                body = body.trim(),
                category = "Operator Alert",
                timestampLabel = "Just now"
            )
        )
    }

    fun addAlert(alert: PushAlert) {
        val updated = listOf(alert) + _alerts.value.filterNot { it.id == alert.id }
        _alerts.value = updated
        saveAlerts(updated)
    }

    fun markNoticesSeen(ids: Collection<String>) {
        com.example.fcm.OneClickFirebaseMessagingService.markNoticesSeen(appContext, ids)
    }

    fun handleIncomingAlerts(alerts: List<PushAlert>) {
        if (alerts.isEmpty()) return
        if (com.example.OneClickApplication.isInForeground) {
            markNoticesSeen(alerts.map { it.id })
            return
        }
        val initialized = com.example.fcm.OneClickFirebaseMessagingService.isNoticeTrackerInitialized(appContext)
        val seenIds = com.example.fcm.OneClickFirebaseMessagingService.getSeenNoticeIds(appContext)
        if (!initialized) {
            markNoticesSeen(alerts.map { it.id })
            return
        }
        val unseen = alerts.filter { it.isLiveForCustomers && it.id !in seenIds }
        unseen.take(3).forEach { alert ->
            com.example.fcm.OneClickFirebaseMessagingService.showLockScreenNoticeNotification(
                context = appContext,
                noticeId = alert.id,
                title = alert.title,
                body = alert.body,
                isEmergency = alert.isEmergency
            )
        }
        if (unseen.size > 3) {
            markNoticesSeen(unseen.drop(3).map { it.id })
        }
    }

    private fun loadRequests(): List<NewConnectionRequest> {
        val raw = prefs.getString("requests_json", null) ?: return emptyList()
        return try {
            val arr = JSONArray(raw)
            List(arr.length()) { idx ->
                val o = arr.getJSONObject(idx)
                val kycObj = o.optJSONObject("kycDocs")
                val docType = o.optString("kycDocType", kycObj?.optString("docType", "Aadhaar Card"))
                val front = o.optString("kycFrontPhoto", kycObj?.optString("frontPhoto", ""))
                val back = o.optString("kycBackPhoto", kycObj?.optString("backPhoto", ""))
                val rawId = o.optString("id")
                val rawTrackingId = o.optString("trackingId", o.optString("tracking_id", ""))
                    .ifBlank {
                        if (rawId.startsWith("NEWBOOK300_") || rawId.startsWith("RENEW_")) {
                            rawId.replace("_", "/")
                        } else {
                            ""
                        }
                    }
                NewConnectionRequest(
                    id = rawId,
                    trackingId = rawTrackingId,
                    fullName = o.optString("fullName", o.optString("customer_name")),
                    mobileNumber = o.optString("mobileNumber", o.optString("mobile")),
                    email = o.optString("email"),
                    fullAddress = o.optString("fullAddress", o.optString("address")),
                    pinCode = o.optString("pinCode", o.optString("pincode", "421306")),
                    bookingUtr = o.optString("bookingUtr", o.optString("utr")),
                    selectedPlanName = o.optString("selectedPlanName", o.optString("plan_name")),
                    duration = o.optString("duration", "30 Days"),
                    amount = o.optDouble("amount", OneClickCatalog.BOOKING_FEE_AMOUNT),
                    upiId = o.optString("upiId", OneClickCatalog.OFFICIAL_UPI_ID),
                    bookingType = o.optString("bookingType", o.optString("booking_type", "new_connection")),
                    status = o.optString("status", "Order Received"),
                    gpsLocation = o.optString("gpsLocation", o.optString("gps_location")),
                    mapsUrl = o.optString("mapsUrl", o.optString("maps_url")),
                    kycDocs = KycDocuments(
                        docType = docType,
                        frontPhoto = front,
                        backPhoto = back,
                        aadhaar = kycObj?.optString("aadhaar").orEmpty(),
                        pan = kycObj?.optString("pan").orEmpty(),
                        lightBill = kycObj?.optString("lightBill").orEmpty(),
                        voterId = kycObj?.optString("voterId").orEmpty()
                    ),
                    createdAtMillis = o.optLong("createdAtMillis", System.currentTimeMillis())
                )
            }
        } catch (_: Exception) {
            emptyList()
        }
    }

    private fun saveRequests(list: List<NewConnectionRequest>) {
        val arr = JSONArray()
        list.take(25).forEach { r ->
            arr.put(
                JSONObject().apply {
                    put("id", r.id)
                    put("trackingId", r.trackingId)
                    put("tracking_id", r.trackingId)
                    put("fullName", r.fullName)
                    put("customer_name", r.fullName)
                    put("mobileNumber", r.mobileNumber)
                    put("mobile", r.mobileNumber)
                    put("email", r.email)
                    put("fullAddress", r.fullAddress)
                    put("address", r.fullAddress)
                    put("pinCode", r.pinCode)
                    put("pincode", r.pinCode)
                    put("bookingUtr", r.bookingUtr)
                    put("utr", r.bookingUtr)
                    put("selectedPlanName", r.selectedPlanName)
                    put("plan_name", r.selectedPlanName)
                    put("duration", r.duration)
                    put("amount", r.amount)
                    put("upiId", r.upiId)
                    put("bookingType", r.bookingType)
                    put("booking_type", r.bookingType)
                    put("status", r.status)
                    put("gpsLocation", r.gpsLocation)
                    put("gps_location", r.gpsLocation)
                    put("mapsUrl", r.mapsUrl)
                    put("maps_url", r.mapsUrl)
                    put("kycDocType", r.kycDocs.docType)
                    put("kycFrontPhoto", r.kycDocs.resolvedFront)
                    put("kycBackPhoto", r.kycDocs.resolvedBack)
                    put(
                        "kycDocs",
                        JSONObject().apply {
                            put("docType", r.kycDocs.docType)
                            put("frontPhoto", r.kycDocs.resolvedFront)
                            put("backPhoto", r.kycDocs.resolvedBack)
                            put("aadhaar", r.kycDocs.aadhaar)
                            put("pan", r.kycDocs.pan)
                            put("lightBill", r.kycDocs.lightBill)
                            put("voterId", r.kycDocs.voterId)
                        }
                    )
                    put("createdAtMillis", r.createdAtMillis)
                }
            )
        }
        prefs.edit().putString("requests_json", arr.toString()).apply()
    }

    private fun loadPayments(): List<UtrPaymentSubmission> {
        val raw = prefs.getString("payments_json", null) ?: return emptyList()
        return try {
            val arr = JSONArray(raw)
            List(arr.length()) { idx ->
                val o = arr.getJSONObject(idx)
                UtrPaymentSubmission(
                    id = o.optString("id"),
                    customerName = o.optString("customerName"),
                    mobileNumber = o.optString("mobileNumber"),
                    customerEmail = o.optString("customerEmail"),
                    planName = o.optString("planName"),
                    amount = o.optDouble("amount", 500.0),
                    utrNumber = o.optString("utrNumber"),
                    upiIdUsed = o.optString("upiIdUsed", OneClickCatalog.OFFICIAL_UPI_ID),
                    status = o.optString("status", PaymentStatus.PENDING.name),
                    createdAtMillis = o.optLong("createdAtMillis", System.currentTimeMillis())
                )
            }
        } catch (_: Exception) {
            emptyList()
        }
    }

    private fun savePayments(list: List<UtrPaymentSubmission>) {
        val arr = JSONArray()
        list.forEach { p ->
            arr.put(
                JSONObject().apply {
                    put("id", p.id)
                    put("customerName", p.customerName)
                    put("mobileNumber", p.mobileNumber)
                    put("customerEmail", p.customerEmail)
                    put("planName", p.planName)
                    put("amount", p.amount)
                    put("utrNumber", p.utrNumber)
                    put("upiIdUsed", p.upiIdUsed)
                    put("status", p.status)
                    put("createdAtMillis", p.createdAtMillis)
                }
            )
        }
        prefs.edit().putString("payments_json", arr.toString()).apply()
    }

    private fun loadTickets(): List<SupportTicket> {
        val raw = prefs.getString("tickets_json", null) ?: return emptyList()
        return try {
            val arr = JSONArray(raw)
            List(arr.length()) { idx ->
                val o = arr.getJSONObject(idx)
                SupportTicket(
                    id = o.optString("id"),
                    customerName = o.optString("customerName"),
                    mobileNumber = o.optString("mobileNumber"),
                    issueType = o.optString("issueType"),
                    description = o.optString("description"),
                    status = o.optString("status", TicketStatus.OPEN.name),
                    createdAtMillis = o.optLong("createdAtMillis", System.currentTimeMillis())
                )
            }
        } catch (_: Exception) {
            emptyList()
        }
    }

    private fun saveTickets(list: List<SupportTicket>) {
        val arr = JSONArray()
        list.forEach { t ->
            arr.put(
                JSONObject().apply {
                    put("id", t.id)
                    put("customerName", t.customerName)
                    put("mobileNumber", t.mobileNumber)
                    put("issueType", t.issueType)
                    put("description", t.description)
                    put("status", t.status)
                    put("createdAtMillis", t.createdAtMillis)
                }
            )
        }
        prefs.edit().putString("tickets_json", arr.toString()).apply()
    }

    private fun loadAlerts(): List<PushAlert> {
        val raw = prefs.getString("alerts_json", null) ?: return OneClickCatalog.defaultAlerts
        return try {
            val arr = JSONArray(raw)
            if (arr.length() == 0) return OneClickCatalog.defaultAlerts
            List(arr.length()) { idx ->
                val o = arr.getJSONObject(idx)
                PushAlert(
                    id = o.optString("id"),
                    title = o.optString("title"),
                    body = o.optString("body"),
                    titleHi = o.optString("titleHi"),
                    bodyHi = o.optString("bodyHi"),
                    titleMr = o.optString("titleMr"),
                    bodyMr = o.optString("bodyMr"),
                    category = o.optString("category", "Notice"),
                    timestampLabel = o.optString("timestampLabel", "Now"),
                    createdAtMillis = o.optLong("createdAtMillis", System.currentTimeMillis()),
                    noticeType = o.optString("noticeType", "Service Down"),
                    issueCategory = o.optString("issueCategory", o.optString("category", "Notice")),
                    priority = o.optString("priority", "Normal"),
                    status = o.optString("status", "active"),
                    isActive = o.optBoolean("isActive", true),
                    targetAudienceType = o.optString("targetAudienceType", "all"),
                    targetAreas = o.optJSONArray("targetAreas")?.let { a ->
                        List(a.length()) { i -> a.optString(i) }.filter { it.isNotBlank() }
                    } ?: emptyList(),
                    targetCustomerIds = o.optJSONArray("targetCustomerIds")?.let { a ->
                        List(a.length()) { i -> a.optString(i) }.filter { it.isNotBlank() }
                    } ?: emptyList(),
                    startTimeMillis = o.optLong("startTimeMillis", 0L),
                    estRestorationMillis = o.optLong("estRestorationMillis", 0L),
                    endTimeMillis = o.optLong("endTimeMillis", 0L),
                    pushSent = o.optBoolean("pushSent", false)
                )
            }
        } catch (_: Exception) {
            OneClickCatalog.defaultAlerts
        }
    }

    private fun saveAlerts(list: List<PushAlert>) {
        val arr = JSONArray()
        list.forEach { a ->
            arr.put(
                JSONObject().apply {
                    put("id", a.id)
                    put("title", a.title)
                    put("body", a.body)
                    put("titleHi", a.titleHi)
                    put("bodyHi", a.bodyHi)
                    put("titleMr", a.titleMr)
                    put("bodyMr", a.bodyMr)
                    put("category", a.category)
                    put("timestampLabel", a.timestampLabel)
                    put("createdAtMillis", a.createdAtMillis)
                    put("noticeType", a.noticeType)
                    put("issueCategory", a.issueCategory)
                    put("priority", a.priority)
                    put("status", a.status)
                    put("isActive", a.isActive)
                    put("targetAudienceType", a.targetAudienceType)
                    put("targetAreas", JSONArray(a.targetAreas))
                    put("targetCustomerIds", JSONArray(a.targetCustomerIds))
                    put("startTimeMillis", a.startTimeMillis)
                    put("estRestorationMillis", a.estRestorationMillis)
                    put("endTimeMillis", a.endTimeMillis)
                    put("pushSent", a.pushSent)
                }
            )
        }
        prefs.edit().putString("alerts_json", arr.toString()).apply()
    }

    fun getAcknowledgedEmergencyIds(): Set<String> {
        return prefs.getStringSet("acknowledged_emergency_alert_ids", emptySet())?.toSet() ?: emptySet()
    }

    fun acknowledgeEmergencyId(id: String) {
        if (id.isBlank()) return
        val next = getAcknowledgedEmergencyIds().toMutableSet().apply { add(id) }
        prefs.edit().putStringSet("acknowledged_emergency_alert_ids", next).apply()
    }

    fun getAdminPassword(defaultPassword: String = "9619"): String {
        return prefs.getString("noc_admin_password", null)?.takeIf { it.isNotBlank() } ?: defaultPassword
    }

    fun setAdminPassword(newPassword: String) {
        val clean = newPassword.trim()
        if (clean.isNotBlank()) {
            prefs.edit().putString("noc_admin_password", clean).apply()
        }
    }

    fun saveCustomerSession(customerIdOrMobile: String) {
        prefs.edit().putString("oneclick_customer_session", customerIdOrMobile.trim()).apply()
    }

    fun getCustomerSession(): String? {
        return prefs.getString("oneclick_customer_session", null)?.takeIf { it.isNotBlank() }
    }

    fun clearCustomerSession() {
        prefs.edit().remove("oneclick_customer_session").apply()
    }

    fun saveOperatorSession(username: String) {
        prefs.edit().putString("oneclick_operator_session", username.trim()).apply()
    }

    fun getOperatorSession(): String? {
        return prefs.getString("oneclick_operator_session", null)?.takeIf { it.isNotBlank() }
    }

    fun clearOperatorSession() {
        prefs.edit().remove("oneclick_operator_session").apply()
    }

    fun saveCachedLatestVersion(versionInt: Int, label: String, apkUrl: String) {
        prefs.edit()
            .putInt("cached_latest_version", versionInt)
            .putString("cached_latest_label", label.trim())
            .putString("cached_apk_url", apkUrl.trim())
            .apply()
    }

    fun getCachedLatestVersion(): Int {
        return prefs.getInt("cached_latest_version", 0)
    }

    fun getCachedLatestVersionLabel(): String {
        return prefs.getString("cached_latest_label", "").orEmpty()
    }

    fun getCachedApkUrl(): String {
        return prefs.getString("cached_apk_url", "").orEmpty()
    }
}
