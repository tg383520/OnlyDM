package app.onlydm

import org.junit.Assert.assertEquals
import org.junit.Test

class BatteryAppOrderTest {
    @Test
    fun alreadyIgnoringOpensAppInfoFirst() {
        assertEquals(BatteryStep.APP_INFO, batteryAppOrder(true).first())
    }

    @Test
    fun notIgnoringKeepsRequestFirst() {
        assertEquals(
            listOf(BatteryStep.REQUEST, BatteryStep.LIST, BatteryStep.APP_INFO),
            batteryAppOrder(false)
        )
    }
}
