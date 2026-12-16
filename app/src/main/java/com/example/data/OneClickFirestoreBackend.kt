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
            FirebaseFirestore.getInstance()
        } catch (e: Exception) {
            Log.w(TAG, "Firestore unavailable, operating in offline fallback mode", e)
            null
        }
    }

    // 1. Real-time snapshot listener for 'plans'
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

                trySend(mergePlansWithDefaults(snapshot.documents))
            }

        awaitClose { registration.remove() }
    }

    // 2. Real-time snapshot listener for 'bookings'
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

    // Real-time snapshot listener for customer booking tracking by mobile number
    fun observeBookingsByMobile(mobile: String): Flow<List<NewConnectionRequest>> = callbackFlow {
        val clean = mobile.filter(Char::isDigit).takeLast(10)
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

    // 3. Real-time snapshot listener for 'notices' (EN / HI / MR)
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

    // 4. Real-time snapshot listener for authenticated customer document in 'customers'
    fun observeCustomerById(customerDocId: String): Flow<CustomerAccountRecord?> = callbackFlow {
        val firestore = db
        if (firestore == null || customerDocId.isBlank()) {
            trySend(null)
            close()
            return@callbackFlow
        }

        val registration = firestore.collection(COLLECTION_CUSTOMERS)
            .document(customerDocId)
            .addSnapshotListener { snapshot, error ->
                if (error != null) {
                    Log.w(TAG, "Customer live listener error for $customerDocId", error)
                    return@addSnapshotListener
                }
                if (snapshot != null && snapshot.exists()) {
                    trySend(parseCustomerDoc(snapshot))
                }
            }

        awaitClose { registration.remove() }
    }

    // Real-time snapshot listener for all 'customers' (used by NOC Command Center count/sync)
    fun observeCustomersCount(): Flow<Int> = callbackFlow {
        val firestore = db
        if (firestore == null) {
            trySend(0)
            close()
            return@callbackFlow
        }

        val registration = firestore.collection(COLLECTION_CUSTOMERS)
            .addSnapshotListener { snapshot, error ->
                if (error != null || snapshot == null) return@addSnapshotListener
                trySend(snapshot.size())
            }

        awaitClose { registration.remove() }
    }

    // 5. Real-time snapshot listener for 'settings' collection
    fun observeSettings(): Flow<SiteSettings> = callbackFlow {
        val firestore = db
        if (firestore == null) {
            trySend(SiteSettings())
            close()
            return@callbackFlow
        }

        val registration = firestore.collection(COLLECTION_SETTINGS)
            .addSnapshotListener { snapshot, error ->
                if (error != null || snapshot == null || snapshot.isEmpty) {
                    if (error != null) Log.w(TAG, "Settings listener error, using defaults", error)
                    trySend(SiteSettings())
                    return@addSnapshotListener
                }
                trySend(parseSettingsDocs(snapshot.documents))
            }

        awaitClose { registration.remove() }
    }

    // Real-time snapshot listener for 'tickets'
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

    // --- Two-Way Writes matching Website Firestore Schemas ---

    suspend fun saveBooking(request: NewConnectionRequest): Result<String> {
        val firestore = db ?: return Result.failure(IllegalStateException("Firestore unavailable"))
        return try {
            val docRef = if (request.id.isNotBlank()) {
                firestore.collection(COLLECTION_BOOKINGS).document(request.id)
            } else {
                firestore.collection(COLLECTION_BOOKINGS).document()
            }
            val cleanMobile = request.mobileNumber.filter(Char::isDigit).takeLast(10)
            val isRenewal = request.bookingType.contains("Renew", ignoreCase = true)
            val normalizedType = if (isRenewal) "Renew Plan" else "New Connection"
            val trId = request.trackingId.ifBlank { if (isRenewal) "RENEW/${(100000..999999).random()}" else "NEWBOOK300/${(100000..999999).random()}" }
            val payload = hashMapOf<String, Any>(
                "id" to docRef.id,
                "trackingId" to trId,
                "customerName" to request.fullName,
                "fullName" to request.fullName,
                "name" to request.fullName,
                "mobile" to cleanMobile,
                "mobileNumber" to cleanMobile,
                "phone" to cleanMobile,
                "email" to request.email,
                "planName" to request.selectedPlanName,
                "plan" to request.selectedPlanName,
                "selectedPlanName" to request.selectedPlanName,
                "duration" to request.duration,
                "amount" to request.amount,
                "address" to request.fullAddress,
                "fullAddress" to request.fullAddress,
                "pinCode" to request.pinCode,
                "pincode" to request.pinCode,
                "upiId" to request.upiId.ifBlank { OneClickCatalog.OFFICIAL_UPI_ID },
                "utr" to request.bookingUtr,
                "utrNumber" to request.bookingUtr,
                "bookingUtr" to request.bookingUtr,
                "paymentMethod" to "UPI",
                "bookingType" to normalizedType,
                "type" to normalizedType,
                "status" to "Pending",
                "source" to "Android App",
                "kycDocType" to request.kycDocs.docType,
                "kycFrontPhoto" to request.kycDocs.resolvedFront,
                "kycBackPhoto" to request.kycDocs.resolvedBack,
                "gpsLocation" to request.gpsLocation,
                "mapsUrl" to request.mapsUrl,
                "googleMapsUrl" to request.mapsUrl,
                "kycDocs" to mapOf(
                    "docType" to request.kycDocs.docType,
                    "frontPhoto" to request.kycDocs.resolvedFront,
                    "backPhoto" to request.kycDocs.resolvedBack,
                    "aadhaar" to request.kycDocs.aadhaar,
                    "pan" to request.kycDocs.pan,
                    "lightBill" to request.kycDocs.lightBill,
                    "voterId" to request.kycDocs.voterId
                ),
                "createdAtMillis" to request.createdAtMillis,
                "createdAt" to FieldValue.serverTimestamp(),
                "timestamp" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp()
            )
            request.latitude?.let { payload["latitude"] = it }
            request.longitude?.let { payload["longitude"] = it }
            docRef.set(payload, SetOptions.merge()).await()
            Result.success(docRef.id)
        } catch (e: Exception) {
            Log.w(TAG, "Failed saving booking to Firestore", e)
            Result.failure(e)
        }
    }

    suspend fun attachBookingUtr(bookingId: String, utrNumber: String, upiId: String = OneClickCatalog.OFFICIAL_UPI_ID): Result<Unit> {
        val firestore = db ?: return Result.failure(IllegalStateException("Firestore unavailable"))
        return try {
            val cleanUtr = utrNumber.trim()
            val update = mapOf(
                "utr" to cleanUtr,
                "utrNumber" to cleanUtr,
                "bookingUtr" to cleanUtr,
                "paymentMethod" to "UPI",
                "upiId" to upiId.ifBlank { OneClickCatalog.OFFICIAL_UPI_ID },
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
                "speed" to pkg.speedMbps,
                "title" to pkg.title,
                "name" to pkg.title,
                "tagline" to pkg.tagline,
                "accentHex" to pkg.accentHex,
                "popular" to pkg.popular,
                "monthlyPrice" to m1,
                "price1M" to m1,
                "price_1m" to m1,
                "price6M" to m6,
                "price_6m" to m6,
                "price12M" to m12,
                "price_12m" to m12,
                "price24M" to m24,
                "price_24m" to m24,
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
                "title_en" to alert.title,
                "body" to alert.body,
                "body_en" to alert.body,
                "message" to alert.body,
                "titleHi" to alert.titleHi,
                "title_hi" to alert.titleHi,
                "bodyHi" to alert.bodyHi,
                "body_hi" to alert.bodyHi,
                "message_hi" to alert.bodyHi,
                "titleMr" to alert.titleMr,
                "title_mr" to alert.titleMr,
                "bodyMr" to alert.bodyMr,
                "body_mr" to alert.bodyMr,
                "message_mr" to alert.bodyMr,
                "category" to alert.category,
                "type" to alert.category,
                "active" to true,
                "isActive" to true,
                "createdAtMillis" to alert.createdAtMillis,
                "createdAt" to FieldValue.serverTimestamp(),
                "timestamp" to FieldValue.serverTimestamp()
            )
            docRef.set(payload, SetOptions.merge()).await()
            Result.success(docRef.id)
        } catch (e: Exception) {
            Log.w(TAG, "Failed publishing notice to Firestore", e)
            Result.failure(e)
        }
    }

    suspend fun updateSiteSettings(settings: SiteSettings): Result<Unit> {
        val firestore = db ?: return Result.failure(IllegalStateException("Firestore unavailable"))
        return try {
            val payload = mapOf(
                "supportPhone" to settings.supportPhone.trim(),
                "phone" to settings.supportPhone.trim(),
                "whatsappNumber" to settings.whatsappNumber.trim(),
                "whatsapp" to settings.whatsappNumber.trim(),
                "upiId" to settings.upiId.trim(),
                "bookingFee" to settings.bookingFee,
                "googleReviewUrl" to settings.googleReviewUrl.trim(),
                "defaultPinCode" to settings.defaultPinCode.trim(),
                "serviceablePins" to settings.serviceablePins.toList(),
                "updatedAt" to FieldValue.serverTimestamp()
            )
            firestore.collection(COLLECTION_SETTINGS).document("general")
                .set(payload, SetOptions.merge())
                .await()
            Result.success(Unit)
        } catch (e: Exception) {
            Log.w(TAG, "Failed saving site settings to Firestore", e)
            Result.failure(e)
        }
    }

    suspend fun findCustomerByIdOrMobile(identifier: String): Result<CustomerAccountRecord?> {
        val firestore = db ?: return Result.failure(IllegalStateException("Firestore unavailable"))
        val clean = identifier.trim()
        val cleanLower = clean.lowercase(Locale.ENGLISH)
        val cleanUpper = clean.uppercase(Locale.ENGLISH)
        val digits = clean.filter(Char::isDigit)
        val tenDigits = if (digits.length >= 10) digits.takeLast(10) else ""
        return try {
            val col = firestore.collection(COLLECTION_CUSTOMERS)

            // 1. Direct document ID lookup (exact, lowercase, uppercase)
            for (docIdCandidate in listOf(clean, cleanLower, cleanUpper).distinct()) {
                val directDoc = col.document(docIdCandidate).get().await()
                if (directDoc.exists()) {
                    return Result.success(enrichCustomerBills(firestore, parseCustomerDoc(directDoc)))
                }
            }

            // 2. Query indexed fields: customerId, customer_id, id, userId, username (including case variants)
            val idCandidates = listOf(clean, cleanLower, cleanUpper).distinct()
            val idFields = listOf("customerId", "customer_id", "id", "userId", "username")
            for (field in idFields) {
                val snap = col.whereIn(field, idCandidates).limit(1).get().await()
                if (!snap.isEmpty) {
                    return Result.success(enrichCustomerBills(firestore, parseCustomerDoc(snap.documents.first())))
                }
            }

            // 3. Query by mobile / mobileNumber / phone
            if (tenDigits.length == 10) {
                val mobileCandidates = listOf(tenDigits, "+91$tenDigits", "91$tenDigits", "0$tenDigits")
                for (field in listOf("mobile", "mobileNumber", "phone")) {
                    val snap = col.whereIn(field, mobileCandidates).limit(1).get().await()
                    if (!snap.isEmpty) {
                        return Result.success(enrichCustomerBills(firestore, parseCustomerDoc(snap.documents.first())))
                    }
                }
            }

            // 4. Case-insensitive fallback scan across 'customers' (handles mixed-case IDs like RoshanDemo / roshandemo or numeric mobile fields)
            val allCustomers = col.limit(500).get().await()
            val matchedDoc = allCustomers.documents.firstOrNull { doc ->
                val candidates = listOfNotNull(
                    doc.id,
                    doc.getString("customerId"),
                    doc.getString("customer_id"),
                    doc.getString("id"),
                    doc.getString("userId"),
                    doc.getString("username"),
                    doc.getString("email")
                )
                val idMatch = candidates.any { it.trim().equals(clean, ignoreCase = true) }
                val mobileMatch = if (tenDigits.length == 10) {
                    listOf("mobile", "mobileNumber", "phone").any { key ->
                        val rawVal = doc.get(key)?.toString().orEmpty()
                        val valDigits = rawVal.filter(Char::isDigit)
                        valDigits.length >= 10 && valDigits.takeLast(10) == tenDigits
                    }
                } else {
                    false
                }
                idMatch || mobileMatch
            }
            if (matchedDoc != null) {
                return Result.success(enrichCustomerBills(firestore, parseCustomerDoc(matchedDoc)))
            }

            // 5. Fallback: check bookings collection for subscriber by mobile
            if (tenDigits.length == 10) {
                val bookingSnap = firestore.collection(COLLECTION_BOOKINGS)
                    .where(
                        Filter.or(
                            Filter.equalTo("mobileNumber", tenDigits),
                            Filter.equalTo("mobile", tenDigits),
                            Filter.equalTo("phone", tenDigits)
                        )
                    )
                    .limit(10)
                    .get()
                    .await()
                if (!bookingSnap.isEmpty) {
                    val docs = bookingSnap.documents.mapNotNull { parseBookingDoc(it) }
                        .sortedByDescending { it.createdAtMillis }
                    val latest = docs.firstOrNull()
                    if (latest != null && latest.email.isNotBlank()) {
                        val bills = docs.map { b ->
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
                                id = "",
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

    private suspend fun enrichCustomerBills(
        firestore: FirebaseFirestore,
        account: CustomerAccountRecord
    ): CustomerAccountRecord {
        if (account.bills.isNotEmpty()) return account
        val tenDigits = account.mobileNumber.filter(Char::isDigit).takeLast(10)
        if (tenDigits.length < 10) return account
        return try {
            val snap = firestore.collection(COLLECTION_BOOKINGS)
                .where(
                    Filter.or(
                        Filter.equalTo("mobile", tenDigits),
                        Filter.equalTo("mobileNumber", tenDigits),
                        Filter.equalTo("phone", tenDigits)
                    )
                )
                .limit(10)
                .get()
                .await()
            val bookingBills = snap.documents
                .mapNotNull { parseBookingDoc(it) }
                .sortedByDescending { it.createdAtMillis }
                .map { b ->
                    CustomerBillRecord(
                        invoiceNumber = "OC-${b.id.takeLast(6).uppercase()}",
                        planName = b.selectedPlanName.ifBlank { account.activePlan },
                        amount = b.amount,
                        billingDate = formatMillisDate(b.createdAtMillis),
                        status = b.parsedStatus.label,
                        utrNumber = b.bookingUtr
                    )
                }
            if (bookingBills.isNotEmpty()) account.copy(bills = bookingBills) else account
        } catch (_: Exception) {
            account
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
            val cleanMobile = ticket.mobileNumber.filter(Char::isDigit).takeLast(10)
            val payload = mapOf(
                "id" to docRef.id,
                "customerName" to ticket.customerName,
                "name" to ticket.customerName,
                "mobileNumber" to cleanMobile,
                "mobile" to cleanMobile,
                "phone" to cleanMobile,
                "issueType" to ticket.issueType,
                "description" to ticket.description,
                "status" to ticket.status,
                "createdAtMillis" to ticket.createdAtMillis,
                "createdAt" to FieldValue.serverTimestamp(),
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
                "createdAt" to FieldValue.serverTimestamp(),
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

    // --- Resilient Multi-Schema Document Parsers ---

    private fun mergePlansWithDefaults(docs: List<DocumentSnapshot>): List<FiberPlanPackage> {
        val bySpeed = OneClickCatalog.fiberPackages.associateBy { it.speedMbps }.toMutableMap()

        docs.forEach { doc ->
            try {
                val speed = (doc.getLong("speedMbps")
                    ?: doc.getLong("speed")
                    ?: (doc.get("speedMbps") as? Number)?.toLong()
                    ?: doc.id.filter(Char::isDigit).toLongOrNull())?.toInt()
                    ?: return@forEach

                val base = bySpeed[speed] ?: return@forEach
                val m1 = readIntField(doc, "price1M", "price_1m", "monthlyPrice", "monthly", "m1", "price30")
                val m6 = readIntField(doc, "price6M", "price_6m", "halfYearlyPrice", "m6", "price180")
                val m12 = readIntField(doc, "price12M", "price_12m", "yearlyPrice", "annualPrice", "m12", "price365")
                val m24 = readIntField(doc, "price24M", "price_24m", "twoYearPrice", "m24", "price730")

                val parsedRates = if (m1 != null && m6 != null && m12 != null && m24 != null) {
                    OneClickCatalog.buildTierRates(m1, m6, m12, m24)
                } else {
                    @Suppress("UNCHECKED_CAST")
                    val rawRates = (doc.get("rates") ?: doc.get("durations")) as? List<Map<String, Any?>>
                    if (!rawRates.isNullOrEmpty() && rawRates.size >= 4) {
                        val mapped = rawRates.mapNotNull { entry ->
                            val days = (entry["days"] as? Number)?.toInt() ?: return@mapNotNull null
                            val totalPrice = (entry["totalPrice"] as? Number)?.toInt()
                                ?: (entry["price"] as? Number)?.toInt()
                                ?: return@mapNotNull null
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
                    title = doc.getString("title")?.takeIf { it.isNotBlank() }
                        ?: doc.getString("name")?.takeIf { it.isNotBlank() }
                        ?: base.title,
                    tagline = doc.getString("tagline")?.takeIf { it.isNotBlank() } ?: base.tagline,
                    rates = parsedRates
                )
            } catch (e: Exception) {
                Log.w(TAG, "Skipping malformed plan doc ${doc.id}", e)
            }
        }

        return bySpeed.values.sortedBy { it.speedMbps }
    }

    private fun parseSettingsDocs(docs: List<DocumentSnapshot>): SiteSettings {
        var result = SiteSettings()
        // Merge in deterministic order so 'general' or 'config' takes priority
        val ordered = docs.sortedBy { doc ->
            when (doc.id.lowercase(Locale.ENGLISH)) {
                "general", "config", "site", "app" -> 1
                else -> 0
            }
        }
        ordered.forEach { doc ->
            try {
                val supportPhone = doc.getString("supportPhone")
                    ?: doc.getString("phone")
                    ?: doc.getString("support_phone")
                val whatsapp = doc.getString("whatsappNumber")
                    ?: doc.getString("whatsapp")
                    ?: supportPhone
                val upi = doc.getString("upiId")
                    ?: doc.getString("upi_id")
                    ?: doc.getString("upi")
                val fee = (doc.get("bookingFee") as? Number)?.toDouble()
                    ?: (doc.get("booking_fee") as? Number)?.toDouble()
                val reviewUrl = doc.getString("googleReviewUrl")
                    ?: doc.getString("google_review_url")
                val defaultPin = doc.getString("defaultPinCode")
                    ?: doc.getString("default_pin")
                @Suppress("UNCHECKED_CAST")
                val pinsRaw = (doc.get("serviceablePins") ?: doc.get("serviceable_pins")) as? List<Any?>
                val parsedPins = pinsRaw?.mapNotNull { it?.toString()?.filter(Char::isDigit)?.takeIf { p -> p.length == 6 } }?.toSet()
                val heroSub = doc.getString("heroSubtitle") ?: doc.getString("hero_subtitle")
                val trialTitle = doc.getString("promoTrialTitle")
                val trialSub = doc.getString("promoTrialSubtitle")
                val comboTitle = doc.getString("promoComboTitle")
                val comboSub = doc.getString("promoComboSubtitle")
                val latestVer = doc.getString("latestAppVersion")
                    ?: doc.getString("latest_app_version")
                    ?: doc.getString("androidVersion")
                val latestUrl = doc.getString("latestApkUrl")
                    ?: doc.getString("latest_apk_url")
                    ?: doc.getString("apkDownloadUrl")

                result = result.copy(
                    supportPhone = supportPhone?.takeIf { it.isNotBlank() } ?: result.supportPhone,
                    whatsappNumber = whatsapp?.takeIf { it.isNotBlank() } ?: result.whatsappNumber,
                    upiId = upi?.takeIf { it.isNotBlank() } ?: result.upiId,
                    bookingFee = fee?.takeIf { it > 0.0 } ?: result.bookingFee,
                    googleReviewUrl = reviewUrl?.takeIf { it.isNotBlank() } ?: result.googleReviewUrl,
                    defaultPinCode = defaultPin?.takeIf { it.length == 6 } ?: result.defaultPinCode,
                    serviceablePins = parsedPins?.takeIf { it.isNotEmpty() } ?: result.serviceablePins,
                    heroSubtitle = heroSub?.takeIf { it.isNotBlank() } ?: result.heroSubtitle,
                    promoTrialTitle = trialTitle?.takeIf { it.isNotBlank() } ?: result.promoTrialTitle,
                    promoTrialSubtitle = trialSub?.takeIf { it.isNotBlank() } ?: result.promoTrialSubtitle,
                    promoComboTitle = comboTitle?.takeIf { it.isNotBlank() } ?: result.promoComboTitle,
                    promoComboSubtitle = comboSub?.takeIf { it.isNotBlank() } ?: result.promoComboSubtitle,
                    latestAppVersion = latestVer?.takeIf { it.isNotBlank() } ?: result.latestAppVersion,
                    latestApkUrl = latestUrl?.takeIf { it.isNotBlank() } ?: result.latestApkUrl
                )
            } catch (e: Exception) {
                Log.w(TAG, "Skipping malformed settings doc ${doc.id}", e)
            }
        }
        return result
    }

    private fun parseBookingDoc(doc: DocumentSnapshot): NewConnectionRequest? {
        return try {
            val fullName = doc.getString("fullName") ?: doc.getString("name").orEmpty()
            val mobile = doc.getString("mobileNumber") ?: doc.getString("mobile") ?: doc.getString("phone").orEmpty()
            val plan = doc.getString("selectedPlanName") ?: doc.getString("planName") ?: doc.getString("plan").orEmpty()
            val amount = (doc.get("amount") as? Number)?.toDouble() ?: OneClickCatalog.BOOKING_FEE_AMOUNT
            val lat = (doc.get("latitude") as? Number)?.toDouble()
            val lng = (doc.get("longitude") as? Number)?.toDouble()
            val gpsLocation = doc.getString("gpsLocation")
                ?: doc.getString("gps_location")
                ?: if (lat != null && lng != null) String.format(Locale.US, "%.6f, %.6f", lat, lng) else ""
            val mapsUrl = doc.getString("mapsUrl")
                ?: doc.getString("googleMapsUrl")
                ?: doc.getString("maps_url")
                ?: if (lat != null && lng != null) String.format(Locale.US, "https://maps.google.com/?q=%.6f,%.6f", lat, lng) else ""
            @Suppress("UNCHECKED_CAST")
            val rawKyc = (doc.get("kycDocs") ?: doc.get("kyc_docs")) as? Map<String, Any?>
            val docType = doc.getString("kycDocType")
                ?: doc.getString("kyc_doc_type")
                ?: (rawKyc?.get("docType") as? String)
                ?: "Aadhaar Card"
            val frontPhoto = doc.getString("kycFrontPhoto")
                ?: doc.getString("kyc_front_photo")
                ?: (rawKyc?.get("frontPhoto") as? String)
                ?: ""
            val backPhoto = doc.getString("kycBackPhoto")
                ?: doc.getString("kyc_back_photo")
                ?: (rawKyc?.get("backPhoto") as? String)
                ?: ""
            val kycDocs = KycDocuments(
                docType = docType,
                frontPhoto = frontPhoto,
                backPhoto = backPhoto,
                aadhaar = (rawKyc?.get("aadhaar") as? String).orEmpty(),
                pan = (rawKyc?.get("pan") as? String).orEmpty(),
                lightBill = (rawKyc?.get("lightBill") as? String).orEmpty(),
                voterId = (rawKyc?.get("voterId") as? String).orEmpty()
            )
            val trId = doc.getString("trackingId") ?: doc.getString("tracking_id") ?: "NEWBOOK300/${(100000..999999).random()}"
            NewConnectionRequest(
                id = doc.id,
                trackingId = trId,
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
                gpsLocation = gpsLocation,
                mapsUrl = mapsUrl,
                latitude = lat,
                longitude = lng,
                kycDocs = kycDocs,
                createdAtMillis = extractMillis(doc)
            )
        } catch (_: Exception) {
            null
        }
    }

    private fun parseNoticeDoc(doc: DocumentSnapshot): PushAlert? {
        return try {
            val active = doc.getBoolean("active") ?: doc.getBoolean("isActive") ?: true
            if (!active) return null
            val title = doc.getString("title")
                ?: doc.getString("title_en")
                ?: doc.getString("en")
                ?: return null
            val body = doc.getString("body")
                ?: doc.getString("message")
                ?: doc.getString("text")
                ?: doc.getString("body_en")
                .orEmpty()
            val millis = extractMillis(doc)
            PushAlert(
                id = doc.id,
                title = title,
                body = body,
                titleHi = doc.getString("titleHi") ?: doc.getString("title_hi") ?: doc.getString("hi").orEmpty(),
                bodyHi = doc.getString("bodyHi") ?: doc.getString("body_hi") ?: doc.getString("message_hi").orEmpty(),
                titleMr = doc.getString("titleMr") ?: doc.getString("title_mr") ?: doc.getString("mr").orEmpty(),
                bodyMr = doc.getString("bodyMr") ?: doc.getString("body_mr") ?: doc.getString("message_mr").orEmpty(),
                category = doc.getString("category") ?: doc.getString("type") ?: "Notice",
                timestampLabel = formatMillisDate(millis),
                createdAtMillis = millis
            )
        } catch (_: Exception) {
            null
        }
    }

    private fun parseCustomerDoc(doc: DocumentSnapshot): CustomerAccountRecord {
        @Suppress("UNCHECKED_CAST")
        val rawBills = (doc.get("bills") ?: doc.get("invoices")) as? List<Map<String, Any?>>
        val bills = rawBills.orEmpty().mapIndexed { idx, b ->
            CustomerBillRecord(
                invoiceNumber = (b["invoiceNumber"] as? String) ?: (b["id"] as? String) ?: "OC-${doc.id.takeLast(4).uppercase()}-${idx + 1}",
                planName = (b["planName"] as? String) ?: (b["plan"] as? String) ?: (doc.getString("activePlan") ?: "Fiber Plan"),
                amount = (b["amount"] as? Number)?.toDouble() ?: 650.0,
                billingDate = (b["billingDate"] as? String) ?: (b["date"] as? String) ?: "Recent",
                status = (b["status"] as? String) ?: "PAID",
                utrNumber = (b["utrNumber"] as? String) ?: (b["utr"] as? String).orEmpty()
            )
        }
        val activePlan = doc.getString("activePlan")
            ?: doc.getString("activePlanName")
            ?: doc.getString("plan")
            ?: "100 Mbps Fiber"
        return CustomerAccountRecord(
            id = doc.id,
            customerId = doc.getString("customerId") ?: doc.getString("customer_id") ?: doc.id,
            fullName = doc.getString("fullName") ?: doc.getString("name") ?: "OneClick Subscriber",
            mobileNumber = doc.getString("mobileNumber") ?: doc.getString("mobile") ?: doc.getString("phone").orEmpty(),
            email = doc.getString("email").orEmpty(),
            address = doc.getString("address") ?: doc.getString("fullAddress") ?: "Kalyan East (421306)",
            activePlan = activePlan,
            speedMbps = (doc.getLong("speedMbps") ?: doc.getLong("speed") ?: extractSpeed(activePlan).toLong()).toInt(),
            expiryDate = doc.getString("expiryDate") ?: doc.getString("expiry") ?: doc.getString("expiry_date") ?: OneClickCatalog.calculateExpiryDate(30),
            status = doc.getString("status") ?: "Active",
            bills = bills
        )
    }

    private fun readIntField(doc: DocumentSnapshot, vararg keys: String): Int? {
        for (key in keys) {
            val num = doc.get(key) as? Number
            if (num != null && num.toInt() > 0) return num.toInt()
        }
        return null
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
        const val COLLECTION_SETTINGS = "settings"
        const val COLLECTION_DEVICE_TOKENS = "device_tokens"
        const val COLLECTION_TICKETS = "tickets"
    }
}
