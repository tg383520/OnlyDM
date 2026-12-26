package app.onlydm

import org.json.JSONArray
import org.json.JSONException

// 홈 스토리 줄 읽기의 순수 로직: 언제 읽을지, 받은 결과가 믿을 만한지, 숨은 웹뷰가 열어도 되는 주소.
object StoryTray {
    const val MODE_STORY = "story"
    const val INTERVAL_MS = 10 * 60 * 1000L
    const val RETRY_DELAY_MS = 15_000L
    const val MAX_CONSECUTIVE_FAILURES = 3
    const val SEEN_SETTLE_MS = 60_000L
    const val TIMEOUT_MS = 20_000L
    const val MAX_ITEMS = 30
    const val MAX_RAW = 200_000
    const val MAX_PHOTO_URL = 2000
    const val READ_URL = "https://www.instagram.com/"

    private val ID_RE = Regex("^[A-Za-z0-9._]{1,30}$")
    private val INBOX_PATHS = setOf("/direct/inbox/", "/direct/inbox", "/direct/")

    data class Item(val id: String, val photo: String, val unseen: Boolean, val close: Boolean = false)

    // 읽기를 시작할 때의 계정에 묶은 목록.
    data class Snapshot(val account: String, val items: List<Item>)

    // 마지막으로 받은 목록. 메모리에만 둔다(앱을 끄면 사라짐).
    // null = 아직 한 번도 못 읽음(페이지에 보내지 않음), 빈 목록 = 읽었더니 없음(페이지의 줄을 지움).
    @Volatile var latest: Snapshot? = null

    // 메인 웹뷰가 알려 준 "모드|경로" 문자열(따옴표 포함 가능)을 나눈다. 형식이 틀리면 null.
    fun parsePageState(raw: String?): Pair<String, String>? {
        val s = CssColor.unquote(raw) ?: return null
        val i = s.indexOf('|')
        if (i < 0) return null
        return s.substring(0, i) to s.substring(i + 1)
    }

    // 읽기 시점: story 모드 + 앱 보임 + DM 목록 + 읽는 중 아님 + (처음이거나 10분 경과, 또는 스토리에서 막 돌아옴).
    fun shouldRead(
        mode: String?, appVisible: Boolean, path: String?, now: Long, lastReadAt: Long?, busy: Boolean,
        cameFromStories: Boolean = false
    ): Boolean {
        if (mode != MODE_STORY || !appVisible || busy) return false
        if (path !in INBOX_PATHS) return false
        return cameFromStories || lastReadAt == null || now - lastReadAt >= INTERVAL_MS
    }

    fun isInboxPath(path: String?): Boolean = path in INBOX_PATHS

    // 숨은 웹뷰가 열어도 되는 주소: https 인스타 홈("/") 한 곳뿐(쿼리는 허용, 로그인·프로필 등은 막음).
    fun isReaderUrl(url: String?): Boolean {
        if (url == null) return false
        val uri = try { java.net.URI(url) } catch (e: Exception) { return false }
        if (!"https".equals(uri.scheme, ignoreCase = true)) return false
        if (uri.rawUserInfo != null) return false
        if (uri.port != -1 && uri.port != 443) return false
        val host = uri.host?.lowercase()?.removeSuffix(".") ?: return false
        if (host != "www.instagram.com") return false
        return uri.rawPath.isNullOrEmpty() || uri.rawPath == "/"
    }

    fun isPhotoUrl(url: String): Boolean {
        if (url.length > MAX_PHOTO_URL) return false
        val uri = try { java.net.URI(url) } catch (e: Exception) { return false }
        if (!"https".equals(uri.scheme, ignoreCase = true)) return false
        if (uri.rawUserInfo != null) return false
        if (uri.port != -1 && uri.port != 443) return false
        val host = uri.host?.lowercase()?.removeSuffix(".") ?: return false
        return HostPolicy.isCdnHost(host)
    }

    fun isValidId(id: String): Boolean = ID_RE.matches(id)

    // 읽기 스크립트가 낸 JSON 배열을 검사한다. 배열이 아니거나 너무 크면 null,
    // 항목 중 형식이 틀린 것은 버리고, 아이디가 겹치면 앞의 것만, 최대 30개.
    fun validate(raw: String?): List<Item>? {
        if (raw == null || raw.length > MAX_RAW) return null
        val arr = try { JSONArray(raw) } catch (e: JSONException) { return null }
        val out = ArrayList<Item>()
        val seen = HashSet<String>()
        for (i in 0 until arr.length()) {
            if (out.size >= MAX_ITEMS) break
            val o = arr.optJSONObject(i) ?: continue
            val id = o.opt("id") as? String ?: continue
            val photo = o.opt("photo") as? String ?: continue
            val unseen = o.opt("unseen") as? Boolean ?: continue
            // close가 없으면(옛 결과) 일반, 불리언이 아닌 값이면 항목을 버린다.
            val close = if (o.has("close")) (o.opt("close") as? Boolean ?: continue) else false
            if (!isValidId(id) || !isPhotoUrl(photo) || !seen.add(id)) continue
            out.add(Item(id, photo, unseen, close))
        }
        return out
    }
}
