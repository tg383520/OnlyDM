package app.onlydm

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class RemoteRulesTest {
    @Test
    fun urlConstantIsEmptyOrHttps() {
        assertTrue(RemoteRules.URL.isEmpty() || RemoteRules.isHttps(RemoteRules.URL))
    }

    @Test
    fun onlyStatus200IsAnUpdate() {
        assertTrue(RemoteRules.isOkStatus(200))
        assertFalse(RemoteRules.isOkStatus(404))
        assertFalse(RemoteRules.isOkStatus(304))
        assertFalse(RemoteRules.isOkStatus(500))
    }

    @Test
    fun emptyRuleSetIsValid() {
        assertTrue(RemoteRules.isValidShape("{}"))
        assertTrue(RemoteRules.URL.startsWith("https://"))
    }

    @Test
    fun httpsOnly() {
        assertTrue(RemoteRules.isHttps("https://example.com/r.json"))
        assertFalse(RemoteRules.isHttps("http://example.com/r.json"))
        assertFalse(RemoteRules.isHttps("https://"))
        assertFalse(RemoteRules.isHttps(""))
        assertFalse(RemoteRules.isHttps("file:///x"))
    }

    @Test
    fun sizeCap() {
        assertEquals("abc", RemoteRules.readCapped("abc".byteInputStream(), 3))
        assertNull(RemoteRules.readCapped("abcd".byteInputStream(), 3))
        assertNull(RemoteRules.readCapped(ByteArray(RemoteRules.MAX_BYTES + 1).inputStream()))
    }

    @Test
    fun shapeCheck() {
        assertTrue(RemoteRules.isValidShape("""{"shareArticle":"[role=row]","closeLabels":["a","b"]}"""))
        assertTrue(RemoteRules.isValidShape("{}"))
        assertFalse(RemoteRules.isValidShape("""{"unknown":"x"}"""))
        assertFalse(RemoteRules.isValidShape("""{"shareArticle":5}"""))
        assertFalse(RemoteRules.isValidShape("""{"closeLabels":["a",1]}"""))
        assertFalse(RemoteRules.isValidShape("[1]"))
        assertFalse(RemoteRules.isValidShape("not json"))
    }

    @Test
    fun jsLiteralIsAnEscapedString() {
        val js = RemoteRules.jsLiteral("{\"a\":\"x\\\"</script>\u2028\"}")
        assertTrue(js.startsWith("window.__onlydmRemoteRules=\""))
        assertTrue(js.endsWith("\";\n"))
        assertFalse(js.contains("</"))
        assertFalse(js.contains("\u2028"))
        assertTrue(js.contains("\\u2028"))
        // 따옴표는 모두 이스케이프되어 문자열 밖으로 나갈 수 없다.
        val body = js.removePrefix("window.__onlydmRemoteRules=\"").removeSuffix("\";\n")
        assertFalse(body.replace("\\\\", "").replace("\\\"", "").contains('"'))
    }

    @Test
    fun storyLabelKeysAreStrings() {
        assertTrue(RemoteRules.isValidShape("""{"storyLabel":"x","storyUnseen":"y"}"""))
        assertFalse(RemoteRules.isValidShape("""{"storyLabel":["x"]}"""))
        assertFalse(RemoteRules.isValidShape("""{"storyUnseen":1}"""))
    }

    @Test
    fun storyItemIsAllowedKey() {
        assertTrue(RemoteRules.isValidShape("""{"storyItem":"p.x"}"""))
        assertFalse(RemoteRules.isValidShape("""{"storyItem":["p.x"]}"""))
    }

    @Test
    fun storyTrayIsAllowedKey() {
        assertTrue(RemoteRules.isValidShape("""{"storyTray":"ul.x"}"""))
        assertFalse(RemoteRules.isValidShape("""{"storyTray":["ul.x"]}"""))
    }
}
