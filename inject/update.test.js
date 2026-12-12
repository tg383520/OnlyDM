'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { JSDOM } = require('jsdom');
const update = require('./update');

function setup(page, opts) {
  opts = opts || {};
  const dom = new JSDOM('<!doctype html><html lang="' + (opts.lang || 'ko') + '"><body>' + (opts.html || '') + '</body></html>',
    { url: 'https://www.instagram.com/direct/inbox/', pretendToBeVisual: true });
  const win = dom.window;
  if (page) win.document.documentElement.setAttribute('data-onlydm-page', page);
  const sent = [];
  win.onlydmNative = { postMessage: (m) => sent.push(JSON.parse(m)), addEventListener() {} };
  win.__onlydm = {};
  update.install(win);
  return { win, sent };
}
const $ = (win, sel) => win.document.querySelector(sel);
const click = (win, el) => el.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
const INFO = { current: '1.0.0', latest: '1.1.0', notes: '고침 1\n고침 2' };

test('받은편지함에서 R3 문구·구성의 시트가 뜬다', () => {
  const { win } = setup('inbox');
  win.__onlydm.showUpdate(INFO);
  const s = $(win, '#onlydm-update');
  assert.ok(s);
  const text = s.textContent;
  assert.ok(text.includes('새 버전이 나왔어요'));
  assert.ok(text.includes('지금 1.0.0 → 새 버전 1.1.0'));
  assert.ok(text.includes('바뀐 점'));
  assert.ok(text.includes('고침 1\n고침 2'));
  assert.ok(text.includes('받은 파일을 설치하면 로그인과 설정은 바뀌지 않아요.'));
  assert.ok(text.includes('새 버전과 별개로 지금 앱은 그대로 계속 사용할 수 있어요.'));
  assert.strictEqual($(win, '[data-onlydm-udown]').textContent, '다운로드');
  assert.strictEqual($(win, '[data-onlydm-ulater]').textContent, '나중에');
});

test('영어 문구', () => {
  const { win } = setup('inbox', { lang: 'en' });
  win.__onlydm.showUpdate(INFO);
  assert.strictEqual($(win, '[data-onlydm-udown]').textContent, 'Download');
  assert.ok($(win, '#onlydm-update').textContent.includes('A new version is out'));
});

test('notes가 비면 바뀐 점 칸이 없다', () => {
  const { win } = setup('inbox');
  win.__onlydm.showUpdate({ current: '1.0.0', latest: '1.1.0', notes: '' });
  assert.ok($(win, '#onlydm-update'));
  assert.ok(!$(win, '[data-onlydm-notes-box]'));
});

test('notes와 버전은 글자로만 들어간다', () => {
  const { win } = setup('inbox');
  const evil = '<img src=x onerror="alert(1)">';
  win.__onlydm.showUpdate({ current: evil, latest: evil, notes: evil });
  const s = $(win, '#onlydm-update');
  assert.strictEqual(s.querySelectorAll('img').length, 0);
  assert.ok(s.textContent.includes(evil));
});

test('다운로드는 open/update를 보내고 시트를 닫는다', () => {
  const { win, sent } = setup('inbox');
  win.__onlydm.showUpdate(INFO);
  click(win, $(win, '[data-onlydm-udown]'));
  assert.deepStrictEqual(sent, [{ cmd: 'open', target: 'update' }]);
  assert.ok(!$(win, '#onlydm-update'));
});

test('나중에·바깥·뒤로는 skipUpdate를 보내고 닫는다', () => {
  let r = setup('inbox');
  r.win.__onlydm.showUpdate(INFO);
  click(r.win, $(r.win, '[data-onlydm-ulater]'));
  assert.deepStrictEqual(r.sent, [{ cmd: 'skipUpdate', version: '1.1.0' }]);
  assert.ok(!$(r.win, '#onlydm-update'));

  r = setup('inbox');
  r.win.__onlydm.showUpdate(INFO);
  click(r.win, $(r.win, '[data-onlydm-scrim]'));
  assert.deepStrictEqual(r.sent, [{ cmd: 'skipUpdate', version: '1.1.0' }]);
  assert.ok(!$(r.win, '#onlydm-update'));

  r = setup('inbox');
  assert.strictEqual(r.win.__onlydm.updateBack(), false);
  r.win.__onlydm.showUpdate(INFO);
  click(r.win, $(r.win, '[data-onlydm-sheet]'));
  assert.ok($(r.win, '#onlydm-update'));
  assert.strictEqual(r.win.__onlydm.updateBack(), true);
  assert.deepStrictEqual(r.sent, [{ cmd: 'skipUpdate', version: '1.1.0' }]);
  assert.ok(!$(r.win, '#onlydm-update'));
});

test('DM 목록이 아니면 기다렸다가 목록이 되면 한 번만 띄운다', async () => {
  const { win } = setup('thread');
  win.__onlydm.showUpdate(INFO);
  assert.ok(!$(win, '#onlydm-update'));
  win.document.documentElement.setAttribute('data-onlydm-page', 'inbox');
  await new Promise((r) => setTimeout(r, 20));
  assert.strictEqual(win.document.querySelectorAll('#onlydm-update').length, 1);
  click(win, $(win, '[data-onlydm-ulater]'));
  win.document.documentElement.setAttribute('data-onlydm-page', 'thread');
  win.document.documentElement.setAttribute('data-onlydm-page', 'inbox');
  await new Promise((r) => setTimeout(r, 20));
  assert.ok(!$(win, '#onlydm-update'));
});

test('마법사나 설정 창이 열려 있으면 닫힐 때까지 기다린다', async () => {
  const { win } = setup('inbox', { html: '<div id="onlydm-wizard"></div>' });
  win.__onlydm.showUpdate(INFO);
  assert.ok(!$(win, '#onlydm-update'));
  win.document.getElementById('onlydm-wizard').remove();
  await new Promise((r) => setTimeout(r, 20));
  assert.strictEqual(win.document.querySelectorAll('#onlydm-update').length, 1);

  const b = setup('inbox', { html: '<div id="onlydm-settings-dialog"></div>' });
  b.win.__onlydm.showUpdate(INFO);
  assert.ok(!$(b.win, '#onlydm-update'));
  b.win.document.getElementById('onlydm-settings-dialog').remove();
  await new Promise((r) => setTimeout(r, 20));
  assert.ok($(b.win, '#onlydm-update'));
});

test('부제에서 v 접두사를 떼고 바뀐 점의 마크다운을 글자로 바꾼다', () => {
  const { win } = setup('inbox');
  win.__onlydm.showUpdate({ current: '0.9.0', latest: 'v1.0.0',
    notes: '## 설치\n- **굵게** `코드`\n* [README](https://x.y/z)\n> 인용\n__밑줄__' });
  assert.strictEqual($(win, '[data-onlydm-usub]').textContent, '지금 0.9.0 → 새 버전 1.0.0');
  assert.strictEqual($(win, '[data-onlydm-notes]').textContent,
    '설치\n\u2022 굵게 코드\n\u2022 README\n인용\n밑줄');
  assert.strictEqual(update.stripV('V2.0'), '2.0');
});
