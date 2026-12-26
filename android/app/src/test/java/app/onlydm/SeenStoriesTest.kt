package app.onlydm

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class SeenStoriesTest {
    private val sec = 1_000L
    private fun item(id: String, unseen: Boolean) =
        StoryTray.Item(id, "https://scontent.xx.fbcdn.net/v/$id.jpg", unseen)

    @Test fun extractIdParsesStoryPathsOnly() {
        assertEquals("alice", SeenStories.extractId("/stories/alice/"))
        assertEquals("alice.1_2", SeenStories.extractId("/stories/alice.1_2/12345/"))
        assertEquals("alice", SeenStories.extractId("/stories/alice"))
        assertNull(SeenStories.extractId("/stories/"))
        assertNull(SeenStories.extractId("/stories/highlights/1/"))
        assertNull(SeenStories.extractId("/direct/inbox/"))
        assertNull(SeenStories.extractId(null))
    }

    @Test fun seenStoryBecomesReadBeforeNextRefreshAndIgnoresStaleServerUnseen() {
        val seen = SeenStories()
        val cached = listOf(item("alice", true), item("bob", true))

        // 100초에 alice 스토리를 봄 -> 다음 목록 갱신 전(cached 그대로 push)에도 alice는 읽음
        seen.recordPath("/stories/alice/1/", 100 * sec)
        val immediate = seen.apply(cached)
        assertFalse(immediate[0].unseen)
        assertTrue(immediate[1].unseen)

        // 105초에 시작한 읽기가 아직 unseen=true를 줘도(서버 반영 지연) 무시하고 160초 재읽기를 예약한다
        val followUpAt = seen.onServerRead(listOf(item("alice", true), item("bob", true)), readStartedAt = 105 * sec)
        assertEquals(160 * sec, followUpAt)
        val afterStaleRead = seen.apply(listOf(item("alice", true), item("bob", true)))
        assertFalse(afterStaleRead[0].unseen)
        assertTrue(afterStaleRead[1].unseen)
    }

    @Test fun serverWinsAfterSixtySecondsSoNewStoryBecomesUnseenAgain() {
        val seen = SeenStories()
        seen.recordPath("/stories/alice/", 100 * sec)

        // 본 지 60초가 지난 뒤 시작한 읽기(160초)가 성공하면 기억을 지워 새 스토리(unseen=true)를 그대로 반영
        val followUpAt = seen.onServerRead(listOf(item("alice", true)), readStartedAt = 160 * sec)
        assertNull(followUpAt)
        val afterFreshRead = seen.apply(listOf(item("alice", true)))
        assertTrue(afterFreshRead[0].unseen)
    }

    @Test fun serverAlreadyMarkedReadWithinSixtySecondsClearsMemory() {
        val seen = SeenStories()
        seen.recordPath("/stories/alice/", 100 * sec)

        val followUpAt = seen.onServerRead(listOf(item("alice", false)), readStartedAt = 110 * sec)
        assertNull(followUpAt)
        // 이후 새 스토리가 올라와 unseen=true가 되면 그대로 안 읽음이 된다
        assertTrue(seen.apply(listOf(item("alice", true)))[0].unseen)
    }
}
