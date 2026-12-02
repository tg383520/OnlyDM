package app.onlydm

// 화면이 가려진 지 오래되면 웹뷰를 비워 인스타 실시간 연결을 끊는다(웹 푸시 억제 방지). 판단만 담은 순수 로직.
object BackgroundDetach {
    const val DELAY_MS = 60_000L
    const val BLANK_URL = "about:blank"

    fun shouldDetach(hiddenMs: Long, currentUrl: String?): Boolean =
        hiddenMs >= DELAY_MS && currentUrl != BLANK_URL

    // 인스타 허용 origin의 https 주소면 그대로, 아니면 DM 목록.
    fun restoreUrl(savedUrl: String?): String {
        val u = savedUrl ?: return LookupPlan.INBOX_URL
        if (!u.startsWith("https://")) return LookupPlan.INBOX_URL
        val origin = u.removePrefix("https://").substringBefore('/').substringBefore('?').substringBefore('#')
        val ok = "https://$origin" in InjectBundle.ALLOWED_ORIGINS
        return if (ok) u else LookupPlan.INBOX_URL
    }
}
