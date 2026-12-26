package app.onlydm

import org.junit.Assert.assertEquals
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

    @Test
    fun buildPushPolyfillInjectsOnlyInDirectMode() {
        val src = "window.__pushLoaded=true;"
        assertEquals("", InjectBundle.buildPushPolyfill("simple", src, null))
        assertEquals("", InjectBundle.buildPushPolyfill("detailed", src, null))
        assertEquals("", InjectBundle.buildPushPolyfill(null, src, null))

        val withoutSub = InjectBundle.buildPushPolyfill("direct", src, null)
        assertTrue(withoutSub.contains("window.top===window&&location.origin==='https://www.instagram.com'"))
        assertTrue(withoutSub.contains("window.__onlydmPushInit=null;"))
        assertTrue(withoutSub.contains(src))

        val subJson = """{"endpoint":"https://e","p256dh":"p","auth":"a"}"""
        val withSub = InjectBundle.buildPushPolyfill("direct", src, subJson)
        assertTrue(withSub.contains("window.__onlydmPushInit=$subJson;"))
        assertTrue(withSub.contains(src))
    }
}
