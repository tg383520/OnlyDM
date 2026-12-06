package app.onlydm

// 순수 Kotlin: 웹뷰 복구·주소 규칙의 결정 로직. 이름·본문은 로그에 남기지 않는다.
object LookupPlan {
    const val INBOX_URL = "https://www.instagram.com/direct/inbox/"

    enum class Recovery { RELOAD, SKIP }

    const val MAX_RECOVERIES = 3

    // 렌더러 종료 복구: 현재 웹뷰이고 화면이 살아 있고 연속 복구가 한도 미만일 때만 새 웹뷰로 다시 연다.
    fun renderGoneAction(isCurrent: Boolean, activityDestroyed: Boolean, recoveries: Int): Recovery =
        if (isCurrent && !activityDestroyed && recoveries < MAX_RECOVERIES) Recovery.RELOAD else Recovery.SKIP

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
