package com.example.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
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
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material.icons.filled.AccountCircle
import androidx.compose.material.icons.filled.AddCircle
import androidx.compose.material.icons.filled.AdminPanelSettings
import androidx.compose.material.icons.filled.Call
import androidx.compose.material.icons.filled.Chat
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.Payment
import androidx.compose.material.icons.filled.RateReview
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Speed
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.filled.SystemUpdate
import androidx.compose.material.icons.filled.Tv
import androidx.compose.material.icons.filled.Verified
import androidx.compose.material.icons.filled.Wifi
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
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
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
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
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.BuildConfig
import com.example.R
import com.example.data.AndroidUpdateConfig
import com.example.data.ConnectionStatus
import com.example.data.FiberPlanPackage
import com.example.data.NewConnectionRequest
import com.example.data.OneClickCatalog
import com.example.data.SiteSettings
import com.example.data.UiState
import com.example.ui.theme.MonoFontFamily
import com.example.ui.theme.OneClickBorderLight
import com.example.ui.theme.OneClickDeepNavy
import com.example.ui.theme.OneClickGreen
import com.example.ui.theme.OneClickLightBg
import com.example.ui.theme.OneClickNavyDark
import com.example.ui.theme.OneClickNavyMid
import com.example.ui.theme.OneClickOrange
import com.example.ui.theme.OneClickOrangeBright
import com.example.ui.theme.OneClickTextMuted
import com.example.ui.theme.OneClickTextPrimary
import com.example.ui.theme.OneClickWhatsAppGreen
import com.example.ui.theme.OneClickWhite

@Composable
fun HomeTab(
    pinCheckCode: String,
    fiberPackages: List<FiberPlanPackage> = OneClickCatalog.fiberPackages,
    siteSettings: SiteSettings = SiteSettings(),
    requestsState: UiState<List<NewConnectionRequest>>,
    androidUpdateStatus: AndroidUpdateConfig = AndroidUpdateConfig(),
    onCheckUpdateClick: () -> Unit = {},
    onPinChange: (String) -> Unit,
    onBookConnectionClick: (String?) -> Unit,
    onRenewPlanClick: (planName: String, amount: Double, speedMbps: Int, days: Int) -> Unit,
    onNavigateToPlans: (String) -> Unit,
    onNavigateToTrack: () -> Unit,
    onOpenSpeedTest: () -> Unit,
    onOpenOperatorLogin: () -> Unit,
    onShowMessage: (String) -> Unit
) {
    val context = LocalContext.current
    val clipboard = LocalClipboardManager.current
    val requests = (requestsState as? UiState.Success)?.data.orEmpty()
    var pinCheckedMsg by remember {
        mutableStateOf("Serviceable! Fiber + One IPTV ready in Kalyan East (421306)")
    }
    var pinAvailable by remember { mutableStateOf(true) }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(OneClickLightBg),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        // 1. Deep Navy Hero Banner + PIN Checker + Glowing CTA
        item {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(
                        Brush.verticalGradient(
                            listOf(OneClickNavyDark, OneClickDeepNavy, OneClickNavyMid)
                        )
                    )
                    .padding(horizontal = 16.dp, vertical = 18.dp)
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
                    // Visible Live Diagnostic Version Status Pill
                    val installedVer = BuildConfig.INSTALLED_APP_VERSION
                    val latestLabel = if (androidUpdateStatus.latestVersion > 0) {
                        "v${androidUpdateStatus.latestVersion}"
                    } else {
                        "v..."
                    }
                    val hasNewerUpdate = androidUpdateStatus.latestVersion > installedVer
                    Surface(
                        color = if (hasNewerUpdate) Color(0xFF2D1610) else Color(0xFF06102A),
                        shape = RoundedCornerShape(12.dp),
                        border = BorderStroke(
                            1.dp,
                            when {
                                androidUpdateStatus.errorMessage != null -> Color(0xFFEF4444).copy(alpha = 0.6f)
                                hasNewerUpdate -> OneClickOrange
                                else -> Color(0xFF38BDF8).copy(alpha = 0.38f)
                            }
                        ),
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("home_version_status_pill")
                    ) {
                        Column(
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
                            verticalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = "App: v$installedVer | Latest: $latestLabel",
                                    color = if (hasNewerUpdate) OneClickOrangeBright else Color(0xFFE2E8F0),
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.Bold,
                                    fontFamily = MonoFontFamily,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                    modifier = Modifier.weight(1f)
                                )
                                TextButton(
                                    onClick = onCheckUpdateClick,
                                    contentPadding = PaddingValues(horizontal = 8.dp, vertical = 0.dp),
                                    modifier = Modifier
                                        .heightIn(min = 48.dp)
                                        .testTag("home_check_update_btn")
                                ) {
                                    Icon(
                                        imageVector = Icons.Filled.SystemUpdate,
                                        contentDescription = "Check Update",
                                        tint = if (hasNewerUpdate) OneClickOrangeBright else Color(0xFF38BDF8),
                                        modifier = Modifier.size(16.dp)
                                    )
                                    Spacer(Modifier.width(4.dp))
                                    Text(
                                        text = if (hasNewerUpdate) "Update v${androidUpdateStatus.latestVersion}" else "Check Update",
                                        color = if (hasNewerUpdate) OneClickOrangeBright else Color(0xFF38BDF8),
                                        fontSize = 11.5.sp,
                                        fontWeight = FontWeight.ExtraBold
                                    )
                                }
                            }
                            androidUpdateStatus.errorMessage?.let { err ->
                                Text(
                                    text = "Update check error: $err",
                                    color = Color(0xFFFCA5A5),
                                    fontSize = 10.5.sp,
                                    fontWeight = FontWeight.Medium
                                )
                            }
                        }
                    }

                    Text(
                        text = buildAnnotatedString {
                            withStyle(SpanStyle(color = Color.White)) {
                                append("High-speed fiber internet ")
                            }
                            withStyle(SpanStyle(color = OneClickOrangeBright)) {
                                append("& One IPTV ")
                            }
                            withStyle(SpanStyle(color = Color.White)) {
                                append("in Kalyan East")
                            }
                        },
                        style = MaterialTheme.typography.headlineLarge,
                        fontWeight = FontWeight.ExtraBold,
                        lineHeight = 34.sp
                    )

                    Text(
                        text = siteSettings.heroSubtitle,
                        style = MaterialTheme.typography.bodyMedium,
                        color = Color(0xFFCBD5E1)
                    )

                    // PIN Code Availability Checker
                    Surface(
                        color = Color(0xFF06102A),
                        shape = RoundedCornerShape(14.dp),
                        border = BorderStroke(1.dp, Color.White.copy(alpha = 0.18f)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier.padding(6.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            OutlinedTextField(
                                value = pinCheckCode,
                                onValueChange = {
                                    onPinChange(it)
                                    val digits = it.filter(Char::isDigit).take(6)
                                    if (digits.length == 6) {
                                        if (digits in siteSettings.serviceablePins) {
                                            pinAvailable = true
                                            pinCheckedMsg = "Serviceable! Fiber + One IPTV ready in $digits"
                                        } else {
                                            pinAvailable = false
                                            pinCheckedMsg = "PIN $digits eligible for priority feasibility check on booking."
                                        }
                                    }
                                },
                                leadingIcon = {
                                    Icon(
                                        imageVector = Icons.Filled.LocationOn,
                                        contentDescription = "PIN Code",
                                        tint = Color(0xFF38BDF8),
                                        modifier = Modifier.size(18.dp)
                                    )
                                },
                                placeholder = { Text("Enter 6-digit PIN", color = Color(0xFF94A3B8)) },
                                singleLine = true,
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                                colors = OutlinedTextFieldDefaults.colors(
                                    focusedTextColor = Color.White,
                                    unfocusedTextColor = Color.White,
                                    focusedBorderColor = Color.Transparent,
                                    unfocusedBorderColor = Color.Transparent,
                                    cursorColor = OneClickOrangeBright
                                ),
                                modifier = Modifier.weight(1f)
                            )
                            Button(
                                onClick = {
                                    if (pinCheckCode.length < 6) {
                                        pinAvailable = false
                                        pinCheckedMsg = "Please enter a valid 6-digit PIN (e.g. ${siteSettings.defaultPinCode})"
                                    } else if (pinCheckCode in siteSettings.serviceablePins) {
                                        pinAvailable = true
                                        pinCheckedMsg = "Serviceable! Same-day Fiber + One IPTV in $pinCheckCode"
                                    } else {
                                        pinAvailable = false
                                        pinCheckedMsg = "PIN $pinCheckCode feasibility check available on booking."
                                    }
                                },
                                shape = RoundedCornerShape(10.dp),
                                colors = ButtonDefaults.buttonColors(containerColor = OneClickDeepNavy),
                                contentPadding = PaddingValues(horizontal = 14.dp, vertical = 10.dp),
                                modifier = Modifier.testTag("pin_check_btn")
                            ) {
                                Text("Check PIN", fontWeight = FontWeight.Bold, color = Color.White)
                            }
                        }
                    }

                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Filled.CheckCircle,
                            contentDescription = null,
                            tint = if (pinAvailable) Color(0xFF4ADE80) else OneClickOrangeBright,
                            modifier = Modifier.size(16.dp)
                        )
                        Text(
                            text = pinCheckedMsg,
                            style = MaterialTheme.typography.bodySmall,
                            color = if (pinAvailable) Color(0xFF4ADE80) else OneClickOrangeBright,
                            fontWeight = FontWeight.Medium
                        )
                    }

                    // Prominent Glowing Primary CTA Button
                    Button(
                        onClick = { onBookConnectionClick(null) },
                        shape = RoundedCornerShape(14.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = OneClickOrange),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(54.dp)
                            .shadow(12.dp, RoundedCornerShape(14.dp), ambientColor = OneClickOrange, spotColor = OneClickOrange)
                            .testTag("hero_book_300_btn")
                    ) {
                        Text(
                            text = "Book Now Connection @ ₹300 - Click Now",
                            fontWeight = FontWeight.ExtraBold,
                            color = Color.White,
                            fontSize = 14.sp,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Button(
                            onClick = { onRenewPlanClick("100 Mbps Fiber • 1 Month (30 Days)", 650.0, 100, 30) },
                            shape = RoundedCornerShape(12.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = OneClickWhite),
                            modifier = Modifier
                                .weight(1f)
                                .height(46.dp)
                                .testTag("hero_renew_btn")
                        ) {
                            Icon(Icons.Filled.Payment, contentDescription = null, tint = OneClickDeepNavy, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Renew Plan", fontWeight = FontWeight.Bold, color = OneClickDeepNavy)
                        }

                        OutlinedButton(
                            onClick = onOpenSpeedTest,
                            shape = RoundedCornerShape(12.dp),
                            border = BorderStroke(1.dp, Color.White.copy(alpha = 0.45f)),
                            modifier = Modifier
                                .weight(1f)
                                .height(46.dp)
                        ) {
                            Icon(Icons.Filled.Speed, contentDescription = null, tint = Color.White, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Speed Test", fontWeight = FontWeight.Bold, color = Color.White)
                        }
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Button(
                            onClick = onNavigateToTrack,
                            shape = RoundedCornerShape(12.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF16254D)),
                            border = BorderStroke(1.dp, Color(0xFF38BDF8).copy(alpha = 0.5f)),
                            modifier = Modifier
                                .weight(1f)
                                .height(46.dp)
                                .testTag("home_track_booking_btn")
                        ) {
                            Icon(Icons.Filled.Search, contentDescription = null, tint = Color(0xFF38BDF8), modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Track Booking", fontWeight = FontWeight.Bold, color = Color.White, fontSize = 13.sp)
                        }

                        Button(
                            onClick = { launchExternalUrl(context, OneClickCatalog.GOOGLE_REVIEW_URL, onShowMessage) },
                            shape = RoundedCornerShape(12.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF16254D)),
                            border = BorderStroke(1.dp, OneClickOrange.copy(alpha = 0.6f)),
                            modifier = Modifier
                                .weight(1f)
                                .height(46.dp)
                                .testTag("home_google_review_btn")
                        ) {
                            Icon(Icons.Filled.Star, contentDescription = null, tint = OneClickOrangeBright, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Google Review", fontWeight = FontWeight.Bold, color = Color.White, fontSize = 13.sp)
                        }
                    }

                    // Website Hero Photo Card
                    Card(
                        shape = RoundedCornerShape(18.dp),
                        border = BorderStroke(1.dp, Color.White.copy(alpha = 0.2f)),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(160.dp)
                    ) {
                        Box(modifier = Modifier.fillMaxSize()) {
                            Image(
                                painter = painterResource(id = R.drawable.img_fiber_hero_1797318937164),
                                contentDescription = "OneClick Fiber Broadband and IPTV setup",
                                contentScale = ContentScale.Crop,
                                modifier = Modifier.fillMaxSize()
                            )
                            Box(
                                modifier = Modifier
                                    .fillMaxSize()
                                    .background(
                                        Brush.verticalGradient(
                                            listOf(Color.Transparent, Color(0xD9061336))
                                        )
                                    )
                            )
                            Column(
                                modifier = Modifier
                                    .align(Alignment.BottomStart)
                                    .padding(14.dp)
                            ) {
                                Text(
                                    text = "Kalyan East (421306) • Book Connection for ₹300 • 7208749934",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = Color(0xFFFDE68A)
                                )
                                Text(
                                    text = "One Broadband • One Entertainment for Home, Work & Gaming",
                                    style = MaterialTheme.typography.titleSmall,
                                    fontWeight = FontWeight.Bold,
                                    color = Color.White
                                )
                            }
                        }
                    }

                    // 2. 6 Quick Shortcuts Grid (2x3 colorful cards right below Hero)
                    Text(
                        text = "Quick Shortcuts • Tap any option",
                        style = MaterialTheme.typography.labelMedium,
                        color = Color(0xFF93C5FD),
                        fontWeight = FontWeight.SemiBold
                    )

                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            WebsiteShortcutTile(
                                title = "Book Now Connection @ ₹300 - Click Now",
                                subtitle = "Instant Booking",
                                icon = Icons.Filled.AddCircle,
                                bgColor = Color(0xFF7C2D12),
                                iconTint = Color(0xFFFB923C),
                                modifier = Modifier.weight(1f),
                                onClick = { onBookConnectionClick(null) }
                            )
                            WebsiteShortcutTile(
                                title = "Fiber Plans",
                                subtitle = "50 - 500 Mbps",
                                icon = Icons.Filled.Wifi,
                                bgColor = Color(0xFF154586),
                                iconTint = Color(0xFF60A5FA),
                                modifier = Modifier.weight(1f),
                                onClick = { onNavigateToPlans("Fiber") }
                            )
                        }
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            WebsiteShortcutTile(
                                title = "One IPTV & OTT Packs",
                                subtitle = "Live TV • ₹250+",
                                icon = Icons.Filled.Tv,
                                bgColor = Color(0xFF105264),
                                iconTint = Color(0xFF2DD4BF),
                                modifier = Modifier.weight(1f),
                                onClick = { onNavigateToPlans("IPTV") }
                            )
                            WebsiteShortcutTile(
                                title = "Renew Plan (UPI)",
                                subtitle = "PhonePe / GPay",
                                icon = Icons.Filled.Payment,
                                bgColor = Color(0xFF1B3B7B),
                                iconTint = Color(0xFF93C5FD),
                                modifier = Modifier.weight(1f),
                                onClick = { onRenewPlanClick("100 Mbps Fiber • 1 Month (30 Days)", 650.0, 100, 30) }
                            )
                        }
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            WebsiteShortcutTile(
                                title = "Track Booking",
                                subtitle = "by Mobile",
                                icon = Icons.Filled.Verified,
                                bgColor = Color(0xFF125B76),
                                iconTint = Color(0xFF38BDF8),
                                modifier = Modifier.weight(1f),
                                onClick = onNavigateToTrack
                            )
                            WebsiteShortcutTile(
                                title = "Refer & Earn",
                                subtitle = "1 Month Free Internet",
                                icon = Icons.Filled.Share,
                                bgColor = Color(0xFF4C2B84),
                                iconTint = Color(0xFFE879F9),
                                modifier = Modifier.weight(1f),
                                onClick = {
                                    clipboard.setText(AnnotatedString("Use my OneClick Internet referral code FIBER1M for 1 Month Free Internet!"))
                                    onShowMessage("Referral link copied! Earn 1 Month Free Internet on friend activation.")
                                }
                            )
                        }
                    }
                }
            }
        }

        // 2B. Promotional Horizontal Cards Right Below Quick Shortcuts Grid
        item {
            Column(
                modifier = Modifier.padding(horizontal = 16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Card(
                    onClick = { onNavigateToPlans("Fiber") },
                    shape = RoundedCornerShape(18.dp),
                    colors = CardDefaults.cardColors(containerColor = OneClickDeepNavy),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier.padding(16.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(14.dp)
                    ) {
                        Box(
                            modifier = Modifier
                                .size(48.dp)
                                .clip(CircleShape)
                                .background(OneClickOrange),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(Icons.Filled.Verified, contentDescription = null, tint = Color.White)
                        }
                        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Surface(color = Color(0xFF22C55E).copy(alpha = 0.2f), shape = RoundedCornerShape(50)) {
                                Text(
                                    text = "LIMITED OFFER",
                                    color = Color(0xFF4ADE80),
                                    style = MaterialTheme.typography.labelSmall,
                                    fontWeight = FontWeight.Bold,
                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp)
                                )
                            }
                            Text(
                                text = "1-Month Free Trial",
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.ExtraBold,
                                color = Color.White
                            )
                            Text(
                                text = "Available on select long-term fiber plans (12M & 24M).",
                                style = MaterialTheme.typography.bodySmall,
                                color = Color(0xFFCBD5E1)
                            )
                        }
                        Icon(
                            imageVector = Icons.AutoMirrored.Filled.ArrowForward,
                            contentDescription = "View Fiber Plans",
                            tint = Color.White.copy(alpha = 0.8f)
                        )
                    }
                }

                Card(
                    onClick = { onNavigateToPlans("IPTV") },
                    shape = RoundedCornerShape(18.dp),
                    colors = CardDefaults.cardColors(containerColor = OneClickWhite),
                    border = BorderStroke(1.5.dp, OneClickOrange),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier.padding(16.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(14.dp)
                    ) {
                        Box(
                            modifier = Modifier
                                .size(48.dp)
                                .clip(CircleShape)
                                .background(OneClickOrange.copy(alpha = 0.14f)),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(Icons.Filled.Tv, contentDescription = null, tint = OneClickOrange)
                        }
                        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Surface(color = OneClickOrange, shape = RoundedCornerShape(50)) {
                                Text(
                                    text = "BEST VALUE BUNDLE",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = Color.White,
                                    fontWeight = FontWeight.Bold,
                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp)
                                )
                            }
                            Text(
                                text = "4-in-1 Combo Pack",
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.ExtraBold,
                                color = OneClickDeepNavy
                            )
                            Text(
                                text = "High-Speed Fiber + One IPTV + OTT Apps + Free Wi-Fi Router",
                                style = MaterialTheme.typography.bodySmall,
                                color = OneClickTextMuted
                            )
                        }
                        Icon(
                            imageVector = Icons.AutoMirrored.Filled.ArrowForward,
                            contentDescription = "View IPTV & OTT Packs",
                            tint = OneClickOrange
                        )
                    }
                }
            }
        }

        // Live Recent Connection Bookings Preview (if any exist)
        if (requests.isNotEmpty()) {
            item {
                Column(modifier = Modifier.padding(horizontal = 16.dp)) {
                    Card(
                        onClick = onNavigateToTrack,
                        shape = RoundedCornerShape(18.dp),
                        colors = CardDefaults.cardColors(containerColor = OneClickWhite),
                        border = BorderStroke(1.5.dp, OneClickOrange),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text("Recent ₹300 Bookings", fontWeight = FontWeight.Bold, color = OneClickDeepNavy)
                                Text("Track All ->", style = MaterialTheme.typography.labelSmall, color = OneClickOrange, fontWeight = FontWeight.Bold)
                            }
                            requests.take(2).forEach { req ->
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text("${req.fullName} • ${req.selectedPlanName}", fontWeight = FontWeight.SemiBold, color = OneClickTextPrimary)
                                        Text(req.mobileNumber, style = MaterialTheme.typography.bodySmall, color = OneClickTextMuted)
                                    }
                                    Surface(
                                        color = if (req.parsedStatus == ConnectionStatus.APPROVED) Color(0xFFDCFCE7) else Color(0xFFFFEDE5),
                                        shape = RoundedCornerShape(50)
                                    ) {
                                        Text(
                                            text = req.parsedStatus.label,
                                            style = MaterialTheme.typography.labelSmall,
                                            color = if (req.parsedStatus == ConnectionStatus.APPROVED) OneClickGreen else OneClickOrange,
                                            fontWeight = FontWeight.Bold,
                                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        // 3. Popular Fiber Plans Scrollable Section (50 Mbps, 100 Mbps, 200 Mbps)
        item {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "Popular Fiber Plans",
                            style = MaterialTheme.typography.titleLarge,
                            fontWeight = FontWeight.Bold,
                            color = OneClickDeepNavy
                        )
                        Text(
                            text = "Unlimited Data • 100% Fiber • 24x7 Support",
                            style = MaterialTheme.typography.bodySmall,
                            color = OneClickTextMuted
                        )
                    }
                    TextButton(onClick = { onNavigateToPlans("Fiber") }) {
                        Text("View All", color = OneClickOrange, fontWeight = FontWeight.Bold)
                        Spacer(Modifier.width(2.dp))
                        Icon(Icons.AutoMirrored.Filled.ArrowForward, contentDescription = null, tint = OneClickOrange, modifier = Modifier.size(16.dp))
                    }
                }

                LazyRow(
                    contentPadding = PaddingValues(horizontal = 16.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    items(fiberPackages.take(3), key = { it.id }) { pkg ->
                        PopularFiberPackageCard(
                            pkg = pkg,
                            onRenewPay = { rate ->
                                onRenewPlanClick(
                                    "${pkg.speedMbps} Mbps Fiber • ${rate.cycleLabel}",
                                    rate.totalPrice.toDouble(),
                                    pkg.speedMbps,
                                    rate.days
                                )
                            },
                            onBookNew = { rate ->
                                onBookConnectionClick(OneClickCatalog.formatPlanChoiceLabel(pkg, rate))
                            }
                        )
                    }
                }
            }
        }

        // 4. Bottom Google Review Card & 24x7 Kalyan East Support Call/WhatsApp Strip
        item {
            Column(
                modifier = Modifier.padding(horizontal = 16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Card(
                    onClick = { launchExternalUrl(context, siteSettings.googleReviewUrl, onShowMessage) },
                    shape = RoundedCornerShape(18.dp),
                    colors = CardDefaults.cardColors(containerColor = OneClickWhite),
                    border = BorderStroke(1.dp, OneClickBorderLight),
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("home_google_review_card")
                ) {
                    Row(
                        modifier = Modifier.padding(16.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Box(
                            modifier = Modifier
                                .size(44.dp)
                                .clip(CircleShape)
                                .background(Color(0xFFDCFCE7)),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(Icons.Filled.RateReview, contentDescription = null, tint = OneClickGreen)
                        }
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "Love our service? Rate Us on Google",
                                fontWeight = FontWeight.Bold,
                                color = OneClickDeepNavy
                            )
                            Text(
                                text = "Tap to leave a 5-star Google review",
                                style = MaterialTheme.typography.bodySmall,
                                color = OneClickTextMuted
                            )
                        }
                        Button(
                            onClick = { launchExternalUrl(context, siteSettings.googleReviewUrl, onShowMessage) },
                            shape = RoundedCornerShape(10.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = OneClickGreen)
                        ) {
                            Text("Rate Us", color = Color.White, fontWeight = FontWeight.Bold)
                        }
                    }
                }

                Card(
                    shape = RoundedCornerShape(18.dp),
                    colors = CardDefaults.cardColors(containerColor = OneClickDeepNavy),
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("home_support_strip")
                ) {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text(
                                text = "24x7 Kalyan East Support: ${siteSettings.supportPhone}",
                                style = MaterialTheme.typography.titleSmall,
                                fontWeight = FontWeight.Bold,
                                color = Color.White
                            )
                            Text(
                                text = "Instant fiber help, new connection query & quick activation",
                                style = MaterialTheme.typography.bodySmall,
                                color = Color(0xFFCBD5E1)
                            )
                        }
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Button(
                                onClick = { launchDialer(context, siteSettings.supportPhone, onShowMessage) },
                                shape = RoundedCornerShape(10.dp),
                                colors = ButtonDefaults.buttonColors(containerColor = OneClickOrange),
                                modifier = Modifier.weight(1f)
                            ) {
                                Icon(Icons.Filled.Call, contentDescription = "Call ${siteSettings.supportPhone}", modifier = Modifier.size(16.dp))
                                Spacer(Modifier.width(6.dp))
                                Text("Call Now", fontWeight = FontWeight.Bold, color = Color.White)
                            }
                            Button(
                                onClick = { launchWhatsApp(context, siteSettings.whatsappNumber, onShowMessage) },
                                shape = RoundedCornerShape(10.dp),
                                colors = ButtonDefaults.buttonColors(containerColor = OneClickWhatsAppGreen),
                                modifier = Modifier.weight(1f)
                            ) {
                                Icon(Icons.Filled.Chat, contentDescription = "WhatsApp ${siteSettings.whatsappNumber}", modifier = Modifier.size(16.dp))
                                Spacer(Modifier.width(6.dp))
                                Text("WhatsApp", fontWeight = FontWeight.Bold, color = Color.White)
                            }
                        }
                    }
                }

                Surface(
                    color = OneClickWhite,
                    shape = RoundedCornerShape(14.dp),
                    border = BorderStroke(1.dp, OneClickBorderLight),
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("home_app_version_footer")
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp, vertical = 12.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "OneClick Internet Broadband",
                            style = MaterialTheme.typography.labelMedium,
                            color = OneClickTextMuted,
                            fontWeight = FontWeight.SemiBold
                        )
                        Text(
                            text = "App: v${BuildConfig.INSTALLED_APP_VERSION} | Latest: ${if (androidUpdateStatus.latestVersion > 0) "v${androidUpdateStatus.latestVersion}" else "v..."}",
                            style = MaterialTheme.typography.labelMedium,
                            color = OneClickDeepNavy,
                            fontWeight = FontWeight.Bold
                        )
                    }
                }

                Spacer(modifier = Modifier.height(64.dp))
            }
        }
    }
}

@Composable
private fun WebsiteShortcutTile(
    title: String,
    subtitle: String,
    icon: ImageVector,
    bgColor: Color,
    iconTint: Color,
    modifier: Modifier = Modifier,
    onClick: () -> Unit
) {
    Card(
        onClick = onClick,
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = bgColor),
        border = BorderStroke(1.dp, Color.White.copy(alpha = 0.16f)),
        modifier = modifier
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Box(
                    modifier = Modifier
                        .size(32.dp)
                        .clip(RoundedCornerShape(9.dp))
                        .background(Color.White.copy(alpha = 0.14f)),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(icon, contentDescription = null, tint = iconTint, modifier = Modifier.size(18.dp))
                }
                Icon(
                    imageVector = Icons.AutoMirrored.Filled.ArrowForward,
                    contentDescription = null,
                    tint = Color.White.copy(alpha = 0.65f),
                    modifier = Modifier.size(15.dp)
                )
            }
            Text(
                text = title,
                style = MaterialTheme.typography.titleSmall,
                fontWeight = FontWeight.Bold,
                color = Color.White,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                text = subtitle,
                style = MaterialTheme.typography.bodySmall,
                color = Color.White.copy(alpha = 0.85f),
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

@Composable
private fun PopularFiberPackageCard(
    pkg: FiberPlanPackage,
    onRenewPay: (com.example.data.PlanTierRate) -> Unit,
    onBookNew: (com.example.data.PlanTierRate) -> Unit
) {
    val accent = Color(pkg.accentHex)
    var selectedIdx by remember { mutableIntStateOf(0) }
    val activeRate = pkg.rates[selectedIdx]
    val formattedPrice = OneClickCatalog.formatInr(activeRate.totalPrice)

    Card(
        shape = RoundedCornerShape(18.dp),
        colors = CardDefaults.cardColors(containerColor = OneClickWhite),
        border = BorderStroke(if (pkg.popular) 2.dp else 1.dp, if (pkg.popular) OneClickOrange else OneClickBorderLight),
        modifier = Modifier.width(268.dp)
    ) {
        Column {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(accent)
                    .padding(horizontal = 16.dp, vertical = 12.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "${pkg.speedMbps} Mbps",
                        style = MaterialTheme.typography.headlineSmall,
                        fontWeight = FontWeight.ExtraBold,
                        color = Color.White
                    )
                    if (activeRate.saveTag != null) {
                        Surface(color = Color.White, shape = RoundedCornerShape(50)) {
                            Text(
                                text = activeRate.saveTag.uppercase(),
                                style = MaterialTheme.typography.labelSmall,
                                color = accent,
                                fontWeight = FontWeight.ExtraBold,
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp)
                            )
                        }
                    } else if (pkg.popular) {
                        Surface(color = OneClickOrange, shape = RoundedCornerShape(50)) {
                            Text(
                                text = "POPULAR",
                                style = MaterialTheme.typography.labelSmall,
                                color = Color.White,
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp)
                            )
                        }
                    }
                }
            }

            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Text(pkg.tagline, style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold, color = OneClickDeepNavy)

                // Quick 1M / 6M / 12M / 24M switcher right on the card
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    pkg.rates.forEachIndexed { idx, r ->
                        val isSel = idx == selectedIdx
                        Surface(
                            onClick = { selectedIdx = idx },
                            color = if (isSel) accent else Color(0xFFF1F5F9),
                            shape = RoundedCornerShape(8.dp),
                            modifier = Modifier.weight(1f)
                        ) {
                            Text(
                                text = r.shortCycleLabel,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold,
                                color = if (isSel) Color.White else OneClickDeepNavy,
                                textAlign = androidx.compose.ui.text.style.TextAlign.Center,
                                modifier = Modifier.padding(vertical = 5.dp)
                            )
                        }
                    }
                }

                Row(verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(
                        text = formattedPrice,
                        style = MaterialTheme.typography.headlineMedium.copy(fontFamily = MonoFontFamily),
                        fontWeight = FontWeight.ExtraBold,
                        color = OneClickOrange
                    )
                    Text("/ ${activeRate.days} Days", style = MaterialTheme.typography.bodySmall, color = OneClickTextMuted)
                }

                Text(
                    text = "${activeRate.perMonthNote} • No Hidden Charges",
                    style = MaterialTheme.typography.labelSmall,
                    color = OneClickGreen,
                    fontWeight = FontWeight.Bold
                )

                Button(
                    onClick = { onRenewPay(activeRate) },
                    shape = RoundedCornerShape(10.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = OneClickDeepNavy),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Renew / Pay $formattedPrice", fontWeight = FontWeight.Bold, color = Color.White)
                }
                OutlinedButton(
                    onClick = { onBookNew(activeRate) },
                    shape = RoundedCornerShape(10.dp),
                    border = BorderStroke(1.dp, OneClickOrange),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Book New Connection", fontWeight = FontWeight.Bold, color = OneClickOrange, fontSize = 12.sp)
                }
            }
        }
    }
}

