(function (root) {
  'use strict';

  // 숨은 웹뷰(읽기 모드)에서만 쓴다. 번들(bundle-order.json)에는 넣지 않는다: guard 등 다른 모듈 없이 홈 화면의 스토리 줄만 읽는다.
  // 선택자(항목)는 원격 규칙 storyItem으로 바꿀 수 있다. 클래스명은 쓰지 않고 역할·라벨·구조로 찾는다.
  var DEFAULT_ITEM = '[role="button"][aria-label]:has(canvas)';
  var ID_RE = /^[A-Za-z0-9._]{1,30}$/;
  var DEFAULT_LABEL = '님의 스토리';
  var DEFAULT_UNSEEN = '확인하지 않음';
  var MAX = 30;
  var EMPTY_MS = 5000;

  // 테두리 canvas 위쪽 가장자리 가운데 근처 한 점을 읽어 초록(친한 친구)이면 true. 읽기 실패·투명이면 false.
  function isClose(el) {
    try {
      var cv = el.querySelector('canvas');
      if (!cv || !cv.width || !cv.height) return false;
      var ctx = cv.getContext('2d');
      if (!ctx) return false;
      var w = cv.width, h = cv.height;
      var xs = [Math.floor(w / 2), Math.floor(w / 2) - 4, Math.floor(w / 2) + 4];
      var ys = [3, 5, 7, 2];
      for (var yi = 0; yi < ys.length; yi++) {
        for (var xi = 0; xi < xs.length; xi++) {
          var x = Math.max(0, Math.min(w - 1, xs[xi])), y = Math.min(h - 1, ys[yi]);
          var d = ctx.getImageData(x, y, 1, 1).data;
          if (d[3] < 128) continue;
          return d[1] > 120 && d[0] < 100 && d[2] < 120 && d[1] - d[0] > 60 && d[1] - d[2] > 60;
        }
      }
    } catch (e) { /* 일반으로 */ }
    return false;
  }

  // doc에서 항목을 읽어 [{id, photo, unseen, close}]을 돌려준다(없으면 빈 배열).
  // opts(선택): { label: 아이디 뒤에 오는 문구, unseen: 안 봄 표시 문구 }
  function read(doc, selector, opts) {
    opts = opts || {};
    var suffix = opts.label || DEFAULT_LABEL;
    var unseenText = opts.unseen || DEFAULT_UNSEEN;
    var nodes;
    try { nodes = doc.querySelectorAll(selector || DEFAULT_ITEM); } catch (e) { nodes = []; }
    var out = [], seen = {};
    for (var i = 0; i < nodes.length && out.length < MAX; i++) {
      var el = nodes[i];
      var label = el.getAttribute('aria-label') || '';
      var at = label.indexOf(suffix);
      var id = at > 0 ? label.slice(0, at).trim() : '';
      var img = el.querySelector('img');
      var photo = img ? (img.getAttribute('src') || '') : '';
      if (!ID_RE.test(id) || !photo || seen[id]) continue;
      seen[id] = true;
      out.push({ id: id, photo: photo, unseen: label.indexOf(unseenText) >= 0, close: isClose(el) });
    }
    return out;
  }

  // 원격 규칙(데이터만)에서 선택자·문구를 읽는다. 없거나 틀리면 내장값.
  function remoteOpts(win) {
    var out = { selector: DEFAULT_ITEM, label: DEFAULT_LABEL, unseen: DEFAULT_UNSEEN };
    var rr;
    try { rr = JSON.parse(win.__onlydmRemoteRules); } catch (e) { return out; }
    if (!rr || typeof rr !== 'object') return out;
    function text(v) { return typeof v === 'string' && v && v.length <= 200 && !/[\u0000-\u001f"\\]/.test(v) ? v : null; }
    var s = rr.storyItem;
    if (typeof s === 'string' && s && s.length <= 200 && !/[{}<>;]/.test(s)) {
      try { win.document.querySelector(s); out.selector = s; } catch (e) { /* 내장 선택자 */ }
    }
    out.label = text(rr.storyLabel) || DEFAULT_LABEL;
    out.unseen = text(rr.storyUnseen) || DEFAULT_UNSEEN;
    return out;
  }

  // 앱이 주기적으로 부른다. 항목이 있으면 JSON 문자열, 홈이 다 불러와졌는데(complete + main) 항목이 없으면 "[]"(스토리 0개),
  // 아직 불러오는 중이면 null.
  function install(win) {
    win.__onlydmReadStories = function () {
      var o = remoteOpts(win);
      var doc = win.document;
      var list = read(doc, o.selector, o);
      if (list.length) { win.__onlydmEmptySince = null; return JSON.stringify(list); }
      var loaded = doc.readyState === 'complete' && !!doc.querySelector('main');
      if (!loaded) { win.__onlydmEmptySince = null; return null; }
      // SPA라 main이 먼저 생기고 줄은 나중에 그려진다: 빈 상태가 EMPTY_MS 동안 이어져야 "[]".
      var now = Date.now();
      if (!win.__onlydmEmptySince) win.__onlydmEmptySince = now;
      return now - win.__onlydmEmptySince >= EMPTY_MS ? '[]' : null;
    };
  }

  var api = { read: read, install: install, DEFAULT_ITEM: DEFAULT_ITEM };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root && typeof root === 'object') install(root);
})(typeof window !== 'undefined' ? window : undefined);
