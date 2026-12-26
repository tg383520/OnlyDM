(function (root) {
  'use strict';

  var KEY = 'onlydm.sharePreview';
  var STORY_KEY = 'onlydm.showStories';
  var TRAY_KEY = 'onlydm.tray';
  var TRAY_ATTR = 'data-onlydm-tray';
  var STORY_ATTR = 'data-onlydm-story-show';
  var BTN_ID = 'onlydm-settings-button';
  var DLG_ID = 'onlydm-settings-dialog';
  var STYLE_ID = 'onlydm-settings-style';
  var WIZ_ID = 'onlydm-wizard';
  var LOGIN_BACK_ID = 'onlydm-login-back';

  var TEXT = {
    ko: {
      settings: '설정', stories: '인스턴트 표시', trayOff: '끔', trayInstant: '인스턴트', trayStory: '스토리', preview: '공유된 릴스, 게시물 표시', close: '뒤로', secScreen: '화면·기능', secNotify: '알림', secGuide: '안내', story: '스토리 표시', detailed: '자세한 알림 받기', perm: '알림 권한',
      notify: '새 메시지 알림', open: '열기', verify: '확인하기', done: '설정됨', notDone: '설정 안 됨', confirmed: '확인됨', notConfirmed: '확인 안 됨', secBasic: '기본', permBack: '알림 권한 뒤로',
      checkListener: '알림 접근 허용', checkApp: 'OnlyDM 알림 권한 허용', checkBatApp: 'OnlyDM 배터리 제한 해제', checkBatChrome: 'Chrome 배터리 제한 해제',
      checkChannel: 'Chrome 인스타 알림 무음', checkChrome: 'Chrome에서 인스타 로그인·알림 허용',
      firstNotif: '첫 알림이 오면 확인돼요', chromeGot: 'Chrome 알림 받음',
      unavailable: '이 기기에서는 앱 설정 연결을 쓸 수 없어요',
      safeReason: '인스타 화면이 바뀌어 일부 기능을 잠시 껐어요.',
      rewizard: '설정 안내 다시 보기', loginBack: '설정 안내로 돌아가기', wzTitle: '첫 설정', checkYourself: '직접 확인하세요', wzPrev: '이전', wzNext: '다음', wzFinish: '완료', wzSkip: '건너뛰기',
      wzStart: '시작하기', wzClose: '닫기', wz1Title: '릴스 없이 오직 DM만', wz1Body: '기존의 인스타그램에서\n피드와 릴스는 숨기고 DM만 보여 줘요.',
      wzHow: '작동방식 알아보기', wzMeta: 'OnlyDM은 Meta와 관련이 없어요.', howTitle: 'OnlyDM은 이렇게 작동해요',
      howItems: [
        ['인스타그램 웹을 그대로 열어요', '앱 안에서 instagram.com을 열고, 로그인도 거기에 직접 해요. OnlyDM이 운영하는 서버는 없어요.'],
        ['DM 말고는 가려요', '피드, 릴스, 탐색 화면을 숨기고 DM만 보여 줘요.'],
        ['기본 알림은 Chrome을 거쳐 와요', 'Chrome에 온 인스타그램 알림을 OnlyDM이 대신 보여 줘요. 그래서 Chrome에서도 로그인하고 알림을 허용해야 해요. 보낸 사람과 내용은 나오지 않고, 화면이 꺼져 있으면 늦을 수 있어요.'],
        ['자세한 알림은 앱이 직접 받아요 (선택)', '보낸 사람과 내용까지 빨리 받아요. 암호화된 알림이 Mozilla 서버를 거쳐요. 공식 방법이 아니라서 계정이 제한될 수도 있어요.']
      ],
      wz2Title: '화면 기능 설정', wz2Sub: '나중에 설정에서도 바꿀 수 있어요.', secTrayWz: 'DM 목록 위 화면 (하나만 고를 수 있어요)', secChatWz: '대화 안 화면',
      storyNote: '데이터와 배터리를 더 써요.', shareNote: '끄면 짧은 안내 카드로 바뀌어요.',
      wz3Title: '새 메시지 알림', wz3Toggle: '새 메시지 알림 받기',
      wz3Steps: ['OnlyDM 알림 권한 허용', '알림 접근 허용', 'OnlyDM 배터리 제한 해제', 'Chrome에서 인스타 로그인·알림 허용'],
      wz3Note: "알림 접근 권한이 나오지 않으면 앱 정보 → ⋮ → '제한된 설정 허용'을 눌러 주세요. 추가적인 권한 문제가 발생하면 기존 Chrome에서 인스타그램 로그아웃과 쿠키 삭제를 하고 다시 진행해 주세요.",
      secReliable: '더 안정적으로 알림 받기',
      info: '설명 보기',
      tipInstant: '인스턴트와 스토리는 동시에 사용할 수 없어요.',
      tipStory: '인스턴트와 스토리는 동시에 사용할 수 없어요. 스토리 기능을 사용하면 데이터와 배터리 사용량이 증가할 수 있어요.',
      tipDetailed: '켜면 Mozilla 서버를 거쳐 알림을 직접 받아요. 데이터와 배터리를 조금 더 써요.',
      tipBatChrome: '배터리 사용량이 증가할 수 있어요.',
      tipChannel: '알림이 두 번 오는 경우에 설정해 주세요.'
    },
    en: {
      settings: 'Settings', stories: 'Show instants', trayOff: 'Off', trayInstant: 'Instant', trayStory: 'Story', preview: 'Show shared reels and posts', close: 'Back', secScreen: 'Display and features', secNotify: 'Notifications', secGuide: 'Guide', story: 'Show stories', detailed: 'Detailed notifications', perm: 'Notification permissions',
      notify: 'New message notifications', open: 'Open', verify: 'Check', done: 'Set', notDone: 'Not set', confirmed: 'Confirmed', notConfirmed: 'Not confirmed', secBasic: 'Basics', permBack: 'Back to settings',
      checkListener: 'Allow notification access', checkApp: 'OnlyDM notification permission', checkBatApp: 'Release OnlyDM battery limit', checkBatChrome: 'Release Chrome battery limit',
      checkChannel: 'Chrome Instagram notifications silent', checkChrome: 'Log in to Instagram in Chrome and allow notifications',
      firstNotif: 'Confirmed after the first notification', chromeGot: 'Chrome notification received',
      unavailable: 'App settings link is not available on this device',
      safeReason: 'Instagram changed its page, so some features are paused.',
      rewizard: 'Show setup guide again', loginBack: 'Back to setup guide', wzTitle: 'First setup', checkYourself: 'Check it yourself', wzPrev: 'Previous', wzNext: 'Next', wzFinish: 'Done', wzSkip: 'Skip',
      wzStart: 'Get started', wzClose: 'Close', wz1Title: 'Only DMs, no Reels', wz1Body: 'On regular Instagram,\nOnlyDM hides the feed and Reels and shows only DMs.',
      wzHow: 'How it works', wzMeta: 'OnlyDM is not affiliated with Meta.', howTitle: 'How OnlyDM works',
      howItems: [
        ['It opens Instagram web as it is', 'The app opens instagram.com inside it, and you log in there directly. OnlyDM runs no server of its own.'],
        ['It hides everything except DMs', 'It hides the feed, Reels and Explore screens and shows only DMs.'],
        ['Basic notifications come through Chrome', 'OnlyDM shows the Instagram notifications that arrive in Chrome. That is why you also need to log in and allow notifications in Chrome. They do not show the sender or content, and may be late while the screen is off.'],
        ['The app receives detailed notifications directly (optional)', 'They arrive quickly, with the sender and content. Encrypted notifications pass through a Mozilla server. This is not an official method, so your account could be restricted.']
      ],
      wz2Title: 'Display features', wz2Sub: 'You can change these later in Settings.', secTrayWz: 'Screen above the DM list (pick one)', secChatWz: 'Inside a chat',
      storyNote: 'Uses more data and battery.', shareNote: 'When off, it becomes a short notice card.',
      wz3Title: 'New message alerts', wz3Toggle: 'Get new message alerts',
      wz3Steps: ['Allow OnlyDM notification permission', 'Allow notification access', 'Release OnlyDM battery limit', 'Log in to Instagram in Chrome and allow notifications'],
      wz3Note: "If the notification access option does not appear, tap App info > ⋮ > 'Allow restricted settings'. If you run into other permission problems, log out of Instagram and clear cookies in your existing Chrome, then try again.",
      secReliable: 'For more reliable alerts',
      info: 'Show explanation',
      tipInstant: 'Instants and stories cannot be used at the same time.',
      tipStory: 'Instants and stories cannot be used at the same time. Using stories can increase data and battery usage.',
      tipDetailed: 'When on, notifications come directly through a Mozilla server. It uses a bit more data and battery.',
      tipBatChrome: 'Battery usage may increase.',
      tipChannel: 'Set this if notifications arrive twice.'
    }
  };

  // onlydm.tray 값을 off/instant/story로 해석한다. 값이 없으면 기존 STORY_KEY(꺼짐='0'→off, 그 외→instant)를 이어받는다.
  function resolveTray(trayVal, legacyVal) {
    if (trayVal === 'off' || trayVal === 'instant' || trayVal === 'story') return trayVal;
    return legacyVal === '0' ? 'off' : 'instant';
  }

  // 인스턴트·스토리 토글 전환: which('instant'|'story')를 켜면 그것만 켜지고(다른 것은 꺼짐),
  // 켜진 것을 끄면 off, 켜져 있지 않은 것을 끄면 그대로다.
  function nextTray(current, which, on) {
    if (on) return which === 'story' ? 'story' : 'instant';
    return current === which ? 'off' : resolveTray(current);
  }

  // core.js의 공용 도우미(번들에서는 ns.util, 단독 실행 테스트에서는 require)
  function coreUtil(ns) {
    if (ns.util) return ns.util;
    return typeof module !== 'undefined' && module.exports ? require('./core.js').util : null;
  }

  // 설정 왼쪽 위 뒤로 화살표(<). 알림 권한 줄 오른쪽에서는 좌우를 뒤집어(>) 같은 아이콘을 쓴다.
  var BACK_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
    'stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>';

  var CLOSE_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
    'stroke-linecap="round" stroke-linejoin="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';

  function noop() {}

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
    // ⓘ 말풍선: 한 번에 하나만. 직접 그린 요소이고 문구는 textContent로 넣는다.
    function closeTip() {
      var o = doc.querySelectorAll('[data-onlydm-tip]');
      for (var i = 0; i < o.length; i++) if (o[i].parentNode) o[i].parentNode.removeChild(o[i]);
    }
    function infoButton(tip) {
      var b = el('button', [['type', 'button'], ['data-onlydm-info', '1'], ['aria-label', t().info]], '\u24D8');
      b.addEventListener('click', function (e) {
        stop(e);
        var rw = b.closest('[data-onlydm-row]');
        var had = rw && rw.querySelector('[data-onlydm-tip]');
        closeTip();
        if (had || !rw) return;
        rw.appendChild(el('div', [['data-onlydm-tip', '1'], ['role', 'tooltip']], tip));
      });
      return b;
    }
    function labelWithInfo(label, tip) {
      var s = el('span');
      s.appendChild(el('span', null, label));
      s.appendChild(infoButton(tip));
      return s;
    }
    // 글자 + 단추 한 줄
    function switchRow(id, label, checked, onChange, tip) {
      var r = row();
      var sw = makeSwitch(id, label, checked, onChange);
      r.appendChild(tip ? labelWithInfo(label, tip) : el('span', null, label));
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

    function readTray() {
      try {
        return resolveTray(win.localStorage.getItem(TRAY_KEY), win.localStorage.getItem(STORY_KEY));
      } catch (e) {
        return 'instant';
      }
    }
    function applyTray(mode) {
      if (!HTML) return;
      if (mode === 'instant') HTML.setAttribute(STORY_ATTR, '1');
      else HTML.removeAttribute(STORY_ATTR);
      HTML.setAttribute(TRAY_ATTR, mode);
    }
    function setTray(mode) {
      var next = resolveTray(mode);
      try { win.localStorage.setItem(TRAY_KEY, next); } catch (e) {}
      applyTray(next);
    }
    // 설정 화면과 첫 설정 2페이지가 함께 쓰는 인스턴트·스토리 전환(상호 배타, 스토리를 켜면 storyOn).
    function toggleTray(which, next) {
      var mode = nextTray(readTray(), which, next);
      setTray(mode);
      if (mode === 'story') send({ cmd: 'storyOn' });
      return mode;
    }
    function setStory(on) {
      try { win.localStorage.setItem(STORY_KEY, on ? '1' : '0'); } catch (e) {}
      setTray(on ? 'instant' : 'off');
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
      'html[' + HDR_ON + ']:not([data-onlydm-page=inbox]) [data-onlydm-newmsg],html[data-onlydm-newmsg-tapped] [data-onlydm-newmsg]{visibility:hidden;}\n' +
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
      D + ' [data-onlydm-close],' + D + ' [data-onlydm-sub-back]{width:44px;height:44px;border:0;background:transparent;color:var(--text);cursor:pointer;padding:0;display:flex;align-items:center;justify-content:center;}\n' +
      D + ' [data-onlydm-close] svg,' + D + ' [data-onlydm-sub-back] svg{width:24px;height:24px;}\n' +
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
      'font-family:-apple-system,Roboto,"Noto Sans KR",sans-serif;font-size:15px;line-height:1.4;word-break:keep-all;overflow-wrap:break-word;}\n' +
      W + ' *{word-break:keep-all;overflow-wrap:break-word;}\n' +
      W + ' [data-onlydm-panel]{min-height:100%;box-sizing:border-box;display:flex;flex-direction:column;padding:0 20px 20px;}\n' +
      W + ' [data-onlydm-header]{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;height:52px;}\n' +
      W + ' [data-onlydm-skip]{justify-self:end;}\n' +
      W + ' [data-onlydm-prev],' + W + ' [data-onlydm-lead]{width:44px;height:44px;margin-left:-12px;flex:none;}\n' +
      W + ' [data-onlydm-prev]{border:0;background:transparent;color:var(--text);cursor:pointer;padding:0;display:flex;align-items:center;justify-content:center;}\n' +
      W + ' [data-onlydm-prev] svg{width:24px;height:24px;}\n' +
      W + ' [data-onlydm-dots]{display:flex;gap:6px;align-items:center;}\n' +
      W + ' [data-onlydm-dot]{width:6px;height:6px;border-radius:3px;background:var(--border);}\n' +
      W + ' [data-onlydm-dot=on]{width:18px;background:var(--primary);}\n' +
      W + ' [data-onlydm-skip]{border:0;background:transparent;color:var(--text-2);cursor:pointer;font-size:14px;padding:8px 0 8px 8px;}\n' +
      W + ' [data-onlydm-body]{flex:1;}\n' +
      W + ' [data-onlydm-body]:has([data-onlydm-center]){display:flex;flex-direction:column;}\n' +
      W + ' [data-onlydm-center]{text-align:center;display:flex;flex-direction:column;align-items:center;padding-top:48px;flex:1;}\n' +
      W + ' [data-onlydm-logo]{position:relative;overflow:hidden;width:112px;height:112px;border-radius:28px;background:#000000;color:#FFFFFF;border:1px solid var(--border);box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;' +
      'font-family:Montserrat,"sans-serif-black",sans-serif;font-weight:900;font-size:26px;line-height:1.1;margin-bottom:28px;}\n' +
      W + ' [data-onlydm-logo] img{position:absolute;left:50%;top:50%;width:150%;height:150%;max-width:none;transform:translate(-50%,-50%);object-fit:cover;}\n' +
      W + ' [data-onlydm-wz-title]{padding:16px 0 4px;font-size:22px;font-weight:700;}\n' +
      W + ' [data-onlydm-center] [data-onlydm-wz-title]{padding-top:0;}\n' +
      W + ' [data-onlydm-wz-desc],' + W + ' [data-onlydm-guide]{padding:4px 0 8px;font-size:14px;color:var(--text-2);}\n' +
      W + ' [data-onlydm-wz-body]{white-space:pre-line;font-size:16px;color:var(--text-2);padding:8px 0 24px;}\n' +
      W + ' [data-onlydm-pill]{border:1px solid var(--border);background:transparent;color:var(--text);border-radius:999px;padding:10px 20px;font-size:14px;cursor:pointer;}\n' +
      W + ' [data-onlydm-meta]{margin-top:auto;padding-top:24px;font-size:12px;color:var(--text-2);}\n' +
      W + ' [data-onlydm-cardhead]{padding:16px 4px 6px;font-size:13px;font-weight:700;color:var(--text-2);}\n' +
      W + ' [data-onlydm-card]{background:var(--surface);border-radius:16px;overflow:hidden;}\n' +
      W + ' [data-onlydm-row]{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:8px 16px;min-height:52px;box-sizing:border-box;}\n' +
      W + ' [data-onlydm-card] [data-onlydm-row]+[data-onlydm-row]{border-top:1px solid var(--border);}\n' +
      W + ' [data-onlydm-rowtext]{display:flex;flex-direction:column;min-width:0;}\n' +
      W + ' [data-onlydm-rownote]{font-size:12px;color:var(--text-2);}\n' +
      W + ' [data-onlydm-perms]{margin-top:12px;}\n' +
      W + ' [data-onlydm-wz-title]+[data-onlydm-card]{margin-top:12px;}\n' +
      W + ' [data-onlydm-wz-note]{margin-top:16px;}\n' +
      W + ' [data-onlydm-cardnote]{padding:0 16px 12px;font-size:12px;color:var(--text-2);}\n' +
      W + ' [data-onlydm-state]{display:block;font-size:12px;color:var(--text-2);}\n' +
      W + ' [data-onlydm-done="1"] [data-onlydm-state]{color:var(--primary);}\n' +
      W + ' [data-onlydm-done="0"] [data-onlydm-state]{color:var(--danger);}\n' +
      W + ' [data-onlydm-done="na"] [data-onlydm-state]{color:var(--text-2);}\n' +
      W + ' [data-onlydm-open]{border:0;border-radius:8px;padding:8px 16px;background:var(--bg);color:var(--text);cursor:pointer;font-size:14px;}\n' +
      W + ' [data-onlydm-open]:disabled{opacity:.5;cursor:default;}\n' +
      W + ' [role=switch]{position:relative;flex:none;width:44px;height:26px;border-radius:13px;border:0;background:var(--border);cursor:pointer;padding:0;}\n' +
      W + ' [role=switch]::after{content:"";position:absolute;top:3px;left:3px;width:20px;height:20px;border-radius:50%;background:#FFFFFF;}\n' +
      W + ' [role=switch][aria-checked=true]{background:var(--primary);}\n' +
      W + ' [role=switch][aria-checked=true]::after{left:21px;}\n' +
      W + ' [data-onlydm-strong]{font-weight:700;}\n' +
      W + ' [data-onlydm-perms] [data-onlydm-row]{justify-content:flex-start;}\n' +
      W + ' [data-onlydm-step]{flex:1;}\n' +
      W + ' [data-onlydm-mark]{flex:none;width:26px;height:26px;border-radius:50%;box-sizing:border-box;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:700;background:var(--border);color:var(--text-2);}\n' +
      W + ' [data-onlydm-mark=check]{background:var(--primary);color:#FFFFFF;}\n' +
      W + ' [data-onlydm-mark] svg{width:16px;height:16px;}\n' +
      W + ' [data-onlydm-btn]{width:100%;height:50px;border:0;border-radius:12px;background:var(--primary);color:#FFFFFF;font-size:16px;font-weight:700;cursor:pointer;}\n' +
      W + ' [data-onlydm-btn]:disabled{opacity:.4;cursor:default;}\n' +
      W + ' [data-onlydm-nav]{margin-top:auto;padding-top:16px;}\n' +
      W + ' [data-onlydm-scrim]{position:fixed;left:0;top:0;right:0;bottom:0;background:rgba(0,0,0,.5);z-index:2;display:flex;align-items:flex-end;}\n' +
      W + ' [data-onlydm-sheet]{width:100%;max-height:80%;box-sizing:border-box;background:var(--bg);color:var(--text);border-top:1px solid var(--border);border-radius:20px 20px 0 0;display:flex;flex-direction:column;}\n' +
      W + ' [data-onlydm-grab]{width:40px;height:4px;border-radius:2px;background:var(--border);margin:8px auto 0;}\n' +
      W + ' [data-onlydm-sheet-head]{display:flex;align-items:center;justify-content:space-between;padding:8px 8px 8px 20px;font-size:17px;font-weight:700;}\n' +
      W + ' [data-onlydm-sheet-close]{width:44px;height:44px;border:0;background:transparent;color:var(--text);cursor:pointer;padding:0;display:flex;align-items:center;justify-content:center;}\n' +
      W + ' [data-onlydm-sheet-close] svg{width:24px;height:24px;}\n' +
      W + ' [data-onlydm-sheet-body]{overflow-y:auto;padding:0 20px 24px;}\n' +
      W + ' [data-onlydm-how-title]{font-weight:700;padding-top:12px;}\n' +
      W + ' [data-onlydm-how-text]{color:var(--text-2);font-size:14px;padding-top:2px;}\n' +
      D + ' [data-onlydm-row]{position:relative;}\n' +
      D + ' [data-onlydm-info]{border:0;background:transparent;color:var(--text-2);cursor:pointer;padding:0 6px;font-size:15px;line-height:1;}\n' +
      D + ' [data-onlydm-tip]{position:absolute;left:16px;right:16px;top:calc(100% - 6px);z-index:1;box-sizing:border-box;max-width:calc(100vw - 32px);padding:8px 12px;border-radius:8px;background:var(--surface);color:var(--text);border:1px solid var(--border);font-size:13px;line-height:1.4;word-break:keep-all;overflow-wrap:break-word;box-shadow:0 2px 8px rgba(0,0,0,.25);}\n' +
      D + ' [data-onlydm-perm-row]{cursor:pointer;}\n' +
      D + ' [data-onlydm-perm-open]{width:44px;height:44px;margin:-8px -10px -8px 0;border:0;background:transparent;color:var(--text);cursor:pointer;padding:0;display:flex;align-items:center;justify-content:center;}\n' +
      D + ' [data-onlydm-perm-open] svg{width:24px;height:24px;transform:scaleX(-1);}\n' +
      D + ' [data-onlydm-perm-open]:disabled{opacity:.5;cursor:default;}\n' +
      D + ' [data-onlydm-rewizard]{border:0;border-radius:8px;padding:6px 14px;background:var(--surface);color:var(--text);cursor:pointer;font-size:14px;}\n' +
      D + ' [data-onlydm-rewizard]:disabled{opacity:.5;cursor:default;}';

    function ensureStyle() { U.addStyle(doc, STYLE_ID, CSS); }

    function closeDialog() {
      S.closeSheet();
      var d = doc.getElementById(DLG_ID);
      if (d && d.parentNode) d.parentNode.removeChild(d);
    }

    // 설정 창·머리줄 톱니(settings-gear.js)·첫 설정 마법사(settings-wizard.js)·알림 안내(notify-guide.js)가 함께 쓰는 작은 공유 객체.
    // 번들은 파일마다 따로 감싸므로 파일 사이 지역 변수는 못 쓴다. 마법사 쪽 함수는 파일이 올라오면 채워진다.
    var st = { lastStatus: null, wizardPending: false };
    var S = ns._settingsCtx = {
      st: st, doc: doc, HTML: HTML, U: U,
      BTN_ID: BTN_ID, DLG_ID: DLG_ID, WIZ_ID: WIZ_ID, LOGIN_BACK_ID: LOGIN_BACK_ID, HDR_ON: HDR_ON,
      BACK_SVG: BACK_SVG, CLOSE_SVG: CLOSE_SVG,
      openWizard: noop, renderWizard: noop, syncLoginBack: noop, startWizard: noop,
      closeSheet: noop, askDirect: noop, markReopen: noop, tryReopen: noop,
      markRevert: noop, clearRevert: noop, updateRevert: noop, renderCard: noop,
      wantsStatus: function () { return false; },
      wantLoginBack: function () { return false; }
    };

    // ---- 새 메시지 알림 (네이티브 다리) ----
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
      if (!data || typeof data !== 'object' || typeof data.type === 'string') return;
      st.lastStatus = data;
      if (st.wizardPending && typeof data.setupDone === 'boolean') {
        st.wizardPending = false;
        if (data.setupDone === false) S.openWizard(0);
      }
      renderStatus();
      S.renderWizard();
      S.tryReopen();
      S.updateRevert();
      S.renderCard();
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
    // plain이면(알림 권한 하위 화면) Chrome 로그인 줄을 확인됨/확인 안 됨으로 적는다.
    function rowState(r, done, tx, plain) {
      if (r.target === 'chromeChannel' && done) return ['na', tx.checkYourself];
      if (r.pending) return ['na', plain ? (done ? tx.confirmed : tx.notConfirmed) : (done ? tx.chromeGot : tx.firstNotif)];
      return done ? ['1', tx.done] : ['0', tx.notDone];
    }

    function buildNotifySection(tx, openSub) {
      var sec = el('div', [['data-onlydm-notify', '1']]);
      sec.appendChild(el('div', [['data-onlydm-section', '1']], tx.secNotify));
      var available = !!bridge();
      var notify = switchRow('onlydm-notify-toggle', tx.notify, false, function (next) {
        if (st.lastStatus) st.lastStatus.notifyEnabled = next;
        detail.sw.disabled = !next || !bridge();
        send({ cmd: 'setNotify', on: next });
      });
      sec.appendChild(notify.row);
      var detail = switchRow('onlydm-notify-detail-toggle', tx.detailed, false, function (next) {
        if (!next) { setMode('simple'); return; }
        // 동의하기 전에는 켜진 것으로 보이지 않게 되돌린다.
        detail.sw.setAttribute('aria-checked', 'false');
        S.askDirect(function () { setMode('direct'); });
      }, tx.tipDetailed);
      function setMode(mode) {
        if (st.lastStatus) {
          st.lastStatus.notifyMode = mode;
          // 다시 켜면 네이티브가 도착 표시를 지운다. 옛 값으로 카드가 잠깐 뜨지 않게 한다.
          if (mode === 'direct') st.lastStatus.directArrived = false;
        }
        S.markReopen();
        if (mode === 'simple') S.markRevert(); else S.clearRevert();
        send({ cmd: 'setNotifyMode', mode: mode });
        renderStatus();
      }
      detail.sw.disabled = true;
      sec.appendChild(detail.row);
      var permRow = row();
      permRow.setAttribute('data-onlydm-perm-row', '1');
      permRow.appendChild(el('span', null, tx.perm));
      var permBtn = el('button', [['type', 'button'], ['data-onlydm-perm-open', '1'], ['aria-label', tx.perm]]);
      permBtn.innerHTML = BACK_SVG;
      permRow.appendChild(permBtn);
      permRow.addEventListener('click', function () { if (!permBtn.disabled) openSub(); });
      sec.appendChild(permRow);
      permBtn.addEventListener('click', function (e) { stop(e); if (!permBtn.disabled) openSub(); });
      // 알림 권한 하위 화면(권한 항목들). 설정 화면에서 숨겨 두었다가 줄을 누르면 보인다.
      var permBox = el('div', [['data-onlydm-perm', '1']]);
      permBox.appendChild(el('div', [['data-onlydm-section', '1'], ['data-onlydm-basic', '1']], tx.secBasic));
      var btns = [];
      ROWS.forEach(function (r, i) {
        if (r.target === 'batteryChrome') permBox.appendChild(el('div', [['data-onlydm-section', '1'], ['data-onlydm-reliable', '1']], tx.secReliable));
        var rw = el('div', [['data-onlydm-row', '1'], ['data-onlydm-check', r.target]]);
        var txt = el('span');
        var tipText = r.target === 'batteryChrome' ? tx.tipBatChrome : r.target === 'chromeChannel' ? tx.tipChannel : null;
        txt.appendChild(tipText ? labelWithInfo(tx[r.label], tipText) : el('span', null, tx[r.label]));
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
        permBox.appendChild(rw);
        if (r.target === 'chromeChannel') {
          btn.disabled = true;
        }
      });
      var note = el('div', [['data-onlydm-note', '1']]);
      sec.appendChild(note);
      var guide = el('div', [['data-onlydm-guide-section', '1']]);
      guide.appendChild(el('div', [['data-onlydm-section', '1']], tx.secGuide));
      var rwz = el('div', [['data-onlydm-row', '1']]);
      rwz.appendChild(el('span', null, tx.rewizard));
      var rbtn = el('button', [['type', 'button'], ['data-onlydm-rewizard', '1']], tx.open);
      rbtn.addEventListener('click', function (e) {
        stop(e);
        if (rbtn.disabled) return;
        closeDialog();
        S.openWizard(0, true);
      });
      rwz.appendChild(rbtn);
      guide.appendChild(rwz);
      btns.push(rbtn);
      sec.appendChild(guide);
      if (!available) {
        notify.sw.disabled = true;
        permBtn.disabled = true;
        for (var i = 0; i < btns.length; i++) btns[i].disabled = true;
        note.textContent = tx.unavailable;
      }
      return { sec: sec, perm: permBox };
    }

    function renderStatus() {
      var d = doc.getElementById(DLG_ID);
      if (!d || !st.lastStatus) return;
      var tx = t();
      var s = st.lastStatus;
      var sw = d.querySelector('#onlydm-notify-toggle');
      if (sw) sw.setAttribute('aria-checked', s.notifyEnabled === false ? 'false' : 'true');
      var dsw = d.querySelector('#onlydm-notify-detail-toggle');
      if (dsw) {
        dsw.setAttribute('aria-checked', s.notifyMode === 'direct' ? 'true' : 'false');
        dsw.disabled = !bridge() || s.notifyEnabled === false;
      }
      ROWS.forEach(function (r) {
        var rw = d.querySelector('[data-onlydm-check="' + r.target + '"]');
        if (!rw) return;
        var st = rw.querySelector('[data-onlydm-state]');
        var done = !!s[r.key];
        var rs = rowState(r, done, tx, true);
        rw.setAttribute('data-onlydm-done', rs[0]);
        st.textContent = rs[1];
        if (r.target === 'chromeChannel') {
          var b = rw.querySelector('[data-onlydm-open]');
          if (b) b.disabled = !bridge() || !done;
        }
      });
    }

    function refreshNotifyStatus() {
      if (doc.getElementById(DLG_ID) || doc.getElementById(WIZ_ID)) { requestStatus(); return; }
      if (S.wantsStatus()) { hookBridge(); requestStatus(); }
    }

    function openDialog() {
      if (doc.getElementById(DLG_ID) || !doc.body) return;
      ensureStyle();
      var tx = t();
      var d = el('div', [['id', DLG_ID], ['role', 'dialog'], ['aria-modal', 'true'], ['aria-label', tx.settings]]);
      var panel = el('div', [['data-onlydm-panel', '1']]);
      var main = el('div', [['data-onlydm-view', 'main']]);
      var sub = el('div', [['data-onlydm-view', 'perm'], ['hidden', '']]);
      var header = el('div', [['data-onlydm-header', '1']]);
      var close = doc.createElement('button');
      close.type = 'button';
      close.setAttribute('data-onlydm-close', '1');
      close.setAttribute('aria-label', tx.close);
      close.innerHTML = BACK_SVG;
      close.addEventListener('click', function (e) { stop(e); closeDialog(); });
      header.appendChild(close);
      header.appendChild(el('span', null, tx.settings));
      main.appendChild(header);
      if (U.isSafe(doc)) main.appendChild(el('div', [['data-onlydm-safe-reason', '1']], tx.safeReason));
      main.appendChild(el('div', [['data-onlydm-section', '1']], tx.secScreen));
      var tray = readTray();
      var inst = switchRow('onlydm-instant-toggle', tx.stories, tray === 'instant', function (next) { applyTrayToggle('instant', next); }, tx.tipInstant);
      var stor = switchRow('onlydm-story-toggle', tx.story, tray === 'story', function (next) { applyTrayToggle('story', next); }, tx.tipStory);
      function applyTrayToggle(which, next) {
        var mode = toggleTray(which, next);
        inst.sw.setAttribute('aria-checked', mode === 'instant' ? 'true' : 'false');
        stor.sw.setAttribute('aria-checked', mode === 'story' ? 'true' : 'false');
      }
      main.appendChild(inst.row);
      main.appendChild(stor.row);
      main.appendChild(switchRow('onlydm-share-preview-toggle', tx.preview, readPreview(), setPreview).row);
      function showSub(on) {
        closeTip();
        if (on) { main.setAttribute('hidden', ''); sub.removeAttribute('hidden'); d.setAttribute('data-onlydm-sub', 'perm'); }
        else { sub.setAttribute('hidden', ''); main.removeAttribute('hidden'); d.removeAttribute('data-onlydm-sub'); }
        if (d.scrollTop) d.scrollTop = 0;
      }
      var built = buildNotifySection(tx, function () { showSub(true); });
      main.appendChild(built.sec);
      var sh = el('div', [['data-onlydm-header', '1']]);
      var sback = el('button', [['type', 'button'], ['data-onlydm-sub-back', '1'], ['aria-label', tx.close]]);
      sback.innerHTML = BACK_SVG;
      sback.addEventListener('click', function (e) { stop(e); showSub(false); });
      sh.appendChild(sback);
      sh.appendChild(el('span', null, tx.perm));
      sub.appendChild(sh);
      sub.appendChild(built.perm);
      panel.appendChild(main);
      panel.appendChild(sub);
      panel.addEventListener('click', function (e) {
        var n = e.target;
        if (!(n && n.closest && n.closest('[data-onlydm-info]'))) closeTip();
      }, true);
      panel.addEventListener('click', stop);
      d.appendChild(panel);
      d.addEventListener('click', closeDialog);
      doc.body.appendChild(d);
      hookBridge();
      if (st.lastStatus) renderStatus();
      requestStatus();
    }

    applyPreview(readPreview());
    applyTray(readTray());

    S.el = el; S.stop = stop; S.switchRow = switchRow; S.t = t; S.send = send; S.bridge = bridge;
    S.requestStatus = requestStatus; S.hookBridge = hookBridge; S.ensureStyle = ensureStyle;
    S.readTray = readTray; S.readPreview = readPreview; S.setPreview = setPreview; S.toggleTray = toggleTray;
    S.ROWS = ROWS; S.openDialog = openDialog; S.closeDialog = closeDialog;

    ns.refreshNotifyStatus = refreshNotifyStatus;
    ns.setSharePreviewSetting = setPreview;
    ns.setStorySetting = setStory;
    ns.setTraySetting = setTray;
    ns.getTraySetting = readTray;

    // 단독 실행(테스트)에서는 번들처럼 파일이 따로 올라오지 않으므로 여기서 이어서 설치한다. 번들에서는 각 파일이 스스로 설치한다.
    if (typeof module !== 'undefined' && module.exports) {
      require('./settings-gear').install(win);
      require('./settings-wizard').install(win);
      require('./notify-guide').install(win);
      require('./notify-card').install(win);
    }
    return ns;
  }

  var api = { install: install, KEY: KEY, TRAY_KEY: TRAY_KEY, resolveTray: resolveTray, nextTray: nextTray };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }

  if (root && typeof root === 'object') {
    install(root);
  }
})(typeof window !== 'undefined' ? window : undefined);
