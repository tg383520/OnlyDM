package app.onlydm

import org.json.JSONObject

sealed class Command {
    object Status : Command()
    data class Open(val target: String) : Command()
    data class SetNotify(val on: Boolean) : Command()
    data class SetNotifyMode(val mode: String) : Command()
    object SetupDone : Command()
    object DirectGuideDone : Command()
    object StoryOn : Command()
    data class Viewing(val chat: String?) : Command()
    data class SkipUpdate(val version: String) : Command()
    data class PushSubscribe(val key: String, val reqId: String? = null) : Command()
    object PushUnsubscribe : Command()
}

object BridgeCommand {
    const val MAX_CHAT = 200
    val TARGETS = setOf("listener", "appNotif", "chromeChannel", "chromeInstagram", "batteryApp", "batteryChrome", "appInfo", "update")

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
                "setupDone" -> Command.SetupDone
                "directGuideDone" -> Command.DirectGuideDone
                "storyOn" -> Command.StoryOn
                "setNotify" -> {
                    val on = o.opt("on") as? Boolean ?: return null
                    Command.SetNotify(on)
                }
                "setNotifyMode" -> {
                    val m = o.opt("mode") as? String ?: return null
                    when (m) {
                        DmNotifLogic.MODE_SIMPLE, DmNotifLogic.MODE_DETAILED -> Command.SetNotifyMode(DmNotifLogic.MODE_SIMPLE)
                        DmNotifLogic.MODE_DIRECT -> Command.SetNotifyMode(DmNotifLogic.MODE_DIRECT)
                        else -> null
                    }
                }
                "pushSubscribe" -> {
                    val k = (o.opt("key") as? String)?.trim() ?: return null
                    if (k.isEmpty()) return null
                    val id = (o.opt("reqId") as? String)?.take(64)
                    Command.PushSubscribe(k, id)
                }
                "pushUnsubscribe" -> Command.PushUnsubscribe
                "skipUpdate" -> {
                    val v = (o.opt("version") as? String)?.trim() ?: return null
                    if (UpdateCheck.parseVersion(v) == null) null else Command.SkipUpdate(v)
                }
                "viewing" -> {
                    if (!o.has("chat")) return null
                    if (o.isNull("chat")) return Command.Viewing(null)
                    val c = (o.opt("chat") as? String)?.trim() ?: return null
                    if (c.isEmpty()) null else Command.Viewing(c.take(MAX_CHAT))
                }
                else -> null
            }
        } catch (e: Exception) {
            null
        }
    }
}
