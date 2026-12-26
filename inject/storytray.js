(function (root) {
  'use strict';

  // story 모드에서 메모 줄 자리에 스토리 줄(동그라미 사진 + 아이디)을 그린다.
  // 목록은 앱(Kotlin)이 검사한 뒤 JSON 문자열로 밀어 준다. 여기서 한 번 더 검사하고,
  // 이름은 textContent로만, 사진은 https cdninstagram.com / fbcdn.net 주소일 때만 넣는다.
  var ROW_ID = 'onlydm-story-row';
  var BLOCK_ATTR = 'data-onlydm-memo-block';
  var CARD_ID = 'onlydm-notify-card'; // notify-card.js의 안내 카드는 메모 블록을 찾을 때 세지 않는다.
  var STYLE_ID = 'onlydm-story-row-style';
  var ID_RE = /^[A-Za-z0-9._]{1,30}$/;
  var MAX = 30;
  var MAX_RAW = 200000;
  var MAX_URL = 2000;
  var UNSEEN_GRADIENT = 'linear-gradient(to top right,#ffd600 12.18%,#ff7a00 35.46%,#ff0169 58.22%,#d300c5 80.47%)';
  var SEEN_COLOR = '#363636';
  var CLOSE_COLOR = '#1cd14f';

  // core.js의 공용 도우미(번들에서는 ns.util, 단독 실행 테스트에서는 require)
  function coreUtil(ns) {
    if (ns.util) return ns.util;
    return typeof module !== 'undefined' && module.exports ? require('./core.js').util : null;
  }

  function isPhotoUrl(s) {
    if (typeof s !== 'string' || s.length > MAX_URL) return false;
    var m = /^https:\/\/([A-Za-z0-9.-]+)(:443)?\/[^\s"'<>\\]*$/.exec(s);
    if (!m) return false;
    var h = m[1].toLowerCase();
    return h === 'cdninstagram.com' || /\.cdninstagram\.com$/.test(h) ||
      h === 'fbcdn.net' || /\.fbcdn\.net$/.test(h);
  }

  // 문자열(JSON) 또는 배열을 검사해 [{id, photo, unseen, close}]을 돌려준다. 틀리면 빈 배열.
  function validate(input) {
    var arr = input;
    if (typeof input === 'string') {
      if (input.length > MAX_RAW) return [];
      try { arr = JSON.parse(input); } catch (e) { return []; }
    }
    if (!Array.isArray(arr)) return [];
    var out = [], seen = {};
    for (var i = 0; i < arr.length && out.length < MAX; i++) {
      var o = arr[i];
      if (!o || typeof o !== 'object') continue;
      if (typeof o.id !== 'string' || !ID_RE.test(o.id) || seen[o.id]) continue;
      if (!isPhotoUrl(o.photo) || typeof o.unseen !== 'boolean') continue;
      if (o.close !== undefined && typeof o.close !== 'boolean') continue;
      seen[o.id] = true;
      out.push({ id: o.id, photo: o.photo, unseen: o.unseen, close: o.close === true });
    }
    return out;
  }

  function buildRow(doc, items, listIds) {
    var row = doc.createElement('div');
    row.id = ROW_ID;
    var s = row.style;
    s.display = 'flex'; s.flexDirection = 'row'; s.alignItems = 'flex-start'; s.flex = '0 0 auto'; s.height = 'auto';
    s.width = '100%'; s.boxSizing = 'border-box'; s.overflowX = 'auto'; s.padding = '14px 12px 8px'; s.gap = '12px';
    items.forEach(function (it) {
      var cell = doc.createElement('div');
      cell.setAttribute('data-onlydm-story-id', it.id);
      cell.style.cssText = 'display:flex;flex-direction:column;align-items:center;flex:0 0 auto;width:89px;';
      // 인스타 다크 모드 값: 사진 74px, 테두리 포함 89px. 안 봄은 그라데이션, 안 본 친한 친구는 초록, 본 것은 회색.
      var kind = !it.unseen ? 'seen' : (it.close ? 'close' : 'unseen');
      var ring = doc.createElement('div');
      ring.setAttribute('data-unseen', it.unseen ? '1' : '0');
      ring.setAttribute('data-close', it.close ? '1' : '0');
      ring.setAttribute('data-ring', kind);
      ring.style.cssText = 'width:89px;height:89px;border-radius:50%;box-sizing:border-box;padding:3px;background:' +
        (kind === 'seen' ? SEEN_COLOR : kind === 'close' ? CLOSE_COLOR : UNSEEN_GRADIENT) + ';';
      var gap = doc.createElement('div');
      gap.style.cssText = 'width:100%;height:100%;border-radius:50%;box-sizing:border-box;padding:4.5px;background:rgb(var(--ig-primary-background, 0, 0, 0));';
      var img = doc.createElement('img');
      img.setAttribute('src', it.photo);
      img.setAttribute('alt', '');
      img.setAttribute('referrerpolicy', 'no-referrer');
      img.style.cssText = 'width:74px;height:74px;border-radius:50%;object-fit:cover;display:block;';
      gap.appendChild(img);
      ring.appendChild(gap);
      var name = doc.createElement('span');
      name.textContent = it.id;
      name.style.cssText = 'font-size:12px;max-width:89px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-top:4px;';
      cell.appendChild(ring);
      cell.appendChild(name);
      // 누르면 메인 화면이 /stories/<아이디>/ 로 이동한다(guard·url-policy는 DM 목록에서 시작했을 때만 허용).
      cell.style.cursor = 'pointer';
      cell.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        var w = doc.defaultView;
        if (w && ID_RE.test(it.id)) {
          // 넘기기용: 줄 순서와 "우리 줄에서 열었다" 표시를 저장한다(아이디는 로그에 남기지 않는다).
          try {
            w.sessionStorage.setItem('onlydm.storyOrder', JSON.stringify((listIds || []).slice()));
            w.sessionStorage.setItem('onlydm.storyFrom', '1');
          } catch (err) { /* 무시 */ }
        }
        if (w && ID_RE.test(it.id)) w.location.assign('/stories/' + it.id + '/');
      });
      row.appendChild(cell);
    });
    return row;
  }

  // 메모 블록: 메모 ul에서 위로 올라가다가, 부모에 (ul을 안 품고, 우리 줄이 아니고, 글자가 있는) 다른 자식이 생기는 첫 조상.
  // 글자 없는 형제(› 버튼 등)는 멈추지 않는다. 클래스명은 쓰지 않는다.
  function findMemoBlock(memo) {
    var el = memo;
    while (el && el.parentElement) {
      var p = el.parentElement;
      for (var c = p.firstElementChild; c; c = c.nextElementSibling) {
        if (c === el || c.id === ROW_ID || c.id === CARD_ID || c.contains(memo)) continue;
        if ((c.textContent || '').trim()) return el;
      }
      if (p === memo.ownerDocument.body) return null;
      el = p;
    }
    return null;
  }

  function install(win) {
    var ns = win.__onlydm = win.__onlydm || {};
    if (win.top !== win) return ns;
    if (ns._storytray) return ns;
    ns._storytray = true;
    var doc = win.document;
    var HTML = doc.documentElement;
    var items = [];
    var U = coreUtil(ns);
    var lastKey = '';

    function unmark() {
      var m = doc.querySelectorAll('[' + BLOCK_ATTR + ']');
      for (var i = 0; i < m.length; i++) m[i].removeAttribute(BLOCK_ATTR);
    }
    function ensureStyle() {
      if (doc.getElementById(STYLE_ID) || !doc.head) return;
      var st = doc.createElement('style');
      st.id = STYLE_ID;
      st.textContent = 'html[data-onlydm-tray=story] [' + BLOCK_ATTR + '],html[data-onlydm-tray=off] [' + BLOCK_ATTR + ']{display:none !important;}';
      doc.head.appendChild(st);
    }
    function removeRow() {
      unmark();
      var old = doc.getElementById(ROW_ID);
      if (old && old.parentNode) old.parentNode.removeChild(old);
      lastKey = '';
    }

    function render() {
      var mode = typeof ns.getTraySetting === 'function' ? ns.getTraySetting() : '';
      var inbox = HTML && HTML.getAttribute('data-onlydm-page') === 'inbox';
      var isOff = mode === 'off';
      if ((mode !== 'story' && !isOff) || !inbox || (!isOff && !items.length) || typeof ns.storySelector !== 'string') { removeRow(); return; }
      var memo;
      try { memo = doc.querySelector(ns.storySelector); } catch (e) { memo = null; }
      if (!memo || !memo.parentNode) { removeRow(); return; }
      var block = findMemoBlock(memo);
      if (!block || !block.parentNode) { removeRow(); return; }
      ensureStyle();
      if (!block.hasAttribute(BLOCK_ATTR)) { unmark(); block.setAttribute(BLOCK_ATTR, '1'); }
      if (isOff) {
        var stale = doc.getElementById(ROW_ID);
        if (stale && stale.parentNode) stale.parentNode.removeChild(stale);
        lastKey = '';
        return;
      }
      var key = JSON.stringify(items);
      var cur = doc.getElementById(ROW_ID);
      if (cur && lastKey === key && cur.nextSibling === block) return;
      if (cur && cur.parentNode) cur.parentNode.removeChild(cur);
      block.parentNode.insertBefore(buildRow(doc, items, items.map(function (x) { return x.id; })), block);
      lastKey = key;
    }

    var schedule = U.debounce(win, render, 200);

    ns.setStoryTray = function (data) {
      items = validate(data);
      render();
    };
    ns.renderStoryTray = render;
    ns.findMemoBlock = findMemoBlock;

    U.observeDom(win, HTML, schedule, {
      childList: true, subtree: true, attributes: true, attributeFilter: ['data-onlydm-page', 'data-onlydm-tray']
    });
    return ns;
  }

  var api = { install: install, validate: validate, isPhotoUrl: isPhotoUrl, ROW_ID: ROW_ID, findMemoBlock: findMemoBlock };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root && typeof root === 'object') install(root);
})(typeof window !== 'undefined' ? window : undefined);
