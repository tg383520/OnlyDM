package app.onlydm

import app.onlydm.MicPermission.Decision
import org.junit.Assert.assertEquals
import org.junit.Test

class MicPermissionTest {
    private val audio = arrayOf(MicPermission.AUDIO_CAPTURE)
    private val ig = "https://www.instagram.com"

    @Test fun grantsWhenPermissionAlreadyHeld() {
        assertEquals(Decision.GRANT, MicPermission.decide(ig, audio, true))
        assertEquals(Decision.GRANT, MicPermission.decide("$ig/", audio, true))
    }

    @Test fun asksWhenRuntimePermissionMissing() {
        assertEquals(Decision.ASK, MicPermission.decide(ig, audio, false))
    }

    @Test fun deniesOtherOrigins() {
        for (o in listOf(null, "", "http://www.instagram.com", "https://instagram.com",
            "https://m.instagram.com", "https://www.instagram.com.evil.com", "https://evil.com",
            "https://www.instagram.com//", "https://www.instagram.com:8443")) {
            assertEquals(o, Decision.DENY, MicPermission.decide(o, audio, true))
        }
    }

    @Test fun deniesAnythingBesidesAudioCapture() {
        val video = "android.webkit.resource.VIDEO_CAPTURE"
        val midi = "android.webkit.resource.MIDI_SYSEX"
        val drm = "android.webkit.resource.PROTECTED_MEDIA_ID"
        assertEquals(Decision.DENY, MicPermission.decide(ig, arrayOf(video), true))
        assertEquals(Decision.DENY, MicPermission.decide(ig, arrayOf(midi), true))
        assertEquals(Decision.DENY, MicPermission.decide(ig, arrayOf(drm), true))
        assertEquals(Decision.DENY, MicPermission.decide(ig, arrayOf(MicPermission.AUDIO_CAPTURE, video), true))
        assertEquals(Decision.DENY, MicPermission.decide(ig, emptyArray(), true))
        assertEquals(Decision.DENY, MicPermission.decide(ig, null, true))
    }
}
