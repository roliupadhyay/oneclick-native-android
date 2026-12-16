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
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.Autorenew
import androidx.compose.material.icons.outlined.Call
import androidx.compose.material.icons.outlined.Chat
import androidx.compose.material.icons.outlined.CloudUpload
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.material.icons.outlined.Save
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedButton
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.CustomerAccountRecord
import com.example.data.FiberPlanPackage
import com.example.data.NocDateUtils
import com.example.data.OneClickCatalog
import com.example.data.SiteSettings
import com.example.ui.theme.MonoFontFamily

@Composable
fun NocCustomersModule(
    customers: List<CustomerAccountRecord>,
    fiberPackages: List<FiberPlanPackage>,
    initialSpeedFilter: Int? = null,
    onUpsertCustomer: (CustomerAccountRecord) -> Unit,
    onUpdateCustomerStatus: (docId: String, status: String) -> Unit,
    onRenewCustomer: (CustomerAccountRecord, String, Int, Int, Double, String, String) -> Unit,
    onShowMessage: (String) -> Unit
) {
    val context = LocalContext.current
    var searchQuery by remember { mutableStateOf("") }
    var statusFilter by remember { mutableStateOf("All") }
    var speedFilter by remember(initialSpeedFilter) { mutableStateOf(initialSpeedFilter) }
    var editingCustomer by remember { mutableStateOf<CustomerAccountRecord?>(null) }
    var showAddCustomer by remember { mutableStateOf(false) }
    var renewingCustomer by remember { mutableStateOf<CustomerAccountRecord?>(null) }

    val filtered = remember(customers, searchQuery, statusFilter, speedFilter) {
        val q = searchQuery.trim().lowercase()
        customers.filter { c ->
            val matchesQuery = q.isBlank() ||
                c.id.lowercase().contains(q) ||
                c.fullName.lowercase().contains(q) ||
                c.customerId.lowercase().contains(q) ||
                c.mobileNumber.contains(q) ||
                c.address.lowercase().contains(q) ||
                c.area.lowercase().contains(q) ||
                c.pinCode.contains(q) ||
                c.activePlan.lowercase().contains(q)
            val matchesStatus = when (statusFilter) {
                "Active" -> !NocDateUtils.isCustomerExpired(c)
                "Expiring" -> NocDateUtils.isCustomerExpiringSoon(c)
                "Expired" -> NocDateUtils.isCustomerExpired(c)
                else -> true
            }
            val matchesSpeed = speedFilter == null || c.speedMbps == speedFilter
            matchesQuery && matchesStatus && matchesSpeed
        }
    }

    LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    NocSectionBanner(
                        eyebrow = "SUBSCRIBER DIRECTORY",
                        title = "All Customers (${customers.size})",
                        subtitle = "Live Firestore 'customers' sync — search, edit, renew or suspend."
                    )
                }
                Button(
                    onClick = { showAddCustomer = true },
                    colors = ButtonDefaults.buttonColors(containerColor = NocOrange),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier
                        .heightIn(min = 48.dp)
                        .testTag("noc_add_customer_btn")
                ) {
                    Icon(Icons.Outlined.Add, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(4.dp))
                    Text("Add", fontWeight = FontWeight.Bold)
                }
            }
        }

        item {
            NocDarkTextField(
                value = searchQuery,
                onValueChange = { searchQuery = it },
                label = "",
                placeholder = "Search by user_id, name, mobile, PIN, or address..."
            )
        }

        item {
            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                items(listOf("All", "Active", "Expiring", "Expired")) { filter ->
                    FilterChip(
                        selected = statusFilter == filter,
                        onClick = { statusFilter = filter },
                        label = { Text(filter, fontSize = 12.sp, fontWeight = FontWeight.Bold) },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = NocOrange,
                            selectedLabelColor = Color.White,
                            containerColor = NocCardBg,
                            labelColor = NocTextMuted
                        ),
                        border = FilterChipDefaults.filterChipBorder(
                            enabled = true,
                            selected = statusFilter == filter,
                            borderColor = NocCardBorder
                        )
                    )
                }
                items(listOf(null, 50, 100, 200, 300, 500)) { speed ->
                    val label = speed?.let { "$it Mbps" } ?: "All Speeds"
                    FilterChip(
                        selected = speedFilter == speed,
                        onClick = { speedFilter = speed },
                        label = { Text(label, fontSize = 12.sp, fontWeight = FontWeight.Bold) },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = NocCyan.copy(alpha = 0.25f),
                            selectedLabelColor = NocCyan,
                            containerColor = NocCardBg,
                            labelColor = NocTextMuted
                        ),
                        border = FilterChipDefaults.filterChipBorder(
                            enabled = true,
                            selected = speedFilter == speed,
                            borderColor = NocCardBorder
                        )
                    )
                }
            }
        }

        if (filtered.isEmpty()) {
            item {
                NocDarkCard {
                    Text(
                        text = if (customers.isEmpty()) {
                            "No subscribers loaded yet from Firestore 'customers'. Tap + Add to create one."
                        } else {
                            "No subscribers match the selected filter."
                        },
                        color = NocTextMuted,
                        fontSize = 13.sp
                    )
                }
            }
        } else {
            items(filtered, key = { it.id.ifBlank { "${it.customerId}_${it.mobileNumber}" } }) { customer ->
                val isExpired = NocDateUtils.isCustomerExpired(customer)
                val isExpiring = NocDateUtils.isCustomerExpiringSoon(customer)
                val accent = when {
                    isExpired -> NocRed
                    isExpiring -> NocAmber
                    else -> NocGreen
                }
                val badgeLabel = when {
                    customer.status.equals("Suspended", ignoreCase = true) -> "Suspended"
                    isExpired -> "Expired"
                    isExpiring -> "Expiring Soon"
                    else -> "Active"
                }

                NocDarkCard(borderColor = if (isExpired) NocRed.copy(alpha = 0.45f) else NocCardBorder) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = customer.fullName,
                                color = NocTextWhite,
                                fontWeight = FontWeight.Bold,
                                fontSize = 15.sp,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                            Text(
                                text = "ID: ${customer.customerId} • ${customer.mobileNumber}",
                                color = NocCyan,
                                fontFamily = MonoFontFamily,
                                fontSize = 11.5.sp
                            )
                        }
                        NocStatusChip(label = badgeLabel, accentColor = accent)
                    }

                    val speedPrefix = if (customer.speedMbps > 0) "${customer.speedMbps} Mbps • " else ""
                    val expDisplay = customer.expiryDate.ifBlank { "Active" }
                    Text(
                        text = "$speedPrefix${customer.activePlan} • Exp: $expDisplay",
                        color = NocTextWhite,
                        fontSize = 12.5.sp,
                        fontWeight = FontWeight.SemiBold
                    )
                    Text(
                        text = "${customer.address}${if (customer.email.isNotBlank()) " • ${customer.email}" else ""}",
                        color = NocTextMuted,
                        fontSize = 11.5.sp,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis
                    )

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Button(
                            onClick = { renewingCustomer = customer },
                            colors = ButtonDefaults.buttonColors(containerColor = NocOrange),
                            shape = RoundedCornerShape(10.dp),
                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp),
                            modifier = Modifier
                                .weight(1f)
                                .heightIn(min = 48.dp)
                        ) {
                            Icon(Icons.Outlined.Autorenew, contentDescription = null, modifier = Modifier.size(15.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("Renew", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                        }
                        OutlinedButton(
                            onClick = { editingCustomer = customer },
                            border = BorderStroke(1.dp, NocCyan.copy(alpha = 0.5f)),
                            shape = RoundedCornerShape(10.dp),
                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp),
                            modifier = Modifier
                                .weight(1f)
                                .heightIn(min = 48.dp)
                        ) {
                            Icon(Icons.Outlined.Edit, contentDescription = null, tint = NocCyan, modifier = Modifier.size(15.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("Edit", fontSize = 12.sp, color = NocCyan, fontWeight = FontWeight.Bold)
                        }
                        OutlinedButton(
                            onClick = {
                                val nextStatus = if (customer.status.equals("Suspended", ignoreCase = true) || isExpired) "Active" else "Suspended"
                                onUpdateCustomerStatus(customer.id.ifBlank { customer.customerId }, nextStatus)
                            },
                            border = BorderStroke(1.dp, if (isExpired) NocGreen.copy(alpha = 0.5f) else NocRed.copy(alpha = 0.5f)),
                            shape = RoundedCornerShape(10.dp),
                            contentPadding = PaddingValues(horizontal = 8.dp, vertical = 6.dp),
                            modifier = Modifier
                                .weight(1f)
                                .heightIn(min = 48.dp)
                        ) {
                            Text(
                                text = if (customer.status.equals("Suspended", ignoreCase = true) || isExpired) "Activate" else "Suspend",
                                fontSize = 11.5.sp,
                                color = if (customer.status.equals("Suspended", ignoreCase = true) || isExpired) NocGreen else NocRed,
                                fontWeight = FontWeight.Bold,
                                maxLines = 1
                            )
                        }
                    }

                    if (customer.mobileNumber.filter(Char::isDigit).length >= 10) {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            TextButton(
                                onClick = { launchDialer(context, customer.mobileNumber, onShowMessage) },
                                modifier = Modifier.heightIn(min = 48.dp)
                            ) {
                                Icon(Icons.Outlined.Call, contentDescription = null, tint = NocCyan, modifier = Modifier.size(16.dp))
                                Spacer(Modifier.width(4.dp))
                                Text("Call", color = NocCyan, fontSize = 12.sp)
                            }
                            TextButton(
                                onClick = {
                                    val digits = customer.mobileNumber.filter(Char::isDigit).takeLast(10)
                                    val text = Uri.encode("Hello ${customer.fullName}, message from OneClick Internet NOC regarding your ${customer.speedMbps} Mbps plan.")
                                    launchExternalUrl(context, "https://wa.me/91$digits?text=$text", onShowMessage)
                                },
                                modifier = Modifier.heightIn(min = 48.dp)
                            ) {
                                Icon(Icons.Outlined.Chat, contentDescription = null, tint = NocGreen, modifier = Modifier.size(16.dp))
                                Spacer(Modifier.width(4.dp))
                                Text("WhatsApp", color = NocGreen, fontSize = 12.sp)
                            }
                        }
                    }
                }
            }
        }
    }

    if (showAddCustomer || editingCustomer != null) {
        CustomerEditModal(
            existing = editingCustomer,
            onDismiss = {
                showAddCustomer = false
                editingCustomer = null
            },
            onSave = { record ->
                onUpsertCustomer(record)
                showAddCustomer = false
                editingCustomer = null
            }
        )
    }

    renewingCustomer?.let { target ->
        CustomerRenewModal(
            customer = target,
            fiberPackages = fiberPackages,
            onDismiss = { renewingCustomer = null },
            onConfirmRenew = { planName, speed, days, amount, method, utr ->
                onRenewCustomer(target, planName, speed, days, amount, method, utr)
                renewingCustomer = null
            }
        )
    }
}

@Composable
private fun CustomerEditModal(
    existing: CustomerAccountRecord?,
    onDismiss: () -> Unit,
    onSave: (CustomerAccountRecord) -> Unit
) {
    var customerId by remember(existing) { mutableStateOf(existing?.customerId ?: "") }
    var fullName by remember(existing) { mutableStateOf(existing?.fullName ?: "") }
    var mobile by remember(existing) { mutableStateOf(existing?.mobileNumber ?: "") }
    var email by remember(existing) { mutableStateOf(existing?.email ?: "") }
    var address by remember(existing) { mutableStateOf(existing?.address ?: "Kalyan East (421306)") }
    var area by remember(existing) { mutableStateOf(existing?.area ?: "Kalyan East") }
    var pinCode by remember(existing) { mutableStateOf(existing?.pinCode?.ifBlank { OneClickCatalog.DEFAULT_PIN_CODE } ?: OneClickCatalog.DEFAULT_PIN_CODE) }
    var activePlan by remember(existing) { mutableStateOf(existing?.activePlan ?: "100 Mbps Fiber") }
    var speedText by remember(existing) { mutableStateOf((existing?.speedMbps?.takeIf { it > 0 } ?: 100).toString()) }
    var expiryDate by remember(existing) { mutableStateOf(existing?.expiryDate?.ifBlank { OneClickCatalog.calculateExpiryDate(30) } ?: OneClickCatalog.calculateExpiryDate(30)) }
    var status by remember(existing) { mutableStateOf(existing?.status?.ifBlank { "Active" } ?: "Active") }
    var err by remember { mutableStateOf<String?>(null) }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = NocCardBg,
        title = {
            Text(
                text = if (existing == null) "Add Subscriber" else "Edit Subscriber",
                color = NocTextWhite,
                fontWeight = FontWeight.ExtraBold
            )
        },
        text = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                NocDarkTextField(customerId, { customerId = it }, "Customer ID / Username", "e.g. firstname_click")
                NocDarkTextField(fullName, { fullName = it }, "Full Name *", "Subscriber full name")
                NocDarkTextField(
                    mobile,
                    { mobile = it.filter(Char::isDigit).take(10) },
                    "10-Digit Mobile *",
                    "e.g. 9870461273",
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone)
                )
                NocDarkTextField(email, { email = it }, "Email ID", "customer@gmail.com")
                NocDarkTextField(address, { address = it }, "Address", "Building, Landmark, 421306")
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    NocDarkTextField(
                        area,
                        { area = it },
                        "Area / Locality",
                        "Kalyan East",
                        modifier = Modifier.weight(1f)
                    )
                    NocDarkTextField(
                        pinCode,
                        { pinCode = it.filter(Char::isDigit).take(6) },
                        "PIN Code",
                        "421306",
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        modifier = Modifier.weight(1f)
                    )
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    NocDarkTextField(
                        speedText,
                        { speedText = it.filter(Char::isDigit).take(3) },
                        "Speed (Mbps)",
                        "100",
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        modifier = Modifier.weight(1f)
                    )
                    NocDarkTextField(
                        expiryDate,
                        { expiryDate = it },
                        "Expiry Date",
                        "yyyy-MM-dd",
                        modifier = Modifier.weight(1f)
                    )
                }
                NocDarkTextField(activePlan, { activePlan = it }, "Active Plan Name", "100 Mbps Unlimited Fiber")
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf("Active", "Expired", "Suspended").forEach { st ->
                        FilterChip(
                            selected = status.equals(st, ignoreCase = true),
                            onClick = { status = st },
                            label = { Text(st, fontSize = 11.sp) },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = NocOrange,
                                selectedLabelColor = Color.White,
                                containerColor = NocFieldBg,
                                labelColor = NocTextMuted
                            )
                        )
                    }
                }
                if (err != null) {
                    Text(err.orEmpty(), color = NocRed, fontSize = 12.sp)
                }
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    if (fullName.trim().length < 2 || mobile.length != 10) {
                        err = "Enter full name and valid 10-digit mobile number."
                    } else {
                        onSave(
                            CustomerAccountRecord(
                                id = existing?.id ?: "",
                                customerId = customerId.trim().ifBlank { "OC${mobile.takeLast(4)}" },
                                fullName = fullName.trim(),
                                mobileNumber = mobile,
                                email = email.trim(),
                                address = address.trim(),
                                activePlan = activePlan.trim().ifBlank { "${speedText.ifBlank { "100" }} Mbps Fiber" },
                                speedMbps = speedText.toIntOrNull() ?: 100,
                                expiryDate = expiryDate.trim().ifBlank { OneClickCatalog.calculateExpiryDate(30) },
                                status = status,
                                bills = existing?.bills.orEmpty(),
                                area = area.trim(),
                                pinCode = pinCode.trim().ifBlank { OneClickCatalog.DEFAULT_PIN_CODE }
                            )
                        )
                    }
                },
                colors = ButtonDefaults.buttonColors(containerColor = NocOrange)
            ) {
                Text("Save to Firestore", fontWeight = FontWeight.Bold)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel", color = NocTextMuted) }
        }
    )
}

@Composable
private fun CustomerRenewModal(
    customer: CustomerAccountRecord,
    fiberPackages: List<FiberPlanPackage>,
    onDismiss: () -> Unit,
    onConfirmRenew: (planName: String, speedMbps: Int, days: Int, amount: Double, method: String, utr: String) -> Unit
) {
    val defaultPkg = remember(fiberPackages, customer) {
        fiberPackages.firstOrNull { it.speedMbps == customer.speedMbps } ?: fiberPackages.first()
    }
    var selectedSpeed by remember { mutableIntStateOf(defaultPkg.speedMbps) }
    var selectedDays by remember { mutableIntStateOf(30) }
    val activePkg = fiberPackages.firstOrNull { it.speedMbps == selectedSpeed } ?: defaultPkg
    val activeRate = activePkg.rates.firstOrNull { it.days == selectedDays } ?: activePkg.rates.first()
    var amountText by remember(selectedSpeed, selectedDays) { mutableStateOf(activeRate.totalPrice.toString()) }
    var method by remember { mutableStateOf("UPI") }
    var utr by remember { mutableStateOf("") }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = NocCardBg,
        title = {
            Text("Renew ${customer.fullName}", color = NocTextWhite, fontWeight = FontWeight.ExtraBold)
        },
        text = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Text("Select Speed Tier", color = NocTextMuted, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    items(fiberPackages, key = { it.speedMbps }) { pkg ->
                        FilterChip(
                            selected = selectedSpeed == pkg.speedMbps,
                            onClick = { selectedSpeed = pkg.speedMbps },
                            label = { Text("${pkg.speedMbps} Mbps", fontSize = 11.sp) },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = NocOrange,
                                selectedLabelColor = Color.White,
                                containerColor = NocFieldBg,
                                labelColor = NocTextMuted
                            )
                        )
                    }
                }
                Text("Select Validity", color = NocTextMuted, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf(30 to "1M", 180 to "6M", 365 to "12M", 730 to "24M").forEach { (days, lbl) ->
                        FilterChip(
                            selected = selectedDays == days,
                            onClick = { selectedDays = days },
                            label = { Text(lbl, fontSize = 11.sp) },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = NocCyan.copy(alpha = 0.25f),
                                selectedLabelColor = NocCyan,
                                containerColor = NocFieldBg,
                                labelColor = NocTextMuted
                            )
                        )
                    }
                }
                NocDarkTextField(
                    amountText,
                    { amountText = it.filter(Char::isDigit) },
                    "Amount Collected (₹)",
                    activeRate.totalPrice.toString(),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number)
                )
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf("UPI", "Cash", "Paytm").forEach { m ->
                        FilterChip(
                            selected = method == m,
                            onClick = { method = m },
                            label = { Text(m, fontSize = 11.sp) },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = NocGreen.copy(alpha = 0.25f),
                                selectedLabelColor = NocGreen,
                                containerColor = NocFieldBg,
                                labelColor = NocTextMuted
                            )
                        )
                    }
                }
                NocDarkTextField(utr, { utr = it }, "UTR / Receipt Ref (Optional)", "12-digit UTR or Cash receipt")
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    val amt = amountText.toDoubleOrNull() ?: activeRate.totalPrice.toDouble()
                    onConfirmRenew(
                        "${activePkg.title} • ${activeRate.cycleLabel}",
                        selectedSpeed,
                        selectedDays,
                        amt,
                        method,
                        utr.trim()
                    )
                },
                colors = ButtonDefaults.buttonColors(containerColor = NocOrange)
            ) {
                Text("Confirm Renewal", fontWeight = FontWeight.Bold)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel", color = NocTextMuted) }
        }
    )
}

@Composable
fun NocPlansManagementModule(
    fiberPackages: List<FiberPlanPackage>,
    onUpdatePlanRates: (speedMbps: Int, m1: Int, m6: Int, m12: Int, m24: Int, bonusDays: Int) -> Unit,
    onSeedDefaultPlans: () -> Unit
) {
    LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    NocSectionBanner(
                        eyebrow = "PLAN CATALOG",
                        title = "Internet Plans Management",
                        subtitle = "Edit 50–500 Mbps prices & bonus validity days synced live to Firestore 'plans'."
                    )
                }
                OutlinedButton(
                    onClick = onSeedDefaultPlans,
                    border = BorderStroke(1.dp, NocCyan.copy(alpha = 0.55f)),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.heightIn(min = 48.dp)
                ) {
                    Icon(Icons.Outlined.CloudUpload, contentDescription = null, tint = NocCyan, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(4.dp))
                    Text("Seed", color = NocCyan, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                }
            }
        }

        items(fiberPackages, key = { it.speedMbps }) { pkg ->
            var p1 by remember(pkg) { mutableStateOf((pkg.rates.getOrNull(0)?.totalPrice ?: 500).toString()) }
            var p6 by remember(pkg) { mutableStateOf((pkg.rates.getOrNull(1)?.totalPrice ?: 2200).toString()) }
            var p12 by remember(pkg) { mutableStateOf((pkg.rates.getOrNull(2)?.totalPrice ?: 4100).toString()) }
            var p24 by remember(pkg) { mutableStateOf((pkg.rates.getOrNull(3)?.totalPrice ?: 7600).toString()) }
            var bonusDays by remember(pkg) { mutableStateOf("0") }

            NocDarkCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column {
                        Text(pkg.title, color = NocTextWhite, fontSize = 16.sp, fontWeight = FontWeight.ExtraBold)
                        Text(pkg.tagline, color = NocTextMuted, fontSize = 12.sp)
                    }
                    NocStatusChip("${pkg.speedMbps} Mbps", NocCyan)
                }

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    NocDarkTextField(p1, { p1 = it.filter(Char::isDigit) }, "1M (30d) ₹", keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.weight(1f))
                    NocDarkTextField(p6, { p6 = it.filter(Char::isDigit) }, "6M (180d) ₹", keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.weight(1f))
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    NocDarkTextField(p12, { p12 = it.filter(Char::isDigit) }, "12M (365d) ₹", keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.weight(1f))
                    NocDarkTextField(p24, { p24 = it.filter(Char::isDigit) }, "24M (730d) ₹", keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.weight(1f))
                }
                NocDarkTextField(
                    bonusDays,
                    { bonusDays = it.filter(Char::isDigit).take(3) },
                    "Bonus Validity Days (Promo)",
                    "e.g. 30",
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number)
                )

                Button(
                    onClick = {
                        val v1 = p1.toIntOrNull() ?: return@Button
                        val v6 = p6.toIntOrNull() ?: return@Button
                        val v12 = p12.toIntOrNull() ?: return@Button
                        val v24 = p24.toIntOrNull() ?: return@Button
                        onUpdatePlanRates(pkg.speedMbps, v1, v6, v12, v24, bonusDays.toIntOrNull() ?: 0)
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = NocOrange),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(48.dp)
                ) {
                    Icon(Icons.Outlined.Save, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Save ${pkg.speedMbps} Mbps to Firestore", fontWeight = FontWeight.Bold)
                }
            }
        }
    }
}

@Composable
fun NocExpiryRemindersModule(
    customers: List<CustomerAccountRecord>,
    fiberPackages: List<FiberPlanPackage>,
    upiId: String,
    onRenewCustomer: (CustomerAccountRecord, String, Int, Int, Double, String, String) -> Unit,
    onShowMessage: (String) -> Unit
) {
    val context = LocalContext.current
    var renewingCustomer by remember { mutableStateOf<CustomerAccountRecord?>(null) }

    val followUpList = remember(customers) {
        customers.filter { NocDateUtils.isCustomerExpired(it) || NocDateUtils.isCustomerExpiringSoon(it, NocDateUtils.EXPIRING_SOON_DAYS) }
            .sortedBy { NocDateUtils.daysUntilExpiry(it.expiryDate) ?: -999 }
    }

    LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            NocSectionBanner(
                eyebrow = "RETENTION & FOLLOW-UP",
                title = "Expiry & Renewal Reminders (${followUpList.size})",
                subtitle = "One-tap WhatsApp reminders for expiring & expired subscribers."
            )
        }

        if (followUpList.isEmpty()) {
            item {
                NocDarkCard {
                    Text(
                        text = "All registered subscribers are active with > ${NocDateUtils.EXPIRING_SOON_DAYS} days validity remaining.",
                        color = NocGreen,
                        fontSize = 13.sp,
                        fontWeight = FontWeight.SemiBold
                    )
                }
            }
        } else {
            items(followUpList, key = { it.id.ifBlank { it.customerId } }) { customer ->
                val days = NocDateUtils.daysUntilExpiry(customer.expiryDate)
                val expired = NocDateUtils.isCustomerExpired(customer)
                val badgeText = when {
                    expired -> if (days != null && days < 0) "Expired ${-days}d ago" else "Expired"
                    days == 0 -> "Expires Today"
                    days != null -> "Expires in ${days}d"
                    else -> "Renewal Due"
                }

                NocDarkCard(borderColor = if (expired) NocRed.copy(alpha = 0.5f) else NocAmber.copy(alpha = 0.5f)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(customer.fullName, color = NocTextWhite, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                            Text("${customer.customerId} • ${customer.mobileNumber}", color = NocCyan, fontSize = 11.5.sp, fontFamily = MonoFontFamily)
                        }
                        NocStatusChip(badgeText, if (expired) NocRed else NocAmber)
                    }
                    Text(
                        text = "Plan: ${customer.activePlan} (${customer.speedMbps} Mbps) • Expiry: ${customer.expiryDate}",
                        color = NocTextMuted,
                        fontSize = 12.sp
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(
                            onClick = {
                                val digits = customer.mobileNumber.filter(Char::isDigit).takeLast(10)
                                if (digits.length < 10) {
                                    onShowMessage("Valid 10-digit mobile number missing for ${customer.fullName}")
                                } else {
                                    val msg = "Dear ${customer.fullName}, your OneClick Internet ${customer.speedMbps} Mbps Fiber plan (${customer.customerId}) is due for renewal (Expiry: ${customer.expiryDate}). Pay via UPI: $upiId or renew anytime on our app/website oneclickinternetbroadbandservices.com to enjoy uninterrupted high-speed fiber!"
                                    val url = "https://wa.me/91$digits?text=${Uri.encode(msg)}"
                                    launchExternalUrl(context, url, onShowMessage)
                                }
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = NocGreen),
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier
                                .weight(1f)
                                .heightIn(min = 48.dp)
                        ) {
                            Icon(Icons.Outlined.Chat, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("WhatsApp Reminder", fontWeight = FontWeight.Bold, fontSize = 12.sp)
                        }
                        OutlinedButton(
                            onClick = { renewingCustomer = customer },
                            border = BorderStroke(1.dp, NocOrange),
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier.heightIn(min = 48.dp)
                        ) {
                            Text("Renew", color = NocOrange, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                        }
                    }
                }
            }
        }
    }

    renewingCustomer?.let { target ->
        CustomerRenewModal(
            customer = target,
            fiberPackages = fiberPackages,
            onDismiss = { renewingCustomer = null },
            onConfirmRenew = { planName, speed, days, amount, method, utr ->
                onRenewCustomer(target, planName, speed, days, amount, method, utr)
                renewingCustomer = null
            }
        )
    }
}

@Composable
fun NocSiteSettingsModule(
    siteSettings: SiteSettings,
    onSaveSiteSettings: (phone: String, whatsapp: String, upiId: String, bookingFee: Double) -> Unit
) {
    var supportPhone by remember(siteSettings) { mutableStateOf(siteSettings.supportPhone) }
    var whatsappNum by remember(siteSettings) { mutableStateOf(siteSettings.whatsappNumber) }
    var upiId by remember(siteSettings) { mutableStateOf(siteSettings.upiId) }
    var bookingFee by remember(siteSettings) { mutableStateOf(siteSettings.bookingFee.toInt().toString()) }

    LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item {
            NocSectionBanner(
                eyebrow = "GATEWAY & CONFIGURATION",
                title = "Payment & Site Settings",
                subtitle = "Two-way sync with Firestore 'settings/general' used by both website & Android app."
            )
        }
        item {
            NocDarkCard {
                NocDarkTextField(upiId, { upiId = it }, "Official UPI ID (Paytm / GPay / PhonePe)", "7208749934@upi")
                NocDarkTextField(
                    bookingFee,
                    { bookingFee = it.filter(Char::isDigit) },
                    "New Connection Booking Fee (₹)",
                    "300",
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number)
                )
                NocDarkTextField(
                    supportPhone,
                    { supportPhone = it.filter(Char::isDigit).take(10) },
                    "Support Phone Number",
                    "7208749934",
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone)
                )
                NocDarkTextField(
                    whatsappNum,
                    { whatsappNum = it.filter(Char::isDigit).take(10) },
                    "WhatsApp Support Number",
                    "7208749934",
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone)
                )
                Spacer(Modifier.height(4.dp))
                Button(
                    onClick = {
                        onSaveSiteSettings(
                            supportPhone,
                            whatsappNum,
                            upiId,
                            bookingFee.toDoubleOrNull() ?: OneClickCatalog.BOOKING_FEE_AMOUNT
                        )
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = NocOrange),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(48.dp)
                ) {
                    Icon(Icons.Outlined.Save, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Save Settings to Firestore", fontWeight = FontWeight.Bold)
                }
            }
        }
    }
}
