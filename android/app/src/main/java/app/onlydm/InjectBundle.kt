package app.onlydm

import android.content.Context
import android.util.Log
import android.webkit.WebView
import androidx.webkit.ScriptHandler
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature

// 주입 스크립트 묶음. MainActivity와 화면 없는 웹뷰가 함께 쓴다.
object InjectBundle {
    private const val TAG = "OnlyDM"

    val ALLOWED_ORIGINS = HostPolicy.ALLOWED_ORIGINS

    @Volatile private var cached: String? = null

    // 모듈 하나가 던져도 나머지는 계속 돌고 안전 모드로 넘어간다. core.js도 같다(없으면 속성만 직접 붙인다).
    fun wrap(src: String): String =
        "try{\n" + src + "\n}catch(e){try{var o=window.__onlydm;if(o&&o.enterSafeMode)o.enterSafeMode();" +
            "else document.documentElement.setAttribute('data-onlydm-safe','1')}catch(_){}}"

    fun load(ctx: Context): String? {
        cached?.let { return it }
        return try {
            val assets = ctx.applicationContext.assets
            val order = assets.open("bundle-order.json").bufferedReader(Charsets.UTF_8).use { it.readText() }
            val arr = org.json.JSONArray(order)
            val sb = StringBuilder(RemoteRules.prefix(ctx))
            for (i in 0 until arr.length()) {
                if (i > 0) sb.append("\n;\n")
                val src = assets.open(arr.getString(i)).bufferedReader(Charsets.UTF_8).use { it.readText() }
                sb.append(wrap(src))
            }
            sb.toString().also { cached = it }
        } catch (e: java.io.IOException) {
            Log.w(TAG, "inject load failed: ${e.javaClass.simpleName}")
            null
        }
    }

    internal fun buildPushPolyfill(mode: String?, src: String, subJson: String?): String {
        if (DmNotifLogic.parseNotifyMode(mode) != DmNotifLogic.MODE_DIRECT) return ""
        val init = subJson ?: "null"
        return wrap("if(window.top===window&&location.origin==='https://www.instagram.com'){window.__onlydmPushInit=$init;}\n$src") + "\n;\n"
    }

    fun pushPolyfill(ctx: Context): String {
        val prefs = ctx.applicationContext.getSharedPreferences(DmListenerService.PREFS, Context.MODE_PRIVATE)
        val mode = DmNotifLogic.parseNotifyMode(prefs.getString(DmListenerService.KEY_NOTIFY_MODE, null))
        if (mode != DmNotifLogic.MODE_DIRECT) return ""
        val src = try {
            ctx.applicationContext.assets.open("push.js").bufferedReader(Charsets.UTF_8).use { it.readText() }
        } catch (e: java.io.IOException) {
            Log.w(TAG, "push polyfill load failed: ${e.javaClass.simpleName}")
            return ""
        }
        val sub = DirectPush.currentSubscription(ctx)
        val subJson = sub?.let {
            org.json.JSONObject()
                .put("endpoint", it.endpoint)
                .put("p256dh", it.p256dh)
                .put("auth", it.auth)
                .toString()
        }
        return buildPushPolyfill(mode, src, subJson)
    }

    // 문서 시작 시점 주입을 걸고 핸들러를 돌려준다. 안 되면 null(onPageFinished에서 inject를 쓴다).
    fun installDocumentStartHandler(ctx: Context, view: WebView): ScriptHandler? {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) return null
        val base = load(ctx) ?: return null
        val js = pushPolyfill(ctx) + base
        return try {
            WebViewCompat.addDocumentStartJavaScript(view, js, ALLOWED_ORIGINS)
        } catch (e: RuntimeException) {
            Log.w(TAG, "document start failed: ${e.javaClass.simpleName}")
            null
        }
    }

    // 문서 시작 시점 주입을 걸고 성공 여부를 돌려준다. 안 되면 onPageFinished에서 inject를 쓴다.
    fun installDocumentStart(ctx: Context, view: WebView): Boolean =
        installDocumentStartHandler(ctx, view) != null

    fun inject(ctx: Context, view: WebView) {
        val base = load(ctx) ?: return
        view.evaluateJavascript(pushPolyfill(ctx) + base, null)
    }
}
