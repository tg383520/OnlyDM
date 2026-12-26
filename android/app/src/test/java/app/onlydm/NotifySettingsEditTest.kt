package app.onlydm

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class NotifySettingsEditTest {
    @Test fun setNotifyStoresEnabledWithoutCancel() {
        assertEquals(
            SettingsEdit.Bool(DmListenerService.KEY_ENABLED, false, false),
            settingsEditFor(Command.SetNotify(false), "simple")
        )
        assertEquals(
            SettingsEdit.Bool(DmListenerService.KEY_ENABLED, true, false),
            settingsEditFor(Command.SetNotify(true), "simple")
        )
    }

    @Test fun setupDoneStoresTrue() {
        assertEquals(
            SettingsEdit.Bool(DmListenerService.KEY_SETUP_DONE, true, false),
            settingsEditFor(Command.SetupDone, "simple")
        )
    }

    @Test fun modeChangeCancelsAll() {
        assertEquals(
            SettingsEdit.Str(DmListenerService.KEY_NOTIFY_MODE, "direct", true, true),
            settingsEditFor(Command.SetNotifyMode("direct"), "simple")
        )
        assertEquals(
            SettingsEdit.Str(DmListenerService.KEY_NOTIFY_MODE, "simple", false),
            settingsEditFor(Command.SetNotifyMode("detailed"), "simple")
        )
    }

    @Test fun sameModeDoesNotCancel() {
        assertEquals(
            SettingsEdit.Str(DmListenerService.KEY_NOTIFY_MODE, "simple", false),
            settingsEditFor(Command.SetNotifyMode("simple"), "simple")
        )
    }

    // T152: 첫 도착·닫음 표시는 simple에서 direct로 바뀔 때만 지운다.
    @Test fun guideFlagsResetOnlyWhenEnteringDirect() {
        fun reset(mode: String, prev: String) =
            (settingsEditFor(Command.SetNotifyMode(mode), prev) as SettingsEdit.Str).resetGuide
        assertEquals(true, reset("direct", "simple"))
        assertEquals(false, reset("direct", "direct"))
        assertEquals(false, reset("simple", "direct"))
        assertEquals(false, reset("simple", "simple"))
        assertEquals(
            SettingsEdit.Bool(DmListenerService.KEY_DIRECT_GUIDE_DONE, true, false),
            settingsEditFor(Command.DirectGuideDone, "direct")
        )
    }

    @Test fun otherCommandsAreIgnored() {
        assertNull(settingsEditFor(Command.Status, "simple"))
        assertNull(settingsEditFor(Command.StoryOn, "simple"))
        assertNull(settingsEditFor(Command.Open("appInfo"), "simple"))
    }
}
