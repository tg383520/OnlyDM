'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { JSDOM } = require('jsdom');
const settings = require('./settings');
const hide = require('./hide');
const { REOPEN_KEY } = require('./notify-guide');

const SIMPLE = '{"cmd":"setNotifyMode","mode":"simple"}';
const DIRECT = '{"cmd":"setNotifyMode","mode":"direct"}';
const SHEET = '#onlydm-notify-sheet';
const DLG = '#onlydm-settings-dialog';
const SW = '#onlydm-notify-detail-toggle';
const AGREE = SHEET + ' [data-onlydm-gbtn=primary]';

function setup(opts) {
  opts = opts || {};
  const dom = new JSDOM('<!doctype html><html lang="' + (opts.lang || 'ko') + '"><body></body></html>',
    { url: 'https://www.instagram.com/direct/inbox/', pretendToBeVisual: true });
  const win = dom.window;
  if (opts.mark !== undefined) win.sessionStorage.setItem(REOPEN_KEY, String(opts.mark));
  if (opts.broken) Object.defineProperty(win, 'sessionStorage', { get() { throw new Error('denied'); } });
  const sent = [];
  let listener = null;
  win.onlydmNative = {
    postMessage: (m) => sent.push(m),
    addEventListener: (type, fn) => { listener = fn; }
  };
  win.document.documentElement.setAttribute('data-onlydm-page', opts.page || 'inbox');
  win.__onlydm = {};
  hide.install(win);
  win.document.documentElement.setAttribute('data-onlydm-page', opts.page || 'inbox');
  settings.install(win);
  const $ = (sel) => win.document.querySelector(sel);
  const click = (sel) => $(sel).dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  const reply = (o) => listener({ data: JSON.stringify(Object.assign({ notifyEnabled: true, setupDone: true }, o)) });
  const modes = () => sent.filter((m) => m.indexOf('setNotifyMode') >= 0);
  const open = (mode) => { win.__onlydm._settingsCtx.openDialog(); reply({ notifyMode: mode || 'simple' }); };
  return { win, $, click, reply, sent, modes, open };
}

test('T151 켜면 스위치는 꺼진 채 시트가 뜨고 아무것도 보내지 않는다. 상태 응답이 와도 그대로다', () => {
  const p = setup();
  p.open();
  p.click(SW);
  assert.ok(p.$(SHEET));
  assert.strictEqual(p.$(SW).getAttribute('aria-checked'), 'false');
  p.reply({ notifyMode: 'simple' });
  assert.strictEqual(p.$(SW).getAttribute('aria-checked'), 'false');
  p.click(SW);
  assert.strictEqual(p.win.document.querySelectorAll(SHEET).length, 1);
  assert.deepStrictEqual(p.modes(), []);
  assert.strictEqual(p.win.sessionStorage.getItem(REOPEN_KEY), null);
  const css = p.win.document.getElementById('onlydm-notify-sheet-style').textContent;
  assert.ok(css.includes('z-index:2147483002') && css.includes('env(safe-area-inset-bottom'));
  assert.ok(css.includes('prefers-color-scheme: dark'));
});

test('T151 취소·바깥·폰 뒤로가기는 아무것도 보내지 않고 시트만 닫는다', () => {
  const p = setup();
  p.open();
  const closers = [
    () => p.click(SHEET + ' [data-onlydm-gbtn=text]'),
    () => p.click(SHEET + ' [data-onlydm-scrim]'),
    () => assert.strictEqual(p.win.__onlydm.closeOverlay(), true)
  ];
  for (const close of closers) {
    p.click(SW);
    p.click(SHEET + ' [data-onlydm-sheet]');
    assert.ok(p.$(SHEET));
    close();
    assert.strictEqual(p.$(SHEET), null);
    assert.ok(p.$(DLG));
    assert.strictEqual(p.$(SW).getAttribute('aria-checked'), 'false');
  }
  assert.deepStrictEqual(p.modes(), []);
  assert.strictEqual(p.win.__onlydm.closeOverlay(), true);
  assert.strictEqual(p.$(DLG), null);
});

test('T151 동의하면 direct를 한 번만 보내고, 끄면 simple을 보낸다', () => {
  const p = setup();
  p.open();
  p.click(SW);
  const agree = p.$(AGREE);
  assert.strictEqual(agree.textContent, '동의하고 켜기');
  agree.click();
  agree.click();
  assert.deepStrictEqual(p.modes(), [DIRECT]);
  assert.strictEqual(p.$(SHEET), null);
  assert.strictEqual(p.$(SW).getAttribute('aria-checked'), 'true');
  assert.ok(p.win.sessionStorage.getItem(REOPEN_KEY));
  p.click(SW);
  assert.deepStrictEqual(p.modes(), [DIRECT, SIMPLE]);
  assert.strictEqual(p.$(SHEET), null);
  assert.strictEqual(p.$(SW).getAttribute('aria-checked'), 'false');
});

test('T151 direct일 때만 켜짐으로 보인다', () => {
  const p = setup();
  p.open('detailed');
  assert.strictEqual(p.$(SW).getAttribute('aria-checked'), 'false');
  p.reply({ notifyMode: 'direct' });
  assert.strictEqual(p.$(SW).getAttribute('aria-checked'), 'true');
});

test('T151 자세히 보기를 누르면 같은 시트에 네 항목이 펼쳐지고 단추는 본문 밖에 있다', () => {
  for (const [lang, more] of [['ko', '자세히 보기'], ['en', 'Learn more']]) {
    const p = setup({ lang });
    p.open();
    p.click(SW);
    const details = p.$(SHEET + ' [data-onlydm-gdetails]');
    assert.ok(details.hasAttribute('hidden'));
    const btn = p.$(SHEET + ' [data-onlydm-gbtn=surface]');
    assert.strictEqual(btn.textContent, more);
    p.click(SHEET + ' [data-onlydm-gbtn=surface]');
    assert.ok(!details.hasAttribute('hidden'));
    assert.ok(p.$(SHEET + ' [data-onlydm-gsummary]').hasAttribute('hidden'));
    assert.strictEqual(details.querySelectorAll('[data-onlydm-gpoint]').length, 4);
    assert.ok(details.textContent.includes('10MB'));
    assert.strictEqual(p.$(SHEET + ' [data-onlydm-gbtn=surface]'), null);
    assert.strictEqual(p.$(SHEET + ' [data-onlydm-sheet-body]').contains(p.$(AGREE)), false);
    assert.deepStrictEqual(p.modes(), []);
  }
});

test('T151 설정 창이 닫히면 시트도 함께 닫힌다', () => {
  const p = setup();
  p.open();
  p.click(SW);
  p.win.document.documentElement.setAttribute('data-onlydm-page', 'thread');
  p.win.__onlydm.scanSettings();
  assert.strictEqual(p.$(DLG), null);
  assert.strictEqual(p.$(SHEET), null);
});

test('T151 다시 열린 페이지에서 상태 응답 뒤 설정 창을 한 번만 되살린다', () => {
  const p = setup({ mark: Date.now() });
  assert.strictEqual(p.$(DLG), null);
  p.reply({ notifyMode: 'direct' });
  assert.ok(p.$(DLG));
  assert.strictEqual(p.$(SW).getAttribute('aria-checked'), 'true');
  assert.strictEqual(p.win.sessionStorage.getItem(REOPEN_KEY), null);
  p.click(DLG + ' [data-onlydm-close]');
  p.reply({ notifyMode: 'direct' });
  assert.strictEqual(p.$(DLG), null);
});

test('T151 받은편지함이 아니거나 마법사가 뜨면 되살리지 않고, 오래된 표시는 버린다', () => {
  const thread = setup({ mark: Date.now(), page: 'thread' });
  thread.reply({});
  assert.strictEqual(thread.$(DLG), null);

  const wizard = setup({ mark: Date.now() });
  wizard.reply({ setupDone: false });
  assert.ok(wizard.$('#onlydm-wizard'));
  assert.strictEqual(wizard.$(DLG), null);

  const old = setup({ mark: Date.now() - 3600000 });
  old.reply({});
  assert.strictEqual(old.$(DLG), null);
  assert.strictEqual(old.win.sessionStorage.getItem(REOPEN_KEY), null);
});

test('T151 sessionStorage가 던져도 켜고 끌 수 있다', () => {
  const p = setup({ broken: true });
  p.open();
  p.click(SW);
  p.click(AGREE);
  p.click(SW);
  assert.deepStrictEqual(p.modes(), [DIRECT, SIMPLE]);
});
