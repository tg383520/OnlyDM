'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { JSDOM } = require('jsdom');
const { decide } = require('./url-policy');
const { install } = require('./guard');

const B = 'https://www.instagram.com';

function setup(path) {
  const dom = new JSDOM('<!doctype html><body></body>', { url: B + path, pretendToBeVisual: true });
  const win = dom.window;
  const calls = [];
  const timers = [];
  win.setTimeout = (fn, ms) => { timers.push({ fn, ms }); return timers.length; };
  win.__onlydm = { decide };
  install(win, { replace: (u) => calls.push(u) });
  return { win, calls, timers, dom };
}
const toast = (win) => win.document.querySelector('[data-onlydm-toast]');

test('block pushState: 원래 호출 안 함, replace 호출, 토스트', () => {
  const { win, calls } = setup('/direct/inbox/');
  win.history.pushState({}, '', '/explore/');
  assert.strictEqual(win.location.pathname, '/direct/inbox/');
  assert.deepStrictEqual(calls, ['/direct/inbox/']);
  assert.ok(toast(win));
  assert.strictEqual(toast(win).textContent, 'DM만 사용할 수 있어요');
});

test('allow pushState 통과, lastAllowed 갱신 후 block은 그 주소로 되돌림', () => {
  const { win, calls } = setup('/direct/inbox/');
  win.history.pushState({}, '', '/direct/t/1/');
  assert.strictEqual(win.location.pathname, '/direct/t/1/');
  assert.strictEqual(calls.length, 0);
  assert.strictEqual(toast(win), null);
  win.history.replaceState({}, '', '/explore/');
  assert.strictEqual(win.location.pathname, '/direct/t/1/');
  assert.strictEqual(calls.length, 1);
});

test('되돌릴 주소가 현재와 같으면 /direct/inbox/ (루프 방지)', () => {
  const { win, calls } = setup('/direct/t/1/');
  win.history.pushState({}, '', '/explore/');
  assert.deepStrictEqual(calls, ['/direct/inbox/']);
});

test('페이지 로드 시 현재 주소가 block이면 되돌림', () => {
  const { calls, win } = setup('/explore/');
  assert.deepStrictEqual(calls, ['/direct/inbox/']);
  assert.ok(toast(win));
});

test('popstate에서 block이면 되돌림', () => {
  const { win, calls } = setup('/direct/inbox/');
  win.history.pushState({}, '', '/direct/t/1/');
  win.history.pushState({}, '', '/direct/t/2/');
  win.history.back();
  return new Promise((r) => setTimeout(r, 50)).then(() => {
    assert.strictEqual(calls.length, 0);
  });
});

test('토스트는 1.5초 뒤 제거, 중복 표시 안 함', () => {
  const { win, timers } = setup('/direct/inbox/');
  win.history.pushState({}, '', '/explore/');
  win.history.pushState({}, '', '/reels/');
  assert.strictEqual(win.document.querySelectorAll('[data-onlydm-toast]').length, 1);
  assert.strictEqual(timers.length, 1);
  assert.strictEqual(timers[0].ms, 1500);
  timers[0].fn();
  assert.strictEqual(toast(win), null);
});

test('막힌 주소로의 popstate면 되돌리기 호출', () => {
  const { win, calls, dom } = setup('/direct/inbox/');
  assert.strictEqual(calls.length, 0);
  dom.reconfigure({ url: B + '/explore/' });
  win.dispatchEvent(new win.PopStateEvent('popstate'));
  assert.deepStrictEqual(calls, [B + '/direct/inbox/']);
  assert.ok(toast(win));
});
