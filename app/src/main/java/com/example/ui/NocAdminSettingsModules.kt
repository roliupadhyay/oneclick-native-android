package com.example.ui

import androidx.compose.foundation.BorderStroke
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
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.DeleteOutline
import androidx.compose.material.icons.outlined.Email
import androidx.compose.material.icons.outlined.Key
import androidx.compose.material.icons.outlined.Payments
import androidx.compose.material.icons.outlined.Save
import androidx.compose.material.icons.outlined.Security
import androidx.compose.material.icons.outlined.Visibility
import androidx.compose.material.icons.outlined.VisibilityOff
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.NocOperatorAccount
import com.example.data.NocOwnerVerificationConfig
import com.example.data.NocPaytmConfig
import com.example.data.OneClickCatalog
import com.example.data.SiteSettings
import com.example.ui.theme.MonoFontFamily

@Composable
fun NocPaytmIntegrationModule(
    paytmConfig: NocPaytmConfig,
    onSavePaytmConfig: (NocPaytmConfig) -> Unit,
    onShowMessage: (String) -> Unit
) {
    val context = LocalContext.current
    var merchantId by remember(paytmConfig) { mutableStateOf(paytmConfig.merchantId) }
    var merchantKeyHint by remember(paytmConfig) { mutableStateOf(paytmConfig.merchantKeyHint) }
    var upiId by remember(paytmConfig) { mutableStateOf(paytmConfig.upiId) }
    var merchantName by remember(paytmConfig) { mutableStateOf(paytmConfig.merchantName) }
    var environment by remember(paytmConfig) { mutableStateOf(paytmConfig.environment) }
    var callbackUrl by remember(paytmConfig) { mutableStateOf(paytmConfig.callbackUrl) }
    var isEnabled by remember(paytmConfig) { mutableStateOf(paytmConfig.isEnabled) }

    LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item {
            NocSectionBanner(
                eyebrow = "PAYMENT GATEWAY",
                title = "Paytm Integration Settings",
                subtitle = "Manage Paytm Business MID, official UPI VPA & callback synced to Firestore 'settings/paytm'."
            )
        }
        item {
            NocDarkCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("Enable Paytm & UPI Checkout", color = NocTextWhite, fontSize = 14.sp, fontWeight = FontWeight.Bold)
                        Text("Active across ₹300 bookings & plan renewals", color = NocTextMuted, fontSize = 11.5.sp)
                    }
                    Switch(
                        checked = isEnabled,
                        onCheckedChange = { isEnabled = it },
                        colors = SwitchDefaults.colors(checkedThumbColor = Color.White, checkedTrackColor = NocGreen)
                    )
                }

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf("Production", "Staging").forEach { env ->
                        FilterChip(
                            selected = environment.equals(env, ignoreCase = true),
                            onClick = { environment = env },
                            label = { Text(env, fontSize = 12.sp, fontWeight = FontWeight.Bold) },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = NocOrange,
                                selectedLabelColor = Color.White,
                                containerColor = NocFieldBg,
                                labelColor = NocTextMuted
                            )
                        )
                    }
                }

                NocDarkTextField(upiId, { upiId = it }, "Business UPI VPA (Paytm / GPay / PhonePe)", "7208749934@upi")
                NocDarkTextField(merchantName, { merchantName = it }, "Merchant Display Name", "OneClick Internet Broadband")
                NocDarkTextField(merchantId, { merchantId = it }, "Paytm Merchant ID (MID)", "Enter Paytm Business MID (optional for direct UPI)")
                NocDarkTextField(merchantKeyHint, { merchantKeyHint = it }, "Merchant Key Reference / Hint", "e.g. Prod-Key-Kalyan")
                NocDarkTextField(callbackUrl, { callbackUrl = it }, "Webhook / Callback URL", "https://oneclickinternetbroadbandservices.com/api/paytm-callback")

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Button(
                        onClick = {
                            onSavePaytmConfig(
                                NocPaytmConfig(
                                    merchantId = merchantId.trim(),
                                    merchantKeyHint = merchantKeyHint.trim(),
                                    upiId = upiId.trim().ifBlank { OneClickCatalog.OFFICIAL_UPI_ID },
                                    merchantName = merchantName.trim().ifBlank { "OneClick Internet Broadband" },
                                    environment = environment,
                                    callbackUrl = callbackUrl.trim(),
                                    isEnabled = isEnabled
                                )
                            )
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = NocOrange),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier
                            .weight(1f)
                            .heightIn(min = 48.dp)
                            .testTag("noc_save_paytm_btn")
                    ) {
                        Icon(Icons.Outlined.Save, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Save Gateway", fontWeight = FontWeight.Bold, fontSize = 12.5.sp)
                    }

                    OutlinedButton(
                        onClick = {
                            val targetUpi = upiId.trim().ifBlank { OneClickCatalog.OFFICIAL_UPI_ID }
                            launchUpiPayment(
                                context = context,
                                upiId = targetUpi,
                                amount = 1.0,
                                note = "OneClick NOC UPI Test"
                            ) {
                                onShowMessage("No UPI app installed on this device to test $targetUpi.")
                            }
                        },
                        border = BorderStroke(1.dp, NocCyan.copy(alpha = 0.55f)),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.heightIn(min = 48.dp)
                    ) {
                        Icon(Icons.Outlined.Payments, contentDescription = null, tint = NocCyan, modifier = Modifier.size(17.dp))
                        Spacer(Modifier.width(5.dp))
                        Text("Test ₹1 UPI", color = NocCyan, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                    }
                }
            }
        }
    }
}

@Composable
fun NocOperatorAccountsModule(
    operators: List<NocOperatorAccount>,
    onUpsertOperator: (NocOperatorAccount) -> Unit,
    onToggleOperatorActive: (operatorId: String, isActive: Boolean) -> Unit,
    onDeleteOperator: (operatorId: String) -> Unit,
    onShowMessage: (String) -> Unit
) {
    var username by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var fullName by remember { mutableStateOf("") }
    var mobile by remember { mutableStateOf("") }
    var role by remember { mutableStateOf("NOC Engineer") }

    val roles = listOf("Super Admin", "NOC Engineer", "Billing Desk", "Field Supervisor")

    LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            NocSectionBanner(
                eyebrow = "ACCESS CONTROL",
                title = "Operator Accounts (${operators.size + 1})",
                subtitle = "Manage authorized NOC staff synced live with Firestore 'operator_accounts'."
            )
        }

        item {
            NocDarkCard(borderColor = NocCyan.copy(alpha = 0.4f)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("Master NOC Administrator", color = NocTextWhite, fontWeight = FontWeight.ExtraBold, fontSize = 15.sp)
                        Text("Username: oneclicknet • Full Portal Access", color = NocCyan, fontSize = 12.sp, fontFamily = MonoFontFamily)
                    }
                    NocStatusChip("Master Admin", NocGreen)
                }
            }
        }

        item {
            NocDarkCard {
                Text("Add Authorized Operator", color = NocTextWhite, fontSize = 15.sp, fontWeight = FontWeight.ExtraBold)
                NocDarkTextField(fullName, { fullName = it }, "Operator Full Name *", "Enter staff full name")
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    NocDarkTextField(
                        username,
                        { username = it.trim() },
                        "Login Username *",
                        "Enter username",
                        modifier = Modifier.weight(1f)
                    )
                    NocDarkTextField(
                        password,
                        { password = it },
                        "Login Password *",
                        "Enter password",
                        modifier = Modifier.weight(1f)
                    )
                }
                NocDarkTextField(
                    mobile,
                    { mobile = it.filter(Char::isDigit).take(10) },
                    "10-Digit Mobile",
                    "Enter mobile number",
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone)
                )
                LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    items(roles) { itemRole ->
                        FilterChip(
                            selected = role == itemRole,
                            onClick = { role = itemRole },
                            label = { Text(itemRole, fontSize = 11.5.sp, fontWeight = FontWeight.Bold) },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = NocOrange,
                                selectedLabelColor = Color.White,
                                containerColor = NocFieldBg,
                                labelColor = NocTextMuted
                            )
                        )
                    }
                }
                Button(
                    onClick = {
                        if (username.isBlank() || password.length < 4) {
                            onShowMessage("Enter a valid username and password (min 4 characters).")
                        } else {
                            onUpsertOperator(
                                NocOperatorAccount(
                                    username = username.trim(),
                                    password = password.trim(),
                                    fullName = fullName.trim().ifBlank { username.trim() },
                                    role = role,
                                    mobile = mobile,
                                    isActive = true
                                )
                            )
                            username = ""
                            password = ""
                            fullName = ""
                            mobile = ""
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = NocOrange),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(min = 48.dp)
                        .testTag("noc_add_operator_btn")
                ) {
                    Icon(Icons.Outlined.Add, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Save Operator to Firestore", fontWeight = FontWeight.Bold)
                }
            }
        }

        items(operators, key = { it.id.ifBlank { it.username } }) { op ->
            NocDarkCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(op.fullName, color = NocTextWhite, fontWeight = FontWeight.Bold, fontSize = 14.5.sp)
                        Text(
                            text = "@${op.username} • ${op.role}${if (op.mobile.isNotBlank()) " • ${op.mobile}" else ""}",
                            color = NocCyan,
                            fontSize = 11.5.sp,
                            fontFamily = MonoFontFamily
                        )
                    }
                    NocStatusChip(if (op.isActive) "Active" else "Disabled", if (op.isActive) NocGreen else NocRed)
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(
                        onClick = { onToggleOperatorActive(op.id, !op.isActive) },
                        border = BorderStroke(1.dp, if (op.isActive) NocAmber else NocGreen),
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier
                            .weight(1f)
                            .heightIn(min = 48.dp)
                    ) {
                        Text(
                            text = if (op.isActive) "Disable Login" else "Enable Login",
                            color = if (op.isActive) NocAmber else NocGreen,
                            fontWeight = FontWeight.Bold,
                            fontSize = 12.sp
                        )
                    }
                    OutlinedButton(
                        onClick = { onDeleteOperator(op.id) },
                        border = BorderStroke(1.dp, NocRed.copy(alpha = 0.5f)),
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier.heightIn(min = 48.dp)
                    ) {
                        Icon(Icons.Outlined.DeleteOutline, contentDescription = "Remove Operator", tint = NocRed, modifier = Modifier.size(17.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("Remove", color = NocRed, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                    }
                }
            }
        }
    }
}

@Composable
fun NocWebsiteSettingsModule(
    siteSettings: SiteSettings,
    onSaveFullSiteSettings: (SiteSettings) -> Unit
) {
    var upiId by remember(siteSettings) { mutableStateOf(siteSettings.upiId) }
    var bookingFee by remember(siteSettings) { mutableStateOf(siteSettings.bookingFee.toInt().toString()) }
    var supportPhone by remember(siteSettings) { mutableStateOf(siteSettings.supportPhone) }
    var whatsappNum by remember(siteSettings) { mutableStateOf(siteSettings.whatsappNumber) }
    var defaultPin by remember(siteSettings) { mutableStateOf(siteSettings.defaultPinCode) }
    var serviceablePins by remember(siteSettings) { mutableStateOf(siteSettings.serviceablePins.sorted().joinToString(", ")) }
    var heroSubtitle by remember(siteSettings) { mutableStateOf(siteSettings.heroSubtitle) }
    var reviewUrl by remember(siteSettings) { mutableStateOf(siteSettings.googleReviewUrl) }
    var apkUrl by remember(siteSettings) { mutableStateOf(siteSettings.latestApkUrl) }

    LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item {
            NocSectionBanner(
                eyebrow = "PORTAL & APP CONFIGURATION",
                title = "Website Settings",
                subtitle = "Two-way sync with Firestore 'settings/general' across website & Android app."
            )
        }
        item {
            NocDarkCard {
                NocDarkTextField(upiId, { upiId = it }, "Official UPI ID", "7208749934@upi")
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    NocDarkTextField(
                        bookingFee,
                        { bookingFee = it.filter(Char::isDigit) },
                        "Booking Fee (₹)",
                        "300",
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        modifier = Modifier.weight(1f)
                    )
                    NocDarkTextField(
                        defaultPin,
                        { defaultPin = it.filter(Char::isDigit).take(6) },
                        "Primary PIN Code",
                        "421306",
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        modifier = Modifier.weight(1f)
                    )
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    NocDarkTextField(
                        supportPhone,
                        { supportPhone = it.filter(Char::isDigit).take(10) },
                        "Support Phone",
                        "7208749934",
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                        modifier = Modifier.weight(1f)
                    )
                    NocDarkTextField(
                        whatsappNum,
                        { whatsappNum = it.filter(Char::isDigit).take(10) },
                        "WhatsApp Number",
                        "7208749934",
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                        modifier = Modifier.weight(1f)
                    )
                }
                NocDarkTextField(
                    serviceablePins,
                    { serviceablePins = it },
                    "Instant Fiber Serviceable PIN Codes (comma-separated)",
                    "421306, 421301, 421001, 421002, 421003, 421004, 421005"
                )
                NocDarkTextField(heroSubtitle, { heroSubtitle = it }, "Website / App Hero Subtitle", singleLine = false, minLines = 2)
                NocDarkTextField(reviewUrl, { reviewUrl = it }, "Google Review Link", OneClickCatalog.GOOGLE_REVIEW_URL)
                NocDarkTextField(apkUrl, { apkUrl = it }, "Official Android APK Download URL", "https://github.com/roliupadhyay/oneclick-native-android/releases/latest")

                Button(
                    onClick = {
                        val parsedPins = serviceablePins.split(",", " ")
                            .map { it.filter(Char::isDigit) }
                            .filter { it.length == 6 }
                            .toSet()
                            .ifEmpty { OneClickCatalog.serviceablePins }
                        onSaveFullSiteSettings(
                            siteSettings.copy(
                                upiId = upiId.trim().ifBlank { OneClickCatalog.OFFICIAL_UPI_ID },
                                bookingFee = bookingFee.toDoubleOrNull()?.takeIf { it > 0 } ?: OneClickCatalog.BOOKING_FEE_AMOUNT,
                                supportPhone = supportPhone.trim().ifBlank { OneClickCatalog.SUPPORT_PHONE },
                                whatsappNumber = whatsappNum.trim().ifBlank { OneClickCatalog.SUPPORT_PHONE },
                                defaultPinCode = defaultPin.trim().takeIf { it.length == 6 } ?: OneClickCatalog.DEFAULT_PIN_CODE,
                                serviceablePins = parsedPins,
                                heroSubtitle = heroSubtitle.trim().ifBlank { siteSettings.heroSubtitle },
                                googleReviewUrl = reviewUrl.trim().ifBlank { OneClickCatalog.GOOGLE_REVIEW_URL },
                                latestApkUrl = apkUrl.trim()
                            )
                        )
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = NocOrange),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(min = 48.dp)
                        .testTag("noc_save_website_settings_btn")
                ) {
                    Icon(Icons.Outlined.Save, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Save Website Settings to Firestore", fontWeight = FontWeight.Bold)
                }
            }
        }
    }
}

@Composable
fun NocOwnerVerificationModule(
    config: NocOwnerVerificationConfig,
    onSaveConfig: (NocOwnerVerificationConfig) -> Unit,
    onSendTestOwnerOtp: (String) -> Unit
) {
    var ownerName by remember(config) { mutableStateOf(config.ownerName) }
    var ownerEmail by remember(config) { mutableStateOf(config.ownerEmail) }
    var ownerMobile by remember(config) { mutableStateOf(config.ownerMobile) }
    var otpPlans by remember(config) { mutableStateOf(config.requireOtpForPlanChanges) }
    var otpRefunds by remember(config) { mutableStateOf(config.requireOtpForRefunds) }
    var dailyDigest by remember(config) { mutableStateOf(config.dailyDigestEnabled) }

    LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item {
            NocSectionBanner(
                eyebrow = "SECURITY & GOVERNANCE",
                title = "Owner Verification Setup",
                subtitle = "ISP owner approval alerts & email OTP verification synced to 'settings/owner_verification'."
            )
        }
        item {
            NocDarkCard {
                NocDarkTextField(ownerName, { ownerName = it }, "ISP Owner Name", "OneClick ISP Owner")
                NocDarkTextField(ownerEmail, { ownerEmail = it }, "Owner Verification Email", "Enter owner email for security OTPs")
                NocDarkTextField(
                    ownerMobile,
                    { ownerMobile = it.filter(Char::isDigit).take(10) },
                    "Owner WhatsApp / Mobile",
                    "7208749934",
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone)
                )

                HorizontalDivider(color = NocCardBorder)

                OwnerToggleRow("Require Owner Alert on Plan Rate Edits", otpPlans) { otpPlans = it }
                OwnerToggleRow("Require Owner Verification for Payment Refunds", otpRefunds) { otpRefunds = it }
                OwnerToggleRow("Daily Collection & Expiry Summary Alert", dailyDigest) { dailyDigest = it }

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(
                        onClick = {
                            onSaveConfig(
                                config.copy(
                                    ownerName = ownerName.trim().ifBlank { "OneClick ISP Owner" },
                                    ownerEmail = ownerEmail.trim(),
                                    ownerMobile = ownerMobile.ifBlank { OneClickCatalog.SUPPORT_PHONE },
                                    requireOtpForPlanChanges = otpPlans,
                                    requireOtpForRefunds = otpRefunds,
                                    dailyDigestEnabled = dailyDigest
                                )
                            )
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = NocOrange),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier
                            .weight(1f)
                            .heightIn(min = 48.dp)
                            .testTag("noc_save_owner_verification_btn")
                    ) {
                        Icon(Icons.Outlined.Security, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Save Setup", fontWeight = FontWeight.Bold)
                    }

                    OutlinedButton(
                        onClick = { onSendTestOwnerOtp(ownerEmail.trim()) },
                        border = BorderStroke(1.dp, NocCyan.copy(alpha = 0.55f)),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.heightIn(min = 48.dp)
                    ) {
                        Icon(Icons.Outlined.Email, contentDescription = null, tint = NocCyan, modifier = Modifier.size(17.dp))
                        Spacer(Modifier.width(5.dp))
                        Text("Send Test OTP", color = NocCyan, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                    }
                }
            }
        }
    }
}

@Composable
private fun OwnerToggleRow(label: String, checked: Boolean, onCheckedChange: (Boolean) -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(label, color = NocTextWhite, fontSize = 12.5.sp, fontWeight = FontWeight.Medium, modifier = Modifier.weight(1f))
        Switch(
            checked = checked,
            onCheckedChange = onCheckedChange,
            colors = SwitchDefaults.colors(checkedThumbColor = Color.White, checkedTrackColor = NocOrange)
        )
    }
}

@Composable
fun NocChangePasswordModule(
    onChangePassword: (currentPass: String, newPass: String) -> Boolean,
    onShowMessage: (String) -> Unit
) {
    var currentPass by remember { mutableStateOf("") }
    var newPass by remember { mutableStateOf("") }
    var confirmPass by remember { mutableStateOf("") }
    var showCurrent by remember { mutableStateOf(false) }
    var showNew by remember { mutableStateOf(false) }

    LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item {
            NocSectionBanner(
                eyebrow = "OPERATOR CREDENTIALS",
                title = "Change Password",
                subtitle = "Update master NOC password for 'oneclicknet' synced to Firestore 'settings/admin_auth'."
            )
        }
        item {
            NocDarkCard {
                NocPasswordField(
                    value = currentPass,
                    onValueChange = { currentPass = it },
                    label = "Current Operator Password",
                    placeholder = "Enter current password",
                    visible = showCurrent,
                    onToggleVisible = { showCurrent = !showCurrent }
                )
                NocPasswordField(
                    value = newPass,
                    onValueChange = { newPass = it },
                    label = "New Operator Password",
                    placeholder = "Enter new password",
                    visible = showNew,
                    onToggleVisible = { showNew = !showNew }
                )
                NocPasswordField(
                    value = confirmPass,
                    onValueChange = { confirmPass = it },
                    label = "Confirm New Password",
                    placeholder = "Re-enter new password",
                    visible = showNew,
                    onToggleVisible = { showNew = !showNew }
                )

                Button(
                    onClick = {
                        when {
                            currentPass.isBlank() || newPass.isBlank() -> {
                                onShowMessage("Enter both current password and new password.")
                            }
                            newPass.trim().length < 4 -> {
                                onShowMessage("New password must be at least 4 characters.")
                            }
                            newPass.trim() != confirmPass.trim() -> {
                                onShowMessage("New password and confirmation do not match.")
                            }
                            else -> {
                                val updated = onChangePassword(currentPass.trim(), newPass.trim())
                                if (updated) {
                                    currentPass = ""
                                    newPass = ""
                                    confirmPass = ""
                                }
                            }
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = NocOrange),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(min = 48.dp)
                        .testTag("noc_update_password_btn")
                ) {
                    Icon(Icons.Outlined.Key, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Update Operator Password", fontWeight = FontWeight.Bold)
                }
            }
        }
    }
}

@Composable
private fun NocPasswordField(
    value: String,
    onValueChange: (String) -> Unit,
    label: String,
    placeholder: String,
    visible: Boolean,
    onToggleVisible: () -> Unit
) {
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(label, color = NocTextMuted, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
        OutlinedTextField(
            value = value,
            onValueChange = onValueChange,
            placeholder = { Text(placeholder, color = NocTextDim, fontSize = 13.sp) },
            singleLine = true,
            visualTransformation = if (visible) VisualTransformation.None else PasswordVisualTransformation(),
            trailingIcon = {
                IconButton(onClick = onToggleVisible) {
                    Icon(
                        imageVector = if (visible) Icons.Outlined.VisibilityOff else Icons.Outlined.Visibility,
                        contentDescription = if (visible) "Hide password" else "Show password",
                        tint = NocTextMuted,
                        modifier = Modifier.size(19.dp)
                    )
                }
            },
            textStyle = TextStyle(color = NocTextWhite, fontSize = 13.5.sp),
            shape = RoundedCornerShape(12.dp),
            colors = OutlinedTextFieldDefaults.colors(
                focusedContainerColor = NocFieldBg,
                unfocusedContainerColor = NocFieldBg,
                focusedBorderColor = NocOrange,
                unfocusedBorderColor = NocCardBorder,
                cursorColor = NocOrange,
                focusedTextColor = NocTextWhite,
                unfocusedTextColor = NocTextWhite
            ),
            modifier = Modifier.fillMaxWidth()
        )
    }
}
