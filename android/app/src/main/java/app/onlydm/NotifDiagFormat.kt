package app.onlydm

// 진단 로그 줄 만들기(순수). 이름·본문 원문은 넣지 않고 모양과 짧은 해시만 쓴다.
object NotifDiagFormat {
    const val SHAPE_MAX = 60
    private val WORD = Regex("[\\p{L}\\p{N}]+")

    // 글자·숫자 덩어리는 w, 줄바꿈은 /, 최대 60자.
    fun shape(s: String?): String {
        if (s == null) return "-"
        val r = WORD.replace(s.replace("\r\n", "\n").replace('\r', '\n'), "w").replace("\n", "/")
        val c = r.replace('\t', '_').replace(' ', '_')
        return if (c.length > SHAPE_MAX) c.substring(0, SHAPE_MAX) else c
    }

    // 끝 20자 해시 mod 9973. 같은 본문인지 대조하는 용도.
    fun tailHash(s: String?): String {
        if (s == null) return "-"
        return (s.trim().takeLast(20).hashCode().toUInt() % 9973u).toString()
    }

    // "시각<TAB>출처<TAB>k=v ..." 한 줄. 값의 공백·줄바꿈은 _ 로 바꾼다.
    fun line(ts: String, src: String, fields: Map<String, String>): String {
        val sb = StringBuilder(ts).append('\t').append(clean(src))
        for ((k, v) in fields) sb.append('\t').append(clean(k)).append('=').append(clean(v))
        return sb.toString()
    }

    // 다음 줄(addLen 바이트)을 붙이면 max를 넘을 때, 남길 시작 위치를 돌려준다(오래된 절반을 줄 시작에 맞춰 버림). 넘지 않으면 0.
    fun trimStart(content: ByteArray, addLen: Int, max: Long): Int {
        if (content.size.toLong() + addLen <= max) return 0
        var i = content.size / 2
        while (i < content.size && content[i] != '\n'.code.toByte()) i++
        return if (i < content.size) i + 1 else content.size
    }

    private fun clean(s: String): String {
        if (s.none { it.isWhitespace() }) return s
        return buildString(s.length) {
            for (c in s) append(if (c.isWhitespace()) '_' else c)
        }
    }
}
