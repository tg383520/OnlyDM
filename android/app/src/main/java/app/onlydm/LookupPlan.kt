package app.onlydm

// 순수 Kotlin: 대화 열기·웹뷰 복구·주소 규칙의 결정 로직. 이름·본문은 로그에 남기지 않는다.
object LookupPlan {
    const val INBOX_URL = "https://www.instagram.com/direct/inbox/"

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

    // 웹뷰가 직접 여는 인스타 호스트.
    val INSTAGRAM_HOSTS = HostPolicy.INSTAGRAM_HOSTS

    // 메인 프레임 이동이 인스타 호스트의 http:// 이면 https 주소(포트·사용자 정보는 버린다), 아니면 null.
    fun httpsUpgrade(url: String?): String? {
        val u = url?.trim() ?: return null
        if (!u.startsWith("http://", ignoreCase = true)) return null
        val rest = u.substring(7)
        val end = rest.indexOfFirst { it == '/' || it == '?' || it == '#' }.let { if (it < 0) rest.length else it }
        val host = rest.substring(0, end).substringAfterLast('@').substringBefore(':').lowercase()
        if (!HostPolicy.isInstagramHost(host)) return null
        return "https://" + host + rest.substring(end)
    }

    // 오류 화면은 메인 프레임 로딩 실패에만 띄운다. 이미지·스크립트 같은 하위 자원 오류는 무시한다.
    fun showErrorScreen(isMainFrame: Boolean): Boolean = isMainFrame
}
