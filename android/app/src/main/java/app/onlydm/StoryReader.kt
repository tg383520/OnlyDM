package app.onlydm

import android.annotation.SuppressLint
import android.content.Context
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.View
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout

// 숨은 웹뷰로 홈을 열어 스토리 줄만 읽고 바로 없앤다. 동시에 하나만 두고, 결과가 오거나 20초가 지나면 destroy한다.
// 주입 번들(guard 등)은 넣지 않는다(읽기 모드): 홈("/") 말고는 열지 않고 story-reader.js만 돌린다.
// 로그에는 아이디·사진 주소·URL을 남기지 않는다.
class StoryReader(
    private val context: Context,
    private val container: FrameLayout,
    private val onDone: (List<StoryTray.Item>?, Outcome) -> Unit
) {
    enum class Outcome(val label: String) {
        SUCCESS("read"),
        TIMEOUT("timeout"),
        GONE("gone"),
        START_FAILED("start_failed"),
        INVALID("invalid"),
        STOPPED("stop")
    }

    private val handler = Handler(Looper.getMainLooper())
    private var view: WebView? = null
    private var script: String? = null

    val busy: Boolean get() = view != null

    private val timeout = Runnable { finish(null, Outcome.TIMEOUT) }
    private val poll = object : Runnable {
        override fun run() {
            val v = view ?: return
            v.evaluateJavascript(POLL_JS) { raw ->
                if (view !== v) return@evaluateJavascript
                val json = unquoteJson(raw)
                if (json == null) {
                    handler.postDelayed(this, POLL_MS)
                } else {
                    val items = StoryTray.validate(json)
                    if (items != null) finish(items, Outcome.SUCCESS)
                    else finish(null, Outcome.INVALID)
                }
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    fun start() {
        if (view != null) return
        val src = loadScript() ?: run {
            onDone(null, Outcome.START_FAILED)
            return
        }
        val v = try { WebView(context) } catch (e: RuntimeException) {
            Log.w(TAG, "story reader create failed: ${e.javaClass.simpleName}")
            onDone(null, Outcome.START_FAILED)
            return
        }
        v.settings.javaScriptEnabled = true
        v.settings.domStorageEnabled = true
        val mode = context.getSharedPreferences(DmListenerService.PREFS, Context.MODE_PRIVATE)
            .getString(DmListenerService.KEY_NOTIFY_MODE, null)
        v.settings.userAgentString = PushProtocol.userAgentForMode(v.settings.userAgentString, mode)
        v.settings.allowContentAccess = false
        v.settings.allowFileAccess = false
        CookieManager.getInstance().setAcceptThirdPartyCookies(v, false)
        v.importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
        v.isFocusable = false
        v.webViewClient = object : WebViewClient() {
            // 홈 말고는 어디로도 가지 않는다(서버 이동 포함).
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean =
                !StoryTray.isReaderUrl(request.url.toString())

            override fun onPageFinished(view: WebView, url: String?) {
                if (this@StoryReader.view !== view) return
                view.evaluateJavascript(src, null)
            }

            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                handler.post { finish(null, Outcome.GONE, view) }
                return true
            }
        }
        // 화면 밖에 넓게 둔다: 폭이 좁으면 보이는 줄만 그려져 일부만 읽힌다(docs/spike-stories.md).
        val lp = FrameLayout.LayoutParams(WIDTH_PX, HEIGHT_PX)
        lp.leftMargin = -WIDTH_PX - 100
        container.addView(v, 0, lp)
        view = v
        handler.postDelayed(timeout, StoryTray.TIMEOUT_MS)
        handler.postDelayed(poll, POLL_MS)
        v.loadUrl(StoryTray.READ_URL)
    }

    fun stop() = finish(null, Outcome.STOPPED)

    private fun finish(result: List<StoryTray.Item>?, outcome: Outcome, gone: WebView? = null) {
        val v = view ?: run { gone?.let { destroy(it) }; return }
        handler.removeCallbacks(timeout)
        handler.removeCallbacks(poll)
        view = null
        destroy(v)
        if (gone != null && gone !== v) destroy(gone)
        Log.i(TAG, "story read: ${outcome.label} ${result?.size ?: -1}")
        onDone(result, outcome)
    }

    private fun destroy(v: WebView) {
        try {
            v.stopLoading()
            v.loadUrl("about:blank")
            (v.parent as? ViewGroup)?.removeView(v)
            v.destroy()
        } catch (e: RuntimeException) {
            Log.w(TAG, "story reader destroy failed: ${e.javaClass.simpleName}")
        }
    }

    private fun loadScript(): String? {
        script?.let { return it }
        return try {
            val js = context.assets.open("story-reader.js").bufferedReader(Charsets.UTF_8).use { it.readText() }
            (RemoteRules.prefix(context) + js).also { script = it }
        } catch (e: java.io.IOException) {
            Log.w(TAG, "story reader load failed: ${e.javaClass.simpleName}")
            null
        }
    }

    // evaluateJavascript 결과는 JSON 문자열 리터럴이거나 null. 문자열이면 한 겹 풀어 준다.
    private fun unquoteJson(raw: String?): String? {
        if (raw == null || raw == "null") return null
        return try { org.json.JSONArray("[$raw]").optString(0, "").ifEmpty { null } } catch (e: Exception) { null }
    }

    companion object {
        private const val TAG = "OnlyDM"
        private const val WIDTH_PX = 2000
        private const val HEIGHT_PX = 1200
        private const val POLL_MS = 500L
        private const val POLL_JS = "window.__onlydmReadStories?window.__onlydmReadStories():null"
    }
}
