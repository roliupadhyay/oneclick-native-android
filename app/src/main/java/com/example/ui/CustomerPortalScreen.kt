package com.example.ui

import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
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
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.filled.Autorenew
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Dashboard
import androidx.compose.material.icons.filled.HeadsetMic
import androidx.compose.material.icons.filled.History
import androidx.compose.material.icons.filled.Menu
import androidx.compose.material.icons.filled.PictureAsPdf
import androidx.compose.material.icons.filled.ReceiptLong
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material.icons.filled.Security
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.Wifi
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.DrawerValue
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalDrawerSheet
import androidx.compose.material3.ModalNavigationDrawer
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberDrawerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.CustomerAccountRecord
import com.example.data.CustomerBillRecord
import com.example.data.FiberPlanPackage
import com.example.data.NewConnectionRequest
import com.example.data.NocDateUtils
import com.example.data.NocPaymentRecord
import com.example.data.OneClickCatalog
import com.example.data.PushAlert
import com.example.data.SiteSettings
import com.example.data.SupportTicket
import com.example.data.UiState
import com.example.ui.theme.MonoFontFamily
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.net.URLEncoder
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

internal val CpBgDark = Color(0xFF0B1221)
internal val CpTopBarBg = Color(0xFF0E172A)
internal val CpDrawerBg = Color(0xFF0A1120)
internal val CpCardBg = Color(0xFF131F38)
internal val CpInnerBg = Color(0xFF0A1224)
internal val CpBorder = Color(0xFF233457)
internal val CpOrange = Color(0xFFFF6B00)
internal val CpOrangeBright = Color(0xFFFF8A00)
internal val CpCyan = Color(0xFF38BDF8)
internal val CpGreen = Color(0xFF22C55E)
internal val CpAmber = Color(0xFFF59E0B)
internal val CpRed = Color(0xFFEF4444)
internal val CpTextWhite = Color(0xFFF8FAFC)
internal val CpTextMuted = Color(0xFF94A3B8)

internal const val DEFAULT_ONT_DEVICE = "Syrotech Dual Band Fiber ONT"

enum class CustomerPortalSection(
    val title: String,
    val icon: ImageVector,
    val testTag: String
) {
    OVERVIEW("Account Overview", Icons.Filled.Dashboard, "cp_nav_overview"),
    CURRENT_PLAN("My Current Plan", Icons.Filled.Wifi, "cp_nav_current_plan"),
    RENEW_PLAN("Renew Plan", Icons.Filled.Autorenew, "cp_nav_renew_plan"),
    BILLS_INVOICES("Bills & Invoices", Icons.Filled.ReceiptLong, "cp_nav_bills"),
    PAYMENT_HISTORY("Payment History", Icons.Filled.History, "cp_nav_payments"),
    HELP_SUPPORT("Help & Support", Icons.Filled.HeadsetMic, "cp_nav_support"),
    REFER_FRIEND("Share App & Refer Friend", Icons.Filled.Share, "cp_nav_refer"),
    APP_PERMISSIONS("App Permissions", Icons.Filled.Security, "cp_nav_permissions")
}

internal fun resolveMonthlyTariff(
    customer: CustomerAccountRecord,
    fiberPackages: List<FiberPlanPackage>
): Int {
    val speed = customer.speedMbps.takeIf { it > 0 }
        ?: Regex("(\\d+)\\s*mbps", RegexOption.IGNORE_CASE)
            .find(customer.activePlan)?.groupValues?.getOrNull(1)?.toIntOrNull()
        ?: 100
    val pkg = fiberPackages.firstOrNull { it.speedMbps == speed }
        ?: fiberPackages.minByOrNull { kotlin.math.abs(it.speedMbps - speed) }
    return pkg?.rates?.firstOrNull { it.days == 30 }?.totalPrice
        ?: pkg?.rates?.firstOrNull()?.totalPrice
        ?: when (speed) {
            50 -> 500
            100 -> 650
            200 -> 800
            300 -> 999
            500 -> 1499
            else -> 650
        }
}

internal fun buildCustomerInvoices(
    customer: CustomerAccountRecord,
    customerPayments: List<NocPaymentRecord>,
    monthlyTariff: Int
): List<CustomerBillRecord> {
    val list = mutableListOf<CustomerBillRecord>()
    val seen = mutableSetOf<String>()

    customer.bills.forEach { b ->
        val inv = if (b.invoiceNumber.startsWith("INV-", ignoreCase = true) ||
            b.invoiceNumber.startsWith("OC-", ignoreCase = true) ||
            b.invoiceNumber.contains("/")
        ) b.invoiceNumber else "INV-${b.invoiceNumber}"
        if (seen.add(inv)) {
            list.add(b.copy(invoiceNumber = inv))
        }
    }

    customerPayments.forEach { pay ->
        val suffix = pay.id.filter(Char::isLetterOrDigit).takeLast(6).uppercase(Locale.ENGLISH)
        val inv = "INV-$suffix"
        if (seen.add(inv)) {
            list.add(
                CustomerBillRecord(
                    invoiceNumber = inv,
                    planName = pay.planName.ifBlank { customer.activePlan },
                    amount = if (pay.amount > 0) pay.amount else monthlyTariff.toDouble(),
                    billingDate = NocDateUtils.formatTimestamp(pay.createdAtMillis),
                    status = pay.status.uppercase(Locale.ENGLISH),
                    utrNumber = pay.utr
                )
            )
        }
    }

    if (list.isEmpty()) {
        val codeSuffix = customer.customerId.filter(Char::isLetterOrDigit).take(6).uppercase(Locale.ENGLISH).ifBlank { "1001" }
        val ym = SimpleDateFormat("yyyyMM", Locale.ENGLISH).format(Date())
        list.add(
            CustomerBillRecord(
                invoiceNumber = "INV-$ym-$codeSuffix",
                planName = customer.activePlan.ifBlank { "${customer.speedMbps.takeIf { it > 0 } ?: 100} Mbps Unlimited Fiber" },
                amount = monthlyTariff.toDouble(),
                billingDate = SimpleDateFormat("dd MMM yyyy", Locale.ENGLISH).format(Date()),
                status = if (NocDateUtils.isCustomerExpired(customer)) "DUE" else "PAID",
                utrNumber = "Active Cycle Statement"
            )
        )
    }
    return list
}

internal fun shareReferralOnWhatsApp(
    context: Context,
    referralCode: String,
    customerName: String,
    onFallbackMessage: (String) -> Unit
) {
    val code = referralCode.ifBlank { "ONECLICK" }
    val msg = buildString {
        append("🚀 *OneClick Internet Broadband Services — Kalyan East Fiber & IPTV*\n\n")
        append("Hi! I'm using super-fast OneClick Unlimited Fiber & loving the speed.\n")
        append("🎁 Use my Referral Code *$code* when booking a new connection & get *1 Month FREE Internet* bonus!\n\n")
        append("मराठी: कल्याण पूर्वमधील सर्वात वेगवान OneClick फायबर इंटरनेटसाठी माझा रेफरल कोड *$code* वापरा आणि 1 महिना मोफत इंटरनेट मिळवा!\n")
        append("हिंदी: कल्याण ईस्ट के सुपर-फास्ट OneClick फाइबर के लिए मेरा रेफरल कोड *$code* इस्तेमाल करें और 1 महीना फ्री इंटरनेट पाएं!\n\n")
        append("📲 Book @ ₹300 / Download App:\n${OneClickCatalog.WEBSITE_BASE_URL}\n")
        append("— Shared by $customerName")
    }
    try {
        val encoded = URLEncoder.encode(msg, "UTF-8")
        val waIntent = Intent(Intent.ACTION_VIEW, Uri.parse("https://wa.me/?text=$encoded"))
        context.startActivity(waIntent)
    } catch (_: Exception) {
        try {
            val share = Intent(Intent.ACTION_SEND).apply {
                type = "text/plain"
                putExtra(Intent.EXTRA_SUBJECT, "Get 1 Month FREE Fiber Internet — OneClick Referral $code")
                putExtra(Intent.EXTRA_TEXT, msg)
            }
            context.startActivity(Intent.createChooser(share, "Share Referral Code"))
        } catch (_: Exception) {
            onFallbackMessage("Unable to open WhatsApp or share sheet on this device.")
        }
    }
}

private fun formatCpLiveIstClock(): String {
    val sdf = SimpleDateFormat("dd-MMM | hh:mm:ss a", Locale.ENGLISH)
    sdf.timeZone = TimeZone.getTimeZone("Asia/Kolkata")
    return sdf.format(Date())
}

@Composable
fun CustomerPortalScreen(
    customer: CustomerAccountRecord,
    fiberPackages: List<FiberPlanPackage>,
    siteSettings: SiteSettings,
    alerts: List<PushAlert>,
    nocPayments: List<NocPaymentRecord>,
    requestsState: UiState<List<NewConnectionRequest>>,
    ticketsState: UiState<List<SupportTicket>>,
    snackbarHostState: SnackbarHostState,
    onUpdateProfile: (fullName: String, email: String, address: String, area: String, pinCode: String) -> Unit,
    onSubmitRenewalUtr: (
        planName: String,
        amount: Double,
        customerName: String,
        mobile: String,
        email: String,
        address: String,
        utr: String
    ) -> Unit,
    onSubmitTicket: (customerName: String, issueType: String, description: String, mobile: String) -> Unit,
    onBackToWebsite: () -> Unit,
    onSignOut: () -> Unit,
    onShowMessage: (String) -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val drawerState = rememberDrawerState(initialValue = DrawerValue.Closed)
    var activeSection by remember { mutableStateOf(CustomerPortalSection.OVERVIEW) }
    var showEditProfileDialog by remember { mutableStateOf(false) }
    var previewInvoice by remember { mutableStateOf<CustomerBillRecord?>(null) }
    var liveIstTime by remember { mutableStateOf(formatCpLiveIstClock()) }
    val overviewListState = rememberLazyListState()

    LaunchedEffect(Unit) {
        while (true) {
            liveIstTime = formatCpLiveIstClock()
            delay(1000L)
        }
    }

    BackHandler(enabled = true) {
        when {
            drawerState.isOpen -> scope.launch { drawerState.close() }
            activeSection != CustomerPortalSection.OVERVIEW -> activeSection = CustomerPortalSection.OVERVIEW
            else -> onBackToWebsite()
        }
    }

    val customerDigits = remember(customer.mobileNumber) {
        customer.mobileNumber.filter(Char::isDigit).takeLast(10)
    }

    val customerPayments = remember(nocPayments, requestsState, customerDigits, customer.customerId) {
        val merged = LinkedHashMap<String, NocPaymentRecord>()
        nocPayments.filter { p ->
            (customerDigits.length == 10 && p.mobile.filter(Char::isDigit).takeLast(10) == customerDigits) ||
                (p.customerId.isNotBlank() && p.customerId.equals(customer.customerId, ignoreCase = true))
        }.forEach { merged[it.id] = it }

        val bookings = (requestsState as? UiState.Success)?.data.orEmpty()
        bookings.filter { b ->
            (customerDigits.length == 10 && b.mobileNumber.filter(Char::isDigit).takeLast(10) == customerDigits) ||
                (customer.email.isNotBlank() && b.email.equals(customer.email, ignoreCase = true)) ||
                b.trackingId.equals(customer.customerId, ignoreCase = true)
        }.forEach { b ->
            val key = "bk_${b.id}"
            if (!merged.containsKey(key) && merged.values.none { it.linkedBookingId == b.id }) {
                merged[key] = NocPaymentRecord(
                    id = key,
                    customerId = customer.customerId,
                    customerName = b.fullName.ifBlank { customer.fullName },
                    mobile = b.mobileNumber,
                    planName = b.selectedPlanName.ifBlank { b.bookingType },
                    amount = b.amount,
                    method = "UPI",
                    utr = b.bookingUtr.ifBlank { b.trackingId },
                    status = b.status.ifBlank { b.parsedStatus.label },
                    source = b.bookingType,
                    linkedBookingId = b.id,
                    createdAtMillis = b.createdAtMillis
                )
            }
        }
        merged.values.sortedByDescending { it.createdAtMillis }
    }

    val customerTickets = remember(ticketsState, customerDigits, customer.fullName) {
        val all = (ticketsState as? UiState.Success)?.data.orEmpty()
        all.filter { t ->
            (customerDigits.length == 10 && t.mobileNumber.filter(Char::isDigit).takeLast(10) == customerDigits) ||
                t.customerName.equals(customer.fullName, ignoreCase = true)
        }.sortedByDescending { it.createdAtMillis }
    }

    val monthlyTariff = remember(customer, fiberPackages) {
        resolveMonthlyTariff(customer, fiberPackages)
    }

    val invoices = remember(customer, customerPayments, monthlyTariff) {
        buildCustomerInvoices(customer, customerPayments, monthlyTariff)
    }

    ModalNavigationDrawer(
        drawerState = drawerState,
        drawerContent = {
            ModalDrawerSheet(
                drawerContainerColor = CpDrawerBg,
                drawerContentColor = CpTextWhite,
                windowInsets = WindowInsets(0, 0, 0, 0),
                modifier = Modifier
                    .fillMaxHeight()
                    .fillMaxWidth(0.84f)
                    .widthIn(max = 330.dp)
            ) {
                CustomerPortalDrawerContent(
                    customer = customer,
                    activeSection = activeSection,
                    onSelectSection = { section ->
                        activeSection = section
                        scope.launch { drawerState.close() }
                    },
                    onBackToWebsite = {
                        scope.launch { drawerState.close() }
                        onBackToWebsite()
                    },
                    onSignOut = {
                        scope.launch { drawerState.close() }
                        onSignOut()
                    },
                    onClose = { scope.launch { drawerState.close() } }
                )
            }
        }
    ) {
        Scaffold(
            containerColor = CpBgDark,
            contentWindowInsets = WindowInsets(0, 0, 0, 0),
            snackbarHost = { SnackbarHost(hostState = snackbarHostState) },
            topBar = {
                CustomerPortalTopBar(
                    customer = customer,
                    liveIstTime = liveIstTime,
                    onOpenDrawer = { scope.launch { drawerState.open() } },
                    onRenewClick = { activeSection = CustomerPortalSection.RENEW_PLAN }
                )
            }
        ) { innerPadding ->
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(CpBgDark)
                    .padding(innerPadding)
            ) {
                when (activeSection) {
                    CustomerPortalSection.OVERVIEW -> CustomerOverviewContent(
                        customer = customer,
                        monthlyTariff = monthlyTariff,
                        siteSettings = siteSettings,
                        alerts = alerts,
                        invoices = invoices,
                        recentPayments = customerPayments,
                        listState = overviewListState,
                        onOpenRenewPlan = { activeSection = CustomerPortalSection.RENEW_PLAN },
                        onOpenSupport = { activeSection = CustomerPortalSection.HELP_SUPPORT },
                        onOpenBills = { activeSection = CustomerPortalSection.BILLS_INVOICES },
                        onOpenPayments = { activeSection = CustomerPortalSection.PAYMENT_HISTORY },
                        onScrollToSpeedTest = {
                            scope.launch { overviewListState.animateScrollToItem(6) }
                        },
                        onEditProfile = { showEditProfileDialog = true },
                        onViewInvoice = { inv -> previewInvoice = inv },
                        onDownloadInvoicePdf = { inv ->
                            generateAndShareInvoicePdf(
                                context = context,
                                invoiceNumber = inv.invoiceNumber,
                                customerName = customer.fullName,
                                planName = inv.planName,
                                amount = inv.amount,
                                statusLabel = inv.status,
                                utrOrPeriod = inv.utrNumber.ifBlank { inv.billingDate },
                                customerId = customer.customerId,
                                customerAddress = customer.address,
                                ontDevice = DEFAULT_ONT_DEVICE,
                                onError = onShowMessage
                            )
                        },
                        onSignOut = onSignOut,
                        onShowMessage = onShowMessage
                    )

                    CustomerPortalSection.CURRENT_PLAN -> CustomerCurrentPlanSection(
                        customer = customer,
                        monthlyTariff = monthlyTariff,
                        fiberPackages = fiberPackages,
                        onRenewOrUpgrade = { activeSection = CustomerPortalSection.RENEW_PLAN }
                    )

                    CustomerPortalSection.RENEW_PLAN -> CustomerRenewPlanSection(
                        customer = customer,
                        fiberPackages = fiberPackages,
                        upiId = siteSettings.upiId,
                        onSubmitRenewalUtr = onSubmitRenewalUtr,
                        onShowMessage = onShowMessage
                    )

                    CustomerPortalSection.BILLS_INVOICES -> CustomerBillsSection(
                        customer = customer,
                        invoices = invoices,
                        onViewInvoice = { previewInvoice = it },
                        onDownloadInvoicePdf = { inv ->
                            generateAndShareInvoicePdf(
                                context = context,
                                invoiceNumber = inv.invoiceNumber,
                                customerName = customer.fullName,
                                planName = inv.planName,
                                amount = inv.amount,
                                statusLabel = inv.status,
                                utrOrPeriod = inv.utrNumber.ifBlank { inv.billingDate },
                                customerId = customer.customerId,
                                customerAddress = customer.address,
                                ontDevice = DEFAULT_ONT_DEVICE,
                                onError = onShowMessage
                            )
                        }
                    )

                    CustomerPortalSection.PAYMENT_HISTORY -> CustomerPaymentHistorySection(
                        payments = customerPayments,
                        onOpenRenew = { activeSection = CustomerPortalSection.RENEW_PLAN }
                    )

                    CustomerPortalSection.HELP_SUPPORT -> CustomerHelpSupportSection(
                        customer = customer,
                        tickets = customerTickets,
                        supportPhone = siteSettings.whatsappNumber,
                        onSubmitTicket = onSubmitTicket,
                        onShowMessage = onShowMessage
                    )

                    CustomerPortalSection.REFER_FRIEND -> CustomerReferFriendSection(
                        customer = customer,
                        onShowMessage = onShowMessage
                    )

                    CustomerPortalSection.APP_PERMISSIONS -> CustomerAppPermissionsSection(
                        onShowMessage = onShowMessage
                    )
                }
            }
        }
    }

    if (showEditProfileDialog) {
        CustomerEditProfileDialog(
            customer = customer,
            onDismiss = { showEditProfileDialog = false },
            onSave = { name, email, addr, area, pin ->
                onUpdateProfile(name, email, addr, area, pin)
                showEditProfileDialog = false
            }
        )
    }

    previewInvoice?.let { inv ->
        CustomerInvoicePreviewDialog(
            customer = customer,
            invoice = inv,
            onDismiss = { previewInvoice = null },
            onDownloadPdf = {
                generateAndShareInvoicePdf(
                    context = context,
                    invoiceNumber = inv.invoiceNumber,
                    customerName = customer.fullName,
                    planName = inv.planName,
                    amount = inv.amount,
                    statusLabel = inv.status,
                    utrOrPeriod = inv.utrNumber.ifBlank { inv.billingDate },
                    customerId = customer.customerId,
                    customerAddress = customer.address,
                    ontDevice = DEFAULT_ONT_DEVICE,
                    onError = onShowMessage
                )
            }
        )
    }
}

@Composable
private fun CustomerPortalTopBar(
    customer: CustomerAccountRecord,
    liveIstTime: String,
    onOpenDrawer: () -> Unit,
    onRenewClick: () -> Unit
) {
    Surface(
        color = CpTopBarBg,
        shadowElevation = 6.dp,
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(modifier = Modifier.statusBarsPadding()) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(start = 4.dp, end = 12.dp, top = 6.dp, bottom = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    IconButton(
                        onClick = onOpenDrawer,
                        modifier = Modifier.testTag("cp_menu_btn")
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Menu,
                            contentDescription = "Open Customer Menu",
                            tint = Color.White,
                            modifier = Modifier.size(24.dp)
                        )
                    }
                    OneClickBrandLogo(modifier = Modifier.size(34.dp))
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = customer.fullName.ifBlank { "Subscriber" },
                            color = CpTextWhite,
                            fontWeight = FontWeight.ExtraBold,
                            fontSize = 14.sp,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        Text(
                            text = "ID: ${customer.customerId}",
                            color = CpCyan,
                            fontSize = 11.sp,
                            fontFamily = MonoFontFamily,
                            fontWeight = FontWeight.SemiBold,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }

                Button(
                    onClick = onRenewClick,
                    shape = RoundedCornerShape(10.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = CpOrange),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
                    modifier = Modifier
                        .heightIn(min = 48.dp)
                        .testTag("cp_top_renew_btn")
                ) {
                    Icon(Icons.Filled.Autorenew, contentDescription = null, tint = Color.White, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(5.dp))
                    Text("Renew Plan", fontSize = 12.sp, fontWeight = FontWeight.ExtraBold, color = Color.White)
                }
            }

            // Live IST Clock Strip
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(CpInnerBg)
                    .padding(horizontal = 14.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(7.dp)
                            .clip(CircleShape)
                            .background(CpGreen)
                    )
                    Text(
                        text = "CUSTOMER PORTAL • LIVE",
                        fontSize = 10.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = CpGreen,
                        letterSpacing = 0.8.sp
                    )
                }
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(5.dp)
                ) {
                    Icon(Icons.Filled.Schedule, contentDescription = null, tint = CpOrangeBright, modifier = Modifier.size(12.dp))
                    Text(
                        text = "IST $liveIstTime",
                        fontSize = 10.5.sp,
                        fontFamily = MonoFontFamily,
                        fontWeight = FontWeight.SemiBold,
                        color = CpTextWhite
                    )
                }
            }
            HorizontalDivider(color = CpBorder)
        }
    }
}

@Composable
private fun CustomerPortalDrawerContent(
    customer: CustomerAccountRecord,
    activeSection: CustomerPortalSection,
    onSelectSection: (CustomerPortalSection) -> Unit,
    onBackToWebsite: () -> Unit,
    onSignOut: () -> Unit,
    onClose: () -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(CpDrawerBg)
            .statusBarsPadding()
            .navigationBarsPadding()
    ) {
        // Drawer Header
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .background(CpTopBarBg)
                .padding(horizontal = 16.dp, vertical = 14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                modifier = Modifier.weight(1f)
            ) {
                OneClickBrandLogo(modifier = Modifier.size(38.dp))
                Column {
                    Text(
                        text = buildAnnotatedString {
                            withStyle(SpanStyle(color = Color.White, fontWeight = FontWeight.ExtraBold)) { append("ONE") }
                            withStyle(SpanStyle(color = CpOrangeBright, fontWeight = FontWeight.ExtraBold)) { append("CLICK") }
                        },
                        fontSize = 16.sp
                    )
                    Text(
                        text = "SUBSCRIBER PORTAL",
                        fontSize = 9.sp,
                        fontWeight = FontWeight.Bold,
                        color = CpCyan,
                        letterSpacing = 0.8.sp
                    )
                }
            }
            IconButton(onClick = onClose, modifier = Modifier.testTag("cp_drawer_close_btn")) {
                Icon(Icons.Filled.Close, contentDescription = "Close Menu", tint = Color.White)
            }
        }

        // Logged-in customer badge
        Surface(
            color = CpCardBg,
            shape = RoundedCornerShape(14.dp),
            border = BorderStroke(1.dp, CpBorder),
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 14.dp, vertical = 10.dp)
        ) {
            Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(customer.fullName, color = CpTextWhite, fontWeight = FontWeight.ExtraBold, fontSize = 14.sp)
                Text(
                    text = "User ID: ${customer.customerId}  •  ${customer.mobileNumber}",
                    color = CpCyan,
                    fontSize = 11.sp,
                    fontFamily = MonoFontFamily
                )
            }
        }

        // Navigation Items
        Column(
            modifier = Modifier
                .weight(1f)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 12.dp, vertical = 4.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            CustomerPortalSection.entries.forEach { section ->
                val isSelected = section == activeSection
                Surface(
                    onClick = { onSelectSection(section) },
                    color = if (isSelected) CpOrange else Color.Transparent,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(min = 48.dp)
                        .testTag(section.testTag)
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Icon(
                            imageVector = section.icon,
                            contentDescription = null,
                            tint = if (isSelected) Color.White else CpTextMuted,
                            modifier = Modifier.size(20.dp)
                        )
                        Text(
                            text = section.title,
                            color = if (isSelected) Color.White else CpTextWhite,
                            fontWeight = if (isSelected) FontWeight.ExtraBold else FontWeight.SemiBold,
                            fontSize = 13.5.sp
                        )
                    }
                }
            }
        }

        HorizontalDivider(color = CpBorder)

        // Bottom Fixed Actions: Back to Website & Sign Out
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            OutlinedButton(
                onClick = onBackToWebsite,
                shape = RoundedCornerShape(12.dp),
                border = BorderStroke(1.dp, CpBorder),
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(min = 48.dp)
                    .testTag("cp_drawer_back_home_btn")
            ) {
                Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = null, tint = CpCyan, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(8.dp))
                Text("Browse Public App / Plans", color = CpTextWhite, fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
            }

            Button(
                onClick = onSignOut,
                shape = RoundedCornerShape(12.dp),
                colors = ButtonDefaults.buttonColors(containerColor = CpRed.copy(alpha = 0.2f)),
                border = BorderStroke(1.dp, CpRed.copy(alpha = 0.5f)),
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(min = 48.dp)
                    .testTag("cp_drawer_signout_btn")
            ) {
                Icon(Icons.AutoMirrored.Filled.Logout, contentDescription = null, tint = Color(0xFFFCA5A5), modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(8.dp))
                Text("Sign Out", color = Color(0xFFFCA5A5), fontWeight = FontWeight.ExtraBold, fontSize = 13.5.sp)
            }
        }
    }
}

@Composable
private fun CustomerEditProfileDialog(
    customer: CustomerAccountRecord,
    onDismiss: () -> Unit,
    onSave: (fullName: String, email: String, address: String, area: String, pinCode: String) -> Unit
) {
    var fullName by remember(customer) { mutableStateOf(customer.fullName) }
    var email by remember(customer) { mutableStateOf(customer.email) }
    var address by remember(customer) { mutableStateOf(customer.address) }
    var area by remember(customer) { mutableStateOf(customer.area) }
    var pinCode by remember(customer) { mutableStateOf(customer.pinCode) }

    val fieldColors = OutlinedTextFieldDefaults.colors(
        focusedContainerColor = CpInnerBg,
        unfocusedContainerColor = CpInnerBg,
        focusedBorderColor = CpOrange,
        unfocusedBorderColor = CpBorder,
        focusedTextColor = CpTextWhite,
        unfocusedTextColor = CpTextWhite,
        focusedLabelColor = CpOrangeBright,
        unfocusedLabelColor = CpTextMuted
    )

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = CpCardBg,
        title = {
            Text("Edit Subscriber Profile", color = CpTextWhite, fontWeight = FontWeight.ExtraBold)
        },
        text = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Text(
                    text = "Updates sync directly to your OneClick account in Firestore.",
                    fontSize = 11.5.sp,
                    color = CpTextMuted
                )
                OutlinedTextField(
                    value = fullName,
                    onValueChange = { fullName = it },
                    label = { Text("Full Name") },
                    singleLine = true,
                    colors = fieldColors,
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = email,
                    onValueChange = { email = it },
                    label = { Text("Registered Email") },
                    singleLine = true,
                    colors = fieldColors,
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = address,
                    onValueChange = { address = it },
                    label = { Text("Installation Address") },
                    minLines = 2,
                    colors = fieldColors,
                    modifier = Modifier.fillMaxWidth()
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = area,
                        onValueChange = { area = it },
                        label = { Text("Area / Locality") },
                        singleLine = true,
                        colors = fieldColors,
                        modifier = Modifier.weight(1.3f)
                    )
                    OutlinedTextField(
                        value = pinCode,
                        onValueChange = { pinCode = it.filter(Char::isDigit).take(6) },
                        label = { Text("PIN") },
                        singleLine = true,
                        colors = fieldColors,
                        modifier = Modifier.weight(0.9f)
                    )
                }
            }
        },
        confirmButton = {
            Button(
                onClick = { onSave(fullName, email, address, area, pinCode) },
                colors = ButtonDefaults.buttonColors(containerColor = CpOrange),
                shape = RoundedCornerShape(10.dp)
            ) {
                Text("Save Changes", fontWeight = FontWeight.Bold, color = Color.White)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("Cancel", color = CpTextMuted)
            }
        }
    )
}

@Composable
private fun CustomerInvoicePreviewDialog(
    customer: CustomerAccountRecord,
    invoice: CustomerBillRecord,
    onDismiss: () -> Unit,
    onDownloadPdf: () -> Unit
) {
    val total = invoice.amount.coerceAtLeast(0.0)
    val baseTaxable = total / 1.18
    val gstHalf = (total - baseTaxable) / 2.0

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = CpCardBg,
        title = {
            Column {
                Text("GST Tax Invoice", color = CpTextWhite, fontWeight = FontWeight.ExtraBold)
                Text(invoice.invoiceNumber, color = CpOrangeBright, fontFamily = MonoFontFamily, fontSize = 12.sp)
            }
        },
        text = {
            Column(
                verticalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState())
            ) {
                InvoiceKeyValueRow("Subscriber", customer.fullName)
                InvoiceKeyValueRow("Account ID", customer.customerId)
                InvoiceKeyValueRow("Plan", invoice.planName)
                InvoiceKeyValueRow("Billing Date", invoice.billingDate)
                InvoiceKeyValueRow("Reference / UTR", invoice.utrNumber.ifBlank { "UPI Payment" })
                InvoiceKeyValueRow("Status", invoice.status)
                HorizontalDivider(color = CpBorder)
                InvoiceKeyValueRow("Taxable Value (SAC 998422)", String.format(Locale.ENGLISH, "₹%.2f", baseTaxable))
                InvoiceKeyValueRow("CGST (9%)", String.format(Locale.ENGLISH, "₹%.2f", gstHalf))
                InvoiceKeyValueRow("SGST (9%)", String.format(Locale.ENGLISH, "₹%.2f", gstHalf))
                HorizontalDivider(color = CpBorder)
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text("Total Invoice Amount", color = CpTextWhite, fontWeight = FontWeight.ExtraBold, fontSize = 14.sp)
                    Text(
                        text = String.format(Locale.ENGLISH, "₹%.2f", total),
                        color = CpOrangeBright,
                        fontFamily = MonoFontFamily,
                        fontWeight = FontWeight.ExtraBold,
                        fontSize = 16.sp
                    )
                }
            }
        },
        confirmButton = {
            Button(
                onClick = onDownloadPdf,
                colors = ButtonDefaults.buttonColors(containerColor = CpOrange),
                shape = RoundedCornerShape(10.dp)
            ) {
                Icon(Icons.Filled.PictureAsPdf, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(6.dp))
                Text("Download PDF", fontWeight = FontWeight.Bold, color = Color.White)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("Close", color = CpTextMuted)
            }
        }
    )
}

@Composable
private fun InvoiceKeyValueRow(label: String, value: String) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Text(label, color = CpTextMuted, fontSize = 12.sp, modifier = Modifier.weight(1f))
        Text(value, color = CpTextWhite, fontWeight = FontWeight.SemiBold, fontSize = 12.sp)
    }
}
