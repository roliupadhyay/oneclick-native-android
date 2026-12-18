package com.example.ui

import android.app.DatePickerDialog
import android.app.TimePickerDialog
import android.content.Context
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.AutoAwesome
import android.net.Uri
import androidx.compose.material.icons.outlined.Campaign
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.DeleteOutline
import androidx.compose.material.icons.outlined.Download
import androidx.compose.material.icons.outlined.EditNote
import androidx.compose.material.icons.outlined.NotificationsActive
import androidx.compose.material.icons.outlined.NotificationsOff
import androidx.compose.material.icons.outlined.PauseCircleOutline
import androidx.compose.material.icons.outlined.PlayCircleOutline
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.Save
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.Share
import androidx.compose.material.icons.outlined.WarningAmber
import com.example.data.OneClickCatalog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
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
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.CustomerAccountRecord
import com.example.data.NocActivityLog
import com.example.data.PushAlert
import com.example.data.ServiceAlertTemplates
import com.example.data.TopBannerSettings
import com.example.ui.theme.MonoFontFamily
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

private enum class ConsoleTab(val label: String) {
    CREATE("Create & Publish Notice"),
    MANAGE("Manage Notices"),
    REPORTS("Reports & Logs")
}

private enum class AudienceScope(val key: String, val label: String) {
    ALL("all", "All Customers & Visitors"),
    AREAS("areas", "Selected Areas Only"),
    SPECIFIC("specific", "Specific Customers")
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun NocServiceAlertConsoleModule(
    notices: List<PushAlert>,
    allCustomers: List<CustomerAccountRecord>,
    topBannerSettings: TopBannerSettings,
    deviceTokensCount: Int,
    activityLogs: List<NocActivityLog>,
    isAreaNoticeMode: Boolean = false,
    onToggleTopBanner: (Boolean) -> Unit,
    onSyncNow: () -> Unit,
    onPublishConsoleNotice: (alert: PushAlert, sendFcmPush: Boolean) -> Unit,
    onUpdateNoticeStatus: (noticeId: String, newStatus: String, isActive: Boolean) -> Unit,
    onDeleteNotice: (noticeId: String) -> Unit,
    onShowMessage: (String) -> Unit
) {
    val context = LocalContext.current
    var activeTab by remember { mutableStateOf(ConsoleTab.CREATE) }

    // Compose state (initialized immediately with ready-to-send EN + Marathi template)
    val initialType = if (isAreaNoticeMode) "Maintenance" else "Service Down"
    val initialCategory = if (isAreaNoticeMode) "Area-wise Internet Outage" else "Fiber Cable Cut"
    val initialTemplate = remember(isAreaNoticeMode) {
        ServiceAlertTemplates.generate(
            noticeType = initialType,
            issueCategory = initialCategory,
            areaLabel = "Kalyan East (421306)",
            estRestorationLabel = null
        )
    }

    var selectedType by remember(isAreaNoticeMode) { mutableStateOf(initialType) }
    var issueCategory by remember(isAreaNoticeMode) { mutableStateOf(initialCategory) }
    var issueDropdownExpanded by remember { mutableStateOf(false) }
    var priority by remember(isAreaNoticeMode) { mutableStateOf("Important") }

    var titleEn by remember(isAreaNoticeMode) { mutableStateOf(initialTemplate.titleEn) }
    var bodyEn by remember(isAreaNoticeMode) { mutableStateOf(initialTemplate.bodyEn) }
    var titleMr by remember(isAreaNoticeMode) { mutableStateOf(initialTemplate.titleMr) }
    var bodyMr by remember(isAreaNoticeMode) { mutableStateOf(initialTemplate.bodyMr) }

    var audienceScope by remember(isAreaNoticeMode) {
        mutableStateOf(if (isAreaNoticeMode) AudienceScope.AREAS else AudienceScope.ALL)
    }
    var selectedAreas by remember { mutableStateOf(setOf("Kalyan East (421306)")) }
    var customerSearch by remember { mutableStateOf("") }
    var selectedCustomerIds by remember { mutableStateOf(emptySet<String>()) }

    var startTimeMillis by remember { mutableLongStateOf(System.currentTimeMillis()) }
    var estRestorationMillis by remember { mutableLongStateOf(0L) }
    var endTimeMillis by remember { mutableLongStateOf(0L) }

    var sendFcmPush by remember { mutableStateOf(true) }
    var manageFilter by remember { mutableStateOf("All") }

    val availableAreas = remember(allCustomers) {
        val dynamic = allCustomers.flatMap { c ->
            listOfNotNull(
                c.area.trim().takeIf { it.isNotBlank() },
                c.pinCode.trim().takeIf { it.isNotBlank() }
            )
        }
        (ServiceAlertTemplates.standardAreas + dynamic).distinct()
    }

    val matchedCustomerCount = remember(allCustomers, audienceScope, selectedAreas, selectedCustomerIds) {
        when (audienceScope) {
            AudienceScope.ALL -> allCustomers.size
            AudienceScope.AREAS -> {
                if (selectedAreas.isEmpty()) 0
                else allCustomers.count { cust ->
                    val haystack = "${cust.area} ${cust.address} ${cust.pinCode}".lowercase(Locale.ENGLISH)
                    selectedAreas.any { area ->
                        val token = area.substringBefore("(").trim().lowercase(Locale.ENGLISH)
                        val pinToken = Regex("\\d{6}").find(area)?.value.orEmpty()
                        (token.isNotBlank() && haystack.contains(token)) ||
                            (pinToken.isNotBlank() && haystack.contains(pinToken))
                    }
                }
            }
            AudienceScope.SPECIFIC -> selectedCustomerIds.size
        }
    }

    val activeNoticesCount = remember(notices) {
        notices.count { it.isLiveForCustomers }
    }
    val scheduledNoticesCount = remember(notices) {
        notices.count { it.status.equals("scheduled", ignoreCase = true) }
    }
    val draftNoticesCount = remember(notices) {
        notices.count { it.status.equals("draft", ignoreCase = true) }
    }

    fun computeAreaLabel(
        scope: AudienceScope = audienceScope,
        areas: Set<String> = selectedAreas,
        pickedIds: Set<String> = selectedCustomerIds
    ): String = when (scope) {
        AudienceScope.ALL -> "Kalyan East (421306)"
        AudienceScope.AREAS -> areas.joinToString(", ").ifBlank { "Kalyan East (421306)" }
        AudienceScope.SPECIFIC -> if (pickedIds.isEmpty()) "Selected Subscribers" else "${pickedIds.size} Selected Subscribers"
    }

    fun applyAutoFillTemplate(
        type: String = selectedType,
        category: String = issueCategory,
        areaText: String = computeAreaLabel(),
        etaMillis: Long = estRestorationMillis,
        showToast: Boolean = false
    ) {
        val etaLabel = etaMillis.takeIf { it > 0L }?.let { formatConsoleDateTime(it) }
        val generated = ServiceAlertTemplates.generate(
            noticeType = type,
            issueCategory = category,
            areaLabel = areaText,
            estRestorationLabel = etaLabel
        )
        titleEn = generated.titleEn
        bodyEn = generated.bodyEn
        titleMr = generated.titleMr
        bodyMr = generated.bodyMr
        if (showToast) {
            onShowMessage("Auto-filled EN + मराठी template for $type!")
        }
    }

    fun buildAlertObject(targetStatus: String, activeFlag: Boolean, pushFlag: Boolean): PushAlert {
        return PushAlert(
            id = "notice_${System.currentTimeMillis()}",
            title = titleEn.trim(),
            body = bodyEn.trim(),
            titleMr = titleMr.trim(),
            bodyMr = bodyMr.trim(),
            category = issueCategory,
            timestampLabel = "Just now",
            createdAtMillis = System.currentTimeMillis(),
            noticeType = selectedType,
            issueCategory = issueCategory,
            priority = priority,
            status = targetStatus,
            isActive = activeFlag,
            targetAudienceType = audienceScope.key,
            targetAreas = if (audienceScope == AudienceScope.AREAS) selectedAreas.toList() else emptyList(),
            targetCustomerIds = if (audienceScope == AudienceScope.SPECIFIC) selectedCustomerIds.toList() else emptyList(),
            startTimeMillis = startTimeMillis,
            estRestorationMillis = estRestorationMillis,
            endTimeMillis = endTimeMillis,
            pushSent = pushFlag
        )
    }

    fun clearComposer() {
        estRestorationMillis = 0L
        endTimeMillis = 0L
        applyAutoFillTemplate(etaMillis = 0L, showToast = false)
    }

    LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
        modifier = Modifier
            .fillMaxSize()
            .testTag("noc_service_alert_console")
    ) {
        // 1. Console Header & Top Banner Toggle
        item {
            NocDarkCard(borderColor = NocCyan.copy(alpha = 0.35f)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.Top
                ) {
                    Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(
                            text = if (isAreaNoticeMode) "AREA-WISE OPERATIONS & FCM" else "NOC BROADCAST & LIVE SYNC",
                            color = NocCyan,
                            fontSize = 10.sp,
                            fontWeight = FontWeight.ExtraBold,
                            letterSpacing = 0.9.sp
                        )
                        Text(
                            text = "Service Alert & Push Notification Console",
                            color = NocTextWhite,
                            fontSize = 19.sp,
                            fontWeight = FontWeight.ExtraBold
                        )
                        Text(
                            text = "Bilingual EN + मराठी alerts synced live to Firestore 'notices', 'app_config/banner_settings' & FCM Push.",
                            color = NocTextMuted,
                            fontSize = 11.5.sp,
                            lineHeight = 16.sp
                        )
                    }
                    Surface(
                        onClick = onSyncNow,
                        color = Color(0xFF0E2544),
                        border = BorderStroke(1.dp, NocCyan.copy(alpha = 0.45f)),
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier
                            .minimumInteractiveComponentSize()
                            .testTag("console_sync_now_btn")
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(5.dp)
                        ) {
                            Icon(Icons.Outlined.Refresh, contentDescription = "Sync Now", tint = NocCyan, modifier = Modifier.size(16.dp))
                            Text("Sync Now", color = NocCyan, fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
                        }
                    }
                }

                // Live Active / Scheduled / Device Tokens Counters
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    ConsoleStatPill(
                        label = "Active Notices",
                        value = activeNoticesCount.toString(),
                        color = NocGreen,
                        modifier = Modifier.weight(1f)
                    )
                    ConsoleStatPill(
                        label = "Scheduled",
                        value = scheduledNoticesCount.toString(),
                        color = NocAmber,
                        modifier = Modifier.weight(1f)
                    )
                    ConsoleStatPill(
                        label = "App Devices",
                        value = deviceTokensCount.toString(),
                        color = NocCyan,
                        modifier = Modifier.weight(1f)
                    )
                }

                // Top Banner Global Toggle (app_config/banner_settings)
                val bannerOn = topBannerSettings.isEnabled
                Surface(
                    color = if (bannerOn) Color(0xFF0F2E22) else Color(0xFF2D161E),
                    border = BorderStroke(1.dp, if (bannerOn) NocGreen.copy(alpha = 0.55f) else NocRed.copy(alpha = 0.55f)),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(
                        modifier = Modifier.padding(12.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                modifier = Modifier.weight(1f)
                            ) {
                                Icon(
                                    imageVector = if (bannerOn) Icons.Outlined.NotificationsActive else Icons.Outlined.NotificationsOff,
                                    contentDescription = null,
                                    tint = if (bannerOn) NocGreen else NocRed,
                                    modifier = Modifier.size(20.dp)
                                )
                                Column {
                                    Text(
                                        text = if (bannerOn) "Top Banner is ON" else "Top Banner is OFF",
                                        color = NocTextWhite,
                                        fontSize = 13.sp,
                                        fontWeight = FontWeight.ExtraBold
                                    )
                                    Text(
                                        text = "Synced via Firestore app_config/banner_settings",
                                        color = NocTextMuted,
                                        fontSize = 10.5.sp
                                    )
                                }
                            }
                            NocStatusChip(if (bannerOn) "LIVE" else "HIDDEN", if (bannerOn) NocGreen else NocRed)
                        }

                        Button(
                            onClick = { onToggleTopBanner(!bannerOn) },
                            colors = ButtonDefaults.buttonColors(
                                containerColor = if (bannerOn) NocRed else NocGreen
                            ),
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .heightIn(min = 48.dp)
                                .testTag("toggle_top_banner_btn")
                        ) {
                            Text(
                                text = if (bannerOn) {
                                    "Turn Off Top Banner (Web + Android APK + iPhone)"
                                } else {
                                    "Turn On Top Banner (Web + Android APK + iPhone)"
                                },
                                color = Color.White,
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold,
                                textAlign = TextAlign.Center
                            )
                        }
                    }
                }

                // 3 Console Tabs
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    ConsoleTab.entries.forEach { tab ->
                        val selected = tab == activeTab
                        val badgeSuffix = when (tab) {
                            ConsoleTab.CREATE -> ""
                            ConsoleTab.MANAGE -> " (${notices.size})"
                            ConsoleTab.REPORTS -> ""
                        }
                        Surface(
                            onClick = { activeTab = tab },
                            color = if (selected) NocOrange else NocFieldBg,
                            border = BorderStroke(1.dp, if (selected) NocOrange else NocCardBorder),
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier
                                .weight(1f)
                                .heightIn(min = 48.dp)
                                .testTag("console_tab_${tab.name.lowercase(Locale.ENGLISH)}")
                        ) {
                            Box(
                                contentAlignment = Alignment.Center,
                                modifier = Modifier.padding(horizontal = 6.dp, vertical = 6.dp)
                            ) {
                                Text(
                                    text = "${tab.label}$badgeSuffix",
                                    color = if (selected) Color.White else NocTextMuted,
                                    fontSize = 10.5.sp,
                                    fontWeight = if (selected) FontWeight.ExtraBold else FontWeight.SemiBold,
                                    textAlign = TextAlign.Center,
                                    maxLines = 2,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                        }
                    }
                }
            }
        }

        when (activeTab) {
            ConsoleTab.CREATE -> {
                // 2. Compose New Service Notice (Type + Issue Category + Priority + Auto-Fill)
                item {
                    NocDarkCard {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = "Compose New Service Notice",
                                color = NocTextWhite,
                                fontSize = 15.5.sp,
                                fontWeight = FontWeight.ExtraBold,
                                modifier = Modifier.weight(1f)
                            )
                            Button(
                                onClick = { applyAutoFillTemplate(showToast = true) },
                                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF1D4ED8)),
                                shape = RoundedCornerShape(10.dp),
                                contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
                                modifier = Modifier
                                    .heightIn(min = 48.dp)
                                    .testTag("alert_autofill_template_btn")
                            ) {
                                Icon(Icons.Outlined.AutoAwesome, contentDescription = null, tint = Color.White, modifier = Modifier.size(16.dp))
                                Spacer(Modifier.width(5.dp))
                                Text("Auto-Fill Template (EN + MR)", color = Color.White, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                            }
                        }

                        Text(
                            text = "Notification Type Quick Select (EN + मराठी)",
                            color = NocTextMuted,
                            fontSize = 11.5.sp,
                            fontWeight = FontWeight.Bold
                        )

                        // 2-Column Grid for 5 Notification Types
                        val typeRows = ServiceAlertTemplates.notificationTypes.chunked(2)
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            typeRows.forEach { rowItems ->
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    rowItems.forEach { option ->
                                        val isSelected = selectedType == option.key
                                        Surface(
                                            onClick = {
                                                selectedType = option.key
                                                issueCategory = option.defaultIssueCategory
                                                priority = option.defaultPriority
                                                applyAutoFillTemplate(
                                                    type = option.key,
                                                    category = option.defaultIssueCategory,
                                                    showToast = false
                                                )
                                            },
                                            color = if (isSelected) NocOrange.copy(alpha = 0.2f) else NocFieldBg,
                                            border = BorderStroke(1.5.dp, if (isSelected) NocOrange else NocCardBorder),
                                            shape = RoundedCornerShape(12.dp),
                                            modifier = Modifier
                                                .weight(1f)
                                                .heightIn(min = 54.dp)
                                                .testTag("notice_type_${option.key.lowercase(Locale.ENGLISH).replace(" ", "_")}")
                                        ) {
                                            Column(
                                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
                                                verticalArrangement = Arrangement.Center
                                            ) {
                                                Text(
                                                    text = option.labelEn,
                                                    color = if (isSelected) NocOrangeBright else NocTextWhite,
                                                    fontSize = 12.5.sp,
                                                    fontWeight = FontWeight.ExtraBold,
                                                    maxLines = 1,
                                                    overflow = TextOverflow.Ellipsis
                                                )
                                                Text(
                                                    text = option.labelMr,
                                                    color = if (isSelected) Color(0xFFFED7AA) else NocTextMuted,
                                                    fontSize = 11.sp,
                                                    fontWeight = FontWeight.Medium,
                                                    maxLines = 1,
                                                    overflow = TextOverflow.Ellipsis
                                                )
                                            }
                                        }
                                    }
                                    if (rowItems.size == 1) {
                                        Spacer(modifier = Modifier.weight(1f))
                                    }
                                }
                            }
                        }

                        // Detailed Issue Category Dropdown
                        Text(
                            text = "DETAILED ISSUE CATEGORY",
                            color = NocTextMuted,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.ExtraBold,
                            letterSpacing = 0.7.sp
                        )
                        ExposedDropdownMenuBox(
                            expanded = issueDropdownExpanded,
                            onExpandedChange = { issueDropdownExpanded = !issueDropdownExpanded }
                        ) {
                            OutlinedTextField(
                                value = issueCategory,
                                onValueChange = {},
                                readOnly = true,
                                trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = issueDropdownExpanded) },
                                shape = RoundedCornerShape(12.dp),
                                colors = OutlinedTextFieldDefaults.colors(
                                    focusedContainerColor = NocFieldBg,
                                    unfocusedContainerColor = NocFieldBg,
                                    focusedBorderColor = NocCyan,
                                    unfocusedBorderColor = NocCardBorder,
                                    focusedTextColor = NocTextWhite,
                                    unfocusedTextColor = NocTextWhite
                                ),
                                modifier = Modifier
                                    .menuAnchor(MenuAnchorType.PrimaryNotEditable)
                                    .fillMaxWidth()
                                    .testTag("issue_category_dropdown")
                            )
                            ExposedDropdownMenu(
                                expanded = issueDropdownExpanded,
                                onDismissRequest = { issueDropdownExpanded = false },
                                containerColor = NocCardBg
                            ) {
                                ServiceAlertTemplates.issueCategories.forEach { cat ->
                                    DropdownMenuItem(
                                        text = {
                                            Text(
                                                text = cat,
                                                color = if (cat == issueCategory) NocOrangeBright else NocTextWhite,
                                                fontWeight = if (cat == issueCategory) FontWeight.Bold else FontWeight.Normal
                                            )
                                        },
                                        onClick = {
                                            issueCategory = cat
                                            issueDropdownExpanded = false
                                            val mappedType = when (cat) {
                                                "Service Restored" -> "Service Restored"
                                                "Server Maintenance", "Planned Maintenance" -> "Maintenance"
                                                "Fiber Cable Cut" -> "Fiber Cut"
                                                "Upstream ISP Problem" -> "Slow Internet"
                                                else -> selectedType
                                            }
                                            selectedType = mappedType
                                            applyAutoFillTemplate(
                                                type = mappedType,
                                                category = cat,
                                                showToast = false
                                            )
                                        }
                                    )
                                }
                            }
                        }

                        // Priority Level Selector
                        Text(
                            text = "Priority Level",
                            color = NocTextMuted,
                            fontSize = 11.5.sp,
                            fontWeight = FontWeight.Bold
                        )
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            ServiceAlertTemplates.priorities.forEach { level ->
                                val selected = priority == level
                                val levelColor = when (level) {
                                    "Emergency" -> NocRed
                                    "Important" -> NocAmber
                                    else -> NocCyan
                                }
                                Surface(
                                    onClick = { priority = level },
                                    color = if (selected) levelColor.copy(alpha = 0.22f) else NocFieldBg,
                                    border = BorderStroke(1.5.dp, if (selected) levelColor else NocCardBorder),
                                    shape = RoundedCornerShape(10.dp),
                                    modifier = Modifier
                                        .weight(1f)
                                        .heightIn(min = 48.dp)
                                        .testTag("priority_${level.lowercase(Locale.ENGLISH)}")
                                ) {
                                    Box(contentAlignment = Alignment.Center, modifier = Modifier.padding(horizontal = 6.dp)) {
                                        Text(
                                            text = level,
                                            color = if (selected) levelColor else NocTextMuted,
                                            fontSize = 12.sp,
                                            fontWeight = FontWeight.ExtraBold
                                        )
                                    }
                                }
                            }
                        }

                        Surface(
                            color = if (priority == "Emergency") NocRed.copy(alpha = 0.14f) else NocFieldBg,
                            border = BorderStroke(
                                1.dp,
                                if (priority == "Emergency") NocRed.copy(alpha = 0.5f) else NocCardBorder
                            ),
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier.padding(10.dp),
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Icon(
                                    imageVector = Icons.Outlined.WarningAmber,
                                    contentDescription = null,
                                    tint = if (priority == "Emergency") NocRed else NocAmber,
                                    modifier = Modifier.size(18.dp)
                                )
                                Text(
                                    text = "Emergency: Triggers Full-Screen Alert on site/app open until acknowledged + High-Priority Push",
                                    color = if (priority == "Emergency") Color(0xFFFCA5A5) else NocTextMuted,
                                    fontSize = 11.sp,
                                    lineHeight = 15.sp,
                                    fontWeight = FontWeight.SemiBold
                                )
                            }
                        }
                    }
                }

                // 3. Bilingual Content (English + Marathi)
                item {
                    NocDarkCard {
                        Text(
                            text = "English Notice Content",
                            color = NocCyan,
                            fontSize = 13.sp,
                            fontWeight = FontWeight.ExtraBold
                        )
                        NocDarkTextField(
                            value = titleEn,
                            onValueChange = { titleEn = it },
                            label = "Notice Title (English) *",
                            placeholder = "e.g. Service Alert: Temporary Outage in Kalyan East",
                            modifier = Modifier.testTag("alert_title_en_input")
                        )
                        NocDarkTextField(
                            value = bodyEn,
                            onValueChange = { bodyEn = it },
                            label = "Notice Message (English) *",
                            placeholder = "Enter clear English notice details for customers...",
                            singleLine = false,
                            minLines = 3,
                            modifier = Modifier.testTag("alert_body_en_input")
                        )

                        HorizontalDivider(color = NocCardBorder, modifier = Modifier.padding(vertical = 4.dp))

                        Text(
                            text = "मराठी सूचना मजकूर (Marathi)",
                            color = NocOrangeBright,
                            fontSize = 13.sp,
                            fontWeight = FontWeight.ExtraBold
                        )
                        NocDarkTextField(
                            value = titleMr,
                            onValueChange = { titleMr = it },
                            label = "Notice Title (मराठी शीर्षक)",
                            placeholder = "उदा. सेवा सूचना: कल्याण पूर्व भागात इंटरनेट सेवा तात्पुरती बंद",
                            modifier = Modifier.testTag("alert_title_mr_input")
                        )
                        NocDarkTextField(
                            value = bodyMr,
                            onValueChange = { bodyMr = it },
                            label = "Notice Message (मराठी संदेश)",
                            placeholder = "ग्राहकांसाठी मराठीत संपूर्ण सूचना मजकूर लिहा...",
                            singleLine = false,
                            minLines = 3,
                            modifier = Modifier.testTag("alert_body_mr_input")
                        )
                    }
                }

                // 4. Target Audience Selector (Live Firebase Customer Match)
                item {
                    NocDarkCard {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = "Target Audience",
                                color = NocTextWhite,
                                fontSize = 14.5.sp,
                                fontWeight = FontWeight.ExtraBold
                            )
                            NocStatusChip(
                                label = "Matched: $matchedCustomerCount Customers",
                                accentColor = if (matchedCustomerCount > 0) NocGreen else NocAmber
                            )
                        }

                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            AudienceScope.entries.forEach { scope ->
                                val selected = audienceScope == scope
                                Surface(
                                    onClick = {
                                        audienceScope = scope
                                        applyAutoFillTemplate(
                                            areaText = computeAreaLabel(scope = scope),
                                            showToast = false
                                        )
                                    },
                                    color = if (selected) NocCyan.copy(alpha = 0.14f) else NocFieldBg,
                                    border = BorderStroke(1.2.dp, if (selected) NocCyan else NocCardBorder),
                                    shape = RoundedCornerShape(10.dp),
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .heightIn(min = 48.dp)
                                        .testTag("audience_${scope.key}")
                                ) {
                                    Row(
                                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Text(
                                            text = scope.label,
                                            color = if (selected) NocCyan else NocTextWhite,
                                            fontSize = 12.5.sp,
                                            fontWeight = FontWeight.Bold
                                        )
                                        val countLabel = when (scope) {
                                            AudienceScope.ALL -> "${allCustomers.size} + Visitors"
                                            AudienceScope.AREAS -> "${selectedAreas.size} Areas"
                                            AudienceScope.SPECIFIC -> "${selectedCustomerIds.size} Picked"
                                        }
                                        Text(
                                            text = countLabel,
                                            color = NocTextMuted,
                                            fontSize = 11.sp,
                                            fontFamily = MonoFontFamily
                                        )
                                    }
                                }
                            }
                        }

                        if (audienceScope == AudienceScope.AREAS) {
                            Text(
                                text = "Multi-Select Target Areas",
                                color = NocTextMuted,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold
                            )
                            FlowRow(
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                                verticalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                availableAreas.forEach { area ->
                                    val checked = area in selectedAreas
                                    FilterChip(
                                        selected = checked,
                                        onClick = {
                                            val updatedAreas = if (checked) selectedAreas - area else selectedAreas + area
                                            selectedAreas = updatedAreas
                                            applyAutoFillTemplate(
                                                areaText = computeAreaLabel(areas = updatedAreas),
                                                showToast = false
                                            )
                                        },
                                        label = { Text(area, fontSize = 11.sp, fontWeight = FontWeight.SemiBold) },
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
                        }

                        if (audienceScope == AudienceScope.SPECIFIC) {
                            NocDarkTextField(
                                value = customerSearch,
                                onValueChange = { customerSearch = it },
                                label = "Search Specific Customers (Name / Mobile / User ID)",
                                placeholder = "Search ${allCustomers.size} Firebase customers..."
                            )
                            val filteredCustomers = remember(allCustomers, customerSearch) {
                                val q = customerSearch.trim().lowercase(Locale.ENGLISH)
                                if (q.isBlank()) allCustomers.take(8)
                                else allCustomers.filter { c ->
                                    c.fullName.lowercase(Locale.ENGLISH).contains(q) ||
                                        c.mobileNumber.contains(q) ||
                                        c.customerId.lowercase(Locale.ENGLISH).contains(q)
                                }.take(12)
                            }
                            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                filteredCustomers.forEach { cust ->
                                    val custKey = cust.customerId.ifBlank { cust.id }
                                    val isPicked = custKey in selectedCustomerIds
                                    Surface(
                                        onClick = {
                                            selectedCustomerIds = if (isPicked) {
                                                selectedCustomerIds - custKey
                                            } else {
                                                selectedCustomerIds + custKey
                                            }
                                        },
                                        color = if (isPicked) NocOrange.copy(alpha = 0.16f) else NocFieldBg,
                                        border = BorderStroke(1.dp, if (isPicked) NocOrange else NocCardBorder),
                                        shape = RoundedCornerShape(10.dp),
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .heightIn(min = 48.dp)
                                    ) {
                                        Row(
                                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Checkbox(
                                                checked = isPicked,
                                                onCheckedChange = null,
                                                colors = CheckboxDefaults.colors(checkedColor = NocOrange, uncheckedColor = NocTextMuted)
                                            )
                                            Column(modifier = Modifier.weight(1f)) {
                                                Text(cust.fullName, color = NocTextWhite, fontSize = 12.5.sp, fontWeight = FontWeight.Bold)
                                                Text("${cust.customerId} • ${cust.mobileNumber} • ${cust.area.ifBlank { cust.pinCode }}", color = NocTextMuted, fontSize = 10.5.sp)
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                // 5. Schedule Date & Time Pickers
                item {
                    NocDarkCard {
                        Text(
                            text = "Schedule & Restoration Timings",
                            color = NocTextWhite,
                            fontSize = 14.5.sp,
                            fontWeight = FontWeight.ExtraBold
                        )

                        SchedulePickerRow(
                            label = "Start Date & Time",
                            valueMillis = startTimeMillis,
                            emptyLabel = "Immediate",
                            onPick = {
                                showDateTimePicker(context, startTimeMillis) { picked ->
                                    startTimeMillis = picked
                                }
                            },
                            onReset = { startTimeMillis = System.currentTimeMillis() },
                            resetLabel = "Now"
                        )

                        SchedulePickerRow(
                            label = "Est. Restoration (Optional)",
                            valueMillis = estRestorationMillis,
                            emptyLabel = "Not specified",
                            onPick = {
                                val seed = estRestorationMillis.takeIf { it > 0L }
                                    ?: (System.currentTimeMillis() + 2 * 3600 * 1000L)
                                showDateTimePicker(context, seed) { picked ->
                                    estRestorationMillis = picked
                                    applyAutoFillTemplate(etaMillis = picked, showToast = false)
                                }
                            },
                            onReset = {
                                estRestorationMillis = 0L
                                applyAutoFillTemplate(etaMillis = 0L, showToast = false)
                            },
                            resetLabel = "Clear"
                        )

                        SchedulePickerRow(
                            label = "End Date & Time (Optional)",
                            valueMillis = endTimeMillis,
                            emptyLabel = "Until manually closed",
                            onPick = {
                                val seed = endTimeMillis.takeIf { it > 0L }
                                    ?: (System.currentTimeMillis() + 6 * 3600 * 1000L)
                                showDateTimePicker(context, seed) { picked ->
                                    endTimeMillis = picked
                                }
                            },
                            onReset = { endTimeMillis = 0L },
                            resetLabel = "Clear"
                        )
                    }
                }

                // 6. Live Bilingual Preview & Publish / FCM Push Actions
                item {
                    val priorityColor = when (priority) {
                        "Emergency" -> NocRed
                        "Important" -> NocAmber
                        else -> NocCyan
                    }
                    NocDarkCard(borderColor = priorityColor.copy(alpha = 0.6f)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = "LIVE BILINGUAL PREVIEW",
                                color = NocTextWhite,
                                fontSize = 13.5.sp,
                                fontWeight = FontWeight.ExtraBold,
                                letterSpacing = 0.8.sp
                            )
                            NocStatusChip("Firestore: notices", NocGreen)
                        }

                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            NocStatusChip(priority.uppercase(Locale.ENGLISH), priorityColor)
                            NocStatusChip(selectedType, NocOrange)
                            NocStatusChip(issueCategory, NocCyan)
                        }

                        Surface(
                            color = NocFieldBg,
                            border = BorderStroke(1.dp, NocCardBorder),
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(
                                modifier = Modifier.padding(12.dp),
                                verticalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Text(
                                    text = titleEn.ifBlank { "English Title Preview..." },
                                    color = NocTextWhite,
                                    fontSize = 13.5.sp,
                                    fontWeight = FontWeight.ExtraBold
                                )
                                Text(
                                    text = bodyEn.ifBlank { "English notice body will appear here on ticker & push notifications." },
                                    color = NocTextMuted,
                                    fontSize = 12.sp,
                                    lineHeight = 17.sp
                                )

                                HorizontalDivider(color = NocCardBorder)

                                Text(
                                    text = titleMr.ifBlank { "मराठी शीर्षक पूर्वावलोकन..." },
                                    color = NocOrangeBright,
                                    fontSize = 13.5.sp,
                                    fontWeight = FontWeight.ExtraBold
                                )
                                Text(
                                    text = bodyMr.ifBlank { "मराठी सूचना मजकूर येथे ग्राहकांना दिसेल." },
                                    color = Color(0xFFCBD5E1),
                                    fontSize = 12.sp,
                                    lineHeight = 17.sp
                                )

                                HorizontalDivider(color = NocCardBorder)

                                Text(
                                    text = "Audience: ${audienceScope.label} ($matchedCustomerCount matched) • Start: ${formatConsoleDateTime(startTimeMillis)}" +
                                        if (estRestorationMillis > 0L) " • ETA: ${formatConsoleDateTime(estRestorationMillis)}" else "",
                                    color = NocCyan,
                                    fontSize = 10.5.sp,
                                    fontWeight = FontWeight.SemiBold
                                )
                            }
                        }

                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable { sendFcmPush = !sendFcmPush }
                                .padding(vertical = 4.dp)
                        ) {
                            Checkbox(
                                checked = sendFcmPush,
                                onCheckedChange = { sendFcmPush = it },
                                colors = CheckboxDefaults.colors(checkedColor = NocOrange, uncheckedColor = NocTextMuted)
                            )
                            Text(
                                text = "Save to Firestore notices & send instant FCM Push Notification to all installed Android apps (all_customers + device_tokens: $deviceTokensCount)",
                                color = NocTextWhite,
                                fontSize = 11.5.sp,
                                lineHeight = 16.sp
                            )
                        }

                        Button(
                            onClick = {
                                if (titleEn.isBlank() || bodyEn.isBlank()) {
                                    onShowMessage("Enter English title and message (or tap Auto-Fill Template).")
                                } else {
                                    val alert = buildAlertObject(targetStatus = "active", activeFlag = true, pushFlag = sendFcmPush)
                                    onPublishConsoleNotice(alert, sendFcmPush)
                                    clearComposer()
                                }
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = NocOrange),
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .heightIn(min = 50.dp)
                                .testTag("send_push_notification_btn")
                        ) {
                            Icon(Icons.Outlined.NotificationsActive, contentDescription = null, tint = Color.White, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(8.dp))
                            Text("Send Push Notification", color = Color.White, fontWeight = FontWeight.ExtraBold, fontSize = 14.sp)
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            OutlinedButton(
                                onClick = {
                                    if (titleEn.isBlank() || bodyEn.isBlank()) {
                                        onShowMessage("Enter title and message to share on WhatsApp.")
                                    } else {
                                        val shareText = Uri.encode("🚀 *${titleEn.trim()}*\n\n${bodyEn.trim()}\n\n*मराठी:* ${titleMr.trim()}\n${bodyMr.trim()}\n\n📞 OneClick Support: ${OneClickCatalog.SUPPORT_PHONE}")
                                        val waUrl = "https://api.whatsapp.com/send?text=$shareText"
                                        launchExternalUrl(context, waUrl, onShowMessage)
                                    }
                                },
                                border = BorderStroke(1.dp, Color(0xFF22C55E)),
                                shape = RoundedCornerShape(12.dp),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .heightIn(min = 48.dp)
                            ) {
                                Icon(Icons.Outlined.Share, contentDescription = null, tint = Color(0xFF22C55E), modifier = Modifier.size(18.dp))
                                Spacer(Modifier.width(6.dp))
                                Text("Share Notice Directly via WhatsApp", color = Color(0xFF22C55E), fontSize = 13.sp, fontWeight = FontWeight.Bold)
                            }
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            OutlinedButton(
                                onClick = {
                                    if (titleEn.isBlank() || bodyEn.isBlank()) {
                                        onShowMessage("Enter title and message before scheduling.")
                                    } else {
                                        val alert = buildAlertObject(targetStatus = "scheduled", activeFlag = true, pushFlag = false)
                                        onPublishConsoleNotice(alert, false)
                                        clearComposer()
                                    }
                                },
                                border = BorderStroke(1.dp, NocCyan),
                                shape = RoundedCornerShape(12.dp),
                                modifier = Modifier
                                    .weight(1f)
                                    .heightIn(min = 48.dp)
                                    .testTag("schedule_notice_btn")
                            ) {
                                Icon(Icons.Outlined.Schedule, contentDescription = null, tint = NocCyan, modifier = Modifier.size(16.dp))
                                Spacer(Modifier.width(5.dp))
                                Text("Schedule Notice", color = NocCyan, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                            }

                            OutlinedButton(
                                onClick = {
                                    if (titleEn.isBlank() && bodyEn.isBlank()) {
                                        onShowMessage("Enter at least a title or message to save draft.")
                                    } else {
                                        val alert = buildAlertObject(targetStatus = "draft", activeFlag = false, pushFlag = false)
                                        onPublishConsoleNotice(alert, false)
                                        clearComposer()
                                    }
                                },
                                border = BorderStroke(1.dp, NocTextMuted),
                                shape = RoundedCornerShape(12.dp),
                                modifier = Modifier
                                    .weight(1f)
                                    .heightIn(min = 48.dp)
                                    .testTag("save_draft_notice_btn")
                            ) {
                                Icon(Icons.Outlined.Save, contentDescription = null, tint = NocTextMuted, modifier = Modifier.size(16.dp))
                                Spacer(Modifier.width(5.dp))
                                Text("Save Draft", color = NocTextWhite, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                }
            }

            ConsoleTab.MANAGE -> {
                item {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        listOf("All", "Active", "Scheduled", "Drafts").forEach { filter ->
                            FilterChip(
                                selected = manageFilter == filter,
                                onClick = { manageFilter = filter },
                                label = { Text(filter, fontSize = 11.sp, fontWeight = FontWeight.Bold) },
                                colors = FilterChipDefaults.filterChipColors(
                                    selectedContainerColor = NocOrange,
                                    selectedLabelColor = Color.White,
                                    containerColor = NocCardBg,
                                    labelColor = NocTextMuted
                                ),
                                modifier = Modifier.heightIn(min = 48.dp)
                            )
                        }
                    }
                }

                val filteredNotices = notices.filter { n ->
                    when (manageFilter) {
                        "Active" -> n.isLiveForCustomers
                        "Scheduled" -> n.status.equals("scheduled", ignoreCase = true)
                        "Drafts" -> n.status.equals("draft", ignoreCase = true) || !n.isActive
                        else -> true
                    }
                }

                if (filteredNotices.isEmpty()) {
                    item {
                        NocDarkCard {
                            Text(
                                text = "No notices found in '$manageFilter'. Create or sync notices from Firestore.",
                                color = NocTextMuted,
                                fontSize = 13.sp
                            )
                        }
                    }
                } else {
                    items(filteredNotices, key = { it.id }) { alert ->
                        val statusColor = when {
                            alert.isLiveForCustomers -> NocGreen
                            alert.status.equals("scheduled", ignoreCase = true) -> NocAmber
                            alert.status.equals("draft", ignoreCase = true) -> NocCyan
                            else -> NocTextDim
                        }
                        val prioColor = when {
                            alert.isEmergency -> NocRed
                            alert.priority.equals("Important", ignoreCase = true) -> NocAmber
                            else -> NocCyan
                        }
                        NocDarkCard(borderColor = if (alert.isEmergency) NocRed.copy(alpha = 0.55f) else NocCardBorder) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    NocStatusChip(alert.priority.uppercase(Locale.ENGLISH), prioColor)
                                    NocStatusChip(alert.status.uppercase(Locale.ENGLISH), statusColor)
                                }
                                Text(alert.timestampLabel, color = NocTextDim, fontSize = 10.5.sp)
                            }
                            Text(alert.title, color = NocTextWhite, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                            Text(alert.body, color = NocTextMuted, fontSize = 12.sp)
                            if (alert.titleMr.isNotBlank() || alert.bodyMr.isNotBlank()) {
                                Surface(
                                    color = NocFieldBg,
                                    shape = RoundedCornerShape(8.dp),
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Column(modifier = Modifier.padding(8.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                        if (alert.titleMr.isNotBlank()) {
                                            Text(alert.titleMr, color = NocOrangeBright, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                                        }
                                        if (alert.bodyMr.isNotBlank()) {
                                            Text(alert.bodyMr, color = Color(0xFFCBD5E1), fontSize = 11.5.sp)
                                        }
                                    }
                                }
                            }
                            Text(
                                text = "Category: ${alert.issueCategory} • Audience: ${alert.targetAudienceType}" +
                                    if (alert.targetAreas.isNotEmpty()) " (${alert.targetAreas.joinToString(", ")})" else "",
                                color = NocCyan,
                                fontSize = 10.5.sp
                            )

                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                val currentlyActive = alert.isActive && alert.status.equals("active", ignoreCase = true)
                                OutlinedButton(
                                    onClick = {
                                        if (currentlyActive) {
                                            onUpdateNoticeStatus(alert.id, "inactive", false)
                                        } else {
                                            onUpdateNoticeStatus(alert.id, "active", true)
                                        }
                                    },
                                    border = BorderStroke(1.dp, if (currentlyActive) NocAmber else NocGreen),
                                    shape = RoundedCornerShape(10.dp),
                                    modifier = Modifier
                                        .weight(1f)
                                        .heightIn(min = 48.dp)
                                ) {
                                    Icon(
                                        imageVector = if (currentlyActive) Icons.Outlined.PauseCircleOutline else Icons.Outlined.PlayCircleOutline,
                                        contentDescription = null,
                                        tint = if (currentlyActive) NocAmber else NocGreen,
                                        modifier = Modifier.size(16.dp)
                                    )
                                    Spacer(Modifier.width(5.dp))
                                    Text(
                                        text = if (currentlyActive) "Pause / Turn Off" else "Activate Now",
                                        color = if (currentlyActive) NocAmber else NocGreen,
                                        fontSize = 11.5.sp,
                                        fontWeight = FontWeight.Bold
                                    )
                                }

                                OutlinedButton(
                                    onClick = { onDeleteNotice(alert.id) },
                                    border = BorderStroke(1.dp, NocRed),
                                    shape = RoundedCornerShape(10.dp),
                                    modifier = Modifier.heightIn(min = 48.dp)
                                ) {
                                    Icon(Icons.Outlined.DeleteOutline, contentDescription = "Delete Notice", tint = NocRed, modifier = Modifier.size(16.dp))
                                    Spacer(Modifier.width(4.dp))
                                    Text("Delete", color = NocRed, fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
                                }
                            }
                        }
                    }
                }
            }

            ConsoleTab.REPORTS -> {
                item {
                    val emergencyCount = notices.count { it.isEmergency }
                    val pushCount = notices.count { it.pushSent }
                    NocDarkCard {
                        Text("Broadcast Summary & Push Telemetry", color = NocTextWhite, fontSize = 15.sp, fontWeight = FontWeight.ExtraBold)
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            ConsoleStatPill("Total", notices.size.toString(), NocCyan, Modifier.weight(1f))
                            ConsoleStatPill("Emergency", emergencyCount.toString(), NocRed, Modifier.weight(1f))
                            ConsoleStatPill("Drafts", draftNoticesCount.toString(), NocAmber, Modifier.weight(1f))
                            ConsoleStatPill("FCM Sent", pushCount.toString(), NocGreen, Modifier.weight(1f))
                        }

                        Button(
                            onClick = {
                                val header = "ID,Title,Priority,Category,Status,Audience,PushSent,Created\n"
                                val rows = notices.joinToString("\n") { n ->
                                    listOf(
                                        n.id,
                                        n.title,
                                        n.priority,
                                        n.issueCategory,
                                        n.status,
                                        n.targetAudienceType,
                                        n.pushSent.toString(),
                                        n.timestampLabel
                                    ).joinToString(",") { csvEscape(it) }
                                }
                                exportCsvAndShare(context, "OneClick_Service_Notices_${System.currentTimeMillis()}.csv", header + rows, onShowMessage)
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = NocOrange),
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .heightIn(min = 48.dp)
                        ) {
                            Icon(Icons.Outlined.Download, contentDescription = null, tint = Color.White, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Export Service Notices CSV (${notices.size})", color = Color.White, fontWeight = FontWeight.Bold)
                        }
                    }
                }

                val alertLogs = activityLogs.filter {
                    it.category.equals("Alerts", ignoreCase = true) ||
                        it.action.contains("Notice", ignoreCase = true) ||
                        it.action.contains("Banner", ignoreCase = true)
                }

                item {
                    Text("Recent Alert & Banner Audit Logs (${alertLogs.size})", color = NocTextWhite, fontSize = 14.sp, fontWeight = FontWeight.Bold)
                }

                if (alertLogs.isEmpty()) {
                    item {
                        NocDarkCard {
                            Text("No alert audit events logged yet. Publish or toggle the top banner to record entries.", color = NocTextMuted, fontSize = 12.5.sp)
                        }
                    }
                } else {
                    items(alertLogs, key = { it.id }) { log ->
                        NocDarkCard {
                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                Text(log.action, color = NocTextWhite, fontWeight = FontWeight.Bold, fontSize = 13.sp, modifier = Modifier.weight(1f))
                                NocStatusChip(log.category, NocCyan)
                            }
                            if (log.details.isNotBlank()) {
                                Text(log.details, color = NocTextMuted, fontSize = 11.5.sp)
                            }
                            Text("${log.actor} • ${formatConsoleDateTime(log.createdAtMillis)}", color = NocTextDim, fontSize = 10.5.sp)
                        }
                    }
                }
            }
        }

        item { Spacer(modifier = Modifier.height(64.dp)) }
    }
}

@Composable
private fun ConsoleStatPill(
    label: String,
    value: String,
    color: Color,
    modifier: Modifier = Modifier
) {
    Surface(
        color = NocFieldBg,
        border = BorderStroke(1.dp, color.copy(alpha = 0.35f)),
        shape = RoundedCornerShape(10.dp),
        modifier = modifier
    ) {
        Column(
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 8.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Text(value, color = color, fontSize = 16.sp, fontWeight = FontWeight.ExtraBold, fontFamily = MonoFontFamily)
            Text(label, color = NocTextMuted, fontSize = 10.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
}

@Composable
private fun SchedulePickerRow(
    label: String,
    valueMillis: Long,
    emptyLabel: String,
    onPick: () -> Unit,
    onReset: () -> Unit,
    resetLabel: String
) {
    Surface(
        color = NocFieldBg,
        border = BorderStroke(1.dp, NocCardBorder),
        shape = RoundedCornerShape(10.dp),
        modifier = Modifier.fillMaxWidth()
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 12.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(label, color = NocTextMuted, fontSize = 10.5.sp, fontWeight = FontWeight.SemiBold)
                Text(
                    text = if (valueMillis > 0L) formatConsoleDateTime(valueMillis) else emptyLabel,
                    color = if (valueMillis > 0L) NocTextWhite else NocTextDim,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Bold
                )
            }
            Row(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
                TextButton(
                    onClick = onPick,
                    modifier = Modifier.heightIn(min = 48.dp)
                ) {
                    Text("Pick", color = NocCyan, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                }
                TextButton(
                    onClick = onReset,
                    modifier = Modifier.heightIn(min = 48.dp)
                ) {
                    Text(resetLabel, color = NocAmber, fontSize = 11.5.sp, fontWeight = FontWeight.SemiBold)
                }
            }
        }
    }
}

private fun formatConsoleDateTime(millis: Long): String {
    if (millis <= 0L) return ""
    return SimpleDateFormat("dd MMM yyyy, hh:mm a", Locale.ENGLISH).format(Date(millis))
}

private fun showDateTimePicker(
    context: Context,
    initialMillis: Long,
    onPicked: (Long) -> Unit
) {
    val cal = Calendar.getInstance().apply {
        timeInMillis = if (initialMillis > 0L) initialMillis else System.currentTimeMillis()
    }
    DatePickerDialog(
        context,
        { _, year, month, dayOfMonth ->
            TimePickerDialog(
                context,
                { _, hourOfDay, minute ->
                    val chosen = Calendar.getInstance().apply {
                        set(year, month, dayOfMonth, hourOfDay, minute, 0)
                        set(Calendar.MILLISECOND, 0)
                    }
                    onPicked(chosen.timeInMillis)
                },
                cal.get(Calendar.HOUR_OF_DAY),
                cal.get(Calendar.MINUTE),
                false
            ).show()
        },
        cal.get(Calendar.YEAR),
        cal.get(Calendar.MONTH),
        cal.get(Calendar.DAY_OF_MONTH)
    ).show()
}
