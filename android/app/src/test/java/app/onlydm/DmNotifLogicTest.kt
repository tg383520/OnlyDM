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

    @Test fun summaryTextShowsCountOnlyFromTwo() {
        assertEquals(null, DmNotifLogic.summaryText(0))
        assertEquals(null, DmNotifLogic.summaryText(1))
        assertEquals("새 메시지 2개", DmNotifLogic.summaryText(2))
        assertEquals("새 메시지 5개", DmNotifLogic.summaryText(5))
    }

    @Test fun summaryOpensInboxWithoutChatOrPreviewExtras() {
        assertTrue(DmNotifLogic.openExtras(true, "alice", "hi").isEmpty())
        assertTrue(DmNotifLogic.openExtras(true, null, "hi").isEmpty())
        assertEquals(mapOf(DmListenerService.EXTRA_CHAT to "alice"), DmNotifLogic.openExtras(false, "alice", "hi"))
        assertEquals(mapOf(DmListenerService.EXTRA_PREVIEW to "hi"), DmNotifLogic.openExtras(false, null, "hi"))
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

    @Test fun anonymousMessagesGetDistinctStableKeys() {
        val k1 = "0|com.android.chrome|1|p#https://www.instagram.com/#12345678901234|10"
        val k2 = "0|com.android.chrome|1|p#https://www.instagram.com/#12345678901235|10"
        val a = DmNotifLogic.messageKey(null, null, k1)
        val b = DmNotifLogic.messageKey(null, " ", k2)
        org.junit.Assert.assertNotEquals(DmNotifLogic.notificationTag(a), DmNotifLogic.notificationTag(b))
        org.junit.Assert.assertEquals(
            DmNotifLogic.notificationTag(a),
            DmNotifLogic.notificationTag(DmNotifLogic.messageKey(null, null, k1))
        )
        org.junit.Assert.assertEquals("kim", DmNotifLogic.messageKey(null, "kim", k1))
    }

    @Test fun faceKeyRules() {
        assertEquals("Kim", DmNotifLogic.messageKey("Kim", null, "k1", "ab"))
        assertEquals("face:ab", DmNotifLogic.messageKey(null, null, "k1", "ab"))
        assertEquals("anon:k1", DmNotifLogic.messageKey(null, null, "k1", null))
        assertEquals("anon:k1", DmNotifLogic.messageKey(null, null, "k1", ""))
    }

    @Test fun faceHashStableAndDistinct() {
        assertEquals(DmNotifLogic.faceHash(intArrayOf(1, 2, 3)), DmNotifLogic.faceHash(intArrayOf(1, 2, 3)))
        org.junit.Assert.assertNotEquals(DmNotifLogic.faceHash(intArrayOf(1, 2, 3)), DmNotifLogic.faceHash(intArrayOf(3, 2, 1)))
    }

    @Test fun faceNamesRememberAndFind() {
        val f = DmNotifLogic.FaceNames()
        assertEquals(null, f.find("h"))
        f.remember("h", "Kim")
        assertEquals("Kim", f.find("h"))
        f.remember("h", " ")
        f.remember(null, "X")
        assertEquals("Kim", f.find("h"))
        assertEquals(null, f.find(null))
    }
}
