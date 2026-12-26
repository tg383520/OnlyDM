package app.onlydm

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class BridgeCommandTest {
    @Test fun status() = assertEquals(Command.Status, BridgeCommand.parse("""{"cmd":"status"}"""))

    @Test fun openTargets() {
        for (t in listOf("listener", "appNotif", "chromeChannel", "chromeInstagram", "batteryApp", "batteryChrome", "appInfo", "update")) {
            assertEquals(Command.Open(t), BridgeCommand.parse("""{"cmd":"open","target":"$t"}"""))
        }
    }

    @Test fun skipUpdate() {
        assertEquals(Command.SkipUpdate("v1.2.3"), BridgeCommand.parse("""{"cmd":"skipUpdate","version":"v1.2.3"}"""))
        assertEquals(Command.SkipUpdate("1.0"), BridgeCommand.parse("""{"cmd":"skipUpdate","version":" 1.0 "}"""))
        assertNull(BridgeCommand.parse("""{"cmd":"skipUpdate"}"""))
        assertNull(BridgeCommand.parse("""{"cmd":"skipUpdate","version":"latest"}"""))
        assertNull(BridgeCommand.parse("""{"cmd":"skipUpdate","version":""}"""))
        assertNull(BridgeCommand.parse("""{"cmd":"skipUpdate","version":5}"""))
    }

    @Test fun setupDone() {
        assertEquals(Command.SetupDone, BridgeCommand.parse("""{"cmd":"setupDone"}"""))
    }

    @Test fun directGuideDone() {
        assertEquals(Command.DirectGuideDone, BridgeCommand.parse("""{"cmd":"directGuideDone"}"""))
    }

    @Test fun setNotify() {
        assertEquals(Command.SetNotify(true), BridgeCommand.parse("""{"cmd":"setNotify","on":true}"""))
        assertEquals(Command.SetNotify(false), BridgeCommand.parse("""{"cmd":"setNotify","on":false}"""))
    }

    @Test fun storyOn() {
        assertEquals(Command.StoryOn, BridgeCommand.parse("""{"cmd":"storyOn"}"""))
    }

    @Test fun setNotifyMode() {
        assertEquals(Command.SetNotifyMode("simple"), BridgeCommand.parse("""{"cmd":"setNotifyMode","mode":"simple"}"""))
        assertEquals(Command.SetNotifyMode("direct"), BridgeCommand.parse("""{"cmd":"setNotifyMode","mode":"direct"}"""))
        assertEquals(Command.SetNotifyMode("simple"), BridgeCommand.parse("""{"cmd":"setNotifyMode","mode":"detailed"}"""))
        assertNull(BridgeCommand.parse("""{"cmd":"setNotifyMode"}"""))
        assertNull(BridgeCommand.parse("""{"cmd":"setNotifyMode","mode":null}"""))
        assertNull(BridgeCommand.parse("""{"cmd":"setNotifyMode","mode":""}"""))
        assertNull(BridgeCommand.parse("""{"cmd":"setNotifyMode","mode":"other"}"""))
        assertNull(BridgeCommand.parse("""{"cmd":"setNotifyMode","mode":"SIMPLE"}"""))
        assertNull(BridgeCommand.parse("""{"cmd":"setNotifyMode","mode":1}"""))
        assertNull(BridgeCommand.parse("""{"cmd":"setNotifyMode","mode":true}"""))
    }

    @Test fun pushSubscribeAndUnsubscribe() {
        assertEquals(
            Command.PushSubscribe("abc", "p1"),
            BridgeCommand.parse("""{"cmd":"pushSubscribe","key":" abc ","reqId":"p1"}""")
        )
        assertEquals(
            Command.PushSubscribe("abc", null),
            BridgeCommand.parse("""{"cmd":"pushSubscribe","key":"abc"}""")
        )
        assertNull(BridgeCommand.parse("""{"cmd":"pushSubscribe"}"""))
        assertNull(BridgeCommand.parse("""{"cmd":"pushSubscribe","key":""}"""))
        assertNull(BridgeCommand.parse("""{"cmd":"pushSubscribe","key":123}"""))
        assertEquals(Command.PushUnsubscribe, BridgeCommand.parse("""{"cmd":"pushUnsubscribe"}"""))
    }

    @Test fun ignoresUnknownOrMalformed() {
        assertNull(BridgeCommand.parse(null))
        assertNull(BridgeCommand.parse(""))
        assertNull(BridgeCommand.parse("not json"))
        assertNull(BridgeCommand.parse("[]"))
        assertNull(BridgeCommand.parse("""{"cmd":"exec"}"""))
        assertNull(BridgeCommand.parse("""{"cmd":"open"}"""))
        assertNull(BridgeCommand.parse("""{"cmd":"open","target":"other"}"""))
        assertNull(BridgeCommand.parse("""{"cmd":"open","target":1}"""))
        assertNull(BridgeCommand.parse("""{"cmd":"setNotify"}"""))
        assertNull(BridgeCommand.parse("""{"cmd":"setNotify","on":"true"}"""))
        assertNull(BridgeCommand.parse("""{"cmd":5}"""))
    }

    @Test fun viewing() {
        assertEquals(Command.Viewing("Kim"), BridgeCommand.parse("""{"cmd":"viewing","chat":" Kim "}"""))
        assertEquals(Command.Viewing(null), BridgeCommand.parse("""{"cmd":"viewing","chat":null}"""))
        assertEquals(Command.Viewing("a".repeat(200)), BridgeCommand.parse("""{"cmd":"viewing","chat":"${"a".repeat(300)}"}"""))
        assertNull(BridgeCommand.parse("""{"cmd":"viewing"}"""))
        assertNull(BridgeCommand.parse("""{"cmd":"viewing","chat":"  "}"""))
        assertNull(BridgeCommand.parse("""{"cmd":"viewing","chat":5}"""))
        assertNull(BridgeCommand.parse("""{"cmd":"viewing","chat":true}"""))
    }
}
