package app.onlydm

import org.json.JSONException
import org.json.JSONObject
import java.net.URLDecoder

// 직접 받은 푸시의 해석과 표시 판단(순수). 이름·본문·계정 ID는 로그에 남기지 않는다.

// DM 푸시 하나. message는 보낸 사람·대화방·본문, recipient는 받는 계정,
// thread는 대화 번호(params.f), linkId는 같은 대화를 잇는 params.ig의 id(각각 없으면 null).
internal data class DirectDm(
    val message: DmNotif.Message,
    val recipient: String?,
    val thread: String? = null,
    val linkId: String? = null
)

internal enum class AccountMatch(val label: String) { SAME("same"), DIFF("diff"), MISSING("missing") }

internal sealed class DirectPlan {
    object Skip : DirectPlan()
    // 받는 계정을 알 수 없을 때: 이름·내용 없는 간단 알림.
    data class Simple(val message: DmNotif.Message) : DirectPlan()
    data class Conversation(val message: DmNotif.Message) : DirectPlan()
}

internal enum class ChromeAction { REMOVE_ONLY, SIMPLE }

// 로그인 쿠키를 읽은 결과. id가 null이면 로그아웃. 읽기 자체에 실패한 것(모름)은 Login이 null이다.
internal data class Login(val id: String?)

internal enum class AccountAction { KEEP, SAVE, CLEAR }

internal object DirectNotice {
    private const val DM_PREFIX = "direct_v2"
    private const val LOGIN_COOKIE = "ds_user_id"
    private const val MAX_LINK_ID = 100

    // DM 푸시가 아니거나, JSON이 아니거나, 보여 줄 본문이 없으면 null.
    fun parse(payload: ByteArray): DirectDm? {
        val j = try { JSONObject(String(payload, Charsets.UTF_8)) } catch (e: JSONException) { return null }
        val params = j.optJSONObject("params")
        val isDm = text(params, "c")?.startsWith(DM_PREFIX) == true ||
            text(params, "collapse_key")?.startsWith(DM_PREFIX) == true ||
            text(params, "ig")?.startsWith("$DM_PREFIX?") == true
        if (!isDm) return null
        val body = text(j, "message")
        // 본문이 없거나 일반 안내 문구면 여기서 걸러진다.
        val parsed = DmNotifParser.parseText(body) as? DmNotif.Message ?: return null
        val title = text(j, "t")?.trim()
        val message = if (title == null || title == DmNotifLogic.DEFAULT_NAME) parsed else named(title, body!!.trim())
        return DirectDm(
            message,
            text(params, "u") ?: text(j, "u"),
            ThreadNumber.valid(text(params, "f")),
            linkId(text(params, "ig"))
        )
    }

    // title은 1:1이면 상대, 단체방이면 방 이름이다. 본문이 "A님이 <title>에: C"일 때만 단체방 글로 나눈다.
    private fun named(title: String, body: String): DmNotif.Message {
        val marker = "님이 ${title}에: "
        val at = body.indexOf(marker)
        if (at > 0) {
            val sender = body.substring(0, at)
            if (!sender.contains(": ") && !sender.contains('\n')) {
                return DmNotif.Message(sender, title, body.substring(at + marker.length))
            }
        }
        return DmNotif.Message(title, null, body)
    }

    private fun linkId(ig: String?): String? {
        if (ig == null || !ig.startsWith("$DM_PREFIX?")) return null
        val query = ig.substringAfter('?')
        val values = query.split('&').mapNotNull { part ->
            val pair = part.split('=', limit = 2)
            try {
                if (URLDecoder.decode(pair[0], "UTF-8") == "id" && pair.size == 2)
                    URLDecoder.decode(pair[1], "UTF-8") else null
            } catch (_: IllegalArgumentException) { null }
        }
        if (values.size != 1) return null
        val id = values.single()
        return id.takeIf { it.length <= MAX_LINK_ID && it.matches(Regex("[A-Za-z0-9._:-]+")) }
    }

    // 문자열이나 숫자 값만 읽는다. 비어 있거나 다른 형이면 null.
    private fun text(o: JSONObject?, key: String): String? {
        val v = o?.opt(key)
        return if (v is String || v is Number) v.toString().takeIf { it.isNotBlank() } else null
    }

    // "a=1; ds_user_id=2" 꼴의 쿠키 문자열에서 로그인 계정 ID. 없으면 null.
    fun loginId(cookies: String?): String? = cookies?.split(';')
        ?.map { it.trim() }
        ?.firstOrNull { it.startsWith("$LOGIN_COOKIE=") }
        ?.substringAfter('=')
        ?.takeIf { it.isNotBlank() }

    // 저장해 둔 계정과 지금 계정을 비교해 할 일. 저장된 번호가 없던 첫 확인은 저장만 한다.
    fun accountAction(saved: String?, login: Login?): AccountAction = when {
        login == null || saved == login.id -> AccountAction.KEEP
        saved == null -> AccountAction.SAVE
        else -> AccountAction.CLEAR
    }

    fun account(loginId: String?, recipient: String?): AccountMatch = when {
        loginId == null || recipient == null -> AccountMatch.MISSING
        loginId == recipient -> AccountMatch.SAME
        else -> AccountMatch.DIFF
    }

    fun plan(dm: DirectDm, loginId: String?, appVisible: Boolean): DirectPlan {
        if (loginId == null || !DmNotifLogic.shouldPostOwnNotification(appVisible)) return DirectPlan.Skip
        return when (account(loginId, dm.recipient)) {
            AccountMatch.SAME -> DirectPlan.Conversation(dm.message)
            AccountMatch.MISSING -> DirectPlan.Simple(dm.message)
            AccountMatch.DIFF -> DirectPlan.Skip
        }
    }

    // 첫 도착 표시를 새로 저장할지. shown은 직접 받은 알림이 실제로 화면에 뜰 수 있게 띄워졌는지다.
    fun shouldMarkArrived(shown: Boolean, alreadyMarked: Boolean): Boolean = shown && !alreadyMarked

    // Chrome 인스타 알림을 지운 뒤 할 일. 직접 받기 구독이 있으면 지우기만 하고, 없으면(등록 전·실패) 간단 알림.
    fun chromeAction(mode: String, subscribed: Boolean, connected: Boolean, loggedIn: Boolean): ChromeAction =
        if (mode == DmNotifLogic.MODE_DIRECT && subscribed && connected && loggedIn) ChromeAction.REMOVE_ONLY else ChromeAction.SIMPLE

    fun shouldCancelChrome(appVisible: Boolean, canShowNotification: Boolean): Boolean = appVisible || canShowNotification

    fun directConnectionAlive(hasSocket: Boolean, ready: Boolean, now: Long, lastRx: Long): Boolean =
        hasSocket && ready && now >= lastRx && now - lastRx <= 20 * 60_000L
}

// 최근 푸시의 해시만 메모리에 두어 다시 온 푸시를 거른다.
internal class RecentPushes(private val max: Int = 50) {
    private val seen = LinkedHashSet<String>()

    // 처음 보는 내용이면 true.
    @Synchronized
    fun add(payload: ByteArray): Boolean {
        val digest = java.security.MessageDigest.getInstance("SHA-256").digest(payload)
        if (!seen.add(java.util.Base64.getEncoder().encodeToString(digest))) return false
        if (seen.size > max) seen.remove(seen.first())
        return true
    }
}
