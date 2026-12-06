(function (root) {
  'use strict';

  var KEY = 'onlydm.sharePreview';
  var STORY_KEY = 'onlydm.showStories';
  var STORY_ATTR = 'data-onlydm-story-show';
  var BTN_ID = 'onlydm-settings-button';
  var DLG_ID = 'onlydm-settings-dialog';
  var STYLE_ID = 'onlydm-settings-style';
  var WIZ_ID = 'onlydm-wizard';
  var LOGIN_BACK_ID = 'onlydm-login-back';

  var TEXT = {
    ko: {
      settings: '설정', stories: '인스턴트 표시', preview: '공유된 릴스, 게시물 표시', close: '뒤로', secScreen: '화면', secNotify: '알림',
      notify: '새 메시지 알림', open: '열기', verify: '확인하기', done: '설정됨', notDone: '안 됨',
      checkListener: '알림 접근 허용', checkApp: 'OnlyDM 알림 권한', checkBatApp: 'OnlyDM 배터리 제한 해제', checkBatChrome: 'Chrome 배터리 제한 해제',
      checkChannel: 'Chrome 인스타 알림 무음', checkChrome: 'Chrome에서 인스타 로그인·알림 허용',
      firstNotif: '첫 알림이 오면 확인돼요', chromeGot: 'Chrome 알림 받음',
      channelWait: '첫 알림이 온 뒤 여기서 바로 instagram.com 알림 설정이 열려요.',
      guide: "Chrome 알림이 두 번 울리지 않게, 열리는 화면에서 instagram.com 항목을 '무음'으로 바꾸세요.",
      unavailable: '이 기기에서는 앱 설정 연결을 쓸 수 없어요',
      safeReason: '인스타 화면이 바뀌어 일부 기능을 잠시 껐어요.',
      rewizard: '설정 안내 다시 보기', loginBack: '설정 안내로 돌아가기', wzTitle: '첫 설정', wzTitles: ['OnlyDM 알림 켜기', 'Chrome에서 인스타 알림 켜기'], checkYourself: '직접 확인하세요', wzPrev: '이전', wzNext: '다음', wzFinish: '완료', wzSkip: '건너뛰기',
      wz1Desc: '새 메시지 알림을 받으려면 아래 항목을 차례로 허용하세요.',
      wz1Restricted: "허용 항목이 회색으로 막혀 있으면 '앱 정보'를 열고 오른쪽 위 ⋮ → '제한된 설정 허용'을 누른 뒤 다시 시도하세요.",
      wzAppInfo: '앱 정보 열기',
      wz1Btn: '켜기',
      wz2Desc: 'Chrome에서 인스타에 로그인하고 알림을 허용하세요.',
      wz2Hint: "로그인하면 DM 화면이 열리고 알림 허용 창이 떠요. '허용'을 누르세요. 창이 없으면 주소창 왼쪽 아이콘 → 권한 → 알림 허용. 다 했으면 Chrome 탭을 닫고 돌아오세요. instagram.com 탭을 열어 두면 알림이 오지 않아요.",
      secReliable: '더 안정적으로 받기',
      wzDisplayNote: '인스턴트와 공유된 릴스·게시물은 설정(톱니바퀴) → 화면에서 끌 수 있어요.'
    },
    en: {
      settings: 'Settings', stories: 'Show instants', preview: 'Show shared reels and posts', close: 'Back', secScreen: 'Display', secNotify: 'Notifications',
      notify: 'New message notifications', open: 'Open', verify: 'Check', done: 'Set', notDone: 'Not yet',
      checkListener: 'Allow notification access', checkApp: 'OnlyDM notification permission', checkBatApp: 'Release OnlyDM battery limit', checkBatChrome: 'Release Chrome battery limit',
      checkChannel: 'Chrome Instagram notifications silent', checkChrome: 'Log in to Instagram in Chrome and allow notifications',
      firstNotif: 'Confirmed after the first notification', chromeGot: 'Chrome notification received',
      channelWait: 'After the first notification arrives, the instagram.com notification settings open right here.',
      guide: "So Chrome does not sound twice, set instagram.com to 'Silent' on the screen that opens.",
      unavailable: 'App settings link is not available on this device',
      safeReason: 'Instagram changed its page, so some features are paused.',
      rewizard: 'Show setup guide again', loginBack: 'Back to setup guide', wzTitle: 'First setup', wzTitles: ['Turn on OnlyDM alerts', 'Turn on Instagram alerts in Chrome'], checkYourself: 'Check it yourself', wzPrev: 'Previous', wzNext: 'Next', wzFinish: 'Done', wzSkip: 'Skip',
      wz1Desc: 'To receive new message alerts, allow the items below one by one.',
      wz1Restricted: "If the switch is greyed out, open 'App info', tap the top-right ⋮ and choose 'Allow restricted settings', then try again.",
      wzAppInfo: 'Open app info',
      wz1Btn: 'Turn on',
      wz2Desc: 'Log in to Instagram in Chrome and allow notifications.',
      wz2Hint: "After you log in, the DM screen opens and a notification permission prompt appears. Tap 'Allow'. If there is no prompt, tap the icon left of the address bar, then Permissions, then allow Notifications. When you are done, close the Chrome tab and come back. If an instagram.com tab stays open, notifications will not arrive.",
      secReliable: 'For more reliable alerts',
      wzDisplayNote: 'You can turn off instants and shared reels and posts in Settings (gear) > Display.'
    }
  };

  // core.js의 공용 도우미(번들에서는 ns.util, 단독 실행 테스트에서는 require)
  function coreUtil(ns) {
    if (ns.util) return ns.util;
    return typeof module !== 'undefined' && module.exports ? require('./core.js').util : null;
  }

  function install(win) {
    var ns = win.__onlydm = win.__onlydm || {};
    if (win.top !== win) return ns;
    if (ns._settings) return ns;
    ns._settings = true;
    var doc = win.document;
    var HTML = doc.documentElement;
    var U = coreUtil(ns);

    // 요소 하나 만들기: attrs는 [이름, 값] 순서대로 붙인다(DOM 출력 순서 유지). text가 있으면 글자로 넣는다.
    function el(tag, attrs, text) {
      var n = doc.createElement(tag);
      if (attrs) for (var i = 0; i < attrs.length; i++) n.setAttribute(attrs[i][0], attrs[i][1]);
      if (text != null) n.textContent = text;
      return n;
    }
    function row() { return el('div', [['data-onlydm-row', '1']]); }
    function stop(e) { e.stopPropagation(); }
    // 켜고 끄는 단추. 누르면 aria-checked를 뒤집고 onChange(next)를 부른다(disabled면 무시).
    function makeSwitch(id, label, checked, onChange) {
      var sw = doc.createElement('button');
      sw.type = 'button';
      sw.id = id;
      sw.setAttribute('role', 'switch');
      sw.setAttribute('aria-label', label);
      sw.setAttribute('aria-checked', checked ? 'true' : 'false');
      sw.addEventListener('click', function (e) {
        stop(e);
        if (sw.disabled) return;
        var next = sw.getAttribute('aria-checked') !== 'true';
        sw.setAttribute('aria-checked', next ? 'true' : 'false');
        onChange(next);
      });
      return sw;
    }
    // 글자 + 단추 한 줄
    function switchRow(id, label, checked, onChange) {
      var r = row();
      var sw = makeSwitch(id, label, checked, onChange);
      r.appendChild(el('span', null, label));
      r.appendChild(sw);
      return { row: r, sw: sw };
    }

    function t() {
      var lang = String((HTML && HTML.getAttribute('lang')) || '').toLowerCase();
      return lang.indexOf('ko') === 0 ? TEXT.ko : TEXT.en;
    }

    function readPreview() {
      try { return win.localStorage.getItem(KEY) !== '0'; } catch (e) { return true; }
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
      try { return win.localStorage.getItem(STORY_KEY) !== '0'; } catch (e) { return true; }
    }
    function setStory(on) {
      try { win.localStorage.setItem(STORY_KEY, on ? '1' : '0'); } catch (e) {}
      if (!HTML) return;
      if (on) HTML.setAttribute(STORY_ATTR, '1'); else HTML.removeAttribute(STORY_ATTR);
    }

    // 머리줄 배치 규칙은 주소(data-onlydm-page)가 아니라 이 속성으로 켠다. 주소가 먼저 바뀌어도
    // 받은편지함 머리줄이 아직 화면에 있는 동안 배치가 풀려 깜빡이지 않게 하려는 것이다.
    var HDR_ON = 'data-onlydm-hdr-on';
    var W = '#' + WIZ_ID;
    var SCOPE = '#' + BTN_ID + ',#' + DLG_ID + ',#' + LOGIN_BACK_ID + ',' + W;
    var D = '#' + DLG_ID;
    var CSS = SCOPE + '{--bg:#FFFFFF;--surface:#EFEFEF;--text:#000000;--text-2:#737373;--border:#DBDBDB;--primary:#0095F6;--danger:#ED4956;}\n' +
      '@media (prefers-color-scheme: dark){' + SCOPE + '{--bg:#000000;--surface:#262626;--text:#F5F5F5;--text-2:#A8A8A8;--border:#363636;}}\n' +
      '#' + BTN_ID + '{position:relative;display:inline-flex;align-items:center;justify-content:center;background:none;color:currentColor;cursor:pointer;margin:0 8px;}\n' +
      '#' + LOGIN_BACK_ID + '{position:fixed;left:8px;top:calc(env(safe-area-inset-top,0px) + 8px);width:44px;height:44px;border:0;border-radius:50%;' +
      'background:var(--surface);color:var(--text);cursor:pointer;padding:0;display:flex;align-items:center;justify-content:center;z-index:2147483000;}\n' +
      '#' + LOGIN_BACK_ID + ' svg{width:24px;height:24px;}\n' +
      'html[' + HDR_ON + '] [data-onlydm-hdr]{position:relative;}\n' +
      'html[' + HDR_ON + '] [data-onlydm-newmsg]{position:absolute;left:16px;top:50%;transform:translateY(-50%);margin:0;}\n' +
      'html[' + HDR_ON + '] [data-onlydm-title]{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);}\n' +
      'html[' + HDR_ON + '] #' + BTN_ID + '[data-onlydm-mode=header]{position:absolute;right:16px;top:50%;transform:translateY(-50%);width:24px;height:24px;margin:0;}\n' +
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
      D + ' [data-onlydm-done="na"] [data-onlydm-state]{color:var(--text-2);}\n' +
      D + ' [data-onlydm-open]{border:0;border-radius:8px;padding:6px 14px;background:var(--surface);color:var(--text);cursor:pointer;font-size:14px;}\n' +
      D + ' [data-onlydm-open]:disabled{opacity:.5;cursor:default;}\n' +
      D + ' [data-onlydm-guide],' + D + ' [data-onlydm-note]{padding:0 16px 8px;font-size:12px;color:var(--text-2);}\n' +
      D + ' [role=switch]{position:relative;flex:none;width:44px;height:26px;border-radius:13px;border:0;background:var(--border);cursor:pointer;padding:0;}\n' +
      D + ' [role=switch]::after{content:"";position:absolute;top:3px;left:3px;width:20px;height:20px;border-radius:50%;background:#FFFFFF;}\n' +
      D + ' [role=switch][aria-checked=true]{background:var(--primary);}\n' +
      D + ' [role=switch][aria-checked=true]::after{left:21px;}\n' +
      D + ' [role=switch]:disabled{opacity:.5;cursor:default;}\n' +
      W + '{position:fixed;left:0;top:0;right:0;bottom:0;background:var(--bg);color:var(--text);overflow-y:auto;z-index:2147483002;' +
      'font-family:-apple-system,Roboto,"Noto Sans KR",sans-serif;font-size:15px;line-height:1.35;}\n' +
      W + ' [data-onlydm-panel]{min-height:100%;box-sizing:border-box;display:flex;flex-direction:column;}\n' +
      W + ' [data-onlydm-header]{display:flex;align-items:center;justify-content:space-between;height:52px;padding:0 16px;font-size:16px;font-weight:700;}\n' +
      W + ' [data-onlydm-lead]{display:flex;align-items:center;gap:8px;}\n' +
      W + ' [data-onlydm-prev]{width:44px;height:44px;margin-left:-12px;border:0;background:transparent;color:var(--text);cursor:pointer;padding:0;display:flex;align-items:center;justify-content:center;}\n' +
      W + ' [data-onlydm-prev] svg{width:24px;height:24px;}\n' +
      W + ' [data-onlydm-wz-title]{padding:16px 16px 4px;font-size:18px;font-weight:700;}\n' +
      W + ' [data-onlydm-wz-desc],' + W + ' [data-onlydm-guide]{padding:4px 16px 8px;font-size:13px;color:var(--text-2);}\n' +
      W + ' [data-onlydm-row]{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:8px 16px;min-height:52px;box-sizing:border-box;}\n' +
      W + ' [data-onlydm-state]{display:block;font-size:12px;color:var(--text-2);}\n' +
      W + ' [data-onlydm-done="0"] [data-onlydm-state]{color:var(--danger);}\n' +
      W + ' [data-onlydm-done="na"] [data-onlydm-state]{color:var(--text-2);}\n' +
      W + ' [data-onlydm-open],' + W + ' [data-onlydm-btn]{border:0;border-radius:8px;padding:8px 16px;background:var(--surface);color:var(--text);cursor:pointer;font-size:14px;}\n' +
      W + ' [data-onlydm-open]:disabled{opacity:.5;cursor:default;}\n' +
      W + ' [data-onlydm-btn=primary]{background:var(--primary);color:#FFFFFF;}\n' +
      W + ' [data-onlydm-btn]:disabled{opacity:.4;cursor:default;}\n' +
      W + ' [data-onlydm-nav]{margin-top:auto;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:16px;}\n' +
      D + ' [data-onlydm-rewizard]{border:0;border-radius:8px;padding:6px 14px;background:var(--surface);color:var(--text);cursor:pointer;font-size:14px;}\n' +
      D + ' [data-onlydm-rewizard]:disabled{opacity:.5;cursor:default;}';

    function ensureStyle() { U.addStyle(doc, STYLE_ID, CSS); }

    function closeDialog() {
      var d = doc.getElementById(DLG_ID);
      if (d && d.parentNode) d.parentNode.removeChild(d);
    }

    // ---- 새 메시지 알림 (네이티브 다리) ----
    var lastStatus = null;
    var bridgeHooked = false;
    var wizardPending = false;
    var wizardStarted = false;
    var wizardStep = 0;
    var autoFlow = false;
    var autoLast = null;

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
      if (wizardPending && typeof data.setupDone === 'boolean') {
        wizardPending = false;
        if (data.setupDone === false) openWizard(0);
      }
      autoAdvance();
      renderStatus();
      renderWizard();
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
      // 앱은 Chrome 사이트 권한을 읽을 수 없으므로(E17 X1) 로그인·알림 허용 완료로 단정하지 않는다.
      // chromeChannelSeen은 안내 문구만 바꾸고 상태는 늘 중립(na)이다.
      { target: 'chromeInstagram', key: 'chromeChannelSeen', label: 'checkChrome', pending: true },
      { target: 'batteryApp', key: 'batteryAppUnrestricted', label: 'checkBatApp' },
      { target: 'batteryChrome', key: 'batteryChromeUnrestricted', label: 'checkBatChrome' },
      { target: 'chromeChannel', key: 'chromeChannelSeen', label: 'checkChannel', confirm: true }
    ];

    // 줄 상태: [data-onlydm-done 값, 글자]. 중립('na')은 확인할 수 없거나 직접 확인할 항목.
    function rowState(r, done, tx) {
      if (r.target === 'chromeChannel' && done) return ['na', tx.checkYourself];
      if (r.pending) return ['na', done ? tx.chromeGot : tx.firstNotif];
      return done ? ['1', tx.done] : ['0', tx.notDone];
    }

    function buildNotifySection(tx) {
      var sec = el('div', [['data-onlydm-notify', '1']]);
      sec.appendChild(el('div', [['data-onlydm-section', '1']], tx.secNotify));
      var available = !!bridge();
      var notify = switchRow('onlydm-notify-toggle', tx.notify, false, function (next) {
        if (lastStatus) lastStatus.notifyEnabled = next;
        send({ cmd: 'setNotify', on: next });
      });
      sec.appendChild(notify.row);
      var btns = [];
      ROWS.forEach(function (r, i) {
        if (r.target === 'batteryChrome') sec.appendChild(el('div', [['data-onlydm-section', '1'], ['data-onlydm-reliable', '1']], tx.secReliable));
        var rw = el('div', [['data-onlydm-row', '1'], ['data-onlydm-check', r.target]]);
        var txt = el('span');
        txt.appendChild(el('span', null, (i + 1) + '. ' + tx[r.label]));
        txt.appendChild(el('span', [['data-onlydm-state', '1']]));
        var btn = doc.createElement('button');
        btn.type = 'button';
        btn.setAttribute('data-onlydm-open', r.target);
        btn.textContent = r.confirm ? tx.verify : tx.open;
        btn.addEventListener('click', function (e) {
          stop(e);
          if (btn.disabled) return;
          send({ cmd: 'open', target: r.target });
        });
        btns.push(btn);
        rw.appendChild(txt);
        rw.appendChild(btn);
        sec.appendChild(rw);
        if (r.target === 'chromeChannel') {
          btn.disabled = true;
          sec.appendChild(el('div', [['data-onlydm-guide', '1']], tx.channelWait));
        }
      });
      var rwz = el('div', [['data-onlydm-row', '1']]);
      rwz.appendChild(el('span', null, tx.rewizard));
      var rbtn = el('button', [['type', 'button'], ['data-onlydm-rewizard', '1']], tx.open);
      rbtn.addEventListener('click', function (e) {
        stop(e);
        if (rbtn.disabled) return;
        closeDialog();
        openWizard(0);
      });
      rwz.appendChild(rbtn);
      sec.appendChild(rwz);
      btns.push(rbtn);
      var note = el('div', [['data-onlydm-note', '1']]);
      sec.appendChild(note);
      if (!available) {
        notify.sw.disabled = true;
        for (var i = 0; i < btns.length; i++) btns[i].disabled = true;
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
        var rs = rowState(r, done, tx);
        rw.setAttribute('data-onlydm-done', rs[0]);
        st.textContent = rs[1];
        if (r.target === 'chromeChannel') {
          var b = rw.querySelector('[data-onlydm-open]');
          if (b) b.disabled = !bridge() || !done;
          var g = rw.nextElementSibling;
          if (g && g.hasAttribute('data-onlydm-guide')) g.textContent = done ? tx.guide : tx.channelWait;
        }
      });
    }

    function refreshNotifyStatus() {
      if (doc.getElementById(DLG_ID) || doc.getElementById(WIZ_ID)) requestStatus();
    }

    // ---- 첫 실행 마법사 ----
    var STEPS = [
      { desc: 'wz1Desc', targets: ['appNotif', 'listener', 'batteryApp'], restricted: true, auto: true },
      { desc: 'wz2Desc', targets: ['chromeInstagram'], hint: 'wz2Hint', last: true }
    ];
    var AUTO_ORDER = [
      { target: 'appNotif', key: 'appNotifGranted' },
      { target: 'listener', key: 'listenerGranted' },
      { target: 'batteryApp', key: 'batteryAppUnrestricted' }
    ];
    function nextIncomplete() {
      var s = lastStatus || {};
      for (var i = 0; i < AUTO_ORDER.length; i++) if (!s[AUTO_ORDER[i].key]) return AUTO_ORDER[i].target;
      return null;
    }
    function stopAuto() { autoFlow = false; autoLast = null; }
    function startAuto() {
      var nx = nextIncomplete();
      if (!nx) { stopAuto(); return; }
      autoFlow = true;
      autoLast = nx;
      send({ cmd: 'open', target: nx });
    }
    // 상태가 갱신될 때 흐름이 진행 중이면 다음 미완료를 연다. 직전에 연 항목이 그대로 미완료면(거부) 멈춘다.
    function autoAdvance() {
      if (!autoFlow) return;
      if (!doc.getElementById(WIZ_ID)) { stopAuto(); return; }
      var nx = nextIncomplete();
      if (!nx || nx === autoLast) { stopAuto(); return; }
      autoLast = nx;
      send({ cmd: 'open', target: nx });
    }
    function rowDef(target) {
      for (var i = 0; i < ROWS.length; i++) if (ROWS[i].target === target) return ROWS[i];
      return null;
    }
    function closeWizard() {
      stopAuto();
      var w = doc.getElementById(WIZ_ID);
      if (w && w.parentNode) w.parentNode.removeChild(w);
      syncLoginBack();
    }
    // 로그인 화면(로그인 폼이 있는 페이지)에서 마법사가 닫혀 있으면 왼쪽 위 뒤로 버튼으로 마법사를 2단계로 다시 연다.
    function wantLoginBack() {
      return !!(bridge() && !doc.getElementById(WIZ_ID) &&
        doc.querySelector('input[name="username"]') && doc.querySelector('input[type="password"]'));
    }
    function syncLoginBack() {
      if (!doc.body) return;
      var existing = doc.getElementById(LOGIN_BACK_ID);
      if (!wantLoginBack()) {
        if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
        return;
      }
      if (existing) return;
      ensureStyle();
      var b = el('button', [['type', 'button'], ['id', LOGIN_BACK_ID], ['aria-label', t().loginBack]]);
      b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
        'stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>';
      b.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); openWizard(STEPS.length - 1); });
      doc.body.appendChild(b);
    }
    function finishWizard() {
      send({ cmd: 'setupDone' });
      closeWizard();
    }
    function wzButton(label, attr, fn, primary) {
      var b = el('button', [['type', 'button'], [attr, primary ? 'primary' : '1']], label);
      b.addEventListener('click', function (e) { stop(e); if (!b.disabled) fn(); });
      return b;
    }
    function renderWizard() {
      var w = doc.getElementById(WIZ_ID);
      if (!w) return;
      var tx = t();
      var st = STEPS[wizardStep];
      var s = lastStatus || {};
      var panel = w.firstChild;
      while (panel.firstChild) panel.removeChild(panel.firstChild);
      var header = el('div', [['data-onlydm-header', '1']]);
      var lead = el('span', [['data-onlydm-lead', '1']]);
      if (wizardStep > 0) {
        var back = el('button', [['type', 'button'], ['data-onlydm-prev', '1'], ['aria-label', tx.close]]);
        back.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
          'stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>';
        back.addEventListener('click', function (e) { stop(e); stopAuto(); wizardStep--; renderWizard(); });
        lead.appendChild(back);
      }
      lead.appendChild(el('span', null, tx.wzTitle));
      header.appendChild(lead);
      header.appendChild(el('span', [['data-onlydm-wz-count', '1']], (wizardStep + 1) + ' / ' + STEPS.length));
      panel.appendChild(header);
      panel.appendChild(el('div', [['data-onlydm-wz-title', '1']], tx.wzTitles[wizardStep]));
      panel.appendChild(el('div', [['data-onlydm-wz-desc', '1']], tx[st.desc]));
      st.targets.forEach(function (target) {
        var r = rowDef(target);
        var done = !!s[r.key];
        var rs = rowState(r, done, tx);
        var rw = el('div', [['data-onlydm-row', '1'], ['data-onlydm-check', target], ['data-onlydm-done', rs[0]]]);
        var txt = el('span');
        txt.appendChild(el('span', null, tx[r.label]));
        txt.appendChild(el('span', [['data-onlydm-state', '1']], rs[1]));
        rw.appendChild(txt);
        if (!st.auto) {
          var btn = el('button', [['type', 'button'], ['data-onlydm-open', target]], tx.open);
          btn.addEventListener('click', function (e) { stop(e); if (!btn.disabled) send({ cmd: 'open', target: target }); });
          rw.appendChild(btn);
        }
        panel.appendChild(rw);
        if (st.hint) panel.appendChild(el('div', [['data-onlydm-guide', '1'], ['data-onlydm-hint', '1']], tx[st.hint]));
      });
      if (st.auto) {
        var ab = el('div', [['data-onlydm-row', '1']]);
        var abtn = el('button', [['type', 'button'], ['data-onlydm-auto', '1'], ['data-onlydm-btn', 'primary']], tx.wz1Btn);
        abtn.addEventListener('click', function (e) { stop(e); if (!abtn.disabled) startAuto(); });
        ab.appendChild(abtn);
        panel.appendChild(ab);
      }
      if (st.restricted) {
        panel.appendChild(el('div', [['data-onlydm-guide', '1'], ['data-onlydm-restricted', '1']], tx.wz1Restricted));
        var ai = el('div', [['data-onlydm-row', '1']]);
        var aib = el('button', [['type', 'button'], ['data-onlydm-open', 'appInfo']], tx.wzAppInfo);
        aib.addEventListener('click', function (e) { stop(e); send({ cmd: 'open', target: 'appInfo' }); });
        ai.appendChild(aib);
        panel.appendChild(ai);
      }
      if (st.last) panel.appendChild(el('div', [['data-onlydm-guide', '1'], ['data-onlydm-display-note', '1']], tx.wzDisplayNote));
      var nav = el('div', [['data-onlydm-nav', '1']]);
      nav.appendChild(wzButton(tx.wzSkip, 'data-onlydm-btn', finishWizard));
      nav.lastChild.setAttribute('data-onlydm-skip', '1');
      var nx = st.last ? wzButton(tx.wzFinish, 'data-onlydm-btn', finishWizard, true)
        : wzButton(tx.wzNext, 'data-onlydm-btn', function () { stopAuto(); wizardStep++; renderWizard(); }, true);
      nx.setAttribute(st.last ? 'data-onlydm-finish' : 'data-onlydm-next', '1');
      nav.appendChild(nx);
      panel.appendChild(nav);
    }
    function openWizard(step) {
      if (!doc.body) return;
      wizardStep = step || 0;
      stopAuto();
      if (!doc.getElementById(WIZ_ID)) {
        ensureStyle();
        var w = el('div', [['id', WIZ_ID], ['role', 'dialog'], ['aria-modal', 'true'], ['aria-label', t().wzTitle]]);
        w.appendChild(el('div', [['data-onlydm-panel', '1']]));
        doc.body.appendChild(w);
      }
      hookBridge();
      renderWizard();
      requestStatus();
      syncLoginBack();
    }
    // 페이지가 뜨면 status를 한 번 물어 setupDone이 false일 때만 연다(다리가 없거나 이미 물었으면 아무것도 안 한다).
    function startWizard() {
      if (wizardStarted || !bridge() || !doc.body) return;
      wizardStarted = true;
      wizardPending = true;
      hookBridge();
      requestStatus();
    }

    function openDialog() {
      if (doc.getElementById(DLG_ID) || !doc.body) return;
      ensureStyle();
      var tx = t();
      var d = el('div', [['id', DLG_ID], ['role', 'dialog'], ['aria-modal', 'true'], ['aria-label', tx.settings]]);
      var panel = el('div', [['data-onlydm-panel', '1']]);
      var header = el('div', [['data-onlydm-header', '1']]);
      var close = doc.createElement('button');
      close.type = 'button';
      close.setAttribute('data-onlydm-close', '1');
      close.setAttribute('aria-label', tx.close);
      close.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
        'stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>';
      close.addEventListener('click', function (e) { stop(e); closeDialog(); });
      header.appendChild(close);
      header.appendChild(el('span', null, tx.settings));
      panel.appendChild(header);
      if (U.isSafe(doc)) panel.appendChild(el('div', [['data-onlydm-safe-reason', '1']], tx.safeReason));
      panel.appendChild(el('div', [['data-onlydm-section', '1']], tx.secScreen));
      panel.appendChild(switchRow('onlydm-story-toggle', tx.stories, readStory(), setStory).row);
      panel.appendChild(switchRow('onlydm-share-preview-toggle', tx.preview, readPreview(), setPreview).row);
      panel.appendChild(buildNotifySection(tx));
      panel.addEventListener('click', stop);
      d.appendChild(panel);
      d.addEventListener('click', closeDialog);
      doc.body.appendChild(d);
      hookBridge();
      if (lastStatus) renderStatus();
      requestStatus();
    }

    var GEAR = 'M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z';
    var NEW_MSG = ['새로운 메시지', '새 메시지', '메시지 보내기', 'new message', 'send message'];
    // href가 정확히 이 둘 중 하나인 링크만 고른다(모든 a[href]를 훑지 않게).
    var NEW_LINK = 'a[href="/direct/new/"],a[href="https://www.instagram.com/direct/new/"]';
    function rect(n) { return n.getBoundingClientRect ? n.getBoundingClientRect() : null; }
    // 화면 위쪽(200px 아래)에 그려진 것은 머리줄이 아니다.
    function belowTop(n) { var r = rect(n); return !!(r && r.height > 0 && r.top > 200); }
    // 머리줄의 새 메시지 아이콘을 찾아 {svg, anchor}를 돌려준다. 못 찾으면 null.
    function findHeaderAnchor() {
      var links = doc.querySelectorAll(NEW_LINK);
      for (var j = 0; j < links.length; j++) {
        if (belowTop(links[j])) continue;
        if (links[j].parentNode && links[j] !== doc.body) {
          return withRow({ svg: links[j].querySelector('svg') || links[j], anchor: links[j] });
        }
      }
      var svgs = doc.querySelectorAll('svg[aria-label]');
      for (var i = 0; i < svgs.length; i++) {
        var label = String(svgs[i].getAttribute('aria-label') || '').toLowerCase();
        if (NEW_MSG.indexOf(label) < 0 || belowTop(svgs[i])) continue;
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
        var r = rect(n);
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
        for (var m = 1; m < rest.length; m++) if (hasText(rest[m]) && !hasText(rest[m - 1])) title = rest[m];
      } else if (rest.length === 1 && hasText(rest[0])) title = rest[0];
      setMarks([row, f.anchor, title]);
      HTML.setAttribute(HDR_ON, '1');
      markedRow = row;
      markedAnchor = f.anchor;
      markedTitle = title;
    }

    function hasText(n) { return !!String(n.textContent || '').replace(/\s+/g, ''); }

    // 머리줄 표시 3개(MARKS 순서)를 targets로 옮긴다. 대상이 없으면(null) 그 표시는 지운다.
    var MARKS = ['data-onlydm-hdr', 'data-onlydm-newmsg', 'data-onlydm-title'];
    // 마지막으로 표시를 붙인 머리줄과 새 메시지 아이콘(가벼운 '제자리' 확인용)
    var markedRow = null;
    var markedAnchor = null;
    var markedTitle = null;
    function setMarks(targets) {
      MARKS.forEach(function (a, i) {
        var keep = targets[i];
        var olds = doc.querySelectorAll('[' + a + ']');
        for (var q = 0; q < olds.length; q++) if (olds[q] !== keep) olds[q].removeAttribute(a);
        if (keep) keep.setAttribute(a, '1');
      });
    }
    function clearMarks() {
      setMarks([]);
      if (HTML) HTML.removeAttribute(HDR_ON);
      markedRow = markedAnchor = markedTitle = null;
    }

    // 새 메시지 링크로 볼 수 있는지(href가 /direct/new/이거나 새 메시지 aria-label 아이콘을 품었는지)
    function isNewMsg(a) {
      if (a.matches && a.matches(NEW_LINK)) return true;
      var svgs = a.querySelectorAll ? a.querySelectorAll('svg[aria-label]') : [];
      for (var i = 0; i < svgs.length; i++) {
        if (NEW_MSG.indexOf(String(svgs[i].getAttribute('aria-label') || '').toLowerCase()) >= 0) return true;
      }
      return false;
    }

    // 표시한 받은편지함 머리줄이 아직 화면에 붙어 있는지 가볍게 본다(주소가 바뀐 직후 쓰임).
    function inboxHeaderPresent() {
      return !!(markedRow && markedAnchor && markedAnchor.isConnected && markedRow.isConnected &&
        markedRow.contains(markedAnchor) && isNewMsg(markedAnchor));
    }

    // 톱니와 머리줄 표시를 모두 치운다.
    function removeGear() {
      var existing = doc.getElementById(BTN_ID);
      if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
      clearMarks();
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
      // 페이지에서 읽은 width·height는 문자열로 이어 붙이지 않고 setAttribute로 넣는다.
      b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
        'stroke-linecap="round" stroke-linejoin="round"><path d="' + GEAR + '"/><circle cx="12" cy="12" r="3"/></svg>';
      var svg = b.firstChild;
      svg.setAttribute('width', String(found ? w : 20));
      svg.setAttribute('height', String(found ? h : 20));
      b.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); openDialog(); });
      b.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDialog(); }
      });
      return b;
    }

    // 받은편지함 밖에서 단추·표시·창을 이미 치웠으면 true. 그동안은 DOM 변화마다 다시 훑지 않는다.
    // force가 아니면 받은편지함 머리줄이 아직 붙어 있는 동안 톱니·표시를 남긴다(떨어지면 MutationObserver가 치운다).
    var idle = false;
    function scan(force) {
      if (!doc.body || !HTML) return;
      syncLoginBack();
      if (HTML.getAttribute('data-onlydm-page') !== 'inbox') {
        closeDialog();
        if (force !== true && inboxHeaderPresent()) { idle = false; return; }
        removeGear();
        idle = true;
        return;
      }
      var existing = doc.getElementById(BTN_ID);
      idle = false;
      var found = findHeaderAnchor();
      if (found) { applyHeader(found, existing); return; }
      clearMarks();
      if (existing) {
        if (existing.getAttribute('data-onlydm-mode') === 'float') return;
        if (existing.parentNode) existing.parentNode.removeChild(existing);
      }
      ensureStyle();
      doc.body.appendChild(makeButton(null));
    }

    // 찾은 머리줄에 표시를 붙이고 톱니를 머리줄 모드로 그 줄에 둔다(scan과 즉시 적용이 같이 쓴다).
    function applyHeader(found, existing) {
      markHeader(found);
      if (existing) {
        if (existing.getAttribute('data-onlydm-mode') === 'header' && existing.parentNode === found.row) return;
        if (existing.parentNode) existing.parentNode.removeChild(existing);
      }
      ensureStyle();
      found.row.appendChild(makeButton(found));
    }

    // 받은편지함 머리줄에 톱니·표시가 제자리에 붙어 있는지 가볍게 확인한다(요소 찾기·속성·부모만 본다).
    function headerApplied() {
      var b = doc.getElementById(BTN_ID);
      return !!(b && b.getAttribute('data-onlydm-mode') === 'header' && markedRow && b.parentNode === markedRow &&
        markedRow.hasAttribute('data-onlydm-hdr') && markedAnchor && markedAnchor.hasAttribute('data-onlydm-newmsg') &&
        markedAnchor.isConnected && markedRow.contains(markedAnchor) &&
        (!markedTitle || (markedTitle.isConnected && markedTitle.hasAttribute('data-onlydm-title') &&
          markedRow.contains(markedTitle))));
    }

    // 대화에서 받은편지함으로 돌아오면 인스타가 머리줄을 새로 만든다. 200ms를 기다리면 원래 머리줄이
    // 잠깐 보였다가 바뀌므로(깜빡임), 다음 그리기 전에 머리줄만 바로 다시 붙인다.
    // 머리줄을 못 찾으면 아무것도 안 한다(대체 버튼은 schedule 뒤 scan이 만든다).
    // 머리줄이 (이제) 제자리에 붙어 있으면 true를 돌려준다.
    function applyHeaderNow() {
      if (!doc.body) return false;
      if (headerApplied()) return true;
      var found = findHeaderAnchor();
      if (!found) return false;
      idle = false;
      applyHeader(found, doc.getElementById(BTN_ID));
      return headerApplied();
    }

    var timer = null;
    function schedule() {
      if (timer) return;
      timer = win.setTimeout(function () { timer = null; scan(); }, 200);
    }

    applyPreview(readPreview());
    setStory(readStory());

    if (typeof win.MutationObserver === 'function' && HTML) {
      new win.MutationObserver(function () {
        var inbox = HTML.getAttribute('data-onlydm-page') === 'inbox';
        if (!inbox) {
          if (idle) { if (wantLoginBack() !== !!doc.getElementById(LOGIN_BACK_ID)) schedule(); return; }
          // 받은편지함 머리줄이 떨어졌으면 다음 그리기 전에 바로 치운다(대화방 머리줄에 배치가 묻지 않게).
          if ((markedRow || doc.getElementById(BTN_ID)) && !inboxHeaderPresent()) removeGear();
          schedule();
          return;
        }
        // 머리줄이 제자리에 붙어 있고 제목도 표시돼 있으면 가벼운 확인으로 끝낸다(200ms 뒤 전체 검사를 다시 하지 않는다).
        // 제목을 아직 못 찾았으면 나중에 들어오는 제목을 위해 전체 검사를 예약한다.
        if (inbox && applyHeaderNow() && markedTitle) return;
        schedule();
      }).observe(HTML, {
        childList: true, subtree: true, attributes: true, attributeFilter: ['data-onlydm-page']
      });
    }
    schedule();

    if (doc.body) startWizard();
    else if (typeof doc.addEventListener === 'function') doc.addEventListener('DOMContentLoaded', startWizard);

    ns.startSetupWizard = startWizard;
    ns.refreshNotifyStatus = refreshNotifyStatus;
    // 밖에서 부르면 받은편지함 밖에서는 머리줄이 남아 있어도 바로 치운다.
    ns.scanSettings = function () { scan(true); };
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
