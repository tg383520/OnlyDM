package app.onlydm

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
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
            val parsed = ArrayList<DmNotif>()
            for (sbn in active) {
                if (sbn.packageName != DmNotifRules.PACKAGE) continue
                val n = sbn.notification
                val channelId = n.channelIdCompat()
                val subText = n.subText()
                if (!DmNotifParser.isInstagram(channelId, subText)) continue
                val x = n.extras
                parsed.add(
                    DmNotifParser.parse(
                        sbn.packageName, channelId, subText,
                        x.getCharSequence(Notification.EXTRA_TITLE)?.toString(),
                        x.getCharSequence(Notification.EXTRA_TEXT)?.toString()
                    )
                )
                cancelNotification(sbn.key)
            }
            // 놓친 메시지가 있었으면 일반 알림을 한 번만 띄운다.
            DmNotifLogic.missedMessage(parsed)?.let { post(it) }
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
        post(msg)
    }

    private fun Notification.channelIdCompat(): String? =
        if (Build.VERSION.SDK_INT >= 26) channelId else null

    private fun Notification.subText(): String? = extras.getCharSequence(Notification.EXTRA_SUB_TEXT)?.toString()

    // 모든 DM을 이름·내용 없이 고정 tag·id 알림 하나로 알린다. 메시지마다 다시 띄워 다시 울린다.
    private fun post(m: DmNotif.Message) {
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
        const val KEY_SETUP_DONE = "setup_done"
        const val KEY_LAST_SEEN = "chrome_ig_last_seen"
        const val CHANNEL_ID = "dm"

        @Volatile private var channelLang: String? = null

        // extra 없는 intent: 앱을 열면 DM 목록이 보인다.
        private fun openIntent(ctx: Context): Intent = Intent(ctx, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)

        // 앱이 보이면 이 알림을 지운다. 실패는 무시한다.
        fun cancelGeneric(ctx: Context) {
            try {
                ctx.getSystemService(NotificationManager::class.java)?.cancel(DmNotifLogic.GENERIC_TAG, DmNotifLogic.GENERIC_ID)
            } catch (e: RuntimeException) {
                // 무시
            }
        }

        @Volatile var viewing: String? = null

        // 지금 보고 있는 대화(없으면 null).
        fun setViewing(ctx: Context, name: String?) {
            viewing = name
            NotifDiag.log(ctx, "own", mapOf("e" to "viewing", "set" to (name != null).toString()))
        }
    }
}
