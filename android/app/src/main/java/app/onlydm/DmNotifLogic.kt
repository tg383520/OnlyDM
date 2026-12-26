package app.onlydm

// 순수 Kotlin: 알림 id·태그·제목·자세히 모드 대화 기록 정리.
object DmNotifLogic {
    const val GENERIC_ID = 3
    const val GENERIC_TAG = "onlydm.generic"
    const val MODE_SIMPLE = "simple"
    const val MODE_DETAILED = "detailed"
    // 직접 받기(E26).
    const val MODE_DIRECT = "direct"

    fun shouldPostOwnNotification(appVisible: Boolean): Boolean = !appVisible

    const val GROUP_KEY = "onlydm.dm"
    const val SUMMARY_ID = 1
    const val CHAT_ID = 2
    const val FALLBACK_KEY = "onlydm.unknown"
    const val MAX_HISTORY = 6
    const val DEFAULT_NAME = "Instagram"
    const val TAG_PREFIX = "onlydm.chat:"

    // 저장된 알림 모드 문자열을 simple 또는 direct로 해석한다. 옛 detailed나 다른 값이면 simple.
    fun parseNotifyMode(raw: String?): String =
        if (raw == MODE_DIRECT) MODE_DIRECT else MODE_SIMPLE

    // 모든 DM 알림의 제목(간단히 모드 및 자세히 모드 잠금 화면 공개 버전): 한국어면 한국어, 그 밖은 영어.
    fun genericTitle(lang: String): String =
        if (lang == "ko") "Instagram에서 메시지가 왔습니다" else "New message from Instagram"

    // 잠금 화면 공개 버전의 제목. 언어만 받으므로 이름·본문이 들어갈 수 없다.
    fun publicTitle(lang: String): String = genericTitle(lang)

    // 연결 직후 지운 알림 중 Message가 있으면 그 중 첫 번째(일반 알림을 한 번만 띄우기 위함), 없으면 null.
    fun missedMessage(parsed: List<DmNotif>): DmNotif.Message? = parsed.filterIsInstance<DmNotif.Message>().firstOrNull()

    // 지금 보는 대화방인지. 대화방 이름이 있으면 그것만, 없으면 보낸 사람과 비교한다.
    fun isViewing(viewing: String?, chat: String?, sender: String?): Boolean {
        if (viewing == null) return false
        return if (!chat.isNullOrBlank()) viewing == chat else viewing == sender
    }

    fun chatKey(chat: String?, sender: String?): String =
        chat?.takeIf { it.isNotBlank() } ?: sender?.takeIf { it.isNotBlank() } ?: FALLBACK_KEY

    // 키별 메시지 기록(도착 순서로 쌓고 자르기). 순수 로직이라 단위 테스트한다.
    class KeyedHistory<T>(private val max: Int = MAX_HISTORY) {
        private val map = HashMap<String, MutableList<T>>()

        fun get(key: String): List<T> = map[key]?.toList() ?: emptyList()

        fun isEmpty(key: String): Boolean = map[key].isNullOrEmpty()

        fun set(key: String, items: List<T>) {
            map[key] = trim(items, max).toMutableList()
        }

        fun add(key: String, item: T): List<T> {
            val list = map.getOrPut(key) { mutableListOf() }
            list.add(item)
            val t = trim(list, max).toMutableList()
            map[key] = t
            return t
        }

        fun remove(key: String) { map.remove(key) }

        fun clear() { map.clear() }
    }

    // 보낸 사람이 없거나 비면 "Instagram". Person 이름·대화 제목은 절대 비지 않는다.
    fun displayName(sender: String?): String = sender?.takeIf { it.isNotBlank() } ?: DEFAULT_NAME

    data class ConvLayout(val title: String?, val isGroup: Boolean)

    fun selfName(lang: String): String = if (lang == "ko") "나" else "Me"

    // 그룹은 chat과 sender가 모두 있고 서로 다를 때만. 1:1은 제목 없음.
    fun conversationLayout(chat: String?, sender: String?): ConvLayout =
        if (chat != null && sender != null && chat != sender) ConvLayout(chat, true) else ConvLayout(null, false)

    fun messageSenderName(entrySender: String?, chat: String?, sender: String?, isGroup: Boolean): String {
        if (!entrySender.isNullOrBlank()) return entrySender
        if (!isGroup) {
            val n = chat?.takeIf { it.isNotBlank() } ?: sender?.takeIf { it.isNotBlank() }
            if (n != null) return n
        }
        return DEFAULT_NAME
    }

    // 대화별 알림 태그. 같은 키는 항상 같은 태그이고, 서로 다른 키는 절대 겹치지 않는다(문자열 그대로 사용).
    fun notificationTag(key: String): String = TAG_PREFIX + key

    // 요약 알림 문구: 활성 대화 알림이 2개 이상일 때만 "새 메시지 N개", 아니면 null.
    fun summaryText(count: Int): String? = if (count >= 2) "새 메시지 ${count}개" else null

    // 알림을 눌렀을 때 MainActivity에 넘기는 extra. 이름이나 대화 번호가 있는 대화 알림만 토큰과 함께 담고, 요약·둘 다 없는 알림은 비어 있다.
    fun openExtras(summary: Boolean, chatName: String?, token: String?, thread: String? = null): Map<String, String> {
        val name = chatName?.takeIf { it.isNotBlank() }
        val number = ThreadNumber.valid(thread)
        if (summary || token.isNullOrBlank() || (name == null && number == null)) return emptyMap()
        val out = LinkedHashMap<String, String>()
        if (name != null) out[DmListenerService.EXTRA_CHAT] = name
        if (number != null) out[DmListenerService.EXTRA_THREAD] = number
        out[OpenToken.EXTRA_TOKEN] = token
        return out
    }

    fun <T> trim(history: List<T>, max: Int = MAX_HISTORY): List<T> =
        if (history.size <= max) history else history.subList(history.size - max, history.size)
}
