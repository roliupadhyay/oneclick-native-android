package com.example.data

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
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
import com.google.firebase.firestore.Source
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.net.URLEncoder
import java.net.UnknownHostException
import java.security.MessageDigest
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger

class OneClickFirestoreBackend(context: Context) {

    private val appContext = context.applicationContext

    private val restClient: OkHttpClient by lazy {
        OkHttpClient.Builder()
            .connectTimeout(10, TimeUnit.SECONDS)
            .readTimeout(10, TimeUnit.SECONDS)
            .build()
    }

    private fun isNetworkAvailable(): Boolean {
        return try {
            val cm = appContext.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
                ?: return false
            val activeNetwork = cm.activeNetwork ?: return false
            val caps = cm.getNetworkCapabilities(activeNetwork) ?: return false
            caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
        } catch (_: Exception) {
            false
        }
    }

    @Volatile
    private var cachedDb: FirebaseFirestore? = null

    private fun ensureFirestore(): FirebaseFirestore? {
        cachedDb?.let { return it }
        return synchronized(this) {
            cachedDb?.let { return@synchronized it }
            try {
                if (FirebaseApp.getApps(appContext).isEmpty()) {
                    FirebaseApp.initializeApp(appContext)
                }
                val app = FirebaseApp.getInstance()
                FirebaseFirestore.getInstance(app).also { cachedDb = it }
            } catch (e: Exception) {
                Log.w(TAG, "Firestore init failed (REST fallback active for updates)", e)
                null
            }
        }
    }

    private val db: FirebaseFirestore?
        get() = ensureFirestore()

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

    // 3. Real-time snapshot listener for active customer-facing 'notices' (EN / HI / MR)
    fun observeNotices(): Flow<List<PushAlert>> = callbackFlow {
        val firestore = db
        if (firestore == null) {
            trySend(emptyList())
            close()
            return@callbackFlow
        }

        val registration = firestore.collection(COLLECTION_NOTICES)
            .addSnapshotListener { snapshot, error ->
                if (error != null || snapshot == null) {
                    if (error != null) Log.w(TAG, "Notices listener error", error)
                    return@addSnapshotListener
                }
                val parsed = snapshot.documents
                    .mapNotNull { parseNoticeDoc(it, includeInactive = false) }
                    .filter { it.isLiveForCustomers }
                    .sortedByDescending { it.createdAtMillis }
                trySend(parsed)
            }

        awaitClose { registration.remove() }
    }

    // 3a. Real-time snapshot listener for ALL 'notices' for NOC Console (Active, Scheduled, Draft, Inactive)
    fun observeAllConsoleNotices(): Flow<List<PushAlert>> = callbackFlow {
        val firestore = db
        if (firestore == null) {
            trySend(emptyList())
            close()
            return@callbackFlow
        }

        val registration = firestore.collection(COLLECTION_NOTICES)
            .addSnapshotListener { snapshot, error ->
                if (error != null || snapshot == null) {
                    if (error != null) Log.w(TAG, "Console notices listener error", error)
                    return@addSnapshotListener
                }
                val parsed = snapshot.documents
                    .mapNotNull { parseNoticeDoc(it, includeInactive = true) }
                    .sortedByDescending { it.createdAtMillis }
                trySend(parsed)
            }

        awaitClose { registration.remove() }
    }

    // 3b. Real-time snapshot listener for 'network_alerts' (website live banner & NOC alerts)
    fun observeNetworkAlerts(): Flow<List<PushAlert>> = callbackFlow {
        val firestore = db
        if (firestore == null) {
            trySend(emptyList())
            close()
            return@callbackFlow
        }

        val registration = firestore.collection(COLLECTION_NETWORK_ALERTS)
            .addSnapshotListener { snapshot, error ->
                if (error != null || snapshot == null) {
                    if (error != null) Log.w(TAG, "Network alerts listener error", error)
                    return@addSnapshotListener
                }
                val parsed = snapshot.documents
                    .mapNotNull { parseNoticeDoc(it, includeInactive = false) }
                    .filter { it.isLiveForCustomers }
                    .sortedByDescending { it.createdAtMillis }
                trySend(parsed)
            }

        awaitClose { registration.remove() }
    }

    // 3c. Real-time snapshot listener for 'app_config/banner_settings'
    fun observeTopBannerSettings(): Flow<TopBannerSettings> = callbackFlow {
        val firestore = db
        if (firestore == null) {
            trySend(TopBannerSettings())
            close()
            return@callbackFlow
        }

        val registration = firestore.collection(COLLECTION_APP_CONFIG)
            .document(DOC_BANNER_SETTINGS)
            .addSnapshotListener { doc, error ->
                if (error != null) {
                    Log.w(TAG, "Banner settings listener error", error)
                    return@addSnapshotListener
                }
                if (doc == null || !doc.exists()) {
                    trySend(TopBannerSettings(isEnabled = true))
                    return@addSnapshotListener
                }
                val enabled = readBooleanField(
                    doc,
                    "showTopBanner",
                    "show_top_banner",
                    "isEnabled",
                    "is_enabled",
                    "enabled",
                    "topBannerEnabled",
                    "top_banner_enabled",
                    "bannerEnabled",
                    "banner_enabled",
                    "showBanner"
                ) ?: true
                trySend(
                    TopBannerSettings(
                        isEnabled = enabled,
                        updatedAtMillis = extractUpdatedMillis(doc),
                        updatedBy = readStringField(doc, "updatedBy", "updated_by") ?: "NOC Admin"
                    )
                )
            }

        awaitClose { registration.remove() }
    }

    // 3d. Real-time snapshot listener for 'device_tokens' count
    fun observeDeviceTokensCount(): Flow<Int> = callbackFlow {
        val firestore = db
        if (firestore == null) {
            trySend(0)
            close()
            return@callbackFlow
        }

        val registration = firestore.collection(COLLECTION_DEVICE_TOKENS)
            .addSnapshotListener { snapshot, error ->
                if (error != null || snapshot == null) return@addSnapshotListener
                trySend(snapshot.size())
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

    // Real-time snapshot listener for all 'customers' (used by NOC Command Center & Customer Login)
    fun observeAllCustomers(): Flow<List<CustomerAccountRecord>> = callbackFlow {
        val firestore = db
        if (firestore == null) {
            trySend(emptyList())
            close()
            return@callbackFlow
        }

        val registration = firestore.collection(COLLECTION_CUSTOMERS)
            .addSnapshotListener { snapshot, error ->
                if (error != null || snapshot == null) {
                    if (error != null) Log.w(TAG, "Customers listener error", error)
                    return@addSnapshotListener
                }
                val parsed = snapshot.documents
                    .mapNotNull { doc ->
                        try {
                            parseCustomerDoc(doc)
                        } catch (e: Exception) {
                            Log.w(TAG, "Skipping unreadable customer doc ${doc.id}", e)
                            null
                        }
                    }
                    .sortedWith(
                        compareByDescending<CustomerAccountRecord> { it.updatedAtMillis }
                            .thenBy { it.fullName.lowercase(Locale.ENGLISH) }
                    )
                trySend(parsed)
            }

        awaitClose { registration.remove() }
    }

    // On-demand fetch of all 'customers' for manual NOC Refresh & instant verification (SDK + REST fallback)
    suspend fun fetchAllCustomersNow(): Result<List<CustomerAccountRecord>> {
        val firestore = db
        if (firestore != null) {
            try {
                val snap = withTimeoutOrNull(5000L) { firestore.collection(COLLECTION_CUSTOMERS).get().await() }
                if (snap != null) {
                    val parsed = snap.documents
                        .mapNotNull { doc ->
                            try {
                                parseCustomerDoc(doc)
                            } catch (_: Exception) {
                                null
                            }
                        }
                        .sortedWith(
                            compareByDescending<CustomerAccountRecord> { it.updatedAtMillis }
                                .thenBy { it.fullName.lowercase(Locale.ENGLISH) }
                        )
                    return Result.success(parsed)
                }
            } catch (e: Exception) {
                Log.w(TAG, "SDK fetchAllCustomersNow failed, switching to REST API", e)
            }
        }
        return fetchCustomersViaRest()
    }

    // Real-time snapshot listener for Paytm Integration Settings ('settings/paytm')
    fun observePaytmConfig(): Flow<NocPaytmConfig> = callbackFlow {
        val firestore = db
        if (firestore == null) {
            trySend(NocPaytmConfig())
            close()
            return@callbackFlow
        }

        val registration = firestore.collection(COLLECTION_SETTINGS)
            .document("paytm")
            .addSnapshotListener { doc, error ->
                if (error != null || doc == null || !doc.exists()) {
                    trySend(NocPaytmConfig())
                    return@addSnapshotListener
                }
                trySend(
                    NocPaytmConfig(
                        merchantId = readStringField(doc, "merchant_id", "merchantId", "mid").orEmpty(),
                        merchantKeyHint = readStringField(doc, "merchant_key_hint", "merchantKeyHint", "key_hint").orEmpty(),
                        upiId = readStringField(doc, "upi_id", "upiId", "vpa") ?: OneClickCatalog.OFFICIAL_UPI_ID,
                        merchantName = readStringField(doc, "merchant_name", "merchantName") ?: "OneClick Internet Broadband",
                        environment = readStringField(doc, "environment", "env") ?: "Production",
                        callbackUrl = readStringField(doc, "callback_url", "callbackUrl", "webhook_url")
                            ?: "https://oneclickinternetbroadbandservices.com/api/paytm-callback",
                        isEnabled = readBooleanField(doc, "is_enabled", "isEnabled", "enabled", "active") ?: true
                    )
                )
            }

        awaitClose { registration.remove() }
    }

    // Real-time snapshot listener for Operator Accounts ('operator_accounts')
    fun observeOperatorAccounts(): Flow<List<NocOperatorAccount>> = callbackFlow {
        val firestore = db
        if (firestore == null) {
            trySend(emptyList())
            close()
            return@callbackFlow
        }

        val registration = firestore.collection(COLLECTION_OPERATOR_ACCOUNTS)
            .addSnapshotListener { snapshot, error ->
                if (error != null || snapshot == null) {
                    if (error != null) Log.w(TAG, "Operator accounts listener error", error)
                    return@addSnapshotListener
                }
                val parsed = snapshot.documents.mapNotNull { doc ->
                    try {
                        val username = readStringField(doc, "username", "user_id", "operator_id") ?: return@mapNotNull null
                        NocOperatorAccount(
                            id = doc.id,
                            username = username,
                            password = readStringField(doc, "password", "passcode").orEmpty(),
                            fullName = readStringField(doc, "full_name", "fullName", "name") ?: username,
                            role = readStringField(doc, "role", "access_role") ?: "NOC Engineer",
                            mobile = readStringField(doc, "mobile", "phone").orEmpty(),
                            isActive = readBooleanField(doc, "is_active", "isActive", "active") ?: true,
                            createdAtMillis = extractMillis(doc)
                        )
                    } catch (_: Exception) {
                        null
                    }
                }.sortedBy { it.username.lowercase(Locale.ENGLISH) }
                trySend(parsed)
            }

        awaitClose { registration.remove() }
    }

    // Real-time snapshot listener for Owner Verification Setup ('settings/owner_verification')
    fun observeOwnerVerificationConfig(): Flow<NocOwnerVerificationConfig> = callbackFlow {
        val firestore = db
        if (firestore == null) {
            trySend(NocOwnerVerificationConfig())
            close()
            return@callbackFlow
        }

        val registration = firestore.collection(COLLECTION_SETTINGS)
            .document("owner_verification")
            .addSnapshotListener { doc, error ->
                if (error != null || doc == null || !doc.exists()) {
                    trySend(NocOwnerVerificationConfig())
                    return@addSnapshotListener
                }
                trySend(
                    NocOwnerVerificationConfig(
                        ownerName = readStringField(doc, "owner_name", "ownerName", "name") ?: "OneClick ISP Owner",
                        ownerEmail = readStringField(doc, "owner_email", "ownerEmail", "email").orEmpty(),
                        ownerMobile = readStringField(doc, "owner_mobile", "ownerMobile", "mobile") ?: OneClickCatalog.SUPPORT_PHONE,
                        requireOtpForPlanChanges = readBooleanField(doc, "require_otp_plan_changes", "requireOtpForPlanChanges") ?: true,
                        requireOtpForRefunds = readBooleanField(doc, "require_otp_refunds", "requireOtpForRefunds") ?: true,
                        dailyDigestEnabled = readBooleanField(doc, "daily_digest_enabled", "dailyDigestEnabled") ?: true,
                        lastVerifiedAt = readStringField(doc, "last_verified_at", "lastVerifiedAt").orEmpty()
                    )
                )
            }

        awaitClose { registration.remove() }
    }

    // Real-time snapshot listener for Operator Admin Password ('settings/admin_auth')
    fun observeAdminPassword(): Flow<String> = callbackFlow {
        val firestore = db
        if (firestore == null) {
            trySend("9619")
            close()
            return@callbackFlow
        }

        val registration = firestore.collection(COLLECTION_SETTINGS)
            .document("admin_auth")
            .addSnapshotListener { doc, error ->
                if (error != null || doc == null || !doc.exists()) {
                    trySend("9619")
                    return@addSnapshotListener
                }
                val pwd = readStringField(doc, "operator_password", "admin_password", "password") ?: "9619"
                trySend(pwd)
            }

        awaitClose { registration.remove() }
    }

    // Real-time snapshot listener for all 'customers' count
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

    // Real-time snapshot listener for 'payments' collection
    fun observePayments(): Flow<List<NocPaymentRecord>> = callbackFlow {
        val firestore = db
        if (firestore == null) {
            trySend(emptyList())
            close()
            return@callbackFlow
        }

        val registration = firestore.collection(COLLECTION_PAYMENTS)
            .addSnapshotListener { snapshot, error ->
                if (error != null || snapshot == null) {
                    if (error != null) Log.w(TAG, "Payments listener error", error)
                    return@addSnapshotListener
                }
                val parsed = snapshot.documents
                    .mapNotNull { doc ->
                        try {
                            NocPaymentRecord(
                                id = doc.id,
                                customerId = readStringField(doc, "customer_id", "customerId").orEmpty(),
                                customerName = readStringField(doc, "customer_name", "customerName", "full_name", "fullName", "name") ?: "Subscriber",
                                mobile = readStringField(doc, "mobile", "phone", "mobile_number", "mobileNumber").orEmpty(),
                                planName = readStringField(doc, "plan_name", "planName", "plan") ?: "Fiber Plan",
                                amount = readDoubleField(doc, "amount", "paid_amount", "total_amount") ?: 0.0,
                                method = readStringField(doc, "payment_method", "method", "paymentMethod") ?: "UPI",
                                utr = readStringField(doc, "utr", "utr_number", "utrNumber", "reference").orEmpty(),
                                status = readStringField(doc, "payment_status", "status") ?: "Pending",
                                source = readStringField(doc, "source") ?: "Website",
                                linkedBookingId = readStringField(doc, "linked_booking_id", "booking_id", "linkedBookingId", "bookingId").orEmpty(),
                                notes = readStringField(doc, "notes").orEmpty(),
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

    // Real-time snapshot listener for website 'complaints' collection
    fun observeComplaints(): Flow<List<SupportTicket>> = callbackFlow {
        val firestore = db
        if (firestore == null) {
            trySend(emptyList())
            close()
            return@callbackFlow
        }

        val registration = firestore.collection(COLLECTION_COMPLAINTS)
            .addSnapshotListener { snapshot, error ->
                if (error != null || snapshot == null) {
                    if (error != null) Log.w(TAG, "Complaints listener error", error)
                    return@addSnapshotListener
                }
                val parsed = snapshot.documents
                    .mapNotNull { doc ->
                        try {
                            SupportTicket(
                                id = "complaint_${doc.id}",
                                customerUid = doc.id,
                                customerName = readStringField(doc, "customer_name", "customerName", "full_name", "name") ?: "Subscriber",
                                mobileNumber = readStringField(doc, "mobile", "mobile_number", "mobileNumber", "phone").orEmpty(),
                                issueType = readStringField(doc, "issue_type", "issueType", "subject", "category") ?: "Complaint",
                                description = readStringField(doc, "description", "message", "details").orEmpty(),
                                status = readStringField(doc, "status") ?: TicketStatus.OPEN.name,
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

    // Real-time snapshot listener for 'technician_jobs'
    fun observeTechnicianJobs(): Flow<List<NocTechJob>> = callbackFlow {
        val firestore = db
        if (firestore == null) {
            trySend(emptyList())
            close()
            return@callbackFlow
        }

        val registration = firestore.collection(COLLECTION_TECH_JOBS)
            .addSnapshotListener { snapshot, error ->
                if (error != null || snapshot == null) {
                    if (error != null) Log.w(TAG, "Technician jobs listener error", error)
                    return@addSnapshotListener
                }
                val parsed = snapshot.documents
                    .mapNotNull { doc ->
                        try {
                            NocTechJob(
                                id = doc.id,
                                customerName = readStringField(doc, "customer_name", "customerName", "name") ?: "Subscriber",
                                mobile = readStringField(doc, "mobile", "phone", "mobile_number").orEmpty(),
                                address = readStringField(doc, "address", "full_address") ?: "Kalyan East (421306)",
                                jobType = readStringField(doc, "job_type", "jobType", "type") ?: "Fiber Service",
                                technicianName = readStringField(doc, "technician_name", "technicianName", "technician") ?: "Field Team",
                                status = readStringField(doc, "status") ?: "Assigned",
                                notes = readStringField(doc, "notes").orEmpty(),
                                linkedRefId = readStringField(doc, "linked_ref_id", "linkedRefId", "tracking_id").orEmpty(),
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

    // Real-time snapshot listener for 'visitor_logs'
    fun observeVisitorLogs(): Flow<List<NocVisitorLog>> = callbackFlow {
        val firestore = db
        if (firestore == null) {
            trySend(emptyList())
            close()
            return@callbackFlow
        }

        val registration = firestore.collection(COLLECTION_VISITOR_LOGS)
            .limit(100)
            .addSnapshotListener { snapshot, error ->
                if (error != null || snapshot == null) {
                    if (error != null) Log.w(TAG, "Visitor logs listener error", error)
                    return@addSnapshotListener
                }
                val parsed = snapshot.documents
                    .mapNotNull { doc ->
                        try {
                            NocVisitorLog(
                                id = doc.id,
                                page = readStringField(doc, "page", "path", "url") ?: "/",
                                source = readStringField(doc, "source", "referrer") ?: "Direct",
                                device = readStringField(doc, "device", "user_agent", "userAgent")?.take(40) ?: "Mobile",
                                location = readStringField(doc, "location", "city", "ip") ?: "Kalyan East",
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

    // Real-time snapshot listener for 'activity_logs'
    fun observeActivityLogs(): Flow<List<NocActivityLog>> = callbackFlow {
        val firestore = db
        if (firestore == null) {
            trySend(emptyList())
            close()
            return@callbackFlow
        }

        val registration = firestore.collection(COLLECTION_ACTIVITY_LOGS)
            .limit(120)
            .addSnapshotListener { snapshot, error ->
                if (error != null || snapshot == null) {
                    if (error != null) Log.w(TAG, "Activity logs listener error", error)
                    return@addSnapshotListener
                }
                val parsed = snapshot.documents
                    .mapNotNull { doc ->
                        try {
                            NocActivityLog(
                                id = doc.id,
                                action = readStringField(doc, "action", "title") ?: "NOC Action",
                                actor = readStringField(doc, "actor", "user", "operator") ?: "Operator",
                                details = readStringField(doc, "details", "message").orEmpty(),
                                category = readStringField(doc, "category", "type") ?: "Admin",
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

    // 5b. Real-time background & REST polling for 'app_config/android_update' (Zero Firestore SDK dependency)
    fun observeAndroidUpdateConfig(): Flow<AndroidUpdateConfig> = callbackFlow {
        val highestEmitted = AtomicInteger(0)

        suspend fun runRestCheck() {
            val restResult = fetchAndroidUpdateConfigViaRest()
            restResult.onSuccess { restConfig ->
                if (restConfig.latestVersion > 0 && restConfig.latestVersion >= highestEmitted.get()) {
                    highestEmitted.set(restConfig.latestVersion)
                    trySend(restConfig)
                }
            }.onFailure { err ->
                Log.d(TAG, "REST update check deferred: ${err.message}")
            }
        }

        // Initial check
        runRestCheck()

        val pollJob = launch {
            while (true) {
                delay(20000L) // Poll REST endpoint every 20 seconds
                runRestCheck()
            }
        }

        awaitClose {
            pollJob.cancel()
        }
    }

    suspend fun fetchAndroidUpdateConfigNow(): AndroidUpdateConfig {
        val restResult = fetchAndroidUpdateConfigViaRest()
        return restResult.getOrNull()?.takeIf { it.latestVersion > 0 } ?: AndroidUpdateConfig(
            latestVersion = 0,
            versionLabel = "",
            apkUrl = "",
            errorMessage = null,
            checkedOnce = true
        )
    }

    suspend fun fetchLiveNoticesViaRest(): List<PushAlert> = withContext(Dispatchers.IO) {
        if (!isNetworkAvailable()) {
            Log.d(TAG, "REST notices fetch skipped: no active network")
            return@withContext emptyList()
        }
        val collected = LinkedHashMap<String, PushAlert>()
        for (collection in listOf(COLLECTION_NOTICES, COLLECTION_NETWORK_ALERTS)) {
            try {
                val url = "https://firestore.googleapis.com/v1/projects/oneclick-internet/databases/(default)/documents/$collection?pageSize=25&t=${System.currentTimeMillis()}"
                val request = Request.Builder()
                    .url(url)
                    .header("Cache-Control", "no-cache, no-store, must-revalidate")
                    .header("Pragma", "no-cache")
                    .get()
                    .build()

                restClient.newCall(request).execute().use { response ->
                    if (!response.isSuccessful) continue
                    val body = response.body?.string().orEmpty()
                    if (body.isBlank()) continue
                    val root = JSONObject(body)
                    val docs = root.optJSONArray("documents") ?: continue
                    for (i in 0 until docs.length()) {
                        val docObj = docs.optJSONObject(i) ?: continue
                        val parsed = parseNoticeRestDocument(docObj) ?: continue
                        if (parsed.isLiveForCustomers && !collected.containsKey(parsed.id)) {
                            collected[parsed.id] = parsed
                        }
                    }
                }
            } catch (e: Exception) {
                Log.d(TAG, "REST $collection fetch skipped: ${e.message}")
            }
        }
        collected.values.sortedByDescending { it.createdAtMillis }
    }

    private fun parseNoticeRestDocument(docObj: JSONObject): PushAlert? {
        return try {
            val fullName = docObj.optString("name")
            val docId = fullName.substringAfterLast('/').takeIf { it.isNotBlank() } ?: return null
            val fields = docObj.optJSONObject("fields") ?: JSONObject()

            fun strField(vararg keys: String): String? {
                for (k in keys) {
                    val v = fields.optJSONObject(k) ?: continue
                    if (v.has("stringValue")) {
                        val s = v.optString("stringValue").trim()
                        if (s.isNotEmpty()) return s
                    }
                }
                return null
            }

            fun boolField(vararg keys: String): Boolean? {
                for (k in keys) {
                    val v = fields.optJSONObject(k) ?: continue
                    if (v.has("booleanValue")) return v.optBoolean("booleanValue")
                    if (v.has("stringValue")) {
                        val s = v.optString("stringValue").trim().lowercase(Locale.ENGLISH)
                        if (s == "true") return true
                        if (s == "false") return false
                    }
                }
                return null
            }

            fun millisField(vararg keys: String): Long? {
                for (k in keys) {
                    val v = fields.optJSONObject(k) ?: continue
                    when {
                        v.has("integerValue") -> v.optString("integerValue").toLongOrNull()?.takeIf { it > 0L }?.let { return it }
                        v.has("doubleValue") -> v.optDouble("doubleValue").toLong().takeIf { it > 0L }?.let { return it }
                        v.has("timestampValue") -> parseIsoTimestamp(v.optString("timestampValue"))?.let { return it }
                        v.has("stringValue") -> parseIsoTimestamp(v.optString("stringValue"))?.let { return it }
                    }
                }
                return null
            }

            val active = boolField("is_active", "active", "isActive") ?: true
            val rawStatus = strField("status")?.lowercase(Locale.ENGLISH) ?: if (active) "active" else "inactive"
            if (!active || rawStatus == "draft" || rawStatus == "inactive" || rawStatus == "paused") {
                return null
            }
            val title = strField("titleEn", "title_en", "title", "en", "headline")
                ?: strField("messageEn", "message_en", "message", "bodyEn", "body_en", "body")
                ?: return null
            val body = strField("messageEn", "bodyEn", "body_en", "message_en", "body", "message", "text", "description").orEmpty()
            val millis = millisField("created_at_ms", "createdAtMillis", "timestamp_ms", "created_at", "timestamp", "createdAt", "updated_at", "updatedAt")
                ?: parseIsoTimestamp(docObj.optString("updateTime"))
                ?: parseIsoTimestamp(docObj.optString("createTime"))
                ?: System.currentTimeMillis()
            val category = strField("category", "issueCategory", "issue_category", "type") ?: "Notice"
            val rawNoticeType = strField("type", "noticeType", "notice_type") ?: category
            val priority = strField("priority", "severity") ?: "Normal"
            val startMs = millisField("startTimeMillis", "start_time_ms", "startTime", "scheduledStartAt") ?: 0L
            val endMs = millisField("endTimeMillis", "end_time_ms", "endTime", "scheduledEndAt") ?: 0L

            PushAlert(
                id = docId,
                title = title,
                body = body,
                titleHi = strField("title_hi", "titleHi", "hi").orEmpty(),
                bodyHi = strField("body_hi", "message_hi", "bodyHi", "messageHi").orEmpty(),
                titleMr = strField("titleMr", "title_mr", "mr").orEmpty(),
                bodyMr = strField("messageMr", "bodyMr", "body_mr", "message_mr").orEmpty(),
                category = category,
                timestampLabel = formatMillisDate(millis),
                createdAtMillis = millis,
                noticeType = ServiceAlertTemplates.fromTypeSlug(rawNoticeType),
                issueCategory = strField("issueCategory", "issue_category", "category") ?: category,
                priority = priority,
                status = rawStatus,
                isActive = active,
                startTimeMillis = startMs,
                endTimeMillis = endMs
            )
        } catch (_: Exception) {
            null
        }
    }

    private suspend fun fetchAndroidUpdateConfigViaRest(): Result<AndroidUpdateConfig> = withContext(Dispatchers.IO) {
        if (!isNetworkAvailable()) {
            Log.d(TAG, "REST android_update fetch skipped: no active network")
            return@withContext Result.failure(IOException("No active network connection"))
        }
        try {
            val url = "${ANDROID_UPDATE_REST_ENDPOINT}?t=${System.currentTimeMillis()}"
            val request = Request.Builder()
                .url(url)
                .header("Cache-Control", "no-cache, no-store, must-revalidate")
                .header("Pragma", "no-cache")
                .get()
                .build()

            restClient.newCall(request).execute().use { response ->
                val body = response.body?.string().orEmpty()
                if (!response.isSuccessful) {
                    return@withContext Result.failure(
                        IllegalStateException("Update check HTTP ${response.code}")
                    )
                }
                if (body.isBlank()) {
                    return@withContext Result.failure(IllegalStateException("Empty response from update server"))
                }
                val root = JSONObject(body)
                val fields = root.optJSONObject("fields") ?: JSONObject()
                Result.success(parseAndroidUpdateRestFields(fields))
            }
        } catch (e: UnknownHostException) {
            Log.d(TAG, "REST android_update DNS unavailable (offline or unreachable): ${e.message}")
            Result.failure(e)
        } catch (e: IOException) {
            Log.d(TAG, "REST android_update network request deferred: ${e.message}")
            Result.failure(e)
        } catch (e: Exception) {
            Log.w(TAG, "REST android_update fetch failed: ${e.message}")
            Result.failure(e)
        }
    }

    private fun parseAndroidUpdateRestFields(fields: JSONObject): AndroidUpdateConfig {
        fun readRestNumber(key: String): Int {
            val valueObj = fields.optJSONObject(key) ?: return 0
            val raw: Any? = when {
                valueObj.has("integerValue") -> valueObj.optString("integerValue").toLongOrNull()
                valueObj.has("doubleValue") -> valueObj.optDouble("doubleValue")
                valueObj.has("stringValue") -> valueObj.optString("stringValue").trim().takeIf { it.isNotEmpty() }
                else -> null
            }
            return parseAndroidVersionNumber(raw) ?: 0
        }

        fun readRestString(vararg keys: String): String? {
            for (key in keys) {
                val valueObj = fields.optJSONObject(key) ?: continue
                if (valueObj.has("stringValue")) {
                    val str = valueObj.optString("stringValue").trim()
                    if (str.isNotEmpty()) return str
                } else if (valueObj.has("integerValue")) {
                    val str = valueObj.optString("integerValue").trim()
                    if (str.isNotEmpty()) return str
                }
            }
            return null
        }

        val rawVersionLabel = readRestString(
            "versionLabel",
            "version_label",
            "versionName",
            "version_name"
        ).orEmpty()

        val candidateVersions = listOf(
            readRestNumber("buildIndex"),
            readRestNumber("build_index"),
            readRestNumber("latestVersion"),
            readRestNumber("latest_version"),
            readRestNumber("latestBuild"),
            readRestNumber("latest_build"),
            readRestNumber("versionCode"),
            readRestNumber("version_code"),
            readRestNumber("version"),
            readRestNumber("buildNumber"),
            readRestNumber("build_number"),
            AndroidUpdateConfig.parseBuildIndexFromLabel(rawVersionLabel)
        )
        val versionNum = candidateVersions.maxOrNull() ?: 0

        val parsedLabelIndex = AndroidUpdateConfig.parseBuildIndexFromLabel(rawVersionLabel)
        val versionLabel = if (rawVersionLabel.isNotBlank() && parsedLabelIndex >= versionNum) {
            if (rawVersionLabel.startsWith("v", ignoreCase = true)) rawVersionLabel else "v$rawVersionLabel"
        } else {
            AndroidUpdateConfig.formatVersionLabelFromIndex(versionNum)
        }

        val fileName = readRestString(
            "fileName",
            "file_name",
            "apkFileName",
            "apk_file_name"
        )
        val rawApkUrl = readRestString(
            "apkUrl",
            "apk_url",
            "downloadUrl",
            "download_url",
            "url",
            "updateUrl",
            "update_url"
        )
        val resolvedApkUrl = rawApkUrl?.takeIf {
            it.startsWith("http://", ignoreCase = true) ||
                it.startsWith("https://", ignoreCase = true)
        } ?: fileName?.takeIf { it.isNotBlank() }?.let {
            "${OneClickCatalog.WEBSITE_BASE_URL.trimEnd('/')}/${it.trimStart('/')}"
        } ?: versionLabel.takeIf { it.isNotBlank() }?.let {
            val formatted = if (it.startsWith("v", ignoreCase = true)) it else "v$it"
            "${OneClickCatalog.WEBSITE_BASE_URL.trimEnd('/')}/OneClickInternet-$formatted.apk"
        } ?: OneClickCatalog.WEBSITE_BASE_URL

        val notes = readRestString(
            "message",
            "releaseNotes",
            "release_notes",
            "notes"
        ).orEmpty()

        return AndroidUpdateConfig(
            latestVersion = versionNum,
            versionLabel = versionLabel,
            apkUrl = resolvedApkUrl,
            releaseNotes = notes,
            errorMessage = null,
            checkedOnce = true
        )
    }

    private fun parseAndroidUpdateSnapshot(doc: DocumentSnapshot?): AndroidUpdateConfig {
        if (doc == null || !doc.exists()) {
            return AndroidUpdateConfig(
                latestVersion = 0,
                apkUrl = OneClickCatalog.WEBSITE_BASE_URL,
                checkedOnce = true
            )
        }

        val rawVersionLabel = readStringField(
            doc,
            "versionLabel",
            "version_label",
            "versionName",
            "version_name"
        ).orEmpty()

        val candidateVersions = listOf(
            parseAndroidVersionNumber(doc.get("buildIndex")) ?: 0,
            parseAndroidVersionNumber(doc.get("build_index")) ?: 0,
            parseAndroidVersionNumber(doc.get("latestVersion")) ?: 0,
            parseAndroidVersionNumber(doc.get("latest_version")) ?: 0,
            parseAndroidVersionNumber(doc.get("latestBuild")) ?: 0,
            parseAndroidVersionNumber(doc.get("latest_build")) ?: 0,
            parseAndroidVersionNumber(doc.get("versionCode")) ?: 0,
            parseAndroidVersionNumber(doc.get("version_code")) ?: 0,
            parseAndroidVersionNumber(doc.get("version")) ?: 0,
            parseAndroidVersionNumber(doc.get("buildNumber")) ?: 0,
            parseAndroidVersionNumber(doc.get("build_number")) ?: 0,
            AndroidUpdateConfig.parseBuildIndexFromLabel(rawVersionLabel)
        )
        val versionNum = candidateVersions.maxOrNull() ?: 0

        val parsedLabelIndex = AndroidUpdateConfig.parseBuildIndexFromLabel(rawVersionLabel)
        val versionLabel = if (rawVersionLabel.isNotBlank() && parsedLabelIndex >= versionNum) {
            if (rawVersionLabel.startsWith("v", ignoreCase = true)) rawVersionLabel else "v$rawVersionLabel"
        } else {
            AndroidUpdateConfig.formatVersionLabelFromIndex(versionNum)
        }

        val fileName = readStringField(
            doc,
            "fileName",
            "file_name",
            "apkFileName",
            "apk_file_name"
        )
        val rawApkUrl = readStringField(
            doc,
            "apkUrl",
            "apk_url",
            "downloadUrl",
            "download_url",
            "url",
            "updateUrl",
            "update_url"
        )
        val resolvedApkUrl = rawApkUrl?.takeIf {
            it.startsWith("http://", ignoreCase = true) ||
                it.startsWith("https://", ignoreCase = true)
        } ?: fileName?.takeIf { it.isNotBlank() }?.let {
            "${OneClickCatalog.WEBSITE_BASE_URL.trimEnd('/')}/${it.trimStart('/')}"
        } ?: versionLabel.takeIf { it.isNotBlank() }?.let {
            val formatted = if (it.startsWith("v", ignoreCase = true)) it else "v$it"
            "${OneClickCatalog.WEBSITE_BASE_URL.trimEnd('/')}/OneClickInternet-$formatted.apk"
        } ?: OneClickCatalog.WEBSITE_BASE_URL

        val notes = readStringField(
            doc,
            "message",
            "releaseNotes",
            "release_notes",
            "notes"
        ).orEmpty()

        return AndroidUpdateConfig(
            latestVersion = versionNum,
            versionLabel = versionLabel,
            apkUrl = resolvedApkUrl,
            releaseNotes = notes,
            errorMessage = null,
            checkedOnce = true
        )
    }

    private fun parseAndroidVersionNumber(raw: Any?): Int? {
        return when (raw) {
            is Number -> raw.toInt().takeIf { it > 0 }
            is String -> AndroidUpdateConfig.parseBuildIndexFromLabel(raw).takeIf { it > 0 }
            else -> null
        }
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
                                customerName = readStringField(doc, "customer_name", "customerName", "name").orEmpty(),
                                mobileNumber = readStringField(doc, "mobile", "mobile_number", "mobileNumber", "phone").orEmpty(),
                                issueType = readStringField(doc, "issue_type", "issueType", "subject") ?: "Support",
                                description = readStringField(doc, "description", "message").orEmpty(),
                                status = readStringField(doc, "status") ?: TicketStatus.OPEN.name,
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
        val cleanMobile = request.mobileNumber.filter(Char::isDigit).takeLast(10)
        val isRenewal = request.bookingType.contains("Renew", ignoreCase = true) ||
            request.trackingId.startsWith("RENEW/", ignoreCase = true)
        val trId = request.trackingId.ifBlank {
            if (isRenewal) "RENEW/${(100000..999999).random()}" else "NEWBOOK300/${(100000..999999).random()}"
        }
        val expectedDocId = trId.replace("/", "_")
        val docId = when {
            request.id.startsWith("NEWBOOK300_") || request.id.startsWith("RENEW_") -> request.id
            else -> expectedDocId
        }
        val snakeBookingType = if (isRenewal) "renewal" else "new_connection"
        val createdMs = if (request.createdAtMillis > 0L) request.createdAtMillis else System.currentTimeMillis()
        val createdIso = formatIsoUtc(createdMs)
        val resolvedUpi = request.upiId.ifBlank { OneClickCatalog.OFFICIAL_UPI_ID }

        val payload = hashMapOf<String, Any>(
            "id" to docId,
            "tracking_id" to trId,
            "customer_name" to request.fullName,
            "mobile" to cleanMobile,
            "email" to request.email,
            "address" to request.fullAddress,
            "pincode" to request.pinCode,
            "plan_name" to request.selectedPlanName,
            "amount" to request.amount,
            "booking_type" to snakeBookingType,
            "payment_status" to "PENDING",
            "status" to "Order Received",
            "source" to "Android App",
            "kyc_doc_type" to request.kycDocs.docType,
            "kyc_front_photo" to request.kycDocs.resolvedFront,
            "kyc_back_photo" to request.kycDocs.resolvedBack,
            "gps_location" to request.gpsLocation,
            "maps_url" to request.mapsUrl,
            "created_at" to createdIso,
            "created_at_ms" to createdMs,
            "updated_at" to createdIso,
            "utr" to request.bookingUtr,
            "utr_number" to request.bookingUtr,
            "upi_id" to resolvedUpi,
            "payment_method" to "UPI",
            "duration" to request.duration,
            "trackingId" to trId,
            "customerName" to request.fullName,
            "fullName" to request.fullName,
            "name" to request.fullName,
            "mobileNumber" to cleanMobile,
            "phone" to cleanMobile,
            "planName" to request.selectedPlanName,
            "plan" to request.selectedPlanName,
            "selectedPlanName" to request.selectedPlanName,
            "fullAddress" to request.fullAddress,
            "pinCode" to request.pinCode,
            "upiId" to resolvedUpi,
            "utrNumber" to request.bookingUtr,
            "bookingUtr" to request.bookingUtr,
            "paymentMethod" to "UPI",
            "bookingType" to snakeBookingType,
            "type" to snakeBookingType,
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
            "createdAtMillis" to createdMs,
            "createdAt" to FieldValue.serverTimestamp(),
            "timestamp" to FieldValue.serverTimestamp(),
            "updatedAt" to FieldValue.serverTimestamp()
        )
        request.latitude?.let { payload["latitude"] = it }
        request.longitude?.let { payload["longitude"] = it }
        return writeWithRestFallback(COLLECTION_BOOKINGS, docId, payload).map { docId }
    }

    suspend fun attachBookingUtr(bookingId: String, utrNumber: String, upiId: String = OneClickCatalog.OFFICIAL_UPI_ID): Result<Unit> {
        val cleanUtr = utrNumber.trim()
        val resolvedUpi = upiId.ifBlank { OneClickCatalog.OFFICIAL_UPI_ID }
        val nowIso = formatIsoUtc(System.currentTimeMillis())
        val update = mapOf(
            "utr" to cleanUtr,
            "utr_number" to cleanUtr,
            "utrNumber" to cleanUtr,
            "bookingUtr" to cleanUtr,
            "payment_method" to "UPI",
            "paymentMethod" to "UPI",
            "payment_status" to "PENDING",
            "upi_id" to resolvedUpi,
            "upiId" to resolvedUpi,
            "updated_at" to nowIso,
            "updatedAt" to FieldValue.serverTimestamp()
        )
        return writeWithRestFallback(COLLECTION_BOOKINGS, bookingId, update).map { Unit }
    }

    suspend fun updateBookingStatus(
        bookingId: String,
        status: ConnectionStatus,
        assignedTechnician: String? = null
    ): Result<Unit> {
        val statusStr = when (status) {
            ConnectionStatus.PENDING -> "Order Received"
            ConnectionStatus.APPROVED -> "Approved / Activated"
            ConnectionStatus.REJECTED -> "Rejected"
        }
        val paymentStatusStr = when (status) {
            ConnectionStatus.PENDING -> "PENDING"
            ConnectionStatus.APPROVED -> "VERIFIED"
            ConnectionStatus.REJECTED -> "REJECTED"
        }
        val nowMs = System.currentTimeMillis()
        val payload = hashMapOf<String, Any>(
            "status" to statusStr,
            "payment_status" to paymentStatusStr,
            "updated_at" to formatIsoUtc(nowMs),
            "updated_at_ms" to nowMs,
            "updatedAt" to FieldValue.serverTimestamp()
        )
        if (!assignedTechnician.isNullOrBlank()) {
            val tech = assignedTechnician.trim()
            payload["assigned_technician"] = tech
            payload["assignedTechnician"] = tech
            payload["technician"] = tech
        }
        val writeRes = writeWithRestFallback(COLLECTION_BOOKINGS, bookingId, payload)
        if (writeRes.isSuccess) {
            logAdminActivity("Booking $statusStr", "Booking #$bookingId updated to $statusStr", "Bookings")
        }
        return writeRes.map { Unit }
    }

    /**
     * Auto-converts an approved/activated booking from 'bookings' into an active subscriber
     * document in Firestore 'customers' (updating an existing subscriber if mobile matches),
     * and sets the booking status to "Approved / Activated".
     */
    suspend fun approveAndActivateBooking(
        booking: NewConnectionRequest,
        assignedTechnician: String = "Kalyan East Fiber Team"
    ): Result<CustomerAccountRecord> {
        val firestore = db ?: return Result.failure(IllegalStateException("Firestore unavailable"))
        return try {
            val cleanMobile = booking.mobileNumber.filter(Char::isDigit).takeLast(10)
            val cleanName = booking.fullName.trim().ifBlank { "Subscriber $cleanMobile" }
            val cleanEmail = booking.email.trim()
            val cleanAddress = booking.fullAddress.trim().ifBlank { "Kalyan East" }
            val cleanPin = booking.pinCode.filter(Char::isDigit).take(6)
                .takeIf { it.length == 6 } ?: OneClickCatalog.DEFAULT_PIN_CODE
            val cleanPlan = booking.selectedPlanName.trim().ifBlank { "100 Mbps Unlimited Fiber" }
            val planDays = extractDays(booking.duration, cleanPlan)
            val speedMbps = extractCustomerSpeed(cleanPlan).takeIf { it > 0 } ?: 100
            val expiryDate = OneClickCatalog.calculateExpiryDate(planDays)
            val nowMs = System.currentTimeMillis()
            val nowIso = formatIsoUtc(nowMs)

            // 1. Check if subscriber already exists in 'customers' by 10-digit mobile
            val customersCol = firestore.collection(COLLECTION_CUSTOMERS)
            var existingDoc: DocumentSnapshot? = null
            if (cleanMobile.length == 10) {
                val mobileVariants = listOf(cleanMobile, "+91$cleanMobile", "91$cleanMobile")
                for (field in listOf("mobile", "phone", "mobile_number", "mobileNumber")) {
                    val snap = customersCol.whereIn(field, mobileVariants).limit(1).get().await()
                    if (!snap.isEmpty) {
                        existingDoc = snap.documents.first()
                        break
                    }
                }
            }

            // 2. Determine docId & user_id (reuse existing or generate e.g. firstname_click)
            val resolvedUserId: String
            val targetDocId: String
            if (existingDoc != null) {
                targetDocId = existingDoc.id
                resolvedUserId = readStringField(existingDoc, "user_id", "customer_id", "customerId", "userId")
                    ?: existingDoc.id
            } else {
                val firstToken = cleanName
                    .split(Regex("\\s+"))
                    .firstOrNull()
                    .orEmpty()
                    .lowercase(Locale.ENGLISH)
                    .replace(Regex("[^a-z0-9]"), "")
                val baseUserId = when {
                    firstToken.length >= 2 -> "${firstToken}_click"
                    cleanMobile.length == 10 -> "user_${cleanMobile.takeLast(6)}_click"
                    booking.trackingId.isNotBlank() -> booking.trackingId.replace("/", "_").lowercase(Locale.ENGLISH)
                    else -> "oc_${nowMs % 1000000}_click"
                }
                val candidateSnap = customersCol.document(baseUserId).get().await()
                val candidateMobile = if (candidateSnap.exists()) {
                    readStringField(candidateSnap, "mobile", "phone", "mobile_number", "mobileNumber")
                        .orEmpty().filter(Char::isDigit).takeLast(10)
                } else {
                    ""
                }
                resolvedUserId = if (candidateSnap.exists() && candidateMobile.isNotBlank() && candidateMobile != cleanMobile) {
                    val suffix = cleanMobile.takeLast(4).ifBlank { (nowMs % 10000).toString() }
                    "${firstToken.ifBlank { "user" }}_${suffix}_click"
                } else {
                    baseUserId
                }
                targetDocId = resolvedUserId
            }

            // 3. Build receipt bill entry for this activation / renewal
            val invNo = booking.trackingId.ifBlank { "OC-${nowMs.toString().takeLast(6)}" }
            val billDate = formatMillisDate(nowMs)
            val refUtr = booking.bookingUtr.ifBlank { "Booking Activated" }
            val billEntry = mapOf(
                "invoice_number" to invNo,
                "invoiceNumber" to invNo,
                "plan_name" to cleanPlan,
                "planName" to cleanPlan,
                "amount" to booking.amount,
                "billing_date" to billDate,
                "billingDate" to billDate,
                "status" to "PAID",
                "utr_number" to refUtr,
                "utrNumber" to refUtr
            )

            // 4. Create or update subscriber in Firestore 'customers'
            val customerPayload = hashMapOf<String, Any>(
                // Exact website snake_case schema
                "id" to targetDocId,
                "user_id" to resolvedUserId,
                "customer_id" to resolvedUserId,
                "customer_name" to cleanName,
                "full_name" to cleanName,
                "mobile" to cleanMobile,
                "phone" to cleanMobile,
                "mobile_number" to cleanMobile,
                "email" to cleanEmail,
                "address" to cleanAddress,
                "full_address" to cleanAddress,
                "pincode" to cleanPin,
                "plan_name" to cleanPlan,
                "active_plan" to cleanPlan,
                "speed" to speedMbps,
                "speed_mbps" to speedMbps,
                "expiry_date" to expiryDate,
                "status" to "active",
                "tracking_id" to booking.trackingId,
                "source" to "Android NOC Activation",
                "bills" to FieldValue.arrayUnion(billEntry),
                "updated_at" to nowIso,
                "updated_at_ms" to nowMs,
                // Backwards-compatible camelCase aliases
                "customerId" to resolvedUserId,
                "userId" to resolvedUserId,
                "fullName" to cleanName,
                "name" to cleanName,
                "mobileNumber" to cleanMobile,
                "fullAddress" to cleanAddress,
                "pinCode" to cleanPin,
                "planName" to cleanPlan,
                "activePlan" to cleanPlan,
                "activePlanName" to cleanPlan,
                "plan" to cleanPlan,
                "speedMbps" to speedMbps,
                "expiryDate" to expiryDate,
                "expiry" to expiryDate,
                "updatedAt" to FieldValue.serverTimestamp()
            )
            if (existingDoc == null) {
                customerPayload["created_at"] = nowIso
                customerPayload["created_at_ms"] = nowMs
                customerPayload["createdAt"] = FieldValue.serverTimestamp()
            }
            customersCol.document(targetDocId)
                .set(customerPayload, SetOptions.merge())
                .await()

            // 5. Update booking in 'bookings' to "Approved / Activated"
            val tech = assignedTechnician.trim().ifBlank { "Kalyan East Fiber Team" }
            val bookingUpdate = hashMapOf<String, Any>(
                "status" to "Approved / Activated",
                "payment_status" to "VERIFIED",
                "activated_user_id" to resolvedUserId,
                "user_id" to resolvedUserId,
                "assigned_technician" to tech,
                "assignedTechnician" to tech,
                "technician" to tech,
                "updated_at" to nowIso,
                "updated_at_ms" to nowMs,
                "updatedAt" to FieldValue.serverTimestamp()
            )
            firestore.collection(COLLECTION_BOOKINGS).document(booking.id)
                .set(bookingUpdate, SetOptions.merge())
                .await()

            logAdminActivity(
                action = "Connection Activated",
                details = "$cleanName ($resolvedUserId) activated on $cleanPlan till $expiryDate (Tech: $tech)",
                category = "Customers"
            )

            val activatedRecord = CustomerAccountRecord(
                id = targetDocId,
                customerId = resolvedUserId,
                fullName = cleanName,
                mobileNumber = cleanMobile,
                email = cleanEmail,
                address = "$cleanAddress ($cleanPin)",
                activePlan = cleanPlan,
                speedMbps = speedMbps,
                expiryDate = expiryDate,
                status = "active",
                bills = listOf(
                    CustomerBillRecord(
                        invoiceNumber = invNo,
                        planName = cleanPlan,
                        amount = booking.amount,
                        billingDate = billDate,
                        status = "PAID",
                        utrNumber = refUtr
                    )
                ),
                pinCode = cleanPin,
                updatedAtMillis = nowMs
            )
            Result.success(activatedRecord)
        } catch (e: Exception) {
            Log.w(TAG, "Failed approving & activating booking ${booking.id}", e)
            Result.failure(e)
        }
    }

    suspend fun upsertCustomer(customer: CustomerAccountRecord): Result<String> {
        val docId = customer.id.ifBlank {
            customer.customerId.trim().ifBlank { "OC${System.currentTimeMillis() % 1000000}" }
        }
        val cleanMobile = customer.mobileNumber.filter(Char::isDigit).takeLast(10)
        val custId = customer.customerId.trim().ifBlank { docId }
        val nowMs = System.currentTimeMillis()
        val nowIso = formatIsoUtc(nowMs)
        val cleanName = customer.fullName.trim()
        val cleanAddress = customer.address.trim()
        val cleanArea = customer.area.trim()
        val cleanPlan = customer.activePlan.trim()
        val cleanExpiry = customer.expiryDate.trim()
        val cleanStatus = customer.status.trim().ifBlank { "Active" }
        val extractedPin = customer.pinCode.trim().takeIf { it.length == 6 }
            ?: Regex("\\b\\d{6}\\b").find(cleanAddress)?.value
            ?: OneClickCatalog.DEFAULT_PIN_CODE

        val payload = hashMapOf<String, Any>(
            "id" to docId,
            "customer_id" to custId,
            "user_id" to custId,
            "full_name" to cleanName,
            "customer_name" to cleanName,
            "mobile" to cleanMobile,
            "phone" to cleanMobile,
            "mobile_number" to cleanMobile,
            "email" to customer.email.trim(),
            "address" to cleanAddress,
            "full_address" to cleanAddress,
            "area" to cleanArea,
            "pincode" to extractedPin,
            "plan_name" to cleanPlan,
            "active_plan" to cleanPlan,
            "speed" to customer.speedMbps,
            "speed_mbps" to customer.speedMbps,
            "expiry_date" to cleanExpiry,
            "status" to cleanStatus,
            "updated_at" to nowIso,
            "updated_at_ms" to nowMs,
            "customerId" to custId,
            "userId" to custId,
            "fullName" to cleanName,
            "name" to cleanName,
            "mobileNumber" to cleanMobile,
            "fullAddress" to cleanAddress,
            "pinCode" to extractedPin,
            "planName" to cleanPlan,
            "activePlan" to cleanPlan,
            "activePlanName" to cleanPlan,
            "plan" to cleanPlan,
            "speedMbps" to customer.speedMbps,
            "expiryDate" to cleanExpiry,
            "expiry" to cleanExpiry,
            "updatedAt" to FieldValue.serverTimestamp()
        )
        if (customer.id.isBlank()) {
            payload["created_at"] = nowIso
            payload["created_at_ms"] = nowMs
            payload["createdAt"] = FieldValue.serverTimestamp()
        }
        val res = writeWithRestFallback(COLLECTION_CUSTOMERS, docId, payload)
        if (res.isSuccess) {
            logAdminActivity(
                action = if (customer.id.isBlank()) "Customer Added" else "Customer Updated",
                details = "$cleanName ($custId) • ${customer.speedMbps} Mbps • $cleanStatus",
                category = "Customers"
            )
        }
        return res.map { docId }
    }

    suspend fun updateCustomerStatus(docId: String, status: String): Result<Unit> {
        val payload = mapOf(
            "status" to status,
            "updated_at" to formatIsoUtc(System.currentTimeMillis()),
            "updatedAt" to FieldValue.serverTimestamp()
        )
        val res = writeWithRestFallback(COLLECTION_CUSTOMERS, docId, payload)
        if (res.isSuccess) {
            logAdminActivity("Customer Status Changed", "Customer $docId marked $status", "Customers")
        }
        return res.map { Unit }
    }

    suspend fun renewCustomer(
        customer: CustomerAccountRecord,
        planName: String,
        speedMbps: Int,
        newExpiryDate: String,
        amount: Double,
        method: String,
        utr: String
    ): Result<Unit> {
        val docId = customer.id.ifBlank { customer.customerId }
        val nowMs = System.currentTimeMillis()
        val invNo = "OC-${nowMs.toString().takeLast(6)}"
        val billDate = formatMillisDate(nowMs)
        val refUtr = utr.ifBlank { method }
        val billEntry = mapOf(
            "invoice_number" to invNo,
            "invoiceNumber" to invNo,
            "plan_name" to planName,
            "planName" to planName,
            "amount" to amount,
            "billing_date" to billDate,
            "billingDate" to billDate,
            "status" to "PAID",
            "utr_number" to refUtr,
            "utrNumber" to refUtr
        )
        val sdkUpdate = mapOf(
            "plan_name" to planName,
            "active_plan" to planName,
            "activePlan" to planName,
            "activePlanName" to planName,
            "plan" to planName,
            "speed_mbps" to speedMbps,
            "speedMbps" to speedMbps,
            "speed" to speedMbps,
            "expiry_date" to newExpiryDate,
            "expiryDate" to newExpiryDate,
            "expiry" to newExpiryDate,
            "status" to "Active",
            "bills" to FieldValue.arrayUnion(billEntry),
            "updated_at" to formatIsoUtc(nowMs),
            "updatedAt" to FieldValue.serverTimestamp()
        )
        val restUpdate = sdkUpdate.filterKeys { it != "bills" }
        val firestore = db
        val sdkOk = if (firestore != null) {
            try {
                withTimeoutOrNull(4500L) {
                    firestore.collection(COLLECTION_CUSTOMERS).document(docId)
                        .set(sdkUpdate, SetOptions.merge())
                        .await()
                    true
                } ?: false
            } catch (_: Exception) {
                false
            }
        } else false

        val writeRes = if (sdkOk) {
            Result.success(docId)
        } else {
            patchDocumentViaRest(COLLECTION_CUSTOMERS, docId, restUpdate)
        }
        if (writeRes.isFailure) {
            return Result.failure(writeRes.exceptionOrNull() ?: IllegalStateException("Renewal failed"))
        }

        savePaymentRecord(
            NocPaymentRecord(
                customerId = customer.customerId,
                customerName = customer.fullName,
                mobile = customer.mobileNumber,
                planName = planName,
                amount = amount,
                method = method,
                utr = utr,
                status = "Verified",
                source = "Android NOC Renewal"
            )
        )
        logAdminActivity(
            action = "Customer Renewed",
            details = "${customer.fullName} renewed $planName (₹${amount.toInt()}) till $newExpiryDate",
            category = "Billing"
        )
        return Result.success(Unit)
    }

    suspend fun savePaymentRecord(payment: NocPaymentRecord): Result<String> {
        val cleanMobile = payment.mobile.filter(Char::isDigit).takeLast(10)
        val createdMs = if (payment.createdAtMillis > 0L) payment.createdAtMillis else System.currentTimeMillis()
        val createdIso = formatIsoUtc(createdMs)
        val cleanName = payment.customerName.trim()
        val cleanUtr = payment.utr.trim()
        val docId = payment.id.ifBlank { "pay_${createdMs}_${(100..999).random()}" }
        val payload = hashMapOf<String, Any>(
            "id" to docId,
            "customer_id" to payment.customerId,
            "customerId" to payment.customerId,
            "customer_name" to cleanName,
            "customerName" to cleanName,
            "name" to cleanName,
            "mobile" to cleanMobile,
            "mobile_number" to cleanMobile,
            "mobileNumber" to cleanMobile,
            "plan_name" to payment.planName,
            "planName" to payment.planName,
            "plan" to payment.planName,
            "amount" to payment.amount,
            "method" to payment.method,
            "payment_method" to payment.method,
            "paymentMethod" to payment.method,
            "utr" to cleanUtr,
            "utr_number" to cleanUtr,
            "utrNumber" to cleanUtr,
            "status" to payment.status,
            "payment_status" to payment.status.uppercase(Locale.ENGLISH),
            "source" to payment.source,
            "linked_booking_id" to payment.linkedBookingId,
            "linkedBookingId" to payment.linkedBookingId,
            "notes" to payment.notes,
            "created_at" to createdIso,
            "created_at_ms" to createdMs,
            "createdAtMillis" to createdMs,
            "createdAt" to FieldValue.serverTimestamp(),
            "timestamp" to FieldValue.serverTimestamp(),
            "updated_at" to createdIso,
            "updatedAt" to FieldValue.serverTimestamp()
        )
        val res = writeWithRestFallback(COLLECTION_PAYMENTS, docId, payload)
        if (res.isSuccess) {
            logAdminActivity(
                action = "Payment Recorded (${payment.method})",
                details = "$cleanName • ₹${payment.amount.toInt()} • ${payment.status}",
                category = "Billing"
            )
        }
        return res.map { docId }
    }

    suspend fun updatePaymentRecordStatus(paymentId: String, status: String): Result<Unit> {
        val payload = mapOf(
            "status" to status,
            "payment_status" to status.uppercase(Locale.ENGLISH),
            "updated_at" to formatIsoUtc(System.currentTimeMillis()),
            "updatedAt" to FieldValue.serverTimestamp()
        )
        val res = writeWithRestFallback(COLLECTION_PAYMENTS, paymentId, payload)
        if (res.isSuccess) {
            logAdminActivity("Payment $status", "Payment #$paymentId marked $status", "Billing")
        }
        return res.map { Unit }
    }

    suspend fun saveTechnicianJob(job: NocTechJob): Result<String> {
        val createdMs = if (job.createdAtMillis > 0L) job.createdAtMillis else System.currentTimeMillis()
        val createdIso = formatIsoUtc(createdMs)
        val docId = job.id.ifBlank { "job_${createdMs}_${(100..999).random()}" }
        val cleanName = job.customerName.trim()
        val cleanMobile = job.mobile.filter(Char::isDigit).takeLast(10)
        val payload = mapOf(
            "id" to docId,
            "customer_name" to cleanName,
            "customerName" to cleanName,
            "mobile" to cleanMobile,
            "address" to job.address.trim(),
            "job_type" to job.jobType.trim(),
            "jobType" to job.jobType.trim(),
            "technician_name" to job.technicianName.trim(),
            "technicianName" to job.technicianName.trim(),
            "status" to job.status,
            "notes" to job.notes.trim(),
            "linked_ref_id" to job.linkedRefId,
            "linkedRefId" to job.linkedRefId,
            "created_at" to createdIso,
            "created_at_ms" to createdMs,
            "createdAtMillis" to createdMs,
            "createdAt" to FieldValue.serverTimestamp(),
            "updated_at" to createdIso,
            "updatedAt" to FieldValue.serverTimestamp()
        )
        val res = writeWithRestFallback(COLLECTION_TECH_JOBS, docId, payload)
        if (res.isSuccess) {
            logAdminActivity("Technician Job ${job.status}", "${job.jobType} for $cleanName (${job.technicianName})", "Operations")
        }
        return res.map { docId }
    }

    suspend fun updateTechnicianJobStatus(jobId: String, status: String): Result<Unit> {
        val payload = mapOf(
            "status" to status,
            "updated_at" to formatIsoUtc(System.currentTimeMillis()),
            "updatedAt" to FieldValue.serverTimestamp()
        )
        val res = writeWithRestFallback(COLLECTION_TECH_JOBS, jobId, payload)
        if (res.isSuccess) {
            logAdminActivity("Tech Job Updated", "Job #$jobId marked $status", "Operations")
        }
        return res.map { Unit }
    }

    suspend fun logAdminActivity(action: String, details: String, category: String = "NOC"): Result<Unit> {
        val now = System.currentTimeMillis()
        val nowIso = formatIsoUtc(now)
        val payload = mapOf(
            "action" to action,
            "actor" to "oneclicknet (Android NOC)",
            "details" to details,
            "category" to category,
            "source" to "Android App",
            "created_at" to nowIso,
            "created_at_ms" to now,
            "createdAtMillis" to now,
            "createdAt" to FieldValue.serverTimestamp(),
            "timestamp" to FieldValue.serverTimestamp()
        )
        val firestore = db
        if (firestore != null) {
            try {
                val ok = withTimeoutOrNull(3000L) {
                    firestore.collection(COLLECTION_ACTIVITY_LOGS).add(payload).await()
                    true
                }
                if (ok == true) return Result.success(Unit)
            } catch (_: Exception) {}
        }
        addDocumentViaRest(COLLECTION_ACTIVITY_LOGS, payload)
        return Result.success(Unit)
    }

    suspend fun upsertPlanRates(pkg: FiberPlanPackage, bonusDays: Int = 0): Result<Unit> {
        val m1 = pkg.rates.firstOrNull { it.days == 30 }?.totalPrice ?: 500
        val m6 = pkg.rates.firstOrNull { it.days == 180 }?.totalPrice ?: 2200
        val m12 = pkg.rates.firstOrNull { it.days == 365 }?.totalPrice ?: 4100
        val m24 = pkg.rates.firstOrNull { it.days == 730 }?.totalPrice ?: 7600
        val ratesPayload = pkg.rates.map { r ->
            mapOf(
                "short_cycle_label" to r.shortCycleLabel,
                "shortCycleLabel" to r.shortCycleLabel,
                "days" to r.days,
                "validity_days" to r.days,
                "cycle_label" to r.cycleLabel,
                "cycleLabel" to r.cycleLabel,
                "total_price" to r.totalPrice,
                "totalPrice" to r.totalPrice,
                "price" to r.totalPrice,
                "per_month_note" to r.perMonthNote,
                "perMonthNote" to r.perMonthNote,
                "save_tag" to (r.saveTag ?: ""),
                "saveTag" to (r.saveTag ?: "")
            )
        }
        val nowIso = formatIsoUtc(System.currentTimeMillis())
        val payload = mapOf(
            "id" to pkg.id,
            "speed_mbps" to pkg.speedMbps,
            "speedMbps" to pkg.speedMbps,
            "speed" to pkg.speedMbps,
            "plan_name" to pkg.title,
            "title" to pkg.title,
            "name" to pkg.title,
            "tagline" to pkg.tagline,
            "accent_hex" to pkg.accentHex,
            "accentHex" to pkg.accentHex,
            "is_popular" to pkg.popular,
            "popular" to pkg.popular,
            "monthly_price" to m1,
            "monthlyPrice" to m1,
            "price_1m" to m1,
            "price1M" to m1,
            "price_6m" to m6,
            "price6M" to m6,
            "price_12m" to m12,
            "price12M" to m12,
            "price_24m" to m24,
            "price24M" to m24,
            "bonus_days" to bonusDays,
            "bonusDays" to bonusDays,
            "rates" to ratesPayload,
            "updated_at" to nowIso,
            "updatedAt" to FieldValue.serverTimestamp()
        )
        val res = writeWithRestFallback(COLLECTION_PLANS, pkg.id, payload)
        if (res.isSuccess) {
            logAdminActivity("Plan Rates Updated", "${pkg.speedMbps} Mbps (1M ₹$m1 / 12M ₹$m12, +${bonusDays}d bonus)", "Plans")
        }
        return res.map { Unit }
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
        val docId = alert.id.ifBlank { "notice_${System.currentTimeMillis()}" }
        val createdMs = if (alert.createdAtMillis > 0L) alert.createdAtMillis else System.currentTimeMillis()
        val createdIso = formatIsoUtc(createdMs)
        val isLive = alert.isActive && alert.status.equals("active", ignoreCase = true)
        val typeSlug = ServiceAlertTemplates.toTypeSlug(alert.noticeType)
        val startIso = if (alert.startTimeMillis > 0L) formatIsoUtc(alert.startTimeMillis) else createdIso
        val endIso = if (alert.endTimeMillis > 0L) formatIsoUtc(alert.endTimeMillis) else ""
        val payload = hashMapOf<String, Any>(
            "id" to docId,
            "title" to alert.title,
            "titleEn" to alert.title,
            "title_en" to alert.title,
            "body" to alert.body,
            "bodyEn" to alert.body,
            "body_en" to alert.body,
            "message" to alert.body,
            "messageEn" to alert.body,
            "message_en" to alert.body,
            "titleHi" to alert.titleHi,
            "title_hi" to alert.titleHi,
            "bodyHi" to alert.bodyHi,
            "body_hi" to alert.bodyHi,
            "message_hi" to alert.bodyHi,
            "titleMr" to alert.titleMr,
            "title_mr" to alert.titleMr,
            "bodyMr" to alert.bodyMr,
            "body_mr" to alert.bodyMr,
            "messageMr" to alert.bodyMr,
            "message_mr" to alert.bodyMr,
            "category" to alert.category,
            "type" to typeSlug,
            "noticeType" to alert.noticeType,
            "notice_type" to typeSlug,
            "issueCategory" to alert.issueCategory,
            "issue_category" to alert.issueCategory,
            "priority" to alert.priority,
            "severity" to alert.priority,
            "status" to alert.status,
            "is_active" to isLive,
            "active" to isLive,
            "isActive" to isLive,
            "targetAudience" to alert.targetAudienceType,
            "targetAudienceType" to alert.targetAudienceType,
            "target_audience_type" to alert.targetAudienceType,
            "targetAreas" to alert.targetAreas,
            "target_areas" to alert.targetAreas,
            "targetCustomerIds" to alert.targetCustomerIds,
            "target_customer_ids" to alert.targetCustomerIds,
            "startTime" to startIso,
            "startTimeMillis" to alert.startTimeMillis,
            "start_time_ms" to alert.startTimeMillis,
            "estRestorationMillis" to alert.estRestorationMillis,
            "est_restoration_ms" to alert.estRestorationMillis,
            "endTime" to endIso,
            "endTimeMillis" to alert.endTimeMillis,
            "end_time_ms" to alert.endTimeMillis,
            "pushSent" to alert.pushSent,
            "push_sent" to alert.pushSent,
            "source" to "Android App",
            "created_at" to createdIso,
            "created_at_ms" to createdMs,
            "createdAtMillis" to createdMs,
            "createdAt" to FieldValue.serverTimestamp(),
            "timestamp" to FieldValue.serverTimestamp()
        )
        val res = writeWithRestFallback(COLLECTION_NOTICES, docId, payload)
        if (res.isFailure) return res
        try {
            writeWithRestFallback(COLLECTION_NETWORK_ALERTS, docId, payload)
        } catch (e: Exception) {
            Log.w(TAG, "Optional sync to network_alerts failed (notices succeeded)", e)
        }
        logAdminActivity(
            action = "Service Notice (${alert.status.uppercase(Locale.ENGLISH)})",
            details = "${alert.priority} • ${alert.title}",
            category = "Alerts"
        )
        return Result.success(docId)
    }

    suspend fun updateNoticeStatus(noticeId: String, newStatus: String, isActive: Boolean): Result<Unit> {
        val nowMs = System.currentTimeMillis()
        val update = mapOf(
            "status" to newStatus,
            "is_active" to isActive,
            "active" to isActive,
            "isActive" to isActive,
            "updated_at" to formatIsoUtc(nowMs),
            "updated_at_ms" to nowMs,
            "updatedAt" to FieldValue.serverTimestamp()
        )
        val res = writeWithRestFallback(COLLECTION_NOTICES, noticeId, update)
        if (res.isFailure) return res.map { Unit }
        try {
            writeWithRestFallback(COLLECTION_NETWORK_ALERTS, noticeId, update)
        } catch (_: Exception) {}
        logAdminActivity("Notice Updated", "Notice #$noticeId -> $newStatus (active=$isActive)", "Alerts")
        return Result.success(Unit)
    }

    suspend fun deleteNotice(noticeId: String): Result<Unit> {
        val res = deleteWithRestFallback(COLLECTION_NOTICES, noticeId)
        if (res.isSuccess) {
            try {
                deleteWithRestFallback(COLLECTION_NETWORK_ALERTS, noticeId)
            } catch (_: Exception) {}
            logAdminActivity("Notice Deleted", "Removed notice #$noticeId from Firestore", "Alerts")
        }
        return res
    }

    suspend fun setTopBannerEnabled(enabled: Boolean): Result<Unit> {
        val nowMs = System.currentTimeMillis()
        val payload = mapOf(
            "showTopBanner" to enabled,
            "show_top_banner" to enabled,
            "isEnabled" to enabled,
            "is_enabled" to enabled,
            "enabled" to enabled,
            "topBannerEnabled" to enabled,
            "top_banner_enabled" to enabled,
            "bannerEnabled" to enabled,
            "banner_enabled" to enabled,
            "showBanner" to enabled,
            "updatedBy" to "NOC Admin",
            "updated_at" to formatIsoUtc(nowMs),
            "updated_at_ms" to nowMs,
            "updatedAt" to FieldValue.serverTimestamp()
        )
        val res = writeWithRestFallback(COLLECTION_APP_CONFIG, DOC_BANNER_SETTINGS, payload)
        if (res.isSuccess) {
            logAdminActivity(
                action = "Top Banner ${if (enabled) "Enabled" else "Disabled"}",
                details = "Synced across Web + Android APK + iPhone via app_config/banner_settings",
                category = "Alerts"
            )
        }
        return res.map { Unit }
    }

    suspend fun fetchDeviceTokens(): List<String> {
        val firestore = db
        if (firestore != null) {
            try {
                val snap = withTimeoutOrNull(4500L) { firestore.collection(COLLECTION_DEVICE_TOKENS).get().await() }
                if (snap != null) {
                    return snap.documents.mapNotNull { doc ->
                        readStringField(doc, "token", "fcmToken", "fcm_token")
                    }.distinct()
                }
            } catch (e: Exception) {
                Log.w(TAG, "fetchDeviceTokens failed", e)
            }
        }
        return emptyList()
    }

    suspend fun updateSiteSettings(settings: SiteSettings): Result<Unit> {
        val nowIso = formatIsoUtc(System.currentTimeMillis())
        val payload = mapOf(
            "support_phone" to settings.supportPhone.trim(),
            "supportPhone" to settings.supportPhone.trim(),
            "phone" to settings.supportPhone.trim(),
            "whatsapp_number" to settings.whatsappNumber.trim(),
            "whatsappNumber" to settings.whatsappNumber.trim(),
            "whatsapp" to settings.whatsappNumber.trim(),
            "upi_id" to settings.upiId.trim(),
            "upiId" to settings.upiId.trim(),
            "booking_fee" to settings.bookingFee,
            "bookingFee" to settings.bookingFee,
            "google_review_url" to settings.googleReviewUrl.trim(),
            "googleReviewUrl" to settings.googleReviewUrl.trim(),
            "default_pin" to settings.defaultPinCode.trim(),
            "defaultPinCode" to settings.defaultPinCode.trim(),
            "serviceable_pins" to settings.serviceablePins.toList(),
            "serviceablePins" to settings.serviceablePins.toList(),
            "hero_subtitle" to settings.heroSubtitle.trim(),
            "heroSubtitle" to settings.heroSubtitle.trim(),
            "latest_apk_url" to settings.latestApkUrl.trim(),
            "latestApkUrl" to settings.latestApkUrl.trim(),
            "updated_at" to nowIso,
            "updatedAt" to FieldValue.serverTimestamp()
        )
        val res = writeWithRestFallback(COLLECTION_SETTINGS, "general", payload)
        if (res.isSuccess) {
            logAdminActivity("Website Settings Updated", "UPI: ${settings.upiId} • Fee: ₹${settings.bookingFee.toInt()}", "Settings")
        }
        return res.map { Unit }
    }

    suspend fun savePaytmConfig(config: NocPaytmConfig): Result<Unit> {
        val nowIso = formatIsoUtc(System.currentTimeMillis())
        val cleanUpi = config.upiId.trim().ifBlank { OneClickCatalog.OFFICIAL_UPI_ID }
        val payload = mapOf(
            "merchant_id" to config.merchantId.trim(),
            "merchantId" to config.merchantId.trim(),
            "mid" to config.merchantId.trim(),
            "merchant_key_hint" to config.merchantKeyHint.trim(),
            "merchantKeyHint" to config.merchantKeyHint.trim(),
            "upi_id" to cleanUpi,
            "upiId" to cleanUpi,
            "merchant_name" to config.merchantName.trim(),
            "merchantName" to config.merchantName.trim(),
            "environment" to config.environment,
            "callback_url" to config.callbackUrl.trim(),
            "callbackUrl" to config.callbackUrl.trim(),
            "is_enabled" to config.isEnabled,
            "isEnabled" to config.isEnabled,
            "updated_at" to nowIso,
            "updatedAt" to FieldValue.serverTimestamp()
        )
        val res = writeWithRestFallback(COLLECTION_SETTINGS, "paytm", payload)
        if (res.isFailure) return res.map { Unit }
        writeWithRestFallback(
            COLLECTION_SETTINGS,
            "general",
            mapOf("upi_id" to cleanUpi, "upiId" to cleanUpi, "updated_at" to nowIso)
        )
        logAdminActivity("Paytm Gateway Updated", "MID: ${config.merchantId.ifBlank { "UPI Direct" }} • UPI: $cleanUpi (${config.environment})", "Paytm")
        return Result.success(Unit)
    }

    suspend fun upsertOperatorAccount(account: NocOperatorAccount): Result<String> {
        val cleanUser = account.username.trim().lowercase(Locale.ENGLISH)
        val docId = account.id.ifBlank { "op_$cleanUser" }
        val nowMs = System.currentTimeMillis()
        val nowIso = formatIsoUtc(nowMs)
        val payload = hashMapOf<String, Any>(
            "id" to docId,
            "username" to cleanUser,
            "full_name" to account.fullName.trim().ifBlank { cleanUser },
            "fullName" to account.fullName.trim().ifBlank { cleanUser },
            "role" to account.role,
            "mobile" to account.mobile.filter(Char::isDigit).takeLast(10),
            "is_active" to account.isActive,
            "isActive" to account.isActive,
            "updated_at" to nowIso,
            "updatedAt" to FieldValue.serverTimestamp()
        )
        if (account.password.isNotBlank()) {
            payload["password"] = account.password.trim()
        }
        if (account.id.isBlank()) {
            payload["created_at"] = nowIso
            payload["created_at_ms"] = nowMs
            payload["createdAt"] = FieldValue.serverTimestamp()
        }
        val res = writeWithRestFallback(COLLECTION_OPERATOR_ACCOUNTS, docId, payload)
        if (res.isSuccess) {
            logAdminActivity("Operator Saved", "${account.fullName.ifBlank { cleanUser }} ($cleanUser) • ${account.role}", "Operators")
        }
        return res.map { docId }
    }

    suspend fun toggleOperatorAccountActive(operatorId: String, isActive: Boolean): Result<Unit> {
        val payload = mapOf(
            "is_active" to isActive,
            "isActive" to isActive,
            "updated_at" to formatIsoUtc(System.currentTimeMillis()),
            "updatedAt" to FieldValue.serverTimestamp()
        )
        val res = writeWithRestFallback(COLLECTION_OPERATOR_ACCOUNTS, operatorId, payload)
        if (res.isSuccess) {
            logAdminActivity("Operator Status Updated", "Operator $operatorId active=$isActive", "Operators")
        }
        return res.map { Unit }
    }

    suspend fun deleteOperatorAccount(operatorId: String): Result<Unit> {
        val res = deleteWithRestFallback(COLLECTION_OPERATOR_ACCOUNTS, operatorId)
        if (res.isSuccess) {
            logAdminActivity("Operator Removed", "Removed operator $operatorId", "Operators")
        }
        return res
    }

    suspend fun saveOwnerVerificationConfig(config: NocOwnerVerificationConfig): Result<Unit> {
        val nowIso = formatIsoUtc(System.currentTimeMillis())
        val payload = mapOf(
            "owner_name" to config.ownerName.trim(),
            "ownerName" to config.ownerName.trim(),
            "owner_email" to config.ownerEmail.trim(),
            "ownerEmail" to config.ownerEmail.trim(),
            "owner_mobile" to config.ownerMobile.filter(Char::isDigit).takeLast(10),
            "ownerMobile" to config.ownerMobile.filter(Char::isDigit).takeLast(10),
            "require_otp_plan_changes" to config.requireOtpForPlanChanges,
            "requireOtpForPlanChanges" to config.requireOtpForPlanChanges,
            "require_otp_refunds" to config.requireOtpForRefunds,
            "requireOtpForRefunds" to config.requireOtpForRefunds,
            "daily_digest_enabled" to config.dailyDigestEnabled,
            "dailyDigestEnabled" to config.dailyDigestEnabled,
            "last_verified_at" to config.lastVerifiedAt,
            "lastVerifiedAt" to config.lastVerifiedAt,
            "updated_at" to nowIso,
            "updatedAt" to FieldValue.serverTimestamp()
        )
        val res = writeWithRestFallback(COLLECTION_SETTINGS, "owner_verification", payload)
        if (res.isSuccess) {
            logAdminActivity("Owner Verification Updated", "Owner: ${config.ownerName} (${config.ownerEmail})", "Security")
        }
        return res.map { Unit }
    }

    suspend fun updateAdminPassword(newPassword: String): Result<Unit> {
        val nowIso = formatIsoUtc(System.currentTimeMillis())
        val cleanPass = newPassword.trim()
        val payload = mapOf(
            "operator_username" to "oneclicknet",
            "operator_password" to cleanPass,
            "admin_password" to cleanPass,
            "password" to cleanPass,
            "updated_at" to nowIso,
            "updatedAt" to FieldValue.serverTimestamp()
        )
        val res = writeWithRestFallback(COLLECTION_SETTINGS, "admin_auth", payload)
        if (res.isSuccess) {
            logAdminActivity("Operator Password Changed", "NOC master operator password updated", "Security")
        }
        return res.map { Unit }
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

            // 2. Query indexed fields: customer_id, user_id, customerId, userId, id, username (including case variants)
            val idCandidates = listOf(clean, cleanLower, cleanUpper).distinct()
            val idFields = listOf("customer_id", "user_id", "customerId", "userId", "id", "username")
            for (field in idFields) {
                val snap = col.whereIn(field, idCandidates).limit(1).get().await()
                if (!snap.isEmpty) {
                    return Result.success(enrichCustomerBills(firestore, parseCustomerDoc(snap.documents.first())))
                }
            }

            // 2b. Indexed email lookup when user enters an email address
            if (clean.contains("@")) {
                val emailCandidates = listOf(clean, cleanLower).distinct()
                for (field in listOf("email", "email_id", "customer_email", "user_email")) {
                    val snap = col.whereIn(field, emailCandidates).limit(1).get().await()
                    if (!snap.isEmpty) {
                        return Result.success(enrichCustomerBills(firestore, parseCustomerDoc(snap.documents.first())))
                    }
                }
            }

            // 3. Query by mobile / phone / mobile_number / mobileNumber / contact / whatsapp
            if (tenDigits.length == 10) {
                val mobileCandidates = listOf(tenDigits, "+91$tenDigits", "91$tenDigits", "0$tenDigits")
                for (field in listOf("mobile", "phone", "mobile_number", "mobileNumber", "contact", "whatsapp")) {
                    val snap = col.whereIn(field, mobileCandidates).limit(1).get().await()
                    if (!snap.isEmpty) {
                        return Result.success(enrichCustomerBills(firestore, parseCustomerDoc(snap.documents.first())))
                    }
                }
            }

            // 4. Uncapped case-insensitive scan across entire 'customers' collection (all 192+ subscribers)
            val allCustomers = col.get().await()
            val matchedDoc = allCustomers.documents.firstOrNull { doc ->
                val candidates = listOfNotNull(
                    doc.id,
                    readStringField(doc, "customer_id"),
                    readStringField(doc, "user_id"),
                    readStringField(doc, "customerId"),
                    readStringField(doc, "userId"),
                    readStringField(doc, "id"),
                    readStringField(doc, "username"),
                    readStringField(doc, "email"),
                    readStringField(doc, "email_id"),
                    readStringField(doc, "customer_email"),
                    readStringField(doc, "user_email"),
                    readStringField(doc, "tracking_id"),
                    readStringField(doc, "full_name"),
                    readStringField(doc, "customer_name"),
                    readStringField(doc, "name")
                )
                val idMatch = candidates.any { it.trim().equals(clean, ignoreCase = true) }
                val mobileMatch = if (tenDigits.length == 10) {
                    listOf("mobile", "phone", "mobile_number", "mobileNumber", "contact", "whatsapp").any { key ->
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

            // 5. Unified Booking Lookup: search 'bookings' by Tracking ID (NEWBOOK300/XXXXXX, RENEW/XXXXXX), doc ID, Email, OR 10-digit mobile
            val bookingsCol = firestore.collection(COLLECTION_BOOKINGS)
            val matchedBookings = mutableListOf<NewConnectionRequest>()

            // 5a. Direct booking doc ID lookup (handles NEWBOOK300/XXXXXX -> NEWBOOK300_XXXXXX)
            val normalizedDocId = clean.replace("/", "_")
            for (candDocId in listOf(clean, normalizedDocId, cleanUpper, normalizedDocId.uppercase(Locale.ENGLISH)).distinct()) {
                val directBooking = bookingsCol.document(candDocId).get().await()
                if (directBooking.exists()) {
                    parseBookingDoc(directBooking)?.let { matchedBookings.add(it) }
                    break
                }
            }

            // 5b. Indexed tracking_id / trackingId lookup
            if (matchedBookings.isEmpty()) {
                val trackCandidates = listOf(clean, cleanUpper, clean.replace("_", "/"), cleanUpper.replace("_", "/")).distinct()
                for (field in listOf("tracking_id", "trackingId")) {
                    val snap = bookingsCol.whereIn(field, trackCandidates).limit(5).get().await()
                    if (!snap.isEmpty) {
                        matchedBookings.addAll(snap.documents.mapNotNull { parseBookingDoc(it) })
                        break
                    }
                }
            }

            // 5b2. Indexed email lookup in 'bookings'
            if (matchedBookings.isEmpty() && clean.contains("@")) {
                val emailCandidates = listOf(clean, cleanLower).distinct()
                for (field in listOf("email", "customer_email")) {
                    val snap = bookingsCol.whereIn(field, emailCandidates).limit(10).get().await()
                    if (!snap.isEmpty) {
                        matchedBookings.addAll(snap.documents.mapNotNull { parseBookingDoc(it) })
                        break
                    }
                }
            }

            // 5c. Indexed mobile lookup in 'bookings'
            if (matchedBookings.isEmpty() && tenDigits.length == 10) {
                val mobileCandidates = listOf(tenDigits, "+91$tenDigits", "91$tenDigits", "0$tenDigits")
                for (field in listOf("mobile", "mobileNumber", "phone")) {
                    val snap = bookingsCol.whereIn(field, mobileCandidates).limit(10).get().await()
                    if (!snap.isEmpty) {
                        matchedBookings.addAll(snap.documents.mapNotNull { parseBookingDoc(it) })
                        break
                    }
                }
            }

            // 5d. Uncapped case-insensitive fallback scan on 'bookings' for Tracking ID, Email, or Mobile
            if (matchedBookings.isEmpty()) {
                val allBookingsSnap = bookingsCol.get().await()
                val scanned = allBookingsSnap.documents
                    .mapNotNull { parseBookingDoc(it) }
                    .filter { b ->
                        val trackMatch = b.trackingId.equals(clean, ignoreCase = true) ||
                            b.id.equals(clean, ignoreCase = true) ||
                            b.id.equals(normalizedDocId, ignoreCase = true)
                        val emailMatch = clean.contains("@") && b.email.trim().equals(clean, ignoreCase = true)
                        val mobileMatch = tenDigits.length == 10 &&
                            b.mobileNumber.filter(Char::isDigit).takeLast(10) == tenDigits
                        trackMatch || emailMatch || mobileMatch
                    }
                matchedBookings.addAll(scanned)
            }

            if (matchedBookings.isNotEmpty()) {
                val sorted = matchedBookings.distinctBy { it.id }.sortedByDescending { it.createdAtMillis }
                val latest = sorted.first()
                // Also pull any other bookings sharing this mobile so full receipt history appears
                val latestMobile = latest.mobileNumber.filter(Char::isDigit).takeLast(10)
                val allUserBookings = if (latestMobile.length == 10 && sorted.size == 1) {
                    try {
                        val extra = bookingsCol.whereIn("mobile", listOf(latestMobile, "+91$latestMobile", "91$latestMobile"))
                            .limit(10).get().await()
                            .documents.mapNotNull { parseBookingDoc(it) }
                        (sorted + extra).distinctBy { it.id }.sortedByDescending { it.createdAtMillis }
                    } catch (_: Exception) {
                        sorted
                    }
                } else {
                    sorted
                }

                val bills = allUserBookings.map { b ->
                    CustomerBillRecord(
                        invoiceNumber = b.trackingId.ifBlank { "OC-${b.id.takeLast(6).uppercase()}" },
                        planName = b.selectedPlanName.ifBlank { "Fiber Connection" },
                        amount = b.amount,
                        billingDate = formatMillisDate(b.createdAtMillis),
                        status = b.status.ifBlank { b.parsedStatus.label },
                        utrNumber = b.bookingUtr
                    )
                }
                val expiryText = if (latest.parsedStatus == ConnectionStatus.APPROVED) {
                    OneClickCatalog.calculateExpiryDate(extractDays(latest.duration, latest.selectedPlanName))
                } else {
                    "Pending Activation"
                }
                return Result.success(
                    CustomerAccountRecord(
                        id = "booking_${latest.id}",
                        customerId = latest.trackingId.ifBlank { "OC-${latestMobile.takeLast(4)}" },
                        fullName = latest.fullName,
                        mobileNumber = latest.mobileNumber,
                        email = latest.email,
                        address = "${latest.fullAddress} (PIN: ${latest.pinCode})",
                        activePlan = latest.selectedPlanName,
                        speedMbps = extractCustomerSpeed(latest.selectedPlanName),
                        expiryDate = expiryText,
                        status = latest.status.ifBlank { latest.parsedStatus.label },
                        bills = bills,
                        pinCode = latest.pinCode,
                        updatedAtMillis = latest.createdAtMillis
                    )
                )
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
        val cleanMobile = ticket.mobileNumber.filter(Char::isDigit).takeLast(10)
        val createdMs = if (ticket.createdAtMillis > 0L) ticket.createdAtMillis else System.currentTimeMillis()
        val createdIso = formatIsoUtc(createdMs)
        val docId = ticket.id.ifBlank { "tkt_${createdMs}_${(100..999).random()}" }
        val payload = mapOf(
            "id" to docId,
            "customer_name" to ticket.customerName,
            "customerName" to ticket.customerName,
            "name" to ticket.customerName,
            "mobile" to cleanMobile,
            "mobile_number" to cleanMobile,
            "mobileNumber" to cleanMobile,
            "phone" to cleanMobile,
            "issue_type" to ticket.issueType,
            "issueType" to ticket.issueType,
            "subject" to ticket.issueType,
            "description" to ticket.description,
            "message" to ticket.description,
            "status" to ticket.status,
            "source" to "Android App",
            "created_at" to createdIso,
            "created_at_ms" to createdMs,
            "createdAtMillis" to createdMs,
            "createdAt" to FieldValue.serverTimestamp(),
            "timestamp" to FieldValue.serverTimestamp()
        )
        return writeWithRestFallback(COLLECTION_TICKETS, docId, payload).map { docId }
    }

    suspend fun updateTicketStatus(ticketId: String, status: TicketStatus): Result<Unit> {
        val isComplaintDoc = ticketId.startsWith("complaint_")
        val collection = if (isComplaintDoc) COLLECTION_COMPLAINTS else COLLECTION_TICKETS
        val realId = if (isComplaintDoc) ticketId.removePrefix("complaint_") else ticketId
        val payload = mapOf("status" to status.name, "updatedAt" to FieldValue.serverTimestamp())
        val res = writeWithRestFallback(collection, realId, payload)
        if (res.isSuccess) {
            logAdminActivity("Complaint ${status.label}", "Ticket #$realId marked ${status.label}", "Complaints")
        }
        return res.map { Unit }
    }

    suspend fun saveDeviceToken(token: String, appVersion: String): Result<Unit> {
        if (token.isBlank()) return Result.failure(IllegalArgumentException("Blank FCM token"))
        val safeDocId = token.trim().replace("/", "_").take(1400)
        val payload = mapOf(
            "token" to token.trim(),
            "platform" to "android",
            "packageName" to appContext.packageName,
            "appVersion" to appVersion,
            "deviceModel" to "${Build.MANUFACTURER} ${Build.MODEL}",
            "topic" to OneClickCatalog.FCM_TOPIC_ALL_CUSTOMERS,
            "createdAt" to FieldValue.serverTimestamp(),
            "updatedAt" to FieldValue.serverTimestamp()
        )
        return writeWithRestFallback(COLLECTION_DEVICE_TOKENS, safeDocId, payload).map { Unit }
    }

    // --- Resilient Multi-Schema Document Parsers ---

    private fun mergePlansWithDefaults(docs: List<DocumentSnapshot>): List<FiberPlanPackage> {
        val bySpeed = OneClickCatalog.fiberPackages.associateBy { it.speedMbps }.toMutableMap()

        docs.forEach { doc ->
            try {
                val speed = readIntField(doc, "speed_mbps", "speedMbps", "speed")
                    ?: doc.id.filter(Char::isDigit).toIntOrNull()
                    ?: return@forEach

                val base = bySpeed[speed] ?: return@forEach
                val m1 = readIntField(doc, "price_1m", "price1M", "monthly_price", "monthlyPrice", "monthly", "m1", "price30", "price_30")
                val m6 = readIntField(doc, "price_6m", "price6M", "half_yearly_price", "halfYearlyPrice", "m6", "price180", "price_180")
                val m12 = readIntField(doc, "price_12m", "price12M", "yearly_price", "yearlyPrice", "annual_price", "annualPrice", "m12", "price365", "price_365")
                val m24 = readIntField(doc, "price_24m", "price24M", "two_year_price", "twoYearPrice", "m24", "price730", "price_730")

                val parsedRates = if (m1 != null && m6 != null && m12 != null && m24 != null) {
                    OneClickCatalog.buildTierRates(m1, m6, m12, m24)
                } else {
                    @Suppress("UNCHECKED_CAST")
                    val rawRates = (doc.get("rates") ?: doc.get("durations")) as? List<Map<String, Any?>>
                    if (!rawRates.isNullOrEmpty() && rawRates.size >= 4) {
                        val mapped = rawRates.mapNotNull { entry ->
                            val days = readMapInt(entry, "days", "validity_days", "validityDays") ?: return@mapNotNull null
                            val totalPrice = readMapInt(entry, "total_price", "totalPrice", "price") ?: return@mapNotNull null
                            val shortLabel = readMapString(entry, "short_cycle_label", "shortCycleLabel").orEmpty().ifBlank { "${days / 30}M" }
                            val cycleLabel = readMapString(entry, "cycle_label", "cycleLabel").orEmpty().ifBlank { "$days Days" }
                            val perMo = readMapString(entry, "per_month_note", "perMonthNote").orEmpty()
                            val saveTag = readMapString(entry, "save_tag", "saveTag")?.takeIf { it.isNotBlank() }
                            PlanTierRate(shortLabel, days, cycleLabel, totalPrice, perMo, saveTag)
                        }.sortedBy { it.days }
                        if (mapped.size == 4) mapped else base.rates
                    } else {
                        base.rates
                    }
                }

                bySpeed[speed] = base.copy(
                    title = readStringField(doc, "plan_name", "title", "name") ?: base.title,
                    tagline = readStringField(doc, "tagline", "description") ?: base.tagline,
                    popular = readBooleanField(doc, "is_popular", "popular") ?: base.popular,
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
                val supportPhone = readStringField(doc, "support_phone", "supportPhone", "phone")
                val whatsapp = readStringField(doc, "whatsapp_number", "whatsappNumber", "whatsapp") ?: supportPhone
                val upi = readStringField(doc, "upi_id", "upiId", "upi")
                val fee = readDoubleField(doc, "booking_fee", "bookingFee")
                val reviewUrl = readStringField(doc, "google_review_url", "googleReviewUrl")
                val heroSub = readStringField(doc, "hero_subtitle", "heroSubtitle")
                val trialTitle = readStringField(doc, "promo_trial_title", "promoTrialTitle")
                val trialSub = readStringField(doc, "promo_trial_subtitle", "promoTrialSubtitle")
                val comboTitle = readStringField(doc, "promo_combo_title", "promoComboTitle")
                val comboSub = readStringField(doc, "promo_combo_subtitle", "promoComboSubtitle")
                val latestVer = readStringField(doc, "latest_app_version", "latestAppVersion", "androidVersion")
                val latestUrl = readStringField(doc, "latest_apk_url", "latestApkUrl", "apkDownloadUrl")

                result = result.copy(
                    supportPhone = supportPhone ?: result.supportPhone,
                    whatsappNumber = whatsapp ?: result.whatsappNumber,
                    upiId = upi ?: result.upiId,
                    bookingFee = fee?.takeIf { it > 0.0 } ?: result.bookingFee,
                    googleReviewUrl = reviewUrl ?: result.googleReviewUrl,
                    defaultPinCode = OneClickCatalog.DEFAULT_PIN_CODE,
                    serviceablePins = OneClickCatalog.serviceablePins,
                    heroSubtitle = heroSub ?: result.heroSubtitle,
                    promoTrialTitle = trialTitle ?: result.promoTrialTitle,
                    promoTrialSubtitle = trialSub ?: result.promoTrialSubtitle,
                    promoComboTitle = comboTitle ?: result.promoComboTitle,
                    promoComboSubtitle = comboSub ?: result.promoComboSubtitle,
                    latestAppVersion = latestVer ?: result.latestAppVersion,
                    latestApkUrl = latestUrl ?: result.latestApkUrl
                )
            } catch (e: Exception) {
                Log.w(TAG, "Skipping malformed settings doc ${doc.id}", e)
            }
        }
        return result
    }

    private fun parseBookingDoc(doc: DocumentSnapshot): NewConnectionRequest? {
        return try {
            val fullName = readStringField(doc, "customer_name", "fullName", "customerName", "full_name", "name").orEmpty()
            val mobile = readStringField(doc, "mobile", "mobileNumber", "mobile_number", "phone").orEmpty()
            val plan = readStringField(doc, "plan_name", "selectedPlanName", "planName", "plan").orEmpty()
            val amount = readDoubleField(doc, "amount", "booking_amount") ?: OneClickCatalog.BOOKING_FEE_AMOUNT
            val lat = readDoubleField(doc, "latitude", "lat")
            val lng = readDoubleField(doc, "longitude", "lng")
            val gpsLocation = readStringField(doc, "gps_location", "gpsLocation")
                ?: if (lat != null && lng != null) String.format(Locale.US, "%.6f, %.6f", lat, lng) else ""
            val mapsUrl = readStringField(doc, "maps_url", "mapsUrl", "googleMapsUrl", "google_maps_url")
                ?: if (lat != null && lng != null) String.format(Locale.US, "https://maps.google.com/?q=%.6f,%.6f", lat, lng) else ""
            @Suppress("UNCHECKED_CAST")
            val rawKyc = (doc.get("kyc_docs") ?: doc.get("kycDocs")) as? Map<String, Any?>
            val docType = readStringField(doc, "kyc_doc_type", "kycDocType")
                ?: readMapString(rawKyc, "doc_type", "docType")
                ?: "Aadhaar Card"
            val frontPhoto = readStringField(doc, "kyc_front_photo", "kycFrontPhoto")
                ?: readMapString(rawKyc, "front_photo", "frontPhoto")
                ?: ""
            val backPhoto = readStringField(doc, "kyc_back_photo", "kycBackPhoto")
                ?: readMapString(rawKyc, "back_photo", "backPhoto")
                ?: ""
            val kycDocs = KycDocuments(
                docType = docType,
                frontPhoto = frontPhoto,
                backPhoto = backPhoto,
                aadhaar = readMapString(rawKyc, "aadhaar").orEmpty(),
                pan = readMapString(rawKyc, "pan").orEmpty(),
                lightBill = readMapString(rawKyc, "light_bill", "lightBill").orEmpty(),
                voterId = readMapString(rawKyc, "voter_id", "voterId").orEmpty()
            )
            val fallbackTrackingId = when {
                doc.id.startsWith("NEWBOOK300_") || doc.id.startsWith("RENEW_") -> doc.id.replace("_", "/")
                else -> "NEWBOOK300/${doc.id.takeLast(6).uppercase(Locale.ENGLISH)}"
            }
            val trId = readStringField(doc, "tracking_id", "trackingId") ?: fallbackTrackingId
            val rawStatus = readStringField(doc, "status") ?: readStringField(doc, "payment_status") ?: "Order Received"
            NewConnectionRequest(
                id = doc.id,
                trackingId = trId,
                fullName = fullName,
                mobileNumber = mobile,
                email = readStringField(doc, "email").orEmpty(),
                fullAddress = readStringField(doc, "address", "fullAddress", "full_address").orEmpty(),
                pinCode = readStringField(doc, "pincode", "pinCode", "pin_code") ?: OneClickCatalog.DEFAULT_PIN_CODE,
                bookingUtr = readStringField(doc, "utr", "utr_number", "utrNumber", "bookingUtr").orEmpty(),
                selectedPlanName = plan,
                duration = readStringField(doc, "duration", "validity") ?: "30 Days",
                amount = amount,
                upiId = readStringField(doc, "upi_id", "upiId") ?: OneClickCatalog.OFFICIAL_UPI_ID,
                bookingType = readStringField(doc, "booking_type", "bookingType", "type") ?: "new_connection",
                status = rawStatus,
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

    private fun parseNoticeDoc(doc: DocumentSnapshot, includeInactive: Boolean = false): PushAlert? {
        return try {
            val active = readBooleanField(doc, "is_active", "active", "isActive") ?: true
            val rawStatus = readStringField(doc, "status")?.lowercase(Locale.ENGLISH)
                ?: if (active) "active" else "inactive"
            if (!includeInactive && (!active || rawStatus == "draft" || rawStatus == "inactive" || rawStatus == "paused")) {
                return null
            }
            val title = readStringField(doc, "titleEn", "title_en", "title", "en", "headline")
                ?: readStringField(doc, "messageEn", "message_en", "message", "bodyEn", "body_en", "body")
                ?: return null
            val body = readStringField(doc, "messageEn", "bodyEn", "body_en", "message_en", "body", "message", "text", "description")
                .orEmpty()
            val millis = extractMillis(doc)
            val category = readStringField(doc, "category", "issueCategory", "issue_category", "type") ?: "Notice"
            val rawNoticeType = readStringField(doc, "type", "noticeType", "notice_type") ?: category
            val noticeType = ServiceAlertTemplates.fromTypeSlug(rawNoticeType)
            val issueCategory = readStringField(doc, "issueCategory", "issue_category", "category") ?: category
            val priority = readStringField(doc, "priority", "severity") ?: "Normal"
            val targetAudienceType = readStringField(doc, "targetAudience", "targetAudienceType", "target_audience_type") ?: "all"
            val targetAreas = readStringListField(doc, "targetAreas", "target_areas")
            val targetCustomerIds = readStringListField(doc, "targetCustomerIds", "target_customer_ids")
            val startMs = readMillisField(doc, "startTimeMillis", "start_time_ms", "startTime", "scheduledStartAt") ?: 0L
            val estRestMs = readMillisField(doc, "estRestorationMillis", "est_restoration_ms", "estRestoration") ?: 0L
            val endMs = readMillisField(doc, "endTimeMillis", "end_time_ms", "endTime", "scheduledEndAt") ?: 0L
            val pushSent = readBooleanField(doc, "pushSent", "push_sent") ?: false

            PushAlert(
                id = doc.id,
                title = title,
                body = body,
                titleHi = readStringField(doc, "title_hi", "titleHi", "hi").orEmpty(),
                bodyHi = readStringField(doc, "body_hi", "message_hi", "bodyHi", "messageHi").orEmpty(),
                titleMr = readStringField(doc, "titleMr", "title_mr", "mr").orEmpty(),
                bodyMr = readStringField(doc, "messageMr", "bodyMr", "body_mr", "message_mr").orEmpty(),
                category = category,
                timestampLabel = formatMillisDate(millis),
                createdAtMillis = millis,
                noticeType = noticeType,
                issueCategory = issueCategory,
                priority = priority,
                status = rawStatus,
                isActive = active,
                targetAudienceType = targetAudienceType,
                targetAreas = targetAreas,
                targetCustomerIds = targetCustomerIds,
                startTimeMillis = startMs,
                estRestorationMillis = estRestMs,
                endTimeMillis = endMs,
                pushSent = pushSent
            )
        } catch (_: Exception) {
            null
        }
    }

    private fun readStringListField(doc: DocumentSnapshot, vararg keys: String): List<String> {
        for (key in keys) {
            val raw = doc.get(key) ?: continue
            if (raw is List<*>) {
                return raw.mapNotNull { it?.toString()?.trim()?.takeIf(String::isNotBlank) }
            }
            if (raw is String && raw.isNotBlank()) {
                return raw.split(",").map { it.trim() }.filter { it.isNotBlank() }
            }
        }
        return emptyList()
    }

    private fun readMillisField(doc: DocumentSnapshot, vararg keys: String): Long? {
        for (key in keys) {
            val raw = doc.get(key) ?: continue
            when (raw) {
                is Number -> if (raw.toLong() > 0L) return raw.toLong()
                is Timestamp -> return raw.toDate().time
                is String -> parseIsoTimestamp(raw)?.let { return it }
            }
        }
        return null
    }

    private fun parseCustomerDoc(doc: DocumentSnapshot): CustomerAccountRecord {
        @Suppress("UNCHECKED_CAST")
        val rawBills = (doc.get("bills") ?: doc.get("invoices")) as? List<Map<String, Any?>>
        val activePlan = readStringField(
            doc,
            "plan_name",
            "planName",
            "active_plan",
            "active_plan_name",
            "activePlan",
            "activePlanName",
            "plan",
            "package_name",
            "package"
        ) ?: "Fiber Plan"

        val bills = rawBills.orEmpty().mapIndexed { idx, b ->
            CustomerBillRecord(
                invoiceNumber = readMapString(b, "invoice_number", "invoiceNumber", "id")
                    ?: "OC-${doc.id.takeLast(4).uppercase(Locale.ENGLISH)}-${idx + 1}",
                planName = readMapString(b, "plan_name", "planName", "plan") ?: activePlan,
                amount = readMapDouble(b, "amount", "total_amount", "total") ?: 650.0,
                billingDate = readMapString(b, "billing_date", "billingDate", "date", "created_at") ?: "Recent",
                status = readMapString(b, "status", "payment_status") ?: "PAID",
                utrNumber = readMapString(b, "utr_number", "utrNumber", "utr").orEmpty()
            )
        }

        val rawAddr = readStringField(doc, "address", "full_address", "fullAddress").orEmpty()
        val rawArea = readStringField(doc, "area", "locality", "zone").orEmpty()
        val rawPin = readStringField(doc, "pincode", "pin_code", "pinCode")
            ?: Regex("\\b\\d{6}\\b").find("$rawAddr $rawArea")?.value
            ?: OneClickCatalog.DEFAULT_PIN_CODE

        val combinedAddress = buildString {
            if (rawAddr.isNotBlank()) append(rawAddr)
            if (rawArea.isNotBlank() && !rawAddr.contains(rawArea, ignoreCase = true)) {
                if (isNotEmpty()) append(", ")
                append(rawArea)
            }
            if (isEmpty()) append("Kalyan East")
            if (rawPin.isNotBlank() && !contains(rawPin)) {
                append(" ($rawPin)")
            }
        }

        val parsedSpeed = readIntField(doc, "speed", "speed_mbps", "speedMbps", "plan_speed", "bandwidth", "mbps")
            ?: extractCustomerSpeed(activePlan)

        val custId = readStringField(doc, "customer_id", "user_id", "customerId", "userId", "username", "id") ?: doc.id
        val custName = readStringField(doc, "full_name", "customer_name", "name", "fullName", "customerName") ?: custId

        return CustomerAccountRecord(
            id = doc.id,
            customerId = custId,
            fullName = custName,
            mobileNumber = readStringField(doc, "mobile", "phone", "mobile_number", "mobileNumber", "contact").orEmpty(),
            email = readStringField(doc, "email", "email_id", "emailId", "customer_email", "user_email").orEmpty(),
            address = combinedAddress,
            activePlan = activePlan,
            speedMbps = parsedSpeed,
            expiryDate = readStringField(doc, "expiry_date", "expiryDate", "expiry", "plan_expiry", "next_due_date", "valid_till", "validTill").orEmpty(),
            status = readStringField(doc, "status", "connection_status", "account_status") ?: "Active",
            bills = bills,
            area = rawArea,
            pinCode = rawPin,
            updatedAtMillis = extractUpdatedMillis(doc)
        )
    }

    private fun readStringField(doc: DocumentSnapshot, vararg keys: String): String? {
        for (key in keys) {
            val raw = doc.get(key) ?: continue
            val str = anyToCleanString(raw)
            if (str.isNotBlank()) return str
        }
        return null
    }

    private fun readMapString(map: Map<String, Any?>?, vararg keys: String): String? {
        if (map == null) return null
        for (key in keys) {
            val raw = map[key] ?: continue
            val str = anyToCleanString(raw)
            if (str.isNotBlank()) return str
        }
        return null
    }

    private fun anyToCleanString(raw: Any): String {
        return when (raw) {
            is String -> raw.trim()
            is Timestamp -> SimpleDateFormat("yyyy-MM-dd", Locale.ENGLISH).format(raw.toDate())
            is Date -> SimpleDateFormat("yyyy-MM-dd", Locale.ENGLISH).format(raw)
            is Long -> raw.toString()
            is Int -> raw.toString()
            is Double -> if (raw % 1.0 == 0.0) raw.toLong().toString() else raw.toString()
            is Float -> if (raw % 1.0f == 0.0f) raw.toLong().toString() else raw.toString()
            is Number -> raw.toLong().toString()
            else -> raw.toString().trim()
        }
    }

    private fun readIntField(doc: DocumentSnapshot, vararg keys: String): Int? {
        for (key in keys) {
            val raw = doc.get(key) ?: continue
            val parsed = parsePositiveInt(raw)
            if (parsed != null) return parsed
        }
        return null
    }

    private fun readMapInt(map: Map<String, Any?>?, vararg keys: String): Int? {
        if (map == null) return null
        for (key in keys) {
            val raw = map[key] ?: continue
            val parsed = parsePositiveInt(raw)
            if (parsed != null) return parsed
        }
        return null
    }

    private fun parsePositiveInt(raw: Any): Int? {
        return when (raw) {
            is Number -> raw.toInt().takeIf { it > 0 }
            is String -> Regex("(\\d+)").find(raw)?.groupValues?.getOrNull(1)?.toIntOrNull()?.takeIf { it > 0 }
            else -> null
        }
    }

    private fun readDoubleField(doc: DocumentSnapshot, vararg keys: String): Double? {
        for (key in keys) {
            val raw = doc.get(key) ?: continue
            val parsed = parseDoubleValue(raw)
            if (parsed != null) return parsed
        }
        return null
    }

    private fun readMapDouble(map: Map<String, Any?>?, vararg keys: String): Double? {
        if (map == null) return null
        for (key in keys) {
            val raw = map[key] ?: continue
            val parsed = parseDoubleValue(raw)
            if (parsed != null) return parsed
        }
        return null
    }

    private fun parseDoubleValue(raw: Any): Double? {
        return when (raw) {
            is Number -> raw.toDouble()
            is String -> raw.replace(",", "").replace("₹", "").trim().toDoubleOrNull()
            else -> null
        }
    }

    private fun readBooleanField(doc: DocumentSnapshot, vararg keys: String): Boolean? {
        for (key in keys) {
            val raw = doc.get(key) ?: continue
            when (raw) {
                is Boolean -> return raw
                is Number -> return raw.toInt() != 0
                is String -> {
                    val v = raw.trim().lowercase(Locale.ENGLISH)
                    if (v == "true" || v == "1" || v == "yes" || v == "active") return true
                    if (v == "false" || v == "0" || v == "no" || v == "inactive") return false
                }
            }
        }
        return null
    }

    private fun extractMillis(doc: DocumentSnapshot): Long {
        for (msKey in listOf("created_at_ms", "createdAtMillis", "timestamp_ms")) {
            val raw = doc.get(msKey)
            val parsed = when (raw) {
                is Number -> raw.toLong()
                is String -> raw.trim().toLongOrNull()
                else -> null
            }
            if (parsed != null && parsed > 0L) return parsed
        }
        for (tsKey in listOf("created_at", "timestamp", "createdAt", "updated_at", "updatedAt")) {
            val raw = doc.get(tsKey) ?: continue
            when (raw) {
                is Timestamp -> return raw.toDate().time
                is Number -> if (raw.toLong() > 0L) return raw.toLong()
                is String -> parseIsoTimestamp(raw)?.let { return it }
            }
        }
        return System.currentTimeMillis()
    }

    private fun formatIsoUtc(millis: Long): String {
        val sdf = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US)
        sdf.timeZone = TimeZone.getTimeZone("UTC")
        return sdf.format(Date(millis))
    }

    private fun parseIsoTimestamp(raw: String): Long? {
        val clean = raw.trim()
        if (clean.isBlank()) return null
        clean.toLongOrNull()?.let { if (it > 1_000_000_000L) return if (it < 10_000_000_000L) it * 1000L else it }
        val patterns = listOf(
            "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'",
            "yyyy-MM-dd'T'HH:mm:ss'Z'",
            "yyyy-MM-dd'T'HH:mm:ss.SSSXXX",
            "yyyy-MM-dd'T'HH:mm:ssXXX",
            "yyyy-MM-dd'T'HH:mm:ss",
            "yyyy-MM-dd HH:mm:ss"
        )
        for (pattern in patterns) {
            try {
                val sdf = SimpleDateFormat(pattern, Locale.US)
                if (pattern.endsWith("'Z'")) {
                    sdf.timeZone = TimeZone.getTimeZone("UTC")
                }
                val parsed = sdf.parse(clean)
                if (parsed != null) return parsed.time
            } catch (_: Exception) {
            }
        }
        return null
    }

    private fun formatMillisDate(millis: Long): String {
        return SimpleDateFormat("dd MMM, hh:mm a", Locale.ENGLISH).format(Date(millis))
    }

    private fun extractCustomerSpeed(planName: String): Int {
        val mbpsMatch = Regex("(\\d+)\\s*(?:mbps|mb/s|mb|m\\b)", RegexOption.IGNORE_CASE).find(planName)
        if (mbpsMatch != null) {
            return mbpsMatch.groupValues.getOrNull(1)?.toIntOrNull() ?: 0
        }
        val tierMatch = Regex("\\b(1000|500|400|300|250|200|150|100|75|60|50|40|30|25|20)\\b").find(planName)
        return tierMatch?.groupValues?.getOrNull(1)?.toIntOrNull() ?: 0
    }

    private fun extractSpeed(planName: String): Int {
        return extractCustomerSpeed(planName).takeIf { it > 0 } ?: 100
    }

    private fun extractUpdatedMillis(doc: DocumentSnapshot): Long {
        for (msKey in listOf("updated_at_ms", "updatedAtMillis", "created_at_ms", "createdAtMillis")) {
            val raw = doc.get(msKey)
            val parsed = when (raw) {
                is Number -> raw.toLong()
                is String -> raw.trim().toLongOrNull()
                else -> null
            }
            if (parsed != null && parsed > 0L) return parsed
        }
        for (tsKey in listOf("updated_at", "updatedAt", "created_at", "createdAt", "timestamp")) {
            val raw = doc.get(tsKey) ?: continue
            when (raw) {
                is Timestamp -> return raw.toDate().time
                is Number -> if (raw.toLong() > 0L) return raw.toLong()
                is String -> parseIsoTimestamp(raw)?.let { return it }
            }
        }
        return 0L
    }

    private fun extractDays(duration: String, planName: String = ""): Int {
        val combined = "$duration $planName"
        val dayMatch = Regex("(\\d+)\\s*Day", RegexOption.IGNORE_CASE).find(combined)
        dayMatch?.groupValues?.getOrNull(1)?.toIntOrNull()?.takeIf { it > 0 }?.let { return it }
        return when {
            combined.contains("24 Month", ignoreCase = true) || combined.contains("2 Year", ignoreCase = true) || combined.contains("24M", ignoreCase = true) -> 730
            combined.contains("12 Month", ignoreCase = true) || combined.contains("1 Year", ignoreCase = true) || combined.contains("Annual", ignoreCase = true) || combined.contains("12M", ignoreCase = true) -> 365
            combined.contains("6 Month", ignoreCase = true) || combined.contains("Half Year", ignoreCase = true) || combined.contains("6M", ignoreCase = true) -> 180
            combined.contains("3 Month", ignoreCase = true) || combined.contains("Quarter", ignoreCase = true) || combined.contains("3M", ignoreCase = true) -> 90
            else -> 30
        }
    }

    // --- Direct HTTPS Firestore REST v1 Fallback Engine (works even when SDK/WebChannel is unavailable) ---

    private suspend fun writeWithRestFallback(
        collection: String,
        docId: String,
        payload: Map<String, Any>
    ): Result<String> {
        val cleanDocId = docId.replace("/", "_").ifBlank { "doc_${System.currentTimeMillis()}" }
        val firestore = db
        if (firestore != null) {
            try {
                val ok = withTimeoutOrNull(4500L) {
                    firestore.collection(collection).document(cleanDocId)
                        .set(payload, SetOptions.merge())
                        .await()
                    true
                }
                if (ok == true) return Result.success(cleanDocId)
            } catch (e: Exception) {
                Log.w(TAG, "SDK write failed for $collection/$cleanDocId, using HTTPS REST v1 fallback", e)
            }
        }
        return patchDocumentViaRest(collection, cleanDocId, payload)
    }

    private suspend fun deleteWithRestFallback(collection: String, docId: String): Result<Unit> {
        val cleanDocId = docId.replace("/", "_")
        val firestore = db
        if (firestore != null) {
            try {
                val ok = withTimeoutOrNull(4500L) {
                    firestore.collection(collection).document(cleanDocId).delete().await()
                    true
                }
                if (ok == true) return Result.success(Unit)
            } catch (e: Exception) {
                Log.w(TAG, "SDK delete failed for $collection/$cleanDocId, using HTTPS REST v1 fallback", e)
            }
        }
        return deleteDocumentViaRest(collection, cleanDocId)
    }

    private suspend fun patchDocumentViaRest(
        collection: String,
        docId: String,
        payload: Map<String, Any>
    ): Result<String> = withContext(Dispatchers.IO) {
        try {
            val encodedCollection = URLEncoder.encode(collection, "UTF-8")
            val encodedDocId = URLEncoder.encode(docId.replace("/", "_"), "UTF-8")
            val maskParams = payload.keys.joinToString("&") { key ->
                "updateMask.fieldPaths=${URLEncoder.encode(key, "UTF-8")}"
            }
            val url = "$FIRESTORE_REST_BASE/$encodedCollection/$encodedDocId" +
                if (maskParams.isNotEmpty()) "?$maskParams" else ""
            val jsonBody = FirestoreRestJsonEncoder.buildDocumentJson(payload, formatIsoUtc(System.currentTimeMillis()))
            val req = Request.Builder()
                .url(url)
                .header("Accept", "application/json")
                .header("Content-Type", "application/json; charset=utf-8")
                .patch(jsonBody.toString().toRequestBody(JSON_MEDIA_TYPE))
                .build()
            restClient.newCall(req).execute().use { resp ->
                if (resp.isSuccessful) {
                    Result.success(docId)
                } else {
                    val err = resp.body?.string().orEmpty().take(240)
                    Result.failure(IllegalStateException("Firestore REST HTTP ${resp.code}: $err"))
                }
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    private suspend fun addDocumentViaRest(
        collection: String,
        payload: Map<String, Any>
    ): Result<String> = withContext(Dispatchers.IO) {
        try {
            val encodedCollection = URLEncoder.encode(collection, "UTF-8")
            val url = "$FIRESTORE_REST_BASE/$encodedCollection"
            val jsonBody = FirestoreRestJsonEncoder.buildDocumentJson(payload, formatIsoUtc(System.currentTimeMillis()))
            val req = Request.Builder()
                .url(url)
                .header("Accept", "application/json")
                .header("Content-Type", "application/json; charset=utf-8")
                .post(jsonBody.toString().toRequestBody(JSON_MEDIA_TYPE))
                .build()
            restClient.newCall(req).execute().use { resp ->
                val body = resp.body?.string().orEmpty()
                if (resp.isSuccessful) {
                    val name = JSONObject(body).optString("name").substringAfterLast('/')
                    Result.success(name.ifBlank { "doc_${System.currentTimeMillis()}" })
                } else {
                    Result.failure(IllegalStateException("Firestore REST POST HTTP ${resp.code}: ${body.take(200)}"))
                }
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    private suspend fun deleteDocumentViaRest(collection: String, docId: String): Result<Unit> =
        withContext(Dispatchers.IO) {
            try {
                val encodedCollection = URLEncoder.encode(collection, "UTF-8")
                val encodedDocId = URLEncoder.encode(docId.replace("/", "_"), "UTF-8")
                val url = "$FIRESTORE_REST_BASE/$encodedCollection/$encodedDocId"
                val req = Request.Builder().url(url).delete().build()
                restClient.newCall(req).execute().use { resp ->
                    if (resp.isSuccessful || resp.code == 404) {
                        Result.success(Unit)
                    } else {
                        val err = resp.body?.string().orEmpty().take(200)
                        Result.failure(IllegalStateException("Firestore REST DELETE HTTP ${resp.code}: $err"))
                    }
                }
            } catch (e: Exception) {
                Result.failure(e)
            }
        }

    private suspend fun fetchCustomersViaRest(): Result<List<CustomerAccountRecord>> =
        withContext(Dispatchers.IO) {
            try {
                val url = "$FIRESTORE_REST_BASE/$COLLECTION_CUSTOMERS?pageSize=300"
                val req = Request.Builder()
                    .url(url)
                    .header("Cache-Control", "no-cache")
                    .get()
                    .build()
                restClient.newCall(req).execute().use { resp ->
                    val body = resp.body?.string().orEmpty()
                    if (!resp.isSuccessful) {
                        return@withContext Result.failure(
                            IllegalStateException("Firestore customers REST HTTP ${resp.code}")
                        )
                    }
                    val root = JSONObject(body)
                    val docs = root.optJSONArray("documents") ?: return@withContext Result.success(emptyList())
                    val list = mutableListOf<CustomerAccountRecord>()
                    for (i in 0 until docs.length()) {
                        val docObj = docs.optJSONObject(i) ?: continue
                        val docId = docObj.optString("name").substringAfterLast('/')
                        val fields = docObj.optJSONObject("fields") ?: JSONObject()
                        fun str(vararg keys: String): String? {
                            for (k in keys) {
                                val f = fields.optJSONObject(k) ?: continue
                                if (f.has("stringValue")) {
                                    val s = f.optString("stringValue").trim()
                                    if (s.isNotEmpty()) return s
                                }
                            }
                            return null
                        }
                        fun intVal(vararg keys: String): Int? {
                            for (k in keys) {
                                val f = fields.optJSONObject(k) ?: continue
                                if (f.has("integerValue")) return f.optString("integerValue").toIntOrNull()
                                if (f.has("doubleValue")) return f.optDouble("doubleValue").toInt()
                            }
                            return null
                        }
                        val custId = str("customer_id", "user_id", "customerId", "userId", "id") ?: docId
                        val fullName = str("full_name", "customer_name", "name", "fullName", "customerName") ?: custId
                        val plan = str("plan_name", "planName", "active_plan", "activePlan", "plan") ?: "Fiber Plan"
                        val addr = str("address", "full_address", "fullAddress").orEmpty().ifBlank { "Kalyan East (421306)" }
                        val pin = str("pincode", "pin_code", "pinCode") ?: OneClickCatalog.DEFAULT_PIN_CODE
                        list.add(
                            CustomerAccountRecord(
                                id = docId,
                                customerId = custId,
                                fullName = fullName,
                                mobileNumber = str("mobile", "phone", "mobile_number", "mobileNumber").orEmpty(),
                                email = str("email", "email_id", "customer_email").orEmpty(),
                                address = addr,
                                activePlan = plan,
                                speedMbps = intVal("speed", "speed_mbps", "speedMbps") ?: extractCustomerSpeed(plan),
                                expiryDate = str("expiry_date", "expiryDate", "expiry").orEmpty(),
                                status = str("status", "connection_status") ?: "Active",
                                pinCode = pin,
                                updatedAtMillis = System.currentTimeMillis()
                            )
                        )
                    }
                    Result.success(list)
                }
            } catch (e: Exception) {
                Result.failure(e)
            }
        }

    private fun sha256Short(input: String): String {
        val bytes = MessageDigest.getInstance("SHA-256").digest(input.toByteArray())
        return bytes.joinToString("") { "%02x".format(it) }.take(28)
    }

    companion object {
        private const val TAG = "OneClickFirestore"
        private const val FIRESTORE_REST_BASE =
            "https://firestore.googleapis.com/v1/projects/oneclick-internet/databases/(default)/documents"
        private const val ANDROID_UPDATE_REST_ENDPOINT =
            "$FIRESTORE_REST_BASE/app_config/android_update"
        private val JSON_MEDIA_TYPE = "application/json; charset=utf-8".toMediaType()
        const val COLLECTION_PLANS = "plans"
        const val COLLECTION_BOOKINGS = "bookings"
        const val COLLECTION_NOTICES = "notices"
        const val COLLECTION_NETWORK_ALERTS = "network_alerts"
        const val COLLECTION_CUSTOMERS = "customers"
        const val COLLECTION_SETTINGS = "settings"
        const val COLLECTION_APP_CONFIG = "app_config"
        const val DOC_ANDROID_UPDATE = "android_update"
        const val DOC_BANNER_SETTINGS = "banner_settings"
        const val COLLECTION_OPERATOR_ACCOUNTS = "operator_accounts"
        const val COLLECTION_DEVICE_TOKENS = "device_tokens"
        const val COLLECTION_TICKETS = "tickets"
        const val COLLECTION_COMPLAINTS = "complaints"
        const val COLLECTION_PAYMENTS = "payments"
        const val COLLECTION_TECH_JOBS = "technician_jobs"
        const val COLLECTION_VISITOR_LOGS = "visitor_logs"
        const val COLLECTION_ACTIVITY_LOGS = "activity_logs"
    }
}

object FirestoreRestJsonEncoder {
    fun buildDocumentJson(payload: Map<String, Any?>, fallbackTimestampIso: String): JSONObject {
        val fields = JSONObject()
        payload.forEach { (key, value) ->
            fields.put(key, toFirestoreValue(value, fallbackTimestampIso))
        }
        return JSONObject().put("fields", fields)
    }

    fun toFirestoreValue(value: Any?, fallbackTimestampIso: String): JSONObject {
        return when (value) {
            null -> JSONObject().put("nullValue", JSONObject.NULL)
            is FieldValue -> JSONObject().put("timestampValue", fallbackTimestampIso)
            is Timestamp -> {
                val sdf = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US)
                sdf.timeZone = TimeZone.getTimeZone("UTC")
                JSONObject().put("timestampValue", sdf.format(value.toDate()))
            }
            is Boolean -> JSONObject().put("booleanValue", value)
            is Int -> JSONObject().put("integerValue", value.toString())
            is Long -> JSONObject().put("integerValue", value.toString())
            is Double -> JSONObject().put("doubleValue", value)
            is Float -> JSONObject().put("doubleValue", value.toDouble())
            is List<*> -> {
                val arr = JSONArray()
                value.forEach { arr.put(toFirestoreValue(it, fallbackTimestampIso)) }
                JSONObject().put("arrayValue", JSONObject().put("values", arr))
            }
            is Map<*, *> -> {
                val mapFields = JSONObject()
                value.forEach { (k, v) ->
                    if (k != null) {
                        mapFields.put(k.toString(), toFirestoreValue(v, fallbackTimestampIso))
                    }
                }
                JSONObject().put("mapValue", JSONObject().put("fields", mapFields))
            }
            else -> JSONObject().put("stringValue", value.toString())
        }
    }
}
