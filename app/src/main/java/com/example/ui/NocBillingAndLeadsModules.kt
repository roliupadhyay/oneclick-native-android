package com.example.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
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
import androidx.compose.material.icons.outlined.Badge
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.ContentCopy
import androidx.compose.material.icons.outlined.Engineering
import androidx.compose.material.icons.outlined.LocationOn
import androidx.compose.material.icons.outlined.PictureAsPdf
import androidx.compose.material.icons.outlined.ReceiptLong
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.ConnectionStatus
import com.example.data.CustomerAccountRecord
import com.example.data.FiberPlanPackage
import com.example.data.NewConnectionRequest
import com.example.data.NocDateUtils
import com.example.data.NocPaymentRecord
import com.example.data.OneClickCatalog
import com.example.ui.theme.MonoFontFamily
import com.example.util.OneClickDeviceUtils

@Composable
fun NocPaymentsModule(
    payments: List<NocPaymentRecord>,
    verificationQueueOnly: Boolean,
    onUpdatePaymentStatus: (NocPaymentRecord, String) -> Unit,
    onShowMessage: (String) -> Unit
) {
    val context = LocalContext.current
    var search by remember { mutableStateOf("") }
    var statusFilter by remember(verificationQueueOnly) {
        mutableStateOf(if (verificationQueueOnly) "Pending" else "All")
    }

    val filtered = remember(payments, search, statusFilter) {
        val q = search.trim().lowercase()
        payments.filter { p ->
            val matchText = q.isBlank() ||
                p.customerName.lowercase().contains(q) ||
                p.mobile.contains(q) ||
                p.utr.lowercase().contains(q) ||
                p.planName.lowercase().contains(q)
            val matchStatus = when (statusFilter) {
                "Pending" -> p.isPending
                "Verified" -> p.isVerified
                "Rejected" -> p.isRejected
                else -> true
            }
            matchText && matchStatus
        }
    }

    LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            NocSectionBanner(
                eyebrow = if (verificationQueueOnly) "UTR VERIFICATION QUEUE" else "PAYMENT LEDGER",
                title = if (verificationQueueOnly) "Payment Verification (${payments.count { it.isPending }} Pending)" else "Live Payment History (${payments.size})",
                subtitle = "Two-way synced with Firestore 'payments' & UPI UTR submissions."
            )
        }

        item {
            NocDarkTextField(
                value = search,
                onValueChange = { search = it },
                label = "",
                placeholder = "Search by customer name, mobile, or 12-digit UTR..."
            )
        }

        item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf("All", "Pending", "Verified", "Rejected").forEach { st ->
                    FilterChip(
                        selected = statusFilter == st,
                        onClick = { statusFilter = st },
                        label = { Text(st, fontSize = 11.5.sp, fontWeight = FontWeight.Bold) },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = NocOrange,
                            selectedLabelColor = Color.White,
                            containerColor = NocCardBg,
                            labelColor = NocTextMuted
                        ),
                        border = FilterChipDefaults.filterChipBorder(
                            enabled = true,
                            selected = statusFilter == st,
                            borderColor = NocCardBorder
                        )
                    )
                }
            }
        }

        if (filtered.isEmpty()) {
            item {
                NocDarkCard {
                    Text(
                        text = if (statusFilter == "Pending") {
                            "All submitted Paytm / UPI UTR references are verified. No pending items."
                        } else {
                            "No payment transactions found matching this filter."
                        },
                        color = NocTextMuted,
                        fontSize = 13.sp
                    )
                }
            }
        } else {
            items(filtered, key = { it.id }) { pay ->
                val accent = when {
                    pay.isVerified -> NocGreen
                    pay.isRejected -> NocRed
                    else -> NocAmber
                }
                NocDarkCard(borderColor = if (pay.isPending) NocAmber.copy(alpha = 0.45f) else NocCardBorder) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(pay.customerName, color = NocTextWhite, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                            Text("${pay.planName} • ${pay.method}", color = NocTextMuted, fontSize = 12.sp)
                        }
                        NocStatusChip(pay.status, accent)
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = OneClickCatalog.formatInr(pay.amount.toInt()),
                            color = NocOrangeBright,
                            fontFamily = MonoFontFamily,
                            fontSize = 18.sp,
                            fontWeight = FontWeight.ExtraBold
                        )
                        Text(
                            text = "UTR: ${pay.utr.ifBlank { "N/A" }}",
                            color = NocCyan,
                            fontFamily = MonoFontFamily,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold
                        )
                    }

                    Text(
                        text = "Mobile: ${pay.mobile.ifBlank { "N/A" }} • ${pay.source} • ${NocDateUtils.formatTimestamp(pay.createdAtMillis)}",
                        color = NocTextDim,
                        fontSize = 11.sp
                    )

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        if (!pay.isVerified) {
                            Button(
                                onClick = { onUpdatePaymentStatus(pay, "Verified") },
                                colors = ButtonDefaults.buttonColors(containerColor = NocGreen),
                                shape = RoundedCornerShape(10.dp),
                                modifier = Modifier
                                    .weight(1f)
                                    .heightIn(min = 48.dp)
                            ) {
                                Text("Verify UTR", fontWeight = FontWeight.Bold, fontSize = 12.sp)
                            }
                        }
                        if (!pay.isRejected) {
                            OutlinedButton(
                                onClick = { onUpdatePaymentStatus(pay, "Rejected") },
                                border = BorderStroke(1.dp, NocRed.copy(alpha = 0.6f)),
                                shape = RoundedCornerShape(10.dp),
                                modifier = Modifier
                                    .weight(1f)
                                    .heightIn(min = 48.dp)
                            ) {
                                Text("Reject", color = NocRed, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                            }
                        }
                        OutlinedButton(
                            onClick = {
                                generateAndShareInvoicePdf(
                                    context = context,
                                    invoiceNumber = "OC-${pay.id.takeLast(6).uppercase()}",
                                    customerName = pay.customerName,
                                    planName = pay.planName,
                                    amount = pay.amount,
                                    statusLabel = pay.status,
                                    utrOrPeriod = "UTR / Ref: ${pay.utr.ifBlank { pay.method }}",
                                    onError = onShowMessage
                                )
                            },
                            border = BorderStroke(1.dp, NocCyan.copy(alpha = 0.5f)),
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier.heightIn(min = 48.dp)
                        ) {
                            Icon(Icons.Outlined.PictureAsPdf, contentDescription = "Share Receipt PDF", tint = NocCyan, modifier = Modifier.size(16.dp))
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun NocBookingsLeadsModule(
    bookings: List<NewConnectionRequest>,
    mode: NocSection,
    onUpdateBookingStatus: (String, ConnectionStatus) -> Unit,
    onAssignTechAndApprove: (NewConnectionRequest, String) -> Unit,
    onShowMessage: (String) -> Unit
) {
    val context = LocalContext.current
    val clipboard = LocalClipboardManager.current
    var search by remember { mutableStateOf("") }
    var previewKycDoc by remember { mutableStateOf<Triple<String, String, String>?>(null) }
    var assignTarget by remember { mutableStateOf<NewConnectionRequest?>(null) }
    var techNameInput by remember { mutableStateOf("") }

    val filtered = remember(bookings, mode, search) {
        val base = when (mode) {
            NocSection.NEW_CONNECTION_LEADS -> bookings.filter {
                !it.bookingType.contains("Renew", ignoreCase = true)
            }
            NocSection.RENEWAL_REQUESTS -> bookings.filter {
                it.bookingType.contains("Renew", ignoreCase = true) ||
                    it.trackingId.startsWith("RENEW/", ignoreCase = true)
            }
            else -> bookings
        }
        val q = search.trim().lowercase()
        if (q.isBlank()) base else base.filter { b ->
            b.fullName.lowercase().contains(q) ||
                b.mobileNumber.contains(q) ||
                b.trackingId.lowercase().contains(q) ||
                b.selectedPlanName.lowercase().contains(q) ||
                b.pinCode.contains(q)
        }
    }

    LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            NocSectionBanner(
                eyebrow = "LIVE FIRESTORE 'BOOKINGS'",
                title = "${mode.title} (${filtered.size})",
                subtitle = "Inspect Tracking IDs, open customer GPS Maps pins, verify Front/Back KYC photos & approve."
            )
        }

        item {
            NocDarkTextField(
                value = search,
                onValueChange = { search = it },
                label = "",
                placeholder = "Search Tracking ID (NEWBOOK300/...), name, mobile, or PIN..."
            )
        }

        if (filtered.isEmpty()) {
            item {
                NocDarkCard {
                    Text(
                        text = "No matching records in Firestore 'bookings' right now.",
                        color = NocTextMuted,
                        fontSize = 13.sp
                    )
                }
            }
        } else {
            items(filtered, key = { it.id }) { req ->
                val accent = when (req.parsedStatus) {
                    ConnectionStatus.APPROVED -> NocGreen
                    ConnectionStatus.REJECTED -> NocRed
                    ConnectionStatus.PENDING -> NocAmber
                }

                NocDarkCard(borderColor = if (req.parsedStatus == ConnectionStatus.PENDING) NocOrange.copy(alpha = 0.45f) else NocCardBorder) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "${req.fullName} (${req.bookingType})",
                                color = NocTextWhite,
                                fontWeight = FontWeight.ExtraBold,
                                fontSize = 15.sp
                            )
                            if (req.trackingId.isNotBlank()) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                    modifier = Modifier.clickable {
                                        clipboard.setText(AnnotatedString(req.trackingId))
                                        onShowMessage("Copied ${req.trackingId}")
                                    }
                                ) {
                                    Text(
                                        text = req.trackingId,
                                        color = NocOrangeBright,
                                        fontFamily = MonoFontFamily,
                                        fontSize = 12.sp,
                                        fontWeight = FontWeight.Bold
                                    )
                                    Icon(
                                        imageVector = Icons.Outlined.ContentCopy,
                                        contentDescription = "Copy Tracking ID",
                                        tint = NocCyan,
                                        modifier = Modifier.size(13.dp)
                                    )
                                }
                            }
                        }
                        NocStatusChip(
                            label = if (req.status.contains("Activated", ignoreCase = true)) "Approved / Activated" else req.parsedStatus.label,
                            accentColor = accent
                        )
                    }

                    Text(
                        text = "Plan: ${req.selectedPlanName} • ${req.duration}",
                        color = NocTextWhite,
                        fontSize = 12.5.sp,
                        fontWeight = FontWeight.SemiBold
                    )
                    Text(
                        text = "Mobile: ${req.mobileNumber} • Email: ${req.email.ifBlank { "N/A" }}",
                        color = NocTextMuted,
                        fontSize = 11.5.sp
                    )
                    Text(
                        text = "Address: ${req.fullAddress} (PIN: ${req.pinCode})",
                        color = NocTextMuted,
                        fontSize = 11.5.sp
                    )
                    Text(
                        text = "Amount: ₹${req.amount.toInt()} • UPI: ${req.upiId} • UTR: ${req.bookingUtr.ifBlank { "Awaiting UTR" }}",
                        color = NocCyan,
                        fontFamily = MonoFontFamily,
                        fontSize = 11.5.sp,
                        fontWeight = FontWeight.Bold
                    )

                    // GPS Coordinates & Google Maps Launcher
                    if (req.mapsUrl.isNotBlank() || req.gpsLocation.isNotBlank()) {
                        Surface(
                            color = Color(0xFF0C2B27),
                            border = BorderStroke(1.dp, NocTeal.copy(alpha = 0.4f)),
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = 10.dp, vertical = 8.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                    modifier = Modifier.weight(1f)
                                ) {
                                    Icon(Icons.Outlined.LocationOn, contentDescription = null, tint = NocTeal, modifier = Modifier.size(16.dp))
                                    Column {
                                        Text("Customer GPS Location", color = NocTeal, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                                        if (req.gpsLocation.isNotBlank()) {
                                            Text(req.gpsLocation, color = NocTextMuted, fontSize = 10.5.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                        }
                                    }
                                }
                                if (req.mapsUrl.isNotBlank()) {
                                    OutlinedButton(
                                        onClick = { launchExternalUrl(context, req.mapsUrl, onShowMessage) },
                                        border = BorderStroke(1.dp, NocTeal),
                                        shape = RoundedCornerShape(8.dp),
                                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                                        modifier = Modifier.heightIn(min = 48.dp)
                                    ) {
                                        Icon(Icons.AutoMirrored.Filled.OpenInNew, contentDescription = null, tint = NocTeal, modifier = Modifier.size(14.dp))
                                        Spacer(Modifier.width(4.dp))
                                        Text("Open Maps", color = NocTeal, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                                    }
                                }
                            }
                        }
                    }

                    // KYC Front/Back Photo Gallery
                    val kycEntries = remember(req.kycDocs) { req.kycDocs.toOrderedEntries() }
                    if (kycEntries.isNotEmpty()) {
                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                                Icon(Icons.Outlined.Badge, contentDescription = null, tint = NocCyan, modifier = Modifier.size(15.dp))
                                Text("KYC Photos (${kycEntries.size}) • Tap to Zoom", color = NocCyan, fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
                            }
                            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                items(kycEntries, key = { "${req.id}_${it.first}" }) { (docLabel, base64) ->
                                    val thumb = remember(base64) { OneClickDeviceUtils.decodeBase64ToImageBitmap(base64) }
                                    Surface(
                                        color = NocFieldBg,
                                        shape = RoundedCornerShape(10.dp),
                                        border = BorderStroke(1.dp, NocCardBorder),
                                        modifier = Modifier
                                            .width(114.dp)
                                            .clickable { previewKycDoc = Triple(req.fullName, docLabel, base64) }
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
                                                        .height(66.dp)
                                                        .clip(RoundedCornerShape(7.dp))
                                                        .border(1.dp, NocCardBorder, RoundedCornerShape(7.dp))
                                                )
                                            }
                                            Text(docLabel, color = NocTextWhite, fontSize = 10.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                        }
                                    }
                                }
                            }
                        }
                    }

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(
                            onClick = {
                                assignTarget = req
                                techNameInput = ""
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = NocGreen),
                            shape = RoundedCornerShape(10.dp),
                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp),
                            modifier = Modifier
                                .weight(1f)
                                .heightIn(min = 48.dp)
                        ) {
                            Icon(Icons.Outlined.Engineering, contentDescription = null, modifier = Modifier.size(15.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("Approve / Activate", fontWeight = FontWeight.Bold, fontSize = 11.5.sp, maxLines = 1)
                        }
                        OutlinedButton(
                            onClick = { onUpdateBookingStatus(req.id, ConnectionStatus.PENDING) },
                            border = BorderStroke(1.dp, NocAmber.copy(alpha = 0.6f)),
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier.heightIn(min = 48.dp)
                        ) {
                            Text("Pending", color = NocAmber, fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
                        }
                        OutlinedButton(
                            onClick = { onUpdateBookingStatus(req.id, ConnectionStatus.REJECTED) },
                            border = BorderStroke(1.dp, NocRed.copy(alpha = 0.6f)),
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier.heightIn(min = 48.dp)
                        ) {
                            Text("Reject", color = NocRed, fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }
    }

    assignTarget?.let { target ->
        AlertDialog(
            onDismissRequest = { assignTarget = null },
            containerColor = NocCardBg,
            title = { Text("Approve / Activate Connection", color = NocTextWhite, fontWeight = FontWeight.ExtraBold) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(
                        text = "${target.fullName} (${target.trackingId.ifBlank { target.mobileNumber }})",
                        color = NocCyan,
                        fontSize = 12.5.sp
                    )
                    Text(
                        text = "Automatically creates/updates an active subscriber in Firestore 'customers' with calculated expiry date and marks this booking 'Approved / Activated'.",
                        color = NocTextMuted,
                        fontSize = 11.5.sp
                    )
                    NocDarkTextField(
                        value = techNameInput,
                        onValueChange = { techNameInput = it },
                        label = "Assign Field Technician (Optional)",
                        placeholder = "e.g. Roshan / Kalyan East Fiber Team"
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        onAssignTechAndApprove(target, techNameInput)
                        assignTarget = null
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = NocGreen)
                ) {
                    Text("Approve & Activate", fontWeight = FontWeight.Bold)
                }
            },
            dismissButton = {
                TextButton(onClick = { assignTarget = null }) { Text("Cancel", color = NocTextMuted) }
            }
        )
    }

    previewKycDoc?.let { (customerName, docLabel, base64) ->
        val fullBitmap = remember(base64) { OneClickDeviceUtils.decodeBase64ToImageBitmap(base64) }
        AlertDialog(
            onDismissRequest = { previewKycDoc = null },
            containerColor = NocCardBg,
            title = {
                Column {
                    Text(docLabel, color = NocTextWhite, fontWeight = FontWeight.ExtraBold)
                    Text("Customer: $customerName", color = NocCyan, fontSize = 12.sp)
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
                            .heightIn(min = 220.dp, max = 420.dp)
                            .clip(RoundedCornerShape(12.dp))
                    )
                } else {
                    Text("Unable to decode KYC photo preview.", color = NocRed)
                }
            },
            confirmButton = {
                Button(
                    onClick = { previewKycDoc = null },
                    colors = ButtonDefaults.buttonColors(containerColor = NocOrange)
                ) {
                    Text("Close", fontWeight = FontWeight.Bold)
                }
            }
        )
    }
}

@Composable
fun NocManualBillAndCollectionModule(
    customers: List<CustomerAccountRecord>,
    fiberPackages: List<FiberPlanPackage>,
    isCashUpiMode: Boolean,
    onRecordCollection: (
        customerId: String,
        customerName: String,
        mobile: String,
        planName: String,
        amount: Double,
        method: String,
        utr: String,
        notes: String
    ) -> Unit,
    onShowMessage: (String) -> Unit
) {
    val context = LocalContext.current
    var customerId by remember { mutableStateOf("") }
    var customerName by remember { mutableStateOf("") }
    var mobile by remember { mutableStateOf("") }
    var planName by remember { mutableStateOf("100 Mbps Fiber • 1 Month (30 Days)") }
    var amountText by remember { mutableStateOf("650") }
    var method by remember(isCashUpiMode) { mutableStateOf(if (isCashUpiMode) "Cash" else "UPI") }
    var utr by remember { mutableStateOf("") }
    var notes by remember { mutableStateOf("") }

    LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            NocSectionBanner(
                eyebrow = if (isCashUpiMode) "FIELD & COUNTER COLLECTION" else "MANUAL INVOICING",
                title = if (isCashUpiMode) "Cash & UPI Collection" else "Generate Manual Bill",
                subtitle = "Record verified payment directly to Firestore 'payments' & optionally share PDF Tax Invoice."
            )
        }

        if (customers.isNotEmpty()) {
            item {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("Quick-Fill Subscriber (Optional)", color = NocTextMuted, fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        items(customers.take(15), key = { it.id.ifBlank { it.customerId } }) { c ->
                            FilterChip(
                                selected = customerId == c.customerId && customerName == c.fullName,
                                onClick = {
                                    customerId = c.customerId
                                    customerName = c.fullName
                                    mobile = c.mobileNumber.filter(Char::isDigit).takeLast(10)
                                    planName = c.activePlan
                                    val pkg = fiberPackages.firstOrNull { it.speedMbps == c.speedMbps }
                                    pkg?.rates?.firstOrNull()?.totalPrice?.let { amountText = it.toString() }
                                },
                                label = { Text("${c.fullName} (${c.speedMbps}M)", fontSize = 11.sp) },
                                colors = FilterChipDefaults.filterChipColors(
                                    selectedContainerColor = NocOrange,
                                    selectedLabelColor = Color.White,
                                    containerColor = NocCardBg,
                                    labelColor = NocTextMuted
                                ),
                                border = FilterChipDefaults.filterChipBorder(
                                    enabled = true,
                                    selected = customerId == c.customerId && customerName == c.fullName,
                                    borderColor = NocCardBorder
                                )
                            )
                        }
                    }
                }
            }
        }

        item {
            NocDarkCard {
                NocDarkTextField(customerName, { customerName = it }, "Subscriber Name *", "Enter customer full name")
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    NocDarkTextField(
                        mobile,
                        { mobile = it.filter(Char::isDigit).take(10) },
                        "10-Digit Mobile *",
                        "9870XXXXXX",
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                        modifier = Modifier.weight(1f)
                    )
                    NocDarkTextField(
                        customerId,
                        { customerId = it },
                        "Customer ID",
                        "e.g. firstname_click",
                        modifier = Modifier.weight(1f)
                    )
                }
                NocDarkTextField(planName, { planName = it }, "Plan / Bill Description", "100 Mbps Fiber • 30 Days")
                NocDarkTextField(
                    amountText,
                    { amountText = it.filter(Char::isDigit) },
                    "Amount (₹) *",
                    "650",
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number)
                )

                Text("Payment Mode", color = NocTextMuted, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf("Cash", "UPI", "Paytm").forEach { m ->
                        FilterChip(
                            selected = method == m,
                            onClick = { method = m },
                            label = { Text(m, fontSize = 12.sp, fontWeight = FontWeight.Bold) },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = NocOrange,
                                selectedLabelColor = Color.White,
                                containerColor = NocFieldBg,
                                labelColor = NocTextMuted
                            )
                        )
                    }
                }

                NocDarkTextField(utr, { utr = it }, "UTR / Receipt Reference", "12-digit UTR or Cash Receipt #")
                NocDarkTextField(notes, { notes = it }, "Notes (Optional)", "Collected by operator / billing month")

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(
                        onClick = {
                            val amt = amountText.toDoubleOrNull() ?: 0.0
                            if (customerName.trim().length < 2 || amt <= 0.0) {
                                onShowMessage("Enter customer name and a valid amount.")
                            } else {
                                onRecordCollection(customerId, customerName, mobile, planName, amt, method, utr, notes)
                                utr = ""
                                notes = ""
                            }
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = NocOrange),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier
                            .weight(1f)
                            .height(48.dp)
                    ) {
                        Icon(Icons.Outlined.CheckCircle, contentDescription = null, modifier = Modifier.size(17.dp))
                        Spacer(Modifier.width(5.dp))
                        Text("Save to Firestore", fontWeight = FontWeight.Bold, fontSize = 12.5.sp)
                    }

                    OutlinedButton(
                        onClick = {
                            val amt = amountText.toDoubleOrNull() ?: 0.0
                            if (customerName.trim().length < 2 || amt <= 0.0) {
                                onShowMessage("Enter customer name and amount to generate PDF.")
                            } else {
                                generateAndShareInvoicePdf(
                                    context = context,
                                    invoiceNumber = "INV-${System.currentTimeMillis().toString().takeLast(6)}",
                                    customerName = customerName.trim(),
                                    planName = planName.trim(),
                                    amount = amt,
                                    statusLabel = "PAID ($method)",
                                    utrOrPeriod = utr.ifBlank { "$method Collection" },
                                    customerId = customerId.trim(),
                                    customerAddress = "Mobile: $mobile",
                                    onError = onShowMessage
                                )
                            }
                        },
                        border = BorderStroke(1.dp, NocCyan),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.height(48.dp)
                    ) {
                        Icon(Icons.Outlined.ReceiptLong, contentDescription = null, tint = NocCyan, modifier = Modifier.size(17.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("PDF", color = NocCyan, fontWeight = FontWeight.Bold, fontSize = 12.5.sp)
                    }
                }
            }
        }
    }
}
