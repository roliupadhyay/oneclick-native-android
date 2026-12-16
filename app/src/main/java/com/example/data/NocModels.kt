package com.example.data

import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

data class NocPaymentRecord(
    val id: String = "",
    val customerId: String = "",
    val customerName: String = "",
    val mobile: String = "",
    val planName: String = "",
    val amount: Double = 0.0,
    val method: String = "UPI", // UPI, Cash, Paytm
    val utr: String = "",
    val status: String = "Pending", // Pending, Verified, Rejected
    val source: String = "Android NOC",
    val linkedBookingId: String = "",
    val notes: String = "",
    val createdAtMillis: Long = System.currentTimeMillis()
) {
    val isVerified: Boolean
        get() = status.equals("Verified", ignoreCase = true) ||
            status.equals("Paid", ignoreCase = true) ||
            status.equals("Approved", ignoreCase = true) ||
            status.equals("Success", ignoreCase = true) ||
            status.equals("Completed", ignoreCase = true)

    val isRejected: Boolean
        get() = status.equals("Rejected", ignoreCase = true) ||
            status.equals("Failed", ignoreCase = true) ||
            status.equals("Cancelled", ignoreCase = true)

    val isPending: Boolean
        get() = !isVerified && !isRejected
}

data class NocTechJob(
    val id: String = "",
    val customerName: String = "",
    val mobile: String = "",
    val address: String = "",
    val jobType: String = "New Fiber Installation",
    val technicianName: String = "Unassigned",
    val status: String = "Assigned",
    val notes: String = "",
    val linkedRefId: String = "",
    val createdAtMillis: Long = System.currentTimeMillis()
)

data class NocVisitorLog(
    val id: String = "",
    val page: String = "/",
    val source: String = "Website",
    val device: String = "Mobile",
    val location: String = "Kalyan East",
    val createdAtMillis: Long = System.currentTimeMillis()
)

data class NocActivityLog(
    val id: String = "",
    val action: String = "",
    val actor: String = "NOC Operator",
    val details: String = "",
    val category: String = "System",
    val createdAtMillis: Long = System.currentTimeMillis()
)

data class NocPaytmConfig(
    val merchantId: String = "",
    val merchantKeyHint: String = "",
    val upiId: String = OneClickCatalog.OFFICIAL_UPI_ID,
    val merchantName: String = "OneClick Internet Broadband",
    val environment: String = "Production",
    val callbackUrl: String = "https://oneclickinternetbroadbandservices.com/api/paytm-callback",
    val isEnabled: Boolean = true
)

data class NocOperatorAccount(
    val id: String = "",
    val username: String = "",
    val password: String = "",
    val fullName: String = "",
    val role: String = "NOC Engineer",
    val mobile: String = "",
    val isActive: Boolean = true,
    val createdAtMillis: Long = System.currentTimeMillis()
)

data class NocOwnerVerificationConfig(
    val ownerName: String = "OneClick ISP Owner",
    val ownerEmail: String = "",
    val ownerMobile: String = OneClickCatalog.SUPPORT_PHONE,
    val requireOtpForPlanChanges: Boolean = true,
    val requireOtpForRefunds: Boolean = true,
    val dailyDigestEnabled: Boolean = true,
    val lastVerifiedAt: String = ""
)

object NocDateUtils {
    const val EXPIRING_SOON_DAYS = 7

    private val parseFormats = listOf(
        "yyyy-MM-dd",
        "dd-MM-yyyy",
        "dd/MM/yyyy",
        "dd.MM.yyyy",
        "dd-MMM-yyyy",
        "dd MMM yyyy",
        "dd MMM, yyyy",
        "MMM dd, yyyy",
        "yyyy/MM/dd",
        "MM/dd/yyyy"
    )

    fun daysUntilExpiry(expiryDate: String): Int? {
        val clean = expiryDate.trim()
        if (clean.isBlank()) return null

        // 1. Check epoch milliseconds or seconds string
        clean.toLongOrNull()?.let { num ->
            if (num > 1_000_000_000L) {
                val ms = if (num < 10_000_000_000L) num * 1000L else num
                return diffDaysFromToday(Date(ms))
            }
        }

        // 2. Extract leading ISO date yyyy-MM-dd if full ISO timestamp (e.g. 2026-12-23T00:00:00.000Z)
        val isoDatePrefix = Regex("^(\\d{4}-\\d{1,2}-\\d{1,2})").find(clean)?.groupValues?.getOrNull(1)
        val candidates = listOfNotNull(isoDatePrefix, clean).distinct()

        for (candidate in candidates) {
            for (pattern in parseFormats) {
                try {
                    val sdf = SimpleDateFormat(pattern, Locale.ENGLISH).apply { isLenient = false }
                    val parsed = sdf.parse(candidate) ?: continue
                    return diffDaysFromToday(parsed)
                } catch (_: Exception) {
                    // try next format
                }
            }
        }
        return null
    }

    private fun diffDaysFromToday(parsed: Date): Int {
        val today = Calendar.getInstance().apply {
            set(Calendar.HOUR_OF_DAY, 0)
            set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }
        val exp = Calendar.getInstance().apply {
            time = parsed
            set(Calendar.HOUR_OF_DAY, 0)
            set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }
        val diffMillis = exp.timeInMillis - today.timeInMillis
        return (diffMillis / (24L * 60L * 60L * 1000L)).toInt()
    }

    fun isCustomerExpired(customer: CustomerAccountRecord): Boolean {
        val st = customer.status.trim()
        if (st.equals("Expired", ignoreCase = true) ||
            st.equals("Suspended", ignoreCase = true) ||
            st.equals("Inactive", ignoreCase = true) ||
            st.equals("Disconnected", ignoreCase = true)
        ) {
            return true
        }
        val days = daysUntilExpiry(customer.expiryDate)
        return days != null && days < 0
    }

    fun isCustomerExpiringSoon(
        customer: CustomerAccountRecord,
        thresholdDays: Int = EXPIRING_SOON_DAYS
    ): Boolean {
        if (isCustomerExpired(customer)) return false
        val st = customer.status.trim()
        if (st.equals("Expiring", ignoreCase = true) || st.equals("Expiring Soon", ignoreCase = true)) {
            return true
        }
        val days = daysUntilExpiry(customer.expiryDate) ?: return false
        return days in 0..thresholdDays
    }

    fun formatTimestamp(millis: Long): String {
        return SimpleDateFormat("dd MMM yyyy, hh:mm a", Locale.ENGLISH).format(Date(millis))
    }

    fun formatLiveClock(): String {
        return SimpleDateFormat("dd-MMM-yyyy | hh:mm a", Locale.ENGLISH).format(Date())
    }
}
