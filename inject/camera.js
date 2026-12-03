(function (root) {
  'use strict';

  const CAMERA_KO = '카메라';
  const CAMERA_EN = 'Camera';
  const MARK = 'data-onlydm-camera';

  function cameraLabel(doc) {
    const lang = String((doc.documentElement && doc.documentElement.getAttribute('lang')) || '').toLowerCase();
    return lang.indexOf('ko') === 0 ? CAMERA_KO : CAMERA_EN;
  }

  // core.js의 공용 도우미(번들에서는 ns.util, 단독 실행 테스트에서는 require)
  function coreUtil(ns) {
    if (ns.util) return ns.util;
    return typeof module !== 'undefined' && module.exports ? require('./core.js').util : null;
  }

  function install(win) {
    const ns = win.__onlydm = win.__onlydm || {};
    if (win.top !== win) return ns;
    if (ns._camera) return ns;
    ns._camera = true;
    const doc = win.document;
    const U = coreUtil(ns);

    const CSS = '[' + MARK + ']{display:flex;align-items:center;justify-content:center;flex:0 0 auto;width:32px;height:32px;' +
      'border-radius:50%;background:#0095F6;color:#FFFFFF;margin:0 8px 6px -4px;align-self:flex-end;cursor:pointer;}\n' +
      '[' + MARK + '] svg{width:19px;height:19px;}';

    function ensureStyle() { U.addStyle(doc, 'onlydm-camera-style', CSS); }

    const INPUT_MARK = 'data-onlydm-camera-input';

    function pasteFiles(files, row) {
      if (!files || !files.length) return false;
      if (typeof win.DataTransfer !== 'function' || typeof win.ClipboardEvent !== 'function') return false;
      try {
        const box = row && row.querySelector('[role=textbox][contenteditable]');
        if (!box) return false;
        const dt = new win.DataTransfer();
        for (let i = 0; i < files.length; i++) dt.items.add(files[i]);
        if (typeof box.focus === 'function') box.focus();
        box.dispatchEvent(new win.ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
        return true;
      } catch (e) { return false; }
    }

    function hiddenInput() {
      let input = doc.querySelector('input[' + INPUT_MARK + ']');
      if (input) return input;
      input = doc.createElement('input');
      input.type = 'file';
      input.setAttribute(INPUT_MARK, '1');
      input.setAttribute('accept', 'image/*');
      input.setAttribute('capture', 'environment');
      input.style.display = 'none';
      input.addEventListener('change', function () {
        const cam = doc.querySelector('[' + MARK + ']');
        const files = input.files ? Array.from(input.files) : [];
        if (files.length) pasteFiles(files, cam && cam.parentNode);
        try { input.value = ''; } catch (e) {}
      });
      (doc.body || doc.documentElement).appendChild(input);
      return input;
    }

    function openCamera() {
      const cam = doc.querySelector('[' + MARK + ']');
      const row = cam && cam.parentNode;
      const input = row && row.querySelector('input[type=file]');
      if (input) {
        input.setAttribute('capture', 'environment');
        try { input.click(); } finally { input.removeAttribute('capture'); }
        return true;
      }
      if (!cam || !doc.body) return false;
      hiddenInput().click();
      return true;
    }

    function makeButton() {
      const label = cameraLabel(doc);
      const b = doc.createElement('div');
      b.setAttribute('role', 'button');
      b.setAttribute('tabindex', '0');
      b.setAttribute(MARK, '1');
      b.setAttribute('aria-label', label);
      b.innerHTML = '<svg aria-label="' + label + '" width="19" height="19" viewBox="0 0 24 24" fill="none" ' +
        'stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
        '<path d="M3 8a2 2 0 0 1 2-2h2l1.5-2h7L17 6h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>' +
        '<circle cx="12" cy="13" r="3.5"/></svg>';
      b.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); openCamera(); });
      b.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openCamera(); }
      });
      return b;
    }

    function scan() {
      if (!doc.body || !doc.documentElement) return;
      if (doc.documentElement.getAttribute('data-onlydm-page') !== 'thread') return;
      const boxes = doc.querySelectorAll('[role=textbox][contenteditable]');
      for (let i = 0; i < boxes.length; i++) {
        const col = boxes[i].parentNode;
        const row = col && col.parentNode;
        if (!row || row === doc.body) continue;
        const existing = row.querySelector(':scope > [' + MARK + ']');
        if (existing && row.firstElementChild === existing) continue;
        ensureStyle();
        if (existing) row.removeChild(existing);
        row.insertBefore(makeButton(), row.firstChild);
      }
    }

    let timer = null;
    function schedule() {
      if (timer) return;
      timer = win.setTimeout(function () { timer = null; scan(); }, 200);
    }

    if (typeof win.MutationObserver === 'function' && doc.documentElement) {
      new win.MutationObserver(schedule).observe(doc.documentElement, { childList: true, subtree: true });
    }
    schedule();

    ns.scanCamera = scan;
    ns.openCamera = openCamera;
    return ns;
  }

  const api = { install: install };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }

  if (root && typeof root === 'object') {
    install(root);
  }
})(typeof window !== 'undefined' ? window : undefined);
