package com.example.ui

import android.net.Uri
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.Call
import androidx.compose.material.icons.outlined.Campaign
import androidx.compose.material.icons.outlined.Chat
import androidx.compose.material.icons.outlined.Download
import androidx.compose.material.icons.outlined.Engineering
import androidx.compose.material.icons.outlined.NotificationsActive
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.CustomerAccountRecord
import com.example.data.NewConnectionRequest
import com.example.data.NocActivityLog
import com.example.data.NocDateUtils
import com.example.data.NocPaymentRecord
import com.example.data.NocTechJob
import com.example.data.NocVisitorLog
import com.example.data.OneClickCatalog
import com.example.data.PushAlert
import com.example.data.SupportTicket
import com.example.data.TicketStatus
import com.example.ui.theme.MonoFontFamily

@Composable
fun NocLiveAlertAndAreaNoticeModule(
    alerts: List<PushAlert>,
    isAreaNoticeMode: Boolean,
    onPublishNoticeAndPush: (
        titleEn: String,
        bodyEn: String,
        titleHi: String,
        bodyHi: String,
        titleMr: String,
        bodyMr: String,
        category: String,
        sendFcmPush: Boolean
    ) -> Unit,
    onShowMessage: (String) -> Unit
) {
    val areas = remember {
        listOf("All Areas (421306)", "Kalyan East", "Katemanivali", "Tisgaon", "Chinchpada", "Kolsewadi", "Ulhasnagar")
    }
    var selectedArea by remember { mutableStateOf(areas.first()) }
    var category by remember(isAreaNoticeMode) { mutableStateOf(if (isAreaNoticeMode) "Maintenance" else "Notice") }
    var titleEn by remember { mutableStateOf("") }
    var bodyEn by remember { mutableStateOf("") }
    var titleHi by remember { mutableStateOf("") }
    var bodyHi by remember { mutableStateOf("") }
    var titleMr by remember { mutableStateOf("") }
    var bodyMr by remember { mutableStateOf("") }
    var sendFcmPush by remember { mutableStateOf(true) }

    LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            NocSectionBanner(
                eyebrow = if (isAreaNoticeMode) "AREA-WISE OPERATIONS" else "LIVE BROADCAST & FCM PUSH",
                title = if (isAreaNoticeMode) "Area-wise Network Notices" else "Live Network Alert & Push",
                subtitle = "Publishes live to Firestore 'notices' ticker (EN/HI/MR) & sends instant lock-screen push notifications."
            )
        }

        item {
            NocDarkCard {
                if (isAreaNoticeMode) {
                    Text("Target Fiber Zone / Area", color = NocTextMuted, fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        items(areas) { area ->
                            FilterChip(
                                selected = selectedArea == area,
                                onClick = { selectedArea = area },
                                label = { Text(area, fontSize = 11.sp) },
                                colors = FilterChipDefaults.filterChipColors(
                                    selectedContainerColor = NocCyan.copy(alpha = 0.25f),
                                    selectedLabelColor = NocCyan,
                                    containerColor = NocFieldBg,
                                    labelColor = NocTextMuted
                                )
                            )
                        }
                    }
                }

                Text("Alert Category", color = NocTextMuted, fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
                LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf("Notice", "Maintenance", "Outage", "Offer").forEach { cat ->
                        item {
                            FilterChip(
                                selected = category == cat,
                                onClick = { category = cat },
                                label = { Text(cat, fontSize = 11.5.sp, fontWeight = FontWeight.Bold) },
                                colors = FilterChipDefaults.filterChipColors(
                                    selectedContainerColor = NocOrange,
                                    selectedLabelColor = Color.White,
                                    containerColor = NocFieldBg,
                                    labelColor = NocTextMuted
                                )
                            )
                        }
                    }
                }

                NocDarkTextField(titleEn, { titleEn = it }, "English Title *", "e.g. Scheduled Fiber Upgrade")
                NocDarkTextField(bodyEn, { bodyEn = it }, "English Message *", "Enter alert details for ticker & push notification", singleLine = false, minLines = 2)
                NocDarkTextField(titleHi, { titleHi = it }, "Hindi Title (हिन्दी • Optional)", "वैकल्पिक हिन्दी शीर्षक")
                NocDarkTextField(bodyHi, { bodyHi = it }, "Hindi Message (हिन्दी • Optional)", "वैकल्पिक हिन्दी संदेश")
                NocDarkTextField(titleMr, { titleMr = it }, "Marathi Title (मराठी • Optional)", "पर्यायी मराठी शीर्षक")
                NocDarkTextField(bodyMr, { bodyMr = it }, "Marathi Message (मराठी • Optional)", "पर्यायी मराठी संदेश")

                Row(verticalAlignment = Alignment.CenterVertically) {
                    Checkbox(
                        checked = sendFcmPush,
                        onCheckedChange = { sendFcmPush = it },
                        colors = CheckboxDefaults.colors(checkedColor = NocOrange, uncheckedColor = NocTextMuted)
                    )
                    Text(
                        text = "Send instant phone lock-screen FCM push (/api/send-push)",
                        color = NocTextWhite,
                        fontSize = 12.sp
                    )
                }

                Button(
                    onClick = {
                        if (titleEn.isBlank() || bodyEn.isBlank()) {
                            onShowMessage("Enter English title and message before publishing.")
                        } else {
                            val finalTitle = if (isAreaNoticeMode && !titleEn.contains(selectedArea, ignoreCase = true)) {
                                "[$selectedArea] ${titleEn.trim()}"
                            } else {
                                titleEn.trim()
                            }
                            onPublishNoticeAndPush(
                                finalTitle,
                                bodyEn.trim(),
                                titleHi.trim(),
                                bodyHi.trim(),
                                titleMr.trim(),
                                bodyMr.trim(),
                                category,
                                sendFcmPush
                            )
                            titleEn = ""
                            bodyEn = ""
                            titleHi = ""
                            bodyHi = ""
                            titleMr = ""
                            bodyMr = ""
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = NocOrange),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(48.dp)
                ) {
                    Icon(
                        imageVector = if (sendFcmPush) Icons.Outlined.NotificationsActive else Icons.Outlined.Campaign,
                        contentDescription = null,
                        modifier = Modifier.size(18.dp)
                    )
                    Spacer(Modifier.width(6.dp))
                    Text(if (sendFcmPush) "Publish Notice & Send Push" else "Publish Notice to Ticker", fontWeight = FontWeight.Bold)
                }
            }
        }

        item {
            Text("Published Live Notices (${alerts.size})", color = NocTextWhite, fontSize = 15.sp, fontWeight = FontWeight.Bold)
        }

        items(alerts, key = { it.id }) { alert ->
            NocDarkCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(alert.title, color = NocTextWhite, fontWeight = FontWeight.Bold, fontSize = 14.sp, modifier = Modifier.weight(1f))
                    NocStatusChip(alert.category, NocCyan)
                }
                Text(alert.body, color = NocTextMuted, fontSize = 12.5.sp)
                Text(alert.timestampLabel, color = NocTextDim, fontSize = 10.5.sp)
            }
        }
    }
}

@Composable
fun NocComplaintsModule(
    tickets: List<SupportTicket>,
    onUpdateTicketStatus: (String, TicketStatus) -> Unit,
    onDispatchTechForTicket: (SupportTicket) -> Unit,
    onShowMessage: (String) -> Unit
) {
    val context = LocalContext.current
    var filter by remember { mutableStateOf("All") }
    val filtered = remember(tickets, filter) {
        when (filter) {
            "Open" -> tickets.filter { it.parsedStatus == TicketStatus.OPEN }
            "In Progress" -> tickets.filter { it.parsedStatus == TicketStatus.IN_PROGRESS }
            "Resolved" -> tickets.filter { it.parsedStatus == TicketStatus.RESOLVED }
            else -> tickets
        }
    }

    LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            NocSectionBanner(
                eyebrow = "SUPPORT DESK",
                title = "Customer Complaints (${tickets.size})",
                subtitle = "Live sync with Firestore 'tickets' & 'complaints' collections."
            )
        }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf("All", "Open", "In Progress", "Resolved").forEach { st ->
                    FilterChip(
                        selected = filter == st,
                        onClick = { filter = st },
                        label = { Text(st, fontSize = 11.5.sp, fontWeight = FontWeight.Bold) },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = NocOrange,
                            selectedLabelColor = Color.White,
                            containerColor = NocCardBg,
                            labelColor = NocTextMuted
                        ),
                        border = FilterChipDefaults.filterChipBorder(
                            enabled = true,
                            selected = filter == st,
                            borderColor = NocCardBorder
                        )
                    )
                }
            }
        }

        if (filtered.isEmpty()) {
            item {
                NocDarkCard {
                    Text("No complaints in this status queue.", color = NocTextMuted, fontSize = 13.sp)
                }
            }
        } else {
            items(filtered, key = { it.id }) { ticket ->
                val accent = when (ticket.parsedStatus) {
                    TicketStatus.RESOLVED -> NocGreen
                    TicketStatus.IN_PROGRESS -> NocAmber
                    TicketStatus.OPEN -> NocRed
                }
                NocDarkCard(borderColor = if (ticket.parsedStatus == TicketStatus.OPEN) NocRed.copy(alpha = 0.45f) else NocCardBorder) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(ticket.issueType, color = NocTextWhite, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                            Text("${ticket.customerName} • ${ticket.mobileNumber}", color = NocCyan, fontSize = 11.5.sp)
                        }
                        NocStatusChip(ticket.parsedStatus.label, accent)
                    }
                    Text(ticket.description, color = NocTextMuted, fontSize = 12.5.sp)
                    Text(NocDateUtils.formatTimestamp(ticket.createdAtMillis), color = NocTextDim, fontSize = 10.5.sp)

                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        OutlinedButton(
                            onClick = { onUpdateTicketStatus(ticket.id, TicketStatus.IN_PROGRESS) },
                            border = BorderStroke(1.dp, NocAmber.copy(alpha = 0.6f)),
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier.heightIn(min = 48.dp)
                        ) {
                            Text("In Progress", color = NocAmber, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                        }
                        Button(
                            onClick = { onUpdateTicketStatus(ticket.id, TicketStatus.RESOLVED) },
                            colors = ButtonDefaults.buttonColors(containerColor = NocGreen),
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier.heightIn(min = 48.dp)
                        ) {
                            Text("Resolve", fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
                        }
                        OutlinedButton(
                            onClick = { onDispatchTechForTicket(ticket) },
                            border = BorderStroke(1.dp, NocCyan.copy(alpha = 0.6f)),
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier.heightIn(min = 48.dp)
                        ) {
                            Icon(Icons.Outlined.Engineering, contentDescription = "Dispatch Technician", tint = NocCyan, modifier = Modifier.size(16.dp))
                        }
                    }

                    if (ticket.mobileNumber.filter(Char::isDigit).length >= 10) {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            TextButton(onClick = { launchDialer(context, ticket.mobileNumber, onShowMessage) }, modifier = Modifier.heightIn(min = 48.dp)) {
                                Icon(Icons.Outlined.Call, contentDescription = null, tint = NocCyan, modifier = Modifier.size(15.dp))
                                Spacer(Modifier.width(4.dp))
                                Text("Call Customer", color = NocCyan, fontSize = 11.5.sp)
                            }
                            TextButton(
                                onClick = {
                                    val digits = ticket.mobileNumber.filter(Char::isDigit).takeLast(10)
                                    val msg = Uri.encode("Hello ${ticket.customerName}, OneClick NOC support team is working on your complaint: ${ticket.issueType}.")
                                    launchExternalUrl(context, "https://wa.me/91$digits?text=$msg", onShowMessage)
                                },
                                modifier = Modifier.heightIn(min = 48.dp)
                            ) {
                                Icon(Icons.Outlined.Chat, contentDescription = null, tint = NocGreen, modifier = Modifier.size(15.dp))
                                Spacer(Modifier.width(4.dp))
                                Text("WhatsApp", color = NocGreen, fontSize = 11.5.sp)
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun NocTechnicianJobsModule(
    jobs: List<NocTechJob>,
    onCreateJob: (NocTechJob) -> Unit,
    onUpdateJobStatus: (String, String) -> Unit,
    onShowMessage: (String) -> Unit
) {
    var customerName by remember { mutableStateOf("") }
    var mobile by remember { mutableStateOf("") }
    var address by remember { mutableStateOf("") }
    var techName by remember { mutableStateOf("") }
    var jobType by remember { mutableStateOf("New Fiber Installation") }
    var notes by remember { mutableStateOf("") }

    LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            NocSectionBanner(
                eyebrow = "FIELD OPERATIONS",
                title = "Technician Jobs (${jobs.size})",
                subtitle = "Dispatch & track engineers in Firestore 'technician_jobs'."
            )
        }

        item {
            NocDarkCard {
                Text("Dispatch New Technician Job", color = NocTextWhite, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    items(listOf("New Fiber Installation", "Fiber Cut", "Router Shifting", "Complaint")) { type ->
                        FilterChip(
                            selected = jobType == type,
                            onClick = { jobType = type },
                            label = { Text(type, fontSize = 11.sp) },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = NocOrange,
                                selectedLabelColor = Color.White,
                                containerColor = NocFieldBg,
                                labelColor = NocTextMuted
                            )
                        )
                    }
                }
                NocDarkTextField(customerName, { customerName = it }, "Customer Name *", "Subscriber name")
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    NocDarkTextField(mobile, { mobile = it.filter(Char::isDigit).take(10) }, "Mobile *", "10-digit mobile", keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone), modifier = Modifier.weight(1f))
                    NocDarkTextField(techName, { techName = it }, "Technician *", "Engineer name", modifier = Modifier.weight(1f))
                }
                NocDarkTextField(address, { address = it }, "Site Address", "Flat/Building, Area, 421306")
                NocDarkTextField(notes, { notes = it }, "Job Notes", "Router model / optical power / remarks")
                Button(
                    onClick = {
                        if (customerName.isBlank() || techName.isBlank()) {
                            onShowMessage("Enter customer name and technician name.")
                        } else {
                            onCreateJob(
                                NocTechJob(
                                    customerName = customerName.trim(),
                                    mobile = mobile,
                                    address = address.ifBlank { "Kalyan East (421306)" },
                                    jobType = jobType,
                                    technicianName = techName.trim(),
                                    status = "Assigned",
                                    notes = notes.trim()
                                )
                            )
                            customerName = ""
                            mobile = ""
                            address = ""
                            notes = ""
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = NocOrange),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(48.dp)
                ) {
                    Icon(Icons.Outlined.Add, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(5.dp))
                    Text("Assign Technician Job", fontWeight = FontWeight.Bold)
                }
            }
        }

        items(jobs, key = { it.id }) { job ->
            val accent = when {
                job.status.equals("Completed", ignoreCase = true) -> NocGreen
                job.status.equals("In Progress", ignoreCase = true) -> NocAmber
                else -> NocCyan
            }
            NocDarkCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("${job.jobType} • ${job.customerName}", color = NocTextWhite, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                        Text("Tech: ${job.technicianName} • ${job.mobile}", color = NocCyan, fontSize = 11.5.sp)
                    }
                    NocStatusChip(job.status, accent)
                }
                Text(job.address, color = NocTextMuted, fontSize = 12.sp)
                if (job.notes.isNotBlank()) {
                    Text(job.notes, color = NocTextDim, fontSize = 11.5.sp)
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(
                        onClick = { onUpdateJobStatus(job.id, "In Progress") },
                        border = BorderStroke(1.dp, NocAmber.copy(alpha = 0.6f)),
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier.heightIn(min = 48.dp)
                    ) {
                        Text("In Progress", color = NocAmber, fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
                    }
                    Button(
                        onClick = { onUpdateJobStatus(job.id, "Completed") },
                        colors = ButtonDefaults.buttonColors(containerColor = NocGreen),
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier.heightIn(min = 48.dp)
                    ) {
                        Text("Mark Completed", fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
                    }
                }
            }
        }
    }
}

@Composable
fun NocReportsCsvModule(
    customers: List<CustomerAccountRecord>,
    bookings: List<NewConnectionRequest>,
    payments: List<NocPaymentRecord>,
    tickets: List<SupportTicket>,
    onShowMessage: (String) -> Unit
) {
    val context = LocalContext.current
    val verifiedRevenue = payments.filter { it.isVerified }.sumOf { it.amount }.toInt()
    val activeCustomers = customers.count { !NocDateUtils.isCustomerExpired(it) }
    val pendingUtrCount = payments.count { it.isPending }

    LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            NocSectionBanner(
                eyebrow = "ANALYTICS & DATA EXPORTS",
                title = "Reports & CSV Export",
                subtitle = "Live KPI totals & one-tap CSV exports directly from Firestore data."
            )
        }

        item {
            NocDarkCard {
                Text("Live Operational Snapshot", color = NocTextWhite, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                Text("• Registered Subscribers: ${customers.size} ($activeCustomers active)", color = NocTextMuted, fontSize = 13.sp)
                Text("• Verified Revenue Collected: ${OneClickCatalog.formatInr(verifiedRevenue)}", color = NocGreen, fontSize = 13.sp, fontWeight = FontWeight.Bold)
                Text("• Total Bookings / Leads: ${bookings.size} • Pending UTRs: $pendingUtrCount", color = NocCyan, fontSize = 13.sp)
                Text("• Total Complaints: ${tickets.size} (${tickets.count { it.parsedStatus != TicketStatus.RESOLVED }} open)", color = NocAmber, fontSize = 13.sp)
            }
        }

        item {
            NocDarkCard {
                Text("Download / Share CSV Files", color = NocTextWhite, fontWeight = FontWeight.Bold, fontSize = 15.sp)

                Button(
                    onClick = {
                        val header = "CustomerID,FullName,Mobile,Email,Plan,SpeedMbps,ExpiryDate,Status,Address\n"
                        val rows = customers.joinToString("\n") { c ->
                            listOf(c.customerId, c.fullName, c.mobileNumber, c.email, c.activePlan, c.speedMbps.toString(), c.expiryDate, c.status, c.address)
                                .joinToString(",") { csvEscape(it) }
                        }
                        exportCsvAndShare(context, "OneClick_Customers_${System.currentTimeMillis()}.csv", header + rows, onShowMessage)
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = NocOrange),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(48.dp)
                ) {
                    Icon(Icons.Outlined.Download, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Export Customers CSV (${customers.size})", fontWeight = FontWeight.Bold)
                }

                OutlinedButton(
                    onClick = {
                        val header = "TrackingID,Name,Mobile,Type,Plan,Amount,UTR,Status,PIN,Address\n"
                        val rows = bookings.joinToString("\n") { b ->
                            listOf(b.trackingId, b.fullName, b.mobileNumber, b.bookingType, b.selectedPlanName, b.amount.toInt().toString(), b.bookingUtr, b.status, b.pinCode, b.fullAddress)
                                .joinToString(",") { csvEscape(it) }
                        }
                        exportCsvAndShare(context, "OneClick_Bookings_${System.currentTimeMillis()}.csv", header + rows, onShowMessage)
                    },
                    border = BorderStroke(1.dp, NocCyan),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(48.dp)
                ) {
                    Icon(Icons.Outlined.Download, contentDescription = null, tint = NocCyan, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Export Bookings & Leads CSV (${bookings.size})", color = NocCyan, fontWeight = FontWeight.Bold)
                }

                OutlinedButton(
                    onClick = {
                        val header = "PaymentID,CustomerName,Mobile,Plan,Amount,Method,UTR,Status,Source,Timestamp\n"
                        val rows = payments.joinToString("\n") { p ->
                            listOf(p.id, p.customerName, p.mobile, p.planName, p.amount.toInt().toString(), p.method, p.utr, p.status, p.source, NocDateUtils.formatTimestamp(p.createdAtMillis))
                                .joinToString(",") { csvEscape(it) }
                        }
                        exportCsvAndShare(context, "OneClick_Payments_${System.currentTimeMillis()}.csv", header + rows, onShowMessage)
                    },
                    border = BorderStroke(1.dp, NocGreen),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(48.dp)
                ) {
                    Icon(Icons.Outlined.Download, contentDescription = null, tint = NocGreen, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Export Payments CSV (${payments.size})", color = NocGreen, fontWeight = FontWeight.Bold)
                }
            }
        }
    }
}

@Composable
fun NocVisitorLogsModule(logs: List<NocVisitorLog>) {
    LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        item {
            NocSectionBanner(
                eyebrow = "TRAFFIC TELEMETRY",
                title = "Visitor Logs (${logs.size})",
                subtitle = "Live visitor events synced from Firestore 'visitor_logs'."
            )
        }
        if (logs.isEmpty()) {
            item {
                NocDarkCard {
                    Text("No visitor log entries recorded in Firestore 'visitor_logs' yet.", color = NocTextMuted, fontSize = 13.sp)
                }
            }
        } else {
            items(logs, key = { it.id }) { log ->
                NocDarkCard {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text(log.page, color = NocCyan, fontFamily = MonoFontFamily, fontWeight = FontWeight.Bold, fontSize = 13.sp, modifier = Modifier.weight(1f))
                        NocStatusChip(log.source, NocOrange)
                    }
                    Text("${log.device} • ${log.location}", color = NocTextMuted, fontSize = 12.sp)
                    Text(NocDateUtils.formatTimestamp(log.createdAtMillis), color = NocTextDim, fontSize = 10.5.sp)
                }
            }
        }
    }
}

@Composable
fun NocActivityLogsModule(logs: List<NocActivityLog>) {
    LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        item {
            NocSectionBanner(
                eyebrow = "AUDIT TRAIL",
                title = "Site & Activity Logs (${logs.size})",
                subtitle = "Real-time audit log of NOC admin actions in Firestore 'activity_logs'."
            )
        }
        if (logs.isEmpty()) {
            item {
                NocDarkCard {
                    Text("Activity events will appear here automatically as operators update customers, plans, or UTRs.", color = NocTextMuted, fontSize = 13.sp)
                }
            }
        } else {
            items(logs, key = { it.id }) { log ->
                NocDarkCard {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Text(log.action, color = NocTextWhite, fontWeight = FontWeight.Bold, fontSize = 14.sp, modifier = Modifier.weight(1f))
                        NocStatusChip(log.category, NocCyan)
                    }
                    if (log.details.isNotBlank()) {
                        Text(log.details, color = NocTextMuted, fontSize = 12.sp)
                    }
                    Text("By ${log.actor} • ${NocDateUtils.formatTimestamp(log.createdAtMillis)}", color = NocTextDim, fontSize = 10.5.sp)
                }
            }
        }
    }
}
