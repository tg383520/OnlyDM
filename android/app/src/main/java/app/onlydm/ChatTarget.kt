package app.onlydm

// 알림과 대화를 잇는 순수 로직(T156). 이름·대화 번호·주소는 로그에 남기지 않는다.

// 인스타 대화 번호(/direct/t/<번호>/). 숫자 1~40자리만 받는다.
internal object ThreadNumber {
    private val DIGITS = Regex("[0-9]{1,40}")
    private val PATH = Regex("/direct/t/([0-9]{1,40})/?")

    fun valid(value: String?): String? = value?.takeIf { DIGITS.matches(it) }

    fun fromPath(path: String?): String? = path?.let { PATH.matchEntire(it)?.groupValues?.get(1) }

    // 인스타 https 주소의 대화 번호. 그 밖의 주소면 null.
    fun fromUrl(url: String?): String? {
        val u = url ?: return null
        if (!u.startsWith("https://")) return null
        val rest = u.removePrefix("https://").substringBefore('?').substringBefore('#')
        val slash = rest.indexOf('/')
        if (slash < 0 || !HostPolicy.isInstagramHost(rest.substring(0, slash))) return null
        return fromPath(rest.substring(slash))
    }

    fun url(number: String): String = "${HostPolicy.WWW_ORIGIN}/direct/t/$number/"

    fun isInboxPath(path: String?): Boolean = path?.trimEnd('/') == "/direct/inbox"
}

// 같은 대화(params.ig의 id)로 전에 받은 번호를 메모리에만 둔다. 공유 메시지에는 번호가 비어 온다.
internal class ThreadNumbers(private val max: Int = 100) {
    private val map = LinkedHashMap<Pair<String?, String>, String>()

    @Synchronized
    fun resolve(account: String?, linkId: String?, number: String?): String? {
        if (linkId == null) return number
        val key = account to linkId
        if (number == null) return map[key]
        map.remove(key)
        map[key] = number
        if (map.size > max) map.remove(map.keys.first())
        return number
    }
}

// 알림을 눌렀을 때 열 대화. 번호가 있으면 번호로, 없으면 이름으로 연다.
internal data class OpenRequest(val name: String?, val thread: String?) {
    companion object {
        // 설치별 토큰이 맞아야 받고, 번호는 숫자 검사도 통과해야 한다.
        fun accept(expected: String?, given: String?, name: String?, thread: String?): OpenRequest? {
            val n = OpenToken.accept(expected, given, name)
            val t = ThreadNumber.valid(OpenToken.accept(expected, given, thread))
            return if (n == null && t == null) null else OpenRequest(n, t)
        }
    }
}

// 대화 알림 하나(key는 알림 태그의 대화 키).
internal data class ConvRef(val key: String, val name: String?, val thread: String?)

internal object NoticeTarget {
    // 같은 이름의 다른 대화가 섞이지 않게 대화 ID, 번호, 이름 순으로 키를 정한다. 앞의 \u0001은 이름 키와 겹치지 않게 한다.
    fun key(linkId: String?, thread: String?, name: String): String = when {
        linkId != null -> "\u0001i:$linkId"
        thread != null -> "\u0001t:$thread"
        else -> name
    }

    fun openedByThread(refs: Collection<ConvRef>, thread: String): Set<String> =
        refs.filter { it.thread == thread }.map { it.key }.toSet()

    // 이름으로는 번호를 모르는 알림만 지운다. 번호가 있는 알림은 대화 주소가 열릴 때 지운다.
    fun openedByName(refs: Collection<ConvRef>, name: String): Set<String> =
        refs.filter { it.thread == null && it.name == name }.map { it.key }.toSet()
}
