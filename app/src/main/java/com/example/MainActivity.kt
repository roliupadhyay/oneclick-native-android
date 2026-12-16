package com.example

import android.Manifest
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AddCircle
import androidx.compose.material.icons.filled.Chat
import androidx.compose.material.icons.filled.HeadsetMic
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Wifi
import androidx.compose.material.icons.outlined.AddCircle
import androidx.compose.material.icons.outlined.HeadsetMic
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.Wifi
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.NavigationRail
import androidx.compose.material3.NavigationRailItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SmallFloatingActionButton
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.lifecycle.ViewModelProvider.AndroidViewModelFactory.Companion.APPLICATION_KEY
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import com.example.data.OneClickCatalog
import com.example.data.OneClickFirestoreBackend
import com.example.data.OneClickLocalStore
import com.example.fcm.OneClickFirebaseMessagingService
import com.example.ui.AppUpdateAvailableDialog
import com.example.ui.BookConnectionTab
import com.example.ui.HomeTab
import com.example.ui.NocAdminPortalScreen
import com.example.ui.NocOperatorLoginDialog
import com.example.ui.NotificationDialog
import com.example.ui.OneClickAlertTickerBar
import com.example.ui.OneClickWebsiteTopBar
import com.example.ui.PayBillDialog
import com.example.ui.PlansTab
import com.example.ui.SpeedTestDialog
import com.example.ui.SupportTab
import com.example.ui.TrackAndAdminTab
import com.example.ui.launchExternalUrl
import com.example.ui.launchWhatsApp
import com.example.util.OneClickApkUpdater
import com.example.ui.theme.OneClickOrange
import com.example.ui.theme.OneClickOrangeBright
import com.example.ui.theme.OneClickTextMuted
import com.example.ui.theme.OneClickTheme
import com.example.ui.theme.OneClickWhatsAppGreen
import com.example.ui.theme.OneClickWhite
import com.example.viewmodel.OneClickViewModel
import kotlinx.coroutines.delay

class MainActivity : ComponentActivity() {

    private val notificationPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { _ ->
        OneClickFirebaseMessagingService.initFcmAndSubscribe(this)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // Create high-importance lock-screen notification channel, subscribe to 'all_customers', and save FCM token
        OneClickFirebaseMessagingService.initFcmAndSubscribe(this)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) {
                notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
        }

        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(android.graphics.Color.parseColor("#0C1228"))
        )
        setContent {
            OneClickTheme {
                AppContent()
            }
        }
    }
}

private data class NavTab(
    val label: String,
    val selectedIcon: ImageVector,
    val unselectedIcon: ImageVector,
    val testTag: String
)

@Composable
fun AppContent() {
    val context = LocalContext.current
    val viewModel: OneClickViewModel = viewModel(
        factory = viewModelFactory {
            initializer {
                val app = checkNotNull(this[APPLICATION_KEY])
                OneClickViewModel(
                    localStore = OneClickLocalStore(app),
                    firestoreBackend = OneClickFirestoreBackend(app)
                )
            }
        }
    )

    var showSplash by remember { mutableStateOf(true) }
    LaunchedEffect(Unit) {
        // Check GitHub Releases for newer APK version on startup
        val currentVersion = OneClickFirebaseMessagingService.getAppVersionName(context)
        val releasesUrl = context.getString(R.string.github_releases_api_url)
        viewModel.checkForAppUpdate(currentVersion, releasesUrl)

        delay(950)
        showSplash = false
    }

    Box(modifier = Modifier.fillMaxSize()) {
        OneClickMainHost(viewModel = viewModel)

        AnimatedVisibility(
            visible = showSplash,
            exit = fadeOut(animationSpec = tween(durationMillis = 350))
        ) {
            OneClickSplashOverlay()
        }
    }
}

@Composable
private fun OneClickSplashOverlay() {
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xFF0C1228)),
        contentAlignment = Alignment.Center
    ) {
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center
        ) {
            val shape = RoundedCornerShape(28.dp)
            Image(
                painter = painterResource(id = R.drawable.oneclick_logo),
                contentDescription = "OneClick Internet Splash Logo",
                contentScale = ContentScale.Crop,
                modifier = Modifier
                    .size(136.dp)
                    .clip(shape)
                    .border(1.5.dp, Color(0xFF38BDF8).copy(alpha = 0.6f), shape)
            )
            Spacer(modifier = Modifier.height(20.dp))
            Text(
                text = buildAnnotatedString {
                    withStyle(SpanStyle(color = Color.White, fontWeight = FontWeight.ExtraBold)) {
                        append("ONE")
                    }
                    withStyle(SpanStyle(color = OneClickOrangeBright, fontWeight = FontWeight.ExtraBold)) {
                        append("CLICK")
                    }
                },
                fontSize = 30.sp,
                letterSpacing = 1.2.sp
            )
            Spacer(modifier = Modifier.height(4.dp))
            Text(
                text = "INTERNET BROADBAND",
                fontSize = 13.sp,
                fontWeight = FontWeight.Bold,
                color = Color(0xFF38BDF8),
                letterSpacing = 2.sp
            )
        }
    }
}

@Composable
private fun OneClickMainHost(viewModel: OneClickViewModel) {
    val context = LocalContext.current
    val portalState by viewModel.portalState.collectAsStateWithLifecycle()
    val fiberPackages by viewModel.fiberPackages.collectAsStateWithLifecycle()
    val siteSettings by viewModel.siteSettings.collectAsStateWithLifecycle()
    val customersCount by viewModel.customersCount.collectAsStateWithLifecycle()
    val plansState by viewModel.plansState.collectAsStateWithLifecycle()
    val requestsState by viewModel.requestsState.collectAsStateWithLifecycle()
    val paymentsState by viewModel.paymentsState.collectAsStateWithLifecycle()
    val ticketsState by viewModel.ticketsState.collectAsStateWithLifecycle()
    val alerts by viewModel.alerts.collectAsStateWithLifecycle()
    val selectedLanguage by viewModel.selectedLanguage.collectAsStateWithLifecycle()
    val trackedMobile by viewModel.trackedMobile.collectAsStateWithLifecycle()
    val trackedBookings by viewModel.trackedBookings.collectAsStateWithLifecycle()
    val customerPortalState by viewModel.customerPortalState.collectAsStateWithLifecycle()
    val pinCheckCode by viewModel.pinCheckCode.collectAsStateWithLifecycle()
    val pendingBookingId by viewModel.lastBookingIdPendingPayment.collectAsStateWithLifecycle()
    val pendingTrackingId by viewModel.pendingBookingTrackingId.collectAsStateWithLifecycle()
    val checkoutRequest by viewModel.checkoutRequest.collectAsStateWithLifecycle()
    val availableUpdate by viewModel.availableUpdate.collectAsStateWithLifecycle()
    val snackbarMessage by viewModel.snackbarMessage.collectAsStateWithLifecycle()

    val snackbarHostState = remember { SnackbarHostState() }
    LaunchedEffect(snackbarMessage) {
        snackbarMessage?.let { msg ->
            snackbarHostState.showSnackbar(msg)
            viewModel.clearSnackbar()
        }
    }

    var showSpeedTest by remember { mutableStateOf(false) }
    var showNotifications by remember { mutableStateOf(false) }
    var showOperatorLogin by remember { mutableStateOf(false) }

    BackHandler(enabled = portalState.isAdminMode || portalState.activeTab != 0) {
        if (portalState.isAdminMode) {
            viewModel.toggleAdminMode()
        } else {
            viewModel.setActiveTab(0)
        }
    }

    val navTabs = listOf(
        NavTab("Home", Icons.Filled.Home, Icons.Outlined.Home, "tab_home"),
        NavTab("Plans", Icons.Filled.Wifi, Icons.Outlined.Wifi, "tab_plans"),
        NavTab("Book ₹300", Icons.Filled.AddCircle, Icons.Outlined.AddCircle, "tab_book"),
        NavTab("Support", Icons.Filled.HeadsetMic, Icons.Outlined.HeadsetMic, "tab_support"),
        NavTab("Track/Admin", Icons.Filled.Search, Icons.Outlined.Search, "tab_track_admin")
    )

    BoxWithConstraints(modifier = Modifier.fillMaxSize()) {
        val useRail = maxWidth >= 600.dp

        Row(modifier = Modifier.fillMaxSize()) {
            if (useRail && !portalState.isAdminMode) {
                NavigationRail(containerColor = OneClickWhite) {
                    navTabs.forEachIndexed { index, tab ->
                        NavigationRailItem(
                            selected = portalState.activeTab == index,
                            onClick = { viewModel.setActiveTab(index) },
                            icon = {
                                Icon(
                                    imageVector = if (portalState.activeTab == index) tab.selectedIcon else tab.unselectedIcon,
                                    contentDescription = tab.label
                                )
                            },
                            label = { Text(tab.label, maxLines = 1) }
                        )
                    }
                }
            }

            Scaffold(
                modifier = Modifier.weight(1f),
                contentWindowInsets = WindowInsets(0, 0, 0, 0),
                snackbarHost = { SnackbarHost(hostState = snackbarHostState) },
                topBar = {
                    Column {
                        OneClickWebsiteTopBar(
                            isAdminMode = portalState.isAdminMode,
                            unreadAlertsCount = alerts.size,
                            onNotificationsClick = { showNotifications = true },
                            onCustomerLoginClick = { viewModel.setActiveTab(4) },
                            onOperatorLoginClick = { showOperatorLogin = true },
                            onTrackAdminClick = {
                                if (portalState.isAdminMode) {
                                    viewModel.toggleAdminMode()
                                } else {
                                    viewModel.setActiveTab(4)
                                }
                            }
                        )
                        if (!portalState.isAdminMode) {
                            OneClickAlertTickerBar(
                                alerts = alerts,
                                selectedLanguage = selectedLanguage,
                                onSelectLanguage = { viewModel.setAlertLanguage(it) },
                                onTickerClick = { showNotifications = true }
                            )
                        }
                    }
                },
                bottomBar = {
                    if (!useRail && !portalState.isAdminMode) {
                        NavigationBar(
                            containerColor = OneClickWhite,
                            tonalElevation = 8.dp
                        ) {
                            navTabs.forEachIndexed { index, tab ->
                                val selected = portalState.activeTab == index
                                NavigationBarItem(
                                    selected = selected,
                                    onClick = { viewModel.setActiveTab(index) },
                                    icon = {
                                        Icon(
                                            imageVector = if (selected) tab.selectedIcon else tab.unselectedIcon,
                                            contentDescription = tab.label
                                        )
                                    },
                                    label = {
                                        Text(
                                            text = tab.label,
                                            fontSize = 11.sp,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                    },
                                    colors = NavigationBarItemDefaults.colors(
                                        selectedIconColor = OneClickOrange,
                                        selectedTextColor = OneClickOrange,
                                        indicatorColor = OneClickOrange.copy(alpha = 0.14f),
                                        unselectedIconColor = OneClickTextMuted,
                                        unselectedTextColor = OneClickTextMuted
                                    ),
                                    modifier = Modifier.testTag(tab.testTag)
                                )
                            }
                        }
                    }
                }
            ) { innerPadding ->
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(innerPadding)
                ) {
                    if (portalState.isAdminMode) {
                        NocAdminPortalScreen(
                            fiberPackages = fiberPackages,
                            siteSettings = siteSettings,
                            customersCount = customersCount,
                            requestsState = requestsState,
                            paymentsState = paymentsState,
                            ticketsState = ticketsState,
                            onUpdateConnectionStatus = { id, st -> viewModel.updateConnectionStatus(id, st) },
                            onUpdatePaymentStatus = { id, st -> viewModel.updatePaymentStatus(id, st) },
                            onUpdateTicketStatus = { id, st -> viewModel.updateTicketStatus(id, st) },
                            onUpdatePlanRates = { speed, m1, m6, m12, m24 ->
                                viewModel.updatePlanRates(speed, m1, m6, m12, m24)
                            },
                            onSeedDefaultPlans = { viewModel.seedDefaultPlansToFirestore() },
                            onSaveSiteSettings = { phone, wa, upi, fee ->
                                viewModel.saveSiteSettings(phone, wa, upi, fee)
                            },
                            onPublishNoticeAndPush = { tEn, bEn, tHi, bHi, tMr, bMr, cat, push ->
                                viewModel.publishNoticeAndPush(tEn, bEn, tHi, bHi, tMr, bMr, cat, push)
                            },
                            onToggleAdminMode = { viewModel.toggleAdminMode() }
                        )
                    } else {
                        when (portalState.activeTab) {
                            0 -> HomeTab(
                                pinCheckCode = pinCheckCode,
                                fiberPackages = fiberPackages,
                                siteSettings = siteSettings,
                                requestsState = requestsState,
                                onPinChange = { viewModel.updatePinCheck(it) },
                                onBookConnectionClick = { planLabel -> viewModel.openBookingWithPlan(planLabel) },
                                onRenewPlanClick = { plan, amt, speed, days -> viewModel.openCheckout(plan, amt, speed, days) },
                                onNavigateToPlans = { filter -> viewModel.setActiveTab(1, filter) },
                                onNavigateToTrack = { viewModel.setActiveTab(4) },
                                onOpenSpeedTest = { showSpeedTest = true },
                                onOpenOperatorLogin = { showOperatorLogin = true },
                                onShowMessage = { msg -> viewModel.showMessage(msg) }
                            )
                            1 -> PlansTab(
                                selectedFilter = portalState.plansFilter,
                                fiberPackages = fiberPackages,
                                plansState = plansState,
                                onFilterChange = { viewModel.setPlansFilter(it) },
                                onRenewPayPlan = { plan, amt, speed, days -> viewModel.openCheckout(plan, amt, speed, days) },
                                onBookNewConnection = { planLabel -> viewModel.openBookingWithPlan(planLabel) }
                            )
                            2 -> BookConnectionTab(
                                defaultPin = pinCheckCode,
                                preselectedPlan = portalState.preselectedBookingPlan,
                                pendingBookingId = pendingBookingId,
                                pendingTrackingId = pendingTrackingId,
                                fiberPackages = fiberPackages,
                                siteSettings = siteSettings,
                                onCreateBookingStep1 = { name, mob, email, addr, pin, plan, gpsLoc, mapsUrl, lat, lng, kycDocs ->
                                    viewModel.createBookingStep1(
                                        fullName = name,
                                        mobile = mob,
                                        email = email,
                                        address = addr,
                                        pinCode = pin,
                                        planName = plan,
                                        gpsLocation = gpsLoc,
                                        mapsUrl = mapsUrl,
                                        latitude = lat,
                                        longitude = lng,
                                        kycDocs = kycDocs
                                    )
                                },
                                onSubmitBookingUtr = { reqId, utr ->
                                    viewModel.submitBookingUtr(reqId, utr)
                                },
                                onResetBookingStep = { viewModel.resetBookingStep() },
                                onShowMessage = { msg -> viewModel.showMessage(msg) }
                            )
                            3 -> SupportTab(
                                ticketsState = ticketsState,
                                fiberPackages = fiberPackages,
                                onOpenSpeedTest = { showSpeedTest = true },
                                onSubmitTicket = { name, issue, desc, mob ->
                                    viewModel.submitSupportTicket(name, issue, desc, mob)
                                },
                                onShowMessage = { msg -> viewModel.showMessage(msg) }
                            )
                            else -> TrackAndAdminTab(
                                requestsState = requestsState,
                                paymentsState = paymentsState,
                                trackedMobile = trackedMobile,
                                trackedBookings = trackedBookings,
                                customerPortalState = customerPortalState,
                                alerts = alerts,
                                selectedLanguage = selectedLanguage,
                                hasAdminAccess = portalState.hasAdminAccess,
                                onTrackMobile = { mob -> viewModel.setTrackedMobile(mob) },
                                onSelectLanguage = { lang -> viewModel.setAlertLanguage(lang) },
                                onLookupCustomerAndSendOtp = { id -> viewModel.lookupCustomerAndSendOtp(id) },
                                onVerifyCustomerOtp = { otp -> viewModel.verifyCustomerEmailOtp(otp) },
                                onResendCustomerOtp = { viewModel.resendCustomerOtp() },
                                onResetCustomerOtpStep = { viewModel.resetCustomerOtpStep() },
                                onLogoutCustomerPortal = { viewModel.logoutCustomerPortal() },
                                onOpenPayBill = { plan, amt, speed, days -> viewModel.openCheckout(plan, amt, speed, days) },
                                onToggleAdminMode = { viewModel.toggleAdminMode() },
                                onOpenOperatorLogin = { showOperatorLogin = true },
                                onShowMessage = { msg -> viewModel.showMessage(msg) }
                            )
                        }
                    }

                    if (!portalState.isAdminMode) {
                        SmallFloatingActionButton(
                            onClick = {
                                launchWhatsApp(context, siteSettings.whatsappNumber) { msg ->
                                    viewModel.showMessage(msg)
                                }
                            },
                            containerColor = OneClickWhatsAppGreen,
                            contentColor = Color.White,
                            modifier = Modifier
                                .align(Alignment.BottomEnd)
                                .padding(end = 12.dp, bottom = 6.dp)
                                .testTag("whatsapp_fab")
                        ) {
                            Icon(Icons.Filled.Chat, contentDescription = "WhatsApp Support ${siteSettings.whatsappNumber}")
                        }
                    }
                }
            }
        }
    }

    if (showSpeedTest) {
        SpeedTestDialog(onDismiss = { showSpeedTest = false })
    }

    if (showNotifications) {
        NotificationDialog(
            alerts = alerts,
            selectedLanguage = selectedLanguage,
            onSelectLanguage = { viewModel.setAlertLanguage(it) },
            onDismiss = { showNotifications = false }
        )
    }

    if (showOperatorLogin) {
        NocOperatorLoginDialog(
            onDismiss = { showOperatorLogin = false },
            onLogin = { username, pass ->
                val success = viewModel.verifyOperatorLogin(username, pass)
                if (success) {
                    showOperatorLogin = false
                }
            }
        )
    }

    availableUpdate?.let { update ->
        AppUpdateAvailableDialog(
            updateInfo = update,
            onUpdateNow = {
                viewModel.dismissUpdateDialog()
                OneClickApkUpdater.downloadAndInstallApk(context, update.downloadUrl) { msg ->
                    viewModel.showMessage(msg)
                }
            },
            onDismiss = { viewModel.dismissUpdateDialog() }
        )
    }

    checkoutRequest?.let { checkout ->
        PayBillDialog(
            checkout = checkout,
            fiberPackages = fiberPackages,
            upiId = siteSettings.upiId,
            onDismiss = { viewModel.dismissCheckout() },
            onSubmitUtr = { chosenPlan, chosenAmount, customerName, mobile, email, address, utr ->
                viewModel.submitUtrPayment(
                    customerName = customerName,
                    mobileNumber = mobile,
                    planName = chosenPlan,
                    amount = chosenAmount,
                    utrNumber = utr,
                    email = email,
                    address = address
                )
                viewModel.dismissCheckout()
            },
            onShowMessage = { msg -> viewModel.showMessage(msg) }
        )
    }
}
