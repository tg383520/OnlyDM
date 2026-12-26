package app.onlydm

import app.onlydm.BackPlan.Action
import org.junit.Assert.assertEquals
import org.junit.Test

class BackPlanTest {
    private val inbox = "https://www.instagram.com/direct/inbox/"
    private val thread = "https://www.instagram.com/direct/t/123/"

    @Test fun noHistoryInThreadLoadsInbox() = assertEquals(Action.LOAD_INBOX, BackPlan.decide(thread, null))
    @Test fun blankPreviousLoadsInbox() = assertEquals(Action.LOAD_INBOX, BackPlan.decide(thread, "about:blank"))
    @Test fun nonInstagramPreviousLoadsInbox() = assertEquals(Action.LOAD_INBOX, BackPlan.decide(thread, "https://evil.com/"))
    @Test fun lookalikePreviousLoadsInbox() =
        assertEquals(Action.LOAD_INBOX, BackPlan.decide(thread, "https://www.instagram.com@evil.com/"))
    @Test fun inboxWithoutHistoryMinimizes() = assertEquals(Action.MINIMIZE, BackPlan.decide(inbox, null))
    @Test fun inboxWithBlankPreviousMinimizes() = assertEquals(Action.MINIMIZE, BackPlan.decide(inbox, "about:blank"))
    @Test fun inboxNoSlashWithQueryMinimizes() =
        assertEquals(Action.MINIMIZE, BackPlan.decide("https://www.instagram.com/direct/inbox?a=1", null))
    @Test fun instagramPreviousGoesBack() = assertEquals(Action.GO_BACK, BackPlan.decide(thread, inbox))
    @Test fun instagramPreviousGoesBackFromInbox() = assertEquals(Action.GO_BACK, BackPlan.decide(inbox, thread))
    // 알림으로 연 대화는 목록 위에 올린다. 기록이 비워진 뒤(about:blank)에도 목록을 연다.
    @Test fun notificationThreadOverReattachedInboxEndsAtList() {
        assertEquals(Action.GO_BACK, BackPlan.decide("https://www.instagram.com/direct/t/9/", inbox))
        assertEquals(Action.MINIMIZE, BackPlan.decide(inbox, "about:blank"))
    }

    @Test fun nullCurrentLoadsInbox() = assertEquals(Action.LOAD_INBOX, BackPlan.decide(null, null))
}
