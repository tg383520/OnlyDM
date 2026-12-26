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
    var pending: OpenRequest? = null
        private set
    private var dispatchTries = 0
    private var pendingSince = 0L

    fun initFrom(intent: Intent?) {
        pending = requestOf(intent)
        pendingSince = android.os.SystemClock.elapsedRealtime()
    }

    fun onNewIntent(intent: Intent) {
        val request = requestOf(intent) ?: return
        pending = request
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

    // 우리 알림 토큰이 맞을 때만 받아들인다(S4). 다른 앱이 붙인 extra는 무시한다. 요청 또는 null.
    // getStringExtra는 문자열이 아닌 값이면 경고만 남기고 null을 준다. 하지만 다른 앱이 넣은 깨진/모르는
    // Parcelable extra는 extras를 풀 때 BadParcelableException 등 RuntimeException을 던질 수 있어,
    // extra 읽기를 OpenToken.readSafely로 감싸 요청이 없는 intent로 본다.
    private fun requestOf(i: Intent?): OpenRequest? {
        if (i == null) return null
        return OpenToken.readSafely {
            val expected = DmListenerService.openToken(activity)
            val given = i.getStringExtra(OpenToken.EXTRA_TOKEN)
            OpenRequest.accept(
                expected, given,
                i.getStringExtra(DmListenerService.EXTRA_CHAT), i.getStringExtra(DmListenerService.EXTRA_THREAD)
            )
        }
    }

    // 받은편지함이 떠 있으면 대화를 열고 요청을 비운다. 아니면 받은편지함으로 가거나 잠시 뒤 다시 본다(이름·번호는 로그에 남기지 않는다).
    // 번호가 있으면 받은편지함 위에 대화 주소를 열어 뒤로가기가 목록으로 가게 하고, 이미 열려 있으면 그대로 둔다.
    fun dispatchPendingChat() {
        val request = pending ?: return
        if (isDetached()) return // 다시 열린 페이지의 onPageFinished가 이어서 부른다
        val thread = request.thread
        web().evaluateJavascript(if (thread != null) PATH_JS else PAGE_JS) { raw ->
            if (pending != request) return@evaluateJavascript
            val value = raw?.removeSurrounding("\"")
            if (thread != null && ThreadNumber.fromPath(value) == thread) {
                // 이미 그 대화 화면이면 할 일이 없다. 앱이 직접 여는 경우는 아래 OPEN에서 요청을 먼저 비우므로 여기로 오지 않는다.
                // 로딩 완료를 기다리며 요청을 남겨 두면, 사용자가 목록으로 나간 뒤 대화가 다시 열릴 수 있어 바로 비운다.
                pending = null
                return@evaluateJavascript
            }
            val pageIsInbox = if (thread != null) ThreadNumber.isInboxPath(value) else value == "inbox"
            val urlInbox = web().url?.contains("/direct/inbox") == true
            val elapsed = android.os.SystemClock.elapsedRealtime() - pendingSince
            when (LookupPlan.dispatchDecision(pageIsInbox, urlInbox, dispatchTries, elapsed)) {
                LookupPlan.Dispatch.OPEN -> {
                    pending = null
                    if (thread != null) web().loadUrl(ThreadNumber.url(thread))
                    else request.name?.let { web().evaluateJavascript(OpenChatJs.build(it), null) }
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
                LookupPlan.Dispatch.GIVE_UP -> pending = null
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
        private const val PATH_JS = "location.pathname"
    }
}
