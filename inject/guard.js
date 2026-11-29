(function (root) {
  'use strict';

  var HOME = '/direct/inbox/';
  var KEY = 'onlydm.lastAllowed';
  var MSG = 'DM만 사용할 수 있어요';

  // win: window 또는 jsdom window. opts.replace: 테스트용 되돌리기 함수.
  function install(win, opts) {
    opts = opts || {};
    var ns = win.__onlydm = win.__onlydm || {};
    if (ns._guard) return ns;
    ns._guard = true;

    var decideFn = opts.decide || ns.decide;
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

    function revert() {
      var cur = win.location.href;
      var last = getLast();
      var target = !last || last === cur ? HOME : last;
      showToast();
      if (opts.replace) opts.replace(target); else win.location.replace(target);
    }

    function verdict(url) {
      return decideFn ? decideFn(url, getLast()) : 'allow';
    }

    function checkCurrent() {
      var cur = win.location.href;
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
          if (abs && verdict(abs) === 'block') { revert(); return; }
          var r = orig.apply(this, arguments);
          if (abs && verdict(abs) === 'allow') setLast(abs);
          return r;
        }
        return orig.apply(this, arguments);
      };
    }

    wrap('pushState');
    wrap('replaceState');
    win.addEventListener('popstate', checkCurrent);
    ns.revert = revert;
    ns.checkCurrent = checkCurrent;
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
