package com.example.ui

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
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
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Autorenew
import androidx.compose.material.icons.filled.Chat
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.Download
import androidx.compose.material.icons.filled.HeadsetMic
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.Payment
import androidx.compose.material.icons.filled.Router
import androidx.compose.material.icons.filled.Security
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.Wifi
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import com.example.data.CustomerAccountRecord
import com.example.data.CustomerBillRecord
import com.example.data.FiberPlanPackage
import com.example.data.NocDateUtils
import com.example.data.NocPaymentRecord
import com.example.data.OneClickCatalog
import com.example.data.SupportTicket
import com.example.data.TicketStatus
import com.example.ui.theme.MonoFontFamily
import java.util.Locale

@Composable
fun CustomerCurrentPlanSection(
    customer: CustomerAccountRecord,
    monthlyTariff: Int,
    fiberPackages: List<FiberPlanPackage>,
    onRenewOrUpgrade: () -> Unit
) {
    val speed = customer.speedMbps.takeIf { it > 0 } ?: 100
    val daysLeft = remember(customer.expiryDate) { NocDateUtils.daysUntilExpiry(customer.expiryDate) }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(CpBgDark),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item {
            Text("My Current Plan", color = CpTextWhite, fontWeight = FontWeight.ExtraBold, fontSize = 20.sp)
            Text("Live active FTTH subscription & speed entitlements", color = CpTextMuted, fontSize = 12.sp)
        }

        item {
            Card(
                shape = RoundedCornerShape(20.dp),
                colors = CardDefaults.cardColors(containerColor = CpCardBg),
                border = BorderStroke(1.2.dp, CpOrange.copy(alpha = 0.45f)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text("ACTIVE BROADBAND PLAN", fontSize = 10.sp, fontWeight = FontWeight.Bold, color = CpCyan)
                            Text("$speed Mbps Unlimited Fiber", fontSize = 22.sp, fontWeight = FontWeight.ExtraBold, color = CpTextWhite)
                            Text(customer.activePlan, fontSize = 12.sp, color = CpTextMuted)
                        }
                        Surface(
                            color = CpGreen.copy(alpha = 0.18f),
                            shape = RoundedCornerShape(50),
                            border = BorderStroke(1.dp, CpGreen.copy(alpha = 0.5f))
                        ) {
                            Text(
                                text = customer.status.uppercase(Locale.ENGLISH),
                                color = CpGreen,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.ExtraBold,
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp)
                            )
                        }
                    }

                    HorizontalDivider(color = CpBorder)

                    PlanDetailRow("Monthly Tariff", "₹$monthlyTariff / month (All-Inclusive)")
                    PlanDetailRow("Data Allowance", "Truly Unlimited (No FUP Throttle)")
                    PlanDetailRow("Expiry Date", customer.expiryDate.ifBlank { "Active" })
                    PlanDetailRow(
                        "Remaining Validity",
                        when {
                            daysLeft == null -> "Active"
                            daysLeft < 0 -> "Expired ${-daysLeft} days ago"
                            daysLeft == 0 -> "Expires Today"
                            else -> "$daysLeft Days Remaining"
                        }
                    )
                    PlanDetailRow("ONT / Router Device", DEFAULT_ONT_DEVICE)

                    Button(
                        onClick = onRenewOrUpgrade,
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = CpOrange),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(50.dp)
                    ) {
                        Icon(Icons.Filled.Autorenew, contentDescription = null, tint = Color.White, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(8.dp))
                        Text("Renew or Upgrade Speed Tier", fontWeight = FontWeight.ExtraBold, color = Color.White)
                    }
                }
            }
        }

        item {
            Text("Available Upgrade Tiers (Kalyan East)", color = CpTextWhite, fontWeight = FontWeight.Bold, fontSize = 15.sp)
        }

        items(fiberPackages, key = { it.speedMbps }) { pkg ->
            val monthly = pkg.rates.firstOrNull { it.days == 30 }?.totalPrice ?: pkg.rates.firstOrNull()?.totalPrice ?: 500
            val isCurrent = pkg.speedMbps == speed
            Surface(
                color = CpCardBg,
                shape = RoundedCornerShape(14.dp),
                border = BorderStroke(1.dp, if (isCurrent) CpOrange else CpBorder),
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier.padding(14.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text("${pkg.speedMbps} Mbps Fiber", color = CpTextWhite, fontWeight = FontWeight.ExtraBold, fontSize = 15.sp)
                            if (isCurrent) {
                                Surface(color = CpOrange.copy(alpha = 0.2f), shape = RoundedCornerShape(6.dp)) {
                                    Text("CURRENT", color = CpOrangeBright, fontSize = 9.5.sp, fontWeight = FontWeight.ExtraBold, modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp))
                                }
                            }
                        }
                        Text(pkg.tagline, color = CpTextMuted, fontSize = 11.5.sp)
                    }
                    Column(horizontalAlignment = Alignment.End) {
                        Text("₹$monthly/mo", color = CpOrangeBright, fontFamily = MonoFontFamily, fontWeight = FontWeight.ExtraBold, fontSize = 15.sp)
                        Text("Unlimited", color = CpGreen, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                    }
                }
            }
        }
    }
}

@Composable
private fun PlanDetailRow(label: String, value: String) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Text(label, color = CpTextMuted, fontSize = 12.5.sp)
        Text(value, color = CpTextWhite, fontWeight = FontWeight.Bold, fontSize = 12.5.sp)
    }
}

@Composable
fun CustomerRenewPlanSection(
    customer: CustomerAccountRecord,
    fiberPackages: List<FiberPlanPackage>,
    upiId: String,
    onSubmitRenewalUtr: (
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
    val context = LocalContext.current
    val clipboard = LocalClipboardManager.current
    val defaultSpeed = remember(customer, fiberPackages) {
        val sp = customer.speedMbps.takeIf { it > 0 } ?: 100
        fiberPackages.firstOrNull { it.speedMbps == sp }?.speedMbps ?: fiberPackages.firstOrNull()?.speedMbps ?: 100
    }
    var selectedSpeed by remember { mutableIntStateOf(defaultSpeed) }
    var selectedDays by remember { mutableIntStateOf(30) }
    var utrInput by remember { mutableStateOf("") }

    val (selectedPkg, selectedRate) = remember(selectedSpeed, selectedDays, fiberPackages) {
        OneClickCatalog.findRateIn(fiberPackages, selectedSpeed, selectedDays)
    }
    val planTitle = "${selectedPkg.speedMbps} Mbps Fiber • ${selectedRate.cycleLabel}"
    val payableAmount = selectedRate.totalPrice.toDouble()
    val newExpiry = remember(selectedDays) { OneClickCatalog.calculateExpiryDate(selectedDays) }
    val resolvedUpi = upiId.ifBlank { OneClickCatalog.OFFICIAL_UPI_ID }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(CpBgDark),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item {
            Text("Renew Plan via UPI", color = CpTextWhite, fontWeight = FontWeight.ExtraBold, fontSize = 20.sp)
            Text("Instant UPI renewal synced to Firestore for ${customer.fullName} (${customer.customerId})", color = CpTextMuted, fontSize = 12.sp)
        }

        item {
            Card(
                shape = RoundedCornerShape(20.dp),
                colors = CardDefaults.cardColors(containerColor = CpCardBg),
                border = BorderStroke(1.dp, CpBorder),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text("1. Select Fiber Speed Tier", color = CpTextWhite, fontWeight = FontWeight.Bold, fontSize = 13.5.sp)
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        fiberPackages.forEach { pkg ->
                            val active = pkg.speedMbps == selectedSpeed
                            Surface(
                                onClick = { selectedSpeed = pkg.speedMbps },
                                color = if (active) CpOrange else CpInnerBg,
                                shape = RoundedCornerShape(10.dp),
                                border = BorderStroke(1.dp, if (active) CpOrange else CpBorder),
                                modifier = Modifier
                                    .weight(1f)
                                    .heightIn(min = 50.dp)
                            ) {
                                Box(contentAlignment = Alignment.Center, modifier = Modifier.padding(vertical = 8.dp, horizontal = 2.dp)) {
                                    Text(
                                        text = "${pkg.speedMbps}\nMbps",
                                        color = if (active) Color.White else CpTextWhite,
                                        fontWeight = FontWeight.ExtraBold,
                                        fontSize = 11.sp,
                                        lineHeight = 13.sp,
                                        textAlign = TextAlign.Center
                                    )
                                }
                            }
                        }
                    }

                    Text("2. Select Validity Period", color = CpTextWhite, fontWeight = FontWeight.Bold, fontSize = 13.5.sp)
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf(30, 180, 365, 730).forEach { days ->
                            val active = days == selectedDays
                            Surface(
                                onClick = { selectedDays = days },
                                color = if (active) CpCyan else CpInnerBg,
                                shape = RoundedCornerShape(10.dp),
                                border = BorderStroke(1.dp, if (active) CpCyan else CpBorder),
                                modifier = Modifier
                                    .weight(1f)
                                    .heightIn(min = 50.dp)
                            ) {
                                Box(contentAlignment = Alignment.Center, modifier = Modifier.padding(vertical = 8.dp, horizontal = 2.dp)) {
                                    Text(
                                        text = "$days\nDays",
                                        color = if (active) CpBgDark else CpTextWhite,
                                        fontWeight = FontWeight.ExtraBold,
                                        fontSize = 11.sp,
                                        lineHeight = 13.sp,
                                        textAlign = TextAlign.Center
                                    )
                                }
                            }
                        }
                    }

                    Surface(
                        color = CpInnerBg,
                        shape = RoundedCornerShape(14.dp),
                        border = BorderStroke(1.dp, CpBorder),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                Text("Payable Amount", color = CpTextMuted, fontSize = 12.5.sp)
                                Text(
                                    text = OneClickCatalog.formatInr(selectedRate.totalPrice),
                                    color = CpOrangeBright,
                                    fontFamily = MonoFontFamily,
                                    fontWeight = FontWeight.ExtraBold,
                                    fontSize = 20.sp
                                )
                            }
                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                Text("Effective Monthly", color = CpTextMuted, fontSize = 11.5.sp)
                                Text(
                                    text = "${selectedRate.perMonthNote}${selectedRate.saveTag?.let { " • $it" }.orEmpty()}",
                                    color = CpGreen,
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 11.5.sp
                                )
                            }
                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                Text("New Expiry Date", color = CpTextMuted, fontSize = 11.5.sp)
                                Text(newExpiry, color = CpTextWhite, fontFamily = MonoFontFamily, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                            }
                        }
                    }

                    // Official UPI ID + Pay via UPI App button
                    Surface(
                        color = CpInnerBg,
                        shape = RoundedCornerShape(12.dp),
                        border = BorderStroke(1.dp, CpOrange.copy(alpha = 0.4f)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column {
                                Text("OFFICIAL UPI ID", fontSize = 9.5.sp, fontWeight = FontWeight.Bold, color = CpTextMuted)
                                Text(resolvedUpi, color = CpTextWhite, fontFamily = MonoFontFamily, fontWeight = FontWeight.ExtraBold, fontSize = 15.sp)
                            }
                            OutlinedButton(
                                onClick = {
                                    clipboard.setText(AnnotatedString(resolvedUpi))
                                    onShowMessage("UPI ID $resolvedUpi copied!")
                                },
                                shape = RoundedCornerShape(10.dp),
                                border = BorderStroke(1.dp, CpCyan),
                                modifier = Modifier.heightIn(min = 48.dp)
                            ) {
                                Icon(Icons.Filled.ContentCopy, contentDescription = null, tint = CpCyan, modifier = Modifier.size(15.dp))
                                Spacer(Modifier.width(4.dp))
                                Text("Copy", color = CpCyan, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                            }
                        }
                    }

                    Button(
                        onClick = {
                            launchUpiPayment(
                                context = context,
                                upiId = resolvedUpi,
                                amount = payableAmount,
                                note = "OneClick Renew ${customer.customerId} $planTitle",
                                onFallback = {
                                    clipboard.setText(AnnotatedString(resolvedUpi))
                                    onShowMessage("UPI ID $resolvedUpi copied. Pay ₹${selectedRate.totalPrice} in GPay/PhonePe/Paytm and enter UTR below.")
                                }
                            )
                        },
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = CpCyan),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(50.dp)
                            .testTag("cp_renew_open_upi_btn")
                    ) {
                        Icon(Icons.Filled.Payment, contentDescription = null, tint = CpBgDark, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(8.dp))
                        Text("Pay ₹${selectedRate.totalPrice} via UPI App", color = CpBgDark, fontWeight = FontWeight.ExtraBold)
                    }

                    HorizontalDivider(color = CpBorder)

                    OutlinedTextField(
                        value = utrInput,
                        onValueChange = { utrInput = it.filter(Char::isLetterOrDigit).take(20) },
                        label = { Text("Enter 12-Digit UPI UTR / Reference No. *") },
                        placeholder = { Text("e.g. 432189765432") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedContainerColor = CpInnerBg,
                            unfocusedContainerColor = CpInnerBg,
                            focusedBorderColor = CpOrange,
                            unfocusedBorderColor = CpBorder,
                            focusedTextColor = CpTextWhite,
                            unfocusedTextColor = CpTextWhite,
                            focusedLabelColor = CpOrangeBright,
                            unfocusedLabelColor = CpTextMuted
                        ),
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("cp_renew_utr_input")
                    )

                    Button(
                        onClick = {
                            if (utrInput.trim().length < 6) {
                                onShowMessage("Enter your valid UPI UTR / Transaction Reference number after payment.")
                            } else {
                                onSubmitRenewalUtr(
                                    planTitle,
                                    payableAmount,
                                    customer.fullName,
                                    customer.mobileNumber,
                                    customer.email,
                                    customer.address,
                                    utrInput.trim()
                                )
                                utrInput = ""
                            }
                        },
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = CpOrange),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(50.dp)
                            .testTag("cp_renew_submit_utr_btn")
                    ) {
                        Text("Submit UTR & Activate Renewal", color = Color.White, fontWeight = FontWeight.ExtraBold)
                    }
                }
            }
        }
    }
}

@Composable
fun CustomerBillsSection(
    customer: CustomerAccountRecord,
    invoices: List<CustomerBillRecord>,
    onViewInvoice: (CustomerBillRecord) -> Unit,
    onDownloadInvoicePdf: (CustomerBillRecord) -> Unit
) {
    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(CpBgDark),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Text("Bills & GST Invoices", color = CpTextWhite, fontWeight = FontWeight.ExtraBold, fontSize = 20.sp)
            Text("Tax invoices & statements for ${customer.customerId}", color = CpTextMuted, fontSize = 12.sp)
        }

        items(invoices, key = { it.invoiceNumber }) { inv ->
            Card(
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = CpCardBg),
                border = BorderStroke(1.dp, CpBorder),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(inv.invoiceNumber, color = CpCyan, fontFamily = MonoFontFamily, fontWeight = FontWeight.ExtraBold, fontSize = 13.5.sp)
                            Text(inv.planName, color = CpTextWhite, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                            Text("${inv.billingDate}${if (inv.utrNumber.isNotBlank()) " • ${inv.utrNumber}" else ""}", color = CpTextMuted, fontSize = 11.sp)
                        }
                        Column(horizontalAlignment = Alignment.End) {
                            Text("₹${inv.amount.toInt()}", color = CpOrangeBright, fontFamily = MonoFontFamily, fontWeight = FontWeight.ExtraBold, fontSize = 17.sp)
                            Text(inv.status.uppercase(Locale.ENGLISH), color = CpGreen, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                        }
                    }

                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(
                            onClick = { onViewInvoice(inv) },
                            shape = RoundedCornerShape(10.dp),
                            border = BorderStroke(1.dp, CpCyan.copy(alpha = 0.5f)),
                            modifier = Modifier
                                .weight(1f)
                                .heightIn(min = 48.dp)
                        ) {
                            Icon(Icons.Filled.Visibility, contentDescription = null, tint = CpCyan, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("View Invoice", color = CpTextWhite, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                        }
                        Button(
                            onClick = { onDownloadInvoicePdf(inv) },
                            shape = RoundedCornerShape(10.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = CpOrange),
                            modifier = Modifier
                                .weight(1f)
                                .heightIn(min = 48.dp)
                        ) {
                            Icon(Icons.Filled.Download, contentDescription = null, tint = Color.White, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Download PDF", color = Color.White, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun CustomerPaymentHistorySection(
    payments: List<NocPaymentRecord>,
    onOpenRenew: () -> Unit
) {
    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(CpBgDark),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Text("Payment History", color = CpTextWhite, fontWeight = FontWeight.ExtraBold, fontSize = 20.sp)
            Text("Live UPI, Paytm & Cash payments synced from Firestore", color = CpTextMuted, fontSize = 12.sp)
        }

        if (payments.isEmpty()) {
            item {
                Card(
                    shape = RoundedCornerShape(16.dp),
                    colors = CardDefaults.cardColors(containerColor = CpCardBg),
                    border = BorderStroke(1.dp, CpBorder),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(
                        modifier = Modifier.padding(18.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        Text("No payment records found yet.", color = CpTextWhite, fontWeight = FontWeight.Bold)
                        Text("Renew your plan via UPI to see instant payment receipts here.", color = CpTextMuted, fontSize = 12.sp, textAlign = TextAlign.Center)
                        Button(
                            onClick = onOpenRenew,
                            shape = RoundedCornerShape(10.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = CpOrange),
                            modifier = Modifier.heightIn(min = 48.dp)
                        ) {
                            Text("Renew Plan Now", fontWeight = FontWeight.Bold, color = Color.White)
                        }
                    }
                }
            }
        } else {
            items(payments, key = { it.id }) { pay ->
                val ok = pay.status.contains("verif", true) || pay.status.contains("paid", true) || pay.status.contains("approv", true)
                Surface(
                    color = CpCardBg,
                    shape = RoundedCornerShape(14.dp),
                    border = BorderStroke(1.dp, CpBorder),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(pay.planName, color = CpTextWhite, fontWeight = FontWeight.ExtraBold, fontSize = 13.5.sp, modifier = Modifier.weight(1f))
                            Text("₹${pay.amount.toInt()}", color = CpOrangeBright, fontFamily = MonoFontFamily, fontWeight = FontWeight.ExtraBold, fontSize = 16.sp)
                        }
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text("${pay.method} • ${NocDateUtils.formatTimestamp(pay.createdAtMillis)}", color = CpTextMuted, fontSize = 11.sp)
                            Text(pay.status.uppercase(Locale.ENGLISH), color = if (ok) CpGreen else CpAmber, fontSize = 10.5.sp, fontWeight = FontWeight.Bold)
                        }
                        if (pay.utr.isNotBlank()) {
                            Text("Ref / UTR: ${pay.utr}", color = CpCyan, fontFamily = MonoFontFamily, fontSize = 11.sp)
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun CustomerHelpSupportSection(
    customer: CustomerAccountRecord,
    tickets: List<SupportTicket>,
    supportPhone: String,
    onSubmitTicket: (customerName: String, issueType: String, description: String, mobile: String) -> Unit,
    onShowMessage: (String) -> Unit
) {
    val context = LocalContext.current
    val issueOptions = remember {
        listOf(
            "No Internet / Red LOS Light",
            "Slow Speed / High Ping",
            "Wi-Fi & Flat Shifting",
            "Plan Upgrade Request",
            "Billing / Invoice Query"
        )
    }
    var selectedIssue by remember { mutableStateOf(issueOptions.first()) }
    var description by remember { mutableStateOf("") }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(CpBgDark),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item {
            Text("Help, Support & Shifting", color = CpTextWhite, fontWeight = FontWeight.ExtraBold, fontSize = 20.sp)
            Text("Raise a priority Kalyan East NOC ticket synced directly to Firestore", color = CpTextMuted, fontSize = 12.sp)
        }

        item {
            Card(
                shape = RoundedCornerShape(18.dp),
                colors = CardDefaults.cardColors(containerColor = CpCardBg),
                border = BorderStroke(1.dp, CpBorder),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Select Issue / Shifting Type", color = CpTextWhite, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        issueOptions.forEach { option ->
                            val selected = option == selectedIssue
                            Surface(
                                onClick = { selectedIssue = option },
                                color = if (selected) CpOrange.copy(alpha = 0.22f) else CpInnerBg,
                                shape = RoundedCornerShape(10.dp),
                                border = BorderStroke(1.dp, if (selected) CpOrange else CpBorder),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .heightIn(min = 48.dp)
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Text(option, color = if (selected) CpOrangeBright else CpTextWhite, fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium, fontSize = 13.sp)
                                    if (selected) {
                                        Icon(Icons.Filled.CheckCircle, contentDescription = null, tint = CpOrangeBright, modifier = Modifier.size(18.dp))
                                    }
                                }
                            }
                        }
                    }

                    OutlinedTextField(
                        value = description,
                        onValueChange = { description = it.take(350) },
                        label = { Text("Describe Issue or New Shifting Address *") },
                        placeholder = { Text("Include building/flat details or router light status...") },
                        minLines = 3,
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedContainerColor = CpInnerBg,
                            unfocusedContainerColor = CpInnerBg,
                            focusedBorderColor = CpOrange,
                            unfocusedBorderColor = CpBorder,
                            focusedTextColor = CpTextWhite,
                            unfocusedTextColor = CpTextWhite,
                            focusedLabelColor = CpOrangeBright,
                            unfocusedLabelColor = CpTextMuted
                        ),
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("cp_support_desc_input")
                    )

                    Button(
                        onClick = {
                            if (description.trim().length < 5) {
                                onShowMessage("Please describe your issue or shifting details.")
                            } else {
                                onSubmitTicket(
                                    customer.fullName,
                                    selectedIssue,
                                    "User ID: ${customer.customerId} — ${description.trim()}",
                                    customer.mobileNumber
                                )
                                description = ""
                            }
                        },
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = CpOrange),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(50.dp)
                            .testTag("cp_support_submit_btn")
                    ) {
                        Icon(Icons.Filled.HeadsetMic, contentDescription = null, tint = Color.White, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(8.dp))
                        Text("Submit Ticket to NOC", color = Color.White, fontWeight = FontWeight.ExtraBold)
                    }

                    Button(
                        onClick = { launchWhatsApp(context, supportPhone, onShowMessage) },
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF16A34A)),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(48.dp)
                    ) {
                        Icon(Icons.Filled.Chat, contentDescription = null, tint = Color.White, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(8.dp))
                        Text("Instant WhatsApp Care (+91 $supportPhone)", color = Color.White, fontWeight = FontWeight.Bold)
                    }
                }
            }
        }

        if (tickets.isNotEmpty()) {
            item {
                Text("Your Recent Support Tickets (${tickets.size})", color = CpTextWhite, fontWeight = FontWeight.Bold, fontSize = 15.sp)
            }
            items(tickets, key = { it.id }) { tkt ->
                Surface(
                    color = CpCardBg,
                    shape = RoundedCornerShape(14.dp),
                    border = BorderStroke(1.dp, CpBorder),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text(tkt.issueType, color = CpTextWhite, fontWeight = FontWeight.Bold, fontSize = 13.5.sp, modifier = Modifier.weight(1f))
                            Text(
                                text = tkt.parsedStatus.label.uppercase(Locale.ENGLISH),
                                color = if (tkt.parsedStatus == TicketStatus.RESOLVED) CpGreen else CpOrangeBright,
                                fontSize = 10.5.sp,
                                fontWeight = FontWeight.ExtraBold
                            )
                        }
                        Text(tkt.description, color = CpTextMuted, fontSize = 12.sp)
                        Text(NocDateUtils.formatTimestamp(tkt.createdAtMillis), color = CpCyan, fontSize = 10.5.sp)
                    }
                }
            }
        }
    }
}

@Composable
fun CustomerReferFriendSection(
    customer: CustomerAccountRecord,
    onShowMessage: (String) -> Unit
) {
    val context = LocalContext.current

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(CpBgDark),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item {
            Text("Share App & Refer Friend", color = CpTextWhite, fontWeight = FontWeight.ExtraBold, fontSize = 20.sp)
            Text("Earn 1 Month FREE fiber internet for every activated neighbor referral", color = CpTextMuted, fontSize = 12.sp)
        }

        item {
            ReferNeighborCard(customer = customer, onShowMessage = onShowMessage)
        }

        item {
            Card(
                shape = RoundedCornerShape(18.dp),
                colors = CardDefaults.cardColors(containerColor = CpCardBg),
                border = BorderStroke(1.dp, CpBorder),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Share Official Website & App Link", color = CpTextWhite, fontWeight = FontWeight.Bold, fontSize = 14.5.sp)
                    Text(OneClickCatalog.WEBSITE_BASE_URL, color = CpCyan, fontFamily = MonoFontFamily, fontSize = 12.5.sp)
                    OutlinedButton(
                        onClick = {
                            val intent = Intent(Intent.ACTION_SEND).apply {
                                type = "text/plain"
                                putExtra(Intent.EXTRA_SUBJECT, "OneClick Internet Broadband Services")
                                putExtra(
                                    Intent.EXTRA_TEXT,
                                    "Upgrade to OneClick Unlimited Fiber & IPTV in Kalyan East! Use referral code ${customer.customerId} at ${OneClickCatalog.WEBSITE_BASE_URL}"
                                )
                            }
                            try {
                                context.startActivity(Intent.createChooser(intent, "Share OneClick App"))
                            } catch (_: Exception) {
                                onShowMessage("No sharing app found on this device.")
                            }
                        },
                        shape = RoundedCornerShape(12.dp),
                        border = BorderStroke(1.dp, CpCyan),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(48.dp)
                    ) {
                        Icon(Icons.Filled.Share, contentDescription = null, tint = CpCyan, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(8.dp))
                        Text("Share via Any App", color = CpTextWhite, fontWeight = FontWeight.Bold)
                    }
                }
            }
        }
    }
}

@Composable
fun CustomerAppPermissionsSection(onShowMessage: (String) -> Unit) {
    val context = LocalContext.current
    var notifGranted by remember {
        mutableStateOf(
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
            } else {
                true
            }
        )
    }
    var locationGranted by remember {
        mutableStateOf(
            ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
                ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
        )
    }

    val notifLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        notifGranted = granted
        onShowMessage(if (granted) "Push notifications enabled!" else "Notification permission denied. Enable it in App Settings.")
    }
    val locLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        locationGranted = granted
        onShowMessage(if (granted) "Location access enabled for GPS fiber installation!" else "Location permission denied.")
    }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(CpBgDark),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item {
            Text("App Permissions", color = CpTextWhite, fontWeight = FontWeight.ExtraBold, fontSize = 20.sp)
            Text("Manage live service alert notifications and GPS installation permissions", color = CpTextMuted, fontSize = 12.sp)
        }

        item {
            PermissionStatusCard(
                icon = Icons.Filled.Notifications,
                title = "Live Network Alerts & Renewal Push",
                subtitle = "Receive instant outage, restoration, and expiry reminder alerts on your lock screen.",
                granted = notifGranted,
                onRequest = {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                        notifLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                    } else {
                        onShowMessage("Notifications are already enabled on this Android version.")
                    }
                }
            )
        }

        item {
            PermissionStatusCard(
                icon = Icons.Filled.LocationOn,
                title = "Location (GPS Shifting & Installation)",
                subtitle = "Used only when you tap Auto-Detect GPS during new booking or flat shifting.",
                granted = locationGranted,
                onRequest = { locLauncher.launch(Manifest.permission.ACCESS_FINE_LOCATION) }
            )
        }

        item {
            PermissionStatusCard(
                icon = Icons.Filled.Wifi,
                title = "Internet & Network Telemetry",
                subtitle = "Required for live Firestore account sync, UPI renewal, and fiber speed tests.",
                granted = true,
                onRequest = {}
            )
        }

        item {
            Button(
                onClick = {
                    try {
                        val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                            data = Uri.fromParts("package", context.packageName, null)
                        }
                        context.startActivity(intent)
                    } catch (_: Exception) {
                        onShowMessage("Unable to open system App Settings.")
                    }
                },
                shape = RoundedCornerShape(12.dp),
                colors = ButtonDefaults.buttonColors(containerColor = CpOrange),
                modifier = Modifier
                    .fillMaxWidth()
                    .height(50.dp)
                    .testTag("cp_open_app_settings_btn")
            ) {
                Icon(Icons.Filled.Settings, contentDescription = null, tint = Color.White, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(8.dp))
                Text("Open Android App Settings", color = Color.White, fontWeight = FontWeight.ExtraBold)
            }
        }
    }
}

@Composable
private fun PermissionStatusCard(
    icon: ImageVector,
    title: String,
    subtitle: String,
    granted: Boolean,
    onRequest: () -> Unit
) {
    Card(
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = CpCardBg),
        border = BorderStroke(1.dp, if (granted) CpGreen.copy(alpha = 0.4f) else CpBorder),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    Icon(icon, contentDescription = null, tint = if (granted) CpGreen else CpOrangeBright, modifier = Modifier.size(22.dp))
                    Text(title, color = CpTextWhite, fontWeight = FontWeight.Bold, fontSize = 13.5.sp)
                }
                Surface(
                    color = if (granted) CpGreen.copy(alpha = 0.18f) else CpAmber.copy(alpha = 0.18f),
                    shape = RoundedCornerShape(50)
                ) {
                    Text(
                        text = if (granted) "GRANTED" else "NOT SET",
                        color = if (granted) CpGreen else CpAmber,
                        fontSize = 10.sp,
                        fontWeight = FontWeight.ExtraBold,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                    )
                }
            }
            Text(subtitle, color = CpTextMuted, fontSize = 12.sp, lineHeight = 17.sp)
            if (!granted) {
                OutlinedButton(
                    onClick = onRequest,
                    shape = RoundedCornerShape(10.dp),
                    border = BorderStroke(1.dp, CpOrange),
                    modifier = Modifier.heightIn(min = 48.dp)
                ) {
                    Icon(Icons.Filled.Security, contentDescription = null, tint = CpOrangeBright, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Allow Permission", color = CpOrangeBright, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                }
            }
        }
    }
}
