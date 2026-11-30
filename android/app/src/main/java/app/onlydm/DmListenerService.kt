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
import android.graphics.drawable.Icon
import android.os.Build
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import java.util.Locale

// Chrome 인스타 웹 푸시를 넘겨받아 OnlyDM 알림으로 바꾼다. 알림 내용은 메모리에만 두고 로그·파일에 쓰지 않는다.
class DmListenerService : NotificationListenerService() {

    override fun onListenerConnected() {
        super.onListenerConnected()
        val prefs = getSharedPreferences(PREFS, MODE_PRIVATE)
        if (!prefs.getBoolean(KEY_ENABLED, true)) return
        try {
            val active = activeNotifications ?: return
            for (sbn in active) {
                if (sbn.packageName != DmNotifRules.PACKAGE) continue
                val n = sbn.notification
                val sub = n.extras.getCharSequence(Notification.EXTRA_SUB_TEXT)?.toString()
                if (DmNotifParser.isInstagram(n.channelIdCompat(), sub)) cancelNotification(sbn.key)
            }
        } catch (e: RuntimeException) {
            // 연결 직후 일시 오류는 무시한다.
        }
    }

    override fun onNotificationPosted(sbn: StatusBarNotification) {
        if (sbn.packageName != DmNotifRules.PACKAGE) return
        val n = sbn.notification
        val extras = n.extras
        val channelId = n.channelIdCompat()
        val subText = extras.getCharSequence(Notification.EXTRA_SUB_TEXT)?.toString()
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
        if (msg !is DmNotif.Message) return
        post(sbn, msg)
    }

    private fun Notification.channelIdCompat(): String? =
        if (Build.VERSION.SDK_INT >= 26) channelId else null

    private class Entry(val sender: String?, val body: String, val time: Long, val icon: Icon?)

    private fun post(sbn: StatusBarNotification, m: DmNotif.Message) {
        val nm = getSystemService(NotificationManager::class.java) ?: return
        ensureChannel(nm)
        val key = DmNotifLogic.chatKey(m.chat, m.sender)
        val tag = DmNotifLogic.notificationTag(key)
        val large = circular(sbn.notification.getLargeIcon())
        val entries = synchronized(history) {
            val list = history.getOrPut(key) { mutableListOf() }
            list.add(Entry(m.sender, m.body, sbn.postTime, large))
            val trimmed = DmNotifLogic.trim(list)
            history[key] = trimmed.toMutableList()
            trimmed.toList()
        }

        val me = if (Build.VERSION.SDK_INT >= 28) Person.Builder().setName(DmNotifLogic.displayName(null)).build() else null
        val style = if (me != null) Notification.MessagingStyle(me) else
            @Suppress("DEPRECATION") Notification.MessagingStyle(DmNotifLogic.displayName(null))
        val group = m.chat != null && m.chat != m.sender
        if (group) {
            style.setConversationTitle(m.chat)
            if (Build.VERSION.SDK_INT >= 28) style.setGroupConversation(true)
        } else {
            style.setConversationTitle(DmNotifLogic.displayName(m.chat ?: m.sender))
        }
        for (e in entries) {
            if (Build.VERSION.SDK_INT >= 28) {
                val pb = Person.Builder().setName(DmNotifLogic.displayName(e.sender ?: m.chat))
                if (e.icon != null) pb.setIcon(e.icon)
                style.addMessage(Notification.MessagingStyle.Message(e.body, e.time, pb.build()))
            } else {
                @Suppress("DEPRECATION")
                style.addMessage(Notification.MessagingStyle.Message(e.body, e.time, e.sender))
            }
        }

        val open = Intent(this, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        val chatName = m.chat ?: m.sender
        if (chatName != null) open.putExtra(EXTRA_CHAT, chatName) else open.putExtra(EXTRA_PREVIEW, m.body)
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
            .setWhen(sbn.postTime)
            .setShowWhen(true)
            .setGroup(DmNotifLogic.GROUP_KEY)
            .setContentIntent(pi)
        if (large != null) b.setLargeIcon(large)
        try {
            nm.notify(tag, DmNotifLogic.CHAT_ID, b.build())
            val summary = Notification.Builder(this, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_stat_dm)
                .setStyle(Notification.InboxStyle())
                .setCategory(Notification.CATEGORY_MESSAGE)
                .setAutoCancel(true)
                .setGroup(DmNotifLogic.GROUP_KEY)
                .setGroupSummary(true)
                .setContentIntent(
                    PendingIntent.getActivity(
                        this, DmNotifLogic.SUMMARY_ID,
                        Intent(this, MainActivity::class.java)
                            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP),
                        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
                    )
                )
                .build()
            nm.notify(DmNotifLogic.SUMMARY_ID, summary)
        } catch (e: RuntimeException) {
            // 알림 권한이 없으면 조용히 건너뛴다.
        }
    }

    // 큰 아이콘을 원형으로 자른다. 실패하면 원래 아이콘을 쓴다.
    private fun circular(icon: Icon?): Icon? {
        if (icon == null) return null
        return try {
            val d = icon.loadDrawable(this) ?: return icon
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

    private fun ensureChannel(nm: NotificationManager) {
        val name = if (Locale.getDefault().language == "ko") "새 메시지" else "New messages"
        nm.createNotificationChannel(
            NotificationChannel(CHANNEL_ID, name, NotificationManager.IMPORTANCE_HIGH)
        )
    }

    companion object {
        const val PREFS = "onlydm"
        const val KEY_ENABLED = "notify_enabled"
        const val KEY_CHANNEL = "chrome_ig_channel"
        const val KEY_LAST_SEEN = "chrome_ig_last_seen"
        const val CHANNEL_ID = "dm"
        const val EXTRA_CHAT = "onlydm.chat"
        const val EXTRA_PREVIEW = "onlydm.preview"

        private val history = HashMap<String, MutableList<Entry>>()

        // 앱이 앞에 오면 우리가 띄운 DM 알림과 메모리 기록을 지운다.
        fun clearOurs(ctx: Context) {
            synchronized(history) { history.clear() }
            val nm = ctx.getSystemService(NotificationManager::class.java) ?: return
            try {
                for (s in nm.activeNotifications) {
                    if (s.notification.group == DmNotifLogic.GROUP_KEY) nm.cancel(s.tag, s.id)
                }
            } catch (e: RuntimeException) {
                // 무시
            }
        }
    }
}
