package app.onlydm

// 인스타 호스트·출처·CDN 판단을 모아 둔 한 곳. 호출하는 쪽이 각자 목록을 두지 않는다.
object HostPolicy {
    const val WWW_ORIGIN = "https://www.instagram.com"

    // 웹뷰가 직접 여는 인스타 호스트.
    val INSTAGRAM_HOSTS = setOf(
        "instagram.com", "www.instagram.com", "m.instagram.com", "accountscenter.instagram.com"
    )

    // 주입 스크립트·복구 주소가 허용하는 출처.
    val ALLOWED_ORIGINS = INSTAGRAM_HOSTS.map { "https://$it" }.toSet()

    private val CDN_DOMAINS = listOf("cdninstagram.com", "fbcdn.net")

    fun isInstagramHost(host: String): Boolean = host in INSTAGRAM_HOSTS

    // host는 소문자·끝 점 제거를 마친 값. CDN 도메인 자신 또는 그 하위 도메인이면 true.
    fun isCdnHost(host: String): Boolean = CDN_DOMAINS.any { host == it || host.endsWith(".$it") }
}
