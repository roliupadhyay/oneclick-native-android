package com.example.data

import android.content.Context
import com.example.R
import com.google.firebase.Firebase
import com.google.firebase.Timestamp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.auth
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.snapshots
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.emitAll
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.tasks.await
import java.util.Locale

class OneClickRepository(
    private val db: FirebaseFirestore,
    private val auth: FirebaseAuth = Firebase.auth
) {
    constructor(context: Context) : this(
        FirebaseFirestore.getInstance(
            context.applicationContext.getString(R.string.firestore_database_id)
        )
    )

    companion object {
        const val BOOTSTRAPPED_ADMIN_EMAIL = "mr.roshanupadhyay@gmail.com"
        private const val COL_ADMINS = "admins"
        private const val COL_PROFILES = "customerProfiles"
        private const val COL_REQUESTS = "connectionRequests"
        private const val COL_PLANS = "plansCatalog"
        private const val COL_PAYMENTS = "utrPayments"
        private const val COL_TICKETS = "supportTickets"
        private const val COL_INVOICES = "billingInvoices"
    }

    private fun requireUserId(): String =
        auth.currentUser?.uid ?: throw IllegalStateException("User must be signed in.")

    fun isBootstrappedAdminEmail(email: String?, isVerified: Boolean): Boolean =
        isVerified && email?.trim()?.lowercase(Locale.US) == BOOTSTRAPPED_ADMIN_EMAIL

    suspend fun checkIsAdmin(uid: String, email: String?, isEmailVerified: Boolean): Boolean {
        if (isBootstrappedAdminEmail(email, isEmailVerified)) return true
        if (uid.isBlank()) return false
        return try {
            db.collection(COL_ADMINS).document(uid).get().await().exists()
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            false
        }
    }

    suspend fun ensureDefaultPlansExist() {
        try {
            val snapshot = db.collection(COL_PLANS).get().await()
            if (snapshot.isEmpty) {
                val defaults = listOf(
                    BroadbandPlan(name = "100 Mbps Fiber Basic", speedMbps = 100L, monthlyPrice = 650.0, billingCycle = "Monthly", description = "Unlimited Data, High Speed Internet, 24x7 Support & Fiber Connection.", popular = false),
                    BroadbandPlan(name = "200 Mbps Fiber HD", speedMbps = 200L, monthlyPrice = 800.0, billingCycle = "Monthly", description = "Best for HD Streaming, Unlimited Data & Dual-band Wi-Fi.", popular = true),
                    BroadbandPlan(name = "300 Mbps Fiber Pro", speedMbps = 300L, monthlyPrice = 1000.0, billingCycle = "Monthly", description = "Best for Power Users, 4-in-1 Combo Pack (OTT + Live TV + Fiber).", popular = false),
                    BroadbandPlan(name = "500 Mbps Fiber Ultra", speedMbps = 500L, monthlyPrice = 1500.0, billingCycle = "Monthly", description = "Best for Office & Heavy Use, Static IP, Zero Data Throttling.", popular = false),
                    BroadbandPlan(name = "One IPTV - HD Platinum (3M)", speedMbps = 100L, monthlyPrice = 950.0, billingCycle = "3 Months", description = "Live TV HD Channels, Sports, Movies & OTT apps for Android TV.", popular = false),
                    BroadbandPlan(name = "One IPTV - HD Gold (3M)", speedMbps = 100L, monthlyPrice = 850.0, billingCycle = "3 Months", description = "HD Gold Live TV channels pack for Android TV & Fire Stick.", popular = false),
                    BroadbandPlan(name = "One IPTV - HD Gold (1M)", speedMbps = 100L, monthlyPrice = 300.0, billingCycle = "Monthly", description = "1 Month HD Gold Live TV channels pack.", popular = false),
                    BroadbandPlan(name = "One IPTV - HD Platinum (1M)", speedMbps = 100L, monthlyPrice = 400.0, billingCycle = "Monthly", description = "1 Month HD Platinum Live TV & Sports pack.", popular = false),
                    BroadbandPlan(name = "One IPTV - SD Baseplan (1M)", speedMbps = 50L, monthlyPrice = 250.0, billingCycle = "Monthly", description = "Standard Definition base TV channels pack.", popular = false)
                )
                defaults.forEach { plan ->
                    db.collection(COL_PLANS).add(
                        mapOf(
                            "name" to plan.name,
                            "speedMbps" to plan.speedMbps,
                            "monthlyPrice" to plan.monthlyPrice,
                            "billingCycle" to plan.billingCycle,
                            "description" to plan.description,
                            "popular" to plan.popular,
                            "createdAt" to FieldValue.serverTimestamp()
                        )
                    ).await()
                }
            }
        } catch (_: Exception) { }
    }

    fun observePlans(): Flow<List<BroadbandPlan>> = flow {
        emitAll(
            db.collection(COL_PLANS)
                .snapshots()
                .map { snap ->
                    snap.toObjects(BroadbandPlan::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                        .sortedBy { it.monthlyPrice }
                }
        )
    }

    fun observeCustomerProfile(uid: String): Flow<CustomerProfile?> = flow {
        if (uid.isBlank()) {
            emit(null)
            return@flow
        }
        emitAll(
            db.collection(COL_PROFILES)
                .whereEqualTo("userId", uid)
                .snapshots()
                .map { snap ->
                    snap.documents.firstOrNull()?.toObject(
                        CustomerProfile::class.java,
                        DocumentSnapshot.ServerTimestampBehavior.ESTIMATE
                    ) ?: CustomerProfile(userId = uid, fullName = auth.currentUser?.displayName.orEmpty(), email = auth.currentUser?.email.orEmpty())
                }
        )
    }

    suspend fun upsertProfile(profile: CustomerProfile): Result<Unit> {
        return try {
            val uid = requireUserId()
            val query = db.collection(COL_PROFILES).whereEqualTo("userId", uid).get().await()
            val payload = mapOf(
                "userId" to uid,
                "fullName" to profile.fullName.trim(),
                "email" to profile.email.trim().lowercase(),
                "mobileNumber" to profile.mobileNumber.trim(),
                "activePlanName" to profile.activePlanName,
                "speedMbps" to profile.speedMbps,
                "dataUsedGB" to profile.dataUsedGB,
                "dataTotalGB" to profile.dataTotalGB,
                "expiryDate" to profile.expiryDate,
                "connectionStatus" to profile.connectionStatus,
                "updatedAt" to FieldValue.serverTimestamp()
            )
            if (query.isEmpty) {
                db.collection(COL_PROFILES).add(payload + ("createdAt" to FieldValue.serverTimestamp())).await()
            } else {
                val docId = query.documents.first().id
                db.collection(COL_PROFILES).document(docId).update(payload).await()
            }
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    // --- CONNECTION REQUESTS ---

    fun observeConnectionRequests(adminMode: Boolean, uid: String): Flow<List<NewConnectionRequest>> = flow {
        val query = if (adminMode) {
            db.collection(COL_REQUESTS)
        } else {
            db.collection(COL_REQUESTS).whereEqualTo("customerUid", uid)
        }
        emitAll(
            query.snapshots()
                .map { snap ->
                    snap.toObjects(NewConnectionRequest::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                        .sortedByDescending { it.createdAt ?: Timestamp(0, 0) }
                }
        )
    }

    suspend fun submitConnectionRequest(
        fullName: String,
        mobile: String,
        address: String,
        planName: String,
        pinCode: String = OneClickCatalog.DEFAULT_PIN_CODE,
        bookingUtr: String = ""
    ): Result<Unit> {
        return try {
            val uid = requireUserId()
            require(fullName.isNotBlank()) { "Full name required." }
            require(mobile.isNotBlank()) { "Mobile number required." }
            require(address.isNotBlank()) { "Full address required." }

            db.collection(COL_REQUESTS).add(
                mapOf(
                    "fullName" to fullName.trim(),
                    "mobileNumber" to mobile.trim(),
                    "fullAddress" to address.trim(),
                    "pinCode" to pinCode.trim(),
                    "bookingUtr" to bookingUtr.trim(),
                    "selectedPlanName" to planName.trim(),
                    "status" to ConnectionStatus.PENDING.name,
                    "customerUid" to uid,
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()

            if (bookingUtr.trim().length >= 6) {
                val user = auth.currentUser
                db.collection(COL_PAYMENTS).add(
                    mapOf(
                        "customerUid" to uid,
                        "customerName" to fullName.trim(),
                        "customerEmail" to (user?.email ?: ""),
                        "planName" to "₹300 New Connection Booking (${planName.trim()})",
                        "amount" to OneClickCatalog.BOOKING_FEE_AMOUNT,
                        "utrNumber" to bookingUtr.trim(),
                        "upiIdUsed" to OneClickCatalog.OFFICIAL_UPI_ID,
                        "status" to PaymentStatus.PENDING.name,
                        "createdAt" to FieldValue.serverTimestamp(),
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                ).await()
            }
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun updateConnectionStatus(requestId: String, status: ConnectionStatus): Result<Unit> {
        return try {
            requireUserId()
            db.collection(COL_REQUESTS).document(requestId).update(
                mapOf(
                    "status" to status.name,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    // --- UTR PAYMENTS ---

    fun observePayments(adminMode: Boolean, uid: String): Flow<List<UtrPaymentSubmission>> = flow {
        val query = if (adminMode) {
            db.collection(COL_PAYMENTS)
        } else {
            db.collection(COL_PAYMENTS).whereEqualTo("customerUid", uid)
        }
        emitAll(
            query.snapshots()
                .map { snap ->
                    snap.toObjects(UtrPaymentSubmission::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                        .sortedByDescending { it.createdAt ?: Timestamp(0, 0) }
                }
        )
    }

    suspend fun submitUtrPayment(planName: String, amount: Double, utrNumber: String): Result<Unit> {
        return try {
            val uid = requireUserId()
            val cleanUtr = utrNumber.trim()
            require(cleanUtr.length >= 6) { "Enter a valid 12-digit UTR / Transaction ID." }
            val user = auth.currentUser

            db.collection(COL_PAYMENTS).add(
                mapOf(
                    "customerUid" to uid,
                    "customerName" to (user?.displayName ?: "Customer"),
                    "customerEmail" to (user?.email ?: ""),
                    "planName" to planName,
                    "amount" to amount,
                    "utrNumber" to cleanUtr,
                    "upiIdUsed" to "7208749934@upi",
                    "status" to PaymentStatus.PENDING.name,
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun updatePaymentStatus(paymentId: String, status: PaymentStatus): Result<Unit> {
        return try {
            requireUserId()
            db.collection(COL_PAYMENTS).document(paymentId).update(
                mapOf(
                    "status" to status.name,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    // --- SUPPORT TICKETS ---

    fun observeTickets(adminMode: Boolean, uid: String): Flow<List<SupportTicket>> = flow {
        val query = if (adminMode) {
            db.collection(COL_TICKETS)
        } else {
            db.collection(COL_TICKETS).whereEqualTo("customerUid", uid)
        }
        emitAll(
            query.snapshots()
                .map { snap ->
                    snap.toObjects(SupportTicket::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                        .sortedByDescending { it.createdAt ?: Timestamp(0, 0) }
                }
        )
    }

    suspend fun submitTicket(issueType: String, description: String, mobile: String): Result<Unit> {
        return try {
            val uid = requireUserId()
            require(description.isNotBlank()) { "Describe your issue." }
            val user = auth.currentUser

            db.collection(COL_TICKETS).add(
                mapOf(
                    "customerUid" to uid,
                    "customerName" to (user?.displayName ?: "Customer"),
                    "mobileNumber" to mobile.trim(),
                    "issueType" to issueType,
                    "description" to description.trim(),
                    "status" to TicketStatus.OPEN.name,
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun updateTicketStatus(ticketId: String, status: TicketStatus): Result<Unit> {
        return try {
            requireUserId()
            db.collection(COL_TICKETS).document(ticketId).update(
                mapOf(
                    "status" to status.name,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    // --- BILLING INVOICES ---

    fun observeInvoices(uid: String): Flow<List<BillingInvoice>> = flow {
        if (uid.isBlank()) {
            emit(emptyList())
            return@flow
        }
        emitAll(
            db.collection(COL_INVOICES)
                .whereEqualTo("customerUid", uid)
                .snapshots()
                .map { snap ->
                    snap.toObjects(BillingInvoice::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                        .sortedByDescending { it.createdAt ?: Timestamp(0, 0) }
                }
        )
    }
}
