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
        val uri = try { java.net.URI(u) } catch (e: Exception) { return LookupPlan.INBOX_URL }
        if (!"https".equals(uri.scheme, ignoreCase = true)) return LookupPlan.INBOX_URL
        if (uri.rawUserInfo != null) return LookupPlan.INBOX_URL
        if (uri.port != -1 && uri.port != 443) return LookupPlan.INBOX_URL
        val host = uri.host?.lowercase()?.removeSuffix(".") ?: return LookupPlan.INBOX_URL
        val ok = "https://$host" in InjectBundle.ALLOWED_ORIGINS
        return if (ok) u else LookupPlan.INBOX_URL
    }
}
