package app.onlydm

import android.content.Context
import android.util.Log
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL

// 원격 규칙(데이터만). 받은 JSON은 검사를 통과한 것만 앱 전용 저장소에 두고 다음 시작에 쓴다.
object RemoteRules {
    private const val TAG = "OnlyDM"

    // 저장소가 아직 비공개라 규칙 파일이 공개되기 전에는 404가 되어 내장 규칙을 쓴다(PLAN E8). https:// 만 허용.
    const val URL = "https://raw.githubusercontent.com/tg383520/OnlyDM/HEAD/rules/remote-rules.json"

    const val MAX_BYTES = 64 * 1024
    private const val PREFS = "onlydm_remote_rules"
    private const val KEY = "json"

    // inject/remote-rules.js의 허용 키와 같게 둔다.
    private val STRING_KEYS = setOf(
        "shareArticle", "shareReel", "sharePost", "textReelKo", "textReelEn", "textPostKo", "textPostEn",
        "storyTray", "storyItem", "storyLabel", "storyUnseen", "storyViewLabel", "storyCloseLabel"
    )
    private val LIST_KEYS = setOf("closeLabels", "backLabels")

    @Volatile private var started = false

    // 200만 새 규칙으로 본다. 404 등은 "업데이트 없음"이라 캐시를 그대로 둔다.
    fun isOkStatus(code: Int): Boolean = code == 200

    fun isHttps(url: String): Boolean = url.startsWith("https://") && url.length > 8

    // 상한을 넘으면 null(전부 읽지 않고 중단).
    fun readCapped(input: InputStream, max: Int = MAX_BYTES): String? {
        val out = ByteArrayOutputStream()
        val buf = ByteArray(4096)
        while (true) {
            val n = input.read(buf)
            if (n < 0) break
            if (out.size() + n > max) return null
            out.write(buf, 0, n)
        }
        return out.toString("UTF-8")
    }

    // 객체이고 허용 키만, 값은 문자열 또는 문자열 배열일 때 true. 세부 검사는 JS 쪽 검증기가 한다.
    fun isValidShape(text: String): Boolean {
        val obj = try { JSONObject(text) } catch (e: JSONException) { return false }
        val keys = obj.keys()
        while (keys.hasNext()) {
            val k = keys.next()
            val v = obj.get(k)
            val ok = when (k) {
                in STRING_KEYS -> v is String
                in LIST_KEYS -> v is JSONArray && (0 until v.length()).all { v.get(it) is String }
                else -> false
            }
            if (!ok) return false
        }
        return true
    }

    // JSON 텍스트를 JS 문자열 리터럴로 안전하게 감싼다. 페이지의 JS가 JSON.parse로 읽는다(코드로 실행되지 않음).
    fun jsLiteral(json: String): String {
        val sb = StringBuilder("window.__onlydmRemoteRules=\"")
        for (c in json) {
            when {
                c == '\\' -> sb.append("\\\\")
                c == '"' -> sb.append("\\\"")
                c == '<' -> sb.append("\\u003c")
                c < ' ' || c == '\u2028' || c == '\u2029' ->
                    sb.append("\\u").append(Integer.toHexString(c.code or 0x10000).substring(1))
                else -> sb.append(c)
            }
        }
        return sb.append("\";\n").toString()
    }

    // 번들 앞에 붙일 JS. 캐시가 없으면 빈 문자열.
    fun prefix(ctx: Context): String {
        val cached = ctx.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, null)
        return if (cached != null && cached.length <= MAX_BYTES && isValidShape(cached)) jsLiteral(cached) else ""
    }

    // 앱 시작당 한 번, 백그라운드에서 받아 검사를 통과하면 저장한다(이번 실행에는 쓰지 않고 다음 시작에 쓴다).
    fun refreshOnce(ctx: Context, url: String = URL) {
        if (started || !isHttps(url)) return
        started = true
        val app = ctx.applicationContext
        Thread {
            try {
                val text = fetch(url) ?: return@Thread
                if (isValidShape(text)) {
                    app.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, text).apply()
                }
            } catch (e: IOException) {
                Log.w(TAG, "remote rules failed: ${e.javaClass.simpleName}")
            } catch (e: RuntimeException) {
                Log.w(TAG, "remote rules failed: ${e.javaClass.simpleName}")
            }
        }.start()
    }

    private fun fetch(url: String): String? {
        val conn = URL(url).openConnection() as HttpURLConnection
        try {
            conn.connectTimeout = 5000
            conn.readTimeout = 5000
            conn.instanceFollowRedirects = false
            if (!isOkStatus(conn.responseCode)) return null
            if (conn.contentLengthLong > MAX_BYTES) return null
            return conn.inputStream.use { readCapped(it) }
        } finally {
            conn.disconnect()
        }
    }
}
