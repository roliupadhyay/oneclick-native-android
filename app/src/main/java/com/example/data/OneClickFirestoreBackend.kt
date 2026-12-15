package com.example.data

import android.content.Context
import android.os.Build
import android.util.Log
import com.example.R
import com.google.firebase.FirebaseApp
import com.google.firebase.Timestamp
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.Filter
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.SetOptions
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.tasks.await
import java.security.MessageDigest
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class OneClickFirestoreBackend(context: Context) {

    private val appContext = context.applicationContext

    private val db: FirebaseFirestore? by lazy {
        try {
            val app = FirebaseApp.getInstance()
            val projectId = app.options.projectId.orEmpty()
            val databaseId = if (projectId.equals("oneclick-internet", ignoreCase = true)) {
                "(default)"
            } else {
                appContext.getString(R.string.firestore_database_id).ifBlank { "(default)" }
            }
            FirebaseFirestore.getInstance(databaseId)
        } catch (e: Exception) {
            Log.w(TAG, "Firestore unavailable, operating in offline fallback mode", e)
            null
        }
    }

    fun observePlans(): Flow<List<FiberPlanPackage>> = callbackFlow {
        val firestore = db
        if (firestore == null) {
            trySend(OneClickCatalog.fiberPackages)
            close()
            return@callbackFlow
        }

        val registration = firestore.collection(COLLECTION_PLANS)
            .addSnapshotListener { snapshot, error ->
                if (error != null || snapshot == null || snapshot.isEmpty) {
                    if (error != null) {
                        Log.w(TAG, "Plans listener error, keeping built-in rate catalog", error)
                    }
                    trySend(OneClickCatalog.fiberPackages)
                    return@addSnapshotListener
                }

                val merged = mergePlansWithDefaults(snapshot.documents)
                trySend(merged)
            }

        awaitClose { registration.remove() }
    }

    fun observeBookings(): Flow<List<NewConnectionRequest>> = callbackFlow {
        val firestore = db
        if (firestore == null) {
            trySend(emptyList())
            close()
            return@callbackFlow
        }

        val registration = firestore.collection(COLLECTION_BOOKINGS)
            .addSnapshotListener { snapshot, error ->
                if (error != null || snapshot == null) {
                    if (error != null) Log.w(TAG, "Bookings listener error", error)
                    return@addSnapshotListener
                }
                val parsed = snapshot.documents
                    .mapNotNull { parseBookingDoc(it) }
                    .sortedByDescending { it.createdAtMillis }
                trySend(parsed)
            }

        awaitClose { registration.remove() }
    }

    fun observeBookingsByMobile(mobile: String): Flow<List<NewConnectionRequest>> = callbackFlow {
        val clean = mobile.filter(Char::isDigit)
        val firestore = db
        if (firestore == null || clean.length < 10) {
            trySend(emptyList())
            close()
            return@callbackFlow
        }

        val registration = firestore.collection(COLLECTION_BOOKINGS)
            .where(
                Filter.or(
                    Filter.equalTo("mobileNumber", clean),
                    Filter.equalTo("mobile", clean),
                    Filter.equalTo("phone", clean)
                )
            )
            .addSnapshotListener { snapshot, error ->
                if (error != null || snapshot == null) {
                    if (error != null) Log.w(TAG, "Track bookings query error", error)
                    return@addSnapshotListener
                }
                val parsed = snapshot.documents
                    .mapNotNull { parseBookingDoc(it) }
                    .sortedByDescending { it.createdAtMillis }
                trySend(parsed)
            }

        awaitClose { registration.remove() }
    }

    fun observeNotices(): Flow<List<PushAlert>> = callbackFlow {
        val firestore = db
        if (firestore == null) {
            trySend(OneClickCatalog.defaultAlerts)
            close()
            return@callbackFlow
        }

        val registration = firestore.collection(COLLECTION_NOTICES)
            .addSnapshotListener { snapshot, error ->
                if (error != null || snapshot == null || snapshot.isEmpty) {
                    if (error != null) Log.w(TAG, "Notices listener error, keeping defaults", error)
                    trySend(OneClickCatalog.defaultAlerts)
                    return@addSnapshotListener
                }
                val parsed = snapshot.documents
                    .mapNotNull { parseNoticeDoc(it) }
                    .sortedByDescending { it.createdAtMillis }
                trySend(if (parsed.isEmpty()) OneClickCatalog.defaultAlerts else parsed)
            }

        awaitClose { registration.remove() }
    }

    fun observeTickets(): Flow<List<SupportTicket>> = callbackFlow {
        val firestore = db
        if (firestore == null) {
            trySend(emptyList())
            close()
            return@callbackFlow
        }

        val registration = firestore.collection(COLLECTION_TICKETS)
            .addSnapshotListener { snapshot, error ->
                if (error != null || snapshot == null) {
                    if (error != null) Log.w(TAG, "Tickets listener error", error)
                    return@addSnapshotListener
                }
                val parsed = snapshot.documents
                    .mapNotNull { doc ->
                        try {
                            SupportTicket(
                                id = doc.id,
                                customerName = doc.getString("customerName") ?: doc.getString("name").orEmpty(),
                                mobileNumber = doc.getString("mobileNumber") ?: doc.getString("mobile").orEmpty(),
                                issueType = doc.getString("issueType") ?: "Support",
                                description = doc.getString("description").orEmpty(),
                                status = doc.getString("status") ?: TicketStatus.OPEN.name,
                                createdAtMillis = extractMillis(doc)
                            )
                        } catch (_: Exception) {
                            null
                        }
                    }
                    .sortedByDescending { it.createdAtMillis }
                trySend(parsed)
            }

        awaitClose { registration.remove() }
    }

    suspend fun saveBooking(request: NewConnectionRequest): Result<String> {
        val firestore = db ?: return Result.failure(IllegalStateException("Firestore unavailable"))
        return try {
            val docRef = if (request.id.isNotBlank()) {
                firestore.collection(COLLECTION_BOOKINGS).document(request.id)
            } else {
                firestore.collection(COLLECTION_BOOKINGS).document()
            }
            val payload = hashMapOf<String, Any>(
                "id" to docRef.id,
                "plan" to request.selectedPlanName,
                "selectedPlanName" to request.selectedPlanName,
                "duration" to request.duration,
                "amount" to request.amount,
                "fullName" to request.fullName,
                "name" to request.fullName,
                "mobileNumber" to request.mobileNumber,
                "mobile" to request.mobileNumber,
                "email" to request.email,
                "fullAddress" to request.fullAddress,
                "address" to request.fullAddress,
                "pinCode" to request.pinCode,
                "upiId" to request.upiId.ifBlank { OneClickCatalog.OFFICIAL_UPI_ID },
                "utrNumber" to request.bookingUtr,
                "bookingUtr" to request.bookingUtr,
                "bookingType" to request.bookingType,
                "status" to "Pending",
                "createdAtMillis" to request.createdAtMillis,
                "timestamp" to FieldValue.serverTimestamp(),
                "source" to "android_app"
            )
            docRef.set(payload, SetOptions.merge()).await()
            Result.success(docRef.id)
        } catch (e: Exception) {
            Log.w(TAG, "Failed saving booking to Firestore", e)
            Result.failure(e)
        }
    }

    suspend fun attachBookingUtr(bookingId: String, utrNumber: String): Result<Unit> {
        val firestore = db ?: return Result.failure(IllegalStateException("Firestore unavailable"))
        return try {
            val update = mapOf(
                "utrNumber" to utrNumber.trim(),
                "bookingUtr" to utrNumber.trim(),
                "upiId" to OneClickCatalog.OFFICIAL_UPI_ID,
                "updatedAt" to FieldValue.serverTimestamp()
            )
            firestore.collection(COLLECTION_BOOKINGS).document(bookingId)
                .set(update, SetOptions.merge())
                .await()
            Result.success(Unit)
        } catch (e: Exception) {
            Log.w(TAG, "Failed attaching UTR to Firestore booking $bookingId", e)
            Result.failure(e)
        }
    }

    suspend fun updateBookingStatus(bookingId: String, status: ConnectionStatus): Result<Unit> {
        val firestore = db ?: return Result.failure(IllegalStateException("Firestore unavailable"))
        return try {
            val statusStr = when (status) {
                ConnectionStatus.PENDING -> "Pending"
                ConnectionStatus.APPROVED -> "Approved"
                ConnectionStatus.REJECTED -> "Rejected"
            }
            firestore.collection(COLLECTION_BOOKINGS).document(bookingId)
                .set(
                    mapOf(
                        "status" to statusStr,
                        "updatedAt" to FieldValue.serverTimestamp()
                    ),
                    SetOptions.merge()
                )
                .await()
            Result.success(Unit)
        } catch (e: Exception) {
            Log.w(TAG, "Failed updating booking status in Firestore", e)
            Result.failure(e)
        }
    }

    suspend fun upsertPlanRates(pkg: FiberPlanPackage): Result<Unit> {
        val firestore = db ?: return Result.failure(IllegalStateException("Firestore unavailable"))
        return try {
            val m1 = pkg.rates.firstOrNull { it.days == 30 }?.totalPrice ?: 500
            val m6 = pkg.rates.firstOrNull { it.days == 180 }?.totalPrice ?: 2200
            val m12 = pkg.rates.firstOrNull { it.days == 365 }?.totalPrice ?: 4100
            val m24 = pkg.rates.firstOrNull { it.days == 730 }?.totalPrice ?: 7600
            val ratesPayload = pkg.rates.map { r ->
                mapOf(
                    "shortCycleLabel" to r.shortCycleLabel,
                    "days" to r.days,
                    "cycleLabel" to r.cycleLabel,
                    "totalPrice" to r.totalPrice,
                    "perMonthNote" to r.perMonthNote,
                    "saveTag" to (r.saveTag ?: "")
                )
            }
            val payload = mapOf(
                "id" to pkg.id,
                "speedMbps" to pkg.speedMbps,
                "title" to pkg.title,
                "tagline" to pkg.tagline,
                "accentHex" to pkg.accentHex,
                "popular" to pkg.popular,
                "price1M" to m1,
                "price6M" to m6,
                "price12M" to m12,
                "price24M" to m24,
                "rates" to ratesPayload,
                "updatedAt" to FieldValue.serverTimestamp()
            )
            firestore.collection(COLLECTION_PLANS).document(pkg.id)
                .set(payload, SetOptions.merge())
                .await()
            Result.success(Unit)
        } catch (e: Exception) {
            Log.w(TAG, "Failed saving plan rates to Firestore", e)
            Result.failure(e)
        }
    }

    suspend fun seedDefaultPlans(): Result<Int> {
        var count = 0
        for (pkg in OneClickCatalog.fiberPackages) {
            val res = upsertPlanRates(pkg)
            if (res.isFailure) return Result.failure(res.exceptionOrNull() ?: IllegalStateException("Seed failed"))
            count++
        }
        return Result.success(count)
    }

    suspend fun publishNotice(alert: PushAlert): Result<String> {
        val firestore = db ?: return Result.failure(IllegalStateException("Firestore unavailable"))
        return try {
            val docRef = firestore.collection(COLLECTION_NOTICES).document(alert.id.ifBlank { "notice_${System.currentTimeMillis()}" })
            val payload = mapOf(
                "id" to docRef.id,
                "title" to alert.title,
                "body" to alert.body,
                "message" to alert.body,
                "titleHi" to alert.titleHi,
                "bodyHi" to alert.bodyHi,
                "titleMr" to alert.titleMr,
                "bodyMr" to alert.bodyMr,
                "category" to alert.category,
                "active" to true,
                "createdAtMillis" to alert.createdAtMillis,
                "timestamp" to FieldValue.serverTimestamp()
            )
            docRef.set(payload, SetOptions.merge()).await()
            Result.success(docRef.id)
        } catch (e: Exception) {
            Log.w(TAG, "Failed publishing notice to Firestore", e)
            Result.failure(e)
        }
    }

    suspend fun findCustomerByIdOrMobile(identifier: String): Result<CustomerAccountRecord?> {
        val firestore = db ?: return Result.failure(IllegalStateException("Firestore unavailable"))
        val clean = identifier.trim()
        val digits = clean.filter(Char::isDigit)
        return try {
            val col = firestore.collection(COLLECTION_CUSTOMERS)

            // 1. Direct doc ID lookup
            val directDoc = col.document(clean).get().await()
            if (directDoc.exists()) {
                return Result.success(parseCustomerDoc(directDoc))
            }

            // 2. Query by customerId
            val byCustomerId = col.whereEqualTo("customerId", clean).limit(1).get().await()
            if (!byCustomerId.isEmpty) {
                return Result.success(parseCustomerDoc(byCustomerId.documents.first()))
            }

            // 3. Query by mobileNumber / mobile / phone
            if (digits.length >= 10) {
                val tenDigits = digits.takeLast(10)
                for (field in listOf("mobileNumber", "mobile", "phone")) {
                    val snap = col.whereEqualTo(field, tenDigits).limit(1).get().await()
                    if (!snap.isEmpty) {
                        return Result.success(parseCustomerDoc(snap.documents.first()))
                    }
                }
            }

            // 4. Fallback: check bookings collection for approved/pending customer by mobile
            if (digits.length >= 10) {
                val tenDigits = digits.takeLast(10)
                val bookingSnap = firestore.collection(COLLECTION_BOOKINGS)
                    .whereEqualTo("mobileNumber", tenDigits)
                    .limit(5)
                    .get()
                    .await()
                if (!bookingSnap.isEmpty) {
                    val docs = bookingSnap.documents.mapNotNull { parseBookingDoc(it) }
                        .sortedByDescending { it.createdAtMillis }
                    val latest = docs.firstOrNull()
                    if (latest != null && latest.email.isNotBlank()) {
                        val bills = docs.mapIndexed { idx, b ->
                            CustomerBillRecord(
                                invoiceNumber = "OC-${b.id.takeLast(6).uppercase()}",
                                planName = b.selectedPlanName,
                                amount = b.amount,
                                billingDate = formatMillisDate(b.createdAtMillis),
                                status = b.parsedStatus.label,
                                utrNumber = b.bookingUtr
                            )
                        }
                        return Result.success(
                            CustomerAccountRecord(
                                id = latest.id,
                                customerId = "OC-${tenDigits.takeLast(4)}",
                                fullName = latest.fullName,
                                mobileNumber = latest.mobileNumber,
                                email = latest.email,
                                address = latest.fullAddress,
                                activePlan = latest.selectedPlanName,
                                speedMbps = extractSpeed(latest.selectedPlanName),
                                expiryDate = OneClickCatalog.calculateExpiryDate(extractDays(latest.duration)),
                                status = latest.parsedStatus.label,
                                bills = bills
                            )
                        )
                    }
                }
            }

            Result.success(null)
        } catch (e: Exception) {
            Log.w(TAG, "Customer lookup failed for $clean", e)
            Result.failure(e)
        }
    }

    suspend fun saveSupportTicket(ticket: SupportTicket): Result<String> {
        val firestore = db ?: return Result.failure(IllegalStateException("Firestore unavailable"))
        return try {
            val docRef = if (ticket.id.isNotBlank()) {
                firestore.collection(COLLECTION_TICKETS).document(ticket.id)
            } else {
                firestore.collection(COLLECTION_TICKETS).document()
            }
            val payload = mapOf(
                "id" to docRef.id,
                "customerName" to ticket.customerName,
                "mobileNumber" to ticket.mobileNumber,
                "issueType" to ticket.issueType,
                "description" to ticket.description,
                "status" to ticket.status,
                "createdAtMillis" to ticket.createdAtMillis,
                "timestamp" to FieldValue.serverTimestamp()
            )
            docRef.set(payload, SetOptions.merge()).await()
            Result.success(docRef.id)
        } catch (e: Exception) {
            Log.w(TAG, "Failed saving support ticket to Firestore", e)
            Result.failure(e)
        }
    }

    suspend fun updateTicketStatus(ticketId: String, status: TicketStatus): Result<Unit> {
        val firestore = db ?: return Result.failure(IllegalStateException("Firestore unavailable"))
        return try {
            firestore.collection(COLLECTION_TICKETS).document(ticketId)
                .set(mapOf("status" to status.name, "updatedAt" to FieldValue.serverTimestamp()), SetOptions.merge())
                .await()
            Result.success(Unit)
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun saveDeviceToken(token: String, appVersion: String): Result<Unit> {
        val firestore = db ?: return Result.failure(IllegalStateException("Firestore unavailable"))
        if (token.isBlank()) return Result.failure(IllegalArgumentException("Blank FCM token"))
        return try {
            val docId = sha256Short(token)
            val payload = mapOf(
                "token" to token,
                "platform" to "android",
                "packageName" to appContext.packageName,
                "appVersion" to appVersion,
                "deviceModel" to "${Build.MANUFACTURER} ${Build.MODEL}",
                "topic" to OneClickCatalog.FCM_TOPIC_ALL_CUSTOMERS,
                "updatedAt" to FieldValue.serverTimestamp()
            )
            firestore.collection(COLLECTION_DEVICE_TOKENS).document(docId)
                .set(payload, SetOptions.merge())
                .await()
            Result.success(Unit)
        } catch (e: Exception) {
            Log.w(TAG, "Failed saving FCM device token to Firestore", e)
            Result.failure(e)
        }
    }

    private fun mergePlansWithDefaults(docs: List<DocumentSnapshot>): List<FiberPlanPackage> {
        val bySpeed = OneClickCatalog.fiberPackages.associateBy { it.speedMbps }.toMutableMap()

        docs.forEach { doc ->
            try {
                val speed = (doc.getLong("speedMbps")
                    ?: doc.getLong("speed")
                    ?: doc.id.filter(Char::isDigit).toLongOrNull())?.toInt()
                    ?: return@forEach

                val base = bySpeed[speed] ?: return@forEach
                val m1 = doc.getLong("price1M")?.toInt()
                    ?: doc.getLong("monthlyPrice")?.toInt()
                    ?: doc.getLong("price_1m")?.toInt()
                val m6 = doc.getLong("price6M")?.toInt()
                    ?: doc.getLong("price_6m")?.toInt()
                val m12 = doc.getLong("price12M")?.toInt()
                    ?: doc.getLong("price_12m")?.toInt()
                val m24 = doc.getLong("price24M")?.toInt()
                    ?: doc.getLong("price_24m")?.toInt()

                val parsedRates = if (m1 != null && m6 != null && m12 != null && m24 != null) {
                    OneClickCatalog.buildTierRates(m1, m6, m12, m24)
                } else {
                    @Suppress("UNCHECKED_CAST")
                    val rawRates = doc.get("rates") as? List<Map<String, Any?>>
                    if (!rawRates.isNullOrEmpty() && rawRates.size >= 4) {
                        val mapped = rawRates.mapNotNull { entry ->
                            val days = (entry["days"] as? Number)?.toInt() ?: return@mapNotNull null
                            val totalPrice = (entry["totalPrice"] as? Number)?.toInt() ?: return@mapNotNull null
                            val shortLabel = (entry["shortCycleLabel"] as? String).orEmpty().ifBlank { "${days / 30}M" }
                            val cycleLabel = (entry["cycleLabel"] as? String).orEmpty().ifBlank { "$days Days" }
                            val perMo = (entry["perMonthNote"] as? String).orEmpty()
                            val saveTag = (entry["saveTag"] as? String)?.takeIf { it.isNotBlank() }
                            PlanTierRate(shortLabel, days, cycleLabel, totalPrice, perMo, saveTag)
                        }.sortedBy { it.days }
                        if (mapped.size == 4) mapped else base.rates
                    } else {
                        base.rates
                    }
                }

                bySpeed[speed] = base.copy(
                    title = doc.getString("title")?.takeIf { it.isNotBlank() } ?: base.title,
                    tagline = doc.getString("tagline")?.takeIf { it.isNotBlank() } ?: base.tagline,
                    rates = parsedRates
                )
            } catch (e: Exception) {
                Log.w(TAG, "Skipping malformed plan doc ${doc.id}", e)
            }
        }

        return bySpeed.values.sortedBy { it.speedMbps }
    }

    private fun parseBookingDoc(doc: DocumentSnapshot): NewConnectionRequest? {
        return try {
            val fullName = doc.getString("fullName") ?: doc.getString("name").orEmpty()
            val mobile = doc.getString("mobileNumber") ?: doc.getString("mobile") ?: doc.getString("phone").orEmpty()
            val plan = doc.getString("selectedPlanName") ?: doc.getString("plan").orEmpty()
            val amount = (doc.get("amount") as? Number)?.toDouble() ?: OneClickCatalog.BOOKING_FEE_AMOUNT
            NewConnectionRequest(
                id = doc.id,
                fullName = fullName,
                mobileNumber = mobile,
                email = doc.getString("email").orEmpty(),
                fullAddress = doc.getString("fullAddress") ?: doc.getString("address").orEmpty(),
                pinCode = doc.getString("pinCode") ?: doc.getString("pincode") ?: OneClickCatalog.DEFAULT_PIN_CODE,
                bookingUtr = doc.getString("utrNumber") ?: doc.getString("bookingUtr") ?: doc.getString("utr").orEmpty(),
                selectedPlanName = plan,
                duration = doc.getString("duration") ?: "30 Days",
                amount = amount,
                upiId = doc.getString("upiId") ?: OneClickCatalog.OFFICIAL_UPI_ID,
                bookingType = doc.getString("bookingType") ?: doc.getString("type") ?: "New Connection",
                status = doc.getString("status") ?: "Pending",
                createdAtMillis = extractMillis(doc)
            )
        } catch (_: Exception) {
            null
        }
    }

    private fun parseNoticeDoc(doc: DocumentSnapshot): PushAlert? {
        return try {
            val active = doc.getBoolean("active") ?: true
            if (!active) return null
            val title = doc.getString("title") ?: doc.getString("title_en") ?: return null
            val body = doc.getString("body") ?: doc.getString("message") ?: doc.getString("body_en").orEmpty()
            val millis = extractMillis(doc)
            PushAlert(
                id = doc.id,
                title = title,
                body = body,
                titleHi = doc.getString("titleHi") ?: doc.getString("title_hi").orEmpty(),
                bodyHi = doc.getString("bodyHi") ?: doc.getString("body_hi") ?: doc.getString("message_hi").orEmpty(),
                titleMr = doc.getString("titleMr") ?: doc.getString("title_mr").orEmpty(),
                bodyMr = doc.getString("bodyMr") ?: doc.getString("body_mr") ?: doc.getString("message_mr").orEmpty(),
                category = doc.getString("category") ?: "Notice",
                timestampLabel = formatMillisDate(millis),
                createdAtMillis = millis
            )
        } catch (_: Exception) {
            null
        }
    }

    private fun parseCustomerDoc(doc: DocumentSnapshot): CustomerAccountRecord {
        @Suppress("UNCHECKED_CAST")
        val rawBills = doc.get("bills") as? List<Map<String, Any?>>
        val bills = rawBills.orEmpty().mapIndexed { idx, b ->
            CustomerBillRecord(
                invoiceNumber = (b["invoiceNumber"] as? String) ?: "OC-${doc.id.takeLast(4).uppercase()}-${idx + 1}",
                planName = (b["planName"] as? String) ?: (doc.getString("activePlan") ?: "Fiber Plan"),
                amount = (b["amount"] as? Number)?.toDouble() ?: 650.0,
                billingDate = (b["billingDate"] as? String) ?: (b["date"] as? String) ?: "Recent",
                status = (b["status"] as? String) ?: "PAID",
                utrNumber = (b["utrNumber"] as? String).orEmpty()
            )
        }
        val activePlan = doc.getString("activePlan")
            ?: doc.getString("activePlanName")
            ?: doc.getString("plan")
            ?: "100 Mbps Fiber"
        return CustomerAccountRecord(
            id = doc.id,
            customerId = doc.getString("customerId") ?: doc.id,
            fullName = doc.getString("fullName") ?: doc.getString("name") ?: "OneClick Subscriber",
            mobileNumber = doc.getString("mobileNumber") ?: doc.getString("mobile") ?: doc.getString("phone").orEmpty(),
            email = doc.getString("email").orEmpty(),
            address = doc.getString("address") ?: doc.getString("fullAddress") ?: "Kalyan East (421306)",
            activePlan = activePlan,
            speedMbps = (doc.getLong("speedMbps") ?: extractSpeed(activePlan).toLong()).toInt(),
            expiryDate = doc.getString("expiryDate") ?: doc.getString("expiry") ?: OneClickCatalog.calculateExpiryDate(30),
            status = doc.getString("status") ?: "Active",
            bills = bills
        )
    }

    private fun extractMillis(doc: DocumentSnapshot): Long {
        val fromLong = doc.getLong("createdAtMillis")
        if (fromLong != null && fromLong > 0L) return fromLong
        val ts = doc.get("timestamp") as? Timestamp ?: doc.get("createdAt") as? Timestamp
        return ts?.toDate()?.time ?: System.currentTimeMillis()
    }

    private fun formatMillisDate(millis: Long): String {
        return SimpleDateFormat("dd MMM, hh:mm a", Locale.ENGLISH).format(Date(millis))
    }

    private fun extractSpeed(planName: String): Int {
        val match = Regex("(\\d+)\\s*Mbps", RegexOption.IGNORE_CASE).find(planName)
        return match?.groupValues?.getOrNull(1)?.toIntOrNull() ?: 100
    }

    private fun extractDays(duration: String): Int {
        val match = Regex("(\\d+)\\s*Day", RegexOption.IGNORE_CASE).find(duration)
        return match?.groupValues?.getOrNull(1)?.toIntOrNull() ?: 30
    }

    private fun sha256Short(input: String): String {
        val bytes = MessageDigest.getInstance("SHA-256").digest(input.toByteArray())
        return bytes.joinToString("") { "%02x".format(it) }.take(28)
    }

    companion object {
        private const val TAG = "OneClickFirestore"
        const val COLLECTION_PLANS = "plans"
        const val COLLECTION_BOOKINGS = "bookings"
        const val COLLECTION_NOTICES = "notices"
        const val COLLECTION_CUSTOMERS = "customers"
        const val COLLECTION_DEVICE_TOKENS = "device_tokens"
        const val COLLECTION_TICKETS = "tickets"
    }
}
