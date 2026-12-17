package com.example.data

import androidx.annotation.Keep
import com.google.firebase.Timestamp
import com.google.firebase.firestore.DocumentId
import com.google.firebase.firestore.IgnoreExtraProperties
import com.google.firebase.firestore.ServerTimestamp

enum class ConnectionStatus(val label: String) {
    PENDING("Pending"),
    APPROVED("Active Fiber"),
    REJECTED("Rejected");

    companion object {
        fun fromRaw(raw: String?): ConnectionStatus {
            val normalized = raw?.trim().orEmpty()
            return when {
                normalized.equals("APPROVED", ignoreCase = true) ||
                    normalized.contains("APPROVED", ignoreCase = true) ||
                    normalized.contains("ACTIVATED", ignoreCase = true) ||
                    normalized.equals("ACTIVE", ignoreCase = true) ||
                    normalized.equals("VERIFIED", ignoreCase = true) ||
                    normalized.equals("PAID", ignoreCase = true) ||
                    normalized.equals("INSTALLED", ignoreCase = true) ||
                    normalized.equals("COMPLETED", ignoreCase = true) ||
                    normalized.equals("CONFIRMED", ignoreCase = true) -> APPROVED
                normalized.equals("REJECTED", ignoreCase = true) ||
                    normalized.contains("REJECTED", ignoreCase = true) ||
                    normalized.equals("CANCELLED", ignoreCase = true) -> REJECTED
                else -> PENDING
            }
        }
    }
}

enum class TicketStatus(val label: String) {
    OPEN("Open"),
    IN_PROGRESS("In Progress"),
    RESOLVED("Resolved");

    companion object {
        fun fromRaw(raw: String?): TicketStatus =
            entries.firstOrNull { it.name.equals(raw, ignoreCase = true) } ?: OPEN
    }
}

enum class PaymentStatus(val label: String) {
    PENDING("Verifying UTR"),
    VERIFIED("Verified & Paid"),
    REJECTED("Rejected");

    companion object {
        fun fromRaw(raw: String?): PaymentStatus =
            entries.firstOrNull { it.name.equals(raw, ignoreCase = true) } ?: PENDING
    }
}

@Keep
@IgnoreExtraProperties
data class CustomerProfile(
    @DocumentId val id: String = "",
    val userId: String = "",
    val fullName: String = "",
    val email: String = "",
    val mobileNumber: String = "",
    val activePlanName: String = "200 Mbps Fiber HD",
    val speedMbps: Long = 200L,
    val dataUsedGB: Double = 42.8,
    val dataTotalGB: Double = 3300.0,
    val expiryDate: String = "2027-02-15",
    val connectionStatus: String = ConnectionStatus.APPROVED.name,
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
) {
    val parsedStatus: ConnectionStatus get() = ConnectionStatus.fromRaw(connectionStatus)
}

@Keep
@IgnoreExtraProperties
data class KycDocuments(
    val docType: String = "Aadhaar Card",
    val frontPhoto: String = "",
    val backPhoto: String = "",
    @Deprecated("Legacy field") val aadhaar: String = "",
    @Deprecated("Legacy field") val pan: String = "",
    @Deprecated("Legacy field") val lightBill: String = "",
    @Deprecated("Legacy field") val voterId: String = ""
) {
    val resolvedFront: String get() = frontPhoto.ifBlank {
        when (docType.lowercase()) {
            "pan card" -> pan
            "light bill (electricity bill)", "light bill" -> lightBill
            "voter id" -> voterId
            else -> aadhaar
        }
    }

    val resolvedBack: String get() = backPhoto.ifBlank {
        when (docType.lowercase()) {
            "pan card" -> ""
            "light bill (electricity bill)", "light bill" -> ""
            else -> ""
        }
    }

    val uploadedCount: Int
        get() = listOf(resolvedFront, resolvedBack).count { it.isNotBlank() }

    val hasAny: Boolean
        get() = uploadedCount > 0

    fun toOrderedEntries(): List<Pair<String, String>> {
        val list = mutableListOf<Pair<String, String>>()
        if (resolvedFront.isNotBlank()) list.add("$docType (Front)" to resolvedFront)
        if (resolvedBack.isNotBlank()) list.add("$docType (Back)" to resolvedBack)
        if (list.isEmpty()) {
            if (aadhaar.isNotBlank()) list.add("Aadhaar Card" to aadhaar)
            if (pan.isNotBlank()) list.add("PAN Card" to pan)
            if (lightBill.isNotBlank()) list.add("Light Bill" to lightBill)
            if (voterId.isNotBlank()) list.add("Voter ID" to voterId)
        }
        return list
    }
}

@Keep
@IgnoreExtraProperties
data class NewConnectionRequest(
    @DocumentId val id: String = "",
    val trackingId: String = "",
    val fullName: String = "",
    val mobileNumber: String = "",
    val email: String = "",
    val fullAddress: String = "",
    val pinCode: String = "421306",
    val bookingUtr: String = "",
    val selectedPlanName: String = "",
    val duration: String = "30 Days",
    val amount: Double = 300.0,
    val upiId: String = "7208749934@upi",
    val bookingType: String = "New Connection",
    val status: String = ConnectionStatus.PENDING.name,
    val customerUid: String = "",
    val gpsLocation: String = "",
    val mapsUrl: String = "",
    val latitude: Double? = null,
    val longitude: Double? = null,
    val kycDocs: KycDocuments = KycDocuments(),
    val createdAtMillis: Long = System.currentTimeMillis(),
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
) {
    val parsedStatus: ConnectionStatus get() = ConnectionStatus.fromRaw(status)
}

@Keep
@IgnoreExtraProperties
data class BroadbandPlan(
    @DocumentId val id: String = "",
    val name: String = "",
    val speedMbps: Long = 50L,
    val monthlyPrice: Double = 500.0,
    val billingCycle: String = "Monthly",
    val description: String = "",
    val popular: Boolean = false,
    @ServerTimestamp val createdAt: Timestamp? = null
)

@Keep
@IgnoreExtraProperties
data class UtrPaymentSubmission(
    @DocumentId val id: String = "",
    val customerUid: String = "",
    val customerName: String = "",
    val mobileNumber: String = "",
    val customerEmail: String = "",
    val planName: String = "",
    val amount: Double = 500.0,
    val utrNumber: String = "",
    val upiIdUsed: String = "7208749934@upi",
    val status: String = PaymentStatus.PENDING.name,
    val createdAtMillis: Long = System.currentTimeMillis(),
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
) {
    val parsedStatus: PaymentStatus get() = PaymentStatus.fromRaw(status)
}

@Keep
@IgnoreExtraProperties
data class SupportTicket(
    @DocumentId val id: String = "",
    val customerUid: String = "",
    val customerName: String = "",
    val mobileNumber: String = "",
    val issueType: String = "No Internet",
    val description: String = "",
    val status: String = TicketStatus.OPEN.name,
    val createdAtMillis: Long = System.currentTimeMillis(),
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
) {
    val parsedStatus: TicketStatus get() = TicketStatus.fromRaw(status)
}

@Keep
@IgnoreExtraProperties
data class BillingInvoice(
    @DocumentId val id: String = "",
    val customerUid: String = "",
    val invoiceNumber: String = "",
    val planName: String = "",
    val amount: Double = 650.0,
    val taxAmount: Double = 117.0,
    val totalAmount: Double = 767.0,
    val billingPeriod: String = "Dec 2026",
    val status: String = "PAID",
    @ServerTimestamp val createdAt: Timestamp? = null
)

data class CustomerBillRecord(
    val invoiceNumber: String,
    val planName: String,
    val amount: Double,
    val billingDate: String,
    val status: String,
    val utrNumber: String = ""
)

data class CustomerAccountRecord(
    val id: String,
    val customerId: String,
    val fullName: String,
    val mobileNumber: String,
    val email: String,
    val address: String,
    val activePlan: String,
    val speedMbps: Int,
    val expiryDate: String,
    val status: String,
    val bills: List<CustomerBillRecord> = emptyList(),
    val area: String = "",
    val pinCode: String = OneClickCatalog.DEFAULT_PIN_CODE,
    val updatedAtMillis: Long = 0L
)

data class AndroidUpdateConfig(
    val latestVersion: Int = 0,
    val versionLabel: String = "",
    val apkUrl: String = "https://oneclickinternetbroadbandservices.com",
    val releaseNotes: String = "",
    val errorMessage: String? = null,
    val checkedOnce: Boolean = false
) {
    val resolvedLabel: String
        get() = versionLabel.takeIf { it.isNotBlank() }
            ?: formatVersionLabelFromIndex(latestVersion)

    companion object {
        fun formatVersionLabelFromIndex(index: Int): String {
            if (index <= 0) return ""
            if (index <= 100) return "v$index"
            val minor = index - 100
            val major = (minor - 1) / 100 + 1
            val patch = (minor - 1) % 100 + 1
            return "v$major.${patch.toString().padStart(2, '0')}"
        }

        fun parseBuildIndexFromLabel(label: String): Int {
            val clean = label.trim().removePrefix("v").removePrefix("V")
            if (clean.isBlank()) return 0
            val parts = clean.split(".")
            if (parts.size == 2) {
                val major = parts[0].filter(Char::isDigit).toIntOrNull() ?: return 0
                val patch = parts[1].filter(Char::isDigit).toIntOrNull() ?: return 0
                if (major >= 1 && patch in 1..100) {
                    return 100 + (major - 1) * 100 + patch
                }
            }
            return parts.lastOrNull()?.filter(Char::isDigit)?.toIntOrNull() ?: 0
        }
    }
}

data class TopBannerSettings(
    val isEnabled: Boolean = true,
    val updatedAtMillis: Long = 0L,
    val updatedBy: String = "NOC Admin"
)

data class AppUpdateInfo(
    val latestVersion: String,
    val currentVersion: String,
    val releaseNotes: String,
    val downloadUrl: String,
    val latestVersionNumber: Int = AndroidUpdateConfig.parseBuildIndexFromLabel(latestVersion),
    val currentVersionNumber: Int = AndroidUpdateConfig.parseBuildIndexFromLabel(currentVersion)
)

data class SiteSettings(
    val supportPhone: String = OneClickCatalog.SUPPORT_PHONE,
    val whatsappNumber: String = OneClickCatalog.SUPPORT_PHONE,
    val upiId: String = OneClickCatalog.OFFICIAL_UPI_ID,
    val bookingFee: Double = OneClickCatalog.BOOKING_FEE_AMOUNT,
    val googleReviewUrl: String = OneClickCatalog.GOOGLE_REVIEW_URL,
    val defaultPinCode: String = OneClickCatalog.DEFAULT_PIN_CODE,
    val serviceablePins: Set<String> = OneClickCatalog.serviceablePins,
    val heroSubtitle: String = "Exclusively for Kalyan East (421306). Confirm your connection with ₹300 (adjustable in plan), renew anytime, and track by mobile.",
    val promoTrialTitle: String = "1-Month Free Trial",
    val promoTrialSubtitle: String = "Available on select long-term fiber plans (12M & 24M).",
    val promoComboTitle: String = "4-in-1 Combo Pack",
    val promoComboSubtitle: String = "High-Speed Fiber + One IPTV + OTT Apps + Free Wi-Fi Router",
    val latestAppVersion: String = "",
    val latestApkUrl: String = ""
)
