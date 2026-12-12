package app.onlydm

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Test

class OpenChatJsTest {
    private val prefix = "window.__onlydm&&window.__onlydm.openChatByName&&window.__onlydm.openChatByName("

    @Test fun quotesAreEscaped() {
        assertEquals(prefix + "\"a\\\"b\")", OpenChatJs.build("a\"b"))
    }

    @Test fun backslashIsEscaped() {
        assertEquals(prefix + "\"a\\b\")", OpenChatJs.build("a\b"))
    }

    @Test fun newlineIsEscaped() {
        val js = OpenChatJs.build("a\nb")
        assertFalse(js.contains("\n"))
        assertEquals(prefix + "\"a\\nb\")", js)
    }

    @Test fun scriptCloseTagIsEscaped() {
        val js = OpenChatJs.build("</script>")
        assertFalse(js.contains("</"))
    }
}
