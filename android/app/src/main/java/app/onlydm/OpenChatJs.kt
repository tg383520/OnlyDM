package app.onlydm

import org.json.JSONObject

object OpenChatJs {
    // 채팅 이름을 JSONObject.quote로 인코딩해 JS 호출 문자열을 만든다. 닫는 태그 모양은 슬래시를 이스케이프한다.
    fun build(name: String): String = call("openChatByName", name)

    // 보낸 사람 이름이 없는 알림: 본문(미리보기)으로 채팅방을 찾아 연다.
    fun buildPreview(body: String): String = call("openChatByPreview", body)

    // 본문(미리보기)이 같은 줄의 채팅 이름을 돌려주는 호출.
    fun buildFind(body: String): String = call("findChatByPreview", body)

    private fun call(fn: String, arg: String): String {
        val q = JSONObject.quote(arg).replace("</", "<" + "\\" + "/")
        return "window.__onlydm&&window.__onlydm.$fn&&window.__onlydm.$fn(" + q + ")"
    }
}
