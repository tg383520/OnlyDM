'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { JSDOM } = require('jsdom');
const settings = require('./settings');
const hide = require('./hide');
const update = require('./update');
const storytray = require('./storytray');
const { REVERT_KEY, REOPEN_KEY } = require('./notify-guide');

const CARD = '#onlydm-notify-card';
const SHEET = '#onlydm-notify-sheet';
const DLG = '#onlydm-settings-dialog';
const SW = '#onlydm-notify-detail-toggle';
const DONE = '{"cmd":"directGuideDone"}';
const STATUS = '{"cmd":"status"}';
const THREAD = '<div role="button" id="t1"><img src="x"><span title="a">a</span></div>';
const MEMO = '<div id="list"><div id="block"><div><ul id="memo"><li><img src="x"><span>a</span></li></ul></div></div>' +
  '<div id="title"><span>메시지</span><span>요청</span></div><div id="threads">' + THREAD + '</div></div>';
const ARRIVED = { notifyMode: 'direct', directArrived: true, directGuideDone: false };
const tick = () => new Promise((r) => setTimeout(r, 260));

function setup(opts) {
  opts = opts || {};
  const dom = new JSDOM('<!doctype html><html lang="' + (opts.lang || 'ko') + '"><head></head><body>' + (opts.body || MEMO) + '</body></html>',
    { url: 'https://www.instagram.com/direct/inbox/', pretendToBeVisual: true });
  const win = dom.window;
  if (opts.revert) win.localStorage.setItem(REVERT_KEY, '1');
  if (opts.reopen) win.sessionStorage.setItem(REOPEN_KEY, String(Date.now()));
  if (opts.broken) Object.defineProperty(win, 'localStorage', { get() { throw new Error('denied'); } });
  const sent = [];
  let listener = null;
  win.onlydmNative = { postMessage: (m) => sent.push(m), addEventListener: (type, fn) => { listener = fn; } };
  win.__onlydm = { storySelector: '#memo' };
  const page = (p) => win.document.documentElement.setAttribute('data-onlydm-page', p);
  hide.install(win);
  win.__onlydm.storySelector = '#memo';
  page(opts.page || 'inbox');
  settings.install(win);
  update.install(win);
  const $ = (sel) => win.document.querySelector(sel);
  const all = (sel) => win.document.querySelectorAll(sel);
  const click = (sel) => $(sel).dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  const reply = (o) => listener && listener({ data: JSON.stringify(Object.assign({ notifyEnabled: true, setupDone: true }, o)) });
  return { win, $, all, click, reply, sent, page };
}

test('T152 도착 전·기본 방식·닫은 뒤에는 카드가 없고, 도착하면 메모 줄 아래 제목 줄 위에 뜬다', () => {
  const p = setup();
  assert.deepStrictEqual(p.sent, [STATUS]);
  for (const s of [{ notifyMode: 'direct' }, { notifyMode: 'simple', directArrived: true }, Object.assign({}, ARRIVED, { directGuideDone: true })]) {
    p.reply(s);
    assert.strictEqual(p.$(CARD), null);
  }
  p.reply(ARRIVED);
  assert.strictEqual(p.$(CARD).previousElementSibling.id, 'block');
  assert.strictEqual(p.$(CARD).nextElementSibling.id, 'title');
  p.reply(ARRIVED);
  assert.strictEqual(p.all(CARD).length, 1);
  assert.ok(p.$(CARD).textContent.includes('자세한 알림이 잘 도착했어요'));
  assert.ok(p.$(CARD).textContent.includes('OnlyDM의 알림 접근은 켜 두세요.'));
});

test('T152 설정 단추는 화면을 열고 카드는 남는다. ✕만 닫고 늦은 옛 응답에도 되살아나지 않는다', async () => {
  const p = setup({ lang: 'en' });
  p.reply(ARRIVED);
  p.click(CARD + ' [data-onlydm-copen=chromeChannel]');
  p.click(CARD + ' [data-onlydm-copen=batteryChrome]');
  assert.deepStrictEqual(p.sent.slice(1), ['{"cmd":"open","target":"chromeChannel"}', '{"cmd":"open","target":"batteryChrome"}']);
  assert.ok(p.$(CARD));
  assert.strictEqual(p.$(CARD + ' [data-onlydm-cclose]').getAttribute('aria-label'), 'Close');
  p.click(CARD + ' [data-onlydm-cclose]');
  assert.strictEqual(p.$(CARD), null);
  assert.strictEqual(p.sent[p.sent.length - 1], DONE);
  p.reply(ARRIVED);
  await tick();
  assert.strictEqual(p.$(CARD), null);
  const css = p.win.document.getElementById('onlydm-notify-card-style').textContent;
  assert.ok(css.includes('width:44px;height:44px') && css.includes('min-height:44px') && css.includes('flex-wrap:wrap'));
});

test('T152 끔·스토리에서 메모 줄이 숨거나 없어도 목록 위에 뜨고, 자리를 못 찾으면 띄우지 않는다', () => {
  const header = '<div><div role="button"><span title="me">me</span></div></div>';
  const noMemo = setup({ body: header + '<div id="list"><div><input placeholder="검색"></div><div id="title"><span>메시지</span></div><div id="threads">' + THREAD + '</div></div>' });
  noMemo.reply(ARRIVED);
  assert.strictEqual(noMemo.$(CARD).nextElementSibling.id, 'title');
  noMemo.reply(ARRIVED);
  assert.strictEqual(noMemo.all(CARD).length, 1);
  assert.strictEqual(noMemo.$(CARD).nextElementSibling.id, 'title');

  const searchOnly = setup({ body: '<div><div><input></div><div id="threads">' + THREAD + '</div></div>' });
  searchOnly.reply(ARRIVED);
  assert.strictEqual(searchOnly.$(CARD).nextElementSibling.id, 'threads');

  for (const body of ['<main></main>', header, '<div>' + THREAD + '</div>',
    '<div style="display:flex;flex-direction:row"><div>side</div><div>' + THREAD + '</div></div>']) {
    const none = setup({ body });
    none.reply(ARRIVED);
    assert.strictEqual(none.$(CARD), null, body);
  }
});

test('T152 인스타가 다시 그려도 하나만 남고, 받은편지함 밖에서는 없고, 다시 열릴 때만 상태를 묻는다', async () => {
  const p = setup();
  p.reply(ARRIVED);
  p.$(CARD).remove();
  await tick();
  assert.strictEqual(p.all(CARD).length, 1);
  p.win.document.body.innerHTML = MEMO;
  await tick();
  assert.strictEqual(p.all(CARD).length, 1);
  const node = p.$(CARD);
  let moves = 0;
  new p.win.MutationObserver((l) => { moves += l.length; }).observe(p.win.document.body, { childList: true, subtree: true });
  p.win.document.body.appendChild(p.win.document.createElement('i'));
  await tick();
  assert.strictEqual(moves, 1);
  assert.strictEqual(p.$(CARD), node);
  assert.strictEqual(storytray.findMemoBlock(p.$('#memo')), p.$('#block'));

  const n = p.sent.length;
  p.page('thread');
  await tick();
  assert.strictEqual(p.$(CARD), null);
  assert.strictEqual(p.sent.length, n);
  p.win.__onlydm.refreshNotifyStatus();
  assert.strictEqual(p.sent.length, n);
  p.page('inbox');
  await tick();
  assert.deepStrictEqual(p.sent.slice(n), [STATUS]);
  assert.ok(p.$(CARD));
  p.win.__onlydm.refreshNotifyStatus();
  assert.deepStrictEqual(p.sent.slice(n), [STATUS, STATUS]);
});

test('T152 카드는 새 버전 시트·마법사와 함께 뜨지 않고 닫힌 뒤 뜬다', async () => {
  const p = setup();
  p.win.__onlydm.showUpdate({ current: '1.0', latest: '1.1' });
  p.reply(ARRIVED);
  assert.strictEqual(p.$(CARD), null);
  p.win.__onlydm.closeOverlay();
  await tick();
  assert.ok(p.$(CARD));

  const w = setup();
  w.reply(Object.assign({}, ARRIVED, { setupDone: false }));
  w.win.__onlydm.startSetupWizard();
  w.reply(Object.assign({}, ARRIVED, { setupDone: false }));
  assert.ok(w.$('#onlydm-wizard'));
  assert.strictEqual(w.$(CARD), null);
});

test('T152 되돌리면 전송 전에 표시를 남기고 그 페이지에는 시트를 띄우지 않는다. 다시 켜면 지운다', async () => {
  const p = setup();
  p.win.__onlydm._settingsCtx.openDialog();
  p.reply({ notifyMode: 'direct' });
  let markedAtSend = null;
  p.win.onlydmNative.postMessage = (m) => {
    if (m.includes('setNotifyMode')) markedAtSend = p.win.localStorage.getItem(REVERT_KEY);
  };
  p.click(SW);
  assert.strictEqual(markedAtSend, '1');
  await tick();
  p.reply({ notifyMode: 'simple' });
  assert.strictEqual(p.$(SHEET), null);
  p.click(SW);
  p.click(SHEET + ' [data-onlydm-gbtn=primary]');
  assert.strictEqual(p.win.localStorage.getItem(REVERT_KEY), null);
});

test('T152 다시 열린 페이지에서 설정 창 위에 시트가 뜨고, 닫거나 누르면 표시를 지운다', () => {
  const closers = [
    [(p) => p.click(SHEET + ' [data-onlydm-gbtn=primary]'), ['{"cmd":"open","target":"chromeChannel"}']],
    [(p) => p.click(SHEET + ' [data-onlydm-gbtn=text]'), []],
    [(p) => p.click(SHEET + ' [data-onlydm-scrim]'), []],
    [(p) => assert.strictEqual(p.win.__onlydm.closeOverlay(), true), []]
  ];
  for (const [close, commands] of closers) {
    const p = setup({ revert: true, reopen: true });
    p.reply({ notifyMode: 'simple' });
    assert.ok(p.$(DLG) && p.$(SHEET));
    assert.ok(p.$(SHEET).textContent.includes('Chrome 알림을 다시 켜 주세요'));
    const n = p.sent.length;
    close(p);
    assert.strictEqual(p.$(SHEET), null);
    assert.ok(p.$(DLG));
    assert.deepStrictEqual(p.sent.slice(n), commands);
    assert.strictEqual(p.win.localStorage.getItem(REVERT_KEY), null);
    p.reply({ notifyMode: 'simple' });
    assert.strictEqual(p.$(SHEET), null);
  }
});

test('T152 설정 창 복원이 없어도 받은편지함에서 뜨고, 화면이 바뀌어 닫힌 것은 표시를 지우지 않는다', async () => {
  const p = setup({ revert: true, lang: 'en' });
  p.reply({ notifyMode: 'simple' });
  assert.ok(p.$(SHEET).textContent.includes('Turn Chrome notifications back on'));
  assert.strictEqual(p.$(DLG), null);
  p.win.__onlydm.scanSettings();
  await tick();
  assert.ok(p.$(SHEET));
  p.page('thread');
  p.win.__onlydm.scanSettings();
  assert.strictEqual(p.$(SHEET), null);
  assert.strictEqual(p.win.localStorage.getItem(REVERT_KEY), '1');
  p.page('inbox');
  await tick();
  assert.strictEqual(p.all(SHEET).length, 1);
});

test('T152 시트는 마법사·새 버전 시트가 닫힌 뒤 뜨고, 새 버전 시트는 안내 시트가 닫힌 뒤 뜬다', async () => {
  const p = setup({ revert: true });
  p.win.__onlydm.showUpdate({ current: '1.0', latest: '1.1' });
  p.reply({ notifyMode: 'simple' });
  assert.strictEqual(p.$(SHEET), null);
  p.win.__onlydm.closeOverlay();
  await tick();
  assert.ok(p.$(SHEET));
  p.win.__onlydm.showUpdate({ current: '1.0', latest: '1.2' });
  assert.strictEqual(p.$('#onlydm-update'), null);
  p.win.__onlydm.closeOverlay();
  await tick();
  assert.ok(p.$('#onlydm-update'));

  const w = setup({ revert: true });
  w.win.__onlydm.startSetupWizard();
  w.reply({ notifyMode: 'simple', setupDone: false });
  assert.ok(w.$('#onlydm-wizard'));
  assert.strictEqual(w.$(SHEET), null);
});

test('T152 상태가 direct면 띄우지 않고 표시를 지우며, localStorage가 던져도 동작한다', () => {
  const p = setup({ revert: true });
  p.reply({ notifyMode: 'direct' });
  assert.strictEqual(p.$(SHEET), null);
  assert.strictEqual(p.win.localStorage.getItem(REVERT_KEY), null);

  const b = setup({ broken: true });
  b.win.__onlydm._settingsCtx.openDialog();
  b.reply(ARRIVED);
  assert.ok(b.$(CARD));
  b.click(SW);
  assert.ok(b.sent.includes('{"cmd":"setNotifyMode","mode":"simple"}'));
});
