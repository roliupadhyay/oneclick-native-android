package com.example.ui

import android.Manifest
import android.content.pm.PackageManager
import android.net.Uri
import android.util.Patterns
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.OpenInNew
import androidx.compose.material.icons.filled.AddCircle
import androidx.compose.material.icons.filled.Badge
import androidx.compose.material.icons.filled.CameraAlt
import androidx.compose.material.icons.filled.Cancel
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.MyLocation
import androidx.compose.material.icons.filled.Payment
import androidx.compose.material.icons.filled.PhotoLibrary
import androidx.compose.material.icons.filled.Router
import androidx.compose.material.icons.filled.Tv
import androidx.compose.material.icons.filled.Verified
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
import androidx.compose.material3.IconButton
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
import androidx.compose.runtime.rememberCoroutineScope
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
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import com.example.data.BroadbandPlan
import com.example.data.FiberPlanPackage
import com.example.data.KycDocuments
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
import com.example.util.OneClickDeviceUtils
import kotlinx.coroutines.launch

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

private enum class KycDocSlot(val key: String, val label: String, val subtitle: String) {
    AADHAAR("aadhaar", "Aadhaar Card Photo", "Front / ID & Address Proof"),
    PAN("pan", "PAN Card Photo", "Identity Verification"),
    LIGHT_BILL("lightBill", "Light Bill (Electricity Bill)", "Installation Address Proof"),
    VOTER_ID("voterId", "Voter ID Photo", "Alternate Government ID")
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun BookConnectionTab(
    defaultPin: String,
    preselectedPlan: String,
    pendingBookingId: String?,
    pendingTrackingId: String? = null,
    fiberPackages: List<FiberPlanPackage> = OneClickCatalog.fiberPackages,
    siteSettings: SiteSettings = SiteSettings(),
    onCreateBookingStep1: (
        name: String,
        mobile: String,
        email: String,
        address: String,
        pin: String,
        plan: String,
        gpsLocation: String,
        mapsUrl: String,
        latitude: Double?,
        longitude: Double?,
        kycDocs: KycDocuments
    ) -> Unit,
    onSubmitBookingUtr: (requestId: String, utr: String) -> Unit,
    onResetBookingStep: () -> Unit,
    onShowMessage: (String) -> Unit
) {
    val context = LocalContext.current
    val clipboard = LocalClipboardManager.current
    val scope = rememberCoroutineScope()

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
    var detectedPin by remember { mutableStateOf("") }
    var errorMsg by remember { mutableStateOf<String?>(null) }

    // GPS location state
    var isDetectingGps by remember { mutableStateOf(false) }
    var gpsLocation by remember { mutableStateOf("") }
    var mapsUrl by remember { mutableStateOf("") }
    var latitude by remember { mutableStateOf<Double?>(null) }
    var longitude by remember { mutableStateOf<Double?>(null) }

    // KYC Base64 JPEG document state
    var kycDocs by remember { mutableStateOf(KycDocuments()) }
    var activeKycSlot by remember { mutableStateOf<KycDocSlot?>(null) }
    var compressingSlot by remember { mutableStateOf<KycDocSlot?>(null) }
    var pendingCameraUri by remember { mutableStateOf<Uri?>(null) }

    var bookingUtr by remember { mutableStateOf("") }
    var utrError by remember { mutableStateOf<String?>(null) }

    fun triggerGpsFetch() {
        isDetectingGps = true
        scope.launch {
            val result = OneClickDeviceUtils.detectCurrentGpsLocation(context)
            isDetectingGps = false
            result.fold(
                onSuccess = { gps ->
                    gpsLocation = gps.gpsLocation
                    mapsUrl = gps.mapsUrl
                    latitude = gps.latitude
                    longitude = gps.longitude
                    address = gps.resolvedAddress
                    if (gps.detectedPinCode.length == 6) {
                        detectedPin = gps.detectedPinCode
                    }
                    if (gps.detectedPinCode.length == 6 && !OneClickCatalog.isServiceablePin(gps.detectedPinCode)) {
                        errorMsg = "Service NOT available at detected PIN ${gps.detectedPinCode}. Service is available only at PIN 421306 (Kalyan East)."
                        onShowMessage("Service NOT available at PIN ${gps.detectedPinCode} (Only 421306 supported).")
                    } else {
                        errorMsg = null
                        onShowMessage("GPS detected & address filled! Maps link attached.")
                    }
                },
                onFailure = { err ->
                    onShowMessage(err.message ?: "Unable to fetch GPS location. Please enable GPS.")
                }
            )
        }
    }

    fun processSelectedKycUri(slot: KycDocSlot, uri: Uri) {
        compressingSlot = slot
        scope.launch {
            val result = OneClickDeviceUtils.compressUriToBase64Jpeg(context, uri)
            compressingSlot = null
            result.fold(
                onSuccess = { base64DataUrl ->
                    kycDocs = when (slot) {
                        KycDocSlot.AADHAAR -> kycDocs.copy(aadhaar = base64DataUrl)
                        KycDocSlot.PAN -> kycDocs.copy(pan = base64DataUrl)
                        KycDocSlot.LIGHT_BILL -> kycDocs.copy(lightBill = base64DataUrl)
                        KycDocSlot.VOTER_ID -> kycDocs.copy(voterId = base64DataUrl)
                    }
                    val kb = OneClickDeviceUtils.approxBase64SizeKb(base64DataUrl)
                    onShowMessage("${slot.label} attached (${kb} KB).")
                },
                onFailure = { err ->
                    onShowMessage(err.message ?: "Could not process selected photo.")
                }
            )
        }
    }

    val locationPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestMultiplePermissions()
    ) { grants ->
        val fineGranted = grants[Manifest.permission.ACCESS_FINE_LOCATION] == true
        val coarseGranted = grants[Manifest.permission.ACCESS_COARSE_LOCATION] == true
        if (fineGranted || coarseGranted) {
            triggerGpsFetch()
        } else {
            onShowMessage("Location permission is needed to detect your GPS installation address.")
        }
    }

    val photoPickerLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickVisualMedia()
    ) { uri ->
        val slot = activeKycSlot
        if (uri != null && slot != null) {
            processSelectedKycUri(slot, uri)
        }
    }

    val cameraLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.TakePicture()
    ) { success ->
        val slot = activeKycSlot
        val uri = pendingCameraUri
        if (success && slot != null && uri != null) {
            processSelectedKycUri(slot, uri)
        }
    }

    val cameraPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { granted ->
        val slot = activeKycSlot
        if (granted && slot != null) {
            val uri = OneClickDeviceUtils.createKycCameraImageUri(context, slot.key)
            pendingCameraUri = uri
            cameraLauncher.launch(uri)
        } else {
            onShowMessage("Camera permission is needed to capture KYC document photos.")
        }
    }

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
                        text = "Book Now Connection @ ₹${siteSettings.bookingFee.toInt()}",
                        style = MaterialTheme.typography.headlineSmall,
                        fontWeight = FontWeight.ExtraBold,
                        color = Color.White
                    )
                    Text(
                        text = "₹${siteSettings.bookingFee.toInt()} adjustable/refundable installation fee. Fill details, detect GPS & upload KYC photos for fast installation in Kalyan East.",
                        style = MaterialTheme.typography.bodySmall,
                        color = Color(0xFFCBD5E1)
                    )
                }
            }
        }

        if (pendingBookingId == null) {
            // Step 1: Booking Form + GPS Location + KYC Document Upload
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
                                text = "Selected Plan: $selectedPlan\nBooking Fee Today: ₹${siteSettings.bookingFee.toInt()} (adjustable in your selected plan)",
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

                        // Detect Current GPS Location button + live Maps link badge
                        OutlinedButton(
                            onClick = {
                                val fineGranted = ContextCompat.checkSelfPermission(
                                    context,
                                    Manifest.permission.ACCESS_FINE_LOCATION
                                ) == PackageManager.PERMISSION_GRANTED
                                val coarseGranted = ContextCompat.checkSelfPermission(
                                    context,
                                    Manifest.permission.ACCESS_COARSE_LOCATION
                                ) == PackageManager.PERMISSION_GRANTED
                                if (fineGranted || coarseGranted) {
                                    triggerGpsFetch()
                                } else {
                                    locationPermissionLauncher.launch(
                                        arrayOf(
                                            Manifest.permission.ACCESS_FINE_LOCATION,
                                            Manifest.permission.ACCESS_COARSE_LOCATION
                                        )
                                    )
                                }
                            },
                            enabled = !isDetectingGps,
                            shape = RoundedCornerShape(12.dp),
                            border = BorderStroke(1.5.dp, OneClickDeepNavy),
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(48.dp)
                                .testTag("detect_gps_location_btn")
                        ) {
                            if (isDetectingGps) {
                                CircularProgressIndicator(
                                    strokeWidth = 2.dp,
                                    color = OneClickDeepNavy,
                                    modifier = Modifier.size(18.dp)
                                )
                                Spacer(Modifier.width(8.dp))
                                Text(
                                    text = "Detecting Current GPS Location...",
                                    color = OneClickDeepNavy,
                                    fontWeight = FontWeight.Bold
                                )
                            } else {
                                Icon(
                                    imageVector = Icons.Filled.MyLocation,
                                    contentDescription = "Detect Current GPS Location",
                                    tint = OneClickOrange,
                                    modifier = Modifier.size(18.dp)
                                )
                                Spacer(Modifier.width(8.dp))
                                Text(
                                    text = "Detect Current GPS Location",
                                    color = OneClickDeepNavy,
                                    fontWeight = FontWeight.Bold
                                )
                            }
                        }

                        if (mapsUrl.isNotBlank()) {
                            Surface(
                                color = Color(0xFFECFDF5),
                                shape = RoundedCornerShape(12.dp),
                                border = BorderStroke(1.dp, OneClickGreen.copy(alpha = 0.4f)),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(horizontal = 12.dp, vertical = 8.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                                        modifier = Modifier.weight(1f)
                                    ) {
                                        Icon(
                                            imageVector = Icons.Filled.LocationOn,
                                            contentDescription = null,
                                            tint = OneClickGreen,
                                            modifier = Modifier.size(18.dp)
                                        )
                                        Column {
                                            Text(
                                                text = "GPS Pin Attached ($gpsLocation)",
                                                style = MaterialTheme.typography.labelMedium,
                                                fontWeight = FontWeight.Bold,
                                                color = OneClickGreen
                                            )
                                            Text(
                                                text = mapsUrl,
                                                style = MaterialTheme.typography.labelSmall,
                                                color = OneClickTextMuted,
                                                maxLines = 1
                                            )
                                        }
                                    }
                                    TextButton(
                                        onClick = {
                                            launchExternalUrl(context, mapsUrl, onShowMessage)
                                        }
                                    ) {
                                        Text("Maps", fontWeight = FontWeight.Bold, color = OneClickDeepNavy)
                                    }
                                }
                            }
                        }

                        // 5. Full Installation Address (Required) + PIN 421306 Serviceability Notice
                        val addressTypedPin = OneClickCatalog.extractSixDigitPin(address)
                        val activeNonServiceablePin = when {
                            detectedPin.length == 6 && !OneClickCatalog.isServiceablePin(detectedPin) -> detectedPin
                            addressTypedPin != null && !OneClickCatalog.isServiceablePin(addressTypedPin) -> addressTypedPin
                            defaultPin.length == 6 && !OneClickCatalog.isServiceablePin(defaultPin) && detectedPin.isBlank() && addressTypedPin == null -> defaultPin
                            else -> null
                        }
                        Surface(
                            color = if (activeNonServiceablePin != null) Color(0xFFFEF2F2) else Color(0xFFECFDF5),
                            shape = RoundedCornerShape(10.dp),
                            border = BorderStroke(
                                1.dp,
                                if (activeNonServiceablePin != null) Color(0xFFFCA5A5) else OneClickGreen.copy(alpha = 0.35f)
                            ),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Icon(
                                    imageVector = if (activeNonServiceablePin != null) Icons.Filled.Cancel else Icons.Filled.CheckCircle,
                                    contentDescription = null,
                                    tint = if (activeNonServiceablePin != null) Color(0xFFDC2626) else OneClickGreen,
                                    modifier = Modifier.size(16.dp)
                                )
                                Text(
                                    text = if (activeNonServiceablePin != null) {
                                        "Service NOT available at PIN $activeNonServiceablePin. Only PIN 421306 (Kalyan East) is serviceable."
                                    } else {
                                        "Serviceable Area: Exclusively for Kalyan East (PIN 421306 only)."
                                    },
                                    style = MaterialTheme.typography.labelSmall,
                                    color = if (activeNonServiceablePin != null) Color(0xFFB91C1C) else OneClickGreen,
                                    fontWeight = FontWeight.SemiBold
                                )
                            }
                        }

                        OutlinedTextField(
                            value = address,
                            onValueChange = { address = it },
                            label = { Text("5. Full Installation Address (PIN 421306 Only) *") },
                            placeholder = { Text("Building/Flat No., Landmark, Kalyan East, PIN 421306") },
                            minLines = 3,
                            modifier = Modifier.fillMaxWidth()
                        )

                        // KYC Document Photo Upload Section (Aadhaar, PAN, Light Bill, Voter ID)
                        Surface(
                            color = Color(0xFFF8FAFC),
                            shape = RoundedCornerShape(14.dp),
                            border = BorderStroke(1.dp, OneClickBorderLight),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(
                                modifier = Modifier.padding(12.dp),
                                verticalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                                    ) {
                                        Icon(
                                            imageVector = Icons.Filled.Badge,
                                            contentDescription = null,
                                            tint = OneClickOrange,
                                            modifier = Modifier.size(18.dp)
                                        )
                                        Text(
                                            text = "KYC Document Photos",
                                            style = MaterialTheme.typography.titleSmall,
                                            fontWeight = FontWeight.ExtraBold,
                                            color = OneClickDeepNavy
                                        )
                                    }
                                    Surface(
                                        color = if (kycDocs.hasAny) Color(0xFFDCFCE7) else Color(0xFFE2E8F0),
                                        shape = RoundedCornerShape(50)
                                    ) {
                                        Text(
                                            text = "${kycDocs.uploadedCount}/4 Uploaded",
                                            style = MaterialTheme.typography.labelSmall,
                                            fontWeight = FontWeight.Bold,
                                            color = if (kycDocs.hasAny) OneClickGreen else OneClickTextMuted,
                                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                                        )
                                    }
                                }
                                Text(
                                    text = "Upload from Gallery or Camera for instant eKYC verification. Photos are auto-compressed (~150KB) & synced securely.",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = OneClickTextMuted
                                )

                                KycDocSlot.entries.forEach { slot ->
                                    val base64Value = when (slot) {
                                        KycDocSlot.AADHAAR -> kycDocs.aadhaar
                                        KycDocSlot.PAN -> kycDocs.pan
                                        KycDocSlot.LIGHT_BILL -> kycDocs.lightBill
                                        KycDocSlot.VOTER_ID -> kycDocs.voterId
                                    }
                                    KycUploadTile(
                                        slot = slot,
                                        base64Data = base64Value,
                                        isCompressing = compressingSlot == slot,
                                        onPickGallery = {
                                            activeKycSlot = slot
                                            photoPickerLauncher.launch(
                                                PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)
                                            )
                                        },
                                        onCaptureCamera = {
                                            activeKycSlot = slot
                                            val granted = ContextCompat.checkSelfPermission(
                                                context,
                                                Manifest.permission.CAMERA
                                            ) == PackageManager.PERMISSION_GRANTED
                                            if (granted) {
                                                val uri = OneClickDeviceUtils.createKycCameraImageUri(context, slot.key)
                                                pendingCameraUri = uri
                                                cameraLauncher.launch(uri)
                                            } else {
                                                cameraPermissionLauncher.launch(Manifest.permission.CAMERA)
                                            }
                                        },
                                        onClear = {
                                            kycDocs = when (slot) {
                                                KycDocSlot.AADHAAR -> kycDocs.copy(aadhaar = "")
                                                KycDocSlot.PAN -> kycDocs.copy(pan = "")
                                                KycDocSlot.LIGHT_BILL -> kycDocs.copy(lightBill = "")
                                                KycDocSlot.VOTER_ID -> kycDocs.copy(voterId = "")
                                            }
                                        }
                                    )
                                }
                            }
                        }

                        if (errorMsg != null) {
                            Text(errorMsg.orEmpty(), color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
                        }

                        Button(
                            onClick = {
                                val isIndianMobile = mobile.length == 10 && mobile.first() in '6'..'9'
                                val isValidEmail = Patterns.EMAIL_ADDRESS.matcher(email.trim()).matches()
                                val addressPin = OneClickCatalog.extractSixDigitPin(address)
                                val resolvedPin = when {
                                    detectedPin.length == 6 -> detectedPin
                                    addressPin != null -> addressPin
                                    defaultPin.length == 6 -> defaultPin
                                    else -> OneClickCatalog.DEFAULT_PIN_CODE
                                }
                                val invalidPin = when {
                                    addressPin != null && !OneClickCatalog.isServiceablePin(addressPin) -> addressPin
                                    !OneClickCatalog.isServiceablePin(resolvedPin) -> resolvedPin
                                    else -> null
                                }
                                when {
                                    selectedPlan.isBlank() -> errorMsg = "Please select a broadband plan."
                                    fullName.trim().length < 2 -> errorMsg = "Please enter your full name."
                                    !isIndianMobile -> errorMsg = "Enter a valid 10-digit Indian mobile number (starting with 6–9)."
                                    !isValidEmail -> errorMsg = "Enter a valid email address."
                                    address.trim().length < 6 -> errorMsg = "Enter your full installation address (Flat/Building, Landmark, PIN 421306)."
                                    invalidPin != null -> errorMsg = "Service NOT available at PIN $invalidPin. Service is currently available ONLY at PIN code 421306 (Kalyan East)."
                                    compressingSlot != null -> errorMsg = "Please wait a moment while your KYC photo finishes compressing."
                                    else -> {
                                        errorMsg = null
                                        onCreateBookingStep1(
                                            fullName.trim(),
                                            mobile.trim(),
                                            email.trim(),
                                            address.trim(),
                                            OneClickCatalog.DEFAULT_PIN_CODE,
                                            selectedPlan,
                                            gpsLocation,
                                            mapsUrl,
                                            latitude,
                                            longitude,
                                            kycDocs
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
                            Text("Proceed to Pay ₹${siteSettings.bookingFee.toInt()}", fontWeight = FontWeight.ExtraBold)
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
                        val feeInt = siteSettings.bookingFee.toInt()
                        Surface(color = Color(0xFFDCFCE7), shape = RoundedCornerShape(10.dp), modifier = Modifier.fillMaxWidth()) {
                            Text(
                                text = "Booking Saved to Admin Portal! Complete ₹$feeInt UPI Payment below.",
                                style = MaterialTheme.typography.bodySmall,
                                color = OneClickGreen,
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier.padding(12.dp)
                            )
                        }

                        Surface(
                            color = OneClickLightBg,
                            shape = RoundedCornerShape(12.dp),
                            border = BorderStroke(1.dp, OneClickOrange.copy(alpha = 0.5f)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Text("Your Unique Tracking ID", style = MaterialTheme.typography.labelSmall, color = OneClickTextMuted, fontWeight = FontWeight.Bold)
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        text = pendingTrackingId.orEmpty().ifBlank { "NEWBOOK300/482910" },
                                        style = MaterialTheme.typography.titleMedium.copy(fontFamily = MonoFontFamily),
                                        fontWeight = FontWeight.ExtraBold,
                                        color = OneClickDeepNavy
                                    )
                                    OutlinedButton(
                                        onClick = {
                                            clipboard.setText(AnnotatedString(pendingTrackingId.orEmpty()))
                                            onShowMessage("Tracking ID copied!")
                                        },
                                        shape = RoundedCornerShape(8.dp),
                                        contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp)
                                    ) {
                                        Icon(Icons.Filled.ContentCopy, contentDescription = null, modifier = Modifier.size(14.dp))
                                        Spacer(Modifier.width(4.dp))
                                        Text("Copy", fontSize = 11.sp)
                                    }
                                }
                            }
                        }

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
                                    gpsLocation = ""
                                    mapsUrl = ""
                                    latitude = null
                                    longitude = null
                                    kycDocs = KycDocuments()
                                }
                            },
                            shape = RoundedCornerShape(12.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = OneClickOrange),
                            modifier = Modifier.fillMaxWidth().height(50.dp)
                        ) {
                            Icon(Icons.Filled.Verified, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(8.dp))
                            Text("Submit ₹$feeInt UTR & Confirm", fontWeight = FontWeight.Bold)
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

@Composable
private fun KycUploadTile(
    slot: KycDocSlot,
    base64Data: String,
    isCompressing: Boolean,
    onPickGallery: () -> Unit,
    onCaptureCamera: () -> Unit,
    onClear: () -> Unit
) {
    val previewBitmap = remember(base64Data) {
        if (base64Data.isNotBlank()) OneClickDeviceUtils.decodeBase64ToImageBitmap(base64Data) else null
    }
    val sizeKb = remember(base64Data) { OneClickDeviceUtils.approxBase64SizeKb(base64Data) }

    Surface(
        color = OneClickWhite,
        shape = RoundedCornerShape(12.dp),
        border = BorderStroke(
            width = 1.dp,
            color = if (base64Data.isNotBlank()) OneClickGreen.copy(alpha = 0.6f) else OneClickBorderLight
        ),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(
            modifier = Modifier.padding(10.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                if (previewBitmap != null) {
                    Box(modifier = Modifier.size(54.dp)) {
                        Image(
                            bitmap = previewBitmap,
                            contentDescription = "${slot.label} preview",
                            contentScale = ContentScale.Crop,
                            modifier = Modifier
                                .fillMaxSize()
                                .clip(RoundedCornerShape(8.dp))
                                .border(1.dp, OneClickGreen, RoundedCornerShape(8.dp))
                        )
                        IconButton(
                            onClick = onClear,
                            modifier = Modifier
                                .align(Alignment.TopEnd)
                                .size(22.dp)
                                .background(Color.Black.copy(alpha = 0.68f), CircleShape)
                        ) {
                            Icon(
                                imageVector = Icons.Filled.Close,
                                contentDescription = "Remove ${slot.label}",
                                tint = Color.White,
                                modifier = Modifier.size(13.dp)
                            )
                        }
                    }
                }
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = slot.label,
                        style = MaterialTheme.typography.bodyMedium,
                        fontWeight = FontWeight.Bold,
                        color = OneClickDeepNavy
                    )
                    Text(
                        text = if (base64Data.isNotBlank()) "Attached • ~${sizeKb} KB compressed JPEG" else slot.subtitle,
                        style = MaterialTheme.typography.labelSmall,
                        color = if (base64Data.isNotBlank()) OneClickGreen else OneClickTextMuted
                    )
                }
                if (isCompressing) {
                    CircularProgressIndicator(
                        strokeWidth = 2.dp,
                        color = OneClickOrange,
                        modifier = Modifier.size(18.dp)
                    )
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                OutlinedButton(
                    onClick = onPickGallery,
                    enabled = !isCompressing,
                    shape = RoundedCornerShape(10.dp),
                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp),
                    modifier = Modifier
                        .weight(1f)
                        .height(40.dp)
                        .testTag("kyc_gallery_${slot.key}")
                ) {
                    Icon(Icons.Filled.PhotoLibrary, contentDescription = null, modifier = Modifier.size(15.dp))
                    Spacer(Modifier.width(5.dp))
                    Text("Gallery", fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                }
                OutlinedButton(
                    onClick = onCaptureCamera,
                    enabled = !isCompressing,
                    shape = RoundedCornerShape(10.dp),
                    border = BorderStroke(1.dp, OneClickOrange),
                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp),
                    modifier = Modifier
                        .weight(1f)
                        .height(40.dp)
                        .testTag("kyc_camera_${slot.key}")
                ) {
                    Icon(Icons.Filled.CameraAlt, contentDescription = null, tint = OneClickOrange, modifier = Modifier.size(15.dp))
                    Spacer(Modifier.width(5.dp))
                    Text("Camera", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = OneClickOrange)
                }
            }
        }
    }
}
