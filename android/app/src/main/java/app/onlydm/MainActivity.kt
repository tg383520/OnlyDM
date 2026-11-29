package app.onlydm

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.res.Configuration
import android.net.Uri
import android.webkit.WebResourceRequest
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
import android.webkit.CookieManager
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.window.OnBackInvokedCallback
import android.window.OnBackInvokedDispatcher

class MainActivity : Activity() {
    private lateinit var webView: WebView
    private var scriptsJs: String? = null
    private var documentStartInstalled = false
    private var backCallback: OnBackInvokedCallback? = null
    private lateinit var container: FrameLayout

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        webView = WebView(this)
        container = FrameLayout(this)
        container.addView(
            webView,
            FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        )
        setContentView(container)
        setupInsets(container)

        if ((applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0) {
            WebView.setWebContentsDebuggingEnabled(true)
        }
        webView.settings.javaScriptEnabled = true
        webView.settings.domStorageEnabled = true
        CookieManager.getInstance().setAcceptCookie(true)
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true)

        documentStartInstalled = installDocumentStart()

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
                if (!documentStartInstalled) injectScripts(view)
                syncBackground()
            }

            override fun onPageStarted(view: WebView, url: String?, favicon: Bitmap?) {
                // 로그에 URL을 남기지 않는다(쿼리·쿠키 보호).
                if (!documentStartInstalled) injectScripts(view)
            }
        }

        if (Build.VERSION.SDK_INT >= 33) {
            backCallback = OnBackInvokedCallback { handleBack() }
            onBackInvokedDispatcher.registerOnBackInvokedCallback(
                OnBackInvokedDispatcher.PRIORITY_DEFAULT, backCallback!!
            )
        }

        if (savedInstanceState == null) {
            webView.loadUrl(START_URL)
        } else {
            webView.restoreState(savedInstanceState)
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
    }

    private fun loadScripts(): String? {
        scriptsJs?.let { return it }
        return try {
            val order = assets.open("bundle-order.json").bufferedReader(Charsets.UTF_8).use { it.readText() }
            val arr = org.json.JSONArray(order)
            (0 until arr.length()).map { arr.getString(it) }.joinToString("\n;\n") { name ->
                assets.open(name).bufferedReader(Charsets.UTF_8).use { it.readText() }
            }.also { scriptsJs = it }
        } catch (e: java.io.IOException) {
            Log.w(TAG, "inject load failed: ${e.javaClass.simpleName}")
            null
        }
    }

    private fun installDocumentStart(): Boolean {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) return false
        val js = loadScripts() ?: return false
        return try {
            WebViewCompat.addDocumentStartJavaScript(webView, js, ALLOWED_ORIGINS)
            true
        } catch (e: RuntimeException) {
            Log.w(TAG, "document start failed: ${e.javaClass.simpleName}")
            false
        }
    }

    private fun injectScripts(view: WebView) {
        val js = loadScripts() ?: return
        view.evaluateJavascript(js, null)
    }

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

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        webView.saveState(outState)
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
            if (webView.canGoBack()) webView.goBack() else moveTaskToBack(true)
        }
    }

    companion object {
        private const val TAG = "OnlyDM"
        // 합치는 순서는 inject/bundle-order.json (assets)에 있고 inject/bundle.test.js가 같은 파일을 쓴다.
        private val ALLOWED_ORIGINS = setOf(
            "https://www.instagram.com", "https://instagram.com", "https://m.instagram.com",
            "https://accountscenter.instagram.com"
        )
        private val INSTAGRAM_HOSTS = setOf(
            "instagram.com", "www.instagram.com", "m.instagram.com", "accountscenter.instagram.com"
        )
        private const val CHECK_JS = "window.__onlydm&&window.__onlydm.decide?" +
            "window.__onlydm.decide(location.href,sessionStorage.getItem('onlydm.lastAllowed')||''):'allow'"
        private const val REVERT_JS = "window.__onlydm&&window.__onlydm.revert&&window.__onlydm.revert()"
        private const val CLOSE_OVERLAY_JS =
            "(window.__onlydm&&window.__onlydm.closeOverlay&&window.__onlydm.closeOverlay())?'1':'0'"
        private const val START_URL = "https://www.instagram.com/direct/inbox/"
    }
}
