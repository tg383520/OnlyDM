package app.onlydm

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.res.Configuration
import android.net.Uri
import android.webkit.WebResourceRequest
import android.webkit.WebResourceError
import android.net.ConnectivityManager
import android.net.Network
import android.view.View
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
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.window.OnBackInvokedCallback
import android.window.OnBackInvokedDispatcher

class MainActivity : Activity() {
    private lateinit var webView: WebView
    private var documentStartInstalled = false
    private var documentStartHandler: androidx.webkit.ScriptHandler? = null
    private var defaultUserAgent: String = ""
    private var backCallback: OnBackInvokedCallback? = null
    private lateinit var container: FrameLayout
    private val fileChooser = FileChooser(this)
    private val notifySettings = NotifySettings(this)
    private val nav = ChatNavigator(this, { webView }, { detached })
    private var micRequest: PermissionRequest? = null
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
    private var appVisible = false
    private val stories by lazy {
        StoryCoordinator(
            this, container, { webView }, { detached }, { isDestroyed }, { webViewDestroyed }, { appVisible }, PAGE_STATE_JS
        )
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        NotifDiag.boot(this)
        DirectPush.start(this)
        nav.initFrom(intent)
        container = FrameLayout(this)
        setContentView(container)
        setupInsets(container)

        if ((applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0) {
            WebView.setWebContentsDebuggingEnabled(true)
        }
        setupWebView()

        registerNetworkCallback()

        if (Build.VERSION.SDK_INT >= 33) {
            val cb = OnBackInvokedCallback { nav.handleBack() }
            backCallback = cb
            onBackInvokedDispatcher.registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, cb)
        }

        if (savedInstanceState == null || nav.pending != null) {
            webView.loadUrl(START_URL)
        } else if (webView.restoreState(savedInstanceState) == null) {
            webView.loadUrl(START_URL)
        }
    }

    override fun onStart() {
        super.onStart()
        NotifDiag.log(this, "app", mapOf("e" to "visible"))
        appVisible = true
        DmListenerService.setAppVisible(true)
        handler.removeCallbacks(detachRunnable)
        if (detached) attachWebView()
    }

    override fun onStop() {
        super.onStop()
        NotifDiag.log(this, "app", mapOf("e" to "hidden"))
        appVisible = false
        DmListenerService.setAppVisible(false)
        stories.stop()
        DmListenerService.setViewing(this, null)
        stoppedAt = android.os.SystemClock.elapsedRealtime()
        handler.removeCallbacks(detachRunnable)
        handler.postDelayed(detachRunnable, BackgroundDetach.DELAY_MS)
    }

    // 백그라운드 60초 뒤 웹뷰를 비워 인스타 실시간 연결을 끊는다.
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
        webView.loadUrl(BackgroundDetach.BLANK_URL)
    }

    private fun attachWebView() {
        detached = false
        NotifDiag.log(this, "web", mapOf("e" to "reattach"))
        nav.restartWait()
        if (currentNotifyMode() == DmNotifLogic.MODE_DIRECT) {
            documentStartInstalled = installDocumentStart()
        }
        // 번호로 열 알림이 있으면 목록부터 연다(대화를 그 위에 올려야 뒤로가기가 목록으로 간다).
        webView.loadUrl(if (nav.pending?.thread != null) START_URL else BackgroundDetach.restoreUrl(detachedUrl))
        detachedUrl = null
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun setupWebView() {
        webView = WebView(this)
        container.addView(
            webView,
            FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        )
        webView.settings.javaScriptEnabled = true
        webView.settings.domStorageEnabled = true
        defaultUserAgent = webView.settings.userAgentString
        webView.settings.userAgentString = PushProtocol.userAgentForMode(defaultUserAgent, currentNotifyMode())
        // R5: the page never needs content:// URIs (file picks go through onShowFileChooser),
        // so close that read path off.
        webView.settings.allowContentAccess = false
        CookieManager.getInstance().apply {
            setAcceptCookie(true)
            // R5: Instagram login uses first-party cookies only; block third-party trackers.
            setAcceptThirdPartyCookies(webView, false)
        }

        RemoteRules.refreshOnce(this)
        UpdateCheck.checkOnce(this) {
            runOnUiThread {
                if (pageLoaded && !detached && !isDestroyed && !webViewDestroyed) pushUpdate(webView)
            }
        }
        documentStartInstalled = installDocumentStart()
        installBridge()

        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                if (!request.isForMainFrame) return false
                val uri = request.url
                // 인스타 호스트의 http:// 는 https 로 바꿔 다시 연다.
                LookupPlan.httpsUpgrade(uri.toString())?.let { view.loadUrl(it); return true }
                val target = externalTarget(uri) ?: return false // instagram 계열: 웹뷰가 로드, 경로 판단은 guard
                openExternal(target)
                return true
            }

            override fun doUpdateVisitedHistory(view: WebView, url: String?, isReload: Boolean) {
                view.evaluateJavascript(CHECK_JS) { raw ->
                    if (raw == "\"block\"") view.evaluateJavascript(REVERT_JS, null)
                }
                DmListenerService.checkAccount(this@MainActivity)
                stories.maybeRead()
                // 목록·대화 사이 이동은 SPA라 여기서 본다.
                if (appVisible) DmListenerService.onThreadShown(this@MainActivity, url)
            }

            override fun onPageFinished(view: WebView, url: String?) {
                CookieManager.getInstance().flush()
                if (detached) return
                DmListenerService.checkAccount(this@MainActivity)
                if (!documentStartInstalled) injectScripts(view)
                else if (currentNotifyMode() == DmNotifLogic.MODE_DIRECT) documentStartInstalled = installDocumentStart()
                syncBackground()
                nav.resetTries()
                renderRecoveries = 0
                nav.dispatchPendingChat()
                stories.maybeRead()
                pageLoaded = true
                pushUpdate(view)
            }

            // 렌더러가 죽어도 앱은 죽지 않는다. 죽은 웹뷰를 버리고 새 웹뷰로 DM 목록을 다시 연다.
            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                val current = view === webView
                val action = LookupPlan.renderGoneAction(current, isDestroyed, renderRecoveries)
                Log.w(TAG, "render process gone: $action")
                if (current) documentStartHandler = null
                container.removeView(view)
                view.destroy()
                if (action == LookupPlan.Recovery.RELOAD) {
                    renderRecoveries++
                    detached = false
                    detachedUrl = null
                    setupWebView()
                    webView.loadUrl(START_URL)
                } else if (current) {
                    // 복구하지 않는 경우에도 현재 웹뷰면 빈 화면이 남지 않도록 화면을 닫는다.
                    webViewDestroyed = true
                    if (!isDestroyed) finish()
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
                return fileChooser.show(callback, params)
            }
        }

        webView.setOnLongClickListener {
            if (Build.VERSION.SDK_INT < 29) return@setOnLongClickListener false
            val r = webView.hitTestResult
            if (r.type != WebView.HitTestResult.IMAGE_TYPE &&
                r.type != WebView.HitTestResult.SRC_IMAGE_ANCHOR_TYPE
            ) return@setOnLongClickListener false
            val url = r.extra
            if (url == null || !SaveUrl.isAllowed(url)) return@setOnLongClickListener false
            AlertDialog.Builder(this)
                .setItems(arrayOf("사진 저장")) { _, _ -> savePhoto(url) }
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
        // 허용 origin의 https 주소만 다시 열고, 아니면 DM 목록.
        webView.loadUrl(BackgroundDetach.restoreUrl(url))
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

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        nav.onNewIntent(intent)
    }

    private fun syncBackground() {
        webView.evaluateJavascript(BG_JS) { raw ->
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
        DmListenerService.checkAccount(this)
        DmListenerService.cancelGeneric(this)
        DmListenerService.onThreadShown(this, webView.url)
        syncBackground()
        webView.evaluateJavascript(REFRESH_JS, null)
        stories.maybeRead()
    }

    // 새 버전이 있으면 JSON 문자열 인자로 시트를 띄운다(페이지가 인박스를 기다리고, 열려 있으면 무시한다).
    @Volatile private var pageLoaded = false

    private fun pushUpdate(view: WebView) {
        val json = UpdateCheck.pending(this) ?: return
        view.evaluateJavascript(
            "window.__onlydm&&window.__onlydm.showUpdate&&window.__onlydm.showUpdate(JSON.parse(${org.json.JSONObject.quote(json)}))", null
        )
    }

    private fun installBridge() {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return
        try {
            WebViewCompat.addWebMessageListener(
                webView, "onlydmNative", setOf(BRIDGE_ORIGIN)
            ) { _, message, sourceOrigin, isMainFrame, replyProxy ->
                if (!isMainFrame || sourceOrigin.toString() != BRIDGE_ORIGIN) return@addWebMessageListener
                when (val cmd = BridgeCommand.parse(message.data)) {
                    is Command.Status -> replyProxy.postMessage(notifySettings.statusJson())
                    is Command.Open ->
                        if (cmd.target == "update") runOnUiThread { openExternal(Uri.parse(UpdateCheck.APK_URL)) }
                        else notifySettings.open(cmd.target)
                    is Command.SkipUpdate -> UpdateCheck.skip(this, cmd.version)
                    is Command.SetNotify -> {
                        notifySettings.apply(cmd)
                        if (cmd.on) DirectPush.start(this) else DirectPush.stop(this)
                    }
                    is Command.SetNotifyMode -> {
                        val action = notifySettings.apply(cmd)
                        if (action != ModeAction.NONE) {
                            if (action == ModeAction.LEAVE_DIRECT) DirectPush.unsubscribe(this)
                            val mode = if (action == ModeAction.ENTER_DIRECT) DmNotifLogic.MODE_DIRECT else DmNotifLogic.MODE_SIMPLE
                            runOnUiThread {
                                if (isDestroyed || webViewDestroyed) return@runOnUiThread
                                webView.settings.userAgentString = PushProtocol.userAgentForMode(defaultUserAgent, mode)
                                documentStartInstalled = installDocumentStart()
                                webView.reload()
                            }
                        }
                    }
                    is Command.SetupDone -> notifySettings.apply(cmd)
                    is Command.DirectGuideDone -> notifySettings.apply(cmd)
                    is Command.PushSubscribe -> {
                        DirectPush.subscribe(this, cmd.key) { sub ->
                            runOnUiThread {
                                if (isDestroyed || webViewDestroyed) return@runOnUiThread
                                if (currentNotifyMode() == DmNotifLogic.MODE_DIRECT) {
                                    documentStartInstalled = installDocumentStart()
                                }
                                val resp = org.json.JSONObject().put("type", "pushSubscribe")
                                if (cmd.reqId != null) resp.put("reqId", cmd.reqId)
                                if (sub != null) {
                                    resp.put("ok", true)
                                        .put("endpoint", sub.endpoint)
                                        .put("p256dh", sub.p256dh)
                                        .put("auth", sub.auth)
                                } else {
                                    resp.put("ok", false)
                                }
                                replyProxy.postMessage(resp.toString())
                            }
                        }
                    }
                    is Command.PushUnsubscribe -> DirectPush.unsubscribe(this) {
                        runOnUiThread {
                            if (isDestroyed || webViewDestroyed) return@runOnUiThread
                            if (currentNotifyMode() == DmNotifLogic.MODE_DIRECT) {
                                documentStartInstalled = installDocumentStart()
                            }
                        }
                    }
                    is Command.StoryOn -> runOnUiThread { stories.maybeRead() }
                    is Command.Viewing -> DmListenerService.setViewing(this, cmd.chat)
                    null -> Unit
                }
            }
        } catch (e: RuntimeException) {
            Log.w(TAG, "bridge failed: ${e.javaClass.simpleName}")
        }
    }


    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        when (requestCode) {
            NotifySettings.REQ_NOTIF -> webView.evaluateJavascript(REFRESH_JS, null)
            REQ_MIC -> finishMic(
                grantResults.isNotEmpty() && grantResults[0] == android.content.pm.PackageManager.PERMISSION_GRANTED
            )
        }
    }

    private fun currentNotifyMode(): String = DmNotifLogic.parseNotifyMode(
        getSharedPreferences(DmListenerService.PREFS, MODE_PRIVATE).getString(DmListenerService.KEY_NOTIFY_MODE, null)
    )

    private fun installDocumentStart(): Boolean {
        documentStartHandler?.remove()
        documentStartHandler = InjectBundle.installDocumentStartHandler(this, webView)
        return documentStartHandler != null
    }

    private fun injectScripts(view: WebView) = InjectBundle.inject(this, view)

    // 외부로 열어야 하면 실제 목적지(Uri), instagram 계열이면 null. 목적지가 http/https가 아니면 빈 Uri.
    private fun externalTarget(uri: Uri): Uri? {
        val host = uri.host?.lowercase() ?: return Uri.EMPTY
        if (host == "l.instagram.com") {
            val u = uri.getQueryParameter("u") ?: return Uri.EMPTY
            return Uri.parse(u)
        }
        if (HostPolicy.isInstagramHost(host)) return null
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

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        if (requestCode != FileChooser.REQ_FILE) {
            @Suppress("DEPRECATION")
            super.onActivityResult(requestCode, resultCode, data)
            return
        }
        fileChooser.onResult(resultCode, data)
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
        fileChooser.finish(null)
        finishMic(false)
        stories.release()
        if (!webViewDestroyed) {
            documentStartHandler = null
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
        nav.handleBack()
    }

    companion object {
        private const val TAG = "OnlyDM"
        private const val REQ_MIC = 1303
        private const val BRIDGE_ORIGIN = HostPolicy.WWW_ORIGIN
        private const val REFRESH_JS =
            "window.__onlydm&&window.__onlydm.refreshNotifyStatus&&window.__onlydm.refreshNotifyStatus()"
        // 합치는 순서는 inject/bundle-order.json (assets)에 있고 inject/bundle.test.js가 같은 파일을 쓴다.
                private const val CHECK_JS = "window.__onlydm&&window.__onlydm.check?" +
            "window.__onlydm.check(location.href):'allow'"
        private const val PAGE_STATE_JS = "(function(){var o=window.__onlydm;" +
            "return (o&&o.getTraySetting?o.getTraySetting():'')+'|'+location.pathname})()"
        private const val REVERT_JS = "window.__onlydm&&window.__onlydm.revert&&window.__onlydm.revert()"
        private const val BG_JS = "(function(){var b=document.body;var c=b?getComputedStyle(b).backgroundColor:'';" +
            "if(!c||c==='rgba(0, 0, 0, 0)'||c==='transparent'){c=getComputedStyle(document.documentElement).backgroundColor;}return c;})()"
        internal const val START_URL = "https://www.instagram.com/direct/inbox/"
    }
}
