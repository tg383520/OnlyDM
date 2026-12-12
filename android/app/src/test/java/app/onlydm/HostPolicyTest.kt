package app.onlydm

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class HostPolicyTest {
    @Test fun instagramHosts() {
        assertTrue(HostPolicy.isInstagramHost("www.instagram.com"))
        assertTrue(HostPolicy.isInstagramHost("instagram.com"))
        assertFalse(HostPolicy.isInstagramHost("l.instagram.com"))
        assertFalse(HostPolicy.isInstagramHost("evilinstagram.com"))
    }

    @Test fun origins() {
        assertEquals(4, HostPolicy.ALLOWED_ORIGINS.size)
        assertTrue("https://www.instagram.com" in HostPolicy.ALLOWED_ORIGINS)
        assertTrue("https://accountscenter.instagram.com" in HostPolicy.ALLOWED_ORIGINS)
        assertFalse("http://www.instagram.com" in HostPolicy.ALLOWED_ORIGINS)
        assertEquals("https://www.instagram.com", HostPolicy.WWW_ORIGIN)
    }

    @Test fun cdnHosts() {
        assertTrue(HostPolicy.isCdnHost("cdninstagram.com"))
        assertTrue(HostPolicy.isCdnHost("scontent.cdninstagram.com"))
        assertTrue(HostPolicy.isCdnHost("a.b.fbcdn.net"))
        assertFalse(HostPolicy.isCdnHost("evilfbcdn.net"))
        assertFalse(HostPolicy.isCdnHost("fbcdn.net.evil.com"))
        assertFalse(HostPolicy.isCdnHost("www.instagram.com"))
    }
}
