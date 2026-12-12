package app.onlydm

import org.json.JSONObject

object OpenChatJs {
    // 채팅 이름을 JSONObject.quote로 인코딩해 JS 호출 문자열을 만든다. 닫는 태그 모양은 슬래시를 이스케이프한다.
    fun build(name: String): String = call("openChatByName", name)

    private fun call(fn: String, arg: String): String {
        val q = JSONObject.quote(arg).replace("</", "<" + "\\" + "/")
        return "window.__onlydm&&window.__onlydm.$fn&&window.__onlydm.$fn(" + q + ")"
    }
}
