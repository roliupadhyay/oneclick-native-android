package com.example.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.OpenInNew
import androidx.compose.material.icons.filled.Badge
import androidx.compose.material.icons.filled.Campaign
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.NotificationsActive
import androidx.compose.material.icons.filled.Save
import androidx.compose.material.icons.filled.Tune
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.ConnectionStatus
import com.example.data.FiberPlanPackage
import com.example.data.NewConnectionRequest
import com.example.data.PaymentStatus
import com.example.data.SiteSettings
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
import com.example.ui.theme.OneClickWhite
import com.example.util.OneClickDeviceUtils

@Composable
fun NocAdminPortalScreen(
    fiberPackages: List<FiberPlanPackage>,
    siteSettings: SiteSettings = SiteSettings(),
    customersCount: Int = 0,
    requestsState: UiState<List<NewConnectionRequest>>,
    paymentsState: UiState<List<UtrPaymentSubmission>>,
    ticketsState: UiState<List<SupportTicket>>,
    onUpdateConnectionStatus: (String, ConnectionStatus) -> Unit,
    onUpdatePaymentStatus: (String, PaymentStatus) -> Unit,
    onUpdateTicketStatus: (String, TicketStatus) -> Unit,
    onUpdatePlanRates: (speedMbps: Int, m1: Int, m6: Int, m12: Int, m24: Int) -> Unit,
    onSeedDefaultPlans: () -> Unit = {},
    onSaveSiteSettings: (phone: String, whatsapp: String, upiId: String, bookingFee: Double) -> Unit = { _, _, _, _ -> },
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
    onToggleAdminMode: () -> Unit
) {
    val context = LocalContext.current
    val requests = (requestsState as? UiState.Success)?.data.orEmpty()
    val payments = (paymentsState as? UiState.Success)?.data.orEmpty()
    val tickets = (ticketsState as? UiState.Success)?.data.orEmpty()

    var selectedSection by remember { mutableIntStateOf(0) } // 0: Bookings, 1: Plans, 2: Notices/Push, 3: Tickets
    var previewKycDoc by remember { mutableStateOf<Triple<String, String, String>?>(null) } // (customerName, docLabel, base64)

    // Notice / Push state
    var titleEn by remember { mutableStateOf("") }
    var bodyEn by remember { mutableStateOf("") }
    var titleHi by remember { mutableStateOf("") }
    var bodyHi by remember { mutableStateOf("") }
    var titleMr by remember { mutableStateOf("") }
    var bodyMr by remember { mutableStateOf("") }
    var category by remember { mutableStateOf("Notice") }
    var sendFcmPush by remember { mutableStateOf(true) }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(OneClickLightBg),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = "NOC Command Center",
                        style = MaterialTheme.typography.headlineSmall,
                        fontWeight = FontWeight.ExtraBold,
                        color = OneClickDeepNavy
                    )
                    Text(
                        text = "Firebase 'oneclick-internet' • Live Admin Sync",
                        style = MaterialTheme.typography.bodySmall,
                        color = OneClickTextMuted
                    )
                }
                OutlinedButton(
                    onClick = onToggleAdminMode,
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.testTag("noc_exit_admin_btn")
                ) {
                    Text("Exit NOC")
                }
            }
        }

        item {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                NocMetricCard("Bookings", requests.size.toString(), OneClickOrange, Modifier.weight(1f))
                NocMetricCard("Customers", customersCount.toString(), OneClickDeepNavy, Modifier.weight(1f))
                NocMetricCard("Tickets", tickets.size.toString(), OneClickGreen, Modifier.weight(1f))
            }
        }

        // Section Filter Tabs
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                listOf("Bookings", "Plans", "Alerts/Push", "Tickets").forEachIndexed { idx, label ->
                    FilterChip(
                        selected = selectedSection == idx,
                        onClick = { selectedSection = idx },
                        label = { Text(label, fontSize = 11.sp, fontWeight = FontWeight.Bold) },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = OneClickDeepNavy,
                            selectedLabelColor = Color.White
                        ),
                        modifier = Modifier
                            .weight(1f)
                            .testTag("noc_section_tab_$idx")
                    )
                }
            }
        }

        when (selectedSection) {
            0 -> {
                item {
                    Text(
                        text = "Firestore Bookings & Renewals (${requests.size})",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold,
                        color = OneClickDeepNavy
                    )
                }
                if (requests.isEmpty()) {
                    item {
                        Card(
                            shape = RoundedCornerShape(16.dp),
                            colors = CardDefaults.cardColors(containerColor = OneClickWhite),
                            border = BorderStroke(1.dp, OneClickBorderLight),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(
                                text = "No bookings in Firestore 'bookings' yet.",
                                style = MaterialTheme.typography.bodySmall,
                                color = OneClickTextMuted,
                                modifier = Modifier.padding(16.dp)
                            )
                        }
                    }
                } else {
                    items(requests, key = { it.id }) { req ->
                        Card(
                            shape = RoundedCornerShape(16.dp),
                            colors = CardDefaults.cardColors(containerColor = OneClickWhite),
                            border = BorderStroke(1.dp, OneClickBorderLight),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        text = "${req.fullName} (${req.bookingType})",
                                        fontWeight = FontWeight.Bold,
                                        color = OneClickDeepNavy,
                                        modifier = Modifier.weight(1f)
                                    )
                                    Surface(
                                        color = if (req.parsedStatus == ConnectionStatus.APPROVED) Color(0xFFDCFCE7) else Color(0xFFFFEDE5),
                                        shape = RoundedCornerShape(50)
                                    ) {
                                        Text(
                                            text = req.parsedStatus.label,
                                            style = MaterialTheme.typography.labelSmall,
                                            fontWeight = FontWeight.Bold,
                                            color = if (req.parsedStatus == ConnectionStatus.APPROVED) OneClickGreen else OneClickOrange,
                                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                                        )
                                    }
                                }
                                Text("Plan: ${req.selectedPlanName}", style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.SemiBold, color = OneClickTextPrimary)
                                Text("Mobile: ${req.mobileNumber} • Email: ${req.email.ifBlank { "N/A" }}", style = MaterialTheme.typography.bodySmall, color = OneClickTextMuted)
                                Text("Address: ${req.fullAddress} (PIN: ${req.pinCode})", style = MaterialTheme.typography.bodySmall, color = OneClickTextMuted)
                                Text(
                                    text = "Amount: ₹${req.amount.toInt()} • UPI: ${req.upiId} • UTR: ${req.bookingUtr.ifBlank { "Awaiting UTR" }}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = OneClickOrange,
                                    fontWeight = FontWeight.Bold
                                )

                                // GPS Coordinates & Clickable Google Maps Link
                                if (req.mapsUrl.isNotBlank() || req.gpsLocation.isNotBlank()) {
                                    Surface(
                                        color = Color(0xFFECFDF5),
                                        shape = RoundedCornerShape(10.dp),
                                        border = BorderStroke(1.dp, OneClickGreen.copy(alpha = 0.35f)),
                                        modifier = Modifier.fillMaxWidth()
                                    ) {
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .padding(horizontal = 10.dp, vertical = 6.dp),
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.SpaceBetween
                                        ) {
                                            Row(
                                                verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                                                modifier = Modifier.weight(1f)
                                            ) {
                                                Icon(
                                                    imageVector = Icons.Filled.LocationOn,
                                                    contentDescription = "Customer GPS Location",
                                                    tint = OneClickGreen,
                                                    modifier = Modifier.size(16.dp)
                                                )
                                                Column {
                                                    Text(
                                                        text = "GPS Location",
                                                        style = MaterialTheme.typography.labelSmall,
                                                        fontWeight = FontWeight.Bold,
                                                        color = OneClickGreen
                                                    )
                                                    if (req.gpsLocation.isNotBlank()) {
                                                        Text(
                                                            text = req.gpsLocation,
                                                            style = MaterialTheme.typography.labelSmall,
                                                            color = OneClickTextMuted
                                                        )
                                                    }
                                                }
                                            }
                                            if (req.mapsUrl.isNotBlank()) {
                                                OutlinedButton(
                                                    onClick = {
                                                        launchExternalUrl(context, req.mapsUrl) {}
                                                    },
                                                    shape = RoundedCornerShape(8.dp),
                                                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                                                    modifier = Modifier.height(34.dp)
                                                ) {
                                                    Icon(
                                                        imageVector = Icons.AutoMirrored.Filled.OpenInNew,
                                                        contentDescription = null,
                                                        modifier = Modifier.size(13.dp)
                                                    )
                                                    Spacer(Modifier.width(4.dp))
                                                    Text("Open Maps", fontSize = 11.sp, fontWeight = FontWeight.Bold)
                                                }
                                            }
                                        }
                                    }
                                }

                                // Previewable KYC Document Photos
                                val kycEntries = remember(req.kycDocs) { req.kycDocs.toOrderedEntries() }
                                if (kycEntries.isNotEmpty()) {
                                    Column(
                                        verticalArrangement = Arrangement.spacedBy(6.dp),
                                        modifier = Modifier.padding(top = 4.dp)
                                    ) {
                                        Row(
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                                        ) {
                                            Icon(
                                                imageVector = Icons.Filled.Badge,
                                                contentDescription = null,
                                                tint = OneClickDeepNavy,
                                                modifier = Modifier.size(15.dp)
                                            )
                                            Text(
                                                text = "KYC Documents (${kycEntries.size}) • Tap to Preview",
                                                style = MaterialTheme.typography.labelMedium,
                                                fontWeight = FontWeight.Bold,
                                                color = OneClickDeepNavy
                                            )
                                        }
                                        LazyRow(
                                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                                            modifier = Modifier.fillMaxWidth()
                                        ) {
                                            items(kycEntries, key = { "${req.id}_${it.first}" }) { (docLabel, base64) ->
                                                val thumb = remember(base64) {
                                                    OneClickDeviceUtils.decodeBase64ToImageBitmap(base64)
                                                }
                                                Surface(
                                                    color = Color(0xFFF8FAFC),
                                                    shape = RoundedCornerShape(10.dp),
                                                    border = BorderStroke(1.dp, OneClickBorderLight),
                                                    modifier = Modifier
                                                        .width(108.dp)
                                                        .clickable {
                                                            previewKycDoc = Triple(req.fullName, docLabel, base64)
                                                        }
                                                ) {
                                                    Column(
                                                        modifier = Modifier.padding(6.dp),
                                                        horizontalAlignment = Alignment.CenterHorizontally,
                                                        verticalArrangement = Arrangement.spacedBy(4.dp)
                                                    ) {
                                                        if (thumb != null) {
                                                            Image(
                                                                bitmap = thumb,
                                                                contentDescription = "$docLabel photo",
                                                                contentScale = ContentScale.Crop,
                                                                modifier = Modifier
                                                                    .fillMaxWidth()
                                                                    .height(64.dp)
                                                                    .clip(RoundedCornerShape(7.dp))
                                                                    .border(1.dp, OneClickBorderLight, RoundedCornerShape(7.dp))
                                                            )
                                                        }
                                                        Text(
                                                            text = docLabel,
                                                            style = MaterialTheme.typography.labelSmall,
                                                            fontWeight = FontWeight.Bold,
                                                            color = OneClickDeepNavy,
                                                            maxLines = 1
                                                        )
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }

                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    Button(
                                        onClick = { onUpdateConnectionStatus(req.id, ConnectionStatus.APPROVED) },
                                        shape = RoundedCornerShape(10.dp),
                                        colors = ButtonDefaults.buttonColors(containerColor = OneClickGreen)
                                    ) {
                                        Text("Approve", fontWeight = FontWeight.Bold)
                                    }
                                    OutlinedButton(
                                        onClick = { onUpdateConnectionStatus(req.id, ConnectionStatus.PENDING) },
                                        shape = RoundedCornerShape(10.dp)
                                    ) {
                                        Text("Pending")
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

                if (payments.isNotEmpty()) {
                    item {
                        Text(
                            text = "Local UPI UTR Log (${payments.size})",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                            color = OneClickDeepNavy
                        )
                    }
                    items(payments, key = { it.id }) { pay ->
                        Card(
                            shape = RoundedCornerShape(16.dp),
                            colors = CardDefaults.cardColors(containerColor = OneClickWhite),
                            border = BorderStroke(1.dp, OneClickBorderLight),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                    Text("${pay.customerName} • ${pay.planName}", fontWeight = FontWeight.Bold, color = OneClickDeepNavy, modifier = Modifier.weight(1f))
                                    Text(pay.parsedStatus.label, style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold, color = if (pay.parsedStatus == PaymentStatus.VERIFIED) OneClickGreen else OneClickOrange)
                                }
                                Text("Mobile: ${pay.mobileNumber} • UTR: ${pay.utrNumber} • ₹${pay.amount.toInt()}", style = MaterialTheme.typography.bodySmall, color = OneClickOrange, fontWeight = FontWeight.Bold)
                                Button(
                                    onClick = { onUpdatePaymentStatus(pay.id, PaymentStatus.VERIFIED) },
                                    shape = RoundedCornerShape(10.dp),
                                    colors = ButtonDefaults.buttonColors(containerColor = OneClickGreen)
                                ) {
                                    Text("Verify UTR")
                                }
                            }
                        }
                    }
                }
            }

            1 -> {
                item {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Icon(Icons.Filled.Tune, contentDescription = null, tint = OneClickOrange)
                            Text(
                                text = "Edit Fiber Plan Rates (Firestore 'plans')",
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.Bold,
                                color = OneClickDeepNavy
                            )
                        }
                        OutlinedButton(
                            onClick = onSeedDefaultPlans,
                            shape = RoundedCornerShape(10.dp),
                            border = BorderStroke(1.dp, OneClickDeepNavy),
                            modifier = Modifier
                                .fillMaxWidth()
                                .testTag("noc_seed_plans_btn")
                        ) {
                            Text(
                                text = "Seed Built-In 50–500 Mbps Catalog to Firestore",
                                color = OneClickDeepNavy,
                                fontWeight = FontWeight.Bold
                            )
                        }
                    }
                }
                items(fiberPackages, key = { it.id }) { pkg ->
                    NocPlanRateEditorCard(
                        pkg = pkg,
                        onSave = { m1, m6, m12, m24 ->
                            onUpdatePlanRates(pkg.speedMbps, m1, m6, m12, m24)
                        }
                    )
                }
            }

            2 -> {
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
                                Text("Publish Live Ticker Notice & FCM Push", fontWeight = FontWeight.Bold, color = OneClickDeepNavy)
                            }
                            Text(
                                text = "Syncs to Firestore 'notices' (EN / हिं / मरा) and sends instant FCM push to topic 'all_customers'.",
                                style = MaterialTheme.typography.bodySmall,
                                color = OneClickTextMuted
                            )

                            OutlinedTextField(
                                value = category,
                                onValueChange = { category = it },
                                label = { Text("Category (Notice / Offer / Maintenance)") },
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth()
                            )
                            OutlinedTextField(
                                value = titleEn,
                                onValueChange = { titleEn = it },
                                label = { Text("English Alert Title *") },
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth()
                            )
                            OutlinedTextField(
                                value = bodyEn,
                                onValueChange = { bodyEn = it },
                                label = { Text("English Alert Message *") },
                                minLines = 2,
                                modifier = Modifier.fillMaxWidth()
                            )
                            OutlinedTextField(
                                value = titleHi,
                                onValueChange = { titleHi = it },
                                label = { Text("Hindi Title (हिन्दी - Optional)") },
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth()
                            )
                            OutlinedTextField(
                                value = bodyHi,
                                onValueChange = { bodyHi = it },
                                label = { Text("Hindi Message (हिन्दी - Optional)") },
                                minLines = 2,
                                modifier = Modifier.fillMaxWidth()
                            )
                            OutlinedTextField(
                                value = titleMr,
                                onValueChange = { titleMr = it },
                                label = { Text("Marathi Title (मराठी - Optional)") },
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth()
                            )
                            OutlinedTextField(
                                value = bodyMr,
                                onValueChange = { bodyMr = it },
                                label = { Text("Marathi Message (मराठी - Optional)") },
                                minLines = 2,
                                modifier = Modifier.fillMaxWidth()
                            )

                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Checkbox(checked = sendFcmPush, onCheckedChange = { sendFcmPush = it })
                                Text(
                                    text = "Also trigger instant FCM Push to 'all_customers' via /api/send-push",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = OneClickDeepNavy
                                )
                            }

                            Button(
                                onClick = {
                                    if (titleEn.isNotBlank() && bodyEn.isNotBlank()) {
                                        onPublishNoticeAndPush(
                                            titleEn, bodyEn, titleHi, bodyHi, titleMr, bodyMr, category, sendFcmPush
                                        )
                                        titleEn = ""
                                        bodyEn = ""
                                        titleHi = ""
                                        bodyHi = ""
                                        titleMr = ""
                                        bodyMr = ""
                                    }
                                },
                                shape = RoundedCornerShape(12.dp),
                                colors = ButtonDefaults.buttonColors(containerColor = OneClickOrange),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(48.dp)
                                    .testTag("noc_publish_push_btn")
                            ) {
                                Icon(Icons.Filled.NotificationsActive, contentDescription = null, modifier = Modifier.size(18.dp))
                                Spacer(Modifier.width(8.dp))
                                Text("Publish Notice & Send Push", fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                }

                item {
                    var editPhone by remember(siteSettings) { mutableStateOf(siteSettings.supportPhone) }
                    var editWhatsapp by remember(siteSettings) { mutableStateOf(siteSettings.whatsappNumber) }
                    var editUpi by remember(siteSettings) { mutableStateOf(siteSettings.upiId) }
                    var editFee by remember(siteSettings) { mutableStateOf(siteSettings.bookingFee.toInt().toString()) }

                    Card(
                        shape = RoundedCornerShape(18.dp),
                        colors = CardDefaults.cardColors(containerColor = OneClickWhite),
                        border = BorderStroke(1.dp, OneClickBorderLight),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            Text(
                                text = "Live Website & App Settings (Firestore 'settings')",
                                fontWeight = FontWeight.Bold,
                                color = OneClickDeepNavy
                            )
                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                OutlinedTextField(
                                    value = editPhone,
                                    onValueChange = { editPhone = it.filter(Char::isDigit).take(10) },
                                    label = { Text("Support Phone") },
                                    singleLine = true,
                                    modifier = Modifier.weight(1f)
                                )
                                OutlinedTextField(
                                    value = editWhatsapp,
                                    onValueChange = { editWhatsapp = it.filter(Char::isDigit).take(10) },
                                    label = { Text("WhatsApp") },
                                    singleLine = true,
                                    modifier = Modifier.weight(1f)
                                )
                            }
                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                OutlinedTextField(
                                    value = editUpi,
                                    onValueChange = { editUpi = it.trim() },
                                    label = { Text("Official UPI ID") },
                                    singleLine = true,
                                    modifier = Modifier.weight(1.4f)
                                )
                                OutlinedTextField(
                                    value = editFee,
                                    onValueChange = { editFee = it.filter(Char::isDigit).take(5) },
                                    label = { Text("Booking ₹") },
                                    singleLine = true,
                                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                                    modifier = Modifier.weight(0.8f)
                                )
                            }
                            Button(
                                onClick = {
                                    onSaveSiteSettings(
                                        editPhone,
                                        editWhatsapp,
                                        editUpi,
                                        editFee.toDoubleOrNull() ?: siteSettings.bookingFee
                                    )
                                },
                                shape = RoundedCornerShape(10.dp),
                                colors = ButtonDefaults.buttonColors(containerColor = OneClickDeepNavy),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .testTag("noc_save_settings_btn")
                            ) {
                                Icon(Icons.Filled.Save, contentDescription = null, modifier = Modifier.size(16.dp))
                                Spacer(Modifier.width(6.dp))
                                Text("Sync Settings to Firestore & Website", fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                }
            }

            else -> {
                item {
                    Text(
                        text = "Customer Support Tickets (${tickets.size})",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold,
                        color = OneClickDeepNavy
                    )
                }
                if (tickets.isEmpty()) {
                    item {
                        Text("No open support tickets.", style = MaterialTheme.typography.bodySmall, color = OneClickTextMuted)
                    }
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
                                    Text("${tkt.customerName} (${tkt.mobileNumber}) • ${tkt.issueType}", fontWeight = FontWeight.Bold, color = OneClickDeepNavy, modifier = Modifier.weight(1f))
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
            }
        }

        item { Spacer(modifier = Modifier.height(48.dp)) }
    }

    previewKycDoc?.let { (customerName, docLabel, base64Data) ->
        val fullBitmap = remember(base64Data) {
            OneClickDeviceUtils.decodeBase64ToImageBitmap(base64Data)
        }
        AlertDialog(
            onDismissRequest = { previewKycDoc = null },
            containerColor = OneClickWhite,
            title = {
                Column {
                    Text(docLabel, fontWeight = FontWeight.ExtraBold, color = OneClickDeepNavy)
                    Text(
                        text = "Applicant: $customerName",
                        style = MaterialTheme.typography.labelMedium,
                        color = OneClickTextMuted
                    )
                }
            },
            text = {
                if (fullBitmap != null) {
                    Image(
                        bitmap = fullBitmap,
                        contentDescription = "$docLabel full preview",
                        contentScale = ContentScale.Fit,
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(min = 180.dp, max = 380.dp)
                            .clip(RoundedCornerShape(12.dp))
                            .border(1.dp, OneClickBorderLight, RoundedCornerShape(12.dp))
                    )
                } else {
                    Text("Unable to decode KYC image.", color = OneClickRed)
                }
            },
            confirmButton = {
                Button(
                    onClick = { previewKycDoc = null },
                    shape = RoundedCornerShape(10.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = OneClickDeepNavy)
                ) {
                    Text("Close")
                }
            }
        )
    }
}

@Composable
private fun NocPlanRateEditorCard(
    pkg: FiberPlanPackage,
    onSave: (m1: Int, m6: Int, m12: Int, m24: Int) -> Unit
) {
    val accent = Color(pkg.accentHex)
    var p1 by remember(pkg) { mutableStateOf((pkg.rates.firstOrNull { it.days == 30 }?.totalPrice ?: 500).toString()) }
    var p6 by remember(pkg) { mutableStateOf((pkg.rates.firstOrNull { it.days == 180 }?.totalPrice ?: 2200).toString()) }
    var p12 by remember(pkg) { mutableStateOf((pkg.rates.firstOrNull { it.days == 365 }?.totalPrice ?: 4100).toString()) }
    var p24 by remember(pkg) { mutableStateOf((pkg.rates.firstOrNull { it.days == 730 }?.totalPrice ?: 7600).toString()) }

    Card(
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = OneClickWhite),
        border = BorderStroke(1.5.dp, accent.copy(alpha = 0.45f)),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "${pkg.speedMbps} Mbps • ${pkg.tagline}",
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.ExtraBold,
                    color = accent
                )
                Text("Doc: ${pkg.id}", style = MaterialTheme.typography.labelSmall, color = OneClickTextMuted)
            }

            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(
                    value = p1,
                    onValueChange = { p1 = it.filter(Char::isDigit).take(6) },
                    label = { Text("1M (30d) ₹") },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    modifier = Modifier.weight(1f)
                )
                OutlinedTextField(
                    value = p6,
                    onValueChange = { p6 = it.filter(Char::isDigit).take(6) },
                    label = { Text("6M (180d) ₹") },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    modifier = Modifier.weight(1f)
                )
            }

            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(
                    value = p12,
                    onValueChange = { p12 = it.filter(Char::isDigit).take(6) },
                    label = { Text("12M (365d) ₹") },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    modifier = Modifier.weight(1f)
                )
                OutlinedTextField(
                    value = p24,
                    onValueChange = { p24 = it.filter(Char::isDigit).take(6) },
                    label = { Text("24M (730d) ₹") },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    modifier = Modifier.weight(1f)
                )
            }

            Button(
                onClick = {
                    val m1 = p1.toIntOrNull() ?: return@Button
                    val m6 = p6.toIntOrNull() ?: return@Button
                    val m12 = p12.toIntOrNull() ?: return@Button
                    val m24 = p24.toIntOrNull() ?: return@Button
                    onSave(m1, m6, m12, m24)
                },
                shape = RoundedCornerShape(10.dp),
                colors = ButtonDefaults.buttonColors(containerColor = accent),
                modifier = Modifier.fillMaxWidth()
            ) {
                Icon(Icons.Filled.Save, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(6.dp))
                Text("Save ${pkg.speedMbps} Mbps Rates to Firestore", fontWeight = FontWeight.Bold)
            }
        }
    }
}

@Composable
private fun NocMetricCard(label: String, value: String, accent: Color, modifier: Modifier = Modifier) {
    Card(
        shape = RoundedCornerShape(14.dp),
        colors = CardDefaults.cardColors(containerColor = OneClickWhite),
        border = BorderStroke(1.dp, OneClickBorderLight),
        modifier = modifier
    ) {
        Column(modifier = Modifier.padding(12.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Text(
                text = value,
                style = MaterialTheme.typography.headlineSmall.copy(fontFamily = MonoFontFamily),
                fontWeight = FontWeight.ExtraBold,
                color = accent
            )
            Text(label, style = MaterialTheme.typography.labelSmall, color = OneClickTextMuted)
        }
    }
}

@Composable
fun NocOperatorLoginDialog(
    onDismiss: () -> Unit,
    onLogin: (String, String) -> Unit
) {
    var usernameInput by remember { mutableStateOf("") }
    var passInput by remember { mutableStateOf("") }
    var err by remember { mutableStateOf<String?>(null) }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = OneClickWhite,
        title = { Text("NOC Command Center Login", color = OneClickDeepNavy, fontWeight = FontWeight.Bold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                Text(
                    text = "Operator Admin Portal for OneClick Internet ('oneclick-internet' Firestore & FCM Push).",
                    style = MaterialTheme.typography.bodySmall,
                    color = OneClickTextMuted
                )
                OutlinedTextField(
                    value = usernameInput,
                    onValueChange = { usernameInput = it },
                    label = { Text("NOC Username") },
                    placeholder = { Text("oneclicknet") },
                    singleLine = true,
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("noc_username_input")
                )
                OutlinedTextField(
                    value = passInput,
                    onValueChange = { passInput = it },
                    label = { Text("NOC Password") },
                    singleLine = true,
                    visualTransformation = PasswordVisualTransformation(),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("noc_password_input")
                )
                if (err != null) {
                    Text(err.orEmpty(), color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
                }
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    if (usernameInput.isBlank() || passInput.isBlank()) {
                        err = "Enter NOC username and password."
                    } else {
                        err = null
                        onLogin(usernameInput, passInput)
                    }
                },
                shape = RoundedCornerShape(10.dp),
                colors = ButtonDefaults.buttonColors(containerColor = OneClickOrange),
                modifier = Modifier.testTag("noc_login_submit_btn")
            ) {
                Text("Login to NOC", fontWeight = FontWeight.Bold)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel") }
        }
    )
}
