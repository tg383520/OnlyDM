package app.onlydm

// WebView 음성 녹음 권한 판단(순수 함수). 허용은 instagram 출처의 AUDIO_CAPTURE 단독 요청뿐이다.
object MicPermission {
    enum class Decision { GRANT, ASK, DENY }

    const val AUDIO_CAPTURE = "android.webkit.resource.AUDIO_CAPTURE" // PermissionRequest.RESOURCE_AUDIO_CAPTURE
    private const val ORIGIN = "https://www.instagram.com"

    fun decide(origin: String?, resources: Array<String>?, recordAudioGranted: Boolean): Decision {
        if (origin != ORIGIN && origin != "$ORIGIN/") return Decision.DENY
        if (resources == null || resources.isEmpty() || resources.any { it != AUDIO_CAPTURE }) return Decision.DENY
        return if (recordAudioGranted) Decision.GRANT else Decision.ASK
    }
}
