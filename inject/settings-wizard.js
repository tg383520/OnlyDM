(function (root) {
  'use strict';

  var APP_LOGO = (typeof module !== 'undefined' && module.exports) ? require('./applogo') : '';

  // 첫 실행 마법사(3페이지)와 로그인 화면의 뒤로 버튼. 설정 창·네이티브 다리는 settings.js가 공유 객체로 준다.
  function install(win) {
    var ns = win.__onlydm = win.__onlydm || {};
    if (win.top !== win) return ns;
    var S = ns._settingsCtx;
    if (!S || ns._settingsWizard) return ns;
    ns._settingsWizard = true;
    var doc = S.doc;
    var st = S.st;
    var WIZ_ID = S.WIZ_ID;
    var LOGIN_BACK_ID = S.LOGIN_BACK_ID;
    var BACK_SVG = S.BACK_SVG;
    var CLOSE_SVG = S.CLOSE_SVG;
    var el = S.el;
    var stop = S.stop;
    var switchRow = S.switchRow;
    var t = S.t;
    var send = S.send;
    var bridge = S.bridge;
    var requestStatus = S.requestStatus;
    var hookBridge = S.hookBridge;
    var ensureStyle = S.ensureStyle;
    var readTray = S.readTray;
    var readPreview = S.readPreview;
    var setPreview = S.setPreview;
    var toggleTray = S.toggleTray;
    var ROWS = S.ROWS;
    function openDialog() { S.openDialog(); }
    function closeDialog() { S.closeDialog(); }

    var wizardStarted = false;
    var wizardStep = 0;

    // ---- 첫 실행 마법사 (3페이지: 앱 소개 / 화면 기능 / 알림) ----
    var PAGES = 3;
    var wizardRevisit = false;
    var wizardSheet = false;
    function rowDef(target) {
      for (var i = 0; i < ROWS.length; i++) if (ROWS[i].target === target) return ROWS[i];
      return null;
    }
    function closeWizard() {
      wizardSheet = false;
      var w = doc.getElementById(WIZ_ID);
      if (w && w.parentNode) w.parentNode.removeChild(w);
      syncLoginBack();
    }
    // 로그인 화면(로그인 폼이 있는 페이지)에서 마법사가 닫혀 있으면 왼쪽 위 뒤로 버튼으로 마법사를 마지막 페이지로 다시 연다.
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
      b.innerHTML = BACK_SVG;
      b.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); openWizard(PAGES - 1); });
      doc.body.appendChild(b);
    }
    function finishWizard() {
      send({ cmd: 'setupDone' });
      closeWizard();
    }
    function wzButton(label, attr, fn) {
      var b = el('button', [['type', 'button'], [attr, '1']], label);
      b.addEventListener('click', function (e) { stop(e); if (!b.disabled) fn(); });
      return b;
    }
    // 뒤로: 2·3페이지는 이전 페이지, 1페이지는 다시 보기로 열었을 때만(닫고 설정 화면으로).
    function wizardBack() {
      if (wizardStep > 0) { wizardStep--; renderWizard(); return; }
      if (!wizardRevisit) return;
      closeWizard();
      openDialog();
    }
    function setSheet(on) {
      wizardSheet = !!on;
      renderSheet();
    }
    function renderSheet() {
      var w = doc.getElementById(WIZ_ID);
      if (!w) return;
      var old = w.querySelector('[data-onlydm-scrim]');
      if (old) old.parentNode.removeChild(old);
      if (!wizardSheet) return;
      var tx = t();
      var scrim = el('div', [['data-onlydm-scrim', '1']]);
      scrim.addEventListener('click', function (e) { stop(e); setSheet(false); });
      var sheet = el('div', [['data-onlydm-sheet', '1'], ['role', 'dialog'], ['aria-label', tx.howTitle]]);
      sheet.addEventListener('click', stop);
      sheet.appendChild(el('div', [['data-onlydm-grab', '1']]));
      var head = el('div', [['data-onlydm-sheet-head', '1']]);
      head.appendChild(el('span', null, tx.howTitle));
      var x = el('button', [['type', 'button'], ['data-onlydm-sheet-close', '1'], ['aria-label', tx.wzClose]]);
      x.innerHTML = CLOSE_SVG;
      x.addEventListener('click', function (e) { stop(e); setSheet(false); });
      head.appendChild(x);
      sheet.appendChild(head);
      var body = el('div', [['data-onlydm-sheet-body', '1']]);
      tx.howItems.forEach(function (it) {
        var item = el('div', [['data-onlydm-how-item', '1']]);
        item.appendChild(el('div', [['data-onlydm-how-title', '1']], it[0]));
        item.appendChild(el('div', [['data-onlydm-how-text', '1']], it[1]));
        body.appendChild(item);
      });
      sheet.appendChild(body);
      scrim.appendChild(sheet);
      w.appendChild(scrim);
    }
    function renderPage1(panel, tx) {
      var c = el('div', [['data-onlydm-center', '1']]);
      var logo = el('div', [['data-onlydm-logo', '1'], ['aria-hidden', 'true']]);
      var src = APP_LOGO || (root && root.__onlydmAppLogo);
      function textLogo() {
        while (logo.firstChild) logo.removeChild(logo.firstChild);
        logo.appendChild(el('span', null, 'Only'));
        logo.appendChild(el('span', null, 'DM'));
      }
      if (src) {
        var img = el('img', [['src', src], ['alt', 'OnlyDM']]);
        img.addEventListener('error', textLogo);
        logo.appendChild(img);
        logo.removeAttribute('aria-hidden');
      } else textLogo();
      c.appendChild(logo);
      c.appendChild(el('div', [['data-onlydm-wz-title', '1']], tx.wz1Title));
      c.appendChild(el('div', [['data-onlydm-wz-body', '1']], tx.wz1Body));
      c.appendChild(wzButton(tx.wzHow, 'data-onlydm-pill', function () { setSheet(true); }));
      c.appendChild(el('div', [['data-onlydm-meta', '1']], tx.wzMeta));
      panel.appendChild(c);
    }
    // 작은 설명 글을 이름 바로 아래(왼쪽 칸)에 둔다. 토글은 오른쪽에서 세로 가운데.
    function noteUnder(sr, note) {
      var col = el('div', [['data-onlydm-rowtext', '1']]);
      col.appendChild(sr.row.firstChild);
      col.appendChild(el('div', [['data-onlydm-rownote', '1']], note));
      sr.row.insertBefore(col, sr.row.firstChild);
    }
    function renderPage2(panel, tx) {
      panel.appendChild(el('div', [['data-onlydm-wz-title', '1']], tx.wz2Title));
      panel.appendChild(el('div', [['data-onlydm-wz-desc', '1']], tx.wz2Sub));
      panel.appendChild(el('div', [['data-onlydm-cardhead', '1']], tx.secTrayWz));
      var tray = readTray();
      var card1 = el('div', [['data-onlydm-card', '1']]);
      var inst = switchRow('onlydm-wz-instant-toggle', tx.stories, tray === 'instant', function (next) { sync(toggleTray('instant', next)); });
      var stor = switchRow('onlydm-wz-story-toggle', tx.story, tray === 'story', function (next) { sync(toggleTray('story', next)); });
      function sync(mode) {
        inst.sw.setAttribute('aria-checked', mode === 'instant' ? 'true' : 'false');
        stor.sw.setAttribute('aria-checked', mode === 'story' ? 'true' : 'false');
      }
      card1.appendChild(inst.row);
      noteUnder(stor, tx.storyNote);
      card1.appendChild(stor.row);
      panel.appendChild(card1);
      panel.appendChild(el('div', [['data-onlydm-cardhead', '1']], tx.secChatWz));
      var card2 = el('div', [['data-onlydm-card', '1']]);
      var shr = switchRow('onlydm-wz-share-toggle', tx.preview, readPreview(), setPreview);
      noteUnder(shr, tx.shareNote);
      card2.appendChild(shr.row);
      panel.appendChild(card2);
    }
    var CHECK_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" ' +
      'stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5 9-10"/></svg>';
    // 3페이지: 새 메시지 알림 토글(setNotify). 켜져 있을 때만 권한 4줄 카드가 펼쳐진다.
    var WZ_STEPS = ['appNotif', 'listener', 'batteryApp', 'chromeInstagram'];
    function renderPage3(panel, tx) {
      var s = st.lastStatus || {};
      panel.appendChild(el('div', [['data-onlydm-wz-title', '1']], tx.wz3Title));
      var on = !!st.lastStatus && s.notifyEnabled !== false;
      var card = el('div', [['data-onlydm-card', '1']]);
      var sr = switchRow('onlydm-wz-notify-toggle', tx.wz3Toggle, on, function (next) {
        st.lastStatus = st.lastStatus || {};
        st.lastStatus.notifyEnabled = next;
        send({ cmd: 'setNotify', on: next });
        renderWizard();
      });
      sr.row.firstChild.setAttribute('data-onlydm-strong', '1');
      sr.sw.disabled = !bridge();
      card.appendChild(sr.row);
      panel.appendChild(card);
      if (!on) return;
      var perms = el('div', [['data-onlydm-card', '1'], ['data-onlydm-perms', '1']]);
      WZ_STEPS.forEach(function (target, i) {
        var r = rowDef(target);
        var ok = target !== 'chromeInstagram' && !!s[r.key];
        var rw = el('div', [['data-onlydm-row', '1'], ['data-onlydm-check', target], ['data-onlydm-done', target === 'chromeInstagram' ? 'na' : ok ? '1' : '0']]);
        var mark = ok ? el('span', [['data-onlydm-mark', 'check']]) : el('span', [['data-onlydm-mark', 'num']], String(i + 1));
        if (ok) mark.innerHTML = CHECK_SVG;
        rw.appendChild(mark);
        rw.appendChild(el('span', [['data-onlydm-step', '1']], tx.wz3Steps[i]));
        if (ok) {
          rw.appendChild(el('span', [['data-onlydm-state', '1']], tx.done));
        } else {
          var btn = el('button', [['type', 'button'], ['data-onlydm-open', target]], tx.open);
          btn.disabled = !bridge();
          btn.addEventListener('click', function (e) { stop(e); if (!btn.disabled) send({ cmd: 'open', target: target }); });
          rw.appendChild(btn);
        }
        perms.appendChild(rw);
      });
      panel.appendChild(perms);
      panel.appendChild(el('div', [['data-onlydm-cardnote', '1'], ['data-onlydm-wz-note', '1']], tx.wz3Note));
    }
    function renderWizard() {
      var w = doc.getElementById(WIZ_ID);
      if (!w) return;
      var tx = t();
      var panel = w.querySelector('[data-onlydm-panel]');
      while (panel.firstChild) panel.removeChild(panel.firstChild);
      var header = el('div', [['data-onlydm-header', '1']]);
      var lead = el('span', [['data-onlydm-lead', '1']]);
      if (wizardStep > 0 || wizardRevisit) {
        var back = el('button', [['type', 'button'], ['data-onlydm-prev', '1'], ['aria-label', tx.close]]);
        back.innerHTML = BACK_SVG;
        back.addEventListener('click', function (e) { stop(e); wizardBack(); });
        lead.appendChild(back);
      }
      header.appendChild(lead);
      var dots = el('span', [['data-onlydm-dots', '1']]);
      for (var i = 0; i < PAGES; i++) dots.appendChild(el('span', [['data-onlydm-dot', i === wizardStep ? 'on' : 'off']]));
      header.appendChild(dots);
      header.appendChild(wzButton(tx.wzSkip, 'data-onlydm-skip', finishWizard));
      panel.appendChild(header);
      var body = el('div', [['data-onlydm-body', '1']]);
      if (wizardStep === 0) renderPage1(body, tx);
      else if (wizardStep === 1) renderPage2(body, tx);
      else renderPage3(body, tx);
      panel.appendChild(body);
      var nav = el('div', [['data-onlydm-nav', '1']]);
      var last = wizardStep === PAGES - 1;
      var nx = wzButton(wizardStep === 0 ? tx.wzStart : last ? tx.wzFinish : tx.wzNext, 'data-onlydm-btn',
        last ? finishWizard : function () { wizardStep++; renderWizard(); });
      nx.setAttribute(last ? 'data-onlydm-finish' : 'data-onlydm-next', '1');
      nav.appendChild(nx);
      panel.appendChild(nav);
      renderSheet();
    }
    function openWizard(step, revisit) {
      if (!doc.body) return;
      wizardStep = step || 0;
      wizardRevisit = !!revisit;
      wizardSheet = false;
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
    // 폰 뒤로 버튼용(hide.js closeOverlay): 작동 방식 창이 열려 있으면 그 창부터 닫고, 아니면 뒤로 버튼과 같게 한다.
    // 마법사가 없으면 false. 첫 실행 1페이지처럼 돌아갈 곳이 없으면 아무것도 안 하고 true.
    function wizardBackKey() {
      if (!doc.getElementById(WIZ_ID)) return false;
      if (wizardSheet) { setSheet(false); return true; }
      wizardBack();
      return true;
    }
    // 페이지가 뜨면 status를 한 번 물어 setupDone이 false일 때만 연다(다리가 없거나 이미 물었으면 아무것도 안 한다).
    function startWizard() {
      if (wizardStarted || !bridge() || !doc.body) return;
      wizardStarted = true;
      st.wizardPending = true;
      hookBridge();
      requestStatus();
    }

    S.openWizard = openWizard;
    S.renderWizard = renderWizard;
    S.syncLoginBack = syncLoginBack;
    S.wantLoginBack = wantLoginBack;
    S.startWizard = startWizard;

    if (doc.body) startWizard();
    else if (typeof doc.addEventListener === 'function') doc.addEventListener('DOMContentLoaded', startWizard);

    ns.startSetupWizard = startWizard;
    ns.wizardBack = wizardBackKey;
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
