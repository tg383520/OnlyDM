(function (root) {
  'use strict';

  var WAIT_MS = 8000;

  function install(win) {
    var ns = win.__onlydm = win.__onlydm || {};
    if (win.top !== win) return ns;
    if (ns._openchat) return ns;
    ns._openchat = true;
    var doc = win.document;

    function onInbox() {
      var el = doc.documentElement;
      return !!el && el.getAttribute('data-onlydm-page') === 'inbox';
    }

    function findRow(name) {
      var spans = doc.querySelectorAll('[role=button] span[title]');
      for (var i = 0; i < spans.length; i++) {
        var t = String(spans[i].getAttribute('title') || '').trim();
        if (t !== name) continue;
        var row = spans[i].closest('[role=button]');
        if (row) return row;
      }
      return null;
    }

    // 정확히 같은 이름의 대화 행을 눌러 연다. 목록이 늦게 뜨면 최대 8초 기다리고, 없으면 조용히 포기한다.
    function openChatByName(name) {
      var want = String(name == null ? '' : name).trim();
      if (!want || !onInbox()) return Promise.resolve(false);
      return new Promise(function (resolve) {
        var done = false;
        var obs = null;
        var timer = null;
        function finish(ok) {
          if (done) return;
          done = true;
          if (obs) obs.disconnect();
          if (timer) win.clearTimeout(timer);
          resolve(ok);
        }
        function attempt() {
          var row = findRow(want);
          if (!row) return false;
          row.click();
          finish(true);
          return true;
        }
        if (attempt()) return;
        if (typeof win.MutationObserver === 'function' && doc.documentElement) {
          obs = new win.MutationObserver(function () { attempt(); });
          obs.observe(doc.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['title'] });
        }
        timer = win.setTimeout(function () { finish(false); }, WAIT_MS);
      });
    }

    ns.openChatByName = openChatByName;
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
