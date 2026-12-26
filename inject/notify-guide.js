(function (root) {
  'use strict';

  // 자세한 알림(직접 받기) 동의·되돌리기 시트와, 모드를 바꿔 페이지가 다시 열린 뒤 설정 창을 되살리는 일.
  var SHEET_ID = 'onlydm-notify-sheet';
  var STYLE_ID = 'onlydm-notify-sheet-style';
  var REOPEN_KEY = 'onlydm.reopenSettings';
  var REOPEN_MS = 60000; // 이보다 오래된 표시는 다시 열린 페이지의 것이 아니다.
  var REVERT_KEY = 'onlydm.notifyRevert'; // 기본 방식으로 되돌린 뒤 Chrome 알림 안내를 아직 안 닫음(localStorage)

  var TEXT = {
    ko: {
      title: '자세한 알림을 켤까요?', sub: '보낸 사람과 내용이 바로 보이고, 화면이 꺼져 있어도 빨리 와요.',
      // [글자, 굵게]
      summary: [['알림이 '], ['Mozilla 서버', 1], ['를 거치고, 앱이 '], ['일반 Chrome', 1], ['으로 표시돼요. 공식 방법이 아니라서 '], ['계정이 제한될 수도 있어요.', 1]],
      more: '자세히 보기', agree: '동의하고 켜기', cancel: '취소',
      revertTitle: 'Chrome 알림을 다시 켜 주세요',
      revertSub: '이제 알림이 다시 Chrome을 거쳐 와요. Chrome의 인스타그램 알림이 꺼져 있으면 새 메시지 알림이 오지 않아요.',
      revertOpen: 'Chrome 알림 설정 열기', revertDone: '이미 켜져 있어요',
      points: [
        ['Mozilla 서버를 거쳐요', '알림이 Firefox를 만든 Mozilla의 서버를 지나와요. 내용은 암호화돼 있어 Mozilla가 읽을 수 없어요.'],
        ['인스타그램에 Chrome으로 표시돼요', '앱이 아니라 일반 Chrome 브라우저로 접속한 것처럼 보여요.'],
        ['계정이 제한될 수도 있어요', '인스타그램이 공식으로 지원하는 방법이 아니에요. 이 방식 때문에 계정 기능이 제한되거나 계정 이용이 막힐 수 있어요.'],
        ['데이터와 배터리를 조금 더 써요', '데이터는 한 달 약 10MB, 배터리는 하루 1% 미만으로 추정해요.']
      ]
    },
    en: {
      title: 'Turn on detailed notifications?', sub: 'You see the sender and message right away, and they arrive fast even with the screen off.',
      summary: [['Notifications pass through a '], ['Mozilla server', 1], [', and the app shows up as '], ['regular Chrome', 1], ['. This is not an official method, so '], ['your account could be restricted.', 1]],
      more: 'Learn more', agree: 'Agree and turn on', cancel: 'Cancel',
      revertTitle: 'Turn Chrome notifications back on',
      revertSub: 'Notifications come through Chrome again. If Instagram notifications are off in Chrome, you will not get new message alerts.',
      revertOpen: 'Open Chrome notification settings', revertDone: 'They are already on',
      points: [
        ['They pass through a Mozilla server', 'Notifications go through a server of Mozilla, the maker of Firefox. The content is encrypted, so Mozilla cannot read it.'],
        ['Instagram sees Chrome', 'It looks like you are using a regular Chrome browser, not an app.'],
        ['Your account could be restricted', 'Instagram does not officially support this method. It could limit account features or prevent you from using the account.'],
        ['It uses a bit more data and battery', 'We estimate about 10MB of data a month and under 1% of battery a day.']
      ]
    }
  };

  var P = '#' + SHEET_ID;
  var CSS = P + '{--bg:#FFFFFF;--surface:#EFEFEF;--text:#000000;--text-2:#737373;--border:#DBDBDB;--primary:#0095F6;}\n' +
    '@media (prefers-color-scheme: dark){' + P + '{--bg:#000000;--surface:#262626;--text:#F5F5F5;--text-2:#A8A8A8;--border:#363636;}}\n' +
    // 설정 창(2147483001) 위
    P + '{position:fixed;left:0;top:0;right:0;bottom:0;z-index:2147483002;font-family:-apple-system,Roboto,"Noto Sans KR",sans-serif;' +
    'font-size:15px;line-height:1.35;word-break:keep-all;overflow-wrap:break-word;}\n' +
    P + ' [data-onlydm-scrim]{position:absolute;left:0;top:0;right:0;bottom:0;background:rgba(0,0,0,.5);display:flex;align-items:flex-end;}\n' +
    P + ' [data-onlydm-sheet]{width:100%;max-height:92%;box-sizing:border-box;display:flex;flex-direction:column;background:var(--bg);color:var(--text);' +
    'border-top:1px solid var(--border);border-radius:20px 20px 0 0;padding:8px 0 calc(20px + env(safe-area-inset-bottom,0px));}\n' +
    P + ' [data-onlydm-grab]{flex:none;width:40px;height:4px;border-radius:2px;background:var(--border);margin:0 auto 14px;}\n' +
    P + ' [data-onlydm-sheet-body]{flex:0 1 auto;min-height:0;overflow-y:auto;padding:0 20px;}\n' +
    P + ' [data-onlydm-sheet-foot]{flex:none;padding:0 20px;}\n' +
    P + ' [data-onlydm-gtitle]{font-size:18px;font-weight:700;padding-bottom:4px;}\n' +
    P + ' [data-onlydm-gsub]{font-size:14px;color:var(--text-2);padding-bottom:12px;}\n' +
    P + ' [data-onlydm-gpoint]{padding:8px 0;}\n' +
    P + ' [data-onlydm-gpoint] b{display:block;}\n' +
    P + ' [data-onlydm-gpoint] span{font-size:14px;color:var(--text-2);}\n' +
    P + ' button{display:block;width:100%;border:0;border-radius:12px;padding:8px 12px;font-family:inherit;line-height:1.35;cursor:pointer;}\n' +
    P + ' [data-onlydm-gbtn=surface]{min-height:48px;margin-top:8px;background:var(--surface);color:var(--text);font-size:15px;font-weight:700;}\n' +
    P + ' [data-onlydm-gbtn=primary]{min-height:48px;margin-top:12px;background:var(--primary);color:#FFFFFF;font-size:16px;font-weight:700;}\n' +
    P + ' [data-onlydm-gbtn=text]{min-height:44px;margin-top:2px;background:transparent;color:var(--text-2);font-size:15px;}';

  function install(win) {
    var ns = win.__onlydm = win.__onlydm || {};
    if (win.top !== win) return ns;
    var S = ns._settingsCtx;
    if (!S || ns._notifyGuide) return ns;
    ns._notifyGuide = true;
    var doc = S.doc;
    var HTML = S.HTML;
    var el = S.el;
    var current = null; // 떠 있는 시트 { node, dismiss }

    function t() {
      var lang = String((HTML && HTML.getAttribute('lang')) || '').toLowerCase();
      return lang.indexOf('ko') === 0 ? TEXT.ko : TEXT.en;
    }

    function button(kind, text, onClick) {
      var b = el('button', [['type', 'button'], ['data-onlydm-gbtn', kind]], text);
      b.addEventListener('click', function (e) { e.stopPropagation(); onClick(b); });
      return b;
    }

    function closeSheet() {
      var c = current;
      current = null;
      if (c && c.node.parentNode) c.node.parentNode.removeChild(c.node);
    }

    // 아래에서 올라오는 시트 하나. body(스크롤되는 본문 요소들)와 buttons(항상 보이는 {kind, text, onClick})를 받는다.
    // 단추를 누르면 시트를 닫고 onClick을 한 번만 부른다. 바깥 누르기·폰 뒤로가기는 닫고 onDismiss를 부른다.
    // 이미 떠 있으면 만들지 않고 false.
    function openSheet(o) {
      if (current && current.node.isConnected) return false;
      if (!doc.body) return false;
      S.U.addStyle(doc, STYLE_ID, CSS);
      var rootEl = el('div', [['id', SHEET_ID]]);
      var scrim = el('div', [['data-onlydm-scrim', '1']]);
      var sheet = el('div', [['data-onlydm-sheet', '1'], ['role', 'dialog'], ['aria-modal', 'true'], ['aria-label', o.label]]);
      var me = { node: rootEl, dismiss: null };
      function finish(fn) {
        if (current !== me) return;
        closeSheet();
        if (fn) fn();
      }
      me.dismiss = function () { finish(o.onDismiss); };
      scrim.addEventListener('click', function (e) {
        e.stopPropagation();
        // 시트 바깥(어두운 배경)을 눌렀을 때만 닫는다.
        if (e.target === scrim) me.dismiss();
      });
      sheet.addEventListener('click', function (e) { e.stopPropagation(); });
      sheet.appendChild(el('div', [['data-onlydm-grab', '1']]));
      var body = el('div', [['data-onlydm-sheet-body', '1']]);
      o.body.forEach(function (n) { body.appendChild(n); });
      sheet.appendChild(body);
      var foot = el('div', [['data-onlydm-sheet-foot', '1']]);
      o.buttons.forEach(function (d) {
        foot.appendChild(button(d.kind, d.text, function () { finish(d.onClick); }));
      });
      sheet.appendChild(foot);
      scrim.appendChild(sheet);
      rootEl.appendChild(scrim);
      current = me;
      doc.body.appendChild(rootEl);
      return true;
    }

    // 직접 받기 동의 시트. '동의하고 켜기'를 누를 때만 onAgree를 부른다.
    function askDirect(onAgree) {
      var tx = t();
      var summary = el('div', [['data-onlydm-gsummary', '1']]);
      tx.summary.forEach(function (part) { summary.appendChild(el(part[1] ? 'b' : 'span', null, part[0])); });
      var details = el('div', [['data-onlydm-gdetails', '1'], ['hidden', '']]);
      tx.points.forEach(function (p) {
        var item = el('div', [['data-onlydm-gpoint', '1']]);
        item.appendChild(el('b', null, p[0]));
        item.appendChild(el('span', null, p[1]));
        details.appendChild(item);
      });
      var more = button('surface', tx.more, function (b) {
        details.removeAttribute('hidden');
        summary.setAttribute('hidden', ''); // 네 항목이 같은 말을 자세히 하므로 겹쳐 보이지 않게
        b.parentNode.removeChild(b);
      });
      openSheet({
        label: tx.title,
        body: [el('div', [['data-onlydm-gtitle', '1']], tx.title), el('div', [['data-onlydm-gsub', '1']], tx.sub), summary, more, details],
        buttons: [
          { kind: 'primary', text: tx.agree, onClick: onAgree },
          { kind: 'text', text: tx.cancel }
        ]
      });
    }

    // ---- 모드를 바꾸면 네이티브가 페이지를 다시 연다. 다시 열린 페이지에서 설정 창을 한 번 되살린다. ----
    function markReopen() {
      try { win.sessionStorage.setItem(REOPEN_KEY, String(Date.now())); } catch (e) {}
    }
    function clearReopen() {
      try { win.sessionStorage.removeItem(REOPEN_KEY); } catch (e) {}
    }
    // 이 페이지가 열릴 때 있던 표시만 본다(지금 페이지에서 남긴 표시로는 열지 않는다).
    var pending = false;
    var observer = null;
    try {
      var mark = win.sessionStorage.getItem(REOPEN_KEY);
      if (mark !== null) {
        pending = Date.now() - Number(mark) < REOPEN_MS;
        if (!pending) clearReopen();
      }
    } catch (e) {}

    function tryReopen() {
      // 상태 응답이 와야 첫 설정 마법사를 띄울지가 정해진다. 받은편지함 밖에서 열면 톱니 쪽 검사가 바로 닫는다.
      if (!pending || !doc.body || HTML.getAttribute('data-onlydm-page') !== 'inbox') return;
      if (!S.st.lastStatus || S.st.wizardPending || doc.getElementById(S.WIZ_ID)) return;
      pending = false;
      if (observer) observer.disconnect();
      clearReopen();
      S.openDialog();
    }
    if (pending && typeof win.MutationObserver === 'function' && HTML) {
      observer = new win.MutationObserver(tryReopen);
      observer.observe(HTML, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-onlydm-page'] });
      // 마법사가 시작되지 않는 경우에도 상태 응답을 받는다.
      S.hookBridge();
      S.requestStatus();
    }

    // ---- 기본 방식으로 되돌린 뒤: Chrome 알림을 다시 켜라는 시트. 사용자가 닫거나 설정 단추를 누를 때까지 표시를 남긴다. ----
    // 이 페이지가 열릴 때 있던 표시만 본다(되돌린 직후, 다시 열리기 전의 페이지에는 띄우지 않는다).
    var revertPending = false;
    try { revertPending = win.localStorage.getItem(REVERT_KEY) !== null; } catch (e) {}
    function markRevert() {
      try { win.localStorage.setItem(REVERT_KEY, '1'); } catch (e) {}
    }
    function clearRevert() {
      revertPending = false;
      try { win.localStorage.removeItem(REVERT_KEY); } catch (e) {}
    }
    function updateRevert() {
      var s = S.st.lastStatus;
      if (!revertPending || !s) return;
      if (s.notifyMode === 'direct') { clearRevert(); return; }
      // 설정 창 되살리기(pending)가 남아 있으면 그 뒤에, 마법사·새 버전 시트가 있으면 닫힌 뒤에 띄운다.
      if (pending || !HTML || HTML.getAttribute('data-onlydm-page') !== 'inbox' || S.st.wizardPending ||
        doc.getElementById(S.WIZ_ID) || doc.getElementById('onlydm-update')) return;
      var tx = t();
      openSheet({
        label: tx.revertTitle,
        body: [el('div', [['data-onlydm-gtitle', '1']], tx.revertTitle), el('div', [['data-onlydm-gsub', '1']], tx.revertSub)],
        buttons: [
          { kind: 'primary', text: tx.revertOpen, onClick: function () { clearRevert(); S.send({ cmd: 'open', target: 'chromeChannel' }); } },
          { kind: 'text', text: tx.revertDone, onClick: clearRevert }
        ],
        onDismiss: clearRevert
      });
    }
    if (revertPending && typeof win.MutationObserver === 'function' && HTML) {
      new win.MutationObserver(updateRevert).observe(HTML, {
        childList: true, subtree: true, attributes: true, attributeFilter: ['data-onlydm-page']
      });
    }

    S.updateRevert = updateRevert;
    S.markRevert = markRevert;
    S.clearRevert = clearRevert;
    S.openSheet = openSheet;
    S.closeSheet = closeSheet;
    S.askDirect = askDirect;
    S.markReopen = markReopen;
    S.tryReopen = tryReopen;
    // 폰 뒤로 버튼용(hide.js closeOverlay): 시트가 떠 있으면 바깥을 누른 것처럼 닫고 true.
    ns.notifyGuideBack = function () {
      if (!current || !current.node.isConnected) return false;
      current.dismiss();
      return true;
    };
    return ns;
  }

  var api = { install: install, REOPEN_KEY: REOPEN_KEY, REVERT_KEY: REVERT_KEY };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }

  if (root && typeof root === 'object') {
    install(root);
  }
})(typeof window !== 'undefined' ? window : undefined);
