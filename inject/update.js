(function (root) {
  'use strict';

  // 새 버전 알림 시트. 네이티브가 ns.showUpdate({current, latest, notes})를 부르면
  // DM 목록 화면에서 첫 설정 마법사·설정 창이 닫혀 있을 때 한 번 띄운다(아니면 기다린다).
  var SHEET_ID = 'onlydm-update';
  var STYLE_ID = 'onlydm-update-style';
  var WIZ_ID = 'onlydm-wizard';
  var DLG_ID = 'onlydm-settings-dialog';

  var TEXT = {
    ko: {
      title: '새 버전이 나왔어요', sub: '지금 {current} → 새 버전 {latest}', changes: '바뀐 점',
      hint1: '받은 파일을 설치하면 로그인과 설정은 바뀌지 않아요.',
      hint2: '새 버전과 별개로 지금 앱은 그대로 계속 사용할 수 있어요.',
      download: '다운로드', later: '나중에'
    },
    en: {
      title: 'A new version is out', sub: 'Now {current} → new version {latest}', changes: "What's changed",
      hint1: 'Installing the downloaded file will not change your login or settings.',
      hint2: 'Separately from the new version, you can keep using the current app as it is.',
      download: 'Download', later: 'Later'
    }
  };

  var DOWN_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
    'stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11M7 11l5 5 5-5M5 20h14"/></svg>';

  var S = '#' + SHEET_ID;
  var CSS = S + '{--bg:#FFFFFF;--surface:#EFEFEF;--text:#000000;--text-2:#737373;--border:#DBDBDB;--primary:#0095F6;}\n' +
    '@media (prefers-color-scheme: dark){' + S + '{--bg:#000000;--surface:#262626;--text:#F5F5F5;--text-2:#A8A8A8;--border:#363636;}}\n' +
    S + '{position:fixed;left:0;top:0;right:0;bottom:0;z-index:2147483003;font-family:-apple-system,Roboto,"Noto Sans KR",sans-serif;' +
    'font-size:15px;line-height:1.4;word-break:keep-all;overflow-wrap:break-word;}\n' +
    S + ' [data-onlydm-scrim]{position:fixed;left:0;top:0;right:0;bottom:0;background:rgba(0,0,0,.5);display:flex;align-items:flex-end;}\n' +
    S + ' [data-onlydm-sheet]{width:100%;max-height:90%;overflow-y:auto;box-sizing:border-box;background:var(--bg);color:var(--text);' +
    'border-top:1px solid var(--border);border-radius:20px 20px 0 0;padding:8px 20px 28px;display:flex;flex-direction:column;gap:16px;}\n' +
    S + ' [data-onlydm-grab]{width:40px;height:4px;border-radius:2px;background:var(--border);margin:0 auto;flex:none;}\n' +
    S + ' [data-onlydm-uhead]{display:flex;align-items:center;gap:12px;}\n' +
    S + ' [data-onlydm-uicon]{flex:none;width:44px;height:44px;border-radius:12px;background:var(--primary);color:#FFFFFF;display:flex;align-items:center;justify-content:center;}\n' +
    S + ' [data-onlydm-uicon] svg{width:24px;height:24px;}\n' +
    S + ' [data-onlydm-utitle]{font-size:18px;font-weight:700;}\n' +
    S + ' [data-onlydm-usub]{font-size:13px;color:var(--text-2);}\n' +
    S + ' [data-onlydm-notes-box]{background:var(--surface);border-radius:12px;padding:12px 16px;}\n' +
    S + ' [data-onlydm-notes-label]{font-size:13px;font-weight:700;color:var(--text-2);padding-bottom:4px;}\n' +
    S + ' [data-onlydm-notes]{font-size:14px;white-space:pre-line;max-height:160px;overflow-y:auto;}\n' +
    S + ' [data-onlydm-uhint]{font-size:13px;color:var(--text-2);}\n' +
    S + ' [data-onlydm-udown]{width:100%;height:50px;border:0;border-radius:12px;background:var(--primary);color:#FFFFFF;font-size:16px;font-weight:700;cursor:pointer;}\n' +
    S + ' [data-onlydm-ulater]{width:100%;height:44px;border:0;background:transparent;color:var(--text-2);font-size:15px;cursor:pointer;margin-top:-8px;}';

  function stripV(v) { return String(v).replace(/^\s*[vV]\s*(?=\d)/, ''); }

  // 릴리스 글의 간단한 마크다운을 글자로 바꾼다(결과는 textContent로만 넣는다).
  function plainNotes(md) {
    return String(md).split(/\r?\n/).map(function (line) {
      line = line.replace(/^\s*(?:#{1,6}|>)\s*/, '');
      line = line.replace(/^(\s*)[-*]\s+/, '$1\u2022 ');
      line = line.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');
      line = line.replace(/\*\*([^*]+)\*\*/g, '$1').replace(/__([^_]+)__/g, '$1');
      line = line.replace(/`([^`]*)`/g, '$1');
      return line;
    }).join('\n');
  }

  function install(win) {
    var ns = win.__onlydm = win.__onlydm || {};
    if (win.top !== win) return ns;
    if (ns._update) return ns;
    ns._update = true;
    var doc = win.document;
    var HTML = doc.documentElement;
    var pending = null;
    var open = null; // { latest }

    function el(tag, attrs, text) {
      var n = doc.createElement(tag);
      if (attrs) for (var i = 0; i < attrs.length; i++) n.setAttribute(attrs[i][0], attrs[i][1]);
      if (text != null) n.textContent = text;
      return n;
    }
    function t() {
      var lang = String((HTML && HTML.getAttribute('lang')) || '').toLowerCase();
      return lang.indexOf('ko') === 0 ? TEXT.ko : TEXT.en;
    }
    function send(obj) {
      var b = win.onlydmNative;
      if (!b || typeof b.postMessage !== 'function') return;
      try { b.postMessage(JSON.stringify(obj)); } catch (e) {}
    }
    function ensureStyle() {
      if (doc.getElementById(STYLE_ID)) return;
      var s = doc.createElement('style');
      s.id = STYLE_ID;
      s.textContent = CSS;
      (doc.head || HTML).appendChild(s);
    }
    function close() {
      open = null;
      var n = doc.getElementById(SHEET_ID);
      if (n && n.parentNode) n.parentNode.removeChild(n);
    }
    function skip() {
      if (!open) return;
      var v = open.latest;
      close();
      send({ cmd: 'skipUpdate', version: v });
    }
    function download() {
      if (!open) return;
      close();
      send({ cmd: 'open', target: 'update' });
    }

    function build(req) {
      ensureStyle();
      var tx = t();
      var root = el('div', [['id', SHEET_ID]]);
      var scrim = el('div', [['data-onlydm-scrim', '1']]);
      scrim.addEventListener('click', function (e) { e.stopPropagation(); skip(); });
      var sheet = el('div', [['data-onlydm-sheet', '1'], ['role', 'dialog'], ['aria-modal', 'true'], ['aria-label', tx.title]]);
      sheet.addEventListener('click', function (e) { e.stopPropagation(); });
      sheet.appendChild(el('div', [['data-onlydm-grab', '1']]));
      var head = el('div', [['data-onlydm-uhead', '1']]);
      var icon = el('div', [['data-onlydm-uicon', '1'], ['aria-hidden', 'true']]);
      icon.innerHTML = DOWN_SVG; // 고정 SVG만
      head.appendChild(icon);
      var tw = el('div');
      tw.appendChild(el('div', [['data-onlydm-utitle', '1']], tx.title));
      tw.appendChild(el('div', [['data-onlydm-usub', '1']],
        tx.sub.replace('{current}', function () { return stripV(req.current); }).replace('{latest}', function () { return stripV(req.latest); })));
      head.appendChild(tw);
      sheet.appendChild(head);
      if (req.notes) {
        var box = el('div', [['data-onlydm-notes-box', '1']]);
        box.appendChild(el('div', [['data-onlydm-notes-label', '1']], tx.changes));
        box.appendChild(el('div', [['data-onlydm-notes', '1']], plainNotes(req.notes)));
        sheet.appendChild(box);
      }
      var hint = el('div', [['data-onlydm-uhint', '1']]);
      hint.appendChild(el('div', null, tx.hint1));
      hint.appendChild(el('div', null, tx.hint2));
      sheet.appendChild(hint);
      var down = el('button', [['type', 'button'], ['data-onlydm-udown', '1']], tx.download);
      down.addEventListener('click', function (e) { e.stopPropagation(); download(); });
      sheet.appendChild(down);
      var later = el('button', [['type', 'button'], ['data-onlydm-ulater', '1']], tx.later);
      later.addEventListener('click', function (e) { e.stopPropagation(); skip(); });
      sheet.appendChild(later);
      scrim.appendChild(sheet);
      root.appendChild(scrim);
      return root;
    }

    function ready() {
      return !!doc.body && HTML.getAttribute('data-onlydm-page') === 'inbox' &&
        !doc.getElementById(WIZ_ID) && !doc.getElementById(DLG_ID) &&
        !doc.getElementById('onlydm-notify-sheet');
    }
    function tryShow() {
      if (!pending || open || !ready()) return;
      var req = pending;
      pending = null;
      open = { latest: req.latest };
      doc.body.appendChild(build(req));
    }

    function showUpdate(info) {
      if (!info || typeof info !== 'object') return;
      var latest = info.latest == null ? '' : String(info.latest);
      if (!latest || open) return;
      pending = {
        current: info.current == null ? '' : String(info.current),
        latest: latest,
        notes: info.notes == null ? '' : String(info.notes).trim()
      };
      tryShow();
    }

    if (typeof win.MutationObserver === 'function' && HTML) {
      new win.MutationObserver(function () { if (pending) tryShow(); }).observe(HTML, {
        childList: true, subtree: true, attributes: true, attributeFilter: ['data-onlydm-page']
      });
    }
    if (typeof doc.addEventListener === 'function') doc.addEventListener('DOMContentLoaded', tryShow);

    ns.showUpdate = showUpdate;
    // 폰 뒤로 버튼용(hide.js closeOverlay): 시트가 열려 있으면 '나중에'와 같게 닫고 true.
    ns.updateBack = function () {
      if (!open) return false;
      skip();
      return true;
    };
    return ns;
  }

  var api = { install: install, plainNotes: plainNotes, stripV: stripV };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }

  if (root && typeof root === 'object') {
    install(root);
  }
})(typeof window !== 'undefined' ? window : undefined);
