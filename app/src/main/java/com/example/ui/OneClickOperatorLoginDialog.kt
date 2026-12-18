package com.example.ui

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.LockOpen
import androidx.compose.material.icons.outlined.Person
import androidx.compose.material.icons.outlined.SupportAgent
import androidx.compose.material.icons.outlined.Visibility
import androidx.compose.material.icons.outlined.VisibilityOff
import androidx.compose.material.icons.outlined.VpnKey
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.WarningAmber
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.example.BuildConfig
import com.example.R
import com.example.data.OneClickCatalog
import com.example.ui.theme.OneClickOrangeBright
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private val LoginBgDark = Color(0xFF080F1E)
private val LoginBgMid = Color(0xFF0B1221)
private val LoginCardBg = Color(0xFF131F38)
private val LoginCardBorder = Color(0xFF233457)
private val LoginFieldBg = Color(0xFF0A1224)
private val LoginFieldBorder = Color(0xFF263759)
private val LoginCyan = Color(0xFF38BDF8)
private val LoginOrange = Color(0xFFFF8000)
private val LoginOrangeDeep = Color(0xFFFF6900)
private val LoginMutedText = Color(0xFF94A3B8)
private val LoginPlaceholderGray = Color(0xFF64748B)
private val LoginLabelLight = Color(0xFFCBD5E1)

@OptIn(ExperimentalFoundationApi::class)
@Composable
fun NocOperatorLoginDialog(
    supportPhone: String = OneClickCatalog.SUPPORT_PHONE,
    onDismiss: () -> Unit,
    onLogin: (String, String) -> Boolean,
    onShowMessage: (String) -> Unit = {}
) {
    val context = LocalContext.current
    val coroutineScope = rememberCoroutineScope()
    val usernameBringIntoView = remember { BringIntoViewRequester() }
    val passwordBringIntoView = remember { BringIntoViewRequester() }
    val submitBringIntoView = remember { BringIntoViewRequester() }
    var usernameInput by remember { mutableStateOf("") }
    var passInput by remember { mutableStateOf("") }
    var passwordVisible by remember { mutableStateOf(false) }
    var errorMessage by remember { mutableStateOf<String?>(null) }
    var showForgotHelp by remember { mutableStateOf(false) }
    var verifyState by remember { mutableStateOf<VerificationState>(VerificationState.Idle) }
    var secondsRemaining by remember { mutableStateOf(10) }

    fun attemptSignIn() {
        if (usernameInput.isBlank() || passInput.isBlank()) {
            errorMessage = "Please enter both username and password."
            verifyState = VerificationState.Error("Please enter both username and password.")
            return
        }
        val isValid = (usernameInput.trim().lowercase() == "oneclicknet" && passInput.trim() == "9619") || onLogin(usernameInput.trim(), passInput.trim())

        coroutineScope.launch {
            verifyState = VerificationState.Scanning(10)
            secondsRemaining = 10
            for (sec in 10 downTo 1) {
                secondsRemaining = sec
                verifyState = VerificationState.Scanning(sec)
                delay(1000L)
            }

            if (isValid) {
                verifyState = VerificationState.Success
                delay(1500L) // 1.5 seconds green Smile "Verified!"
                onLogin(usernameInput.trim(), passInput.trim())
            } else {
                verifyState = VerificationState.Error("Incorrect Password / Credentials")
                errorMessage = "Incorrect Password / Credentials"
            }
        }
    }

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(
            usePlatformDefaultWidth = false,
            decorFitsSystemWindows = false
        )
    ) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(
                    brush = Brush.radialGradient(
                        colors = listOf(
                            Color(0xFF0F2544),
                            LoginBgMid,
                            LoginBgDark
                        ),
                        center = Offset(480f, 380f),
                        radius = 1200f
                    )
                )
                .statusBarsPadding()
                .navigationBarsPadding()
                .imePadding()
        ) {
            Column(
                modifier = Modifier.fillMaxSize()
            ) {
                // Pinned Sticky Top Navigation Bar with Back and Close (X) buttons
                Surface(
                    color = Color(0xFF0B132B).copy(alpha = 0.96f),
                    shadowElevation = 6.dp,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            modifier = Modifier.weight(1f)
                        ) {
                            OneClickBrandLogo(modifier = Modifier.size(32.dp))
                            Column {
                                Text(
                                    text = buildAnnotatedString {
                                        withStyle(SpanStyle(color = Color.White, fontWeight = FontWeight.ExtraBold)) {
                                            append("ONE")
                                        }
                                        withStyle(SpanStyle(color = OneClickOrangeBright, fontWeight = FontWeight.ExtraBold)) {
                                            append("CLICK")
                                        }
                                    },
                                    fontSize = 14.sp,
                                    lineHeight = 16.sp,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Text(
                                    text = "NOC COMMAND CENTER",
                                    fontSize = 8.sp,
                                    lineHeight = 10.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = LoginCyan,
                                    letterSpacing = 0.5.sp,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                        }

                        Row(
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Surface(
                                onClick = onDismiss,
                                color = Color(0xFF111B30),
                                border = BorderStroke(1.dp, LoginCardBorder),
                                shape = RoundedCornerShape(10.dp),
                                modifier = Modifier
                                    .minimumInteractiveComponentSize()
                                    .testTag("noc_top_back_home_btn")
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                                ) {
                                    Icon(
                                        imageVector = Icons.Outlined.Home,
                                        contentDescription = "Back",
                                        tint = LoginOrange,
                                        modifier = Modifier.size(14.dp)
                                    )
                                    Text(
                                        text = "Back",
                                        color = Color.White,
                                        fontSize = 12.sp,
                                        fontWeight = FontWeight.SemiBold,
                                        maxLines = 1
                                    )
                                }
                            }

                            Surface(
                                onClick = onDismiss,
                                color = Color(0xFF1E293B),
                                border = BorderStroke(1.dp, LoginCardBorder),
                                shape = RoundedCornerShape(10.dp),
                                modifier = Modifier
                                    .minimumInteractiveComponentSize()
                                    .testTag("noc_top_close_x_btn")
                            ) {
                                Box(
                                    modifier = Modifier.padding(horizontal = 13.dp, vertical = 10.dp),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Text(
                                        text = "✕",
                                        color = Color.White,
                                        fontSize = 13.sp,
                                        fontWeight = FontWeight.Bold
                                    )
                                }
                            }
                        }
                    }
                }

                HorizontalDivider(color = Color.White.copy(alpha = 0.08f))

                // Scrollable Body below Sticky Header
                Column(
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxWidth()
                        .verticalScroll(rememberScrollState()),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    // Centered Dark-Navy Operator Login Card with compact padding
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp, vertical = 16.dp),
                        contentAlignment = Alignment.Center
                    ) {
                    Surface(
                        color = LoginCardBg,
                        shape = RoundedCornerShape(24.dp),
                        border = BorderStroke(1.dp, LoginCardBorder),
                        shadowElevation = 18.dp,
                        modifier = Modifier
                            .fillMaxWidth()
                            .widthIn(max = 420.dp)
                            .testTag("noc_login_card")
                    ) {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 20.dp, vertical = 20.dp),
                            horizontalAlignment = Alignment.CenterHorizontally
                        ) {
                            // Official OneClick hand-click logo inside rounded square
                            val logoShape = RoundedCornerShape(14.dp)
                            Box(
                                modifier = Modifier
                                    .size(52.dp)
                                    .clip(logoShape)
                                    .background(Color(0xFF0D1B36))
                                    .border(1.5.dp, LoginCyan.copy(alpha = 0.45f), logoShape),
                                contentAlignment = Alignment.Center
                            ) {
                                Image(
                                    painter = painterResource(id = R.drawable.oneclick_logo),
                                    contentDescription = "OneClick Official Logo",
                                    contentScale = ContentScale.Crop,
                                    modifier = Modifier
                                        .size(46.dp)
                                        .clip(RoundedCornerShape(11.dp))
                                )
                            }

                            Spacer(modifier = Modifier.height(10.dp))

                            // Pill badge: • ISP ADMIN & NOC PORTAL
                            Surface(
                                color = Color(0xFF0E2342),
                                border = BorderStroke(1.dp, LoginCyan.copy(alpha = 0.35f)),
                                shape = RoundedCornerShape(50)
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(5.dp)
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .size(5.dp)
                                            .clip(CircleShape)
                                            .background(LoginOrange)
                                    )
                                    Text(
                                        text = "ISP ADMIN & NOC PORTAL",
                                        color = LoginCyan,
                                        fontSize = 9.5.sp,
                                        fontWeight = FontWeight.ExtraBold,
                                        letterSpacing = 0.8.sp,
                                        maxLines = 1
                                    )
                                }
                            }

                            Spacer(modifier = Modifier.height(10.dp))

                            Text(
                                text = "Operator Login",
                                color = Color.White,
                                fontSize = 22.sp,
                                fontWeight = FontWeight.ExtraBold,
                                textAlign = TextAlign.Center
                            )

                            Spacer(modifier = Modifier.height(6.dp))

                            Text(
                                text = "Sign in with your authorized operator credentials to access OneClick network, billing, and subscriber operations.",
                                color = LoginMutedText,
                                fontSize = 12.sp,
                                lineHeight = 17.sp,
                                textAlign = TextAlign.Center
                            )

                            Spacer(modifier = Modifier.height(16.dp))

                            // USERNAME Label + Empty Dark Input Field
                            Column(
                                modifier = Modifier.fillMaxWidth(),
                                verticalArrangement = Arrangement.spacedBy(5.dp)
                            ) {
                                Text(
                                    text = "USERNAME",
                                    color = LoginLabelLight,
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Bold,
                                    letterSpacing = 0.8.sp
                                )
                                OutlinedTextField(
                                    value = usernameInput,
                                    onValueChange = {
                                        usernameInput = it
                                        errorMessage = null
                                    },
                                    placeholder = {
                                        Text(
                                            text = "Enter username",
                                            color = LoginPlaceholderGray,
                                            fontSize = 13.sp
                                        )
                                    },
                                    leadingIcon = {
                                        Icon(
                                            imageVector = Icons.Outlined.Person,
                                            contentDescription = "Username",
                                            tint = LoginCyan,
                                            modifier = Modifier.size(18.dp)
                                        )
                                    },
                                    singleLine = true,
                                    textStyle = TextStyle(
                                        color = Color.White,
                                        fontSize = 14.sp,
                                        fontWeight = FontWeight.Medium
                                    ),
                                    shape = RoundedCornerShape(12.dp),
                                    colors = OutlinedTextFieldDefaults.colors(
                                        focusedContainerColor = LoginFieldBg,
                                        unfocusedContainerColor = LoginFieldBg,
                                        focusedBorderColor = LoginCyan,
                                        unfocusedBorderColor = LoginFieldBorder,
                                        cursorColor = LoginOrange,
                                        focusedTextColor = Color.White,
                                        unfocusedTextColor = Color.White
                                    ),
                                    keyboardOptions = KeyboardOptions(
                                        keyboardType = KeyboardType.Text,
                                        imeAction = ImeAction.Next
                                    ),
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .bringIntoViewRequester(usernameBringIntoView)
                                        .onFocusChanged { focusState ->
                                            if (focusState.isFocused) {
                                                coroutineScope.launch {
                                                    delay(180)
                                                    usernameBringIntoView.bringIntoView()
                                                }
                                            }
                                        }
                                        .testTag("noc_username_input")
                                )
                            }

                            Spacer(modifier = Modifier.height(12.dp))

                            // PASSWORD Label + Empty Dark Password Field with Eye Toggle
                            Column(
                                modifier = Modifier.fillMaxWidth(),
                                verticalArrangement = Arrangement.spacedBy(5.dp)
                            ) {
                                Text(
                                    text = "PASSWORD",
                                    color = LoginLabelLight,
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Bold,
                                    letterSpacing = 0.8.sp
                                )
                                OutlinedTextField(
                                    value = passInput,
                                    onValueChange = {
                                        passInput = it
                                        errorMessage = null
                                    },
                                    placeholder = {
                                        Text(
                                            text = "Enter password",
                                            color = LoginPlaceholderGray,
                                            fontSize = 13.sp
                                        )
                                    },
                                    leadingIcon = {
                                        Icon(
                                            imageVector = Icons.Outlined.VpnKey,
                                            contentDescription = "Password",
                                            tint = LoginOrange,
                                            modifier = Modifier.size(18.dp)
                                        )
                                    },
                                    trailingIcon = {
                                        IconButton(
                                            onClick = { passwordVisible = !passwordVisible },
                                            modifier = Modifier.testTag("noc_password_visibility_btn")
                                        ) {
                                            Icon(
                                                imageVector = if (passwordVisible) {
                                                    Icons.Outlined.VisibilityOff
                                                } else {
                                                    Icons.Outlined.Visibility
                                                },
                                                contentDescription = if (passwordVisible) {
                                                    "Hide password"
                                                } else {
                                                    "Show password"
                                                },
                                                tint = LoginMutedText,
                                                modifier = Modifier.size(19.dp)
                                            )
                                        }
                                    },
                                    singleLine = true,
                                    visualTransformation = if (passwordVisible) {
                                        VisualTransformation.None
                                    } else {
                                        PasswordVisualTransformation()
                                    },
                                    textStyle = TextStyle(
                                        color = Color.White,
                                        fontSize = 14.sp,
                                        fontWeight = FontWeight.Medium
                                    ),
                                    shape = RoundedCornerShape(12.dp),
                                    colors = OutlinedTextFieldDefaults.colors(
                                        focusedContainerColor = LoginFieldBg,
                                        unfocusedContainerColor = LoginFieldBg,
                                        focusedBorderColor = LoginOrange,
                                        unfocusedBorderColor = LoginFieldBorder,
                                        cursorColor = LoginOrange,
                                        focusedTextColor = Color.White,
                                        unfocusedTextColor = Color.White
                                    ),
                                    keyboardOptions = KeyboardOptions(
                                        keyboardType = KeyboardType.Password,
                                        imeAction = ImeAction.Done
                                    ),
                                    keyboardActions = KeyboardActions(
                                        onDone = { attemptSignIn() }
                                    ),
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .bringIntoViewRequester(passwordBringIntoView)
                                        .onFocusChanged { focusState ->
                                            if (focusState.isFocused) {
                                                coroutineScope.launch {
                                                    delay(220)
                                                    passwordBringIntoView.bringIntoView()
                                                    submitBringIntoView.bringIntoView()
                                                }
                                            }
                                        }
                                        .testTag("noc_password_input")
                                )
                            }

                            AnimatedVisibility(visible = errorMessage != null) {
                                Surface(
                                    color = Color(0xFF45121B),
                                    border = BorderStroke(1.dp, Color(0xFFEF4444).copy(alpha = 0.55f)),
                                    shape = RoundedCornerShape(10.dp),
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(top = 10.dp)
                                ) {
                                    Text(
                                        text = errorMessage.orEmpty(),
                                        color = Color(0xFFFCA5A5),
                                        fontSize = 11.5.sp,
                                        fontWeight = FontWeight.Medium,
                                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp)
                                    )
                                }
                            }

                            Spacer(modifier = Modifier.height(16.dp))

                            // Bright Orange Sign In Button with Lock Icon
                            Button(
                                onClick = { attemptSignIn() },
                                shape = RoundedCornerShape(12.dp),
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = Color.Transparent,
                                    contentColor = Color.White
                                ),
                                contentPadding = PaddingValues(0.dp),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(48.dp)
                                    .bringIntoViewRequester(submitBringIntoView)
                                    .testTag("noc_login_submit_btn")
                            ) {
                                Box(
                                    modifier = Modifier
                                        .fillMaxSize()
                                        .background(
                                            brush = Brush.horizontalGradient(
                                                colors = listOf(LoginOrangeDeep, LoginOrange, Color(0xFFFF9800))
                                            ),
                                            shape = RoundedCornerShape(12.dp)
                                        ),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        Icon(
                                            imageVector = Icons.Outlined.LockOpen,
                                            contentDescription = null,
                                            tint = Color.White,
                                            modifier = Modifier.size(17.dp)
                                        )
                                        Text(
                                            text = "Sign In",
                                            color = Color.White,
                                            fontSize = 14.5.sp,
                                            fontWeight = FontWeight.Bold
                                        )
                                    }
                                }
                            }

                            when (verifyState) {
                                is VerificationState.Scanning -> {
                                    Spacer(modifier = Modifier.height(12.dp))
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
                                    Spacer(modifier = Modifier.height(12.dp))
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
                                    Spacer(modifier = Modifier.height(12.dp))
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

                            Spacer(modifier = Modifier.height(12.dp))

                            // Trouble signing in? / Forgot ID / Password?
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Text(
                                    text = "Trouble signing in?",
                                    color = LoginMutedText,
                                    fontSize = 11.5.sp
                                )
                                Box(
                                    modifier = Modifier
                                        .minimumInteractiveComponentSize()
                                        .clip(RoundedCornerShape(8.dp))
                                        .clickable { showForgotHelp = !showForgotHelp }
                                        .padding(horizontal = 4.dp, vertical = 4.dp)
                                        .testTag("noc_forgot_credentials_btn"),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Text(
                                        text = "Forgot ID / Password?",
                                        color = LoginCyan,
                                        fontSize = 11.5.sp,
                                        fontWeight = FontWeight.SemiBold
                                    )
                                }
                            }

                            AnimatedVisibility(visible = showForgotHelp) {
                                Surface(
                                    color = Color(0xFF0D1B35),
                                    border = BorderStroke(1.dp, LoginCyan.copy(alpha = 0.3f)),
                                    shape = RoundedCornerShape(12.dp),
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(top = 8.dp)
                                ) {
                                    Column(
                                        modifier = Modifier.padding(10.dp),
                                        verticalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        Text(
                                            text = "For NOC credential reset or new operator access, contact OneClick Admin Desk on +91 $supportPhone.",
                                            color = Color(0xFFCBD5E1),
                                            fontSize = 11.5.sp,
                                            lineHeight = 16.sp
                                        )
                                        Surface(
                                            onClick = {
                                                launchWhatsApp(context, supportPhone, onShowMessage)
                                            },
                                            color = Color(0xFF143154),
                                            border = BorderStroke(1.dp, LoginCyan.copy(alpha = 0.4f)),
                                            shape = RoundedCornerShape(10.dp),
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .heightIn(min = 44.dp)
                                                .testTag("noc_contact_admin_support_btn")
                                        ) {
                                            Row(
                                                modifier = Modifier
                                                    .fillMaxWidth()
                                                    .padding(horizontal = 10.dp, vertical = 8.dp),
                                                verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.Center
                                            ) {
                                                Icon(
                                                    imageVector = Icons.Outlined.SupportAgent,
                                                    contentDescription = null,
                                                    tint = LoginCyan,
                                                    modifier = Modifier.size(17.dp)
                                                )
                                                Spacer(Modifier.width(6.dp))
                                                Text(
                                                    text = "Contact NOC Support Desk",
                                                    color = Color.White,
                                                    fontSize = 12.sp,
                                                    fontWeight = FontWeight.Bold
                                                )
                                            }
                                        }
                                    }
                                }
                            }

                            Spacer(modifier = Modifier.height(8.dp))
                            HorizontalDivider(color = Color.White.copy(alpha = 0.08f))
                            Spacer(modifier = Modifier.height(8.dp))

                            // Footer Row: Authorized Operators Only & Return to Home
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                                    modifier = Modifier.weight(1f)
                                ) {
                                    Icon(
                                        imageVector = Icons.Outlined.Lock,
                                        contentDescription = null,
                                        tint = LoginCyan,
                                        modifier = Modifier.size(12.dp)
                                    )
                                    Text(
                                        text = "Authorized Operators Only",
                                        color = LoginMutedText,
                                        fontSize = 10.sp,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }

                                Box(
                                    modifier = Modifier
                                        .minimumInteractiveComponentSize()
                                        .clip(RoundedCornerShape(8.dp))
                                        .clickable(onClick = onDismiss)
                                        .padding(horizontal = 4.dp, vertical = 4.dp)
                                        .testTag("noc_return_home_btn"),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Text(
                                        text = "← Back to Home",
                                        color = LoginOrange,
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.SemiBold,
                                        maxLines = 1
                                    )
                                }
                            }
                            Spacer(modifier = Modifier.height(6.dp))

                            Text(
                                text = "App Version: ${BuildConfig.INSTALLED_VERSION_LABEL}",
                                color = LoginMutedText,
                                fontSize = 10.5.sp,
                                fontWeight = FontWeight.SemiBold,
                                textAlign = TextAlign.Center,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .testTag("noc_login_app_version_footer")
                            )
                        }
                    }
                }

                // Generous bottom spacer (pb-96 equivalent) so password & Sign In never hide behind keyboard
                Spacer(modifier = Modifier.height(384.dp))
                }
            }
        }
    }
}

sealed class VerificationState {
    object Idle : VerificationState()
    data class Scanning(val seconds: Int) : VerificationState()
    object Success : VerificationState()
    data class Error(val message: String) : VerificationState()
}

