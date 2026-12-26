package app.onlydm

import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject

// Mozilla autopush 메시지 처리와 재연결 간격 계산(순수 로직).

// 서버에 저장된 구독 상태. endpoint가 null이면 아직 등록 전.
internal data class PushState(val uaid: String, val appKey: String, val channel: String, val endpoint: String?)

internal sealed class ServerMessage {
    data class Hello(val status: Int, val uaid: String) : ServerMessage()
    data class Register(val status: Int, val channel: String, val endpoint: String) : ServerMessage()
    data class Push(
        val channel: String, val version: String, val data: String,
        val encoding: String, val encryption: String, val cryptoKey: String
    ) : ServerMessage()
    object Pong : ServerMessage()
}

internal enum class PushEvent { HELLO, READY, HELLO_FAILED, REGISTER_FAILED, PUSH, OTHER }

internal class Reaction(
    val state: PushState,
    val event: PushEvent,
    val send: String? = null,
    val payload: ByteArray? = null
)

internal enum class ModeAction { NONE, ENTER_DIRECT, LEAVE_DIRECT }

internal object PushProtocol {
    const val PING = "{}"
    private const val ACK_OK = 100
    private const val ACK_DECRYPT_FAILED = 101
    private const val ACK_NOT_DELIVERED = 102

    // 알림 받기가 켜져 있고 모드가 direct이며 구독 요청(appServerKey)이 있었을 때만 연결한다.
    fun shouldRun(mode: String?, appKey: String?, enabled: Boolean = true): Boolean =
        enabled && mode == DmNotifLogic.MODE_DIRECT && !appKey.isNullOrEmpty()

    // direct일 때만 UA에서 웹뷰 표시를 빼고, 아니면 원래 UA를 돌려준다.
    fun userAgentForMode(defaultUa: String, mode: String?): String =
        if (DmNotifLogic.parseNotifyMode(mode) == DmNotifLogic.MODE_DIRECT) {
            defaultUa.replace("; wv", "").replace("Version/4.0 ", "")
        } else {
            defaultUa
        }

    fun modeAction(prevMode: String, nextMode: String): ModeAction = when {
        prevMode != DmNotifLogic.MODE_DIRECT && nextMode == DmNotifLogic.MODE_DIRECT -> ModeAction.ENTER_DIRECT
        prevMode == DmNotifLogic.MODE_DIRECT && nextMode != DmNotifLogic.MODE_DIRECT -> ModeAction.LEAVE_DIRECT
        else -> ModeAction.NONE
    }

    // appServerKey는 압축하지 않은 P-256 공개키(65바이트, 0x04 시작)의 base64url.
    fun isValidAppKey(key: String): Boolean = try {
        WebPushCrypto.unb64(key).let { it.size == 65 && it[0] == 4.toByte() }
    } catch (e: IllegalArgumentException) {
        false
    }

    fun hello(uaid: String): String = JSONObject().put("messageType", "hello").put("use_webpush", true)
        .put("uaid", uaid).put("broadcasts", JSONObject()).toString()

    fun register(channel: String, appKey: String): String =
        JSONObject().put("messageType", "register").put("channelID", channel).put("key", appKey).toString()

    fun unregister(channel: String): String =
        JSONObject().put("messageType", "unregister").put("channelID", channel).toString()

    fun ack(channel: String, version: String, code: Int): String =
        JSONObject().put("messageType", "ack").put(
            "updates", JSONArray().put(JSONObject().put("channelID", channel).put("version", version).put("code", code))
        ).toString()

    fun parse(text: String): ServerMessage? {
        val m = try { JSONObject(text) } catch (e: JSONException) { return null }
        if (m.length() == 0) return ServerMessage.Pong
        return when (m.optString("messageType")) {
            "hello" -> ServerMessage.Hello(m.optInt("status"), m.optString("uaid"))
            "register" -> ServerMessage.Register(m.optInt("status"), m.optString("channelID"), m.optString("pushEndpoint"))
            "notification" -> {
                val h = m.optJSONObject("headers")
                ServerMessage.Push(
                    m.optString("channelID"), m.optString("version"), m.optString("data"),
                    h?.optString("encoding").orEmpty(), h?.optString("encryption").orEmpty(),
                    h?.optString("crypto_key").orEmpty()
                )
            }
            "ping" -> ServerMessage.Pong
            else -> null
        }
    }

    // 서버 메시지 하나를 받아 새 상태, 보낼 답, 해독한 내용을 돌려준다. decrypt는 실패하면 null.
    fun react(state: PushState, msg: ServerMessage, decrypt: (ServerMessage.Push) -> ByteArray?): Reaction =
        when (msg) {
            is ServerMessage.Hello ->
                if (msg.status != 200 || msg.uaid.isEmpty()) Reaction(state, PushEvent.HELLO_FAILED)
                else if (msg.uaid == state.uaid && state.endpoint != null) Reaction(state, PushEvent.READY)
                else {
                    // 서버가 새 uaid를 주면 예전 구독 주소는 쓸 수 없다.
                    val next = state.copy(uaid = msg.uaid, endpoint = null)
                    Reaction(next, PushEvent.HELLO, register(next.channel, next.appKey))
                }
            is ServerMessage.Register ->
                if (msg.channel != state.channel) Reaction(state, PushEvent.OTHER)
                else if (msg.status != 200 || msg.endpoint.isEmpty()) Reaction(state, PushEvent.REGISTER_FAILED)
                else Reaction(state.copy(endpoint = msg.endpoint), PushEvent.READY)
            is ServerMessage.Push -> {
                val mine = msg.channel == state.channel
                val payload = if (mine) decrypt(msg) else null
                val code = if (!mine) ACK_NOT_DELIVERED else if (payload == null) ACK_DECRYPT_FAILED else ACK_OK
                Reaction(state, PushEvent.PUSH, ack(msg.channel, msg.version, code), payload)
            }
            ServerMessage.Pong -> Reaction(state, PushEvent.OTHER)
        }
}

// 재연결 간격. quickUsed: 안정된 연결 뒤의 "바로 재연결"을 이미 썼는지, failures: 그 뒤 기다려 시도한 횟수.
internal data class Backoff(val failures: Int = 0, val quickUsed: Boolean = false) {
    class Next(val delayMs: Long, val backoff: Backoff)

    // hadHello: 끊긴 연결이 hello까지 성공했는지. aliveMs: hello 뒤 유지된 시간.
    fun onLost(hadHello: Boolean, aliveMs: Long): Next {
        // 오래 유지된 연결이 끊기면 처음부터 다시 센다. 바로 끊기기를 되풀이하면 간격이 늘어난다.
        val base = if (hadHello && aliveMs >= STABLE_MS) Backoff() else this
        if (hadHello && !base.quickUsed) return Next(0L, base.copy(quickUsed = true))
        val delay = minOf(MAX_MS, FIRST_MS shl minOf(base.failures, 8))
        return Next(delay, base.copy(failures = base.failures + 1))
    }

    companion object {
        const val FIRST_MS = 2_000L
        const val MAX_MS = 5 * 60_000L
        const val STABLE_MS = 60_000L
    }
}
