(function (root) {
  'use strict';

  // 제목 "(N) Instagram • 메시지" 에서 N을 읽는다. 없으면 0.
  function readUnreadFromTitle(title) {
    var m = /^\((\d+)\)\s/.exec(String(title == null ? '' : title));
    return m ? parseInt(m[1], 10) : 0;
  }

  var api = { readUnreadFromTitle: readUnreadFromTitle, initCount: 0 };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }

  if (root && typeof root === 'object') {
    var ns = root.__onlydm = root.__onlydm || {};
    if (ns._core) return; // 중복 주입 방지 (스크립트별 플래그)
    ns._core = true;
    ns.readUnreadFromTitle = readUnreadFromTitle;
    ns.initCount = (ns.initCount || 0) + 1;
  }
})(typeof window !== 'undefined' ? window : undefined);
