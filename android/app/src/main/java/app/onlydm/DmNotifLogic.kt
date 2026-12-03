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
    fun messageKey(chat: String?, sender: String?, sbnKey: String): String {
        val k = chatKey(chat, sender)
        return if (k != FALLBACK_KEY) k else "anon:" + sbnKey
    }

    // 거의 회색(기본 사진)이거나 전부 투명이면 true. 투명(alpha < 16) 픽셀은 무시한다.
    fun isPlainFace(pixels: IntArray): Boolean {
        for (p in pixels) {
            if (((p ushr 24) and 0xFF) < 16) continue
            val r = (p shr 16) and 0xFF
            val g = (p shr 8) and 0xFF
            val b = p and 0xFF
            if (maxOf(r, g, b) - minOf(r, g, b) > 24) return false
        }
        return true
    }

    // 키별 메시지 기록. 순수 로직(시간순 병합·자르기)이라 단위 테스트한다.
    class KeyedHistory<T>(private val timeOf: (T) -> Long, private val max: Int = MAX_HISTORY) {
        private val map = HashMap<String, MutableList<T>>()

        fun get(key: String): List<T> = map[key]?.toList() ?: emptyList()

        fun isEmpty(key: String): Boolean = map[key].isNullOrEmpty()

        fun set(key: String, items: List<T>) {
            map[key] = trim(items, max).toMutableList()
        }

        fun add(key: String, item: T): List<T> {
            val list = map.getOrPut(key) { mutableListOf() }
            list.add(item)
            val t = trim(list, max).toList()
            map[key] = t.toMutableList()
            return t
        }

        fun remove(key: String) { map.remove(key) }

        // key 기록에서 item 하나만(같은 객체) 뺀다. 비면 key도 지운다. 뺐으면 true.
        fun removeOne(key: String, item: T): Boolean {
            val list = map[key] ?: return false
            val i = list.indexOfFirst { it === item }
            if (i < 0) return false
            list.removeAt(i)
            if (list.isEmpty()) map.remove(key)
            return true
        }

        // item을 key 기록에 시간순으로 넣고(같은 시간이면 뒤에) 자른다.
        fun insert(key: String, item: T): List<T> {
            val merged = ((map[key] ?: mutableListOf<T>()) + item).sortedBy(timeOf)
            val t = trim(merged, max).toList()
            map[key] = t.toMutableList()
            return t
        }

        // from 기록을 to 기록에 시간순으로 합치고(안정 정렬) 자른 뒤 from은 지운다.
        fun move(from: String, to: String): List<T> {
            if (from == to) return get(to)
            val src = map.remove(from) ?: mutableListOf()
            val merged = ((map[to] ?: mutableListOf<T>()) + src).sortedBy(timeOf)
            val t = trim(merged, max).toList()
            map[to] = t.toMutableList()
            return t
        }

        fun clear() { map.clear() }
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

    // 원형 자르기 계산: 한 변은 짧은 쪽, 원본을 가운데에 맞추는 왼쪽·위 오프셋(음수 = 넘치는 부분).
    fun circleSide(w: Int, h: Int): Int = minOf(w, h)
    fun circleOffsetX(w: Int, side: Int): Float = (side - w) / 2f
    fun circleOffsetY(h: Int, side: Int): Float = (side - h) / 2f
    fun circleRadius(side: Int): Float = side / 2f

    const val CHAT_ID = 2
    const val TAG_PREFIX = "onlydm.chat:"

    // 대화별 알림 태그. 같은 키는 항상 같은 태그이고, 서로 다른 키는 절대 겹치지 않는다(문자열 그대로 사용).
    enum class Held { DROP, POST_NAMED, POST_ANON, POST_ANON_QUIET }

    // 보류한 이름 없는 알림의 조회 결과: 못 찾으면 익명으로(아직 대화를 보는 중이면 소리 없이), 보고 있는 대화와 같으면 버리고, 다르면 그 이름으로 띄운다.
    fun heldOutcome(found: String?, viewing: String?): Held = when {
        found == null -> if (viewing != null) Held.POST_ANON_QUIET else Held.POST_ANON
        viewing != null && found == viewing -> Held.DROP
        else -> Held.POST_NAMED
    }

    // 사진 해시로 붙인 이름(known)을 ChatLookup 결과(found)로 다시 확인한 뒤 할 일.
    // KEEP: 못 찾았거나 같음. FORGET: 알림이 이미 사라짐 → 기록에서만 뺀다. HIDE: 찾은 대화를 보는 중 → 빼고 새 알림은 없음. MOVE: 찾은 대화로 옮긴다.
    enum class FaceFix { KEEP, FORGET, HIDE, MOVE }

    fun faceRecheck(known: String, found: String?, knownActive: Boolean, viewingFound: Boolean): FaceFix = when {
        found.isNullOrBlank() || found == known -> FaceFix.KEEP
        !knownActive -> FaceFix.FORGET
        viewingFound -> FaceFix.HIDE
        else -> FaceFix.MOVE
    }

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
