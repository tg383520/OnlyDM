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
    story: 'ul:has(> li img):has(> li span):not(:has(span[title]))',
    storyAttr: 'data-onlydm-story-show',
    previewAttr: 'data-onlydm-share-preview'
  };

  // CSS 문자열용 이스케이프(비ASCII는 \XXXX 로 바꿔 인코딩에 영향받지 않게 한다).
  var BS = String.fromCharCode(92);
  function cssString(str) {
    var out = '';
    for (var i = 0; i < str.length; i++) {
      var c = str.charAt(i), n = str.charCodeAt(i);
      if (c === BS || c === '"') out += BS + c;
      else if (n < 32 || n > 126) out += BS + n.toString(16) + ' ';
      else out += c;
    }
    return '"' + out + '"';
  }

  // 원격 규칙(검증된 것만)을 내장 규칙 위에 덮은 사본.
  function withRemote(rr) {
    rr = rr || {};
    return {
      article: rr.shareArticle || RULES.article,
      reel: rr.shareReel || RULES.reel,
      post: rr.sharePost || RULES.post,
      text: {
        reel: { ko: rr.textReelKo || RULES.text.reel.ko, en: rr.textReelEn || RULES.text.reel.en },
        post: { ko: rr.textPostKo || RULES.text.post.ko, en: rr.textPostEn || RULES.text.post.en }
      },
      page: RULES.page,
      story: rr.storyTray || RULES.story,
      storyAttr: RULES.storyAttr,
      previewAttr: RULES.previewAttr
    };
  }

  function buildCss(R) {
    R = R || RULES;
    var base = 'html[data-onlydm-page=' + R.page + ']:not([' + R.previewAttr + '])';
    var koBase = 'html[lang^="ko" i][data-onlydm-page=' + R.page + ']:not([' + R.previewAttr + '])';
    var art = base + ' ' + R.article;
    var reel = ':has(' + R.reel + ')';
    var post = ':has(' + R.post + ')';
    var any = ':is(' + reel + ', ' + post + ')';
    var hide = art + any + ' > *{display:none !important;}\n';
    var look = art + any + '::before{display:block;padding:8px 12px;font-size:14px;opacity:.7;}\n';
    function txt(sel, str) { return sel + '::before{content:' + cssString(str) + ';}\n'; }
    // 뒤에 오는 릴스 규칙이 게시물 규칙보다 우선한다.
    return hide + look +
      txt(art + post, R.text.post.en) + txt(art + reel, R.text.reel.en) +
      txt(koBase + ' ' + R.article + post, R.text.post.ko) +
      txt(koBase + ' ' + R.article + reel, R.text.reel.ko);
  }

  // 받은편지함 위 스토리(메모) 줄 숨김. 설정에서 켜면 html에 storyAttr가 붙어 규칙이 빠진다.
  function buildStoryCss(R) {
    R = R || RULES;
    return 'html[data-onlydm-page=inbox]:not([' + R.storyAttr + ']) ' + R.story + '{display:none !important;}\n';
  }

  function isShareCard(article, R) {
    return !!(article.querySelector(R.reel) || article.querySelector(R.post));
  }

  // core.js의 공용 도우미(번들에서는 ns.util, 단독 실행 테스트에서는 require)
  function coreUtil(ns) {
    if (ns.util) return ns.util;
    return typeof module !== 'undefined' && module.exports ? require('./core.js').util : null;
  }

  function install(win) {
    var ns = win.__onlydm = win.__onlydm || {};
    if (win.top !== win) return ns;
    if (ns._sharecard) return ns;
    ns._sharecard = true;
    var doc = win.document;
    var R = withRemote(ns.remoteRules);
    var P = R.previewAttr;
    var HTML = doc.documentElement;
    var U = coreUtil(ns);

    var host = doc.head || HTML;
    function attachShareStyle() {
      if (host && !U.isSafe(doc) && !doc.getElementById('onlydm-share-style')) {
        var st = doc.createElement('style');
        st.id = 'onlydm-share-style';
        st.textContent = buildCss(R) + buildStoryCss(R);
        host.appendChild(st);
      }
    }
    attachShareStyle();
    ns.attachShareStyle = attachShareStyle;

    // 클릭 시점에 가장 가까운 카드가 규칙에 맞는지 바로 검사한다.
    function block(e) {
      if (!HTML || HTML.hasAttribute(P)) return;
      if (HTML.getAttribute('data-onlydm-page') !== R.page) return;
      var t = e.target;
      if (!t || typeof t.closest !== 'function') return;
      var art = t.closest(R.article);
      if (art && isShareCard(art, R)) { e.stopPropagation(); e.preventDefault(); }
    }
    ['click', 'auxclick', 'mousedown', 'mouseup', 'touchend', 'pointerup'].forEach(function (n) {
      doc.addEventListener(n, block, true);
    });

    function setPreview(on) {
      if (!HTML) return;
      if (on) HTML.setAttribute(P, '1'); else HTML.removeAttribute(P);
    }
    function noop() {}

    ns.scanShareCards = noop;
    ns.setSharePreview = setPreview;
    ns.refreshShareCards = noop;
    return ns;
  }

  var api = { install: install, RULES: RULES, buildCss: buildCss, buildStoryCss: buildStoryCss, withRemote: withRemote };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }

  if (root && typeof root === 'object') {
    install(root);
  }
})(typeof window !== 'undefined' ? window : undefined);
