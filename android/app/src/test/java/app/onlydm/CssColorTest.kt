package app.onlydm

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class CssColorTest {
    @Test fun rejectsNullAndGarbage() {
        assertNull(CssColor.parse(null))
        assertNull(CssColor.parse(""))
        assertNull(CssColor.parse("red"))
        assertNull(CssColor.parse("#ffffff"))
        assertNull(CssColor.parse("rgb(1,2)"))
        assertNull(CssColor.parse("rgb(1,2,3,4,5)"))
        assertNull(CssColor.parse("hsl(1,2%,3%)"))
    }

    @Test fun rejectsOutOfRangeChannels() {
        assertNull(CssColor.parse("rgb(256, 0, 0)"))
        assertNull(CssColor.parse("rgb(0, 999, 0)"))
        assertNull(CssColor.parse("rgb(0, 0, 1000)"))
    }

    @Test fun transparentIsNull() {
        assertNull(CssColor.parse("rgba(0, 0, 0, 0)"))
        assertNull(CssColor.parse("rgba(10, 20, 30, 0.0)"))
        assertNull(CssColor.parse("rgb(10 20 30 / 0%)"))
    }

    @Test fun badAlphaIsNull() {
        assertNull(CssColor.parse("rgba(1, 2, 3, 1.2.3)"))
        assertNull(CssColor.parse("rgba(1, 2, 3, .)"))
    }

    @Test fun unquoteStripsQuotes() {
        assertEquals("rgb(1, 2, 3)", CssColor.unquote("\"rgb(1, 2, 3)\""))
        assertEquals("abc", CssColor.unquote("abc"))
        assertEquals("\"", CssColor.unquote("\""))
        assertEquals("", CssColor.unquote("\"\""))
        assertNull(CssColor.unquote(null))
        assertNull(CssColor.unquote("null"))
    }

    @Test fun luminanceBounds() {
        assertEquals(0.0, CssColor.luminance(0x000000), 1e-9)
        assertEquals(1.0, CssColor.luminance(0xFFFFFF), 1e-9)
        assertEquals(1.0, CssColor.luminance(0x00FFFFFF or (0x80 shl 24)), 1e-9)
        assertTrue(CssColor.luminance(0x00FF00) > CssColor.luminance(0xFF0000))
        assertTrue(CssColor.luminance(0xFF0000) > CssColor.luminance(0x0000FF))
    }
}
