package app.onlydm

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class StoryTrayTest {
    private val inbox = "/direct/inbox/"
    private val min = 60_000L

    @Test fun readsFirstTime() = assertTrue(StoryTray.shouldRead("story", true, inbox, 1000, null, false))
    @Test fun notBeforeTenMinutes() =
        assertFalse(StoryTray.shouldRead("story", true, inbox, 10 * min - 1, 0L, false))
    @Test fun atTenMinutes() = assertTrue(StoryTray.shouldRead("story", true, inbox, 10 * min, 0L, false))
    @Test fun onlyStoryMode() {
        for (m in listOf("off", "instant", "", null)) assertFalse(StoryTray.shouldRead(m, true, inbox, 99 * min, null, false))
    }
    @Test fun needsVisibleApp() = assertFalse(StoryTray.shouldRead("story", false, inbox, 99 * min, null, false))
    @Test fun needsInboxList() {
        for (p in listOf("/direct/t/1/", "/", "/stories/a/", null)) assertFalse(StoryTray.shouldRead("story", true, p, 99 * min, null, false))
        assertTrue(StoryTray.shouldRead("story", true, "/direct/", 99 * min, null, false))
    }
    @Test fun backFromStoriesReadsEarly() {
        assertTrue(StoryTray.shouldRead("story", true, inbox, 1000, 0L, false, true))
        assertFalse(StoryTray.shouldRead("story", true, inbox, 1000, 0L, false, false))
        assertFalse(StoryTray.shouldRead("story", true, inbox, 1000, 0L, true, true))
        assertFalse(StoryTray.shouldRead("story", true, "/direct/t/1/", 1000, 0L, false, true))
        assertFalse(StoryTray.shouldRead("off", true, inbox, 1000, 0L, false, true))
    }
    @Test fun notWhileBusy() = assertFalse(StoryTray.shouldRead("story", true, inbox, 99 * min, null, true))

    @Test fun pageState() {
        assertEquals("story" to inbox, StoryTray.parsePageState("\"story|/direct/inbox/\""))
        assertNull(StoryTray.parsePageState("null"))
        assertNull(StoryTray.parsePageState("\"nopipe\""))
        assertNull(StoryTray.parsePageState(null))
    }

    @Test fun readerUrlOnlyHome() {
        assertTrue(StoryTray.isReaderUrl("https://www.instagram.com/"))
        assertTrue(StoryTray.isReaderUrl("https://www.instagram.com"))
        assertTrue(StoryTray.isReaderUrl("https://www.instagram.com/?hl=ko"))
        for (u in listOf(null, "", "http://www.instagram.com/", "https://www.instagram.com/direct/inbox/",
            "https://www.instagram.com/accounts/login/", "https://www.instagram.com/stories/a/",
            "https://instagram.com/", "https://www.instagram.com.evil.com/", "https://x@www.instagram.com/",
            "https://www.instagram.com:8443/", "about:blank")) {
            assertFalse(u, StoryTray.isReaderUrl(u))
        }
    }

    private fun photo(host: String) = "https://$host/v/a.jpg"

    @Test fun photoHosts() {
        assertTrue(StoryTray.isPhotoUrl(photo("scontent-ssn1-1.cdninstagram.com")))
        assertTrue(StoryTray.isPhotoUrl(photo("scontent.xx.fbcdn.net")))
        for (u in listOf("http://a.cdninstagram.com/a.jpg", "https://evilcdninstagram.com/a.jpg",
            "https://cdninstagram.com.evil.com/a.jpg", "https://a.cdninstagram.com@evil.com/a.jpg",
            "https://evil.com/?https://a.cdninstagram.com/", "data:image/png;base64,AAAA", "")) {
            assertFalse(u, StoryTray.isPhotoUrl(u))
        }
        assertFalse(StoryTray.isPhotoUrl(photo("a.cdninstagram.com") + "?" + "x".repeat(2000)))
    }

    @Test fun idFormat() {
        assertTrue(StoryTray.isValidId("a.b_c9"))
        assertTrue(StoryTray.isValidId("a".repeat(30)))
        for (i in listOf("", "a".repeat(31), "a b", "a/b", "a-b", "한글", "a\n")) assertFalse(i, StoryTray.isValidId(i))
    }

    private fun entry(id: String, p: String = photo("a.cdninstagram.com"), unseen: String = "true") =
        """{"id":"$id","photo":"$p","unseen":$unseen}"""

    @Test fun validateKeepsGoodItems() {
        val r = StoryTray.validate("[" + entry("a") + "," + entry("b", unseen = "false") + "]")!!
        assertEquals(listOf("a", "b"), r.map { it.id })
        assertEquals(listOf(true, false), r.map { it.unseen })
    }

    @Test fun validateAcceptsCloseBoolean() {
        val p = photo("a.cdninstagram.com")
        val raw = "[" + listOf(
            """{"id":"a","photo":"$p","unseen":true,"close":true}""",
            """{"id":"b","photo":"$p","unseen":true,"close":false}""",
            """{"id":"c","photo":"$p","unseen":true}""",
            """{"id":"d","photo":"$p","unseen":true,"close":"yes"}"""
        ).joinToString(",") + "]"
        val r = StoryTray.validate(raw)!!
        assertEquals(listOf("a", "b", "c"), r.map { it.id })
        assertEquals(listOf(true, false, false), r.map { it.close })
    }

    @Test fun validateDropsBadItems() {
        val raw = "[" + listOf(
            entry("bad id"), entry("c", "http://a.cdninstagram.com/x"), entry("d", unseen = "\"yes\""),
            entry("a"), entry("a"), "5", "null", """{"id":1,"photo":"x","unseen":true}""", entry("ok")
        ).joinToString(",") + "]"
        assertEquals(listOf("a", "ok"), StoryTray.validate(raw)!!.map { it.id })
    }

    @Test fun validateCapsAtThirty() {
        val raw = "[" + (1..40).joinToString(",") { entry("u$it") } + "]"
        assertEquals(30, StoryTray.validate(raw)!!.size)
    }

    @Test fun validateRejectsNonArrayAndHuge() {
        for (raw in listOf(null, "", "{}", "not json", "\"x\"")) assertNull(raw, StoryTray.validate(raw))
        assertNull(StoryTray.validate("[" + "1,".repeat(StoryTray.MAX_RAW) + "1]"))
        assertEquals(0, StoryTray.validate("[]")!!.size)
    }
}
