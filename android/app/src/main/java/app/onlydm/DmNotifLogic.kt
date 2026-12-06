package app.onlydm

// 순수 Kotlin: 알림 id·태그·제목.
object DmNotifLogic {
    const val GENERIC_ID = 3
    const val GENERIC_TAG = "onlydm.generic"

    // 모든 DM 알림의 제목: 한국어면 한국어, 그 밖은 영어.
    fun genericTitle(lang: String): String =
        if (lang == "ko") "Instagram에서 메시지가 왔습니다" else "New message from Instagram"

    // 연결 직후 지운 알림 중 Message가 있으면 그 중 첫 번째(일반 알림을 한 번만 띄우기 위함), 없으면 null.
    fun missedMessage(parsed: List<DmNotif>): DmNotif.Message? = parsed.filterIsInstance<DmNotif.Message>().firstOrNull()

    // 지금 보는 대화방인지. 대화방 이름이 있으면 그것만, 없으면 보낸 사람과 비교한다.
    fun isViewing(viewing: String?, chat: String?, sender: String?): Boolean {
        if (viewing == null) return false
        return if (!chat.isNullOrBlank()) viewing == chat else viewing == sender
    }
}
