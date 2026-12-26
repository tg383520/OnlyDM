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
  assert.ok(!$(win, '#onlydm-tray-group'));
  assert.ok(txt.includes('화면·기능') && txt.includes('안내'));
});

test('T47 ③ 아래 무음 안내 줄은 없고 chromeChannel 열기는 된다', () => {
  const win = setup('inbox');
  const b = fakeBridge(win);
  openDlg(win);
  assert.ok($(win, '[data-onlydm-open="chromeChannel"]').disabled);
  b.reply({ chromeChannelSeen: true });
  const row = $(win, '[data-onlydm-check="chromeChannel"]');
  assert.ok(!$(win, '[data-onlydm-perm] [data-onlydm-guide]'));
  assert.ok(!$(win, '[role=dialog]').textContent.includes('instagram.com 항목을'));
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
const toPage3 = (win) => { click(win, $(win, '[data-onlydm-next]')); click(win, $(win, '[data-onlydm-next]')); };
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
  assert.ok($(win, '[data-onlydm-check="chromeInstagram"]').textContent.includes('확인 안 됨'));
  assert.ok($(win, '[data-onlydm-check="appNotif"]').textContent.includes('설정 안 됨'));
  assert.ok($(win, '[data-onlydm-open="chromeChannel"]').disabled);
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
  assert.ok($(win, '[data-onlydm-check="chromeInstagram"]').textContent.includes('확인됨'));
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

test('R6 refreshNotifyStatus는 창이 열려 있거나 받은편지함에서 안내를 정해야 할 때만 status를 요청한다', () => {
  const win = setup('inbox');
  const b = fakeBridge(win);
  openDlg(win);
  win.__onlydm.refreshNotifyStatus();
  assert.strictEqual(b.sent.length, 2);
  b.reply({ notifyEnabled: true, notifyMode: 'simple' });
  click(win, $(win, '#onlydm-settings-dialog [data-onlydm-close]'));
  win.__onlydm.refreshNotifyStatus(); // 기본 방식이면 받은편지함에서도 묻지 않는다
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
  const inst = $(win, '#onlydm-instant-toggle');
  const story = $(win, '#onlydm-story-toggle');
  const tray = () => win.document.documentElement.getAttribute('data-onlydm-tray');
  assert.ok(!$(win, '[data-onlydm-tray-opt]'));
  assert.strictEqual(inst.getAttribute('aria-checked'), 'true');
  assert.strictEqual(story.getAttribute('aria-checked'), 'false');
  assert.strictEqual(tray(), 'instant');
  click(win, inst);
  assert.strictEqual(inst.getAttribute('aria-checked'), 'false');
  assert.ok(!storyShown(win));
  assert.strictEqual(tray(), 'off');
  assert.strictEqual(win.localStorage.getItem('onlydm.tray'), 'off');
  click(win, story);
  assert.strictEqual(story.getAttribute('aria-checked'), 'true');
  assert.strictEqual(inst.getAttribute('aria-checked'), 'false');
  assert.strictEqual(tray(), 'story');
  assert.strictEqual(win.localStorage.getItem('onlydm.tray'), 'story');
  click(win, inst);
  assert.strictEqual(inst.getAttribute('aria-checked'), 'true');
  assert.strictEqual(story.getAttribute('aria-checked'), 'false');
  assert.ok(storyShown(win));
  assert.strictEqual(tray(), 'instant');
  assert.strictEqual(win.localStorage.getItem('onlydm.tray'), 'instant');
});

test('T108 스토리로 바뀔 때만 storyOn 명령을 보낸다', () => {
  const win = setup('inbox');
  const b = fakeBridge(win);
  openDlg(win);
  const inst = $(win, '#onlydm-instant-toggle');
  const story = $(win, '#onlydm-story-toggle');
  const n = () => b.sent.filter((m) => m === '{"cmd":"storyOn"}').length;
  click(win, inst);
  assert.strictEqual(n(), 0);
  click(win, story);
  assert.strictEqual(n(), 1);
  click(win, story);
  assert.strictEqual(n(), 1);
  click(win, inst);
  assert.strictEqual(n(), 1);
});

test('T105 nextTray는 하나를 켜면 다른 것이 꺼지고 켜진 것을 끄면 off다', () => {
  const n = settings.nextTray;
  assert.strictEqual(n('off', 'instant', true), 'instant');
  assert.strictEqual(n('instant', 'story', true), 'story');
  assert.strictEqual(n('story', 'instant', true), 'instant');
  assert.strictEqual(n('instant', 'instant', false), 'off');
  assert.strictEqual(n('story', 'story', false), 'off');
  assert.strictEqual(n('story', 'instant', false), 'story');
  assert.strictEqual(n('off', 'story', false), 'off');
});

test('T105 알림 구역: 자세한 알림 토글, 알림 권한 줄, 안내 구역 열기 버튼', () => {
  const win = setup('inbox');
  const b = fakeBridge(win);
  openDlg(win);
  const d = $(win, '#onlydm-notify-detail-toggle');
  assert.ok(d.disabled);
  b.reply({ notifyEnabled: true, notifyMode: 'direct' });
  assert.ok(!d.disabled);
  assert.strictEqual(d.getAttribute('aria-checked'), 'true');
  click(win, d);
  click(win, d);
  assert.deepStrictEqual(b.sent.slice(1), ['{"cmd":"setNotifyMode","mode":"simple"}']);
  click(win, $(win, '#onlydm-notify-sheet [data-onlydm-gbtn=primary]'));
  assert.deepStrictEqual(b.sent.slice(2), ['{"cmd":"setNotifyMode","mode":"direct"}']);
  b.reply({ notifyEnabled: true, notifyMode: 'simple' });
  assert.strictEqual(d.getAttribute('aria-checked'), 'false');
  click(win, $(win, '#onlydm-notify-toggle'));
  assert.ok(d.disabled);
  click(win, $(win, '#onlydm-notify-toggle'));
  assert.ok(!d.disabled);
  const perm = $(win, '[data-onlydm-perm-row]');
  assert.ok(perm.textContent.includes('알림 권한'));
  assert.ok($(win, '[data-onlydm-view=perm]').hasAttribute('hidden'));
  click(win, $(win, '[data-onlydm-perm-open]'));
  assert.ok(!$(win, '[data-onlydm-view=perm]').hasAttribute('hidden'));
  assert.ok($(win, '[data-onlydm-view=main]').hasAttribute('hidden'));
  const guide = $(win, '[data-onlydm-guide-section]');
  assert.ok(guide.textContent.includes('안내') && guide.textContent.includes('설정 안내 다시 보기'));
  click(win, guide.querySelector('[data-onlydm-rewizard]'));
  assert.ok($(win, '#onlydm-wizard'));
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

test('T124 inbox가 아닐 때 새 메시지 아이콘은 visibility:hidden, inbox에서는 숨기지 않는다', () => {
  const win = setup('inbox', { html: HEADER_L });
  win.__onlydm.scanSettings();
  const css = win.document.getElementById('onlydm-settings-style').textContent;
  assert.ok(/html\[data-onlydm-hdr-on\]:not\(\[data-onlydm-page=inbox\]\) \[data-onlydm-newmsg\][^{]*\{visibility:hidden;\}/.test(css));
  assert.ok(!/html\[data-onlydm-page=inbox\][^{]*newmsg[^{]*\{visibility:hidden/.test(css));
});

test('T124 새 메시지 링크를 누르는 순간 숨기고, 받은편지함 밖으로 갔다 돌아오면 다시 보인다', async () => {
  const win = setup('inbox', { html: HEADER_L });
  const d = win.document;
  const de = d.documentElement;
  win.__onlydm.scanSettings();
  assert.ok(!de.hasAttribute('data-onlydm-newmsg-tapped'));
  const css = d.getElementById('onlydm-settings-style').textContent;
  assert.ok(css.includes('html[data-onlydm-newmsg-tapped] [data-onlydm-newmsg]{visibility:hidden;}'));
  d.getElementById('nm').dispatchEvent(new win.Event('click', { bubbles: true, cancelable: true }));
  assert.ok(de.hasAttribute('data-onlydm-newmsg-tapped'));
  de.setAttribute('data-onlydm-page', 'new');
  await Promise.resolve();
  assert.ok(!de.hasAttribute('data-onlydm-newmsg-tapped'));
  de.setAttribute('data-onlydm-page', 'inbox');
  await Promise.resolve();
  assert.ok(!de.hasAttribute('data-onlydm-newmsg-tapped'));
  d.getElementById('nm').dispatchEvent(new win.Event('click', { bubbles: true, cancelable: true }));
  assert.ok(de.hasAttribute('data-onlydm-newmsg-tapped'));
});

test('T130 pointerdown만으로는 숨기지 않고, click 때 붙으며 그 click의 target은 새 메시지 링크다', () => {
  const win = setup('inbox', { html: HEADER_L });
  const d = win.document;
  const de = d.documentElement;
  win.__onlydm.scanSettings();
  const nm = d.getElementById('nm');
  nm.dispatchEvent(new win.Event('pointerdown', { bubbles: true }));
  assert.ok(!de.hasAttribute('data-onlydm-newmsg-tapped'));
  let target = null;
  nm.addEventListener('click', (e) => { target = e.target; });
  nm.dispatchEvent(new win.Event('click', { bubbles: true, cancelable: true }));
  assert.ok(de.hasAttribute('data-onlydm-newmsg-tapped'));
  assert.strictEqual(target, nm);
  assert.ok(nm.hasAttribute('data-onlydm-newmsg'));
});

test('T124 누른 뒤에도 inbox에 남아 있으면 약 1초 뒤 아이콘이 다시 보인다', async () => {
  const win = setup('inbox', { html: HEADER_L });
  const d = win.document;
  const de = d.documentElement;
  win.__onlydm.scanSettings();
  d.getElementById('nm').dispatchEvent(new win.Event('click', { bubbles: true, cancelable: true }));
  assert.ok(de.hasAttribute('data-onlydm-newmsg-tapped'));
  await new Promise((r) => setTimeout(r, 500));
  assert.ok(de.hasAttribute('data-onlydm-newmsg-tapped'));
  await new Promise((r) => setTimeout(r, 700));
  assert.ok(!de.hasAttribute('data-onlydm-newmsg-tapped'));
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

test('T118 3페이지 구성, 페이지 이동, 완료', () => {
  const win = setup('inbox');
  const b = fakeBridge(win);
  win.__onlydm.startSetupWizard();
  b.reply({ setupDone: false, listenerGranted: true, chromeChannelSeen: false });
  assert.strictEqual(win.document.querySelectorAll('[data-onlydm-dot]').length, 3);
  assert.strictEqual($(win, '[data-onlydm-dot=on]'), win.document.querySelectorAll('[data-onlydm-dot]')[0]);
  assert.ok(!$(win, '[data-onlydm-prev]'));
  assert.strictEqual($(win, '[data-onlydm-next]').textContent, '시작하기');
  click(win, $(win, '[data-onlydm-next]'));
  assert.strictEqual($(win, '[data-onlydm-dot=on]'), win.document.querySelectorAll('[data-onlydm-dot]')[1]);
  assert.strictEqual($(win, '[data-onlydm-next]').textContent, '다음');
  assert.ok($(win, '[data-onlydm-prev]'));
  click(win, $(win, '[data-onlydm-next]'));
  assert.strictEqual($(win, '[data-onlydm-finish]').textContent, '완료');
  assert.strictEqual(state(win, 'listener'), '1');
  assert.strictEqual(state(win, 'appNotif'), '0');
  assert.strictEqual(state(win, 'chromeInstagram'), 'na');
  click(win, $(win, '[data-onlydm-open="chromeInstagram"]'));
  assert.strictEqual(b.sent[b.sent.length - 1], '{"cmd":"open","target":"chromeInstagram"}');
  assert.ok(!$(win, '[data-onlydm-next]'));
  click(win, $(win, '[data-onlydm-prev]'));
  assert.strictEqual($(win, '[data-onlydm-next]').textContent, '다음');
  click(win, $(win, '[data-onlydm-next]'));
  click(win, $(win, '[data-onlydm-finish]'));
  assert.strictEqual(b.sent[b.sent.length - 1], '{"cmd":"setupDone"}');
  assert.ok(!$(win, '#onlydm-wizard'));
  win.__onlydm.refreshNotifyStatus();
  const n = b.sent.length;
  win.__onlydm.refreshNotifyStatus();
  assert.strictEqual(b.sent.length, n);
});

test('T118 뒤로: 첫 실행 1페이지는 숨김, 다시 보기 1페이지는 누르면 닫고 설정 화면으로', () => {
  const win = setup('inbox');
  const b = fakeBridge(win);
  win.__onlydm.startSetupWizard();
  b.reply({ setupDone: false });
  assert.ok(!$(win, '[data-onlydm-prev]'));
  assert.strictEqual(win.__onlydm.wizardBack(), true);
  assert.ok($(win, '#onlydm-wizard'));
  openDlg(win);
  click(win, $(win, '[data-onlydm-rewizard]'));
  assert.ok(!$(win, '#onlydm-settings-dialog'));
  assert.ok($(win, '[data-onlydm-prev]'));
  click(win, $(win, '[data-onlydm-next]'));
  click(win, $(win, '[data-onlydm-prev]'));
  assert.ok($(win, '[data-onlydm-prev]') && $(win, '#onlydm-wizard'));
  click(win, $(win, '[data-onlydm-prev]'));
  assert.ok(!$(win, '#onlydm-wizard'));
  assert.ok($(win, '#onlydm-settings-dialog'));
  assert.ok(!b.sent.includes('{"cmd":"setupDone"}'));
});

test('T118 1페이지 문구와 작동 방식 창(4항목, 어두운 곳·X·뒤로로 닫힘)', () => {
  const win = setup('inbox');
  const b = fakeBridge(win);
  win.__onlydm.startSetupWizard();
  b.reply({ setupDone: false });
  const w = $(win, '#onlydm-wizard');
  assert.strictEqual($(win, '[data-onlydm-wz-title]').textContent, '릴스 없이 오직 DM만');
  assert.strictEqual($(win, '[data-onlydm-wz-body]').textContent, '기존의 인스타그램에서\n피드와 릴스는 숨기고 DM만 보여 줘요.');
  assert.ok(w.textContent.includes('OnlyDM은 Meta와 관련이 없어요.'));
  assert.ok(w.textContent.includes('건너뛰기'));
  assert.ok(!$(win, '[data-onlydm-scrim]'));
  const open = () => click(win, $(win, '[data-onlydm-pill]'));
  assert.strictEqual($(win, '[data-onlydm-pill]').textContent, '작동방식 알아보기');
  open();
  assert.strictEqual($(win, '[data-onlydm-sheet-head]').textContent, 'OnlyDM은 이렇게 작동해요');
  const titles = [...w.querySelectorAll('[data-onlydm-how-title]')].map((n) => n.textContent);
  assert.deepStrictEqual(titles, ['인스타그램 웹을 그대로 열어요', 'DM 말고는 가려요', '기본 알림은 Chrome을 거쳐 와요', '자세한 알림은 앱이 직접 받아요 (선택)']);
  assert.strictEqual(w.querySelectorAll('[data-onlydm-how-text]').length, 4);
  assert.strictEqual(w.querySelectorAll('[data-onlydm-how-text]')[3].textContent, '보낸 사람과 내용까지 빨리 받아요. 암호화된 알림이 Mozilla 서버를 거쳐요. 공식 방법이 아니라서 계정이 제한될 수도 있어요.');
  click(win, $(win, '[data-onlydm-sheet]'));
  assert.ok($(win, '[data-onlydm-scrim]'));
  b.reply({ setupDone: false, listenerGranted: true });
  assert.ok($(win, '[data-onlydm-scrim]'));
  click(win, $(win, '[data-onlydm-scrim]'));
  assert.ok(!$(win, '[data-onlydm-scrim]'));
  open();
  click(win, $(win, '[data-onlydm-sheet-close]'));
  assert.ok(!$(win, '[data-onlydm-scrim]'));
  open();
  assert.strictEqual(win.__onlydm.wizardBack(), true);
  assert.ok(!$(win, '[data-onlydm-scrim]') && $(win, '#onlydm-wizard'));
});

test('T118 마법사 안 글은 단어 단위 줄바꿈(word-break: keep-all)', () => {
  const win = setup('inbox');
  const b = fakeBridge(win);
  win.__onlydm.startSetupWizard();
  b.reply({ setupDone: false });
  const css = $(win, '#onlydm-settings-style').textContent;
  assert.ok(/#onlydm-wizard\{[^}]*word-break:keep-all;overflow-wrap:break-word/.test(css));
  assert.ok(/#onlydm-wizard \*\{word-break:keep-all;overflow-wrap:break-word/.test(css));
});

test('T118 2페이지 토글은 설정 화면과 같은 저장·동작을 쓴다', () => {
  const win = setup('inbox');
  const b = fakeBridge(win);
  win.__onlydm.startSetupWizard();
  b.reply({ setupDone: false });
  click(win, $(win, '[data-onlydm-next]'));
  const w = $(win, '#onlydm-wizard');
  assert.strictEqual($(win, '[data-onlydm-wz-title]').textContent, '화면 기능 설정');
  for (const x of ['나중에 설정에서도 바꿀 수 있어요.', 'DM 목록 위 화면 (하나만 고를 수 있어요)', '인스턴트 표시', '스토리 표시', '데이터와 배터리를 더 써요.', '대화 안 화면', '공유된 릴스, 게시물 표시', '끄면 짧은 안내 카드로 바뀌어요.']) {
    assert.ok(w.textContent.includes(x), x);
  }
  const inst = $(win, '#onlydm-wz-instant-toggle');
  const stor = $(win, '#onlydm-wz-story-toggle');
  assert.strictEqual(inst.getAttribute('aria-checked'), 'true');
  click(win, stor);
  assert.strictEqual(win.localStorage.getItem('onlydm.tray'), 'story');
  assert.strictEqual(b.sent[b.sent.length - 1], '{"cmd":"storyOn"}');
  assert.strictEqual(inst.getAttribute('aria-checked'), 'false');
  assert.strictEqual(stor.getAttribute('aria-checked'), 'true');
  click(win, inst);
  assert.strictEqual(win.localStorage.getItem('onlydm.tray'), 'instant');
  assert.strictEqual(stor.getAttribute('aria-checked'), 'false');
  click(win, inst);
  assert.strictEqual(win.localStorage.getItem('onlydm.tray'), 'off');
  const sp = $(win, '#onlydm-wz-share-toggle');
  assert.ok(preview(win));
  click(win, sp);
  assert.strictEqual(win.localStorage.getItem('onlydm.sharePreview'), '0');
  assert.ok(!preview(win));
  click(win, sp);
  assert.strictEqual(win.localStorage.getItem('onlydm.sharePreview'), '1');
  assert.ok(preview(win));
});

test('T120 첫 설정 다크 모드 스타일·구조(로고 테두리, 창 경계, 2페이지 설명 위치, 3페이지 간격·색)', () => {
  const win = setup('inbox');
  const b = fakeBridge(win);
  win.__onlydm.startSetupWizard();
  b.reply({ setupDone: false, notifyEnabled: true, listenerGranted: true });
  const css = $(win, '#onlydm-settings-style').textContent;
  assert.ok(/\[data-onlydm-logo\]\{[^}]*border:1px solid var\(--border\)[^}]*font-family:Montserrat,"sans-serif-black",sans-serif;font-weight:900/.test(css));
  assert.ok(/\[data-onlydm-sheet\]\{[^}]*border-top:1px solid var\(--border\)/.test(css));
  assert.ok(/\[data-onlydm-card\] \[data-onlydm-row\]\+\[data-onlydm-row\]\{border-top:1px solid var\(--border\)/.test(css));
  assert.ok(/\[data-onlydm-perms\]\{margin-top:12px/.test(css));
  assert.ok(/\[data-onlydm-done="1"\] \[data-onlydm-state\]\{color:var\(--primary\)/.test(css));
  assert.ok(/\[data-onlydm-open\]\{[^}]*background:var\(--bg\)/.test(css.split('#onlydm-wizard [data-onlydm-open]{')[1] ? '[data-onlydm-open]{' + css.split('#onlydm-wizard [data-onlydm-open]{')[1] : ''));
  click(win, $(win, '[data-onlydm-next]'));
  for (const id of ['onlydm-wz-story-toggle', 'onlydm-wz-share-toggle']) {
    const row = $(win, '#' + id).parentNode;
    assert.strictEqual(row.firstChild.getAttribute('data-onlydm-rowtext'), '1');
    assert.ok(row.firstChild.querySelector('[data-onlydm-rownote]'));
    assert.strictEqual(row.lastChild.id, id);
  }
  assert.ok(!$(win, '#onlydm-wz-instant-toggle').parentNode.querySelector('[data-onlydm-rownote]'));
  assert.ok(!$(win, '[data-onlydm-body] > [data-onlydm-cardnote]'));
});

test('R6 3페이지: 토글이 켜져 있을 때만 권한 4줄이 펼쳐지고 줄 상태·열기·문구가 맞다', () => {
  const win = setup('inbox');
  const b = fakeBridge(win);
  win.__onlydm.startSetupWizard();
  b.reply({ setupDone: false, notifyEnabled: false, listenerGranted: true });
  toPage3(win);
  const w = $(win, '#onlydm-wizard');
  assert.strictEqual($(win, '[data-onlydm-wz-title]').textContent, '새 메시지 알림');
  assert.ok(!w.textContent.includes('켜면 아래 항목을 차례로 허용해 주세요.'));
  assert.ok(w.textContent.includes('새 메시지 알림 받기'));
  assert.ok(!$(win, '[data-onlydm-perms]') && !$(win, '[data-onlydm-open]'));
  assert.ok(!$(win, '[data-onlydm-restricted],[data-onlydm-hint],[data-onlydm-display-note]'));
  click(win, $(win, '#onlydm-wz-notify-toggle'));
  assert.strictEqual(b.sent[b.sent.length - 1], '{"cmd":"setNotify","on":true}');
  assert.strictEqual($(win, '#onlydm-wz-notify-toggle').getAttribute('aria-checked'), 'true');
  const rows = [...w.querySelectorAll('[data-onlydm-perms] [data-onlydm-row]')];
  assert.deepStrictEqual(rows.map((r) => r.querySelector('[data-onlydm-step]').textContent),
    ['OnlyDM 알림 권한 허용', '알림 접근 허용', 'OnlyDM 배터리 제한 해제', 'Chrome에서 인스타 로그인·알림 허용']);
  assert.strictEqual(state(win, 'listener'), '1');
  assert.ok($(win, '[data-onlydm-check="listener"] [data-onlydm-mark=check] svg'));
  assert.ok($(win, '[data-onlydm-check="listener"]').textContent.includes('설정됨'));
  assert.ok(!$(win, '[data-onlydm-open="listener"]'));
  assert.strictEqual($(win, '[data-onlydm-check="appNotif"] [data-onlydm-mark]').textContent, '1');
  assert.strictEqual($(win, '[data-onlydm-check="batteryApp"] [data-onlydm-mark]').textContent, '3');
  click(win, $(win, '[data-onlydm-open="batteryApp"]'));
  assert.strictEqual(b.sent[b.sent.length - 1], '{"cmd":"open","target":"batteryApp"}');
  b.reply({ setupDone: false, notifyEnabled: true, chromeChannelSeen: true, appNotifGranted: true });
  assert.strictEqual($(win, '[data-onlydm-check="chromeInstagram"] [data-onlydm-mark]').textContent, '4');
  assert.ok($(win, '[data-onlydm-open="chromeInstagram"]'));
  assert.ok(!w.querySelector('[data-onlydm-reliable],[data-onlydm-check="chromeChannel"],[data-onlydm-check="batteryChrome"]'));
  assert.ok(w.textContent.includes("알림 접근 권한이 나오지 않으면 앱 정보 → ⋮ → '제한된 설정 허용'을 눌러 주세요. 추가적인 권한 문제가 발생하면 기존 Chrome에서 인스타그램 로그아웃과 쿠키 삭제를 하고 다시 진행해 주세요."));
  assert.ok(!w.textContent.includes('앱 정보 열기'));
  click(win, $(win, '#onlydm-wz-notify-toggle'));
  assert.strictEqual(b.sent[b.sent.length - 1], '{"cmd":"setNotify","on":false}');
  assert.ok(!$(win, '[data-onlydm-perms]'));
});

test('T118 작동 방식 창 닫기는 선 SVG 아이콘(글자 ✕ 아님)이고 aria-label이 있다', () => {
  const win = setup('inbox');
  const b = fakeBridge(win);
  win.__onlydm.startSetupWizard();
  b.reply({ setupDone: false });
  click(win, $(win, '[data-onlydm-pill]'));
  const x = $(win, '[data-onlydm-sheet-close]');
  assert.strictEqual(x.textContent, '');
  assert.ok(x.querySelector('svg path') && x.querySelector('svg').getAttribute('stroke-width') === '2');
  assert.strictEqual(x.getAttribute('aria-label'), '닫기');
});

test('T118 영어 문구와 설정 화면 소제목', () => {
  const win = setup('inbox', { lang: 'en' });
  const b = fakeBridge(win);
  win.__onlydm.startSetupWizard();
  b.reply({ setupDone: false });
  assert.strictEqual($(win, '[data-onlydm-wz-title]').textContent, 'Only DMs, no Reels');
  assert.strictEqual($(win, '[data-onlydm-next]').textContent, 'Get started');
  toPage3(win);
  assert.strictEqual($(win, '[data-onlydm-wz-title]').textContent, 'New message alerts');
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
  assert.strictEqual(h.textContent, '더 안정적으로 알림 받기');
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
  toPage3(win);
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
  assert.ok($(win, '#onlydm-wizard'));
  assert.strictEqual($(win, '[data-onlydm-wz-title]').textContent, '릴스 없이 오직 DM만');
  assert.ok($(win, '[data-onlydm-prev]'));
});

const LOGIN = '<form><input name="username"><input type="password"></form>';

test('T92 로그인 폼이 있고 마법사가 닫혀 있으면 뒤로 버튼이 생기고 누르면 3페이지로 열린다', () => {
  const win = setup('', { html: LOGIN });
  fakeBridge(win);
  win.__onlydm.scanSettings();
  const btn = $(win, '#onlydm-login-back');
  assert.ok(btn);
  assert.strictEqual(btn.getAttribute('aria-label'), '설정 안내로 돌아가기');
  assert.ok(btn.querySelector('path[d="M15 5l-7 7 7 7"]'));
  click(win, btn);
  assert.ok($(win, '[data-onlydm-finish]'));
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

test('T100 resolveTray는 off/instant/story를 해석하고 값이 없으면 기존 STORY_KEY를 이어받는다', () => {
  assert.strictEqual(settings.resolveTray('off', '1'), 'off');
  assert.strictEqual(settings.resolveTray('instant', '0'), 'instant');
  assert.strictEqual(settings.resolveTray('story', '0'), 'story');
  assert.strictEqual(settings.resolveTray(null, '0'), 'off');
  assert.strictEqual(settings.resolveTray(null, '1'), 'instant');
  assert.strictEqual(settings.resolveTray(null, null), 'instant');
  assert.strictEqual(settings.resolveTray('bad', '0'), 'off');
  assert.strictEqual(settings.resolveTray(undefined, undefined), 'instant');
});

test('T106 알림 권한 줄: 뒤집힌 뒤로 아이콘(글자 > 아님), 줄 전체로 하위 화면이 열린다', () => {
  const win = setup('inbox');
  fakeBridge(win);
  openDlg(win);
  const btn = $(win, '[data-onlydm-perm-open]');
  assert.strictEqual(btn.textContent.trim(), '');
  assert.strictEqual(btn.innerHTML, $(win, '[data-onlydm-close]').innerHTML);
  const css = win.document.getElementById('onlydm-settings-style').textContent;
  assert.ok(css.includes('[data-onlydm-perm-open] svg{width:24px;height:24px;transform:scaleX(-1)'));
  assert.ok(/\[data-onlydm-perm-open\]\{[^}]*background:transparent/.test(css));
  click(win, $(win, '[data-onlydm-perm-row] span'));
  assert.ok(!$(win, '[data-onlydm-view=perm]').hasAttribute('hidden'));
});

test('T106 하위 화면: 기본 4줄, 더 안정적으로 알림 받기 2줄, < 와 closeOverlay는 설정 화면으로 돌아간다', () => {
  const win = setup('inbox');
  const b = fakeBridge(win);
  openDlg(win);
  click(win, $(win, '[data-onlydm-perm-open]'));
  const sub = $(win, '[data-onlydm-view=perm]');
  assert.ok(sub.textContent.includes('알림 권한') && sub.textContent.includes('기본') && sub.textContent.includes('더 안정적으로 알림 받기'));
  assert.strictEqual(sub.querySelectorAll('[data-onlydm-check]').length, 6);
  assert.ok(sub.textContent.includes('OnlyDM 알림 권한 허용'));
  b.reply({ listenerGranted: true });
  assert.ok(sub.querySelector('[data-onlydm-check="listener"]').textContent.includes('설정됨'));
  click(win, $(win, '[data-onlydm-sub-back]'));
  assert.ok(sub.hasAttribute('hidden'));
  assert.ok(!$(win, '[data-onlydm-view=main]').hasAttribute('hidden'));
  assert.ok($(win, '[role=dialog]'));
  click(win, $(win, '[data-onlydm-perm-open]'));
  assert.ok(!sub.hasAttribute('hidden'));
});

test('T106 권한 줄은 설정 본문(main)에 없고 하위 화면에만 있으며 열면 본문은 가려진다', () => {
  const win = setup('inbox');
  fakeBridge(win);
  openDlg(win);
  const main = $(win, '[data-onlydm-view=main]');
  const sub = $(win, '[data-onlydm-view=perm]');
  assert.strictEqual(main.querySelectorAll('[data-onlydm-check]').length, 0);
  assert.strictEqual(main.querySelectorAll('[data-onlydm-open]').length, 0);
  assert.strictEqual(sub.querySelectorAll('[data-onlydm-check]').length, 6);
  assert.ok(!sub.contains($(win, '#onlydm-notify-toggle')));
  click(win, $(win, '[data-onlydm-perm-open]'));
  assert.ok(main.hasAttribute('hidden') && !sub.hasAttribute('hidden'));
  assert.ok(sub.querySelector('[data-onlydm-header] [data-onlydm-sub-back] svg'));
});

test('T107 R6 ⓘ 말풍선 5개: 문구 그대로, 하나만, 다시 누르거나 다른 곳을 누르면 닫힌다', () => {
  const win = setup('inbox');
  fakeBridge(win);
  openDlg(win);
  const expect = {
    instant: '인스턴트와 스토리는 동시에 사용할 수 없어요.',
    story: '인스턴트와 스토리는 동시에 사용할 수 없어요. 스토리 기능을 사용하면 데이터와 배터리 사용량이 증가할 수 있어요.',
    detailed: '켜면 Mozilla 서버를 거쳐 알림을 직접 받아요. 데이터와 배터리를 조금 더 써요.',
    bat: '배터리 사용량이 증가할 수 있어요.',
    channel: '알림이 두 번 오는 경우에 설정해 주세요.'
  };
  const infos = (sel) => $(win, sel).querySelectorAll('[data-onlydm-info]');
  const tips = () => win.document.querySelectorAll('[data-onlydm-tip]');
  { const css = win.document.getElementById('onlydm-settings-style').textContent;
    const m = css.match(/\[data-onlydm-tip\]\{[^}]*\}/);
    assert.ok(m && m[0].includes('word-break:keep-all') && /overflow-wrap:(break-word|anywhere)/.test(m[0])); }
  const rows = {
    instant: $(win, '#onlydm-instant-toggle').parentNode,
    story: $(win, '#onlydm-story-toggle').parentNode,
    detailed: $(win, '#onlydm-notify-detail-toggle').parentNode,
    bat: $(win, '[data-onlydm-check="batteryChrome"]'),
    channel: $(win, '[data-onlydm-check="chromeChannel"]')
  };
  assert.strictEqual(win.document.querySelectorAll('[data-onlydm-info]').length, 5);
  for (const k of Object.keys(rows)) {
    const btn = rows[k].querySelector('[data-onlydm-info]');
    assert.strictEqual(btn.textContent, 'ⓘ');
    click(win, btn);
    assert.strictEqual(tips().length, 1);
    assert.strictEqual(tips()[0].textContent, expect[k]);
    assert.ok(rows[k].contains(tips()[0]));
    click(win, btn);
    assert.strictEqual(tips().length, 0);
  }
  click(win, rows.instant.querySelector('[data-onlydm-info]'));
  click(win, rows.story.querySelector('[data-onlydm-info]'));
  assert.strictEqual(tips().length, 1);
  assert.strictEqual(tips()[0].textContent, expect.story);
  click(win, $(win, '[data-onlydm-section]'));
  assert.strictEqual(tips().length, 0);
  click(win, rows.detailed.querySelector('[data-onlydm-info]'));
  click(win, $(win, '#onlydm-share-preview-toggle'));
  assert.strictEqual(tips().length, 0);
  assert.strictEqual(infos('[data-onlydm-view="perm"]').length, 2);
});

test('T121 첫 설정 로고는 앱 아이콘 그림(실패하면 글자), 진행 점은 grid 가운데', () => {
  const win = setup('inbox');
  const b = fakeBridge(win);
  win.__onlydm.startSetupWizard();
  b.reply({ setupDone: false, notifyEnabled: true, listenerGranted: true });
  const logo = $(win, '[data-onlydm-logo]');
  const img = logo.querySelector('img');
  assert.ok(img);
  assert.strictEqual(img.getAttribute('alt'), 'OnlyDM');
  assert.ok(/^data:image\/png;base64,/.test(img.getAttribute('src')));
  img.dispatchEvent(new win.Event('error'));
  assert.ok(!logo.querySelector('img'));
  assert.strictEqual(logo.textContent, 'OnlyDM');
  const css = $(win, '#onlydm-settings-style').textContent;
  assert.ok(/\[data-onlydm-logo\]\{[^}]*background:#000000/.test(css));
  assert.ok(/\[data-onlydm-header\]\{[^}]*grid-template-columns:1fr auto 1fr/.test(css));
  assert.ok(/\[data-onlydm-skip\]\{justify-self:end/.test(css));
  const h = $(win, '[data-onlydm-header]');
  assert.ok(h.children[1].hasAttribute('data-onlydm-dots'));
});

// ---- T137 settings.js 분리 전 동작 고정: 머리줄 scan / applyHeaderNow / MutationObserver / idle ----
const MARKS = ['data-onlydm-hdr', 'data-onlydm-newmsg', 'data-onlydm-title'];
const marked = (win) => MARKS.map((a) => win.document.querySelectorAll('[' + a + ']').length);

test('T137 scan: 머리줄을 찾으면 줄·아이콘·제목에 표시 하나씩과 hdr-on이 붙고 톱니는 header 모드로 줄 안에 한 번만 있다', () => {
  const win = setup('inbox', { html: HEADER_T });
  const d = win.document;
  win.__onlydm.scanSettings();
  assert.deepStrictEqual(marked(win), [1, 1, 1]);
  assert.ok(d.getElementById('hd').hasAttribute('data-onlydm-hdr'));
  assert.ok(d.getElementById('nm').hasAttribute('data-onlydm-newmsg'));
  assert.ok(d.getElementById('tt').hasAttribute('data-onlydm-title'));
  assert.ok(d.documentElement.hasAttribute('data-onlydm-hdr-on'));
  const b = $(win, '#onlydm-settings-button');
  assert.strictEqual(b.getAttribute('data-onlydm-mode'), 'header');
  assert.strictEqual(b.parentNode, d.getElementById('hd'));
  win.__onlydm.scanSettings();
  assert.strictEqual(d.querySelectorAll('#onlydm-settings-button').length, 1);
  assert.strictEqual($(win, '#onlydm-settings-button'), b);
});

test('T137 scan: 머리줄이 없으면 float 버튼이고 표시·hdr-on이 없으며, 머리줄이 생긴 뒤 scan하면 header 모드로 바뀐다', () => {
  const win = setup('inbox');
  const d = win.document;
  win.__onlydm.scanSettings();
  assert.strictEqual($(win, '#onlydm-settings-button').getAttribute('data-onlydm-mode'), 'float');
  assert.deepStrictEqual(marked(win), [0, 0, 0]);
  assert.ok(!d.documentElement.hasAttribute('data-onlydm-hdr-on'));
  win.__onlydm.scanSettings();
  assert.strictEqual(d.querySelectorAll('#onlydm-settings-button').length, 1);
  d.body.insertAdjacentHTML('beforeend', HEADER_T);
  win.__onlydm.scanSettings();
  const b = $(win, '#onlydm-settings-button');
  assert.strictEqual(d.querySelectorAll('#onlydm-settings-button').length, 1);
  assert.strictEqual(b.getAttribute('data-onlydm-mode'), 'header');
  assert.strictEqual(b.parentNode.id, 'hd');
  assert.ok(d.documentElement.hasAttribute('data-onlydm-hdr-on'));
});

test('T137 scan: 화면 위쪽 200px 아래에 그려진 새 메시지 아이콘은 머리줄로 보지 않는다', () => {
  const win = setup('inbox', { html: HEADER });
  win.document.querySelector('#nm svg').getBoundingClientRect = () => ({ width: 28, height: 28, top: 500, left: 0, right: 28, bottom: 528 });
  win.__onlydm.scanSettings();
  assert.strictEqual($(win, '#onlydm-settings-button').getAttribute('data-onlydm-mode'), 'float');
  assert.deepStrictEqual(marked(win), [0, 0, 0]);
});

test('T137 applyHeaderNow: 머리줄이 들어오면 타이머 없이 바로 붙이지만 머리줄이 없으면 대체 버튼도 바로 만들지 않는다', async () => {
  const win = setup('inbox');
  const d = win.document;
  let timers = 0;
  const orig = win.setTimeout;
  win.setTimeout = function () { timers++; return orig.apply(win, arguments); };
  d.body.appendChild(d.createElement('div'));
  await Promise.resolve();
  assert.ok(!$(win, '#onlydm-settings-button'));
  assert.deepStrictEqual(marked(win), [0, 0, 0]);
  d.body.insertAdjacentHTML('beforeend', HEADER_T);
  await Promise.resolve();
  const b = $(win, '#onlydm-settings-button');
  assert.strictEqual(b.getAttribute('data-onlydm-mode'), 'header');
  assert.strictEqual(b.parentNode.id, 'hd');
  assert.deepStrictEqual(marked(win), [1, 1, 1]);
  assert.ok(d.documentElement.hasAttribute('data-onlydm-hdr-on'));
  // 제목까지 표시돼 있어 전체 검사(타이머)는 더 걸리지 않는다. 처음 한 번(머리줄 없음) 예약된 것만 센다.
  const before = timers;
  d.body.appendChild(d.createElement('div'));
  await Promise.resolve();
  assert.strictEqual(timers, before);
});

test('T137 MutationObserver: 인스타가 머리줄을 새로 만들면 톱니와 표시가 새 머리줄로 옮겨 붙고 옛 표시는 남지 않는다', async () => {
  const win = setup('inbox', { html: HEADER_T });
  const d = win.document;
  win.__onlydm.scanSettings();
  d.getElementById('hd').remove();
  d.body.insertAdjacentHTML('beforeend', HEADER_T.replace('id="hd"', 'id="hd2"').replace('id="nm"', 'id="nm2"').replace('id="tt"', 'id="tt2"'));
  await Promise.resolve();
  assert.strictEqual(d.querySelectorAll('#onlydm-settings-button').length, 1);
  assert.strictEqual($(win, '#onlydm-settings-button').parentNode.id, 'hd2');
  assert.deepStrictEqual(marked(win), [1, 1, 1]);
  assert.ok(d.getElementById('hd2').hasAttribute('data-onlydm-hdr'));
  assert.ok(d.getElementById('nm2').hasAttribute('data-onlydm-newmsg'));
  assert.ok(d.getElementById('tt2').hasAttribute('data-onlydm-title'));
});

test('T137 MutationObserver: 받은편지함 머리줄이 떨어진 채 다른 화면으로 가면 톱니·표시·hdr-on을 바로 치운다', async () => {
  const win = setup('inbox', { html: HEADER_T });
  const d = win.document;
  win.__onlydm.scanSettings();
  d.getElementById('hd').remove();
  d.documentElement.setAttribute('data-onlydm-page', 'thread');
  await Promise.resolve();
  assert.ok(!$(win, '#onlydm-settings-button'));
  assert.deepStrictEqual(marked(win), [0, 0, 0]);
  assert.ok(!d.documentElement.hasAttribute('data-onlydm-hdr-on'));
});

test('T137 idle: 받은편지함 밖에서 치운 뒤에는 DOM이 바뀌어도 머리줄을 훑지 않고 타이머도 걸지 않는다', async () => {
  const win = setup('thread');
  const d = win.document;
  win.__onlydm.scanSettings();
  await new Promise((r) => setTimeout(r, 250));
  let timers = 0;
  const origT = win.setTimeout;
  win.setTimeout = function () { timers++; return origT.apply(win, arguments); };
  let queries = 0;
  const origQ = d.querySelectorAll;
  d.querySelectorAll = function () { queries++; return origQ.apply(d, arguments); };
  for (let i = 0; i < 3; i++) {
    d.body.insertAdjacentHTML('beforeend', HEADER_T.replace('id="hd"', 'id="hd' + i + '"'));
    await Promise.resolve();
  }
  d.querySelectorAll = origQ;
  assert.strictEqual(queries, 0);
  assert.strictEqual(timers, 0);
  assert.ok(!$(win, '#onlydm-settings-button'));
  assert.deepStrictEqual(marked(win), [0, 0, 0]);
});

test('T137 idle: 받은편지함 밖에서 로그인 폼이 생기면 idle이어도 뒤로 버튼을 맞추려고 검사를 예약한다', async () => {
  const win = setup('thread');
  const d = win.document;
  fakeBridge(win);
  win.__onlydm.scanSettings();
  await new Promise((r) => setTimeout(r, 250));
  assert.ok(!$(win, '#onlydm-login-back'));
  d.body.insertAdjacentHTML('beforeend', '<input name="username"><input type="password">');
  await new Promise((r) => setTimeout(r, 250));
  assert.ok($(win, '#onlydm-login-back'));
});

test('T137 idle 해제: 받은편지함으로 돌아오면 다시 머리줄을 훑어 톱니와 표시가 붙는다', async () => {
  const win = setup('thread', { html: HEADER_T });
  const d = win.document;
  win.__onlydm.scanSettings();
  assert.ok(!$(win, '#onlydm-settings-button'));
  assert.deepStrictEqual(marked(win), [0, 0, 0]);
  d.documentElement.setAttribute('data-onlydm-page', 'inbox');
  await Promise.resolve();
  const b = $(win, '#onlydm-settings-button');
  assert.strictEqual(b.getAttribute('data-onlydm-mode'), 'header');
  assert.deepStrictEqual(marked(win), [1, 1, 1]);
  d.documentElement.setAttribute('data-onlydm-page', 'thread');
  d.getElementById('hd').remove();
  await Promise.resolve();
  assert.ok(!$(win, '#onlydm-settings-button'));
});
