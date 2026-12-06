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

function withBridge(win) {
  win.sent = [];
  win.onlydmNative = { postMessage: (m) => win.sent.push(JSON.parse(m)) };
}

test('목록 줄을 누르면 viewing 이름을 보낸다', () => {
  const win = setup(row(' Kim ', 'a'));
  withBridge(win);
  win.document.getElementById('a').querySelector('abbr').click();
  assert.deepStrictEqual(win.sent, [{ cmd: 'viewing', chat: 'Kim' }]);
});

test('받은편지함이 아니거나 줄 밖을 누르면 보내지 않는다', () => {
  const win = setup(row('Kim', 'a') + '<p id="p">x</p>');
  withBridge(win);
  win.document.getElementById('p').click();
  win.document.documentElement.setAttribute('data-onlydm-page', 'thread');
  win.document.getElementById('a').click();
  assert.deepStrictEqual(win.sent, []);
});

test('목록으로 돌아올 때만 null을 한 번 보낸다', async () => {
  const win = setup(row('Kim', 'a'), 'thread');
  withBridge(win);
  const el = win.document.documentElement;
  el.setAttribute('data-onlydm-page', 'thread2');
  await new Promise((r) => setTimeout(r, 20));
  assert.deepStrictEqual(win.sent, []);
  el.setAttribute('data-onlydm-page', 'inbox');
  await new Promise((r) => setTimeout(r, 20));
  assert.deepStrictEqual(win.sent, [{ cmd: 'viewing', chat: null }]);
  el.setAttribute('data-onlydm-page', 'inbox');
  await new Promise((r) => setTimeout(r, 20));
  assert.strictEqual(win.sent.length, 1);
});

test('다리가 없어도 오류 없이 지나간다', () => {
  const win = setup(row('Kim', 'a'));
  win.document.getElementById('a').click();
});
