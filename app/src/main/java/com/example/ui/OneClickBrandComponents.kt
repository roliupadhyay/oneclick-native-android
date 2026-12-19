package com.example.ui

import android.content.Context
import android.content.Intent
import android.graphics.Paint
import android.graphics.pdf.PdfDocument
import android.net.Uri
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.basicMarquee
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.OpenInNew
import androidx.compose.material.icons.filled.AccountCircle
import androidx.compose.material.icons.filled.AdminPanelSettings
import androidx.compose.material.icons.filled.Campaign
import androidx.compose.material.icons.filled.Chat
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.Menu
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.SystemUpdate
import androidx.compose.material.icons.filled.Verified
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material.icons.outlined.AccountCircle
import androidx.compose.material.icons.outlined.AddCircleOutline
import androidx.compose.material.icons.outlined.AdminPanelSettings
import androidx.compose.material.icons.outlined.Autorenew
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.Router
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.Share
import androidx.compose.material.icons.outlined.Tv
import androidx.compose.material.icons.outlined.Wifi
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.TextButton
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.core.content.FileProvider
import com.example.R
import com.example.data.AlertLanguage
import com.example.data.AppUpdateInfo
import com.example.data.OneClickCatalog
import com.example.data.PushAlert
import com.example.ui.theme.MonoFontFamily
import com.example.ui.theme.OneClickBorderLight
import com.example.ui.theme.OneClickDeepNavy
import com.example.ui.theme.OneClickOrange
import com.example.ui.theme.OneClickOrangeBright
import com.example.ui.theme.OneClickTextMuted
import com.example.ui.theme.OneClickWhatsAppGreen
import com.example.ui.theme.OneClickWhite
import java.io.File
import java.io.FileOutputStream

@Composable
fun OneClickBrandLogo(modifier: Modifier = Modifier) {
    val shape = RoundedCornerShape(10.dp)
    Image(
        painter = painterResource(id = R.drawable.oneclick_logo),
        contentDescription = "OneClick Internet Hand-Click Logo",
        contentScale = ContentScale.Crop,
        modifier = modifier
            .size(40.dp)
            .clip(shape)
            .border(1.dp, Color(0xFF38BDF8).copy(alpha = 0.55f), shape)
    )
}

@Composable
fun OneClickWebsiteTopBar(
    isAdminMode: Boolean,
    unreadAlertsCount: Int,
    onNotificationsClick: () -> Unit,
    onCustomerLoginClick: () -> Unit,
    onOperatorLoginClick: () -> Unit,
    onTrackAdminClick: () -> Unit,
    onMenuClick: () -> Unit
) {
    Surface(
        color = Color(0xFF0C1228),
        shadowElevation = 4.dp,
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(modifier = Modifier.statusBarsPadding()) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(start = 2.dp, end = 8.dp, top = 6.dp, bottom = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    IconButton(
                        onClick = onMenuClick,
                        modifier = Modifier.testTag("top_menu_hamburger_btn")
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Menu,
                            contentDescription = "Open Navigation Menu",
                            tint = Color.White,
                            modifier = Modifier.size(22.dp)
                        )
                    }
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
                            letterSpacing = 0.2.sp,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        Text(
                            text = if (isAdminMode) "OPERATOR ADMIN" else "INTERNET",
                            fontSize = 8.sp,
                            lineHeight = 10.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color(0xFF38BDF8),
                            letterSpacing = 0.5.sp,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }

                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(3.dp)
                ) {
                    IconButton(
                        onClick = onNotificationsClick,
                        modifier = Modifier.testTag("top_notifications_btn")
                    ) {
                        BadgedBox(
                            badge = {
                                if (unreadAlertsCount > 0) {
                                    Badge(containerColor = OneClickOrange) {
                                        Text(
                                            text = unreadAlertsCount.toString(),
                                            color = Color.White,
                                            fontSize = 9.sp
                                        )
                                    }
                                }
                            }
                        ) {
                            Icon(
                                imageVector = Icons.Filled.Notifications,
                                contentDescription = "Notifications & Alerts",
                                tint = Color.White,
                                modifier = Modifier.size(20.dp)
                            )
                        }
                    }

                    if (isAdminMode) {
                        Surface(
                            onClick = onTrackAdminClick,
                            color = OneClickOrange,
                            shape = RoundedCornerShape(50),
                            modifier = Modifier.testTag("top_exit_admin_btn")
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                Icon(Icons.Filled.AdminPanelSettings, contentDescription = null, tint = Color.White, modifier = Modifier.size(14.dp))
                                Text("Exit Admin", style = MaterialTheme.typography.labelSmall, color = Color.White, fontWeight = FontWeight.Bold, maxLines = 1)
                            }
                        }
                    } else {
                        Surface(
                            onClick = onCustomerLoginClick,
                            color = Color(0xFF16254D),
                            border = BorderStroke(1.dp, Color(0xFF38BDF8).copy(alpha = 0.4f)),
                            shape = RoundedCornerShape(50),
                            modifier = Modifier.testTag("top_customer_login_btn")
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 7.dp, vertical = 5.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(3.dp)
                            ) {
                                Icon(Icons.Filled.AccountCircle, contentDescription = null, tint = Color.White, modifier = Modifier.size(12.dp))
                                Text("Customer", style = MaterialTheme.typography.labelSmall, color = Color.White, fontWeight = FontWeight.Bold, fontSize = 10.5.sp, maxLines = 1)
                            }
                        }

                        Surface(
                            onClick = onOperatorLoginClick,
                            color = Color(0xFF1E293B),
                            border = BorderStroke(1.dp, OneClickOrange.copy(alpha = 0.5f)),
                            shape = RoundedCornerShape(50),
                            modifier = Modifier.testTag("top_operator_login_btn")
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 7.dp, vertical = 5.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(3.dp)
                            ) {
                                Icon(Icons.Filled.AdminPanelSettings, contentDescription = null, tint = OneClickOrangeBright, modifier = Modifier.size(12.dp))
                                Text("Admin/NOC", style = MaterialTheme.typography.labelSmall, color = Color.White, fontWeight = FontWeight.Bold, fontSize = 10.5.sp, maxLines = 1)
                            }
                        }
                    }
                }
            }
            HorizontalDivider(color = Color(0xFF38BDF8).copy(alpha = 0.28f), thickness = 1.dp)
        }
    }
}

@Composable
fun OneClickAlertTickerBar(
    alerts: List<PushAlert>,
    selectedLanguage: AlertLanguage,
    onSelectLanguage: (AlertLanguage) -> Unit,
    onTickerClick: () -> Unit
) {
    val tickerText = remember(alerts, selectedLanguage) {
        if (alerts.isEmpty()) {
            "OneClick Internet Kalyan East (421306) • 50–500 Mbps 100% Fiber • 24x7 Support: 7208749934"
        } else {
            alerts.joinToString("   ★   ") { alert ->
                val enLine = "${alert.title}: ${alert.body}"
                val hasMr = alert.titleMr.isNotBlank() || alert.bodyMr.isNotBlank()
                val mrLine = "${alert.titleMr.ifBlank { alert.title }}: ${alert.bodyMr.ifBlank { alert.body }}"
                when (selectedLanguage) {
                    AlertLanguage.EN -> if (hasMr) "$enLine  |  $mrLine" else enLine
                    AlertLanguage.HI -> "${alert.localizedTitle(AlertLanguage.HI)}: ${alert.localizedBody(AlertLanguage.HI)}"
                    AlertLanguage.MR -> if (hasMr) "$mrLine  |  $enLine" else mrLine
                }
            }
        }
    }

    Surface(
        color = Color(0xFF102046),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 10.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Surface(
                    color = OneClickOrange,
                    shape = RoundedCornerShape(6.dp)
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(3.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Campaign,
                            contentDescription = "Live Alert",
                            tint = Color.White,
                            modifier = Modifier.size(12.dp)
                        )
                        Text(
                            text = "LIVE",
                            color = Color.White,
                            fontSize = 9.sp,
                            fontWeight = FontWeight.ExtraBold
                        )
                    }
                }

                Text(
                    text = tickerText,
                    color = Color(0xFFF8FAFC),
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Medium,
                    maxLines = 1,
                    modifier = Modifier
                        .weight(1f)
                        .clickable(onClick = onTickerClick)
                        .basicMarquee(iterations = Int.MAX_VALUE)
                        .testTag("live_alert_ticker")
                )

                Row(horizontalArrangement = Arrangement.spacedBy(3.dp)) {
                    AlertLanguage.entries.forEach { lang ->
                        val active = lang == selectedLanguage
                        Surface(
                            onClick = { onSelectLanguage(lang) },
                            color = if (active) OneClickOrange else Color.White.copy(alpha = 0.12f),
                            shape = RoundedCornerShape(6.dp),
                            modifier = Modifier.testTag("lang_toggle_${lang.code}")
                        ) {
                            Text(
                                text = lang.shortLabel,
                                color = Color.White,
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier.padding(horizontal = 6.dp, vertical = 3.dp)
                            )
                        }
                    }
                }
            }
            HorizontalDivider(color = Color(0xFF38BDF8).copy(alpha = 0.2f), thickness = 1.dp)
        }
    }
}

@Composable
fun AppUpdateAvailableDialog(
    updateInfo: AppUpdateInfo,
    onUpdateNow: () -> Unit,
    onDismiss: () -> Unit
) {
    val latestDisplay = updateInfo.latestVersion.trim().let { raw ->
        when {
            raw.startsWith("v", ignoreCase = true) -> raw
            raw.isNotBlank() -> "v$raw"
            updateInfo.latestVersionNumber > 0 -> "v${updateInfo.latestVersionNumber}"
            else -> "latest"
        }
    }
    val currentDisplay = updateInfo.currentVersion.trim().let { raw ->
        when {
            raw.startsWith("v", ignoreCase = true) -> raw
            raw.isNotBlank() -> "v$raw"
            updateInfo.currentVersionNumber > 0 -> "v${updateInfo.currentVersionNumber}"
            else -> "installed"
        }
    }

    Dialog(
        onDismissRequest = {},
        properties = DialogProperties(
            usePlatformDefaultWidth = false,
            decorFitsSystemWindows = false,
            dismissOnBackPress = false,
            dismissOnClickOutside = false
        )
    ) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(Color(0xF5060B19))
                .statusBarsPadding()
                .navigationBarsPadding()
                .padding(20.dp),
            contentAlignment = Alignment.Center
        ) {
            Surface(
                color = Color(0xFF0F1B33),
                shape = RoundedCornerShape(22.dp),
                border = BorderStroke(1.5.dp, OneClickOrange.copy(alpha = 0.65f)),
                modifier = Modifier
                    .fillMaxWidth()
                    .widthIn(max = 460.dp)
                    .testTag("mandatory_update_modal")
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .verticalScroll(rememberScrollState())
                        .padding(22.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(14.dp)
                ) {
                    Surface(
                        color = OneClickOrange.copy(alpha = 0.18f),
                        shape = RoundedCornerShape(50),
                        border = BorderStroke(1.dp, OneClickOrangeBright)
                    ) {
                        Text(
                            text = "🚀 MANDATORY APP UPDATE",
                            color = OneClickOrangeBright,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.ExtraBold,
                            letterSpacing = 0.9.sp,
                            modifier = Modifier.padding(horizontal = 14.dp, vertical = 6.dp)
                        )
                    }

                    Box(
                        modifier = Modifier
                            .size(64.dp)
                            .clip(CircleShape)
                            .background(OneClickOrange.copy(alpha = 0.16f))
                            .border(1.5.dp, OneClickOrangeBright, CircleShape),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            imageVector = Icons.Filled.SystemUpdate,
                            contentDescription = "Mandatory App Update",
                            tint = OneClickOrangeBright,
                            modifier = Modifier.size(32.dp)
                        )
                    }

                    Text(
                        text = "New Update Available: $latestDisplay",
                        color = Color.White,
                        fontSize = 21.sp,
                        fontWeight = FontWeight.ExtraBold,
                        textAlign = TextAlign.Center,
                        modifier = Modifier.testTag("update_dialog_title")
                    )

                    Text(
                        text = "Your current version ($currentDisplay) is outdated. Version $latestDisplay is now live with new features and fixes. Please update now to continue.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = Color(0xFFE2E8F0),
                        textAlign = TextAlign.Center,
                        lineHeight = 21.sp
                    )

                    Surface(
                        color = Color(0xFF091224),
                        shape = RoundedCornerShape(12.dp),
                        border = BorderStroke(1.dp, Color(0xFF233457)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 14.dp, vertical = 10.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = "Installed: $currentDisplay",
                                fontSize = 12.5.sp,
                                color = Color(0xFF94A3B8),
                                fontWeight = FontWeight.SemiBold
                            )
                            Text(
                                text = "New Live: $latestDisplay",
                                fontSize = 12.5.sp,
                                color = OneClickOrangeBright,
                                fontWeight = FontWeight.ExtraBold
                            )
                        }
                    }

                    Text(
                        text = "Note: If Android asks for package conflict on older builds, uninstall the old app once before installing OneClickInternet-$latestDisplay.apk.",
                        style = MaterialTheme.typography.bodySmall,
                        color = Color(0xFF94A3B8),
                        textAlign = TextAlign.Center,
                        lineHeight = 16.sp
                    )

                    Button(
                        onClick = onUpdateNow,
                        shape = RoundedCornerShape(14.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = OneClickOrange),
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(min = 52.dp)
                            .testTag("update_now_btn")
                    ) {
                        Text(
                            text = "Download & Update Now (OneClickInternet-$latestDisplay.apk)",
                            fontWeight = FontWeight.ExtraBold,
                            color = Color.White,
                            fontSize = 13.5.sp,
                            textAlign = TextAlign.Center
                        )
                    }
                }
            }
        }
    }
}

@Composable
fun UpiQrGraphic(
    seedText: String,
    modifier: Modifier = Modifier
) {
    Surface(
        color = Color.White,
        shape = RoundedCornerShape(14.dp),
        border = BorderStroke(1.dp, OneClickBorderLight),
        modifier = modifier.size(148.dp)
    ) {
        Canvas(
            modifier = Modifier
                .fillMaxWidth()
                .padding(12.dp)
        ) {
            val gridCount = 21
            val cell = size.width / gridCount

            fun drawFinder(col: Int, row: Int) {
                drawRect(
                    color = OneClickDeepNavy,
                    topLeft = Offset(col * cell, row * cell),
                    size = Size(cell * 7, cell * 7)
                )
                drawRect(
                    color = Color.White,
                    topLeft = Offset((col + 1) * cell, (row + 1) * cell),
                    size = Size(cell * 5, cell * 5)
                )
                drawRect(
                    color = OneClickDeepNavy,
                    topLeft = Offset((col + 2) * cell, (row + 2) * cell),
                    size = Size(cell * 3, cell * 3)
                )
            }

            drawFinder(0, 0)
            drawFinder(gridCount - 7, 0)
            drawFinder(0, gridCount - 7)

            val hash = seedText.hashCode()
            for (r in 0 until gridCount) {
                for (c in 0 until gridCount) {
                    val inTopLeft = r < 8 && c < 8
                    val inTopRight = r < 8 && c >= gridCount - 8
                    val inBottomLeft = r >= gridCount - 8 && c < 8
                    val inCenter = r in 8..12 && c in 8..12
                    if (!inTopLeft && !inTopRight && !inBottomLeft && !inCenter) {
                        val bit = ((r * 31 + c * 17 + hash) and 0x7)
                        if (bit % 2 == 0 || (r == 6 || c == 6)) {
                            drawRect(
                                color = OneClickDeepNavy,
                                topLeft = Offset(c * cell, r * cell),
                                size = Size(cell * 0.92f, cell * 0.92f)
                            )
                        }
                    }
                }
            }

            drawRoundRect(
                color = OneClickOrange,
                topLeft = Offset(8 * cell, 8 * cell),
                size = Size(5 * cell, 5 * cell),
                cornerRadius = CornerRadius(cell, cell)
            )
            drawCircle(
                color = Color.White,
                radius = cell * 1.1f,
                center = Offset(10.5f * cell, 10.5f * cell)
            )
        }
    }
}

@Composable
fun UpiPaymentCheckoutCard(
    planTitle: String,
    amount: Double,
    upiId: String = OneClickCatalog.OFFICIAL_UPI_ID,
    requireCustomerFields: Boolean = true,
    onSubmitUtr: (customerName: String, mobile: String, email: String, address: String, utr: String) -> Unit,
    onShowMessage: (String) -> Unit,
    buttonLabel: String = "Submit 12-Digit UTR"
) {
    val context = LocalContext.current
    val clipboard = LocalClipboardManager.current
    var customerName by remember { mutableStateOf("") }
    var mobile by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var address by remember { mutableStateOf("") }
    var utrInput by remember { mutableStateOf("") }
    var errorMsg by remember { mutableStateOf<String?>(null) }

    Card(
        shape = RoundedCornerShape(20.dp),
        colors = CardDefaults.cardColors(containerColor = OneClickWhite),
        border = BorderStroke(1.dp, OneClickBorderLight),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Surface(
                color = OneClickDeepNavy,
                shape = RoundedCornerShape(10.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("Pay via UPI Only", style = MaterialTheme.typography.labelSmall, color = Color(0xFF93C5FD))
                        Text(planTitle, style = MaterialTheme.typography.titleSmall, color = Color.White, fontWeight = FontWeight.Bold)
                    }
                    Text(
                        text = OneClickCatalog.formatInr(amount.toInt()),
                        style = MaterialTheme.typography.headlineSmall.copy(fontFamily = MonoFontFamily),
                        color = Color(0xFFFF8A00),
                        fontWeight = FontWeight.ExtraBold
                    )
                }
            }

            UpiQrGraphic(seedText = "$upiId:$amount:$planTitle")

            Text(
                text = upiId,
                style = MaterialTheme.typography.titleMedium.copy(fontFamily = MonoFontFamily),
                fontWeight = FontWeight.Bold,
                color = OneClickOrange
            )

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                OutlinedButton(
                    onClick = {
                        clipboard.setText(AnnotatedString(upiId))
                        onShowMessage("UPI ID $upiId copied!")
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
                            upiId = upiId,
                            amount = amount,
                            note = planTitle,
                            onFallback = {
                                clipboard.setText(AnnotatedString(upiId))
                                onShowMessage("UPI ID copied! Open PhonePe / GPay and pay ₹${amount.toInt()}.")
                            }
                        )
                    },
                    shape = RoundedCornerShape(10.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = OneClickDeepNavy),
                    modifier = Modifier.weight(1f)
                ) {
                    Icon(Icons.AutoMirrored.Filled.OpenInNew, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(4.dp))
                    Text("Open UPI App", fontSize = 12.sp)
                }
            }

            if (requireCustomerFields) {
                OutlinedTextField(
                    value = customerName,
                    onValueChange = { customerName = it },
                    label = { Text("Full Name *") },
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
                    value = email,
                    onValueChange = { email = it.trim() },
                    label = { Text("Email ID") },
                    placeholder = { Text("e.g. name@gmail.com") },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = address,
                    onValueChange = { address = it },
                    label = { Text("Full Address") },
                    placeholder = { Text("Flat/Building, Landmark, Kalyan East 421306") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
            }

            OutlinedTextField(
                value = utrInput,
                onValueChange = { utrInput = it.filter(Char::isDigit).take(12) },
                label = { Text("12-Digit UTR / Transaction ID *") },
                placeholder = { Text("e.g. 412398765432") },
                singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                modifier = Modifier.fillMaxWidth()
            )

            if (errorMsg != null) {
                Text(errorMsg.orEmpty(), color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
            }

            Button(
                onClick = {
                    val cleanUtr = utrInput.trim()
                    val typedPin = OneClickCatalog.extractSixDigitPin(address)
                    if (requireCustomerFields && customerName.trim().length < 2) {
                        errorMsg = "Enter your full name."
                    } else if (requireCustomerFields && mobile.length != 10) {
                        errorMsg = "Enter a valid 10-digit mobile number."
                    } else if (requireCustomerFields && typedPin != null && !OneClickCatalog.isServiceablePin(typedPin)) {
                        errorMsg = "Service NOT available at PIN $typedPin. Service is available only at PIN 421306 (Kalyan East)."
                    } else if (cleanUtr.length != 12) {
                        errorMsg = "Enter the exact 12-digit UTR number from your UPI app."
                    } else {
                        errorMsg = null
                        onSubmitUtr(
                            customerName.trim().ifBlank { "Customer ($mobile)" },
                            mobile,
                            email.trim(),
                            address.trim().ifBlank { "Kalyan East (421306)" },
                            cleanUtr
                        )
                        utrInput = ""
                    }
                },
                shape = RoundedCornerShape(12.dp),
                colors = ButtonDefaults.buttonColors(containerColor = OneClickOrange),
                modifier = Modifier
                    .fillMaxWidth()
                    .height(48.dp)
                    .testTag("submit_utr_btn")
            ) {
                Icon(Icons.Filled.Verified, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(6.dp))
                Text(buttonLabel, fontWeight = FontWeight.Bold)
            }
        }
    }
}

fun launchWhatsApp(context: Context, phone: String = OneClickCatalog.SUPPORT_PHONE, onError: (String) -> Unit) {
    val msg = Uri.encode("Hello OneClick Internet, I need help with fiber broadband / One IPTV in Kalyan East.")
    val url = "https://wa.me/91$phone?text=$msg"
    launchExternalUrl(context, url, onError)
}

fun launchDialer(context: Context, phone: String = OneClickCatalog.SUPPORT_PHONE, onError: (String) -> Unit) {
    launchExternalUrl(context, "tel:$phone", onError)
}

fun launchExternalUrl(context: Context, url: String, onError: (String) -> Unit) {
    try {
        val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url)).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
    } catch (_: Exception) {
        onError("Unable to open link on this device: $url")
    }
}

fun launchUpiPayment(
    context: Context,
    upiId: String,
    amount: Double,
    note: String,
    onFallback: () -> Unit
) {
    try {
        val uri = Uri.Builder()
            .scheme("upi")
            .authority("pay")
            .appendQueryParameter("pa", upiId)
            .appendQueryParameter("pn", "OneClick Internet Broadband")
            .appendQueryParameter("tn", note)
            .appendQueryParameter("am", String.format(java.util.Locale.US, "%.2f", amount))
            .appendQueryParameter("cu", "INR")
            .build()
        val intent = Intent(Intent.ACTION_VIEW, uri).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
    } catch (_: Exception) {
        onFallback()
    }
}

fun convertAmountToIndianWords(amountValue: Double): String {
    val n = kotlin.math.round(amountValue.coerceAtLeast(0.0)).toLong()
    if (n == 0L) return "Rupees Zero Only"
    val ones = arrayOf(
        "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
        "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
        "Seventeen", "Eighteen", "Nineteen"
    )
    val tens = arrayOf(
        "", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"
    )
    fun twoDigits(v: Long): String {
        val x = v.toInt()
        return if (x < 20) ones[x] else "${tens[x / 10]}${if (x % 10 > 0) " ${ones[x % 10]}" else ""}"
    }
    fun threeDigits(v: Long): String {
        val h = (v / 100).toInt()
        val rem = v % 100
        return buildString {
            if (h > 0) {
                append("${ones[h]} Hundred")
                if (rem > 0) append(" ")
            }
            if (rem > 0) append(twoDigits(rem))
        }
    }

    val crore = n / 10_000_000L
    val lakh = (n % 10_000_000L) / 100_000L
    val thousand = (n % 100_000L) / 1_000L
    val rest = n % 1_000L
    val parts = buildList {
        if (crore > 0) add("${threeDigits(crore)} Crore")
        if (lakh > 0) add("${twoDigits(lakh)} Lakh")
        if (thousand > 0) add("${twoDigits(thousand)} Thousand")
        if (rest > 0) add(threeDigits(rest))
    }
    return "Rupees ${parts.joinToString(" ").trim()} Only"
}

private fun wrapInvoiceText(text: String, maxCharsPerLine: Int): List<String> {
    val clean = text.trim()
    if (clean.isEmpty()) return emptyList()
    val words = clean.split(Regex("\\s+"))
    val lines = mutableListOf<String>()
    var current = StringBuilder()
    for (word in words) {
        if (current.isEmpty()) {
            current.append(word.take(maxCharsPerLine))
        } else if (current.length + 1 + word.length <= maxCharsPerLine) {
            current.append(" ").append(word)
        } else {
            lines.add(current.toString())
            current = StringBuilder(word.take(maxCharsPerLine))
        }
    }
    if (current.isNotEmpty()) lines.add(current.toString())
    return lines
}

fun generateAndShareInvoicePdf(
    context: Context,
    invoiceNumber: String,
    customerName: String,
    planName: String,
    amount: Double,
    statusLabel: String,
    utrOrPeriod: String,
    customerId: String = "",
    customerAddress: String = "",
    ontDevice: String = "Syrotech Dual Band Fiber ONT",
    mobile: String = "",
    planSpeed: String = "",
    planValidity: String = "",
    activationDate: String = "",
    expiryDate: String = "",
    chargeDescription: String = "",
    paymentMethod: String = "UPI",
    subtotalAmount: Double = amount,
    discountAmount: Double = 0.0,
    amountPaid: Double = amount,
    remainingBalance: Double = 0.0,
    invoiceDate: String = "",
    onError: (String) -> Unit
) {
    try {
        val doc = PdfDocument()
        val pageInfo = PdfDocument.PageInfo.Builder(595, 842, 1).create()
        val page = doc.startPage(pageInfo)
        val canvas = page.canvas

        val navyColor = android.graphics.Color.parseColor("#0B1F51")
        val orangeColor = android.graphics.Color.parseColor("#F96302")
        val slate900 = android.graphics.Color.parseColor("#0F172A")
        val slate600 = android.graphics.Color.parseColor("#475569")
        val slate500 = android.graphics.Color.parseColor("#64748B")
        val borderLight = android.graphics.Color.parseColor("#CBD5E1")
        val cardFill = android.graphics.Color.parseColor("#F8FAFC")
        val greenSolid = android.graphics.Color.parseColor("#057A55")
        val greenLightBg = android.graphics.Color.parseColor("#ECFDF5")
        val greenLightBorder = android.graphics.Color.parseColor("#6EE7B7")
        val amberSolid = android.graphics.Color.parseColor("#D97706")
        val redSolid = android.graphics.Color.parseColor("#DC2626")

        // Pure crisp white background
        canvas.drawRect(0f, 0f, 595f, 842f, Paint().apply {
            color = android.graphics.Color.WHITE
            style = Paint.Style.FILL
        })

        // Top Navy + Orange accent bars
        canvas.drawRect(0f, 0f, 595f, 5f, Paint().apply { color = navyColor })
        canvas.drawRect(0f, 5f, 595f, 8.5f, Paint().apply { color = orangeColor })

        // Draw brand logo bitmap if available
        val rawLogo = runCatching {
            android.graphics.BitmapFactory.decodeResource(context.resources, R.drawable.oneclick_logo)
        }.getOrNull()
        if (rawLogo != null) {
            val dest = android.graphics.RectF(30f, 22f, 76f, 68f)
            canvas.drawBitmap(rawLogo, null, dest, Paint(Paint.FILTER_BITMAP_FLAG))
            rawLogo.recycle()
        }

        // Company Heading (ONE navy, CLICK orange, INTERNET navy)
        val onePaint = Paint().apply { color = navyColor; textSize = 18f; isFakeBoldText = true }
        val clickPaint = Paint().apply { color = orangeColor; textSize = 18f; isFakeBoldText = true }
        canvas.drawText("ONE", 86f, 38f, onePaint)
        val oneW = onePaint.measureText("ONE")
        canvas.drawText("CLICK", 86f + oneW, 38f, clickPaint)
        val clickW = clickPaint.measureText("CLICK")
        canvas.drawText(" INTERNET", 86f + oneW + clickW, 38f, onePaint)

        val compSubPaint = Paint().apply { color = navyColor; textSize = 9.5f; isFakeBoldText = true }
        val compAddrPaint = Paint().apply { color = slate600; textSize = 8.2f }
        canvas.drawText("OneClick Internet Broadband Services", 86f, 52f, compSubPaint)
        canvas.drawText("Shop No. 2, Nishank Apartment, Near Rijo Banquet Hall,", 86f, 64f, compAddrPaint)
        canvas.drawText("Hanuman Nagar, Katemanevali, Kalyan East, Maharashtra - 421306", 86f, 75f, compAddrPaint)
        canvas.drawText(
            "Helpline / WhatsApp: +91 7208749934 | oneclickinternetbroadband@gmail.com",
            86f,
            87f,
            compAddrPaint
        )

        // Right Header: Invoice Title, Number, Date & Status Pill
        val rightEdge = 565f
        val hdrTagPaint = Paint().apply {
            color = orangeColor
            textSize = 8.8f
            isFakeBoldText = true
            textAlign = Paint.Align.RIGHT
        }
        val invNumPaint = Paint().apply {
            color = navyColor
            textSize = 15f
            isFakeBoldText = true
            textAlign = Paint.Align.RIGHT
        }
        val invDatePaint = Paint().apply {
            color = slate600
            textSize = 8.8f
            textAlign = Paint.Align.RIGHT
        }
        val formattedDate = invoiceDate.ifBlank {
            java.text.SimpleDateFormat("dd MMM yyyy", java.util.Locale.ENGLISH).format(java.util.Date())
        }
        canvas.drawText("OFFICIAL INVOICE & PAYMENT RECEIPT", rightEdge, 32f, hdrTagPaint)
        canvas.drawText(invoiceNumber, rightEdge, 50f, invNumPaint)
        canvas.drawText("Invoice Date: $formattedDate", rightEdge, 63f, invDatePaint)

        val normalizedStatus = statusLabel.trim().uppercase(java.util.Locale.ENGLISH)
        val badgeColor = when {
            normalizedStatus.contains("UNPAID") || normalizedStatus.contains("REJECT") -> redSolid
            normalizedStatus.contains("PARTIAL") || normalizedStatus.contains("PENDING") -> amberSolid
            else -> greenSolid
        }
        val badgeText = when {
            normalizedStatus.contains("UNPAID") -> "UNPAID"
            normalizedStatus.contains("PARTIAL") -> "PARTIAL"
            normalizedStatus.contains("PAID") || normalizedStatus.contains("VERIFIED") -> "PAID"
            else -> normalizedStatus.take(12)
        }
        canvas.drawRoundRect(
            android.graphics.RectF(452f, 71f, 565f, 92f),
            4f,
            4f,
            Paint().apply { color = badgeColor; style = Paint.Style.FILL }
        )
        canvas.drawText(
            badgeText,
            508.5f,
            85f,
            Paint().apply {
                color = android.graphics.Color.WHITE
                textSize = 9.5f
                isFakeBoldText = true
                textAlign = Paint.Align.CENTER
            }
        )

        // Header divider
        val strokePaint = Paint().apply {
            color = borderLight
            style = Paint.Style.STROKE
            strokeWidth = 0.9f
        }
        canvas.drawLine(30f, 108f, 565f, 108f, strokePaint)

        // Two-column Info Cards (Billed To + Internet Plan & Validity)
        val boxTop = 122f
        val boxBottom = 228f
        val boxBgPaint = Paint().apply { color = cardFill; style = Paint.Style.FILL }
        val leftRect = android.graphics.RectF(30f, boxTop, 288f, boxBottom)
        val rightRect = android.graphics.RectF(304f, boxTop, 565f, boxBottom)
        canvas.drawRoundRect(leftRect, 4f, 4f, boxBgPaint)
        canvas.drawRoundRect(leftRect, 4f, 4f, strokePaint)
        canvas.drawRoundRect(rightRect, 4f, 4f, boxBgPaint)
        canvas.drawRoundRect(rightRect, 4f, 4f, strokePaint)

        val cardHeaderPaint = Paint().apply { color = navyColor; textSize = 8.8f; isFakeBoldText = true }
        val darkBoldPaint = Paint().apply { color = slate900; textSize = 10.5f; isFakeBoldText = true }
        val detailPaint = Paint().apply { color = slate600; textSize = 8.6f }
        val greenDetailPaint = Paint().apply { color = greenSolid; textSize = 8.8f; isFakeBoldText = true }

        canvas.drawText("BILLED TO / CUSTOMER DETAILS", 40f, boxTop + 16f, cardHeaderPaint)
        canvas.drawText(customerName.ifBlank { "OneClick Subscriber" }.take(34), 40f, boxTop + 34f, darkBoldPaint)
        canvas.drawText("Customer ID: ${customerId.ifBlank { "N/A" }}", 40f, boxTop + 48f, detailPaint)
        val resolvedMobile = mobile.ifBlank {
            if (customerAddress.startsWith("Mobile:", ignoreCase = true)) {
                customerAddress.removePrefix("Mobile:").trim()
            } else "N/A"
        }
        canvas.drawText("Mobile: $resolvedMobile", 40f, boxTop + 61f, detailPaint)
        val cleanAddress = customerAddress
            .takeIf { it.isNotBlank() && !it.startsWith("Mobile:", ignoreCase = true) }
            ?: "Kalyan East, Maharashtra - 421306"
        val addrLines = wrapInvoiceText("Address: $cleanAddress", 44).take(2)
        addrLines.forEachIndexed { idx, line ->
            canvas.drawText(line, 40f, boxTop + 74f + (idx * 12f), detailPaint)
        }

        // Right Card: Plan & Validity
        canvas.drawText("INTERNET PLAN, ACTIVATION & VALIDITY", 314f, boxTop + 16f, cardHeaderPaint)
        val cleanPlan = planName.ifBlank { "OneClick Broadband Service" }.take(38)
        canvas.drawText("Plan: $cleanPlan", 314f, boxTop + 34f, darkBoldPaint.apply { textSize = 9.8f })
        val resolvedSpeed = planSpeed.ifBlank {
            Regex("""(\d+\s*Mbps)""", RegexOption.IGNORE_CASE).find(planName)?.groupValues?.getOrNull(1)
                ?: "High-Speed FTTH"
        }
        canvas.drawText("Internet Speed: $resolvedSpeed", 314f, boxTop + 48f, detailPaint)
        canvas.drawText("Plan Validity: ${planValidity.ifBlank { "30 Days" }}", 314f, boxTop + 61f, detailPaint)
        canvas.drawText("Activation Date: ${activationDate.ifBlank { formattedDate }}", 314f, boxTop + 74f, detailPaint)
        val expiryLine = expiryDate.ifBlank { "ONT: ${ontDevice.take(24)}" }
        val expiryLabel = if (expiryDate.isNotBlank()) "Expiry Date: $expiryLine" else expiryLine
        canvas.drawText(expiryLabel, 314f, boxTop + 88f, greenDetailPaint)

        // Itemized Table Header (Solid Navy)
        val tableTop = 246f
        canvas.drawRect(30f, tableTop, 565f, tableTop + 26f, Paint().apply { color = navyColor })
        val tblHeadPaint = Paint().apply {
            color = android.graphics.Color.WHITE
            textSize = 8.6f
            isFakeBoldText = true
        }
        val tblHeadRightPaint = Paint().apply {
            color = android.graphics.Color.WHITE
            textSize = 8.6f
            isFakeBoldText = true
            textAlign = Paint.Align.RIGHT
        }
        canvas.drawText("#", 40f, tableTop + 16.5f, tblHeadPaint)
        canvas.drawText("SERVICE / CHARGE DESCRIPTION", 60f, tableTop + 16.5f, tblHeadPaint)
        canvas.drawText("QTY", 386f, tableTop + 16.5f, tblHeadPaint)
        canvas.drawText("RATE", 468f, tableTop + 16.5f, tblHeadRightPaint)
        canvas.drawText("AMOUNT", 554f, tableTop + 16.5f, tblHeadRightPaint)

        // Table Row
        val rowTop = tableTop + 26f
        val rowBottom = rowTop + 34f
        canvas.drawRect(30f, rowTop, 565f, rowBottom, Paint().apply { color = android.graphics.Color.WHITE })
        canvas.drawRect(30f, rowTop, 565f, rowBottom, strokePaint)

        val subtotal = subtotalAmount.coerceAtLeast(0.0)
        val discount = discountAmount.coerceAtLeast(0.0).coerceAtMost(subtotal)
        val finalPayable = (subtotal - discount).coerceAtLeast(0.0)
        val effectivePaid = if (badgeText == "UNPAID") 0.0 else amountPaid.coerceIn(0.0, finalPayable.coerceAtLeast(amount))
        val effectiveBalance = if (remainingBalance > 0.0 || badgeText == "UNPAID" || badgeText == "PARTIAL") {
            remainingBalance.coerceAtLeast(0.0)
        } else {
            (finalPayable - effectivePaid).coerceAtLeast(0.0)
        }

        val itemTitle = chargeDescription.ifBlank { cleanPlan }.take(46)
        val rowDarkPaint = Paint().apply { color = slate900; textSize = 9.2f; isFakeBoldText = true }
        val rowMutedPaint = Paint().apply { color = slate600; textSize = 9f }
        val rowAmountRight = Paint().apply {
            color = navyColor
            textSize = 9.2f
            isFakeBoldText = true
            textAlign = Paint.Align.RIGHT
        }
        val rowRateRight = Paint().apply {
            color = slate600
            textSize = 9f
            textAlign = Paint.Align.RIGHT
        }

        canvas.drawText("1", 40f, rowTop + 20f, rowDarkPaint)
        canvas.drawText(itemTitle, 60f, rowTop + 20f, rowDarkPaint)
        canvas.drawText("1", 392f, rowTop + 20f, rowMutedPaint)
        canvas.drawText(String.format(java.util.Locale.ENGLISH, "Rs. %.2f", subtotal), 468f, rowTop + 20f, rowRateRight)
        canvas.drawText(String.format(java.util.Locale.ENGLISH, "Rs. %.2f", subtotal), 554f, rowTop + 20f, rowAmountRight)

        // Bottom Two-Column Payment Reference & Totals
        val summaryTop = rowBottom + 20f
        val summaryBottom = summaryTop + 126f
        val payRefRect = android.graphics.RectF(30f, summaryTop, 288f, summaryBottom)
        val totalsRect = android.graphics.RectF(304f, summaryTop, 565f, summaryBottom)
        canvas.drawRoundRect(payRefRect, 4f, 4f, boxBgPaint)
        canvas.drawRoundRect(payRefRect, 4f, 4f, strokePaint)
        canvas.drawRoundRect(totalsRect, 4f, 4f, Paint().apply { color = android.graphics.Color.WHITE; style = Paint.Style.FILL })
        canvas.drawRoundRect(totalsRect, 4f, 4f, strokePaint)

        // Left: Payment Reference
        canvas.drawText("PAYMENT & TRANSACTION REFERENCE", 40f, summaryTop + 18f, cardHeaderPaint)
        canvas.drawText("Payment Method: $paymentMethod", 40f, summaryTop + 36f, detailPaint)
        canvas.drawText("Payment Status: $badgeText", 40f, summaryTop + 51f, Paint().apply {
            color = slate900; textSize = 8.8f; isFakeBoldText = true
        })
        canvas.drawText("UTR / Txn Ref: ${utrOrPeriod.ifBlank { "Not Provided" }.take(32)}", 40f, summaryTop + 66f, detailPaint)
        canvas.drawText("All-Inclusive Price (No Hidden Charges)", 40f, summaryTop + 92f, Paint().apply {
            color = slate500; textSize = 8f
        })
        canvas.drawText("Helpline: +91 7208749934", 40f, summaryTop + 106f, Paint().apply {
            color = slate500; textSize = 8f
        })

        // Right: Totals
        val labelPaint = Paint().apply { color = slate600; textSize = 8.8f }
        val valRightPaint = Paint().apply {
            color = slate900; textSize = 8.8f; isFakeBoldText = true; textAlign = Paint.Align.RIGHT
        }
        canvas.drawText("Plan Amount / Subtotal", 316f, summaryTop + 20f, labelPaint)
        canvas.drawText(String.format(java.util.Locale.ENGLISH, "Rs. %.2f", subtotal), 553f, summaryTop + 20f, valRightPaint)
        canvas.drawText("Discount", 316f, summaryTop + 36f, labelPaint)
        canvas.drawText(String.format(java.util.Locale.ENGLISH, "- Rs. %.2f", discount), 553f, summaryTop + 36f, valRightPaint)

        canvas.drawLine(316f, summaryTop + 45f, 553f, summaryTop + 45f, Paint().apply {
            color = navyColor; strokeWidth = 1.2f
        })

        val finalLabelPaint = Paint().apply { color = navyColor; textSize = 9.8f; isFakeBoldText = true }
        val finalRightPaint = Paint().apply {
            color = navyColor; textSize = 9.8f; isFakeBoldText = true; textAlign = Paint.Align.RIGHT
        }
        canvas.drawText("Final Payable Amount", 316f, summaryTop + 61f, finalLabelPaint)
        canvas.drawText(String.format(java.util.Locale.ENGLISH, "Rs. %.2f", finalPayable), 553f, summaryTop + 61f, finalRightPaint)

        val paidPaint = Paint().apply { color = greenSolid; textSize = 8.8f; isFakeBoldText = true }
        val paidRightPaint = Paint().apply {
            color = greenSolid; textSize = 8.8f; isFakeBoldText = true; textAlign = Paint.Align.RIGHT
        }
        val balColor = if (effectiveBalance <= 0.0) greenSolid else amberSolid
        val balPaint = Paint().apply { color = balColor; textSize = 8.8f; isFakeBoldText = true }
        val balRightPaint = Paint().apply {
            color = balColor; textSize = 8.8f; isFakeBoldText = true; textAlign = Paint.Align.RIGHT
        }

        canvas.drawText("Amount Paid", 316f, summaryTop + 77f, paidPaint)
        canvas.drawText(String.format(java.util.Locale.ENGLISH, "Rs. %.2f", effectivePaid), 553f, summaryTop + 77f, paidRightPaint)
        canvas.drawText("Remaining Balance", 316f, summaryTop + 93f, balPaint)
        canvas.drawText(String.format(java.util.Locale.ENGLISH, "Rs. %.2f", effectiveBalance), 553f, summaryTop + 93f, balRightPaint)

        canvas.drawText(
            "Words: ${convertAmountToIndianWords(finalPayable)}".take(48),
            316f,
            summaryTop + 112f,
            Paint().apply { color = slate500; textSize = 7.6f }
        )

        // Green Receipt Confirmation Banner
        val confTop = summaryBottom + 18f
        val confRect = android.graphics.RectF(30f, confTop, 565f, confTop + 48f)
        val bannerFill = if (effectiveBalance <= 0.0 && badgeText != "UNPAID") greenLightBg else android.graphics.Color.parseColor("#FFFBEB")
        val bannerBorder = if (effectiveBalance <= 0.0 && badgeText != "UNPAID") greenLightBorder else android.graphics.Color.parseColor("#FCD34D")
        val bannerTitleColor = if (effectiveBalance <= 0.0 && badgeText != "UNPAID") greenSolid else amberSolid
        canvas.drawRoundRect(confRect, 4f, 4f, Paint().apply { color = bannerFill; style = Paint.Style.FILL })
        canvas.drawRoundRect(confRect, 4f, 4f, Paint().apply { color = bannerBorder; style = Paint.Style.STROKE; strokeWidth = 1f })

        val confTitle = if (effectiveBalance <= 0.0 && badgeText != "UNPAID") {
            "PAYMENT RECEIPT CONFIRMED"
        } else {
            "PAYMENT RECEIPT ($badgeText)"
        }
        val confSubtitle = String.format(
            java.util.Locale.ENGLISH,
            "Received Rs. %.2f via %s. Balance due: Rs. %.2f.",
            effectivePaid,
            paymentMethod,
            effectiveBalance
        )
        canvas.drawText(confTitle, 42f, confTop + 19f, Paint().apply {
            color = bannerTitleColor; textSize = 9f; isFakeBoldText = true
        })
        canvas.drawText(confSubtitle, 42f, confTop + 35f, Paint().apply {
            color = slate600; textSize = 8.4f
        })

        // Footer
        canvas.drawLine(30f, 774f, 565f, 774f, strokePaint)
        canvas.drawText("OneClick Internet Broadband Services", 30f, 792f, Paint().apply {
            color = navyColor; textSize = 8.8f; isFakeBoldText = true
        })
        canvas.drawText("Computer-generated Official Broadband Invoice & Payment Receipt.", 30f, 805f, Paint().apply {
            color = slate500; textSize = 8f
        })
        canvas.drawText("Authorized Signatory", 565f, 798f, Paint().apply {
            color = navyColor; textSize = 8.8f; isFakeBoldText = true; textAlign = Paint.Align.RIGHT
        })

        doc.finishPage(page)

        val dir = File(context.cacheDir, "invoices").apply { mkdirs() }
        val safeInv = invoiceNumber.replace(Regex("[^A-Za-z0-9_-]"), "_").ifBlank { "Receipt" }
        val file = File(dir, "OneClick-Invoice-$safeInv.pdf")
        FileOutputStream(file).use { out -> doc.writeTo(out) }
        doc.close()

        val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
        val shareIntent = Intent(Intent.ACTION_SEND).apply {
            type = "application/pdf"
            putExtra(Intent.EXTRA_STREAM, uri)
            putExtra(Intent.EXTRA_SUBJECT, "OneClick Invoice $invoiceNumber")
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        context.startActivity(
            Intent.createChooser(shareIntent, "Download / Share OneClick Invoice PDF").apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
        )
    } catch (e: Exception) {
        onError(e.localizedMessage ?: "Failed to generate Invoice PDF")
    }
}

fun generateAndShareInvoicePdfFromJson(
    context: Context,
    jsonPayload: String,
    onError: (String) -> Unit
) {
    try {
        val obj = org.json.JSONObject(jsonPayload)
        val subtotal = obj.optDouble("subtotal", obj.optDouble("amount", 0.0))
        val discount = obj.optDouble("discount", 0.0)
        val finalAmt = obj.optDouble("finalAmount", (subtotal - discount).coerceAtLeast(0.0))
        val paid = obj.optDouble("amountPaid", finalAmt)
        val bal = obj.optDouble("remainingBalance", (finalAmt - paid).coerceAtLeast(0.0))
        generateAndShareInvoicePdf(
            context = context,
            invoiceNumber = obj.optString("invoiceNumber", "INV-${System.currentTimeMillis().toString().takeLast(6)}"),
            customerName = obj.optString("customerName", "OneClick Subscriber"),
            planName = obj.optString("planName", "OneClick Fiber Broadband"),
            amount = finalAmt,
            statusLabel = obj.optString("paymentStatus", obj.optString("statusText", "PAID")),
            utrOrPeriod = obj.optString("utrRef", obj.optString("paymentMethod", "UPI")),
            customerId = obj.optString("customerId", ""),
            customerAddress = obj.optString("address", ""),
            mobile = obj.optString("mobile", ""),
            planSpeed = obj.optString("speedLabel", ""),
            planValidity = obj.optString("validityLabel", "30 Days"),
            activationDate = obj.optString("activationDate", ""),
            expiryDate = obj.optString("expiryDate", ""),
            chargeDescription = obj.optString("chargeDescription", obj.optString("planName", "")),
            paymentMethod = obj.optString("paymentMethod", "UPI"),
            subtotalAmount = subtotal,
            discountAmount = discount,
            amountPaid = paid,
            remainingBalance = bal,
            invoiceDate = obj.optString("invoiceDate", ""),
            onError = onError
        )
    } catch (e: Exception) {
        onError(e.localizedMessage ?: "Invalid invoice payload")
    }
}

enum class DrawerMenuItemId {
    HOME,
    FIBER_PLANS,
    IPTV_OTT,
    RENEW_PLAN,
    BOOK_CONNECTION,
    TRACK_BOOKING,
    WIFI_SHIFTING
}

private data class DrawerNavItem(
    val id: DrawerMenuItemId,
    val label: String,
    val icon: androidx.compose.ui.graphics.vector.ImageVector,
    val testTag: String
)

@Composable
fun OneClickSideDrawerContent(
    currentTab: Int,
    plansFilter: String,
    isCheckoutOpen: Boolean,
    isAdminMode: Boolean,
    onSelectMenu: (DrawerMenuItemId) -> Unit,
    onOpenCustomerLogin: () -> Unit,
    onOpenOperatorLogin: () -> Unit,
    onDownloadApk: () -> Unit,
    onShareApp: () -> Unit,
    onClose: () -> Unit
) {
    val activeItemId: DrawerMenuItemId? = when {
        isAdminMode -> null
        isCheckoutOpen -> DrawerMenuItemId.RENEW_PLAN
        currentTab == 0 -> DrawerMenuItemId.HOME
        currentTab == 1 && plansFilter.equals("IPTV", ignoreCase = true) -> DrawerMenuItemId.IPTV_OTT
        currentTab == 1 -> DrawerMenuItemId.FIBER_PLANS
        currentTab == 2 -> DrawerMenuItemId.BOOK_CONNECTION
        currentTab == 3 -> DrawerMenuItemId.WIFI_SHIFTING
        currentTab == 4 -> DrawerMenuItemId.TRACK_BOOKING
        else -> null
    }

    val menuItems = remember {
        listOf(
            DrawerNavItem(DrawerMenuItemId.HOME, "Home", Icons.Outlined.Home, "drawer_item_home"),
            DrawerNavItem(DrawerMenuItemId.FIBER_PLANS, "Fiber Plans", Icons.Outlined.Wifi, "drawer_item_fiber_plans"),
            DrawerNavItem(DrawerMenuItemId.IPTV_OTT, "IPTV & OTT", Icons.Outlined.Tv, "drawer_item_iptv_ott"),
            DrawerNavItem(DrawerMenuItemId.RENEW_PLAN, "Renew Plan", Icons.Outlined.Autorenew, "drawer_item_renew_plan"),
            DrawerNavItem(DrawerMenuItemId.BOOK_CONNECTION, "Book Connection @ ₹300", Icons.Outlined.AddCircleOutline, "drawer_item_book_connection"),
            DrawerNavItem(DrawerMenuItemId.TRACK_BOOKING, "Track Booking", Icons.Outlined.Search, "drawer_item_track_booking"),
            DrawerNavItem(DrawerMenuItemId.WIFI_SHIFTING, "Wi-Fi & Shifting", Icons.Outlined.Router, "drawer_item_wifi_shifting")
        )
    }

    Surface(
        color = Color(0xFF070F22),
        modifier = Modifier.fillMaxSize()
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .statusBarsPadding()
                .navigationBarsPadding()
        ) {
            // 1. Header Design (#0B1F46)
            Surface(
                color = Color(0xFF0B1F46),
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(start = 16.dp, end = 6.dp, top = 12.dp, bottom = 12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        modifier = Modifier.weight(1f)
                    ) {
                        OneClickBrandLogo()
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
                                fontSize = 17.sp,
                                lineHeight = 20.sp,
                                fontWeight = FontWeight.ExtraBold,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                            Text(
                                text = "INTERNET BROADBAND SERVICES",
                                fontSize = 8.5.sp,
                                lineHeight = 11.sp,
                                fontWeight = FontWeight.Bold,
                                color = Color(0xFF38BDF8),
                                letterSpacing = 0.5.sp,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }
                    IconButton(
                        onClick = onClose,
                        modifier = Modifier.testTag("drawer_close_btn")
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Close,
                            contentDescription = "Close Menu",
                            tint = Color.White,
                            modifier = Modifier.size(22.dp)
                        )
                    }
                }
            }

            HorizontalDivider(color = Color.White.copy(alpha = 0.08f))

            // 2. Scrollable Navigation Menu with Smooth Transitions
            Column(
                modifier = Modifier
                    .weight(1f)
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 12.dp, vertical = 12.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                menuItems.forEach { item ->
                    val isActive = item.id == activeItemId
                    val bgColor by animateColorAsState(
                        targetValue = if (isActive) Color(0xFFFF6900) else Color.Transparent,
                        animationSpec = tween(durationMillis = 220),
                        label = "drawer_bg_${item.id.name}"
                    )
                    val iconTint by animateColorAsState(
                        targetValue = if (isActive) Color.White else Color(0xFF94A3B8),
                        animationSpec = tween(durationMillis = 220),
                        label = "drawer_icon_${item.id.name}"
                    )
                    val textColor by animateColorAsState(
                        targetValue = if (isActive) Color.White else Color(0xFFE2E8F0),
                        animationSpec = tween(durationMillis = 220),
                        label = "drawer_text_${item.id.name}"
                    )

                    Surface(
                        onClick = {
                            onClose()
                            onSelectMenu(item.id)
                        },
                        color = bgColor,
                        shape = RoundedCornerShape(18.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(min = 48.dp)
                            .testTag(item.testTag)
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 14.dp, vertical = 12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            Icon(
                                imageVector = item.icon,
                                contentDescription = item.label,
                                tint = iconTint,
                                modifier = Modifier.size(22.dp)
                            )
                            Text(
                                text = item.label,
                                style = MaterialTheme.typography.bodyMedium,
                                fontWeight = if (isActive) FontWeight.Bold else FontWeight.SemiBold,
                                color = textColor,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.weight(1f)
                            )
                        }
                    }
                }
            }

            HorizontalDivider(color = Color.White.copy(alpha = 0.08f))

            // 4. Bottom Fixed Action Buttons
            Surface(
                color = Color(0xFF0B1F46),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 12.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    // A. Customer Login / Sign Up
                    Button(
                        onClick = {
                            onClose()
                            onOpenCustomerLogin()
                        },
                        shape = RoundedCornerShape(14.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFFF6900)),
                        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 10.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(min = 48.dp)
                            .testTag("drawer_customer_login_btn")
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.AccountCircle,
                            contentDescription = null,
                            tint = Color.White,
                            modifier = Modifier.size(20.dp)
                        )
                        Spacer(Modifier.width(8.dp))
                        Text(
                            text = "Customer Login / Sign Up",
                            fontWeight = FontWeight.Bold,
                            color = Color.White,
                            fontSize = 13.sp,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }

                    // B. Download Official Android APK
                    Button(
                        onClick = {
                            onClose()
                            onDownloadApk()
                        },
                        shape = RoundedCornerShape(14.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = Color.White),
                        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 10.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(min = 48.dp)
                            .testTag("drawer_download_apk_btn")
                    ) {
                        Image(
                            painter = painterResource(id = R.drawable.oneclick_logo),
                            contentDescription = "OneClick App Icon",
                            contentScale = ContentScale.Crop,
                            modifier = Modifier
                                .size(22.dp)
                                .clip(RoundedCornerShape(6.dp))
                        )
                        Spacer(Modifier.width(8.dp))
                        Text(
                            text = "Download Official Android APK",
                            fontWeight = FontWeight.Bold,
                            color = Color(0xFF0B1F46),
                            fontSize = 12.5.sp,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }

                    // C. Share App & Refer Friend
                    Button(
                        onClick = {
                            onClose()
                            onShareApp()
                        },
                        shape = RoundedCornerShape(14.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF0D3349)),
                        border = BorderStroke(1.dp, Color(0xFF22D3EE).copy(alpha = 0.35f)),
                        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 10.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(min = 48.dp)
                            .testTag("drawer_share_app_btn")
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.Share,
                            contentDescription = null,
                            tint = Color(0xFF22D3EE),
                            modifier = Modifier.size(18.dp)
                        )
                        Spacer(Modifier.width(8.dp))
                        Text(
                            text = "Share App & Refer Friend",
                            fontWeight = FontWeight.Bold,
                            color = Color.White,
                            fontSize = 13.sp,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }

                    // D. Operator / Admin Portal
                    Button(
                        onClick = {
                            onClose()
                            onOpenOperatorLogin()
                        },
                        shape = RoundedCornerShape(14.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF142E63)),
                        border = BorderStroke(1.dp, Color(0xFFFF6900).copy(alpha = 0.45f)),
                        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 10.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(min = 48.dp)
                            .testTag("drawer_admin_portal_btn")
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.AdminPanelSettings,
                            contentDescription = null,
                            tint = Color(0xFFFF6900),
                            modifier = Modifier.size(18.dp)
                        )
                        Spacer(Modifier.width(8.dp))
                        Text(
                            text = "Operator / Admin Portal",
                            fontWeight = FontWeight.Bold,
                            color = Color.White,
                            fontSize = 13.sp,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }
            }
        }
    }
}

@Composable
fun EmergencyServiceAlertDialog(
    alert: PushAlert,
    onAcknowledge: () -> Unit
) {
    val areasLabel = remember(alert.targetAreas) {
        if (alert.targetAreas.isEmpty()) "All Kalyan East Areas (421306)"
        else alert.targetAreas.joinToString(", ")
    }
    val etaLabel = remember(alert.estRestorationMillis) {
        if (alert.estRestorationMillis > 0L) {
            java.text.SimpleDateFormat("dd MMM yyyy, hh:mm a", java.util.Locale.ENGLISH)
                .format(java.util.Date(alert.estRestorationMillis))
        } else ""
    }

    Dialog(
        onDismissRequest = onAcknowledge,
        properties = DialogProperties(
            usePlatformDefaultWidth = false,
            decorFitsSystemWindows = false,
            dismissOnBackPress = true,
            dismissOnClickOutside = false
        )
    ) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(
                    Brush.verticalGradient(
                        colors = listOf(
                            Color(0xFF1A0710),
                            Color(0xFF0A1228),
                            Color(0xFF060B18)
                        )
                    )
                )
                .statusBarsPadding()
                .navigationBarsPadding()
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 20.dp, vertical = 20.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Surface(
                    color = Color(0xFFEF4444).copy(alpha = 0.2f),
                    border = BorderStroke(1.5.dp, Color(0xFFEF4444)),
                    shape = CircleShape,
                    modifier = Modifier.size(74.dp)
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Icon(
                            imageVector = Icons.Filled.Warning,
                            contentDescription = "Emergency Service Alert",
                            tint = Color(0xFFFCA5A5),
                            modifier = Modifier.size(38.dp)
                        )
                    }
                }

                Text(
                    text = "🚨 EMERGENCY SERVICE ALERT",
                    color = Color(0xFFFCA5A5),
                    fontSize = 18.sp,
                    fontWeight = FontWeight.ExtraBold,
                    letterSpacing = 0.6.sp,
                    modifier = Modifier.testTag("emergency_alert_heading")
                )

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Surface(
                        color = Color(0xFFEF4444),
                        shape = RoundedCornerShape(50)
                    ) {
                        Text(
                            text = alert.priority.uppercase(java.util.Locale.ENGLISH),
                            color = Color.White,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.ExtraBold,
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 5.dp)
                        )
                    }
                    Surface(
                        color = Color(0xFF1E293B),
                        border = BorderStroke(1.dp, Color(0xFF38BDF8).copy(alpha = 0.5f)),
                        shape = RoundedCornerShape(50)
                    ) {
                        Text(
                            text = alert.issueCategory.ifBlank { alert.category },
                            color = Color(0xFF38BDF8),
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 5.dp)
                        )
                    }
                }

                Surface(
                    color = Color(0xFF0F1B36),
                    border = BorderStroke(1.dp, Color(0xFFEF4444).copy(alpha = 0.45f)),
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Text(
                            text = "ENGLISH NOTICE",
                            color = Color(0xFF38BDF8),
                            fontSize = 10.5.sp,
                            fontWeight = FontWeight.ExtraBold,
                            letterSpacing = 0.8.sp
                        )
                        Text(
                            text = alert.title,
                            color = Color.White,
                            fontSize = 17.sp,
                            fontWeight = FontWeight.ExtraBold
                        )
                        Text(
                            text = alert.body,
                            color = Color(0xFFE2E8F0),
                            fontSize = 14.sp,
                            lineHeight = 20.sp
                        )

                        if (alert.titleMr.isNotBlank() || alert.bodyMr.isNotBlank()) {
                            HorizontalDivider(color = Color(0xFF334155), modifier = Modifier.padding(vertical = 4.dp))
                            Text(
                                text = "मराठी सूचना (MARATHI)",
                                color = OneClickOrangeBright,
                                fontSize = 10.5.sp,
                                fontWeight = FontWeight.ExtraBold,
                                letterSpacing = 0.8.sp
                            )
                            if (alert.titleMr.isNotBlank()) {
                                Text(
                                    text = alert.titleMr,
                                    color = OneClickOrangeBright,
                                    fontSize = 16.5.sp,
                                    fontWeight = FontWeight.ExtraBold
                                )
                            }
                            if (alert.bodyMr.isNotBlank()) {
                                Text(
                                    text = alert.bodyMr,
                                    color = Color(0xFFF1F5F9),
                                    fontSize = 14.sp,
                                    lineHeight = 20.sp
                                )
                            }
                        }

                        HorizontalDivider(color = Color(0xFF334155), modifier = Modifier.padding(vertical = 4.dp))
                        Text(
                            text = "Affected Areas: $areasLabel",
                            color = Color(0xFF93C5FD),
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold
                        )
                        if (etaLabel.isNotBlank()) {
                            Text(
                                text = "Estimated Restoration: $etaLabel",
                                color = Color(0xFFFDE68A),
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold
                            )
                        }
                    }
                }

                Spacer(modifier = Modifier.weight(1f, fill = false))

                Button(
                    onClick = onAcknowledge,
                    colors = ButtonDefaults.buttonColors(containerColor = OneClickOrange),
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(min = 52.dp)
                        .testTag("emergency_alert_acknowledge_btn")
                ) {
                    Text(
                        text = "Acknowledge & Dismiss",
                        color = Color.White,
                        fontSize = 15.sp,
                        fontWeight = FontWeight.ExtraBold
                    )
                }
            }
        }
    }
}

