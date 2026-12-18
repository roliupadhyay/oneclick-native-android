package com.example.worker

import android.content.Context
import android.util.Log
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.OutOfQuotaPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.example.BuildConfig
import com.example.R
import com.example.data.OneClickFirestoreBackend
import com.example.data.OneClickLocalStore
import com.example.fcm.OneClickFirebaseMessagingService
import com.example.network.OneClickBackendClient
import java.util.concurrent.TimeUnit

class OneClickBackgroundSyncWorker(
    appContext: Context,
    params: WorkerParameters
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        val context = applicationContext
        return try {
            OneClickFirebaseMessagingService.initFcmAndSubscribe(context)

            val firestoreBackend = OneClickFirestoreBackend(context)
            val localStore = OneClickLocalStore(context)

            // 1. Background App Update Check (REST + GitHub Releases fallback)
            val installedIndex = BuildConfig.INSTALLED_BUILD_INDEX
            val updateConfig = firestoreBackend.fetchAndroidUpdateConfigNow()
            if (updateConfig.latestVersion > installedIndex) {
                val label = updateConfig.resolvedLabel
                localStore.saveCachedLatestVersion(
                    updateConfig.latestVersion,
                    label,
                    updateConfig.apkUrl
                )
                OneClickFirebaseMessagingService.showLockScreenUpdateNotification(
                    context = context,
                    latestVersion = updateConfig.latestVersion,
                    downloadUrl = updateConfig.apkUrl.ifBlank {
                        "https://github.com/roliupadhyay/oneclick-native-android/releases/latest/download/OneClickInternet-$label.apk"
                    },
                    latestVersionLabel = label
                )
            } else {
                val currentVersionName = OneClickFirebaseMessagingService.getAppVersionName(context)
                val releasesUrl = context.getString(R.string.github_releases_api_url)
                val ghUpdate = OneClickBackendClient().checkGitHubUpdate(currentVersionName, releasesUrl)
                if (ghUpdate != null && ghUpdate.latestVersionNumber > installedIndex) {
                    localStore.saveCachedLatestVersion(
                        ghUpdate.latestVersionNumber,
                        ghUpdate.latestVersion,
                        ghUpdate.downloadUrl
                    )
                    OneClickFirebaseMessagingService.showLockScreenUpdateNotification(
                        context = context,
                        latestVersion = ghUpdate.latestVersionNumber,
                        downloadUrl = ghUpdate.downloadUrl,
                        latestVersionLabel = ghUpdate.latestVersion
                    )
                }
            }

            // 2. Background Live Service Alerts & NOC Notices Check (even while app is closed)
            val liveNotices = firestoreBackend.fetchLiveNoticesViaRest()
            if (liveNotices.isNotEmpty()) {
                val wasInitialized = OneClickFirebaseMessagingService.isNoticeTrackerInitialized(context)
                val seenIds = OneClickFirebaseMessagingService.getSeenNoticeIds(context)
                val now = System.currentTimeMillis()

                if (!wasInitialized) {
                    // First background sync: notify only if a fresh notice was published recently (<= 12h),
                    // and mark all existing historical notices as seen to prevent notification spam.
                    val freshRecent = liveNotices.firstOrNull {
                        it.createdAtMillis > 0L && (now - it.createdAtMillis) <= 12L * 3600_000L
                    }
                    if (freshRecent != null) {
                        OneClickFirebaseMessagingService.showLockScreenNoticeNotification(
                            context = context,
                            noticeId = freshRecent.id,
                            title = freshRecent.title,
                            body = freshRecent.body,
                            isEmergency = freshRecent.isEmergency
                        )
                    }
                    OneClickFirebaseMessagingService.markNoticesSeen(
                        context = context,
                        ids = liveNotices.map { it.id }
                    )
                } else {
                    val unseen = liveNotices.filter { it.id !in seenIds }
                    unseen.take(3).forEach { notice ->
                        OneClickFirebaseMessagingService.showLockScreenNoticeNotification(
                            context = context,
                            noticeId = notice.id,
                            title = notice.title,
                            body = notice.body,
                            isEmergency = notice.isEmergency
                        )
                    }
                    if (unseen.size > 3) {
                        OneClickFirebaseMessagingService.markNoticesSeen(
                            context = context,
                            ids = unseen.drop(3).map { it.id }
                        )
                    }
                }
            }

            Result.success()
        } catch (e: Exception) {
            Log.w(TAG, "Background notification sync failed, will retry", e)
            Result.retry()
        }
    }

    companion object {
        private const val TAG = "OneClickBgSyncWorker"
    }
}

object OneClickWorkScheduler {
    private const val PERIODIC_WORK_NAME = "oneclick_background_notifications_periodic"
    private const val IMMEDIATE_WORK_NAME = "oneclick_background_notifications_once"

    fun scheduleBackgroundNotifications(context: Context) {
        val appCtx = context.applicationContext
        val constraints = Constraints.Builder()
            .setRequiredNetworkType(NetworkType.CONNECTED)
            .build()

        val periodicRequest = PeriodicWorkRequestBuilder<OneClickBackgroundSyncWorker>(
            15, TimeUnit.MINUTES
        )
            .setConstraints(constraints)
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 15, TimeUnit.MINUTES)
            .build()

        WorkManager.getInstance(appCtx).enqueueUniquePeriodicWork(
            PERIODIC_WORK_NAME,
            ExistingPeriodicWorkPolicy.KEEP,
            periodicRequest
        )
    }

    fun triggerImmediateBackgroundCheck(context: Context) {
        val appCtx = context.applicationContext
        val constraints = Constraints.Builder()
            .setRequiredNetworkType(NetworkType.CONNECTED)
            .build()

        val oneTime = OneTimeWorkRequestBuilder<OneClickBackgroundSyncWorker>()
            .setConstraints(constraints)
            .setExpedited(OutOfQuotaPolicy.RUN_AS_NON_EXPEDITED_WORK_REQUEST)
            .build()

        WorkManager.getInstance(appCtx).enqueueUniqueWork(
            IMMEDIATE_WORK_NAME,
            ExistingWorkPolicy.REPLACE,
            oneTime
        )
    }
}
