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

    function weight(el) {
      let w = 400;
      try { w = parseInt(win.getComputedStyle(el).fontWeight, 10); } catch (e) { w = 400; }
      if (isNaN(w)) w = /^bold/.test(String(el.style && el.style.fontWeight)) ? 700 : 400;
      return w;
    }

    // 미리보기 잎 span 글자가 본문과 정확히 같은 줄의 이름. 안 읽음(굵기 600 이상)을 먼저, 그다음 위쪽.
    function findRowByPreview(body) {
      const want = String(body == null ? '' : body).trim();
      if (!want || !onInbox()) return null;
      const rows = doc.querySelectorAll('[role=button]');
      const candidates = [];
      let best = null;
      let bestBold = false;
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const titleSpan = row.querySelector('span[title]');
        if (!titleSpan) continue;
        candidates.push({ row, titleSpan });
        const spans = row.querySelectorAll('span');
        let hit = false;
        for (let j = 0; j < spans.length; j++) {
          const sp = spans[j];
          if (sp === titleSpan || sp.children.length > 0) continue;
          if (String(sp.textContent || '').trim() === want) { hit = true; break; }
        }
        if (!hit) continue;
        // getComputedStyle은 비싸므로 미리보기가 맞은 행에만, 아직 굵은 일치를 못 찾았을 때만 계산한다.
        const bold = weight(titleSpan) >= 600;
        if (!best || (bold && !bestBold)) {
          best = row;
          bestBold = bold;
          if (bestBold) return best;
        }
      }
      if (best) return best;
      // 일치하는 줄이 없으면(여러 개 안 읽음이면 요약 문구) 안 읽은 줄이 정확히 1개일 때만 그 줄. 2개 이상이면 추측하지 않는다.
      let firstUnread = null;
      let unreadCount = 0;
      for (let i = 0; i < candidates.length; i++) {
        if (weight(candidates[i].titleSpan) >= 600) {
          unreadCount++;
          if (unreadCount > 1) return null;
          firstUnread = candidates[i].row;
        }
      }
      return firstUnread;
    }

    function findChatByPreview(body) {
      const row = findRowByPreview(body);
      if (!row) return null;
      const t = row.querySelector('span[title]');
      return String(t.getAttribute('title') || '').trim() || null;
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

    function openChatByPreview(body) {
      const want = String(body == null ? '' : body).trim();
      if (!want || !onInbox()) return Promise.resolve(false);
      return waitAndClick(function () { return findRowByPreview(want); });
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
    ns.findChatByPreview = findChatByPreview;
    ns.openChatByPreview = openChatByPreview;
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
