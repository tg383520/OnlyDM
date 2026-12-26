package app.onlydm

import org.json.JSONObject
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class PushProtocolTest {
    private val state = PushState("u1", "appkey", "ch1", null)
    private val noDecrypt: (ServerMessage.Push) -> ByteArray? = { null }

    private fun react(s: PushState, json: String, decrypt: (ServerMessage.Push) -> ByteArray? = noDecrypt) =
        PushProtocol.react(s, PushProtocol.parse(json)!!, decrypt)

    @Test fun runsOnlyInDirectModeWithAppKey() {
        assertTrue(PushProtocol.shouldRun("direct", "k"))
        assertTrue(PushProtocol.shouldRun("direct", "k", enabled = true))
        assertFalse(PushProtocol.shouldRun("direct", "k", enabled = false))
        for (mode in listOf(null, "simple", "detailed", "")) assertFalse(PushProtocol.shouldRun(mode, "k"))
        assertFalse(PushProtocol.shouldRun("direct", null))
        assertFalse(PushProtocol.shouldRun("direct", ""))
    }

    @Test fun userAgentChangedOnlyInDirectModeAndRestoredOtherwise() {
        val wvUa = "Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36"
        val directUa = PushProtocol.userAgentForMode(wvUa, "direct")
        assertFalse(directUa.contains("; wv"))
        assertFalse(directUa.contains("Version/4.0 "))
        assertTrue(directUa.contains("Chrome/131.0.0.0"))
        assertEquals(wvUa, PushProtocol.userAgentForMode(wvUa, "simple"))
        assertEquals(wvUa, PushProtocol.userAgentForMode(wvUa, "detailed"))
        assertEquals(wvUa, PushProtocol.userAgentForMode(wvUa, null))
    }

    @Test fun modeActionDetectsEnterAndLeaveDirect() {
        assertEquals(ModeAction.ENTER_DIRECT, PushProtocol.modeAction("simple", "direct"))
        assertEquals(ModeAction.LEAVE_DIRECT, PushProtocol.modeAction("direct", "simple"))
        assertEquals(ModeAction.NONE, PushProtocol.modeAction("simple", "simple"))
        assertEquals(ModeAction.NONE, PushProtocol.modeAction("direct", "direct"))
    }

    @Test fun unregisterMessageFormat() {
        val j = JSONObject(PushProtocol.unregister("ch1"))
        assertEquals("unregister", j.getString("messageType"))
        assertEquals("ch1", j.getString("channelID"))
    }

    @Test fun validatesAppServerKey() {
        assertTrue(PushProtocol.isValidAppKey(WebPushCrypto.b64(WebPushCrypto.generate().pub)))
        assertFalse(PushProtocol.isValidAppKey("AAAA"))
        assertFalse(PushProtocol.isValidAppKey("!!!"))
    }

    @Test fun helloCarriesUaid() {
        val j = JSONObject(PushProtocol.hello("u1"))
        assertEquals("hello", j.getString("messageType"))
        assertEquals("u1", j.getString("uaid"))
        assertTrue(j.getBoolean("use_webpush"))
    }

    @Test fun helloRegistersWhenNoEndpoint() {
        val r = react(state, """{"messageType":"hello","status":200,"uaid":"u1"}""")
        assertEquals(PushEvent.HELLO, r.event)
        val j = JSONObject(r.send!!)
        assertEquals("register", j.getString("messageType"))
        assertEquals("ch1", j.getString("channelID"))
        assertEquals("appkey", j.getString("key"))
    }

    @Test fun helloWithSameUaidAndEndpointIsReady() {
        val r = react(state.copy(endpoint = "https://e"), """{"messageType":"hello","status":200,"uaid":"u1"}""")
        assertEquals(PushEvent.READY, r.event)
        assertNull(r.send)
    }

    @Test fun helloWithNewUaidDropsEndpointAndRegisters() {
        val r = react(state.copy(endpoint = "https://e"), """{"messageType":"hello","status":200,"uaid":"u2"}""")
        assertEquals("u2", r.state.uaid)
        assertNull(r.state.endpoint)
        assertEquals("register", JSONObject(r.send!!).getString("messageType"))
    }

    @Test fun helloErrorFails() {
        assertEquals(PushEvent.HELLO_FAILED, react(state, """{"messageType":"hello","status":503}""").event)
    }

    @Test fun registerStoresEndpoint() {
        val r = react(state, """{"messageType":"register","status":200,"channelID":"ch1","pushEndpoint":"https://e"}""")
        assertEquals(PushEvent.READY, r.event)
        assertEquals("https://e", r.state.endpoint)
    }

    @Test fun registerErrorOrOtherChannelKeepsState() {
        val failed = react(state, """{"messageType":"register","status":500,"channelID":"ch1"}""")
        assertEquals(PushEvent.REGISTER_FAILED, failed.event)
        assertNull(failed.state.endpoint)
        val other = react(state, """{"messageType":"register","status":200,"channelID":"x","pushEndpoint":"https://e"}""")
        assertEquals(PushEvent.OTHER, other.event)
        assertNull(other.state.endpoint)
    }

    private val notification = """{"messageType":"notification","channelID":"ch1","version":"v1","data":"AAAA",
        "headers":{"encoding":"aesgcm","encryption":"salt=a","crypto_key":"dh=b"}}"""

    private fun ackCode(send: String): Int {
        val j = JSONObject(send)
        assertEquals("ack", j.getString("messageType"))
        val u = j.getJSONArray("updates").getJSONObject(0)
        assertEquals("v1", u.getString("version"))
        return u.getInt("code")
    }

    @Test fun notificationPassesHeadersAndAcks() {
        val r = react(state, notification) {
            assertEquals(ServerMessage.Push("ch1", "v1", "AAAA", "aesgcm", "salt=a", "dh=b"), it)
            byteArrayOf(7)
        }
        assertArrayEquals(byteArrayOf(7), r.payload)
        assertEquals(100, ackCode(r.send!!))
    }

    @Test fun undecryptableOrForeignNotificationIsAckedWithoutPayload() {
        val bad = react(state, notification)
        assertNull(bad.payload)
        assertEquals(101, ackCode(bad.send!!))
        val foreign = react(state.copy(channel = "new"), notification) { byteArrayOf(1) }
        assertNull(foreign.payload)
        assertEquals(102, ackCode(foreign.send!!))
    }

    @Test fun parsesPongAndIgnoresGarbage() {
        assertEquals(ServerMessage.Pong, PushProtocol.parse("{}"))
        assertNull(PushProtocol.parse("not json"))
        assertNull(PushProtocol.parse("""{"messageType":"broadcast"}"""))
    }

    @Test fun firstReconnectAfterHelloIsImmediateThenGrows() {
        var next = Backoff().onLost(true, 20 * 60_000L)
        assertEquals(0L, next.delayMs)
        val delays = (1..10).map { next = next.backoff.onLost(false, 0); next.delayMs }
        assertEquals(listOf(2_000L, 4_000L, 8_000L, 16_000L, 32_000L, 64_000L, 128_000L, 256_000L, 300_000L, 300_000L), delays)
        assertEquals(0L, next.backoff.onLost(true, Backoff.STABLE_MS).delayMs)
    }

    @Test fun shortLivedConnectionsDoNotLoopImmediately() {
        val first = Backoff().onLost(true, 100)
        assertEquals(0L, first.delayMs)
        val second = first.backoff.onLost(true, 100)
        assertEquals(2_000L, second.delayMs)
        assertEquals(4_000L, second.backoff.onLost(true, 100).delayMs)
    }

    @Test fun neverConnectedWaits() {
        assertEquals(2_000L, Backoff().onLost(false, 0).delayMs)
    }
}
