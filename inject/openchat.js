(function (root) {
  'use strict';

  const WAIT_MS = 8000;

  function install(win) {
    const ns = win.__onlydm = win.__onlydm || {};
    if (win.top !== win) return ns;
    if (ns._openchat) return ns;
    ns._openchat = true;
    const doc = win.document;

    function onInbox() {
      const el = doc.documentElement;
      return !!el && el.getAttribute('data-onlydm-page') === 'inbox';
    }

    function findRow(name) {
      const spans = doc.querySelectorAll('[role=button] span[title]');
      for (let i = 0; i < spans.length; i++) {
        const t = String(spans[i].getAttribute('title') || '').trim();
        if (t !== name) continue;
        const row = spans[i].closest('[role=button]');
        if (row) return row;
      }
      return null;
    }

    // 행을 찾을 때까지 최대 8초 기다렸다가 누른다. 없으면 조용히 포기한다.
    function waitAndClick(find) {
      return new Promise(function (resolve) {
        let done = false;
        let obs = null;
        let timer = null;
        function finish(ok) {
          if (done) return;
          done = true;
          if (obs) obs.disconnect();
          if (timer) win.clearTimeout(timer);
          resolve(ok);
        }
        function attempt() {
          const row = find();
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
      const want = String(name == null ? '' : name).trim();
      if (!want || !onInbox()) return Promise.resolve(false);
      return waitAndClick(function () { return findRow(want); });
    }

    // 읽는 중인 대화를 앱에 알린다. 목록 줄을 누르면 이름, 목록으로 돌아오면 null.
    function sendViewing(chat) {
      const b = win.onlydmNative;
      if (!b || typeof b.postMessage !== 'function') return;
      try { b.postMessage(JSON.stringify({ cmd: 'viewing', chat: chat })); } catch (e) {}
    }

    doc.addEventListener('click', function (ev) {
      try {
        if (!onInbox()) return;
        const t = ev.target;
        const row = t && t.closest ? t.closest('[role=button]') : null;
        if (!row) return;
        const sp = row.querySelector('span[title]');
        const name = sp ? String(sp.getAttribute('title') || '').trim() : '';
        if (name) sendViewing(name);
      } catch (e) {}
    }, true);

    if (typeof win.MutationObserver === 'function' && doc.documentElement) {
      let wasInbox = onInbox();
      new win.MutationObserver(function () {
        const now = onInbox();
        if (now && !wasInbox) sendViewing(null);
        wasInbox = now;
      }).observe(doc.documentElement, { attributes: true, attributeFilter: ['data-onlydm-page'] });
    }

    ns.openChatByName = openChatByName;
    return ns;
  }

  const api = { install: install };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }

  if (root && typeof root === 'object') {
    install(root);
  }
})(typeof window !== 'undefined' ? window : undefined);
