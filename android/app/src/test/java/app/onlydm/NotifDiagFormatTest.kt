package app.onlydm

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class NotifDiagFormatTest {
    @Test fun shapeMasksWordsAndNewlines() = assertEquals("w_w!/w,_w?", NotifDiagFormat.shape("Hello 철수!\n12, ab?"))
    @Test fun shapeNull() = assertEquals("-", NotifDiagFormat.shape(null))
    @Test fun shapeCapsAt60() = assertEquals(60, NotifDiagFormat.shape("a ".repeat(100)).length)

    @Test fun tailHashUsesLast20Trimmed() {
        assertEquals(NotifDiagFormat.tailHash("zzzz" + "x".repeat(20)), NotifDiagFormat.tailHash("  " + "x".repeat(20) + " "))
    }
    @Test fun tailHashRange() {
        val h = NotifDiagFormat.tailHash("안녕하세요 hello").toInt()
        assertTrue(h in 0..9972)
    }

    @Test fun lineFormat() {
        val l = NotifDiagFormat.line("2026-01-02T03:04:05", "ig", linkedMapOf("t" to "w", "g" to "true"))
        assertEquals("2026-01-02T03:04:05\tig\tt=w\tg=true", l)
    }

    @Test fun trimStartNoTrimWhenFits() = assertEquals(0, NotifDiagFormat.trimStart("a\nb\n".toByteArray(), 4, 8))
    @Test fun trimStartCountsNextLine() {
        val c = "aaaa\nbbbb\ncccc\ndddd\n".toByteArray()
        val from = NotifDiagFormat.trimStart(c, 5, c.size + 4L)
        assertEquals(15, from)
        assertTrue(from - 1 < c.size && c[from - 1] == '\n'.code.toByte())
        assertTrue(c.size - from + 5 <= c.size + 4L)
    }
    @Test fun trimStartNoNewlineDropsAll() = assertEquals(6, NotifDiagFormat.trimStart("abcdef".toByteArray(), 3, 7))

    @Test fun lineNeverHasRawNameOrBody() {
        val name = "김철수"
        val body = "secret message 비밀"
        val l = NotifDiagFormat.line(
            "2026-01-02T03:04:05", "chrome",
            linkedMapOf("title" to NotifDiagFormat.shape(name), "text" to NotifDiagFormat.shape(body), "h" to NotifDiagFormat.tailHash(body))
        )
        assertFalse(l.contains(name))
        assertFalse(l.contains("secret"))
        assertFalse(l.contains("비밀"))
        assertFalse(l.contains("\n"))
    }
}
