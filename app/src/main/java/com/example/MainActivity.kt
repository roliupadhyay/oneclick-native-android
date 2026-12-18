package com.example

import android.Manifest
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import com.google.firebase.FirebaseApp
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
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AccountCircle
import androidx.compose.material.icons.filled.AddCircle
import androidx.compose.material.icons.filled.Chat
import androidx.compose.material.icons.filled.HeadsetMic
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Payment
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Tv
import androidx.compose.material.icons.filled.Wifi
import androidx.compose.material.icons.outlined.AccountCircle
import androidx.compose.material.icons.outlined.AddCircle
import androidx.compose.material.icons.outlined.HeadsetMic
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.Payment
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.Tv
import androidx.compose.material.icons.outlined.Wifi
import androidx.compose.material3.DrawerValue
import androidx.compose.material3.Icon
import androidx.compose.material3.ModalDrawerSheet
import androidx.compose.material3.ModalNavigationDrawer
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.NavigationRail
import androidx.compose.material3.NavigationRailItem
import androidx.compose.material3.rememberDrawerState
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SmallFloatingActionButton
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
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
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.ViewModelProvider.AndroidViewModelFactory.Companion.APPLICATION_KEY
import androidx.lifecycle.compose.LocalLifecycleOwner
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
import com.example.ui.CustomerPortalScreen
import com.example.ui.DrawerMenuItemId
import com.example.ui.EmergencyServiceAlertDialog
import com.example.ui.HomeTab
import com.example.ui.NocAdminPortalScreen
import com.example.ui.NocOperatorLoginDialog
import com.example.ui.NotificationDialog
import com.example.ui.OneClickAlertTickerBar
import com.example.ui.OneClickSideDrawerContent
import com.example.ui.OneClickWebsiteTopBar
import com.example.ui.PayBillDialog
import com.example.ui.PlansTab
import com.example.ui.SpeedTestDialog
import com.example.ui.SupportTab
import com.example.ui.TrackAndAdminTab
import com.example.ui.launchExternalUrl
import com.example.ui.launchWhatsApp
import com.example.util.OneClickApkUpdater
import com.example.worker.OneClickWorkScheduler
import androidx.compose.runtime.rememberCoroutineScope
import kotlinx.coroutines.launch
import android.content.Intent
import com.example.ui.theme.OneClickOrange
import com.example.ui.theme.OneClickOrangeBright
import com.example.ui.theme.OneClickTextMuted
import com.example.ui.theme.OneClickTheme
import com.example.ui.theme.OneClickWhatsAppGreen
import com.example.ui.theme.OneClickWhite
import com.example.viewmodel.CustomerPortalStep
import com.example.viewmodel.OneClickViewModel
import kotlinx.coroutines.delay

class MainActivity : ComponentActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        runCatching {
            if (FirebaseApp.getApps(this).isEmpty()) {
                FirebaseApp.initializeApp(this)
            }
        }

        // Create high-importance lock-screen notification channel, subscribe to 'all_customers', and save FCM token
        OneClickFirebaseMessagingService.initFcmAndSubscribe(this)
        OneClickWorkScheduler.scheduleBackgroundNotifications(this)
        handleNotificationIntent(intent)

        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(android.graphics.Color.parseColor("#0C1228"))
        )
        setContent {
            OneClickTheme {
                AppContent()
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleNotificationIntent(intent)
    }

    override fun onStop() {
        super.onStop()
        OneClickWorkScheduler.triggerImmediateBackgroundCheck(this)
    }

    private fun handleNotificationIntent(intent: Intent?) {
        val extras = intent?.extras ?: return
        val apkUrl = extras.getString("apkUrl")
            ?: extras.getString("downloadUrl")
            ?: return
        val buildIndex = extras.getString("buildIndex")?.toIntOrNull()
            ?: extras.getInt("buildIndex", 0)
        if (apkUrl.startsWith("http", ignoreCase = true) && buildIndex > BuildConfig.INSTALLED_BUILD_INDEX) {
            launchExternalUrl(this, apkUrl) {}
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

    val notificationPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { granted ->
        OneClickFirebaseMessagingService.initFcmAndSubscribe(context)
        if (granted) {
            OneClickWorkScheduler.scheduleBackgroundNotifications(context)
            OneClickWorkScheduler.triggerImmediateBackgroundCheck(context)
        }
    }

    var showSplash by remember { mutableStateOf(true) }
    LaunchedEffect(Unit) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) {
                notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
        }

        // Immediate direct HTTPS Firestore REST + GitHub Releases update check on startup
        viewModel.checkUpdateOnOpenOrResume()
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
    val paytmConfig by viewModel.paytmConfig.collectAsStateWithLifecycle()
    val operatorAccounts by viewModel.operatorAccounts.collectAsStateWithLifecycle()
    val ownerVerificationConfig by viewModel.ownerVerificationConfig.collectAsStateWithLifecycle()
    val allCustomers by viewModel.allCustomers.collectAsStateWithLifecycle()
    val plansState by viewModel.plansState.collectAsStateWithLifecycle()
    val requestsState by viewModel.requestsState.collectAsStateWithLifecycle()
    val paymentsState by viewModel.paymentsState.collectAsStateWithLifecycle()
    val nocPayments by viewModel.nocPayments.collectAsStateWithLifecycle()
    val ticketsState by viewModel.ticketsState.collectAsStateWithLifecycle()
    val alerts by viewModel.alerts.collectAsStateWithLifecycle()
    val consoleNotices by viewModel.consoleNotices.collectAsStateWithLifecycle()
    val topBannerSettings by viewModel.topBannerSettings.collectAsStateWithLifecycle()
    val deviceTokensCount by viewModel.deviceTokensCount.collectAsStateWithLifecycle()
    val acknowledgedEmergencyIds by viewModel.acknowledgedEmergencyIds.collectAsStateWithLifecycle()
    val techJobs by viewModel.techJobs.collectAsStateWithLifecycle()
    val visitorLogs by viewModel.visitorLogs.collectAsStateWithLifecycle()
    val activityLogs by viewModel.activityLogs.collectAsStateWithLifecycle()
    val selectedLanguage by viewModel.selectedLanguage.collectAsStateWithLifecycle()
    val trackedMobile by viewModel.trackedMobile.collectAsStateWithLifecycle()
    val trackedBookings by viewModel.trackedBookings.collectAsStateWithLifecycle()
    val customerPortalState by viewModel.customerPortalState.collectAsStateWithLifecycle()
    val pinCheckCode by viewModel.pinCheckCode.collectAsStateWithLifecycle()
    val pendingBookingId by viewModel.lastBookingIdPendingPayment.collectAsStateWithLifecycle()
    val pendingTrackingId by viewModel.pendingBookingTrackingId.collectAsStateWithLifecycle()
    val checkoutRequest by viewModel.checkoutRequest.collectAsStateWithLifecycle()
    val availableUpdate by viewModel.availableUpdate.collectAsStateWithLifecycle()
    val androidUpdateStatus by viewModel.androidUpdateStatus.collectAsStateWithLifecycle()
    val snackbarMessage by viewModel.snackbarMessage.collectAsStateWithLifecycle()

    val snackbarHostState = remember { SnackbarHostState() }
    LaunchedEffect(snackbarMessage) {
        snackbarMessage?.let { msg ->
            snackbarHostState.showSnackbar(msg)
            viewModel.clearSnackbar()
        }
    }

    val lifecycleOwner = LocalLifecycleOwner.current
    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                viewModel.checkUpdateOnOpenOrResume()
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    LaunchedEffect(availableUpdate?.latestVersionNumber, availableUpdate?.latestVersion) {
        val update = availableUpdate ?: return@LaunchedEffect
        if (update.latestVersionNumber > BuildConfig.INSTALLED_BUILD_INDEX) {
            OneClickFirebaseMessagingService.showLockScreenUpdateNotification(
                context = context,
                latestVersion = update.latestVersionNumber,
                downloadUrl = update.downloadUrl,
                latestVersionLabel = update.latestVersion
            )
        }
    }

    var showSpeedTest by remember { mutableStateOf(false) }
    var showNotifications by remember { mutableStateOf(false) }
    var showOperatorLogin by remember { mutableStateOf(false) }

    val isAnyModalOpen = showSpeedTest || showNotifications || showOperatorLogin || checkoutRequest != null
    BackHandler(enabled = isAnyModalOpen || portalState.isAdminMode || portalState.activeTab != 0) {
        when {
            showSpeedTest -> showSpeedTest = false
            showNotifications -> showNotifications = false
            showOperatorLogin -> showOperatorLogin = false
            checkoutRequest != null -> viewModel.dismissCheckout()
            portalState.isAdminMode -> viewModel.toggleAdminMode()
            portalState.activeTab != 0 -> viewModel.setActiveTab(0)
        }
    }

    val navTabs = listOf(
        NavTab("Home", Icons.Filled.Home, Icons.Outlined.Home, "tab_home"),
        NavTab("Plans", Icons.Filled.Wifi, Icons.Outlined.Wifi, "tab_plans"),
        NavTab("IPTV", Icons.Filled.Tv, Icons.Outlined.Tv, "tab_iptv"),
        NavTab("Renew", Icons.Filled.Payment, Icons.Outlined.Payment, "tab_renew"),
        NavTab("Account", Icons.Filled.AccountCircle, Icons.Outlined.AccountCircle, "tab_account")
    )

    val handleTabClick: (Int) -> Unit = { index ->
        when (index) {
            0 -> viewModel.setActiveTab(0)
            1 -> viewModel.setActiveTab(1, "Fiber")
            2 -> viewModel.setActiveTab(1, "IPTV")
            3 -> viewModel.openCheckout("100 Mbps Fiber • 1 Month (30 Days)", 650.0, 100, 30)
            4 -> {
                if (customerPortalState.step == CustomerPortalStep.AUTHENTICATED && customerPortalState.authenticatedCustomer != null) {
                    viewModel.setCustomerPortalOpen(true)
                } else {
                    viewModel.setActiveTab(4)
                }
            }
        }
    }

    val drawerState = rememberDrawerState(initialValue = DrawerValue.Closed)
    val coroutineScope = rememberCoroutineScope()

    BackHandler(enabled = !portalState.isAdminMode && drawerState.isOpen) {
        coroutineScope.launch { drawerState.close() }
    }

    if (portalState.isAdminMode) {
        NocAdminPortalScreen(
            allCustomers = allCustomers,
            fiberPackages = fiberPackages,
            siteSettings = siteSettings,
            paytmConfig = paytmConfig,
            operatorAccounts = operatorAccounts,
            ownerVerificationConfig = ownerVerificationConfig,
            requestsState = requestsState,
            nocPayments = nocPayments,
            ticketsState = ticketsState,
            alerts = alerts,
            consoleNotices = consoleNotices.ifEmpty { alerts },
            topBannerSettings = topBannerSettings,
            deviceTokensCount = deviceTokensCount,
            techJobs = techJobs,
            visitorLogs = visitorLogs,
            activityLogs = activityLogs,
            snackbarHostState = snackbarHostState,
            onRefresh = { viewModel.refreshNocCommandCenter() },
            onUpsertCustomer = { viewModel.upsertCustomer(it) },
            onUpdateCustomerStatus = { docId, st -> viewModel.updateCustomerStatus(docId, st) },
            onRenewCustomer = { cust, plan, speed, days, amt, method, utr ->
                viewModel.renewCustomerAccount(cust, plan, speed, days, amt, method, utr)
            },
            onUpdateConnectionStatus = { id, st -> viewModel.updateConnectionStatus(id, st) },
            onAssignTechAndApproveBooking = { req, tech -> viewModel.assignTechnicianAndApproveBooking(req, tech) },
            onUpdateNocPaymentStatus = { pay, st -> viewModel.updateNocPaymentStatus(pay, st) },
            onRecordManualCollection = { cid, name, mob, plan, amt, method, utr, notes ->
                viewModel.recordManualPaymentOrBill(cid, name, mob, plan, amt, method, utr, notes)
            },
            onUpdateTicketStatus = { id, st -> viewModel.updateTicketStatus(id, st) },
            onSaveTechJob = { job -> viewModel.saveTechnicianJob(job) },
            onUpdateTechJobStatus = { jobId, st -> viewModel.updateTechnicianJobStatus(jobId, st) },
            onUpdatePlanRates = { speed, m1, m6, m12, m24, bonus ->
                viewModel.updatePlanRates(speed, m1, m6, m12, m24, bonus)
            },
            onSeedDefaultPlans = { viewModel.seedDefaultPlansToFirestore() },
            onSaveSiteSettings = { phone, wa, upi, fee ->
                viewModel.saveSiteSettings(phone, wa, upi, fee)
            },
            onSaveFullSiteSettings = { updated -> viewModel.saveFullSiteSettings(updated) },
            onSavePaytmConfig = { cfg -> viewModel.savePaytmConfig(cfg) },
            onUpsertOperator = { op -> viewModel.upsertOperatorAccount(op) },
            onToggleOperatorActive = { id, active -> viewModel.toggleOperatorAccountActive(id, active) },
            onDeleteOperator = { id -> viewModel.deleteOperatorAccount(id) },
            onSaveOwnerVerification = { cfg -> viewModel.saveOwnerVerificationConfig(cfg) },
            onSendOwnerTestOtp = { email -> viewModel.sendOwnerVerificationTestOtp(email) },
            onChangeOperatorPassword = { curr, next -> viewModel.changeOperatorPassword(curr, next) },
            onPublishNoticeAndPush = { tEn, bEn, tHi, bHi, tMr, bMr, cat, push ->
                viewModel.publishNoticeAndPush(tEn, bEn, tHi, bHi, tMr, bMr, cat, push)
            },
            onToggleTopBanner = { enabled -> viewModel.toggleTopBannerEnabled(enabled) },
            onPublishConsoleNotice = { alert, push -> viewModel.publishConsoleNotice(alert, push) },
            onUpdateNoticeStatus = { id, status, isActive -> viewModel.updateNoticeStatus(id, status, isActive) },
            onDeleteNotice = { id -> viewModel.deleteNotice(id) },
            onShowMessage = { msg -> viewModel.showMessage(msg) },
            onToggleAdminMode = { viewModel.toggleAdminMode() },
            onLogoutNoc = { viewModel.logoutOperatorAdmin() }
        )
    } else if (
        customerPortalState.step == CustomerPortalStep.AUTHENTICATED &&
        customerPortalState.isCustomerPortalOpen &&
        customerPortalState.authenticatedCustomer != null
    ) {
        val loggedInCustomer = customerPortalState.authenticatedCustomer!!
        CustomerPortalScreen(
            customer = loggedInCustomer,
            fiberPackages = fiberPackages,
            siteSettings = siteSettings,
            alerts = alerts,
            nocPayments = nocPayments,
            requestsState = requestsState,
            ticketsState = ticketsState,
            snackbarHostState = snackbarHostState,
            onUpdateProfile = { name, email, addr, area, pin ->
                viewModel.updateLoggedInCustomerProfile(name, email, addr, area, pin)
            },
            onSubmitRenewalUtr = { plan, amt, name, mob, email, addr, utr ->
                viewModel.submitUtrPayment(
                    customerName = name,
                    mobileNumber = mob,
                    planName = plan,
                    amount = amt,
                    utrNumber = utr,
                    email = email,
                    address = addr
                )
            },
            onSubmitTicket = { name, issue, desc, mob ->
                viewModel.submitSupportTicket(name, issue, desc, mob)
            },
            onBackToWebsite = { viewModel.setCustomerPortalOpen(false) },
            onSignOut = { viewModel.logoutCustomerPortal() },
            onShowMessage = { msg -> viewModel.showMessage(msg) }
        )
    } else {
    ModalNavigationDrawer(
        drawerState = drawerState,
        drawerContent = {
            ModalDrawerSheet(
                drawerContainerColor = Color(0xFF070F22),
                drawerContentColor = Color.White,
                windowInsets = WindowInsets(0, 0, 0, 0),
                modifier = Modifier
                    .fillMaxHeight()
                    .fillMaxWidth(0.82f)
                    .widthIn(max = 360.dp)
            ) {
                OneClickSideDrawerContent(
                    currentTab = portalState.activeTab,
                    plansFilter = portalState.plansFilter,
                    isCheckoutOpen = checkoutRequest != null,
                    isAdminMode = portalState.isAdminMode,
                    onSelectMenu = { itemId ->
                        when (itemId) {
                            DrawerMenuItemId.HOME -> viewModel.setActiveTab(0)
                            DrawerMenuItemId.FIBER_PLANS -> viewModel.setActiveTab(1, "Fiber")
                            DrawerMenuItemId.IPTV_OTT -> viewModel.setActiveTab(1, "IPTV")
                            DrawerMenuItemId.RENEW_PLAN -> {
                                val defaultPlan = fiberPackages.firstOrNull { it.speedMbps == 100 } ?: fiberPackages.firstOrNull()
                                val rate = defaultPlan?.rates?.firstOrNull()
                                if (defaultPlan != null && rate != null) {
                                    viewModel.openCheckout(
                                        planName = "${defaultPlan.title} • ${rate.cycleLabel}",
                                        amount = rate.totalPrice.toDouble(),
                                        speedMbps = defaultPlan.speedMbps,
                                        days = rate.days
                                    )
                                } else {
                                    viewModel.openCheckout("100 Mbps Fiber • 1 Month (30 Days)", 650.0, 100, 30)
                                }
                            }
                            DrawerMenuItemId.BOOK_CONNECTION -> viewModel.setActiveTab(2)
                            DrawerMenuItemId.TRACK_BOOKING -> viewModel.setActiveTab(4)
                            DrawerMenuItemId.WIFI_SHIFTING -> viewModel.setActiveTab(3)
                        }
                    },
                    onOpenCustomerLogin = {
                        if (customerPortalState.step == CustomerPortalStep.AUTHENTICATED && customerPortalState.authenticatedCustomer != null) {
                            viewModel.setCustomerPortalOpen(true)
                        } else {
                            viewModel.setActiveTab(4)
                        }
                    },
                    onOpenOperatorLogin = {
                        if (portalState.hasAdminAccess) {
                            if (!portalState.isAdminMode) {
                                viewModel.toggleAdminMode()
                            }
                        } else {
                            showOperatorLogin = true
                        }
                    },
                    onDownloadApk = {
                        val apkUrl = availableUpdate?.downloadUrl?.takeIf { it.isNotBlank() }
                            ?: siteSettings.latestApkUrl.takeIf { it.isNotBlank() }
                        val targetUrl = apkUrl ?: OneClickCatalog.WEBSITE_BASE_URL
                        launchExternalUrl(context, targetUrl) { msg ->
                            viewModel.showMessage(msg)
                        }
                    },
                    onShareApp = {
                        val shareUrl = availableUpdate?.downloadUrl?.takeIf { it.isNotBlank() }
                            ?: siteSettings.latestApkUrl.takeIf { it.isNotBlank() }
                            ?: "https://github.com/roliupadhyay/oneclick-native-android/releases/latest"
                        val shareIntent = Intent(Intent.ACTION_SEND).apply {
                            type = "text/plain"
                            putExtra(Intent.EXTRA_SUBJECT, "OneClick Internet Broadband & IPTV")
                            putExtra(
                                Intent.EXTRA_TEXT,
                                "Get lightning-fast 50-500 Mbps Fiber & IPTV in Kalyan East! Download OneClick app & book connection @ ₹300: $shareUrl"
                            )
                        }
                        try {
                            context.startActivity(Intent.createChooser(shareIntent, "Share OneClick App"))
                        } catch (_: Exception) {
                            viewModel.showMessage("No sharing app available on this device.")
                        }
                    },
                    onClose = {
                        coroutineScope.launch { drawerState.close() }
                    }
                )
            }
        }
    ) {
        BoxWithConstraints(modifier = Modifier.fillMaxSize()) {
            val useRail = maxWidth >= 600.dp

            Row(modifier = Modifier.fillMaxSize()) {
                if (useRail && !portalState.isAdminMode) {
                    NavigationRail(containerColor = OneClickWhite) {
                        navTabs.forEachIndexed { index, tab ->
                            NavigationRailItem(
                                selected = portalState.activeTab == index,
                                onClick = { handleTabClick(index) },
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
                                onCustomerLoginClick = {
                                    if (customerPortalState.step == CustomerPortalStep.AUTHENTICATED && customerPortalState.authenticatedCustomer != null) {
                                        viewModel.setCustomerPortalOpen(true)
                                    } else {
                                        viewModel.setActiveTab(4)
                                    }
                                },
                                onOperatorLoginClick = { showOperatorLogin = true },
                                onTrackAdminClick = {
                                    if (portalState.isAdminMode) {
                                        viewModel.toggleAdminMode()
                                    } else {
                                        viewModel.setActiveTab(4)
                                    }
                                },
                                onMenuClick = { coroutineScope.launch { drawerState.open() } }
                            )
                            if (!portalState.isAdminMode && topBannerSettings.isEnabled) {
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
                                    onClick = { handleTabClick(index) },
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
                    when (portalState.activeTab) {
                            0 -> HomeTab(
                                pinCheckCode = pinCheckCode,
                                fiberPackages = fiberPackages,
                                siteSettings = siteSettings,
                                requestsState = requestsState,
                                androidUpdateStatus = androidUpdateStatus,
                                onCheckUpdateClick = {
                                    viewModel.checkUpdateNow()
                                    val currentVersion = OneClickFirebaseMessagingService.getAppVersionName(context)
                                    val releasesUrl = context.getString(R.string.github_releases_api_url)
                                    viewModel.checkForAppUpdate(currentVersion, releasesUrl)
                                },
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
                                onLookupCustomerAndSendOtp = { id, mode, activity ->
                                    viewModel.lookupCustomerAndSendOtp(id, mode, activity)
                                },
                                onVerifyCustomerOtp = { otp -> viewModel.verifyCustomerEmailOtp(otp) },
                                onResendCustomerOtp = { activity -> viewModel.resendCustomerOtp(activity) },
                                onResetCustomerOtpStep = { viewModel.resetCustomerOtpStep() },
                                onLogoutCustomerPortal = { viewModel.logoutCustomerPortal() },
                                onOpenFullCustomerPortal = { viewModel.setCustomerPortalOpen(true) },
                                onOpenPayBill = { plan, amt, speed, days -> viewModel.openCheckout(plan, amt, speed, days) },
                                onToggleAdminMode = { viewModel.toggleAdminMode() },
                                onOpenOperatorLogin = { showOperatorLogin = true },
                                onShowMessage = { msg -> viewModel.showMessage(msg) }
                            )
                    }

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
            supportPhone = siteSettings.whatsappNumber,
            onDismiss = { showOperatorLogin = false },
            onLogin = { username, pass ->
                val success = viewModel.verifyOperatorLogin(username, pass)
                if (success) {
                    showOperatorLogin = false
                }
                success
            },
            onShowMessage = { msg -> viewModel.showMessage(msg) }
        )
    }

    availableUpdate?.let { update ->
        AppUpdateAvailableDialog(
            updateInfo = update,
            onUpdateNow = {
                val targetUrl = update.downloadUrl.takeIf { it.isNotBlank() }
                    ?: OneClickCatalog.WEBSITE_BASE_URL
                launchExternalUrl(context, targetUrl) { msg ->
                    viewModel.showMessage(msg)
                }
            },
            onDismiss = {}
        )
    }

    val activeEmergencyAlert = remember(alerts, acknowledgedEmergencyIds, portalState.isAdminMode) {
        if (portalState.isAdminMode) null
        else alerts.firstOrNull { it.isLiveForCustomers && it.isEmergency && it.id !in acknowledgedEmergencyIds }
    }
    activeEmergencyAlert?.let { emergencyAlert ->
        EmergencyServiceAlertDialog(
            alert = emergencyAlert,
            onAcknowledge = { viewModel.acknowledgeEmergencyAlert(emergencyAlert.id) }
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
