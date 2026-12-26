package app.onlydm

import java.io.File
import org.junit.Assert.assertTrue
import org.junit.Test

class ManifestPermissionTest {
    private val manifest = File("src/main/AndroidManifest.xml").readText()

    @Test fun declaresRecordAudioAndModifyAudioSettings() {
        for (p in listOf("RECORD_AUDIO", "MODIFY_AUDIO_SETTINGS", "REQUEST_IGNORE_BATTERY_OPTIMIZATIONS", "WAKE_LOCK")) {
            assertTrue(p, manifest.contains("<uses-permission android:name=\"android.permission.$p\""))
        }
    }

    @Test fun keepsPushAlarmReceiverPrivate() {
        assertTrue(manifest.contains("<receiver android:name=\".PushAlarm\" android:exported=\"false\" />"))
    }

    @Test fun pointsIconsAtAdaptiveLauncher() {
        assertTrue(manifest.contains("android:icon=\"@mipmap/ic_launcher\""))
        assertTrue(manifest.contains("android:roundIcon=\"@mipmap/ic_launcher_round\""))
    }
}
