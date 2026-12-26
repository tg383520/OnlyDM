'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

// Kotlin(MainActivity)은 assets의 같은 bundle-order.json 순서로 파일을 합쳐 주입한다.
const order = JSON.parse(fs.readFileSync(path.join(__dirname, 'bundle-order.json'), 'utf8'));
const bundle = order.map((f) => fs.readFileSync(path.join(__dirname, f), 'utf8')).join('\n;\n');

test('번들 순서대로 한 window에서 실행하면 모든 API가 있고 core 초기화는 1회', () => {
  const dom = new JSDOM('<!doctype html><body></body>', {
    url: 'https://www.instagram.com/direct/inbox/', runScripts: 'outside-only',
  });
  dom.window.eval(bundle);
  const ns = dom.window.__onlydm;
  assert.strictEqual(typeof ns.readUnreadFromTitle, 'function');
  assert.strictEqual(typeof ns.decide, 'function');
  assert.strictEqual(typeof ns.revert, 'function');
  assert.strictEqual(ns.initCount, 1);
  assert.strictEqual(typeof ns.closeOverlay, 'function');
  assert.strictEqual(dom.window.document.documentElement.dataset.onlydmPage, 'inbox');
  dom.window.close();
});

test('순서 파일에 세 스크립트가 모두 있다', () => {
  assert.deepStrictEqual([...order].sort(), ['applogo.js', 'camera.js', 'core.js', 'guard.js', 'hide.js', 'keyboard.js', 'notify-card.js', 'notify-guide.js', 'openchat.js', 'remote-rules.js', 'settings-gear.js', 'settings-wizard.js', 'settings.js', 'sharecard.js', 'storyflow.js', 'storytray.js', 'update.js', 'url-policy.js']);
});

function load(url, body, js) {
  const dom = new JSDOM('<!doctype html><body>' + body + '</body>', { url, runScripts: 'outside-only', pretendToBeVisual: true });
  dom.window.eval(js || bundle);
  return dom;
}

test('안전 모드: 정상 inbox에서는 켜지지 않고 hide 규칙이 있다', () => {
  const dom = load('https://www.instagram.com/direct/inbox/', '<div role="button"><span title="a">a</span></div>');
  const clock = dom.window;
  return new Promise((r) => setTimeout(r, 700)).then(() => {
    const d = clock.document;
    assert.strictEqual(d.documentElement.hasAttribute('data-onlydm-safe'), false);
    assert.ok(d.getElementById('onlydm-hide'));
    assert.strictEqual(d.getElementById('onlydm-safe-badge'), null);
    dom.window.close();
  });
});

test('안전 모드: 오류가 나면 표시가 붙고 hide 규칙이 빠진다', () => {
  const dom = load('https://www.instagram.com/direct/inbox/', '<div role="button"><span title="a">a</span></div>');
  const d = dom.window.document;
  assert.ok(d.getElementById('onlydm-hide'));
  dom.window.__onlydm.enterSafeMode();
  assert.strictEqual(d.documentElement.hasAttribute('data-onlydm-safe'), true);
  assert.strictEqual(d.getElementById('onlydm-hide'), null);
  assert.strictEqual(d.getElementById('onlydm-share-style'), null);
  assert.strictEqual(d.getElementById('onlydm-safe-badge'), null);
  dom.window.__onlydm.scanHide();
  assert.ok(typeof dom.window.__onlydm.decide === 'function'); // 이동 차단은 유지
  dom.window.close();
});

test('안전 모드: inbox에서 제한 시간 안에 목록이 없으면 켜진다', () => {
  const dom = load('https://www.instagram.com/direct/inbox/', '');
  const d = dom.window.document;
  const { INBOX_TIMEOUT_MS } = require('./core.js');
  const realSet = dom.window.setInterval;
  assert.ok(INBOX_TIMEOUT_MS > 0);
  // 타이머를 빨리 감기 위해 새 window에서 setInterval을 즉시 반복 호출로 바꾼다.
  const dom2 = new JSDOM('<!doctype html><body></body>', { url: 'https://www.instagram.com/direct/inbox/', runScripts: 'outside-only' });
  let n = 0;
  dom2.window.setTimeout = (fn) => { if (n++ < 40) fn(); return 1; };
  dom2.window.eval(bundle);
  assert.strictEqual(dom2.window.document.documentElement.hasAttribute('data-onlydm-safe'), true);
  assert.strictEqual(dom2.window.document.getElementById('onlydm-hide'), null);
  void realSet; dom.window.close(); dom2.window.close();
});

test('안전 모드: 페이지(인스타그램)의 window error 이벤트로는 켜지지 않는다', () => {
  const dom = load('https://www.instagram.com/direct/inbox/', '<div role="button"><span title="a">a</span></div>');
  dom.window.dispatchEvent(new dom.window.ErrorEvent('error', { message: 'ig boom' }));
  assert.strictEqual(dom.window.document.documentElement.hasAttribute('data-onlydm-safe'), false);
  assert.ok(dom.window.document.getElementById('onlydm-hide'));
  dom.window.close();
});

test('안전 모드: 다른 경로에서 SPA로 inbox에 들어가 목록이 없으면 켜진다', () => {
  const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://www.instagram.com/', runScripts: 'outside-only' });
  const ticks = [];
  dom.window.setTimeout = (fn) => { ticks.push(fn); return ticks.length; };
  dom.window.eval(bundle);
  ticks.length = 0;
  dom.window.history.pushState({}, '', '/direct/inbox/');
  assert.ok(ticks.length >= 1);
  for (let i = 0; i < 100 && ticks.length; i++) ticks.shift()();
  assert.strictEqual(dom.window.document.documentElement.hasAttribute('data-onlydm-safe'), true);
  dom.window.close();
});

function fakeLoad(url, body) {
  const dom = new JSDOM('<!doctype html><body>' + body + '</body>', { url, runScripts: 'outside-only', pretendToBeVisual: true });
  const q = [];
  dom.window.setTimeout = (fn, ms) => { q.push({ fn, ms: ms || 0 }); return q.length; };
  dom.window.setInterval = dom.window.setTimeout;
  dom.window.clearInterval = () => {};
  dom.window.clearTimeout = () => {};
  const run = (n) => { for (let i = 0; i < n && q.length; i++) q.shift().fn(); };
  return { dom, q, run };
}
const ROW = '<div role="button"><span title="a">a</span></div>';
const HIDE_DOC = (d) => d.getElementById('onlydm-hide');

test('감시: clear*가 무력해도 행이 보인 뒤 사라지면 안전 모드가 켜지지 않는다', () => {
  const { dom, run } = fakeLoad('https://www.instagram.com/direct/inbox/', ROW);
  dom.window.eval(bundle);
  run(3);
  dom.window.document.body.innerHTML = '';
  run(60);
  assert.strictEqual(dom.window.document.documentElement.hasAttribute('data-onlydm-safe'), false);
  dom.window.close();
});

test('감시: 한 번 행이 보인 페이지에서는 SPA 이동 후에도 켜지지 않는다', () => {
  const { dom, run } = fakeLoad('https://www.instagram.com/direct/inbox/', ROW);
  dom.window.eval(bundle);
  run(3);
  dom.window.document.body.innerHTML = '';
  dom.window.history.pushState({}, '', '/direct/inbox/?q=1');
  run(60);
  assert.strictEqual(dom.window.document.documentElement.hasAttribute('data-onlydm-safe'), false);
  dom.window.close();
});

test('감시: 감시 타이머가 켠 안전 모드는 행이 보이면 풀리고 hide 스타일이 돌아온다', () => {
  const { dom, run } = fakeLoad('https://www.instagram.com/direct/inbox/', '');
  dom.window.eval(bundle);
  const d = dom.window.document;
  run(25);
  assert.strictEqual(d.documentElement.hasAttribute('data-onlydm-safe'), true);
  assert.strictEqual(dom.window.__onlydm.safeMode, true);
  assert.strictEqual(d.getElementById('onlydm-safe-badge'), null);
  assert.strictEqual(HIDE_DOC(d), null);
  d.body.insertAdjacentHTML('beforeend', ROW);
  run(5);
  assert.strictEqual(d.documentElement.hasAttribute('data-onlydm-safe'), false);
  assert.strictEqual(dom.window.__onlydm.safeMode, false);
  assert.strictEqual(d.getElementById('onlydm-safe-badge'), null);
  assert.ok(dom.window.__onlydm.attachShareStyle);
  return new Promise((r) => setTimeout(r, 0)).then(() => {
    run(5); // hide.js 변경 감시가 예약한 타이머
    assert.ok(HIDE_DOC(d));
    assert.ok(d.getElementById('onlydm-share-style'));
    dom.window.close();
  });
});

test('감시: 모듈 예외로 켠 안전 모드는 행이 있어도 풀리지 않는다', () => {
  const { dom, run } = fakeLoad('https://www.instagram.com/direct/inbox/', ROW);
  dom.window.eval(bundle);
  dom.window.__onlydm.enterSafeMode();
  run(10);
  assert.strictEqual(dom.window.document.documentElement.hasAttribute('data-onlydm-safe'), true);
  assert.strictEqual(dom.window.__onlydm.safeMode, true);
  dom.window.close();
});
