package app.onlydm

import android.content.Context
import android.graphics.drawable.GradientDrawable
import android.view.Gravity
import android.widget.Button
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView

/** 오프라인 화면 (E9 R7, 3A). 색은 values/·values-night/ 리소스로 라이트/다크가 갈린다. */
object OfflineView {
    fun build(context: Context, onRetry: () -> Unit): LinearLayout {
        val d = context.resources.displayMetrics.density
        fun dp(v: Int) = (v * d).toInt()
        fun color(id: Int) = context.getColor(id)
        return LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setBackgroundColor(color(R.color.offline_bg))
            isClickable = true
            setPadding(dp(32), 0, dp(32), 0)
            addView(ImageView(context).apply { setImageResource(R.drawable.ic_wifi_off) },
                LinearLayout.LayoutParams(dp(56), dp(56)))
            addView(TextView(context).apply {
                text = "연결 안 됨"
                textSize = 17f
                setTypeface(typeface, android.graphics.Typeface.BOLD)
                setTextColor(color(R.color.offline_text))
                gravity = Gravity.CENTER
                setPadding(0, dp(16), 0, dp(6))
            })
            addView(TextView(context).apply {
                text = "인터넷이 돌아오면 자동으로 다시 불러와요."
                textSize = 14f
                setTextColor(color(R.color.offline_text2))
                gravity = Gravity.CENTER
            })
            addView(Button(context).apply {
                text = "다시 시도"
                textSize = 14f
                isAllCaps = false
                setTypeface(typeface, android.graphics.Typeface.BOLD)
                setTextColor(0xFFFFFFFF.toInt())
                background = GradientDrawable().apply {
                    cornerRadius = dp(10).toFloat()
                    setColor(color(R.color.offline_primary))
                }
                setPadding(dp(24), 0, dp(24), 0)
                setOnClickListener { onRetry() }
            }, LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT, dp(44)).apply { topMargin = dp(20) })
        }
    }
}
