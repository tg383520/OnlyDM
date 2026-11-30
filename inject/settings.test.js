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

test('R4 값이 없거나 1이 아니면 꺼짐이고 카드 클릭은 막힌다', () => {
  const win = setup('thread', { html: REEL });
  assert.ok(!preview(win));
  win.__onlydm.scanShareCards();
  let seen = 0;
  win.document.getElementById('rb').addEventListener('click', () => { seen++; });
  click(win, win.document.getElementById('rb'));
  assert.strictEqual(seen, 0);
  assert.ok(!preview(setup('thread', { stored: '0' })));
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

test('R4 localStorage 접근이 실패하면 꺼짐으로 동작하고 오류가 없다', () => {
  const win = setup('inbox', { broken: true });
  assert.ok(!preview(win));
  win.__onlydm.scanSettings();
  click(win, $(win, '#onlydm-settings-button'));
  const sw = $(win, '[role=switch]');
  assert.strictEqual(sw.getAttribute('aria-checked'), 'false');
  click(win, sw);
  assert.ok(preview(win));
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
  assert.ok(dlg.textContent.includes('공유 카드 미리보기'));
  const sw = $(win, '[role=switch]');
  assert.strictEqual(sw.getAttribute('aria-checked'), 'false');
  click(win, sw);
  assert.strictEqual(sw.getAttribute('aria-checked'), 'true');
  assert.strictEqual(win.localStorage.getItem('onlydm.sharePreview'), '1');
  assert.ok(preview(win));
  click(win, sw);
  assert.strictEqual(win.localStorage.getItem('onlydm.sharePreview'), '0');
  assert.ok(!preview(win));
});

test('R5 닫기 버튼과 바깥 배경을 누르면 창이 닫히고 창 안쪽은 닫지 않는다', () => {
  const win = setup('inbox');
  win.__onlydm.scanSettings();
  click(win, $(win, '#onlydm-settings-button'));
  click(win, $(win, '[data-onlydm-panel]'));
  assert.ok($(win, '[role=dialog]'));
  click(win, $(win, '[data-onlydm-close]'));
  assert.ok(!$(win, '[role=dialog]'));
  click(win, $(win, '#onlydm-settings-button'));
  click(win, $(win, '[role=dialog]'));
  assert.ok(!$(win, '[role=dialog]'));
});

test('R5 영어 화면에서는 영어 문구', () => {
  const win = setup('inbox', { lang: 'en' });
  win.__onlydm.scanSettings();
  click(win, $(win, '#onlydm-settings-button'));
  assert.ok($(win, '[role=dialog]').textContent.includes('Share card preview'));
});
