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
      settings: '설정', stories: '인스턴트 표시', preview: '공유된 릴스, 게시물 표시', close: '뒤로', secScreen: '화면', secNotify: '알림',
      notify: '새 메시지 알림', open: '열기', verify: '확인하기', done: '설정됨', notDone: '안 됨',
      checkListener: '알림 접근 허용', checkApp: 'OnlyDM 알림 권한', checkBatApp: 'OnlyDM 배터리 제한 해제', checkBatChrome: 'Chrome 배터리 제한 해제',
      checkChannel: 'Chrome 인스타 알림 무음', checkChrome: 'Chrome에서 인스타 로그인·알림 허용',
      neverSeen: '아직 Chrome 인스타 알림을 받은 적 없음',
      guide: "Chrome 알림이 두 번 울리지 않게, 열리는 화면에서 instagram.com 항목을 '무음'으로 바꾸세요.",
      unavailable: '이 기기에서는 앱 설정 연결을 쓸 수 없어요',
      safeReason: '인스타 화면이 바뀌어 일부 기능을 잠시 껐어요.'
    },
    en: {
      settings: 'Settings', stories: 'Show instants', preview: 'Show shared reels and posts', close: 'Back', secScreen: 'Display', secNotify: 'Notifications',
      notify: 'New message notifications', open: 'Open', verify: 'Check', done: 'Set', notDone: 'Not yet',
      checkListener: 'Allow notification access', checkApp: 'OnlyDM notification permission', checkBatApp: 'Release OnlyDM battery limit', checkBatChrome: 'Release Chrome battery limit',
      checkChannel: 'Chrome Instagram notifications silent', checkChrome: 'Log in to Instagram in Chrome and allow notifications',
      neverSeen: 'No Chrome Instagram notification received yet',
      guide: "So Chrome does not sound twice, set instagram.com to 'Silent' on the screen that opens.",
      unavailable: 'App settings link is not available on this device',
      safeReason: 'Instagram changed its page, so some features are paused.'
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

    var SCOPE = '#' + BTN_ID + ',#' + DLG_ID;
    var D = '#' + DLG_ID;
    var CSS = SCOPE + '{--bg:#FFFFFF;--surface:#EFEFEF;--text:#000000;--text-2:#737373;--border:#DBDBDB;--primary:#0095F6;--danger:#ED4956;}\n' +
      '@media (prefers-color-scheme: dark){' + SCOPE + '{--bg:#000000;--surface:#262626;--text:#F5F5F5;--text-2:#A8A8A8;--border:#363636;}}\n' +
      '#' + BTN_ID + '{position:relative;display:inline-flex;align-items:center;justify-content:center;background:none;color:currentColor;cursor:pointer;margin:0 8px;}\n' +
      'html[data-onlydm-page=inbox] [data-onlydm-hdr]{position:relative;}\n' +
      'html[data-onlydm-page=inbox] [data-onlydm-newmsg]{position:absolute;left:16px;top:50%;transform:translateY(-50%);margin:0;}\n' +
      'html[data-onlydm-page=inbox] [data-onlydm-title]{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);}\n' +
      'html[data-onlydm-page=inbox] #' + BTN_ID + '[data-onlydm-mode=header]{position:absolute;right:16px;top:50%;transform:translateY(-50%);width:24px;height:24px;margin:0;}\n' +
      '#' + BTN_ID + '[data-onlydm-mode=float]{position:fixed;right:16px;bottom:16px;width:32px;height:32px;margin:0;border-radius:50%;' +
      'background:var(--surface);color:var(--text-2);opacity:.85;z-index:2147483000;}\n' +
      'html[data-onlydm-safe] #' + BTN_ID + '::after{content:"";position:absolute;top:-1px;right:-1px;width:8px;height:8px;border-radius:50%;background:#F5A623;}\n' +
      D + ' [data-onlydm-safe-reason]{margin:8px 16px;padding:8px 12px;border-radius:8px;background:var(--surface);color:var(--text);font-size:13px;border-left:3px solid #F5A623;}\n' +
      D + '{position:fixed;left:0;top:0;right:0;bottom:0;background:var(--bg);color:var(--text);overflow-y:auto;z-index:2147483001;' +
      'font-family:-apple-system,Roboto,"Noto Sans KR",sans-serif;font-size:15px;line-height:1.35;}\n' +
      D + ' [data-onlydm-panel]{min-height:100%;box-sizing:border-box;}\n' +
      D + ' [data-onlydm-header]{display:flex;align-items:center;gap:8px;height:52px;padding:0 8px;font-size:16px;font-weight:700;}\n' +
      D + ' [data-onlydm-close]{width:44px;height:44px;border:0;background:transparent;color:var(--text);cursor:pointer;padding:0;display:flex;align-items:center;justify-content:center;}\n' +
      D + ' [data-onlydm-close] svg{width:24px;height:24px;}\n' +
      D + ' [data-onlydm-section]{padding:16px 16px 4px;font-size:12px;color:var(--text-2);}\n' +
      D + ' [data-onlydm-row]{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:8px 16px;min-height:52px;box-sizing:border-box;}\n' +
      D + ' [data-onlydm-state]{display:block;font-size:12px;color:var(--text-2);}\n' +
      D + ' [data-onlydm-done="0"] [data-onlydm-state]{color:var(--danger);}\n' +
      D + ' [data-onlydm-open]{border:0;border-radius:8px;padding:6px 14px;background:var(--surface);color:var(--text);cursor:pointer;font-size:14px;}\n' +
      D + ' [data-onlydm-open]:disabled{opacity:.5;cursor:default;}\n' +
      D + ' [data-onlydm-guide],' + D + ' [data-onlydm-note]{padding:0 16px 8px;font-size:12px;color:var(--text-2);}\n' +
      D + ' [role=switch]{position:relative;flex:none;width:44px;height:26px;border-radius:13px;border:0;background:var(--border);cursor:pointer;padding:0;}\n' +
      D + ' [role=switch]::after{content:"";position:absolute;top:3px;left:3px;width:20px;height:20px;border-radius:50%;background:#FFFFFF;}\n' +
      D + ' [role=switch][aria-checked=true]{background:var(--primary);}\n' +
      D + ' [role=switch][aria-checked=true]::after{left:21px;}\n' +
      D + ' [role=switch]:disabled{opacity:.5;cursor:default;}';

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
      h.textContent = tx.secNotify;
      h.setAttribute('data-onlydm-section', '1');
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
        if (r.target === 'chromeChannel') {
          var guide = doc.createElement('div');
          guide.setAttribute('data-onlydm-guide', '1');
          guide.textContent = tx.guide;
          sec.appendChild(guide);
        }
      });
      var note = doc.createElement('div');
      note.setAttribute('data-onlydm-note', '1');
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
      var header = doc.createElement('div');
      header.setAttribute('data-onlydm-header', '1');
      var close = doc.createElement('button');
      close.type = 'button';
      close.setAttribute('data-onlydm-close', '1');
      close.setAttribute('aria-label', tx.close);
      close.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
        'stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>';
      close.addEventListener('click', function (e) { e.stopPropagation(); closeDialog(); });
      var title = doc.createElement('span');
      title.textContent = tx.settings;
      header.appendChild(close);
      header.appendChild(title);
      var secScreen = doc.createElement('div');
      secScreen.setAttribute('data-onlydm-section', '1');
      secScreen.textContent = tx.secScreen;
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
      panel.appendChild(header);
      if (HTML && HTML.hasAttribute('data-onlydm-safe')) {
        var reason = doc.createElement('div');
        reason.setAttribute('data-onlydm-safe-reason', '1');
        reason.textContent = tx.safeReason;
        panel.appendChild(reason);
      }
      panel.appendChild(secScreen);
      panel.appendChild(row2);
      panel.appendChild(row);
      panel.appendChild(buildNotifySection(tx));
      panel.addEventListener('click', function (e) { e.stopPropagation(); });
      d.appendChild(panel);
      d.addEventListener('click', closeDialog);
      doc.body.appendChild(d);
      hookBridge();
      if (lastStatus) renderStatus();
      requestStatus();
    }

    var GEAR = 'M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z';
    var NEW_MSG = ['새로운 메시지', '새 메시지', '메시지 보내기', 'new message', 'send message'];
    // 머리줄의 새 메시지 아이콘을 찾아 {svg, anchor}를 돌려준다. 못 찾으면 null.
    function findHeaderAnchor() {
      var links = doc.querySelectorAll('a[href]');
      for (var j = 0; j < links.length; j++) {
        var href = String(links[j].getAttribute('href') || '');
        if (href !== '/direct/new/' && href !== 'https://www.instagram.com/direct/new/') continue;
        var lr = links[j].getBoundingClientRect ? links[j].getBoundingClientRect() : null;
        if (lr && lr.height > 0 && lr.top > 200) continue;
        if (links[j].parentNode && links[j] !== doc.body) {
          return withRow({ svg: links[j].querySelector('svg') || links[j], anchor: links[j] });
        }
      }
      var svgs = doc.querySelectorAll('svg[aria-label]');
      for (var i = 0; i < svgs.length; i++) {
        var label = String(svgs[i].getAttribute('aria-label') || '').toLowerCase();
        if (NEW_MSG.indexOf(label) < 0) continue;
        var r = svgs[i].getBoundingClientRect ? svgs[i].getBoundingClientRect() : null;
        if (r && r.height > 0 && r.top > 200) continue;
        var a = svgs[i].closest('[role=button],a,button') || svgs[i].parentNode;
        if (a && a.parentNode && a !== doc.body) return withRow({ svg: svgs[i], anchor: a });
      }
      return null;
    }

    // 링크에서 위로 올라가며 머리줄(너비가 화면 너비쯤, 높이 64 이하)을 찾는다.
    // 레이아웃이 없는 환경(전부 0)이면 링크의 부모를 머리줄로 본다. 측정되는데 없으면 null.
    function withRow(f) {
      var vw = win.innerWidth || (HTML && HTML.clientWidth) || 0;
      var measured = false;
      for (var n = f.anchor.parentNode; n && n !== doc.body && n !== HTML; n = n.parentNode) {
        var r = n.getBoundingClientRect ? n.getBoundingClientRect() : null;
        if (!r || !(r.width > 0)) continue;
        measured = true;
        if (vw > 0 && r.width >= vw * 0.9 && r.width <= vw * 1.1 && r.height > 0 && r.height <= 64) { f.row = n; return f; }
      }
      if (measured || !f.anchor.parentNode || f.anchor.parentNode === doc.body) return null;
      f.row = f.anchor.parentNode;
      return f;
    }

    function markHeader(f) {
      var row = f.row;
      var kids = row.children;
      var side = null;
      for (var i = 0; i < kids.length; i++) if (kids[i] === f.anchor || kids[i].contains(f.anchor)) side = kids[i];
      var rest = [];
      for (var k = 0; k < kids.length; k++) {
        if (kids[k] !== side && kids[k].id !== BTN_ID) rest.push(kids[k]);
      }
      var title = null;
      if (rest.length >= 2) {
        title = rest[rest.length - 1];
        for (var m = 1; m < rest.length; m++) if (String(rest[m].textContent || '').replace(/\s+/g, '') && !String(rest[m - 1].textContent || '').replace(/\s+/g, '')) title = rest[m];
      } else if (rest.length === 1 && String(rest[0].textContent || '').replace(/\s+/g, '')) title = rest[0];
      [['data-onlydm-hdr', row], ['data-onlydm-newmsg', f.anchor], ['data-onlydm-title', title]].forEach(function (p) {
        var olds = doc.querySelectorAll('[' + p[0] + ']');
        for (var q = 0; q < olds.length; q++) if (olds[q] !== p[1]) olds[q].removeAttribute(p[0]);
        if (p[1]) p[1].setAttribute(p[0], '1');
      });
    }

    function clearMarks() {
      ['data-onlydm-hdr', 'data-onlydm-newmsg', 'data-onlydm-title'].forEach(function (a) {
        var olds = doc.querySelectorAll('[' + a + ']');
        for (var q = 0; q < olds.length; q++) olds[q].removeAttribute(a);
      });
    }

    function makeButton(found) {
      var b = doc.createElement('div');
      b.id = BTN_ID;
      b.setAttribute('data-onlydm-mode', found ? 'header' : 'float');
      b.setAttribute('role', 'button');
      b.setAttribute('tabindex', '0');
      b.setAttribute('aria-label', t().settings);
      var w = (found && found.svg.getAttribute('width')) || '24';
      var h = (found && found.svg.getAttribute('height')) || w;
      b.innerHTML = '<svg width="' + (found ? w : 20) + '" height="' + (found ? h : 20) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
        'stroke-linecap="round" stroke-linejoin="round"><path d="' + GEAR + '"/><circle cx="12" cy="12" r="3"/></svg>';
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
        clearMarks();
        closeDialog();
        return;
      }
      var found = findHeaderAnchor();
      if (found) markHeader(found); else clearMarks();
      if (existing) {
        var mode = existing.getAttribute('data-onlydm-mode');
        if (found ? (mode === 'header' && existing.parentNode === found.row) : mode === 'float') return;
        if (existing.parentNode) existing.parentNode.removeChild(existing);
      }
      ensureStyle();
      if (found) found.row.appendChild(makeButton(found));
      else doc.body.appendChild(makeButton(null));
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
