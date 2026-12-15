package com.example.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.filled.AccountCircle
import androidx.compose.material.icons.filled.Campaign
import androidx.compose.material.icons.filled.MarkEmailRead
import androidx.compose.material.icons.filled.Payment
import androidx.compose.material.icons.filled.PictureAsPdf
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
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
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
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.AlertLanguage
import com.example.data.PushAlert
import com.example.ui.theme.MonoFontFamily
import com.example.ui.theme.OneClickBorderLight
import com.example.ui.theme.OneClickDeepNavy
import com.example.ui.theme.OneClickGreen
import com.example.ui.theme.OneClickLightBg
import com.example.ui.theme.OneClickOrange
import com.example.ui.theme.OneClickTextMuted
import com.example.ui.theme.OneClickTextPrimary
import com.example.ui.theme.OneClickWhite
import com.example.viewmodel.CustomerPortalStep
import com.example.viewmodel.CustomerPortalUiState

@Composable
fun OneClickCustomerPortalCard(
    portalState: CustomerPortalUiState,
    alerts: List<PushAlert>,
    selectedLanguage: AlertLanguage,
    onSelectLanguage: (AlertLanguage) -> Unit,
    onLookupAndSendOtp: (String) -> Unit,
    onVerifyOtp: (String) -> Unit,
    onResendOtp: () -> Unit,
    onResetStep: () -> Unit,
    onLogout: () -> Unit,
    onRenewPlan: (planName: String, amount: Double, speedMbps: Int, days: Int) -> Unit,
    onShowMessage: (String) -> Unit
) {
    val context = LocalContext.current
    var identifierInput by remember { mutableStateOf("") }
    var otpInput by remember { mutableStateOf("") }

    Card(
        shape = RoundedCornerShape(20.dp),
        colors = CardDefaults.cardColors(containerColor = OneClickWhite),
        border = BorderStroke(1.5.dp, OneClickDeepNavy.copy(alpha = 0.22f)),
        modifier = Modifier.fillMaxWidth()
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
                    Box(
                        modifier = Modifier
                            .size(40.dp)
                            .clip(CircleShape)
                            .background(OneClickDeepNavy),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            imageVector = if (portalState.step == CustomerPortalStep.AUTHENTICATED) {
                                Icons.Filled.VerifiedUser
                            } else {
                                Icons.Filled.AccountCircle
                            },
                            contentDescription = "Customer Portal",
                            tint = Color.White,
                            modifier = Modifier.size(22.dp)
                        )
                    }
                    Column {
                        Text(
                            text = "Customer Portal (Email OTP)",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.ExtraBold,
                            color = OneClickDeepNavy
                        )
                        Text(
                            text = when (portalState.step) {
                                CustomerPortalStep.LOOKUP -> "Login with Customer ID or Mobile Number"
                                CustomerPortalStep.VERIFY_OTP -> "Verify 6-digit OTP sent to your email"
                                CustomerPortalStep.AUTHENTICATED -> "Verified Active Subscriber Dashboard"
                            },
                            style = MaterialTheme.typography.bodySmall,
                            color = OneClickTextMuted
                        )
                    }
                }

                if (portalState.step == CustomerPortalStep.AUTHENTICATED) {
                    TextButton(
                        onClick = {
                            otpInput = ""
                            onLogout()
                        },
                        modifier = Modifier.testTag("customer_portal_logout_btn")
                    ) {
                        Icon(Icons.AutoMirrored.Filled.Logout, contentDescription = "Logout", modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("Logout", fontWeight = FontWeight.Bold)
                    }
                }
            }

            when (portalState.step) {
                CustomerPortalStep.LOOKUP -> {
                    OutlinedTextField(
                        value = identifierInput,
                        onValueChange = { identifierInput = it },
                        label = { Text("Customer ID or 10-Digit Mobile Number") },
                        placeholder = { Text("e.g. OC-1042 or 9876543210") },
                        singleLine = true,
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("customer_portal_identifier_input")
                    )

                    if (portalState.errorMessage != null) {
                        Text(
                            text = portalState.errorMessage,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.error
                        )
                    }

                    Button(
                        onClick = { onLookupAndSendOtp(identifierInput) },
                        enabled = !portalState.isLoading,
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = OneClickDeepNavy),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(48.dp)
                            .testTag("customer_portal_send_otp_btn")
                    ) {
                        if (portalState.isLoading) {
                            CircularProgressIndicator(
                                color = Color.White,
                                strokeWidth = 2.dp,
                                modifier = Modifier.size(18.dp)
                            )
                            Spacer(Modifier.width(8.dp))
                            Text("Finding Account & Sending OTP...")
                        } else {
                            Icon(Icons.Filled.MarkEmailRead, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(8.dp))
                            Text("Send 6-Digit Email OTP", fontWeight = FontWeight.Bold)
                        }
                    }
                }

                CustomerPortalStep.VERIFY_OTP -> {
                    val account = portalState.pendingCustomer
                    Surface(
                        color = OneClickLightBg,
                        shape = RoundedCornerShape(12.dp),
                        border = BorderStroke(1.dp, OneClickBorderLight),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text(
                                text = "Account Found: ${account?.fullName.orEmpty()} (${account?.customerId.orEmpty()})",
                                style = MaterialTheme.typography.labelLarge,
                                fontWeight = FontWeight.Bold,
                                color = OneClickDeepNavy
                            )
                            Text(
                                text = "Registered Email: ${account?.email.orEmpty()}",
                                style = MaterialTheme.typography.bodySmall,
                                color = OneClickTextMuted
                            )
                        }
                    }

                    if (portalState.infoMessage != null) {
                        Text(
                            text = portalState.infoMessage,
                            style = MaterialTheme.typography.bodySmall,
                            color = OneClickGreen,
                            fontWeight = FontWeight.SemiBold
                        )
                    }

                    if (portalState.errorMessage != null) {
                        Text(
                            text = portalState.errorMessage,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.error
                        )
                    }

                    OutlinedTextField(
                        value = otpInput,
                        onValueChange = { otpInput = it.filter(Char::isDigit).take(6) },
                        label = { Text("Enter 6-Digit Email OTP *") },
                        placeholder = { Text("123456") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("customer_portal_otp_input")
                    )

                    Button(
                        onClick = { onVerifyOtp(otpInput) },
                        enabled = !portalState.isLoading,
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = OneClickOrange),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(48.dp)
                            .testTag("customer_portal_verify_otp_btn")
                    ) {
                        if (portalState.isLoading) {
                            CircularProgressIndicator(
                                color = Color.White,
                                strokeWidth = 2.dp,
                                modifier = Modifier.size(18.dp)
                            )
                            Spacer(Modifier.width(8.dp))
                            Text("Verifying OTP...")
                        } else {
                            Text("Verify OTP & Open Dashboard", fontWeight = FontWeight.Bold)
                        }
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        TextButton(onClick = onResendOtp, enabled = !portalState.isLoading) {
                            Text("Resend OTP", color = OneClickOrange, fontWeight = FontWeight.Bold)
                        }
                        TextButton(
                            onClick = {
                                otpInput = ""
                                onResetStep()
                            }
                        ) {
                            Text("Change Account")
                        }
                    }
                }

                CustomerPortalStep.AUTHENTICATED -> {
                    val customer = portalState.authenticatedCustomer
                    if (customer != null) {
                        Surface(
                            color = OneClickDeepNavy,
                            shape = RoundedCornerShape(16.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(
                                modifier = Modifier.padding(16.dp),
                                verticalArrangement = Arrangement.spacedBy(8.dp)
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
                                            text = "ID: ${customer.customerId} • ${customer.mobileNumber}",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = Color(0xFF93C5FD)
                                        )
                                    }
                                    Surface(
                                        color = Color(0xFF22C55E).copy(alpha = 0.22f),
                                        shape = RoundedCornerShape(50)
                                    ) {
                                        Text(
                                            text = customer.status.uppercase(),
                                            color = Color(0xFF4ADE80),
                                            style = MaterialTheme.typography.labelSmall,
                                            fontWeight = FontWeight.Bold,
                                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                                        )
                                    }
                                }

                                HorizontalDivider(color = Color.White.copy(alpha = 0.14f))

                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Column {
                                        Text("ACTIVE PLAN", fontSize = 10.sp, color = Color(0xFF94A3B8))
                                        Text(
                                            text = customer.activePlan,
                                            style = MaterialTheme.typography.titleSmall,
                                            fontWeight = FontWeight.Bold,
                                            color = Color.White
                                        )
                                    }
                                    Column(horizontalAlignment = Alignment.End) {
                                        Text("EXPIRY DATE", fontSize = 10.sp, color = Color(0xFF94A3B8))
                                        Text(
                                            text = customer.expiryDate,
                                            style = MaterialTheme.typography.titleSmall.copy(fontFamily = MonoFontFamily),
                                            fontWeight = FontWeight.Bold,
                                            color = Color(0xFFFF8A00)
                                        )
                                    }
                                }

                                Button(
                                    onClick = {
                                        onRenewPlan(customer.activePlan, 650.0, customer.speedMbps, 30)
                                    },
                                    shape = RoundedCornerShape(10.dp),
                                    colors = ButtonDefaults.buttonColors(containerColor = OneClickOrange),
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Icon(Icons.Filled.Payment, contentDescription = null, modifier = Modifier.size(16.dp))
                                    Spacer(Modifier.width(6.dp))
                                    Text("Quick Renew Active Plan", fontWeight = FontWeight.Bold)
                                }
                            }
                        }

                        // Bills Section
                        Text(
                            text = "Your Bills & Receipts (${customer.bills.size})",
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.Bold,
                            color = OneClickDeepNavy
                        )
                        if (customer.bills.isEmpty()) {
                            Text(
                                text = "No past invoices synced yet. Any UPI renewal or booking receipt will appear here.",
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
                                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp)
                                        ) {
                                            Icon(Icons.Filled.PictureAsPdf, contentDescription = "Download Bill PDF", tint = OneClickOrange, modifier = Modifier.size(15.dp))
                                            Spacer(Modifier.width(4.dp))
                                            Text("PDF", fontSize = 12.sp)
                                        }
                                    }
                                }
                            }
                        }

                        // Service Alerts (Synced with Firestore 'notices' + Trilingual Toggle)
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
                            Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                AlertLanguage.entries.forEach { lang ->
                                    val active = lang == selectedLanguage
                                    Surface(
                                        onClick = { onSelectLanguage(lang) },
                                        color = if (active) OneClickOrange else OneClickLightBg,
                                        shape = RoundedCornerShape(6.dp),
                                        border = BorderStroke(1.dp, if (active) OneClickOrange else OneClickBorderLight)
                                    ) {
                                        Text(
                                            text = lang.shortLabel,
                                            fontSize = 10.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = if (active) Color.White else OneClickDeepNavy,
                                            modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                                        )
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
        }
    }
}
