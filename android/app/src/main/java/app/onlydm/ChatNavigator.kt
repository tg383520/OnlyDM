package app.onlydm

import android.app.Activity
import android.webkit.WebView

// 뒤로가기. 웹뷰는 렌더러 복구로 바뀔 수 있어 매번 web()으로 받는다.
internal class ChatNavigator(
    private val activity: Activity,
    private val web: () -> WebView,
    private val isDetached: () -> Boolean
) {
    fun handleBack() {
        web().evaluateJavascript(CLOSE_OVERLAY_JS) { result ->
            if (result == "\"1\"") return@evaluateJavascript
            val webView = web()
            val list = webView.copyBackForwardList()
            val prev = if (list.currentIndex > 0) list.getItemAtIndex(list.currentIndex - 1)?.url else null
            when (BackPlan.decide(webView.url, prev)) {
                // webView.goBack() skips entries pushed by script clicks (no user activation);
                // JS history.back() is not affected by that intervention.
                BackPlan.Action.GO_BACK -> webView.evaluateJavascript("history.back()", null)
                BackPlan.Action.LOAD_INBOX -> webView.loadUrl(LookupPlan.INBOX_URL)
                BackPlan.Action.MINIMIZE -> activity.moveTaskToBack(true)
            }
        }
    }

    companion object {
        private const val CLOSE_OVERLAY_JS =
            "(window.__onlydm&&window.__onlydm.closeOverlay&&window.__onlydm.closeOverlay())?'1':'0'"
    }
}
