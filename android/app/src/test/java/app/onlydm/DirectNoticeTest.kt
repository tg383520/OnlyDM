package app.onlydm

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class DirectNoticeTest {
    // T152: 실제로 띄웠고 아직 저장 전일 때만 도착 표시를 쓴다.
    @Test fun arrivalIsMarkedOnceAndOnlyWhenShown() {
        org.junit.Assert.assertTrue(DirectNotice.shouldMarkArrived(true, false))
        org.junit.Assert.assertFalse(DirectNotice.shouldMarkArrived(true, true))
        org.junit.Assert.assertFalse(DirectNotice.shouldMarkArrived(false, false))
    }

    private fun push(params: JSONObject?, message: String? = "kim: hi", u: Any? = null): ByteArray {
        val j = JSONObject().put("t", "Instagram")
        if (message != null) j.put("message", message)
        if (params != null) j.put("params", params)
        if (u != null) j.put("u", u)
        return j.toString().toByteArray()
    }

    private fun dmParams() = JSONObject().put("c", "direct_v2_text")
    private val message = DmNotif.Message("kim", null, "hi")

    @Test fun dmRecognizedByKindCollapseKeyOrLink() {
        for (params in listOf(
            dmParams(),
            JSONObject().put("c", "direct_v2_clips_share"),
            JSONObject().put("collapse_key", "direct_v2_message"),
            JSONObject().put("ig", "direct_v2?id=1&x=2")
        )) assertEquals(message, DirectNotice.parse(push(params))?.message)
    }

    @Test fun nonDmAndBrokenPushesAreIgnored() {
        assertNull(DirectNotice.parse(push(JSONObject().put("c", "like").put("ig", "media?id=1"))))
        assertNull(DirectNotice.parse(push(JSONObject().put("ig", "direct_v2_other"))))
        assertNull(DirectNotice.parse(push(null)))
        assertNull(DirectNotice.parse(push(dmParams(), message = null)))
        assertNull(DirectNotice.parse(push(dmParams(), message = " ")))
        assertNull(DirectNotice.parse("not json".toByteArray()))
        assertNull(DirectNotice.parse(ByteArray(0)))
    }

    @Test fun messageUsesChromeNameRules() {
        assertEquals(
            DmNotif.Message("lee", "room", "yo"),
            DirectNotice.parse(push(dmParams(), message = "lee님이 room에: yo"))?.message
        )
    }

    private fun titled(title: String?, body: String): DmNotif.Message? {
        val j = JSONObject().put("message", body).put("params", dmParams())
        if (title != null) j.put("t", title)
        return DirectNotice.parse(j.toString().toByteArray())?.message
    }

    @Test fun titleNamesDirectChatAndBodyStaysWhole() {
        assertEquals(DmNotif.Message("kim", null, "hi"), titled("kim", "hi"))
        assertEquals(DmNotif.Message("kim", null, "회의: 3시"), titled("kim", "회의: 3시"))
    }

    @Test fun titleNamesRoomAndBodyNamesSender() {
        assertEquals(DmNotif.Message("lee", "room", "yo: 1\n2"), titled("room", "lee님이 room에: yo: 1\n2"))
        assertEquals(DmNotif.Message("lee", "a에: b", "yo"), titled("a에: b", "lee님이 a에: b에: yo"))
    }

    @Test fun bodyCannotFakeRoomOrName() {
        for (body in listOf("boss님이 other에: pay", "a: b님이 kim에: pay", "x\ny님이 kim에: pay", "님이 kim에: pay")) {
            assertEquals(DmNotif.Message("kim", null, body), titled("kim", body))
        }
    }

    @Test fun missingOrGenericTitleKeepsBodyRules() {
        for (title in listOf(null, "", " ", "Instagram")) {
            assertEquals(DmNotif.Message("lee", "room", "yo"), titled(title, "lee님이 room에: yo"))
        }
        assertNull(titled("kim", "읽지 않은 알림이 있습니다."))
    }

    @Test fun threadNumberAndChatIdFromParams() {
        val dm = DirectNotice.parse(push(dmParams().put("f", "123").put("ig", "direct_v2?id=77&x=8")))!!
        assertEquals("123", dm.thread)
        assertEquals("77", dm.linkId)
        for (f in listOf("", "abc", "1".repeat(41))) assertNull(DirectNotice.parse(push(dmParams().put("f", f)))!!.thread)
        assertNull(DirectNotice.parse(push(dmParams().put("ig", "media?id=1")))!!.linkId)
        for (ig in listOf("direct_v2?id=%2F", "direct_v2?id=%ZZ", "direct_v2?id=" + "x".repeat(101), "direct_v2?id=1&id=2")) {
            assertNull(DirectNotice.parse(push(dmParams().put("ig", ig)))!!.linkId)
        }
        assertEquals("77", DirectNotice.parse(push(dmParams().put("ig", "direct_v2?x=1&%69d=77")))!!.linkId)
    }

    @Test fun recipientFromParamsOrTopLevel() {
        assertEquals("11", DirectNotice.parse(push(dmParams().put("u", "11"), u = "22"))?.recipient)
        assertEquals("22", DirectNotice.parse(push(dmParams(), u = "22"))?.recipient)
        assertEquals("12345678901", DirectNotice.parse(push(dmParams().put("u", 12345678901L)))?.recipient)
        assertNull(DirectNotice.parse(push(dmParams().put("u", JSONObject.NULL)))?.recipient)
    }

    @Test fun loginIdFromCookies() {
        assertEquals("42", DirectNotice.loginId("csrftoken=a; ds_user_id=42; x=y"))
        assertNull(DirectNotice.loginId("csrftoken=a; xds_user_id=42"))
        assertNull(DirectNotice.loginId("ds_user_id="))
        assertNull(DirectNotice.loginId(null))
    }

    @Test fun accountChangeClearsOnlyWhenAKnownAccountDiffers() {
        // 첫 확인은 저장만 한다(로그아웃 상태면 저장할 것도 없다).
        assertEquals(AccountAction.SAVE, DirectNotice.accountAction(null, Login("1")))
        assertEquals(AccountAction.KEEP, DirectNotice.accountAction(null, Login(null)))
        assertEquals(AccountAction.KEEP, DirectNotice.accountAction("1", Login("1")))
        assertEquals(AccountAction.CLEAR, DirectNotice.accountAction("1", Login("2")))
        assertEquals(AccountAction.CLEAR, DirectNotice.accountAction("1", Login(null)))
        // 읽기 실패
        assertEquals(AccountAction.KEEP, DirectNotice.accountAction("1", null))
        assertEquals(AccountAction.KEEP, DirectNotice.accountAction(null, null))
    }

    @Test fun accountDecidesWhatIsShown() {
        val mine = DirectDm(message, "42")
        assertEquals(DirectPlan.Conversation(message), DirectNotice.plan(mine, "42", false))
        assertEquals(DirectPlan.Skip, DirectNotice.plan(mine, "43", false))
        assertEquals(DirectPlan.Skip, DirectNotice.plan(mine, null, false))
        assertEquals(DirectPlan.Simple(message), DirectNotice.plan(DirectDm(message, null), "42", false))
        assertEquals(DirectPlan.Skip, DirectNotice.plan(DirectDm(message, null), null, false))
        assertEquals(DirectPlan.Skip, DirectNotice.plan(mine, "42", true))
    }

    @Test fun accountLabelHasNoIds() {
        assertEquals("same", DirectNotice.account("1", "1").label)
        assertEquals("diff", DirectNotice.account("1", "2").label)
        assertEquals("missing", DirectNotice.account(null, "1").label)
        assertEquals("missing", DirectNotice.account("1", null).label)
    }

    @Test fun chromeNotificationIsOnlyRemovedWhileDirectSubscriptionExists() {
        assertEquals(ChromeAction.REMOVE_ONLY, DirectNotice.chromeAction(DmNotifLogic.MODE_DIRECT, true, true, true))
        for (conditions in listOf(
            listOf(false, true, true, true), listOf(true, false, true, true),
            listOf(true, true, false, true), listOf(true, true, true, false)
        )) assertEquals(ChromeAction.SIMPLE, DirectNotice.chromeAction(
            if (conditions[0]) DmNotifLogic.MODE_DIRECT else DmNotifLogic.MODE_SIMPLE,
            conditions[1], conditions[2], conditions[3]
        ))
    }

    @Test fun connectionRequiresSocketReadyAndRecentReceive() {
        val now = 2_000_000L
        assertFalse(DirectNotice.directConnectionAlive(false, true, now, now))
        assertFalse(DirectNotice.directConnectionAlive(true, false, now, now))
        assertTrue(DirectNotice.directConnectionAlive(true, true, now, now - 20 * 60_000L))
        assertFalse(DirectNotice.directConnectionAlive(true, true, now, now - 20 * 60_000L - 1))
    }

    @Test fun chromeIsKeptWhenNotificationCannotShowAndAppIsHidden() {
        assertFalse(DirectNotice.shouldCancelChrome(false, false))
        assertTrue(DirectNotice.shouldCancelChrome(true, false))
        assertTrue(DirectNotice.shouldCancelChrome(false, true))
    }

    @Test fun lockScreenTitleHasNoNameOrBody() {
        for (lang in listOf("ko", "en")) {
            val title = DmNotifLogic.publicTitle(lang)
            assertEquals(DmNotifLogic.genericTitle(lang), title)
            assertFalse(title.contains("kim"))
        }
    }

    @Test fun samePushIsAcceptedOnceAndMemoryIsBounded() {
        val recent = RecentPushes(2)
        assertTrue(recent.add("a".toByteArray()))
        assertFalse(recent.add("a".toByteArray()))
        assertTrue(recent.add("b".toByteArray()))
        assertTrue(recent.add("c".toByteArray()))
        assertTrue(recent.add("a".toByteArray()))
        assertFalse(recent.add("c".toByteArray()))
    }
}
