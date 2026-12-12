package app.onlydm

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class SaveUrlTest {
    @Test fun allowsHttpsOnAllowedDomains() {
        assertTrue(SaveUrl.isAllowed("https://cdninstagram.com/a.jpg"))
        assertTrue(SaveUrl.isAllowed("https://fbcdn.net/a.jpg"))
    }

    @Test fun allowsSubdomains() {
        assertTrue(SaveUrl.isAllowed("https://scontent-ssn1-1.cdninstagram.com/v/a.jpg?x=1"))
        assertTrue(SaveUrl.isAllowed("https://scontent.xx.fbcdn.net/a.mp4"))
    }

    @Test fun allowsCaseAndTrailingDotAndWhitespace() {
        assertTrue(SaveUrl.isAllowed("HTTPS://SCONTENT.CDNINSTAGRAM.COM/a.jpg"))
        assertTrue(SaveUrl.isAllowed("https://scontent.cdninstagram.com./a.jpg"))
        assertTrue(SaveUrl.isAllowed("  https://fbcdn.net/a.jpg  "))
    }

    @Test fun rejectsNonHttps() {
        assertFalse(SaveUrl.isAllowed("http://scontent.cdninstagram.com/a.jpg"))
        assertFalse(SaveUrl.isAllowed("ftp://fbcdn.net/a.jpg"))
        assertFalse(SaveUrl.isAllowed("file:///sdcard/a.jpg"))
        assertFalse(SaveUrl.isAllowed("javascript:alert(1)"))
        assertFalse(SaveUrl.isAllowed("//fbcdn.net/a.jpg"))
    }

    @Test fun rejectsUserInfo() {
        assertFalse(SaveUrl.isAllowed("https://fbcdn.net@evil.com/a.jpg"))
        assertFalse(SaveUrl.isAllowed("https://user:pw@fbcdn.net/a.jpg"))
        assertFalse(SaveUrl.isAllowed("https://evil.com@scontent.cdninstagram.com/a.jpg"))
    }

    @Test fun rejectsOtherDomains() {
        assertFalse(SaveUrl.isAllowed("https://example.com/a.jpg"))
        assertFalse(SaveUrl.isAllowed("https://instagram.com/a.jpg"))
        assertFalse(SaveUrl.isAllowed("https://fbcdn.net.evil.com/a.jpg"))
        assertFalse(SaveUrl.isAllowed("https://evil.com/fbcdn.net"))
        assertFalse(SaveUrl.isAllowed("https://evil.com/?u=cdninstagram.com"))
    }

    @Test fun rejectsLookalikeSuffixWithoutDot() {
        assertFalse(SaveUrl.isAllowed("https://evilfbcdn.net/a.jpg"))
        assertFalse(SaveUrl.isAllowed("https://notcdninstagram.com/a.jpg"))
        assertFalse(SaveUrl.isAllowed("https://fbcdn.network/a.jpg"))
    }

    @Test fun rejectsEmptyOrMalformed() {
        assertFalse(SaveUrl.isAllowed(null))
        assertFalse(SaveUrl.isAllowed(""))
        assertFalse(SaveUrl.isAllowed("   "))
        assertFalse(SaveUrl.isAllowed("not a url"))
        assertFalse(SaveUrl.isAllowed("https://"))
        assertFalse(SaveUrl.isAllowed("https://fbcdn.net/a b.jpg"))
    }
}
