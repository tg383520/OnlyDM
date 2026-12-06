package app.onlydm

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class DmNotifParserTest {
    private val ch = "web:https://www.instagram.com;13440519055202530"
    private fun p(text: String?, pkg: String = "com.android.chrome", channel: String? = ch, sub: String? = null) =
        DmNotifParser.parse(pkg, channel, sub, null, text)

    @Test fun otherPackageIgnored() = assertEquals(DmNotif.Ignore, p("a: b", pkg = "com.other"))
    @Test fun otherSiteIgnored() = assertEquals(DmNotif.Ignore, p("a: b", channel = "web:https://example.com"))
    @Test fun nullChannelWithSubTextHost() =
        assertEquals(DmNotif.Message("a", null, "b"), p("a: b", channel = null, sub = "www.instagram.com"))
    @Test fun evilSuffixIgnored() =
        assertEquals(DmNotif.Ignore, p("a: b", channel = "web:https://www.instagram.com.evil;1", sub = "www.instagram.com"))
    @Test fun otherChannelWithIgSubTextIgnored() =
        assertEquals(DmNotif.Ignore, p("a: b", channel = "web:https://example.com;1", sub = "www.instagram.com"))
    @Test fun portVariantIgnored() =
        assertEquals(DmNotif.Ignore, p("a: b", channel = "web:https://www.instagram.com:8443;1"))
    @Test fun exactChannelNoSuffixAccepted() =
        assertEquals(DmNotif.Message("a", null, "b"), p("a: b", channel = "web:https://www.instagram.com"))
    @Test fun exactChannelWithDigitsAccepted() =
        assertEquals(DmNotif.Message("a", null, "b"), p("a: b", channel = "web:https://www.instagram.com;123"))
    @Test fun genericDropped() = assertEquals(DmNotif.Drop, p("읽지 않은 알림이 있습니다"))
    @Test fun genericWithPeriodDropped() = assertEquals(DmNotif.Drop, p(" 읽지 않은 알림이 있습니다. "))
    @Test fun blankDropped() = assertEquals(DmNotif.Drop, p("  "))
    @Test fun nullTextDropped() = assertEquals(DmNotif.Drop, p(null))
    @Test fun withChat() = assertEquals(DmNotif.Message("철수", "방", "안녕"), p("철수님이 방에: 안녕"))
    @Test fun simple() = assertEquals(DmNotif.Message("철수", null, "안녕"), p("철수: 안녕"))
    @Test fun extraColonsKeptInBody() =
        assertEquals(DmNotif.Message("철수", "방", "a: b: c"), p("철수님이 방에: a: b: c"))
    @Test fun multilineBody() =
        assertEquals(DmNotif.Message("철수", "방", "1\n2"), p("철수님이 방에: 1\n2"))
    @Test fun spoofedChatFallsToSimple() =
        assertEquals(DmNotif.Message("공격자", null, "님이 가족방에: 안녕"), p("공격자: 님이 가족방에: 안녕"))
    @Test fun spoofedChatWithNameFallsToSimple() =
        assertEquals(DmNotif.Message("공격자", null, "더미님이 가족방에: 안녕"), p("공격자: 더미님이 가족방에: 안녕"))
    @Test fun unknownTextKept() = assertEquals(DmNotif.Message(null, null, "새 소식"), p("새 소식"))
    @Test fun unknownTextWhitespacePreserved() =
        assertEquals(DmNotif.Message(null, null, "  새 소식\n "), p("  새 소식\n "))
    @Test fun genericConstantEscapes() =
        assertEquals("읽지 않은 알림이 있습니다", DmNotifRules.GENERIC[0])

    @Test fun isInstagramByChannelOrSubText() {
        assertTrue(DmNotifParser.isInstagram("web:https://www.instagram.com;1", null))
        assertTrue(DmNotifParser.isInstagram(null, " www.instagram.com "))
        assertTrue(!DmNotifParser.isInstagram("other", "www.instagram.com"))
    }
}
