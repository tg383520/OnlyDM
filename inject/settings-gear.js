(function (root) {
  'use strict';

  // 받은편지함 머리줄의 톱니 단추. 머리줄을 찾아 표시를 붙이고, DOM이 바뀌면 다시 확인한다(설정 창은 settings.js).
  function install(win) {
    var ns = win.__onlydm = win.__onlydm || {};
    if (win.top !== win) return ns;
    var S = ns._settingsCtx;
    if (!S || ns._settingsGear) return ns;
    ns._settingsGear = true;
    var doc = S.doc;
    var HTML = S.HTML;
    var U = S.U;
    var BTN_ID = S.BTN_ID;
    var LOGIN_BACK_ID = S.LOGIN_BACK_ID;
    var HDR_ON = S.HDR_ON;
    var t = S.t;
    var ensureStyle = S.ensureStyle;
    var openDialog = S.openDialog;
    var closeDialog = S.closeDialog;
    // 마법사 쪽(settings-wizard.js)은 나중에 올라오므로 부를 때마다 공유 객체에서 꺼낸다.
    function syncLoginBack() { S.syncLoginBack(); }
    function wantLoginBack() { return S.wantLoginBack(); }

    var GEAR = 'M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z';
    var NEW_MSG = ['새로운 메시지', '새 메시지', '메시지 보내기', 'new message', 'send message'];
    // href가 정확히 이 둘 중 하나인 링크만 고른다(모든 a[href]를 훑지 않게).
    var NEW_LINK = 'a[href="/direct/new/"],a[href="https://www.instagram.com/direct/new/"]';
    function rect(n) { return n.getBoundingClientRect ? n.getBoundingClientRect() : null; }
    // 화면 위쪽(200px 아래)에 그려진 것은 머리줄이 아니다.
    function belowTop(n) { var r = rect(n); return !!(r && r.height > 0 && r.top > 200); }
    // 머리줄의 새 메시지 아이콘을 찾아 {svg, anchor}를 돌려준다. 못 찾으면 null.
    function findHeaderAnchor() {
      var links = doc.querySelectorAll(NEW_LINK);
      for (var j = 0; j < links.length; j++) {
        if (belowTop(links[j])) continue;
        if (links[j].parentNode && links[j] !== doc.body) {
          return withRow({ svg: links[j].querySelector('svg') || links[j], anchor: links[j] });
        }
      }
      var svgs = doc.querySelectorAll('svg[aria-label]');
      for (var i = 0; i < svgs.length; i++) {
        var label = String(svgs[i].getAttribute('aria-label') || '').toLowerCase();
        if (NEW_MSG.indexOf(label) < 0 || belowTop(svgs[i])) continue;
        var a = svgs[i].closest('[role=button],a,button') || svgs[i].parentNode;
        if (a && a.parentNode && a !== doc.body) return withRow({ svg: svgs[i], anchor: a });
      }
      return null;
    }

    // 링크에서 위로 올라가며 머리줄(너비가 화면 너비쯤, 높이 64 이하)을 찾는다.
    // 레이아웃이 없는 환경(전부 0)이면 링크의 부모를 머리줄로 본다. 측정되는데 없으면 null.
    function withRow(f) {
      var vw = win.innerWidth || (HTML && HTML.clientWidth) || 0;
      var measured = false;
      for (var n = f.anchor.parentNode; n && n !== doc.body && n !== HTML; n = n.parentNode) {
        var r = rect(n);
        if (!r || !(r.width > 0)) continue;
        measured = true;
        if (vw > 0 && r.width >= vw * 0.9 && r.width <= vw * 1.1 && r.height > 0 && r.height <= 64) { f.row = n; return f; }
      }
      if (measured || !f.anchor.parentNode || f.anchor.parentNode === doc.body) return null;
      f.row = f.anchor.parentNode;
      return f;
    }

    function markHeader(f) {
      var row = f.row;
      var kids = row.children;
      var side = null;
      for (var i = 0; i < kids.length; i++) if (kids[i] === f.anchor || kids[i].contains(f.anchor)) side = kids[i];
      var rest = [];
      for (var k = 0; k < kids.length; k++) {
        if (kids[k] !== side && kids[k].id !== BTN_ID) rest.push(kids[k]);
      }
      var title = null;
      if (rest.length >= 2) {
        title = rest[rest.length - 1];
        for (var m = 1; m < rest.length; m++) if (hasText(rest[m]) && !hasText(rest[m - 1])) title = rest[m];
      } else if (rest.length === 1 && hasText(rest[0])) title = rest[0];
      setMarks([row, f.anchor, title]);
      HTML.setAttribute(HDR_ON, '1');
      markedRow = row;
      markedAnchor = f.anchor;
      markedTitle = title;
    }

    function hasText(n) { return !!String(n.textContent || '').replace(/\s+/g, ''); }

    // 머리줄 표시 3개(MARKS 순서)를 targets로 옮긴다. 대상이 없으면(null) 그 표시는 지운다.
    var MARKS = ['data-onlydm-hdr', 'data-onlydm-newmsg', 'data-onlydm-title'];
    // 마지막으로 표시를 붙인 머리줄과 새 메시지 아이콘(가벼운 '제자리' 확인용)
    var markedRow = null;
    var markedAnchor = null;
    var markedTitle = null;
    function setMarks(targets) {
      MARKS.forEach(function (a, i) {
        var keep = targets[i];
        var olds = doc.querySelectorAll('[' + a + ']');
        for (var q = 0; q < olds.length; q++) if (olds[q] !== keep) olds[q].removeAttribute(a);
        if (keep) keep.setAttribute(a, '1');
      });
    }
    function clearMarks() {
      setMarks([]);
      if (HTML) HTML.removeAttribute(HDR_ON);
      markedRow = markedAnchor = markedTitle = null;
    }

    // 새 메시지 링크로 볼 수 있는지(href가 /direct/new/이거나 새 메시지 aria-label 아이콘을 품었는지)
    function isNewMsg(a) {
      if (a.matches && a.matches(NEW_LINK)) return true;
      var svgs = a.querySelectorAll ? a.querySelectorAll('svg[aria-label]') : [];
      for (var i = 0; i < svgs.length; i++) {
        if (NEW_MSG.indexOf(String(svgs[i].getAttribute('aria-label') || '').toLowerCase()) >= 0) return true;
      }
      return false;
    }

    // 표시한 받은편지함 머리줄이 아직 화면에 붙어 있는지 가볍게 본다(주소가 바뀐 직후 쓰임).
    function inboxHeaderPresent() {
      return !!(markedRow && markedAnchor && markedAnchor.isConnected && markedRow.isConnected &&
        markedRow.contains(markedAnchor) && isNewMsg(markedAnchor));
    }

    // 톱니와 머리줄 표시를 모두 치운다.
    function removeGear() {
      var existing = doc.getElementById(BTN_ID);
      if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
      clearMarks();
    }

    function makeButton(found) {
      var b = doc.createElement('div');
      b.id = BTN_ID;
      b.setAttribute('data-onlydm-mode', found ? 'header' : 'float');
      b.setAttribute('role', 'button');
      b.setAttribute('tabindex', '0');
      b.setAttribute('aria-label', t().settings);
      var w = (found && found.svg.getAttribute('width')) || '24';
      var h = (found && found.svg.getAttribute('height')) || w;
      // 페이지에서 읽은 width·height는 문자열로 이어 붙이지 않고 setAttribute로 넣는다.
      b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
        'stroke-linecap="round" stroke-linejoin="round"><path d="' + GEAR + '"/><circle cx="12" cy="12" r="3"/></svg>';
      var svg = b.firstChild;
      svg.setAttribute('width', String(found ? w : 20));
      svg.setAttribute('height', String(found ? h : 20));
      b.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); openDialog(); });
      b.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDialog(); }
      });
      return b;
    }

    // 받은편지함 밖에서 단추·표시·창을 이미 치웠으면 true. 그동안은 DOM 변화마다 다시 훑지 않는다.
    // force가 아니면 받은편지함 머리줄이 아직 붙어 있는 동안 톱니·표시를 남긴다(떨어지면 MutationObserver가 치운다).
    var idle = false;
    function scan(force) {
      if (!doc.body || !HTML) return;
      syncLoginBack();
      if (HTML.getAttribute('data-onlydm-page') !== 'inbox') {
        HTML.removeAttribute('data-onlydm-newmsg-tapped');
        closeDialog();
        if (force !== true && inboxHeaderPresent()) { idle = false; return; }
        removeGear();
        idle = true;
        return;
      }
      var existing = doc.getElementById(BTN_ID);
      idle = false;
      var found = findHeaderAnchor();
      if (found) { applyHeader(found, existing); return; }
      clearMarks();
      if (existing) {
        if (existing.getAttribute('data-onlydm-mode') === 'float') return;
        if (existing.parentNode) existing.parentNode.removeChild(existing);
      }
      ensureStyle();
      doc.body.appendChild(makeButton(null));
    }

    // 찾은 머리줄에 표시를 붙이고 톱니를 머리줄 모드로 그 줄에 둔다(scan과 즉시 적용이 같이 쓴다).
    function applyHeader(found, existing) {
      markHeader(found);
      if (existing) {
        if (existing.getAttribute('data-onlydm-mode') === 'header' && existing.parentNode === found.row) return;
        if (existing.parentNode) existing.parentNode.removeChild(existing);
      }
      ensureStyle();
      found.row.appendChild(makeButton(found));
    }

    // 받은편지함 머리줄에 톱니·표시가 제자리에 붙어 있는지 가볍게 확인한다(요소 찾기·속성·부모만 본다).
    function headerApplied() {
      var b = doc.getElementById(BTN_ID);
      return !!(b && b.getAttribute('data-onlydm-mode') === 'header' && markedRow && b.parentNode === markedRow &&
        markedRow.hasAttribute('data-onlydm-hdr') && markedAnchor && markedAnchor.hasAttribute('data-onlydm-newmsg') &&
        markedAnchor.isConnected && markedRow.contains(markedAnchor) &&
        (!markedTitle || (markedTitle.isConnected && markedTitle.hasAttribute('data-onlydm-title') &&
          markedRow.contains(markedTitle))));
    }

    // 대화에서 받은편지함으로 돌아오면 인스타가 머리줄을 새로 만든다. 200ms를 기다리면 원래 머리줄이
    // 잠깐 보였다가 바뀌므로(깜빡임), 다음 그리기 전에 머리줄만 바로 다시 붙인다.
    // 머리줄을 못 찾으면 아무것도 안 한다(대체 버튼은 schedule 뒤 scan이 만든다).
    // 머리줄이 (이제) 제자리에 붙어 있으면 true를 돌려준다.
    function applyHeaderNow() {
      if (!doc.body) return false;
      if (headerApplied()) return true;
      var found = findHeaderAnchor();
      if (!found) return false;
      idle = false;
      applyHeader(found, doc.getElementById(BTN_ID));
      return headerApplied();
    }

    // 새 메시지 아이콘을 누르는 순간 바로 숨긴다(새 메시지 화면의 뒤로 버튼과 같은 자리에서 겹치지 않게).
    // 받은편지함이 아닌 화면으로 바뀌면 scan이 이 표시를 지운다(CSS가 page 속성으로 계속 숨김).
    function onNewMsgTap(e) {
      var el = e && e.target;
      var a = el && el.closest ? el.closest('[data-onlydm-newmsg]') : null;
      if (!a || !HTML) return;
      HTML.setAttribute('data-onlydm-newmsg-tapped', '1');
      // 화면이 안 바뀌면(누름이 이동으로 이어지지 않으면) 잠시 뒤 다시 보이게 한다.
      if (tapTimer) win.clearTimeout(tapTimer);
      tapTimer = win.setTimeout(function () {
        tapTimer = null;
        if (HTML.getAttribute('data-onlydm-page') === 'inbox') HTML.removeAttribute('data-onlydm-newmsg-tapped');
      }, 1000);
    }
    var tapTimer = null;
    if (HTML) {
      // pointerdown에서 숨기면 이어지는 click이 숨은 아이콘에 전달되지 않으므로 click(capture)에서만 붙인다.
      doc.addEventListener('click', onNewMsgTap, true);
    }

    var schedule = U.debounce(win, scan, 200);

    {
      U.observeDom(win, HTML, function () {
        var inbox = HTML.getAttribute('data-onlydm-page') === 'inbox';
        if (!inbox) {
          HTML.removeAttribute('data-onlydm-newmsg-tapped');
          if (idle) { if (wantLoginBack() !== !!doc.getElementById(LOGIN_BACK_ID)) schedule(); return; }
          // 받은편지함 머리줄이 떨어졌으면 다음 그리기 전에 바로 치운다(대화방 머리줄에 배치가 묻지 않게).
          if ((markedRow || doc.getElementById(BTN_ID)) && !inboxHeaderPresent()) removeGear();
          schedule();
          return;
        }
        // 머리줄이 제자리에 붙어 있고 제목도 표시돼 있으면 가벼운 확인으로 끝낸다(200ms 뒤 전체 검사를 다시 하지 않는다).
        // 제목을 아직 못 찾았으면 나중에 들어오는 제목을 위해 전체 검사를 예약한다.
        if (inbox && applyHeaderNow() && markedTitle) return;
        schedule();
      }, {
        childList: true, subtree: true, attributes: true, attributeFilter: ['data-onlydm-page']
      });
    }
    schedule();

    // 밖에서 부르면 받은편지함 밖에서는 머리줄이 남아 있어도 바로 치운다.
    ns.scanSettings = function () { scan(true); };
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
