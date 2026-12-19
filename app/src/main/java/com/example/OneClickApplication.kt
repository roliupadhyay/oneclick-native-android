package com.example

import android.app.Activity
import android.app.Application
import android.os.Bundle
import com.example.fcm.OneClickFirebaseMessagingService
import com.example.worker.OneClickWorkScheduler
import com.google.firebase.FirebaseApp
import java.util.concurrent.atomic.AtomicInteger

class OneClickApplication : Application() {

    private val startedCount = AtomicInteger(0)

    override fun onCreate() {
        super.onCreate()
        runCatching {
            if (FirebaseApp.getApps(this).isEmpty()) {
                FirebaseApp.initializeApp(this)
            }
        }
        OneClickFirebaseMessagingService.initFcmAndSubscribe(this)
        runCatching {
            OneClickWorkScheduler.scheduleBackgroundNotifications(this)
        }

        registerActivityLifecycleCallbacks(object : ActivityLifecycleCallbacks {
            override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) {}
            override fun onActivityStarted(activity: Activity) {
                isInForeground = startedCount.incrementAndGet() > 0
            }
            override fun onActivityResumed(activity: Activity) {
                isInForeground = true
            }
            override fun onActivityPaused(activity: Activity) {}
            override fun onActivityStopped(activity: Activity) {
                isInForeground = startedCount.decrementAndGet().coerceAtLeast(0) > 0
            }
            override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) {}
            override fun onActivityDestroyed(activity: Activity) {}
        })
    }

    companion object {
        @Volatile
        var isInForeground: Boolean = false
            private set
    }
}
