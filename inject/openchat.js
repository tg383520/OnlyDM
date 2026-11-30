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

    function weight(el) {
      var w = 400;
      try { w = parseInt(win.getComputedStyle(el).fontWeight, 10); } catch (e) { w = 400; }
      if (isNaN(w)) w = /^bold/.test(String(el.style && el.style.fontWeight)) ? 700 : 400;
      return w;
    }

    // 미리보기 잎 span 글자가 본문과 정확히 같은 줄의 이름. 안 읽음(굵기 600 이상)을 먼저, 그다음 위쪽.
    function findRowByPreview(body) {
      var want = String(body == null ? '' : body).trim();
      if (!want || !onInbox()) return null;
      var rows = doc.querySelectorAll('[role=button]');
      var best = null;
      var bestBold = false;
      var firstUnread = null;
      var unreadCount = 0;
      for (var i = 0; i < rows.length; i++) {
        var titleSpan = rows[i].querySelector('span[title]');
        if (!titleSpan) continue;
        if (weight(titleSpan) >= 600) { unreadCount++; if (!firstUnread) firstUnread = rows[i]; }
        var spans = rows[i].querySelectorAll('span');
        var hit = false;
        for (var j = 0; j < spans.length; j++) {
          var sp = spans[j];
          if (sp === titleSpan || sp.children.length > 0) continue;
          if (String(sp.textContent || '').trim() === want) { hit = true; break; }
        }
        if (!hit) continue;
        var bold = weight(titleSpan) >= 600;
        if (!best || (bold && !bestBold)) { best = rows[i]; bestBold = bold; }
      }
      // 일치하는 줄이 없으면(여러 개 안 읽음이면 요약 문구) 안 읽은 줄이 정확히 1개일 때만 그 줄. 2개 이상이면 추측하지 않는다.
      if (best) return best;
      return unreadCount === 1 ? firstUnread : null;
    }

    function findChatByPreview(body) {
      var row = findRowByPreview(body);
      if (!row) return null;
      var t = row.querySelector('span[title]');
      return String(t.getAttribute('title') || '').trim() || null;
    }

    // 행을 찾을 때까지 최대 8초 기다렸다가 누른다. 없으면 조용히 포기한다.
    function waitAndClick(find) {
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
          var row = find();
          if (!row) return false;
          row.click();
          finish(true);
          return true;
        }
        if (attempt()) return;
        if (typeof win.MutationObserver === 'function' && doc.documentElement) {
          obs = new win.MutationObserver(function () { attempt(); });
          obs.observe(doc.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['title'], characterData: true });
        }
        timer = win.setTimeout(function () { finish(false); }, WAIT_MS);
      });
    }

    // 정확히 같은 이름의 대화 행을 눌러 연다.
    function openChatByName(name) {
      var want = String(name == null ? '' : name).trim();
      if (!want || !onInbox()) return Promise.resolve(false);
      return waitAndClick(function () { return findRow(want); });
    }

    function openChatByPreview(body) {
      var want = String(body == null ? '' : body).trim();
      if (!want || !onInbox()) return Promise.resolve(false);
      return waitAndClick(function () { return findRowByPreview(want); });
    }

    ns.openChatByName = openChatByName;
    ns.findChatByPreview = findChatByPreview;
    ns.openChatByPreview = openChatByPreview;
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
