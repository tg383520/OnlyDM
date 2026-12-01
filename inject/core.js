(function (root) {
  'use strict';

  // 제목 "(N) Instagram • 메시지" 에서 N을 읽는다. 없으면 0.
  function readUnreadFromTitle(title) {
    var m = /^\((\d+)\)\s/.exec(String(title == null ? '' : title));
    return m ? parseInt(m[1], 10) : 0;
  }

  // 안전 모드: 숨김(hide·sharecard)만 끈다. url-policy·guard의 이동 차단은 그대로 둔다.
  var INBOX_TIMEOUT_MS = 10000;
  var INBOX_POLL_MS = 500;
  var INBOX_ROW = '[role=button] span[title]';

  function installSafeMode(win, ns) {
    var doc = win.document;
    function apply() {
      var de = doc.documentElement;
      if (!de) return false;
      de.setAttribute('data-onlydm-safe', '1');
      ['onlydm-hide', 'onlydm-share-style'].forEach(function (id) {
        var st = doc.getElementById(id);
        if (st && st.parentNode) st.parentNode.removeChild(st);
      });
      var hidden = doc.querySelectorAll('[data-onlydm-hidden]');
      for (var i = 0; i < hidden.length; i++) hidden[i].removeAttribute('data-onlydm-hidden');
      if (!doc.getElementById('onlydm-safe-badge') && doc.body) {
        var b = doc.createElement('div');
        b.id = 'onlydm-safe-badge';
        b.textContent = '안전 모드';
        b.style.cssText = 'position:fixed;top:4px;right:4px;z-index:2147483647;padding:2px 8px;' +
          'font-size:11px;border-radius:8px;background:#444;color:#fff;opacity:.8;pointer-events:none;';
        doc.body.appendChild(b);
      }
      return true;
    }
    function enter() {
      ns.safeMode = true;
      if (!apply()) win.setTimeout(apply, 100);
      else if (!doc.body) doc.addEventListener('DOMContentLoaded', apply, { once: true });
    }
    ns.enterSafeMode = enter;

    // inbox에 들어서면(처음 로딩이든 SPA 이동이든) 목록 탐색 타이머를 새로 시작한다.
    var timer = null;
    function stopWatch() { if (timer) { win.clearInterval(timer); timer = null; } }
    function watchInbox() {
      stopWatch();
      var p = String(win.location && win.location.pathname || '');
      if (ns.safeMode || !(p === '/direct' || p.indexOf('/direct/inbox') === 0)) return;
      var waited = 0;
      timer = win.setInterval(function () {
        waited += INBOX_POLL_MS;
        if (ns.safeMode || doc.querySelector(INBOX_ROW)) return stopWatch();
        if (waited >= INBOX_TIMEOUT_MS) { stopWatch(); enter(); }
      }, INBOX_POLL_MS);
    }
    ['pushState', 'replaceState'].forEach(function (name) {
      var orig = win.history && win.history[name];
      if (typeof orig !== 'function') return;
      win.history[name] = function () {
        var r = orig.apply(this, arguments);
        watchInbox();
        return r;
      };
    });
    win.addEventListener('popstate', watchInbox);
    var nav = win.navigation;
    if (nav && typeof nav.addEventListener === 'function') nav.addEventListener('navigatesuccess', watchInbox);
    watchInbox();
  }

  var api = { readUnreadFromTitle: readUnreadFromTitle, initCount: 0, INBOX_TIMEOUT_MS: INBOX_TIMEOUT_MS };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }

  if (root && typeof root === 'object') {
    var ns = root.__onlydm = root.__onlydm || {};
    if (ns._core) return; // 중복 주입 방지 (스크립트별 플래그)
    ns._core = true;
    ns.readUnreadFromTitle = readUnreadFromTitle;
    ns.initCount = (ns.initCount || 0) + 1;
    installSafeMode(root, ns);
  }
})(typeof window !== 'undefined' ? window : undefined);
