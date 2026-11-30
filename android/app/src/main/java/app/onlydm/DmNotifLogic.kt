package app.onlydm

// 순수 Kotlin: 알림 id, 묶음 키, 대화 기록 정리.
object DmNotifLogic {
    const val GROUP_KEY = "onlydm.dm"
    const val SUMMARY_ID = 1
    const val FALLBACK_KEY = "onlydm.unknown"
    const val MAX_HISTORY = 6

    fun chatKey(chat: String?, sender: String?): String =
        chat?.takeIf { it.isNotBlank() } ?: sender?.takeIf { it.isNotBlank() } ?: FALLBACK_KEY

    const val CHAT_ID = 2
    const val TAG_PREFIX = "onlydm.chat:"

    // 대화별 알림 태그. 같은 키는 항상 같은 태그이고, 서로 다른 키는 절대 겹치지 않는다(문자열 그대로 사용).
    fun notificationTag(key: String): String = TAG_PREFIX + key

    fun <T> trim(history: List<T>, max: Int = MAX_HISTORY): List<T> =
        if (history.size <= max) history else history.subList(history.size - max, history.size)
}
