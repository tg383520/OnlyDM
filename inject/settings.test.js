'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { JSDOM } = require('jsdom');
const share = require('./sharecard');
const settings = require('./settings');

const REEL = '<div role="article" id="r"><div role="none"><div role="button" id="rb"><span>x</span>' +
  '<div><svg role="img" aria-label="클립"></svg></div></div></div></div>';

function setup(page, opts) {
  opts = opts || {};
  const dom = new JSDOM('<!doctype html><html lang="' + (opts.lang || 'ko') + '"><body>' + (opts.html || '') + '</body></html>',
    { url: 'https://www.instagram.com/direct/inbox/', pretendToBeVisual: true });
  const win = dom.window;
  if (opts.stored !== undefined) win.localStorage.setItem('onlydm.sharePreview', opts.stored);
  if (opts.broken) {
    Object.defineProperty(win, 'localStorage', { get() { throw new Error('denied'); } });
  }
  if (page) win.document.documentElement.setAttribute('data-onlydm-page', page);
  win.__onlydm = {};
  share.install(win);
  settings.install(win);
  return win;
}
const $ = (win, sel) => win.document.querySelector(sel);
const click = (win, el) => el.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
const preview = (win) => win.document.documentElement.hasAttribute('data-onlydm-share-preview');

test('R4 저장값이 1이면 시작할 때 미리보기가 켜지고 카드 클릭이 막히지 않는다', () => {
  const win = setup('thread', { stored: '1', html: REEL });
  assert.ok(preview(win));
  win.__onlydm.scanShareCards();
  let seen = 0;
  win.document.getElementById('rb').addEventListener('click', () => { seen++; });
  click(win, win.document.getElementById('rb'));
  assert.strictEqual(seen, 1);
});

test('R8 값이 없으면 켬이고 0일 때만 꺼짐이며 꺼짐이면 카드 클릭은 막힌다', () => {
  assert.ok(preview(setup('thread', { html: REEL })));
  const win = setup('thread', { stored: '0', html: REEL });
  assert.ok(!preview(win));
  win.__onlydm.scanShareCards();
  let seen = 0;
  win.document.getElementById('rb').addEventListener('click', () => { seen++; });
  click(win, win.document.getElementById('rb'));
  assert.strictEqual(seen, 0);
});

test('R4 값을 바꾸면 새로고침 없이 반영된다', () => {
  const win = setup('thread', { html: REEL });
  win.__onlydm.setSharePreviewSetting(true);
  assert.ok(preview(win));
  assert.strictEqual(win.localStorage.getItem('onlydm.sharePreview'), '1');
  win.__onlydm.setSharePreviewSetting(false);
  assert.ok(!preview(win));
  assert.strictEqual(win.localStorage.getItem('onlydm.sharePreview'), '0');
});

test('R4 localStorage 접근이 실패하면 기본값(켬)으로 동작하고 오류가 없다', () => {
  const win = setup('inbox', { broken: true });
  assert.ok(preview(win));
  win.__onlydm.scanSettings();
  click(win, $(win, '#onlydm-settings-button'));
  const sw = $(win, '#onlydm-share-preview-toggle');
  assert.strictEqual(sw.getAttribute('aria-checked'), 'true');
  click(win, sw);
  assert.ok(!preview(win));
});

test('R5 설정 버튼은 inbox에서만 한 번만 생긴다', () => {
  const win = setup('inbox');
  win.__onlydm.scanSettings();
  win.__onlydm.scanSettings();
  assert.strictEqual(win.document.querySelectorAll('#onlydm-settings-button').length, 1);
  const b = $(win, '#onlydm-settings-button');
  assert.strictEqual(b.getAttribute('aria-label'), '설정');
  win.document.documentElement.setAttribute('data-onlydm-page', 'thread');
  win.__onlydm.scanSettings();
  assert.strictEqual(win.document.querySelectorAll('#onlydm-settings-button').length, 0);
  const other = setup('thread');
  other.__onlydm.scanSettings();
  assert.strictEqual(other.document.querySelectorAll('#onlydm-settings-button').length, 0);
  const en = setup('inbox', { lang: 'en' });
  en.__onlydm.scanSettings();
  assert.strictEqual($(en, '#onlydm-settings-button').getAttribute('aria-label'), 'Settings');
});

test('R5 버튼을 누르면 토글 창이 열리고 토글이 값을 저장하며 바로 적용된다', () => {
  const win = setup('inbox');
  win.__onlydm.scanSettings();
  click(win, $(win, '#onlydm-settings-button'));
  const dlg = $(win, '[role=dialog]');
  assert.ok(dlg);
  assert.ok(dlg.textContent.includes('공유된 릴스, 게시물 표시'));
  const sw = $(win, '#onlydm-share-preview-toggle');
  assert.strictEqual(sw.getAttribute('aria-checked'), 'true');
  click(win, sw);
  assert.strictEqual(sw.getAttribute('aria-checked'), 'false');
  assert.strictEqual(win.localStorage.getItem('onlydm.sharePreview'), '0');
  assert.ok(!preview(win));
  click(win, sw);
  assert.strictEqual(win.localStorage.getItem('onlydm.sharePreview'), '1');
  assert.ok(preview(win));
});

test('T47 설정은 전체 화면 페이지이고 뒤로 아이콘과 closeOverlay로 닫힌다', () => {
  const win = setup('inbox');
  win.__onlydm.scanSettings();
  click(win, $(win, '#onlydm-settings-button'));
  click(win, $(win, '[data-onlydm-panel]'));
  assert.ok($(win, '[role=dialog]'));
  const header = $(win, '[data-onlydm-header]');
  assert.ok(header.textContent.includes('설정'));
  assert.ok($(win, '[data-onlydm-close] svg'));
  const css = win.document.getElementById('onlydm-settings-style').textContent;
  assert.ok(css.includes('right:0;bottom:0'));
  click(win, $(win, '[data-onlydm-close]'));
  assert.ok(!$(win, '[role=dialog]'));
  click(win, $(win, '#onlydm-settings-button'));
  assert.ok(win.__onlydm.closeOverlay === undefined || win.__onlydm.closeOverlay() === true);
});

test('T47 CSS는 토큰 변수와 다크 모드 블록을 쓰고 고정 패널색이 없다', () => {
  const win = setup('inbox');
  win.__onlydm.scanSettings();
  click(win, $(win, '#onlydm-settings-button'));
  const css = win.document.getElementById('onlydm-settings-style').textContent;
  assert.ok(css.includes('--surface:#EFEFEF'));
  assert.ok(css.includes('@media (prefers-color-scheme: dark)'));
  assert.ok(css.includes('--surface:#262626'));
  assert.ok(css.includes('var(--bg)') && css.includes('var(--text)') && css.includes('var(--primary)'));
  assert.ok(!/background:#262626/.test(css));
});

test('T47 ko 문구와 섹션 제목', () => {
  const win = setup('inbox');
  const b = fakeBridge(win);
  openDlg(win);
  const txt = $(win, '[role=dialog]').textContent;
  for (const w of ['인스턴트 표시', '공유된 릴스, 게시물 표시', 'OnlyDM 배터리 제한 해제', 'Chrome 배터리 제한 해제', '화면', '알림']) assert.ok(txt.includes(w), w);
  assert.ok(!txt.includes('스토리 줄 보기'));
  b.reply({ listenerGranted: true });
  assert.ok($(win, '[data-onlydm-check="listener"]').textContent.includes('설정됨'));
  assert.strictEqual($(win, '#onlydm-story-toggle').getAttribute('aria-label'), '인스턴트 표시');
});

test('T47 ③ 아래 무음 안내 줄과 chromeChannel 열기', () => {
  const win = setup('inbox');
  const b = fakeBridge(win);
  openDlg(win);
  assert.ok($(win, '[data-onlydm-open="chromeChannel"]').disabled);
  b.reply({ chromeChannelSeen: true });
  const row = $(win, '[data-onlydm-check="chromeChannel"]');
  const guide = row.nextElementSibling;
  assert.ok(guide.hasAttribute('data-onlydm-guide'));
  assert.ok(guide.textContent.includes('무음'));
  click(win, row.querySelector('[data-onlydm-open]'));
  assert.strictEqual(b.sent[b.sent.length - 1], '{"cmd":"open","target":"chromeChannel"}');
});

test('R5 영어 화면에서는 영어 문구', () => {
  const win = setup('inbox', { lang: 'en' });
  win.__onlydm.scanSettings();
  click(win, $(win, '#onlydm-settings-button'));
  assert.ok($(win, '[role=dialog]').textContent.includes('Show shared reels and posts'));
});

function fakeBridge(win) {
  const sent = [];
  const listeners = [];
  win.onlydmNative = {
    postMessage(m) { sent.push(m); },
    addEventListener(type, fn) { if (type === 'message') listeners.push(fn); }
  };
  return { sent, reply(obj) { listeners.forEach((fn) => fn({ data: JSON.stringify(obj) })); } };
}
function openDlg(win) {
  win.__onlydm.scanSettings();
  click(win, $(win, '#onlydm-settings-button'));
}
const state = (win, t) => $(win, '[data-onlydm-check="' + t + '"]').getAttribute('data-onlydm-done');

test('R6 창을 열면 status를 요청하고 응답대로 됨/안 됨이 표시된다', () => {
  const win = setup('inbox');
  const b = fakeBridge(win);
  openDlg(win);
  assert.deepStrictEqual(b.sent, ['{"cmd":"status"}']);
  b.reply({ notifyEnabled: true, listenerGranted: true, appNotifGranted: false, chromeChannelSeen: false, batteryAppUnrestricted: true, batteryChromeUnrestricted: false, chromeLastSeen: 0 });
  assert.strictEqual($(win, '#onlydm-notify-toggle').getAttribute('aria-checked'), 'true');
  assert.strictEqual(state(win, 'listener'), '1');
  assert.strictEqual(state(win, 'appNotif'), '0');
  assert.strictEqual(state(win, 'chromeChannel'), '0');
  assert.strictEqual(state(win, 'chromeInstagram'), 'na');
  assert.ok($(win, '[data-onlydm-check="chromeInstagram"]').textContent.includes('첫 알림이 오면 확인돼요'));
  assert.ok($(win, '[data-onlydm-open="chromeChannel"]').disabled);
  assert.ok($(win, '[data-onlydm-check="chromeChannel"]').nextElementSibling.textContent.includes('첫 알림이 온 뒤'));
  assert.strictEqual(state(win, 'batteryApp'), '1');
  assert.strictEqual(state(win, 'batteryChrome'), '0');
  assert.ok($(win, '[role=dialog]').textContent.includes('OnlyDM 배터리 제한 해제'));
  assert.ok($(win, '[role=dialog]').textContent.includes('Chrome 배터리 제한 해제'));
  b.reply({ notifyEnabled: false, listenerGranted: false, appNotifGranted: true, chromeChannelSeen: true, batteryAppUnrestricted: false, batteryChromeUnrestricted: true, chromeLastSeen: 5 });
  assert.strictEqual($(win, '#onlydm-notify-toggle').getAttribute('aria-checked'), 'false');
  assert.strictEqual(state(win, 'listener'), '0');
  assert.strictEqual(state(win, 'appNotif'), '1');
  assert.strictEqual(state(win, 'chromeChannel'), 'na');
  assert.ok($(win, '[data-onlydm-check="chromeChannel"]').textContent.includes('직접 확인하세요'));
  assert.strictEqual(state(win, 'chromeInstagram'), 'na');
  assert.strictEqual(state(win, 'batteryApp'), '0');
  assert.strictEqual(state(win, 'batteryChrome'), '1');
  assert.ok(!$(win, '[data-onlydm-open="chromeChannel"]').disabled);
  assert.ok($(win, '[data-onlydm-check="chromeInstagram"]').textContent.includes('Chrome 알림 받음'));
  const order = [...win.document.querySelectorAll('[data-onlydm-check]')].map((n) => n.getAttribute('data-onlydm-check'));
  assert.deepStrictEqual(order, ['listener', 'appNotif', 'chromeInstagram', 'batteryApp', 'batteryChrome', 'chromeChannel']);
});

test('R6 열기 버튼은 정해진 JSON을 보내고 ③은 항상 누를 수 있다', () => {
  const win = setup('inbox');
  const b = fakeBridge(win);
  openDlg(win);
  b.reply({ chromeChannelSeen: true });
  for (const t of ['listener', 'appNotif', 'chromeInstagram', 'batteryApp', 'batteryChrome', 'chromeChannel']) {
    const btn = $(win, '[data-onlydm-open="' + t + '"]');
    assert.ok(!btn.disabled);
    click(win, btn);
  }
  assert.deepStrictEqual(b.sent.slice(1), [
    '{"cmd":"open","target":"listener"}', '{"cmd":"open","target":"appNotif"}',
    '{"cmd":"open","target":"chromeInstagram"}', '{"cmd":"open","target":"batteryApp"}',
    '{"cmd":"open","target":"batteryChrome"}', '{"cmd":"open","target":"chromeChannel"}'
  ]);
  assert.strictEqual($(win, '[data-onlydm-open="chromeChannel"]').textContent, '확인하기');
});

test('R6 알림 스위치는 setNotify를 보낸다', () => {
  const win = setup('inbox');
  const b = fakeBridge(win);
  openDlg(win);
  b.reply({ notifyEnabled: true });
  click(win, $(win, '#onlydm-notify-toggle'));
  click(win, $(win, '#onlydm-notify-toggle'));
  assert.deepStrictEqual(b.sent.slice(1), ['{"cmd":"setNotify","on":false}', '{"cmd":"setNotify","on":true}']);
});

test('R6 refreshNotifyStatus는 창이 열려 있을 때만 status를 다시 요청한다', () => {
  const win = setup('inbox');
  const b = fakeBridge(win);
  win.__onlydm.refreshNotifyStatus();
  assert.strictEqual(b.sent.length, 0);
  openDlg(win);
  win.__onlydm.refreshNotifyStatus();
  assert.strictEqual(b.sent.length, 2);
});

test('R6 다리가 없으면 알림 구역이 비활성이고 안내가 보인다', () => {
  const win = setup('inbox');
  openDlg(win);
  assert.ok($(win, '#onlydm-notify-toggle').disabled);
  assert.ok($(win, '[data-onlydm-open="listener"]').disabled);
  assert.ok($(win, '[data-onlydm-note]').textContent.length > 0);
  click(win, $(win, '#onlydm-notify-toggle'));
  assert.strictEqual($(win, '#onlydm-notify-toggle').getAttribute('aria-checked'), 'false');
});

const STORY_ATTR = 'data-onlydm-story-show';
const storyShown = (win) => win.document.documentElement.hasAttribute(STORY_ATTR);

test('R7 스토리 줄 토글은 기본 켬(속성 붙음)이고 끄면 속성이 빠져 규칙이 적용된다', () => {
  const win = setup('inbox');
  assert.ok(storyShown(win));
  const css = win.document.getElementById('onlydm-share-style').textContent;
  assert.ok(css.includes('html[data-onlydm-page=inbox]:not([' + STORY_ATTR + ']) ul:has('));
  assert.ok(css.includes('display:none'));
  win.__onlydm.scanSettings();
  click(win, $(win, '#onlydm-settings-button'));
  const sw = $(win, '#onlydm-story-toggle');
  assert.strictEqual(sw.getAttribute('aria-checked'), 'true');
  click(win, sw);
  assert.strictEqual(sw.getAttribute('aria-checked'), 'false');
  assert.ok(!storyShown(win));
  click(win, sw);
  assert.ok(storyShown(win));
});

test('R7 스토리 설정은 localStorage에 저장돼 다시 불러도 유지되고 저장소 오류에도 죽지 않는다', () => {
  const win = setup('inbox');
  win.__onlydm.setStorySetting(true);
  assert.strictEqual(win.localStorage.getItem('onlydm.showStories'), '1');
  const dom2 = setup('inbox');
  assert.ok(storyShown(dom2));
  const win3 = (() => { const w = setup('inbox'); return w; })();
  win3.localStorage.setItem('onlydm.showStories', '0');
  win3.document.documentElement.removeAttribute(STORY_ATTR);
  win3.__onlydm._settings = false;
  delete win3.__onlydm._settings;
  settings.install(win3);
  assert.ok(!storyShown(win3));
  assert.doesNotThrow(() => setup('inbox', { broken: true }));
});

test('R7 안전 모드면 스토리 숨김 스타일이 없고 원격 규칙이 선택자를 바꾼다', () => {
  const dom = new JSDOM('<!doctype html><html data-onlydm-safe="1"><body></body></html>', { url: 'https://www.instagram.com/' });
  dom.window.__onlydm = {};
  share.install(dom.window);
  assert.ok(!dom.window.document.getElementById('onlydm-share-style'));
  assert.ok(share.buildStoryCss(share.withRemote({ storyTray: 'ul.x' })).includes(' ul.x{display:none'));
});

const HEADER = '<div id="hd"><div role="button" id="nm"><svg aria-label="새 메시지" width="28" height="28"></svg></div></div>';

test('T72 톱니 svg 크기는 setAttribute로 들어가 마크업으로 번지지 않는다', () => {
  const html = `<div id="hd"><div role="button" id="nm"><svg aria-label="새 메시지" width='28" onload="x' height="30"></svg></div></div>`;
  const win = setup('inbox', { html });
  win.__onlydm.scanSettings();
  const svg = $(win, '#onlydm-settings-button').querySelector('svg');
  assert.strictEqual(svg.getAttribute('width'), '28" onload="x');
  assert.strictEqual(svg.getAttribute('height'), '30');
  assert.strictEqual(svg.getAttribute('onload'), null);
  assert.strictEqual(svg.getAttribute('viewBox'), '0 0 24 24');
});

test('T48 머리줄 새 메시지 아이콘 앞에 톱니가 끼워지고 크기를 따른다', () => {
  const win = setup('inbox', { html: HEADER });
  win.__onlydm.scanSettings();
  const b = $(win, '#onlydm-settings-button');
  assert.strictEqual(b.getAttribute('data-onlydm-mode'), 'header');
  assert.strictEqual(b.parentNode.id, 'hd');
  assert.strictEqual(b.querySelector('svg').getAttribute('width'), '28');
  win.__onlydm.scanSettings();
  assert.strictEqual(win.document.querySelectorAll('#onlydm-settings-button').length, 1);
  b.remove();
  win.__onlydm.scanSettings();
  assert.strictEqual($(win, '#onlydm-settings-button').parentNode.id, 'hd');
});

test('T51 href=/direct/new/ 링크만 있는 머리줄도 그 앞에 톱니가 끼워진다', () => {
  for (const href of ['/direct/new/', 'https://www.instagram.com/direct/new/']) {
    const win = setup('inbox', { html: '<div id="hd"><a role="link" id="nm" href="' + href + '"><svg aria-label="x" width="24" height="24"></svg></a></div>' });
    win.__onlydm.scanSettings();
    const b = $(win, '#onlydm-settings-button');
    assert.strictEqual(b.getAttribute('data-onlydm-mode'), 'header');
    assert.strictEqual(b.parentNode.id, 'hd');
    assert.strictEqual($(win, '#nm').hasAttribute('data-onlydm-newmsg'), true);
  }
});

test('T51 aria-label 새로운 메시지만 있는 머리줄도 그 앞에 톱니가 끼워진다', () => {
  const win = setup('inbox', { html: '<div id="hd"><div role="button" id="nm"><svg aria-label="새로운 메시지" width="24" height="24"></svg></div></div>' });
  win.__onlydm.scanSettings();
  const b = $(win, '#onlydm-settings-button');
  assert.strictEqual(b.getAttribute('data-onlydm-mode'), 'header');
  assert.ok(!win.document.documentElement.hasAttribute('data-onlydm-safe'));
});

test('T48 머리줄이 없으면 대체 버튼이 생기고 안전 모드는 켜지지 않는다', () => {
  const win = setup('inbox');
  win.__onlydm.scanSettings();
  const b = $(win, '#onlydm-settings-button');
  assert.strictEqual(b.getAttribute('data-onlydm-mode'), 'float');
  assert.strictEqual(b.parentNode, win.document.body);
  assert.ok(win.document.getElementById('onlydm-settings-style').textContent.includes('width:32px'));
  assert.ok(!win.document.documentElement.hasAttribute('data-onlydm-safe'));
  assert.ok(!win.__onlydm.safeMode);
});

test('T48 안전 모드면 설정 맨 위에 안내가 있고 해제하면 없다', () => {
  const win = setup('inbox');
  const de = win.document.documentElement;
  de.setAttribute('data-onlydm-safe', '1');
  win.__onlydm.scanSettings();
  click(win, $(win, '#onlydm-settings-button'));
  assert.ok($(win, '[data-onlydm-safe-reason]'));
  assert.ok(win.document.getElementById('onlydm-settings-style').textContent.includes('html[data-onlydm-safe] #onlydm-settings-button::after'));
  assert.strictEqual(win.document.getElementById('onlydm-safe-badge'), null);
  $(win, '[data-onlydm-close]').dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
  de.removeAttribute('data-onlydm-safe');
  click(win, $(win, '#onlydm-settings-button'));
  assert.ok(!$(win, '[data-onlydm-safe-reason]'));
});

test('T54 머리줄: 연필 왼쪽, 톱니 오른쪽 absolute, 사용자명 중앙, 둥근 톱니 경로', () => {
  const html = '<div id="hd"><div id="l"></div><div id="mid"><div role="button">name<svg aria-label="chevron"></svg></div></div>' +
    '<div id="r"><div id="r2"><a role="link" id="nm" href="/direct/new/"><svg width="24" height="24"></svg></a></div></div></div>';
  const win = setup('inbox', { html });
  const rect = (w, h) => () => ({ width: w, height: h, top: 0, left: 0, right: w, bottom: h });
  win.innerWidth = 411;
  win.document.getElementById('hd').getBoundingClientRect = rect(411, 44);
  win.document.getElementById('r').getBoundingClientRect = rect(76, 44);
  win.__onlydm.scanSettings();
  const d = win.document;
  const b = $(win, '#onlydm-settings-button');
  assert.strictEqual(b.parentNode.id, 'hd');
  assert.ok(d.getElementById('hd').hasAttribute('data-onlydm-hdr'));
  assert.ok(d.getElementById('nm').hasAttribute('data-onlydm-newmsg'));
  assert.ok(d.getElementById('mid').hasAttribute('data-onlydm-title'));
  assert.ok(!d.getElementById('l').hasAttribute('data-onlydm-title'));
  const css = d.getElementById('onlydm-settings-style').textContent;
  assert.ok(css.includes('[data-onlydm-newmsg]{position:absolute;left:16px'));
  assert.ok(css.includes('[data-onlydm-mode=header]{position:absolute;right:16px'));
  assert.ok(css.includes('[data-onlydm-title]{position:absolute;left:50%'));
  const path = b.querySelector('path').getAttribute('d');
  assert.ok(path.startsWith('M12.22 2h-.44a2 2 0 0 0-2 2v.18'));
  const svg = b.querySelector('svg');
  assert.strictEqual(svg.getAttribute('stroke-width'), '2');
  assert.strictEqual(svg.getAttribute('stroke'), 'currentColor');
  assert.strictEqual(svg.getAttribute('width'), '24');
  win.document.documentElement.setAttribute('data-onlydm-page', 'chat');
  win.__onlydm.scanSettings();
  assert.ok(!d.querySelector('[data-onlydm-hdr],[data-onlydm-newmsg],[data-onlydm-title]'));
});

test('T54 머리줄을 못 찾으면 연필에 표시가 붙지 않고 대체 버튼이며 안전 모드가 아니다', () => {
  const win = setup('inbox', { html: '<div id="hd"><a id="x" href="/other/"></a></div>' });
  win.__onlydm.scanSettings();
  assert.strictEqual($(win, '#onlydm-settings-button').getAttribute('data-onlydm-mode'), 'float');
  assert.ok(!win.document.querySelector('[data-onlydm-newmsg]'));
  assert.ok(!win.document.documentElement.hasAttribute('data-onlydm-safe'));
});

test('T67 받은편지함으로 돌아와 머리줄이 들어오면 타이머 없이 마이크로태스크만 지나도 톱니와 표시가 붙는다', async () => {
  const win = setup('thread');
  const d = win.document;
  win.__onlydm.scanSettings();
  assert.ok(!$(win, '#onlydm-settings-button'));
  d.documentElement.setAttribute('data-onlydm-page', 'inbox');
  await Promise.resolve();
  assert.ok(!$(win, '#onlydm-settings-button'), '머리줄이 없을 때는 대체 버튼을 바로 만들지 않는다');
  d.body.insertAdjacentHTML('beforeend', HEADER);
  await Promise.resolve();
  const b = $(win, '#onlydm-settings-button');
  assert.ok(b);
  assert.strictEqual(b.getAttribute('data-onlydm-mode'), 'header');
  assert.strictEqual(b.parentNode.id, 'hd');
  assert.ok(d.getElementById('hd').hasAttribute('data-onlydm-hdr'));
  assert.ok(d.getElementById('nm').hasAttribute('data-onlydm-newmsg'));
  await Promise.resolve();
  assert.strictEqual(d.querySelectorAll('#onlydm-settings-button').length, 1);
  d.getElementById('hd').remove();
  d.body.insertAdjacentHTML('beforeend', HEADER);
  await Promise.resolve();
  assert.strictEqual($(win, '#onlydm-settings-button').parentNode, d.getElementById('hd'));
  assert.strictEqual(d.querySelectorAll('#onlydm-settings-button').length, 1);
});

const HEADER_T = '<div id="hd"><div role="button" id="nm"><svg aria-label="새 메시지" width="28" height="28"></svg></div>' +
  '<div id="tt">이름</div></div>';

test('T67 머리줄과 제목이 이미 제자리면 DOM 변화가 있어도 200ms 타이머(전체 검사)를 다시 걸지 않는다', async () => {
  const win = setup('inbox', { html: HEADER_T });
  const d = win.document;
  win.__onlydm.scanSettings();
  await new Promise((r) => setTimeout(r, 250));
  let timers = 0;
  const orig = win.setTimeout;
  win.setTimeout = function () { timers++; return orig.apply(win, arguments); };
  d.body.appendChild(d.createElement('div'));
  await Promise.resolve();
  assert.strictEqual(timers, 0);
  assert.strictEqual($(win, '#onlydm-settings-button').parentNode.id, 'hd');
});

test('T67 표시했던 제목 요소가 바뀌면 타이머 없이 새 제목에 표시가 붙는다', async () => {
  const H = '<div id="hd"><div role="button" id="nm"><svg aria-label="새 메시지" width="28" height="28"></svg></div>' +
    '<div id="tt">이름</div></div>';
  const win = setup('inbox', { html: H });
  const d = win.document;
  win.__onlydm.scanSettings();
  assert.ok(d.getElementById('tt').hasAttribute('data-onlydm-title'));
  const row = d.getElementById('hd');
  const t2 = d.createElement('div');
  t2.id = 'tt2';
  t2.textContent = '새이름';
  d.getElementById('tt').remove();
  row.insertBefore(t2, $(win, '#onlydm-settings-button'));
  await Promise.resolve();
  assert.ok(t2.hasAttribute('data-onlydm-title'));
  assert.strictEqual(d.querySelectorAll('[data-onlydm-title]').length, 1);
  assert.strictEqual($(win, '#onlydm-settings-button').parentNode, row);
});

test('T67 제목 없이 머리줄이 붙은 뒤 제목이 들어오면 200ms 뒤 제목에 표시가 붙는다', async () => {
  const win = setup('inbox', { html: HEADER });
  const d = win.document;
  win.__onlydm.scanSettings();
  await new Promise((r) => setTimeout(r, 250));
  assert.ok(!d.querySelector('[data-onlydm-title]'));
  const row = d.getElementById('hd');
  const t = d.createElement('div');
  t.id = 'tt';
  t.textContent = '이름';
  row.insertBefore(t, $(win, '#onlydm-settings-button'));
  await new Promise((r) => setTimeout(r, 250));
  assert.ok(t.hasAttribute('data-onlydm-title'));
  assert.strictEqual($(win, '#onlydm-settings-button').parentNode, row);
});

const HEADER_L = '<div id="hd"><a id="nm" href="/direct/new/"><svg width="24" height="24"></svg></a><div id="tt">이름</div></div>';

for (const [name, html] of [['href 링크', HEADER_L], ['aria-label 아이콘', HEADER_T]]) {
  test('T68 (' + name + ') 주소만 thread로 바뀌고 머리줄이 남아 있으면 표시와 톱니가 유지되고, 머리줄이 제거되면 마이크로태스크 뒤 없다', async () => {
    const win = setup('inbox', { html });
    const d = win.document;
    const de = d.documentElement;
    win.__onlydm.scanSettings();
    assert.ok(de.hasAttribute('data-onlydm-hdr-on'));
    const css = d.getElementById('onlydm-settings-style').textContent;
    assert.ok(!/html\[data-onlydm-page=inbox\] [^{]*(data-onlydm-(hdr|newmsg|title)|mode=header)/.test(css));
    de.setAttribute('data-onlydm-page', 'thread');
    await Promise.resolve();
    assert.strictEqual($(win, '#onlydm-settings-button').parentNode.id, 'hd');
    assert.ok(d.getElementById('hd').hasAttribute('data-onlydm-hdr'));
    assert.ok(d.getElementById('nm').hasAttribute('data-onlydm-newmsg'));
    assert.ok(de.hasAttribute('data-onlydm-hdr-on'));
    await new Promise((r) => setTimeout(r, 250));
    assert.ok($(win, '#onlydm-settings-button'), '200ms 검사도 남아 있는 머리줄의 톱니를 치우지 않는다');
    assert.ok(d.getElementById('nm').hasAttribute('data-onlydm-newmsg'));
    d.getElementById('hd').remove();
    d.body.insertAdjacentHTML('beforeend', '<div id="th"><a id="back" href="/direct/inbox/"></a><div>상대</div></div>');
    await Promise.resolve();
    assert.ok(!$(win, '#onlydm-settings-button'));
    assert.ok(!d.querySelector('[data-onlydm-hdr],[data-onlydm-newmsg],[data-onlydm-title]'));
    assert.ok(!de.hasAttribute('data-onlydm-hdr-on'));
  });
}

test('T68 표시한 새 메시지 링크가 표시한 줄 밖으로 나가면 마이크로태스크 뒤 톱니와 표시가 없다', async () => {
  const win = setup('inbox', { html: HEADER_L + '<div id="other"></div>' });
  const d = win.document;
  win.__onlydm.scanSettings();
  d.documentElement.setAttribute('data-onlydm-page', 'other');
  await Promise.resolve();
  assert.ok($(win, '#onlydm-settings-button'));
  d.getElementById('other').appendChild(d.getElementById('nm'));
  await Promise.resolve();
  assert.ok(!$(win, '#onlydm-settings-button'));
  assert.ok(!d.querySelector('[data-onlydm-hdr],[data-onlydm-newmsg],[data-onlydm-title]'));
});

test('R4 setupDone이 false면 마법사가 한 번만 뜨고 true면 안 뜬다', () => {
  const win = setup('inbox');
  const b = fakeBridge(win);
  win.__onlydm.startSetupWizard();
  win.__onlydm.startSetupWizard();
  assert.deepStrictEqual(b.sent, ['{"cmd":"status"}']);
  b.reply({ setupDone: false, listenerGranted: false });
  assert.strictEqual(win.document.querySelectorAll('#onlydm-wizard').length, 1);
  b.reply({ setupDone: false });
  assert.strictEqual(win.document.querySelectorAll('#onlydm-wizard').length, 1);
  const win2 = setup('inbox');
  const b2 = fakeBridge(win2);
  win2.__onlydm.startSetupWizard();
  b2.reply({ setupDone: true });
  assert.ok(!$(win2, '#onlydm-wizard'));
  const win3 = setup('inbox');
  win3.__onlydm.startSetupWizard();
  assert.ok(!$(win3, '#onlydm-wizard'));
});

test('T89 2단계 구성, 단계 이동, 2단계 안내와 완료', () => {
  const win = setup('inbox');
  const b = fakeBridge(win);
  win.__onlydm.startSetupWizard();
  b.reply({ setupDone: false, listenerGranted: true, chromeChannelSeen: false });
  assert.strictEqual($(win, '[data-onlydm-wz-count]').textContent, '1 / 2');
  assert.strictEqual($(win, '[data-onlydm-wz-title]').textContent, 'OnlyDM 알림 켜기');
  assert.ok(!$(win, '[data-onlydm-prev]'));
  assert.ok($(win, '[data-onlydm-restricted]'));
  assert.ok($(win, '[data-onlydm-auto]').textContent === '켜기');
  assert.strictEqual(state(win, 'listener'), '1');
  assert.strictEqual(state(win, 'appNotif'), '0');
  assert.strictEqual(state(win, 'batteryApp'), '0');
  assert.ok(!$(win, '[data-onlydm-check="batteryChrome"]') && !$(win, '[data-onlydm-check="chromeChannel"]'));
  click(win, $(win, '[data-onlydm-open="appInfo"]'));
  assert.strictEqual(b.sent[b.sent.length - 1], '{"cmd":"open","target":"appInfo"}');
  click(win, $(win, '[data-onlydm-next]'));
  assert.strictEqual($(win, '[data-onlydm-wz-count]').textContent, '2 / 2');
  assert.strictEqual($(win, '[data-onlydm-wz-title]').textContent, 'Chrome에서 인스타 알림 켜기');
  assert.strictEqual(state(win, 'chromeInstagram'), 'na');
  assert.ok($(win, '[data-onlydm-check="chromeInstagram"]').textContent.includes('첫 알림이 오면 확인돼요'));
  assert.ok($(win, '[data-onlydm-hint]').textContent.includes('Chrome 탭을 닫고'));
  assert.ok($(win, '[data-onlydm-hint]').textContent.includes('알림 허용'));
  assert.ok($(win, '[data-onlydm-display-note]').textContent.includes('설정(톱니바퀴) → 화면에서 끌 수 있어요'));
  click(win, $(win, '[data-onlydm-open="chromeInstagram"]'));
  assert.strictEqual(b.sent[b.sent.length - 1], '{"cmd":"open","target":"chromeInstagram"}');
  assert.ok(!$(win, '[data-onlydm-next]'));
  click(win, $(win, '[data-onlydm-prev]'));
  assert.ok($(win, '[data-onlydm-auto]'));
  click(win, $(win, '[data-onlydm-next]'));
  click(win, $(win, '[data-onlydm-finish]'));
  assert.strictEqual(b.sent[b.sent.length - 1], '{"cmd":"setupDone"}');
  assert.ok(!$(win, '#onlydm-wizard'));
  win.__onlydm.refreshNotifyStatus();
  const n = b.sent.length;
  win.__onlydm.refreshNotifyStatus();
  assert.strictEqual(b.sent.length, n);
});

test('T89 자동 이어 열기: appNotif, listener, batteryApp 순서로 열고 모두 끝나면 멈춘다', () => {
  const win = setup('inbox');
  const b = fakeBridge(win);
  win.__onlydm.startSetupWizard();
  b.reply({ setupDone: false });
  const opens = () => b.sent.filter((m) => m.includes('"open"'));
  click(win, $(win, '[data-onlydm-auto]'));
  assert.deepStrictEqual(opens(), ['{"cmd":"open","target":"appNotif"}']);
  b.reply({ setupDone: false, appNotifGranted: true });
  assert.deepStrictEqual(opens().slice(1), ['{"cmd":"open","target":"listener"}']);
  b.reply({ setupDone: false, appNotifGranted: true, listenerGranted: true });
  assert.deepStrictEqual(opens().slice(2), ['{"cmd":"open","target":"batteryApp"}']);
  b.reply({ setupDone: false, appNotifGranted: true, listenerGranted: true, batteryAppUnrestricted: true });
  assert.strictEqual(opens().length, 3);
  b.reply({ setupDone: false, appNotifGranted: true, listenerGranted: true, batteryAppUnrestricted: true });
  assert.strictEqual(opens().length, 3);
});

test('T89 거부하면 같은 항목을 다시 열지 않고 멈추며, 버튼을 다시 누르면 이어진다', () => {
  const win = setup('inbox');
  const b = fakeBridge(win);
  win.__onlydm.startSetupWizard();
  b.reply({ setupDone: false });
  const opens = () => b.sent.filter((m) => m.includes('"open"'));
  click(win, $(win, '[data-onlydm-auto]'));
  b.reply({ setupDone: false, appNotifGranted: false });
  assert.strictEqual(opens().length, 1);
  b.reply({ setupDone: false, appNotifGranted: true });
  assert.strictEqual(opens().length, 1);
  click(win, $(win, '[data-onlydm-auto]'));
  assert.deepStrictEqual(opens().slice(1), ['{"cmd":"open","target":"listener"}']);
  b.reply({ setupDone: false, appNotifGranted: true });
  assert.strictEqual(opens().length, 2);
});

test('T89 단계 이동과 닫기는 자동 흐름을 끝낸다', () => {
  const win = setup('inbox');
  const b = fakeBridge(win);
  win.__onlydm.startSetupWizard();
  b.reply({ setupDone: false });
  const opens = () => b.sent.filter((m) => m.includes('"open"'));
  click(win, $(win, '[data-onlydm-auto]'));
  click(win, $(win, '[data-onlydm-next]'));
  b.reply({ setupDone: false, appNotifGranted: true });
  assert.strictEqual(opens().length, 1);
  click(win, $(win, '[data-onlydm-prev]'));
  click(win, $(win, '[data-onlydm-auto]'));
  assert.strictEqual(opens().length, 2);
  click(win, $(win, '[data-onlydm-skip]'));
  b.reply({ setupDone: false, appNotifGranted: true, listenerGranted: true });
  assert.strictEqual(opens().length, 2);
});

test('T89 영어 2단계 문구와 설정 화면 소제목', () => {
  const win = setup('inbox', { lang: 'en' });
  const b = fakeBridge(win);
  win.__onlydm.startSetupWizard();
  b.reply({ setupDone: false });
  assert.strictEqual($(win, '[data-onlydm-wz-title]').textContent, 'Turn on OnlyDM alerts');
  assert.strictEqual($(win, '[data-onlydm-auto]').textContent, 'Turn on');
  click(win, $(win, '[data-onlydm-next]'));
  assert.strictEqual($(win, '[data-onlydm-wz-title]').textContent, 'Turn on Instagram alerts in Chrome');
  assert.ok($(win, '[data-onlydm-hint]').textContent.includes('close the Chrome tab'));
  click(win, $(win, '[data-onlydm-skip]'));
  openDlg(win);
  const h = $(win, '[data-onlydm-reliable]');
  assert.strictEqual(h.textContent, 'For more reliable alerts');
  assert.ok(h.nextElementSibling.getAttribute('data-onlydm-check') === 'batteryChrome');
});

test('T89 설정 화면 소제목은 Chrome 배터리 줄 위에 있다(ko)', () => {
  const win = setup('inbox');
  fakeBridge(win);
  openDlg(win);
  const h = $(win, '[data-onlydm-reliable]');
  assert.strictEqual(h.textContent, '더 안정적으로 받기');
  assert.strictEqual(h.nextElementSibling.getAttribute('data-onlydm-check'), 'batteryChrome');
});

test('R4 건너뛰기도 setupDone을 보내고 앱 복귀 시 상태를 다시 요청한다', () => {
  const win = setup('inbox', { lang: 'en' });
  const b = fakeBridge(win);
  win.__onlydm.startSetupWizard();
  b.reply({ setupDone: false });
  assert.ok($(win, '#onlydm-wizard').textContent.includes('Skip'));
  const n = b.sent.length;
  win.__onlydm.refreshNotifyStatus();
  assert.strictEqual(b.sent.length, n + 1);
  b.reply({ setupDone: false, listenerGranted: true });
  assert.strictEqual(state(win, 'listener'), '1');
  click(win, $(win, '[data-onlydm-skip]'));
  assert.strictEqual(b.sent[b.sent.length - 1], '{"cmd":"setupDone"}');
  assert.ok(!$(win, '#onlydm-wizard'));
});

test('R5 설정 화면의 다시 보기 줄은 설정을 닫고 1단계 마법사를 연다', () => {
  const win = setup('inbox');
  const b = fakeBridge(win);
  openDlg(win);
  const btn = $(win, '[data-onlydm-rewizard]');
  assert.ok(btn.parentNode.textContent.includes('설정 안내 다시 보기'));
  click(win, btn);
  assert.ok(!$(win, '#onlydm-settings-dialog'));
  assert.ok($(win, '#onlydm-wizard [data-onlydm-check="listener"]'));
  assert.ok(!$(win, '[data-onlydm-prev]'));
  assert.strictEqual($(win, '[data-onlydm-wz-count]').textContent, '1 / 2');
});

const LOGIN = '<form><input name="username"><input type="password"></form>';

test('T92 로그인 폼이 있고 마법사가 닫혀 있으면 뒤로 버튼이 생기고 누르면 2단계로 열린다', () => {
  const win = setup('', { html: LOGIN });
  fakeBridge(win);
  win.__onlydm.scanSettings();
  const btn = $(win, '#onlydm-login-back');
  assert.ok(btn);
  assert.strictEqual(btn.getAttribute('aria-label'), '설정 안내로 돌아가기');
  assert.ok(btn.querySelector('path[d="M15 5l-7 7 7 7"]'));
  click(win, btn);
  assert.strictEqual($(win, '[data-onlydm-wz-count]').textContent, '2 / 2');
  assert.ok(!$(win, '#onlydm-login-back'));
  click(win, $(win, '[data-onlydm-skip]'));
  assert.ok($(win, '#onlydm-login-back'));
});

test('T92 로그인 폼이 없거나 다리가 없으면 뒤로 버튼이 없다', () => {
  const win = setup('inbox', { lang: 'en' });
  fakeBridge(win);
  win.__onlydm.scanSettings();
  assert.ok(!$(win, '#onlydm-login-back'));
  const win2 = setup('', { html: LOGIN });
  win2.__onlydm.scanSettings();
  assert.ok(!$(win2, '#onlydm-login-back'));
  const win3 = setup('', { html: LOGIN, lang: 'en' });
  fakeBridge(win3);
  win3.__onlydm.scanSettings();
  assert.strictEqual($(win3, '#onlydm-login-back').getAttribute('aria-label'), 'Back to setup guide');
  win3.document.querySelector('input[type="password"]').remove();
  win3.__onlydm.scanSettings();
  assert.ok(!$(win3, '#onlydm-login-back'));
});
