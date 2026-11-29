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
