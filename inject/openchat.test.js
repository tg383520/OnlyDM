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

function prow(name, id, preview, bold) {
  return '<div role="button" id="' + id + '"><span title="' + name + '" style="font-weight:' + (bold ? 600 : 400) + '">' + name +
    '</span><div><span>' + preview + '</span></div></div>';
}

test('findChatByPreview: 정확히 같은 미리보기의 이름', () => {
  const win = setup(prow('A', 'a', 'hello there') + prow('B', 'b', 'hello'));
  assert.strictEqual(win.__onlydm.findChatByPreview('hello'), 'B');
  assert.strictEqual(win.__onlydm.findChatByPreview(' hello '), 'B');
});

test('findChatByPreview: 부분 일치와 없는 글은 null', () => {
  const win = setup(prow('A', 'a', 'hello there'));
  assert.strictEqual(win.__onlydm.findChatByPreview('hello'), null);
  assert.strictEqual(win.__onlydm.findChatByPreview('zzz'), null);
});

test('findChatByPreview: 안 읽음(굵기 600) 우선, 그다음 위쪽', () => {
  const win = setup(prow('Top', 'a', 'hi', false) + prow('Unread', 'b', 'hi', true) + prow('Third', 'c', 'hi', true));
  assert.strictEqual(win.__onlydm.findChatByPreview('hi'), 'Unread');
  const w2 = setup(prow('Top', 'a', 'hi', false) + prow('Next', 'b', 'hi', false));
  assert.strictEqual(w2.__onlydm.findChatByPreview('hi'), 'Top');
});

test('openChatByPreview는 그 줄을 누른다', async () => {
  const win = setup(prow('Top', 'a', 'hi', false) + prow('Unread', 'b', 'hi', true));
  assert.strictEqual(await win.__onlydm.openChatByPreview('hi'), true);
  assert.deepStrictEqual(win.clicks, ['b']);
});

test('findChatByPreview: 일치 없음 + 안 읽은 줄 2개 → null (추측하지 않음)', async () => {
  const win = setup(prow('Read', 'a', 'x', false) + prow('U1', 'b', 'summary', true) + prow('U2', 'c', 'other', true));
  assert.strictEqual(win.__onlydm.findChatByPreview('body'), null);
  assert.strictEqual(await win.__onlydm.openChatByPreview('body'), false);
  assert.deepStrictEqual(win.clicks, []);
});

test('findChatByPreview: 일치 없음 + 안 읽은 줄 1개 → 그 줄', async () => {
  const win = setup(prow('Read', 'a', 'x', false) + prow('U1', 'b', 'summary', true));
  assert.strictEqual(win.__onlydm.findChatByPreview('body'), 'U1');
  assert.strictEqual(await win.__onlydm.openChatByPreview('body'), true);
  assert.deepStrictEqual(win.clicks, ['b']);
});

test('findChatByPreview: 일치 있음 + 안 읽은 줄 여러 개 → 일치 줄', () => {
  const win = setup(prow('U1', 'a', 'summary', true) + prow('Match', 'b', 'body', true) + prow('U3', 'c', 'other', true));
  assert.strictEqual(win.__onlydm.findChatByPreview('body'), 'Match');
});

test('findChatByPreview: 일치 없음 + 안 읽은 줄 없음 → null', () => {
  const win = setup(prow('A', 'a', 'x', false) + prow('B', 'b', 'y', false));
  assert.strictEqual(win.__onlydm.findChatByPreview('body'), null);
});

test('findChatByPreview: 아래쪽 정확 일치가 위쪽 안 읽은 불일치 줄보다 우선', () => {
  const win = setup(prow('Top', 'a', 'summary', true) + prow('Match', 'b', 'body', false));
  assert.strictEqual(win.__onlydm.findChatByPreview('body'), 'Match');
});

test('findChatByPreview: 받은편지함이 아니면 null', () => {
  const win = setup(prow('A', 'a', 'hi'), 'thread');
  assert.strictEqual(win.__onlydm.findChatByPreview('hi'), null);
});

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
