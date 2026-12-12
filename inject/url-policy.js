(function (root) {
  'use strict';

  var RESERVED = [
    'direct', 'accounts', 'challenge', 'two_factor', 'explore', 'reels', 'reel', 'p',
    'stories', 'tv', 'web', 'api', 'graphql', 'emails', 'legal', 'about', 'developer',
    'privacy', 'terms', 'session', 'oauth', 'nametag', 'ar', 'directory', 'locations',
    'topics', 'igtv', 'static', 'settings', 'download', 'login', 'logout'
  ];
  var SINGLE = ['reel', 'reels', 'p', 'tv'];
  var MAIN_HOSTS = ['instagram.com', 'www.instagram.com', 'm.instagram.com'];

  function parse(url) {
    if (typeof url !== 'string' || !url.trim()) return null;
    var s = url.trim();
    var m = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(s);
    if (!m) {
      if (s.charAt(0) === '/' && s.charAt(1) !== '/') {
        return { scheme: 'https:', host: 'www.instagram.com', path: s.split(/[?#]/)[0], query: (/\?([^#]*)/.exec(s) || [])[1] || '' };
      }
      return null;
    }
    var scheme = m[1].toLowerCase() + ':';
    if (scheme !== 'http:' && scheme !== 'https:') return { scheme: scheme };
    var r = /^[a-zA-Z]+:\/\/([^\/?#]*)([^?#]*)(?:\?([^#]*))?/.exec(s);
    if (!r) return null;
    var host = r[1].replace(/^.*@/, '').replace(/:\d+$/, '').toLowerCase();
    if (!host) return null;
    return { scheme: scheme, host: host, path: r[2] || '/', query: r[3] || '' };
  }

  function prevIsDirect(prevUrl) {
    var p = parse(prevUrl);
    return !!(p && p.path && p.path.indexOf('/direct/') === 0);
  }

  function prevIsStories(prevUrl) {
    var p = parse(prevUrl);
    return !!(p && p.path && p.path.indexOf('/stories/') === 0);
  }

  function decide(url, prevUrl) {
    var u = parse(url);
    if (!u) return 'block';
    if (u.scheme === 'about:' || u.scheme === 'data:' || u.scheme === 'blob:') return 'allow';
    if (u.scheme !== 'http:' && u.scheme !== 'https:') return 'external';
    if (u.host === 'accountscenter.instagram.com') return 'allow';
    if (u.host === 'l.instagram.com') return 'external';
    if (MAIN_HOSTS.indexOf(u.host) < 0) return 'external';

    var segs = u.path.split('/').filter(function (x) { return x; });
    if (segs.length === 0) return 'block';
    var first = segs[0].toLowerCase();
    if (first === 'direct' || first === 'accounts' || first === 'challenge' || first.indexOf('two_factor') === 0) return 'allow';
    if (first === 'stories') {
      // /stories/<아이디>/(<번호>/) 는 우리 스토리 줄(DM 목록)에서 시작했거나 스토리를 보는 중일 때만 허용
      if (segs.length < 2 || segs.length > 3 || segs[1].toLowerCase() === 'highlights') return 'block';
      return prevIsDirect(prevUrl) || prevIsStories(prevUrl) ? 'allow' : 'block';
    }
    if (SINGLE.indexOf(first) >= 0) {
      return segs.length >= 2 && prevIsDirect(prevUrl) ? 'allow' : 'block';
    }
    if (RESERVED.indexOf(first) >= 0) return 'block';
    if (segs.length === 1) return 'allow';
    // /<user>/(p|reel|tv)/<id>/ 도 단일 항목(DM에서 연 경우만 허용)
    if (segs.length >= 3 && SINGLE.indexOf(segs[1].toLowerCase()) >= 0) {
      return prevIsDirect(prevUrl) ? 'allow' : 'block';
    }
    return 'block';
  }

  // l.instagram.com/?u=<실제 주소> 의 실제 목적지. 없으면 입력 그대로.
  function externalTarget(url) {
    var u = parse(url);
    if (u && u.host === 'l.instagram.com') {
      var parts = u.query.split('&');
      for (var i = 0; i < parts.length; i++) {
        if (parts[i].indexOf('u=') === 0) {
          try { return decodeURIComponent(parts[i].slice(2).replace(/\+/g, ' ')); } catch (e) { return url; }
        }
      }
    }
    return url;
  }

  // 인스타 호스트의 http:// 주소는 https:// 로 바꾼다(포트·사용자 정보는 버린다). 그 밖은 입력 그대로.
  function toHttps(url) {
    if (typeof url !== 'string') return url;
    var s = url.trim();
    var r = /^http:\/\/([^\/?#]*)([\s\S]*)$/i.exec(s);
    if (!r) return url;
    var host = r[1].replace(/^.*@/, '').replace(/:\d*$/, '').toLowerCase();
    if (MAIN_HOSTS.indexOf(host) < 0 && host !== 'accountscenter.instagram.com') return url;
    return 'https://' + host + r[2];
  }

  var api = { decide: decide, externalTarget: externalTarget, toHttps: toHttps, RESERVED_PATHS: RESERVED };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }

  if (root && typeof root === 'object') {
    root.__onlydm = root.__onlydm || {};
    if (!root.__onlydm._policy) {
      root.__onlydm._policy = true;
      root.__onlydm.decide = decide;
      root.__onlydm.externalTarget = externalTarget;
      root.__onlydm.toHttps = toHttps;
      root.__onlydm.RESERVED_PATHS = RESERVED;
    }
  }
})(typeof window !== 'undefined' ? window : undefined);
