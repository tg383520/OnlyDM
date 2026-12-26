package app.onlydm

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.util.Log

internal enum class BatteryStep { REQUEST, LIST, APP_INFO }

// 이미 배터리 최적화 제외면 요청 화면이 바로 닫히므로 앱 정보를 먼저 연다.
internal fun batteryAppOrder(alreadyIgnoring: Boolean): List<BatteryStep> =
    if (alreadyIgnoring) listOf(BatteryStep.APP_INFO, BatteryStep.REQUEST, BatteryStep.LIST)
    else listOf(BatteryStep.REQUEST, BatteryStep.LIST, BatteryStep.APP_INFO)

// 설정 명령이 저장할 값 하나와, 알림을 모두 지울지 여부(순수 판단).
internal sealed class SettingsEdit {
    data class Bool(val key: String, val value: Boolean, val cancelAll: Boolean = false) : SettingsEdit()
    // resetGuide: 직접 받기 도착 표시와 안내 닫음 표시를 지운다.
    data class Str(val key: String, val value: String, val cancelAll: Boolean, val resetGuide: Boolean = false) : SettingsEdit()
}

// prevMode: 저장돼 있던 알림 모드(파싱된 값). 설정 명령이 아니면 null.
internal fun settingsEditFor(cmd: Command, prevMode: String): SettingsEdit? = when (cmd) {
    is Command.SetNotify -> SettingsEdit.Bool(DmListenerService.KEY_ENABLED, cmd.on)
    is Command.SetNotifyMode -> {
        val next = DmNotifLogic.parseNotifyMode(cmd.mode)
        // 다시 켤 때만 지운다. Chrome 알림이 다시 켜져 있을 수 있어 안내를 한 번 더 한다.
        val entersDirect = prevMode != next && next == DmNotifLogic.MODE_DIRECT
        SettingsEdit.Str(DmListenerService.KEY_NOTIFY_MODE, next, prevMode != next, entersDirect)
    }
    is Command.SetupDone -> SettingsEdit.Bool(DmListenerService.KEY_SETUP_DONE, true)
    is Command.DirectGuideDone -> SettingsEdit.Bool(DmListenerService.KEY_DIRECT_GUIDE_DONE, true)
    else -> null
}

// 설정 화면(주입 스크립트)이 묻는 알림 상태와, 눌렀을 때 여는 시스템 설정 화면.
internal class NotifySettings(private val activity: Activity) {

    private fun notifManager() =
        activity.getSystemService(Context.NOTIFICATION_SERVICE) as android.app.NotificationManager

    private fun listenerGranted(): Boolean {
        val nm = notifManager()
        if (Build.VERSION.SDK_INT >= 27) return nm.isNotificationListenerAccessGranted(listenerComponent())
        val flat = android.provider.Settings.Secure.getString(activity.contentResolver, "enabled_notification_listeners")
        return flat?.split(":")?.any { it == listenerComponent().flattenToString() } == true
    }

    private fun listenerComponent() = android.content.ComponentName(activity, DmListenerService::class.java)

    private fun ignoringBattery(pkg: String): Boolean =
        (activity.getSystemService(Context.POWER_SERVICE) as android.os.PowerManager).isIgnoringBatteryOptimizations(pkg)

    fun statusJson(): String {
        val prefs = activity.getSharedPreferences(DmListenerService.PREFS, Context.MODE_PRIVATE)
        val nm = notifManager()
        return org.json.JSONObject()
            .put("notifyEnabled", prefs.getBoolean(DmListenerService.KEY_ENABLED, true))
            .put("notifyMode", DmNotifLogic.parseNotifyMode(prefs.getString(DmListenerService.KEY_NOTIFY_MODE, null)))
            .put("listenerGranted", listenerGranted())
            .put("appNotifGranted", nm.areNotificationsEnabled())
            .put("chromeChannelSeen", prefs.getString(DmListenerService.KEY_CHANNEL, null) != null)
            .put("batteryAppUnrestricted", ignoringBattery(activity.packageName))
            .put("batteryChromeUnrestricted", ignoringBattery(CHROME_PKG))
            .put("setupDone", prefs.getBoolean(DmListenerService.KEY_SETUP_DONE, false))
            .put("directArrived", prefs.getBoolean(DmListenerService.KEY_DIRECT_ARRIVED, false))
            .put("directGuideDone", prefs.getBoolean(DmListenerService.KEY_DIRECT_GUIDE_DONE, false))
            .put("chromeLastSeen", prefs.getLong(DmListenerService.KEY_LAST_SEEN, 0L))
            .toString()
    }

    // SetNotify·SetNotifyMode·SetupDone·DirectGuideDone을 저장하고, 모드가 바뀌면 알림을 모두 지운다.
    fun apply(cmd: Command): ModeAction {
        val prefs = activity.getSharedPreferences(DmListenerService.PREFS, Context.MODE_PRIVATE)
        val prev = DmNotifLogic.parseNotifyMode(prefs.getString(DmListenerService.KEY_NOTIFY_MODE, null))
        val edit = settingsEditFor(cmd, prev) ?: return ModeAction.NONE
        val ed = prefs.edit()
        when (edit) {
            is SettingsEdit.Bool -> ed.putBoolean(edit.key, edit.value)
            is SettingsEdit.Str -> {
                ed.putString(edit.key, edit.value)
                if (edit.resetGuide) {
                    ed.remove(DmListenerService.KEY_DIRECT_ARRIVED)
                    ed.remove(DmListenerService.KEY_DIRECT_GUIDE_DONE)
                }
            }
        }
        ed.apply()
        val cancel = when (edit) {
            is SettingsEdit.Bool -> edit.cancelAll
            is SettingsEdit.Str -> edit.cancelAll
        }
        if (cancel) DmListenerService.cancelAll(activity)
        return if (cmd is Command.SetNotifyMode) {
            PushProtocol.modeAction(prev, DmNotifLogic.parseNotifyMode(cmd.mode))
        } else ModeAction.NONE
    }

    private fun tryStart(vararg intents: Intent) {
        for (i in intents) {
            try {
                activity.startActivity(i)
                return
            } catch (e: android.content.ActivityNotFoundException) {
                continue
            } catch (e: SecurityException) {
                continue
            } catch (e: Exception) {
                Log.w(TAG, "open failed: ${e.javaClass.simpleName}")
                return
            }
        }
        Log.w(TAG, "open failed: no activity")
    }

    fun open(target: String) {
        val packageName = activity.packageName
        val prefs = activity.getSharedPreferences(DmListenerService.PREFS, Context.MODE_PRIVATE)
        val intent: Intent = when (target) {
            "listener" ->
                if (Build.VERSION.SDK_INT >= 30) {
                    Intent(android.provider.Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS)
                        .putExtra(
                            android.provider.Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME,
                            listenerComponent().flattenToString()
                        )
                } else Intent(android.provider.Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)
            "appNotif" -> {
                val nm = notifManager()
                if (Build.VERSION.SDK_INT >= 33 && !nm.areNotificationsEnabled()) {
                    activity.requestPermissions(arrayOf("android.permission.POST_NOTIFICATIONS"), REQ_NOTIF)
                    return
                }
                Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                    .putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, packageName)
            }
            "chromeChannel" -> {
                val ch = prefs.getString(DmListenerService.KEY_CHANNEL, null)
                if (ch != null) {
                    Intent(android.provider.Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS)
                        .putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, CHROME_PKG)
                        .putExtra(android.provider.Settings.EXTRA_CHANNEL_ID, ch)
                } else {
                    Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                        .putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, CHROME_PKG)
                }
            }
            "chromeInstagram" -> {
                val view = Intent(Intent.ACTION_VIEW, Uri.parse(CHROME_INSTAGRAM_URL))
                    .addCategory(Intent.CATEGORY_BROWSABLE)
                val uri = view.data!!
                try {
                    val tab = androidx.browser.customtabs.CustomTabsIntent.Builder().build()
                    tab.intent.setPackage(CHROME_PKG)
                    tab.launchUrl(activity, uri)
                    return
                } catch (e: Exception) {
                    Log.w(TAG, "chrome custom tab failed: ${e.javaClass.simpleName}")
                }
                try {
                    androidx.browser.customtabs.CustomTabsIntent.Builder().build().launchUrl(activity, uri)
                    return
                } catch (e: Exception) {
                    Log.w(TAG, "custom tab failed: ${e.javaClass.simpleName}")
                }
                tryStart(Intent(view).setPackage(CHROME_PKG), view)
                return
            }
            "batteryApp" -> {
                val intents = batteryAppOrder(ignoringBattery(packageName)).map {
                    when (it) {
                        BatteryStep.REQUEST ->
                            Intent(android.provider.Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS)
                                .setData(Uri.parse("package:$packageName"))
                        BatteryStep.LIST ->
                            Intent(android.provider.Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
                        BatteryStep.APP_INFO ->
                            Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS)
                                .setData(Uri.parse("package:$packageName"))
                    }
                }
                tryStart(*intents.toTypedArray())
                return
            }
            "appInfo" -> Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS)
                .setData(Uri.parse("package:$packageName"))
            "batteryChrome" -> {
                tryStart(
                    Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS)
                        .setData(Uri.parse("package:$CHROME_PKG")),
                    Intent(android.provider.Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
                )
                return
            }
            else -> return
        }
        try {
            activity.startActivity(intent)
        } catch (e: Exception) {
            Log.w(TAG, "open failed: ${e.javaClass.simpleName}")
        }
    }

    companion object {
        private const val TAG = "OnlyDM"
        private const val CHROME_PKG = "com.android.chrome"
        private const val CHROME_INSTAGRAM_URL = "https://www.instagram.com/direct/inbox/"
        const val REQ_NOTIF = 1302
    }
}
