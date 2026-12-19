package com.example

import android.app.Notification
import android.app.NotificationManager
import android.content.Context
import android.os.Build
import androidx.test.core.app.ApplicationProvider
import com.example.data.FirestoreRestJsonEncoder
import com.example.data.OneClickCatalog
import com.example.fcm.OneClickFirebaseMessagingService
import com.example.ui.ManualBillCalculator
import com.example.ui.convertAmountToIndianWords
import com.google.firebase.firestore.FieldValue
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class ExampleRobolectricTest {

  @Test
  fun `read string from context`() {
    val context = ApplicationProvider.getApplicationContext<Context>()
    val appName = context.getString(R.string.app_name)
    assertEquals("OneClick Internet", appName)
  }

  @Test
  fun `firestore rest json encoder handles primitives lists and server timestamp`() {
    val payload = mapOf(
      "title" to "Kalyan East Outage",
      "amount" to 650.0,
      "speed" to 100,
      "active" to true,
      "areas" to listOf("Katemanivali", "Tisgaon"),
      "createdAt" to FieldValue.serverTimestamp()
    )
    val doc = FirestoreRestJsonEncoder.buildDocumentJson(payload, "2026-12-19T10:00:00Z")
    val fields = doc.getJSONObject("fields")
    assertEquals("Kalyan East Outage", fields.getJSONObject("title").getString("stringValue"))
    assertEquals(650.0, fields.getJSONObject("amount").getDouble("doubleValue"), 0.01)
    assertEquals("100", fields.getJSONObject("speed").getString("integerValue"))
    assertEquals(true, fields.getJSONObject("active").getBoolean("booleanValue"))
    assertEquals("2026-12-19T10:00:00Z", fields.getJSONObject("createdAt").getString("timestampValue"))
    val areas = fields.getJSONObject("areas").getJSONObject("arrayValue").getJSONArray("values")
    assertEquals(2, areas.length())
    assertEquals("Katemanivali", areas.getJSONObject(0).getString("stringValue"))
  }

  @Test
  fun `manual bill calculator presets and totals match all-inclusive pricing`() {
    val presets = ManualBillCalculator.buildPlanPresets(OneClickCatalog.fiberPackages)
    assertTrue(presets.any { it.id == "custom_extra" })
    assertTrue(presets.any { it.id == "booking_300" && it.amount == 300.0 })
    assertTrue(presets.any { it.id == "fiber_100_30" && it.amount == 650.0 })

    val paidSummary = ManualBillCalculator.computeSummary(
      subtotalInput = 650.0,
      discountInput = 50.0,
      paymentStatus = "Paid",
      partialPaidInput = 0.0
    )
    assertEquals(600.0, paidSummary.finalPayable, 0.01)
    assertEquals(600.0, paidSummary.amountPaid, 0.01)
    assertEquals(0.0, paidSummary.remainingBalance, 0.01)

    val partialSummary = ManualBillCalculator.computeSummary(
      subtotalInput = 1000.0,
      discountInput = 0.0,
      paymentStatus = "Partial",
      partialPaidInput = 400.0
    )
    assertEquals(1000.0, partialSummary.finalPayable, 0.01)
    assertEquals(400.0, partialSummary.amountPaid, 0.01)
    assertEquals(600.0, partialSummary.remainingBalance, 0.01)

    val unpaidSummary = ManualBillCalculator.computeSummary(
      subtotalInput = 500.0,
      discountInput = 0.0,
      paymentStatus = "Unpaid",
      partialPaidInput = 500.0
    )
    assertEquals(0.0, unpaidSummary.amountPaid, 0.01)
    assertEquals(500.0, unpaidSummary.remainingBalance, 0.01)
  }

  @Test
  fun `indian rupees converter formats expected wording`() {
    assertEquals("Rupees Zero Only", convertAmountToIndianWords(0.0))
    assertEquals("Rupees Five Hundred Only", convertAmountToIndianWords(500.0))
    assertEquals("Rupees Six Hundred Fifty Only", convertAmountToIndianWords(650.0))
  }

  @Test
  fun `local web asset resolver serves proper mime types and spa fallback`() {
    assertEquals("text/html", LocalWebAssetResolver.resolveMimeType("/index.html"))
    assertEquals("application/javascript", LocalWebAssetResolver.resolveMimeType("/assets/index-8N3qmcnB.js"))
    assertEquals("text/css", LocalWebAssetResolver.resolveMimeType("/assets/index-DLCT5QeQ.css"))
    assertEquals("application/json", LocalWebAssetResolver.resolveMimeType("/manifest.json"))

    val rootCandidates = LocalWebAssetResolver.candidateAssetPaths("/")
    assertEquals(listOf("public/index.html", "index.html"), rootCandidates)

    val spaRouteCandidates = LocalWebAssetResolver.candidateAssetPaths("/operator")
    assertTrue(spaRouteCandidates.contains("public/index.html"))
  }

  @Test
  fun `app_updates channel is high importance and public visibility`() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val context = ApplicationProvider.getApplicationContext<Context>()
      OneClickFirebaseMessagingService.ensureHighImportanceChannel(context)
      val mgr = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      val updateChannel = mgr.getNotificationChannel(OneClickFirebaseMessagingService.UPDATE_CHANNEL_ID)
      assertNotNull(updateChannel)
      assertEquals(NotificationManager.IMPORTANCE_HIGH, updateChannel.importance)
      assertEquals(Notification.VISIBILITY_PUBLIC, updateChannel.lockscreenVisibility)

      val networkAlertsChannel = mgr.getNotificationChannel(OneClickFirebaseMessagingService.NETWORK_ALERTS_CHANNEL_ID)
      assertNotNull(networkAlertsChannel)
      assertEquals(NotificationManager.IMPORTANCE_HIGH, networkAlertsChannel.importance)
      assertEquals(Notification.VISIBILITY_PUBLIC, networkAlertsChannel.lockscreenVisibility)
    }
  }
}
