package com.example.fcm

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.BitmapFactory
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.example.MainActivity
import com.example.R
import com.example.data.OneClickCatalog
import com.example.data.OneClickFirestoreBackend
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch

class OneClickFirebaseMessagingService : FirebaseMessagingService() {

    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    override fun onNewToken(token: String) {
        super.onNewToken(token)
        Log.d(TAG, "Refreshed FCM token")
        cacheFcmToken(applicationContext, token)
        persistToken(applicationContext, token)
    }

    override fun onMessageReceived(remoteMessage: RemoteMessage) {
        super.onMessageReceived(remoteMessage)
        ensureHighImportanceChannel(applicationContext)

        val msgType = remoteMessage.data["type"].orEmpty()
        val dataApkUrl = remoteMessage.data["apkUrl"]
            ?: remoteMessage.data["downloadUrl"]
            ?: ""
        val dataBuildIndex = remoteMessage.data["buildIndex"]?.toIntOrNull()
            ?: remoteMessage.data["latestVersion"]?.toIntOrNull()
            ?: 0
        val dataVersionLabel = remoteMessage.data["versionLabel"].orEmpty()

        if ((msgType.equals("app_update", ignoreCase = true) || dataApkUrl.isNotBlank()) &&
            dataBuildIndex > com.example.BuildConfig.INSTALLED_BUILD_INDEX
        ) {
            showLockScreenUpdateNotification(
                context = applicationContext,
                latestVersion = dataBuildIndex,
                downloadUrl = dataApkUrl,
                latestVersionLabel = dataVersionLabel
            )
            return
        }

        val title = remoteMessage.notification?.title
            ?: remoteMessage.data["title"]
            ?: "OneClick Internet Alert"
        val body = remoteMessage.notification?.body
            ?: remoteMessage.data["body"]
            ?: remoteMessage.data["message"]
            ?: "Tap to view the latest fiber update."
        val noticeId = remoteMessage.data["noticeId"]
            ?: remoteMessage.messageId
            ?: "fcm_${title.hashCode()}_${body.hashCode()}"
        val isEmergency = remoteMessage.data["priority"].equals("Emergency", ignoreCase = true) ||
            remoteMessage.data["category"].equals("Outage", ignoreCase = true)

        showLockScreenNoticeNotification(
            context = applicationContext,
            noticeId = noticeId,
            title = title,
            body = body,
            isEmergency = isEmergency
        )
    }

    private fun persistToken(context: Context, token: String) {
        serviceScope.launch {
            val versionName = getAppVersionName(context)
            OneClickFirestoreBackend(context).saveDeviceToken(token, versionName)
        }
    }

    companion object {
        private const val TAG = "OneClickFCM"
        const val CHANNEL_ID = "oneclick_alerts"
        private const val CHANNEL_NAME = "OneClick Alerts"
        private const val CHANNEL_DESC = "Important fiber outage updates, renewals, and Kalyan East offers."
        const val NETWORK_ALERTS_CHANNEL_ID = "network_alerts"
        private const val NETWORK_ALERTS_CHANNEL_NAME = "Network Alerts"
        private const val NETWORK_ALERTS_CHANNEL_DESC = "Live broadband outage, maintenance, and restoration lock-screen alerts."
        const val UPDATE_CHANNEL_ID = "app_updates"
        private const val UPDATE_CHANNEL_NAME = "App Updates"
        private const val UPDATE_CHANNEL_DESC = "High-priority alerts when a new OneClick Internet Android APK build is released."
        private const val BG_SEEN_PREFS = "oneclick_bg_seen"
        private const val KEY_SEEN_IDS = "seen_notice_ids"
        private const val KEY_INITIALIZED = "bg_notices_initialized"
        private val VIBRATION_PATTERN = longArrayOf(0L, 350L, 150L, 350L)

        fun markNoticesSeen(context: Context, ids: Collection<String>) {
            if (ids.isEmpty()) return
            val prefs = context.applicationContext.getSharedPreferences(BG_SEEN_PREFS, Context.MODE_PRIVATE)
            val existing = prefs.getStringSet(KEY_SEEN_IDS, emptySet()).orEmpty().toMutableSet()
            existing.addAll(ids.filter { it.isNotBlank() })
            // Keep bounded to most recent 100 entries
            val trimmed = if (existing.size > 100) existing.toList().takeLast(100).toSet() else existing
            prefs.edit()
                .putStringSet(KEY_SEEN_IDS, trimmed)
                .putBoolean(KEY_INITIALIZED, true)
                .apply()
        }

        fun getSeenNoticeIds(context: Context): Set<String> {
            val prefs = context.applicationContext.getSharedPreferences(BG_SEEN_PREFS, Context.MODE_PRIVATE)
            return prefs.getStringSet(KEY_SEEN_IDS, emptySet()).orEmpty()
        }

        fun isNoticeTrackerInitialized(context: Context): Boolean {
            val prefs = context.applicationContext.getSharedPreferences(BG_SEEN_PREFS, Context.MODE_PRIVATE)
            return prefs.getBoolean(KEY_INITIALIZED, false)
        }

        fun ensureHighImportanceChannel(context: Context) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
                    ?: return
                val soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
                val audioAttributes = AudioAttributes.Builder()
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                    .build()

                val channel = NotificationChannel(
                    CHANNEL_ID,
                    CHANNEL_NAME,
                    NotificationManager.IMPORTANCE_HIGH
                ).apply {
                    description = CHANNEL_DESC
                    lockscreenVisibility = Notification.VISIBILITY_PUBLIC
                    enableVibration(true)
                    vibrationPattern = VIBRATION_PATTERN
                    enableLights(true)
                    setShowBadge(true)
                    setSound(soundUri, audioAttributes)
                }
                val networkChannel = NotificationChannel(
                    NETWORK_ALERTS_CHANNEL_ID,
                    NETWORK_ALERTS_CHANNEL_NAME,
                    NotificationManager.IMPORTANCE_HIGH
                ).apply {
                    description = NETWORK_ALERTS_CHANNEL_DESC
                    lockscreenVisibility = Notification.VISIBILITY_PUBLIC
                    enableVibration(true)
                    vibrationPattern = VIBRATION_PATTERN
                    enableLights(true)
                    setShowBadge(true)
                    setSound(soundUri, audioAttributes)
                }
                val updateChannel = NotificationChannel(
                    UPDATE_CHANNEL_ID,
                    UPDATE_CHANNEL_NAME,
                    NotificationManager.IMPORTANCE_HIGH
                ).apply {
                    description = UPDATE_CHANNEL_DESC
                    lockscreenVisibility = Notification.VISIBILITY_PUBLIC
                    enableVibration(true)
                    vibrationPattern = VIBRATION_PATTERN
                    enableLights(true)
                    setShowBadge(true)
                    setSound(soundUri, audioAttributes)
                }
                manager.createNotificationChannel(channel)
                manager.createNotificationChannel(networkChannel)
                manager.createNotificationChannel(updateChannel)
            }
        }

        fun initFcmAndSubscribe(context: Context) {
            ensureHighImportanceChannel(context)
            try {
                val messaging = FirebaseMessaging.getInstance()
                messaging.subscribeToTopic(OneClickCatalog.FCM_TOPIC_ALL_CUSTOMERS)
                    .addOnSuccessListener {
                        Log.d(TAG, "Subscribed to FCM topic: ${OneClickCatalog.FCM_TOPIC_ALL_CUSTOMERS}")
                    }
                    .addOnFailureListener { err ->
                        Log.w(TAG, "FCM topic subscribe failed", err)
                    }

                messaging.token
                    .addOnSuccessListener { token ->
                        if (!token.isNullOrBlank()) {
                            cacheFcmToken(context, token)
                            CoroutineScope(SupervisorJob() + Dispatchers.IO).launch {
                                OneClickFirestoreBackend(context)
                                    .saveDeviceToken(token, getAppVersionName(context))
                            }
                        }
                    }
                    .addOnFailureListener { err ->
                        Log.w(TAG, "Fetching FCM token failed", err)
                    }
            } catch (e: Exception) {
                Log.w(TAG, "FCM initialization skipped", e)
            }
        }

        fun getAppVersionName(context: Context): String {
            return try {
                val info = context.packageManager.getPackageInfo(context.packageName, 0)
                info.versionName ?: "1.0.0"
            } catch (_: Exception) {
                "1.0.0"
            }
        }

        fun showLockScreenNoticeNotification(
            context: Context,
            noticeId: String,
            title: String,
            body: String,
            isEmergency: Boolean = false
        ) {
            val appCtx = context.applicationContext
            ensureHighImportanceChannel(appCtx)

            if (noticeId.isNotBlank() && noticeId in getSeenNoticeIds(appCtx)) {
                return
            }

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                val granted = ContextCompat.checkSelfPermission(
                    appCtx,
                    Manifest.permission.POST_NOTIFICATIONS
                ) == PackageManager.PERMISSION_GRANTED
                if (!granted) return
            }

            val intent = Intent(appCtx, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
                putExtra("noticeId", noticeId)
                putExtra("noticeTitle", title)
                putExtra("noticeBody", body)
                putExtra("isEmergency", isEmergency)
            }
            val requestCode = (noticeId.hashCode() and 0x7FFF) + 1000
            val pendingIntent = PendingIntent.getActivity(
                appCtx,
                requestCode,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )

            val largeIcon = BitmapFactory.decodeResource(appCtx.resources, R.drawable.oneclick_logo)
            val soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
            val cleanBody = body.ifBlank { "Tap to open OneClick Internet for full details." }
            val displayTitle = if (isEmergency && !title.contains("ALERT", ignoreCase = true)) {
                "🚨 $title"
            } else {
                title
            }

            val notification = NotificationCompat.Builder(appCtx, NETWORK_ALERTS_CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_stat_oneclick)
                .setLargeIcon(largeIcon)
                .setColor(ContextCompat.getColor(appCtx, R.color.oneclick_orange))
                .setContentTitle(displayTitle)
                .setContentText(cleanBody)
                .setStyle(NotificationCompat.BigTextStyle().bigText(cleanBody))
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setCategory(if (isEmergency) NotificationCompat.CATEGORY_ALARM else NotificationCompat.CATEGORY_MESSAGE)
                .setSound(soundUri)
                .setVibrate(VIBRATION_PATTERN)
                .setDefaults(NotificationCompat.DEFAULT_ALL)
                .setAutoCancel(true)
                .setContentIntent(pendingIntent)
                .build()

            val notifId = 50000 + (noticeId.hashCode() and 0x7FFF)
            NotificationManagerCompat.from(appCtx).notify(notifId, notification)
            if (noticeId.isNotBlank()) {
                markNoticesSeen(appCtx, listOf(noticeId))
            }
        }

        fun getCachedFcmToken(context: Context): String {
            val prefs = context.applicationContext.getSharedPreferences(BG_SEEN_PREFS, Context.MODE_PRIVATE)
            return prefs.getString("cached_fcm_token", "").orEmpty()
        }

        fun cacheFcmToken(context: Context, token: String) {
            if (token.isBlank()) return
            val prefs = context.applicationContext.getSharedPreferences(BG_SEEN_PREFS, Context.MODE_PRIVATE)
            prefs.edit().putString("cached_fcm_token", token).apply()
        }

        fun showLockScreenUpdateNotification(
            context: Context,
            latestVersion: Int,
            downloadUrl: String,
            latestVersionLabel: String = ""
        ) {
            if (latestVersion <= 0) return
            ensureHighImportanceChannel(context)

            val prefs = context.getSharedPreferences("oneclick_update_notif", Context.MODE_PRIVATE)
            val notifiedBuildStr = prefs.getString("notified_update_build", "").orEmpty()
            val lastNotified = prefs.getInt("last_notified_version", 0)
            if (notifiedBuildStr == latestVersion.toString() || lastNotified >= latestVersion) return

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                val granted = ContextCompat.checkSelfPermission(
                    context,
                    Manifest.permission.POST_NOTIFICATIONS
                ) == PackageManager.PERMISSION_GRANTED
                if (!granted) return
            }

            val resolvedUrl = downloadUrl.takeIf {
                it.startsWith("http://", ignoreCase = true) ||
                    it.startsWith("https://", ignoreCase = true)
            } ?: OneClickCatalog.WEBSITE_BASE_URL

            val browserIntent = Intent(Intent.ACTION_VIEW, Uri.parse(resolvedUrl)).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            }
            val pendingIntent = PendingIntent.getActivity(
                context,
                9900 + latestVersion,
                browserIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )

            val displayLabel = latestVersionLabel.takeIf { it.isNotBlank() }?.let {
                if (it.startsWith("v", ignoreCase = true)) it else "v$it"
            } ?: "v$latestVersion"

            val largeIcon = BitmapFactory.decodeResource(context.resources, R.drawable.oneclick_logo)
            val soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
            val title = "OneClick Internet Update $displayLabel Available"
            val body = "New version $displayLabel is live! Tap here to download and install OneClickInternet-$displayLabel.apk."

            val notification = NotificationCompat.Builder(context, UPDATE_CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_stat_oneclick)
                .setLargeIcon(largeIcon)
                .setColor(ContextCompat.getColor(context, R.color.oneclick_orange))
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(NotificationCompat.BigTextStyle().bigText(body))
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setCategory(NotificationCompat.CATEGORY_STATUS)
                .setSound(soundUri)
                .setVibrate(VIBRATION_PATTERN)
                .setDefaults(NotificationCompat.DEFAULT_ALL)
                .setAutoCancel(true)
                .setContentIntent(pendingIntent)
                .build()

            NotificationManagerCompat.from(context).notify(99999, notification)
            prefs.edit()
                .putString("notified_update_build", latestVersion.toString())
                .putInt("last_notified_version", latestVersion)
                .apply()
        }
    }
}
