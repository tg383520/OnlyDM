'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { JSDOM } = require('jsdom');
const camera = require('./camera');

const HTML = '<div id="row"><div id="col"><div role="textbox" contenteditable="true"></div></div>' +
  '<div id="btns"><div role="button"><svg aria-label="음성 클립"></svg></div><input type="file" accept=".png,.jpg,.jpeg" multiple>' +
  '<div role="button"><svg aria-label="사진 또는 동영상 추가"></svg></div></div></div>';
const TYPING = '<div id="row"><div id="col"><div role="textbox" contenteditable="true">hi</div></div>' +
  '<div id="btns"><div role="button"><svg aria-label="Send"></svg></div></div></div>';

function setup(html, lang, page) {
  const dom = new JSDOM('<!doctype html><html' + (lang ? ' lang="' + lang + '"' : '') + '><body>' + html + '</body></html>',
    { url: 'https://www.instagram.com/direct/t/1/', pretendToBeVisual: true });
  const win = dom.window;
  if (page !== null) win.document.documentElement.setAttribute('data-onlydm-page', page || 'thread');
  win.__onlydm = {};
  camera.install(win);
  return win;
}

test('카메라 버튼이 입력줄 첫 자식으로 한 번만 붙는다', () => {
  const win = setup(HTML, 'ko');
  win.__onlydm.scanCamera();
  win.__onlydm.scanCamera();
  const cams = win.document.querySelectorAll('[data-onlydm-camera]');
  assert.strictEqual(cams.length, 1);
  assert.strictEqual(cams[0].getAttribute('aria-label'), '카메라');
  assert.strictEqual(cams[0].getAttribute('role'), 'button');
  assert.ok(cams[0].querySelector('svg'));
  assert.strictEqual(win.document.getElementById('row').firstElementChild, cams[0]);
  assert.strictEqual(win.document.getElementById('btns').querySelector('[data-onlydm-camera]'), null);
});

test('이미 맞으면 DOM을 다시 쓰지 않는다', () => {
  const win = setup(HTML, 'ko');
  win.__onlydm.scanCamera();
  const cam = win.document.querySelector('[data-onlydm-camera]');
  win.__onlydm.scanCamera();
  assert.strictEqual(win.document.querySelector('[data-onlydm-camera]'), cam);
});

test('thread 페이지가 아니면 붙지 않는다', () => {
  const win = setup(HTML, 'ko', 'inbox');
  win.__onlydm.scanCamera();
  assert.strictEqual(win.document.querySelectorAll('[data-onlydm-camera]').length, 0);
  const win2 = setup(HTML, 'ko', null);
  win2.__onlydm.scanCamera();
  assert.strictEqual(win2.document.querySelectorAll('[data-onlydm-camera]').length, 0);
});

test('입력 중(보내기 버튼 묶음)에도 카메라는 묶음 밖 첫 자식이고 숨김 CSS가 없다', () => {
  const win = setup(TYPING, 'ko');
  win.__onlydm.scanCamera();
  const row = win.document.getElementById('row');
  assert.strictEqual(row.firstElementChild.hasAttribute('data-onlydm-camera'), true);
  assert.strictEqual(win.document.getElementById('btns').querySelector('[data-onlydm-camera]'), null);
  assert.strictEqual(row.querySelector('input[type=file]'), null);
  const css = win.document.getElementById('onlydm-camera-style').textContent;
  assert.ok(!css.includes(':has('));
  assert.ok(!css.includes('display:none'));
  assert.ok(css.includes('#0095F6'));
  assert.ok(css.includes('align-self:flex-end'));
});

test('영어 문서는 Camera', () => {
  const win = setup(HTML, 'en');
  win.__onlydm.scanCamera();
  assert.strictEqual(win.document.querySelector('[data-onlydm-camera]').getAttribute('aria-label'), 'Camera');
});

test('파일 입력이 없으면 숨은 입력을 하나만 만들고 change 시 textbox에 paste를 보낸다', () => {
  const win = setup(TYPING, 'ko');
  if (!win.DataTransfer) {
    win.DataTransfer = function () { this.items = { add: (f) => { this.files.push(f); } }; this.files = []; };
  }
  if (!win.ClipboardEvent) {
    win.ClipboardEvent = function (type, init) {
      const e = new win.Event(type, init);
      e.clipboardData = init.clipboardData;
      return e;
    };
  }
  win.__onlydm.scanCamera();
  let got = null;
  win.document.querySelector('[role=textbox]').addEventListener('paste', (e) => { got = e; });
  assert.strictEqual(win.__onlydm.openCamera(), true);
  assert.strictEqual(win.__onlydm.openCamera(), true);
  const inputs = win.document.querySelectorAll('input[data-onlydm-camera-input]');
  assert.strictEqual(inputs.length, 1);
  assert.strictEqual(inputs[0].getAttribute('capture'), 'environment');
  assert.strictEqual(inputs[0].getAttribute('accept'), 'image/*');
  assert.strictEqual(inputs[0].style.display, 'none');
  const file = new win.File(['x'], 'x.png', { type: 'image/png' });
  Object.defineProperty(inputs[0], 'files', { value: [file], configurable: true });
  inputs[0].dispatchEvent(new win.Event('change'));
  assert.ok(got);
  assert.strictEqual(got.bubbles, true);
  assert.strictEqual(got.cancelable, true);
  assert.strictEqual(got.clipboardData.files[0], file);
});

test('파일이 0개면 paste를 보내지 않는다', () => {
  const win = setup(TYPING, 'ko');
  win.__onlydm.scanCamera();
  let n = 0;
  win.document.querySelector('[role=textbox]').addEventListener('paste', () => { n++; });
  win.__onlydm.openCamera();
  win.document.querySelector('input[data-onlydm-camera-input]').dispatchEvent(new win.Event('change'));
  assert.strictEqual(n, 0);
});

test('누르면 capture를 붙여 click하고 바로 제거한다', () => {
  const win = setup(HTML, 'ko');
  win.__onlydm.scanCamera();
  const input = win.document.querySelector('input[type=file]');
  let seen = null;
  input.click = function () { seen = this.getAttribute('capture'); };
  win.document.querySelector('[data-onlydm-camera]').click();
  assert.strictEqual(seen, 'environment');
  assert.strictEqual(input.hasAttribute('capture'), false);
});

test('MutationObserver로 나중에 생긴 버튼에도 붙고 중복되지 않는다', async () => {
  const win = setup('', 'ko');
  win.document.body.innerHTML = HTML;
  await new Promise((r) => setTimeout(r, 500));
  win.document.body.appendChild(win.document.createElement('p'));
  await new Promise((r) => setTimeout(r, 500));
  assert.strictEqual(win.document.querySelectorAll('[data-onlydm-camera]').length, 1);
});
