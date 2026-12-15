package com.example.data

import androidx.annotation.Keep
import com.google.firebase.Timestamp
import com.google.firebase.firestore.DocumentId
import com.google.firebase.firestore.IgnoreExtraProperties
import com.google.firebase.firestore.ServerTimestamp
import java.text.NumberFormat
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import kotlin.math.roundToLong

enum class PortalRole {
    ADMIN,
    CUSTOMER
}

enum class InvoiceStatus(val label: String) {
    UNPAID("Unpaid"),
    PAYMENT_SUBMITTED("Verifying"),
    PAID("Paid"),
    OVERDUE("Overdue");

    companion object {
        fun fromRaw(raw: String?): InvoiceStatus =
            entries.firstOrNull { it.name.equals(raw, ignoreCase = true) } ?: UNPAID
    }
}

enum class SubscriberStatus(val label: String) {
    ACTIVE("Active"),
    SUSPENDED("Suspended");

    companion object {
        fun fromRaw(raw: String?): SubscriberStatus =
            entries.firstOrNull { it.name.equals(raw, ignoreCase = true) } ?: ACTIVE
    }
}

sealed interface UiState<out T> {
    data object Loading : UiState<Nothing>
    data class Success<T>(val data: T) : UiState<T>
    data class Error(val message: String) : UiState<Nothing>
}

@Keep
@IgnoreExtraProperties
data class UserProfile(
    @DocumentId val id: String = "",
    val userId: String = "",
    val displayName: String = "",
    val email: String = "",
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
)

@Keep
@IgnoreExtraProperties
data class AdminEntry(
    @DocumentId val id: String = "",
    val email: String = "",
    val name: String = "",
    val addedBy: String = "",
    @ServerTimestamp val createdAt: Timestamp? = null
)

@Keep
@IgnoreExtraProperties
data class IspSettings(
    @DocumentId val id: String = "default",
    val companyName: String = "NetBill Fiber Networks",
    val tagline: String = "High-Speed Fiber Broadband",
    val billingEmail: String = "billing@netbill.in",
    val supportPhone: String = "+91 1800-200-4040",
    val address: String = "Fiber Plaza, Tech Park",
    val taxId: String = "GSTIN-27AABCN1234F1Z5",
    val currencySymbol: String = "₹",
    val defaultTaxRate: Double = 18.0,
    val paymentInstructions: String = "UPI: netbill@upi | Mention Invoice # in remarks",
    val updatedBy: String = "",
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
)

@Keep
@IgnoreExtraProperties
data class InternetPlan(
    @DocumentId val id: String = "",
    val name: String = "",
    val speedMbps: Long = 100L,
    val uploadMbps: Long = 100L,
    val dataCapLabel: String = "Unlimited",
    val monthlyPrice: Double = 799.0,
    val description: String = "",
    val published: Boolean = true,
    val createdBy: String = "",
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
)

@Keep
@IgnoreExtraProperties
data class Subscriber(
    @DocumentId val id: String = "",
    val accountNumber: String = "",
    val fullName: String = "",
    val email: String = "",
    val phone: String = "",
    val connectionAddress: String = "",
    val planName: String = "",
    val speedMbps: Long = 100L,
    val dataCapLabel: String = "Unlimited",
    val monthlyRate: Double = 799.0,
    val status: String = SubscriberStatus.ACTIVE.name,
    val createdBy: String = "",
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
) {
    val parsedStatus: SubscriberStatus get() = SubscriberStatus.fromRaw(status)
}

@Keep
@IgnoreExtraProperties
data class Invoice(
    @DocumentId val id: String = "",
    val invoiceNumber: String = "",
    val subscriberId: String = "",
    val accountNumber: String = "",
    val customerName: String = "",
    val customerEmail: String = "",
    val customerPhone: String = "",
    val connectionAddress: String = "",
    val planName: String = "",
    val speedMbps: Long = 100L,
    val billingPeriodStart: String = "",
    val billingPeriodEnd: String = "",
    val dueDate: String = "",
    val basePlanAmount: Double = 0.0,
    val routerRentalAmount: Double = 0.0,
    val addonAmount: Double = 0.0,
    val addonLabel: String = "",
    val discountAmount: Double = 0.0,
    val taxRatePercent: Double = 18.0,
    val taxAmount: Double = 0.0,
    val totalAmount: Double = 0.0,
    val currencySymbol: String = "₹",
    val status: String = InvoiceStatus.UNPAID.name,
    val paymentMethod: String = "",
    val paymentReference: String = "",
    val notes: String = "",
    @ServerTimestamp val paidAt: Timestamp? = null,
    val createdBy: String = "",
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
) {
    val parsedStatus: InvoiceStatus get() = InvoiceStatus.fromRaw(status)
    val subtotalBeforeDiscount: Double get() = basePlanAmount + routerRentalAmount + addonAmount
    val taxableAmount: Double get() = (subtotalBeforeDiscount - discountAmount).coerceAtLeast(0.0)
}

data class InvoiceCalculation(
    val subtotal: Double,
    val taxableAmount: Double,
    val taxAmount: Double,
    val totalAmount: Double
)

object InvoiceCalculator {
    fun compute(
        basePlan: Double,
        routerRental: Double,
        addon: Double,
        discount: Double,
        taxRatePercent: Double
    ): InvoiceCalculation {
        val subtotal = (basePlan.coerceAtLeast(0.0) +
            routerRental.coerceAtLeast(0.0) +
            addon.coerceAtLeast(0.0))
        val taxable = (subtotal - discount.coerceAtLeast(0.0)).coerceAtLeast(0.0)
        val clampedTax = taxRatePercent.coerceIn(0.0, 50.0)
        val tax = round2(taxable * clampedTax / 100.0)
        val total = round2(taxable + tax)
        return InvoiceCalculation(
            subtotal = round2(subtotal),
            taxableAmount = round2(taxable),
            taxAmount = tax,
            totalAmount = total
        )
    }

    fun round2(value: Double): Double = (value * 100.0).roundToLong() / 100.0
}

object BillingFormatters {
    private val numberFormat: NumberFormat
        get() = NumberFormat.getNumberInstance(Locale.US).apply {
            minimumFractionDigits = 2
            maximumFractionDigits = 2
        }

    fun formatMoney(amount: Double, symbol: String = "₹"): String {
        val cleanSymbol = symbol.ifBlank { "₹" }
        return "$cleanSymbol${numberFormat.format(amount)}"
    }

    fun formatTimestamp(timestamp: Timestamp?): String {
        val date = timestamp?.toDate() ?: return "Pending"
        return SimpleDateFormat("dd MMM yyyy, hh:mm a", Locale.US).format(date)
    }

    fun todayIso(): String =
        SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())

    fun defaultBillingDates(): Triple<String, String, String> {
        val fmt = SimpleDateFormat("yyyy-MM-dd", Locale.US)
        val cal = Calendar.getInstance()
        cal.set(Calendar.DAY_OF_MONTH, 1)
        val start = fmt.format(cal.time)
        cal.set(Calendar.DAY_OF_MONTH, cal.getActualMaximum(Calendar.DAY_OF_MONTH))
        val end = fmt.format(cal.time)
        cal.add(Calendar.DAY_OF_MONTH, 7)
        val due = fmt.format(cal.time)
        return Triple(start, end, due)
    }

    fun generateInvoiceNumber(existingCount: Int): String {
        val year = Calendar.getInstance().get(Calendar.YEAR)
        val seq = 1001 + existingCount
        return "INV-$year-$seq"
    }

    fun generateAccountNumber(existingCount: Int): String {
        val seq = 1001 + existingCount
        return "NET-$seq"
    }
}
