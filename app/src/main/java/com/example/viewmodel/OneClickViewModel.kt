package com.example.viewmodel

import android.app.Activity
import android.util.Log
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.google.firebase.FirebaseException
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.PhoneAuthCredential
import com.google.firebase.auth.PhoneAuthOptions
import com.google.firebase.auth.PhoneAuthProvider
import kotlinx.coroutines.tasks.await
import java.util.concurrent.TimeUnit
import com.example.BuildConfig
import com.example.data.AlertLanguage
import com.example.data.AndroidUpdateConfig
import com.example.data.AppUpdateInfo
import com.example.data.BroadbandPlan
import com.example.data.ConnectionStatus
import com.example.data.CustomerAccountRecord
import com.example.data.FiberPlanPackage
import com.example.data.KycDocuments
import com.example.data.NewConnectionRequest
import com.example.data.NocActivityLog
import com.example.data.NocOperatorAccount
import com.example.data.NocOwnerVerificationConfig
import com.example.data.NocPaymentRecord
import com.example.data.NocPaytmConfig
import com.example.data.NocTechJob
import com.example.data.NocVisitorLog
import com.example.data.OneClickCatalog
import com.example.data.OneClickFirestoreBackend
import com.example.data.OneClickLocalStore
import com.example.data.PaymentStatus
import com.example.data.PushAlert
import com.example.data.SiteSettings
import com.example.data.SupportTicket
import com.example.data.TicketStatus
import com.example.data.TopBannerSettings
import com.example.data.UiState
import com.example.data.UtrPaymentSubmission
import com.example.network.OneClickBackendClient
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

data class OneClickPortalState(
    val hasAdminAccess: Boolean = false,
    val isAdminMode: Boolean = false,
    val activeTab: Int = 0, // 0: Home, 1: Plans, 2: Book ₹300, 3: Support, 4: Track / Admin
    val plansFilter: String = "Fiber", // "Fiber", "IPTV"
    val preselectedBookingPlan: String = OneClickCatalog.bookingPlanOptions.first()
)

data class PlanCheckoutRequest(
    val planName: String = "100 Mbps Fiber • 1 Month (30 Days)",
    val amount: Double = 650.0,
    val speedMbps: Int = 100,
    val days: Int = 30
)

enum class CustomerPortalStep {
    LOOKUP,
    VERIFY_OTP,
    AUTHENTICATED
}

enum class CustomerLoginMode(val label: String) {
    USER_ID_BOTH("User ID (All)"),
    WHATSAPP_OTP("WhatsApp OTP"),
    MOBILE_SMS("Mobile SMS"),
    EMAIL_OTP("Email OTP")
}

data class CustomerPortalUiState(
    val step: CustomerPortalStep = CustomerPortalStep.LOOKUP,
    val loginMode: CustomerLoginMode = CustomerLoginMode.USER_ID_BOTH,
    val isCustomerPortalOpen: Boolean = false,
    val isLoading: Boolean = false,
    val errorMessage: String? = null,
    val infoMessage: String? = null,
    val pendingCustomer: CustomerAccountRecord? = null,
    val authenticatedCustomer: CustomerAccountRecord? = null,
    val sentEmailChannel: Boolean = false,
    val sentMobileApiChannel: Boolean = false,
    val sentWhatsappChannel: Boolean = false,
    val firebaseVerificationId: String? = null,
    val maskedDeliverySummary: String = ""
)

@OptIn(ExperimentalCoroutinesApi::class)
class OneClickViewModel(
    private val localStore: OneClickLocalStore,
    private val firestoreBackend: OneClickFirestoreBackend,
    private val backendClient: OneClickBackendClient = OneClickBackendClient()
) : ViewModel() {

    private val _portalState = MutableStateFlow(OneClickPortalState())
    val portalState: StateFlow<OneClickPortalState> = _portalState.asStateFlow()

    private val _snackbarMessage = MutableStateFlow<String?>(null)
    val snackbarMessage: StateFlow<String?> = _snackbarMessage.asStateFlow()

    private val _checkoutRequest = MutableStateFlow<PlanCheckoutRequest?>(null)
    val checkoutRequest: StateFlow<PlanCheckoutRequest?> = _checkoutRequest.asStateFlow()

    private val _pinCheckCode = MutableStateFlow(OneClickCatalog.DEFAULT_PIN_CODE)
    val pinCheckCode: StateFlow<String> = _pinCheckCode.asStateFlow()

    private val _lastBookingIdPendingPayment = MutableStateFlow<String?>(null)
    val lastBookingIdPendingPayment: StateFlow<String?> = _lastBookingIdPendingPayment.asStateFlow()

    private val _pendingBookingTrackingId = MutableStateFlow<String?>(null)
    val pendingBookingTrackingId: StateFlow<String?> = _pendingBookingTrackingId.asStateFlow()

    private val _selectedLanguage = MutableStateFlow(AlertLanguage.EN)
    val selectedLanguage: StateFlow<AlertLanguage> = _selectedLanguage.asStateFlow()

    private val _localPlanOverrides = MutableStateFlow<Map<Int, FiberPlanPackage>>(emptyMap())

    private val _trackedMobile = MutableStateFlow("")
    val trackedMobile: StateFlow<String> = _trackedMobile.asStateFlow()

    private val _customerPortalState = MutableStateFlow(CustomerPortalUiState())
    val customerPortalState: StateFlow<CustomerPortalUiState> = _customerPortalState.asStateFlow()

    private var liveCustomerJob: Job? = null

    private val _availableUpdate = MutableStateFlow<AppUpdateInfo?>(null)
    val availableUpdate: StateFlow<AppUpdateInfo?> = _availableUpdate.asStateFlow()
    private val cachedLatestVer = localStore.getCachedLatestVersion()
    private val cachedLatestLbl = localStore.getCachedLatestVersionLabel()
    private val cachedApkUrl = localStore.getCachedApkUrl()

    private val _androidUpdateStatus = MutableStateFlow(
        AndroidUpdateConfig(
            latestVersion = cachedLatestVer.takeIf { it > 0 } ?: BuildConfig.INSTALLED_BUILD_INDEX,
            versionLabel = cachedLatestLbl.ifBlank { BuildConfig.INSTALLED_VERSION_LABEL },
            apkUrl = cachedApkUrl.ifBlank { OneClickCatalog.WEBSITE_BASE_URL },
            checkedOnce = true
        )
    )
    val androidUpdateStatus: StateFlow<AndroidUpdateConfig> = _androidUpdateStatus.asStateFlow()
    private var dismissedUpdateVersion: Int? = null
    private var hasRealtimeUpdateActive: Boolean = false

    private val _acknowledgedEmergencyIds = MutableStateFlow<Set<String>>(localStore.getAcknowledgedEmergencyIds())
    val acknowledgedEmergencyIds: StateFlow<Set<String>> = _acknowledgedEmergencyIds.asStateFlow()

    private val _manualCustomersSnapshot = MutableStateFlow<List<CustomerAccountRecord>>(emptyList())

    val topBannerSettings: StateFlow<TopBannerSettings> = firestoreBackend.observeTopBannerSettings()
        .stateIn(viewModelScope, SharingStarted.Eagerly, TopBannerSettings())

    val deviceTokensCount: StateFlow<Int> = firestoreBackend.observeDeviceTokensCount()
        .stateIn(viewModelScope, SharingStarted.Eagerly, 0)

    val siteSettings: StateFlow<SiteSettings> = firestoreBackend.observeSettings()
        .stateIn(viewModelScope, SharingStarted.Eagerly, SiteSettings())

    val paytmConfig: StateFlow<NocPaytmConfig> = firestoreBackend.observePaytmConfig()
        .stateIn(viewModelScope, SharingStarted.Eagerly, NocPaytmConfig())

    val operatorAccounts: StateFlow<List<NocOperatorAccount>> = firestoreBackend.observeOperatorAccounts()
        .stateIn(viewModelScope, SharingStarted.Eagerly, emptyList())

    val ownerVerificationConfig: StateFlow<NocOwnerVerificationConfig> = firestoreBackend.observeOwnerVerificationConfig()
        .stateIn(viewModelScope, SharingStarted.Eagerly, NocOwnerVerificationConfig())

    val adminPassword: StateFlow<String> = firestoreBackend.observeAdminPassword()
        .stateIn(viewModelScope, SharingStarted.Eagerly, localStore.getAdminPassword("9619"))

    val allCustomers: StateFlow<List<CustomerAccountRecord>> = combine(
        firestoreBackend.observeAllCustomers(),
        _manualCustomersSnapshot
    ) { liveList, manualList ->
        when {
            liveList.isNotEmpty() && liveList.size >= manualList.size -> liveList
            manualList.isEmpty() -> liveList
            else -> {
                val merged = LinkedHashMap<String, CustomerAccountRecord>()
                liveList.forEach { merged[it.id.ifBlank { it.customerId }] = it }
                manualList.forEach { c ->
                    val key = c.id.ifBlank { c.customerId }
                    if (!merged.containsKey(key)) merged[key] = c
                }
                merged.values.sortedWith(
                    compareByDescending<CustomerAccountRecord> { it.updatedAtMillis }
                        .thenBy { it.fullName.lowercase() }
                )
            }
        }
    }.stateIn(viewModelScope, SharingStarted.Eagerly, emptyList())

    val customersCount: StateFlow<Int> = allCustomers
        .map { it.size }
        .stateIn(viewModelScope, SharingStarted.Eagerly, 0)

    init {
        refreshCustomersSnapshotSilently()
        observeRealtimeAppUpdate()
        checkUpdateOnOpenOrResume()

        val savedOperator = localStore.getOperatorSession()
        if (!savedOperator.isNullOrBlank()) {
            _portalState.value = _portalState.value.copy(hasAdminAccess = true, isAdminMode = true)
        }

        val savedCustomer = localStore.getCustomerSession()
        if (!savedCustomer.isNullOrBlank()) {
            viewModelScope.launch {
                val found = firestoreBackend.findCustomerByIdOrMobile(savedCustomer).getOrNull()
                if (found != null) {
                    unlockCustomerPortal(found, "Session restored for ${found.fullName}")
                }
            }
        }
    }

    private fun applyUpdateConfig(config: AndroidUpdateConfig) {
        val installedIndex = BuildConfig.INSTALLED_BUILD_INDEX
        val installedLabel = BuildConfig.INSTALLED_VERSION_LABEL
        val existingStatus = _androidUpdateStatus.value

        // Never replace a known valid server version with an empty/zero offline snapshot
        if (config.latestVersion > 0) {
            _androidUpdateStatus.value = config
            localStore.saveCachedLatestVersion(
                config.latestVersion,
                config.resolvedLabel,
                config.apkUrl
            )
        } else if (!existingStatus.checkedOnce) {
            _androidUpdateStatus.value = existingStatus.copy(checkedOnce = true)
        }

        if (config.latestVersion > installedIndex) {
            hasRealtimeUpdateActive = true
            dismissedUpdateVersion = null
            val latestLabel = config.resolvedLabel.ifBlank {
                AndroidUpdateConfig.formatVersionLabelFromIndex(config.latestVersion)
            }
            _availableUpdate.value = AppUpdateInfo(
                latestVersion = latestLabel,
                currentVersion = installedLabel,
                releaseNotes = config.releaseNotes.ifBlank {
                    "Your current version ($installedLabel) is outdated. Version $latestLabel is now live with new features and fixes. Please update now to continue."
                },
                downloadUrl = config.apkUrl.ifBlank {
                    "https://github.com/roliupadhyay/oneclick-native-android/releases/latest/download/OneClickInternet-$latestLabel.apk"
                },
                latestVersionNumber = config.latestVersion,
                currentVersionNumber = installedIndex
            )
        } else if (config.latestVersion > 0 && config.errorMessage == null && hasRealtimeUpdateActive) {
            // Only clear popup when server explicitly confirms a non-zero version <= installedIndex
            hasRealtimeUpdateActive = false
            _availableUpdate.value = null
        }
    }

    private fun observeRealtimeAppUpdate() {
        viewModelScope.launch {
            firestoreBackend.observeAndroidUpdateConfig().collect { config: AndroidUpdateConfig ->
                applyUpdateConfig(config)
            }
        }
    }

    private fun refreshCustomersSnapshotSilently() {
        viewModelScope.launch {
            firestoreBackend.fetchAllCustomersNow().onSuccess { fetched ->
                if (fetched.isNotEmpty()) {
                    _manualCustomersSnapshot.value = fetched
                }
            }
        }
    }

    val fiberPackages: StateFlow<List<FiberPlanPackage>> = combine(
        firestoreBackend.observePlans(),
        _localPlanOverrides
    ) { remotePlans, localOverrides ->
        val base = remotePlans.ifEmpty { OneClickCatalog.fiberPackages }
        base.map { pkg -> localOverrides[pkg.speedMbps] ?: pkg }
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000L), OneClickCatalog.fiberPackages)

    val plansState: StateFlow<UiState<List<BroadbandPlan>>> = fiberPackages
        .map { UiState.Success(OneClickCatalog.toBroadbandPlans(it)) as UiState<List<BroadbandPlan>> }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000L), UiState.Success(OneClickCatalog.allBroadbandPlans))

    val requestsState: StateFlow<UiState<List<NewConnectionRequest>>> = combine(
        firestoreBackend.observeBookings(),
        localStore.requests
    ) { remote, local ->
        val merged = LinkedHashMap<String, NewConnectionRequest>()
        remote.forEach { merged[it.id] = it }
        local.forEach { req ->
            if (!merged.containsKey(req.id)) merged[req.id] = req
        }
        UiState.Success(merged.values.sortedByDescending { it.createdAtMillis }) as UiState<List<NewConnectionRequest>>
    }.stateIn(viewModelScope, SharingStarted.Eagerly, UiState.Success(localStore.requests.value))

    val trackedBookings: StateFlow<List<NewConnectionRequest>> = _trackedMobile
        .flatMapLatest { mobile ->
            val clean = mobile.filter(Char::isDigit)
            if (clean.length < 10) {
                flowOf(emptyList())
            } else {
                combine(
                    firestoreBackend.observeBookingsByMobile(clean),
                    localStore.requests
                ) { remote, local ->
                    val merged = LinkedHashMap<String, NewConnectionRequest>()
                    remote.forEach { merged[it.id] = it }
                    local.filter { it.mobileNumber.filter(Char::isDigit).endsWith(clean) }
                        .forEach { req ->
                            if (!merged.containsKey(req.id)) merged[req.id] = req
                        }
                    merged.values.sortedByDescending { it.createdAtMillis }
                }
            }
        }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000L), emptyList())

    val paymentsState: StateFlow<UiState<List<UtrPaymentSubmission>>> = localStore.payments
        .map { UiState.Success(it) as UiState<List<UtrPaymentSubmission>> }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000L), UiState.Success(localStore.payments.value))

    val nocPayments: StateFlow<List<NocPaymentRecord>> = combine(
        firestoreBackend.observePayments(),
        localStore.payments,
        requestsState
    ) { remotePayments, localUtrs, reqState ->
        val merged = LinkedHashMap<String, NocPaymentRecord>()
        remotePayments.forEach { merged[it.id] = it }
        val knownUtrs = remotePayments.mapNotNull { it.utr.trim().takeIf(String::isNotBlank) }.toMutableSet()
        val linkedBookingIds = remotePayments.mapNotNull { it.linkedBookingId.takeIf(String::isNotBlank) }.toMutableSet()

        localUtrs.forEach { localPay ->
            val key = "local_${localPay.id}"
            if (localPay.utrNumber.isBlank() || localPay.utrNumber !in knownUtrs) {
                merged[key] = NocPaymentRecord(
                    id = key,
                    customerName = localPay.customerName,
                    mobile = localPay.mobileNumber,
                    planName = localPay.planName,
                    amount = localPay.amount,
                    method = "UPI",
                    utr = localPay.utrNumber,
                    status = when (localPay.parsedStatus) {
                        PaymentStatus.VERIFIED -> "Verified"
                        PaymentStatus.REJECTED -> "Rejected"
                        PaymentStatus.PENDING -> "Pending"
                    },
                    source = "Android UPI",
                    createdAtMillis = localPay.createdAtMillis
                )
                if (localPay.utrNumber.isNotBlank()) knownUtrs.add(localPay.utrNumber)
            }
        }

        val bookings = (reqState as? UiState.Success)?.data.orEmpty()
        bookings.filter { it.bookingUtr.isNotBlank() && it.id !in linkedBookingIds && it.bookingUtr !in knownUtrs }
            .forEach { booking ->
                val key = "booking_${booking.id}"
                merged[key] = NocPaymentRecord(
                    id = key,
                    customerName = booking.fullName,
                    mobile = booking.mobileNumber,
                    planName = booking.selectedPlanName.ifBlank { booking.bookingType },
                    amount = booking.amount,
                    method = "UPI",
                    utr = booking.bookingUtr,
                    status = when (booking.parsedStatus) {
                        ConnectionStatus.APPROVED -> "Verified"
                        ConnectionStatus.REJECTED -> "Rejected"
                        ConnectionStatus.PENDING -> "Pending"
                    },
                    source = booking.bookingType,
                    linkedBookingId = booking.id,
                    createdAtMillis = booking.createdAtMillis
                )
            }
        merged.values.sortedByDescending { it.createdAtMillis }
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000L), emptyList())

    val ticketsState: StateFlow<UiState<List<SupportTicket>>> = combine(
        firestoreBackend.observeTickets(),
        firestoreBackend.observeComplaints(),
        localStore.tickets
    ) { remoteTickets, remoteComplaints, local ->
        val merged = LinkedHashMap<String, SupportTicket>()
        remoteTickets.forEach { merged[it.id] = it }
        remoteComplaints.forEach { merged[it.id] = it }
        local.forEach { tkt ->
            if (!merged.containsKey(tkt.id)) merged[tkt.id] = tkt
        }
        UiState.Success(merged.values.sortedByDescending { it.createdAtMillis }) as UiState<List<SupportTicket>>
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000L), UiState.Success(localStore.tickets.value))

    val techJobs: StateFlow<List<NocTechJob>> = firestoreBackend.observeTechnicianJobs()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000L), emptyList())

    val visitorLogs: StateFlow<List<NocVisitorLog>> = firestoreBackend.observeVisitorLogs()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000L), emptyList())

    val activityLogs: StateFlow<List<NocActivityLog>> = firestoreBackend.observeActivityLogs()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000L), emptyList())

    val alerts: StateFlow<List<PushAlert>> = combine(
        firestoreBackend.observeNotices(),
        firestoreBackend.observeNetworkAlerts(),
        localStore.alerts
    ) { remoteNotices, remoteNetworkAlerts, local ->
        val merged = LinkedHashMap<String, PushAlert>()
        remoteNotices.filter { it.isLiveForCustomers }.forEach { merged[it.id] = it }
        remoteNetworkAlerts.filter { it.isLiveForCustomers }.forEach { alert ->
            if (!merged.containsKey(alert.id)) merged[alert.id] = alert
        }
        local.filter { it.isLiveForCustomers }.forEach { alert ->
            if (!merged.containsKey(alert.id)) merged[alert.id] = alert
        }
        val list = merged.values.sortedByDescending { it.createdAtMillis }
        if (list.isNotEmpty()) {
            localStore.handleIncomingAlerts(list)
        }
        list.ifEmpty { OneClickCatalog.defaultAlerts }
    }.stateIn(viewModelScope, SharingStarted.Eagerly, OneClickCatalog.defaultAlerts)

    val consoleNotices: StateFlow<List<PushAlert>> = firestoreBackend.observeAllConsoleNotices()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000L), emptyList())

    fun setAlertLanguage(language: AlertLanguage) {
        _selectedLanguage.value = language
    }

    fun setTrackedMobile(mobile: String) {
        _trackedMobile.value = mobile.filter(Char::isDigit).take(10)
    }

    fun setActiveTab(tab: Int, plansFilter: String? = null) {
        _portalState.value = _portalState.value.copy(
            isAdminMode = false,
            activeTab = tab,
            plansFilter = plansFilter ?: _portalState.value.plansFilter
        )
    }

    fun openBookingWithPlan(planLabel: String? = null) {
        _lastBookingIdPendingPayment.value = null
        val fallback = OneClickCatalog.buildBookingDropdownOptions(fiberPackages.value).first()
        _portalState.value = _portalState.value.copy(
            isAdminMode = false,
            activeTab = 2,
            preselectedBookingPlan = planLabel ?: _portalState.value.preselectedBookingPlan.ifBlank { fallback }
        )
    }

    fun setPlansFilter(filter: String) {
        _portalState.value = _portalState.value.copy(plansFilter = filter)
    }

    fun updatePinCheck(pin: String) {
        _pinCheckCode.value = pin.filter(Char::isDigit).take(6)
    }

    fun openCheckout(
        planName: String,
        amount: Double,
        speedMbps: Int = 100,
        days: Int = 30
    ) {
        _checkoutRequest.value = PlanCheckoutRequest(
            planName = planName,
            amount = amount,
            speedMbps = speedMbps,
            days = days
        )
    }

    fun dismissCheckout() {
        _checkoutRequest.value = null
    }

    fun showMessage(message: String) {
        _snackbarMessage.value = message
    }

    fun clearSnackbar() {
        _snackbarMessage.value = null
    }

    fun toggleAdminMode() {
        val st = _portalState.value
        if (!st.hasAdminAccess) {
            _snackbarMessage.value = "NOC Admin access requires operator credentials."
            return
        }
        val nextAdmin = !st.isAdminMode
        if (nextAdmin) {
            refreshCustomersSnapshotSilently()
        }
        _portalState.value = st.copy(isAdminMode = nextAdmin, activeTab = if (nextAdmin) 4 else 0)
        _snackbarMessage.value = if (nextAdmin) "NOC Command Center opened" else "Returned to Customer App"
    }

    fun logoutOperatorAdmin() {
        localStore.clearOperatorSession()
        _portalState.value = _portalState.value.copy(
            hasAdminAccess = false,
            isAdminMode = false,
            activeTab = 0
        )
        _snackbarMessage.value = "Logged out of NOC Command Center"
    }

    fun verifyOperatorLogin(usernameInput: String, passwordInput: String): Boolean {
        val cleanUser = usernameInput.trim()
        val cleanPass = passwordInput.trim()
        val masterPass = adminPassword.value.ifBlank { localStore.getAdminPassword("9619") }
        val localPass = localStore.getAdminPassword("9619")

        val isMasterMatch = cleanUser.equals("oneclicknet", ignoreCase = true) &&
            (cleanPass == masterPass || cleanPass == localPass)

        val matchedSubOperator = operatorAccounts.value.firstOrNull { op ->
            op.isActive &&
                op.username.equals(cleanUser, ignoreCase = true) &&
                op.password.isNotBlank() &&
                op.password == cleanPass
        }

        return if (isMasterMatch || matchedSubOperator != null) {
            refreshCustomersSnapshotSilently()
            _portalState.value = _portalState.value.copy(hasAdminAccess = true, isAdminMode = true)
            localStore.saveOperatorSession(cleanUser)
            val welcomeRole = matchedSubOperator?.let { "${it.fullName} (${it.role})" } ?: "OneClick NOC Command Center"
            _snackbarMessage.value = "Welcome to $welcomeRole!"
            true
        } else {
            _snackbarMessage.value = "Invalid NOC Admin username or password."
            false
        }
    }

    fun createBookingStep1(
        fullName: String,
        mobile: String,
        email: String,
        address: String,
        pinCode: String,
        planName: String,
        gpsLocation: String = "",
        mapsUrl: String = "",
        latitude: Double? = null,
        longitude: Double? = null,
        kycDocs: KycDocuments = KycDocuments()
    ): String {
        val currentSettings = siteSettings.value
        val created = localStore.addBooking(
            fullName = fullName,
            mobileNumber = mobile,
            email = email,
            fullAddress = address,
            pinCode = pinCode,
            selectedPlanName = planName,
            gpsLocation = gpsLocation,
            mapsUrl = mapsUrl,
            latitude = latitude,
            longitude = longitude,
            kycDocs = kycDocs
        ).copy(
            duration = extractDurationLabel(planName),
            amount = currentSettings.bookingFee,
            upiId = currentSettings.upiId,
            bookingType = "new_connection",
            status = "Order Received"
        )
        _lastBookingIdPendingPayment.value = created.id
        _pendingBookingTrackingId.value = created.trackingId
        val kycNote = if (kycDocs.hasAny) " (${kycDocs.uploadedCount} KYC docs attached)" else ""
        _snackbarMessage.value = "Booking saved (Tracking ID: ${created.trackingId})! Pay ₹${currentSettings.bookingFee.toInt()} via UPI & submit UTR."

        viewModelScope.launch {
            firestoreBackend.saveBooking(created)
        }
        return created.id
    }

    fun submitBookingUtr(requestId: String, utrNumber: String) {
        localStore.attachBookingUtr(requestId, utrNumber)
        _lastBookingIdPendingPayment.value = null
        _pendingBookingTrackingId.value = null
        _snackbarMessage.value = "Booking UTR submitted & synced live to Firestore!"

        viewModelScope.launch {
            firestoreBackend.attachBookingUtr(requestId, utrNumber, siteSettings.value.upiId)
        }
    }

    fun resetBookingStep() {
        _lastBookingIdPendingPayment.value = null
        _pendingBookingTrackingId.value = null
    }

    fun submitUtrPayment(
        customerName: String,
        mobileNumber: String,
        planName: String,
        amount: Double,
        utrNumber: String,
        email: String = "",
        address: String = "Kalyan East (421306)",
        durationLabel: String = extractDurationLabel(planName)
    ) {
        val payment = localStore.addPayment(
            customerName = customerName,
            mobileNumber = mobileNumber,
            customerEmail = email,
            planName = planName,
            amount = amount,
            utrNumber = utrNumber
        )

        val renewTrId = "RENEW/${(100000..999999).random()}"
        val renewDocId = renewTrId.replace("/", "_")
        val renewBooking = NewConnectionRequest(
            id = renewDocId,
            trackingId = renewTrId,
            fullName = customerName.ifBlank { "Customer ($mobileNumber)" },
            mobileNumber = mobileNumber.trim(),
            email = email.trim(),
            fullAddress = address,
            pinCode = if (OneClickCatalog.isServiceablePin(_pinCheckCode.value)) {
                _pinCheckCode.value
            } else {
                OneClickCatalog.DEFAULT_PIN_CODE
            },
            bookingUtr = utrNumber.trim(),
            selectedPlanName = planName,
            duration = durationLabel,
            amount = amount,
            upiId = siteSettings.value.upiId,
            bookingType = "renewal",
            status = "Order Received",
            createdAtMillis = System.currentTimeMillis()
        )

        viewModelScope.launch {
            firestoreBackend.saveBooking(renewBooking)
            firestoreBackend.savePaymentRecord(
                NocPaymentRecord(
                    id = "pay_${renewBooking.id}",
                    customerName = renewBooking.fullName,
                    mobile = renewBooking.mobileNumber,
                    planName = planName,
                    amount = amount,
                    method = "UPI",
                    utr = utrNumber.trim(),
                    status = "Pending",
                    source = "Android Renew Plan",
                    linkedBookingId = renewBooking.id,
                    createdAtMillis = renewBooking.createdAtMillis
                )
            )
        }
        _snackbarMessage.value = "Renewal synced (Tracking ID: $renewTrId)! Verifying within 5–10 mins."
    }

    fun submitSupportTicket(
        customerName: String,
        issueType: String,
        description: String,
        mobile: String
    ) {
        val created = localStore.addTicket(
            customerName = customerName,
            mobileNumber = mobile,
            issueType = issueType,
            description = description
        )
        viewModelScope.launch {
            firestoreBackend.saveSupportTicket(created)
        }
        _snackbarMessage.value = "Support ticket raised! Our Kalyan East engineer will call $mobile."
    }

    fun updateConnectionStatus(id: String, status: ConnectionStatus, assignedTechnician: String? = null) {
        localStore.updateConnectionStatus(id, status)
        if (status == ConnectionStatus.APPROVED) {
            val matchedBooking = (requestsState.value as? UiState.Success)?.data
                ?.firstOrNull { it.id == id }
            if (matchedBooking != null) {
                assignTechnicianAndApproveBooking(
                    booking = matchedBooking,
                    technicianName = assignedTechnician ?: "Kalyan East Fiber Team"
                )
                return
            }
        }
        viewModelScope.launch {
            firestoreBackend.updateBookingStatus(id, status, assignedTechnician)
        }
        _snackbarMessage.value = "Booking status updated to ${status.label}"
    }

    fun assignTechnicianAndApproveBooking(booking: NewConnectionRequest, technicianName: String) {
        val tech = technicianName.trim().ifBlank { "Kalyan East Fiber Team" }
        localStore.updateConnectionStatus(booking.id, ConnectionStatus.APPROVED)
        viewModelScope.launch {
            val activationResult = firestoreBackend.approveAndActivateBooking(booking, tech)
            firestoreBackend.saveTechnicianJob(
                NocTechJob(
                    customerName = booking.fullName,
                    mobile = booking.mobileNumber,
                    address = "${booking.fullAddress} (PIN: ${booking.pinCode})",
                    jobType = if (booking.bookingType.contains("Renew", ignoreCase = true)) "Plan Renewal Follow-up" else "New Fiber Installation",
                    technicianName = tech,
                    status = "Assigned",
                    notes = "Plan: ${booking.selectedPlanName} • Tracking: ${booking.trackingId}",
                    linkedRefId = booking.trackingId.ifBlank { booking.id }
                )
            )
            activationResult.fold(
                onSuccess = { activated ->
                    refreshCustomersSnapshotSilently()
                    _snackbarMessage.value = "Activated ${activated.fullName} (ID: ${activated.customerId}, Exp: ${activated.expiryDate}) & synced to 'customers'!"
                },
                onFailure = {
                    firestoreBackend.updateBookingStatus(booking.id, ConnectionStatus.APPROVED, tech)
                    _snackbarMessage.value = "Booking approved & assigned to $tech!"
                }
            )
        }
    }

    fun updatePaymentStatus(id: String, status: PaymentStatus) {
        localStore.updatePaymentStatus(id, status)
        _snackbarMessage.value = "Payment marked ${status.label}"
    }

    fun updateNocPaymentStatus(payment: NocPaymentRecord, newStatus: String) {
        val mappedPayStatus = when {
            newStatus.equals("Verified", ignoreCase = true) -> PaymentStatus.VERIFIED
            newStatus.equals("Rejected", ignoreCase = true) -> PaymentStatus.REJECTED
            else -> PaymentStatus.PENDING
        }
        val mappedConnStatus = when (mappedPayStatus) {
            PaymentStatus.VERIFIED -> ConnectionStatus.APPROVED
            PaymentStatus.REJECTED -> ConnectionStatus.REJECTED
            PaymentStatus.PENDING -> ConnectionStatus.PENDING
        }

        if (payment.id.startsWith("local_")) {
            localStore.updatePaymentStatus(payment.id.removePrefix("local_"), mappedPayStatus)
        }

        viewModelScope.launch {
            if (!payment.id.startsWith("local_") && !payment.id.startsWith("booking_")) {
                firestoreBackend.updatePaymentRecordStatus(payment.id, newStatus)
            } else {
                firestoreBackend.savePaymentRecord(
                    payment.copy(
                        id = if (payment.id.startsWith("booking_")) "pay_${payment.linkedBookingId}" else "",
                        status = newStatus
                    )
                )
            }
            if (payment.linkedBookingId.isNotBlank()) {
                localStore.updateConnectionStatus(payment.linkedBookingId, mappedConnStatus)
                firestoreBackend.updateBookingStatus(payment.linkedBookingId, mappedConnStatus)
            }
            _snackbarMessage.value = "Payment for ${payment.customerName} marked $newStatus"
        }
    }

    fun upsertCustomer(customer: CustomerAccountRecord) {
        viewModelScope.launch {
            val res = firestoreBackend.upsertCustomer(customer)
            _snackbarMessage.value = if (res.isSuccess) {
                "Customer ${customer.fullName} synced live to Firestore!"
            } else {
                "Failed to save customer: ${res.exceptionOrNull()?.message ?: "check connection"}"
            }
        }
    }

    fun updateCustomerStatus(docId: String, status: String) {
        viewModelScope.launch {
            val res = firestoreBackend.updateCustomerStatus(docId, status)
            _snackbarMessage.value = if (res.isSuccess) {
                "Subscriber status updated to $status"
            } else {
                "Unable to update subscriber status."
            }
        }
    }

    fun renewCustomerAccount(
        customer: CustomerAccountRecord,
        planName: String,
        speedMbps: Int,
        days: Int,
        amount: Double,
        method: String,
        utr: String
    ) {
        val newExpiry = OneClickCatalog.calculateExpiryDate(days)
        viewModelScope.launch {
            val res = firestoreBackend.renewCustomer(
                customer = customer,
                planName = planName,
                speedMbps = speedMbps,
                newExpiryDate = newExpiry,
                amount = amount,
                method = method,
                utr = utr
            )
            _snackbarMessage.value = if (res.isSuccess) {
                "Renewed ${customer.fullName} ($planName) till $newExpiry!"
            } else {
                "Failed renewing customer: ${res.exceptionOrNull()?.message ?: "error"}"
            }
        }
    }

    fun recordManualPaymentOrBill(
        customerId: String,
        customerName: String,
        mobile: String,
        planName: String,
        amount: Double,
        method: String,
        utr: String,
        notes: String
    ) {
        viewModelScope.launch {
            val res = firestoreBackend.savePaymentRecord(
                NocPaymentRecord(
                    customerId = customerId.trim(),
                    customerName = customerName.trim(),
                    mobile = mobile.filter(Char::isDigit).takeLast(10),
                    planName = planName.trim(),
                    amount = amount,
                    method = method,
                    utr = utr.trim(),
                    status = "Verified",
                    source = "Android NOC ($method)",
                    notes = notes.trim()
                )
            )
            _snackbarMessage.value = if (res.isSuccess) {
                "Recorded ₹${amount.toInt()} $method collection & synced to Firestore!"
            } else {
                "Unable to record collection right now."
            }
        }
    }

    fun saveTechnicianJob(job: NocTechJob) {
        viewModelScope.launch {
            val res = firestoreBackend.saveTechnicianJob(job)
            _snackbarMessage.value = if (res.isSuccess) {
                "Technician job dispatched to ${job.technicianName}!"
            } else {
                "Failed creating technician job."
            }
        }
    }

    fun updateTechnicianJobStatus(jobId: String, status: String) {
        viewModelScope.launch {
            val res = firestoreBackend.updateTechnicianJobStatus(jobId, status)
            _snackbarMessage.value = if (res.isSuccess) {
                "Technician job marked $status"
            } else {
                "Unable to update technician job."
            }
        }
    }

    fun refreshNocCommandCenter() {
        viewModelScope.launch {
            val fetched = firestoreBackend.fetchAllCustomersNow().getOrNull()
            if (!fetched.isNullOrEmpty()) {
                _manualCustomersSnapshot.value = fetched
            }
            val totalCount = fetched?.size ?: allCustomers.value.size
            firestoreBackend.logAdminActivity("NOC Sync Refreshed", "Live Firestore (default) streams verified ($totalCount subscribers)", "System")
            _snackbarMessage.value = "Synced $totalCount subscribers & live queues from Firestore!"
        }
    }

    fun updateTicketStatus(id: String, status: TicketStatus) {
        localStore.updateTicketStatus(id, status)
        viewModelScope.launch {
            firestoreBackend.updateTicketStatus(id, status)
        }
        _snackbarMessage.value = "Support ticket marked ${status.label}"
    }

    fun updatePlanRates(
        speedMbps: Int,
        price1M: Int,
        price6M: Int,
        price12M: Int,
        price24M: Int,
        bonusDays: Int = 0
    ) {
        val current = fiberPackages.value.firstOrNull { it.speedMbps == speedMbps } ?: return
        val updatedPkg = current.copy(
            rates = OneClickCatalog.buildTierRates(price1M, price6M, price12M, price24M)
        )
        _localPlanOverrides.value = _localPlanOverrides.value + (speedMbps to updatedPkg)

        viewModelScope.launch {
            val res = firestoreBackend.upsertPlanRates(updatedPkg, bonusDays)
            _snackbarMessage.value = if (res.isSuccess) {
                "${speedMbps} Mbps rates synced live to Firestore!"
            } else {
                "${speedMbps} Mbps rates updated locally (syncs once Firestore rules allow)."
            }
        }
    }

    fun seedDefaultPlansToFirestore() {
        viewModelScope.launch {
            val res = firestoreBackend.seedDefaultPlans()
            _snackbarMessage.value = res.fold(
                onSuccess = { count -> "Seeded all $count built-in Fiber Plans (50–500 Mbps) to Firestore 'plans'!" },
                onFailure = { "Unable to seed plans to Firestore right now. Check connection & rules." }
            )
        }
    }

    fun saveSiteSettings(
        supportPhone: String,
        whatsappNumber: String,
        upiId: String,
        bookingFee: Double
    ) {
        val updated = siteSettings.value.copy(
            supportPhone = supportPhone.trim().ifBlank { OneClickCatalog.SUPPORT_PHONE },
            whatsappNumber = whatsappNumber.trim().ifBlank { OneClickCatalog.SUPPORT_PHONE },
            upiId = upiId.trim().ifBlank { OneClickCatalog.OFFICIAL_UPI_ID },
            bookingFee = if (bookingFee > 0.0) bookingFee else OneClickCatalog.BOOKING_FEE_AMOUNT
        )
        saveFullSiteSettings(updated)
    }

    fun saveFullSiteSettings(updated: SiteSettings) {
        viewModelScope.launch {
            val res = firestoreBackend.updateSiteSettings(updated)
            _snackbarMessage.value = if (res.isSuccess) {
                "Website settings synced two-way with Firestore 'settings/general'!"
            } else {
                "Unable to update Firestore 'settings' right now."
            }
        }
    }

    fun savePaytmConfig(config: NocPaytmConfig) {
        viewModelScope.launch {
            val res = firestoreBackend.savePaytmConfig(config)
            _snackbarMessage.value = if (res.isSuccess) {
                "Paytm & UPI gateway settings saved to Firestore!"
            } else {
                "Unable to save Paytm settings right now."
            }
        }
    }

    fun upsertOperatorAccount(account: NocOperatorAccount) {
        viewModelScope.launch {
            val res = firestoreBackend.upsertOperatorAccount(account)
            _snackbarMessage.value = if (res.isSuccess) {
                "Operator @${account.username} saved to Firestore!"
            } else {
                "Unable to save operator account."
            }
        }
    }

    fun toggleOperatorAccountActive(operatorId: String, isActive: Boolean) {
        viewModelScope.launch {
            val res = firestoreBackend.toggleOperatorAccountActive(operatorId, isActive)
            _snackbarMessage.value = if (res.isSuccess) {
                "Operator account ${if (isActive) "enabled" else "disabled"}."
            } else {
                "Unable to update operator status."
            }
        }
    }

    fun deleteOperatorAccount(operatorId: String) {
        viewModelScope.launch {
            val res = firestoreBackend.deleteOperatorAccount(operatorId)
            _snackbarMessage.value = if (res.isSuccess) {
                "Operator account removed from Firestore."
            } else {
                "Unable to remove operator account."
            }
        }
    }

    fun saveOwnerVerificationConfig(config: NocOwnerVerificationConfig) {
        viewModelScope.launch {
            val res = firestoreBackend.saveOwnerVerificationConfig(config)
            _snackbarMessage.value = if (res.isSuccess) {
                "Owner verification settings synced to Firestore!"
            } else {
                "Unable to save owner verification settings."
            }
        }
    }

    fun sendOwnerVerificationTestOtp(ownerEmail: String) {
        val cleanEmail = ownerEmail.trim()
        if (!cleanEmail.contains("@")) {
            _snackbarMessage.value = "Enter a valid owner email address first."
            return
        }
        viewModelScope.launch {
            val res = backendClient.sendEmailOtp(
                email = cleanEmail,
                customerId = "OWNER-NOC",
                mobile = ownerVerificationConfig.value.ownerMobile
            )
            _snackbarMessage.value = res.fold(
                onSuccess = { "Test verification OTP dispatched to $cleanEmail!" },
                onFailure = { "OTP server notice: ${it.message ?: "check connection"}" }
            )
        }
    }

    fun changeOperatorPassword(currentPass: String, newPass: String): Boolean {
        val cleanCurr = currentPass.trim()
        val cleanNew = newPass.trim()
        val activePass = adminPassword.value.ifBlank { localStore.getAdminPassword("9619") }
        val localPass = localStore.getAdminPassword("9619")
        if (cleanCurr != activePass && cleanCurr != localPass) {
            _snackbarMessage.value = "Current operator password is incorrect."
            return false
        }
        localStore.setAdminPassword(cleanNew)
        viewModelScope.launch {
            val res = firestoreBackend.updateAdminPassword(cleanNew)
            _snackbarMessage.value = if (res.isSuccess) {
                "NOC Operator password updated & synced to Firestore!"
            } else {
                "Operator password updated locally (will sync when online)."
            }
        }
        return true
    }

    fun publishNoticeAndPush(
        titleEn: String,
        bodyEn: String,
        titleHi: String = "",
        bodyHi: String = "",
        titleMr: String = "",
        bodyMr: String = "",
        category: String = "Notice",
        sendFcmPush: Boolean = true
    ) {
        if (titleEn.isBlank() || bodyEn.isBlank()) return
        val alert = PushAlert(
            id = "notice_${System.currentTimeMillis()}",
            title = titleEn.trim(),
            body = bodyEn.trim(),
            titleHi = titleHi.trim(),
            bodyHi = bodyHi.trim(),
            titleMr = titleMr.trim(),
            bodyMr = bodyMr.trim(),
            category = category.ifBlank { "Notice" },
            timestampLabel = "Just now",
            createdAtMillis = System.currentTimeMillis(),
            pushSent = sendFcmPush
        )
        publishConsoleNotice(alert = alert, sendFcmPush = sendFcmPush)
    }

    fun publishConsoleNotice(alert: PushAlert, sendFcmPush: Boolean) {
        if (alert.title.isBlank() || alert.body.isBlank()) {
            _snackbarMessage.value = "Please enter notice title and message before publishing."
            return
        }
        val isLive = alert.status.equals("active", ignoreCase = true) && alert.isActive
        if (isLive) {
            localStore.addAlert(alert)
        }

        viewModelScope.launch {
            val saveRes = firestoreBackend.publishNotice(alert.copy(pushSent = sendFcmPush && isLive))
            if (saveRes.isFailure) {
                _snackbarMessage.value = "Firestore save failed: ${saveRes.exceptionOrNull()?.message ?: "network error"}"
                return@launch
            }
            when {
                alert.status.equals("draft", ignoreCase = true) -> {
                    _snackbarMessage.value = "Draft saved to Firestore 'notices'."
                }
                alert.status.equals("scheduled", ignoreCase = true) -> {
                    _snackbarMessage.value = "Notice scheduled in Firestore 'notices'."
                }
                sendFcmPush -> {
                    val tokens = firestoreBackend.fetchDeviceTokens()
                    val pushResult = backendClient.sendPushNotification(
                        title = alert.title,
                        body = alert.body,
                        topic = OneClickCatalog.FCM_TOPIC_ALL_CUSTOMERS,
                        category = alert.category,
                        priority = alert.priority,
                        noticeType = alert.noticeType,
                        issueCategory = alert.issueCategory,
                        titleMr = alert.titleMr,
                        bodyMr = alert.bodyMr,
                        targetAreas = alert.targetAreas,
                        deviceTokens = tokens,
                        noticeId = alert.id
                    )
                    _snackbarMessage.value = if (pushResult.isSuccess) {
                        "Notice saved to Firestore & FCM push sent (all_customers + ${tokens.size} device tokens)!"
                    } else {
                        "Saved to Firestore 'notices' & live ticker! (Push API: ${pushResult.exceptionOrNull()?.message ?: "queued"})"
                    }
                }
                else -> {
                    _snackbarMessage.value = "Notice published live to Firestore 'notices' & ticker!"
                }
            }
        }
    }

    fun updateNoticeStatus(noticeId: String, newStatus: String, isActive: Boolean) {
        viewModelScope.launch {
            firestoreBackend.updateNoticeStatus(noticeId, newStatus, isActive).onSuccess {
                _snackbarMessage.value = "Notice updated ($newStatus)."
            }.onFailure { err ->
                _snackbarMessage.value = "Failed updating notice: ${err.message ?: "error"}"
            }
        }
    }

    fun deleteNotice(noticeId: String) {
        viewModelScope.launch {
            firestoreBackend.deleteNotice(noticeId).onSuccess {
                _snackbarMessage.value = "Notice deleted from Firestore."
            }.onFailure { err ->
                _snackbarMessage.value = "Failed deleting notice: ${err.message ?: "error"}"
            }
        }
    }

    fun toggleTopBannerEnabled(enabled: Boolean) {
        viewModelScope.launch {
            firestoreBackend.setTopBannerEnabled(enabled).onSuccess {
                _snackbarMessage.value = if (enabled) {
                    "Top Banner turned ON (Web + Android APK + iPhone)."
                } else {
                    "Top Banner turned OFF across Web + Android APK + iPhone."
                }
            }.onFailure { err ->
                _snackbarMessage.value = "Banner toggle failed: ${err.message ?: "error"}"
            }
        }
    }

    fun acknowledgeEmergencyAlert(alertId: String) {
        if (alertId.isBlank()) return
        localStore.acknowledgeEmergencyId(alertId)
        _acknowledgedEmergencyIds.value = localStore.getAcknowledgedEmergencyIds()
    }

    fun broadcastAlert(title: String, body: String) {
        publishNoticeAndPush(titleEn = title, bodyEn = body, sendFcmPush = true)
    }

    // --- Unified Customer Portal Login (Firestore 'customers' + 'bookings' + Dual Email / Mobile OTP) ---
    fun lookupCustomerAndSendOtp(
        identifier: String,
        mode: CustomerLoginMode = CustomerLoginMode.USER_ID_BOTH,
        activity: Activity? = null
    ) {
        val clean = identifier.trim()
        val inputDigits = clean.filter(Char::isDigit)
        if (clean.length < 3 || (mode == CustomerLoginMode.MOBILE_SMS && inputDigits.length < 10 && !clean.contains("_"))) {
            val hint = when (mode) {
                CustomerLoginMode.EMAIL_OTP -> "Enter your registered email address, User ID, or 10-digit mobile number."
                CustomerLoginMode.MOBILE_SMS -> "Enter your registered 10-digit mobile number."
                CustomerLoginMode.WHATSAPP_OTP -> "Enter your registered 10-digit mobile number for WhatsApp OTP."
                CustomerLoginMode.USER_ID_BOTH -> "Enter a valid Customer User ID, 10-digit Mobile, Email, or Tracking ID."
            }
            _customerPortalState.value = _customerPortalState.value.copy(
                loginMode = mode,
                errorMessage = hint
            )
            return
        }

        _customerPortalState.value = CustomerPortalUiState(
            step = CustomerPortalStep.LOOKUP,
            loginMode = mode,
            isLoading = true
        )

        viewModelScope.launch {
            val lookupResult = firestoreBackend.findCustomerByIdOrMobile(clean)
            val cleanTenDigits = clean.filter(Char::isDigit).takeIf { it.length >= 10 }?.takeLast(10).orEmpty()
            val normalizedDocId = clean.replace("/", "_")

            val cachedCustomerFallback = allCustomers.value.firstOrNull { c ->
                c.id.equals(clean, ignoreCase = true) ||
                    c.customerId.equals(clean, ignoreCase = true) ||
                    c.email.trim().equals(clean, ignoreCase = true) ||
                    c.fullName.trim().equals(clean, ignoreCase = true) ||
                    (cleanTenDigits.length == 10 && c.mobileNumber.filter(Char::isDigit).takeLast(10) == cleanTenDigits)
            }

            val cachedBookingFallback = if (cachedCustomerFallback == null) {
                val allReqs = (requestsState.value as? UiState.Success)?.data.orEmpty()
                val matching = allReqs.filter { b ->
                    b.trackingId.equals(clean, ignoreCase = true) ||
                        b.id.equals(clean, ignoreCase = true) ||
                        b.id.equals(normalizedDocId, ignoreCase = true) ||
                        (clean.contains("@") && b.email.trim().equals(clean, ignoreCase = true)) ||
                        (cleanTenDigits.length == 10 && b.mobileNumber.filter(Char::isDigit).takeLast(10) == cleanTenDigits)
                }.sortedByDescending { it.createdAtMillis }
                matching.firstOrNull()?.let { latest ->
                    CustomerAccountRecord(
                        id = "booking_${latest.id}",
                        customerId = latest.trackingId.ifBlank { "OC-${cleanTenDigits.takeLast(4)}" },
                        fullName = latest.fullName,
                        mobileNumber = latest.mobileNumber,
                        email = latest.email,
                        address = "${latest.fullAddress} (PIN: ${latest.pinCode})",
                        activePlan = latest.selectedPlanName,
                        speedMbps = Regex("(\\d+)\\s*mbps", RegexOption.IGNORE_CASE)
                            .find(latest.selectedPlanName)?.groupValues?.getOrNull(1)?.toIntOrNull() ?: 100,
                        expiryDate = if (latest.parsedStatus == ConnectionStatus.APPROVED) {
                            OneClickCatalog.calculateExpiryDate(30)
                        } else {
                            "Pending Activation"
                        },
                        status = latest.status.ifBlank { latest.parsedStatus.label },
                        bills = matching.map { b ->
                            com.example.data.CustomerBillRecord(
                                invoiceNumber = b.trackingId.ifBlank { "OC-${b.id.takeLast(6).uppercase()}" },
                                planName = b.selectedPlanName,
                                amount = b.amount,
                                billingDate = com.example.data.NocDateUtils.formatTimestamp(b.createdAtMillis),
                                status = b.status.ifBlank { b.parsedStatus.label },
                                utrNumber = b.bookingUtr
                            )
                        },
                        pinCode = latest.pinCode,
                        updatedAtMillis = latest.createdAtMillis
                    )
                }
            } else {
                null
            }

            val account = lookupResult.getOrNull() ?: cachedCustomerFallback ?: cachedBookingFallback
            if (account == null) {
                val errMsg = if (lookupResult.isFailure) {
                    "Unable to reach customer records right now. Check connection or try again."
                } else {
                    "No registered subscriber or booking found for '$clean'. Check your User ID, Mobile, Email, or Tracking ID."
                }
                _customerPortalState.value = CustomerPortalUiState(
                    step = CustomerPortalStep.LOOKUP,
                    loginMode = mode,
                    isLoading = false,
                    errorMessage = errMsg
                )
                return@launch
            }

            dispatchOtpForAccount(account = account, mode = mode, activity = activity)
        }
    }

    private suspend fun dispatchOtpForAccount(
        account: CustomerAccountRecord,
        mode: CustomerLoginMode,
        activity: Activity?
    ) {
        val cleanEmail = account.email.trim()
        val hasEmail = cleanEmail.contains("@") && cleanEmail.contains(".")
        val tenDigits = account.mobileNumber.filter(Char::isDigit).takeIf { it.length >= 10 }?.takeLast(10).orEmpty()
        val hasMobile = tenDigits.length == 10

        val wantEmail: Boolean
        val wantMobile: Boolean
        val wantWhatsapp: Boolean
        when (mode) {
            CustomerLoginMode.EMAIL_OTP -> {
                if (!hasEmail) {
                    _customerPortalState.value = CustomerPortalUiState(
                        step = CustomerPortalStep.LOOKUP,
                        loginMode = mode,
                        isLoading = false,
                        errorMessage = if (hasMobile) {
                            "No registered email is saved for ${account.fullName}. Switch to Mobile OTP or WhatsApp OTP tab."
                        } else {
                            "No registered email found for ${account.fullName}. Contact support 7208749934."
                        }
                    )
                    return
                }
                wantEmail = true
                wantMobile = false
                wantWhatsapp = false
            }
            CustomerLoginMode.MOBILE_SMS -> {
                if (!hasMobile) {
                    _customerPortalState.value = CustomerPortalUiState(
                        step = CustomerPortalStep.LOOKUP,
                        loginMode = mode,
                        isLoading = false,
                        errorMessage = if (hasEmail) {
                            "No 10-digit mobile number is saved for ${account.fullName}. Switch to Email OTP tab."
                        } else {
                            "No registered mobile number found for ${account.fullName}."
                        }
                    )
                    return
                }
                wantEmail = false
                wantMobile = true
                wantWhatsapp = false
            }
            CustomerLoginMode.WHATSAPP_OTP -> {
                if (!hasMobile) {
                    _customerPortalState.value = CustomerPortalUiState(
                        step = CustomerPortalStep.LOOKUP,
                        loginMode = mode,
                        isLoading = false,
                        errorMessage = "No registered mobile number found for WhatsApp OTP for ${account.fullName}."
                    )
                    return
                }
                wantEmail = false
                wantMobile = false
                wantWhatsapp = true
            }
            CustomerLoginMode.USER_ID_BOTH -> {
                if (!hasEmail && !hasMobile) {
                    _customerPortalState.value = CustomerPortalUiState(
                        step = CustomerPortalStep.LOOKUP,
                        loginMode = mode,
                        isLoading = false,
                        errorMessage = "No registered email or mobile found for ${account.fullName}. Contact support 7208749934."
                    )
                    return
                }
                wantEmail = hasEmail
                wantMobile = hasMobile
                wantWhatsapp = hasMobile
            }
        }

        val maskedTargets = buildList {
            if (wantEmail) add("Email: ${OneClickBackendClient.maskEmail(cleanEmail)}")
            if (wantWhatsapp || wantMobile) add("Mobile/WhatsApp: ${OneClickBackendClient.maskMobile(tenDigits)}")
        }.joinToString("  •  ")

        var emailOk = false
        var mobileApiOk = false
        var whatsappOk = false
        val dispatchErrors = mutableListOf<String>()

        if (wantEmail) {
            backendClient.sendEmailOtp(
                email = cleanEmail,
                customerId = account.customerId,
                mobile = tenDigits
            ).fold(
                onSuccess = { emailOk = true },
                onFailure = { err -> dispatchErrors.add("Email: ${err.message ?: "pending"}") }
            )
        }

        if (wantWhatsapp) {
            backendClient.sendMsg91WhatsAppOtp(
                mobile = tenDigits,
                customerId = account.customerId,
                customerName = account.fullName
            ).fold(
                onSuccess = { whatsappOk = true },
                onFailure = { err -> dispatchErrors.add("WhatsApp: ${err.message ?: "pending"}") }
            )
        }

        if (wantMobile) {
            backendClient.sendMobileOtp(
                mobile = tenDigits,
                customerId = account.customerId,
                customerName = account.fullName
            ).fold(
                onSuccess = { mobileApiOk = true },
                onFailure = { err -> dispatchErrors.add("SMS: ${err.message ?: "pending"}") }
            )
        }

        val startedPhoneAuth = if ((wantMobile || wantWhatsapp) && activity != null) {
            startFirebasePhoneAuth(tenDigits = tenDigits, activity = activity, account = account)
            true
        } else {
            false
        }

        val sentList = buildList {
            if (emailOk) add("Email")
            if (whatsappOk) add("WhatsApp")
            if (mobileApiOk || startedPhoneAuth) add("SMS")
        }

        val infoText = when {
            sentList.isNotEmpty() -> "OTP dispatched via ${sentList.joinToString(" + ")} to ${OneClickBackendClient.maskMobile(tenDigits)}. Enter 4 or 6-digit OTP below."
            else -> null
        }

        val errText = if (sentList.isEmpty() && dispatchErrors.isNotEmpty()) {
            "OTP dispatch notice: ${dispatchErrors.joinToString("; ")}. Tap Resend OTP to retry."
        } else {
            null
        }

        _customerPortalState.value = CustomerPortalUiState(
            step = CustomerPortalStep.VERIFY_OTP,
            loginMode = mode,
            isLoading = false,
            infoMessage = infoText,
            errorMessage = errText,
            pendingCustomer = account,
            sentEmailChannel = emailOk,
            sentMobileApiChannel = mobileApiOk || whatsappOk,
            sentWhatsappChannel = whatsappOk,
            firebaseVerificationId = _customerPortalState.value.firebaseVerificationId,
            maskedDeliverySummary = maskedTargets
        )
    }

    private fun startFirebasePhoneAuth(
        tenDigits: String,
        activity: Activity,
        account: CustomerAccountRecord
    ) {
        try {
            val auth = FirebaseAuth.getInstance()
            val options = PhoneAuthOptions.newBuilder(auth)
                .setPhoneNumber("+91$tenDigits")
                .setTimeout(60L, TimeUnit.SECONDS)
                .setActivity(activity)
                .setCallbacks(object : PhoneAuthProvider.OnVerificationStateChangedCallbacks() {
                    override fun onVerificationCompleted(credential: PhoneAuthCredential) {
                        viewModelScope.launch {
                            try {
                                auth.signInWithCredential(credential).await()
                                val current = _customerPortalState.value
                                if (current.step == CustomerPortalStep.VERIFY_OTP && current.pendingCustomer?.id == account.id) {
                                    unlockCustomerPortal(account, "Mobile OTP auto-verified! Welcome back, ${account.fullName}.")
                                }
                            } catch (e: Exception) {
                                Log.w("OneClickViewModel", "Auto phone credential sign-in skipped", e)
                            }
                        }
                    }

                    override fun onVerificationFailed(e: FirebaseException) {
                        Log.w("OneClickViewModel", "Firebase Phone Auth notice: ${e.message}", e)
                    }

                    override fun onCodeSent(
                        verificationId: String,
                        token: PhoneAuthProvider.ForceResendingToken
                    ) {
                        val current = _customerPortalState.value
                        if (current.step == CustomerPortalStep.VERIFY_OTP || current.pendingCustomer?.id == account.id) {
                            _customerPortalState.value = current.copy(
                                firebaseVerificationId = verificationId
                            )
                        }
                    }
                })
                .build()
            PhoneAuthProvider.verifyPhoneNumber(options)
        } catch (e: Exception) {
            Log.w("OneClickViewModel", "Unable to start Firebase Phone Auth", e)
        }
    }

    fun resendCustomerOtp(activity: Activity? = null) {
        val current = _customerPortalState.value
        val pending = current.pendingCustomer ?: return
        _customerPortalState.value = current.copy(
            isLoading = true,
            errorMessage = null,
            infoMessage = null,
            firebaseVerificationId = null
        )
        viewModelScope.launch {
            dispatchOtpForAccount(account = pending, mode = current.loginMode, activity = activity)
        }
    }

    fun verifyCustomerEmailOtp(otpCode: String) {
        val current = _customerPortalState.value
        val pending = current.pendingCustomer ?: return
        val cleanOtp = otpCode.filter(Char::isDigit)
        if (cleanOtp.length !in 4..6) {
            _customerPortalState.value = current.copy(
                errorMessage = "Enter the 4 or 6-digit OTP sent to your registered contact."
            )
            return
        }

        _customerPortalState.value = current.copy(
            isLoading = true,
            errorMessage = null
        )
        viewModelScope.launch {
            val cleanEmail = pending.email.trim()
            val tenDigits = pending.mobileNumber.filter(Char::isDigit).takeLast(10)
            var verified = false
            var lastError: String? = null

            // 1. Check MSG91 WhatsApp OTP if requested or in WhatsApp/Both mode
            if (!verified && tenDigits.length == 10 &&
                (current.loginMode == CustomerLoginMode.WHATSAPP_OTP || current.loginMode == CustomerLoginMode.USER_ID_BOTH || current.sentWhatsappChannel)
            ) {
                backendClient.verifyMsg91WhatsAppOtp(
                    mobile = tenDigits,
                    otp = cleanOtp,
                    customerId = pending.customerId
                ).fold(
                    onSuccess = { verified = true },
                    onFailure = { err -> lastError = err.message }
                )
            }

            // 2. Check Email OTP if sent or available for Email / Both modes
            if (!verified && cleanEmail.contains("@") &&
                (current.sentEmailChannel || current.loginMode == CustomerLoginMode.EMAIL_OTP || current.loginMode == CustomerLoginMode.USER_ID_BOTH)
            ) {
                backendClient.verifyEmailOtp(
                    email = cleanEmail,
                    otp = cleanOtp,
                    customerId = pending.customerId,
                    mobile = tenDigits
                ).fold(
                    onSuccess = { verified = true },
                    onFailure = { err -> if (lastError == null) lastError = err.message }
                )
            }

            // 3. Check Mobile SMS backend OTP
            if (!verified && tenDigits.length == 10 &&
                (current.sentMobileApiChannel || current.loginMode == CustomerLoginMode.MOBILE_SMS || current.loginMode == CustomerLoginMode.USER_ID_BOTH)
            ) {
                backendClient.verifyMobileOtp(
                    mobile = tenDigits,
                    otp = cleanOtp,
                    customerId = pending.customerId
                ).fold(
                    onSuccess = { verified = true },
                    onFailure = { err -> if (lastError == null) lastError = err.message }
                )
            }

            // 4. Check Firebase Phone Auth SMS OTP if verificationId is active and 6-digit
            val fbVerificationId = _customerPortalState.value.firebaseVerificationId
            if (!verified && !fbVerificationId.isNullOrBlank() && cleanOtp.length == 6) {
                try {
                    val credential = PhoneAuthProvider.getCredential(fbVerificationId, cleanOtp)
                    FirebaseAuth.getInstance().signInWithCredential(credential).await()
                    verified = true
                } catch (e: Exception) {
                    if (lastError == null) lastError = e.localizedMessage ?: "Invalid SMS OTP code."
                }
            }

            if (verified) {
                unlockCustomerPortal(pending, "Verified! Welcome back, ${pending.fullName}.")
            } else {
                _customerPortalState.value = _customerPortalState.value.copy(
                    isLoading = false,
                    errorMessage = lastError ?: "Invalid or expired OTP. Please check the code and try again."
                )
            }
        }
    }

    private fun unlockCustomerPortal(account: CustomerAccountRecord, infoMsg: String) {
        _customerPortalState.value = CustomerPortalUiState(
            step = CustomerPortalStep.AUTHENTICATED,
            loginMode = _customerPortalState.value.loginMode,
            isCustomerPortalOpen = true,
            isLoading = false,
            authenticatedCustomer = account,
            infoMessage = infoMsg
        )
        localStore.saveCustomerSession(account.id.ifBlank { account.mobileNumber })
        startLiveCustomerSync(account)
        _snackbarMessage.value = "Customer Portal unlocked for ${account.fullName}"
    }

    fun setCustomerPortalOpen(open: Boolean) {
        val current = _customerPortalState.value
        if (current.step == CustomerPortalStep.AUTHENTICATED && current.authenticatedCustomer != null) {
            _customerPortalState.value = current.copy(isCustomerPortalOpen = open)
        }
    }

    fun updateLoggedInCustomerProfile(
        fullName: String,
        email: String,
        address: String,
        area: String,
        pinCode: String
    ) {
        val current = _customerPortalState.value
        val existing = current.authenticatedCustomer ?: return
        val updated = existing.copy(
            fullName = fullName.trim().ifBlank { existing.fullName },
            email = email.trim(),
            address = address.trim().ifBlank { existing.address },
            area = area.trim(),
            pinCode = pinCode.filter(Char::isDigit).take(6).ifBlank { existing.pinCode },
            updatedAtMillis = System.currentTimeMillis()
        )
        _customerPortalState.value = current.copy(authenticatedCustomer = updated)

        viewModelScope.launch {
            val targetRecord = if (updated.id.startsWith("booking_")) {
                updated.copy(id = updated.customerId.replace("/", "_"))
            } else {
                updated
            }
            firestoreBackend.upsertCustomer(targetRecord).fold(
                onSuccess = {
                    refreshCustomersSnapshotSilently()
                    _snackbarMessage.value = "Profile updated & synced to Firestore!"
                },
                onFailure = { err ->
                    _snackbarMessage.value = "Profile update error: ${err.message ?: "Check internet connection"}"
                }
            )
        }
    }

    private fun startLiveCustomerSync(account: CustomerAccountRecord) {
        liveCustomerJob?.cancel()
        if (account.id.isBlank()) return
        if (account.id.startsWith("booking_")) {
            val tenDigits = account.mobileNumber.filter(Char::isDigit).takeLast(10)
            if (tenDigits.length < 10) return
            liveCustomerJob = viewModelScope.launch {
                allCustomers.collect { list ->
                    val promoted = list.firstOrNull { c ->
                        c.mobileNumber.filter(Char::isDigit).takeLast(10) == tenDigits
                    }
                    if (promoted != null && _customerPortalState.value.step == CustomerPortalStep.AUTHENTICATED) {
                        _customerPortalState.value = _customerPortalState.value.copy(
                            authenticatedCustomer = promoted
                        )
                    }
                }
            }
            return
        }
        liveCustomerJob = viewModelScope.launch {
            firestoreBackend.observeCustomerById(account.id).collect { updated ->
                if (updated != null && _customerPortalState.value.step == CustomerPortalStep.AUTHENTICATED) {
                    _customerPortalState.value = _customerPortalState.value.copy(
                        authenticatedCustomer = updated
                    )
                }
            }
        }
    }

    fun resetCustomerOtpStep() {
        liveCustomerJob?.cancel()
        _customerPortalState.value = CustomerPortalUiState(step = CustomerPortalStep.LOOKUP)
    }

    fun logoutCustomerPortal() {
        localStore.clearCustomerSession()
        liveCustomerJob?.cancel()
        _customerPortalState.value = CustomerPortalUiState(step = CustomerPortalStep.LOOKUP)
        _snackbarMessage.value = "Logged out of Customer Portal"
    }

    fun checkUpdateOnOpenOrResume() {
        viewModelScope.launch {
            val latestConfig = firestoreBackend.fetchAndroidUpdateConfigNow()
            applyUpdateConfig(latestConfig)
        }
    }

    fun checkUpdateNow() {
        val installedIndex = BuildConfig.INSTALLED_BUILD_INDEX
        val installedLabel = BuildConfig.INSTALLED_VERSION_LABEL
        viewModelScope.launch {
            val latestConfig = firestoreBackend.fetchAndroidUpdateConfigNow()
            applyUpdateConfig(latestConfig)
            when {
                latestConfig.latestVersion > installedIndex -> {
                    val latestLabel = latestConfig.resolvedLabel.ifBlank { "v${latestConfig.latestVersion}" }
                    _snackbarMessage.value = "New update $latestLabel available! Please update now."
                }
                else -> {
                    val serverLabel = latestConfig.resolvedLabel.ifBlank { installedLabel }
                    _snackbarMessage.value = "You are on the latest version ($installedLabel)"
                }
            }
        }
    }

    // --- GitHub Releases Auto-Update Check (Independent Fallback if Firestore is unreachable) ---
    fun checkForAppUpdate(currentVersionName: String, releasesApiUrl: String) {
        viewModelScope.launch {
            val info = backendClient.checkGitHubUpdate(currentVersionName, releasesApiUrl)
            if (info != null && info.latestVersionNumber > BuildConfig.INSTALLED_BUILD_INDEX) {
                localStore.saveCachedLatestVersion(
                    info.latestVersionNumber,
                    info.latestVersion,
                    info.downloadUrl
                )
                val currentStatus = _androidUpdateStatus.value
                if (info.latestVersionNumber > currentStatus.latestVersion) {
                    _androidUpdateStatus.value = AndroidUpdateConfig(
                        latestVersion = info.latestVersionNumber,
                        versionLabel = info.latestVersion,
                        apkUrl = info.downloadUrl,
                        releaseNotes = info.releaseNotes,
                        errorMessage = null,
                        checkedOnce = true
                    )
                }
                val activeUpdate = _availableUpdate.value
                if (activeUpdate == null || info.latestVersionNumber > activeUpdate.latestVersionNumber) {
                    hasRealtimeUpdateActive = true
                    _availableUpdate.value = info
                }
            }
        }
    }

    fun dismissUpdateDialog() {
        val current = _availableUpdate.value
        if (current != null && current.latestVersionNumber > 0) {
            dismissedUpdateVersion = current.latestVersionNumber
        }
        _availableUpdate.value = null
    }

    private fun extractDurationLabel(planName: String): String {
        val match = Regex("\\((\\d+\\s*Days)\\)", RegexOption.IGNORE_CASE).find(planName)
        return match?.groupValues?.getOrNull(1) ?: when {
            planName.contains("24 Month", ignoreCase = true) -> "730 Days"
            planName.contains("12 Month", ignoreCase = true) -> "365 Days"
            planName.contains("6 Month", ignoreCase = true) -> "180 Days"
            planName.contains("3 Month", ignoreCase = true) -> "90 Days"
            else -> "30 Days"
        }
    }
}
