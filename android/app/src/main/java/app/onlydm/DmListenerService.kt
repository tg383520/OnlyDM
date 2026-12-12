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
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import java.util.Locale

// Chrome 인스타 웹 푸시를 넘겨받아 OnlyDM 알림으로 바꾼다. 알림 내용은 메모리에만 두고 로그·파일에 쓰지 않는다.
class DmListenerService : NotificationListenerService() {

    override fun onListenerConnected() {
        super.onListenerConnected()
        NotifDiag.boot(this)
        NotifDiag.log(this, "listener", mapOf("e" to "connected"))
        val prefs = getSharedPreferences(PREFS, MODE_PRIVATE)
        if (!prefs.getBoolean(KEY_ENABLED, true)) return
        try {
            val active = activeNotifications ?: return
            val mode = notifyMode(this)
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
                cancelNotification(sbn.key)
                if (mode == DmNotifLogic.MODE_DETAILED) {
                    if (msg is DmNotif.Message) postDetailed(sbn, msg)
                } else {
                    parsed.add(msg)
                }
            }
            if (mode != DmNotifLogic.MODE_DETAILED) {
                // 놓친 메시지가 있었으면 일반 알림을 한 번만 띄운다.
                DmNotifLogic.missedMessage(parsed)?.let { postSimple(it) }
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

        cancelNotification(sbn.key)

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
        if (msg !is DmNotif.Message) return
        if (notifyMode(this) == DmNotifLogic.MODE_DETAILED) postDetailed(sbn, msg) else postSimple(msg)
    }

    private fun Notification.channelIdCompat(): String? =
        if (Build.VERSION.SDK_INT >= 26) channelId else null

    private fun Notification.subText(): String? = extras.getCharSequence(Notification.EXTRA_SUB_TEXT)?.toString()

    private class Entry(val sender: String?, val body: String, val time: Long)

    // 간단히 모드: 모든 DM을 이름·내용 없이 고정 tag·id 알림 하나로 알린다. 메시지마다 다시 띄워 다시 울린다.
    private fun postSimple(m: DmNotif.Message) {
        val nm = getSystemService(NotificationManager::class.java) ?: return
        if (DmNotifLogic.isViewing(viewing, m.chat, m.sender)) {
            // 지금 보고 있는 대화는 알림을 만들지 않는다.
            NotifDiag.log(this, "own", mapOf("e" to "skip-viewing"))
            return
        }
        ensureChannel(nm)
        NotifDiag.log(this, "own", mapOf("key" to "generic"))
        val pi = PendingIntent.getActivity(
            this, DmNotifLogic.GENERIC_ID, openIntent(this),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
        val b = Notification.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_dm)
            .setContentTitle(DmNotifLogic.genericTitle(Locale.getDefault().language))
            .setCategory(Notification.CATEGORY_MESSAGE)
            .setAutoCancel(true)
            .setContentIntent(pi)
        try {
            nm.notify(DmNotifLogic.GENERIC_TAG, DmNotifLogic.GENERIC_ID, b.build())
        } catch (e: RuntimeException) {
            // 알림 권한이 없으면 조용히 건너뛴다.
        }
    }

    // 자세히 모드: 대화별 MessagingStyle 알림(최대 6줄) + 잠금 화면 공개 버전 + 2개 이상이면 요약 알림.
    private fun postDetailed(sbn: StatusBarNotification, m: DmNotif.Message) {
        val nm = getSystemService(NotificationManager::class.java) ?: return
        if (DmNotifLogic.isViewing(viewing, m.chat, m.sender)) {
            // 지금 보고 있는 대화는 알림도 기록도 만들지 않는다.
            NotifDiag.log(this, "own", mapOf("e" to "skip-viewing"))
            return
        }
        ensureChannel(nm)
        val unnamed = m.chat == null && m.sender == null
        // 이름이 없으면 추측하지 않고 하나의 "Instagram" 대화(FALLBACK_KEY)에 쌓는다.
        val key = DmNotifLogic.chatKey(m.chat, m.sender)
        val tag = DmNotifLogic.notificationTag(key)
        val restored = restoreIfEmpty(nm, key, tag)
        val entry = Entry(m.sender, m.body, sbn.postTime)
        val entries = synchronized(history) {
            seed(key, restored)
            history.add(key, entry)
        }

        NotifDiag.log(this, "own") {
            mapOf(
                "key" to (if (unnamed) "anon" else "chat"),
                "named" to (!unnamed).toString(),
                "h" to NotifDiagFormat.tailHash(m.body)
            )
        }
        renderDetailed(nm, tag, key, m.chat, m.sender, sbn.postTime, entries)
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
        nm: NotificationManager, tag: String, key: String, chat: String?, sender: String?,
        postTime: Long, entries: List<Entry>
    ) {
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

        val open = openIntent(this)
        val chatName = chat?.takeIf { it.isNotBlank() } ?: sender?.takeIf { it.isNotBlank() }
        val extras = DmNotifLogic.openExtras(false, chatName, if (chatName != null) openToken(this) else null)
        for ((k, v) in extras) open.putExtra(k, v)
        // 대화마다 Intent가 달라지도록 data Uri에 키를 넣어 PendingIntent가 서로 덮어쓰지 않게 한다.
        open.data = Uri.Builder().scheme("onlydm").authority("chat").appendPath(key).build()
        val pi = PendingIntent.getActivity(
            this, DmNotifLogic.CHAT_ID, open, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        val b = Notification.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_dm)
            .setStyle(style)
            .setCategory(Notification.CATEGORY_MESSAGE)
            .setAutoCancel(true)
            .setWhen(postTime)
            .setShowWhen(true)
            .setGroup(DmNotifLogic.GROUP_KEY)
            .setVisibility(Notification.VISIBILITY_PRIVATE)
            .setPublicVersion(buildPublicVersion(this, lang))
            .setContentIntent(pi)
        try {
            nm.notify(tag, DmNotifLogic.CHAT_ID, b.build())
            postSummaryFor(this, nm, null)
        } catch (e: RuntimeException) {
            // 알림 권한이 없으면 조용히 건너뛴다.
        }
    }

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

    companion object {
        const val INSTAGRAM_PACKAGE = "com.instagram.android"
        const val PREFS = "onlydm"
        const val KEY_ENABLED = "notify_enabled"
        const val KEY_NOTIFY_MODE = "notify_mode"
        const val KEY_CHANNEL = "chrome_ig_channel"
        const val KEY_SETUP_DONE = "setup_done"
        const val KEY_LAST_SEEN = "chrome_ig_last_seen"
        const val CHANNEL_ID = "dm"
        const val EXTRA_CHAT = "onlydm.chat"

        private val history = DmNotifLogic.KeyedHistory<Entry>()
        @Volatile private var channelLang: String? = null
        private val tokenLock = Any()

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

        private fun isChatTag(s: StatusBarNotification, tag: String): Boolean =
            s.tag == tag && s.id == DmNotifLogic.CHAT_ID

        // extra 없는 intent: 앱을 열면 DM 목록이 보인다.
        private fun openIntent(ctx: Context): Intent = Intent(ctx, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)

        // 잠금 화면 공개 버전: 간단히 모드와 같은 제목만 넣고 이름·본문은 넣지 않는다.
        private fun buildPublicVersion(ctx: Context, lang: String): Notification =
            Notification.Builder(ctx, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_stat_dm)
                .setContentTitle(DmNotifLogic.genericTitle(lang))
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

        // 알림 모드가 바뀌면 이전 모드의 OnlyDM 알림과 메모리 기록을 모두 지운다. 실패는 무시한다.
        fun cancelAll(ctx: Context) {
            synchronized(history) { history.clear() }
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

        // 지금 보고 있는 대화(없으면 null). 이름이 있으면 그 대화의 알림·기록을 지우고 요약을 다시 계산한다.
        fun setViewing(ctx: Context, name: String?) {
            viewing = name
            NotifDiag.log(ctx, "own", mapOf("e" to "viewing", "set" to (name != null).toString()))
            if (name == null) return
            val key = DmNotifLogic.chatKey(name, null)
            synchronized(history) { history.remove(key) }
            if (notifyMode(ctx) != DmNotifLogic.MODE_DETAILED) return
            val nm = ctx.getSystemService(NotificationManager::class.java) ?: return
            cancelChat(ctx, nm, DmNotifLogic.notificationTag(key))
        }
    }
}
