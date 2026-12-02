package app.onlydm

import org.json.JSONObject

sealed class Command {
    object Status : Command()
    data class Open(val target: String) : Command()
    data class SetNotify(val on: Boolean) : Command()
}

object BridgeCommand {
    val TARGETS = setOf("listener", "appNotif", "chromeChannel", "chromeInstagram", "batteryApp", "batteryChrome")

    // 알 수 없거나 형식이 틀린 메시지는 null(무시).
    fun parse(raw: String?): Command? {
        if (raw == null) return null
        return try {
            val o = JSONObject(raw)
            when (o.opt("cmd")) {
                "status" -> Command.Status
                "open" -> {
                    val t = o.opt("target") as? String ?: return null
                    if (t in TARGETS) Command.Open(t) else null
                }
                "setNotify" -> {
                    val on = o.opt("on") as? Boolean ?: return null
                    Command.SetNotify(on)
                }
                else -> null
            }
        } catch (e: Exception) {
            null
        }
    }
}
