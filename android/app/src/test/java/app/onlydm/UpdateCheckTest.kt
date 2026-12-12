package app.onlydm

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class UpdateCheckTest {
    @Test fun parseVersion() {
        assertEquals(listOf(1, 2, 3), UpdateCheck.parseVersion("v1.2.3"))
        assertEquals(listOf(1, 2, 3), UpdateCheck.parseVersion("1.2.3"))
        assertEquals(listOf(1, 0), UpdateCheck.parseVersion(" 1.0 "))
        for (bad in listOf("", "v", "1..2", "1.a", "1.0-beta", "x1.0", "1.0.", "-1.0")) assertNull(bad, UpdateCheck.parseVersion(bad))
        assertNull(UpdateCheck.parseVersion(null))
    }

    @Test fun compare() {
        assertTrue(UpdateCheck.compare("1.0.10", "1.0.9")!! > 0)
        assertTrue(UpdateCheck.compare("1.1", "1.0.5")!! > 0)
        assertTrue(UpdateCheck.compare("v1.0.0", "1.0")!! == 0)
        assertTrue(UpdateCheck.compare("1.0.9", "1.0.10")!! < 0)
        assertNull(UpdateCheck.compare("abc", "1.0"))
        assertNull(UpdateCheck.compare("1.0", null))
    }

    @Test fun parseResponse() {
        assertEquals(UpdateCheck.Release("v1.2.0", "notes"), UpdateCheck.parseResponse("""{"tag_name":"v1.2.0","body":"notes","x":1}"""))
        assertEquals(UpdateCheck.Release("v1.2.0", ""), UpdateCheck.parseResponse("""{"tag_name":"v1.2.0","body":null}"""))
        assertNull(UpdateCheck.parseResponse("[]"))
        assertNull(UpdateCheck.parseResponse("not json"))
        assertNull(UpdateCheck.parseResponse("""{"body":"x"}"""))
        assertNull(UpdateCheck.parseResponse("""{"tag_name":5}"""))
        assertNull(UpdateCheck.parseResponse("""{"tag_name":"latest"}"""))
        assertNull(UpdateCheck.parseResponse("""{"tag_name":"v1.0","body":5}"""))
    }

    @Test fun shouldShow() {
        assertTrue(UpdateCheck.shouldShow("v1.0.1", "1.0.0", null))
        assertFalse(UpdateCheck.shouldShow("v1.0.0", "1.0.0", null))
        assertFalse(UpdateCheck.shouldShow("v0.9", "1.0.0", null))
        assertFalse(UpdateCheck.shouldShow("v1.0.1", "1.0.0", "1.0.1"))
        assertTrue(UpdateCheck.shouldShow("v1.0.2", "1.0.0", "v1.0.1"))
        assertFalse(UpdateCheck.shouldShow("bad", "1.0.0", null))
        assertFalse(UpdateCheck.shouldShow(null, "1.0.0", null))
    }

    @Test fun isDue() {
        val h = 60L * 60 * 1000
        assertTrue(UpdateCheck.isDue(100 * h, 0))
        assertFalse(UpdateCheck.isDue(100 * h, 95 * h))
        assertTrue(UpdateCheck.isDue(100 * h, 94 * h))
        assertTrue(UpdateCheck.isDue(10 * h, 20 * h))
    }

    @Test fun apkUrlFixed() {
        assertTrue(RemoteRules.isHttps(UpdateCheck.APK_URL))
        assertTrue(RemoteRules.isHttps(UpdateCheck.URL))
    }
}
