package app.onlydm

// 순수 Kotlin: android.* 를 쓰지 않아 JVM 단위 테스트로 검증한다.
object DmNotifRules {
    const val PACKAGE = "com.android.chrome"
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
        return parseText(text)
    }

    // 알림 본문만으로 보낸 사람·대화방을 나눈다. 직접 받은 푸시의 본문에도 쓴다.
    fun parseText(text: String?): DmNotif {
        if (text == null || text.isBlank()) return DmNotif.Drop
        val t = text.trim()
        val bare = t.trimEnd('.', ' ', '\t', '\n')
        if (DmNotifRules.GENERIC.any { bare == it.trimEnd('.') }) return DmNotif.Drop
        DmNotifRules.WITH_CHAT.matchEntire(t)?.let {
            // 보낸 사람 자리에 ": " 가 있으면 "A: C" 본문으로 대화방을 사칭한 것이라 SIMPLE 로 넘긴다
            if (!it.groupValues[1].contains(": ")) {
                return DmNotif.Message(it.groupValues[1], it.groupValues[2], it.groupValues[3])
            }
        }
        DmNotifRules.SIMPLE.matchEntire(t)?.let {
            return DmNotif.Message(it.groupValues[1], null, it.groupValues[2])
        }
        return DmNotif.Message(null, null, text)
    }
}
