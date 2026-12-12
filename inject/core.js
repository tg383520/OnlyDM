(function (root) {
  'use strict';

  // 제목 "(N) Instagram • 메시지" 에서 N을 읽는다. 없으면 0.
  function readUnreadFromTitle(title) {
    var m = /^\((\d+)\)\s/.exec(String(title == null ? '' : title));
    return m ? parseInt(m[1], 10) : 0;
  }

  // 여러 모듈이 함께 쓰는 도우미. 번들에서는 ns.util로, 단독 테스트에서는 require('./core.js').util로 받는다.
  // 주소가 바뀐 뒤(pushState·replaceState·popstate·navigatesuccess) fn을 부른다. 부를 때마다 따로 감싼다(감싸는 순서 유지).
  function onNav(win, fn) {
    ['pushState', 'replaceState'].forEach(function (name) {
      var orig = win.history && win.history[name];
      if (typeof orig !== 'function') return;
      win.history[name] = function () {
        var r = orig.apply(this, arguments);
        fn();
        return r;
      };
    });
    win.addEventListener('popstate', fn);
    var nav = win.navigation;
    if (nav && typeof nav.addEventListener === 'function') nav.addEventListener('navigatesuccess', fn);
  }
  function isSafe(doc) {
    return !!(doc.documentElement && doc.documentElement.hasAttribute('data-onlydm-safe'));
  }
  // 문구 목록 -> 'svg[aria-label="A"],svg[aria-label="B"]'
  function svgLabelSel(labels) {
    return labels.map(function (l) { return 'svg[aria-label="' + l + '"]'; }).join(',');
  }
  // id가 없으면 <style id=...>를 head(없으면 html)에 붙인다. 붙일 곳이 없으면 false.
  function addStyle(doc, id, css) {
    if (doc.getElementById(id)) return true;
    var host = doc.head || doc.documentElement;
    if (!host) return false;
    var st = doc.createElement('style');
    st.id = id;
    st.textContent = css;
    host.appendChild(st);
    return true;
  }
  // 이미 예약돼 있으면 건너뛰고, 없으면 ms 뒤 fn을 한 번 부른다(마지막 호출이 아니라 첫 호출 기준). 부르기 직전에 예약을 비운다.
  function debounce(win, fn, ms) {
    var timer = null;
    return function () {
      if (timer) return;
      timer = win.setTimeout(function () { timer = null; fn(); }, ms);
    };
  }
  // MutationObserver가 있고 target이 있을 때만 observe를 걸고 관찰자를 돌려준다. 아니면 null. opts를 안 주면 childList+subtree.
  function observeDom(win, target, cb, opts) {
    if (typeof win.MutationObserver !== 'function' || !target) return null;
    var obs = new win.MutationObserver(cb);
    obs.observe(target, opts || { childList: true, subtree: true });
    return obs;
  }
  var util = { onNav: onNav, isSafe: isSafe, svgLabelSel: svgLabelSel, addStyle: addStyle, debounce: debounce, observeDom: observeDom };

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
      return true;
    }
    var watchdogSafe = false;
    function enter(reason) {
      ns.safeMode = true;
      watchdogSafe = reason === 'watchdog';
      if (!apply()) win.setTimeout(apply, 100);
      else if (!doc.body) doc.addEventListener('DOMContentLoaded', apply, { once: true });
      if (watchdogSafe) pollExit();
    }
    ns.enterSafeMode = function () { enter(); };

    function exitSafe() {
      watchdogSafe = false;
      ns.safeMode = false;
      var de = doc.documentElement;
      if (de) de.removeAttribute('data-onlydm-safe');
      if (typeof ns.attachShareStyle === 'function') ns.attachShareStyle();
    }

    // clear*가 사이트에 의해 바뀌어도 멈추도록 세대 번호로 끊는 setTimeout 사슬을 쓴다.
    var gen = 0;
    var inboxSeen = false;
    function pollExit() {
      var my = ++gen;
      (function tick() {
        if (my !== gen || !watchdogSafe) return;
        if (doc.querySelector(INBOX_ROW)) { inboxSeen = true; return exitSafe(); }
        win.setTimeout(tick, INBOX_POLL_MS);
      })();
    }
    function watchInbox() {
      var my = ++gen;
      if (watchdogSafe) return pollExit();
      var p = String(win.location && win.location.pathname || '');
      if (ns.safeMode || inboxSeen || !(p === '/direct' || p.indexOf('/direct/inbox') === 0)) return;
      var waited = 0;
      (function tick() {
        if (my !== gen) return;
        if (ns.safeMode) return;
        if (inboxSeen || doc.querySelector(INBOX_ROW)) { inboxSeen = true; return; }
        waited += INBOX_POLL_MS;
        if (waited >= INBOX_TIMEOUT_MS) return enter('watchdog');
        win.setTimeout(tick, INBOX_POLL_MS);
      })();
    }
    onNav(win, watchInbox);
    watchInbox();
  }

  var api = { readUnreadFromTitle: readUnreadFromTitle, initCount: 0, INBOX_TIMEOUT_MS: INBOX_TIMEOUT_MS, util: util };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }

  if (root && typeof root === 'object') {
    var ns = root.__onlydm = root.__onlydm || {};
    if (!ns.util) ns.util = util; // 안전 모드 설치보다 먼저 둔다(뒤에서 던져도 다른 모듈이 쓸 수 있게)
    if (ns._core) return; // 중복 주입 방지 (스크립트별 플래그)
    ns._core = true;
    ns.readUnreadFromTitle = readUnreadFromTitle;
    ns.initCount = (ns.initCount || 0) + 1;
    installSafeMode(root, ns);
  }
})(typeof window !== 'undefined' ? window : undefined);
