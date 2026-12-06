package app.onlydm

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class DmNotifLogicTest {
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
}
