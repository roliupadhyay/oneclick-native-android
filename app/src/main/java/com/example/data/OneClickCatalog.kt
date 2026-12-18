package com.example.data

import java.text.NumberFormat
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale
import kotlin.math.roundToInt

enum class AlertLanguage(val code: String, val shortLabel: String, val displayName: String) {
    EN("en", "EN", "English"),
    HI("hi", "हिं", "हिन्दी"),
    MR("mr", "मरा", "मराठी")
}

data class PlanTierRate(
    val shortCycleLabel: String,
    val days: Int,
    val cycleLabel: String,
    val totalPrice: Int,
    val perMonthNote: String,
    val saveTag: String? = null
)

data class FiberPlanPackage(
    val id: String,
    val speedMbps: Int,
    val title: String,
    val tagline: String,
    val accentHex: Long,
    val popular: Boolean = false,
    val rates: List<PlanTierRate>,
    val features: List<String>
)

data class PushAlert(
    val id: String,
    val title: String,
    val body: String,
    val titleHi: String = "",
    val bodyHi: String = "",
    val titleMr: String = "",
    val bodyMr: String = "",
    val category: String = "Notice",
    val timestampLabel: String = "Just now",
    val createdAtMillis: Long = System.currentTimeMillis(),
    val noticeType: String = "Service Down",
    val issueCategory: String = "Fiber Cable Cut",
    val priority: String = "Normal",
    val status: String = "active",
    val isActive: Boolean = true,
    val targetAudienceType: String = "all",
    val targetAreas: List<String> = emptyList(),
    val targetCustomerIds: List<String> = emptyList(),
    val startTimeMillis: Long = 0L,
    val estRestorationMillis: Long = 0L,
    val endTimeMillis: Long = 0L,
    val pushSent: Boolean = false
) {
    fun localizedTitle(lang: AlertLanguage): String = when (lang) {
        AlertLanguage.EN -> title
        AlertLanguage.HI -> titleHi.ifBlank { title }
        AlertLanguage.MR -> titleMr.ifBlank { titleHi.ifBlank { title } }
    }

    fun localizedBody(lang: AlertLanguage): String = when (lang) {
        AlertLanguage.EN -> body
        AlertLanguage.HI -> bodyHi.ifBlank { body }
        AlertLanguage.MR -> bodyMr.ifBlank { bodyHi.ifBlank { body } }
    }

    val isLiveForCustomers: Boolean
        get() {
            val now = System.currentTimeMillis()
            val normalizedStatus = status.trim().lowercase(Locale.ENGLISH)
            if (!isActive || normalizedStatus == "draft" || normalizedStatus == "inactive" || normalizedStatus == "paused") {
                return false
            }
            if (normalizedStatus == "scheduled" && startTimeMillis > now) {
                return false
            }
            if (endTimeMillis in 1 until now) {
                return false
            }
            return true
        }

    val isEmergency: Boolean
        get() = priority.equals("Emergency", ignoreCase = true)
}

data class ServiceAlertTypeOption(
    val key: String,
    val typeSlug: String,
    val labelEn: String,
    val labelMr: String,
    val defaultIssueCategory: String,
    val defaultPriority: String
)

object ServiceAlertTemplates {
    val notificationTypes = listOf(
        ServiceAlertTypeOption(
            key = "Service Down",
            typeSlug = "service_down",
            labelEn = "Service Down",
            labelMr = "सेवा बंद",
            defaultIssueCategory = "Area-wise Internet Outage",
            defaultPriority = "Important"
        ),
        ServiceAlertTypeOption(
            key = "Maintenance",
            typeSlug = "maintenance",
            labelEn = "Maintenance",
            labelMr = "देखभाल कार्य",
            defaultIssueCategory = "Planned Maintenance",
            defaultPriority = "Normal"
        ),
        ServiceAlertTypeOption(
            key = "Fiber Cut",
            typeSlug = "fiber_cut",
            labelEn = "Fiber Cut",
            labelMr = "फायबर कट",
            defaultIssueCategory = "Fiber Cable Cut",
            defaultPriority = "Emergency"
        ),
        ServiceAlertTypeOption(
            key = "Slow Internet",
            typeSlug = "slow_internet",
            labelEn = "Slow Internet",
            labelMr = "इंटरनेट वेग कमी",
            defaultIssueCategory = "Upstream ISP Problem",
            defaultPriority = "Important"
        ),
        ServiceAlertTypeOption(
            key = "Service Restored",
            typeSlug = "service_restored",
            labelEn = "Service Restored",
            labelMr = "सेवा पूर्ववत",
            defaultIssueCategory = "Service Restored",
            defaultPriority = "Normal"
        )
    )

    fun toTypeSlug(rawType: String): String = when (rawType.trim().lowercase(Locale.ENGLISH)) {
        "service_down", "service down" -> "service_down"
        "maintenance", "planned maintenance" -> "maintenance"
        "fiber_cut", "fiber cut", "fiber cable cut" -> "fiber_cut"
        "slow_internet", "slow internet" -> "slow_internet"
        "service_restored", "service restored" -> "service_restored"
        else -> rawType.trim().lowercase(Locale.ENGLISH).replace(" ", "_").ifBlank { "service_down" }
    }

    fun fromTypeSlug(rawType: String): String = when (rawType.trim().lowercase(Locale.ENGLISH)) {
        "service_down", "service down" -> "Service Down"
        "maintenance" -> "Maintenance"
        "fiber_cut", "fiber cut" -> "Fiber Cut"
        "slow_internet", "slow internet" -> "Slow Internet"
        "service_restored", "service restored" -> "Service Restored"
        else -> rawType
    }

    val issueCategories = listOf(
        "Fiber Cable Cut",
        "Server Maintenance",
        "OLT / Network Failure",
        "Power Failure",
        "Upstream ISP Problem",
        "Area-wise Internet Outage",
        "Emergency Maintenance",
        "Planned Maintenance",
        "Service Restored",
        "Other Technical Issues"
    )

    val priorities = listOf("Normal", "Important", "Emergency")

    val standardAreas = listOf(
        "Kalyan East (421306)",
        "Katemanivali",
        "Tisgaon",
        "Chinchpada",
        "Kolsewadi",
        "Vitthalwadi",
        "Ulhasnagar",
        "Nandivali"
    )

    data class BilingualTemplate(
        val titleEn: String,
        val bodyEn: String,
        val titleMr: String,
        val bodyMr: String
    )

    private fun translateIssueToMarathi(issueCategory: String): String = when (issueCategory) {
        "Fiber Cable Cut" -> "फायबर केबल कट"
        "Server Maintenance" -> "सर्व्हर देखभाल कार्य"
        "OLT / Network Failure" -> "OLT / नेटवर्क तांत्रिक बिघाड"
        "Power Failure" -> "वीज पुरवठा खंडित झाल्यामुळे"
        "Upstream ISP Problem" -> "अपस्ट्रीम ISP नेटवर्क समस्या"
        "Area-wise Internet Outage" -> "विभागनिहाय इंटरनेट सेवा अडथळा"
        "Emergency Maintenance" -> "तातडीचे देखभाल कार्य"
        "Planned Maintenance" -> "नियोजित देखभाल कार्य"
        "Service Restored" -> "सेवा पूर्णपणे पूर्ववत"
        else -> "तांत्रिक कारण"
    }

    private fun translateAreaToMarathi(areaEn: String): String {
        val replacements = listOf(
            "Kalyan East (421306)" to "कल्याण पूर्व (421306)",
            "Kalyan East" to "कल्याण पूर्व",
            "Katemanivali" to "काटेमानिवली",
            "Tisgaon" to "तिसगाव",
            "Chinchpada" to "चिंचपाडा",
            "Kolsewadi" to "कोळसेवाडी",
            "Vitthalwadi" to "विठ्ठलवाडी",
            "Ulhasnagar" to "उल्हासनगर",
            "Nandivali" to "नांदिवली"
        )
        var result = areaEn
        replacements.forEach { (en, mr) ->
            result = result.replace(en, mr, ignoreCase = true)
        }
        return result
    }

    fun generate(
        noticeType: String,
        issueCategory: String,
        areaLabel: String,
        estRestorationLabel: String?
    ): BilingualTemplate {
        val areaEn = areaLabel.ifBlank { "Kalyan East (421306)" }
        val areaMr = translateAreaToMarathi(areaEn)
        val issueMr = translateIssueToMarathi(issueCategory)
        val etaEn = estRestorationLabel?.takeIf { it.isNotBlank() }?.let { " Estimated restoration: $it." }
            ?: " Our NOC field engineers are resolving this on priority."
        val etaMr = estRestorationLabel?.takeIf { it.isNotBlank() }?.let { " अंदाजे सेवा पूर्ववत वेळ: $it." }
            ?: " आमचे NOC अभियंते लवकरात लवकर सेवा पूर्ववत करण्यासाठी कार्यरत आहेत."

        val effectiveType = if (issueCategory.equals("Service Restored", ignoreCase = true)) {
            "Service Restored"
        } else {
            noticeType
        }

        return when (effectiveType) {
            "Service Down" -> BilingualTemplate(
                titleEn = "Service Alert: Temporary Internet Outage in $areaEn",
                bodyEn = "Broadband services in $areaEn are temporarily down due to $issueCategory.$etaEn Helpline: 7208749934. Thank you for your patience.",
                titleMr = "सेवा सूचना: $areaMr भागात इंटरनेट सेवा तात्पुरती बंद",
                bodyMr = "$areaMr भागात $issueMr मुळे इंटरनेट सेवा तात्पुरती बंद आहे.$etaMr मदतीसाठी संपर्क: 7208749934. सहकार्याबद्दल धन्यवाद."
            )
            "Maintenance" -> BilingualTemplate(
                titleEn = "Scheduled Network Maintenance ($issueCategory) in $areaEn",
                bodyEn = "Scheduled $issueCategory is underway in $areaEn to boost network speed and stability.$etaEn Brief interruptions may occur. Support: 7208749934.",
                titleMr = "नियोजित देखभाल कार्य ($issueMr): $areaMr",
                bodyMr = "$areaMr भागात नेटवर्क अधिक मजबूत करण्यासाठी $issueMr सुरू आहे.$etaMr या वेळेत तात्पुरता व्यत्यय येऊ शकतो. कृपया सहकार्य करावे."
            )
            "Fiber Cut" -> BilingualTemplate(
                titleEn = "URGENT: $issueCategory Detected in $areaEn",
                bodyEn = "Emergency Fiber Splicing is underway in $areaEn due to $issueCategory.$etaEn Helpline: 7208749934.",
                titleMr = "तातडीची सूचना: $areaMr भागात $issueMr",
                bodyMr = "$areaMr भागात $issueMr झाल्यामुळे सेवा खंडित झाली असून तातडीचे फायबर जोडकाम सुरू आहे.$etaMr संपर्क: 7208749934."
            )
            "Slow Internet" -> BilingualTemplate(
                titleEn = "Speed Advisory: Slow Internet ($issueCategory) in $areaEn",
                bodyEn = "Some subscribers in $areaEn may experience slower speeds or latency due to $issueCategory.$etaEn Traffic optimization is in progress.",
                titleMr = "इंटरनेट वेग सूचना: $areaMr भागात इंटरनेट वेग कमी",
                bodyMr = "$areaMr भागातील काही ग्राहकांना $issueMr मुळे इंटरनेट वेग कमी जाणवू शकतो.$etaMr लवकरच वेग पूर्ववत होईल."
            )
            "Service Restored" -> BilingualTemplate(
                titleEn = "Service Restored: 100% Fiber Back Online in $areaEn",
                bodyEn = "All fiber broadband services in $areaEn affected by $issueCategory have been fully restored. Please restart your Wi-Fi router if needed. Support: 7208749934.",
                titleMr = "सेवा पूर्ववत: $areaMr भागात इंटरनेट सेवा सुरळीत सुरू झाली आहे",
                bodyMr = "$areaMr भागातील फायबर इंटरनेट सेवा आता पूर्णपणे पूर्ववत झाली आहे. अडचण असल्यास कृपया वाय-फाय राउटर रीस्टार्ट करा. मदत: 7208749934."
            )
            else -> BilingualTemplate(
                titleEn = "OneClick Fiber Notice ($areaEn) — $issueCategory",
                bodyEn = "Important update regarding $issueCategory for $areaEn.$etaEn Helpline: 7208749934.",
                titleMr = "वनक्लिक फायबर सूचना ($areaMr) — $issueMr",
                bodyMr = "$areaMr भागासाठी $issueMr बाबत महत्त्वाची सूचना.$etaMr मदत: 7208749934."
            )
        }
    }
}

object OneClickCatalog {
    const val SUPPORT_PHONE = "7208749934"
    const val OFFICIAL_UPI_ID = "7208749934@upi"
    const val GOOGLE_REVIEW_URL = "https://share.google/aIKSZfDkHM8kPh8c7"
    const val WEBSITE_BASE_URL = "https://oneclickinternetbroadbandservices.com"
    const val FCM_TOPIC_ALL_CUSTOMERS = "all_customers"
    const val DEFAULT_PIN_CODE = "421306"
    const val BOOKING_FEE_AMOUNT = 300.0

    val serviceablePins = setOf(DEFAULT_PIN_CODE)

    fun isServiceablePin(pin: String): Boolean =
        pin.filter(Char::isDigit) == DEFAULT_PIN_CODE

    fun extractSixDigitPin(text: String): String? =
        Regex("""\b\d{6}\b""").find(text)?.value

    val durationTabLabels = listOf(
        "1 Month\n(30 Days)",
        "6 Months\n(180 Days)",
        "12 Months\n(365 Days)",
        "24 Months\n(730 Days)"
    )

    val standardFeatures = listOf(
        "Unlimited Data",
        "100% Fiber Connection",
        "24x7 Local Support",
        "All-Inclusive Price (No Hidden Charges)"
    )

    val fiberPackages: List<FiberPlanPackage> = listOf(
        FiberPlanPackage(
            id = "fiber_50",
            speedMbps = 50,
            title = "50 Mbps Fiber",
            tagline = "Best for Home Starter",
            accentHex = 0xFF0D9488, // Teal
            popular = false,
            rates = listOf(
                PlanTierRate("1M", 30, "1 Month (30 Days)", 500, "Net Price ₹500/mo", null),
                PlanTierRate("6M", 180, "6 Months (180 Days)", 2200, "₹367/mo", "Save 27%"),
                PlanTierRate("12M", 365, "12 Months (365 Days)", 4100, "₹342/mo", "Save 32%"),
                PlanTierRate("24M", 730, "24 Months (730 Days)", 7600, "₹317/mo", "Save 37%")
            ),
            features = standardFeatures
        ),
        FiberPlanPackage(
            id = "fiber_100",
            speedMbps = 100,
            title = "100 Mbps Fiber",
            tagline = "Best for Basic Use",
            accentHex = 0xFF2563EB, // Blue
            popular = false,
            rates = listOf(
                PlanTierRate("1M", 30, "1 Month (30 Days)", 650, "Net Price ₹650/mo", null),
                PlanTierRate("6M", 180, "6 Months (180 Days)", 2400, "₹400/mo", "Save 38%"),
                PlanTierRate("12M", 365, "12 Months (365 Days)", 4500, "₹375/mo", "Save 42%"),
                PlanTierRate("24M", 730, "24 Months (730 Days)", 8400, "₹350/mo", "Save 46%")
            ),
            features = standardFeatures
        ),
        FiberPlanPackage(
            id = "fiber_200",
            speedMbps = 200,
            title = "200 Mbps Fiber",
            tagline = "Best for HD Streaming",
            accentHex = 0xFF16A34A, // Green
            popular = true,
            rates = listOf(
                PlanTierRate("1M", 30, "1 Month (30 Days)", 800, "Net Price ₹800/mo", null),
                PlanTierRate("6M", 180, "6 Months (180 Days)", 3000, "₹500/mo", "Save 38%"),
                PlanTierRate("12M", 365, "12 Months (365 Days)", 5700, "₹475/mo", "Save 41%"),
                PlanTierRate("24M", 730, "24 Months (730 Days)", 9600, "₹400/mo", "Save 50%")
            ),
            features = standardFeatures
        ),
        FiberPlanPackage(
            id = "fiber_300",
            speedMbps = 300,
            title = "300 Mbps Fiber",
            tagline = "Best for Power Users",
            accentHex = 0xFFFF5A00, // Orange
            popular = false,
            rates = listOf(
                PlanTierRate("1M", 30, "1 Month (30 Days)", 1000, "Net Price ₹1,000/mo", null),
                PlanTierRate("6M", 180, "6 Months (180 Days)", 4800, "₹800/mo", "Save 20%"),
                PlanTierRate("12M", 365, "12 Months (365 Days)", 7200, "₹600/mo", "Save 40%"),
                PlanTierRate("24M", 730, "24 Months (730 Days)", 12000, "₹500/mo", "Save 50%")
            ),
            features = standardFeatures
        ),
        FiberPlanPackage(
            id = "fiber_500",
            speedMbps = 500,
            title = "500 Mbps Fiber",
            tagline = "Best for Office / Heavy Use",
            accentHex = 0xFF7C3AED, // Purple
            popular = false,
            rates = listOf(
                PlanTierRate("1M", 30, "1 Month (30 Days)", 1500, "Net Price ₹1,500/mo", null),
                PlanTierRate("6M", 180, "6 Months (180 Days)", 6000, "₹1,000/mo", "Save 33%"),
                PlanTierRate("12M", 365, "12 Months (365 Days)", 9600, "₹800/mo", "Save 47%"),
                PlanTierRate("24M", 730, "24 Months (730 Days)", 14400, "₹600/mo", "Save 60%")
            ),
            features = standardFeatures
        )
    )

    val iptvPlans: List<BroadbandPlan> = listOf(
        BroadbandPlan(
            id = "iptv_sd_1m",
            name = "One IPTV - SD Baseplan (30 Days)",
            speedMbps = 50L,
            monthlyPrice = 250.0,
            billingCycle = "1 Month (30 Days)",
            description = "Live TV SD channels for Google Android TV & Fire Stick.",
            popular = false
        ),
        BroadbandPlan(
            id = "iptv_gold_1m",
            name = "One IPTV - HD Gold (30 Days)",
            speedMbps = 100L,
            monthlyPrice = 300.0,
            billingCycle = "1 Month (30 Days)",
            description = "HD Sports, Movies, News, Kids & Entertainment Live TV.",
            popular = false
        ),
        BroadbandPlan(
            id = "iptv_plat_1m",
            name = "One IPTV - HD Platinum (30 Days)",
            speedMbps = 100L,
            monthlyPrice = 400.0,
            billingCycle = "1 Month (30 Days)",
            description = "Full HD Platinum Live TV + Premium Sports & OTT channels.",
            popular = true
        ),
        BroadbandPlan(
            id = "iptv_gold_3m",
            name = "One IPTV - HD Gold (90 Days)",
            speedMbps = 100L,
            monthlyPrice = 850.0,
            billingCycle = "3 Months (90 Days)",
            description = "3 Months HD Gold pack for Android TV & Fire Stick.",
            popular = false
        ),
        BroadbandPlan(
            id = "iptv_plat_3m",
            name = "One IPTV - HD Platinum (90 Days)",
            speedMbps = 100L,
            monthlyPrice = 950.0,
            billingCycle = "3 Months (90 Days)",
            description = "3 Months Full HD Platinum Live TV + Sports & OTT bundle.",
            popular = false
        )
    )

    private val iptvBookingOptions: List<String> = listOf(
        "One IPTV - SD Baseplan (30 Days) — ₹250",
        "One IPTV - HD Gold (30 Days) — ₹300",
        "One IPTV - HD Platinum (30 Days) — ₹400",
        "One IPTV - HD Gold (90 Days) — ₹850",
        "One IPTV - HD Platinum (90 Days) — ₹950"
    )

    fun formatInr(amount: Int): String {
        val fmt = NumberFormat.getNumberInstance(Locale("en", "IN"))
        return "₹${fmt.format(amount)}"
    }

    fun formatPlanChoiceLabel(pkg: FiberPlanPackage, rate: PlanTierRate): String {
        val save = rate.saveTag?.let { " • $it" }.orEmpty()
        return "${pkg.speedMbps} Mbps • ${rate.cycleLabel} — ${formatInr(rate.totalPrice)} (${rate.perMonthNote}$save)"
    }

    fun buildTierRates(m1: Int, m6: Int, m12: Int, m24: Int): List<PlanTierRate> {
        fun calcRate(shortLabel: String, days: Int, cycleLabel: String, total: Int, months: Int): PlanTierRate {
            val perMo = (total.toDouble() / months).roundToInt()
            val fullCost = m1 * months
            val savePct = if (months > 1 && fullCost > 0 && total < fullCost) {
                (((fullCost - total).toDouble() / fullCost.toDouble()) * 100.0).roundToInt()
            } else {
                0
            }
            val perMonthNote = if (months == 1) "Net Price ${formatInr(total)}/mo" else "${formatInr(perMo)}/mo"
            val saveTag = if (savePct > 0) "Save $savePct%" else null
            return PlanTierRate(shortLabel, days, cycleLabel, total, perMonthNote, saveTag)
        }

        return listOf(
            calcRate("1M", 30, "1 Month (30 Days)", m1, 1),
            calcRate("6M", 180, "6 Months (180 Days)", m6, 6),
            calcRate("12M", 365, "12 Months (365 Days)", m12, 12),
            calcRate("24M", 730, "24 Months (730 Days)", m24, 24)
        )
    }

    fun findRate(speedMbps: Int, days: Int): Pair<FiberPlanPackage, PlanTierRate> =
        findRateIn(fiberPackages, speedMbps, days)

    fun findRateIn(
        packages: List<FiberPlanPackage>,
        speedMbps: Int,
        days: Int
    ): Pair<FiberPlanPackage, PlanTierRate> {
        val list = packages.ifEmpty { fiberPackages }
        val pkg = list.firstOrNull { it.speedMbps == speedMbps } ?: list.getOrElse(1) { list.first() }
        val rate = pkg.rates.firstOrNull { it.days == days } ?: pkg.rates.first()
        return pkg to rate
    }

    fun buildBookingDropdownOptions(packages: List<FiberPlanPackage>): List<String> {
        val list = packages.ifEmpty { fiberPackages }
        return list.flatMap { pkg ->
            pkg.rates.map { rate -> formatPlanChoiceLabel(pkg, rate) }
        } + iptvBookingOptions
    }

    fun toBroadbandPlans(packages: List<FiberPlanPackage>): List<BroadbandPlan> {
        val list = packages.ifEmpty { fiberPackages }
        return list.map { pkg ->
            val m1 = pkg.rates.first()
            BroadbandPlan(
                id = pkg.id,
                name = pkg.title,
                speedMbps = pkg.speedMbps.toLong(),
                monthlyPrice = m1.totalPrice.toDouble(),
                billingCycle = "Monthly",
                description = pkg.rates.joinToString(" | ") { "${it.shortCycleLabel} (${it.days}d): ${formatInr(it.totalPrice)}" },
                popular = pkg.popular
            )
        } + iptvPlans
    }

    fun calculateExpiryDate(days: Int): String {
        val cal = Calendar.getInstance()
        cal.add(Calendar.DAY_OF_YEAR, days)
        return SimpleDateFormat("dd MMM yyyy", Locale.ENGLISH).format(cal.time)
    }

    val bookingPlanOptions: List<String> = buildBookingDropdownOptions(fiberPackages)

    val allBroadbandPlans: List<BroadbandPlan> = toBroadbandPlans(fiberPackages)

    val defaultAlerts: List<PushAlert> = listOf(
        PushAlert(
            id = "alert_trial",
            title = "1-Month Free Trial Offer",
            body = "Choose any 12-month (365 Days) or 24-month (730 Days) fiber pack and enjoy 1 extra month free + Dual-Band Router!",
            titleHi = "1 महीना फ्री ट्रायल ऑफर",
            bodyHi = "12 महीने (365 दिन) या 24 महीने (730 दिन) का फाइबर प्लान चुनें और पाएं 1 महीना एक्स्ट्रा फ्री + ड्यूल-बैंड राउटर!",
            titleMr = "१ महिना मोफत ट्रायल ऑफर",
            bodyMr = "१२ महिने (३६५ दिवस) किंवा २४ महिने (७३० दिवस) फायबर पॅक घ्या आणि १ महिना अतिरिक्त मोफत + ड्युअल-बँड राउटर मिळवा!",
            category = "Offer",
            timestampLabel = "Active Now"
        ),
        PushAlert(
            id = "alert_kalyan",
            title = "Kalyan East (421306) Fiber Ready",
            body = "Same-day FTTH fiber installation available in Kalyan East. Book now @ ₹300 (adjustable in plan).",
            titleHi = "कल्याण पूर्व (421306) में फाइबर तैयार",
            bodyHi = "कल्याण पूर्व में उसी दिन FTTH फाइबर इंस्टॉलेशन उपलब्ध है। अभी ₹300 में बुक करें (प्लान में एडजस्ट होगा)।",
            titleMr = "कल्याण पूर्व (421306) मध्ये फायबर सज्ज",
            bodyMr = "कल्याण पूर्व मध्ये त्याच दिवशी FTTH फायबर इन्स्टॉलेशन उपलब्ध. आत्ताच ₹३०० मध्ये बुक करा.",
            category = "Service",
            timestampLabel = "Today"
        ),
        PushAlert(
            id = "alert_maint",
            title = "Scheduled Network Optimization",
            body = "Routine OLT maintenance in Sector 4 on Tuesday 2:00 AM - 3:30 AM. Zero downtime expected.",
            titleHi = "निर्धारित नेटवर्क मेंटेनेंस",
            bodyHi = "मंगलवार सुबह 2:00 से 3:30 बजे तक सेक्टर 4 में रूटीन OLT मेंटेनेंस होगा।",
            titleMr = "नियोजित नेटवर्क देखभाल",
            bodyMr = "मंगळवारी पहाटे २:०० ते ३:३० दरम्यान सेक्टर ४ मध्ये नियमित OLT देखभाल असेल.",
            category = "Maintenance",
            timestampLabel = "Notice"
        )
    )
}
