package app.onlydm

import android.graphics.Color

object CssColor {
    private val RE = Regex(
        """^rgba?\(\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})\s*(?:[,/]\s*([0-9.]+%?)\s*)?\)$"""
    )

    /** rgb()/rgba() 문자열 → ARGB. 투명(a==0)·실패는 null. */
    fun parse(s: String?): Int? {
        if (s == null) return null
        val m = RE.matchEntire(s.trim()) ?: return null
        val (r, g, b) = m.groupValues.drop(1).take(3).map { it.toInt() }
        if (r > 255 || g > 255 || b > 255) return null
        val aStr = m.groupValues[4]
        val a = if (aStr.isEmpty()) 1.0 else if (aStr.endsWith("%")) {
            (aStr.dropLast(1).toDoubleOrNull() ?: return null) / 100.0
        } else {
            aStr.toDoubleOrNull() ?: return null
        }
        if (a <= 0.0) return null
        val a255 = Math.round(a.coerceAtMost(1.0) * 255).toInt()
        return Color.argb(a255, r, g, b)
    }

    /** 상대 휘도(0..1), 알파는 무시. */
    fun luminance(color: Int): Double {
        fun lin(c: Int): Double {
            val v = c / 255.0
            return if (v <= 0.03928) v / 12.92 else Math.pow((v + 0.055) / 1.055, 2.4)
        }
        return 0.2126 * lin((color shr 16) and 0xFF) +
            0.7152 * lin((color shr 8) and 0xFF) +
            0.0722 * lin(color and 0xFF)
    }

    /** evaluateJavascript 결과(JSON 문자열)의 따옴표 벗기기. */
    fun unquote(s: String?): String? {
        if (s == null || s == "null") return null
        return if (s.length >= 2 && s.startsWith("\"") && s.endsWith("\"")) s.substring(1, s.length - 1) else s
    }
}
