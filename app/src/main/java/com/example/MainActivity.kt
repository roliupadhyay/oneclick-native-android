package com.example

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.util.Base64
import android.view.HapticFeedbackConstants
import android.webkit.GeolocationPermissions
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.ViewModelProvider.AndroidViewModelFactory.Companion.APPLICATION_KEY
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import com.example.data.OneClickCatalog
import com.example.data.OneClickFirestoreBackend
import com.example.data.OneClickLocalStore
import com.example.fcm.OneClickFirebaseMessagingService
import com.example.ui.AppUpdateAvailableDialog
import com.example.ui.generateAndShareInvoicePdfFromJson
import com.example.ui.launchExternalUrl
import com.example.ui.theme.OneClickOrange
import com.example.ui.theme.OneClickOrangeBright
import com.example.ui.theme.OneClickTheme
import com.example.util.OneClickApkUpdater
import com.example.viewmodel.OneClickViewModel
import com.example.worker.OneClickWorkScheduler
import com.google.firebase.FirebaseApp
import kotlinx.coroutines.delay
import java.io.ByteArrayInputStream
import java.io.File
import java.io.FileOutputStream
import java.util.Locale
import org.json.JSONObject

class MainActivity : ComponentActivity() {

    private var pendingNoticeJson: String? = null
    private var activeWebView: WebView? = null
    private var isWebPageLoaded: Boolean = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        runCatching {
            if (FirebaseApp.getApps(this).isEmpty()) {
                FirebaseApp.initializeApp(this)
            }
        }

        // Create high-importance lock-screen channels ('oneclick_alerts' & 'app_updates'),
        // subscribe to topic 'all_customers', and persist FCM token
        OneClickFirebaseMessagingService.initFcmAndSubscribe(this)
        OneClickWorkScheduler.scheduleBackgroundNotifications(this)
        handleNotificationIntent(intent)

        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(android.graphics.Color.parseColor("#060D1F")),
            navigationBarStyle = SystemBarStyle.dark(android.graphics.Color.parseColor("#060D1F"))
        )
        setContent {
            OneClickTheme {
                AppContent()
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleNotificationIntent(intent)
    }

    override fun onStop() {
        super.onStop()
        OneClickWorkScheduler.triggerImmediateBackgroundCheck(this)
    }

    private fun handleNotificationIntent(intent: Intent?) {
        val extras = intent?.extras ?: return
        val apkUrl = extras.getString("apkUrl")
            ?: extras.getString("downloadUrl")
        if (!apkUrl.isNullOrBlank()) {
            val buildIndex = extras.getString("buildIndex")?.toIntOrNull()
                ?: extras.getInt("buildIndex", 0)
            if (apkUrl.startsWith("http", ignoreCase = true) && buildIndex > BuildConfig.INSTALLED_BUILD_INDEX) {
                launchExternalUrl(this, apkUrl) {}
            }
            return
        }

        val noticeId = extras.getString("noticeId").orEmpty().trim()
        val noticeTitle = extras.getString("noticeTitle")
            ?: extras.getString("title")
            ?: ""
        val noticeBody = extras.getString("noticeBody")
            ?: extras.getString("body")
            ?: extras.getString("message")
            ?: ""
        val isEmergency = extras.getBoolean("isEmergency", false) ||
            extras.getString("priority").equals("Emergency", ignoreCase = true)

        if (noticeId.isNotBlank() || noticeTitle.isNotBlank() || noticeBody.isNotBlank()) {
            val payload = JSONObject().apply {
                put("noticeId", noticeId)
                put("title", noticeTitle.trim())
                put("body", noticeBody.trim())
                put("isEmergency", isEmergency)
            }.toString()
            pendingNoticeJson = payload
            if (isWebPageLoaded) {
                activeWebView?.let { dispatchPendingNoticeToWebView(it, delayMs = 150L) }
            }
        }
    }

    internal fun onWebViewAttached(webView: WebView) {
        activeWebView = webView
    }

    internal fun onWebViewPageFinished(webView: WebView) {
        activeWebView = webView
        isWebPageLoaded = true
        dispatchPendingNoticeToWebView(webView, delayMs = 650L)
    }

    private fun dispatchPendingNoticeToWebView(webView: WebView, delayMs: Long) {
        val jsonPayload = pendingNoticeJson ?: return
        pendingNoticeJson = null
        val script = "window.dispatchEvent(new CustomEvent('oneclick:open-alert',{detail:$jsonPayload}));"
        webView.postDelayed({
            runCatching { webView.evaluateJavascript(script, null) }
        }, delayMs)
    }
}

object LocalWebAssetResolver {
    const val LOCAL_HOST = "localhost"
    const val START_URL = "https://$LOCAL_HOST/index.html?native_app=1"
    const val LIVE_WEBSITE_URL = "${OneClickCatalog.WEBSITE_BASE_URL}/?native_app=1"

    fun resolveMimeType(path: String): String {
        val clean = path.substringBefore('?').substringBefore('#').lowercase(Locale.ENGLISH)
        return when {
            clean.endsWith(".html") || clean.endsWith(".htm") || clean == "/" || clean.isBlank() -> "text/html"
            clean.endsWith(".js") || clean.endsWith(".mjs") -> "application/javascript"
            clean.endsWith(".css") -> "text/css"
            clean.endsWith(".json") || clean.endsWith(".lottie") || clean.endsWith(".webmanifest") -> "application/json"
            clean.endsWith(".svg") -> "image/svg+xml"
            clean.endsWith(".png") -> "image/png"
            clean.endsWith(".jpg") || clean.endsWith(".jpeg") -> "image/jpeg"
            clean.endsWith(".webp") -> "image/webp"
            clean.endsWith(".gif") -> "image/gif"
            clean.endsWith(".ico") -> "image/x-icon"
            clean.endsWith(".woff2") -> "font/woff2"
            clean.endsWith(".woff") -> "font/woff"
            clean.endsWith(".ttf") -> "font/ttf"
            clean.endsWith(".pdf") -> "application/pdf"
            else -> "application/octet-stream"
        }
    }

    fun candidateAssetPaths(rawPath: String): List<String> {
        val clean = rawPath.substringBefore('?').substringBefore('#').trimStart('/')
        if (clean.isBlank() || clean == "/") {
            return listOf("public/index.html", "index.html")
        }
        val candidates = mutableListOf("public/$clean", clean)
        // SPA client route fallback when no file extension is present
        val lastSegment = clean.substringAfterLast('/')
        if (!lastSegment.contains('.')) {
            candidates.add("public/index.html")
            candidates.add("index.html")
        }
        return candidates
    }

    fun interceptLocalRequest(context: Context, uri: Uri?): WebResourceResponse? {
        if (uri == null) return null
        if (!uri.host.equals(LOCAL_HOST, ignoreCase = true)) return null
        val path = uri.path ?: "/"
        val am = context.assets
        for (candidate in candidateAssetPaths(path)) {
            val stream = runCatching { am.open(candidate) }.getOrNull() ?: continue
            val mime = if (candidate.endsWith("index.html")) "text/html" else resolveMimeType(candidate)
            val encoding = if (mime.startsWith("text/") || mime == "application/javascript" || mime == "application/json" || mime == "image/svg+xml") {
                "UTF-8"
            } else {
                null
            }
            return WebResourceResponse(
                mime,
                encoding,
                200,
                "OK",
                mapOf(
                    "Access-Control-Allow-Origin" to "*",
                    "Cache-Control" to "no-cache"
                ),
                stream
            )
        }
        return WebResourceResponse(
            "text/plain",
            "UTF-8",
            404,
            "Not Found",
            mapOf("Access-Control-Allow-Origin" to "*"),
            ByteArrayInputStream("Asset not found: $path".toByteArray())
        )
    }
}

private class OneClickAndroidBridge(
    private val activity: Context,
    private val webViewProvider: () -> WebView?,
    private val onHideSplash: () -> Unit,
    private val onRequestNotificationPermission: () -> Unit,
    private val onShowMessage: (String) -> Unit
) {
    @JavascriptInterface
    fun isNativeApp(): Boolean = true

    @JavascriptInterface
    fun getInstalledBuildIndex(): Int = BuildConfig.INSTALLED_BUILD_INDEX

    @JavascriptInterface
    fun getFcmToken(): String = OneClickFirebaseMessagingService.getCachedFcmToken(activity)

    @JavascriptInterface
    fun getPushPermissionStatus(): String {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            return "granted"
        }
        val granted = ContextCompat.checkSelfPermission(
            activity,
            Manifest.permission.POST_NOTIFICATIONS
        ) == PackageManager.PERMISSION_GRANTED
        if (granted) return "granted"
        val prefs = activity.getSharedPreferences("oneclick_perm_prefs", Context.MODE_PRIVATE)
        val askedBefore = prefs.getBoolean("asked_push_permission", false)
        val shouldShowRationale = (activity as? Activity)
            ?.shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS) == true
        return if (askedBefore && !shouldShowRationale) "denied" else "prompt"
    }

    @JavascriptInterface
    fun requestNotificationPermission() {
        val wv = webViewProvider()
        wv?.post { onRequestNotificationPermission() } ?: onRequestNotificationPermission()
    }

    @JavascriptInterface
    fun hideSplashScreen() {
        val wv = webViewProvider()
        wv?.post { onHideSplash() } ?: onHideSplash()
    }

    @JavascriptInterface
    fun triggerHaptic(style: String?) {
        val wv = webViewProvider()
        wv?.post {
            val flag = when (style?.lowercase(Locale.ENGLISH)) {
                "heavy", "error" -> HapticFeedbackConstants.LONG_PRESS
                "success", "medium" -> HapticFeedbackConstants.CONTEXT_CLICK
                else -> HapticFeedbackConstants.KEYBOARD_TAP
            }
            wv.performHapticFeedback(flag)
            runCatching {
                val ms = when (style?.lowercase(Locale.ENGLISH)) {
                    "heavy", "error" -> 35L
                    "medium", "success" -> 20L
                    else -> 10L
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    val vm = activity.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager
                    vm?.defaultVibrator?.vibrate(
                        VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE)
                    )
                } else {
                    @Suppress("DEPRECATION")
                    val v = activity.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        v?.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE))
                    } else {
                        @Suppress("DEPRECATION")
                        v?.vibrate(ms)
                    }
                }
            }
        }
    }

    @JavascriptInterface
    fun downloadPdfBase64(fileName: String?, base64Data: String?) {
        val raw = base64Data.orEmpty().trim()
        if (raw.isBlank()) {
            onShowMessage("Unable to save PDF: empty receipt data.")
            return
        }
        val wv = webViewProvider()
        val task = Runnable {
            try {
                val cleanBase64 = raw.substringAfter("base64,", raw)
                val bytes = Base64.decode(cleanBase64, Base64.DEFAULT)
                val invoicesDir = File(activity.cacheDir, "invoices").apply { mkdirs() }
                val baseName = fileName.orEmpty()
                    .ifBlank { "OneClick-Invoice-${System.currentTimeMillis().toString().takeLast(6)}.pdf" }
                    .replace(Regex("[^A-Za-z0-9._-]"), "_")
                val finalName = if (baseName.endsWith(".pdf", ignoreCase = true)) baseName else "$baseName.pdf"
                val outFile = File(invoicesDir, finalName)
                FileOutputStream(outFile).use { it.write(bytes) }

                val contentUri = FileProvider.getUriForFile(
                    activity,
                    "${activity.packageName}.fileprovider",
                    outFile
                )

                val viewIntent = Intent(Intent.ACTION_VIEW).apply {
                    setDataAndType(contentUri, "application/pdf")
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                val canOpenViewer = viewIntent.resolveActivity(activity.packageManager) != null
                if (canOpenViewer) {
                    activity.startActivity(viewIntent)
                } else {
                    val shareIntent = Intent(Intent.ACTION_SEND).apply {
                        type = "application/pdf"
                        putExtra(Intent.EXTRA_STREAM, contentUri)
                        putExtra(Intent.EXTRA_SUBJECT, finalName)
                        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    }
                    activity.startActivity(
                        Intent.createChooser(shareIntent, "Open / Share OneClick PDF Invoice").apply {
                            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        }
                    )
                }
                Toast.makeText(activity, "PDF Invoice ready: $finalName", Toast.LENGTH_SHORT).show()
            } catch (e: Exception) {
                onShowMessage("PDF export failed: ${e.localizedMessage ?: "Unknown error"}")
            }
        }
        wv?.post(task) ?: task.run()
    }

    @JavascriptInterface
    fun generateNativeInvoicePdf(jsonPayload: String?) {
        val payload = jsonPayload.orEmpty()
        if (payload.isBlank()) return
        val wv = webViewProvider()
        wv?.post {
            generateAndShareInvoicePdfFromJson(activity, payload, onShowMessage)
        }
    }

    @JavascriptInterface
    fun openExternalUrl(url: String?) {
        val target = url.orEmpty().trim()
        if (target.isBlank()) return
        val wv = webViewProvider()
        wv?.post {
            launchExternalUrl(activity, target, onShowMessage)
        }
    }

    @JavascriptInterface
    fun shareText(title: String?, text: String?) {
        val body = text.orEmpty().trim()
        if (body.isBlank()) return
        val wv = webViewProvider()
        wv?.post {
            try {
                val shareIntent = Intent(Intent.ACTION_SEND).apply {
                    type = "text/plain"
                    putExtra(Intent.EXTRA_SUBJECT, title.orEmpty().ifBlank { "OneClick Internet Broadband" })
                    putExtra(Intent.EXTRA_TEXT, body)
                }
                activity.startActivity(
                    Intent.createChooser(shareIntent, title.orEmpty().ifBlank { "Share via" }).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                )
            } catch (_: Exception) {
                onShowMessage("No sharing app available on this device.")
            }
        }
    }

    @JavascriptInterface
    fun showNetworkAlertNotification(
        noticeId: String?,
        title: String?,
        body: String?,
        isEmergency: Boolean
    ) {
        val cleanTitle = title.orEmpty().trim().ifBlank { "OneClick Network Alert" }
        val cleanBody = body.orEmpty().trim().ifBlank { "Tap to view the latest fiber service notice." }
        val cleanId = noticeId.orEmpty().trim().ifBlank {
            "notice_${cleanTitle.hashCode()}_${cleanBody.hashCode()}"
        }
        val wv = webViewProvider()
        val task = Runnable {
            OneClickFirebaseMessagingService.showLockScreenNoticeNotification(
                context = activity,
                noticeId = cleanId,
                title = cleanTitle,
                body = cleanBody,
                isEmergency = isEmergency
            )
        }
        wv?.post(task) ?: task.run()
    }
}

@Composable
fun AppContent() {
    val context = LocalContext.current
    val viewModel: OneClickViewModel = viewModel(
        factory = viewModelFactory {
            initializer {
                val app = checkNotNull(this[APPLICATION_KEY])
                OneClickViewModel(
                    localStore = OneClickLocalStore(app),
                    firestoreBackend = OneClickFirestoreBackend(app)
                )
            }
        }
    )

    var webViewRef by remember { mutableStateOf<WebView?>(null) }

    val notificationPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { granted ->
        context.getSharedPreferences("oneclick_perm_prefs", Context.MODE_PRIVATE)
            .edit()
            .putBoolean("asked_push_permission", true)
            .apply()
        OneClickFirebaseMessagingService.initFcmAndSubscribe(context)
        if (granted) {
            OneClickWorkScheduler.scheduleBackgroundNotifications(context)
            OneClickWorkScheduler.triggerImmediateBackgroundCheck(context)
        }
        webViewRef?.evaluateJavascript(
            "window.dispatchEvent(new CustomEvent('oneclick:push-permission-changed',{detail:{granted:$granted}}));",
            null
        )
    }

    var showSplash by remember { mutableStateOf(true) }
    LaunchedEffect(Unit) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) {
                notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
        }

        // Immediate direct HTTPS Firestore REST + GitHub Releases APK update check on startup
        viewModel.checkUpdateOnOpenOrResume()
        val currentVersion = OneClickFirebaseMessagingService.getAppVersionName(context)
        val releasesUrl = context.getString(R.string.github_releases_api_url)
        viewModel.checkForAppUpdate(currentVersion, releasesUrl)

        delay(1600)
        showSplash = false
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xFF060D1F))
    ) {
        val hostActivity = context as? MainActivity
        OneClickWebViewHost(
            viewModel = viewModel,
            onWebViewReady = { wv ->
                webViewRef = wv
                hostActivity?.onWebViewAttached(wv)
            },
            onPageFinished = { wv ->
                hostActivity?.onWebViewPageFinished(wv)
            },
            onHideSplash = { showSplash = false },
            onRequestNotificationPermission = {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    val granted = ContextCompat.checkSelfPermission(
                        context,
                        Manifest.permission.POST_NOTIFICATIONS
                    ) == PackageManager.PERMISSION_GRANTED
                    if (!granted) {
                        notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                    } else {
                        OneClickFirebaseMessagingService.initFcmAndSubscribe(context)
                    }
                } else {
                    OneClickFirebaseMessagingService.initFcmAndSubscribe(context)
                }
            }
        )

        AnimatedVisibility(
            visible = showSplash,
            exit = fadeOut(animationSpec = tween(durationMillis = 320))
        ) {
            OneClickSplashOverlay()
        }
    }
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
private fun OneClickWebViewHost(
    viewModel: OneClickViewModel,
    onWebViewReady: (WebView) -> Unit,
    onPageFinished: (WebView) -> Unit,
    onHideSplash: () -> Unit,
    onRequestNotificationPermission: () -> Unit
) {
    val context = LocalContext.current
    val availableUpdate by viewModel.availableUpdate.collectAsStateWithLifecycle()
    val snackbarMessage by viewModel.snackbarMessage.collectAsStateWithLifecycle()
    val snackbarHostState = remember { SnackbarHostState() }

    LaunchedEffect(snackbarMessage) {
        snackbarMessage?.let { msg ->
            snackbarHostState.showSnackbar(msg)
            viewModel.clearSnackbar()
        }
    }

    val lifecycleOwner = LocalLifecycleOwner.current
    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                viewModel.checkUpdateOnOpenOrResume()
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    // Fire high-importance lock-screen / system tray update notification once per new build
    LaunchedEffect(availableUpdate?.latestVersionNumber, availableUpdate?.latestVersion) {
        val update = availableUpdate ?: return@LaunchedEffect
        if (update.latestVersionNumber > BuildConfig.INSTALLED_BUILD_INDEX) {
            OneClickFirebaseMessagingService.showLockScreenUpdateNotification(
                context = context,
                latestVersion = update.latestVersionNumber,
                downloadUrl = update.downloadUrl,
                latestVersionLabel = update.latestVersion
            )
        }
    }

    var webView by remember { mutableStateOf<WebView?>(null) }
    var canGoBack by remember { mutableStateOf(false) }
    var loadErrorMessage by remember { mutableStateOf<String?>(null) }
    var fileUploadCallback by remember { mutableStateOf<ValueCallback<Array<Uri>>?>(null) }
    var pendingGeoOrigin by remember { mutableStateOf<String?>(null) }
    var pendingGeoCallback by remember { mutableStateOf<GeolocationPermissions.Callback?>(null) }

    val fileChooserLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val uris = WebChromeClient.FileChooserParams.parseResult(result.resultCode, result.data)
        fileUploadCallback?.onReceiveValue(uris)
        fileUploadCallback = null
    }

    val locationPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestMultiplePermissions()
    ) { perms ->
        val granted = perms[Manifest.permission.ACCESS_FINE_LOCATION] == true ||
            perms[Manifest.permission.ACCESS_COARSE_LOCATION] == true
        val origin = pendingGeoOrigin
        val cb = pendingGeoCallback
        if (origin != null && cb != null) {
            cb.invoke(origin, granted, false)
        }
        pendingGeoOrigin = null
        pendingGeoCallback = null
    }

    BackHandler(enabled = canGoBack) {
        val wv = webView
        if (wv != null && wv.canGoBack()) {
            wv.goBack()
        } else {
            canGoBack = false
        }
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xFF060D1F))
            .statusBarsPadding()
            .navigationBarsPadding()
    ) {
        AndroidView(
            modifier = Modifier
                .fillMaxSize()
                .testTag("oneclick_website_webview"),
            factory = { ctx ->
                WebView(ctx).apply {
                    setBackgroundColor(android.graphics.Color.parseColor("#060D1F"))
                    isVerticalScrollBarEnabled = true
                    isHorizontalScrollBarEnabled = false

                    settings.apply {
                        javaScriptEnabled = true
                        domStorageEnabled = true
                        databaseEnabled = true
                        allowFileAccess = true
                        allowContentAccess = true
                        cacheMode = WebSettings.LOAD_DEFAULT
                        mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
                        setGeolocationEnabled(true)
                        loadWithOverviewMode = true
                        useWideViewPort = true
                        userAgentString = "$userAgentString OneClickAndroidApp/${BuildConfig.INSTALLED_BUILD_INDEX}"
                    }

                    val bridge = OneClickAndroidBridge(
                        activity = ctx,
                        webViewProvider = { this },
                        onHideSplash = onHideSplash,
                        onRequestNotificationPermission = onRequestNotificationPermission,
                        onShowMessage = { msg -> viewModel.showMessage(msg) }
                    )
                    addJavascriptInterface(bridge, "OneClickAndroidBridge")

                    webViewClient = object : WebViewClient() {
                        override fun shouldInterceptRequest(
                            view: WebView,
                            request: WebResourceRequest
                        ): WebResourceResponse? {
                            return LocalWebAssetResolver.interceptLocalRequest(ctx, request.url)
                        }

                        override fun shouldOverrideUrlLoading(
                            view: WebView,
                            request: WebResourceRequest
                        ): Boolean {
                            val uri = request.url ?: return false
                            val urlStr = uri.toString()
                            val scheme = uri.scheme?.lowercase(Locale.ENGLISH).orEmpty()
                            val host = uri.host?.lowercase(Locale.ENGLISH).orEmpty()

                            if (scheme == "upi" || scheme == "tel" || scheme == "mailto" ||
                                scheme == "whatsapp" || scheme == "geo"
                            ) {
                                launchExternalUrl(ctx, urlStr) { viewModel.showMessage(it) }
                                return true
                            }
                            if (urlStr.endsWith(".apk", ignoreCase = true) ||
                                host.contains("wa.me") ||
                                host.contains("api.whatsapp.com") ||
                                host.contains("share.google") ||
                                host.contains("maps.google.") ||
                                host.contains("goo.gl")
                            ) {
                                launchExternalUrl(ctx, urlStr) { viewModel.showMessage(it) }
                                return true
                            }
                            if (host == LocalWebAssetResolver.LOCAL_HOST ||
                                host.endsWith("oneclickinternetbroadbandservices.com") ||
                                host.contains("paytm") ||
                                host.contains("accounts.google.com") ||
                                host.contains("firebaseapp.com")
                            ) {
                                return false
                            }
                            launchExternalUrl(ctx, urlStr) { viewModel.showMessage(it) }
                            return true
                        }

                        override fun doUpdateVisitedHistory(view: WebView, url: String?, isReload: Boolean) {
                            super.doUpdateVisitedHistory(view, url, isReload)
                            canGoBack = view.canGoBack()
                        }

                        override fun onPageStarted(view: WebView, url: String?, favicon: Bitmap?) {
                            super.onPageStarted(view, url, favicon)
                            loadErrorMessage = null
                            canGoBack = view.canGoBack()
                        }

                        override fun onPageFinished(view: WebView, url: String?) {
                            super.onPageFinished(view, url)
                            canGoBack = view.canGoBack()
                            onHideSplash()
                            onPageFinished(view)
                        }

                        override fun onReceivedError(
                            view: WebView,
                            request: WebResourceRequest,
                            error: WebResourceError
                        ) {
                            super.onReceivedError(view, request, error)
                            if (request.isForMainFrame) {
                                val failingUrl = request.url?.toString().orEmpty()
                                if (failingUrl.contains(LocalWebAssetResolver.LOCAL_HOST)) {
                                    // Automatic fallback to live website if local bundle is missing
                                    view.loadUrl(LocalWebAssetResolver.LIVE_WEBSITE_URL)
                                } else {
                                    loadErrorMessage = error.description?.toString()
                                        ?: "Unable to load OneClick Broadband portal. Check internet connection."
                                    onHideSplash()
                                }
                            }
                        }
                    }

                    webChromeClient = object : WebChromeClient() {
                        override fun onShowFileChooser(
                            webView: WebView?,
                            filePathCallback: ValueCallback<Array<Uri>>?,
                            fileChooserParams: FileChooserParams?
                        ): Boolean {
                            fileUploadCallback?.onReceiveValue(null)
                            fileUploadCallback = filePathCallback
                            return try {
                                val intent = fileChooserParams?.createIntent()
                                    ?: Intent(Intent.ACTION_GET_CONTENT).apply {
                                        addCategory(Intent.CATEGORY_OPENABLE)
                                        type = "image/*"
                                    }
                                fileChooserLauncher.launch(intent)
                                true
                            } catch (_: Exception) {
                                fileUploadCallback?.onReceiveValue(null)
                                fileUploadCallback = null
                                viewModel.showMessage("Unable to open file picker on this device.")
                                false
                            }
                        }

                        override fun onGeolocationPermissionsShowPrompt(
                            origin: String?,
                            callback: GeolocationPermissions.Callback?
                        ) {
                            if (origin == null || callback == null) return
                            val hasFine = ContextCompat.checkSelfPermission(
                                ctx,
                                Manifest.permission.ACCESS_FINE_LOCATION
                            ) == PackageManager.PERMISSION_GRANTED
                            val hasCoarse = ContextCompat.checkSelfPermission(
                                ctx,
                                Manifest.permission.ACCESS_COARSE_LOCATION
                            ) == PackageManager.PERMISSION_GRANTED
                            if (hasFine || hasCoarse) {
                                callback.invoke(origin, true, false)
                            } else {
                                pendingGeoOrigin = origin
                                pendingGeoCallback = callback
                                locationPermissionLauncher.launch(
                                    arrayOf(
                                        Manifest.permission.ACCESS_FINE_LOCATION,
                                        Manifest.permission.ACCESS_COARSE_LOCATION
                                    )
                                )
                            }
                        }
                    }

                    webView = this
                    onWebViewReady(this)
                    loadUrl(LocalWebAssetResolver.START_URL)
                }
            },
            update = { wv ->
                webView = wv
                canGoBack = wv.canGoBack()
            }
        )

        if (loadErrorMessage != null) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(Color(0xFF060D1F))
                    .padding(24.dp),
                contentAlignment = Alignment.Center
            ) {
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Text(
                        text = "Connection Issue",
                        color = Color.White,
                        fontSize = 20.sp,
                        fontWeight = FontWeight.ExtraBold
                    )
                    Text(
                        text = loadErrorMessage.orEmpty(),
                        color = Color(0xFFCBD5E1),
                        fontSize = 13.5.sp,
                        textAlign = TextAlign.Center
                    )
                    Button(
                        onClick = {
                            loadErrorMessage = null
                            webView?.loadUrl(LocalWebAssetResolver.START_URL)
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = OneClickOrange),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(min = 48.dp)
                            .testTag("retry_bundled_site_btn")
                    ) {
                        Text("Reload Bundled Portal", fontWeight = FontWeight.Bold, color = Color.White)
                    }
                    OutlinedButton(
                        onClick = {
                            loadErrorMessage = null
                            webView?.loadUrl(LocalWebAssetResolver.LIVE_WEBSITE_URL)
                        },
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(min = 48.dp)
                            .testTag("open_live_site_btn")
                    ) {
                        Text("Open Live Website", fontWeight = FontWeight.Bold, color = Color.White)
                    }
                }
            }
        }

        SnackbarHost(
            hostState = snackbarHostState,
            modifier = Modifier.align(Alignment.BottomCenter)
        )
    }

    availableUpdate?.let { update ->
        AppUpdateAvailableDialog(
            updateInfo = update,
            onUpdateNow = {
                val targetUrl = update.downloadUrl.takeIf { it.isNotBlank() }
                    ?: OneClickCatalog.WEBSITE_BASE_URL
                if (targetUrl.endsWith(".apk", ignoreCase = true)) {
                    OneClickApkUpdater.downloadAndInstallApk(context, targetUrl) { msg ->
                        viewModel.showMessage(msg)
                    }
                } else {
                    launchExternalUrl(context, targetUrl) { msg ->
                        viewModel.showMessage(msg)
                    }
                }
            },
            onDismiss = {}
        )
    }
}

@Composable
private fun OneClickSplashOverlay() {
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xFF060D1F)),
        contentAlignment = Alignment.Center
    ) {
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center
        ) {
            val shape = RoundedCornerShape(28.dp)
            Image(
                painter = painterResource(id = R.drawable.oneclick_logo),
                contentDescription = "OneClick Internet Splash Logo",
                contentScale = ContentScale.Crop,
                modifier = Modifier
                    .size(136.dp)
                    .clip(shape)
                    .border(1.5.dp, Color(0xFF38BDF8).copy(alpha = 0.6f), shape)
            )
            Spacer(modifier = Modifier.height(20.dp))
            Text(
                text = buildAnnotatedString {
                    withStyle(SpanStyle(color = Color.White, fontWeight = FontWeight.ExtraBold)) {
                        append("ONE")
                    }
                    withStyle(SpanStyle(color = OneClickOrangeBright, fontWeight = FontWeight.ExtraBold)) {
                        append("CLICK")
                    }
                },
                fontSize = 30.sp,
                letterSpacing = 1.2.sp
            )
            Spacer(modifier = Modifier.height(4.dp))
            Text(
                text = "INTERNET BROADBAND",
                fontSize = 13.sp,
                fontWeight = FontWeight.Bold,
                color = Color(0xFF38BDF8),
                letterSpacing = 2.sp
            )
        }
    }
}
