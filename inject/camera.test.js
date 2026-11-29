'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { JSDOM } = require('jsdom');
const camera = require('./camera');

const HTML = '<div id="row"><div role="button"><svg aria-label="사진 또는 동영상 추가"></svg></div>' +
  '<div role="button"><svg aria-label="음성 클립"></svg></div>' +
  '<input type="file" accept=".png,.jpg,.jpeg" multiple></div>';

function setup(html, lang) {
  const dom = new JSDOM('<!doctype html><html' + (lang ? ' lang="' + lang + '"' : '') + '><body>' + html + '</body></html>',
    { url: 'https://www.instagram.com/direct/t/1/', pretendToBeVisual: true });
  const win = dom.window;
  win.__onlydm = {};
  camera.install(win);
  return win;
}

test('사진 버튼 바로 뒤에 카메라 버튼이 한 번만 붙는다', () => {
  const win = setup(HTML, 'ko');
  win.__onlydm.scanCamera();
  win.__onlydm.scanCamera();
  const cams = win.document.querySelectorAll('[data-onlydm-camera]');
  assert.strictEqual(cams.length, 1);
  assert.strictEqual(cams[0].getAttribute('aria-label'), '카메라');
  assert.strictEqual(cams[0].getAttribute('role'), 'button');
  assert.ok(cams[0].querySelector('svg'));
  assert.strictEqual(cams[0].previousElementSibling.querySelector('svg').getAttribute('aria-label'), '사진 또는 동영상 추가');
});

test('영어 문서는 Camera, Add photo or video 옆에 붙는다', () => {
  const win = setup(HTML.replace('사진 또는 동영상 추가', 'Add photo or video'), 'en');
  win.__onlydm.scanCamera();
  const cam = win.document.querySelector('[data-onlydm-camera]');
  assert.strictEqual(cam.getAttribute('aria-label'), 'Camera');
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
