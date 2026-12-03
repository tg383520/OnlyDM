package app.onlydm

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.res.Configuration
import android.content.ContentValues
import android.net.Uri
import android.provider.MediaStore
import android.webkit.WebResourceRequest
import android.webkit.WebResourceError
import android.net.ConnectivityManager
import android.net.Network
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import android.webkit.RenderProcessGoneDetail
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.drawable.ColorDrawable
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.os.Build
import android.os.Bundle
import android.util.Log
import android.app.AlertDialog
import android.app.DownloadManager
import android.os.Environment
import android.webkit.CookieManager
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.widget.Toast
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.window.OnBackInvokedCallback
import android.window.OnBackInvokedDispatcher

class MainActivity : Activity() {
    private lateinit var webView: WebView
    private var documentStartInstalled = false
    private var backCallback: OnBackInvokedCallback? = null
    private lateinit var container: FrameLayout
    private var fileCallback: ValueCallback<Array<Uri>>? = null
    private var fileParams: WebChromeClient.FileChooserParams? = null
    private val cameraUris = mutableListOf<Uri>()
    private var micRequest: PermissionRequest? = null
    private var pendingChat: String? = null
    private var pendingIsPreview = false
    private var dispatchTries = 0
    private var pendingSince = 0L
    private var renderRecoveries = 0
    private var webViewDestroyed = false
    private var failedUrl: String? = null
    private var errorView: View? = null
    private var netCallback: ConnectivityManager.NetworkCallback? = null
    private val handler = android.os.Handler(android.os.Looper.getMainLooper())
    private var detached = false
    private var detachedUrl: String? = null
    private var stoppedAt = 0L
    private val detachRunnable = Runnable { detachWebView() }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        NotifDiag.boot(this)
        pendingChat = chatNameOf(intent) ?: previewOf(intent)
        pendingIsPreview = chatNameOf(intent) == null && pendingChat != null
        pendingSince = android.os.SystemClock.elapsedRealtime()
        container = FrameLayout(this)
        setContentView(container)
        setupInsets(container)

        if ((applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0) {
            WebView.setWebContentsDebuggingEnabled(true)
        }
        setupWebView()

        registerNetworkCallback()

        if (Build.VERSION.SDK_INT >= 33) {
            backCallback = OnBackInvokedCallback { handleBack() }
            onBackInvokedDispatcher.registerOnBackInvokedCallback(
                OnBackInvokedDispatcher.PRIORITY_DEFAULT, backCallback!!
            )
        }

        if (savedInstanceState == null || pendingChat != null) {
            webView.loadUrl(START_URL)
        } else if (webView.restoreState(savedInstanceState) == null) {
            webView.loadUrl(START_URL)
        }
    }

    override fun onStart() {
        super.onStart()
        NotifDiag.log(this, "app", mapOf("e" to "visible"))
        handler.removeCallbacks(detachRunnable)
        if (detached) attachWebView()
    }

    override fun onStop() {
        super.onStop()
        NotifDiag.log(this, "app", mapOf("e" to "hidden"))
        DmListenerService.setViewing(this, null)
        stoppedAt = android.os.SystemClock.elapsedRealtime()
        handler.removeCallbacks(detachRunnable)
        handler.postDelayed(detachRunnable, BackgroundDetach.DELAY_MS)
    }

    // 백그라운드 60초 뒤 웹뷰를 비워 인스타 실시간 연결을 끊는다. ChatLookup은 화면 없는 웹뷰를 쓴다.
    private fun detachWebView() {
        if (detached || isDestroyed || webViewDestroyed) return
        val hidden = android.os.SystemClock.elapsedRealtime() - stoppedAt
        val url = webView.url
        if (!BackgroundDetach.shouldDetach(hidden, url)) return
        detachedUrl = url
        detached = true
        NotifDiag.log(this, "web", mapOf("e" to "detach"))
        failedUrl = null
        errorView?.visibility = View.GONE
        ChatLookup.clearLive(webView)
        webView.loadUrl(BackgroundDetach.BLANK_URL)
    }

    private fun attachWebView() {
        detached = false
        NotifDiag.log(this, "web", mapOf("e" to "reattach"))
        pendingSince = android.os.SystemClock.elapsedRealtime()
        dispatchTries = 0
        ChatLookup.setLive(webView)
        webView.loadUrl(BackgroundDetach.restoreUrl(detachedUrl))
        detachedUrl = null
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun setupWebView() {
        webView = WebView(this)
        ChatLookup.setLive(webView)
        container.addView(
            webView,
            FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        )
        webView.settings.javaScriptEnabled = true
        webView.settings.domStorageEnabled = true
        CookieManager.getInstance().setAcceptCookie(true)
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true)

        RemoteRules.refreshOnce(this)
        documentStartInstalled = installDocumentStart()
        installBridge()

        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                if (!request.isForMainFrame) return false
                val uri = request.url
                val target = externalTarget(uri) ?: return false // instagram 계열: 웹뷰가 로드, 경로 판단은 guard
                openExternal(target)
                return true
            }

            override fun doUpdateVisitedHistory(view: WebView, url: String?, isReload: Boolean) {
                view.evaluateJavascript(CHECK_JS) { raw ->
                    if (raw == "\"block\"") view.evaluateJavascript(REVERT_JS, null)
                }
            }

            override fun onPageFinished(view: WebView, url: String?) {
                CookieManager.getInstance().flush()
                if (detached) return
                if (!documentStartInstalled) injectScripts(view)
                syncBackground()
                dispatchTries = 0
                renderRecoveries = 0
                dispatchPendingChat()
            }

            // 렌더러가 죽어도 앱은 죽지 않는다. 죽은 웹뷰를 버리고 새 웹뷰로 DM 목록을 다시 연다.
            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                val action = LookupPlan.renderGoneAction(view === webView, isDestroyed, renderRecoveries)
                Log.w(TAG, "render process gone: $action")
                if (action == LookupPlan.Recovery.RELOAD) {
                    renderRecoveries++
                    ChatLookup.clearLive(view)
                    container.removeView(view)
                    view.destroy()
                    detached = false
                    detachedUrl = null
                    setupWebView()
                    webView.loadUrl(START_URL)
                } else {
                    // 복구하지 않는 경우에도 죽은 웹뷰는 정리한다. 현재 웹뷰면 빈 화면이 남지 않도록 화면을 닫는다.
                    val current = view === webView
                    ChatLookup.clearLive(view)
                    container.removeView(view)
                    view.destroy()
                    if (current) {
                        webViewDestroyed = true
                        if (!isDestroyed) finish()
                    }
                }
                return true
            }

            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                if (!LookupPlan.showErrorScreen(request.isForMainFrame)) return
                failedUrl = request.url.toString()
                showErrorScreen()
            }

            override fun onPageStarted(view: WebView, url: String?, favicon: Bitmap?) {
                errorView?.visibility = View.GONE
                if (detached) return
                // 로그에 URL을 남기지 않는다(쿼리·쿠키 보호).
                if (!documentStartInstalled) injectScripts(view)
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onPermissionRequest(request: PermissionRequest) {
                runOnUiThread { handleMicRequest(request) }
            }

            override fun onPermissionRequestCanceled(request: PermissionRequest) {
                runOnUiThread { if (micRequest === request) micRequest = null }
            }

            override fun onShowFileChooser(
                view: WebView,
                callback: ValueCallback<Array<Uri>>,
                params: FileChooserParams
            ): Boolean {
                finishChooser(null) // 이전 요청이 남아 있으면 null로 닫는다
                fileCallback = callback
                fileParams = params
                return try {
                    if (params.isCaptureEnabled) {
                        if (Build.VERSION.SDK_INT < 29) {
                            // API 28 이하는 카메라 저장 미지원(spec R2): 조용히 다른 동작을 하지 않는다.
                            finishChooser(null)
                            Toast.makeText(
                                this@MainActivity,
                                "이 기기에서는 카메라 바로 찍기를 지원하지 않아요",
                                Toast.LENGTH_SHORT
                            ).show()
                            return true
                        }
                        val shot = createCameraIntents(arrayOf("image/*")).firstOrNull()
                        if (shot != null) {
                            @Suppress("DEPRECATION")
                            startActivityForResult(shot, REQ_FILE)
                            return true
                        }
                    }
                    val base = params.createIntent() // acceptTypes, 다중 선택 반영
                    val chooser = Intent(Intent.ACTION_CHOOSER)
                        .putExtra(Intent.EXTRA_INTENT, base)
                    val extras = createCameraIntents(params.acceptTypes)
                    if (extras.isNotEmpty()) {
                        chooser.putExtra(Intent.EXTRA_INITIAL_INTENTS, extras.toTypedArray())
                    }
                    @Suppress("DEPRECATION")
                    startActivityForResult(chooser, REQ_FILE)
                    true
                } catch (e: Exception) {
                    Log.w(TAG, "file chooser failed: ${e.javaClass.simpleName}")
                    finishChooser(null)
                    true
                }
            }
        }

        webView.setOnLongClickListener {
            if (Build.VERSION.SDK_INT < 29) return@setOnLongClickListener false
            val r = webView.hitTestResult
            if (r.type != WebView.HitTestResult.IMAGE_TYPE &&
                r.type != WebView.HitTestResult.SRC_IMAGE_ANCHOR_TYPE
            ) return@setOnLongClickListener false
            val url = r.extra
            if (!SaveUrl.isAllowed(url)) return@setOnLongClickListener false
            AlertDialog.Builder(this)
                .setItems(arrayOf("사진 저장")) { _, _ -> savePhoto(url!!) }
                .show()
            true
        }
    }

    private fun handleMicRequest(request: PermissionRequest) {
        finishMic(false) // 대기 중인 요청이 있으면 거부한다(동시에 하나만)
        if (isDestroyed) { request.deny(); return }
        val held = checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) ==
            android.content.pm.PackageManager.PERMISSION_GRANTED
        when (MicPermission.decide(request.origin?.toString(), request.resources, held)) {
            MicPermission.Decision.GRANT -> request.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE))
            MicPermission.Decision.ASK -> {
                micRequest = request
                requestPermissions(arrayOf(android.Manifest.permission.RECORD_AUDIO), REQ_MIC)
            }
            MicPermission.Decision.DENY -> request.deny()
        }
    }

    private fun finishMic(grant: Boolean) {
        val r = micRequest ?: return
        micRequest = null
        try {
            if (grant) r.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE)) else r.deny()
        } catch (e: Exception) {
            Log.w(TAG, "mic request failed: ${e.javaClass.simpleName}")
        }
    }

    private fun showErrorScreen() {
        val v = errorView ?: OfflineView.build(this) { retryFailed() }.apply {
            container.addView(this, FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
            errorView = this
        }
        v.visibility = View.VISIBLE
        v.bringToFront()
    }

    private fun retryFailed() {
        val url = failedUrl ?: return
        failedUrl = null
        webView.loadUrl(url)
    }

    private fun registerNetworkCallback() {
        val cm = getSystemService(CONNECTIVITY_SERVICE) as? ConnectivityManager ?: return
        val cb = object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) {
                runOnUiThread { if (!isDestroyed && failedUrl != null) retryFailed() }
            }
        }
        try {
            cm.registerDefaultNetworkCallback(cb)
            netCallback = cb
        } catch (e: RuntimeException) {
            Log.w(TAG, "network callback failed: ${e.javaClass.simpleName}")
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        val byName = chatNameOf(intent)
        val name = byName ?: previewOf(intent) ?: return
        pendingChat = name
        pendingIsPreview = byName == null
        pendingSince = android.os.SystemClock.elapsedRealtime()
        dispatchTries = 0
        dispatchPendingChat()
    }

    private fun chatNameOf(i: Intent?): String? =
        i?.getStringExtra(DmListenerService.EXTRA_CHAT)?.takeIf { it.isNotBlank() }

    private fun previewOf(i: Intent?): String? =
        i?.getStringExtra(DmListenerService.EXTRA_PREVIEW)?.takeIf { it.isNotBlank() }

    // 받은편지함이 떠 있으면 JS 함수를 부르고 이름을 비운다. 아니면 받은편지함으로 가거나 잠시 뒤 다시 본다(이름은 로그에 남기지 않는다).
    private fun dispatchPendingChat() {
        val name = pendingChat ?: return
        if (detached) return // 다시 열린 페이지의 onPageFinished가 이어서 부른다
        webView.evaluateJavascript(PAGE_JS) { raw ->
            if (pendingChat != name) return@evaluateJavascript
            val urlInbox = webView.url?.contains("/direct/inbox") == true
            val elapsed = android.os.SystemClock.elapsedRealtime() - pendingSince
            when (LookupPlan.dispatchDecision(raw == "\"inbox\"", urlInbox, dispatchTries, elapsed)) {
                LookupPlan.Dispatch.OPEN -> {
                    pendingChat = null
                    webView.evaluateJavascript(if (pendingIsPreview) OpenChatJs.buildPreview(name) else OpenChatJs.build(name), null)
                }
                LookupPlan.Dispatch.LOAD_START -> {
                    dispatchTries++
                    webView.loadUrl(START_URL) // 로드가 끝나면 onPageFinished가 다시 부른다
                }
                LookupPlan.Dispatch.WAIT_RETRY -> {
                    dispatchTries++
                    webView.postDelayed({ dispatchPendingChat() }, 500)
                }
                LookupPlan.Dispatch.WAIT_FREE -> webView.postDelayed({ dispatchPendingChat() }, 500)
                LookupPlan.Dispatch.GIVE_UP -> pendingChat = null
            }
        }
    }

    @Suppress("DEPRECATION")
    private fun setupInsets(container: FrameLayout) {
        val night = (resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) ==
            Configuration.UI_MODE_NIGHT_YES
        window.setBackgroundDrawable(ColorDrawable(if (night) Color.BLACK else Color.WHITE))

        if (Build.VERSION.SDK_INT >= 30) {
            val mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS or
                WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
            window.insetsController?.setSystemBarsAppearance(if (night) 0 else mask, mask)
        }

        container.setOnApplyWindowInsetsListener { v, insets ->
            if (Build.VERSION.SDK_INT >= 30) {
                val i = insets.getInsets(
                    WindowInsets.Type.systemBars() or
                        WindowInsets.Type.displayCutout() or
                        WindowInsets.Type.ime()
                )
                v.setPadding(i.left, i.top, i.right, i.bottom)
                WindowInsets.CONSUMED
            } else {
                v.setPadding(
                    insets.systemWindowInsetLeft,
                    insets.systemWindowInsetTop,
                    insets.systemWindowInsetRight,
                    insets.systemWindowInsetBottom
                )
                insets.consumeSystemWindowInsets()
            }
        }
        container.requestApplyInsets()
    }

    private val bgJs = "(function(){var b=document.body;var c=b?getComputedStyle(b).backgroundColor:'';" +
        "if(!c||c==='rgba(0, 0, 0, 0)'||c==='transparent'){c=getComputedStyle(document.documentElement).backgroundColor;}return c;})()"

    private fun syncBackground() {
        webView.evaluateJavascript(bgJs) { raw ->
            val color = CssColor.parse(CssColor.unquote(raw)) ?: return@evaluateJavascript
            val opaque = color or (0xFF shl 24)
            container.setBackgroundColor(opaque)
            window.setBackgroundDrawable(ColorDrawable(opaque))
            if (Build.VERSION.SDK_INT >= 30) {
                val mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS or
                    WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
                val light = CssColor.luminance(opaque) > 0.5
                window.insetsController?.setSystemBarsAppearance(if (light) mask else 0, mask)
            }
        }
    }

    override fun onResume() {
        super.onResume()
        syncBackground()
        webView.evaluateJavascript(REFRESH_JS, null)
    }

    private fun installBridge() {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return
        try {
            WebViewCompat.addWebMessageListener(
                webView, "onlydmNative", setOf(BRIDGE_ORIGIN)
            ) { _, message, sourceOrigin, isMainFrame, replyProxy ->
                if (!isMainFrame || sourceOrigin.toString() != BRIDGE_ORIGIN) return@addWebMessageListener
                when (val cmd = BridgeCommand.parse(message.data)) {
                    is Command.Status -> replyProxy.postMessage(statusJson())
                    is Command.Open -> openSetting(cmd.target)
                    is Command.SetNotify ->
                        getSharedPreferences(DmListenerService.PREFS, MODE_PRIVATE).edit()
                            .putBoolean(DmListenerService.KEY_ENABLED, cmd.on).apply()
                    is Command.Viewing -> DmListenerService.setViewing(this, cmd.chat)
                    null -> Unit
                }
            }
        } catch (e: RuntimeException) {
            Log.w(TAG, "bridge failed: ${e.javaClass.simpleName}")
        }
    }

    private fun listenerGranted(): Boolean {
        val nm = getSystemService(NOTIFICATION_SERVICE) as android.app.NotificationManager
        if (Build.VERSION.SDK_INT >= 27) return nm.isNotificationListenerAccessGranted(listenerComponent())
        val flat = android.provider.Settings.Secure.getString(contentResolver, "enabled_notification_listeners")
        return flat?.split(":")?.any { it == listenerComponent().flattenToString() } == true
    }

    private fun listenerComponent() = android.content.ComponentName(this, DmListenerService::class.java)

    private fun ignoringBattery(pkg: String): Boolean =
        (getSystemService(POWER_SERVICE) as android.os.PowerManager).isIgnoringBatteryOptimizations(pkg)

    private fun statusJson(): String {
        val prefs = getSharedPreferences(DmListenerService.PREFS, MODE_PRIVATE)
        val nm = getSystemService(NOTIFICATION_SERVICE) as android.app.NotificationManager
        return org.json.JSONObject()
            .put("notifyEnabled", prefs.getBoolean(DmListenerService.KEY_ENABLED, true))
            .put("listenerGranted", listenerGranted())
            .put("appNotifGranted", nm.areNotificationsEnabled())
            .put("chromeChannelSeen", prefs.getString(DmListenerService.KEY_CHANNEL, null) != null)
            .put("batteryAppUnrestricted", ignoringBattery(packageName))
            .put("batteryChromeUnrestricted", ignoringBattery(CHROME_PKG))
            .put("chromeLastSeen", prefs.getLong(DmListenerService.KEY_LAST_SEEN, 0L))
            .toString()
    }

    private fun tryStart(vararg intents: Intent) {
        for (i in intents) {
            try {
                startActivity(i)
                return
            } catch (e: android.content.ActivityNotFoundException) {
                continue
            } catch (e: SecurityException) {
                continue
            } catch (e: Exception) {
                Log.w(TAG, "open failed: ${e.javaClass.simpleName}")
                return
            }
        }
        Log.w(TAG, "open failed: no activity")
    }

    private fun openSetting(target: String) {
        val prefs = getSharedPreferences(DmListenerService.PREFS, MODE_PRIVATE)
        val intent: Intent = when (target) {
            "listener" ->
                if (Build.VERSION.SDK_INT >= 30) {
                    Intent(android.provider.Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS)
                        .putExtra(
                            android.provider.Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME,
                            listenerComponent().flattenToString()
                        )
                } else Intent(android.provider.Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)
            "appNotif" -> {
                val nm = getSystemService(NOTIFICATION_SERVICE) as android.app.NotificationManager
                if (Build.VERSION.SDK_INT >= 33 && !nm.areNotificationsEnabled()) {
                    requestPermissions(arrayOf("android.permission.POST_NOTIFICATIONS"), REQ_NOTIF)
                    return
                }
                Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                    .putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, packageName)
            }
            "chromeChannel" -> {
                val ch = prefs.getString(DmListenerService.KEY_CHANNEL, null)
                if (ch != null) {
                    Intent(android.provider.Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS)
                        .putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, CHROME_PKG)
                        .putExtra(android.provider.Settings.EXTRA_CHANNEL_ID, ch)
                } else {
                    Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                        .putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, CHROME_PKG)
                }
            }
            "chromeInstagram" -> {
                val view = Intent(Intent.ACTION_VIEW, Uri.parse("https://www.instagram.com/"))
                    .addCategory(Intent.CATEGORY_BROWSABLE)
                try {
                    startActivity(Intent(view).setPackage(CHROME_PKG))
                } catch (e: android.content.ActivityNotFoundException) {
                    try { startActivity(view) } catch (e2: Exception) { Log.w(TAG, "open failed") }
                } catch (e: Exception) {
                    Log.w(TAG, "open failed: ${e.javaClass.simpleName}")
                }
                return
            }
            "batteryApp" -> {
                tryStart(
                    Intent(android.provider.Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS)
                        .setData(Uri.parse("package:$packageName")),
                    Intent(android.provider.Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS),
                    Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS)
                        .setData(Uri.parse("package:$packageName"))
                )
                return
            }
            "batteryChrome" -> {
                tryStart(
                    Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS)
                        .setData(Uri.parse("package:$CHROME_PKG")),
                    Intent(android.provider.Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
                )
                return
            }
            else -> return
        }
        try {
            startActivity(intent)
        } catch (e: Exception) {
            Log.w(TAG, "open failed: ${e.javaClass.simpleName}")
        }
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == REQ_NOTIF) webView.evaluateJavascript(REFRESH_JS, null)
        if (requestCode == REQ_MIC) {
            finishMic(grantResults.isNotEmpty() && grantResults[0] == android.content.pm.PackageManager.PERMISSION_GRANTED)
        }
    }

    private fun installDocumentStart(): Boolean = InjectBundle.installDocumentStart(this, webView)

    private fun injectScripts(view: WebView) = InjectBundle.inject(this, view)

    // 외부로 열어야 하면 실제 목적지(Uri), instagram 계열이면 null. 목적지가 http/https가 아니면 빈 Uri.
    private fun externalTarget(uri: Uri): Uri? {
        val host = uri.host?.lowercase() ?: return Uri.EMPTY
        if (host == "l.instagram.com") {
            val u = uri.getQueryParameter("u") ?: return Uri.EMPTY
            return Uri.parse(u)
        }
        if (host in INSTAGRAM_HOSTS) return null
        return uri
    }

    private fun openExternal(target: Uri) {
        val scheme = target.scheme?.lowercase()
        if (scheme != "http" && scheme != "https") return
        val intent = Intent(Intent.ACTION_VIEW, target).addCategory(Intent.CATEGORY_BROWSABLE)
        try {
            startActivity(intent)
        } catch (e: android.content.ActivityNotFoundException) {
            Log.w(TAG, "no browser")
        }
    }

    // 쿠키 헤더 없이 DownloadManager로 Download/OnlyDM에 저장한다.
    private fun savePhoto(url: String) {
        try {
            val req = DownloadManager.Request(Uri.parse(url))
                .setTitle("OnlyDM")
                .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                .setDestinationInExternalPublicDir(
                    Environment.DIRECTORY_DOWNLOADS, "OnlyDM/OnlyDM_${System.currentTimeMillis()}.jpg"
                )
            (getSystemService(DOWNLOAD_SERVICE) as DownloadManager).enqueue(req)
        } catch (e: Exception) {
            Log.w(TAG, "save failed: ${e.javaClass.simpleName}")
        }
    }

    // API 29 이상에서만 카메라 항목을 만든다. MediaStore에 빈 항목을 먼저 만들어 EXTRA_OUTPUT으로 넘긴다.
    private fun createCameraIntents(acceptTypes: Array<String>?): List<Intent> {
        if (Build.VERSION.SDK_INT < 29) return emptyList()
        val types = acceptTypes?.filter { it.isNotBlank() } ?: emptyList()
        val wantImage = types.isEmpty() || types.any { it.startsWith("image") || it == "*/*" }
        val wantVideo = types.isEmpty() || types.any { it.startsWith("video") || it == "*/*" }
        val result = mutableListOf<Intent>()
        try {
            val stamp = System.currentTimeMillis()
            if (wantImage) {
                val v = ContentValues().apply {
                    put(MediaStore.MediaColumns.DISPLAY_NAME, "OnlyDM_$stamp.jpg")
                    put(MediaStore.MediaColumns.MIME_TYPE, "image/jpeg")
                    put(MediaStore.MediaColumns.RELATIVE_PATH, "Pictures/OnlyDM")
                }
                val uri = contentResolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v)
                if (uri != null) {
                    cameraUris.add(uri)
                    result.add(cameraIntent(MediaStore.ACTION_IMAGE_CAPTURE, uri))
                }
            }
            if (wantVideo) {
                val v = ContentValues().apply {
                    put(MediaStore.MediaColumns.DISPLAY_NAME, "OnlyDM_$stamp.mp4")
                    put(MediaStore.MediaColumns.MIME_TYPE, "video/mp4")
                    put(MediaStore.MediaColumns.RELATIVE_PATH, "Movies/OnlyDM")
                }
                val uri = contentResolver.insert(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, v)
                if (uri != null) {
                    cameraUris.add(uri)
                    result.add(cameraIntent(MediaStore.ACTION_VIDEO_CAPTURE, uri))
                }
            }
        } catch (e: Exception) {
            Log.w(TAG, "camera item failed: ${e.javaClass.simpleName}")
        }
        return result
    }

    private fun cameraIntent(action: String, output: Uri): Intent =
        Intent(action)
            .putExtra(MediaStore.EXTRA_OUTPUT, output)
            .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION)

    // 콜백은 한 번만 호출하고, 쓰지 않은 카메라 빈 항목은 지운다.
    private fun finishChooser(uris: Array<Uri>?) {
        val cb = fileCallback
        fileCallback = null
        fileParams = null
        val used = uris?.toSet() ?: emptySet()
        for (u in cameraUris) {
            if (u in used) continue
            try {
                contentResolver.delete(u, null, null)
            } catch (e: Exception) {
                Log.w(TAG, "camera cleanup failed: ${e.javaClass.simpleName}")
            }
        }
        cameraUris.clear()
        try {
            cb?.onReceiveValue(uris)
        } catch (e: Exception) {
            Log.w(TAG, "file callback failed: ${e.javaClass.simpleName}")
        }
    }

    private fun cameraResultSize(u: Uri): Long = try {
        contentResolver.openAssetFileDescriptor(u, "r")?.use { it.length } ?: 0L
    } catch (e: Exception) {
        0L
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        if (requestCode != REQ_FILE) {
            @Suppress("DEPRECATION")
            super.onActivityResult(requestCode, resultCode, data)
            return
        }
        var uris: Array<Uri>? = null
        try {
            if (resultCode == RESULT_OK) {
                val picked = mutableListOf<Uri>()
                data?.data?.let { picked.add(it) }
                val clip = data?.clipData
                if (clip != null) {
                    for (i in 0 until clip.itemCount) {
                        clip.getItemAt(i).uri?.let { if (it !in picked) picked.add(it) }
                    }
                }
                uris = if (picked.isEmpty()) null else picked.toTypedArray()
                if (uris == null || uris.isEmpty()) {
                    // 카메라 촬영: 데이터 없이 EXTRA_OUTPUT 항목에 저장된다. 내용이 있는 항목만 쓴다.
                    val shot = cameraUris.filter { cameraResultSize(it) > 0L }
                    uris = if (shot.isEmpty()) null else shot.toTypedArray()
                }
            }
        } catch (e: Exception) {
            Log.w(TAG, "file result failed: ${e.javaClass.simpleName}")
            uris = null
        }
        finishChooser(uris)
    }

    override fun onDestroy() {
        handler.removeCallbacks(detachRunnable)
        netCallback?.let {
            try {
                (getSystemService(CONNECTIVITY_SERVICE) as ConnectivityManager).unregisterNetworkCallback(it)
            } catch (e: RuntimeException) {
                Log.w(TAG, "network callback unregister failed: ${e.javaClass.simpleName}")
            }
        }
        netCallback = null
        ChatLookup.clearLive(webView)
        finishChooser(null)
        finishMic(false)
        if (!webViewDestroyed) {
            (webView.parent as? android.view.ViewGroup)?.removeView(webView)
            webView.destroy()
        }
        super.onDestroy()
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        if (!detached) webView.saveState(outState)
    }

    override fun onPause() {
        super.onPause()
        CookieManager.getInstance().flush()
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        handleBack()
    }

    private fun handleBack() {
        webView.evaluateJavascript(CLOSE_OVERLAY_JS) { result ->
            if (result == "\"1\"") return@evaluateJavascript
            val list = webView.copyBackForwardList()
            val prev = if (list.currentIndex > 0) list.getItemAtIndex(list.currentIndex - 1)?.url else null
            when (BackPlan.decide(webView.url, prev)) {
                // webView.goBack() skips entries pushed by script clicks (no user activation);
                // JS history.back() is not affected by that intervention.
                BackPlan.Action.GO_BACK -> webView.evaluateJavascript("history.back()", null)
                BackPlan.Action.LOAD_INBOX -> webView.loadUrl(LookupPlan.INBOX_URL)
                BackPlan.Action.MINIMIZE -> moveTaskToBack(true)
            }
        }
    }

    companion object {
        private const val TAG = "OnlyDM"
        private const val REQ_FILE = 1301
        private const val REQ_NOTIF = 1302
        private const val REQ_MIC = 1303
        private const val BRIDGE_ORIGIN = "https://www.instagram.com"
        private const val CHROME_PKG = "com.android.chrome"
        private const val REFRESH_JS =
            "window.__onlydm&&window.__onlydm.refreshNotifyStatus&&window.__onlydm.refreshNotifyStatus()"
        // 합치는 순서는 inject/bundle-order.json (assets)에 있고 inject/bundle.test.js가 같은 파일을 쓴다.
        private val INSTAGRAM_HOSTS = setOf(
            "instagram.com", "www.instagram.com", "m.instagram.com", "accountscenter.instagram.com"
        )
        private const val CHECK_JS = "window.__onlydm&&window.__onlydm.check?" +
            "window.__onlydm.check(location.href):'allow'"
        private const val REVERT_JS = "window.__onlydm&&window.__onlydm.revert&&window.__onlydm.revert()"
        private const val CLOSE_OVERLAY_JS =
            "(window.__onlydm&&window.__onlydm.closeOverlay&&window.__onlydm.closeOverlay())?'1':'0'"
        private const val PAGE_JS = "document.documentElement.getAttribute('data-onlydm-page')"
        private const val START_URL = "https://www.instagram.com/direct/inbox/"
    }
}
