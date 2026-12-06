package app.onlydm

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class BridgeCommandTest {
    @Test fun status() = assertEquals(Command.Status, BridgeCommand.parse("""{"cmd":"status"}"""))

    @Test fun openTargets() {
        for (t in listOf("listener", "appNotif", "chromeChannel", "chromeInstagram", "batteryApp", "batteryChrome", "appInfo")) {
            assertEquals(Command.Open(t), BridgeCommand.parse("""{"cmd":"open","target":"$t"}"""))
        }
    }

    @Test fun setupDone() {
        assertEquals(Command.SetupDone, BridgeCommand.parse("""{"cmd":"setupDone"}"""))
    }

    @Test fun setNotify() {
        assertEquals(Command.SetNotify(true), BridgeCommand.parse("""{"cmd":"setNotify","on":true}"""))
        assertEquals(Command.SetNotify(false), BridgeCommand.parse("""{"cmd":"setNotify","on":false}"""))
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
