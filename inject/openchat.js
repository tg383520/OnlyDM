(function (root) {
  'use strict';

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
