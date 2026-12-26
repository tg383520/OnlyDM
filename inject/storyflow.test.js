'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { JSDOM } = require('jsdom');
const { decide } = require('./url-policy');
const { install: installGuard } = require('./guard');
const flow = require('./storyflow');

const B = 'https://www.instagram.com';

test('T146: 스토리 답장 상자만 키보드 높이에 맞추고 direct는 건드리지 않음', () => {
  const html = '<div id="cover"><div id="box" style="height:798.667px;width:411px"><textarea id="reply" style="height:18px"></textarea></div></div>';
  let { win } = setup('/stories/abc/', { html });
  const box = win.document.querySelector('#box');
  win.document.querySelector('#reply').focus();
  assert.strictEqual(box.style.getPropertyValue('max-height'), '100vh');
  assert.strictEqual(box.style.getPropertyPriority('max-height'), 'important');
  assert.strictEqual(box.style.height, '798.667px');
  assert.strictEqual(win.document.querySelector('#cover').style.maxHeight, '');
  assert.strictEqual(win.document.querySelector('#reply').style.maxHeight, '');
  box.style.removeProperty('max-height');
  Object.defineProperty(win, 'innerHeight', { value: 517, configurable: true });
  win.dispatchEvent(new win.Event('resize'));
  assert.strictEqual(box.style.getPropertyValue('max-height'), '100vh');
  assert.strictEqual(box.style.getPropertyPriority('max-height'), 'important');
  ({ win } = setup('/direct/inbox/', { html }));
  win.document.querySelector('#reply').focus();
  assert.strictEqual(win.document.querySelector('#box').style.maxHeight, '');
});

function setup(path, opts) {
  opts = opts || {};
  const dom = new JSDOM('<!doctype html><body>' + (opts.html || '') + '</body>', { url: B + path, pretendToBeVisual: true });
  const win = dom.window;
  const calls = [];
  const seenCover = [];
  const rep = (u) => { seenCover.push(!!win.document.querySelector('[data-onlydm-story-cover]')); calls.push(u); };
  win.sessionStorage.setItem('onlydm.lastAllowed', B + path);
  if (opts.order) win.sessionStorage.setItem('onlydm.storyOrder', JSON.stringify(opts.order));
  if (opts.from !== false) win.sessionStorage.setItem('onlydm.storyFrom', '1');
  if (opts.pre) opts.pre(win);
  win.__onlydm = { decide, remoteRules: opts.rules };
  installGuard(win, { replace: rep });
  flow.install(win, { replace: rep, now: opts.now });
  return { win, calls, seenCover };
}

test('순수 함수: 다음/이전/닫기', () => {
  const o = ['a', 'b', 'c'];
  assert.strictEqual(flow.neighbor(o, 'a', 1), '/stories/b/');
  assert.strictEqual(flow.neighbor(o, 'c', 1), null);
  assert.strictEqual(flow.neighbor(o, 'a', -1), null);
  assert.strictEqual(flow.neighbor(o, 'b', -1), '/stories/a/');
  assert.strictEqual(flow.leaveTarget(o, 'a', false), '/stories/b/');
  assert.strictEqual(flow.leaveTarget(o, 'a', true), '/direct/inbox/');
  assert.strictEqual(flow.leaveTarget(o, 'c', false), '/direct/inbox/');
  assert.strictEqual(flow.leaveTarget(o, 'zz', false), '/direct/inbox/');
});

test('R7①②: pushState("/")면 다음 사람으로, 덮개를 먼저 붙인다', () => {
  const { win, calls, seenCover } = setup('/stories/a/3/', { order: ['a', 'b'] });
  win.history.pushState(null, '', '/');
  assert.deepStrictEqual(calls, ['/stories/b/']);
  assert.deepStrictEqual(seenCover, [true]);
});

test('R7②: 만료로 프로필 replaceState 해도 다음 사람', () => {
  const { win, calls } = setup('/stories/a/', { order: ['a', 'b'] });
  win.history.replaceState(null, '', '/a/');
  assert.deepStrictEqual(calls, ['/stories/b/']);
});

test('R7②: 마지막 사람이면 DM 목록', () => {
  const { win, calls } = setup('/stories/b/1/', { order: ['a', 'b'] });
  win.history.pushState(null, '', '/');
  assert.deepStrictEqual(calls, ['/direct/inbox/']);
});

test('R7②: 닫기를 누른 직후면 DM 목록, 시간이 지나면 다음 사람', () => {
  let t = 1000;
  const html = '<div role="button" id="x"><svg aria-label="닫기"></svg></div>';
  const { win, calls } = setup('/stories/a/1/', { order: ['a', 'b'], html, now: () => t });
  win.document.getElementById('x').dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
  t = 1500;
  win.history.pushState(null, '', '/');
  assert.deepStrictEqual(calls, ['/direct/inbox/']);
  const s2 = setup('/stories/a/1/', { order: ['a', 'b'], html, now: () => t });
  t = 1000;
  s2.win.document.getElementById('x').dispatchEvent(new s2.win.MouseEvent('click', { bubbles: true }));
  t = 9000;
  s2.win.history.pushState(null, '', '/');
  assert.deepStrictEqual(s2.calls, ['/stories/b/']);
});

function swipe(win, dx, dy) {
  const mk = (type, x, y) => {
    const e = new win.Event(type, { bubbles: true });
    const pt = [{ clientX: x, clientY: y }];
    if (type === 'touchstart') e.touches = pt; else e.changedTouches = pt;
    win.document.dispatchEvent(e);
  };
  mk('touchstart', 200, 300);
  mk('touchend', 200 + dx, 300 + dy);
}

test('R7③: 왼쪽 스와이프는 다음, 오른쪽은 이전, 세로·짧은 건 무시', () => {
  const s = setup('/stories/b/', { order: ['a', 'b', 'c'] });
  swipe(s.win, -100, 10);
  assert.deepStrictEqual(s.calls, ['/stories/c/']);
  const r = setup('/stories/b/', { order: ['a', 'b', 'c'] });
  swipe(r.win, 100, 10);
  assert.deepStrictEqual(r.calls, ['/stories/a/']);
  const v = setup('/stories/b/', { order: ['a', 'b', 'c'] });
  swipe(v.win, 80, 200); swipe(v.win, -30, 0);
  assert.deepStrictEqual(v.calls, []);
  const e = setup('/stories/a/', { order: ['a', 'b'] });
  swipe(e.win, 100, 0);
  assert.deepStrictEqual(e.calls, []);
});

test('R7④: 우리 줄에서 연 경우에만 스토리 보기 버튼을 누른다', () => {
  const html = '<div role="button" id="go">스토리 보기</div>';
  const mk = (from) => {
    let n = 0;
    setup('/stories/a/', { order: ['a'], html, from, pre: (w) => w.document.getElementById('go').addEventListener('click', () => n++) });
    return n;
  };
  assert.strictEqual(mk(true), 1);
  assert.strictEqual(mk(false), 0);
});

test('R7④: 원격 규칙으로 버튼 문구를 바꿀 수 있다', () => {
  const html = '<div role="button" id="go">View story</div>';
  let n = 0;
  setup('/stories/a/', { order: ['a'], html, rules: { storyViewLabel: 'View story' }, pre: (w) => w.document.getElementById('go').addEventListener('click', () => n++) });
  assert.strictEqual(n, 1);
});

test('우리 줄에서 열지 않았으면 넘기기를 하지 않는다', () => {
  const { win, calls } = setup('/stories/a/1/', { order: ['a', 'b'], from: false });
  win.history.pushState(null, '', '/');
  assert.deepStrictEqual(calls, ['/direct/inbox/']);
});
