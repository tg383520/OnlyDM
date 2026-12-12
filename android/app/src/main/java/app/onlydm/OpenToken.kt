package app.onlydm

// 순수 Kotlin: 알림 PendingIntent에만 넣는 설치별 토큰과, 대화 열기 extra를 받아들일지 정하기(S4).
// 토큰·이름·본문은 로그에 남기지 않는다.
object OpenToken {
    const val EXTRA_TOKEN = "onlydm.token"
    const val PREF_KEY = "open_token"
    const val MAX_LEN = 200
    private const val BYTES = 16

    // 16바이트 무작위 값을 소문자 hex 32자로 만든다.
    fun generate(random: java.util.Random = java.security.SecureRandom()): String {
        val b = ByteArray(BYTES)
        random.nextBytes(b)
        return b.joinToString("") { "%02x".format(it.toInt() and 0xFF) }
    }

    // 저장된 토큰이 쓸 만한지(비어 있지 않은 32자 hex).
    fun isValid(token: String?): Boolean =
        token != null && token.length == BYTES * 2 && token.all { it in '0'..'9' || it in 'a'..'f' }

    // 토큰이 맞을 때만 값을 받아들이고 200자로 자른다. 비어 있거나 공백뿐이면 null.
    fun accept(expected: String?, given: String?, value: String?): String? {
        if (!isValid(expected) || given == null) return null
        if (!java.security.MessageDigest.isEqual(expected!!.toByteArray(), given.toByteArray())) return null
        val v = value?.takeIf { it.isNotBlank() } ?: return null
        return if (v.length <= MAX_LEN) v else v.take(MAX_LEN)
    }

    // intent extra 읽기를 감싼다. 깨진 extra로 RuntimeException이 나면 요청이 없는 것으로 본다(null).
    fun <T> readSafely(read: () -> T?): T? = try {
        read()
    } catch (e: RuntimeException) {
        null
    }
}
