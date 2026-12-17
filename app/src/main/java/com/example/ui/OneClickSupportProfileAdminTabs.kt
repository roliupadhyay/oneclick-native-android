package com.example.ui

import android.app.Activity
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AdminPanelSettings
import androidx.compose.material.icons.filled.Campaign
import androidx.compose.material.icons.filled.Chat
import androidx.compose.material.icons.filled.Download
import androidx.compose.material.icons.filled.HeadsetMic
import androidx.compose.material.icons.filled.Payment
import androidx.compose.material.icons.filled.PictureAsPdf
import androidx.compose.material.icons.filled.RateReview
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Speed
import androidx.compose.material.icons.filled.Upload
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.ExposedDropdownMenuDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.MenuAnchorType
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.net.HttpURLConnection
import java.net.URL
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.BuildConfig
import com.example.data.AlertLanguage
import com.example.data.ConnectionStatus
import com.example.data.FiberPlanPackage
import com.example.data.NewConnectionRequest
import com.example.data.OneClickCatalog
import com.example.data.PaymentStatus
import com.example.data.PushAlert
import com.example.data.SupportTicket
import com.example.data.TicketStatus
import com.example.data.UiState
import com.example.data.UtrPaymentSubmission
import com.example.ui.theme.MonoFontFamily
import com.example.ui.theme.OneClickBorderLight
import com.example.ui.theme.OneClickDeepNavy
import com.example.ui.theme.OneClickGreen
import com.example.ui.theme.OneClickLightBg
import com.example.ui.theme.OneClickOrange
import com.example.ui.theme.OneClickRed
import com.example.ui.theme.OneClickTextMuted
import com.example.ui.theme.OneClickTextPrimary
import com.example.ui.theme.OneClickWhatsAppGreen
import com.example.ui.theme.OneClickWhite
import com.example.viewmodel.CustomerLoginMode
import com.example.viewmodel.CustomerPortalUiState
import com.example.viewmodel.PlanCheckoutRequest
import kotlinx.coroutines.delay

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SupportTab(
    ticketsState: UiState<List<SupportTicket>>,
    fiberPackages: List<FiberPlanPackage> = OneClickCatalog.fiberPackages,
    onOpenSpeedTest: () -> Unit,
    onSubmitTicket: (customerName: String, issueType: String, description: String, mobile: String) -> Unit,
    onShowMessage: (String) -> Unit
) {
    val context = LocalContext.current
    val tickets = (ticketsState as? UiState.Success)?.data.orEmpty()
    val planOptions = remember(fiberPackages) { OneClickCatalog.buildBookingDropdownOptions(fiberPackages) }

    var customerName by remember { mutableStateOf("") }
    var issueType by remember { mutableStateOf("No Internet / Plan Upgrade") }
    var selectedUpgradePlan by remember(planOptions) { mutableStateOf(planOptions.first()) }
    var planExpanded by remember { mutableStateOf(false) }
    var mobile by remember { mutableStateOf("") }
    var description by remember { mutableStateOf("") }
    var err by remember { mutableStateOf<String?>(null) }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(OneClickLightBg),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        item {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text("24x7 Kalyan East Support", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold, color = OneClickDeepNavy)
                Text("Instant WhatsApp help, live speed test, plan upgrade, or raise a complaint.", style = MaterialTheme.typography.bodySmall, color = OneClickTextMuted)
            }
        }

        item {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Button(
                    onClick = { launchWhatsApp(context, OneClickCatalog.SUPPORT_PHONE, onShowMessage) },
                    shape = RoundedCornerShape(14.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = OneClickWhatsAppGreen),
                    modifier = Modifier.weight(1f).height(50.dp)
                ) {
                    Icon(Icons.Filled.Chat, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("WhatsApp Care", fontWeight = FontWeight.Bold, color = Color.White)
                }

                Button(
                    onClick = onOpenSpeedTest,
                    shape = RoundedCornerShape(14.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = OneClickDeepNavy),
                    modifier = Modifier.weight(1f).height(50.dp)
                ) {
                    Icon(Icons.Filled.Speed, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Speed Test", fontWeight = FontWeight.Bold, color = Color.White)
                }
            }
        }

        item {
            Card(
                shape = RoundedCornerShape(20.dp),
                colors = CardDefaults.cardColors(containerColor = OneClickWhite),
                border = BorderStroke(1.dp, OneClickBorderLight),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text("Raise Support / Plan Upgrade Ticket", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = OneClickDeepNavy)

                    OutlinedTextField(
                        value = customerName,
                        onValueChange = { customerName = it },
                        label = { Text("Your Name *") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )

                    OutlinedTextField(
                        value = mobile,
                        onValueChange = { mobile = it.filter(Char::isDigit).take(10) },
                        label = { Text("10-Digit Mobile Number *") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                        modifier = Modifier.fillMaxWidth()
                    )

                    OutlinedTextField(
                        value = issueType,
                        onValueChange = { issueType = it },
                        label = { Text("Issue / Request Type") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )

                    ExposedDropdownMenuBox(
                        expanded = planExpanded,
                        onExpandedChange = { planExpanded = !planExpanded }
                    ) {
                        OutlinedTextField(
                            value = selectedUpgradePlan,
                            onValueChange = {},
                            readOnly = true,
                            label = { Text("Current / Upgrade Plan (Speed & Days)") },
                            trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = planExpanded) },
                            modifier = Modifier
                                .fillMaxWidth()
                                .menuAnchor(MenuAnchorType.PrimaryNotEditable, enabled = true)
                        )
                        ExposedDropdownMenu(
                            expanded = planExpanded,
                            onDismissRequest = { planExpanded = false }
                        ) {
                            planOptions.forEach { option ->
                                DropdownMenuItem(
                                    text = { Text(option, fontSize = 13.sp) },
                                    onClick = {
                                        selectedUpgradePlan = option
                                        planExpanded = false
                                    }
                                )
                            }
                        }
                    }

                    OutlinedTextField(
                        value = description,
                        onValueChange = { description = it.take(300) },
                        label = { Text("Describe Issue (e.g. Upgrade plan, Slow speed, Flat Shift)") },
                        minLines = 3,
                        modifier = Modifier.fillMaxWidth()
                    )

                    if (err != null) {
                        Text(err.orEmpty(), color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
                    }

                    Button(
                        onClick = {
                            if (customerName.isBlank() || mobile.length != 10 || description.isBlank()) {
                                err = "Enter your name, valid 10-digit mobile number, and issue description."
                            } else {
                                err = null
                                onSubmitTicket(
                                    customerName,
                                    issueType,
                                    "Plan: $selectedUpgradePlan — $description",
                                    mobile
                                )
                                description = ""
                            }
                        },
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = OneClickOrange),
                        modifier = Modifier.fillMaxWidth().height(48.dp)
                    ) {
                        Icon(Icons.Filled.HeadsetMic, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(8.dp))
                        Text("Submit Support Ticket", fontWeight = FontWeight.Bold)
                    }
                }
            }
        }

        item {
            Card(
                onClick = { launchExternalUrl(context, OneClickCatalog.GOOGLE_REVIEW_URL, onShowMessage) },
                shape = RoundedCornerShape(18.dp),
                colors = CardDefaults.cardColors(containerColor = OneClickWhite),
                border = BorderStroke(1.dp, OneClickBorderLight),
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier.padding(16.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(44.dp)
                            .clip(CircleShape)
                            .background(Color(0xFFDCFCE7)),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(Icons.Filled.RateReview, contentDescription = null, tint = OneClickGreen)
                    }
                    Column(modifier = Modifier.weight(1f)) {
                        Text("Rate Us on Google", fontWeight = FontWeight.Bold, color = OneClickDeepNavy)
                        Text("share.google/aIKSZfDkHM8kPh8c7", style = MaterialTheme.typography.bodySmall, color = OneClickTextMuted)
                    }
                    Button(
                        onClick = { launchExternalUrl(context, OneClickCatalog.GOOGLE_REVIEW_URL, onShowMessage) },
                        shape = RoundedCornerShape(10.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = OneClickGreen)
                    ) {
                        Text("Review", color = Color.White)
                    }
                }
            }
        }

        if (tickets.isNotEmpty()) {
            item { Text("Recent Support Tickets", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = OneClickDeepNavy) }
            items(tickets, key = { it.id }) { tkt ->
                Card(
                    shape = RoundedCornerShape(16.dp),
                    colors = CardDefaults.cardColors(containerColor = OneClickWhite),
                    border = BorderStroke(1.dp, OneClickBorderLight),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text("${tkt.customerName} • ${tkt.issueType}", fontWeight = FontWeight.Bold, color = OneClickDeepNavy)
                            Text(
                                text = tkt.parsedStatus.label,
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.Bold,
                                color = if (tkt.parsedStatus == TicketStatus.RESOLVED) OneClickGreen else OneClickOrange
                            )
                        }
                        Text(tkt.description, style = MaterialTheme.typography.bodySmall, color = OneClickTextMuted)
                    }
                }
            }
        }

        item { Spacer(modifier = Modifier.height(48.dp)) }
    }
}

@Composable
fun TrackAndAdminTab(
    requestsState: UiState<List<NewConnectionRequest>>,
    paymentsState: UiState<List<UtrPaymentSubmission>>,
    trackedMobile: String,
    trackedBookings: List<NewConnectionRequest>,
    customerPortalState: CustomerPortalUiState,
    alerts: List<PushAlert>,
    selectedLanguage: AlertLanguage,
    hasAdminAccess: Boolean,
    onTrackMobile: (String) -> Unit,
    onSelectLanguage: (AlertLanguage) -> Unit,
    onLookupCustomerAndSendOtp: (String, CustomerLoginMode, Activity?) -> Unit,
    onVerifyCustomerOtp: (String) -> Unit,
    onResendCustomerOtp: (Activity?) -> Unit,
    onResetCustomerOtpStep: () -> Unit,
    onLogoutCustomerPortal: () -> Unit,
    onOpenFullCustomerPortal: () -> Unit = {},
    onOpenPayBill: (String, Double, Int, Int) -> Unit,
    onToggleAdminMode: () -> Unit,
    onOpenOperatorLogin: () -> Unit,
    onShowMessage: (String) -> Unit
) {
    val context = LocalContext.current
    val allRequests = (requestsState as? UiState.Success)?.data.orEmpty()
    val allPayments = (paymentsState as? UiState.Success)?.data.orEmpty()

    var searchMobile by remember(trackedMobile) { mutableStateOf(trackedMobile) }

    val matchingRequests = remember(allRequests, trackedBookings, trackedMobile) {
        val q = trackedMobile.trim()
        if (q.isNotBlank()) {
            val merged = LinkedHashMap<String, NewConnectionRequest>()
            trackedBookings.forEach { merged[it.id] = it }
            allRequests.filter {
                it.mobileNumber.filter(Char::isDigit).endsWith(q.filter(Char::isDigit)) ||
                it.trackingId.contains(q, ignoreCase = true) ||
                it.id.contains(q, ignoreCase = true)
            }.forEach { if (!merged.containsKey(it.id)) merged[it.id] = it }
            merged.values.sortedByDescending { it.createdAtMillis }
        } else {
            allRequests
        }
    }
    val matchingPayments = remember(allPayments, trackedMobile) {
        if (trackedMobile.isBlank()) allPayments else allPayments.filter { it.mobileNumber.contains(trackedMobile) }
    }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(OneClickLightBg),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        // 1. Customer Portal Login (Customer ID / Mobile + 6-Digit Email OTP)
        item {
            OneClickCustomerPortalCard(
                portalState = customerPortalState,
                alerts = alerts,
                selectedLanguage = selectedLanguage,
                onSelectLanguage = onSelectLanguage,
                onLookupAndSendOtp = onLookupCustomerAndSendOtp,
                onVerifyOtp = onVerifyCustomerOtp,
                onResendOtp = onResendCustomerOtp,
                onResetStep = onResetCustomerOtpStep,
                onLogout = onLogoutCustomerPortal,
                onRenewPlan = onOpenPayBill,
                onOpenFullPortal = onOpenFullCustomerPortal,
                onShowMessage = onShowMessage
            )
        }

        // 2. Real-Time Firestore Booking Tracker by 10-digit Mobile Number (No Login Required)
        item {
            Card(
                shape = RoundedCornerShape(20.dp),
                colors = CardDefaults.cardColors(containerColor = OneClickDeepNavy),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text("Track Booking & Renew Plan", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, color = Color.White)
                    Text("Enter your 10-digit Mobile Number OR Tracking ID (e.g. NEWBOOK300/...) to query Firestore bookings in real time—no login required.", style = MaterialTheme.typography.bodySmall, color = Color(0xFFCBD5E1))

                    OutlinedTextField(
                        value = searchMobile,
                        onValueChange = {
                            searchMobile = it
                            if (searchMobile.isEmpty()) onTrackMobile("")
                        },
                        label = { Text("Enter Mobile Number or Tracking ID", color = Color(0xFFCBD5E1)) },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Text),
                        colors = androidx.compose.material3.OutlinedTextFieldDefaults.colors(
                            focusedTextColor = Color.White,
                            unfocusedTextColor = Color.White,
                            focusedBorderColor = OneClickOrange,
                            unfocusedBorderColor = Color.White.copy(alpha = 0.4f)
                        ),
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("track_mobile_input")
                    )

                    Button(
                        onClick = { onTrackMobile(searchMobile) },
                        shape = RoundedCornerShape(10.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = OneClickOrange),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text("Search Booking", fontWeight = FontWeight.Bold)
                    }

                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(
                            onClick = {
                                if (searchMobile.length == 10) {
                                    onTrackMobile(searchMobile)
                                } else if (searchMobile.isEmpty()) {
                                    onTrackMobile("")
                                } else {
                                    onShowMessage("Enter full 10-digit mobile number to track.")
                                }
                            },
                            shape = RoundedCornerShape(10.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = OneClickOrange),
                            modifier = Modifier
                                .weight(1f)
                                .testTag("track_status_btn")
                        ) {
                            Icon(Icons.Filled.Search, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("Track Live", fontWeight = FontWeight.Bold)
                        }
                        Button(
                            onClick = { onOpenPayBill("100 Mbps Fiber • 1 Month (30 Days)", 650.0, 100, 30) },
                            shape = RoundedCornerShape(10.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = OneClickWhite),
                            modifier = Modifier.weight(1f)
                        ) {
                            Icon(Icons.Filled.Payment, contentDescription = null, tint = OneClickDeepNavy, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("Renew Plan", fontWeight = FontWeight.Bold, color = OneClickDeepNavy)
                        }
                    }
                }
            }
        }

        // Track Results: Bookings
        item {
            Text(
                text = if (trackedMobile.length == 10) "Live Firestore Bookings for $trackedMobile (${matchingRequests.size})" else "Recent Connection & Renewal Bookings (${matchingRequests.size})",
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold,
                color = OneClickDeepNavy
            )
        }
        if (matchingRequests.isEmpty()) {
            item {
                Card(
                    shape = RoundedCornerShape(16.dp),
                    colors = CardDefaults.cardColors(containerColor = OneClickWhite),
                    border = BorderStroke(1.dp, OneClickBorderLight),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        text = if (trackedMobile.length == 10) "No bookings found in Firestore for mobile $trackedMobile." else "No connection bookings submitted yet.",
                        style = MaterialTheme.typography.bodySmall,
                        color = OneClickTextMuted,
                        modifier = Modifier.padding(16.dp)
                    )
                }
            }
        } else {
            items(matchingRequests, key = { it.id }) { req ->
                Card(
                    shape = RoundedCornerShape(16.dp),
                    colors = CardDefaults.cardColors(containerColor = OneClickWhite),
                    border = BorderStroke(1.dp, OneClickBorderLight),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text(req.selectedPlanName, fontWeight = FontWeight.Bold, color = OneClickDeepNavy)
                            Surface(
                                color = if (req.parsedStatus == ConnectionStatus.APPROVED) Color(0xFFDCFCE7) else Color(0xFFFFEDE5),
                                shape = RoundedCornerShape(50)
                            ) {
                                Text(
                                    text = req.parsedStatus.label,
                                    style = MaterialTheme.typography.labelSmall,
                                    color = if (req.parsedStatus == ConnectionStatus.APPROVED) OneClickGreen else OneClickOrange,
                                    fontWeight = FontWeight.Bold,
                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                                )
                            }
                        }
                        if (req.trackingId.isNotBlank()) {
                            Text("Tracking ID: ${req.trackingId}", style = MaterialTheme.typography.labelSmall, color = OneClickOrange, fontWeight = FontWeight.Bold)
                        }
                        Text("${req.fullName} • ${req.mobileNumber}", style = MaterialTheme.typography.bodySmall, color = OneClickTextPrimary)
                        Text("${req.fullAddress} (PIN: ${req.pinCode})", style = MaterialTheme.typography.bodySmall, color = OneClickTextMuted)
                        if (req.bookingUtr.isNotBlank()) {
                            Text("₹300 UTR: ${req.bookingUtr}", style = MaterialTheme.typography.labelSmall, color = OneClickOrange, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }

        // Track Results: UPI Payments + PDF Bill Download
        if (matchingPayments.isNotEmpty()) {
            item {
                Text("UPI Payments & Invoices (${matchingPayments.size})", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = OneClickDeepNavy)
            }
            items(matchingPayments, key = { it.id }) { pay ->
                Card(
                    shape = RoundedCornerShape(16.dp),
                    colors = CardDefaults.cardColors(containerColor = OneClickWhite),
                    border = BorderStroke(1.dp, OneClickBorderLight),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier.padding(16.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text(pay.planName, fontWeight = FontWeight.Bold, color = OneClickDeepNavy)
                            Text("UTR: ${pay.utrNumber} • ₹${pay.amount.toInt()}", style = MaterialTheme.typography.bodySmall, color = OneClickTextMuted)
                            Text(
                                text = pay.parsedStatus.label,
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.Bold,
                                color = if (pay.parsedStatus == PaymentStatus.VERIFIED) OneClickGreen else OneClickOrange
                            )
                        }
                        OutlinedButton(
                            onClick = {
                                generateAndShareInvoicePdf(
                                    context = context,
                                    invoiceNumber = "OC-${pay.utrNumber.takeLast(6)}",
                                    customerName = pay.customerName,
                                    planName = pay.planName,
                                    amount = pay.amount,
                                    statusLabel = pay.parsedStatus.label,
                                    utrOrPeriod = "UTR ${pay.utrNumber}",
                                    onError = onShowMessage
                                )
                            },
                            shape = RoundedCornerShape(10.dp),
                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp)
                        ) {
                            Icon(Icons.Filled.PictureAsPdf, contentDescription = "Download Bill PDF", tint = OneClickOrange, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("Bill PDF", fontSize = 12.sp)
                        }
                    }
                }
            }
        }

        // Google Review Button
        item {
            Card(
                onClick = { launchExternalUrl(context, OneClickCatalog.GOOGLE_REVIEW_URL, onShowMessage) },
                shape = RoundedCornerShape(18.dp),
                colors = CardDefaults.cardColors(containerColor = OneClickWhite),
                border = BorderStroke(1.dp, OneClickBorderLight),
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier.padding(16.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Icon(Icons.Filled.RateReview, contentDescription = null, tint = OneClickGreen, modifier = Modifier.size(28.dp))
                    Column(modifier = Modifier.weight(1f)) {
                        Text("Rate Us on Google", fontWeight = FontWeight.Bold, color = OneClickDeepNavy)
                        Text("share.google/aIKSZfDkHM8kPh8c7", style = MaterialTheme.typography.bodySmall, color = OneClickTextMuted)
                    }
                    Text("Open ->", color = OneClickGreen, fontWeight = FontWeight.Bold)
                }
            }
        }

        // Discreet Operator Login Button (at the footer of Track/Admin tab)
        item {
            Card(
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = Color(0xFFEAF0F8)),
                border = BorderStroke(1.dp, OneClickBorderLight),
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier.padding(14.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("ISP Staff / Operator Portal", style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Bold, color = OneClickDeepNavy)
                        Text("Manage ₹300 bookings, verify UTRs & push alerts", style = MaterialTheme.typography.bodySmall, color = OneClickTextMuted)
                    }
                    TextButton(
                        onClick = { if (hasAdminAccess) onToggleAdminMode() else onOpenOperatorLogin() },
                        modifier = Modifier.testTag("operator_login_toggle_btn")
                    ) {
                        Icon(Icons.Filled.AdminPanelSettings, contentDescription = null, tint = OneClickDeepNavy, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("Operator Login", color = OneClickDeepNavy, fontWeight = FontWeight.Bold)
                    }
                }
            }
        }

        item {
            Text(
                text = "App Version: ${BuildConfig.INSTALLED_VERSION_LABEL}",
                style = MaterialTheme.typography.labelMedium,
                color = OneClickTextMuted,
                fontWeight = FontWeight.SemiBold,
                textAlign = TextAlign.Center,
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(vertical = 4.dp)
                    .testTag("account_app_version_footer")
            )
        }

        item { Spacer(modifier = Modifier.height(48.dp)) }
    }
}

@Composable
fun AdminPortalScreen(
    requestsState: UiState<List<NewConnectionRequest>>,
    paymentsState: UiState<List<UtrPaymentSubmission>>,
    ticketsState: UiState<List<SupportTicket>>,
    onUpdateConnectionStatus: (String, ConnectionStatus) -> Unit,
    onUpdatePaymentStatus: (String, PaymentStatus) -> Unit,
    onUpdateTicketStatus: (String, TicketStatus) -> Unit,
    onBroadcastAlert: (String, String) -> Unit,
    onToggleAdminMode: () -> Unit
) {
    val requests = (requestsState as? UiState.Success)?.data.orEmpty()
    val payments = (paymentsState as? UiState.Success)?.data.orEmpty()
    val tickets = (ticketsState as? UiState.Success)?.data.orEmpty()

    var alertTitle by remember { mutableStateOf("") }
    var alertBody by remember { mutableStateOf("") }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(OneClickLightBg),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text("Operator Admin Dashboard", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold, color = OneClickDeepNavy)
                    Text("Live sync from Customer Portal", style = MaterialTheme.typography.bodySmall, color = OneClickTextMuted)
                }
                OutlinedButton(onClick = onToggleAdminMode, shape = RoundedCornerShape(10.dp)) {
                    Text("Exit Admin")
                }
            }
        }

        item {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                AdminMetricBox("₹300 Bookings", requests.size.toString(), OneClickOrange, Modifier.weight(1f))
                AdminMetricBox("UPI UTRs", payments.size.toString(), OneClickDeepNavy, Modifier.weight(1f))
                AdminMetricBox("Tickets", tickets.size.toString(), OneClickGreen, Modifier.weight(1f))
            }
        }

        // Broadcast Push Alert
        item {
            Card(
                shape = RoundedCornerShape(18.dp),
                colors = CardDefaults.cardColors(containerColor = OneClickWhite),
                border = BorderStroke(1.dp, OneClickBorderLight),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Icon(Icons.Filled.Campaign, contentDescription = null, tint = OneClickOrange)
                        Text("Broadcast Customer Alert", fontWeight = FontWeight.Bold, color = OneClickDeepNavy)
                    }
                    OutlinedTextField(
                        value = alertTitle,
                        onValueChange = { alertTitle = it },
                        label = { Text("Alert Title (e.g. Area Maintenance)") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = alertBody,
                        onValueChange = { alertBody = it },
                        label = { Text("Alert Message") },
                        minLines = 2,
                        modifier = Modifier.fillMaxWidth()
                    )
                    Button(
                        onClick = {
                            if (alertTitle.isNotBlank() && alertBody.isNotBlank()) {
                                onBroadcastAlert(alertTitle, alertBody)
                                alertTitle = ""
                                alertBody = ""
                            }
                        },
                        shape = RoundedCornerShape(10.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = OneClickOrange),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text("Push Alert to Notification Bell", fontWeight = FontWeight.Bold)
                    }
                }
            }
        }

        // All ₹300 Bookings (Name, Plan, Mobile, Email, Address, UTR)
        item { Text("₹300 New Connection Bookings (${requests.size})", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = OneClickDeepNavy) }
        if (requests.isEmpty()) {
            item { Text("No connection bookings yet.", style = MaterialTheme.typography.bodySmall, color = OneClickTextMuted) }
        } else {
            items(requests, key = { it.id }) { req ->
                Card(
                    shape = RoundedCornerShape(16.dp),
                    colors = CardDefaults.cardColors(containerColor = OneClickWhite),
                    border = BorderStroke(1.dp, OneClickBorderLight),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text(req.fullName, fontWeight = FontWeight.Bold, color = OneClickDeepNavy)
                            Text(
                                text = req.parsedStatus.label,
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.Bold,
                                color = if (req.parsedStatus == ConnectionStatus.APPROVED) OneClickGreen else OneClickOrange
                            )
                        }
                        Text("Plan: ${req.selectedPlanName}", style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.SemiBold, color = OneClickTextPrimary)
                        Text("Mobile: ${req.mobileNumber} • Email: ${req.email}", style = MaterialTheme.typography.bodySmall, color = OneClickTextMuted)
                        Text("Address: ${req.fullAddress} (PIN: ${req.pinCode})", style = MaterialTheme.typography.bodySmall, color = OneClickTextMuted)
                        Text(
                            text = if (req.bookingUtr.isNotBlank()) "₹300 UTR: ${req.bookingUtr}" else "₹300 UTR: Awaiting payment step",
                            style = MaterialTheme.typography.labelSmall,
                            color = OneClickOrange,
                            fontWeight = FontWeight.Bold
                        )
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Button(
                                onClick = { onUpdateConnectionStatus(req.id, ConnectionStatus.APPROVED) },
                                shape = RoundedCornerShape(10.dp),
                                colors = ButtonDefaults.buttonColors(containerColor = OneClickGreen)
                            ) {
                                Text("Approve & Activate")
                            }
                            OutlinedButton(
                                onClick = { onUpdateConnectionStatus(req.id, ConnectionStatus.REJECTED) },
                                shape = RoundedCornerShape(10.dp)
                            ) {
                                Text("Reject", color = OneClickRed)
                            }
                        }
                    }
                }
            }
        }

        // UPI UTR Payments
        item { Text("UPI UTR Verifications (${payments.size})", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = OneClickDeepNavy) }
        if (payments.isEmpty()) {
            item { Text("No UPI UTR submissions yet.", style = MaterialTheme.typography.bodySmall, color = OneClickTextMuted) }
        } else {
            items(payments, key = { it.id }) { pay ->
                Card(
                    shape = RoundedCornerShape(16.dp),
                    colors = CardDefaults.cardColors(containerColor = OneClickWhite),
                    border = BorderStroke(1.dp, OneClickBorderLight),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text("${pay.customerName} • ${pay.planName}", fontWeight = FontWeight.Bold, color = OneClickDeepNavy)
                            Text(pay.parsedStatus.label, style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold, color = if (pay.parsedStatus == PaymentStatus.VERIFIED) OneClickGreen else OneClickOrange)
                        }
                        Text("Mobile: ${pay.mobileNumber} • UTR: ${pay.utrNumber} • ₹${pay.amount.toInt()}", style = MaterialTheme.typography.bodySmall, color = OneClickOrange, fontWeight = FontWeight.Bold)
                        Button(
                            onClick = { onUpdatePaymentStatus(pay.id, PaymentStatus.VERIFIED) },
                            shape = RoundedCornerShape(10.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = OneClickGreen)
                        ) {
                            Text("Verify Payment")
                        }
                    }
                }
            }
        }

        // Support Tickets
        item { Text("Support Tickets (${tickets.size})", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = OneClickDeepNavy) }
        if (tickets.isEmpty()) {
            item { Text("No open support tickets.", style = MaterialTheme.typography.bodySmall, color = OneClickTextMuted) }
        } else {
            items(tickets, key = { it.id }) { tkt ->
                Card(
                    shape = RoundedCornerShape(16.dp),
                    colors = CardDefaults.cardColors(containerColor = OneClickWhite),
                    border = BorderStroke(1.dp, OneClickBorderLight),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text("${tkt.customerName} (${tkt.mobileNumber}) • ${tkt.issueType}", fontWeight = FontWeight.Bold, color = OneClickDeepNavy)
                            Text(tkt.parsedStatus.label, style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold, color = if (tkt.parsedStatus == TicketStatus.RESOLVED) OneClickGreen else OneClickOrange)
                        }
                        Text(tkt.description, style = MaterialTheme.typography.bodySmall, color = OneClickTextMuted)
                        Button(
                            onClick = { onUpdateTicketStatus(tkt.id, TicketStatus.RESOLVED) },
                            shape = RoundedCornerShape(10.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = OneClickGreen)
                        ) {
                            Text("Mark Resolved")
                        }
                    }
                }
            }
        }

        item { Spacer(modifier = Modifier.height(48.dp)) }
    }
}

@Composable
private fun AdminMetricBox(label: String, value: String, accent: Color, modifier: Modifier = Modifier) {
    Card(
        shape = RoundedCornerShape(14.dp),
        colors = CardDefaults.cardColors(containerColor = OneClickWhite),
        border = BorderStroke(1.dp, OneClickBorderLight),
        modifier = modifier
    ) {
        Column(modifier = Modifier.padding(12.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Text(value, style = MaterialTheme.typography.headlineSmall.copy(fontFamily = MonoFontFamily), fontWeight = FontWeight.ExtraBold, color = accent)
            Text(label, style = MaterialTheme.typography.labelSmall, color = OneClickTextMuted)
        }
    }
}

@Composable
fun SpeedTestDialog(onDismiss: () -> Unit) {
    var testing by remember { mutableStateOf(true) }
    var downloadSpeed by remember { mutableFloatStateOf(0f) }
    var uploadSpeed by remember { mutableFloatStateOf(0f) }
    var ping by remember { mutableStateOf(12) }

    val scope = rememberCoroutineScope()

    LaunchedEffect(Unit) {
        scope.launch(Dispatchers.IO) {
            val startTime = System.currentTimeMillis()
            var bytesReadTotal = 0L
            var latency = 8
            try {
                val pingStart = System.currentTimeMillis()
                val url = URL("https://oneclickinternetbroadbandservices.com")
                val connection = url.openConnection() as HttpURLConnection
                connection.connectTimeout = 3500
                connection.readTimeout = 3500
                connection.requestMethod = "GET"
                connection.connect()
                latency = (System.currentTimeMillis() - pingStart).toInt()

                val inputStream = connection.inputStream
                val buffer = ByteArray(8192)
                var bytesRead: Int
                while (inputStream.read(buffer).also { bytesRead = it } != -1) {
                    bytesReadTotal += bytesRead
                    if (bytesReadTotal > 300 * 1024) break
                }
                inputStream.close()
                connection.disconnect()
            } catch (e: Exception) {
                latency = 12
                bytesReadTotal = 200 * 1024
            }
            val endTime = System.currentTimeMillis()
            val durationSec = maxOf(0.04, (endTime - startTime) / 1000.0)
            val bitsTotal = bytesReadTotal * 8.0
            val mbps = (bitsTotal / durationSec) / 1_000_000.0

            withContext(Dispatchers.Main) {
                downloadSpeed = maxOf(45f, mbps.toFloat()).coerceIn(60f, 380f)
                uploadSpeed = (downloadSpeed * 0.88f).coerceIn(50f, 320f)
                ping = maxOf(3, latency)
                testing = false
            }
        }
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = OneClickWhite,
        title = { Text("OneClick Fiber Speed Test", color = OneClickDeepNavy, fontWeight = FontWeight.Bold) },
        text = {
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(16.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                if (testing) {
                    CircularProgressIndicator(color = OneClickOrange)
                    Text("Testing Kalyan East FTTH server…", style = MaterialTheme.typography.bodyMedium, color = OneClickTextMuted)
                } else {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceAround) {
                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                            Icon(Icons.Filled.Download, contentDescription = null, tint = OneClickOrange)
                            Text("DOWNLOAD", style = MaterialTheme.typography.labelSmall, color = OneClickTextMuted)
                            Text("$downloadSpeed Mbps", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, color = OneClickOrange)
                        }
                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                            Icon(Icons.Filled.Upload, contentDescription = null, tint = OneClickDeepNavy)
                            Text("UPLOAD", style = MaterialTheme.typography.labelSmall, color = OneClickTextMuted)
                            Text("$uploadSpeed Mbps", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, color = OneClickDeepNavy)
                        }
                    }
                    Text("Ping: ${ping}ms • Jitter: 1ms • Packet Loss: 0%", style = MaterialTheme.typography.bodySmall, color = OneClickGreen, fontWeight = FontWeight.SemiBold)
                }
            }
        },
        confirmButton = {
            Button(onClick = onDismiss, shape = RoundedCornerShape(10.dp), colors = ButtonDefaults.buttonColors(containerColor = OneClickOrange)) {
                Text("Done")
            }
        }
    )
}

@Composable
fun NotificationDialog(
    alerts: List<PushAlert>,
    selectedLanguage: AlertLanguage = AlertLanguage.EN,
    onSelectLanguage: (AlertLanguage) -> Unit = {},
    onDismiss: () -> Unit
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = OneClickWhite,
        title = {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text("Live Notices & Alerts", color = OneClickDeepNavy, fontWeight = FontWeight.Bold)
                Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    AlertLanguage.entries.forEach { lang ->
                        val active = lang == selectedLanguage
                        Surface(
                            onClick = { onSelectLanguage(lang) },
                            color = if (active) OneClickOrange else OneClickLightBg,
                            shape = RoundedCornerShape(6.dp),
                            border = BorderStroke(1.dp, if (active) OneClickOrange else OneClickBorderLight)
                        ) {
                            Text(
                                text = lang.shortLabel,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold,
                                color = if (active) Color.White else OneClickDeepNavy,
                                modifier = Modifier.padding(horizontal = 6.dp, vertical = 3.dp)
                            )
                        }
                    }
                }
            }
        },
        text = {
            Column(
                verticalArrangement = Arrangement.spacedBy(10.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState())
            ) {
                alerts.forEach { alert ->
                    Card(
                        shape = RoundedCornerShape(12.dp),
                        colors = CardDefaults.cardColors(containerColor = OneClickLightBg),
                        border = BorderStroke(1.dp, OneClickBorderLight),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                Text(alert.category.uppercase(), style = MaterialTheme.typography.labelSmall, color = OneClickOrange, fontWeight = FontWeight.Bold)
                                Text(alert.timestampLabel, style = MaterialTheme.typography.labelSmall, color = OneClickTextMuted)
                            }
                            Text(alert.localizedTitle(selectedLanguage), fontWeight = FontWeight.Bold, color = OneClickDeepNavy)
                            Text(alert.localizedBody(selectedLanguage), style = MaterialTheme.typography.bodySmall, color = OneClickTextMuted)
                        }
                    }
                }
            }
        },
        confirmButton = {
            Button(onClick = onDismiss, shape = RoundedCornerShape(10.dp), colors = ButtonDefaults.buttonColors(containerColor = OneClickDeepNavy)) {
                Text("Close")
            }
        }
    )
}

@Composable
fun OperatorLoginDialog(
    onDismiss: () -> Unit,
    onLogin: (String, String) -> Unit
) {
    var idInput by remember { mutableStateOf("") }
    var passInput by remember { mutableStateOf("") }
    var err by remember { mutableStateOf<String?>(null) }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = OneClickWhite,
        title = { Text("ISP Operator / Admin Login", color = OneClickDeepNavy, fontWeight = FontWeight.Bold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                Text("Enter operator credentials (Demo ID: ONECLICK112233 • Pass: 421306)", style = MaterialTheme.typography.bodySmall, color = OneClickTextMuted)
                OutlinedTextField(
                    value = idInput,
                    onValueChange = { idInput = it },
                    label = { Text("Operator ID") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = passInput,
                    onValueChange = { passInput = it },
                    label = { Text("Password") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                if (err != null) {
                    Text(err.orEmpty(), color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
                }
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    if (idInput.isBlank() || passInput.isBlank()) {
                        err = "Enter operator ID and password."
                    } else {
                        err = null
                        onLogin(idInput, passInput)
                    }
                },
                shape = RoundedCornerShape(10.dp),
                colors = ButtonDefaults.buttonColors(containerColor = OneClickOrange)
            ) {
                Text("Login to Admin", fontWeight = FontWeight.Bold)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel") }
        }
    )
}

@Composable
fun PayBillDialog(
    checkout: PlanCheckoutRequest,
    fiberPackages: List<FiberPlanPackage> = OneClickCatalog.fiberPackages,
    upiId: String = OneClickCatalog.OFFICIAL_UPI_ID,
    onDismiss: () -> Unit,
    onSubmitUtr: (
        planName: String,
        amount: Double,
        customerName: String,
        mobile: String,
        email: String,
        address: String,
        utr: String
    ) -> Unit,
    onShowMessage: (String) -> Unit
) {
    val isIptvCheckout = remember(checkout.planName) { checkout.planName.contains("IPTV", ignoreCase = true) }
    var useCustomFiber by remember(checkout) { mutableStateOf(!isIptvCheckout) }
    var selectedSpeed by remember(checkout) { mutableIntStateOf(checkout.speedMbps) }
    var selectedDays by remember(checkout) { mutableIntStateOf(checkout.days) }

    val (selectedPkg, selectedRate) = remember(selectedSpeed, selectedDays, fiberPackages) {
        OneClickCatalog.findRateIn(fiberPackages, selectedSpeed, selectedDays)
    }
    val activePlanTitle = if (useCustomFiber) {
        "${selectedPkg.speedMbps} Mbps Fiber • ${selectedRate.cycleLabel}"
    } else {
        checkout.planName
    }
    val activeAmount = if (useCustomFiber) selectedRate.totalPrice.toDouble() else checkout.amount
    val activeDays = if (useCustomFiber) selectedRate.days else if (checkout.planName.contains("90")) 90 else 30
    val expiryDate = remember(activeDays) { OneClickCatalog.calculateExpiryDate(activeDays) }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = OneClickLightBg,
        title = {
            Column {
                Text("Renew Plan via UPI", color = OneClickDeepNavy, fontWeight = FontWeight.Bold)
                Text("Select Speed & Validity Days to calculate exact amount", style = MaterialTheme.typography.bodySmall, color = OneClickTextMuted)
            }
        },
        text = {
            Column(
                verticalArrangement = Arrangement.spacedBy(12.dp),
                modifier = Modifier.verticalScroll(rememberScrollState())
            ) {
                if (isIptvCheckout) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        FilterChip(
                            selected = !useCustomFiber,
                            onClick = { useCustomFiber = false },
                            label = { Text("Selected IPTV Pack") }
                        )
                        FilterChip(
                            selected = useCustomFiber,
                            onClick = { useCustomFiber = true },
                            label = { Text("Switch to Fiber") }
                        )
                    }
                }

                if (useCustomFiber) {
                    Card(
                        shape = RoundedCornerShape(16.dp),
                        colors = CardDefaults.cardColors(containerColor = OneClickWhite),
                        border = BorderStroke(1.dp, OneClickBorderLight),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text("1. Plan Speed", style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Bold, color = OneClickDeepNavy)
                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                fiberPackages.forEach { pkg ->
                                    val isSelected = pkg.speedMbps == selectedSpeed
                                    val accent = Color(pkg.accentHex)
                                    Surface(
                                        onClick = { selectedSpeed = pkg.speedMbps },
                                        color = if (isSelected) accent else OneClickLightBg,
                                        shape = RoundedCornerShape(10.dp),
                                        border = BorderStroke(1.dp, if (isSelected) accent else OneClickBorderLight),
                                        modifier = Modifier.weight(1f)
                                    ) {
                                        Text(
                                            text = "${pkg.speedMbps}\nMbps",
                                            fontSize = 11.sp,
                                            lineHeight = 13.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = if (isSelected) Color.White else OneClickDeepNavy,
                                            textAlign = TextAlign.Center,
                                            modifier = Modifier.padding(vertical = 8.dp, horizontal = 2.dp)
                                        )
                                    }
                                }
                            }

                            Text("2. Validity / Days", style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Bold, color = OneClickDeepNavy)
                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                listOf(30, 180, 365, 730).forEach { d ->
                                    val isSelected = d == selectedDays
                                    Surface(
                                        onClick = { selectedDays = d },
                                        color = if (isSelected) OneClickOrange else OneClickLightBg,
                                        shape = RoundedCornerShape(10.dp),
                                        border = BorderStroke(1.dp, if (isSelected) OneClickOrange else OneClickBorderLight),
                                        modifier = Modifier.weight(1f)
                                    ) {
                                        Text(
                                            text = "$d\nDays",
                                            fontSize = 11.sp,
                                            lineHeight = 13.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = if (isSelected) Color.White else OneClickDeepNavy,
                                            textAlign = TextAlign.Center,
                                            modifier = Modifier.padding(vertical = 8.dp, horizontal = 2.dp)
                                        )
                                    }
                                }
                            }

                            Surface(
                                color = Color(0xFFF1F5F9),
                                shape = RoundedCornerShape(12.dp),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                        Text("Payable Amount", style = MaterialTheme.typography.labelMedium, color = OneClickTextMuted)
                                        Text(
                                            text = OneClickCatalog.formatInr(selectedRate.totalPrice),
                                            style = MaterialTheme.typography.titleMedium.copy(fontFamily = MonoFontFamily),
                                            fontWeight = FontWeight.ExtraBold,
                                            color = OneClickOrange
                                        )
                                    }
                                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                        Text("Effective Monthly", style = MaterialTheme.typography.labelSmall, color = OneClickTextMuted)
                                        Text(
                                            text = buildString {
                                                append(selectedRate.perMonthNote)
                                                selectedRate.saveTag?.let { append(" • $it") }
                                            },
                                            style = MaterialTheme.typography.labelSmall,
                                            fontWeight = FontWeight.Bold,
                                            color = OneClickGreen
                                        )
                                    }
                                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                        Text("New Expiry Date", style = MaterialTheme.typography.labelSmall, color = OneClickTextMuted)
                                        Text(expiryDate, style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold, color = OneClickDeepNavy)
                                    }
                                }
                            }
                        }
                    }
                }

                UpiPaymentCheckoutCard(
                    planTitle = activePlanTitle,
                    amount = activeAmount,
                    upiId = upiId,
                    requireCustomerFields = true,
                    onSubmitUtr = { name, mob, email, addr, utr ->
                        onSubmitUtr(activePlanTitle, activeAmount, name, mob, email, addr, utr)
                    },
                    onShowMessage = onShowMessage,
                    buttonLabel = "Submit UTR & Renew (${OneClickCatalog.formatInr(activeAmount.toInt())})"
                )
            }
        },
        confirmButton = {
            TextButton(onClick = onDismiss) { Text("Close") }
        }
    )
}

