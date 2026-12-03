package app.onlydm

import android.app.Activity
import android.content.Intent
import android.webkit.WebView

// 뒤로가기와, 알림을 눌러 들어왔을 때 그 대화 열기. 웹뷰는 렌더러 복구로 바뀔 수 있어 매번 web()으로 받는다.
internal class ChatNavigator(
    private val activity: Activity,
    private val web: () -> WebView,
    private val isDetached: () -> Boolean
) {
    var pendingChat: String? = null
        private set
    private var pendingIsPreview = false
    private var dispatchTries = 0
    private var pendingSince = 0L

    fun initFrom(intent: Intent?) {
        pendingChat = chatNameOf(intent) ?: previewOf(intent)
        pendingIsPreview = chatNameOf(intent) == null && pendingChat != null
        pendingSince = android.os.SystemClock.elapsedRealtime()
    }

    fun onNewIntent(intent: Intent) {
        val byName = chatNameOf(intent)
        val name = byName ?: previewOf(intent) ?: return
        pendingChat = name
        pendingIsPreview = byName == null
        pendingSince = android.os.SystemClock.elapsedRealtime()
        dispatchTries = 0
        dispatchPendingChat()
    }

    // 웹뷰를 다시 붙일 때: 기다린 시간과 시도 횟수를 새로 센다.
    fun restartWait() {
        pendingSince = android.os.SystemClock.elapsedRealtime()
        dispatchTries = 0
    }

    fun resetTries() {
        dispatchTries = 0
    }

    private fun chatNameOf(i: Intent?): String? =
        i?.getStringExtra(DmListenerService.EXTRA_CHAT)?.takeIf { it.isNotBlank() }

    private fun previewOf(i: Intent?): String? =
        i?.getStringExtra(DmListenerService.EXTRA_PREVIEW)?.takeIf { it.isNotBlank() }

    // 받은편지함이 떠 있으면 JS 함수를 부르고 이름을 비운다. 아니면 받은편지함으로 가거나 잠시 뒤 다시 본다(이름은 로그에 남기지 않는다).
    fun dispatchPendingChat() {
        val name = pendingChat ?: return
        if (isDetached()) return // 다시 열린 페이지의 onPageFinished가 이어서 부른다
        web().evaluateJavascript(PAGE_JS) { raw ->
            if (pendingChat != name) return@evaluateJavascript
            val urlInbox = web().url?.contains("/direct/inbox") == true
            val elapsed = android.os.SystemClock.elapsedRealtime() - pendingSince
            when (LookupPlan.dispatchDecision(raw == "\"inbox\"", urlInbox, dispatchTries, elapsed)) {
                LookupPlan.Dispatch.OPEN -> {
                    pendingChat = null
                    web().evaluateJavascript(if (pendingIsPreview) OpenChatJs.buildPreview(name) else OpenChatJs.build(name), null)
                }
                LookupPlan.Dispatch.LOAD_START -> {
                    dispatchTries++
                    web().loadUrl(MainActivity.START_URL) // 로드가 끝나면 onPageFinished가 다시 부른다
                }
                LookupPlan.Dispatch.WAIT_RETRY -> {
                    dispatchTries++
                    web().postDelayed({ dispatchPendingChat() }, 500)
                }
                LookupPlan.Dispatch.WAIT_FREE -> web().postDelayed({ dispatchPendingChat() }, 500)
                LookupPlan.Dispatch.GIVE_UP -> pendingChat = null
            }
        }
    }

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
        private const val PAGE_JS = "document.documentElement.getAttribute('data-onlydm-page')"
    }
}
