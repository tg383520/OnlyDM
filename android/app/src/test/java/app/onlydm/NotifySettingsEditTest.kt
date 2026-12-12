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
            SettingsEdit.Str(DmListenerService.KEY_NOTIFY_MODE, "detailed", true),
            settingsEditFor(Command.SetNotifyMode("detailed"), "simple")
        )
    }

    @Test fun sameModeDoesNotCancel() {
        assertEquals(
            SettingsEdit.Str(DmListenerService.KEY_NOTIFY_MODE, "simple", false),
            settingsEditFor(Command.SetNotifyMode("simple"), "simple")
        )
    }

    @Test fun otherCommandsAreIgnored() {
        assertNull(settingsEditFor(Command.Status, "simple"))
        assertNull(settingsEditFor(Command.StoryOn, "simple"))
        assertNull(settingsEditFor(Command.Open("appInfo"), "simple"))
    }
}
