package app.onlydm
import org.junit.Assert.*
import org.junit.Test
import javax.crypto.Cipher
import javax.crypto.spec.*
class WebPushCryptoTest {
    private val offCurveZero = byteArrayOf(4) + ByteArray(64)
    private val offCurveHigh = byteArrayOf(4) + ByteArray(64) { 0xff.toByte() }

    // RFC 8291 부록 A의 공식 예제
    @Test fun rfc8291() {
        val k = WebPushCrypto.Keys(WebPushCrypto.unb64("q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94"),
            WebPushCrypto.unb64("BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4"),
            WebPushCrypto.unb64("BTBZMqHH6r4Tts7J_aSIgg"))
        val b = WebPushCrypto.unb64("DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN")
        assertEquals("When I grow up, I want to be a watermelon", String(WebPushCrypto.decryptAes128gcm(k, b)!!))
        val tamperedBody = b.copyOf().also { it[it.lastIndex] = (it.last().toInt() xor 1).toByte() }
        assertNull(WebPushCrypto.decryptAes128gcm(k, tamperedBody))
        val tamperedSalt = b.copyOf().also { it[0] = (it[0].toInt() xor 1).toByte() }
        assertNull(WebPushCrypto.decryptAes128gcm(k, tamperedSalt))
    }
    @Test fun aesgcmRoundTrip() {
        val u = WebPushCrypto.generate(); val s = WebPushCrypto.generate(); val salt = ByteArray(16) { it.toByte() }
        val ikm = WebPushCrypto.hkdf(u.auth, WebPushCrypto.shared(s.priv, u.pub), "Content-Encoding: auth\u0000".toByteArray(), 32)
        val ctx = "P-256\u0000".toByteArray() + byteArrayOf(0, 65) + u.pub + byteArrayOf(0, 65) + s.pub
        val c = Cipher.getInstance("AES/GCM/NoPadding")
        c.init(1, SecretKeySpec(WebPushCrypto.hkdf(salt, ikm, "Content-Encoding: aesgcm\u0000".toByteArray() + ctx, 16), "AES"),
            GCMParameterSpec(128, WebPushCrypto.hkdf(salt, ikm, "Content-Encoding: nonce\u0000".toByteArray() + ctx, 12)))
        val ct = c.doFinal(byteArrayOf(0, 1, 0) + "안녕".toByteArray())
        val enc = "salt=" + WebPushCrypto.b64(salt)
        val ck = "dh=" + WebPushCrypto.b64(s.pub)
        assertEquals("안녕", String(WebPushCrypto.decryptAesgcm(u, ct, enc, "$ck;p256ecdsa=AAAA")!!))
        assertNull(WebPushCrypto.decryptAesgcm(u, ct, "salt=AAAA", "dh=AAAA"))
        val tampered = ct.copyOf().also { it[it.lastIndex] = (it.last().toInt() xor 1).toByte() }
        assertNull(WebPushCrypto.decryptAesgcm(u, tampered, enc, ck))
        assertNull(WebPushCrypto.decryptAesgcm(u, ct, enc, "dh=" + WebPushCrypto.b64(offCurveZero)))
        assertNull(WebPushCrypto.decryptAesgcm(u, ct, enc, "dh=" + WebPushCrypto.b64(offCurveHigh)))
        assertNull(WebPushCrypto.decryptAesgcm(u, ct, null, ck))
        assertNull(WebPushCrypto.decryptAesgcm(u, ct, enc, null))
        assertNull(WebPushCrypto.decryptAesgcm(u, ct, "", ck))
        assertNull(WebPushCrypto.decryptAesgcm(u, ct, enc, ""))
        assertNull(WebPushCrypto.decryptAesgcm(u, ct, "keyid=1", ck))
        assertNull(WebPushCrypto.decryptAesgcm(u, ct, enc, "p256ecdsa=AAAA"))
    }
    @Test fun malformedAes128gcmReturnsNull() {
        val k = WebPushCrypto.generate()
        assertNull(WebPushCrypto.decryptAes128gcm(k, byteArrayOf()))
        assertNull(WebPushCrypto.decryptAes128gcm(k, ByteArray(20)))
        assertNull(WebPushCrypto.decryptAes128gcm(k, ByteArray(20) + byteArrayOf(65) + ByteArray(2)))
        for (offCurve in listOf(offCurveZero, offCurveHigh)) {
            assertThrows(IllegalArgumentException::class.java) { WebPushCrypto.shared(k.priv, offCurve) }
            val body = ByteArray(16) + ByteArray(4) + byteArrayOf(65) + offCurve + byteArrayOf(1, 2, 3)
            assertNull(WebPushCrypto.decryptAes128gcm(k, body))
        }
    }
}
