package app.onlydm

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class OpenTokenTest {
    private val token = OpenToken.generate()

    @Test fun generatedTokenIsValidHex() {
        assertEquals(32, token.length)
        assertTrue(OpenToken.isValid(token))
    }

    @Test fun tokensDiffer() = assertNotEquals(OpenToken.generate(), OpenToken.generate())

    @Test fun invalidStoredTokens() {
        assertFalse(OpenToken.isValid(null))
        assertFalse(OpenToken.isValid(""))
        assertFalse(OpenToken.isValid("xyz"))
        assertFalse(OpenToken.isValid(token.uppercase().replace('0', 'G')))
    }

    @Test fun matchingTokenAccepts() = assertEquals("alice", OpenToken.accept(token, token, "alice"))

    @Test fun missingTokenRejects() = assertNull(OpenToken.accept(token, null, "alice"))

    @Test fun wrongTokenRejects() {
        assertNull(OpenToken.accept(token, OpenToken.generate(), "alice"))
        assertNull(OpenToken.accept(token, "", "alice"))
        assertNull(OpenToken.accept(token, token + "0", "alice"))
    }

    @Test fun noStoredTokenRejectsEvenIfEqual() {
        assertNull(OpenToken.accept(null, null, "alice"))
        assertNull(OpenToken.accept("", "", "alice"))
    }

    @Test fun blankValueRejected() {
        assertNull(OpenToken.accept(token, token, null))
        assertNull(OpenToken.accept(token, token, "   "))
    }

    @Test fun longValueTruncatedTo200() {
        val v = "a".repeat(5000)
        assertEquals("a".repeat(200), OpenToken.accept(token, token, v))
        val exact = "b".repeat(200)
        assertEquals(exact, OpenToken.accept(token, token, exact))
    }

    @Test fun malformedExtrasTreatedAsAbsent() {
        assertNull(OpenToken.readSafely<String> { throw RuntimeException("bad parcel") })
        assertNull(OpenToken.readSafely<String> { throw ClassCastException() })
        assertEquals("alice", OpenToken.readSafely { OpenToken.accept(token, token, "alice") })
    }
}
