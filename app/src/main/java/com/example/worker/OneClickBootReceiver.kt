package com.example.worker

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.example.fcm.OneClickFirebaseMessagingService

class OneClickBootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        val action = intent?.action ?: return
        if (
            action == Intent.ACTION_BOOT_COMPLETED ||
            action == Intent.ACTION_MY_PACKAGE_REPLACED ||
            action == "android.intent.action.QUICKBOOT_POWERON" ||
            action == "com.htc.intent.action.QUICKBOOT_POWERON"
        ) {
            OneClickFirebaseMessagingService.initFcmAndSubscribe(context)
            OneClickWorkScheduler.scheduleBackgroundNotifications(context)
            OneClickWorkScheduler.triggerImmediateBackgroundCheck(context)
        }
    }
}
