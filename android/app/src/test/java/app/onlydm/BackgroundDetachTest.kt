package app.onlydm

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class BackgroundDetachTest {
    @Test fun keepsAt59s() = assertFalse(BackgroundDetach.shouldDetach(59_000, "https://www.instagram.com/direct/inbox/"))
    @Test fun detachesAt60s() = assertTrue(BackgroundDetach.shouldDetach(60_000, "https://www.instagram.com/"))
    @Test fun detachesAfter60s() = assertTrue(BackgroundDetach.shouldDetach(120_000, null))
    @Test fun alreadyBlankNotDetached() = assertFalse(BackgroundDetach.shouldDetach(90_000, "about:blank"))

    @Test fun restoresInstagramUrl() {
        val u = "https://www.instagram.com/direct/t/123/"
        assertEquals(u, BackgroundDetach.restoreUrl(u))
    }
    @Test fun restoresAccountsCenter() {
        val u = "https://accountscenter.instagram.com/?x=1"
        assertEquals(u, BackgroundDetach.restoreUrl(u))
    }
    @Test fun otherUrlsGoToInbox() {
        for (u in listOf(null, "", "about:blank", "http://www.instagram.com/", "https://evil.com/",
            "https://www.instagram.com.evil.com/", "https://evil.com/?https://www.instagram.com/",
            "https://www.instagram.com@evil.com/")) {
            assertEquals(u, LookupPlan.INBOX_URL, BackgroundDetach.restoreUrl(u))
        }
    }
    @Test fun restoresUppercaseHost() {
        val u = "https://WWW.Instagram.COM/direct/t/123/"
        assertEquals(u, BackgroundDetach.restoreUrl(u))
    }
    @Test fun restoresDefaultPort() {
        val u = "https://www.instagram.com:443/direct/t/123/"
        assertEquals(u, BackgroundDetach.restoreUrl(u))
    }
    @Test fun otherPortGoesToInbox() =
        assertEquals(LookupPlan.INBOX_URL, BackgroundDetach.restoreUrl("https://www.instagram.com:8443/direct/inbox/"))
    @Test fun userInfoGoesToInbox() {
        for (u in listOf("https://user@www.instagram.com/", "https://a:b@www.instagram.com/direct/inbox/")) {
            assertEquals(u, LookupPlan.INBOX_URL, BackgroundDetach.restoreUrl(u))
        }
    }
}
