(function (root) {
  'use strict';

  // 새 메시지 화면: 소프트 키보드로 뷰포트가 줄면 인스타그램이 입력창 blur()를 불러 키보드가 닫힌다.
  // 사용자가 방금 그 입력창을 눌렀고 방금 크기 변경이 있었을 때만 그 blur()를 무시한다.
  var POINTER_MS = 1000;
  var RESIZE_MS = 500;
  var TEXTBOX_SEL = '[role=textbox][contenteditable]';

  // core.js의 공용 도우미(번들에서는 ns.util, 단독 실행 테스트에서는 require)
  function coreUtil(ns) {
    if (ns.util) return ns.util;
    return typeof module !== 'undefined' && module.exports ? require('./core.js').util : null;
  }

  function isDirectPath(win) {
    var p = String(win.location && win.location.pathname || '');
    return p === '/direct' || p.indexOf('/direct/') === 0;
  }

  function findTextbox(target) {
    var el = target && target.nodeType === 3 ? target.parentNode : target;
    if (!el || typeof el.closest !== 'function') return null;
    var box = el.closest(TEXTBOX_SEL);
    if (!box || box.getAttribute('contenteditable') === 'false') return null;
    return box;
  }

  function applyEnterKeyHint(box) {
    if (!box || box.getAttribute('contenteditable') === 'false') return;
    if (box.getAttribute('enterkeyhint') !== 'enter') {
      box.setAttribute('enterkeyhint', 'enter');
    }
  }

  function install(win) {
    var ns = win.__onlydm = win.__onlydm || {};
    if (win.top !== win) return ns;
    if (ns._keyboard) return ns;
    ns._keyboard = true;
    var doc = win.document;
    var U = coreUtil(ns);
    var lastPointer = { el: null, t: -1e9 };
    var lastResize = -1e9;
    function now() { return Date.now(); }

    function findLexicalCommand(editor, type) {
      var cmds = editor && editor._commands;
      if (!cmds || typeof cmds.forEach !== 'function') return null;
      var found = null;
      cmds.forEach(function (_val, cmd) {
        if (!found && cmd && cmd.type === type) found = cmd;
      });
      return found;
    }

    function dispatchLexicalLineBreak(box) {
      var editor = box && box.__lexicalEditor;
      if (!editor || typeof editor.dispatchCommand !== 'function') return false;
      var cmd = findLexicalCommand(editor, 'INSERT_LINE_BREAK_COMMAND');
      if (!cmd) return false;
      try {
        editor.dispatchCommand(cmd, false);
        return true;
      } catch (e) {
        return false;
      }
    }

    function insertNewline(box) {
      if (typeof box.focus === 'function' && doc.activeElement !== box) box.focus();
      if (dispatchLexicalLineBreak(box)) return;
      if (typeof doc.execCommand === 'function') {
        try { doc.execCommand('insertLineBreak', false, null); } catch (e) {}
        return;
      }
      if (typeof win.InputEvent === 'function') {
        try {
          box.dispatchEvent(new win.InputEvent('beforeinput', {
            bubbles: true,
            cancelable: true,
            inputType: 'insertLineBreak'
          }));
        } catch (e) {}
      }
    }

    // /direct/ 대화 입력창에서 Enter는 줄바꿈만 넣고 인스타 전송 핸들러에 닿지 않게 한다.
    function onKeyDown(e) {
      if (e.isTrusted === false && !ns._keyboardTest) return;
      if (e.key !== 'Enter' && e.keyCode !== 13) return;
      if (e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.isComposing || e.keyCode === 229) return;
      if (!isDirectPath(win)) return;
      var box = findTextbox(e.target);
      if (!box) return;
      applyEnterKeyHint(box);
      e.preventDefault();
      e.stopPropagation();
      if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
      insertNewline(box);
    }
    win.addEventListener('keydown', onKeyDown, true);

    // 한국어 IME(한글 조합)에서는 keydown Enter 없이 compositionend 후 input(insertLineBreak)만 온다.
    // Lexical/인스타 핸들러를 막고 MutationObserver 복구 뒤 Lexical 줄바꿈 명령을 보낸다.
    function onInput(e) {
      if (e.isTrusted === false && !ns._keyboardTest) return;
      if (e.inputType !== 'insertLineBreak' && e.inputType !== 'insertParagraph') return;
      if (!isDirectPath(win)) return;
      var box = findTextbox(e.target);
      if (!box) return;
      applyEnterKeyHint(box);
      e.stopPropagation();
      if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
      win.setTimeout(function () {
        dispatchLexicalLineBreak(box);
      }, 0);
    }
    win.addEventListener('input', onInput, true);

    function scan() {
      if (!isDirectPath(win) || !doc.body) return;
      var boxes = doc.querySelectorAll(TEXTBOX_SEL);
      for (var i = 0; i < boxes.length; i++) applyEnterKeyHint(boxes[i]);
    }

    var scheduleScan = U.debounce(win, scan, 200);
    U.observeDom(win, doc.documentElement, scheduleScan);
    if (U && typeof U.onNav === 'function') U.onNav(win, scan);
    scan();
    ns.scanKeyboard = scan;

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
