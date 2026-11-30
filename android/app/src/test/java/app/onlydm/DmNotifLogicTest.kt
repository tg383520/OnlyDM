package app.onlydm

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class DmNotifLogicTest {
    @Test fun chatKeyPrefersChatThenSenderThenFallback() {
        assertEquals("room", DmNotifLogic.chatKey("room", "a"))
        assertEquals("a", DmNotifLogic.chatKey(null, "a"))
        assertEquals("a", DmNotifLogic.chatKey(" ", "a"))
        assertEquals(DmNotifLogic.FALLBACK_KEY, DmNotifLogic.chatKey(null, null))
    }

    @Test fun tagIsStableAndUniquePerKey() {
        assertEquals(DmNotifLogic.notificationTag("x"), DmNotifLogic.notificationTag("x"))
        assertNotEquals("Aa".hashCode(), 0)
        assertEquals("Aa".hashCode(), "BB".hashCode())
        assertNotEquals(DmNotifLogic.notificationTag("Aa"), DmNotifLogic.notificationTag("BB"))
        assertTrue(DmNotifLogic.notificationTag("a").startsWith(DmNotifLogic.TAG_PREFIX))
        assertNotEquals(DmNotifLogic.SUMMARY_ID, DmNotifLogic.CHAT_ID)
    }

    @Test fun trimKeepsLastN() {
        assertEquals(listOf(1, 2), DmNotifLogic.trim(listOf(1, 2)))
        assertEquals(listOf(3, 4, 5, 6, 7, 8), DmNotifLogic.trim((1..8).toList()))
    }

    @Test fun displayNameFallsBackToInstagram() {
        assertEquals("Instagram", DmNotifLogic.displayName(null))
        assertEquals("Instagram", DmNotifLogic.displayName("  "))
        assertEquals("kim", DmNotifLogic.displayName("kim"))
    }

    @Test fun circleMath() {
        assertEquals(40, DmNotifLogic.circleSide(100, 40))
        assertEquals(-30f, DmNotifLogic.circleOffsetX(100, 40), 0f)
        assertEquals(0f, DmNotifLogic.circleOffsetY(40, 40), 0f)
        assertEquals(20f, DmNotifLogic.circleRadius(40), 0f)
    }
}
