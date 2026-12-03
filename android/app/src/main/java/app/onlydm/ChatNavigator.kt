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
        val req = requestOf(intent)
        pendingChat = req?.first
        pendingIsPreview = req?.second == true
        pendingSince = android.os.SystemClock.elapsedRealtime()
    }

    fun onNewIntent(intent: Intent) {
        val (name, isPreview) = requestOf(intent) ?: return
        pendingChat = name
        pendingIsPreview = isPreview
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

    // 우리 알림 토큰이 맞을 때만 받아들인다(S4). 다른 앱이 붙인 extra는 무시한다. (이름, 미리보기인지) 또는 null.
    // getStringExtra는 문자열이 아닌 값이면 경고만 남기고 null을 준다. 하지만 다른 앱이 넣은 깨진/모르는
    // Parcelable extra는 extras를 풀 때 BadParcelableException 등 RuntimeException을 던질 수 있어,
    // 세 extra 읽기를 OpenToken.readSafely로 감싸 요청이 없는 intent로 본다.
    private fun requestOf(i: Intent?): Pair<String, Boolean>? {
        if (i == null) return null
        return OpenToken.readSafely {
            val expected = DmListenerService.openToken(activity)
            val given = i.getStringExtra(OpenToken.EXTRA_TOKEN)
            OpenToken.accept(expected, given, i.getStringExtra(DmListenerService.EXTRA_CHAT))?.let { it to false }
                ?: OpenToken.accept(expected, given, i.getStringExtra(DmListenerService.EXTRA_PREVIEW))?.let { it to true }
        }
    }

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
