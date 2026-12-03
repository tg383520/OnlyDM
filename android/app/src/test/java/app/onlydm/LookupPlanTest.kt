package app.onlydm

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class LookupPlanTest {
    @Test fun headlessSizeUsesScreenWhenPositive() {
        assertEquals(Pair(1080, 2400), LookupPlan.headlessSize(1080, 2400, 2.625f))
    }

    @Test fun headlessSizeFallsBackTo411x840dp() {
        assertEquals(Pair(1078, 2205), LookupPlan.headlessSize(0, 0, 2.625f))
        assertEquals(Pair(822, 1680), LookupPlan.headlessSize(0, 2400, 2f))
        assertEquals(Pair(822, 1680), LookupPlan.headlessSize(1080, -1, 2f))
        assertEquals(Pair(411, 840), LookupPlan.headlessSize(0, 0, 0f))
    }

    @Test fun renderGoneReloadsOnlyCurrentLiveUnderCap() {
        assertEquals(LookupPlan.Recovery.RELOAD, LookupPlan.renderGoneAction(true, false, 0))
        assertEquals(LookupPlan.Recovery.RELOAD, LookupPlan.renderGoneAction(true, false, 2))
        assertEquals(LookupPlan.Recovery.SKIP, LookupPlan.renderGoneAction(true, false, 3))
        assertEquals(LookupPlan.Recovery.SKIP, LookupPlan.renderGoneAction(false, false, 0))
        assertEquals(LookupPlan.Recovery.SKIP, LookupPlan.renderGoneAction(true, true, 0))
    }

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

    @Test fun dispatchOpensWhenInbox() {
        assertEquals(LookupPlan.Dispatch.OPEN, LookupPlan.dispatchDecision(true, true, 3, 99999))
    }

    @Test fun dispatchWaitsFreeOnInboxUrlUntilCap() {
        assertEquals(LookupPlan.Dispatch.WAIT_FREE, LookupPlan.dispatchDecision(false, true, 10, 14999))
        assertEquals(LookupPlan.Dispatch.GIVE_UP, LookupPlan.dispatchDecision(false, true, 0, 15000))
    }

    @Test fun dispatchOffInboxLoadsThenRetriesThenGivesUp() {
        assertEquals(LookupPlan.Dispatch.LOAD_START, LookupPlan.dispatchDecision(false, false, 0, 0))
        assertEquals(LookupPlan.Dispatch.WAIT_RETRY, LookupPlan.dispatchDecision(false, false, 1, 500))
        assertEquals(LookupPlan.Dispatch.GIVE_UP, LookupPlan.dispatchDecision(false, false, 10, 5000))
    }

    @Test fun errorScreenOnlyForMainFrame() {
        assertTrue(LookupPlan.showErrorScreen(true))
        assertFalse(LookupPlan.showErrorScreen(false))
    }

    @Test fun httpsUpgradeForInstagramHttp() {
        assertEquals("https://www.instagram.com/direct/inbox/", LookupPlan.httpsUpgrade("http://www.instagram.com/direct/inbox/"))
        assertEquals("https://instagram.com/x/?a=1#h", LookupPlan.httpsUpgrade("HTTP://Instagram.com/x/?a=1#h"))
        assertEquals("https://m.instagram.com", LookupPlan.httpsUpgrade("http://m.instagram.com"))
        assertEquals("https://www.instagram.com/direct/", LookupPlan.httpsUpgrade("http://u:p@www.instagram.com:80/direct/"))
        assertEquals("https://accountscenter.instagram.com/", LookupPlan.httpsUpgrade("http://accountscenter.instagram.com/"))
    }

    @Test fun httpsUpgradeLeavesOthers() {
        assertNull(LookupPlan.httpsUpgrade(null))
        assertNull(LookupPlan.httpsUpgrade("https://www.instagram.com/direct/"))
        assertNull(LookupPlan.httpsUpgrade("http://example.com/"))
        assertNull(LookupPlan.httpsUpgrade("http://www.instagram.com.evil.com/"))
        assertNull(LookupPlan.httpsUpgrade("http://l.instagram.com/?u=x"))
        assertNull(LookupPlan.httpsUpgrade("intent://x"))
    }
}
