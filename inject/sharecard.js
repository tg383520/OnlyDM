(function (root) {
  'use strict';

  // 찾는 규칙(선택자·문구)은 모두 여기에 모은다.
  var RULES = {
    article: '[role=article]',
    reel: 'svg[role=img][aria-label="클립"], svg[role=img][aria-label="Clip"]',
    post: 'a[href^="/p/"]',
    text: {
      reel: { ko: '릴스를 보냈습니다.', en: 'Sent a reel.' },
      post: { ko: '게시물을 보냈습니다.', en: 'Sent a post.' }
    },
    page: 'thread',
    markAttr: 'data-onlydm-share',
    textAttr: 'data-onlydm-share-text',
    previewAttr: 'data-onlydm-share-preview'
  };

  function isKo(doc) {
    var lang = String((doc.documentElement && doc.documentElement.getAttribute('lang')) || '').toLowerCase();
    return lang.indexOf('ko') === 0;
  }

  function kindOf(article) {
    if (article.querySelector(RULES.reel)) return 'reel';
    if (article.querySelector(RULES.post)) return 'post';
    return null;
  }

  function install(win) {
    var ns = win.__onlydm = win.__onlydm || {};
    if (win.top !== win) return ns;
    if (ns._sharecard) return ns;
    ns._sharecard = true;
    var doc = win.document;
    var M = RULES.markAttr, T = RULES.textAttr, P = RULES.previewAttr;
    var HTML = doc.documentElement;

    var CSS = '[' + M + ']>*:not([' + T + ']){display:none !important;pointer-events:none !important;}\n' +
      '[' + T + ']{display:block;padding:8px 12px;font-size:14px;opacity:.7;}\n' +
      'html[' + P + '] [' + M + ']>*:not([' + T + ']){display:revert !important;pointer-events:auto !important;}\n' +
      'html[' + P + '] [' + T + ']{display:none !important;}';

    function ensureStyle() {
      if (doc.getElementById('onlydm-share-style')) return;
      var host = doc.head || doc.documentElement;
      if (!host) return;
      var st = doc.createElement('style');
      st.id = 'onlydm-share-style';
      st.textContent = CSS;
      host.appendChild(st);
    }

    function previewOn() { return !!HTML && HTML.hasAttribute(P); }

    // 미리보기가 꺼져 있으면 바뀐 카드 안의 클릭은 원래 카드 핸들러에 닿지 않게 문서 캡처 단계에서 막는다.
    function block(e) {
      if (previewOn()) return;
      var t = e.target;
      if (!t || typeof t.closest !== 'function') return;
      if (t.closest('[' + M + ']')) { e.stopPropagation(); e.preventDefault(); }
    }
    ['click', 'auxclick', 'mousedown', 'mouseup', 'touchend', 'pointerup'].forEach(function (n) {
      doc.addEventListener(n, block, true);
    });

    function scan() {
      if (!doc.body || !HTML) return;
      if (HTML.getAttribute('data-onlydm-page') !== RULES.page) return;
      var arts = doc.querySelectorAll(RULES.article);
      for (var i = 0; i < arts.length; i++) {
        var a = arts[i];
        if (a.hasAttribute(M)) continue;
        if (a.parentNode && a.parentNode.closest && a.parentNode.closest('[' + M + ']')) continue;
        var kind = kindOf(a);
        if (!kind) continue;
        ensureStyle();
        var label = doc.createElement('div');
        label.setAttribute(T, '1');
        label.textContent = RULES.text[kind][isKo(doc) ? 'ko' : 'en'];
        a.setAttribute(M, kind);
        a.insertBefore(label, a.firstChild);
      }
    }

    // T19가 미리보기 상태를 바꿀 때 쓴다.
    function setPreview(on) {
      if (!HTML) return;
      if (on) HTML.setAttribute(P, '1'); else HTML.removeAttribute(P);
    }

    var timer = null;
    function schedule() {
      if (timer) return;
      timer = win.setTimeout(function () { timer = null; scan(); }, 200);
    }

    if (typeof win.MutationObserver === 'function' && HTML) {
      new win.MutationObserver(schedule).observe(HTML, { childList: true, subtree: true });
    }
    schedule();

    ns.scanShareCards = scan;
    ns.setSharePreview = setPreview;
    ns.refreshShareCards = scan;
    return ns;
  }

  var api = { install: install, RULES: RULES };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }

  if (root && typeof root === 'object') {
    install(root);
  }
})(typeof window !== 'undefined' ? window : undefined);
