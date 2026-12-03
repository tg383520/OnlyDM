package app.onlydm

import android.content.Context
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.Executors

// 디버그 빌드 전용 알림 진단 기록. 릴리스에서는 바로 반환한다. 이름·본문·id·tag는 쓰지 않는다.
object NotifDiag {
    private const val FILE = "notif-diag.log"
    private const val MAX_BYTES = 1_000_000L
    private val io = Executors.newSingleThreadExecutor()
    // 단일 스레드(io)에서만 쓴다.
    private val dateFormat = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.US)
    @Volatile private var booted = false

    fun log(ctx: Context, src: String, fields: Map<String, String> = emptyMap()) {
        if (!BuildConfig.DEBUG) return
        val now = System.currentTimeMillis()
        val dir = ctx.applicationContext.filesDir
        io.execute {
            try {
                // 시각 형식화와 줄 만들기는 기록 스레드에서 한다.
                val ts = dateFormat.format(Date(now))
                val text = NotifDiagFormat.line(ts, src, fields)
                val f = File(dir, FILE)
                val add = (text + "\n").toByteArray(Charsets.UTF_8)
                if (f.length() + add.size > MAX_BYTES) {
                    val bytes = f.readBytes()
                    val from = NotifDiagFormat.trimStart(bytes, add.size, MAX_BYTES)
                    if (from > 0) f.writeBytes(bytes.copyOfRange(from, bytes.size))
                }
                f.appendBytes(add)
            } catch (e: Exception) {
                // 진단 기록 실패는 무시한다.
            }
        }
    }

    // 필드 만들기(정규식·해시)가 무거울 때 쓴다. 릴리스에서는 fields를 아예 계산하지 않는다.
    inline fun log(ctx: Context, src: String, fields: () -> Map<String, String>) {
        if (BuildConfig.DEBUG) log(ctx, src, fields())
    }

    // 프로세스가 시작된 뒤 처음 한 번만 남긴다.
    fun boot(ctx: Context) {
        if (!BuildConfig.DEBUG || booted) return
        booted = true
        log(ctx, "boot")
    }
}
