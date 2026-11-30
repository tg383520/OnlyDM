'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { JSDOM } = require('jsdom');
const openchat = require('./openchat');

function row(name, id) {
  return '<div role="button" id="' + id + '"><img><span title="' + name + '">' + name + '</span><span>hi</span><abbr>1h</abbr></div>';
}

function setup(html, page) {
  const dom = new JSDOM('<!doctype html><html><body>' + html + '</body></html>',
    { url: 'https://www.instagram.com/direct/inbox/', pretendToBeVisual: true });
  const win = dom.window;
  if (page !== null) win.document.documentElement.setAttribute('data-onlydm-page', page || 'inbox');
  win.__onlydm = {};
  openchat.install(win);
  win.clicks = [];
  win.document.addEventListener('click', (e) => win.clicks.push(e.target.id), true);
  return win;
}

test('정확히 같은 이름의 행만 누른다', async () => {
  const win = setup(row('Kim Lee', 'a') + row('Kim', 'b'));
  assert.strictEqual(await win.__onlydm.openChatByName('Kim'), true);
  assert.deepStrictEqual(win.clicks, ['b']);
});

test('부분 일치는 누르지 않는다', async () => {
  const win = setup(row('Kim Lee', 'a'));
  const p = win.__onlydm.openChatByName('Kim');
  win.setTimeout(() => {}, 0);
  const t = Date.now();
  const r = await Promise.race([p, new Promise((res) => setTimeout(() => res('pending'), 300))]);
  assert.strictEqual(r, 'pending');
  assert.deepStrictEqual(win.clicks, []);
  assert.ok(Date.now() - t >= 0);
  win.close();
});

test('일치 항목이 없으면 아무것도 누르지 않는다', async () => {
  const win = setup(row('Park', 'a'));
  const p = win.__onlydm.openChatByName('Nobody');
  await new Promise((res) => setTimeout(res, 100));
  assert.deepStrictEqual(win.clicks, []);
  win.close();
});

test('나중에 그려진 행은 관찰자가 찾는다', async () => {
  const win = setup('<div id="list"></div>');
  const p = win.__onlydm.openChatByName('Late');
  setTimeout(() => { win.document.getElementById('list').innerHTML = row('Late', 'z'); }, 50);
  assert.strictEqual(await p, true);
  assert.deepStrictEqual(win.clicks, ['z']);
});

test('받은편지함이 아니면 false이고 누르지 않는다', async () => {
  const win = setup(row('Kim', 'a'), 'thread');
  assert.strictEqual(await win.__onlydm.openChatByName('Kim'), false);
  assert.deepStrictEqual(win.clicks, []);
});
