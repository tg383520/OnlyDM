package app.onlydm

import org.junit.Assert.assertTrue
import org.junit.Test

class InjectBundleTest {
    @Test
    fun wrapCatchesAndFallsBackToSafeAttribute() {
        val out = InjectBundle.wrap("throw new Error('x');")
        assertTrue(out.startsWith("try{"))
        assertTrue(out.contains("}catch(e){"))
        assertTrue(out.contains("enterSafeMode"))
        assertTrue(out.contains("setAttribute('data-onlydm-safe','1')"))
    }
}
