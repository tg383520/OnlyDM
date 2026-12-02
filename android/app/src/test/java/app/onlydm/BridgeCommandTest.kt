package app.onlydm

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class BridgeCommandTest {
    @Test fun status() = assertEquals(Command.Status, BridgeCommand.parse("""{"cmd":"status"}"""))

    @Test fun openTargets() {
        for (t in listOf("listener", "appNotif", "chromeChannel", "chromeInstagram", "batteryApp", "batteryChrome")) {
            assertEquals(Command.Open(t), BridgeCommand.parse("""{"cmd":"open","target":"$t"}"""))
        }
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
}
