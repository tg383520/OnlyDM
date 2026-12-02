package app.onlydm

import java.io.File
import org.junit.Assert.assertTrue
import org.junit.Test

class ManifestPermissionTest {
    private val manifest = File("src/main/AndroidManifest.xml").readText()

    @Test fun declaresRecordAudioAndModifyAudioSettings() {
        for (p in listOf("RECORD_AUDIO", "MODIFY_AUDIO_SETTINGS", "REQUEST_IGNORE_BATTERY_OPTIMIZATIONS")) {
            assertTrue(p, manifest.contains("<uses-permission android:name=\"android.permission.$p\""))
        }
    }
}
