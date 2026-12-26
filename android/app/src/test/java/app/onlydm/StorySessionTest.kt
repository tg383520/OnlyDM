package app.onlydm

import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

class StorySessionTest {
    private val inbox = "story" to "/direct/inbox/"
    private val a = Login("1")
    private val b = Login("2")
    private val items = listOf(StoryTray.Item("alice", "https://scontent.xx.fbcdn.net/v/a.jpg", true))

    @Before @After fun clearLatest() { StoryTray.latest = null }

    private fun readAsA(): StorySession {
        val s = StorySession()
        s.onLogin(a)
        assertTrue(s.state.decide(inbox, true, 1000, false))
        s.onReadStart()
        assertTrue(s.acceptsRead(a))
        s.store(items)
        s.state.onFinished(StoryReader.Outcome.SUCCESS, 2000)
        return s
    }

    @Test fun otherAccountsListIsNotSent() {
        val s = readAsA()
        assertEquals(items, s.itemsToSend(a))
        for (login in listOf(b, Login(null), null)) assertNull(s.itemsToSend(login))
        // 화면이 다시 만들어진 뒤 다른 계정이어도 보내지 않는다.
        val fresh = StorySession()
        assertFalse(fresh.onLogin(b))
        assertNull(fresh.itemsToSend(b))
    }

    @Test fun readResultIsDroppedWhenAccountChangesMidway() {
        val s = StorySession()
        s.onLogin(a)
        s.onReadStart()
        for (login in listOf(b, Login(null), null)) assertFalse(s.acceptsRead(login))
        // 다른 계정에 갔다가 돌아와도 그 사이의 결과는 버린다.
        assertTrue(s.onLogin(b))
        assertTrue(s.onLogin(a))
        assertFalse(s.acceptsRead(a))
    }

    @Test fun accountChangeForgetsSeenStoriesAndReadTime() {
        val s = readAsA()
        s.seen.recordPath("/stories/alice/", 3000)
        assertFalse(s.onLogin(a))
        assertFalse(s.onLogin(null))
        assertFalse(s.itemsToSend(a)!![0].unseen)
        assertFalse(s.state.decide(inbox, true, 4000, false))

        assertTrue(s.onLogin(b))
        assertNull(StoryTray.latest)
        assertTrue(s.seen.apply(items)[0].unseen)
        assertTrue(s.state.decide(inbox, true, 4000, false))
    }

    // 로그아웃(Login(null))은 읽기 실패(null)와 달리 계정 변경이다. 같은 계정으로 다시 로그인해도 이전 기억은 남지 않는다.
    @Test fun logoutThenSameAccountStartsFresh() {
        val s = readAsA()
        s.seen.recordPath("/stories/alice/", 3000)
        s.onReadStart()
        assertTrue(s.onLogin(Login(null)))
        assertNull(StoryTray.latest)
        assertTrue(s.onLogin(a))
        assertFalse(s.acceptsRead(a))
        assertNull(s.itemsToSend(a))
        assertTrue(s.seen.apply(items)[0].unseen)
        assertTrue(s.state.decide(inbox, true, 4000, false))
    }
}
