package app.onlydm

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class LookupPlanTest {
    @Test fun liveOnlyWhenAliveAndInbox() {
        assertEquals(LookupPlan.Source.LIVE, LookupPlan.chooseSource(true, "inbox"))
        assertEquals(LookupPlan.Source.HEADLESS, LookupPlan.chooseSource(true, "other"))
        assertEquals(LookupPlan.Source.HEADLESS, LookupPlan.chooseSource(true, null))
        assertEquals(LookupPlan.Source.HEADLESS, LookupPlan.chooseSource(false, "inbox"))
    }

    @Test fun scheduleStopsAtAboutEightSeconds() {
        var total = 0L
        var attempt = 0
        while (true) {
            val d = LookupPlan.nextDelay(attempt) ?: break
            total += d
            attempt++
        }
        assertEquals(LookupPlan.TIMEOUT_MS - LookupPlan.INTERVAL_MS, total)
        assertEquals(15, attempt)
        assertEquals(500L, LookupPlan.nextDelay(0))
        assertNull(LookupPlan.nextDelay(15))
        assertNull(LookupPlan.nextDelay(100))
    }

    @Test fun updateNeedsNameAndActiveNotification() {
        assertTrue(LookupPlan.shouldUpdate("a", true))
        assertFalse(LookupPlan.shouldUpdate("a", false))
        assertFalse(LookupPlan.shouldUpdate(null, true))
        assertFalse(LookupPlan.shouldUpdate(" ", true))
    }

    @Test fun navigationStaysOnInstagramHttps() {
        assertTrue(LookupPlan.allowNavigation("https://www.instagram.com/direct/inbox/"))
        assertTrue(LookupPlan.allowNavigation("https://www.instagram.com"))
        assertFalse(LookupPlan.allowNavigation("http://www.instagram.com/"))
        assertFalse(LookupPlan.allowNavigation("https://www.instagram.com.evil.com/"))
        assertFalse(LookupPlan.allowNavigation("https://evil.com/"))
        assertFalse(LookupPlan.allowNavigation("intent://x"))
        assertFalse(LookupPlan.allowNavigation(null))
    }

    @Test fun parseResultHandlesJsonStringsAndNull() {
        assertNull(LookupPlan.parseResult(null))
        assertNull(LookupPlan.parseResult("null"))
        assertNull(LookupPlan.parseResult("\"\""))
        assertNull(LookupPlan.parseResult("42"))
        assertEquals("abc", LookupPlan.parseResult("\"abc\""))
        assertEquals("a\"b\\c", LookupPlan.parseResult("\"a\\\"b\\\\c\""))
        assertEquals("\uac00", LookupPlan.parseResult("\"\\uac00\""))
        assertNull(LookupPlan.parseResult("\"bad\\q\""))
        assertNull(LookupPlan.parseResult("\"\\u12\""))
    }
}
