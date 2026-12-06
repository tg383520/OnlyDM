package app.onlydm

// 뒤로가기 판단만 담은 순수 로직. 앞 기록이 인스타 주소면 웹뷰 뒤로, 아니면 DM 목록 열기(목록이면 앱을 뒤로 보냄).
object BackPlan {
    enum class Action { GO_BACK, LOAD_INBOX, MINIMIZE }

    fun decide(currentUrl: String?, previousUrl: String?): Action {
        if (isInstagram(previousUrl)) return Action.GO_BACK
        return if (isInbox(currentUrl)) Action.MINIMIZE else Action.LOAD_INBOX
    }

    private fun isInstagram(url: String?): Boolean {
        val u = url ?: return false
        if (!u.startsWith("https://")) return false
        val origin = u.removePrefix("https://").substringBefore('/').substringBefore('?').substringBefore('#')
        return "https://$origin" in InjectBundle.ALLOWED_ORIGINS
    }

    private fun isInbox(url: String?): Boolean {
        val u = url ?: return false
        if (!isInstagram(u)) return false
        val path = u.removePrefix("https://").substringAfter('/', "").substringBefore('?').substringBefore('#')
        return path.trimEnd('/') == "direct/inbox"
    }
}
