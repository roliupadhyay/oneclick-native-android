package com.example.util

import android.app.DownloadManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.util.Log
import androidx.core.content.FileProvider
import java.io.File

object OneClickApkUpdater {

    private const val TAG = "OneClickApkUpdater"

    fun downloadAndInstallApk(context: Context, apkUrl: String, onStatus: (String) -> Unit) {
        if (apkUrl.isBlank()) {
            onStatus("Invalid APK download URL.")
            return
        }

        try {
            val uri = Uri.parse(apkUrl)
            val fileName = "OneClick_Internet_Latest.apk"
            val request = DownloadManager.Request(uri).apply {
                setTitle("OneClick Internet Update")
                setDescription("Downloading latest version APK...")
                setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                setDestinationInExternalFilesDir(context, Environment.DIRECTORY_DOWNLOADS, fileName)
                setAllowedOverMetered(true)
                setAllowedOverRoaming(true)
            }

            val dm = context.getSystemService(Context.DOWNLOAD_SERVICE) as? DownloadManager
            if (dm == null) {
                onStatus("DownloadManager unavailable.")
                return
            }

            val downloadId = dm.enqueue(request)
            onStatus("Downloading APK update in background...")

            val receiver = object : BroadcastReceiver() {
                override fun onReceive(ctx: Context, intent: Intent) {
                    val id = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1L)
                    if (id == downloadId) {
                        try {
                            ctx.unregisterReceiver(this)
                        } catch (_: Exception) {}
                        installDownloadedApk(ctx, dm, downloadId, onStatus)
                    }
                }
            }

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                context.registerReceiver(
                    receiver,
                    IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE),
                    Context.RECEIVER_EXPORTED
                )
            } else {
                @Suppress("UnspecifiedRegisterReceiverFlag")
                context.registerReceiver(receiver, IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE))
            }
        } catch (e: Exception) {
            Log.w(TAG, "Download failed", e)
            onStatus("Download error: ${e.message ?: "Unknown"}")
        }
    }

    private fun installDownloadedApk(context: Context, dm: DownloadManager, downloadId: Long, onStatus: (String) -> Unit) {
        try {
            val query = DownloadManager.Query().setFilterById(downloadId)
            val cursor = dm.query(query)
            var fileUri: Uri? = null
            if (cursor != null && cursor.moveToFirst()) {
                val uriIdx = cursor.getColumnIndex(DownloadManager.COLUMN_LOCAL_URI)
                if (uriIdx >= 0) {
                    val uriString = cursor.getString(uriIdx)
                    if (!uriString.isNullOrBlank()) {
                        fileUri = Uri.parse(uriString)
                    }
                }
                cursor.close()
            }

            val apkFile = if (fileUri != null && fileUri.scheme == "file") {
                File(fileUri.path.orEmpty())
            } else {
                File(context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), "OneClick_Internet_Latest.apk")
            }

            if (!apkFile.exists()) {
                onStatus("APK installation file missing.")
                return
            }

            val contentUri = FileProvider.getUriForFile(
                context,
                "${context.packageName}.fileprovider",
                apkFile
            )

            val installIntent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(contentUri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }

            context.startActivity(installIntent)
            onStatus("Launching package installer...")
        } catch (e: Exception) {
            Log.w(TAG, "Install failed", e)
            onStatus("Installation failed: ${e.message ?: "Unknown"}")
        }
    }
}
