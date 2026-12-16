package com.example.ui

import androidx.activity.compose.BackHandler
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.automirrored.outlined.Logout
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Menu
import androidx.compose.material.icons.outlined.Assessment
import androidx.compose.material.icons.outlined.Bolt
import androidx.compose.material.icons.outlined.Campaign
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.CreditCard
import androidx.compose.material.icons.outlined.CurrencyRupee
import androidx.compose.material.icons.outlined.Dashboard
import androidx.compose.material.icons.outlined.Engineering
import androidx.compose.material.icons.outlined.Groups
import androidx.compose.material.icons.outlined.HeadsetMic
import androidx.compose.material.icons.outlined.History
import androidx.compose.material.icons.outlined.Key
import androidx.compose.material.icons.outlined.Language
import androidx.compose.material.icons.outlined.Link
import androidx.compose.material.icons.outlined.ManageAccounts
import androidx.compose.material.icons.outlined.NotificationsActive
import androidx.compose.material.icons.outlined.Payments
import androidx.compose.material.icons.outlined.PostAdd
import androidx.compose.material.icons.outlined.ReceiptLong
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.material.icons.outlined.Security
import androidx.compose.material.icons.outlined.ShowChart
import androidx.compose.material.icons.outlined.VerifiedUser
import androidx.compose.material.icons.outlined.Visibility
import androidx.compose.material.icons.outlined.WarningAmber
import androidx.compose.material.icons.outlined.Wifi
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.DrawerValue
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.ModalDrawerSheet
import androidx.compose.material3.ModalNavigationDrawer
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.material3.rememberDrawerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.ConnectionStatus
import com.example.data.CustomerAccountRecord
import com.example.data.FiberPlanPackage
import com.example.data.NewConnectionRequest
import com.example.data.NocActivityLog
import com.example.data.NocDateUtils
import com.example.data.NocOperatorAccount
import com.example.data.NocOwnerVerificationConfig
import com.example.data.NocPaymentRecord
import com.example.data.NocPaytmConfig
import com.example.data.NocTechJob
import com.example.data.NocVisitorLog
import com.example.data.OneClickCatalog
import com.example.data.PushAlert
import com.example.data.SiteSettings
import com.example.data.SupportTicket
import com.example.data.TicketStatus
import com.example.data.TopBannerSettings
import com.example.data.UiState
import com.example.ui.theme.MonoFontFamily
import com.example.ui.theme.OneClickOrangeBright
import kotlinx.coroutines.launch

private data class NocDrawerItem(
    val section: NocSection,
    val label: String,
    val icon: ImageVector,
    val badgeCount: Int? = null
)

@Composable
fun NocAdminPortalScreen(
    allCustomers: List<CustomerAccountRecord>,
    fiberPackages: List<FiberPlanPackage>,
    siteSettings: SiteSettings = SiteSettings(),
    paytmConfig: NocPaytmConfig = NocPaytmConfig(),
    operatorAccounts: List<NocOperatorAccount> = emptyList(),
    ownerVerificationConfig: NocOwnerVerificationConfig = NocOwnerVerificationConfig(),
    requestsState: UiState<List<NewConnectionRequest>>,
    nocPayments: List<NocPaymentRecord>,
    ticketsState: UiState<List<SupportTicket>>,
    alerts: List<PushAlert>,
    consoleNotices: List<PushAlert> = alerts,
    topBannerSettings: TopBannerSettings = TopBannerSettings(),
    deviceTokensCount: Int = 0,
    techJobs: List<NocTechJob>,
    visitorLogs: List<NocVisitorLog>,
    activityLogs: List<NocActivityLog>,
    snackbarHostState: SnackbarHostState,
    onRefresh: () -> Unit,
    onUpsertCustomer: (CustomerAccountRecord) -> Unit,
    onUpdateCustomerStatus: (docId: String, status: String) -> Unit,
    onRenewCustomer: (CustomerAccountRecord, String, Int, Int, Double, String, String) -> Unit,
    onUpdateConnectionStatus: (String, ConnectionStatus) -> Unit,
    onAssignTechAndApproveBooking: (NewConnectionRequest, String) -> Unit,
    onUpdateNocPaymentStatus: (NocPaymentRecord, String) -> Unit,
    onRecordManualCollection: (String, String, String, String, Double, String, String, String) -> Unit,
    onUpdateTicketStatus: (String, TicketStatus) -> Unit,
    onSaveTechJob: (NocTechJob) -> Unit,
    onUpdateTechJobStatus: (String, String) -> Unit,
    onUpdatePlanRates: (speedMbps: Int, m1: Int, m6: Int, m12: Int, m24: Int, bonusDays: Int) -> Unit,
    onSeedDefaultPlans: () -> Unit,
    onSaveSiteSettings: (phone: String, whatsapp: String, upiId: String, bookingFee: Double) -> Unit,
    onSaveFullSiteSettings: (SiteSettings) -> Unit = {},
    onSavePaytmConfig: (NocPaytmConfig) -> Unit = {},
    onUpsertOperator: (NocOperatorAccount) -> Unit = {},
    onToggleOperatorActive: (String, Boolean) -> Unit = { _, _ -> },
    onDeleteOperator: (String) -> Unit = {},
    onSaveOwnerVerification: (NocOwnerVerificationConfig) -> Unit = {},
    onSendOwnerTestOtp: (String) -> Unit = {},
    onChangeOperatorPassword: (String, String) -> Boolean = { _, _ -> false },
    onPublishNoticeAndPush: (
        titleEn: String,
        bodyEn: String,
        titleHi: String,
        bodyHi: String,
        titleMr: String,
        bodyMr: String,
        category: String,
        sendFcmPush: Boolean
    ) -> Unit,
    onToggleTopBanner: (Boolean) -> Unit = {},
    onPublishConsoleNotice: (PushAlert, Boolean) -> Unit = { _, _ -> },
    onUpdateNoticeStatus: (String, String, Boolean) -> Unit = { _, _, _ -> },
    onDeleteNotice: (String) -> Unit = {},
    onShowMessage: (String) -> Unit,
    onToggleAdminMode: () -> Unit,
    onLogoutNoc: () -> Unit = onToggleAdminMode
) {
    val bookings = (requestsState as? UiState.Success)?.data.orEmpty()
    val tickets = (ticketsState as? UiState.Success)?.data.orEmpty()

    var currentSection by remember { mutableStateOf(NocSection.DASHBOARD) }
    var customerSpeedFilter by remember { mutableStateOf<Int?>(null) }

    val drawerState = rememberDrawerState(initialValue = DrawerValue.Closed)
    val coroutineScope = rememberCoroutineScope()

    val expiringOrExpiredCount = remember(allCustomers) {
        allCustomers.count { NocDateUtils.isCustomerExpired(it) || NocDateUtils.isCustomerExpiringSoon(it, NocDateUtils.EXPIRING_SOON_DAYS) }
    }
    val pendingUtrCount = remember(nocPayments) { nocPayments.count { it.isPending } }
    val openComplaintsCount = remember(tickets) { tickets.count { it.parsedStatus != TicketStatus.RESOLVED } }

    // Complete Website NOC Sidebar Menu (All 23 Sections in Exact Order + Bottom Back to Home / Logout)
    val drawerItems = remember(
        allCustomers.size,
        fiberPackages.size,
        expiringOrExpiredCount,
        pendingUtrCount,
        openComplaintsCount,
        operatorAccounts.size
    ) {
        listOf(
            NocDrawerItem(NocSection.DASHBOARD, "Dashboard Overview", Icons.Outlined.Dashboard),
            NocDrawerItem(NocSection.LIVE_ALERTS, "Live Network Alert & Push", Icons.Outlined.Campaign),
            NocDrawerItem(NocSection.CUSTOMERS, "All Customers & Edit", Icons.Outlined.Groups, allCustomers.size.takeIf { it > 0 }),
            NocDrawerItem(NocSection.PLANS, "Internet Plans Management", Icons.Outlined.Wifi, fiberPackages.size.takeIf { it > 0 }),
            NocDrawerItem(NocSection.PAYMENT_HISTORY, "Live Payment History", Icons.Outlined.History),
            NocDrawerItem(NocSection.PAYMENT_VERIFICATION, "Payment Verification", Icons.Outlined.VerifiedUser, pendingUtrCount.takeIf { it > 0 }),
            NocDrawerItem(NocSection.PAYTM_SETTINGS, "Paytm Integration Settings", Icons.Outlined.Link),
            NocDrawerItem(NocSection.GENERATE_BILL, "Generate Manual Bill", Icons.Outlined.ReceiptLong),
            NocDrawerItem(NocSection.NEW_CONNECTION_LEADS, "₹300 New Connection Leads", Icons.Outlined.Bolt),
            NocDrawerItem(NocSection.RENEWAL_REQUESTS, "Plan & Renewal Requests", Icons.Outlined.CreditCard),
            NocDrawerItem(NocSection.BOOKING_LEADS, "New Booking Leads", Icons.Outlined.PostAdd),
            NocDrawerItem(NocSection.COMPLAINTS, "Customer Complaints", Icons.Outlined.HeadsetMic, openComplaintsCount.takeIf { it > 0 }),
            NocDrawerItem(NocSection.EXPIRY_REMINDERS, "Expiry & Renewal Reminders", Icons.Outlined.NotificationsActive, expiringOrExpiredCount.takeIf { it > 0 }),
            NocDrawerItem(NocSection.TECHNICIAN_JOBS, "Technician Jobs", Icons.Outlined.Engineering),
            NocDrawerItem(NocSection.CASH_UPI_COLLECTION, "Cash & UPI Collection", Icons.Outlined.CurrencyRupee),
            NocDrawerItem(NocSection.AREA_NOTICES, "Area-wise Network Notices", Icons.Outlined.Campaign),
            NocDrawerItem(NocSection.REPORTS_CSV, "Reports & CSV Export", Icons.Outlined.Assessment),
            NocDrawerItem(NocSection.VISITOR_LOGS, "Visitor Logs", Icons.Outlined.Visibility),
            NocDrawerItem(NocSection.ACTIVITY_LOGS, "Site & Activity Logs", Icons.Outlined.ShowChart),
            NocDrawerItem(NocSection.OPERATOR_ACCOUNTS, "Operator Accounts", Icons.Outlined.ManageAccounts, (operatorAccounts.size + 1).takeIf { operatorAccounts.isNotEmpty() }),
            NocDrawerItem(NocSection.WEBSITE_SETTINGS, "Website Settings", Icons.Outlined.Language),
            NocDrawerItem(NocSection.OWNER_VERIFICATION, "Owner Verification Setup", Icons.Outlined.Security),
            NocDrawerItem(NocSection.CHANGE_PASSWORD, "Change Password", Icons.Outlined.Key)
        )
    }

    fun navigateTo(section: NocSection, speedFilter: Int? = null) {
        customerSpeedFilter = speedFilter
        currentSection = section
        coroutineScope.launch {
            if (drawerState.isOpen) drawerState.close()
        }
    }

    BackHandler(enabled = currentSection != NocSection.DASHBOARD && !drawerState.isOpen) {
        currentSection = NocSection.DASHBOARD
    }
    BackHandler(enabled = drawerState.isOpen) {
        coroutineScope.launch { drawerState.close() }
    }

    val mainContent: @Composable (showHamburger: Boolean) -> Unit = { showHamburger ->
        Scaffold(
            containerColor = NocBgNavy,
            contentWindowInsets = WindowInsets(0, 0, 0, 0),
            snackbarHost = { SnackbarHost(hostState = snackbarHostState) },
            topBar = {
                NocTopHeaderBar(
                    sectionTitle = currentSection.title,
                    showHamburger = showHamburger,
                    onMenuClick = { coroutineScope.launch { drawerState.open() } },
                    onRefreshClick = onRefresh,
                    onPasswordClick = { navigateTo(NocSection.CHANGE_PASSWORD) },
                    onLogoutClick = onLogoutNoc
                )
            }
        ) { innerPadding ->
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(NocBgNavy)
                    .padding(innerPadding)
                    .navigationBarsPadding()
            ) {
                when (currentSection) {
                    NocSection.DASHBOARD -> NocDashboardOverview(
                        customers = allCustomers,
                        bookings = bookings,
                        payments = nocPayments,
                        tickets = tickets,
                        onNavigate = { sec, speed -> navigateTo(sec, speed) }
                    )
                    NocSection.LIVE_ALERTS,
                    NocSection.AREA_NOTICES -> NocServiceAlertConsoleModule(
                        notices = consoleNotices,
                        allCustomers = allCustomers,
                        topBannerSettings = topBannerSettings,
                        deviceTokensCount = deviceTokensCount,
                        activityLogs = activityLogs,
                        isAreaNoticeMode = (currentSection == NocSection.AREA_NOTICES),
                        onToggleTopBanner = onToggleTopBanner,
                        onSyncNow = onRefresh,
                        onPublishConsoleNotice = onPublishConsoleNotice,
                        onUpdateNoticeStatus = onUpdateNoticeStatus,
                        onDeleteNotice = onDeleteNotice,
                        onShowMessage = onShowMessage
                    )
                    NocSection.CUSTOMERS -> NocCustomersModule(
                        customers = allCustomers,
                        fiberPackages = fiberPackages,
                        initialSpeedFilter = customerSpeedFilter,
                        onUpsertCustomer = onUpsertCustomer,
                        onUpdateCustomerStatus = onUpdateCustomerStatus,
                        onRenewCustomer = onRenewCustomer,
                        onShowMessage = onShowMessage
                    )
                    NocSection.PLANS -> NocPlansManagementModule(
                        fiberPackages = fiberPackages,
                        onUpdatePlanRates = onUpdatePlanRates,
                        onSeedDefaultPlans = onSeedDefaultPlans
                    )
                    NocSection.PAYMENT_HISTORY -> NocPaymentsModule(
                        payments = nocPayments,
                        verificationQueueOnly = false,
                        onUpdatePaymentStatus = onUpdateNocPaymentStatus,
                        onShowMessage = onShowMessage
                    )
                    NocSection.PAYMENT_VERIFICATION -> NocPaymentsModule(
                        payments = nocPayments,
                        verificationQueueOnly = true,
                        onUpdatePaymentStatus = onUpdateNocPaymentStatus,
                        onShowMessage = onShowMessage
                    )
                    NocSection.PAYTM_SETTINGS -> NocPaytmIntegrationModule(
                        paytmConfig = paytmConfig,
                        onSavePaytmConfig = onSavePaytmConfig,
                        onShowMessage = onShowMessage
                    )
                    NocSection.GENERATE_BILL -> NocManualBillAndCollectionModule(
                        customers = allCustomers,
                        fiberPackages = fiberPackages,
                        isCashUpiMode = false,
                        onRecordCollection = onRecordManualCollection,
                        onShowMessage = onShowMessage
                    )
                    NocSection.CASH_UPI_COLLECTION -> NocManualBillAndCollectionModule(
                        customers = allCustomers,
                        fiberPackages = fiberPackages,
                        isCashUpiMode = true,
                        onRecordCollection = onRecordManualCollection,
                        onShowMessage = onShowMessage
                    )
                    NocSection.NEW_CONNECTION_LEADS,
                    NocSection.RENEWAL_REQUESTS,
                    NocSection.BOOKING_LEADS -> NocBookingsLeadsModule(
                        bookings = bookings,
                        mode = currentSection,
                        onUpdateBookingStatus = onUpdateConnectionStatus,
                        onAssignTechAndApprove = onAssignTechAndApproveBooking,
                        onShowMessage = onShowMessage
                    )
                    NocSection.COMPLAINTS -> NocComplaintsModule(
                        tickets = tickets,
                        onUpdateTicketStatus = onUpdateTicketStatus,
                        onDispatchTechForTicket = { ticket ->
                            onSaveTechJob(
                                NocTechJob(
                                    customerName = ticket.customerName,
                                    mobile = ticket.mobileNumber,
                                    address = "Kalyan East (421306)",
                                    jobType = "Complaint: ${ticket.issueType}",
                                    technicianName = "Field Support Team",
                                    status = "Assigned",
                                    notes = ticket.description,
                                    linkedRefId = ticket.id
                                )
                            )
                            navigateTo(NocSection.TECHNICIAN_JOBS)
                        },
                        onShowMessage = onShowMessage
                    )
                    NocSection.EXPIRY_REMINDERS -> NocExpiryRemindersModule(
                        customers = allCustomers,
                        fiberPackages = fiberPackages,
                        upiId = siteSettings.upiId,
                        onRenewCustomer = onRenewCustomer,
                        onShowMessage = onShowMessage
                    )
                    NocSection.TECHNICIAN_JOBS -> NocTechnicianJobsModule(
                        jobs = techJobs,
                        onCreateJob = onSaveTechJob,
                        onUpdateJobStatus = onUpdateTechJobStatus,
                        onShowMessage = onShowMessage
                    )
                    NocSection.REPORTS_CSV -> NocReportsCsvModule(
                        customers = allCustomers,
                        bookings = bookings,
                        payments = nocPayments,
                        tickets = tickets,
                        onShowMessage = onShowMessage
                    )
                    NocSection.VISITOR_LOGS -> NocVisitorLogsModule(logs = visitorLogs)
                    NocSection.ACTIVITY_LOGS -> NocActivityLogsModule(logs = activityLogs)
                    NocSection.OPERATOR_ACCOUNTS -> NocOperatorAccountsModule(
                        operators = operatorAccounts,
                        onUpsertOperator = onUpsertOperator,
                        onToggleOperatorActive = onToggleOperatorActive,
                        onDeleteOperator = onDeleteOperator,
                        onShowMessage = onShowMessage
                    )
                    NocSection.WEBSITE_SETTINGS -> NocWebsiteSettingsModule(
                        siteSettings = siteSettings,
                        onSaveFullSiteSettings = onSaveFullSiteSettings
                    )
                    NocSection.OWNER_VERIFICATION -> NocOwnerVerificationModule(
                        config = ownerVerificationConfig,
                        onSaveConfig = onSaveOwnerVerification,
                        onSendTestOwnerOtp = onSendOwnerTestOtp
                    )
                    NocSection.CHANGE_PASSWORD -> NocChangePasswordModule(
                        onChangePassword = onChangeOperatorPassword,
                        onShowMessage = onShowMessage
                    )
                }
            }
        }
    }

    BoxWithConstraints(modifier = Modifier.fillMaxSize()) {
        val permanentSidebar = maxWidth >= 900.dp
        if (permanentSidebar) {
            Row(modifier = Modifier.fillMaxSize()) {
                Box(modifier = Modifier.width(276.dp).fillMaxHeight()) {
                    NocSidebarDrawerContent(
                        items = drawerItems,
                        selectedSection = currentSection,
                        showCloseButton = false,
                        onSelect = { navigateTo(it) },
                        onClose = {},
                        onBackToHome = onToggleAdminMode,
                        onLogoutNoc = onLogoutNoc
                    )
                }
                Box(modifier = Modifier.weight(1f).fillMaxHeight()) {
                    mainContent(false)
                }
            }
        } else {
            ModalNavigationDrawer(
                drawerState = drawerState,
                drawerContent = {
                    ModalDrawerSheet(
                        drawerContainerColor = NocSidebarBg,
                        drawerContentColor = NocTextWhite,
                        windowInsets = WindowInsets(0, 0, 0, 0),
                        modifier = Modifier
                            .fillMaxHeight()
                            .fillMaxWidth(0.84f)
                            .widthIn(max = 340.dp)
                    ) {
                        NocSidebarDrawerContent(
                            items = drawerItems,
                            selectedSection = currentSection,
                            showCloseButton = true,
                            onSelect = { navigateTo(it) },
                            onClose = { coroutineScope.launch { drawerState.close() } },
                            onBackToHome = {
                                coroutineScope.launch { drawerState.close() }
                                onToggleAdminMode()
                            },
                            onLogoutNoc = {
                                coroutineScope.launch { drawerState.close() }
                                onLogoutNoc()
                            }
                        )
                    }
                }
            ) {
                mainContent(true)
            }
        }
    }
}

@Composable
private fun NocTopHeaderBar(
    sectionTitle: String,
    showHamburger: Boolean,
    onMenuClick: () -> Unit,
    onRefreshClick: () -> Unit,
    onPasswordClick: () -> Unit,
    onLogoutClick: () -> Unit
) {
    Surface(
        color = NocBgDeep,
        shadowElevation = 6.dp,
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(modifier = Modifier.statusBarsPadding()) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(start = 4.dp, end = 10.dp, top = 6.dp, bottom = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    if (showHamburger) {
                        IconButton(
                            onClick = onMenuClick,
                            modifier = Modifier.testTag("noc_menu_hamburger_btn")
                        ) {
                            Icon(
                                imageVector = Icons.Filled.Menu,
                                contentDescription = "Open NOC Navigation Drawer",
                                tint = NocTextWhite,
                                modifier = Modifier.size(22.dp)
                            )
                        }
                    } else {
                        Spacer(Modifier.width(10.dp))
                    }
                    OneClickBrandLogo(modifier = Modifier.size(30.dp))
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = sectionTitle,
                            color = NocTextWhite,
                            fontSize = 14.sp,
                            fontWeight = FontWeight.ExtraBold,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(5.dp)
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(6.dp)
                                    .clip(CircleShape)
                                    .background(NocGreen)
                            )
                            Text(
                                text = "NOC COMMAND CENTER • LIVE",
                                color = NocCyan,
                                fontSize = 8.5.sp,
                                fontWeight = FontWeight.ExtraBold,
                                letterSpacing = 0.5.sp,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }
                }

                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(2.dp)
                ) {
                    IconButton(
                        onClick = onRefreshClick,
                        modifier = Modifier.testTag("noc_refresh_btn")
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.Refresh,
                            contentDescription = "Refresh Live Firestore Sync",
                            tint = NocCyan,
                            modifier = Modifier.size(20.dp)
                        )
                    }
                    IconButton(
                        onClick = onPasswordClick,
                        modifier = Modifier.testTag("noc_top_password_btn")
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.Key,
                            contentDescription = "Change Operator Password",
                            tint = NocAmber,
                            modifier = Modifier.size(19.dp)
                        )
                    }
                    Surface(
                        onClick = onLogoutClick,
                        color = Color(0xFF2B1220),
                        border = BorderStroke(1.dp, NocRed.copy(alpha = 0.45f)),
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier
                            .minimumInteractiveComponentSize()
                            .testTag("noc_exit_admin_btn")
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Icon(
                                imageVector = Icons.AutoMirrored.Outlined.Logout,
                                contentDescription = "Logout NOC",
                                tint = Color(0xFFFCA5A5),
                                modifier = Modifier.size(14.dp)
                            )
                            Text(
                                text = "Logout",
                                color = Color(0xFFFCA5A5),
                                fontSize = 11.5.sp,
                                fontWeight = FontWeight.Bold
                            )
                        }
                    }
                }
            }
            HorizontalDivider(color = NocCardBorder)
        }
    }
}

@Composable
private fun NocSidebarDrawerContent(
    items: List<NocDrawerItem>,
    selectedSection: NocSection,
    showCloseButton: Boolean,
    onSelect: (NocSection) -> Unit,
    onClose: () -> Unit,
    onBackToHome: () -> Unit,
    onLogoutNoc: () -> Unit
) {
    Surface(
        color = NocSidebarBg,
        modifier = Modifier.fillMaxSize()
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .statusBarsPadding()
                .navigationBarsPadding()
        ) {
            // Top Brand Header
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(NocBgDeep)
                    .padding(start = 16.dp, end = 6.dp, top = 12.dp, bottom = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    OneClickBrandLogo(modifier = Modifier.size(36.dp))
                    Column {
                        Text(
                            text = buildAnnotatedString {
                                withStyle(SpanStyle(color = Color.White, fontWeight = FontWeight.ExtraBold)) {
                                    append("ONE")
                                }
                                withStyle(SpanStyle(color = OneClickOrangeBright, fontWeight = FontWeight.ExtraBold)) {
                                    append("CLICK")
                                }
                            },
                            fontSize = 16.sp,
                            lineHeight = 18.sp
                        )
                        Text(
                            text = "INTERNET BROADBAND SERVICES",
                            color = NocCyan,
                            fontSize = 7.5.sp,
                            fontWeight = FontWeight.Bold,
                            letterSpacing = 0.5.sp,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }
                if (showCloseButton) {
                    IconButton(
                        onClick = onClose,
                        modifier = Modifier.testTag("noc_drawer_close_btn")
                    ) {
                        Icon(Icons.Filled.Close, contentDescription = "Close NOC Menu", tint = Color.White, modifier = Modifier.size(21.dp))
                    }
                }
            }

            // NOC COMMAND CENTER | LIVE badge strip
            Surface(
                color = Color(0xFF0E1B36),
                border = BorderStroke(1.dp, NocCyan.copy(alpha = 0.25f)),
                shape = RoundedCornerShape(10.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 12.dp, vertical = 10.dp)
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 12.dp, vertical = 7.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "NOC COMMAND CENTER",
                        color = NocCyan,
                        fontSize = 10.sp,
                        fontWeight = FontWeight.ExtraBold,
                        letterSpacing = 0.8.sp
                    )
                    Text(
                        text = "LIVE",
                        color = NocGreen,
                        fontSize = 10.sp,
                        fontWeight = FontWeight.ExtraBold
                    )
                }
            }

            // Scrollable All NOC Sections
            Column(
                modifier = Modifier
                    .weight(1f)
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 10.dp, vertical = 4.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                items.forEach { item ->
                    val active = item.section == selectedSection
                    val bg by animateColorAsState(
                        targetValue = if (active) NocOrange else Color.Transparent,
                        animationSpec = tween(180),
                        label = "noc_nav_bg_${item.section.name}"
                    )
                    Surface(
                        onClick = { onSelect(item.section) },
                        color = bg,
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(min = 48.dp)
                            .testTag("noc_drawer_item_${item.section.tag}")
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 12.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Icon(
                                imageVector = item.icon,
                                contentDescription = item.label,
                                tint = if (active) Color.White else NocCyan,
                                modifier = Modifier.size(19.dp)
                            )
                            Text(
                                text = item.label,
                                color = if (active) Color.White else Color(0xFFCBD5E1),
                                fontSize = 13.sp,
                                fontWeight = if (active) FontWeight.Bold else FontWeight.Medium,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.weight(1f)
                            )
                            item.badgeCount?.let { count ->
                                Surface(
                                    color = if (active) Color.White.copy(alpha = 0.22f) else NocOrange.copy(alpha = 0.22f),
                                    shape = RoundedCornerShape(50)
                                ) {
                                    Text(
                                        text = count.toString(),
                                        color = if (active) Color.White else NocOrangeBright,
                                        fontSize = 10.5.sp,
                                        fontWeight = FontWeight.ExtraBold,
                                        modifier = Modifier.padding(horizontal = 7.dp, vertical = 2.dp)
                                    )
                                }
                            }
                        }
                    }
                }
                Spacer(Modifier.height(8.dp))
            }

            HorizontalDivider(color = NocCardBorder)

            // Item 24: Bottom Pinned "← Back to Home" & "Logout" Action Buttons
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(12.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Surface(
                    onClick = onBackToHome,
                    color = NocCardBg,
                    border = BorderStroke(1.dp, NocCardBorder),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier
                        .weight(1f)
                        .heightIn(min = 48.dp)
                        .testTag("noc_drawer_back_home_btn")
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 10.dp, vertical = 12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.Center
                    ) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Outlined.ArrowBack,
                            contentDescription = null,
                            tint = NocTextMuted,
                            modifier = Modifier.size(16.dp)
                        )
                        Spacer(Modifier.width(6.dp))
                        Text(
                            text = "Back to Home",
                            color = NocTextWhite,
                            fontSize = 12.5.sp,
                            fontWeight = FontWeight.Bold,
                            maxLines = 1
                        )
                    }
                }

                Surface(
                    onClick = onLogoutNoc,
                    color = Color(0xFF2B1220),
                    border = BorderStroke(1.dp, NocRed.copy(alpha = 0.45f)),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier
                        .heightIn(min = 48.dp)
                        .testTag("noc_drawer_logout_btn")
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(5.dp)
                    ) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Outlined.Logout,
                            contentDescription = "Logout NOC",
                            tint = Color(0xFFFCA5A5),
                            modifier = Modifier.size(15.dp)
                        )
                        Text(
                            text = "Logout",
                            color = Color(0xFFFCA5A5),
                            fontSize = 12.5.sp,
                            fontWeight = FontWeight.Bold
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun NocDashboardOverview(
    customers: List<CustomerAccountRecord>,
    bookings: List<NewConnectionRequest>,
    payments: List<NocPaymentRecord>,
    tickets: List<SupportTicket>,
    onNavigate: (NocSection, Int?) -> Unit
) {
    val totalCustomers = customers.size
    val expiredCount = remember(customers) { customers.count { NocDateUtils.isCustomerExpired(it) } }
    val expiringSoonCount = remember(customers) { customers.count { NocDateUtils.isCustomerExpiringSoon(it, 7) } }
    val activeCount = (totalCustomers - expiredCount).coerceAtLeast(0)

    val verifiedPayments = remember(payments) { payments.filter { it.isVerified } }
    val pendingPayments = remember(payments) { payments.filter { it.isPending } }
    val rejectedPaymentsCount = remember(payments) { payments.count { it.isRejected } }
    val totalRevenue = remember(verifiedPayments) { verifiedPayments.sumOf { it.amount }.toInt() }
    val pendingDuesAmount = remember(pendingPayments) { pendingPayments.sumOf { it.amount }.toInt() }

    val openComplaints = remember(tickets) { tickets.count { it.parsedStatus != TicketStatus.RESOLVED } }
    val resolvedComplaints = remember(tickets) { tickets.count { it.parsedStatus == TicketStatus.RESOLVED } }
    val pendingBookings = remember(bookings) { bookings.filter { it.parsedStatus == ConnectionStatus.PENDING } }

    val speedTiers = listOf(50, 100, 200, 300, 500)

    LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        // Overview Heading + Quick Action Row matching Website Screenshot
        item {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                NocSectionBanner(
                    eyebrow = "NOC OVERVIEW",
                    title = "Dashboard Overview",
                    subtitle = "Live subscriber status, billing queues, and network operations."
                )

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Surface(
                        onClick = { onNavigate(NocSection.LIVE_ALERTS, null) },
                        color = Color(0xFF221C16),
                        border = BorderStroke(1.dp, NocAmber.copy(alpha = 0.45f)),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier
                            .weight(1f)
                            .heightIn(min = 48.dp)
                            .testTag("noc_quick_push_alert_btn")
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.Center
                        ) {
                            Icon(Icons.Outlined.Campaign, contentDescription = null, tint = NocAmber, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("Push Alert", color = NocAmber, fontSize = 11.5.sp, fontWeight = FontWeight.Bold, maxLines = 1)
                        }
                    }

                    Button(
                        onClick = { onNavigate(NocSection.PAYMENT_VERIFICATION, null) },
                        colors = ButtonDefaults.buttonColors(containerColor = NocOrange),
                        shape = RoundedCornerShape(12.dp),
                        contentPadding = PaddingValues(horizontal = 8.dp, vertical = 10.dp),
                        modifier = Modifier
                            .weight(1f)
                            .heightIn(min = 48.dp)
                            .testTag("noc_quick_verify_utrs_btn")
                    ) {
                        Icon(Icons.Outlined.Payments, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("Verify UTRs", fontSize = 11.5.sp, fontWeight = FontWeight.ExtraBold, maxLines = 1)
                    }

                    Surface(
                        onClick = { onNavigate(NocSection.CUSTOMERS, null) },
                        color = Color(0xFF0E2538),
                        border = BorderStroke(1.dp, NocCyan.copy(alpha = 0.45f)),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier
                            .weight(1f)
                            .heightIn(min = 48.dp)
                            .testTag("noc_quick_customers_btn")
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.Center
                        ) {
                            Icon(Icons.Outlined.Groups, contentDescription = null, tint = NocCyan, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("Customers", color = NocCyan, fontSize = 11.5.sp, fontWeight = FontWeight.Bold, maxLines = 1)
                        }
                    }
                }
            }
        }

        // Row 1 & 2: Subscriber KPIs (Total, Active, Expiring Soon, Expired)
        item {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    NocKpiTile(
                        label = "Total",
                        value = totalCustomers.toString(),
                        footnote = "All registered customers",
                        accentColor = NocTextWhite,
                        icon = Icons.Outlined.Groups,
                        onClick = { onNavigate(NocSection.CUSTOMERS, null) },
                        modifier = Modifier.weight(1f)
                    )
                    NocKpiTile(
                        label = "Active",
                        value = activeCount.toString(),
                        footnote = "Live fiber connections",
                        accentColor = NocTeal,
                        icon = Icons.Outlined.Wifi,
                        onClick = { onNavigate(NocSection.CUSTOMERS, null) },
                        modifier = Modifier.weight(1f)
                    )
                }
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    NocKpiTile(
                        label = "Expiring Soon",
                        value = expiringSoonCount.toString(),
                        footnote = "Follow-up priority",
                        accentColor = NocAmber,
                        icon = Icons.Outlined.Schedule,
                        onClick = { onNavigate(NocSection.EXPIRY_REMINDERS, null) },
                        modifier = Modifier.weight(1f)
                    )
                    NocKpiTile(
                        label = "Expired",
                        value = expiredCount.toString(),
                        footnote = "Renewal due / suspended",
                        accentColor = NocRed,
                        icon = Icons.Outlined.WarningAmber,
                        borderColor = NocRed.copy(alpha = 0.45f),
                        onClick = { onNavigate(NocSection.EXPIRY_REMINDERS, null) },
                        modifier = Modifier.weight(1f)
                    )
                }
            }
        }

        // Row 3 & 4: Financial & Support KPIs (Total Revenue, Pending Dues/UTR, Verified Payments, Open Complaints)
        item {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    NocKpiTile(
                        label = "Total Revenue",
                        value = OneClickCatalog.formatInr(totalRevenue),
                        footnote = "Verified collections + bills",
                        accentColor = NocTextWhite,
                        icon = Icons.Outlined.CurrencyRupee,
                        onClick = { onNavigate(NocSection.PAYMENT_HISTORY, null) },
                        modifier = Modifier.weight(1f)
                    )
                    NocKpiTile(
                        label = "Pending Dues / UTR",
                        value = pendingPayments.size.toString(),
                        footnote = "₹$pendingDuesAmount • ${pendingBookings.size} leads",
                        accentColor = NocAmber,
                        icon = Icons.Outlined.Schedule,
                        onClick = { onNavigate(NocSection.PAYMENT_VERIFICATION, null) },
                        modifier = Modifier.weight(1f)
                    )
                }
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    NocKpiTile(
                        label = "Verified Payments",
                        value = verifiedPayments.size.toString(),
                        footnote = "$rejectedPaymentsCount rejected",
                        accentColor = NocGreen,
                        icon = Icons.Outlined.CheckCircle,
                        onClick = { onNavigate(NocSection.PAYMENT_HISTORY, null) },
                        modifier = Modifier.weight(1f)
                    )
                    NocKpiTile(
                        label = "Open Complaints",
                        value = openComplaints.toString(),
                        footnote = "$resolvedComplaints resolved tickets",
                        accentColor = NocOrangeBright,
                        icon = Icons.Outlined.HeadsetMic,
                        onClick = { onNavigate(NocSection.COMPLAINTS, null) },
                        modifier = Modifier.weight(1f)
                    )
                }
            }
        }

        // Subscribers by Fiber Speed Tier Card (50 / 100 / 200 / 300 / 500 Mbps)
        item {
            NocDarkCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "Subscribers by Fiber Speed Tier",
                            color = NocTextWhite,
                            fontSize = 15.sp,
                            fontWeight = FontWeight.ExtraBold
                        )
                        Text(
                            text = "Tap a tier to filter customers",
                            color = NocTextMuted,
                            fontSize = 11.5.sp
                        )
                    }
                    Box(
                        modifier = Modifier
                            .minimumInteractiveComponentSize()
                            .clip(RoundedCornerShape(8.dp))
                            .clickable { onNavigate(NocSection.PLANS, null) }
                            .padding(horizontal = 6.dp, vertical = 6.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = "Manage Plans →",
                            color = NocOrangeBright,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold
                        )
                    }
                }

                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    speedTiers.chunked(2).forEach { pair ->
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            pair.forEach { speed ->
                                val tierCustomers = customers.filter { it.speedMbps == speed }
                                val tierActive = tierCustomers.count { !NocDateUtils.isCustomerExpired(it) }
                                val pct = if (totalCustomers > 0) (tierCustomers.size * 100) / totalCustomers else 0
                                val fraction = if (totalCustomers > 0) tierCustomers.size.toFloat() / totalCustomers.toFloat() else 0f

                                Surface(
                                    onClick = { onNavigate(NocSection.CUSTOMERS, speed) },
                                    color = NocFieldBg,
                                    border = BorderStroke(1.dp, NocCardBorder),
                                    shape = RoundedCornerShape(12.dp),
                                    modifier = Modifier.weight(1f)
                                ) {
                                    Column(
                                        modifier = Modifier.padding(12.dp),
                                        verticalArrangement = Arrangement.spacedBy(6.dp)
                                    ) {
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween
                                        ) {
                                            Text("$speed Mbps", color = NocCyan, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                                            Text("$pct%", color = NocOrangeBright, fontSize = 11.sp, fontWeight = FontWeight.ExtraBold)
                                        }
                                        Text(
                                            text = tierCustomers.size.toString(),
                                            color = NocTextWhite,
                                            fontFamily = MonoFontFamily,
                                            fontSize = 20.sp,
                                            fontWeight = FontWeight.ExtraBold
                                        )
                                        LinearProgressIndicator(
                                            progress = { fraction.coerceIn(0f, 1f) },
                                            color = NocTeal,
                                            trackColor = NocCardBorder,
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .height(5.dp)
                                                .clip(RoundedCornerShape(50))
                                        )
                                        Text("$tierActive active", color = NocTeal, fontSize = 10.5.sp, fontWeight = FontWeight.Medium)
                                    }
                                }
                            }
                            if (pair.size == 1) {
                                Spacer(Modifier.weight(1f))
                            }
                        }
                    }
                }
            }
        }

        // Pending UTR Verification Summary Card
        item {
            NocDarkCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "Pending UTR Verification",
                        color = NocTextWhite,
                        fontSize = 14.5.sp,
                        fontWeight = FontWeight.ExtraBold
                    )
                    Box(
                        modifier = Modifier
                            .minimumInteractiveComponentSize()
                            .clip(RoundedCornerShape(8.dp))
                            .clickable { onNavigate(NocSection.PAYMENT_VERIFICATION, null) }
                            .padding(horizontal = 6.dp, vertical = 6.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = "Open Queue (${pendingPayments.size}) →",
                            color = NocOrangeBright,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold
                        )
                    }
                }

                if (pendingPayments.isEmpty()) {
                    Text(
                        text = "All submitted Paytm / UPI UTR references are verified. No pending items.",
                        color = NocTextMuted,
                        fontSize = 12.5.sp
                    )
                } else {
                    pendingPayments.take(3).forEach { pay ->
                        Surface(
                            onClick = { onNavigate(NocSection.PAYMENT_VERIFICATION, null) },
                            color = NocFieldBg,
                            border = BorderStroke(1.dp, NocCardBorder),
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = 12.dp, vertical = 10.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(pay.customerName, color = NocTextWhite, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                                    Text("UTR: ${pay.utr.ifBlank { "Pending" }} • ${pay.planName}", color = NocTextMuted, fontSize = 11.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                }
                                Text(
                                    text = OneClickCatalog.formatInr(pay.amount.toInt()),
                                    color = NocAmber,
                                    fontFamily = MonoFontFamily,
                                    fontWeight = FontWeight.ExtraBold,
                                    fontSize = 14.sp
                                )
                            }
                        }
                    }
                }
            }
        }

        // Pending Installations & Support Tickets Card
        item {
            NocDarkCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "Pending Installations & Tickets",
                        color = NocTextWhite,
                        fontSize = 14.5.sp,
                        fontWeight = FontWeight.ExtraBold,
                        modifier = Modifier.weight(1f)
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(
                            text = "Bookings (${pendingBookings.size})",
                            color = NocCyan,
                            fontSize = 11.5.sp,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.clickable { onNavigate(NocSection.BOOKING_LEADS, null) }
                        )
                        Text(
                            text = "Complaints ($openComplaints)",
                            color = NocOrangeBright,
                            fontSize = 11.5.sp,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.clickable { onNavigate(NocSection.COMPLAINTS, null) }
                        )
                    }
                }

                if (pendingBookings.isEmpty() && openComplaints == 0) {
                    Text(
                        text = "No pending installation leads or open complaints.",
                        color = NocTextMuted,
                        fontSize = 12.5.sp
                    )
                } else {
                    pendingBookings.take(4).forEach { lead ->
                        Surface(
                            onClick = { onNavigate(NocSection.BOOKING_LEADS, null) },
                            color = NocFieldBg,
                            border = BorderStroke(1.dp, NocCardBorder),
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = 12.dp, vertical = 10.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = "[Lead] ${lead.fullName}",
                                        color = NocTextWhite,
                                        fontWeight = FontWeight.Bold,
                                        fontSize = 13.sp
                                    )
                                    Text(
                                        text = "${lead.selectedPlanName} • ${lead.mobileNumber} • ${lead.pinCode}",
                                        color = NocTextMuted,
                                        fontSize = 11.sp,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                                NocStatusChip("NEW", NocOrangeBright)
                            }
                        }
                    }
                }
            }
        }
    }
}
