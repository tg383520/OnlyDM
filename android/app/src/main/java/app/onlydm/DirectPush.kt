package app.onlydm

import android.annotation.SuppressLint
import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.net.ConnectivityManager
import android.net.Network
import android.os.Handler
import android.os.HandlerThread
import android.os.PowerManager
import android.os.SystemClock
import java.util.UUID
import java.util.concurrent.TimeUnit
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener

// Mozilla autopush 웹소켓 유지. 저장된 모드가 direct일 때만 연결한다.
// 상태는 handler 스레드에서만 바꾼다. 로그에는 내용·주소·키·ID를 남기지 않는다.
@SuppressLint("StaticFieldLeak") // applicationContext만 보관한다.
object DirectPush {
    class Subscription(val endpoint: String, val p256dh: String, val auth: String)

    // 해독한 푸시를 받는 곳. handler 스레드에서 부른다. 알람만으로 뜬 프로세스에서도 연결돼 있게 기본값으로 둔다.
    @Volatile var onPush: ((Context, ByteArray) -> Unit)? = { c, payload -> DmListenerService.onDirectPush(c, payload) }

    private const val SERVER = "wss://push.services.mozilla.com/"
    private const val PREFS = "onlydm_direct"
    private const val KEY_UAID = "uaid"
    private const val KEY_APP_KEY = "app_key"
    private const val KEY_CHANNEL = "channel"
    private const val KEY_ENDPOINT = "endpoint"
    private const val KEY_PRIV = "priv"
    private const val KEY_PUB = "pub"
    private const val KEY_AUTH = "auth"
    private const val CHECK_MS = 9 * 60_000L
    private const val HELLO_MS = 30_000L
    private const val PONG_MS = 10_000L
    private const val SUBSCRIBE_MS = 30_000L

    private val h by lazy { Handler(HandlerThread("onlydm-push").apply { start() }.looper) }
    private val http by lazy {
        OkHttpClient.Builder().connectTimeout(15, TimeUnit.SECONDS).readTimeout(0, TimeUnit.MILLISECONDS).build()
    }

    private var app: Context? = null // null이 아니면 실행 중
    @Volatile private var ws: WebSocket? = null
    private var helloAt: Long? = null
    @Volatile private var ready = false
    private var backoff = Backoff()
    @Volatile private var lastRx = 0L
    fun connectionAlive(): Boolean = DirectNotice.directConnectionAlive(ws != null, ready, SystemClock.elapsedRealtime(), lastRx)
    private var pingedAt = 0L
    private var network: Network? = null
    private var networkCallback: ConnectivityManager.NetworkCallback? = null
    private val waiting = LinkedHashMap<(Subscription?) -> Unit, Runnable>()
    @Volatile private var reconnectLock: PowerManager.WakeLock? = null
    @Volatile private var workLock: PowerManager.WakeLock? = null

    private val reconnect = Runnable { connect() }
    private val helloTimeout = Runnable { ws?.let { lost(it, "hello-timeout") } }
    private val pongTimeout = Runnable { ws?.let { if (lastRx < pingedAt) lost(it, "dead") } }

    private fun prefs(c: Context) = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    private fun shouldRun(c: Context): Boolean {
        val main = c.getSharedPreferences(DmListenerService.PREFS, Context.MODE_PRIVATE)
        return PushProtocol.shouldRun(
            main.getString(DmListenerService.KEY_NOTIFY_MODE, null),
            prefs(c).getString(KEY_APP_KEY, null),
            main.getBoolean(DmListenerService.KEY_ENABLED, true)
        )
    }

    private fun direct(c: Context): Boolean = c.getSharedPreferences(DmListenerService.PREFS, Context.MODE_PRIVATE)
        .getString(DmListenerService.KEY_NOTIFY_MODE, null) == DmNotifLogic.MODE_DIRECT

    private fun enabled(c: Context): Boolean = c.getSharedPreferences(DmListenerService.PREFS, Context.MODE_PRIVATE)
        .getBoolean(DmListenerService.KEY_ENABLED, true)

    fun currentSubscription(c: Context): Subscription? {
        val a = c.applicationContext
        if (!direct(a)) return null
        return subscription(a)
    }

    // 모드가 direct이고 구독 요청이 있었으면 연결과 점검 알람을 시작한다. 여러 번 불러도 된다.
    fun start(c: Context) {
        val a = c.applicationContext
        if (!shouldRun(a)) return
        h.post { begin(a) }
    }

    // 연결과 점검 알람을 멈춘다. 저장한 구독 정보는 남긴다.
    fun stop(c: Context) {
        val a = c.applicationContext
        h.post { halt(a) }
    }

    // 서버에 unregister를 보내고(오프라인이면 넘어감) 저장한 구독 정보·키와 연결을 지운다.
    fun unsubscribe(c: Context, onDone: (() -> Unit)? = null) {
        val a = c.applicationContext
        h.post {
            val p = prefs(a)
            val ch = p.getString(KEY_CHANNEL, null)
            val socket = ws
            if (ch != null && socket != null && ready) {
                socket.send(PushProtocol.unregister(ch))
                socket.close(1000, null)
                ws = null
            }
            p.edit().clear().commit()
            halt(a)
            onDone?.invoke()
        }
    }

    // 페이지가 넘긴 appServerKey로 구독한다. 결과는 handler 스레드에서 한 번 주며, 실패하면 null.
    fun subscribe(c: Context, appServerKey: String, onResult: (Subscription?) -> Unit) {
        val a = c.applicationContext
        h.post {
            if (!direct(a) || !enabled(a) || !PushProtocol.isValidAppKey(appServerKey)) {
                onResult(null)
                return@post
            }
            val p = prefs(a)
            if (p.getString(KEY_APP_KEY, null) != appServerKey || keys(a) == null) {
                val k = WebPushCrypto.generate()
                p.edit().putString(KEY_APP_KEY, appServerKey).putString(KEY_CHANNEL, UUID.randomUUID().toString())
                    .putString(KEY_PRIV, WebPushCrypto.b64(k.priv)).putString(KEY_PUB, WebPushCrypto.b64(k.pub))
                    .putString(KEY_AUTH, WebPushCrypto.b64(k.auth)).remove(KEY_ENDPOINT).commit()
                // 새 구독은 새 연결에서 등록한다.
                closeSocket()
            }
            val timeout = Runnable { waiting.remove(onResult)?.let { onResult(null) } }
            waiting[onResult] = timeout
            h.postDelayed(timeout, SUBSCRIBE_MS)
            begin(a)
            // 앞선 등록이 실패했으면 다시 연결해 등록한다.
            if (subscription(a) == null && helloAt != null) closeSocket()
            connect()
            deliver(a)
        }
    }

    internal fun onAlarm(c: Context) {
        val a = c.applicationContext
        if (shouldRun(a)) lock(a, false).acquire(15_000)
        h.post {
            if (!shouldRun(a)) {
                halt(a)
            } else if (app == null) {
                begin(a)
            } else {
                schedule(a)
                val socket = ws
                if (socket == null || !ready) {
                    // 절전으로 멈춘 시도는 버리고 새로 연결한다.
                    closeSocket()
                    connect()
                } else {
                    pingedAt = SystemClock.elapsedRealtime()
                    socket.send(PushProtocol.PING)
                    h.removeCallbacks(pongTimeout)
                    h.postDelayed(pongTimeout, PONG_MS)
                }
            }
        }
    }

    private fun begin(c: Context) {
        if (!shouldRun(c)) return
        if (app != null) return
        app = c
        backoff = Backoff()
        network = null
        val callback = object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(n: Network) {
                if (app == null || n == network) return
                val first = network == null
                network = n
                // 등록 직후 알려 주는 현재 네트워크는 진행 중인 연결을 끊지 않는다.
                if (first && ws != null) return
                diag("network")
                backoff = Backoff()
                closeSocket()
                connect()
            }
        }
        try {
            c.getSystemService(ConnectivityManager::class.java).registerDefaultNetworkCallback(callback, h)
            networkCallback = callback
        } catch (e: RuntimeException) {
            diag("network-failed", e.javaClass.simpleName)
        }
        schedule(c)
        connect()
    }

    private fun halt(c: Context) {
        val callback = networkCallback
        networkCallback = null
        if (callback != null) {
            try {
                c.getSystemService(ConnectivityManager::class.java).unregisterNetworkCallback(callback)
            } catch (e: RuntimeException) {
                diag("network-failed", e.javaClass.simpleName)
            }
        }
        app = null
        closeSocket()
        c.getSystemService(AlarmManager::class.java).cancel(alarmIntent(c))
        release(reconnectLock)
        release(workLock)
        val pending = waiting.toList()
        waiting.clear()
        for ((onResult, timeout) in pending) {
            h.removeCallbacks(timeout)
            onResult(null)
        }
    }

    private fun alarmIntent(c: Context): PendingIntent = PendingIntent.getBroadcast(
        c, 0, Intent(c, PushAlarm::class.java), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
    )

    private fun schedule(c: Context) {
        c.getSystemService(AlarmManager::class.java).setAndAllowWhileIdle(
            AlarmManager.ELAPSED_REALTIME_WAKEUP, SystemClock.elapsedRealtime() + CHECK_MS, alarmIntent(c)
        )
    }

    // 재연결 결과를 기다리지 않고 지금 소켓과 타이머를 버린다.
    private fun closeSocket() {
        h.removeCallbacks(reconnect)
        h.removeCallbacks(helloTimeout)
        h.removeCallbacks(pongTimeout)
        val old = ws
        ws = null
        helloAt = null
        ready = false
        old?.cancel()
    }

    private fun connect() {
        val c = app ?: return
        if (ws != null) return
        if (!shouldRun(c)) {
            halt(c)
            return
        }
        h.removeCallbacks(reconnect)
        diag("connect")
        ws = http.newWebSocket(Request.Builder().url(SERVER).build(), object : WebSocketListener() {
            override fun onOpen(webSocket: WebSocket, response: Response) {
                webSocket.send(PushProtocol.hello(prefs(c).getString(KEY_UAID, "").orEmpty()))
            }

            override fun onMessage(webSocket: WebSocket, text: String) {
                lock(c, false).acquire(10_000)
                h.post { if (webSocket === ws) handle(c, webSocket, text) }
            }

            override fun onClosing(webSocket: WebSocket, code: Int, reason: String) {
                webSocket.close(1000, null)
                failed(webSocket, "close $code")
            }

            override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) =
                failed(webSocket, t.javaClass.simpleName)

            private fun failed(webSocket: WebSocket, why: String) {
                // handler로 넘기기 전에 잠들지 않게 여기서 먼저 잡는다.
                if (webSocket === ws) lock(c, true).acquire(HELLO_MS)
                h.post { lost(webSocket, why) }
            }
        })
        h.postDelayed(helloTimeout, HELLO_MS)
    }

    private fun lost(socket: WebSocket, why: String) {
        val c = app ?: return
        if (socket !== ws) return
        val at = helloAt
        val next = backoff.onLost(at != null, if (at == null) 0L else SystemClock.elapsedRealtime() - at)
        backoff = next.backoff
        closeSocket()
        diag("lost", why, next.delayMs)
        if (next.delayMs == 0L) {
            lock(c, true).acquire(HELLO_MS)
            connect()
        } else {
            release(reconnectLock)
            h.postDelayed(reconnect, next.delayMs)
        }
    }

    private fun handle(c: Context, socket: WebSocket, text: String) {
        if (!shouldRun(c)) {
            halt(c)
            return
        }
        lastRx = SystemClock.elapsedRealtime()
        val msg = PushProtocol.parse(text) ?: return
        val p = prefs(c)
        val state = PushState(
            p.getString(KEY_UAID, "").orEmpty(), p.getString(KEY_APP_KEY, "").orEmpty(),
            p.getString(KEY_CHANNEL, "").orEmpty(), p.getString(KEY_ENDPOINT, null)
        )
        val r = PushProtocol.react(state, msg) { decrypt(c, it) }
        if (r.state != state) {
            p.edit().putString(KEY_UAID, r.state.uaid).putString(KEY_ENDPOINT, r.state.endpoint).commit()
        }
        if (msg is ServerMessage.Hello && r.event != PushEvent.HELLO_FAILED) {
            h.removeCallbacks(helloTimeout)
            helloAt = lastRx
            release(reconnectLock)
        }
        if (msg !is ServerMessage.Pong) diag(r.event.name)
        when (r.event) {
            PushEvent.READY -> {
                ready = true
                deliver(c)
            }
            PushEvent.HELLO_FAILED -> {
                lost(socket, "hello-status")
                return
            }
            // 연결은 두고 다음 점검이나 구독 요청 때 다시 시도한다(바로 재시도하면 반복된다).
            PushEvent.REGISTER_FAILED -> {
                val pending = waiting.toList()
                waiting.clear()
                for ((onResult, timeout) in pending) {
                    h.removeCallbacks(timeout)
                    onResult(null)
                }
            }
            else -> Unit
        }
        val payload = r.payload
        if (payload != null) {
            try {
                onPush?.invoke(c, payload)
            } catch (e: RuntimeException) {
                diag("callback-failed", e.javaClass.simpleName)
            }
        }
        r.send?.let { socket.send(it) }
    }

    private fun keys(c: Context): WebPushCrypto.Keys? {
        val p = prefs(c)
        return try {
            WebPushCrypto.Keys(
                WebPushCrypto.unb64(p.getString(KEY_PRIV, null) ?: return null),
                WebPushCrypto.unb64(p.getString(KEY_PUB, null) ?: return null),
                WebPushCrypto.unb64(p.getString(KEY_AUTH, null) ?: return null)
            )
        } catch (e: IllegalArgumentException) {
            null
        }
    }

    private fun decrypt(c: Context, m: ServerMessage.Push): ByteArray? {
        val k = keys(c) ?: return null
        val body = try { WebPushCrypto.unb64(m.data) } catch (e: IllegalArgumentException) { return null }
        return if (m.encoding == "aesgcm") WebPushCrypto.decryptAesgcm(k, body, m.encryption, m.cryptoKey)
        else WebPushCrypto.decryptAes128gcm(k, body)
    }

    private fun subscription(c: Context): Subscription? {
        val p = prefs(c)
        return Subscription(
            p.getString(KEY_ENDPOINT, null) ?: return null,
            p.getString(KEY_PUB, null) ?: return null,
            p.getString(KEY_AUTH, null) ?: return null
        )
    }

    private fun deliver(c: Context) {
        if (waiting.isEmpty()) return
        val s = subscription(c) ?: return
        val pending = waiting.toList()
        waiting.clear()
        for ((onResult, timeout) in pending) {
            h.removeCallbacks(timeout)
            onResult(s)
        }
    }

    // reconnect용과 메시지·점검용 웨이크락을 따로 둔다(hello 때 재연결용만 푼다).
    @Synchronized
    private fun lock(c: Context, forReconnect: Boolean): PowerManager.WakeLock {
        (if (forReconnect) reconnectLock else workLock)?.let { return it }
        val l = c.getSystemService(PowerManager::class.java).newWakeLock(
            PowerManager.PARTIAL_WAKE_LOCK, if (forReconnect) "onlydm:push-reconnect" else "onlydm:push-work"
        )
        l.setReferenceCounted(false)
        if (forReconnect) reconnectLock = l else workLock = l
        return l
    }

    private fun release(l: PowerManager.WakeLock?) {
        if (l?.isHeld == true) l.release()
    }

    // 고정된 이름, 예외 종류·종료 코드, 대기 시간만 남긴다.
    private fun diag(event: String, why: String? = null, waitMs: Long? = null) {
        val c = app ?: return
        NotifDiag.log(c, "push") {
            buildMap {
                put("e", event)
                if (why != null) put("why", why)
                if (waitMs != null) put("wait", waitMs.toString())
            }
        }
    }
}

class PushAlarm : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) = DirectPush.onAlarm(context)
}
