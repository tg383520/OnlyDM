package app.onlydm

import android.content.Context
import android.util.Log
import org.json.JSONException
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

// 새 버전 확인. GitHub releases/latest를 6시간에 한 번 읽어 versionName보다 높으면 알림 시트용 값을 만든다.
object UpdateCheck {
    private const val TAG = "OnlyDM"
    const val URL = "https://api.github.com/repos/tg383520/OnlyDM/releases/latest"
    // 응답에서 받은 주소는 쓰지 않는다. 항상 이 고정 주소만 연다.
    const val APK_URL = "https://github.com/tg383520/OnlyDM/releases/latest/download/OnlyDM.apk"
    const val INTERVAL_MS = 6L * 60 * 60 * 1000
    const val MAX_NOTES = 4000

    private const val PREFS = "onlydm_update"
    private const val KEY_LAST_CHECK = "lastCheck"
    private const val KEY_SKIPPED = "skipped"
    private const val KEY_LATEST = "latest"
    private const val KEY_NOTES = "notes"

    data class Release(val latest: String, val notes: String)

    @Volatile private var started = false
    @Volatile private var found: Release? = null

    // "v1.2.3"/"1.2.3" -> [1,2,3]. 숫자 자릿수만 허용, 아니면 null.
    fun parseVersion(s: String?): List<Int>? {
        if (s == null) return null
        val t = s.trim().removePrefix("v").removePrefix("V")
        if (t.isEmpty() || t.length > 32) return null
        val parts = t.split(".")
        val out = ArrayList<Int>()
        for (p in parts) {
            if (p.isEmpty() || p.length > 6 || !p.all { it in '0'..'9' }) return null
            out.add(p.toInt())
        }
        return out
    }

    // a>b 이면 양수, 같으면 0, 아니면 음수. 하나라도 잘못된 형식이면 null.
    fun compare(a: String?, b: String?): Int? {
        val x = parseVersion(a) ?: return null
        val y = parseVersion(b) ?: return null
        for (i in 0 until maxOf(x.size, y.size)) {
            val c = (x.getOrElse(i) { 0 }).compareTo(y.getOrElse(i) { 0 })
            if (c != 0) return c
        }
        return 0
    }

    // tag_name, body가 문자열인 객체만 받는다(body 없음/null은 빈 문자열). 태그가 버전 형식이 아니면 null.
    fun parseResponse(text: String): Release? {
        val o = try { JSONObject(text) } catch (e: JSONException) { return null }
        val tag = o.opt("tag_name") as? String ?: return null
        if (parseVersion(tag) == null) return null
        val body = when (val b = o.opt("body")) {
            null, JSONObject.NULL -> ""
            is String -> b
            else -> return null
        }
        return Release(tag.trim(), body.take(MAX_NOTES))
    }

    fun shouldShow(latest: String?, current: String, skipped: String?): Boolean {
        val c = compare(latest, current) ?: return false
        if (c <= 0) return false
        if (skipped != null && compare(latest, skipped) == 0) return false
        return true
    }

    fun isDue(now: Long, last: Long): Boolean = last <= 0 || now < last || now - last >= INTERVAL_MS

    fun skip(ctx: Context, version: String) {
        ctx.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY_SKIPPED, version).apply()
        if (found?.latest == version) found = null
    }

    // 보여 줄 새 버전이 있으면 JS에 넘길 JSON 문자열, 없으면 null.
    fun pending(ctx: Context): String? {
        val prefs = ctx.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val r = found ?: run {
            val l = prefs.getString(KEY_LATEST, null) ?: return null
            Release(l, prefs.getString(KEY_NOTES, "") ?: "")
        }
        if (!shouldShow(r.latest, BuildConfig.VERSION_NAME, prefs.getString(KEY_SKIPPED, null))) return null
        return JSONObject().put("current", BuildConfig.VERSION_NAME).put("latest", r.latest).put("notes", r.notes).toString()
    }

    // 앱 시작당 한 번, 6시간이 지났을 때만 백그라운드에서 받는다. 실패는 조용히 넘어간다.
    fun checkOnce(ctx: Context, onFound: (() -> Unit)? = null) {
        if (started) return
        started = true
        val app = ctx.applicationContext
        val prefs = app.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val now = System.currentTimeMillis()
        if (!isDue(now, prefs.getLong(KEY_LAST_CHECK, 0))) return
        // 시도 시각을 먼저 저장한다. 실패해도 6시간 안에는 다시 받지 않는다.
        prefs.edit().putLong(KEY_LAST_CHECK, now).apply()
        Thread {
            try {
                val text = fetch() ?: return@Thread
                val r = parseResponse(text) ?: return@Thread
                prefs.edit().putString(KEY_LATEST, r.latest).putString(KEY_NOTES, r.notes).apply()
                found = r
                onFound?.invoke()
            } catch (e: IOException) {
                Log.w(TAG, "update check failed: ${e.javaClass.simpleName}")
            } catch (e: RuntimeException) {
                Log.w(TAG, "update check failed: ${e.javaClass.simpleName}")
            }
        }.start()
    }

    private fun fetch(): String? {
        if (!RemoteRules.isHttps(URL)) return null
        val conn = URL(URL).openConnection() as HttpURLConnection
        try {
            conn.connectTimeout = 5000
            conn.readTimeout = 5000
            conn.instanceFollowRedirects = false
            conn.setRequestProperty("Accept", "application/vnd.github+json")
            conn.setRequestProperty("User-Agent", "OnlyDM-Android")
            if (!RemoteRules.isOkStatus(conn.responseCode)) return null
            if (conn.contentLengthLong > RemoteRules.MAX_BYTES) return null
            return conn.inputStream.use { RemoteRules.readCapped(it) }
        } finally {
            conn.disconnect()
        }
    }
}
