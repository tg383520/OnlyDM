package app.onlydm

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class LookupPlanTest {
    @Test fun renderGoneReloadsOnlyCurrentLiveUnderCap() {
        assertEquals(LookupPlan.Recovery.RELOAD, LookupPlan.renderGoneAction(true, false, 0))
        assertEquals(LookupPlan.Recovery.RELOAD, LookupPlan.renderGoneAction(true, false, 2))
        assertEquals(LookupPlan.Recovery.SKIP, LookupPlan.renderGoneAction(true, false, 3))
        assertEquals(LookupPlan.Recovery.SKIP, LookupPlan.renderGoneAction(false, false, 0))
        assertEquals(LookupPlan.Recovery.SKIP, LookupPlan.renderGoneAction(true, true, 0))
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
