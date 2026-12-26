package app.onlydm

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Person
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import android.webkit.CookieManager
import java.util.Locale

// Chrome 인스타 웹 푸시를 넘겨받아 OnlyDM 알림으로 바꾸고, 직접 받은 푸시도 여기서 띄운다. 알림 내용은 메모리에만 두고 로그·파일에 쓰지 않는다.
class DmListenerService : NotificationListenerService() {

    override fun onListenerConnected() {
        super.onListenerConnected()
        NotifDiag.boot(this)
        DirectPush.start(this)
        NotifDiag.log(this, "listener", mapOf("e" to "connected"))
        val prefs = getSharedPreferences(PREFS, MODE_PRIVATE)
        if (!prefs.getBoolean(KEY_ENABLED, true)) return
        try {
            val active = activeNotifications ?: return
            val action = chromeAction(this)
            val parsed = ArrayList<DmNotif>()
            for (sbn in active) {
                if (sbn.packageName != DmNotifRules.PACKAGE) continue
                val n = sbn.notification
                val channelId = n.channelIdCompat()
                val subText = n.subText()
                if (!DmNotifParser.isInstagram(channelId, subText)) continue
                val x = n.extras
                val msg = DmNotifParser.parse(
                    sbn.packageName, channelId, subText,
                    x.getCharSequence(Notification.EXTRA_TITLE)?.toString(),
                    x.getCharSequence(Notification.EXTRA_TEXT)?.toString()
                )
                val nm = getSystemService(NotificationManager::class.java)
                if (nm != null && DirectNotice.shouldCancelChrome(appVisible, canShow(nm))) cancelNotification(sbn.key)
                parsed.add(msg)
            }
            if (action == ChromeAction.SIMPLE && DmNotifLogic.shouldPostOwnNotification(appVisible)) {
                // 놓친 메시지가 있었으면 일반 알림을 한 번만 띄운다.
                DmNotifLogic.missedMessage(parsed)?.let { postSimple(this, it) }
            }
        } catch (e: RuntimeException) {
            // 연결 직후 일시 오류는 무시한다.
        }
    }

    override fun onListenerDisconnected() {
        super.onListenerDisconnected()
        NotifDiag.log(this, "listener", mapOf("e" to "disconnected"))
    }

    override fun onNotificationPosted(sbn: StatusBarNotification) {
        if (sbn.packageName == INSTAGRAM_PACKAGE) {
            // 인스타 앱 알림은 진단 기록만 한다. 릴리스에서는 설정도 읽지 않는다.
            if (BuildConfig.DEBUG && getSharedPreferences(PREFS, MODE_PRIVATE).getBoolean(KEY_ENABLED, true)) {
                val x = sbn.notification.extras
                NotifDiag.log(this, "ig") {
                    mapOf(
                        "ch" to NotifDiagFormat.shape(sbn.notification.channelIdCompat()),
                        "summary" to ((sbn.notification.flags and Notification.FLAG_GROUP_SUMMARY) != 0).toString(),
                        "title" to NotifDiagFormat.shape(x.getCharSequence(Notification.EXTRA_TITLE)?.toString()),
                        "text" to NotifDiagFormat.shape(x.getCharSequence(Notification.EXTRA_TEXT)?.toString()),
                        "h" to NotifDiagFormat.tailHash(x.getCharSequence(Notification.EXTRA_TEXT)?.toString())
                    )
                }
            }
            return
        }
        if (sbn.packageName != DmNotifRules.PACKAGE) return
        val n = sbn.notification
        val extras = n.extras
        val channelId = n.channelIdCompat()
        val subText = n.subText()
        if (!DmNotifParser.isInstagram(channelId, subText)) return
        val prefs = getSharedPreferences(PREFS, MODE_PRIVATE)
        if (!prefs.getBoolean(KEY_ENABLED, true)) return
        val edit = prefs.edit().putLong(KEY_LAST_SEEN, System.currentTimeMillis())
        if (channelId != null) edit.putString(KEY_CHANNEL, channelId)
        edit.apply()

        val nm = getSystemService(NotificationManager::class.java)
        if (nm != null && DirectNotice.shouldCancelChrome(appVisible, canShow(nm))) cancelNotification(sbn.key)

        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()
        val text = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()
        val msg = DmNotifParser.parse(sbn.packageName, channelId, subText, title, text)
        NotifDiag.log(this, "chrome") {
            mapOf(
                "kind" to (if (msg is DmNotif.Message) "Message" else "Drop"),
                "chat" to (msg is DmNotif.Message && msg.chat != null).toString(),
                "sender" to (msg is DmNotif.Message && msg.sender != null).toString(),
                "title" to NotifDiagFormat.shape(title),
                "text" to NotifDiagFormat.shape(text),
                "h" to NotifDiagFormat.tailHash(text),
                "icon" to (n.getLargeIcon() != null).toString()
            )
        }
        if (msg !is DmNotif.Message || !DmNotifLogic.shouldPostOwnNotification(appVisible)) return
        if (chromeAction(this) == ChromeAction.SIMPLE) postSimple(this, msg)
    }

    private fun Notification.channelIdCompat(): String? =
        if (Build.VERSION.SDK_INT >= 26) channelId else null

    private fun Notification.subText(): String? = extras.getCharSequence(Notification.EXTRA_SUB_TEXT)?.toString()

    override fun onNotificationRemoved(sbn: StatusBarNotification) {
        if (sbn.packageName != packageName || sbn.id != DmNotifLogic.CHAT_ID) return
        if (sbn.notification.group != DmNotifLogic.GROUP_KEY) return
        val nm = getSystemService(NotificationManager::class.java) ?: return
        try {
            postSummaryFor(this, nm, sbn.key)
        } catch (e: RuntimeException) {
            // 무시
        }
    }

    companion object {
        const val INSTAGRAM_PACKAGE = "com.instagram.android"
        const val PREFS = "onlydm"
        const val KEY_ENABLED = "notify_enabled"
        const val KEY_NOTIFY_MODE = "notify_mode"
        const val KEY_CHANNEL = "chrome_ig_channel"
        const val KEY_SETUP_DONE = "setup_done"
        const val KEY_DIRECT_ARRIVED = "direct_arrived"
        const val KEY_DIRECT_GUIDE_DONE = "direct_guide_done"
        const val KEY_LAST_SEEN = "chrome_ig_last_seen"
        private const val KEY_ACCOUNT = "login_account"
        const val CHANNEL_ID = "dm"
        const val EXTRA_CHAT = "onlydm.chat"
        const val EXTRA_THREAD = "onlydm.thread"

        private val history = DmNotifLogic.KeyedHistory<Entry>()
        // history와 같은 잠금으로 다룬다.
        private val refs = HashMap<String, ConvRef>()
        private val threadNumbers = ThreadNumbers()
        @Volatile private var channelLang: String? = null
        private val tokenLock = Any()

        private val recentPushes = RecentPushes()

        // DirectPush가 해독한 푸시. 액티비티·서비스 없이 Context만으로 띄운다(handler 스레드).
        fun onDirectPush(ctx: Context, payload: ByteArray) {
            val prefs = ctx.getSharedPreferences(PREFS, MODE_PRIVATE)
            if (!prefs.getBoolean(KEY_ENABLED, true) || notifyMode(ctx) != DmNotifLogic.MODE_DIRECT) return
            if (!recentPushes.add(payload)) return
            val dm = DirectNotice.parse(payload) ?: return
            val loginId = readLogin()?.id
            NotifDiag.log(ctx, "own") {
                mapOf("e" to "direct", "account" to DirectNotice.account(loginId, dm.recipient).label)
            }
            val shown = when (val plan = DirectNotice.plan(dm, loginId, appVisible)) {
                is DirectPlan.Conversation -> {
                    val thread = threadNumbers.resolve(dm.recipient, dm.linkId, dm.thread)
                    postDetailed(ctx, System.currentTimeMillis(), plan.message, thread, dm.linkId)
                }
                is DirectPlan.Simple -> postSimple(ctx, plan.message)
                DirectPlan.Skip -> false
            }
            if (DirectNotice.shouldMarkArrived(shown, prefs.getBoolean(KEY_DIRECT_ARRIVED, false))) {
                prefs.edit().putBoolean(KEY_DIRECT_ARRIVED, true).apply()
            }
        }

        // 앱 알림이나 채널이 꺼져 있으면 notify를 불러도 뜨지 않는다.
        private fun canShow(nm: NotificationManager): Boolean = try {
            nm.areNotificationsEnabled() &&
                nm.getNotificationChannel(CHANNEL_ID)?.importance != NotificationManager.IMPORTANCE_NONE
        } catch (e: RuntimeException) {
            false
        }

        // 웹뷰를 쓸 수 없으면(업데이트 중 등) 읽기 실패(null)다. 로그아웃(Login(null))과 구분한다.
        internal fun readLogin(): Login? = try {
            Login(DirectNotice.loginId(CookieManager.getInstance().getCookie("https://www.instagram.com")))
        } catch (e: RuntimeException) {
            null
        }

        // 로그인 계정이 바뀌었거나 로그아웃했으면 이전 계정의 알림·기록을 지운다. 계정 번호는 로그에 남기지 않는다.
        fun checkAccount(ctx: Context) {
            val prefs = ctx.getSharedPreferences(PREFS, MODE_PRIVATE)
            val login = readLogin()
            val action = DirectNotice.accountAction(prefs.getString(KEY_ACCOUNT, null), login)
            if (action == AccountAction.KEEP) return
            if (action == AccountAction.CLEAR) cancelAll(ctx)
            // 로그아웃(id null)은 저장값을 지운다.
            prefs.edit().putString(KEY_ACCOUNT, login?.id).apply()
        }

        private class Entry(val sender: String?, val body: String, val time: Long)

        // 간단 알림: 모든 DM을 이름·내용 없이 고정 tag·id 알림 하나로 알린다. 메시지마다 다시 띄워 다시 울린다.
        // 돌려주는 값: 알림이 실제로 뜰 수 있게 띄웠는지.
        private fun postSimple(ctx: Context, m: DmNotif.Message): Boolean {
            val nm = ctx.getSystemService(NotificationManager::class.java) ?: return false
            if (DmNotifLogic.isViewing(viewing, m.chat, m.sender)) {
                // 지금 보고 있는 대화는 알림을 만들지 않는다.
                NotifDiag.log(ctx, "own", mapOf("e" to "skip-viewing"))
                return false
            }
            ensureChannel(nm)
            NotifDiag.log(ctx, "own", mapOf("key" to "generic"))
            val pi = PendingIntent.getActivity(
                ctx, DmNotifLogic.GENERIC_ID, openIntent(ctx),
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
            )
            val b = Notification.Builder(ctx, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_stat_dm)
                .setContentTitle(DmNotifLogic.genericTitle(Locale.getDefault().language))
                .setCategory(Notification.CATEGORY_MESSAGE)
                .setAutoCancel(true)
                .setContentIntent(pi)
            try {
                nm.notify(DmNotifLogic.GENERIC_TAG, DmNotifLogic.GENERIC_ID, b.build())
                return canShow(nm)
            } catch (e: RuntimeException) {
                // 알림 권한이 없으면 조용히 건너뛴다.
                return false
            }
        }

        // 직접 받기: 대화별 MessagingStyle 알림(최대 6줄) + 잠금 화면 공개 버전 + 2개 이상이면 요약 알림.
        private fun postDetailed(ctx: Context, time: Long, m: DmNotif.Message, number: String?, linkId: String?): Boolean {
            val nm = ctx.getSystemService(NotificationManager::class.java) ?: return false
            if (DmNotifLogic.isViewing(viewing, m.chat, m.sender)) {
                // 지금 보고 있는 대화는 알림도 기록도 만들지 않는다.
                NotifDiag.log(ctx, "own", mapOf("e" to "skip-viewing"))
                return false
            }
            ensureChannel(nm)
            val unnamed = m.chat == null && m.sender == null
            // 이름이 없으면 추측하지 않고 하나의 "Instagram" 대화(FALLBACK_KEY)에 쌓는다.
            val name = DmNotifLogic.chatKey(m.chat, m.sender)
            val key = NoticeTarget.key(linkId, number, name)
            val tag = DmNotifLogic.notificationTag(key)
            val restored = restoreIfEmpty(nm, key, tag)
            val entry = Entry(m.sender, m.body, time)
            // 번호 없는 공유가 와도 같은 대화에서 이미 알던 번호는 버리지 않는다.
            val shown = if (number == null) activeRefs(nm).firstOrNull { it.key == key }?.thread else null
            var thread = number
            val entries = synchronized(history) {
                if (thread == null) thread = refs[key]?.thread ?: shown
                refs[key] = ConvRef(key, name, thread)
                seed(key, restored)
                history.add(key, entry)
            }

            NotifDiag.log(ctx, "own") {
                mapOf(
                    "key" to (if (unnamed) "anon" else "chat"),
                    "named" to (!unnamed).toString(),
                    "h" to NotifDiagFormat.tailHash(m.body)
                )
            }
            return renderDetailed(ctx, nm, tag, key, m.chat, m.sender, thread, time, entries)
        }

        // 메모리 기록이 비어 있을 때만 떠 있는 알림에서 복원한다(아니면 빈 목록).
        private fun restoreIfEmpty(nm: NotificationManager, key: String, tag: String): List<Entry> =
            if (synchronized(history) { history.isEmpty(key) }) restoreEntries(nm, tag) else emptyList()

        // history 잠금 안에서 부른다. 그 사이 다른 기록이 생기지 않았을 때만 복원 목록을 넣는다.
        private fun seed(key: String, restored: List<Entry>) {
            if (restored.isNotEmpty() && history.isEmpty(key)) history.set(key, restored)
        }

        // 같은 tag로 떠 있는 우리 알림의 MessagingStyle 메시지를 읽어 복원한다. 실패하면 빈 목록.
        @Suppress("DEPRECATION")
        private fun restoreEntries(nm: NotificationManager, tag: String): List<Entry> {
            return try {
                val sbn = nm.activeNotifications.firstOrNull { isChatTag(it, tag) } ?: return emptyList()
                val arr = sbn.notification.extras.getParcelableArray(Notification.EXTRA_MESSAGES) ?: return emptyList()
                val out = ArrayList<Entry>()
                for (p in arr) {
                    val b = p as? android.os.Bundle ?: continue
                    val text = b.getCharSequence("text")?.toString() ?: continue
                    val time = b.getLong("time")
                    var name: String? = null
                    if (Build.VERSION.SDK_INT >= 28) {
                        val person = b.get("sender_person") as? Person
                        name = person?.name?.toString()
                    }
                    if (name == null) name = b.getCharSequence("sender")?.toString()
                    if (name == DmNotifLogic.DEFAULT_NAME || name.isNullOrBlank()) name = null
                    out.add(Entry(name, text, time))
                }
                DmNotifLogic.trim(out).toList()
            } catch (e: Exception) {
                emptyList()
            }
        }

        private fun renderDetailed(
            ctx: Context, nm: NotificationManager, tag: String, key: String, chat: String?, sender: String?,
            thread: String?, postTime: Long, entries: List<Entry>
        ): Boolean {
            val lang = Locale.getDefault().language
            val selfName = DmNotifLogic.selfName(lang)
            val me = if (Build.VERSION.SDK_INT >= 28) Person.Builder().setName(selfName).build() else null
            val style = if (me != null) Notification.MessagingStyle(me) else
                @Suppress("DEPRECATION") Notification.MessagingStyle(selfName)
            val layout = DmNotifLogic.conversationLayout(chat, sender)
            if (layout.title != null) style.setConversationTitle(layout.title)
            if (Build.VERSION.SDK_INT >= 28) style.setGroupConversation(layout.isGroup)
            for (e in entries) {
                val senderName = DmNotifLogic.messageSenderName(e.sender, chat, sender, layout.isGroup)
                if (Build.VERSION.SDK_INT >= 28) {
                    val pb = Person.Builder().setName(senderName)
                    style.addMessage(Notification.MessagingStyle.Message(e.body, e.time, pb.build()))
                } else {
                    @Suppress("DEPRECATION")
                    style.addMessage(Notification.MessagingStyle.Message(e.body, e.time, senderName))
                }
            }

            val open = openIntent(ctx)
            val chatName = chat?.takeIf { it.isNotBlank() } ?: sender?.takeIf { it.isNotBlank() }
            val token = if (chatName != null || thread != null) openToken(ctx) else null
            val extras = DmNotifLogic.openExtras(false, chatName, token, thread)
            for ((k, v) in extras) open.putExtra(k, v)
            // 대화마다 Intent가 달라지도록 data Uri에 키를 넣어 PendingIntent가 서로 덮어쓰지 않게 한다.
            open.data = Uri.Builder().scheme("onlydm").authority("chat").appendPath(key).build()
            val pi = PendingIntent.getActivity(
                ctx, DmNotifLogic.CHAT_ID, open, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
            )

            val b = Notification.Builder(ctx, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_stat_dm)
                .setStyle(style)
                .setCategory(Notification.CATEGORY_MESSAGE)
                .setAutoCancel(true)
                .setWhen(postTime)
                .setShowWhen(true)
                .setGroup(DmNotifLogic.GROUP_KEY)
                .setVisibility(Notification.VISIBILITY_PRIVATE)
                .setPublicVersion(buildPublicVersion(ctx, lang))
                .setContentIntent(pi)
                // 프로세스가 다시 떠도 열린 대화의 알림을 찾을 수 있게 알림에 이름·번호를 남긴다.
                .addExtras(Bundle().apply {
                    putString(EXTRA_CHAT, DmNotifLogic.chatKey(chat, sender))
                    if (thread != null) putString(EXTRA_THREAD, thread)
                })
            try {
                nm.notify(tag, DmNotifLogic.CHAT_ID, b.build())
            } catch (e: RuntimeException) {
                // 알림 권한이 없으면 조용히 건너뛴다.
                return false
            }
            try {
                postSummaryFor(ctx, nm, null)
            } catch (e: RuntimeException) {
                // 요약만 실패한 것은 무시한다.
            }
            return canShow(nm)
        }

        // 채널 만들기는 시스템 호출이라 언어가 바뀌었을 때만 다시 한다(이름도 언어에 따라 갱신).
        private fun ensureChannel(nm: NotificationManager) {
            val lang = Locale.getDefault().language
            if (lang == channelLang) return
            val name = if (lang == "ko") "새 메시지" else "New messages"
            nm.createNotificationChannel(
                NotificationChannel(CHANNEL_ID, name, NotificationManager.IMPORTANCE_HIGH)
            )
            channelLang = lang
        }

        // 설치별 알림 토큰. 없거나 망가졌으면 새로 만들어 저장한다(값은 로그에 남기지 않는다).
        fun openToken(ctx: Context): String = synchronized(tokenLock) {
            val prefs = ctx.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            prefs.getString(OpenToken.PREF_KEY, null)?.takeIf { OpenToken.isValid(it) } ?: OpenToken.generate().also {
                prefs.edit().putString(OpenToken.PREF_KEY, it).commit()
            }
        }

        private fun notifyMode(ctx: Context): String {
            val raw = ctx.getSharedPreferences(PREFS, MODE_PRIVATE).getString(KEY_NOTIFY_MODE, null)
            return DmNotifLogic.parseNotifyMode(raw)
        }

        private fun chromeAction(ctx: Context): ChromeAction =
            DirectNotice.chromeAction(notifyMode(ctx), DirectPush.currentSubscription(ctx) != null,
                DirectPush.connectionAlive(), readLogin()?.id != null)

        private fun isChatTag(s: StatusBarNotification, tag: String): Boolean =
            s.tag == tag && s.id == DmNotifLogic.CHAT_ID

        // extra 없는 intent: 앱을 열면 DM 목록이 보인다.
        private fun openIntent(ctx: Context): Intent = Intent(ctx, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)

        // 잠금 화면 공개 버전: 간단 알림과 같은 제목만 넣고 이름·본문은 넣지 않는다.
        private fun buildPublicVersion(ctx: Context, lang: String): Notification =
            Notification.Builder(ctx, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_stat_dm)
                .setContentTitle(DmNotifLogic.publicTitle(lang))
                .setCategory(Notification.CATEGORY_MESSAGE)
                .build()

        // 앱이 보이면 간단히 알림을 지운다. 실패는 무시한다.
        fun cancelGeneric(ctx: Context) {
            try {
                ctx.getSystemService(NotificationManager::class.java)?.cancel(DmNotifLogic.GENERIC_TAG, DmNotifLogic.GENERIC_ID)
            } catch (e: RuntimeException) {
                // 무시
            }
        }

        // 알림 모드나 로그인 계정이 바뀌면 이전의 OnlyDM 알림과 메모리 기록을 모두 지운다. 실패는 무시한다.
        fun cancelAll(ctx: Context) {
            synchronized(history) {
                history.clear()
                refs.clear()
            }
            try {
                ctx.getSystemService(NotificationManager::class.java)?.cancelAll()
            } catch (e: RuntimeException) {
                // 무시
            }
        }

        // 대화 알림 하나를 지우고 요약을 다시 계산한다. 실패는 무시한다.
        private fun cancelChat(ctx: Context, nm: NotificationManager, tag: String) {
            try {
                nm.cancel(tag, DmNotifLogic.CHAT_ID)
                postSummaryFor(ctx, nm, null)
            } catch (e: RuntimeException) {
                // 무시
            }
        }

        // 요약 알림을 다시 띄운다. 활성 대화 알림이 2개 이상이면 "새 메시지 N개"를 보이고, 누르면 DM 목록(extra 없음)을 연다.
        fun postSummaryFor(ctx: Context, nm: NotificationManager, removedKey: String?) {
            val count = nm.activeNotifications.count {
                it.key != removedKey && it.id == DmNotifLogic.CHAT_ID && it.notification.group == DmNotifLogic.GROUP_KEY
            }
            if (count == 0) {
                nm.cancel(DmNotifLogic.SUMMARY_ID)
                return
            }
            val text = DmNotifLogic.summaryText(count)
            val b = Notification.Builder(ctx, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_stat_dm)
                .setCategory(Notification.CATEGORY_MESSAGE)
                .setAutoCancel(true)
                .setOnlyAlertOnce(true)
                .setGroup(DmNotifLogic.GROUP_KEY)
                .setGroupSummary(true)
                .setVisibility(Notification.VISIBILITY_PRIVATE)
                .setPublicVersion(buildPublicVersion(ctx, Locale.getDefault().language))
                .setContentIntent(
                    PendingIntent.getActivity(
                        ctx, DmNotifLogic.SUMMARY_ID, openIntent(ctx),
                        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
                    )
                )
            if (text != null) b.setContentText(text).setStyle(Notification.InboxStyle().setSummaryText(text))
            else b.setStyle(Notification.InboxStyle())
            nm.notify(DmNotifLogic.SUMMARY_ID, b.build())
        }

        @Volatile var viewing: String? = null
        @Volatile private var appVisible: Boolean = false


        fun setAppVisible(visible: Boolean) {
            appVisible = visible
        }

        // 지금 보고 있는 대화(없으면 null). 이름이 있으면 그 대화의 알림·기록을 지우고 요약을 다시 계산한다.
        fun setViewing(ctx: Context, name: String?) {
            viewing = name
            NotifDiag.log(ctx, "own", mapOf("e" to "viewing", "set" to (name != null).toString()))
            if (name == null) return
            clearOpened(ctx) { NoticeTarget.openedByName(it, name) }
        }

        // 앱에 보이는 주소가 대화면 그 번호의 알림·기록을 지운다.
        fun onThreadShown(ctx: Context, url: String?) {
            val thread = ThreadNumber.fromUrl(url) ?: return
            clearOpened(ctx) { NoticeTarget.openedByThread(it, thread) }
        }

        private fun clearOpened(ctx: Context, select: (Collection<ConvRef>) -> Set<String>) {
            val nm = ctx.getSystemService(NotificationManager::class.java) ?: return
            val active = activeRefs(nm)
            val keys = synchronized(history) {
                // 떠 있는 알림과 메모리 기록(밀어서 지운 것 포함)을 함께 본다.
                select(refs.values + active).onEach {
                    history.remove(it)
                    refs.remove(it)
                }
            }
            if (notifyMode(ctx) != DmNotifLogic.MODE_DIRECT) return
            for (key in keys) cancelChat(ctx, nm, DmNotifLogic.notificationTag(key))
        }

        private fun activeRefs(nm: NotificationManager): List<ConvRef> = try {
            nm.activeNotifications.mapNotNull { s ->
                val tag = s.tag
                if (s.id != DmNotifLogic.CHAT_ID || tag == null || !tag.startsWith(DmNotifLogic.TAG_PREFIX)) null
                else ConvRef(
                    tag.removePrefix(DmNotifLogic.TAG_PREFIX),
                    s.notification.extras.getString(EXTRA_CHAT),
                    s.notification.extras.getString(EXTRA_THREAD)
                )
            }
        } catch (e: RuntimeException) {
            emptyList()
        }
    }
}
