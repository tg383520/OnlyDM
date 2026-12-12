package app.onlydm

import org.junit.Assert.assertEquals
import org.junit.Test

class StoryReadStateTest {
    private val inbox = "story" to "/direct/inbox/"
    private val min = 60_000L

    @Test fun firstReadStartsThenWaitsTenMinutes() {
        val s = StoryReadState()
        assertEquals(true, s.decide(inbox, true, 1000, false))
        assertEquals(false, s.decide(inbox, true, 1000 + 5 * min, false))
        assertEquals(true, s.decide(inbox, true, 1000 + 10 * min, false))
    }

    @Test fun busyOrHiddenOrWrongModeDoesNotRead() {
        val s = StoryReadState()
        assertEquals(false, s.decide(inbox, true, 0, true))
        assertEquals(false, s.decide(inbox, false, 0, false))
        assertEquals(false, s.decide("off" to "/direct/inbox/", true, 0, false))
        assertEquals(true, s.decide(inbox, true, 0, false))
    }

    @Test fun returningFromStoriesReadsAgainAtOnce() {
        val s = StoryReadState()
        assertEquals(true, s.decide(inbox, true, 0, false))
        assertEquals(false, s.decide("story" to "/stories/abc/1/", true, min, false))
        assertEquals(true, s.decide(inbox, true, min, false))
        assertEquals(false, s.decide(inbox, true, min + 1, false))
    }

    @Test fun otherPathClearsCameFromStories() {
        val s = StoryReadState()
        assertEquals(true, s.decide(inbox, true, 0, false))
        s.decide("story" to "/stories/abc/1/", true, min, false)
        s.decide("story" to "/explore/", true, min, false)
        assertEquals(false, s.decide(inbox, true, min, false))
    }

    @Test fun busyKeepsCameFromStoriesForLater() {
        val s = StoryReadState()
        assertEquals(true, s.decide(inbox, true, 0, false))
        s.decide("story" to "/stories/abc/1/", true, min, false)
        assertEquals(false, s.decide(inbox, true, min, true))
        assertEquals(true, s.decide(inbox, true, min, false))
    }
}
