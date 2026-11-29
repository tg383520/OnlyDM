(function (root) {
  'use strict';

  var PHOTO_LABELS = ['사진 또는 동영상 추가', 'Add photo or video'];
  var CAMERA_KO = '카메라';
  var CAMERA_EN = 'Camera';
  var MARK = 'data-onlydm-camera';

  function cameraLabel(doc) {
    var lang = String((doc.documentElement && doc.documentElement.getAttribute('lang')) || '').toLowerCase();
    return lang.indexOf('ko') === 0 ? CAMERA_KO : CAMERA_EN;
  }

  function install(win) {
    var ns = win.__onlydm = win.__onlydm || {};
    if (win.top !== win) return ns;
    if (ns._camera) return ns;
    ns._camera = true;
    var doc = win.document;

    var CSS = '[' + MARK + ']{display:flex;align-items:center;justify-content:center;flex:0 0 auto;width:32px;height:32px;' +
      'border-radius:50%;background:#0095F6;color:#FFFFFF;margin:0 8px 0 -4px;cursor:pointer;}\n' +
      '[' + MARK + '] svg{width:19px;height:19px;}\n' +
      'div:not(:has(input[type=file])) > [' + MARK + ']{display:none !important;}';

    function ensureStyle() {
      if (doc.getElementById('onlydm-camera-style')) return;
      var host = doc.head || doc.documentElement;
      if (!host) return;
      var st = doc.createElement('style');
      st.id = 'onlydm-camera-style';
      st.textContent = CSS;
      host.appendChild(st);
    }

    function openCamera() {
      var cam = doc.querySelector('[' + MARK + ']');
      var row = cam && cam.parentNode;
      var input = row && row.querySelector('input[type=file]');
      if (!input) return false;
      input.setAttribute('capture', 'environment');
      try { input.click(); } finally { input.removeAttribute('capture'); }
      return true;
    }

    function makeButton() {
      var label = cameraLabel(doc);
      var b = doc.createElement('div');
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
      var boxes = doc.querySelectorAll('[role=textbox][contenteditable]');
      for (var i = 0; i < boxes.length; i++) {
        var col = boxes[i].parentNode;
        var row = col && col.parentNode;
        if (!row || row === doc.body) continue;
        var existing = row.querySelector(':scope > [' + MARK + ']');
        if (existing && row.firstElementChild === existing) continue;
        ensureStyle();
        if (existing) row.removeChild(existing);
        row.insertBefore(makeButton(), row.firstChild);
      }
    }

    var timer = null;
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

  var api = { install: install };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }

  if (root && typeof root === 'object') {
    install(root);
  }
})(typeof window !== 'undefined' ? window : undefined);
