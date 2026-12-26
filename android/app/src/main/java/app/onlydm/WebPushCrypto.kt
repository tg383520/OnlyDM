package app.onlydm

import java.math.BigInteger
import java.security.AlgorithmParameters
import java.security.KeyFactory
import java.security.KeyPairGenerator
import java.security.interfaces.ECPrivateKey
import java.security.interfaces.ECPublicKey
import java.security.spec.ECGenParameterSpec
import java.security.spec.ECParameterSpec
import java.security.spec.ECPoint
import java.security.spec.ECPrivateKeySpec
import java.security.spec.ECPublicKeySpec
import java.util.Base64
import javax.crypto.Cipher
import javax.crypto.KeyAgreement
import javax.crypto.Mac
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

// 웹 푸시 해독(순수 JVM): 인스타가 쓰는 옛 aesgcm과 표준 aes128gcm(RFC 8291).
object WebPushCrypto {
    class Keys(val priv: ByteArray, val pub: ByteArray, val auth: ByteArray)

    fun b64(b: ByteArray): String = Base64.getUrlEncoder().withoutPadding().encodeToString(b)
    fun unb64(s: String): ByteArray = Base64.getUrlDecoder().decode(s.trim().trimEnd('='))

    private val curve: ECParameterSpec by lazy {
        AlgorithmParameters.getInstance("EC").run {
            init(ECGenParameterSpec("secp256r1")); getParameterSpec(ECParameterSpec::class.java)
        }
    }

    private fun fixed(n: BigInteger): ByteArray {
        val b = n.toByteArray()
        return if (b.size >= 32) b.copyOfRange(b.size - 32, b.size) else ByteArray(32 - b.size) + b
    }

    fun generate(): Keys {
        val kp = KeyPairGenerator.getInstance("EC").apply { initialize(ECGenParameterSpec("secp256r1")) }.generateKeyPair()
        val w = (kp.public as ECPublicKey).w
        val auth = ByteArray(16).also { java.security.SecureRandom().nextBytes(it) }
        return Keys(fixed((kp.private as ECPrivateKey).s), byteArrayOf(4) + fixed(w.affineX) + fixed(w.affineY), auth)
    }

    fun shared(priv: ByteArray, peer: ByteArray): ByteArray {
        require(peer.size == 65 && peer[0] == 4.toByte())
        val x = BigInteger(1, peer.copyOfRange(1, 33)); val y = BigInteger(1, peer.copyOfRange(33, 65))
        val p = (curve.curve.field as java.security.spec.ECFieldFp).p
        // 곡선 위의 점인지 확인한다(잘못된 점으로 개인키를 알아내는 공격 방지).
        require(x < p && y < p && y.modPow(BigInteger.valueOf(2), p) == (x.pow(3) + curve.curve.a * x + curve.curve.b).mod(p))
        val kf = KeyFactory.getInstance("EC")
        return KeyAgreement.getInstance("ECDH").run {
            init(kf.generatePrivate(ECPrivateKeySpec(BigInteger(1, priv), curve)))
            doPhase(kf.generatePublic(ECPublicKeySpec(ECPoint(x, y), curve)), true)
            generateSecret()
        }
    }

    private fun hmac(key: ByteArray, data: ByteArray) =
        Mac.getInstance("HmacSHA256").run { init(SecretKeySpec(key, "HmacSHA256")); doFinal(data) }

    fun hkdf(salt: ByteArray, ikm: ByteArray, info: ByteArray, len: Int): ByteArray =
        hmac(hmac(salt, ikm), info + 1).copyOf(len)

    private fun open(key: ByteArray, nonce: ByteArray, ct: ByteArray): ByteArray =
        Cipher.getInstance("AES/GCM/NoPadding").run {
            init(Cipher.DECRYPT_MODE, SecretKeySpec(key, "AES"), GCMParameterSpec(128, nonce)); doFinal(ct)
        }

    private fun param(h: String?, k: String): ByteArray? = h?.split(';', ',')?.map { it.trim() }
        ?.firstOrNull { it.startsWith("$k=") }?.substring(k.length + 1)?.replace("\"", "")?.let { unb64(it) }

    private fun len16(b: ByteArray) = byteArrayOf((b.size shr 8).toByte(), b.size.toByte()) + b
    private fun ce(s: String) = "Content-Encoding: $s\u0000".toByteArray()

    fun decryptAesgcm(k: Keys, body: ByteArray, encryption: String?, cryptoKey: String?): ByteArray? = try {
        val salt = param(encryption, "salt")!!; val dh = param(cryptoKey, "dh")!!
        val ikm = hkdf(k.auth, shared(k.priv, dh), ce("auth"), 32)
        val ctx = "P-256\u0000".toByteArray() + len16(k.pub) + len16(dh)
        val pt = open(hkdf(salt, ikm, ce("aesgcm") + ctx, 16), hkdf(salt, ikm, ce("nonce") + ctx, 12), body)
        val pad = ((pt[0].toInt() and 255) shl 8) or (pt[1].toInt() and 255)
        pt.copyOfRange(2 + pad, pt.size)
    } catch (e: Exception) { null }

    fun decryptAes128gcm(k: Keys, body: ByteArray): ByteArray? = try {
        val salt = body.copyOfRange(0, 16); val l = body[20].toInt() and 255
        val dh = body.copyOfRange(21, 21 + l)
        val ikm = hkdf(k.auth, shared(k.priv, dh), "WebPush: info\u0000".toByteArray() + k.pub + dh, 32)
        val pt = open(hkdf(salt, ikm, ce("aes128gcm"), 16), hkdf(salt, ikm, ce("nonce"), 12), body.copyOfRange(21 + l, body.size))
        pt.copyOf(pt.indexOfLast { it != 0.toByte() })
    } catch (e: Exception) { null }
}
