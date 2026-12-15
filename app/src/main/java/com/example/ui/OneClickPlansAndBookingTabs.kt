package com.example.ui

import android.util.Patterns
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.OpenInNew
import androidx.compose.material.icons.filled.AddCircle
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.Payment
import androidx.compose.material.icons.filled.Router
import androidx.compose.material.icons.filled.Tv
import androidx.compose.material.icons.filled.Verified
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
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
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.BroadbandPlan
import com.example.data.FiberPlanPackage
import com.example.data.OneClickCatalog
import com.example.data.SiteSettings
import com.example.data.UiState
import com.example.ui.theme.MonoFontFamily
import com.example.ui.theme.OneClickBorderLight
import com.example.ui.theme.OneClickDeepNavy
import com.example.ui.theme.OneClickGreen
import com.example.ui.theme.OneClickLightBg
import com.example.ui.theme.OneClickOrange
import com.example.ui.theme.OneClickTextMuted
import com.example.ui.theme.OneClickTextPrimary
import com.example.ui.theme.OneClickWhite

@Composable
fun PlansTab(
    selectedFilter: String,
    fiberPackages: List<FiberPlanPackage> = OneClickCatalog.fiberPackages,
    plansState: UiState<List<BroadbandPlan>>,
    onFilterChange: (String) -> Unit,
    onRenewPayPlan: (planName: String, amount: Double, speedMbps: Int, days: Int) -> Unit,
    onBookNewConnection: (String) -> Unit
) {
    var selectedDurationIdx by remember { mutableIntStateOf(0) }
    val showIptv = selectedFilter == "IPTV"

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(OneClickLightBg),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        item {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    text = "Fiber Broadband & One IPTV Plans",
                    style = MaterialTheme.typography.headlineSmall,
                    fontWeight = FontWeight.Bold,
                    color = OneClickDeepNavy
                )

                // Toggle between Fiber Plans and One IPTV & OTT Packs
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilterChip(
                        selected = !showIptv,
                        onClick = { onFilterChange("Fiber") },
                        label = { Text("Fiber Plans (50–500 Mbps)", fontWeight = FontWeight.SemiBold) },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = OneClickDeepNavy,
                            selectedLabelColor = Color.White
                        )
                    )
                    FilterChip(
                        selected = showIptv,
                        onClick = { onFilterChange("IPTV") },
                        label = { Text("One IPTV & OTT Packs", fontWeight = FontWeight.SemiBold) },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = OneClickOrange,
                            selectedLabelColor = Color.White
                        )
                    )
                }

                // Duration Filter Tabs: 1 Month (30 Days), 6 Months (180 Days), 12 Months (365 Days), 24 Months (730 Days)
                if (!showIptv) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        OneClickCatalog.durationTabLabels.forEachIndexed { idx, label ->
                            val selected = idx == selectedDurationIdx
                            Surface(
                                onClick = { selectedDurationIdx = idx },
                                color = if (selected) OneClickOrange else OneClickWhite,
                                shape = RoundedCornerShape(10.dp),
                                border = BorderStroke(1.dp, if (selected) OneClickOrange else OneClickBorderLight),
                                modifier = Modifier
                                    .weight(1f)
                                    .testTag("duration_tab_$idx")
                            ) {
                                Text(
                                    text = label,
                                    style = MaterialTheme.typography.labelSmall,
                                    fontWeight = FontWeight.Bold,
                                    lineHeight = 14.sp,
                                    color = if (selected) Color.White else OneClickDeepNavy,
                                    modifier = Modifier.padding(vertical = 8.dp, horizontal = 4.dp),
                                    textAlign = androidx.compose.ui.text.style.TextAlign.Center
                                )
                            }
                        }
                    }
                }
            }
        }

        if (!showIptv) {
            items(fiberPackages, key = { it.id }) { pkg ->
                val activeRate = pkg.rates.getOrElse(selectedDurationIdx) { pkg.rates.first() }
                FiberPlanCard(
                    pkg = pkg,
                    activeRate = activeRate,
                    onRenewPay = {
                        onRenewPayPlan(
                            "${pkg.speedMbps} Mbps Fiber • ${activeRate.cycleLabel}",
                            activeRate.totalPrice.toDouble(),
                            pkg.speedMbps,
                            activeRate.days
                        )
                    },
                    onBookNew = {
                        onBookNewConnection(OneClickCatalog.formatPlanChoiceLabel(pkg, activeRate))
                    }
                )
            }
        } else {
            item {
                Card(
                    shape = RoundedCornerShape(18.dp),
                    colors = CardDefaults.cardColors(containerColor = OneClickDeepNavy),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Icon(Icons.Filled.Tv, contentDescription = null, tint = Color(0xFFFF8A00))
                            Text("ONE IPTV & OTT PACKS", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.ExtraBold, color = Color.White)
                        }
                        Text(
                            text = "Supported on Google Android TV & Fire Stick • Live HD Sports, Movies, News & Kids.",
                            style = MaterialTheme.typography.bodySmall,
                            color = Color(0xFFCBD5E1)
                        )
                    }
                }
            }

            items(OneClickCatalog.iptvPlans, key = { it.id }) { iptv ->
                Card(
                    shape = RoundedCornerShape(18.dp),
                    colors = CardDefaults.cardColors(containerColor = OneClickWhite),
                    border = BorderStroke(if (iptv.popular) 2.dp else 1.dp, if (iptv.popular) OneClickOrange else OneClickBorderLight),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(iptv.name, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = OneClickDeepNavy)
                                Text(iptv.description, style = MaterialTheme.typography.bodySmall, color = OneClickTextMuted)
                            }
                            Text(
                                text = "₹${iptv.monthlyPrice.toInt()}",
                                style = MaterialTheme.typography.headlineSmall.copy(fontFamily = MonoFontFamily),
                                fontWeight = FontWeight.ExtraBold,
                                color = OneClickOrange
                            )
                        }
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Button(
                                onClick = {
                                    onRenewPayPlan(iptv.name, iptv.monthlyPrice, iptv.speedMbps.toInt(), 30)
                                },
                                shape = RoundedCornerShape(10.dp),
                                colors = ButtonDefaults.buttonColors(containerColor = OneClickDeepNavy),
                                modifier = Modifier.weight(1f)
                            ) {
                                Text("Renew / Pay ₹${iptv.monthlyPrice.toInt()}", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                            }
                            OutlinedButton(
                                onClick = { onBookNewConnection("${iptv.name} — ₹${iptv.monthlyPrice.toInt()}") },
                                shape = RoundedCornerShape(10.dp),
                                border = BorderStroke(1.dp, OneClickOrange),
                                modifier = Modifier.weight(1f)
                            ) {
                                Text("Book New Connection", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = OneClickOrange)
                            }
                        }
                    }
                }
            }
        }

        item { Spacer(modifier = Modifier.height(48.dp)) }
    }
}

@Composable
private fun FiberPlanCard(
    pkg: FiberPlanPackage,
    activeRate: com.example.data.PlanTierRate,
    onRenewPay: () -> Unit,
    onBookNew: () -> Unit
) {
    val accent = Color(pkg.accentHex)
    val formattedPrice = OneClickCatalog.formatInr(activeRate.totalPrice)

    Card(
        shape = RoundedCornerShape(20.dp),
        colors = CardDefaults.cardColors(containerColor = OneClickWhite),
        border = BorderStroke(if (pkg.popular) 2.dp else 1.dp, if (pkg.popular) OneClickOrange else OneClickBorderLight),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(accent)
                    .padding(horizontal = 18.dp, vertical = 14.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column {
                        Text(
                            text = "${pkg.speedMbps} Mbps",
                            style = MaterialTheme.typography.headlineMedium,
                            fontWeight = FontWeight.ExtraBold,
                            color = Color.White
                        )
                        Text(pkg.tagline, style = MaterialTheme.typography.bodySmall, color = Color.White.copy(alpha = 0.92f))
                    }
                    Column(horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        if (pkg.popular) {
                            Surface(color = OneClickOrange, shape = RoundedCornerShape(50)) {
                                Text(
                                    text = "MOST POPULAR",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = Color.White,
                                    fontWeight = FontWeight.Bold,
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 3.dp)
                                )
                            }
                        }
                        if (activeRate.saveTag != null) {
                            Surface(color = Color.White, shape = RoundedCornerShape(50)) {
                                Text(
                                    text = activeRate.saveTag.uppercase(),
                                    style = MaterialTheme.typography.labelSmall,
                                    color = accent,
                                    fontWeight = FontWeight.ExtraBold,
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 3.dp)
                                )
                            }
                        }
                    }
                }
            }

            Column(
                modifier = Modifier.padding(18.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Row(verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text(
                                text = formattedPrice,
                                style = MaterialTheme.typography.headlineLarge.copy(fontFamily = MonoFontFamily),
                                fontWeight = FontWeight.ExtraBold,
                                color = accent
                            )
                            Text(
                                text = "/ ${activeRate.cycleLabel}",
                                style = MaterialTheme.typography.bodySmall,
                                color = OneClickTextMuted
                            )
                        }
                        Text(
                            text = buildString {
                                append(activeRate.perMonthNote)
                                activeRate.saveTag?.let { append(" • $it") }
                            },
                            style = MaterialTheme.typography.labelMedium,
                            color = OneClickGreen,
                            fontWeight = FontWeight.Bold
                        )
                    }
                }

                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    pkg.features.forEach { feat ->
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            Icon(Icons.Filled.CheckCircle, contentDescription = null, tint = OneClickGreen, modifier = Modifier.size(16.dp))
                            Text(feat, style = MaterialTheme.typography.bodySmall, color = OneClickTextPrimary)
                        }
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Button(
                        onClick = onRenewPay,
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = OneClickDeepNavy),
                        modifier = Modifier
                            .weight(1.05f)
                            .height(48.dp)
                    ) {
                        Icon(Icons.Filled.Payment, contentDescription = null, modifier = Modifier.size(15.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("Renew / Pay $formattedPrice", fontSize = 12.sp, fontWeight = FontWeight.Bold, maxLines = 1)
                    }
                    Button(
                        onClick = onBookNew,
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = OneClickOrange),
                        modifier = Modifier
                            .weight(1f)
                            .height(48.dp)
                    ) {
                        Icon(Icons.Filled.AddCircle, contentDescription = null, modifier = Modifier.size(15.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("Book New", fontSize = 12.sp, fontWeight = FontWeight.Bold, maxLines = 1)
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun BookConnectionTab(
    defaultPin: String,
    preselectedPlan: String,
    pendingBookingId: String?,
    fiberPackages: List<FiberPlanPackage> = OneClickCatalog.fiberPackages,
    siteSettings: SiteSettings = SiteSettings(),
    onCreateBookingStep1: (name: String, mobile: String, email: String, address: String, pin: String, plan: String) -> Unit,
    onSubmitBookingUtr: (requestId: String, utr: String) -> Unit,
    onResetBookingStep: () -> Unit,
    onShowMessage: (String) -> Unit
) {
    val context = LocalContext.current
    val clipboard = LocalClipboardManager.current

    val allPlanDropdownOptions = remember(preselectedPlan, fiberPackages) {
        val base = OneClickCatalog.buildBookingDropdownOptions(fiberPackages)
        if (preselectedPlan in base) {
            base
        } else {
            listOf(preselectedPlan) + base
        }
    }

    var selectedPlan by remember(preselectedPlan) { mutableStateOf(preselectedPlan) }
    var planDropdownExpanded by remember { mutableStateOf(false) }

    var fullName by remember { mutableStateOf("") }
    var mobile by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var address by remember { mutableStateOf("") }
    var errorMsg by remember { mutableStateOf<String?>(null) }

    var bookingUtr by remember { mutableStateOf("") }
    var utrError by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(preselectedPlan) {
        selectedPlan = preselectedPlan
    }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(OneClickLightBg),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        // Hero Banner
        item {
            Card(
                shape = RoundedCornerShape(20.dp),
                colors = CardDefaults.cardColors(containerColor = OneClickDeepNavy),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Surface(color = OneClickOrange, shape = RoundedCornerShape(50)) {
                        Text(
                            text = "DIRECT CONNECTION BOOKING • NO LOGIN REQUIRED",
                            style = MaterialTheme.typography.labelSmall,
                            color = Color.White,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                        )
                    }
                    Text(
                        text = "Book Now Connection @ ₹300",
                        style = MaterialTheme.typography.headlineSmall,
                        fontWeight = FontWeight.ExtraBold,
                        color = Color.White
                    )
                    Text(
                        text = "₹300 adjustable/refundable installation fee. Fill all 5 details to generate your ₹300 UPI QR & confirm installation in Kalyan East.",
                        style = MaterialTheme.typography.bodySmall,
                        color = Color(0xFFCBD5E1)
                    )
                }
            }
        }

        if (pendingBookingId == null) {
            // Step 1: Strictly Required 5-Field Booking Form
            item {
                Card(
                    shape = RoundedCornerShape(20.dp),
                    colors = CardDefaults.cardColors(containerColor = OneClickWhite),
                    border = BorderStroke(1.dp, OneClickBorderLight),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(
                        modifier = Modifier.padding(18.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Text(
                            text = "Step 1: Connection Booking Details (All 5 Fields Required)",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                            color = OneClickDeepNavy
                        )

                        // 1. Complete Speed + Days Plan Selection Dropdown (Required)
                        ExposedDropdownMenuBox(
                            expanded = planDropdownExpanded,
                            onExpandedChange = { planDropdownExpanded = !planDropdownExpanded }
                        ) {
                            OutlinedTextField(
                                value = selectedPlan,
                                onValueChange = {},
                                readOnly = true,
                                label = { Text("1. Select Fiber Speed & Validity Plan *") },
                                trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = planDropdownExpanded) },
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .menuAnchor(MenuAnchorType.PrimaryNotEditable, enabled = true)
                            )
                            ExposedDropdownMenu(
                                expanded = planDropdownExpanded,
                                onDismissRequest = { planDropdownExpanded = false }
                            ) {
                                allPlanDropdownOptions.forEach { option ->
                                    DropdownMenuItem(
                                        text = { Text(option, fontSize = 13.sp) },
                                        onClick = {
                                            selectedPlan = option
                                            planDropdownExpanded = false
                                        }
                                    )
                                }
                            }
                        }

                        Surface(
                            color = Color(0xFFF1F5F9),
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(
                                text = "Selected Plan: $selectedPlan\nBooking Fee Today: ₹300 (adjustable in your selected plan)",
                                style = MaterialTheme.typography.labelSmall,
                                color = OneClickDeepNavy,
                                fontWeight = FontWeight.SemiBold,
                                modifier = Modifier.padding(10.dp)
                            )
                        }

                        // 2. Full Name (Required)
                        OutlinedTextField(
                            value = fullName,
                            onValueChange = { fullName = it },
                            label = { Text("2. Full Name *") },
                            placeholder = { Text("Enter applicant full name") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )

                        // 3. Mobile Number (Required 10-digit Indian mobile)
                        OutlinedTextField(
                            value = mobile,
                            onValueChange = { mobile = it.filter(Char::isDigit).take(10) },
                            label = { Text("3. 10-Digit Mobile Number *") },
                            placeholder = { Text("e.g. 9876543210") },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                            modifier = Modifier.fillMaxWidth()
                        )

                        // 4. Email ID (Required valid email)
                        OutlinedTextField(
                            value = email,
                            onValueChange = { email = it.trim() },
                            label = { Text("4. Email ID *") },
                            placeholder = { Text("e.g. name@gmail.com") },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
                            modifier = Modifier.fillMaxWidth()
                        )

                        // 5. Full Installation Address (Required)
                        OutlinedTextField(
                            value = address,
                            onValueChange = { address = it },
                            label = { Text("5. Full Installation Address *") },
                            placeholder = { Text("Building/Flat No., Landmark, Kalyan East, PIN ${defaultPin.ifBlank { "421306" }}") },
                            minLines = 3,
                            modifier = Modifier.fillMaxWidth()
                        )

                        if (errorMsg != null) {
                            Text(errorMsg.orEmpty(), color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
                        }

                        Button(
                            onClick = {
                                val isIndianMobile = mobile.length == 10 && mobile.first() in '6'..'9'
                                val isValidEmail = Patterns.EMAIL_ADDRESS.matcher(email.trim()).matches()
                                when {
                                    selectedPlan.isBlank() -> errorMsg = "Please select a broadband plan."
                                    fullName.trim().length < 2 -> errorMsg = "Please enter your full name."
                                    !isIndianMobile -> errorMsg = "Enter a valid 10-digit Indian mobile number (starting with 6–9)."
                                    !isValidEmail -> errorMsg = "Enter a valid email address."
                                    address.trim().length < 6 -> errorMsg = "Enter your full installation address (Flat/Building, Landmark, PIN)."
                                    else -> {
                                        errorMsg = null
                                        onCreateBookingStep1(
                                            fullName.trim(),
                                            mobile.trim(),
                                            email.trim(),
                                            address.trim(),
                                            defaultPin.ifBlank { OneClickCatalog.DEFAULT_PIN_CODE },
                                            selectedPlan
                                        )
                                    }
                                }
                            },
                            shape = RoundedCornerShape(12.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = OneClickOrange),
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(52.dp)
                                .testTag("proceed_to_pay_300_btn")
                        ) {
                            Icon(Icons.Filled.Router, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(8.dp))
                            Text("Proceed to Pay ₹300", fontWeight = FontWeight.ExtraBold)
                        }
                    }
                }
            }
        } else {
            // Step 2: ₹300 UPI QR Code + Copyable UPI ID + 12-Digit UTR Submission
            item {
                Card(
                    shape = RoundedCornerShape(20.dp),
                    colors = CardDefaults.cardColors(containerColor = OneClickWhite),
                    border = BorderStroke(1.5.dp, OneClickOrange),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(
                        modifier = Modifier.padding(18.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Surface(color = Color(0xFFDCFCE7), shape = RoundedCornerShape(10.dp), modifier = Modifier.fillMaxWidth()) {
                            Text(
                                text = "Booking Saved to Admin Portal! Complete ₹300 UPI Payment below.",
                                style = MaterialTheme.typography.bodySmall,
                                color = OneClickGreen,
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier.padding(12.dp)
                            )
                        }

                        val feeInt = siteSettings.bookingFee.toInt()
                        Text("Step 2: Scan or Pay ₹$feeInt via UPI", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = OneClickDeepNavy)

                        UpiQrGraphic(seedText = "${siteSettings.upiId}:$feeInt:$pendingBookingId")

                        Text(
                            text = siteSettings.upiId,
                            style = MaterialTheme.typography.titleLarge.copy(fontFamily = MonoFontFamily),
                            fontWeight = FontWeight.ExtraBold,
                            color = OneClickOrange
                        )

                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedButton(
                                onClick = {
                                    clipboard.setText(AnnotatedString(siteSettings.upiId))
                                    onShowMessage("UPI ID ${siteSettings.upiId} copied!")
                                },
                                shape = RoundedCornerShape(10.dp),
                                modifier = Modifier.weight(1f)
                            ) {
                                Icon(Icons.Filled.ContentCopy, contentDescription = null, modifier = Modifier.size(16.dp))
                                Spacer(Modifier.width(4.dp))
                                Text("Copy UPI ID", fontSize = 12.sp)
                            }
                            Button(
                                onClick = {
                                    launchUpiPayment(
                                        context = context,
                                        upiId = siteSettings.upiId,
                                        amount = siteSettings.bookingFee,
                                        note = "OneClick ₹$feeInt Booking ($pendingBookingId)",
                                        onFallback = {
                                            clipboard.setText(AnnotatedString(siteSettings.upiId))
                                            onShowMessage("UPI ID copied! Pay ₹$feeInt in PhonePe / GPay and submit UTR below.")
                                        }
                                    )
                                },
                                shape = RoundedCornerShape(10.dp),
                                colors = ButtonDefaults.buttonColors(containerColor = OneClickDeepNavy),
                                modifier = Modifier.weight(1f)
                            ) {
                                Icon(Icons.AutoMirrored.Filled.OpenInNew, contentDescription = null, modifier = Modifier.size(16.dp))
                                Spacer(Modifier.width(4.dp))
                                Text("Pay ₹$feeInt App", fontSize = 12.sp)
                            }
                        }

                        OutlinedTextField(
                            value = bookingUtr,
                            onValueChange = { bookingUtr = it.filter(Char::isDigit).take(12) },
                            label = { Text("12-Digit UTR / Transaction ID *") },
                            placeholder = { Text("e.g. 412398765432") },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                            modifier = Modifier.fillMaxWidth()
                        )

                        if (utrError != null) {
                            Text(utrError.orEmpty(), color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
                        }

                        Button(
                            onClick = {
                                if (bookingUtr.length != 12) {
                                    utrError = "Please enter the exact 12-digit UTR number."
                                } else {
                                    utrError = null
                                    onSubmitBookingUtr(pendingBookingId, bookingUtr)
                                    bookingUtr = ""
                                    fullName = ""
                                    mobile = ""
                                    email = ""
                                    address = ""
                                }
                            },
                            shape = RoundedCornerShape(12.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = OneClickOrange),
                            modifier = Modifier.fillMaxWidth().height(50.dp)
                        ) {
                            Icon(Icons.Filled.Verified, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(8.dp))
                            Text("Submit ₹300 UTR & Confirm", fontWeight = FontWeight.Bold)
                        }

                        TextButton(onClick = onResetBookingStep) {
                            Text("Book Another Connection")
                        }
                    }
                }
            }
        }

        item { Spacer(modifier = Modifier.height(48.dp)) }
    }
}
