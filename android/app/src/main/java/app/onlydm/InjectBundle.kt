package app.onlydm

import android.content.Context
import android.util.Log
import android.webkit.WebView
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature

// 주입 스크립트 묶음. MainActivity와 화면 없는 웹뷰가 함께 쓴다.
object InjectBundle {
    private const val TAG = "OnlyDM"

    val ALLOWED_ORIGINS = setOf(
        "https://www.instagram.com", "https://instagram.com", "https://m.instagram.com",
        "https://accountscenter.instagram.com"
    )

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

    // 문서 시작 시점 주입을 걸고 성공 여부를 돌려준다. 안 되면 onPageFinished에서 inject를 쓴다.
    fun installDocumentStart(ctx: Context, view: WebView): Boolean {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) return false
        val js = load(ctx) ?: return false
        return try {
            WebViewCompat.addDocumentStartJavaScript(view, js, ALLOWED_ORIGINS)
            true
        } catch (e: RuntimeException) {
            Log.w(TAG, "document start failed: ${e.javaClass.simpleName}")
            false
        }
    }

    fun inject(ctx: Context, view: WebView) {
        val js = load(ctx) ?: return
        view.evaluateJavascript(js, null)
    }
}
