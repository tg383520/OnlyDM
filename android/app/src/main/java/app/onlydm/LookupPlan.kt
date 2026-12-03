package app.onlydm

// 순수 Kotlin: 보낸 사람 이름 찾기의 결정 로직. 이름·본문은 로그에 남기지 않는다.
object LookupPlan {
    enum class Source { LIVE, HEADLESS }

    const val INTERVAL_MS = 500L
    const val TIMEOUT_MS = 8000L
    const val INBOX_PAGE = "inbox"
    const val INBOX_URL = "https://www.instagram.com/direct/inbox/"

    // 화면 없는 웹뷰 크기(px). 화면 크기가 0 이하이면 411x840dp 상당.
    fun headlessSize(widthPx: Int, heightPx: Int, density: Float): Pair<Int, Int> {
        if (widthPx > 0 && heightPx > 0) return Pair(widthPx, heightPx)
        val d = if (density > 0f) density else 1f
        return Pair((411 * d).toInt(), (840 * d).toInt())
    }

    // 앱 웹뷰가 살아 있고 받은편지함이면 그 웹뷰, 아니면 화면 없는 웹뷰.
    fun chooseSource(hasLive: Boolean, livePage: String?): Source =
        if (hasLive && livePage == INBOX_PAGE) Source.LIVE else Source.HEADLESS

    // attempt번째(0부터) 시도 뒤 다음 시도까지 기다릴 시간. 시간 제한을 넘으면 null(포기).
    fun nextDelay(attempt: Int): Long? =
        if ((attempt + 1) * INTERVAL_MS >= TIMEOUT_MS) null else INTERVAL_MS

    enum class Dispatch { OPEN, LOAD_START, WAIT_FREE, WAIT_RETRY, GIVE_UP }

    const val MAX_TRIES = 10
    const val INBOX_WAIT_CAP_MS = 15000L

    // 누르기 재시도 판단. tries는 지금까지 소비한 횟수. 주소가 받은편지함인데 표식이 아직이면 횟수를 쓰지 않고 총 15초까지 기다린다.
    fun dispatchDecision(pageIsInbox: Boolean, urlIsInbox: Boolean, tries: Int, elapsedMs: Long): Dispatch = when {
        pageIsInbox -> Dispatch.OPEN
        urlIsInbox -> if (elapsedMs < INBOX_WAIT_CAP_MS) Dispatch.WAIT_FREE else Dispatch.GIVE_UP
        tries >= MAX_TRIES -> Dispatch.GIVE_UP
        tries == 0 -> Dispatch.LOAD_START
        else -> Dispatch.WAIT_RETRY
    }

    enum class Recovery { RELOAD, SKIP }

    const val MAX_RECOVERIES = 3

    // 렌더러 종료 복구: 현재 웹뷰이고 화면이 살아 있고 연속 복구가 한도 미만일 때만 새 웹뷰로 다시 연다.
    fun renderGoneAction(isCurrent: Boolean, activityDestroyed: Boolean, recoveries: Int): Recovery =
        if (isCurrent && !activityDestroyed && recoveries < MAX_RECOVERIES) Recovery.RELOAD else Recovery.SKIP

    // 이름이 있고 알림이 아직 떠 있을 때만 갱신한다(지워진 알림은 되살리지 않는다).
    fun shouldUpdate(name: String?, stillActive: Boolean): Boolean = !name.isNullOrBlank() && stillActive

    // 화면 없는 웹뷰는 https://www.instagram.com 안에서만 이동한다.
    fun allowNavigation(url: String?): Boolean =
        url != null && (url == "https://www.instagram.com" || url.startsWith("https://www.instagram.com/") ||
            url.startsWith("https://www.instagram.com?") || url.startsWith("https://www.instagram.com#"))

    // evaluateJavascript 결과: JSON 문자열이면 풀어서 주고, "null"·빈 값·문자열이 아니면 null.
    fun parseResult(raw: String?): String? {
        if (raw == null || raw.length < 2 || raw[0] != '"' || raw[raw.length - 1] != '"') return null
        val sb = StringBuilder()
        var i = 1
        val end = raw.length - 1
        while (i < end) {
            val c = raw[i]
            if (c != '\\') { sb.append(c); i++; continue }
            if (i + 1 >= end) return null
            when (val e = raw[i + 1]) {
                '"', '\\', '/' -> { sb.append(e); i += 2 }
                'n' -> { sb.append('\n'); i += 2 }
                'r' -> { sb.append('\r'); i += 2 }
                't' -> { sb.append('\t'); i += 2 }
                'b' -> { sb.append('\b'); i += 2 }
                'f' -> { sb.append('\u000c'); i += 2 }
                'u' -> {
                    if (i + 6 > end) return null
                    val cp = raw.substring(i + 2, i + 6).toIntOrNull(16) ?: return null
                    sb.append(cp.toChar()); i += 6
                }
                else -> return null
            }
        }
        return sb.toString().trim().takeIf { it.isNotEmpty() }
    }

    // 웹뷰가 직접 여는 인스타 호스트.
    val INSTAGRAM_HOSTS = setOf(
        "instagram.com", "www.instagram.com", "m.instagram.com", "accountscenter.instagram.com"
    )

    // 메인 프레임 이동이 인스타 호스트의 http:// 이면 https 주소(포트·사용자 정보는 버린다), 아니면 null.
    fun httpsUpgrade(url: String?): String? {
        val u = url?.trim() ?: return null
        if (!u.startsWith("http://", ignoreCase = true)) return null
        val rest = u.substring(7)
        val end = rest.indexOfFirst { it == '/' || it == '?' || it == '#' }.let { if (it < 0) rest.length else it }
        val host = rest.substring(0, end).substringAfterLast('@').substringBefore(':').lowercase()
        if (host !in INSTAGRAM_HOSTS) return null
        return "https://" + host + rest.substring(end)
    }

    // 오류 화면은 메인 프레임 로딩 실패에만 띄운다. 이미지·스크립트 같은 하위 자원 오류는 무시한다.
    fun showErrorScreen(isMainFrame: Boolean): Boolean = isMainFrame
}
