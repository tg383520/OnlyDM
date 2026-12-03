package app.onlydm

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Person
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Path
import android.graphics.drawable.Drawable
import android.graphics.drawable.Icon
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
            for (sbn in active) {
                if (sbn.packageName != DmNotifRules.PACKAGE) continue
                val n = sbn.notification
                if (DmNotifParser.isInstagram(n.channelIdCompat(), n.subText())) cancelNotification(sbn.key)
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
        post(sbn, msg)
    }

    private fun Notification.channelIdCompat(): String? =
        if (Build.VERSION.SDK_INT >= 26) channelId else null

    private fun Notification.subText(): String? = extras.getCharSequence(Notification.EXTRA_SUB_TEXT)?.toString()

    private class Entry(var sender: String?, val body: String, val time: Long, val icon: Icon?)

    private fun post(sbn: StatusBarNotification, m0: DmNotif.Message, held: Boolean = false, quiet: Boolean = false) {
        val nm = getSystemService(NotificationManager::class.java) ?: return
        ensureChannel(nm)
        val unnamed = m0.chat == null && m0.sender == null
        val largeIcon = sbn.notification.getLargeIcon()
        // Icon.loadDrawable() 비용을 아끼기 위해 unnamed일 때만 한 번 읽어 facePixels와 circular가 함께 쓴다.
        val loadedDrawable = if (unnamed && largeIcon != null) {
            try { largeIcon.loadDrawable(this) } catch (e: Exception) { null }
        } else null
        val px = if (loadedDrawable != null) facePixels(loadedDrawable) else null
        // 사진을 못 읽었거나 기본(회색) 사진이면 사진 해시 기억을 읽지도 쓰지도 않는다.
        val plain = px == null || DmNotifLogic.isPlainFace(px)
        val hash = if (px != null && !plain) DmNotifLogic.faceHash(px) else null
        val known = if (unnamed && !plain) faceNames.find(hash) else null
        val m = if (known != null) DmNotif.Message(known, null, m0.body) else m0
        val anon = unnamed && known == null
        if (anon && !held && viewing != null) {
            // 대화를 보는 중이면 이름을 찾을 때까지 알림을 보류한다. 한 번만 결정한다.
            val once = java.util.concurrent.atomic.AtomicBoolean(false)
            val body = m.body
            val resolve = { found: String? ->
                if (once.compareAndSet(false, true)) {
                    // 판단은 해결 시점(타임아웃·실패 포함)의 viewing 값으로 한다.
                    when (DmNotifLogic.heldOutcome(found, viewing)) {
                        DmNotifLogic.Held.DROP -> NotifDiag.log(this, "own", mapOf("e" to "held-drop"))
                        DmNotifLogic.Held.POST_NAMED -> {
                            if (!plain && found != null) faceNames.remember(hash, found)
                            post(sbn, DmNotif.Message(found, null, body), true)
                        }
                        DmNotifLogic.Held.POST_ANON -> post(sbn, m0, true)
                        DmNotifLogic.Held.POST_ANON_QUIET -> post(sbn, m0, true, true)
                    }
                }
            }
            NotifDiag.log(this, "own", mapOf("e" to "held"))
            ChatLookup.find(this, body, { resolve(null) }) { name -> resolve(name) }
            mainHandler.postDelayed({ resolve(null) }, HOLD_TIMEOUT_MS)
            return
        }
        val key = DmNotifLogic.messageKey(m.chat, m.sender, sbn.key)
        val tag = DmNotifLogic.notificationTag(key)
        if (isViewing(key)) {
            // 지금 보고 있는 대화는 알림도 기록도 만들지 않는다.
            NotifDiag.log(this, "own", mapOf("e" to "skip-viewing"))
            return
        }
        val large = circular(largeIcon, loadedDrawable)
        val restored = restoreIfEmpty(nm, key, tag)
        val entry = Entry(m.sender, m.body, sbn.postTime, large)
        val entries = synchronized(history) {
            seed(key, restored)
            history.add(key, entry)
        }

        NotifDiag.log(this, "own") {
            mapOf(
                "key" to (if (known != null) "known" else if (!unnamed) "chat" else "anon"),
                "named" to (m.chat != null || m.sender != null).toString(),
                "h" to NotifDiagFormat.tailHash(m.body)
            )
        }
        render(nm, tag, key, m.chat, m.sender, m.body, sbn.postTime, large, entries, false, quiet)
        if (anon && !held) {
            // 이름이 없으면 알림은 먼저 띄우고, 찾으면 기록을 이름 알림으로 옮기고 임시 알림을 지운다.
            ChatLookup.find(this, m.body) { name ->
                NotifDiag.log(this, "own") { mapOf("e" to "lookup-found", "h" to NotifDiagFormat.tailHash(m.body)) }
                if (!plain) faceNames.remember(hash, name)
                applyName(tag, key, name)
            }
        }
        if (known != null && !held) {
            // 사진 해시 이름은 바로 보이되, 미리보기로 한 번 더 확인해 다르면 이 메시지만 찾은 대화로 옮긴다(S2).
            ChatLookup.find(this, m.body) { name -> recheckFace(tag, key, known, hash, entry, name) }
        }
    }

    // 해시로 붙인 이름(known)과 찾은 이름이 다르면 해시 기억을 고치고 이 메시지 하나만 찾은 대화로 옮긴다.
    private fun recheckFace(knownTag: String, knownKey: String, known: String, hash: String?, entry: Entry, found: String) {
        val nm = getSystemService(NotificationManager::class.java) ?: return
        val active = try {
            nm.activeNotifications.any { isChatTag(it, knownTag) }
        } catch (e: RuntimeException) {
            false
        }
        val foundKey = DmNotifLogic.messageKey(found, found, knownKey)
        val fix = DmNotifLogic.faceRecheck(known, found, active, isViewing(foundKey))
        if (fix == DmNotifLogic.FaceFix.KEEP) return
        faceNames.remember(hash, found)
        NotifDiag.log(this, "own", mapOf("e" to "face-corrected", "fix" to fix.name))
        val remaining = synchronized(history) {
            if (!history.removeOne(knownKey, entry)) null else history.get(knownKey)
        } ?: return
        if (fix == DmNotifLogic.FaceFix.FORGET) return
        val last = remaining.lastOrNull()
        if (last == null) {
            cancelChat(this, nm, knownTag)
        } else {
            render(nm, knownTag, knownKey, null, known, last.body, last.time, last.icon, remaining, true)
        }
        if (fix != DmNotifLogic.FaceFix.MOVE) return
        val foundTag = DmNotifLogic.notificationTag(foundKey)
        val restored = restoreIfEmpty(nm, foundKey, foundTag)
        val entries = synchronized(history) {
            seed(foundKey, restored)
            entry.sender = found
            history.insert(foundKey, entry)
        }
        val top = entries.lastOrNull() ?: return
        render(nm, foundTag, foundKey, found, found, top.body, top.time, top.icon, entries, true)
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
                var icon: Icon? = null
                if (Build.VERSION.SDK_INT >= 28) {
                    val person = b.get("sender_person") as? Person
                    name = person?.name?.toString()
                    icon = person?.icon
                }
                if (name == null) name = b.getCharSequence("sender")?.toString()
                if (name == DmNotifLogic.DEFAULT_NAME || name.isNullOrBlank()) name = null
                out.add(Entry(name, text, time, icon))
            }
            DmNotifLogic.trim(out).toList()
        } catch (e: Exception) {
            emptyList()
        }
    }

    // 큰 아이콘을 16x16 비트맵에 그려 픽셀 배열을 만든다. 실패하면 null.
    private fun facePixels(d: Drawable): IntArray? {
        return try {
            val bmp = Bitmap.createBitmap(16, 16, Bitmap.Config.ARGB_8888)
            try {
                d.setBounds(0, 0, 16, 16)
                d.draw(Canvas(bmp))
                val px = IntArray(16 * 16)
                bmp.getPixels(px, 0, 16, 0, 0, 16, 16)
                px
            } finally {
                bmp.recycle()
            }
        } catch (e: Exception) {
            null
        }
    }

    // 찾은 이름의 기록으로 anon 기록을 옮기고, 임시 알림이 아직 떠 있을 때만 이름 알림을 조용히 띄운다.
    private fun applyName(anonTag: String, anonKey: String, name: String) {
        val nm = getSystemService(NotificationManager::class.java) ?: return
        val active = try {
            nm.activeNotifications.any { isChatTag(it, anonTag) }
        } catch (e: RuntimeException) {
            false
        }
        if (!LookupPlan.shouldUpdate(name, active)) {
            synchronized(history) { history.remove(anonKey) }
            return
        }
        val nameKey = DmNotifLogic.messageKey(name, name, anonKey)
        val nameTag = DmNotifLogic.notificationTag(nameKey)
        if (isViewing(nameKey)) {
            synchronized(history) { history.remove(anonKey) }
            cancelChat(this, nm, anonTag)
            return
        }
        val restored = restoreIfEmpty(nm, nameKey, nameTag)
        val entries = synchronized(history) {
            seed(nameKey, restored)
            val moved = history.move(anonKey, nameKey)
            for (e in moved) if (e.sender == null) e.sender = name
            moved
        }
        val last = entries.lastOrNull() ?: return
        try {
            nm.cancel(anonTag, DmNotifLogic.CHAT_ID)
        } catch (e: RuntimeException) {
            // 무시
        }
        render(nm, nameTag, nameKey, name, name, last.body, last.time, last.icon, entries, true)
    }

    private fun render(
        nm: NotificationManager, tag: String, key: String, chat: String?, sender: String?, body: String,
        postTime: Long, large: Icon?, entries: List<Entry>, update: Boolean, quiet: Boolean = false
    ) {
        val selfName = DmNotifLogic.selfName(java.util.Locale.getDefault().language)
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
                if (e.icon != null) pb.setIcon(e.icon)
                style.addMessage(Notification.MessagingStyle.Message(e.body, e.time, pb.build()))
            } else {
                @Suppress("DEPRECATION")
                style.addMessage(Notification.MessagingStyle.Message(e.body, e.time, senderName))
            }
        }

        val open = openIntent(this)
        val chatName = chat ?: sender
        for ((k, v) in DmNotifLogic.openExtras(false, chatName, body)) open.putExtra(k, v)
        open.putExtra(OpenToken.EXTRA_TOKEN, openToken(this))
        // 대화마다 Intent가 달라지도록 data Uri에 키를 넣어 PendingIntent가 서로 덮어쓰지 않게 한다.
        open.data = android.net.Uri.Builder().scheme("onlydm").authority("chat").appendPath(key).build()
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
            .setContentIntent(pi)
            .setOnlyAlertOnce(update || quiet)
        // 플랫폼 Builder에는 setSilent가 없어, 묶음 알림이 요약만 울리게 해서 소리 없이 띄운다.
        if (update || quiet) b.setGroupAlertBehavior(Notification.GROUP_ALERT_SUMMARY)
        if (large != null) b.setLargeIcon(large)
        try {
            nm.notify(tag, DmNotifLogic.CHAT_ID, b.build())
            postSummary(nm, null)
        } catch (e: RuntimeException) {
            // 알림 권한이 없으면 조용히 건너뛴다.
        }
    }

    private fun postSummary(nm: NotificationManager, removedKey: String?) = postSummaryFor(this, nm, removedKey)

    override fun onNotificationRemoved(sbn: StatusBarNotification) {
        if (sbn.packageName != packageName || sbn.id != DmNotifLogic.CHAT_ID) return
        if (sbn.notification.group != DmNotifLogic.GROUP_KEY) return
        val nm = getSystemService(NotificationManager::class.java) ?: return
        try {
            postSummary(nm, sbn.key)
        } catch (e: RuntimeException) {
            // 무시
        }
    }

    // 큰 아이콘을 원형으로 자른다. 실패하면 원래 아이콘을 쓴다.
    private fun circular(icon: Icon?, preloaded: Drawable? = null): Icon? {
        if (icon == null) return null
        return try {
            val d = preloaded ?: icon.loadDrawable(this) ?: return icon
            val w = d.intrinsicWidth.takeIf { it > 0 } ?: 128
            val h = d.intrinsicHeight.takeIf { it > 0 } ?: 128
            val side = DmNotifLogic.circleSide(w, h)
            val out = Bitmap.createBitmap(side, side, Bitmap.Config.ARGB_8888)
            val c = Canvas(out)
            val path = Path()
            val r = DmNotifLogic.circleRadius(side)
            path.addCircle(r, r, r, Path.Direction.CW)
            c.clipPath(path)
            c.translate(DmNotifLogic.circleOffsetX(w, side), DmNotifLogic.circleOffsetY(h, side))
            d.setBounds(0, 0, w, h)
            d.draw(c)
            Icon.createWithBitmap(out)
        } catch (e: Exception) {
            icon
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
        const val KEY_CHANNEL = "chrome_ig_channel"
        const val KEY_LAST_SEEN = "chrome_ig_last_seen"
        const val CHANNEL_ID = "dm"
        private const val HOLD_TIMEOUT_MS = 15000L
        const val EXTRA_CHAT = "onlydm.chat"
        const val EXTRA_PREVIEW = "onlydm.preview"

        private val mainHandler = android.os.Handler(android.os.Looper.getMainLooper())
        private val history = DmNotifLogic.KeyedHistory<Entry>({ it.time })
        private val faceNames = DmNotifLogic.FaceNames()
        @Volatile private var channelLang: String? = null

        private fun isChatTag(s: StatusBarNotification, tag: String): Boolean =
            s.tag == tag && s.id == DmNotifLogic.CHAT_ID

        private val tokenLock = Any()

        // 설치별 알림 토큰. 없거나 망가졌으면 새로 만들어 저장한다(값은 로그에 남기지 않는다).
        fun openToken(ctx: Context): String = synchronized(tokenLock) {
            val prefs = ctx.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            prefs.getString(OpenToken.PREF_KEY, null)?.takeIf { OpenToken.isValid(it) } ?: OpenToken.generate().also {
                prefs.edit().putString(OpenToken.PREF_KEY, it).commit()
            }
        }

        private fun openIntent(ctx: Context): Intent = Intent(ctx, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)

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
            val open = openIntent(ctx)
            for ((k, v) in DmNotifLogic.openExtras(true, null, "")) open.putExtra(k, v)
            open.putExtra(OpenToken.EXTRA_TOKEN, openToken(ctx))
            val b = Notification.Builder(ctx, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_stat_dm)
                .setCategory(Notification.CATEGORY_MESSAGE)
                .setAutoCancel(true)
                .setOnlyAlertOnce(true)
                .setGroup(DmNotifLogic.GROUP_KEY)
                .setGroupSummary(true)
                .setContentIntent(
                    PendingIntent.getActivity(
                        ctx, DmNotifLogic.SUMMARY_ID, open,
                        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
                    )
                )
            if (text != null) b.setContentText(text).setStyle(Notification.InboxStyle().setSummaryText(text))
            else b.setStyle(Notification.InboxStyle())
            nm.notify(DmNotifLogic.SUMMARY_ID, b.build())
        }

        @Volatile var viewing: String? = null

        private fun isViewing(key: String): Boolean = viewing == key

        // 지금 보고 있는 대화(없으면 null). 이름이 있으면 그 대화의 알림·기록을 지우고 요약을 다시 계산한다.
        fun setViewing(ctx: Context, name: String?) {
            viewing = name
            NotifDiag.log(ctx, "own", mapOf("e" to "viewing", "set" to (name != null).toString()))
            if (name == null) return
            val key = DmNotifLogic.chatKey(name, null)
            synchronized(history) { history.remove(key) }
            val nm = ctx.getSystemService(NotificationManager::class.java) ?: return
            cancelChat(ctx, nm, DmNotifLogic.notificationTag(key))
        }
    }
}
