const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const src = fs.readFileSync(path.join(__dirname, 'core.js'), 'utf8');

function load() {
  return new JSDOM('<!doctype html><title>t</title>', { runScripts: 'outside-only' });
}

test('core.js를 두 번 실행해도 초기화는 한 번', () => {
  const dom = load();
  dom.window.eval(src);
  dom.window.eval(src);
  assert.strictEqual(dom.window.__onlydm.initCount, 1);
});

test('readUnreadFromTitle: 숫자 있는 제목', () => {
  const dom = load();
  dom.window.eval(src);
  const f = dom.window.__onlydm.readUnreadFromTitle;
  assert.strictEqual(f('(1) Instagram • 메시지'), 1);
  assert.strictEqual(f('(12) Instagram • 메시지'), 12);
});

test('readUnreadFromTitle: 숫자 없는 제목', () => {
  const { readUnreadFromTitle: f } = require('./core.js');
  assert.strictEqual(f('Instagram • 메시지'), 0);
  assert.strictEqual(f(''), 0);
  assert.strictEqual(f(undefined), 0);
  assert.strictEqual(f('(x) Instagram'), 0);
});

test('util.debounce: 예약 중이면 건너뛰고 ms 뒤 한 번만 부른다', () => {
  const { util } = require('./core.js');
  const calls = [];
  const win = { setTimeout: (fn, ms) => { calls.push({ fn, ms }); return calls.length; } };
  let n = 0;
  const d = util.debounce(win, () => { n++; }, 200);
  d(); d(); d();
  assert.strictEqual(calls.length, 1);
  assert.strictEqual(calls[0].ms, 200);
  assert.strictEqual(n, 0);
  calls[0].fn();
  assert.strictEqual(n, 1);
  d();
  assert.strictEqual(calls.length, 2);
});

test('util.observeDom: 관찰자를 걸고, 대상이나 MutationObserver가 없으면 null', () => {
  const { util } = require('./core.js');
  const dom = load();
  const win = dom.window;
  let hits = 0;
  const obs = util.observeDom(win, win.document.documentElement, () => { hits++; });
  assert.ok(obs);
  assert.strictEqual(typeof obs.disconnect, 'function');
  assert.strictEqual(util.observeDom(win, null, () => {}), null);
  assert.strictEqual(util.observeDom({}, win.document.documentElement, () => {}), null);
  obs.disconnect();
});
