(function (root) {
  'use strict';

  var CLOSE_LABELS = ['닫기', 'Close'];
  var BACK_LABELS = ['돌아가기', 'Back'];
  var FALLBACK_RESERVED = ['direct', 'accounts', 'explore', 'reels', 'reel', 'p', 'stories', 'tv'];

  // 원격 규칙(검증된 것만)이 있으면 문구 목록을 바꾼다.
  var closeLabels = CLOSE_LABELS;
  var backLabels = BACK_LABELS;

  // core.js의 공용 도우미(번들에서는 ns.util, 단독 실행 테스트에서는 require)
  function coreUtil(ns) {
    if (ns.util) return ns.util;
    return typeof module !== 'undefined' && module.exports ? require('./core.js').util : null;
  }

  // 화면 종류: inbox | thread | profile | embed | other
  function pageKind(pathname, reserved) {
    var p = String(pathname || '/');
    reserved = reserved || FALLBACK_RESERVED;
    if (/\/embed(\/|$)/.test(p)) return 'embed';
    if (p === '/direct' || p === '/direct/' || p.indexOf('/direct/inbox') === 0) return 'inbox';
    if (p.indexOf('/direct/t/') === 0) return 'thread';
    var segs = p.split('/').filter(function (x) { return x; });
    if (segs.length === 1 && reserved.indexOf(segs[0].toLowerCase()) < 0) return 'profile';
    return 'other';
  }

  function buildCss() {
    var back = [];
    backLabels.forEach(function (l) {
      back.push('html[data-onlydm-page=inbox] [role=button]:has(> div > svg[aria-label="' + l + '"])');
      back.push('html[data-onlydm-page=inbox] [role=button]:has(svg[aria-label="' + l + '"])');
    });
    var keep = '{visibility:hidden !important;pointer-events:none !important}\n';
    // 검색 모드: 입력창 옆 돌아가기 버튼은 접어서 입력창이 가로를 채우게 한다.
    var row = backLabels.map(function (l) {
      return 'html[data-onlydm-page=inbox] [role=button]:has(svg[aria-label="' + l + '"]):has(~ input)';
    });
    var rowInput = backLabels.map(function (l) {
      return 'html[data-onlydm-page=inbox] [role=button]:has(svg[aria-label="' + l + '"]) ~ input';
    });
    return back.join(',\n') + keep +
      row.join(',\n') + '{display:none !important}\n' +
      rowInput.join(',\n') + '{flex:1 1 auto !important;min-width:0 !important;width:100% !important}\n' +
      'a[href="/"],a[href="/explore/"],a[href^="/explore/"],a[href="/reels/"]' + keep +
      'html[data-onlydm-page=profile] main a[href*="/p/"],html[data-onlydm-page=profile] main a[href*="/reel/"]{display:none !important}\n' +
      'div[data-onlydm-locked] a[role=link][href^="/reels/audio/"]{visibility:hidden !important;pointer-events:none !important}\n' +
      'div[data-onlydm-locked] div:has(video){min-width:100% !important}\n' +
      '[data-onlydm-hidden]{display:none !important}\n';
  }

  function install(win) {
    var ns = win.__onlydm = win.__onlydm || {};
    if (win.top !== win) return ns;
    if (ns._hide) return ns;
    ns._hide = true;
    var doc = win.document;
    var reserved = ns.RESERVED_PATHS;
    var rr = ns.remoteRules || {};
    closeLabels = rr.closeLabels || CLOSE_LABELS;
    backLabels = rr.backLabels || BACK_LABELS;
    var U = coreUtil(ns);
    var closeSel = U.svgLabelSel(closeLabels);
    var backSel = U.svgLabelSel(backLabels);

    function updatePage() {
      var k = pageKind(win.location.pathname, reserved);
      var de = doc.documentElement;
      if (de && de.getAttribute('data-onlydm-page') !== k) de.setAttribute('data-onlydm-page', k);
      return k;
    }

    function isSafe() { return U.isSafe(doc); }

    const hideCss = buildCss();
    function attachStyle() {
      if (isSafe()) return true;
      return U.addStyle(doc, 'onlydm-hide', hideCss);
    }

    function isFixed(el) {
      try { return win.getComputedStyle(el).position === 'fixed'; } catch (e) { return false; }
    }
    function fixedAncestor(el) {
      for (var n = el; n && n.nodeType === 1; n = n.parentElement) {
        if (isFixed(n)) return n;
      }
      return null;
    }

    // 화면 아래쪽 fixed 상자 안의 닫기 svg -> 그 fixed 상자 (앱 사용 배너)
    function findBanner(svg) {
      var r = svg.getBoundingClientRect();
      if (!(r.top > win.innerHeight - 200)) return null;
      return fixedAncestor(svg);
    }

    var lockedBoxes = [];
    function lockBox(box) {
      if (box.getAttribute('data-onlydm-locked')) return;
      box.setAttribute('data-onlydm-locked', '1');
      if (box.style.overflowY !== 'hidden') box.style.overflowY = 'hidden';
      if (box.style.touchAction !== 'none') box.style.touchAction = 'none';
      var top = box.scrollTop;
      box.addEventListener('scroll', function () {
        if (box.scrollTop !== top) box.scrollTop = top;
      });
      lockedBoxes.push(box);
    }
    function isReelBox(div) {
      var cs;
      try { cs = win.getComputedStyle(div); } catch (e) { return false; }
      return String(cs.scrollSnapType || '').indexOf('y') === 0 && !!div.querySelector('video');
    }
    function pauseExtras(box) {
      var vs = box.querySelectorAll('video');
      for (var i = 1; i < vs.length; i++) {
        try { if (!vs[i].paused) vs[i].pause(); } catch (e) { /* 무시 */ }
      }
    }

    function isCommentInput(textarea) {
      if (!textarea) return false;
      var aria = (textarea.getAttribute('aria-label') || '').trim();
      var ph = (textarea.getAttribute('placeholder') || '').trim();
      return /^(?:댓글 달기|add a comment)/i.test(aria) || /^(?:댓글 달기|add a comment)/i.test(ph);
    }

    function clearReelCommentHidden() {
      var prev = doc.querySelectorAll('[data-onlydm-hidden="reel-comment"]');
      for (var i = 0; i < prev.length; i++) prev[i].removeAttribute('data-onlydm-hidden');
    }

    function hideCommentBar(hasReelBox) {
      if (!hasReelBox) {
        clearReelCommentHidden();
        return;
      }
      var forms = doc.querySelectorAll('div[role="presentation"] form');
      var matched = [];
      for (var i = 0; i < forms.length; i++) {
        var form = forms[i];
        if (form.closest('div[data-onlydm-locked]')) continue;
        if (!isCommentInput(form.querySelector('textarea'))) continue;
        var existing = form.closest('[data-onlydm-hidden="reel-comment"]');
        if (existing) {
          matched.push(existing);
          continue;
        }
        var sheet = form.closest('div[role="presentation"]');
        var bar = form;
        for (var p = form.parentElement; p && p !== sheet; p = p.parentElement) {
          if (p.querySelector('[role="list"], ul, ol')) break;
          var h = 0;
          try { h = p.getBoundingClientRect().height; } catch (e) { h = 0; }
          if (!(h > 0 && h <= 120)) break;
          bar = p;
        }
        bar.setAttribute('data-onlydm-hidden', 'reel-comment');
        matched.push(bar);
      }
      var prev = doc.querySelectorAll('[data-onlydm-hidden="reel-comment"]');
      for (var k = 0; k < prev.length; k++) {
        if (matched.indexOf(prev[k]) < 0) prev[k].removeAttribute('data-onlydm-hidden');
      }
    }

    function scan() {
      if (!doc.body || isSafe()) return;
      hideTabbar();
      var closes = doc.querySelectorAll(closeSel);
      for (var i = 0; i < closes.length; i++) {
        var b = findBanner(closes[i]);
        if (b && !b.hasAttribute('data-onlydm-hidden')) b.setAttribute('data-onlydm-hidden', '1');
      }
      // 릴스 상자는 영상을 품은 div다. 문서의 모든 div 대신 영상의 조상 div만 본다.
      var videos = doc.querySelectorAll('video');
      // 영상이 없으면 표시된 상자도 건드리지 않는다. T64 이전부터의 동작이다(그때도 div 순회 전에 return).
      if (!videos.length) {
        hideCommentBar(false);
        return;
      }
      // 표시가 붙은 상자는 영상 조상이 아니어도 예전처럼 따로 처리한다.
      const boxes = Array.from(doc.querySelectorAll('div[data-onlydm-locked]'));
      const seen = new Set();
      for (let v = 0; v < videos.length; v++) {
        // 이미 본 조상에 닿으면 그 위는 앞 영상에서 다 봤다.
        for (let n = videos[v].parentElement; n && !seen.has(n); n = n.parentElement) {
          seen.add(n);
          if (n.tagName === 'DIV' && !n.hasAttribute('data-onlydm-locked') && isReelBox(n)) boxes.push(n);
        }
      }
      // 잠금 순서(lockedBoxes)는 예전처럼 문서 순서를 따른다.
      boxes.sort(function (a, b) { return a.compareDocumentPosition(b) & 4 ? -1 : 1; });
      for (var j = 0; j < boxes.length; j++) {
        lockBox(boxes[j]);
        pauseExtras(boxes[j]);
      }
      hideCommentBar(boxes.some(function (box) { return box.isConnected && box.hasAttribute('data-onlydm-locked'); }));
    }

    var savedOverflow = '';
    function closeViewer() {
      var v = doc.getElementById('onlydm-viewer');
      if (!v) return false;
      v.parentNode.removeChild(v);
      doc.documentElement.style.overflow = savedOverflow;
      return true;
    }
    function openViewer(embedPath) {
      if (!doc.body) return null;
      closeViewer();
      var dark = false;
      try { dark = !!(win.matchMedia && win.matchMedia('(prefers-color-scheme: dark)').matches); } catch (e) { /* 무시 */ }
      var fg = dark ? '#F5F5F5' : '#000000';
      var v = doc.createElement('div');
      v.id = 'onlydm-viewer';
      v.style.cssText = 'position:fixed;inset:0;z-index:2147483646;background:' + (dark ? '#000000' : '#FFFFFF') + ';';
      var bar = doc.createElement('div');
      bar.style.cssText = 'height:44px;display:flex;align-items:center;padding-left:16px;box-sizing:border-box;';
      var btn = doc.createElement('button');
      btn.type = 'button';
      btn.setAttribute('aria-label', '닫기');
      btn.style.cssText = 'width:24px;height:24px;padding:0;border:0;background:none;color:' + fg + ';display:flex;';
      btn.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
        'stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg>';
      btn.addEventListener('click', function () { closeViewer(); });
      bar.appendChild(btn);
      var fr = doc.createElement('iframe');
      fr.setAttribute('src', embedPath);
      fr.setAttribute('sandbox', 'allow-scripts allow-same-origin');
      fr.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture');
      fr.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
      fr.style.cssText = 'width:100%;height:calc(100% - 44px);border:0;display:block;';
      v.appendChild(bar);
      v.appendChild(fr);
      savedOverflow = doc.documentElement.style.overflow;
      doc.documentElement.style.overflow = 'hidden';
      doc.body.appendChild(v);
      return v;
    }

    function hideTabbar() {
      var ex = doc.querySelector('a[href="/explore/"]');
      if (!ex || !doc.querySelector('a[href="/"]') || doc.querySelector('[data-onlydm-hidden=tabbar]')) return;
      for (var n = ex.parentElement; n && n !== doc.body && n !== doc.documentElement; n = n.parentElement) {
        if (n.querySelector('a[href="/"]') && n.querySelector('a[href="/reels/"]') && n.querySelector('a[href="/direct/inbox/"]')) {
          if (n.tagName !== 'MAIN' && n.getAttribute('role') !== 'main') n.setAttribute('data-onlydm-hidden', 'tabbar');
          return;
        }
      }
    }

    function closeOverlay() {
      // 새 버전 알림 시트가 열려 있으면 '나중에'와 같게 닫는다.
      if (ns.updateBack && ns.updateBack()) return true;
      // 설정 창 위의 알림 안내 시트는 시트만 닫는다.
      if (ns.notifyGuideBack && ns.notifyGuideBack()) return true;
      // 첫 설정 마법사가 맨 위에 있다(작동 방식 창 → 마법사 뒤로 순서).
      if (ns.wizardBack && ns.wizardBack()) return true;
      var sd = doc.getElementById('onlydm-settings-dialog');
      if (sd && sd.parentNode) {
        // 알림 권한 하위 화면이 열려 있으면 설정 화면으로만 돌아간다.
        var sb = sd.hasAttribute('data-onlydm-sub') ? sd.querySelector('[data-onlydm-sub-back]') : null;
        if (sb) { sb.click(); return true; }
        sd.parentNode.removeChild(sd);
        return true;
      }
      if (closeViewer()) return true;
      for (var i = 0; i < lockedBoxes.length; i++) {
        var box = lockedBoxes[i];
        if (!box.isConnected) continue;
        var fx = fixedAncestor(box) || box;
        var svgs = fx.querySelectorAll(closeSel);
        for (var k = 0; k < svgs.length; k++) {
          if (svgs[k].getBoundingClientRect().top < 120) {
            var btn = svgs[k].closest('[role=button]');
            if (btn) { btn.click(); return true; }
          }
        }
      }
      // 받은편지함 검색 모드: 입력창 옆 돌아가기 버튼을 눌러 검색을 닫는다.
      if (updatePage() === 'inbox') {
        var bs = doc.querySelectorAll('[role=button]');
        for (var j = 0; j < bs.length; j++) {
          var b = bs[j];
          if (!b.querySelector(backSel)) continue;
          var sib = b.nextElementSibling;
          while (sib && sib.tagName !== 'INPUT') sib = sib.nextElementSibling;
          if (sib) { b.click(); return true; }
        }
      }
      return false;
    }

    var schedule = U.debounce(win, function () { attachStyle(); scan(); }, 200);

    // 주소 변경 갱신
    U.onNav(win, function () { updatePage(); schedule(); });

    updatePage();
    attachStyle();
    if (!doc.head || doc.readyState === 'loading') {
      doc.addEventListener('DOMContentLoaded', function () { attachStyle(); updatePage(); scan(); }, { once: true });
    }
    U.observeDom(win, doc.documentElement, schedule);
    schedule();

    ns.closeOverlay = closeOverlay;
    ns.openViewer = openViewer;
    ns.updatePage = updatePage;
    ns.scanHide = scan;
    return ns;
  }

  var api = { install: install, pageKind: pageKind, buildCss: buildCss };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }

  if (root && typeof root === 'object') {
    install(root);
  }
})(typeof window !== 'undefined' ? window : undefined);
