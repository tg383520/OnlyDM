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
