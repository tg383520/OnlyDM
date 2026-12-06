package app.onlydm

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.util.Log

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
            .put("listenerGranted", listenerGranted())
            .put("appNotifGranted", nm.areNotificationsEnabled())
            .put("chromeChannelSeen", prefs.getString(DmListenerService.KEY_CHANNEL, null) != null)
            .put("batteryAppUnrestricted", ignoringBattery(activity.packageName))
            .put("batteryChromeUnrestricted", ignoringBattery(CHROME_PKG))
            .put("setupDone", prefs.getBoolean(DmListenerService.KEY_SETUP_DONE, false))
            .put("chromeLastSeen", prefs.getLong(DmListenerService.KEY_LAST_SEEN, 0L))
            .toString()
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
                tryStart(
                    Intent(android.provider.Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS)
                        .setData(Uri.parse("package:$packageName")),
                    Intent(android.provider.Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS),
                    Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS)
                        .setData(Uri.parse("package:$packageName"))
                )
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
