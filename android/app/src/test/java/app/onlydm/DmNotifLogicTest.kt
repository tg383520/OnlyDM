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

    @Test fun selfNameByLanguage() {
        assertEquals("나", DmNotifLogic.selfName("ko"))
        assertEquals("Me", DmNotifLogic.selfName("en"))
    }

    @Test fun conversationLayoutGroupOnlyWhenChatDiffers() {
        assertEquals(DmNotifLogic.ConvLayout("room", true), DmNotifLogic.conversationLayout("room", "kim"))
        assertEquals(DmNotifLogic.ConvLayout(null, false), DmNotifLogic.conversationLayout("kim", "kim"))
        assertEquals(DmNotifLogic.ConvLayout(null, false), DmNotifLogic.conversationLayout(null, "kim"))
        assertEquals(DmNotifLogic.ConvLayout(null, false), DmNotifLogic.conversationLayout("kim", null))
        assertEquals(DmNotifLogic.ConvLayout(null, false), DmNotifLogic.conversationLayout(null, null))
    }

    @Test fun messageSenderNameFallbacks() {
        assertEquals("lee", DmNotifLogic.messageSenderName("lee", "room", "kim", true))
        assertEquals("kim", DmNotifLogic.messageSenderName(null, "kim", "kim", false))
        assertEquals("kim", DmNotifLogic.messageSenderName(" ", null, "kim", false))
        assertEquals("Instagram", DmNotifLogic.messageSenderName(null, "room", "kim", true))
        assertEquals("Instagram", DmNotifLogic.messageSenderName(null, null, null, false))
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

    @Test fun keyRulesNoFaceKeys() {
        assertEquals("Kim", DmNotifLogic.messageKey("Kim", null, "k1"))
        assertEquals("Lee", DmNotifLogic.messageKey(null, "Lee", "k1"))
        assertEquals("anon:k1", DmNotifLogic.messageKey(null, null, "k1"))
    }

    @Test fun plainFaceRules() {
        val gray = IntArray(256) { (0xFF shl 24) or (0x80 shl 16) or (0x88 shl 8) or 0x90 }
        assertEquals(true, DmNotifLogic.isPlainFace(gray))
        val photo = gray.copyOf().also { it[5] = (0xFF shl 24) or (0xC8 shl 16) or (0x40 shl 8) or 0x30 }
        assertEquals(false, DmNotifLogic.isPlainFace(photo))
        assertEquals(true, DmNotifLogic.isPlainFace(IntArray(256)))
        // 투명 픽셀의 색은 무시
        val mixed = gray.copyOf().also { it[0] = (0x05 shl 24) or (0xFF shl 16) }
        assertEquals(true, DmNotifLogic.isPlainFace(mixed))
    }

    @Test fun historyMoveMergesByNameAndNeverMixes() {
        val h = DmNotifLogic.KeyedHistory<Pair<String, Long>>({ it.second })
        h.add("anon:1", "a1" to 10L)
        h.add("anon:2", "b1" to 11L)
        h.add("Kim", "k0" to 5L)
        h.add("Kim", "k2" to 20L)
        val kim = h.move("anon:1", "Kim")
        assertEquals(listOf("k0", "a1", "k2"), kim.map { it.first })
        val lee = h.move("anon:2", "Lee")
        assertEquals(listOf("b1"), lee.map { it.first })
        assertEquals(listOf("k0", "a1", "k2"), h.get("Kim").map { it.first })
        assertEquals(true, h.get("anon:1").isEmpty())
        assertEquals(true, h.get("anon:2").isEmpty())
    }

    @Test fun historyTrimsToMax() {
        val h = DmNotifLogic.KeyedHistory<Long>({ it }, 3)
        for (i in 1L..5L) h.add("a", i)
        h.add("b", 0L)
        assertEquals(listOf(3L, 4L, 5L), h.get("a"))
        assertEquals(listOf(0L, 3L, 4L, 5L).takeLast(3), h.move("b", "a"))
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

    @Test fun heldOutcomeDecides() {
        assertEquals(DmNotifLogic.Held.POST_ANON_QUIET, DmNotifLogic.heldOutcome(null, "Kim"))
        assertEquals(DmNotifLogic.Held.POST_ANON, DmNotifLogic.heldOutcome(null, null))
        assertEquals(DmNotifLogic.Held.DROP, DmNotifLogic.heldOutcome("Kim", "Kim"))
        assertEquals(DmNotifLogic.Held.POST_NAMED, DmNotifLogic.heldOutcome("Lee", "Kim"))
        assertEquals(DmNotifLogic.Held.POST_NAMED, DmNotifLogic.heldOutcome("Lee", null))
    }
    @Test fun faceRecheckKeepsWhenSameOrMissing() {
        assertEquals(DmNotifLogic.FaceFix.KEEP, DmNotifLogic.faceRecheck("Kim", "Kim", true, false))
        assertEquals(DmNotifLogic.FaceFix.KEEP, DmNotifLogic.faceRecheck("Kim", null, true, false))
        assertEquals(DmNotifLogic.FaceFix.KEEP, DmNotifLogic.faceRecheck("Kim", " ", true, false))
        assertEquals(DmNotifLogic.FaceFix.KEEP, DmNotifLogic.faceRecheck("Kim", "Kim", false, true))
    }

    @Test fun faceRecheckCorrectsWhenDifferent() {
        assertEquals(DmNotifLogic.FaceFix.MOVE, DmNotifLogic.faceRecheck("Kim", "Fake", true, false))
        assertEquals(DmNotifLogic.FaceFix.HIDE, DmNotifLogic.faceRecheck("Kim", "Fake", true, true))
        assertEquals(DmNotifLogic.FaceFix.FORGET, DmNotifLogic.faceRecheck("Kim", "Fake", false, false))
        assertEquals(DmNotifLogic.FaceFix.FORGET, DmNotifLogic.faceRecheck("Kim", "Fake", false, true))
    }

    @Test fun removeOneTakesOnlyThatItem() {
        val h = DmNotifLogic.KeyedHistory<Pair<String, Long>>({ it.second })
        val a = Pair("a", 1L)
        val b = Pair("b", 2L)
        val c = Pair("b", 2L)
        h.add("k", a); h.add("k", b); h.add("k", c)
        assertTrue(h.removeOne("k", b))
        assertEquals(listOf(a, c), h.get("k"))
        assertTrue(h.get("k")[1] === c)
        assertEquals(false, h.removeOne("k", b))
        assertEquals(false, h.removeOne("none", a))
        assertTrue(h.removeOne("k", a))
        assertTrue(h.removeOne("k", c))
        assertTrue(h.isEmpty("k"))
    }

    @Test fun insertKeepsTimeOrderAndTrims() {
        val h = DmNotifLogic.KeyedHistory<Long>({ it }, 3)
        h.add("k", 1L); h.add("k", 5L)
        assertEquals(listOf(1L, 3L, 5L), h.insert("k", 3L))
        assertEquals(listOf(3L, 5L, 9L), h.insert("k", 9L))
        assertEquals(listOf(4L), h.insert("new", 4L))
    }
}
