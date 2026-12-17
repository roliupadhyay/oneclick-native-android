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
        persistToken(applicationContext, token)
    }

    override fun onMessageReceived(remoteMessage: RemoteMessage) {
        super.onMessageReceived(remoteMessage)
        ensureHighImportanceChannel(applicationContext)

        val title = remoteMessage.notification?.title
            ?: remoteMessage.data["title"]
            ?: "OneClick Internet Alert"
        val body = remoteMessage.notification?.body
            ?: remoteMessage.data["body"]
            ?: remoteMessage.data["message"]
            ?: "Tap to view the latest fiber update."

        showLockScreenPriorityNotification(title, body)
    }

    private fun showLockScreenPriorityNotification(title: String, body: String) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) return
        }

        val intent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
        }
        val pendingIntent = PendingIntent.getActivity(
            this,
            0,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val largeIcon = BitmapFactory.decodeResource(resources, R.drawable.oneclick_logo)
        val soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)

        val notification = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_oneclick)
            .setLargeIcon(largeIcon)
            .setColor(ContextCompat.getColor(this, R.color.oneclick_orange))
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setCategory(NotificationCompat.CATEGORY_MESSAGE)
            .setSound(soundUri)
            .setVibrate(VIBRATION_PATTERN)
            .setDefaults(NotificationCompat.DEFAULT_ALL)
            .setAutoCancel(true)
            .setContentIntent(pendingIntent)
            .build()

        NotificationManagerCompat.from(this)
            .notify((System.currentTimeMillis() and 0xFFFFFFF).toInt(), notification)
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
        private val VIBRATION_PATTERN = longArrayOf(0L, 350L, 150L, 350L)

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
                manager.createNotificationChannel(channel)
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

        fun showLockScreenUpdateNotification(
            context: Context,
            latestVersion: Int,
            downloadUrl: String,
            latestVersionLabel: String = ""
        ) {
            if (latestVersion <= 0) return
            ensureHighImportanceChannel(context)

            val prefs = context.getSharedPreferences("oneclick_update_notif", Context.MODE_PRIVATE)
            val lastNotified = prefs.getInt("last_notified_version", 0)
            if (lastNotified >= latestVersion) return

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
            val title = "🚀 OneClick Internet Update $displayLabel"
            val body = "New version $displayLabel is available! Tap here to download and update now."

            val notification = NotificationCompat.Builder(context, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_stat_oneclick)
                .setLargeIcon(largeIcon)
                .setColor(ContextCompat.getColor(context, R.color.oneclick_orange))
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(NotificationCompat.BigTextStyle().bigText(body))
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setCategory(NotificationCompat.CATEGORY_MESSAGE)
                .setSound(soundUri)
                .setVibrate(VIBRATION_PATTERN)
                .setDefaults(NotificationCompat.DEFAULT_ALL)
                .setAutoCancel(true)
                .setContentIntent(pendingIntent)
                .build()

            NotificationManagerCompat.from(context).notify(99999, notification)
            prefs.edit().putInt("last_notified_version", latestVersion).apply()
        }
    }
}
