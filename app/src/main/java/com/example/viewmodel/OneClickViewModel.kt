package com.example.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.data.AlertLanguage
import com.example.data.AppUpdateInfo
import com.example.data.BroadbandPlan
import com.example.data.ConnectionStatus
import com.example.data.CustomerAccountRecord
import com.example.data.FiberPlanPackage
import com.example.data.KycDocuments
import com.example.data.NewConnectionRequest
import com.example.data.OneClickCatalog
import com.example.data.OneClickFirestoreBackend
import com.example.data.OneClickLocalStore
import com.example.data.PaymentStatus
import com.example.data.PushAlert
import com.example.data.SiteSettings
import com.example.data.SupportTicket
import com.example.data.TicketStatus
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

data class CustomerPortalUiState(
    val step: CustomerPortalStep = CustomerPortalStep.LOOKUP,
    val isLoading: Boolean = false,
    val errorMessage: String? = null,
    val infoMessage: String? = null,
    val pendingCustomer: CustomerAccountRecord? = null,
    val authenticatedCustomer: CustomerAccountRecord? = null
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

    val siteSettings: StateFlow<SiteSettings> = firestoreBackend.observeSettings()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000L), SiteSettings())

    val customersCount: StateFlow<Int> = firestoreBackend.observeCustomersCount()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000L), 0)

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
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000L), UiState.Success(localStore.requests.value))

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

    val ticketsState: StateFlow<UiState<List<SupportTicket>>> = combine(
        firestoreBackend.observeTickets(),
        localStore.tickets
    ) { remote, local ->
        val merged = LinkedHashMap<String, SupportTicket>()
        remote.forEach { merged[it.id] = it }
        local.forEach { tkt ->
            if (!merged.containsKey(tkt.id)) merged[tkt.id] = tkt
        }
        UiState.Success(merged.values.sortedByDescending { it.createdAtMillis }) as UiState<List<SupportTicket>>
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000L), UiState.Success(localStore.tickets.value))

    val alerts: StateFlow<List<PushAlert>> = combine(
        firestoreBackend.observeNotices(),
        localStore.alerts
    ) { remote, local ->
        val merged = LinkedHashMap<String, PushAlert>()
        remote.forEach { merged[it.id] = it }
        local.forEach { alert ->
            if (!merged.containsKey(alert.id)) merged[alert.id] = alert
        }
        val list = merged.values.sortedByDescending { it.createdAtMillis }
        list.ifEmpty { OneClickCatalog.defaultAlerts }
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000L), OneClickCatalog.defaultAlerts)

    fun setAlertLanguage(language: AlertLanguage) {
        _selectedLanguage.value = language
    }

    fun setTrackedMobile(mobile: String) {
        _trackedMobile.value = mobile.filter(Char::isDigit).take(10)
    }

    fun setActiveTab(tab: Int, plansFilter: String? = null) {
        _portalState.value = _portalState.value.copy(
            activeTab = tab,
            plansFilter = plansFilter ?: _portalState.value.plansFilter
        )
    }

    fun openBookingWithPlan(planLabel: String? = null) {
        _lastBookingIdPendingPayment.value = null
        val fallback = OneClickCatalog.buildBookingDropdownOptions(fiberPackages.value).first()
        _portalState.value = _portalState.value.copy(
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
        _portalState.value = st.copy(isAdminMode = nextAdmin, activeTab = if (nextAdmin) 4 else 0)
        _snackbarMessage.value = if (nextAdmin) "NOC Command Center opened" else "Returned to Customer App"
    }

    fun verifyOperatorLogin(usernameInput: String, passwordInput: String): Boolean {
        return if (usernameInput.trim().equals("oneclicknet", ignoreCase = true) &&
            passwordInput.trim() == "9619"
        ) {
            _portalState.value = _portalState.value.copy(hasAdminAccess = true, isAdminMode = true)
            _snackbarMessage.value = "Welcome to OneClick NOC Command Center!"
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
            bookingType = "New Connection",
            status = "Pending"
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
        val renewBooking = NewConnectionRequest(
            id = "renew_${payment.id}",
            trackingId = renewTrId,
            fullName = customerName.ifBlank { "Customer ($mobileNumber)" },
            mobileNumber = mobileNumber.trim(),
            email = email.trim(),
            fullAddress = address,
            pinCode = _pinCheckCode.value.ifBlank { OneClickCatalog.DEFAULT_PIN_CODE },
            bookingUtr = utrNumber.trim(),
            selectedPlanName = planName,
            duration = durationLabel,
            amount = amount,
            upiId = siteSettings.value.upiId,
            bookingType = "Renew Plan",
            status = "Pending",
            createdAtMillis = System.currentTimeMillis()
        )

        viewModelScope.launch {
            firestoreBackend.saveBooking(renewBooking)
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

    fun updateConnectionStatus(id: String, status: ConnectionStatus) {
        localStore.updateConnectionStatus(id, status)
        viewModelScope.launch {
            firestoreBackend.updateBookingStatus(id, status)
        }
        _snackbarMessage.value = "Booking status updated to ${status.label}"
    }

    fun updatePaymentStatus(id: String, status: PaymentStatus) {
        localStore.updatePaymentStatus(id, status)
        _snackbarMessage.value = "Payment marked ${status.label}"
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
        price24M: Int
    ) {
        val current = fiberPackages.value.firstOrNull { it.speedMbps == speedMbps } ?: return
        val updatedPkg = current.copy(
            rates = OneClickCatalog.buildTierRates(price1M, price6M, price12M, price24M)
        )
        _localPlanOverrides.value = _localPlanOverrides.value + (speedMbps to updatedPkg)

        viewModelScope.launch {
            val res = firestoreBackend.upsertPlanRates(updatedPkg)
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
        viewModelScope.launch {
            val res = firestoreBackend.updateSiteSettings(updated)
            _snackbarMessage.value = if (res.isSuccess) {
                "Site settings synced two-way with Firestore 'settings'!"
            } else {
                "Unable to update Firestore 'settings' right now."
            }
        }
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
            createdAtMillis = System.currentTimeMillis()
        )
        localStore.addAlert(alert)

        viewModelScope.launch {
            firestoreBackend.publishNotice(alert)
            if (sendFcmPush) {
                val pushResult = backendClient.sendPushNotification(
                    title = alert.title,
                    body = alert.body,
                    topic = OneClickCatalog.FCM_TOPIC_ALL_CUSTOMERS,
                    category = alert.category
                )
                _snackbarMessage.value = if (pushResult.isSuccess) {
                    "Notice published & FCM push sent to all_customers!"
                } else {
                    "Notice published to ticker & Firestore (Push API: ${pushResult.exceptionOrNull()?.message ?: "offline"})"
                }
            } else {
                _snackbarMessage.value = "Notice published live to scrolling alert ticker!"
            }
        }
    }

    fun broadcastAlert(title: String, body: String) {
        publishNoticeAndPush(titleEn = title, bodyEn = body, sendFcmPush = true)
    }

    // --- Customer Portal Login (Firestore 'customers' + Live Email OTP) ---
    fun lookupCustomerAndSendOtp(identifier: String) {
        val clean = identifier.trim()
        if (clean.length < 4) {
            _customerPortalState.value = _customerPortalState.value.copy(
                errorMessage = "Enter a valid Customer ID or 10-digit Mobile Number."
            )
            return
        }

        _customerPortalState.value = CustomerPortalUiState(
            step = CustomerPortalStep.LOOKUP,
            isLoading = true
        )

        viewModelScope.launch {
            val lookupResult = firestoreBackend.findCustomerByIdOrMobile(clean)
            val account = lookupResult.getOrNull()
            if (account == null) {
                val errMsg = if (lookupResult.isFailure) {
                    "Unable to reach customer records right now. Check connection or try again."
                } else {
                    "No customer account found for '$clean'. Please check Customer ID / Mobile Number or contact 7208749934."
                }
                _customerPortalState.value = CustomerPortalUiState(
                    step = CustomerPortalStep.LOOKUP,
                    isLoading = false,
                    errorMessage = errMsg
                )
                return@launch
            }

            if (account.email.isBlank()) {
                _customerPortalState.value = CustomerPortalUiState(
                    step = CustomerPortalStep.LOOKUP,
                    isLoading = false,
                    errorMessage = "No registered email found for ${account.fullName}. Contact support 7208749934 to update your email."
                )
                return@launch
            }

            val otpResult = backendClient.sendEmailOtp(
                email = account.email,
                customerId = account.customerId,
                mobile = account.mobileNumber
            )

            otpResult.fold(
                onSuccess = { msg ->
                    _customerPortalState.value = CustomerPortalUiState(
                        step = CustomerPortalStep.VERIFY_OTP,
                        isLoading = false,
                        infoMessage = msg,
                        pendingCustomer = account
                    )
                },
                onFailure = { err ->
                    _customerPortalState.value = CustomerPortalUiState(
                        step = CustomerPortalStep.VERIFY_OTP,
                        isLoading = false,
                        pendingCustomer = account,
                        errorMessage = "OTP email dispatch notice: ${err.message ?: "Unable to reach OTP server"}. Tap Resend OTP to retry."
                    )
                }
            )
        }
    }

    fun resendCustomerOtp() {
        val pending = _customerPortalState.value.pendingCustomer ?: return
        _customerPortalState.value = _customerPortalState.value.copy(
            isLoading = true,
            errorMessage = null,
            infoMessage = null
        )
        viewModelScope.launch {
            val res = backendClient.sendEmailOtp(
                email = pending.email,
                customerId = pending.customerId,
                mobile = pending.mobileNumber
            )
            res.fold(
                onSuccess = { msg ->
                    _customerPortalState.value = _customerPortalState.value.copy(
                        isLoading = false,
                        infoMessage = msg,
                        errorMessage = null
                    )
                },
                onFailure = { err ->
                    _customerPortalState.value = _customerPortalState.value.copy(
                        isLoading = false,
                        errorMessage = err.message ?: "Failed to resend OTP."
                    )
                }
            )
        }
    }

    fun verifyCustomerEmailOtp(otpCode: String) {
        val pending = _customerPortalState.value.pendingCustomer ?: return
        val cleanOtp = otpCode.filter(Char::isDigit)
        if (cleanOtp.length != 6) {
            _customerPortalState.value = _customerPortalState.value.copy(
                errorMessage = "Enter the 6-digit OTP sent to your registered email."
            )
            return
        }

        _customerPortalState.value = _customerPortalState.value.copy(
            isLoading = true,
            errorMessage = null
        )
        viewModelScope.launch {
            val result = backendClient.verifyEmailOtp(
                email = pending.email,
                otp = cleanOtp,
                customerId = pending.customerId,
                mobile = pending.mobileNumber
            )
            result.fold(
                onSuccess = {
                    _customerPortalState.value = CustomerPortalUiState(
                        step = CustomerPortalStep.AUTHENTICATED,
                        isLoading = false,
                        authenticatedCustomer = pending,
                        infoMessage = "Verified! Welcome back, ${pending.fullName}."
                    )
                    startLiveCustomerSync(pending)
                    _snackbarMessage.value = "Customer Portal unlocked for ${pending.fullName}"
                },
                onFailure = { err ->
                    _customerPortalState.value = _customerPortalState.value.copy(
                        isLoading = false,
                        errorMessage = err.message ?: "Invalid 6-digit OTP. Please try again."
                    )
                }
            )
        }
    }

    private fun startLiveCustomerSync(account: CustomerAccountRecord) {
        liveCustomerJob?.cancel()
        if (account.id.isBlank()) return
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
        liveCustomerJob?.cancel()
        _customerPortalState.value = CustomerPortalUiState(step = CustomerPortalStep.LOOKUP)
        _snackbarMessage.value = "Logged out of Customer Portal"
    }

    // --- GitHub Releases Auto-Update Check ---
    fun checkForAppUpdate(currentVersionName: String, releasesApiUrl: String) {
        viewModelScope.launch {
            val info = backendClient.checkGitHubUpdate(currentVersionName, releasesApiUrl)
            if (info != null) {
                _availableUpdate.value = info
            }
        }
    }

    fun dismissUpdateDialog() {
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
