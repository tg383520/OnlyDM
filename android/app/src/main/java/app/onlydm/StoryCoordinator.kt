package app.onlydm

import android.content.Context
import android.webkit.WebView
import android.widget.FrameLayout

// 읽기 시작 판단의 상태(마지막 읽은 시각, 직전 경로가 스토리였는지). 안드로이드 의존 없음.
class StoryReadState {
    private var lastStoryReadAt: Long? = null
    private var cameFromStories = false // 직전 경로가 /stories/ 였음(읽기를 시작하면 지움)

    // 페이지 상태("모드|경로")를 받아 읽기를 시작해야 하면 true. 상태를 갱신한다.
    // 직전 경로 기억: /stories/ 에 있으면 표시를 켜고, DM 목록이 아닌 다른 곳으로 가면 끈다.
    fun decide(st: Pair<String, String>, visible: Boolean, now: Long, busy: Boolean): Boolean {
        if (st.second.startsWith("/stories/")) cameFromStories = true
        else if (!StoryTray.isInboxPath(st.second)) cameFromStories = false
        if (busy || !StoryTray.shouldRead(st.first, visible, st.second, now, lastStoryReadAt, false, cameFromStories)) {
            return false
        }
        cameFromStories = false
        lastStoryReadAt = now
        return true
    }
}

// 스토리 줄 읽기 흐름: 읽기 시작 판단과 페이지로 목록 밀기.
// 호출 시점(onResume·onPageFinished·doUpdateVisitedHistory)과 상태 확인 순서는 MainActivity가 그대로 정한다.
class StoryCoordinator(
    private val context: Context,
    private val container: FrameLayout,
    private val webView: () -> WebView,
    private val detached: () -> Boolean,
    private val activityDestroyed: () -> Boolean,
    private val webViewDestroyed: () -> Boolean,
    private val appVisible: () -> Boolean,
    private val pageStateJs: String
) {
    private val state = StoryReadState()
    private var reader: StoryReader? = null

    // story 모드 + 앱 보임 + DM 목록 + 10분 경과일 때만 숨은 웹뷰로 스토리 줄을 읽는다(판단은 StoryTray.shouldRead).
    fun maybeRead() {
        if (detached() || activityDestroyed() || webViewDestroyed() || !appVisible()) return
        push()
        val r = reader ?: StoryReader(context, container) { items ->
            if (items != null) { StoryTray.latest = items; push() }
        }.also { reader = it }
        webView().evaluateJavascript(pageStateJs) { raw ->
            val st = StoryTray.parsePageState(raw) ?: return@evaluateJavascript
            val now = android.os.SystemClock.elapsedRealtime()
            // 상태 갱신은 destroyed여도 먼저 한다(원래 순서).
            val go = state.decide(st, appVisible(), now, r.busy || activityDestroyed())
            if (go) r.start()
        }
    }

    // 검사된 목록을 페이지에 JSON 문자열로 밀어 준다(페이지가 한 번 더 검사). 아직 못 읽었으면(null) 보내지 않고, 빈 목록은 보내서 줄을 지운다.
    fun push() {
        if (detached() || activityDestroyed() || webViewDestroyed()) return
        val items = StoryTray.latest ?: return
        val arr = org.json.JSONArray()
        items.forEach {
            arr.put(org.json.JSONObject().put("id", it.id).put("photo", it.photo).put("unseen", it.unseen).put("close", it.close))
        }
        val lit = org.json.JSONObject.quote(arr.toString())
        webView().evaluateJavascript(
            "window.__onlydm&&window.__onlydm.setStoryTray&&window.__onlydm.setStoryTray($lit)", null
        )
    }

    fun stop() { reader?.stop() }

    fun release() {
        reader?.stop()
        reader = null
    }
}
