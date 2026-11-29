package app.onlydm

import java.net.URI

object SaveUrl {
    private val HOSTS = listOf("cdninstagram.com", "fbcdn.net")

    /** https이고 호스트가 허용 도메인 또는 그 하위 도메인일 때만 true. */
    fun isAllowed(url: String?): Boolean {
        if (url.isNullOrBlank()) return false
        val uri = try { URI(url.trim()) } catch (e: Exception) { return false }
        if (uri.scheme?.lowercase() != "https") return false
        if (uri.rawUserInfo != null) return false
        val host = uri.host?.lowercase()?.trimEnd('.') ?: return false
        return HOSTS.any { host == it || host.endsWith(".$it") }
    }
}
