(function (root) {
  'use strict';

  var KEY = 'onlydm.sharePreview';
  var BTN_ID = 'onlydm-settings-button';
  var DLG_ID = 'onlydm-settings-dialog';
  var STYLE_ID = 'onlydm-settings-style';

  var TEXT = {
    ko: { settings: '설정', preview: '공유 카드 미리보기', close: '닫기' },
    en: { settings: 'Settings', preview: 'Share card preview', close: 'Close' }
  };

  function install(win) {
    var ns = win.__onlydm = win.__onlydm || {};
    if (win.top !== win) return ns;
    if (ns._settings) return ns;
    ns._settings = true;
    var doc = win.document;
    var HTML = doc.documentElement;

    function t() {
      var lang = String((HTML && HTML.getAttribute('lang')) || '').toLowerCase();
      return lang.indexOf('ko') === 0 ? TEXT.ko : TEXT.en;
    }

    function readPreview() {
      try { return win.localStorage.getItem(KEY) === '1'; } catch (e) { return false; }
    }
    function writePreview(on) {
      try { win.localStorage.setItem(KEY, on ? '1' : '0'); } catch (e) {}
    }
    function applyPreview(on) {
      if (typeof ns.setSharePreview === 'function') ns.setSharePreview(on);
      else if (HTML) { if (on) HTML.setAttribute('data-onlydm-share-preview', '1'); else HTML.removeAttribute('data-onlydm-share-preview'); }
      if (typeof ns.refreshShareCards === 'function') ns.refreshShareCards();
    }
    function setPreview(on) { writePreview(!!on); applyPreview(!!on); }

    var CSS = '#' + BTN_ID + '{position:fixed;right:16px;bottom:16px;width:40px;height:40px;border-radius:50%;' +
      'display:flex;align-items:center;justify-content:center;background:#0095F6;color:#FFFFFF;cursor:pointer;z-index:2147483000;}\n' +
      '#' + BTN_ID + ' svg{width:22px;height:22px;}\n' +
      '#' + DLG_ID + '{position:fixed;left:0;top:0;right:0;bottom:0;background:rgba(0,0,0,.6);display:flex;' +
      'align-items:center;justify-content:center;z-index:2147483001;}\n' +
      '#' + DLG_ID + ' [data-onlydm-panel]{background:#262626;color:#FFFFFF;border-radius:12px;padding:16px;min-width:260px;max-width:90%;font-size:15px;}\n' +
      '#' + DLG_ID + ' [data-onlydm-row]{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:8px 0;}\n' +
      '#' + DLG_ID + ' [role=switch]{width:44px;height:26px;border-radius:13px;border:0;background:#555;cursor:pointer;padding:0;}\n' +
      '#' + DLG_ID + ' [role=switch][aria-checked=true]{background:#0095F6;}\n' +
      '#' + DLG_ID + ' [data-onlydm-close]{margin-top:8px;width:100%;padding:8px;border:0;border-radius:8px;background:#363636;color:#FFFFFF;cursor:pointer;}';

    function ensureStyle() {
      if (doc.getElementById(STYLE_ID)) return;
      var host = doc.head || doc.documentElement;
      if (!host) return;
      var st = doc.createElement('style');
      st.id = STYLE_ID;
      st.textContent = CSS;
      host.appendChild(st);
    }

    function closeDialog() {
      var d = doc.getElementById(DLG_ID);
      if (d && d.parentNode) d.parentNode.removeChild(d);
    }

    function openDialog() {
      if (doc.getElementById(DLG_ID) || !doc.body) return;
      ensureStyle();
      var tx = t();
      var d = doc.createElement('div');
      d.id = DLG_ID;
      d.setAttribute('role', 'dialog');
      d.setAttribute('aria-modal', 'true');
      d.setAttribute('aria-label', tx.settings);
      var panel = doc.createElement('div');
      panel.setAttribute('data-onlydm-panel', '1');
      var row = doc.createElement('div');
      row.setAttribute('data-onlydm-row', '1');
      var label = doc.createElement('span');
      label.textContent = tx.preview;
      var sw = doc.createElement('button');
      sw.type = 'button';
      sw.id = 'onlydm-share-preview-toggle';
      sw.setAttribute('role', 'switch');
      sw.setAttribute('aria-label', tx.preview);
      sw.setAttribute('aria-checked', readPreview() ? 'true' : 'false');
      sw.addEventListener('click', function (e) {
        e.stopPropagation();
        var next = sw.getAttribute('aria-checked') !== 'true';
        sw.setAttribute('aria-checked', next ? 'true' : 'false');
        setPreview(next);
      });
      row.appendChild(label);
      row.appendChild(sw);
      var close = doc.createElement('button');
      close.type = 'button';
      close.setAttribute('data-onlydm-close', '1');
      close.textContent = tx.close;
      close.addEventListener('click', function (e) { e.stopPropagation(); closeDialog(); });
      panel.appendChild(row);
      panel.appendChild(close);
      panel.addEventListener('click', function (e) { e.stopPropagation(); });
      d.appendChild(panel);
      d.addEventListener('click', closeDialog);
      doc.body.appendChild(d);
    }

    function makeButton() {
      var b = doc.createElement('div');
      b.id = BTN_ID;
      b.setAttribute('role', 'button');
      b.setAttribute('tabindex', '0');
      b.setAttribute('aria-label', t().settings);
      b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
        'stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/>' +
        '<path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/></svg>';
      b.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); openDialog(); });
      b.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDialog(); }
      });
      return b;
    }

    function scan() {
      if (!doc.body || !HTML) return;
      var existing = doc.getElementById(BTN_ID);
      if (HTML.getAttribute('data-onlydm-page') !== 'inbox') {
        if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
        closeDialog();
        return;
      }
      if (existing) return;
      ensureStyle();
      doc.body.appendChild(makeButton());
    }

    var timer = null;
    function schedule() {
      if (timer) return;
      timer = win.setTimeout(function () { timer = null; scan(); }, 200);
    }

    applyPreview(readPreview());

    if (typeof win.MutationObserver === 'function' && HTML) {
      new win.MutationObserver(schedule).observe(HTML, {
        childList: true, subtree: true, attributes: true, attributeFilter: ['data-onlydm-page']
      });
    }
    schedule();

    ns.scanSettings = scan;
    ns.setSharePreviewSetting = setPreview;
    return ns;
  }

  var api = { install: install, KEY: KEY };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }

  if (root && typeof root === 'object') {
    install(root);
  }
})(typeof window !== 'undefined' ? window : undefined);
