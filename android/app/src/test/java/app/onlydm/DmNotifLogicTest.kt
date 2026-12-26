package app.onlydm

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class DmNotifLogicTest {
    @Test fun shouldPostOwnNotificationOnlyWhenAppIsNotVisible() {
        assertFalse(DmNotifLogic.shouldPostOwnNotification(true))
        assertTrue(DmNotifLogic.shouldPostOwnNotification(false))
    }
    @Test fun genericTitleByLanguage() {
        assertEquals("Instagram에서 메시지가 왔습니다", DmNotifLogic.genericTitle("ko"))
        assertEquals("New message from Instagram", DmNotifLogic.genericTitle("en"))
        assertEquals("New message from Instagram", DmNotifLogic.genericTitle("ja"))
    }

    @Test fun missedMessageNullWhenNoMessage() {
        assertNull(DmNotifLogic.missedMessage(emptyList()))
    }

    @Test fun missedMessageReturnsFirstMessageOnly() {
        val a = DmNotif.Message("A", null, "x")
        val b = DmNotif.Message("B", null, "y")
        assertEquals(a, DmNotifLogic.missedMessage(listOf(a, b)))
    }

    @Test fun isViewingPrefersChat() {
        assertFalse(DmNotifLogic.isViewing("Kim", "Group", "Kim"))
        assertTrue(DmNotifLogic.isViewing("Group", "Group", "Kim"))
        assertTrue(DmNotifLogic.isViewing("Kim", null, "Kim"))
        assertFalse(DmNotifLogic.isViewing(null, "Group", "Kim"))
    }

    @Test fun parseNotifyModeDefaultsToSimple() {
        assertEquals("simple", DmNotifLogic.parseNotifyMode(null))
        assertEquals("simple", DmNotifLogic.parseNotifyMode(""))
        assertEquals("simple", DmNotifLogic.parseNotifyMode("simple"))
        assertEquals("simple", DmNotifLogic.parseNotifyMode("other"))
        assertEquals("simple", DmNotifLogic.parseNotifyMode("DETAILED"))
        assertEquals("simple", DmNotifLogic.parseNotifyMode("detailed"))
        assertEquals("simple", DmNotifLogic.parseNotifyMode("DIRECT"))
        assertEquals("direct", DmNotifLogic.parseNotifyMode("direct"))
    }

    @Test fun chatKeyPrefersChatThenSenderThenFallback() {
        assertEquals("room", DmNotifLogic.chatKey("room", "a"))
        assertEquals("a", DmNotifLogic.chatKey(null, "a"))
        assertEquals("a", DmNotifLogic.chatKey(" ", "a"))
        assertEquals(DmNotifLogic.FALLBACK_KEY, DmNotifLogic.chatKey(null, null))
    }

    @Test fun tagIsStableAndUniquePerKey() {
        assertEquals(DmNotifLogic.notificationTag("x"), DmNotifLogic.notificationTag("x"))
        assertEquals("Aa".hashCode(), "BB".hashCode())
        assertNotEquals(DmNotifLogic.notificationTag("Aa"), DmNotifLogic.notificationTag("BB"))
        assertTrue(DmNotifLogic.notificationTag("a").startsWith(DmNotifLogic.TAG_PREFIX))
        assertNotEquals(DmNotifLogic.SUMMARY_ID, DmNotifLogic.CHAT_ID)
    }

    @Test fun summaryTextShowsCountOnlyFromTwo() {
        assertNull(DmNotifLogic.summaryText(0))
        assertNull(DmNotifLogic.summaryText(1))
        assertEquals("새 메시지 2개", DmNotifLogic.summaryText(2))
        assertEquals("새 메시지 5개", DmNotifLogic.summaryText(5))
    }

    @Test fun openExtrasOnlyForNamedChatNotification() {
        assertEquals(
            mapOf(DmListenerService.EXTRA_CHAT to "alice", OpenToken.EXTRA_TOKEN to "tok"),
            DmNotifLogic.openExtras(false, "alice", "tok")
        )
        assertTrue(DmNotifLogic.openExtras(false, null, "tok").isEmpty())
        assertTrue(DmNotifLogic.openExtras(false, "   ", "tok").isEmpty())
        assertTrue(DmNotifLogic.openExtras(true, "alice", "tok").isEmpty())
        assertTrue(DmNotifLogic.openExtras(true, null, "tok").isEmpty())
        assertTrue(DmNotifLogic.openExtras(false, "alice", null).isEmpty())
    }

    @Test fun openExtrasCarryOnlyNumericThread() {
        assertEquals(
            mapOf(
                DmListenerService.EXTRA_CHAT to "alice", DmListenerService.EXTRA_THREAD to "12",
                OpenToken.EXTRA_TOKEN to "tok"
            ),
            DmNotifLogic.openExtras(false, "alice", "tok", "12")
        )
        assertEquals(
            mapOf(DmListenerService.EXTRA_THREAD to "12", OpenToken.EXTRA_TOKEN to "tok"),
            DmNotifLogic.openExtras(false, null, "tok", "12")
        )
        assertTrue(DmNotifLogic.openExtras(false, null, "tok", "abc").isEmpty())
        assertTrue(DmNotifLogic.openExtras(true, "alice", "tok", "12").isEmpty())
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

    @Test fun unnamedMessagesShareFallbackKey() {
        assertEquals(DmNotifLogic.FALLBACK_KEY, DmNotifLogic.chatKey(null, null))
        assertEquals(DmNotifLogic.FALLBACK_KEY, DmNotifLogic.chatKey(" ", null))
        assertEquals(DmNotifLogic.FALLBACK_KEY, DmNotifLogic.chatKey(null, " "))
        assertEquals("Kim", DmNotifLogic.chatKey("Kim", null))
        assertEquals("Lee", DmNotifLogic.chatKey(null, "Lee"))
    }

    @Test fun unnamedMessagesStackInOneHistoryInTimeOrder() {
        val h = DmNotifLogic.KeyedHistory<Pair<String, Long>>()
        h.add(DmNotifLogic.chatKey(null, null), "a" to 10L)
        h.add(DmNotifLogic.chatKey("Kim", null), "k" to 11L)
        h.add(DmNotifLogic.chatKey(null, null), "b" to 12L)
        assertEquals(listOf("a", "b"), h.get(DmNotifLogic.FALLBACK_KEY).map { it.first })
        assertEquals(listOf("k"), h.get("Kim").map { it.first })
        for (i in 0L until DmNotifLogic.MAX_HISTORY.toLong() + 2) h.add(DmNotifLogic.FALLBACK_KEY, "x$i" to 20L + i)
        val all = h.get(DmNotifLogic.FALLBACK_KEY)
        assertEquals(DmNotifLogic.MAX_HISTORY, all.size)
        assertEquals(all.sortedBy { it.second }, all)
    }

    @Test fun historyTrimsToMaxAndClears() {
        val h = DmNotifLogic.KeyedHistory<Long>(3)
        for (i in 1L..5L) h.add("a", i)
        h.add("b", 0L)
        assertEquals(listOf(3L, 4L, 5L), h.get("a"))
        assertEquals(listOf(0L), h.get("b"))
        h.remove("a")
        assertTrue(h.isEmpty("a"))
        assertFalse(h.isEmpty("b"))
        h.clear()
        assertTrue(h.isEmpty("b"))
    }
}
