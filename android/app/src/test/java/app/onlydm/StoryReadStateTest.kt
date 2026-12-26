package app.onlydm

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class StoryReadStateTest {
    private val inbox = "story" to "/direct/inbox/"
    private val min = 60_000L
    private val sec = 1_000L

    @Test fun firstReadStartsThenWaitsTenMinutesAfterSuccess() {
        val s = StoryReadState()
        assertEquals(true, s.decide(inbox, true, 1000, false))
        s.onFinished(StoryReader.Outcome.SUCCESS, 2000)
        assertEquals(false, s.decide(inbox, true, 2000 + 5 * min, false))
        assertEquals(true, s.decide(inbox, true, 2000 + 10 * min, false))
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
        s.onFinished(StoryReader.Outcome.SUCCESS, 1000)
        assertEquals(false, s.decide("story" to "/stories/abc/1/", true, min, false))
        assertEquals(true, s.decide(inbox, true, min, false))
        s.onFinished(StoryReader.Outcome.SUCCESS, min + 1000)
        assertEquals(false, s.decide(inbox, true, min + 1001, false))
    }

    @Test fun otherPathClearsCameFromStories() {
        val s = StoryReadState()
        assertEquals(true, s.decide(inbox, true, 0, false))
        s.onFinished(StoryReader.Outcome.SUCCESS, 1000)
        s.decide("story" to "/stories/abc/1/", true, min, false)
        s.decide("story" to "/explore/", true, min, false)
        assertEquals(false, s.decide(inbox, true, min, false))
    }

    @Test fun busyKeepsCameFromStoriesForLater() {
        val s = StoryReadState()
        assertEquals(true, s.decide(inbox, true, 0, false))
        s.onFinished(StoryReader.Outcome.SUCCESS, 1000)
        s.decide("story" to "/stories/abc/1/", true, min, false)
        assertEquals(false, s.decide(inbox, true, min, true))
        assertEquals(true, s.decide(inbox, true, min, false))
    }

    @Test fun failureRetriesAfterFifteenSecondsAndCapsAtThreeConsecutive() {
        val s = StoryReadState()
        // 1차 시도 -> 시간 초과
        assertEquals(true, s.decide(inbox, true, 0, false))
        s.onFinished(StoryReader.Outcome.TIMEOUT, 20 * sec)
        assertEquals(15 * sec, s.nextRetryDelayMs(20 * sec))
        assertEquals(false, s.decide(inbox, true, 34 * sec, false))

        // 15초 뒤 2차 시도 -> 렌더러 종료
        assertEquals(true, s.decide(inbox, true, 35 * sec, false))
        s.onFinished(StoryReader.Outcome.GONE, 36 * sec)
        assertEquals(15 * sec, s.nextRetryDelayMs(36 * sec))
        assertEquals(false, s.decide(inbox, true, 50 * sec, false))

        // 15초 뒤 3차 시도 -> 시작 실패 -> 연속 3회 실패로 10분 휴식
        assertEquals(true, s.decide(inbox, true, 51 * sec, false))
        s.onFinished(StoryReader.Outcome.START_FAILED, 51 * sec)
        assertEquals(10 * min, s.nextRetryDelayMs(51 * sec))
        assertEquals(false, s.decide(inbox, true, 51 * sec + 15 * sec, false))
        assertEquals(false, s.decide(inbox, true, 51 * sec + 10 * min - 1, false))
        assertEquals(true, s.decide(inbox, true, 51 * sec + 10 * min, false))

        // 성공하면 연속 실패 횟수 초기화 -> 다음 실패는 다시 15초 대기
        s.onFinished(StoryReader.Outcome.SUCCESS, 52 * sec + 10 * min)
        assertNull(s.nextRetryDelayMs(52 * sec + 10 * min))
        assertEquals(true, s.decide(inbox, true, 52 * sec + 20 * min, false))
        s.onFinished(StoryReader.Outcome.INVALID, 53 * sec + 20 * min)
        assertEquals(15 * sec, s.nextRetryDelayMs(53 * sec + 20 * min))
    }

    @Test fun stopDoesNotCountAsFailureAndRetriesImmediatelyOnReturn() {
        val s = StoryReadState()
        assertEquals(true, s.decide(inbox, true, 0, false))
        s.onFinished(StoryReader.Outcome.TIMEOUT, 10 * sec)
        assertEquals(true, s.decide(inbox, true, 25 * sec, false))
        s.onFinished(StoryReader.Outcome.GONE, 26 * sec)

        // 3차 시도 중 앱 나감(STOPPED): 연속 실패 2회 유지, 복귀 즉시 재시도 가능
        assertEquals(true, s.decide(inbox, true, 41 * sec, false))
        s.onFinished(StoryReader.Outcome.STOPPED, 42 * sec)
        assertEquals(true, s.decide(inbox, true, 43 * sec, false))

        // 여기서 실패해야 비로소 연속 3회 실패로 10분 휴식
        s.onFinished(StoryReader.Outcome.TIMEOUT, 63 * sec)
        assertEquals(10 * min, s.nextRetryDelayMs(63 * sec))
        assertEquals(false, s.decide(inbox, true, 63 * sec + 15 * sec, false))
    }

    @Test fun followUpReadWaitsUntilSixtySecondsAfterSeen() {
        val s = StoryReadState()
        assertEquals(true, s.decide(inbox, true, 100 * sec, false))
        s.onFinished(StoryReader.Outcome.SUCCESS, 102 * sec, nextFollowUpAt = 160 * sec)
        assertEquals(58 * sec, s.nextRetryDelayMs(102 * sec))
        assertEquals(false, s.decide(inbox, true, 159 * sec, false))
        assertEquals(true, s.decide(inbox, true, 160 * sec, false))
        s.onFinished(StoryReader.Outcome.SUCCESS, 162 * sec, nextFollowUpAt = null)
        assertNull(s.nextRetryDelayMs(162 * sec))
        assertEquals(false, s.decide(inbox, true, 163 * sec, false))
    }
}
