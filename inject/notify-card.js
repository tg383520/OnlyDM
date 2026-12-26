(function (root) {
  'use strict';

  // 첫 직접 알림이 도착한 뒤 받은편지함 목록 위에 끼워 넣는 안내 카드(R7). ✕를 누를 때까지 남는다.
  // 인스타(React)의 노드는 옮기거나 지우지 않고 우리 카드만 형제로 끼워 넣는다.
  var CARD_ID = 'onlydm-notify-card';
  var STYLE_ID = 'onlydm-notify-card-style';
  var ROW_SEL = '[role=button] span[title]';
  var TITLE_WORDS = /메시지|요청|messages|requests/i;

  var TEXT = {
    ko: {
      title: '자세한 알림이 잘 도착했어요',
      body: 'Chrome의 인스타그램 알림은 꺼도 되고, 풀어 둔 배터리 제한도 되돌려도 돼요. OnlyDM의 알림 접근은 켜 두세요.',
      channel: 'Chrome 알림 설정', battery: '배터리 설정', close: '닫기'
    },
    en: {
      title: 'Your detailed notification arrived',
      body: "You can turn off Instagram notifications in Chrome and restore the battery limit you removed. Keep OnlyDM's notification access on.",
      channel: 'Chrome notification settings', battery: 'Battery settings', close: 'Close'
    }
  };

  var C = '#' + CARD_ID;
  var CSS = C + '{--bg:#FFFFFF;--surface:#EFEFEF;--text:#000000;--text-2:#737373;}\n' +
    '@media (prefers-color-scheme: dark){' + C + '{--bg:#000000;--surface:#262626;--text:#F5F5F5;--text-2:#A8A8A8;}}\n' +
    C + '{display:block;flex:none;box-sizing:border-box;margin:12px 16px 8px;padding:4px 16px 12px;border-radius:14px;background:var(--surface);color:var(--text);' +
    'font-family:-apple-system,Roboto,"Noto Sans KR",sans-serif;font-size:14px;line-height:1.35;text-align:left;white-space:normal;word-break:keep-all;overflow-wrap:break-word;}\n' +
    'html:not([data-onlydm-page=inbox]) ' + C + '{display:none;}\n' +
    C + ' [data-onlydm-chead]{display:flex;align-items:flex-start;gap:8px;}\n' +
    C + ' [data-onlydm-ctitle]{flex:1;min-width:0;padding:12px 0 4px;font-size:16px;font-weight:700;}\n' +
    C + ' [data-onlydm-cclose]{flex:none;width:44px;height:44px;margin-right:-12px;padding:0;border:0;background:transparent;color:var(--text);cursor:pointer;display:flex;align-items:center;justify-content:center;}\n' +
    C + ' [data-onlydm-cclose] svg{width:20px;height:20px;}\n' +
    C + ' [data-onlydm-cbody]{color:var(--text-2);padding-bottom:12px;}\n' +
    C + ' [data-onlydm-cbtns]{display:flex;flex-wrap:wrap;gap:8px;}\n' +
    C + ' [data-onlydm-copen]{min-height:44px;max-width:100%;padding:8px 12px;border:0;border-radius:8px;background:var(--bg);color:var(--text);font-family:inherit;font-size:14px;line-height:1.35;cursor:pointer;}';

  function hasText(n) { return !!String(n.textContent || '').trim(); }

  function isRowLayout(doc, node) {
    var w = doc.defaultView;
    var cs = w && w.getComputedStyle ? w.getComputedStyle(node) : null;
    return !!cs && /flex/.test(cs.display) && /^row/.test(cs.flexDirection || 'row');
  }

  // 첫 대화 줄(사진이 있는 [role=button]). 머리줄의 계정 이름 단추는 사진이 없어 걸리지 않는다.
  function firstThread(doc) {
    var spans = doc.querySelectorAll(ROW_SEL);
    for (var i = 0; i < spans.length; i++) {
      var row = spans[i].closest('[role=button]');
      if (row && row.querySelector('img')) return row;
    }
    return null;
  }

  // 카드를 넣을 자리 { parent, before }. 못 찾으면 null(아무 데나 띄우지 않는다).
  // 메모 줄이 있으면 그 바로 아래, 없으면 대화 목록 위("메시지" 제목 줄이 있으면 그 위).
  function findSlot(doc, memoSel, findMemoBlock) {
    var thread = firstThread(doc);
    var memo = null;
    if (typeof memoSel === 'string') {
      try { memo = doc.querySelector(memoSel); } catch (e) {}
    }
    if (memo && findMemoBlock) {
      var block = findMemoBlock(memo);
      // 대화 줄까지 품은 조상은 너무 위라서(카드가 목록 아래로 감) 쓰지 않는다.
      if (block && block.parentNode && !(thread && block.contains(thread)) && !isRowLayout(doc, block.parentNode)) {
        var next = block.nextSibling;
        if (next && next.id === CARD_ID) next = next.nextSibling;
        return { parent: block.parentNode, before: next };
      }
    }
    for (var el = thread; el && el !== doc.body && el.parentNode; el = el.parentNode) {
      var prev = el.previousElementSibling;
      while (prev && (prev.id === CARD_ID || !hasText(prev))) {
        // 검색창은 글자가 없어도 목록 위의 것이다.
        if (prev.id !== CARD_ID && prev.querySelector('input')) break;
        prev = prev.previousElementSibling;
      }
      if (!prev) continue;
      if (isRowLayout(doc, el.parentNode)) return null;
      var before = el;
      if (!prev.querySelector('input') && TITLE_WORDS.test(prev.textContent || '')) before = prev;
      return { parent: el.parentNode, before: before };
    }
    return null;
  }

  function install(win) {
    var ns = win.__onlydm = win.__onlydm || {};
    if (win.top !== win) return ns;
    var S = ns._settingsCtx;
    if (!S || ns._notifyCard) return ns;
    ns._notifyCard = true;
    var doc = S.doc;
    var HTML = S.HTML;
    var el = S.el;
    var closed = false; // ✕를 누른 뒤에는 늦게 온 옛 상태 응답이 와도 되살리지 않는다.

    function t() {
      var lang = String((HTML && HTML.getAttribute('lang')) || '').toLowerCase();
      return lang.indexOf('ko') === 0 ? TEXT.ko : TEXT.en;
    }
    function inbox() { return !!HTML && HTML.getAttribute('data-onlydm-page') === 'inbox'; }
    function wanted() {
      var s = S.st.lastStatus;
      return !closed && inbox() && !!s && s.notifyMode === 'direct' && s.directArrived === true && s.directGuideDone !== true &&
        !S.st.wizardPending && !doc.getElementById(S.WIZ_ID) && !doc.getElementById('onlydm-update');
    }
    function remove() {
      var n = doc.getElementById(CARD_ID);
      if (n && n.parentNode) n.parentNode.removeChild(n);
    }

    function openButton(label, target) {
      var b = el('button', [['type', 'button'], ['data-onlydm-copen', target]], label);
      b.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        S.send({ cmd: 'open', target: target });
      });
      return b;
    }

    function build() {
      var tx = t();
      var card = el('div', [['id', CARD_ID], ['role', 'region'], ['aria-label', tx.title]]);
      var head = el('div', [['data-onlydm-chead', '1']]);
      head.appendChild(el('div', [['data-onlydm-ctitle', '1']], tx.title));
      var close = el('button', [['type', 'button'], ['data-onlydm-cclose', '1'], ['aria-label', tx.close]]);
      close.innerHTML = S.CLOSE_SVG; // 고정 SVG만
      close.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        closed = true;
        if (S.st.lastStatus) S.st.lastStatus.directGuideDone = true;
        remove();
        S.send({ cmd: 'directGuideDone' });
      });
      head.appendChild(close);
      card.appendChild(head);
      card.appendChild(el('div', [['data-onlydm-cbody', '1']], tx.body));
      var btns = el('div', [['data-onlydm-cbtns', '1']]);
      btns.appendChild(openButton(tx.channel, 'chromeChannel'));
      btns.appendChild(openButton(tx.battery, 'batteryChrome'));
      card.appendChild(btns);
      return card;
    }

    // 자리와 조건이 그대로면 아무것도 바꾸지 않는다(관찰자가 자기 변경으로 되풀이하지 않게).
    function render() {
      if (!wanted()) { remove(); return; }
      var findBlock = ns.findMemoBlock ||
        (typeof module !== 'undefined' && module.exports ? require('./storytray.js').findMemoBlock : null);
      var slot = findSlot(doc, ns.storySelector, findBlock);
      if (!slot) { remove(); return; }
      var card = doc.getElementById(CARD_ID);
      if (card && card.parentNode === slot.parent && (card === slot.before || card.nextSibling === slot.before)) return;
      S.U.addStyle(doc, STYLE_ID, CSS);
      slot.parent.insertBefore(card || build(), slot.before);
    }

    // 상태를 물을 이유가 있는지: 받은편지함이고, 답을 아직 못 받았거나 직접 받기 안내를 아직 안 닫았다.
    function wantsStatus() {
      var s = S.st.lastStatus;
      return inbox() && !closed && !(s && (s.notifyMode !== 'direct' || s.directGuideDone === true));
    }

    // 처음 열릴 때의 질문은 마법사 쪽(startWizard)이 이미 하므로, 그 뒤 받은편지함으로 들어올 때만 묻는다.
    var wasInbox = inbox();
    // 받은편지함이 열릴 때 한 번 상태를 묻는다(주기적으로 묻지 않는다).
    function checkOpen() {
      var now = inbox();
      if (now && !wasInbox && wantsStatus() && S.bridge()) { S.hookBridge(); S.requestStatus(); }
      wasInbox = now;
    }

    var schedule = S.U.debounce(win, render, 200);
    S.U.observeDom(win, HTML, function () {
      checkOpen();
      // 띄울 것도 치울 것도 없으면 타이머를 걸지 않는다.
      if (wanted() || doc.getElementById(CARD_ID)) schedule();
    }, {
      childList: true, subtree: true, attributes: true, attributeFilter: ['data-onlydm-page']
    });

    S.renderCard = render;
    S.wantsStatus = wantsStatus;
    return ns;
  }

  var api = { install: install, CARD_ID: CARD_ID, findSlot: findSlot };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }

  if (root && typeof root === 'object') {
    install(root);
  }
})(typeof window !== 'undefined' ? window : undefined);
