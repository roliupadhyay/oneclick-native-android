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
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.ExposedDropdownMenuDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MenuAnchorType
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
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
import androidx.compose.ui.platform.testTag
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
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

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

data class ManualBillPlanPreset(
    val id: String,
    val displayLabel: String,
    val planName: String,
    val speedLabel: String,
    val validityLabel: String,
    val validityDays: Int,
    val amount: Double,
    val isCustom: Boolean = false
)

data class ManualBillSummary(
    val subtotal: Double,
    val discount: Double,
    val finalPayable: Double,
    val amountPaid: Double,
    val remainingBalance: Double
)

object ManualBillCalculator {
    fun buildPlanPresets(fiberPackages: List<FiberPlanPackage>): List<ManualBillPlanPreset> {
        val list = mutableListOf(
            ManualBillPlanPreset(
                id = "custom_extra",
                displayLabel = "Custom Extra Charge (Manual Amount & Category)",
                planName = "Router / ONT Hardware",
                speedLabel = "Custom Charge",
                validityLabel = "One-Time",
                validityDays = 0,
                amount = 0.0,
                isCustom = true
            ),
            ManualBillPlanPreset(
                id = "booking_300",
                displayLabel = "₹300 New Connection Booking Fee (Adjustable)",
                planName = "New Fiber Connection Booking @ ₹300",
                speedLabel = "FTTH Fiber Booking",
                validityLabel = "Installation Booking",
                validityDays = 30,
                amount = OneClickCatalog.BOOKING_FEE_AMOUNT
            )
        )
        fiberPackages.ifEmpty { OneClickCatalog.fiberPackages }.forEach { pkg ->
            pkg.rates.forEach { rate ->
                list.add(
                    ManualBillPlanPreset(
                        id = "${pkg.id}_${rate.days}",
                        displayLabel = "${pkg.title} • ${rate.cycleLabel} — ₹${rate.totalPrice}",
                        planName = "${pkg.title} (${rate.cycleLabel})",
                        speedLabel = "${pkg.speedMbps} Mbps",
                        validityLabel = rate.cycleLabel,
                        validityDays = rate.days,
                        amount = rate.totalPrice.toDouble()
                    )
                )
            }
        }
        OneClickCatalog.iptvPlans.forEach { iptv ->
            val days = if (iptv.billingCycle.contains("90")) 90 else 30
            list.add(
                ManualBillPlanPreset(
                    id = iptv.id,
                    displayLabel = "${iptv.name} — ₹${iptv.monthlyPrice.toInt()}",
                    planName = iptv.name,
                    speedLabel = "One IPTV + OTT",
                    validityLabel = iptv.billingCycle,
                    validityDays = days,
                    amount = iptv.monthlyPrice
                )
            )
        }
        return list
    }

    fun computeSummary(
        subtotalInput: Double,
        discountInput: Double,
        paymentStatus: String,
        partialPaidInput: Double
    ): ManualBillSummary {
        val subtotal = subtotalInput.coerceAtLeast(0.0)
        val discount = discountInput.coerceIn(0.0, subtotal)
        val finalPayable = (subtotal - discount).coerceAtLeast(0.0)
        val normalized = paymentStatus.trim().lowercase(Locale.ENGLISH)
        val paid = when (normalized) {
            "unpaid" -> 0.0
            "partial" -> partialPaidInput.coerceIn(0.0, finalPayable)
            else -> finalPayable
        }
        val balance = (finalPayable - paid).coerceAtLeast(0.0)
        return ManualBillSummary(
            subtotal = subtotal,
            discount = discount,
            finalPayable = finalPayable,
            amountPaid = paid,
            remainingBalance = balance
        )
    }

    fun nextInvoiceNumber(): String {
        val ym = SimpleDateFormat("yyyyMM", Locale.ENGLISH).format(Date())
        val suffix = (System.currentTimeMillis() % 9000 + 1000).toString()
        return "INV-OC-$ym-$suffix"
    }
}

@OptIn(ExperimentalMaterial3Api::class)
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
    val presets = remember(fiberPackages) { ManualBillCalculator.buildPlanPresets(fiberPackages) }

    var invoiceNumber by remember { mutableStateOf(ManualBillCalculator.nextInvoiceNumber()) }
    val todayLabel = remember { SimpleDateFormat("dd MMM yyyy", Locale.ENGLISH).format(Date()) }
    var activationDate by remember { mutableStateOf(todayLabel) }

    var customerId by remember { mutableStateOf("") }
    var customerName by remember { mutableStateOf("") }
    var mobile by remember { mutableStateOf("") }
    var customerAddress by remember { mutableStateOf("") }

    var selectedPreset by remember(presets) {
        mutableStateOf(presets.firstOrNull { it.id == "fiber_100_30" } ?: presets.first())
    }
    var planDropdownExpanded by remember { mutableStateOf(false) }

    var planName by remember { mutableStateOf(selectedPreset.planName) }
    var speedLabel by remember { mutableStateOf(selectedPreset.speedLabel) }
    var validityLabel by remember { mutableStateOf(selectedPreset.validityLabel) }
    var expiryDate by remember {
        mutableStateOf(
            if (selectedPreset.validityDays > 0) OneClickCatalog.calculateExpiryDate(selectedPreset.validityDays) else "One-Time Charge"
        )
    }
    var chargeDescription by remember { mutableStateOf("Broadband Subscription / Service Charge") }

    var subtotalText by remember { mutableStateOf(if (selectedPreset.amount > 0) selectedPreset.amount.toInt().toString() else "650") }
    var discountText by remember { mutableStateOf("0") }
    var paymentStatus by remember { mutableStateOf("Paid") }
    var partialPaidText by remember { mutableStateOf("0") }

    var method by remember(isCashUpiMode) { mutableStateOf(if (isCashUpiMode) "Cash" else "UPI") }
    var utr by remember { mutableStateOf("") }
    var notes by remember { mutableStateOf("") }

    val summary = remember(subtotalText, discountText, paymentStatus, partialPaidText) {
        ManualBillCalculator.computeSummary(
            subtotalInput = subtotalText.toDoubleOrNull() ?: 0.0,
            discountInput = discountText.toDoubleOrNull() ?: 0.0,
            paymentStatus = paymentStatus,
            partialPaidInput = partialPaidText.toDoubleOrNull() ?: 0.0
        )
    }

    LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            NocSectionBanner(
                eyebrow = if (isCashUpiMode) "FIELD & COUNTER COLLECTION" else "MANUAL INVOICING (ALL-INCLUSIVE • NO GST)",
                title = if (isCashUpiMode) "Cash & UPI Collection" else "Generate Extra Customer Bill",
                subtitle = "Create, manage and share official OneClick PDF receipts synced directly with Firestore 'payments'."
            )
        }

        if (customers.isNotEmpty()) {
            item {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(
                        text = "Quick-Fill Subscriber (Optional)",
                        color = NocTextMuted,
                        fontSize = 11.5.sp,
                        fontWeight = FontWeight.Bold
                    )
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        items(customers.take(15), key = { it.id.ifBlank { it.customerId } }) { c ->
                            FilterChip(
                                selected = customerId == c.customerId && customerName == c.fullName,
                                onClick = {
                                    customerId = c.customerId
                                    customerName = c.fullName
                                    mobile = c.mobileNumber.filter(Char::isDigit).takeLast(10)
                                    customerAddress = c.address
                                    planName = c.activePlan.ifBlank { "${c.speedMbps} Mbps Fiber" }
                                    speedLabel = "${c.speedMbps} Mbps"
                                    validityLabel = "1 Month (30 Days)"
                                    expiryDate = c.expiryDate.ifBlank { OneClickCatalog.calculateExpiryDate(30) }
                                    val pkg = fiberPackages.firstOrNull { it.speedMbps == c.speedMbps }
                                    val ratePrice = pkg?.rates?.firstOrNull()?.totalPrice
                                    if (ratePrice != null) {
                                        subtotalText = ratePrice.toString()
                                    }
                                    chargeDescription = planName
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
                                ),
                                modifier = Modifier.heightIn(min = 48.dp)
                            )
                        }
                    }
                }
            }
        }

        item {
            NocDarkCard {
                // 1. Invoice & Service Dates
                Text("1. Invoice & Service Dates", color = NocOrangeBright, fontSize = 12.5.sp, fontWeight = FontWeight.ExtraBold)
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.Bottom
                ) {
                    NocDarkTextField(
                        value = invoiceNumber,
                        onValueChange = { invoiceNumber = it },
                        label = "Invoice Number",
                        placeholder = "INV-OC-202612-0001",
                        modifier = Modifier.weight(1f)
                    )
                    OutlinedButton(
                        onClick = { invoiceNumber = ManualBillCalculator.nextInvoiceNumber() },
                        border = BorderStroke(1.dp, NocCyan.copy(alpha = 0.5f)),
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier
                            .heightIn(min = 48.dp)
                            .testTag("manual_bill_new_inv_btn")
                    ) {
                        Text("New", color = NocCyan, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                    }
                }
                NocDarkTextField(
                    value = activationDate,
                    onValueChange = { activationDate = it },
                    label = "Invoice / Activation Date",
                    placeholder = todayLabel
                )

                HorizontalDivider(color = NocCardBorder)

                // 2. Customer Information
                Text("2. Customer Information", color = NocOrangeBright, fontSize = 12.5.sp, fontWeight = FontWeight.ExtraBold)
                NocDarkTextField(
                    value = customerName,
                    onValueChange = { customerName = it },
                    label = "Customer Name *",
                    placeholder = "e.g. Abhishek Upadhyay"
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    NocDarkTextField(
                        value = mobile,
                        onValueChange = { mobile = it.filter(Char::isDigit).take(10) },
                        label = "10-Digit Mobile *",
                        placeholder = "9022XXXXXX",
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                        modifier = Modifier.weight(1f)
                    )
                    NocDarkTextField(
                        value = customerId,
                        onValueChange = { customerId = it },
                        label = "Customer ID (Optional)",
                        placeholder = "e.g. abhishek_click",
                        modifier = Modifier.weight(1f)
                    )
                }
                NocDarkTextField(
                    value = customerAddress,
                    onValueChange = { customerAddress = it },
                    label = "Full Address",
                    placeholder = "Flat / Wing, Building, Area, Kalyan East 421306"
                )

                HorizontalDivider(color = NocCardBorder)

                // 3. Broadband Plan & Expiry Calculation Dropdown
                Text("3. Broadband Plan & Expiry Calculation", color = NocOrangeBright, fontSize = 12.5.sp, fontWeight = FontWeight.ExtraBold)
                ExposedDropdownMenuBox(
                    expanded = planDropdownExpanded,
                    onExpandedChange = { planDropdownExpanded = !planDropdownExpanded }
                ) {
                    OutlinedTextField(
                        value = selectedPreset.displayLabel,
                        onValueChange = {},
                        readOnly = true,
                        label = { Text("Select Broadband / Charge Plan") },
                        trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = planDropdownExpanded) },
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = NocOrange,
                            unfocusedBorderColor = NocCardBorder,
                            focusedTextColor = NocTextWhite,
                            unfocusedTextColor = NocTextWhite,
                            focusedContainerColor = NocFieldBg,
                            unfocusedContainerColor = NocFieldBg,
                            focusedLabelColor = NocOrangeBright,
                            unfocusedLabelColor = NocTextMuted
                        ),
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .menuAnchor(MenuAnchorType.PrimaryNotEditable, enabled = true)
                            .testTag("manual_bill_plan_dropdown")
                    )
                    ExposedDropdownMenu(
                        expanded = planDropdownExpanded,
                        onDismissRequest = { planDropdownExpanded = false }
                    ) {
                        presets.forEach { preset ->
                            DropdownMenuItem(
                                text = {
                                    Text(
                                        text = preset.displayLabel,
                                        fontSize = 12.5.sp,
                                        fontWeight = if (preset.id == selectedPreset.id) FontWeight.Bold else FontWeight.Normal
                                    )
                                },
                                onClick = {
                                    selectedPreset = preset
                                    planName = preset.planName
                                    speedLabel = preset.speedLabel
                                    validityLabel = preset.validityLabel
                                    expiryDate = if (preset.validityDays > 0) {
                                        OneClickCatalog.calculateExpiryDate(preset.validityDays)
                                    } else {
                                        "One-Time Charge"
                                    }
                                    if (!preset.isCustom && preset.amount > 0) {
                                        subtotalText = preset.amount.toInt().toString()
                                    }
                                    chargeDescription = preset.planName
                                    planDropdownExpanded = false
                                }
                            )
                        }
                    }
                }

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    NocDarkTextField(
                        value = planName,
                        onValueChange = { planName = it },
                        label = "Plan Name",
                        placeholder = "100 Mbps Fiber",
                        modifier = Modifier.weight(1f)
                    )
                    NocDarkTextField(
                        value = speedLabel,
                        onValueChange = { speedLabel = it },
                        label = "Speed",
                        placeholder = "100 Mbps",
                        modifier = Modifier.weight(1f)
                    )
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    NocDarkTextField(
                        value = validityLabel,
                        onValueChange = { validityLabel = it },
                        label = "Validity",
                        placeholder = "30 Days",
                        modifier = Modifier.weight(1f)
                    )
                    NocDarkTextField(
                        value = expiryDate,
                        onValueChange = { expiryDate = it },
                        label = "Expiry / Renewal Date",
                        placeholder = "dd MMM yyyy",
                        modifier = Modifier.weight(1f)
                    )
                }

                HorizontalDivider(color = NocCardBorder)

                // 4. Charges & Payment Status (All-Inclusive No GST)
                Text("4. Charges & Payment (All-Inclusive • No Extra GST)", color = NocOrangeBright, fontSize = 12.5.sp, fontWeight = FontWeight.ExtraBold)
                NocDarkTextField(
                    value = chargeDescription,
                    onValueChange = { chargeDescription = it },
                    label = "Service / Charge Description",
                    placeholder = "e.g. Dual-Band ONT Router / Monthly Fiber Plan"
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    NocDarkTextField(
                        value = subtotalText,
                        onValueChange = { subtotalText = it.filter(Char::isDigit) },
                        label = "Plan / Charge Rate (₹) *",
                        placeholder = "650",
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        modifier = Modifier.weight(1f)
                    )
                    NocDarkTextField(
                        value = discountText,
                        onValueChange = { discountText = it.filter(Char::isDigit) },
                        label = "Discount (₹)",
                        placeholder = "0",
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        modifier = Modifier.weight(1f)
                    )
                }

                Text("Payment Status", color = NocTextMuted, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf("Paid", "Partial", "Unpaid").forEach { st ->
                        FilterChip(
                            selected = paymentStatus == st,
                            onClick = { paymentStatus = st },
                            label = { Text(st, fontSize = 12.sp, fontWeight = FontWeight.Bold) },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = when (st) {
                                    "Paid" -> NocGreen
                                    "Partial" -> NocAmber
                                    else -> NocRed
                                },
                                selectedLabelColor = Color.White,
                                containerColor = NocFieldBg,
                                labelColor = NocTextMuted
                            ),
                            modifier = Modifier.heightIn(min = 48.dp)
                        )
                    }
                }

                if (paymentStatus == "Partial") {
                    NocDarkTextField(
                        value = partialPaidText,
                        onValueChange = { partialPaidText = it.filter(Char::isDigit) },
                        label = "Amount Received Now (₹)",
                        placeholder = "300",
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number)
                    )
                }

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
                            ),
                            modifier = Modifier.heightIn(min = 48.dp)
                        )
                    }
                }

                NocDarkTextField(
                    value = utr,
                    onValueChange = { utr = it },
                    label = "UTR / Receipt Reference",
                    placeholder = "12-digit UTR or Cash Receipt #"
                )
                NocDarkTextField(
                    value = notes,
                    onValueChange = { notes = it },
                    label = "Notes (Optional)",
                    placeholder = "Collected by operator / billing month"
                )

                // Live Invoice Summary Box
                Surface(
                    color = NocFieldBg,
                    border = BorderStroke(1.dp, NocCyan.copy(alpha = 0.35f)),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(
                        modifier = Modifier.padding(12.dp),
                        verticalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text("Subtotal (All-Inclusive, No GST):", color = NocTextMuted, fontSize = 11.5.sp)
                            Text("₹${summary.subtotal.toInt()}", color = NocTextWhite, fontFamily = MonoFontFamily, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                        }
                        if (summary.discount > 0.0) {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                Text("Discount:", color = NocTextMuted, fontSize = 11.5.sp)
                                Text("- ₹${summary.discount.toInt()}", color = NocAmber, fontFamily = MonoFontFamily, fontSize = 12.sp)
                            }
                        }
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text("Final Payable Amount:", color = NocOrangeBright, fontSize = 13.sp, fontWeight = FontWeight.ExtraBold)
                            Text("₹${summary.finalPayable.toInt()}", color = NocOrangeBright, fontFamily = MonoFontFamily, fontSize = 14.sp, fontWeight = FontWeight.ExtraBold)
                        }
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text("Amount Paid ($paymentStatus) • Balance Due:", color = NocTextMuted, fontSize = 11.5.sp)
                            Text(
                                text = "₹${summary.amountPaid.toInt()} • Due ₹${summary.remainingBalance.toInt()}",
                                color = if (summary.remainingBalance <= 0.0) NocGreen else NocAmber,
                                fontFamily = MonoFontFamily,
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold
                            )
                        }
                    }
                }

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(
                        onClick = {
                            if (customerName.trim().length < 2 || summary.finalPayable <= 0.0) {
                                onShowMessage("Enter customer name and a valid bill amount.")
                            } else {
                                val enrichedNotes = listOfNotNull(
                                    "Inv:$invoiceNumber",
                                    "Status:$paymentStatus",
                                    if (summary.discount > 0) "Disc:₹${summary.discount.toInt()}" else null,
                                    if (summary.remainingBalance > 0) "Due:₹${summary.remainingBalance.toInt()}" else null,
                                    customerAddress.takeIf { it.isNotBlank() },
                                    notes.takeIf { it.isNotBlank() }
                                ).joinToString(" | ")
                                onRecordCollection(
                                    customerId,
                                    customerName,
                                    mobile,
                                    planName,
                                    summary.amountPaid.takeIf { it > 0.0 } ?: summary.finalPayable,
                                    method,
                                    utr,
                                    enrichedNotes
                                )
                                utr = ""
                                notes = ""
                            }
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = NocOrange),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier
                            .weight(1f)
                            .heightIn(min = 48.dp)
                            .testTag("save_manual_bill_btn")
                    ) {
                        Icon(Icons.Outlined.CheckCircle, contentDescription = null, modifier = Modifier.size(17.dp))
                        Spacer(Modifier.width(5.dp))
                        Text("Save Bill", fontWeight = FontWeight.Bold, fontSize = 12.5.sp)
                    }

                    OutlinedButton(
                        onClick = {
                            if (customerName.trim().length < 2 || summary.subtotal <= 0.0) {
                                onShowMessage("Enter customer name and rate to generate PDF.")
                            } else {
                                generateAndShareInvoicePdf(
                                    context = context,
                                    invoiceNumber = invoiceNumber.trim(),
                                    customerName = customerName.trim(),
                                    planName = planName.trim(),
                                    amount = summary.finalPayable,
                                    statusLabel = paymentStatus,
                                    utrOrPeriod = utr.ifBlank { "$method Collection" },
                                    customerId = customerId.trim(),
                                    customerAddress = customerAddress.trim(),
                                    mobile = mobile.trim(),
                                    planSpeed = speedLabel.trim(),
                                    planValidity = validityLabel.trim(),
                                    activationDate = activationDate.trim(),
                                    expiryDate = expiryDate.trim(),
                                    chargeDescription = chargeDescription.trim().ifBlank { planName.trim() },
                                    paymentMethod = method,
                                    subtotalAmount = summary.subtotal,
                                    discountAmount = summary.discount,
                                    amountPaid = summary.amountPaid,
                                    remainingBalance = summary.remainingBalance,
                                    invoiceDate = todayLabel,
                                    onError = onShowMessage
                                )
                            }
                        },
                        border = BorderStroke(1.dp, NocCyan),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier
                            .heightIn(min = 48.dp)
                            .testTag("share_manual_bill_pdf_btn")
                    ) {
                        Icon(Icons.Outlined.ReceiptLong, contentDescription = "Share Invoice PDF", tint = NocCyan, modifier = Modifier.size(17.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("PDF Receipt", color = NocCyan, fontWeight = FontWeight.Bold, fontSize = 12.5.sp)
                    }
                }
            }
        }
    }
}

