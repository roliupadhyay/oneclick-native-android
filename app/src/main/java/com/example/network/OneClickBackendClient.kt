package com.example.network

import android.util.Log
import com.example.data.AppUpdateInfo
import com.example.data.OneClickCatalog
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.TimeUnit

class OneClickBackendClient {

    private val client: OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(20, TimeUnit.SECONDS)
        .writeTimeout(20, TimeUnit.SECONDS)
        .build()

    private val jsonMediaType = "application/json; charset=utf-8".toMediaType()

    suspend fun sendEmailOtp(
        email: String,
        customerId: String,
        mobile: String
    ): Result<String> = withContext(Dispatchers.IO) {
        try {
            val payload = JSONObject().apply {
                put("email", email.trim())
                put("customerId", customerId.trim())
                put("user_id", customerId.trim())
                put("mobile", mobile.trim())
                put("mobileNumber", mobile.trim())
                put("action", "send")
            }
            val request = Request.Builder()
                .url("${OneClickCatalog.WEBSITE_BASE_URL}/api/send-email-otp")
                .post(payload.toString().toRequestBody(jsonMediaType))
                .header("Accept", "application/json")
                .build()

            client.newCall(request).execute().use { response ->
                val rawBody = response.body?.string().orEmpty()
                if (response.isSuccessful) {
                    val msg = parseJsonMessage(rawBody) ?: "6-digit OTP sent to ${maskEmail(email)}"
                    Result.success(msg)
                } else {
                    val err = parseJsonError(rawBody) ?: "Server returned HTTP ${response.code}"
                    Result.failure(IllegalStateException(err))
                }
            }
        } catch (e: Exception) {
            Log.w(TAG, "sendEmailOtp failed", e)
            Result.failure(e)
        }
    }

    suspend fun verifyEmailOtp(
        email: String,
        otp: String,
        customerId: String,
        mobile: String
    ): Result<Boolean> = withContext(Dispatchers.IO) {
        try {
            val payload = JSONObject().apply {
                put("email", email.trim())
                put("otp", otp.trim())
                put("code", otp.trim())
                put("customerId", customerId.trim())
                put("user_id", customerId.trim())
                put("mobile", mobile.trim())
                put("action", "verify")
            }

            // Try dedicated verify route first, fallback to /api/send-email-otp with action="verify"
            val endpoints = listOf(
                "${OneClickCatalog.WEBSITE_BASE_URL}/api/verify-email-otp",
                "${OneClickCatalog.WEBSITE_BASE_URL}/api/send-email-otp"
            )

            var lastError = "Invalid or expired OTP. Please check your email and try again."
            for (url in endpoints) {
                val request = Request.Builder()
                    .url(url)
                    .post(payload.toString().toRequestBody(jsonMediaType))
                    .header("Accept", "application/json")
                    .build()

                client.newCall(request).execute().use { response ->
                    val rawBody = response.body?.string().orEmpty()
                    if (response.isSuccessful) {
                        val verified = parseVerifiedFlag(rawBody)
                        if (verified) return@withContext Result.success(true)
                        lastError = parseJsonError(rawBody) ?: lastError
                    } else if (response.code != 404 && response.code != 405) {
                        lastError = parseJsonError(rawBody) ?: "OTP verification failed (HTTP ${response.code})"
                        return@withContext Result.failure(IllegalStateException(lastError))
                    }
                }
            }

            Result.failure(IllegalStateException(lastError))
        } catch (e: Exception) {
            Log.w(TAG, "verifyEmailOtp failed", e)
            Result.failure(e)
        }
    }

    suspend fun sendMobileOtp(
        mobile: String,
        customerId: String,
        customerName: String = ""
    ): Result<String> = withContext(Dispatchers.IO) {
        try {
            val tenDigits = mobile.filter(Char::isDigit).takeLast(10)
            val payload = JSONObject().apply {
                put("mobile", tenDigits)
                put("phone", tenDigits)
                put("mobileNumber", tenDigits)
                put("customerId", customerId.trim())
                put("user_id", customerId.trim())
                if (customerName.isNotBlank()) put("customerName", customerName.trim())
                put("action", "send")
            }
            val endpoints = listOf(
                "${OneClickCatalog.WEBSITE_BASE_URL}/api/send-whatsapp-otp",
                "${OneClickCatalog.WEBSITE_BASE_URL}/api/send-mobile-otp"
            )
            var lastError = "Unable to dispatch Mobile/WhatsApp OTP"
            for (url in endpoints) {
                val request = Request.Builder()
                    .url(url)
                    .post(payload.toString().toRequestBody(jsonMediaType))
                    .header("Accept", "application/json")
                    .build()

                client.newCall(request).execute().use { response ->
                    val rawBody = response.body?.string().orEmpty()
                    if (response.isSuccessful) {
                        val msg = parseJsonMessage(rawBody) ?: "6-digit OTP sent to ${maskMobile(tenDigits)}"
                        return@withContext Result.success(msg)
                    } else if (response.code != 404 && response.code != 405) {
                        lastError = parseJsonError(rawBody) ?: "Server returned HTTP ${response.code}"
                        return@withContext Result.failure(IllegalStateException(lastError))
                    }
                }
            }
            Result.failure(IllegalStateException(lastError))
        } catch (e: Exception) {
            Log.w(TAG, "sendMobileOtp failed", e)
            Result.failure(e)
        }
    }

    suspend fun sendMsg91WhatsAppOtp(
        mobile: String,
        customerId: String,
        customerName: String = ""
    ): Result<String> = withContext(Dispatchers.IO) {
        try {
            val tenDigits = mobile.filter(Char::isDigit).takeLast(10)
            val payload = JSONObject().apply {
                put("mobile", tenDigits)
                put("phone", tenDigits)
                put("mobileNumber", tenDigits)
                put("customerId", customerId.trim())
                put("user_id", customerId.trim())
                if (customerName.isNotBlank()) put("customerName", customerName.trim())
                put("channel", "whatsapp")
                put("widgetId", "366c69424836343433313337")
                put("tokenAuth", "599225TcDcaY0haBw6b1dT603P1")
                put("action", "send")
            }
            val endpoints = listOf(
                "${OneClickCatalog.WEBSITE_BASE_URL}/api/msg91-otp",
                "${OneClickCatalog.WEBSITE_BASE_URL}/api/send-whatsapp-otp"
            )
            var lastError = "Unable to dispatch WhatsApp OTP via MSG91 widget"
            for (url in endpoints) {
                val request = Request.Builder()
                    .url(url)
                    .post(payload.toString().toRequestBody(jsonMediaType))
                    .header("Accept", "application/json")
                    .build()

                client.newCall(request).execute().use { response ->
                    val rawBody = response.body?.string().orEmpty()
                    if (response.isSuccessful) {
                        val msg = parseJsonMessage(rawBody) ?: "WhatsApp OTP sent via MSG91 to ${maskMobile(tenDigits)}"
                        return@withContext Result.success(msg)
                    } else if (response.code != 404 && response.code != 405) {
                        lastError = parseJsonError(rawBody) ?: "Server returned HTTP ${response.code}"
                        return@withContext Result.failure(IllegalStateException(lastError))
                    }
                }
            }
            Result.failure(IllegalStateException(lastError))
        } catch (e: Exception) {
            Log.w(TAG, "sendMsg91WhatsAppOtp failed", e)
            Result.failure(e)
        }
    }

    suspend fun verifyMsg91WhatsAppOtp(
        mobile: String,
        otp: String,
        customerId: String
    ): Result<Boolean> = withContext(Dispatchers.IO) {
        try {
            val tenDigits = mobile.filter(Char::isDigit).takeLast(10)
            val payload = JSONObject().apply {
                put("mobile", tenDigits)
                put("phone", tenDigits)
                put("mobileNumber", tenDigits)
                put("otp", otp.trim())
                put("code", otp.trim())
                put("customerId", customerId.trim())
                put("user_id", customerId.trim())
                put("channel", "whatsapp")
                put("widgetId", "366c69424836343433313337")
                put("tokenAuth", "599225TcDcaY0haBw6b1dT603P1")
                put("action", "verify")
            }
            val endpoints = listOf(
                "${OneClickCatalog.WEBSITE_BASE_URL}/api/msg91-otp",
                "${OneClickCatalog.WEBSITE_BASE_URL}/api/verify-whatsapp-otp"
            )
            var lastError = "Invalid or expired WhatsApp OTP."
            for (url in endpoints) {
                val request = Request.Builder()
                    .url(url)
                    .post(payload.toString().toRequestBody(jsonMediaType))
                    .header("Accept", "application/json")
                    .build()

                client.newCall(request).execute().use { response ->
                    val rawBody = response.body?.string().orEmpty()
                    if (response.isSuccessful) {
                        val verified = parseVerifiedFlag(rawBody)
                        if (verified) return@withContext Result.success(true)
                        lastError = parseJsonError(rawBody) ?: lastError
                    } else if (response.code != 404 && response.code != 405) {
                        lastError = parseJsonError(rawBody) ?: "WhatsApp OTP verification failed (HTTP ${response.code})"
                        return@withContext Result.failure(IllegalStateException(lastError))
                    }
                }
            }
            Result.failure(IllegalStateException(lastError))
        } catch (e: Exception) {
            Log.w(TAG, "verifyMsg91WhatsAppOtp failed", e)
            Result.failure(e)
        }
    }

    suspend fun verifyMobileOtp(
        mobile: String,
        otp: String,
        customerId: String
    ): Result<Boolean> = withContext(Dispatchers.IO) {
        try {
            val tenDigits = mobile.filter(Char::isDigit).takeLast(10)
            val payload = JSONObject().apply {
                put("mobile", tenDigits)
                put("phone", tenDigits)
                put("mobileNumber", tenDigits)
                put("otp", otp.trim())
                put("code", otp.trim())
                put("customerId", customerId.trim())
                put("user_id", customerId.trim())
                put("action", "verify")
            }
            val endpoints = listOf(
                "${OneClickCatalog.WEBSITE_BASE_URL}/api/verify-mobile-otp",
                "${OneClickCatalog.WEBSITE_BASE_URL}/api/send-mobile-otp"
            )
            var lastError = "Invalid or expired Mobile OTP."
            for (url in endpoints) {
                val request = Request.Builder()
                    .url(url)
                    .post(payload.toString().toRequestBody(jsonMediaType))
                    .header("Accept", "application/json")
                    .build()

                client.newCall(request).execute().use { response ->
                    val rawBody = response.body?.string().orEmpty()
                    if (response.isSuccessful) {
                        val verified = parseVerifiedFlag(rawBody)
                        if (verified) return@withContext Result.success(true)
                        lastError = parseJsonError(rawBody) ?: lastError
                    } else if (response.code != 404 && response.code != 405) {
                        lastError = parseJsonError(rawBody) ?: "Mobile OTP verification failed (HTTP ${response.code})"
                        return@withContext Result.failure(IllegalStateException(lastError))
                    }
                }
            }
            Result.failure(IllegalStateException(lastError))
        } catch (e: Exception) {
            Log.w(TAG, "verifyMobileOtp failed", e)
            Result.failure(e)
        }
    }

    suspend fun sendPushNotification(
        title: String,
        body: String,
        topic: String = OneClickCatalog.FCM_TOPIC_ALL_CUSTOMERS,
        category: String = "Notice",
        priority: String = "Normal",
        noticeType: String = "Service Down",
        issueCategory: String = "",
        titleMr: String = "",
        bodyMr: String = "",
        targetAreas: List<String> = emptyList(),
        deviceTokens: List<String> = emptyList(),
        noticeId: String = ""
    ): Result<String> = withContext(Dispatchers.IO) {
        try {
            val payload = JSONObject().apply {
                put("title", title.trim())
                put("body", body.trim())
                put("message", body.trim())
                put("topic", topic)
                put("category", category)
                put("priority", priority)
                put("androidPriority", "high")
                put("channelId", "oneclick_alerts")
                put("sound", "default")
                if (noticeId.isNotBlank()) put("noticeId", noticeId)
                put("noticeType", noticeType)
                if (issueCategory.isNotBlank()) put("issueCategory", issueCategory)
                if (titleMr.isNotBlank()) put("titleMr", titleMr.trim())
                if (bodyMr.isNotBlank()) put("bodyMr", bodyMr.trim())
                if (targetAreas.isNotEmpty()) put("targetAreas", JSONArray(targetAreas))
                if (deviceTokens.isNotEmpty()) {
                    put("device_tokens", JSONArray(deviceTokens))
                    put("tokens", JSONArray(deviceTokens))
                }
            }
            val request = Request.Builder()
                .url("${OneClickCatalog.WEBSITE_BASE_URL}/api/send-push")
                .post(payload.toString().toRequestBody(jsonMediaType))
                .header("Accept", "application/json")
                .build()

            client.newCall(request).execute().use { response ->
                val rawBody = response.body?.string().orEmpty()
                if (response.isSuccessful) {
                    Result.success(parseJsonMessage(rawBody) ?: "Push notification sent to topic '$topic'")
                } else {
                    Result.failure(IllegalStateException(parseJsonError(rawBody) ?: "Push API HTTP ${response.code}"))
                }
            }
        } catch (e: Exception) {
            Log.w(TAG, "sendPushNotification failed", e)
            Result.failure(e)
        }
    }

    suspend fun checkGitHubUpdate(
        currentVersionName: String,
        releasesApiUrl: String
    ): AppUpdateInfo? = withContext(Dispatchers.IO) {
        if (releasesApiUrl.isBlank()) return@withContext null
        try {
            val request = Request.Builder()
                .url(releasesApiUrl)
                .header("Accept", "application/vnd.github+json")
                .header("User-Agent", "OneClickInternet-Android/$currentVersionName")
                .get()
                .build()

            client.newCall(request).execute().use { response ->
                if (!response.isSuccessful) return@withContext null
                val raw = response.body?.string().orEmpty()
                if (raw.isBlank()) return@withContext null

                val json = JSONObject(raw)
                val tag = json.optString("tag_name").trim()
                val releaseName = json.optString("name").trim()
                val versionRegex = Regex("""v(\d+(?:\.\d+)?)""", RegexOption.IGNORE_CASE)

                var bestIndex = 0
                var bestLabel = ""
                var bestDownloadUrl = json.optString("html_url")

                // Check tag_name and release name (e.g. "OneClick Internet Latest APK (v52)")
                listOf(tag, releaseName).forEach { source ->
                    versionRegex.findAll(source).forEach { match ->
                        val candidateLabel = "v${match.groupValues[1]}"
                        val idx = com.example.data.AndroidUpdateConfig.parseBuildIndexFromLabel(candidateLabel)
                        if (idx > bestIndex) {
                            bestIndex = idx
                            bestLabel = candidateLabel
                        }
                    }
                }

                // Scan APK assets and pick the highest versioned OneClickInternet-vXX.apk
                val assets = json.optJSONArray("assets")
                var fallbackApkUrl = ""
                if (assets != null) {
                    for (i in 0 until assets.length()) {
                        val asset = assets.optJSONObject(i) ?: continue
                        val name = asset.optString("name")
                        val browserUrl = asset.optString("browser_download_url")
                        if (!name.endsWith(".apk", ignoreCase = true) || browserUrl.isBlank()) continue
                        if (fallbackApkUrl.isBlank()) fallbackApkUrl = browserUrl

                        val match = versionRegex.find(name)
                        if (match != null) {
                            val assetLabel = "v${match.groupValues[1]}"
                            val assetIdx = com.example.data.AndroidUpdateConfig.parseBuildIndexFromLabel(assetLabel)
                            if (assetIdx >= bestIndex) {
                                bestIndex = assetIdx
                                bestLabel = assetLabel
                                bestDownloadUrl = browserUrl
                            }
                        }
                    }
                }

                if (bestDownloadUrl.isBlank() || !bestDownloadUrl.endsWith(".apk", ignoreCase = true)) {
                    if (fallbackApkUrl.isNotBlank()) bestDownloadUrl = fallbackApkUrl
                }

                val currentIndex = maxOf(
                    com.example.BuildConfig.INSTALLED_BUILD_INDEX,
                    com.example.data.AndroidUpdateConfig.parseBuildIndexFromLabel(currentVersionName)
                )
                if (bestIndex <= currentIndex || bestIndex <= 0) {
                    return@withContext null
                }

                val resolvedLabel = bestLabel.ifBlank {
                    com.example.data.AndroidUpdateConfig.formatVersionLabelFromIndex(bestIndex)
                }
                val notes = json.optString("body")
                    .ifBlank { "New version $resolvedLabel is now live with performance improvements and fixes. Please update now." }
                    .take(360)

                AppUpdateInfo(
                    latestVersion = resolvedLabel,
                    currentVersion = com.example.BuildConfig.INSTALLED_VERSION_LABEL,
                    releaseNotes = notes,
                    downloadUrl = bestDownloadUrl,
                    latestVersionNumber = bestIndex,
                    currentVersionNumber = currentIndex
                )
            }
        } catch (e: Exception) {
            Log.d(TAG, "GitHub update check skipped: ${e.message}")
            null
        }
    }

    private fun parseVerifiedFlag(raw: String): Boolean {
        if (raw.isBlank()) return true
        return try {
            val obj = JSONObject(raw)
            when {
                obj.has("verified") -> obj.optBoolean("verified", false)
                obj.has("success") -> obj.optBoolean("success", false)
                obj.has("valid") -> obj.optBoolean("valid", false)
                else -> true
            }
        } catch (_: Exception) {
            true
        }
    }

    private fun parseJsonMessage(raw: String): String? {
        return try {
            val obj = JSONObject(raw)
            obj.optString("message").takeIf { it.isNotBlank() }
        } catch (_: Exception) {
            null
        }
    }

    private fun parseJsonError(raw: String): String? {
        return try {
            val obj = JSONObject(raw)
            obj.optString("error").takeIf { it.isNotBlank() }
                ?: obj.optString("message").takeIf { it.isNotBlank() }
        } catch (_: Exception) {
            null
        }
    }

    companion object {
        private const val TAG = "OneClickBackendClient"

        fun maskEmail(email: String): String {
            val trimmed = email.trim()
            val parts = trimmed.split("@")
            if (parts.size != 2) return trimmed
            val local = parts[0]
            val masked = if (local.length <= 2) "***" else "${local.take(2)}***"
            return "$masked@${parts[1]}"
        }

        fun maskMobile(mobile: String): String {
            val digits = mobile.filter(Char::isDigit).takeLast(10)
            return if (digits.length >= 4) "******${digits.takeLast(4)}" else mobile
        }
    }
}
