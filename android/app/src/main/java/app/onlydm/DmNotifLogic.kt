package app.onlydm

// 순수 Kotlin: 알림 id, 묶음 키, 대화 기록 정리.
object DmNotifLogic {
    const val GROUP_KEY = "onlydm.dm"
    const val SUMMARY_ID = 1
    const val FALLBACK_KEY = "onlydm.unknown"
    const val MAX_HISTORY = 6

    fun chatKey(chat: String?, sender: String?): String =
        chat?.takeIf { it.isNotBlank() } ?: sender?.takeIf { it.isNotBlank() } ?: FALLBACK_KEY

    // 보낸 사람·채팅이 둘 다 없으면 메시지마다 다른 키(Chrome 알림 고유 sbn.key). 같은 알림은 같은 키.
    // 이름이 없고 프로필 사진 해시가 있으면 "face:<해시>"로 같은 사람 메시지를 묶는다.
    fun messageKey(chat: String?, sender: String?, sbnKey: String, faceHash: String? = null): String {
        val k = chatKey(chat, sender)
        if (k != FALLBACK_KEY) return k
        return if (!faceHash.isNullOrEmpty()) "face:" + faceHash else "anon:" + sbnKey
    }

    // 축소 픽셀 배열 -> 해시 문자열. 같은 배열은 같은 값.
    fun faceHash(pixels: IntArray): String = Integer.toHexString(pixels.contentHashCode())

    // 얼굴 해시 -> 이름 메모리 맵. 파일·로그에 쓰지 않는다.
    class FaceNames {
        private val map = HashMap<String, String>()
        @Synchronized fun find(hash: String?): String? =
            if (hash.isNullOrEmpty()) null else map[hash]
        @Synchronized fun remember(hash: String?, name: String?) {
            if (hash.isNullOrEmpty() || name.isNullOrBlank()) return
            map[hash] = name
        }
    }

    const val DEFAULT_NAME = "Instagram"

    // 보낸 사람이 없거나 비면 "Instagram". Person 이름·대화 제목은 절대 비지 않는다.
    fun displayName(sender: String?): String = sender?.takeIf { it.isNotBlank() } ?: DEFAULT_NAME

    // 원형 자르기 계산: 한 변은 짧은 쪽, 원본을 가운데에 맞추는 왼쪽·위 오프셋(음수 = 넘치는 부분).
    fun circleSide(w: Int, h: Int): Int = minOf(w, h)
    fun circleOffsetX(w: Int, side: Int): Float = (side - w) / 2f
    fun circleOffsetY(h: Int, side: Int): Float = (side - h) / 2f
    fun circleRadius(side: Int): Float = side / 2f

    const val CHAT_ID = 2
    const val TAG_PREFIX = "onlydm.chat:"

    // 대화별 알림 태그. 같은 키는 항상 같은 태그이고, 서로 다른 키는 절대 겹치지 않는다(문자열 그대로 사용).
    fun notificationTag(key: String): String = TAG_PREFIX + key

    // 요약 알림 문구: 활성 대화 알림이 2개 이상일 때만 "새 메시지 N개", 아니면 null.
    fun summaryText(count: Int): String? = if (count >= 2) "새 메시지 ${count}개" else null

    // 알림을 눌렀을 때 MainActivity에 넘기는 extra. 요약은 아무것도 없어서 DM 목록이 열린다.
    fun openExtras(summary: Boolean, chatName: String?, body: String): Map<String, String> = when {
        summary -> emptyMap()
        chatName != null -> mapOf(DmListenerService.EXTRA_CHAT to chatName)
        else -> mapOf(DmListenerService.EXTRA_PREVIEW to body)
    }

    fun <T> trim(history: List<T>, max: Int = MAX_HISTORY): List<T> =
        if (history.size <= max) history else history.subList(history.size - max, history.size)
}
