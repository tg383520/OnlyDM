(function (root) {
  'use strict';

  const HOME = '/direct/inbox/';
  const KEY = 'onlydm.lastAllowed';
  const PENDING = 'onlydm.pendingToast';
  const MSG = 'DM만 사용할 수 있어요';
  const AUTH_RE = /^\/(accounts|challenge|two_factor)/;
  const EMBED_KINDS = ['p', 'reel', 'reels', 'tv'];

  // win: window 또는 jsdom window. opts.replace: 테스트용 되돌리기 함수.
  function install(win, opts) {
    opts = opts || {};
    var ns = win.__onlydm = win.__onlydm || {};
    // 임베드 뷰어 iframe 안에서는 검사하지 않는다(되돌리기 방지)
    if (win.top !== win) return ns;
    if (ns._guard) return ns;
    ns._guard = true;

    var decideFn = opts.decide || ns.decide;
    // JS가 직접 이동할 때 인스타 http:// 주소는 https:// 로 바꾼다.
    function secure(u) {
      var f = opts.toHttps || ns.toHttps;
      return typeof f === 'function' ? f(u) : u;
    }
    var memAllowed = '';
    var toastShown = false;

    function getLast() {
      try { return win.sessionStorage.getItem(KEY) || memAllowed; } catch (e) { return memAllowed; }
    }
    function setLast(u) {
      memAllowed = u;
      try { win.sessionStorage.setItem(KEY, u); } catch (e) { /* 무시 */ }
    }

    function showToast() {
      if (toastShown) return;
      toastShown = true;
      function attach() {
        var doc = win.document;
        var host = doc.body || doc.documentElement;
        var el = doc.createElement('div');
        el.setAttribute('data-onlydm-toast', '1');
        el.textContent = MSG;
        el.style.cssText = 'position:fixed;left:50%;bottom:72px;transform:translateX(-50%);' +
          'background:rgba(0,0,0,.85);color:#fff;padding:10px 16px;border-radius:18px;' +
          'font-size:14px;z-index:2147483647;pointer-events:none;';
        host.appendChild(el);
        win.setTimeout(function () {
          if (el.parentNode) el.parentNode.removeChild(el);
          toastShown = false;
        }, 1500);
      }
      if (win.document.readyState === 'loading') {
        win.document.addEventListener('DOMContentLoaded', attach, { once: true });
      } else {
        attach();
      }
    }

    function goHome() {
      if (opts.replace) opts.replace(HOME); else win.location.replace(HOME);
    }

    function replaceTo(target) {
      try { win.sessionStorage.setItem(PENDING, '1'); } catch (e) { /* 무시 */ }
      target = secure(target);
      if (opts.replace) opts.replace(target); else win.location.replace(target);
    }

    function revert() {
      var cur = win.location.href;
      var last = getLast();
      var target = !last || last === cur ? HOME : last;
      // 로그인·계정 전환 뒤 홈("/")이나 막힌 곳에 내리면 로그인 화면으로 되돌리지 않고 DM 목록으로 보낸다.
      let afterAuth = false;
      try {
        const lp = new win.URL(last, cur).pathname;
        afterAuth = AUTH_RE.test(lp);
      } catch (e) { /* 무시 */ }
      // 스토리를 보다가 막힌 주소(추천·광고·프로필·피드)로 가면 DM 목록으로 돌아간다.
      let fromStories = false;
      try { fromStories = /^\/stories\//.test(new win.URL(last, cur).pathname); } catch (e) { /* 무시 */ }
      if (fromStories && typeof ns.storyLeave === 'function' && ns.storyLeave()) return;
      if (afterAuth || fromStories || win.location.pathname === '/') {
        goHome();
        return;
      }
      showToast();
      var canBack = last && last !== cur && win.history.length > 1 &&
        decideFn && decideFn(last, '') !== 'block';
      if (canBack) {
        win.history.back();
        // 새로고침 없는 되돌리기가 안 먹으면 마지막 수단
        win.setTimeout(function () {
          if (win.location.href === cur) replaceTo(target);
        }, 600);
        return;
      }
      replaceTo(target);
    }

    // 단일 항목 링크 -> /<kind>/<id>/embed/captioned/ (아니면 null)
    function embedTarget(href) {
      let u;
      try { u = new win.URL(href, win.location.href); } catch (e) { return null; }
      const segs = u.pathname.split('/').filter(Boolean);
      const i = EMBED_KINDS.includes((segs[0] || '').toLowerCase()) ? 0 : 1;
      const k = (segs[i] || '').toLowerCase();
      if (!EMBED_KINDS.includes(k) || !segs[i + 1] || segs.length !== i + 2) return null;
      return u.origin + '/' + (k === 'reels' ? 'reel' : k) + '/' + segs[i + 1] + '/embed/captioned/';
    }

    function onClick(e) {
      var t = e.target;
      if (t && t.nodeType === 3) t = t.parentElement;
      var a = t && t.closest ? t.closest('a[href]') : null;
      if (!a || !decideFn) return;
      var v = decideFn(a.href, win.location.href);
      if (v === 'block') {
        e.preventDefault();
        e.stopPropagation();
        showToast();
        return;
      }
      if (v === 'allow' && win.location.pathname.indexOf('/direct/') === 0) {
        var emb = embedTarget(a.href);
        if (emb) {
          e.preventDefault();
          e.stopPropagation();
          if (typeof ns.openViewer === 'function') {
            ns.openViewer(new win.URL(emb).pathname);
          } else {
            emb = secure(emb);
            allowDest(emb);
            if (opts.assign) opts.assign(emb); else win.location.assign(emb);
          }
        }
      }
    }

    function normUrl(u) {
      try { var x = new win.URL(String(u), win.location.href); x.hash = ''; return x.href; } catch (e) { return String(u); }
    }

    // 이미 허용해 저장한 주소(lastAllowed)와 같으면 allow. 규칙은 이 한 곳에만 둔다.
    function verdict(url) {
      if (!decideFn) return 'allow';
      var last = getLast();
      if (last && normUrl(url) === normUrl(last)) return 'allow';
      return decideFn(url, last);
    }

    // 허용 판정이 난 목적지만 lastAllowed로 저장
    function allowDest(dest) {
      if (decideFn && decideFn(dest, win.location.href) === 'allow') setLast(dest);
    }

    // 로그인·보안 확인·계정 전환 직후 DM 밖(허용된 프로필 등)에 내리면 DM 목록으로 보낸다.
    function landsOffInbox(dest) {
      try {
        const d = new win.URL(String(dest), win.location.href);
        const l = new win.URL(getLast() || '', win.location.href);
        if (d.hostname !== win.location.hostname || !AUTH_RE.test(l.pathname)) return false;
        return !AUTH_RE.test(d.pathname) && d.pathname.indexOf('/direct/') !== 0;
      } catch (e) { return false; }
    }

    function checkCurrent() {
      var cur = win.location.href;
      if (landsOffInbox(cur) && win.location.pathname !== '/direct') {
        goHome();
        return false;
      }
      var v = verdict(cur);
      if (v === 'block') { revert(); return false; }
      if (v === 'allow') setLast(cur);
      return true;
    }

    function wrap(name) {
      var orig = win.history[name];
      if (typeof orig !== 'function') return;
      win.history[name] = function (state, title, url) {
        if (url != null && url !== '') {
          var abs;
          try { abs = new win.URL(String(url), win.location.href).href; } catch (e) { abs = null; }
          // 스토리 화면에서 스토리 밖(피드·프로필)으로 가려 하면 다음 사람 넘기기 담당이 처리한다.
          if (abs && /^\/stories\//.test(win.location.pathname) && typeof ns.storyLeave === 'function') {
            var ap = null;
            try { ap = new win.URL(abs); } catch (e) { /* 무시 */ }
            if (ap && ap.origin === win.location.origin && !/^\/stories\//.test(ap.pathname) &&
                ap.pathname.indexOf('/direct/') !== 0 && ns.storyLeave()) return;
          }
          if (abs && verdict(abs) === 'block') { revert(); return; }
          if (abs && landsOffInbox(abs)) { goHome(); return; }
          var r = orig.apply(this, arguments);
          if (abs && verdict(abs) === 'allow') setLast(abs);
          return r;
        }
        return orig.apply(this, arguments);
      };
    }

    try {
      if (win.sessionStorage.getItem(PENDING)) {
        win.sessionStorage.removeItem(PENDING);
        showToast();
      }
    } catch (e) { /* 무시 */ }

    win.document.addEventListener('click', onClick, true);
    var nav = win.navigation;
    if (nav && typeof nav.addEventListener === 'function') {
      nav.addEventListener('navigate', function (e) {
        var dest = e.destination && e.destination.url;
        if (!dest || !e.cancelable || !decideFn) return;
        var dv = decideFn(dest, win.location.href);
        if (dv === 'block') {
          e.preventDefault();
          showToast();
        } else if (dv === 'allow') {
          setLast(dest);
        }
      });
    }

    wrap('pushState');
    wrap('replaceState');
    win.addEventListener('popstate', checkCurrent);
    ns.revert = revert;
    ns.checkCurrent = checkCurrent;
    ns.check = function (url) { return verdict(url); };
    checkCurrent();
    return ns;
  }

  var api = { install: install };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }

  if (root && typeof root === 'object') {
    install(root);
  }
})(typeof window !== 'undefined' ? window : undefined);
