package com.example.ui

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.filled.Campaign
import androidx.compose.material.icons.filled.Email
import androidx.compose.material.icons.filled.Key
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.MarkEmailRead
import androidx.compose.material.icons.filled.Payment
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.PhoneAndroid
import androidx.compose.material.icons.filled.PictureAsPdf
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material.icons.filled.VerifiedUser
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.WarningAmber
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import com.example.BuildConfig
import com.example.data.AlertLanguage
import com.example.data.PushAlert
import com.example.network.OneClickBackendClient
import com.example.ui.theme.MonoFontFamily
import com.example.ui.theme.OneClickBorderLight
import com.example.ui.theme.OneClickDeepNavy
import com.example.ui.theme.OneClickLightBg
import com.example.ui.theme.OneClickOrange
import com.example.ui.theme.OneClickOrangeBright
import com.example.ui.theme.OneClickTextMuted
import com.example.ui.theme.OneClickTextPrimary
import com.example.ui.theme.OneClickWhite
import com.example.viewmodel.CustomerLoginMode
import com.example.viewmodel.CustomerPortalStep
import com.example.viewmodel.CustomerPortalUiState
import kotlinx.coroutines.delay
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

private val PortalCardBg = Color(0xFF0E172C)
private val PortalInnerBg = Color(0xFF091122)
private val PortalSubCardBg = Color(0xFF131F38)
private val PortalBorder = Color(0xFF233457)
private val PortalMuted = Color(0xFF94A3B8)
private val PortalCyan = Color(0xFF38BDF8)
private val PortalGreen = Color(0xFF22C55E)
private val PortalErrorRed = Color(0xFFF87171)

private tailrec fun Context?.findActivity(): Activity? = when (this) {
    is Activity -> this
    is ContextWrapper -> baseContext.findActivity()
    else -> null
}

private fun formatLiveIstClock(): String {
    val sdf = SimpleDateFormat("dd-MMM-yyyy  |  hh:mm:ss a", Locale.ENGLISH)
    sdf.timeZone = TimeZone.getTimeZone("Asia/Kolkata")
    return sdf.format(Date())
}

@Composable
fun OneClickCustomerPortalCard(
    portalState: CustomerPortalUiState,
    alerts: List<PushAlert>,
    selectedLanguage: AlertLanguage,
    onSelectLanguage: (AlertLanguage) -> Unit,
    onLookupAndSendOtp: (identifier: String, mode: CustomerLoginMode, activity: Activity?) -> Unit,
    onVerifyOtp: (String) -> Unit,
    onResendOtp: (Activity?) -> Unit,
    onResetStep: () -> Unit,
    onLogout: () -> Unit,
    onRenewPlan: (planName: String, amount: Double, speedMbps: Int, days: Int) -> Unit,
    onOpenFullPortal: () -> Unit = {},
    onShowMessage: (String) -> Unit
) {
    val context = LocalContext.current
    val activity = remember(context) { context.findActivity() }
    var selectedMode by remember(portalState.loginMode) { mutableStateOf(portalState.loginMode) }
    var identifierInput by remember { mutableStateOf("") }
    var otpInput by remember { mutableStateOf("") }
    var liveIstTime by remember { mutableStateOf(formatLiveIstClock()) }
    val coroutineScope = rememberCoroutineScope()
    var verifyState by remember { mutableStateOf<VerificationState>(VerificationState.Idle) }
    var secondsRemaining by remember { mutableStateOf(10) }

    fun handleCustomerLookup() {
        if (identifierInput.isBlank()) {
            verifyState = VerificationState.Error("Please enter your identifier.")
            return
        }
        coroutineScope.launch {
            verifyState = VerificationState.Scanning(10)
            secondsRemaining = 10
            for (sec in 10 downTo 1) {
                secondsRemaining = sec
                verifyState = VerificationState.Scanning(sec)
                delay(1000L)
            }
            verifyState = VerificationState.Success
            delay(1500L) // 1.5s green Smile "Verified!"
            verifyState = VerificationState.Idle
            onLookupAndSendOtp(identifierInput, selectedMode, activity)
        }
    }

    fun handleCustomerVerifyOtp() {
        if (otpInput.isBlank()) {
            verifyState = VerificationState.Error("Please enter the 4 or 6-digit OTP.")
            return
        }
        coroutineScope.launch {
            verifyState = VerificationState.Scanning(10)
            secondsRemaining = 10
            for (sec in 10 downTo 1) {
                secondsRemaining = sec
                verifyState = VerificationState.Scanning(sec)
                delay(1000L)
            }
            verifyState = VerificationState.Success
            delay(1500L) // 1.5s green Smile "Verified!"
            verifyState = VerificationState.Idle
            onVerifyOtp(otpInput)
        }
    }

    LaunchedEffect(portalState.step) {
        if (portalState.step != CustomerPortalStep.AUTHENTICATED) {
            while (true) {
                liveIstTime = formatLiveIstClock()
                delay(1000L)
            }
        }
    }

    if (portalState.step == CustomerPortalStep.AUTHENTICATED) {
        AuthenticatedCustomerDashboardCard(
            portalState = portalState,
            alerts = alerts,
            selectedLanguage = selectedLanguage,
            onSelectLanguage = onSelectLanguage,
            onLogout = {
                otpInput = ""
                identifierInput = ""
                onLogout()
            },
            onRenewPlan = onRenewPlan,
            onOpenFullPortal = onOpenFullPortal,
            onShowMessage = onShowMessage
        )
        return
    }

    // Website-exact Dark-Navy Customer Login Card (Lookup + Dual OTP Verification)
    Card(
        shape = RoundedCornerShape(22.dp),
        colors = CardDefaults.cardColors(containerColor = PortalCardBg),
        border = BorderStroke(1.2.dp, PortalBorder),
        modifier = Modifier
            .fillMaxWidth()
            .testTag("customer_login_dark_card")
    ) {
        Column(
            modifier = Modifier.padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            // Top Brand Header: OneClick Logo + Brand Title
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                OneClickBrandLogo(modifier = Modifier.size(40.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = buildAnnotatedString {
                            withStyle(SpanStyle(color = Color.White, fontWeight = FontWeight.ExtraBold)) {
                                append("ONE")
                            }
                            withStyle(SpanStyle(color = OneClickOrangeBright, fontWeight = FontWeight.ExtraBold)) {
                                append("CLICK")
                            }
                        },
                        fontSize = 18.sp,
                        letterSpacing = 0.8.sp
                    )
                    Text(
                        text = "INTERNET BROADBAND SERVICES",
                        fontSize = 10.sp,
                        fontWeight = FontWeight.Bold,
                        color = PortalCyan,
                        letterSpacing = 1.1.sp
                    )
                }
            }

            // Title & Dynamic Subtitle
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(
                    text = if (portalState.step == CustomerPortalStep.LOOKUP) "Customer Login" else "Verify 6-Digit OTP",
                    style = MaterialTheme.typography.headlineSmall,
                    fontWeight = FontWeight.ExtraBold,
                    color = Color.White
                )
                Text(
                    text = "Sign in instantly via WhatsApp OTP, Mobile SMS, or Email OTP using your registered User ID, Mobile, or Email.",
                    style = MaterialTheme.typography.bodySmall,
                    color = PortalMuted,
                    lineHeight = 18.sp
                )
            }

            // Live Server Time (IST) Pill
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(
                    text = "LIVE SERVER TIME (IST)",
                    fontSize = 10.sp,
                    fontWeight = FontWeight.Bold,
                    color = PortalMuted,
                    letterSpacing = 0.6.sp
                )
                Surface(
                    color = PortalInnerBg,
                    shape = RoundedCornerShape(8.dp),
                    border = BorderStroke(1.dp, PortalBorder)
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(5.dp),
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 5.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Schedule,
                            contentDescription = null,
                            tint = OneClickOrangeBright,
                            modifier = Modifier.size(12.dp)
                        )
                        Text(
                            text = liveIstTime,
                            fontSize = 11.sp,
                            fontFamily = MonoFontFamily,
                            fontWeight = FontWeight.SemiBold,
                            color = Color.White,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }
            }

            HorizontalDivider(color = PortalBorder.copy(alpha = 0.8f))

            when (portalState.step) {
                CustomerPortalStep.LOOKUP -> {
                    // 2x2 Grid Selector Cards ("Choose where you want to receive OTP:")
                    Column(
                        modifier = Modifier.fillMaxWidth(),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Text(
                            text = "Choose where you want to receive OTP:",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color.White
                        )
                        val gridModes = listOf(
                            Triple(CustomerLoginMode.WHATSAPP_OTP, "WhatsApp OTP", "Instant on WhatsApp"),
                            Triple(CustomerLoginMode.MOBILE_SMS, "Mobile SMS", "SMS OTP"),
                            Triple(CustomerLoginMode.EMAIL_OTP, "Email OTP", "Registered Email"),
                            Triple(CustomerLoginMode.USER_ID_BOTH, "All Channels (User ID)", "WhatsApp + SMS + Email")
                        )
                        gridModes.chunked(2).forEach { rowModes ->
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                rowModes.forEach { (mode, label, desc) ->
                                    val isSelected = selectedMode == mode
                                    val tag = when (mode) {
                                        CustomerLoginMode.USER_ID_BOTH -> "customer_login_tab_both"
                                        CustomerLoginMode.WHATSAPP_OTP -> "customer_login_tab_whatsapp"
                                        CustomerLoginMode.EMAIL_OTP -> "customer_login_tab_email"
                                        CustomerLoginMode.MOBILE_SMS -> "customer_login_tab_mobile"
                                    }
                                    Surface(
                                        onClick = { selectedMode = mode },
                                        color = if (isSelected) OneClickOrange.copy(alpha = 0.22f) else PortalInnerBg,
                                        shape = RoundedCornerShape(12.dp),
                                        border = BorderStroke(
                                            width = if (isSelected) 1.5.dp else 1.dp,
                                            color = if (isSelected) OneClickOrangeBright else PortalBorder
                                        ),
                                        modifier = Modifier
                                            .weight(1f)
                                            .heightIn(min = 60.dp)
                                            .testTag(tag)
                                    ) {
                                        Row(
                                            modifier = Modifier.padding(10.dp),
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                                        ) {
                                            Box(
                                                modifier = Modifier
                                                    .size(30.dp)
                                                    .background(
                                                        color = when (mode) {
                                                            CustomerLoginMode.WHATSAPP_OTP -> Color(0xFF22C55E).copy(alpha = 0.2f)
                                                            CustomerLoginMode.MOBILE_SMS -> Color(0xFF38BDF8).copy(alpha = 0.2f)
                                                            CustomerLoginMode.EMAIL_OTP -> Color(0xFFA855F7).copy(alpha = 0.2f)
                                                            CustomerLoginMode.USER_ID_BOTH -> OneClickOrange.copy(alpha = 0.2f)
                                                        },
                                                        shape = RoundedCornerShape(8.dp)
                                                    ),
                                                contentAlignment = Alignment.Center
                                            ) {
                                                Icon(
                                                    imageVector = when (mode) {
                                                        CustomerLoginMode.WHATSAPP_OTP -> Icons.Filled.PhoneAndroid
                                                        CustomerLoginMode.MOBILE_SMS -> Icons.Filled.PhoneAndroid
                                                        CustomerLoginMode.EMAIL_OTP -> Icons.Filled.Email
                                                        CustomerLoginMode.USER_ID_BOTH -> Icons.Filled.VerifiedUser
                                                    },
                                                    contentDescription = null,
                                                    tint = when (mode) {
                                                        CustomerLoginMode.WHATSAPP_OTP -> Color(0xFF4ADE80)
                                                        CustomerLoginMode.MOBILE_SMS -> Color(0xFF38BDF8)
                                                        CustomerLoginMode.EMAIL_OTP -> Color(0xFFC084FC)
                                                        CustomerLoginMode.USER_ID_BOTH -> OneClickOrangeBright
                                                    },
                                                    modifier = Modifier.size(15.dp)
                                                )
                                            }
                                            Column(
                                                modifier = Modifier.weight(1f),
                                                verticalArrangement = Arrangement.spacedBy(1.dp)
                                            ) {
                                                Text(
                                                    text = label,
                                                    fontSize = 11.sp,
                                                    fontWeight = FontWeight.Bold,
                                                    color = Color.White,
                                                    maxLines = 1,
                                                    overflow = TextOverflow.Ellipsis
                                                )
                                                Text(
                                                    text = desc,
                                                    fontSize = 9.sp,
                                                    color = PortalMuted,
                                                    maxLines = 1,
                                                    overflow = TextOverflow.Ellipsis
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }

                    // Input Field Label + Dark Input Box (always empty until typed)
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text(
                            text = when (selectedMode) {
                                CustomerLoginMode.USER_ID_BOTH -> "Customer User ID, Mobile, or Tracking ID"
                                CustomerLoginMode.WHATSAPP_OTP -> "Registered 10-Digit Mobile Number (WhatsApp)"
                                CustomerLoginMode.EMAIL_OTP -> "Registered Email Address (or User ID)"
                                CustomerLoginMode.MOBILE_SMS -> "Registered 10-Digit Mobile Number (SMS)"
                            },
                            style = MaterialTheme.typography.labelMedium,
                            fontWeight = FontWeight.Bold,
                            color = Color.White
                        )

                        OutlinedTextField(
                            value = identifierInput,
                            onValueChange = { raw ->
                                identifierInput = if (selectedMode == CustomerLoginMode.MOBILE_SMS || selectedMode == CustomerLoginMode.WHATSAPP_OTP) {
                                    raw.filter { it.isDigit() || it == '+' || it == ' ' }.take(15)
                                } else {
                                    raw
                                }
                            },
                            placeholder = {
                                Text(
                                    text = when (selectedMode) {
                                        CustomerLoginMode.USER_ID_BOTH -> "Enter User ID, Mobile, or Tracking ID"
                                        CustomerLoginMode.WHATSAPP_OTP -> "Enter 10-digit mobile number"
                                        CustomerLoginMode.EMAIL_OTP -> "Enter registered email address"
                                        CustomerLoginMode.MOBILE_SMS -> "Enter 10-digit mobile number"
                                    },
                                    color = PortalMuted.copy(alpha = 0.72f),
                                    fontSize = 13.sp
                                )
                            },
                            leadingIcon = {
                                Icon(
                                    imageVector = when (selectedMode) {
                                        CustomerLoginMode.USER_ID_BOTH -> Icons.Filled.Person
                                        CustomerLoginMode.WHATSAPP_OTP -> Icons.Filled.PhoneAndroid
                                        CustomerLoginMode.EMAIL_OTP -> Icons.Filled.Email
                                        CustomerLoginMode.MOBILE_SMS -> Icons.Filled.PhoneAndroid
                                    },
                                    contentDescription = null,
                                    tint = PortalMuted,
                                    modifier = Modifier.size(18.dp)
                                )
                            },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(
                                keyboardType = when (selectedMode) {
                                    CustomerLoginMode.EMAIL_OTP -> KeyboardType.Email
                                    CustomerLoginMode.MOBILE_SMS, CustomerLoginMode.WHATSAPP_OTP -> KeyboardType.Phone
                                    CustomerLoginMode.USER_ID_BOTH -> KeyboardType.Text
                                }
                            ),
                            shape = RoundedCornerShape(12.dp),
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedContainerColor = PortalInnerBg,
                                unfocusedContainerColor = PortalInnerBg,
                                focusedBorderColor = OneClickOrangeBright,
                                unfocusedBorderColor = PortalBorder,
                                focusedTextColor = Color.White,
                                unfocusedTextColor = Color.White,
                                cursorColor = OneClickOrangeBright
                            ),
                            modifier = Modifier
                                .fillMaxWidth()
                                .testTag("customer_portal_identifier_input")
                        )

                        Text(
                            text = when (selectedMode) {
                                CustomerLoginMode.USER_ID_BOTH ->
                                    "Works for all registered fiber subscribers & new booking applicants."
                                CustomerLoginMode.WHATSAPP_OTP ->
                                    "Sends instant OTP directly to your WhatsApp via MSG91 widget."
                                CustomerLoginMode.EMAIL_OTP ->
                                    "Sends a 6-digit verification code to your registered account email."
                                CustomerLoginMode.MOBILE_SMS ->
                                    "Sends a verification code to your registered mobile."
                            },
                            fontSize = 11.sp,
                            color = PortalMuted
                        )
                    }

                    if (portalState.errorMessage != null) {
                        Surface(
                            color = PortalErrorRed.copy(alpha = 0.14f),
                            shape = RoundedCornerShape(10.dp),
                            border = BorderStroke(1.dp, PortalErrorRed.copy(alpha = 0.4f)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(
                                text = portalState.errorMessage,
                                style = MaterialTheme.typography.bodySmall,
                                color = Color(0xFFFCA5A5),
                                modifier = Modifier.padding(10.dp)
                            )
                        }
                    }

                    // Bright Orange Gradient Primary Action Button
                    val ctaBrush = Brush.horizontalGradient(
                        listOf(Color(0xFFFF6900), Color(0xFFFF8A00))
                    )
                    Button(
                        onClick = { handleCustomerLookup() },
                        enabled = !portalState.isLoading && verifyState !is VerificationState.Scanning && verifyState !is VerificationState.Success,
                        shape = RoundedCornerShape(12.dp),
                        contentPadding = PaddingValues(0.dp),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = Color.Transparent,
                            disabledContainerColor = PortalBorder
                        ),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(50.dp)
                            .testTag("customer_portal_send_otp_btn")
                    ) {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(50.dp)
                                .background(
                                    brush = ctaBrush,
                                    shape = RoundedCornerShape(12.dp)
                                ),
                            contentAlignment = Alignment.Center
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.Center
                            ) {
                                if (portalState.isLoading) {
                                    CircularProgressIndicator(
                                        color = Color.White,
                                        strokeWidth = 2.dp,
                                        modifier = Modifier.size(18.dp)
                                    )
                                    Spacer(Modifier.width(8.dp))
                                    Text(
                                        text = "Finding Account & Sending OTP...",
                                        color = Color.White,
                                        fontWeight = FontWeight.ExtraBold,
                                        fontSize = 14.sp
                                    )
                                } else {
                                    Icon(
                                        imageVector = when (selectedMode) {
                                            CustomerLoginMode.MOBILE_SMS, CustomerLoginMode.WHATSAPP_OTP -> Icons.Filled.PhoneAndroid
                                            else -> Icons.Filled.MarkEmailRead
                                        },
                                        contentDescription = null,
                                        tint = Color.White,
                                        modifier = Modifier.size(18.dp)
                                    )
                                    Spacer(Modifier.width(8.dp))
                                    Text(
                                        text = when (selectedMode) {
                                            CustomerLoginMode.USER_ID_BOTH -> "Send OTP (All Channels)"
                                            CustomerLoginMode.WHATSAPP_OTP -> "Send WhatsApp OTP"
                                            CustomerLoginMode.EMAIL_OTP -> "Send Email OTP"
                                            CustomerLoginMode.MOBILE_SMS -> "Send Mobile OTP"
                                        },
                                        color = Color.White,
                                        fontWeight = FontWeight.ExtraBold,
                                        fontSize = 14.sp
                                    )
                                }
                            }
                        }
                    }

                    when (verifyState) {
                        is VerificationState.Scanning -> {
                            Spacer(modifier = Modifier.height(8.dp))
                            Column(
                                modifier = Modifier.fillMaxWidth(),
                                verticalArrangement = Arrangement.spacedBy(8.dp),
                                horizontalAlignment = Alignment.CenterHorizontally
                            ) {
                                Box(
                                    modifier = Modifier
                                        .size(32.dp)
                                        .background(color = Color(0xFF38BDF8).copy(alpha = 0.2f), shape = CircleShape),
                                    contentAlignment = Alignment.Center
                                ) {
                                    CircularProgressIndicator(
                                        color = Color(0xFF38BDF8),
                                        strokeWidth = 2.dp,
                                        modifier = Modifier.size(20.dp)
                                    )
                                }
                                LinearProgressIndicator(
                                    progress = { (11 - secondsRemaining) / 10f },
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(5.dp)
                                        .clip(RoundedCornerShape(3.dp)),
                                    color = Color(0xFF38BDF8),
                                    trackColor = Color(0xFF1E293B)
                                )
                                Text(
                                    text = "Verifying Credentials... (${secondsRemaining}s)",
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = Color(0xFF38BDF8),
                                    textAlign = TextAlign.Center
                                )
                            }
                        }
                        is VerificationState.Success -> {
                            Spacer(modifier = Modifier.height(8.dp))
                            Column(
                                modifier = Modifier.fillMaxWidth(),
                                verticalArrangement = Arrangement.spacedBy(8.dp),
                                horizontalAlignment = Alignment.CenterHorizontally
                            ) {
                                Box(
                                    modifier = Modifier
                                        .size(32.dp)
                                        .background(color = Color(0xFF22C55E).copy(alpha = 0.2f), shape = CircleShape),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Icon(
                                        imageVector = Icons.Outlined.CheckCircle,
                                        contentDescription = "Verified",
                                        tint = Color(0xFF22C55E),
                                        modifier = Modifier.size(20.dp)
                                    )
                                }
                                Text(
                                    text = "Verified!",
                                    fontSize = 13.sp,
                                    fontWeight = FontWeight.ExtraBold,
                                    color = Color(0xFF22C55E),
                                    textAlign = TextAlign.Center
                                )
                            }
                        }
                        is VerificationState.Error -> {
                            Spacer(modifier = Modifier.height(8.dp))
                            Column(
                                modifier = Modifier.fillMaxWidth(),
                                verticalArrangement = Arrangement.spacedBy(8.dp),
                                horizontalAlignment = Alignment.CenterHorizontally
                            ) {
                                Box(
                                    modifier = Modifier
                                        .size(32.dp)
                                        .background(color = Color(0xFFEF4444).copy(alpha = 0.2f), shape = CircleShape),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Icon(
                                        imageVector = Icons.Outlined.WarningAmber,
                                        contentDescription = "Error",
                                        tint = Color(0xFFEF4444),
                                        modifier = Modifier.size(20.dp)
                                    )
                                }
                                Text(
                                    text = "Incorrect Password / Credentials",
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = Color(0xFFFCA5A5),
                                    textAlign = TextAlign.Center
                                )
                            }
                        }
                        else -> Unit
                    }

                    // Bottom Website-Exact Security Verification Card
                    Surface(
                        color = PortalInnerBg.copy(alpha = 0.85f),
                        shape = RoundedCornerShape(12.dp),
                        border = BorderStroke(1.dp, PortalBorder),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier.padding(12.dp),
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                            verticalAlignment = Alignment.Top
                        ) {
                            Icon(
                                imageVector = Icons.Filled.VerifiedUser,
                                contentDescription = "Verified Access",
                                tint = PortalGreen,
                                modifier = Modifier
                                    .padding(top = 2.dp)
                                    .size(18.dp)
                            )
                            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                Text(
                                    text = "Verified Registered Customer Access Only",
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = Color.White
                                )
                                Text(
                                    text = "OTP is sent securely only to the registered email / mobile stored on your OneClick account (masked for privacy).",
                                    fontSize = 11.sp,
                                    color = PortalMuted,
                                    lineHeight = 16.sp
                                )
                            }
                        }
                    }

                    Text(
                        text = "App Version: ${BuildConfig.INSTALLED_VERSION_LABEL}",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = PortalMuted,
                        modifier = Modifier
                            .align(Alignment.CenterHorizontally)
                            .testTag("customer_login_app_version_footer")
                    )
                }

                CustomerPortalStep.VERIFY_OTP -> {
                    val account = portalState.pendingCustomer
                    Surface(
                        color = PortalSubCardBg,
                        shape = RoundedCornerShape(12.dp),
                        border = BorderStroke(1.dp, PortalBorder),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(
                            modifier = Modifier.padding(12.dp),
                            verticalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Text(
                                text = "Account Found: ${account?.fullName.orEmpty()}",
                                style = MaterialTheme.typography.labelLarge,
                                fontWeight = FontWeight.ExtraBold,
                                color = Color.White
                            )
                            Text(
                                text = "User ID: ${account?.customerId.orEmpty()}",
                                fontSize = 11.sp,
                                fontFamily = MonoFontFamily,
                                color = PortalCyan
                            )
                            val targets = portalState.maskedDeliverySummary.ifBlank {
                                buildList {
                                    if (!account?.email.isNullOrBlank()) {
                                        add("Email: ${OneClickBackendClient.maskEmail(account?.email.orEmpty())}")
                                    }
                                    if (!account?.mobileNumber.isNullOrBlank()) {
                                        add("Mobile: ${OneClickBackendClient.maskMobile(account?.mobileNumber.orEmpty())}")
                                    }
                                }.joinToString("  •  ")
                            }
                            if (targets.isNotBlank()) {
                                Text(
                                    text = targets,
                                    fontSize = 11.sp,
                                    color = PortalMuted
                                )
                            }
                        }
                    }

                    if (portalState.infoMessage != null) {
                        Surface(
                            color = PortalGreen.copy(alpha = 0.14f),
                            shape = RoundedCornerShape(10.dp),
                            border = BorderStroke(1.dp, PortalGreen.copy(alpha = 0.35f)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(
                                text = portalState.infoMessage,
                                style = MaterialTheme.typography.bodySmall,
                                color = Color(0xFF86EFAC),
                                fontWeight = FontWeight.SemiBold,
                                modifier = Modifier.padding(10.dp)
                            )
                        }
                    }

                    if (portalState.errorMessage != null) {
                        Surface(
                            color = PortalErrorRed.copy(alpha = 0.14f),
                            shape = RoundedCornerShape(10.dp),
                            border = BorderStroke(1.dp, PortalErrorRed.copy(alpha = 0.4f)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(
                                text = portalState.errorMessage,
                                style = MaterialTheme.typography.bodySmall,
                                color = Color(0xFFFCA5A5),
                                modifier = Modifier.padding(10.dp)
                            )
                        }
                    }

                    OutlinedTextField(
                        value = otpInput,
                        onValueChange = { otpInput = it.filter(Char::isDigit).take(6) },
                        label = { Text("Enter 4 or 6-Digit OTP *", color = PortalMuted) },
                        placeholder = { Text("4 or 6-digit verification code", color = PortalMuted.copy(alpha = 0.65f)) },
                        leadingIcon = {
                            Icon(
                                imageVector = Icons.Filled.Key,
                                contentDescription = null,
                                tint = OneClickOrangeBright,
                                modifier = Modifier.size(18.dp)
                            )
                        },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        shape = RoundedCornerShape(12.dp),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedContainerColor = PortalInnerBg,
                            unfocusedContainerColor = PortalInnerBg,
                            focusedBorderColor = OneClickOrangeBright,
                            unfocusedBorderColor = PortalBorder,
                            focusedTextColor = Color.White,
                            unfocusedTextColor = Color.White,
                            cursorColor = OneClickOrangeBright
                        ),
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("customer_portal_otp_input")
                    )

                    Button(
                        onClick = { handleCustomerVerifyOtp() },
                        enabled = !portalState.isLoading && verifyState !is VerificationState.Scanning && verifyState !is VerificationState.Success,
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = OneClickOrange),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(50.dp)
                            .testTag("customer_portal_verify_otp_btn")
                    ) {
                        if (portalState.isLoading) {
                            CircularProgressIndicator(
                                color = Color.White,
                                strokeWidth = 2.dp,
                                modifier = Modifier.size(18.dp)
                            )
                            Spacer(Modifier.width(8.dp))
                            Text("Verifying OTP...", fontWeight = FontWeight.Bold, color = Color.White)
                        } else {
                            Text("Verify OTP & Open Dashboard", fontWeight = FontWeight.ExtraBold, color = Color.White)
                        }
                    }

                    when (verifyState) {
                        is VerificationState.Scanning -> {
                            Spacer(modifier = Modifier.height(8.dp))
                            Column(
                                modifier = Modifier.fillMaxWidth(),
                                verticalArrangement = Arrangement.spacedBy(8.dp),
                                horizontalAlignment = Alignment.CenterHorizontally
                            ) {
                                Box(
                                    modifier = Modifier
                                        .size(32.dp)
                                        .background(color = Color(0xFF38BDF8).copy(alpha = 0.2f), shape = CircleShape),
                                    contentAlignment = Alignment.Center
                                ) {
                                    CircularProgressIndicator(
                                        color = Color(0xFF38BDF8),
                                        strokeWidth = 2.dp,
                                        modifier = Modifier.size(20.dp)
                                    )
                                }
                                LinearProgressIndicator(
                                    progress = { (11 - secondsRemaining) / 10f },
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(5.dp)
                                        .clip(RoundedCornerShape(3.dp)),
                                    color = Color(0xFF38BDF8),
                                    trackColor = Color(0xFF1E293B)
                                )
                                Text(
                                    text = "Verifying Credentials... (${secondsRemaining}s)",
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = Color(0xFF38BDF8),
                                    textAlign = TextAlign.Center
                                )
                            }
                        }
                        is VerificationState.Success -> {
                            Spacer(modifier = Modifier.height(8.dp))
                            Column(
                                modifier = Modifier.fillMaxWidth(),
                                verticalArrangement = Arrangement.spacedBy(8.dp),
                                horizontalAlignment = Alignment.CenterHorizontally
                            ) {
                                Box(
                                    modifier = Modifier
                                        .size(32.dp)
                                        .background(color = Color(0xFF22C55E).copy(alpha = 0.2f), shape = CircleShape),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Icon(
                                        imageVector = Icons.Outlined.CheckCircle,
                                        contentDescription = "Verified",
                                        tint = Color(0xFF22C55E),
                                        modifier = Modifier.size(20.dp)
                                    )
                                }
                                Text(
                                    text = "Verified!",
                                    fontSize = 13.sp,
                                    fontWeight = FontWeight.ExtraBold,
                                    color = Color(0xFF22C55E),
                                    textAlign = TextAlign.Center
                                )
                            }
                        }
                        is VerificationState.Error -> {
                            Spacer(modifier = Modifier.height(8.dp))
                            Column(
                                modifier = Modifier.fillMaxWidth(),
                                verticalArrangement = Arrangement.spacedBy(8.dp),
                                horizontalAlignment = Alignment.CenterHorizontally
                            ) {
                                Box(
                                    modifier = Modifier
                                        .size(32.dp)
                                        .background(color = Color(0xFFEF4444).copy(alpha = 0.2f), shape = CircleShape),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Icon(
                                        imageVector = Icons.Outlined.WarningAmber,
                                        contentDescription = "Error",
                                        tint = Color(0xFFEF4444),
                                        modifier = Modifier.size(20.dp)
                                    )
                                }
                                Text(
                                    text = "Incorrect Password / Credentials",
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = Color(0xFFFCA5A5),
                                    textAlign = TextAlign.Center
                                )
                            }
                        }
                        else -> Unit
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        TextButton(
                            onClick = { onResendOtp(activity) },
                            enabled = !portalState.isLoading,
                            modifier = Modifier.heightIn(min = 48.dp)
                        ) {
                            Text("Resend OTP", color = OneClickOrangeBright, fontWeight = FontWeight.Bold)
                        }
                        TextButton(
                            onClick = {
                                otpInput = ""
                                onResetStep()
                            },
                            modifier = Modifier.heightIn(min = 48.dp)
                        ) {
                            Text("Change Account", color = PortalCyan, fontWeight = FontWeight.SemiBold)
                        }
                    }
                }

                CustomerPortalStep.AUTHENTICATED -> Unit
            }
        }
    }
}

@Composable
private fun AuthenticatedCustomerDashboardCard(
    portalState: CustomerPortalUiState,
    alerts: List<PushAlert>,
    selectedLanguage: AlertLanguage,
    onSelectLanguage: (AlertLanguage) -> Unit,
    onLogout: () -> Unit,
    onRenewPlan: (planName: String, amount: Double, speedMbps: Int, days: Int) -> Unit,
    onOpenFullPortal: () -> Unit = {},
    onShowMessage: (String) -> Unit
) {
    val context = LocalContext.current
    val customer = portalState.authenticatedCustomer ?: return

    Card(
        shape = RoundedCornerShape(22.dp),
        colors = CardDefaults.cardColors(containerColor = OneClickWhite),
        border = BorderStroke(1.5.dp, OneClickDeepNavy.copy(alpha = 0.22f)),
        modifier = Modifier
            .fillMaxWidth()
            .testTag("customer_portal_authenticated_card")
    ) {
        Column(
            modifier = Modifier.padding(18.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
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
                            text = "My OneClick Profile",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.ExtraBold,
                            color = OneClickDeepNavy
                        )
                        Text(
                            text = "Live Synced Subscriber Dashboard",
                            style = MaterialTheme.typography.bodySmall,
                            color = OneClickTextMuted
                        )
                    }
                }

                TextButton(
                    onClick = onLogout,
                    modifier = Modifier
                        .heightIn(min = 48.dp)
                        .testTag("customer_portal_logout_btn")
                ) {
                    Icon(
                        imageVector = Icons.AutoMirrored.Filled.Logout,
                        contentDescription = "Logout",
                        tint = OneClickDeepNavy,
                        modifier = Modifier.size(16.dp)
                    )
                    Spacer(Modifier.width(4.dp))
                    Text("Logout", fontWeight = FontWeight.Bold, color = OneClickDeepNavy)
                }
            }

            // Live Subscriber Identity & Active Plan Summary Card
            Surface(
                color = PortalCardBg,
                shape = RoundedCornerShape(16.dp),
                border = BorderStroke(1.dp, PortalBorder),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = customer.fullName,
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.ExtraBold,
                                color = Color.White
                            )
                            Text(
                                text = "User ID: ${customer.customerId}  •  ${customer.mobileNumber}",
                                style = MaterialTheme.typography.bodySmall,
                                color = Color(0xFF93C5FD)
                            )
                            if (customer.email.isNotBlank()) {
                                Text(
                                    text = customer.email,
                                    fontSize = 11.sp,
                                    color = PortalMuted
                                )
                            }
                        }
                        val isExpired = customer.status.contains("expire", ignoreCase = true) ||
                            customer.status.contains("suspend", ignoreCase = true)
                        Surface(
                            color = if (isExpired) Color(0xFFEF4444).copy(alpha = 0.22f) else PortalGreen.copy(alpha = 0.22f),
                            shape = RoundedCornerShape(50)
                        ) {
                            Text(
                                text = customer.status.uppercase(Locale.ENGLISH),
                                color = if (isExpired) Color(0xFFFCA5A5) else Color(0xFF4ADE80),
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                            )
                        }
                    }

                    if (customer.address.isNotBlank()) {
                        Row(
                            verticalAlignment = Alignment.Top,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Filled.LocationOn,
                                contentDescription = null,
                                tint = OneClickOrangeBright,
                                modifier = Modifier
                                    .padding(top = 1.dp)
                                    .size(14.dp)
                            )
                            Text(
                                text = customer.address,
                                fontSize = 11.sp,
                                color = PortalMuted,
                                lineHeight = 15.sp
                            )
                        }
                    }

                    HorizontalDivider(color = Color.White.copy(alpha = 0.14f))

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text("ACTIVE PLAN", fontSize = 10.sp, color = PortalMuted, fontWeight = FontWeight.Bold)
                            Text(
                                text = customer.activePlan.ifBlank { "${customer.speedMbps} Mbps Fiber" },
                                style = MaterialTheme.typography.titleSmall,
                                fontWeight = FontWeight.Bold,
                                color = Color.White
                            )
                        }
                        Column(horizontalAlignment = Alignment.End) {
                            Text("EXPIRY DATE", fontSize = 10.sp, color = PortalMuted, fontWeight = FontWeight.Bold)
                            Text(
                                text = customer.expiryDate.ifBlank { "Active" },
                                style = MaterialTheme.typography.titleSmall.copy(fontFamily = MonoFontFamily),
                                fontWeight = FontWeight.Bold,
                                color = OneClickOrangeBright
                            )
                        }
                    }

                    Button(
                        onClick = onOpenFullPortal,
                        shape = RoundedCornerShape(10.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = OneClickOrange),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(48.dp)
                            .testTag("customer_portal_open_full_btn")
                    ) {
                        Icon(Icons.Filled.VerifiedUser, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Open Full Customer Portal", fontWeight = FontWeight.ExtraBold)
                    }

                    OutlinedButton(
                        onClick = {
                            onRenewPlan(
                                customer.activePlan.ifBlank { "${customer.speedMbps.takeIf { it > 0 } ?: 100} Mbps Unlimited Fiber" },
                                650.0,
                                customer.speedMbps.takeIf { it > 0 } ?: 100,
                                30
                            )
                        },
                        shape = RoundedCornerShape(10.dp),
                        border = BorderStroke(1.dp, OneClickOrangeBright),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(48.dp)
                            .testTag("customer_portal_quick_renew_btn")
                    ) {
                        Icon(Icons.Filled.Payment, contentDescription = null, tint = OneClickOrangeBright, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Quick Renew Active Plan", fontWeight = FontWeight.Bold, color = OneClickOrangeBright)
                    }
                }
            }

            // Bills & Receipts Section
            Text(
                text = "Your Bills & Receipts (${customer.bills.size})",
                style = MaterialTheme.typography.titleSmall,
                fontWeight = FontWeight.Bold,
                color = OneClickDeepNavy
            )
            if (customer.bills.isEmpty()) {
                Text(
                    text = "No past invoices synced yet. Any UPI renewal or booking receipt will appear here automatically.",
                    style = MaterialTheme.typography.bodySmall,
                    color = OneClickTextMuted
                )
            } else {
                customer.bills.forEach { bill ->
                    Surface(
                        color = OneClickLightBg,
                        shape = RoundedCornerShape(12.dp),
                        border = BorderStroke(1.dp, OneClickBorderLight),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier.padding(12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(bill.planName, fontWeight = FontWeight.Bold, color = OneClickDeepNavy, fontSize = 13.sp)
                                Text(
                                    text = "${bill.invoiceNumber} • ${bill.billingDate} • ₹${bill.amount.toInt()}",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = OneClickTextMuted
                                )
                            }
                            OutlinedButton(
                                onClick = {
                                    generateAndShareInvoicePdf(
                                        context = context,
                                        invoiceNumber = bill.invoiceNumber,
                                        customerName = customer.fullName,
                                        planName = bill.planName,
                                        amount = bill.amount,
                                        statusLabel = bill.status,
                                        utrOrPeriod = bill.utrNumber.ifBlank { bill.billingDate },
                                        onError = onShowMessage
                                    )
                                },
                                shape = RoundedCornerShape(8.dp),
                                contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
                                modifier = Modifier.heightIn(min = 48.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Filled.PictureAsPdf,
                                    contentDescription = "Download Bill PDF",
                                    tint = OneClickOrange,
                                    modifier = Modifier.size(16.dp)
                                )
                                Spacer(Modifier.width(4.dp))
                                Text("PDF", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                }
            }

            // Live Service Alerts (Trilingual EN / HI / MR)
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Icon(Icons.Filled.Campaign, contentDescription = null, tint = OneClickOrange, modifier = Modifier.size(18.dp))
                    Text("Live Service Alerts", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = OneClickDeepNavy)
                }
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    AlertLanguage.entries.forEach { lang ->
                        val active = lang == selectedLanguage
                        Surface(
                            onClick = { onSelectLanguage(lang) },
                            color = if (active) OneClickOrange else OneClickLightBg,
                            shape = RoundedCornerShape(8.dp),
                            border = BorderStroke(1.dp, if (active) OneClickOrange else OneClickBorderLight),
                            modifier = Modifier.heightIn(min = 48.dp)
                        ) {
                            Box(
                                contentAlignment = Alignment.Center,
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                            ) {
                                Text(
                                    text = lang.shortLabel,
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = if (active) Color.White else OneClickDeepNavy
                                )
                            }
                        }
                    }
                }
            }

            alerts.take(3).forEach { alert ->
                Surface(
                    color = Color(0xFFFFF7ED),
                    shape = RoundedCornerShape(12.dp),
                    border = BorderStroke(1.dp, OneClickOrange.copy(alpha = 0.28f)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text(
                            text = alert.localizedTitle(selectedLanguage),
                            fontWeight = FontWeight.Bold,
                            color = OneClickDeepNavy,
                            fontSize = 13.sp
                        )
                        Text(
                            text = alert.localizedBody(selectedLanguage),
                            style = MaterialTheme.typography.bodySmall,
                            color = OneClickTextPrimary
                        )
                    }
                }
            }
        }
    }
}
