package app.onlydm

// 순수 Kotlin: android.* 를 쓰지 않아 JVM 단위 테스트로 검증한다.
object DmNotifRules {
    const val PACKAGE = "com.android.chrome"
    const val CHANNEL_BASE = "web:https://www.instagram.com"
    val CHANNEL = Regex("""^web:https://www\.instagram\.com(;\d+)?$""")
    const val SUBTEXT_HOST = "www.instagram.com"
    val GENERIC = listOf("읽지 않은 알림이 있습니다")
    // "A님이 B에: C" (본문이 여러 줄일 수 있어 DOTALL)
    val WITH_CHAT = Regex("^(.+?)님이 (.+?)에: (.*)$", RegexOption.DOT_MATCHES_ALL)
    // "A: C"
    val SIMPLE = Regex("^(.+?): (.*)$", RegexOption.DOT_MATCHES_ALL)
}

sealed class DmNotif {
    object Ignore : DmNotif()
    object Drop : DmNotif()
    data class Message(val sender: String?, val chat: String?, val body: String) : DmNotif()
}

object DmNotifParser {
    fun isInstagram(channelId: String?, subText: String?): Boolean =
        if (channelId != null) DmNotifRules.CHANNEL.matches(channelId)
        else subText?.trim() == DmNotifRules.SUBTEXT_HOST

    fun parse(pkg: String, channelId: String?, subText: String?, title: String?, text: String?): DmNotif {
        if (pkg != DmNotifRules.PACKAGE) return DmNotif.Ignore
        if (!isInstagram(channelId, subText)) return DmNotif.Ignore
        if (text == null || text.isBlank()) return DmNotif.Drop
        val t = text.trim()
        val bare = t.trimEnd('.', ' ', '\t', '\n')
        if (DmNotifRules.GENERIC.any { bare == it.trimEnd('.') }) return DmNotif.Drop
        DmNotifRules.WITH_CHAT.matchEntire(t)?.let {
            return DmNotif.Message(it.groupValues[1], it.groupValues[2], it.groupValues[3])
        }
        DmNotifRules.SIMPLE.matchEntire(t)?.let {
            return DmNotif.Message(it.groupValues[1], null, it.groupValues[2])
        }
        return DmNotif.Message(null, null, text)
    }
}
