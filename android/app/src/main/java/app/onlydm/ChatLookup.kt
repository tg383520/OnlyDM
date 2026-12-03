package app.onlydm

import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.ApplicationInfo
import android.view.View
import android.os.Handler
import android.os.Looper
import android.webkit.CookieManager
import android.webkit.WebResourceRequest
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebView
import android.webkit.WebViewClient
import java.lang.ref.WeakReference

// 이름 없는 알림의 본문으로 DM 목록에서 채팅 이름을 찾는다. 모든 WebView 호출은 메인 스레드. 이름·본문은 기록하지 않는다.
object ChatLookup {
    private val main = Handler(Looper.getMainLooper())
    private var live: WeakReference<WebView>? = null
    private var headless: WebView? = null
    private var headlessInjected = false
    private var busy = false
    private val queue = ArrayDeque<Request>()

    private class Request(val body: String, val onFound: (String) -> Unit, val onMiss: () -> Unit) {
        fun deliver(name: String?) { if (name != null) onFound(name) else onMiss() }
    }

    fun setLive(view: WebView) { live = WeakReference(view) }

    fun clearLive(view: WebView) { if (live?.get() === view) live = null }

    // 찾으면 메인 스레드에서 onFound(이름)을 부른다. 못 찾으면 onMiss를 부른다(생략 가능).
    fun find(ctx: Context, body: String, onMiss: () -> Unit = {}, onFound: (String) -> Unit) {
        val app = ctx.applicationContext
        main.post {
            val req = Request(body, onFound, onMiss)
            val view = live?.get()
            if (view == null) { enqueueHeadless(app, req); return@post }
            // 처음 고른 웹뷰만 끝까지 쓴다. live가 바뀌어도 새 웹뷰로 넘어가지 않는다.
            val chosen = WeakReference(view)
            view.evaluateJavascript(PAGE_JS) { raw ->
                val page = LookupPlan.parseResult(raw)
                when (LookupPlan.chooseSource(chosen.get() != null, page)) {
                    LookupPlan.Source.LIVE ->
                        poll({ chosen.get() }, req, 0, { enqueueHeadless(app, req) }, req::deliver)
                    LookupPlan.Source.HEADLESS -> enqueueHeadless(app, req)
                }
            }
        }
    }

    // gone: 고른 웹뷰가 사라졌을 때(done 대신) 한 번 불린다.
    private fun poll(view: () -> WebView?, req: Request, attempt: Int, gone: () -> Unit, done: (String?) -> Unit) {
        val v = view() ?: return gone()
        v.evaluateJavascript(OpenChatJs.buildFind(req.body)) { raw ->
            val name = LookupPlan.parseResult(raw)
            if (name != null) return@evaluateJavascript done(name)
            val delay = LookupPlan.nextDelay(attempt) ?: return@evaluateJavascript done(null)
            main.postDelayed({ poll(view, req, attempt + 1, gone, done) }, delay)
        }
    }

    private fun enqueueHeadless(app: Context, req: Request) {
        queue.addLast(req)
        if (headless == null) createHeadless(app)
        if (!busy) next()
    }

    private fun next() {
        val req = queue.removeFirstOrNull()
        if (req == null) { busy = false; destroyHeadless(); return }
        busy = true
        val h = headless
        poll({ h }, req, 0, { req.onMiss(); next() }) { name -> req.deliver(name); next() }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun createHeadless(app: Context) {
        if ((app.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0) {
            WebView.setWebContentsDebuggingEnabled(true)
        }
        val v = WebView(app)
        val dm = app.resources.displayMetrics
        val (w, h) = LookupPlan.headlessSize(dm.widthPixels, dm.heightPixels, dm.density)
        v.measure(
            View.MeasureSpec.makeMeasureSpec(w, View.MeasureSpec.EXACTLY),
            View.MeasureSpec.makeMeasureSpec(h, View.MeasureSpec.EXACTLY)
        )
        v.layout(0, 0, w, h)
        v.settings.javaScriptEnabled = true
        v.settings.domStorageEnabled = true
        v.settings.blockNetworkImage = true
        // R5: headless lookup never reads content:// URIs.
        v.settings.allowContentAccess = false
        CookieManager.getInstance().setAcceptCookie(true)
        headlessInjected = InjectBundle.installDocumentStart(app, v)
        v.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean =
                !LookupPlan.allowNavigation(request.url.toString())

            override fun onPageFinished(view: WebView, url: String?) {
                if (!headlessInjected) InjectBundle.inject(app, view)
            }

            // 렌더러가 죽으면 이 웹뷰만 버린다. 대기 중인 요청은 다음에 새 웹뷰로 이어 간다.
            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                if (headless === view) {
                    destroyHeadless()
                    busy = false
                    if (queue.isNotEmpty()) { createHeadless(app); next() }
                } else {
                    try { view.destroy() } catch (e: RuntimeException) { }
                }
                return true
            }
        }
        headless = v
        v.loadUrl(LookupPlan.INBOX_URL)
    }

    private fun destroyHeadless() {
        val v = headless ?: return
        headless = null
        try {
            v.stopLoading()
            v.removeAllViews()
            v.destroy()
        } catch (e: RuntimeException) {
            // 이미 정리됨
        }
    }

    private const val PAGE_JS = "document.documentElement.getAttribute('data-onlydm-page')"
}
