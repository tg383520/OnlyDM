package app.onlydm

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ChatTargetTest {
    private val token = OpenToken.generate()

    @Test fun threadNumberIsOneToFortyDigits() {
        assertEquals("1", ThreadNumber.valid("1"))
        assertEquals("9".repeat(40), ThreadNumber.valid("9".repeat(40)))
        for (bad in listOf(null, "", "9".repeat(41), "12a", "-1", " 1", "1/..", "١")) assertNull(ThreadNumber.valid(bad))
    }

    @Test fun threadNumberFromInstagramThreadUrlOnly() {
        assertEquals("123", ThreadNumber.fromUrl("https://www.instagram.com/direct/t/123/"))
        assertEquals("123", ThreadNumber.fromUrl("https://www.instagram.com/direct/t/123?x=1"))
        assertEquals("https://www.instagram.com/direct/t/123/", ThreadNumber.url("123"))
        for (bad in listOf(
            null, "about:blank", "http://www.instagram.com/direct/t/123/", "https://evil.com/direct/t/123/",
            "https://www.instagram.com/direct/inbox/", "https://www.instagram.com/direct/t/abc/",
            "https://www.instagram.com/direct/t/123/details/"
        )) assertNull(ThreadNumber.fromUrl(bad))
    }

    @Test fun inboxPath() {
        assertEquals(true, ThreadNumber.isInboxPath("/direct/inbox/"))
        assertEquals(false, ThreadNumber.isInboxPath("/direct/t/1/"))
        assertEquals(false, ThreadNumber.isInboxPath("blank"))
    }

    @Test fun shareWithoutNumberUsesEarlierNumberOfSameChat() {
        val n = ThreadNumbers()
        assertNull(n.resolve("me", "a", null))
        assertEquals("1", n.resolve("me", "a", "1"))
        assertEquals("1", n.resolve("me", "a", null))
        assertNull(n.resolve("me", "b", null))
        assertNull(n.resolve("other", "a", null))
        assertNull(n.resolve("me", null, null))
        assertEquals("2", n.resolve("me", null, "2"))
    }

    @Test fun rememberedNumbersAreBounded() {
        val n = ThreadNumbers(2)
        n.resolve("me", "a", "1")
        n.resolve("me", "b", "2")
        n.resolve("me", "c", "3")
        assertNull(n.resolve("me", "a", null))
        assertEquals("3", n.resolve("me", "c", null))
    }

    @Test fun openRequestNeedsTokenAndDigits() {
        assertEquals(OpenRequest("kim", "12"), OpenRequest.accept(token, token, "kim", "12"))
        assertEquals(OpenRequest("kim", null), OpenRequest.accept(token, token, "kim", null))
        assertEquals(OpenRequest(null, "12"), OpenRequest.accept(token, token, null, "12"))
        assertEquals(OpenRequest("kim", null), OpenRequest.accept(token, token, "kim", "https://evil.com"))
        assertNull(OpenRequest.accept(token, token, null, "1".repeat(300)))
        assertNull(OpenRequest.accept(token, OpenToken.generate(), "kim", "12"))
        assertNull(OpenRequest.accept(token, null, null, "12"))
    }

    @Test fun sameNameDifferentChatsHaveDifferentKeys() {
        assertNotEquals(NoticeTarget.key("a", "1", "kim"), NoticeTarget.key("b", "2", "kim"))
        assertNotEquals(NoticeTarget.key(null, "1", "kim"), NoticeTarget.key(null, "2", "kim"))
        assertEquals(NoticeTarget.key("a", null, "kim"), NoticeTarget.key("a", "1", "kim"))
        assertEquals("kim", NoticeTarget.key(null, null, "kim"))
    }

    @Test fun openingAChatClearsOnlyItsNotification() {
        val refs = listOf(ConvRef("a", "kim", "1"), ConvRef("b", "kim", "2"), ConvRef("c", "kim", null))
        assertEquals(setOf("a"), NoticeTarget.openedByThread(refs, "1"))
        assertEquals(emptySet<String>(), NoticeTarget.openedByThread(refs, "9"))
        assertEquals(setOf("c"), NoticeTarget.openedByName(refs, "kim"))
    }
}
