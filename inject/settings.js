(function (root) {
  'use strict';

  var KEY = 'onlydm.sharePreview';
  var STORY_KEY = 'onlydm.showStories';
  var STORY_ATTR = 'data-onlydm-story-show';
  var BTN_ID = 'onlydm-settings-button';
  var DLG_ID = 'onlydm-settings-dialog';
  var STYLE_ID = 'onlydm-settings-style';

  var TEXT = {
    ko: {
      settings: '설정', stories: '스토리 줄 보기', preview: '공유 카드 미리보기', close: '닫기',
      notify: '새 메시지 알림', open: '열기', verify: '확인하기', done: '됨', notDone: '안 됨',
      checkListener: '알림 접근 허용', checkApp: 'OnlyDM 알림 권한', checkBatApp: 'OnlyDM 배터리 제한 없음', checkBatChrome: 'Chrome 배터리 제한 없음',
      checkChannel: 'Chrome 인스타 알림 무음', checkChrome: 'Chrome에서 인스타 로그인·알림 허용',
      neverSeen: '아직 Chrome 인스타 알림을 받은 적 없음',
      unavailable: '이 기기에서는 앱 설정 연결을 쓸 수 없어요'
    },
    en: {
      settings: 'Settings', stories: 'Show stories row', preview: 'Share card preview', close: 'Close',
      notify: 'New message notifications', open: 'Open', verify: 'Check', done: 'Done', notDone: 'Not yet',
      checkListener: 'Allow notification access', checkApp: 'OnlyDM notification permission', checkBatApp: 'OnlyDM battery unrestricted', checkBatChrome: 'Chrome battery unrestricted',
      checkChannel: 'Chrome Instagram notifications silent', checkChrome: 'Log in to Instagram in Chrome and allow notifications',
      neverSeen: 'No Chrome Instagram notification received yet',
      unavailable: 'App settings link is not available on this device'
    }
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

    function readStory() {
      try { return win.localStorage.getItem(STORY_KEY) === '1'; } catch (e) { return false; }
    }
    function setStory(on) {
      try { win.localStorage.setItem(STORY_KEY, on ? '1' : '0'); } catch (e) {}
      if (!HTML) return;
      if (on) HTML.setAttribute(STORY_ATTR, '1'); else HTML.removeAttribute(STORY_ATTR);
    }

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

    // ---- 새 메시지 알림 (네이티브 다리) ----
    var lastStatus = null;
    var bridgeHooked = false;

    function bridge() { return win.onlydmNative || null; }
    function send(obj) {
      var b = bridge();
      if (!b || typeof b.postMessage !== 'function') return;
      try { b.postMessage(JSON.stringify(obj)); } catch (e) {}
    }
    function requestStatus() { send({ cmd: 'status' }); }

    function onBridgeMessage(ev) {
      var data = ev && ev.data;
      if (typeof data === 'string') { try { data = JSON.parse(data); } catch (e) { return; } }
      if (!data || typeof data !== 'object') return;
      lastStatus = data;
      renderStatus();
    }
    function hookBridge() {
      var b = bridge();
      if (!b || bridgeHooked) return;
      bridgeHooked = true;
      if (typeof b.addEventListener === 'function') b.addEventListener('message', onBridgeMessage);
      else b.onmessage = onBridgeMessage;
    }

    var ROWS = [
      { target: 'listener', key: 'listenerGranted', label: 'checkListener' },
      { target: 'appNotif', key: 'appNotifGranted', label: 'checkApp' },
      { target: 'chromeChannel', key: 'chromeChannelSeen', label: 'checkChannel', confirm: true },
      { target: 'chromeInstagram', key: 'chromeChannelSeen', label: 'checkChrome' },
      { target: 'batteryApp', key: 'batteryAppUnrestricted', label: 'checkBatApp' },
      { target: 'batteryChrome', key: 'batteryChromeUnrestricted', label: 'checkBatChrome' }
    ];

    function buildNotifySection(tx) {
      var sec = doc.createElement('div');
      sec.setAttribute('data-onlydm-notify', '1');
      var h = doc.createElement('div');
      h.textContent = tx.notify;
      h.style.fontWeight = 'bold';
      h.style.marginTop = '8px';
      sec.appendChild(h);
      var available = !!bridge();
      var row = doc.createElement('div');
      row.setAttribute('data-onlydm-row', '1');
      var label = doc.createElement('span');
      label.textContent = tx.notify;
      var sw = doc.createElement('button');
      sw.type = 'button';
      sw.id = 'onlydm-notify-toggle';
      sw.setAttribute('role', 'switch');
      sw.setAttribute('aria-label', tx.notify);
      sw.setAttribute('aria-checked', 'false');
      sw.addEventListener('click', function (e) {
        e.stopPropagation();
        if (sw.disabled) return;
        var next = sw.getAttribute('aria-checked') !== 'true';
        sw.setAttribute('aria-checked', next ? 'true' : 'false');
        if (lastStatus) lastStatus.notifyEnabled = next;
        send({ cmd: 'setNotify', on: next });
      });
      row.appendChild(label);
      row.appendChild(sw);
      sec.appendChild(row);
      ROWS.forEach(function (r, i) {
        var rw = doc.createElement('div');
        rw.setAttribute('data-onlydm-row', '1');
        rw.setAttribute('data-onlydm-check', r.target);
        var txt = doc.createElement('span');
        var name = doc.createElement('span');
        name.textContent = (i + 1) + '. ' + tx[r.label];
        var state = doc.createElement('span');
        state.setAttribute('data-onlydm-state', '1');
        state.style.display = 'block';
        state.style.fontSize = '12px';
        txt.appendChild(name);
        txt.appendChild(state);
        var btn = doc.createElement('button');
        btn.type = 'button';
        btn.setAttribute('data-onlydm-open', r.target);
        btn.textContent = r.confirm ? tx.verify : tx.open;
        btn.addEventListener('click', function (e) {
          e.stopPropagation();
          if (btn.disabled) return;
          send({ cmd: 'open', target: r.target });
        });
        rw.appendChild(txt);
        rw.appendChild(btn);
        sec.appendChild(rw);
      });
      var note = doc.createElement('div');
      note.setAttribute('data-onlydm-note', '1');
      note.style.fontSize = '12px';
      sec.appendChild(note);
      if (!available) {
        sw.disabled = true;
        var bs = sec.querySelectorAll('[data-onlydm-open]');
        for (var i = 0; i < bs.length; i++) bs[i].disabled = true;
        note.textContent = tx.unavailable;
      }
      return sec;
    }

    function renderStatus() {
      var d = doc.getElementById(DLG_ID);
      if (!d || !lastStatus) return;
      var tx = t();
      var s = lastStatus;
      var sw = d.querySelector('#onlydm-notify-toggle');
      if (sw) sw.setAttribute('aria-checked', s.notifyEnabled === false ? 'false' : 'true');
      ROWS.forEach(function (r) {
        var rw = d.querySelector('[data-onlydm-check="' + r.target + '"]');
        if (!rw) return;
        var st = rw.querySelector('[data-onlydm-state]');
        var done = !!s[r.key];
        rw.setAttribute('data-onlydm-done', done ? '1' : '0');
        var msg = done ? tx.done : tx.notDone;
        if (r.key === 'chromeChannelSeen' && !done) msg += ' · ' + tx.neverSeen;
        st.textContent = msg;
      });
    }

    function refreshNotifyStatus() {
      if (doc.getElementById(DLG_ID)) requestStatus();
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
      var row2 = doc.createElement('div');
      row2.setAttribute('data-onlydm-row', '1');
      var label2 = doc.createElement('span');
      label2.textContent = tx.stories;
      var sw2 = doc.createElement('button');
      sw2.type = 'button';
      sw2.id = 'onlydm-story-toggle';
      sw2.setAttribute('role', 'switch');
      sw2.setAttribute('aria-label', tx.stories);
      sw2.setAttribute('aria-checked', readStory() ? 'true' : 'false');
      sw2.addEventListener('click', function (e) {
        e.stopPropagation();
        var next = sw2.getAttribute('aria-checked') !== 'true';
        sw2.setAttribute('aria-checked', next ? 'true' : 'false');
        setStory(next);
      });
      row2.appendChild(label2);
      row2.appendChild(sw2);
      var close = doc.createElement('button');
      close.type = 'button';
      close.setAttribute('data-onlydm-close', '1');
      close.textContent = tx.close;
      close.addEventListener('click', function (e) { e.stopPropagation(); closeDialog(); });
      panel.appendChild(row);
      panel.appendChild(row2);
      panel.appendChild(buildNotifySection(tx));
      panel.appendChild(close);
      panel.addEventListener('click', function (e) { e.stopPropagation(); });
      d.appendChild(panel);
      d.addEventListener('click', closeDialog);
      doc.body.appendChild(d);
      hookBridge();
      if (lastStatus) renderStatus();
      requestStatus();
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
    setStory(readStory());

    if (typeof win.MutationObserver === 'function' && HTML) {
      new win.MutationObserver(schedule).observe(HTML, {
        childList: true, subtree: true, attributes: true, attributeFilter: ['data-onlydm-page']
      });
    }
    schedule();

    ns.refreshNotifyStatus = refreshNotifyStatus;
    ns.scanSettings = scan;
    ns.setSharePreviewSetting = setPreview;
    ns.setStorySetting = setStory;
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
