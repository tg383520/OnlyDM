(function (root) {
  'use strict';

  // 원격 규칙은 데이터로만 쓴다(문자열·문자열 배열). 허용 키 밖은 버리고, 구조가 틀리면 전부 버려 내장 규칙을 쓴다.
  var MAX_STR = 200;
  var MAX_ITEMS = 8;
  // kind: sel = 선택자(querySelector 문법 검사), label = 속성값에 넣는 문구, text = 표시 문구
  var KEYS = {
    closeLabels: { list: true, kind: 'label' },
    backLabels: { list: true, kind: 'label' },
    shareArticle: { kind: 'sel' },
    shareReel: { kind: 'sel' },
    sharePost: { kind: 'sel' },
    storyTray: { kind: 'sel' },
    storyItem: { kind: 'sel' },
    storyLabel: { kind: 'label' },
    storyUnseen: { kind: 'label' },
    storyViewLabel: { kind: 'label' },
    storyCloseLabel: { kind: 'label' },
    textReelKo: { kind: 'text' },
    textReelEn: { kind: 'text' },
    textPostKo: { kind: 'text' },
    textPostEn: { kind: 'text' }
  };

  function okString(s, kind, doc) {
    if (typeof s !== 'string' || !s || s.length > MAX_STR) return false;
    if (/[\u0000-\u001f]/.test(s)) return false;
    if (kind === 'label' || kind === 'text') return !/["\\]/.test(s);
    if (/[{}<;,\\]/.test(s) || s.indexOf('/*') >= 0 || s.indexOf('*/') >= 0) return false;
    try { doc.querySelector(s); } catch (e) { return false; }
    return true;
  }

  // raw: 객체 또는 JSON 문자열. 반환: 검증을 통과한 키만 담은 객체(없으면 {}).
  function validate(raw, doc) {
    var obj = raw;
    if (typeof raw === 'string') {
      try { obj = JSON.parse(raw); } catch (e) { return {}; }
    }
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {};
    var out = {};
    Object.keys(obj).forEach(function (k) {
      if (!Object.prototype.hasOwnProperty.call(KEYS, k)) return;
      var spec = KEYS[k], v = obj[k];
      if (spec.list) {
        if (!Array.isArray(v) || !v.length || v.length > MAX_ITEMS) return;
        for (var i = 0; i < v.length; i++) if (!okString(v[i], spec.kind, doc)) return;
        out[k] = v.slice();
      } else if (okString(v, spec.kind, doc)) {
        out[k] = v;
      }
    });
    return out;
  }

  function install(win) {
    var ns = win.__onlydm = win.__onlydm || {};
    if (ns.remoteRules) return ns;
    ns.remoteRules = validate(win.__onlydmRemoteRules, win.document);
    return ns;
  }

  var api = { install: install, validate: validate, KEYS: KEYS };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }

  if (root && typeof root === 'object') {
    install(root);
  }
})(typeof window !== 'undefined' ? window : undefined);
