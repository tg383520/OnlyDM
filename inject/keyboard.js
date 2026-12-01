(function (root) {
  'use strict';

  // 새 메시지 화면: 소프트 키보드로 뷰포트가 줄면 인스타그램이 입력창 blur()를 불러 키보드가 닫힌다.
  // 사용자가 방금 그 입력창을 눌렀고 방금 크기 변경이 있었을 때만 그 blur()를 무시한다.
  var POINTER_MS = 1000;
  var RESIZE_MS = 500;

  function install(win) {
    var ns = win.__onlydm = win.__onlydm || {};
    if (win.top !== win) return ns;
    if (ns._keyboard) return ns;
    ns._keyboard = true;
    var doc = win.document;
    var lastPointer = { el: null, t: -1e9 };
    var lastResize = -1e9;
    function now() { return Date.now(); }

    function onPointer(e) {
      if (e.isTrusted === false && !ns._keyboardTest) return;
      lastPointer = { el: e.target, t: now() };
    }
    doc.addEventListener('pointerdown', onPointer, true);
    doc.addEventListener('touchstart', onPointer, true);
    function onResize() { lastResize = now(); }
    win.addEventListener('resize', onResize);
    if (win.visualViewport && win.visualViewport.addEventListener) {
      win.visualViewport.addEventListener('resize', onResize);
    }

    var proto = win.HTMLElement && win.HTMLElement.prototype;
    var orig = proto && proto.blur;
    if (typeof orig !== 'function') return ns;
    proto.blur = function () {
      var t = now();
      if (String(win.location.pathname).indexOf('/direct/new') === 0 &&
          (this.tagName === 'INPUT' || this.tagName === 'TEXTAREA') &&
          doc.activeElement === this &&
          lastPointer.el === this && t - lastPointer.t <= POINTER_MS &&
          t - lastResize <= RESIZE_MS) {
        return undefined;
      }
      return orig.apply(this, arguments);
    };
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
