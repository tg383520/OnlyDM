package app.onlydm

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.webkit.WebView
import android.widget.FrameLayout

// 읽기 시작 판단의 상태(시도·성공·재시도·중단). 안드로이드 의존 없음.
class StoryReadState {
    var startedAt: Long? = null
        private set
    private var lastStoryReadAt: Long? = null
    private var cameFromStories = false // 직전 경로가 /stories/ 였음(성공하면 지움)
    private var consecutiveFailures = 0
    private var cooldownUntil: Long? = null
    private var retryPending = false
    private var followUpAt: Long? = null

    // 페이지 상태("모드|경로")를 받아 읽기를 시작해야 하면 true. 시작할 때는 시도로만 기록한다.
    // 직전 경로 기억: /stories/ 에 있으면 표시를 켜고, DM 목록이 아닌 다른 곳으로 가면 끈다.
    fun decide(st: Pair<String, String>, visible: Boolean, now: Long, busy: Boolean): Boolean {
        if (st.second.startsWith("/stories/")) cameFromStories = true
        else if (!StoryTray.isInboxPath(st.second)) cameFromStories = false

        if (busy || st.first != StoryTray.MODE_STORY || !visible || !StoryTray.isInboxPath(st.second)) {
            return false
        }
        val cd = cooldownUntil
        if (cd != null && now < cd) {
            return false
        }
        val dueByFollowUp = followUpAt != null && now >= followUpAt!!
        val dueByInterval = lastStoryReadAt == null || now - lastStoryReadAt!! >= StoryTray.INTERVAL_MS
        if (!cameFromStories && !retryPending && !dueByFollowUp && !dueByInterval) {
            return false
        }
        startedAt = now
        return true
    }

    // 읽기 끝 결과를 반영한다. 성공했을 때만 lastStoryReadAt과 cameFromStories를 확정한다.
    fun onFinished(outcome: StoryReader.Outcome, now: Long, nextFollowUpAt: Long? = null) {
        startedAt = null
        when (outcome) {
            StoryReader.Outcome.SUCCESS -> {
                lastStoryReadAt = now
                cameFromStories = false
                consecutiveFailures = 0
                cooldownUntil = null
                retryPending = false
                followUpAt = nextFollowUpAt
            }
            StoryReader.Outcome.STOPPED -> {
                // 중단(앱을 나감)은 실패 횟수에 넣지 않고 다음 복귀 때 바로 시도할 수 있다.
                cooldownUntil = null
                retryPending = true
            }
            StoryReader.Outcome.TIMEOUT,
            StoryReader.Outcome.GONE,
            StoryReader.Outcome.START_FAILED,
            StoryReader.Outcome.INVALID -> {
                consecutiveFailures++
                val delay = if (consecutiveFailures >= StoryTray.MAX_CONSECUTIVE_FAILURES) {
                    StoryTray.INTERVAL_MS
                } else {
                    StoryTray.RETRY_DELAY_MS
                }
                cooldownUntil = now + delay
                retryPending = true
            }
        }
    }

    fun nextRetryDelayMs(now: Long): Long? {
        val cd = cooldownUntil
        if (cd != null) return (cd - now).coerceAtLeast(0L)
        val fu = followUpAt
        if (fu != null) return (fu - now).coerceAtLeast(0L)
        return null
    }
}

// 앱에서 본 스토리 기억(메모리에만).
// /stories/<아이디>/ 를 보면 시각을 적고, 목록을 밀 때 읽음(unseen=false)으로 바꾼다.
// 본 뒤 60초가 지나 시작한 읽기가 성공하면 서버 결과를 믿고 기억을 지운다.
class SeenStories {
    private val seenAt = LinkedHashMap<String, Long>()

    fun recordPath(path: String?, now: Long) {
        val id = extractId(path) ?: return
        seenAt[id] = now
    }

    fun apply(items: List<StoryTray.Item>): List<StoryTray.Item> {
        if (seenAt.isEmpty()) return items
        return items.map { item ->
            if (item.unseen && seenAt.containsKey(item.id)) item.copy(unseen = false) else item
        }
    }

    // 서버 읽기 성공 시 호출. 60초 이상 지나 시작한 읽기의 결과는 믿고 기억을 지운다.
    // 60초 미만이면 서버 반영이 늦은 것으로 보고 무시하며, 60초가 지나는 가장 이른 시각을 돌려준다.
    fun onServerRead(items: List<StoryTray.Item>, readStartedAt: Long): Long? {
        if (seenAt.isEmpty()) return null
        val byId = HashMap<String, StoryTray.Item>(items.size)
        for (item in items) byId[item.id] = item

        var followUpAt: Long? = null
        val it = seenAt.entries.iterator()
        while (it.hasNext()) {
            val (id, at) = it.next()
            if (readStartedAt - at >= StoryTray.SEEN_SETTLE_MS) {
                it.remove()
            } else {
                val serverItem = byId[id]
                if (serverItem == null || !serverItem.unseen) {
                    it.remove()
                } else {
                    val settleAt = at + StoryTray.SEEN_SETTLE_MS
                    if (followUpAt == null || settleAt < followUpAt) followUpAt = settleAt
                }
            }
        }
        return followUpAt
    }

    companion object {
        fun extractId(path: String?): String? {
            if (path == null || !path.startsWith("/stories/")) return null
            val rest = path.substring("/stories/".length)
            val end = rest.indexOf('/')
            val raw = if (end >= 0) rest.substring(0, end) else rest
            val q = raw.indexOfAny(charArrayOf('?', '#'))
            val id = if (q >= 0) raw.substring(0, q) else raw
            if (id == "highlights" || !StoryTray.isValidId(id)) return null
            return id
        }
    }
}

// 스토리 줄의 기억(목록·본 사람·읽기 시각)을 로그인 계정에 묶는다. 안드로이드 의존 없음.
internal class StorySession {
    var state = StoryReadState()
        private set
    var seen = SeenStories()
        private set
    private var login: Login? = null // 마지막으로 읽는 데 성공한 로그인 상태
    private var generation = 0 // 계정이 바뀔 때마다 늘어난다
    private var readAccount: String? = null
    private var readGeneration = 0

    // 지금 로그인 상태를 알린다. 계정이 바뀌었으면 기억을 모두 지우고 true. 읽기 실패(null)는 무시한다.
    fun onLogin(now: Login?): Boolean {
        if (now == null) return false
        val before = login
        login = now
        if (before == null || before == now) return false
        generation++
        state = StoryReadState()
        seen = SeenStories()
        StoryTray.latest = null
        return true
    }

    fun onReadStart() {
        readAccount = login?.id
        readGeneration = generation
    }

    // 끝난 읽기를 받아도 되는지: 시작한 뒤로 계정이 바뀌지 않았고 지금 계정을 확인할 수 있어야 한다.
    fun acceptsRead(now: Login?): Boolean =
        readGeneration == generation && now?.id != null && now.id == readAccount

    fun store(items: List<StoryTray.Item>) {
        val account = readAccount ?: return
        StoryTray.latest = StoryTray.Snapshot(account, items)
    }

    // 페이지에 보낼 목록. 아직 못 읽었거나 지금 계정의 것이 아니면 null.
    fun itemsToSend(now: Login?): List<StoryTray.Item>? =
        StoryTray.latest?.takeIf { it.account == now?.id }?.let { seen.apply(it.items) }
}

// 스토리 줄 읽기 흐름: 읽기 시작 판단, 실패 재시도 예약, 본 사람 즉시 반영, 페이지로 목록 밀기.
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
    private val handler = Handler(Looper.getMainLooper())
    private val session = StorySession()
    private var reader: StoryReader? = null
    private val retryRunnable = Runnable { maybeRead() }

    // story 모드 + 앱 보임 + DM 목록 + 조건 충족일 때만 숨은 웹뷰로 스토리 줄을 읽는다.
    fun maybeRead() {
        if (detached() || activityDestroyed() || webViewDestroyed() || !appVisible()) return
        val current = DmListenerService.readLogin()
        syncAccount(current)
        push(current)
        val r = reader ?: StoryReader(context, container) { items, outcome ->
            val now = android.os.SystemClock.elapsedRealtime()
            val login = DmListenerService.readLogin()
            syncAccount(login)
            if (!session.acceptsRead(login)) {
                // 결과를 버리고, 계정을 알 수 있으면 바로 다시 읽는다.
                session.state.onFinished(StoryReader.Outcome.STOPPED, now)
                handler.removeCallbacks(retryRunnable)
                if (login?.id != null) handler.post(retryRunnable)
                return@StoryReader
            }
            var followUpAt: Long? = null
            val startedAt = session.state.startedAt
            if (outcome == StoryReader.Outcome.SUCCESS && items != null && startedAt != null) {
                session.store(items)
                followUpAt = session.seen.onServerRead(items, startedAt)
                push(login)
            }
            session.state.onFinished(outcome, now, followUpAt)
            scheduleRetryIfNeeded(now)
        }.also { reader = it }
        webView().evaluateJavascript(pageStateJs) { raw ->
            val st = StoryTray.parsePageState(raw) ?: return@evaluateJavascript
            val now = android.os.SystemClock.elapsedRealtime()
            val login = DmListenerService.readLogin()
            syncAccount(login)
            val known = login?.id != null
            session.seen.recordPath(st.second, now)
            // 상태 갱신은 destroyed여도 먼저 한다(원래 순서). 계정을 모르면 읽지 않는다.
            val go = session.state.decide(st, appVisible(), now, r.busy || activityDestroyed() || !known)
            if (go) {
                handler.removeCallbacks(retryRunnable)
                session.onReadStart()
                r.start()
            } else if (known && !r.busy && !detached() && !activityDestroyed() && !webViewDestroyed() && appVisible() &&
                st.first == StoryTray.MODE_STORY && StoryTray.isInboxPath(st.second)
            ) {
                scheduleRetryIfNeeded(now)
            } else {
                handler.removeCallbacks(retryRunnable)
            }
        }
    }

    // 계정이 바뀌었으면 진행 중인 읽기를 멈추고 페이지에 남은 이전 계정의 줄을 지운다.
    private fun syncAccount(login: Login?) {
        if (!session.onLogin(login)) return
        handler.removeCallbacks(retryRunnable)
        reader?.stop()
        send(emptyList())
    }

    private fun scheduleRetryIfNeeded(now: Long) {
        handler.removeCallbacks(retryRunnable)
        if (detached() || activityDestroyed() || webViewDestroyed() || !appVisible()) return
        val delay = session.state.nextRetryDelayMs(now) ?: return
        handler.postDelayed(retryRunnable, delay)
    }

    // 검사된 목록을 페이지에 JSON 문자열로 밀어 준다(페이지가 한 번 더 검사). 아직 못 읽었거나 다른 계정의 목록이면
    // 보내지 않고, 빈 목록은 보내서 줄을 지운다.
    private fun push(login: Login?) {
        send(session.itemsToSend(login) ?: return)
    }

    private fun send(items: List<StoryTray.Item>) {
        if (detached() || activityDestroyed() || webViewDestroyed()) return
        val arr = org.json.JSONArray()
        items.forEach {
            arr.put(org.json.JSONObject().put("id", it.id).put("photo", it.photo).put("unseen", it.unseen).put("close", it.close))
        }
        val lit = org.json.JSONObject.quote(arr.toString())
        webView().evaluateJavascript(
            "window.__onlydm&&window.__onlydm.setStoryTray&&window.__onlydm.setStoryTray($lit)", null
        )
    }

    fun stop() {
        handler.removeCallbacks(retryRunnable)
        reader?.stop()
        handler.removeCallbacks(retryRunnable)
    }

    fun release() {
        handler.removeCallbacks(retryRunnable)
        reader?.stop()
        handler.removeCallbacks(retryRunnable)
        reader = null
    }
}
