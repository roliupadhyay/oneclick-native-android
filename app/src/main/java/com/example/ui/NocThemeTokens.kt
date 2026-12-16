package com.example.ui

import android.content.Context
import android.content.Intent
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.FileProvider
import com.example.ui.theme.MonoFontFamily
import java.io.File

// Exact OneClick Website NOC Command Center Dark-Navy & Orange Palette
val NocBgDeep = Color(0xFF070C18)
val NocBgNavy = Color(0xFF0B1221)
val NocSidebarBg = Color(0xFF091020)
val NocCardBg = Color(0xFF131F38)
val NocCardElevated = Color(0xFF172544)
val NocFieldBg = Color(0xFF0A1224)
val NocCardBorder = Color(0xFF213254)
val NocOrange = Color(0xFFFF6B00)
val NocOrangeBright = Color(0xFFFF8800)
val NocCyan = Color(0xFF38BDF8)
val NocTeal = Color(0xFF14B8A6)
val NocGreen = Color(0xFF22C55E)
val NocAmber = Color(0xFFF59E0B)
val NocRed = Color(0xFFEF4444)
val NocTextWhite = Color(0xFFF8FAFC)
val NocTextMuted = Color(0xFF94A3B8)
val NocTextDim = Color(0xFF64748B)

enum class NocSection(val title: String, val subtitle: String, val tag: String) {
    DASHBOARD("Dashboard Overview", "Live subscriber status, billing queues, and network operations.", "dashboard"),
    LIVE_ALERTS("Live Network Alert & Push", "Publish EN/HI/MR ticker notices & instant phone lock-screen push alerts.", "live_alerts"),
    CUSTOMERS("All Customers & Edit", "Search, add, edit, renew, or suspend subscribers in real time.", "customers"),
    PLANS("Internet Plans Management", "Edit 50–500 Mbps Fiber rates, validity & bonus days in Firestore.", "plans"),
    PAYMENT_HISTORY("Live Payment History", "All UPI, Paytm, and Cash payment transactions synced live.", "payment_history"),
    PAYMENT_VERIFICATION("Payment Verification", "Approve or reject submitted 12-digit UPI UTR references.", "payment_verification"),
    PAYTM_SETTINGS("Paytm Integration Settings", "Configure Paytm Business MID, official UPI VPA & callback rules.", "paytm_settings"),
    GENERATE_BILL("Generate Manual Bill", "Create a manual subscriber bill & export Tax Invoice PDF.", "generate_bill"),
    NEW_CONNECTION_LEADS("₹300 New Connection Leads", "Inspect Tracking IDs, GPS Maps pins, KYC photos & approve installs.", "new_conn_leads"),
    RENEWAL_REQUESTS("Plan & Renewal Requests", "Review customer plan renewal requests & verify UTRs.", "renewal_requests"),
    BOOKING_LEADS("New Booking Leads", "Complete live feed of all Firestore 'bookings' entries.", "booking_leads"),
    COMPLAINTS("Customer Complaints", "Manage open support tickets & website complaints.", "complaints"),
    EXPIRY_REMINDERS("Expiry & Renewal Reminders", "One-tap WhatsApp follow-up for expiring & expired accounts.", "expiry_reminders"),
    TECHNICIAN_JOBS("Technician Jobs", "Dispatch & track field engineers for installs and fiber maintenance.", "tech_jobs"),
    CASH_UPI_COLLECTION("Cash & UPI Collection", "Record instant offline Cash or UPI collections to Firestore.", "cash_upi"),
    AREA_NOTICES("Area-wise Network Notices", "Broadcast targeted fiber maintenance or outage notices by area.", "area_notices"),
    REPORTS_CSV("Reports & CSV Export", "Live operational reports with one-tap CSV export & share.", "reports_csv"),
    VISITOR_LOGS("Visitor Logs", "Live website & app traffic entries from Firestore.", "visitor_logs"),
    ACTIVITY_LOGS("Site & Activity Logs", "Audit trail of NOC admin actions & system updates.", "activity_logs"),
    OPERATOR_ACCOUNTS("Operator Accounts", "Manage authorized NOC engineers, billing staff & access roles.", "operator_accounts"),
    WEBSITE_SETTINGS("Website Settings", "Two-way sync of UPI ID, ₹300 fee, serviceable PINs & contact numbers.", "website_settings"),
    OWNER_VERIFICATION("Owner Verification Setup", "Configure ISP owner email/WhatsApp & security OTP policies.", "owner_verification"),
    CHANGE_PASSWORD("Change Password", "Update NOC Command Center operator login credentials.", "change_password")
}

@Composable
fun NocDarkCard(
    modifier: Modifier = Modifier,
    borderColor: Color = NocCardBorder,
    containerColor: Color = NocCardBg,
    content: @Composable ColumnScope.() -> Unit
) {
    Surface(
        color = containerColor,
        shape = RoundedCornerShape(16.dp),
        border = BorderStroke(1.dp, borderColor),
        modifier = modifier.fillMaxWidth()
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
            content = content
        )
    }
}

@Composable
fun NocSectionBanner(
    eyebrow: String,
    title: String,
    subtitle: String
) {
    Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
        Text(
            text = eyebrow.uppercase(),
            color = NocCyan,
            fontSize = 10.sp,
            fontWeight = FontWeight.ExtraBold,
            letterSpacing = 1.sp
        )
        Text(
            text = title,
            color = NocTextWhite,
            fontSize = 21.sp,
            fontWeight = FontWeight.ExtraBold
        )
        Text(
            text = subtitle,
            color = NocTextMuted,
            fontSize = 12.sp,
            lineHeight = 17.sp
        )
    }
}

@Composable
fun NocKpiTile(
    label: String,
    value: String,
    footnote: String,
    accentColor: Color,
    icon: ImageVector,
    borderColor: Color = NocCardBorder,
    onClick: (() -> Unit)? = null,
    modifier: Modifier = Modifier
) {
    Surface(
        onClick = { onClick?.invoke() },
        enabled = onClick != null,
        color = NocCardBg,
        shape = RoundedCornerShape(16.dp),
        border = BorderStroke(1.dp, borderColor),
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
                Text(
                    text = label,
                    color = NocTextMuted,
                    fontSize = 11.5.sp,
                    fontWeight = FontWeight.SemiBold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f)
                )
                Box(
                    modifier = Modifier
                        .size(30.dp)
                        .background(accentColor.copy(alpha = 0.14f), RoundedCornerShape(9.dp)),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        imageVector = icon,
                        contentDescription = label,
                        tint = accentColor,
                        modifier = Modifier.size(16.dp)
                    )
                }
            }
            Text(
                text = value,
                color = accentColor,
                fontFamily = MonoFontFamily,
                fontSize = 22.sp,
                fontWeight = FontWeight.ExtraBold,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                text = footnote,
                color = NocTextDim,
                fontSize = 10.5.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

@Composable
fun NocStatusChip(
    label: String,
    accentColor: Color
) {
    Surface(
        color = accentColor.copy(alpha = 0.16f),
        border = BorderStroke(1.dp, accentColor.copy(alpha = 0.35f)),
        shape = RoundedCornerShape(50)
    ) {
        Text(
            text = label,
            color = accentColor,
            fontSize = 10.sp,
            fontWeight = FontWeight.Bold,
            maxLines = 1,
            modifier = Modifier.padding(horizontal = 9.dp, vertical = 3.dp)
        )
    }
}

@Composable
fun NocDarkTextField(
    value: String,
    onValueChange: (String) -> Unit,
    label: String,
    placeholder: String = "",
    singleLine: Boolean = true,
    minLines: Int = 1,
    keyboardOptions: KeyboardOptions = KeyboardOptions.Default,
    modifier: Modifier = Modifier
) {
    Column(modifier = modifier, verticalArrangement = Arrangement.spacedBy(4.dp)) {
        if (label.isNotBlank()) {
            Text(
                text = label,
                color = NocTextMuted,
                fontSize = 11.sp,
                fontWeight = FontWeight.SemiBold
            )
        }
        OutlinedTextField(
            value = value,
            onValueChange = onValueChange,
            placeholder = if (placeholder.isNotBlank()) {
                { Text(placeholder, color = NocTextDim, fontSize = 13.sp) }
            } else {
                null
            },
            singleLine = singleLine,
            minLines = minLines,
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
            keyboardOptions = keyboardOptions,
            modifier = Modifier.fillMaxWidth()
        )
    }
}

fun exportCsvAndShare(
    context: Context,
    fileName: String,
    csvContent: String,
    onStatus: (String) -> Unit
) {
    try {
        val dir = File(context.cacheDir, "reports").apply { mkdirs() }
        val file = File(dir, fileName)
        file.writeText(csvContent)
        val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
        val intent = Intent(Intent.ACTION_SEND).apply {
            type = "text/csv"
            putExtra(Intent.EXTRA_STREAM, uri)
            putExtra(Intent.EXTRA_SUBJECT, "OneClick NOC Export - $fileName")
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        context.startActivity(Intent.createChooser(intent, "Export / Share CSV Report"))
        onStatus("Exported $fileName successfully!")
    } catch (e: Exception) {
        onStatus("CSV export failed: ${e.localizedMessage ?: "error"}")
    }
}

fun csvEscape(value: String): String {
    val clean = value.replace("\"", "\"\"").replace("\n", " ")
    return "\"$clean\""
}
