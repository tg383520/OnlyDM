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

function fresh(path, o) {
  const dom = new JSDOM('<!doctype html><body></body>', { url: B + path });
  const w = dom.window;
  w.__onlydm = { decide };
  return { dom, w, ns: null, install: () => install(w, o || { replace() {} }) };
}
function link(win, href) {
  const a = win.document.createElement('a');
  a.href = href;
  win.document.body.appendChild(a);
  return a;
}
function click(win, el) {
  const ev = new win.MouseEvent('click', { bubbles: true, cancelable: true });
  el.dispatchEvent(ev);
  return ev;
}

test('T9: 클릭 단계에서 block 링크 차단, 렌더링 콜백 미호출', () => {
  const { win, calls } = setup('/direct/inbox/');
  let rendered = 0;
  win.document.body.addEventListener('click', () => { rendered++; });
  const ev = click(win, link(win, '/explore/'));
  assert.strictEqual(ev.defaultPrevented, true);
  assert.strictEqual(rendered, 0);
  assert.strictEqual(win.location.pathname, '/direct/inbox/');
  assert.strictEqual(calls.length, 0);
  assert.ok(toast(win));
});

test('T9: DM의 게시물 링크는 embed/captioned 로 열림', () => {
  const opened = [];
  const f = fresh('/direct/t/1/', { replace() {}, assign: (u) => opened.push(u) });
  f.install();
  const w = f.w;
  let rendered = 0;
  w.document.body.addEventListener('click', () => { rendered++; });
  const e1 = click(w, link(w, '/p/ABC/'));
  click(w, link(w, '/reels/XYZ/'));
  click(w, link(w, '/someone/reel/R1/'));
  assert.strictEqual(e1.defaultPrevented, true);
  assert.strictEqual(rendered, 0);
  assert.deepStrictEqual(opened, [
    B + '/p/ABC/embed/captioned/',
    B + '/reel/XYZ/embed/captioned/',
    B + '/reel/R1/embed/captioned/'
  ]);
});

test('T9: 임베드 안 프로필 링크는 그대로, 단일 항목 링크는 차단', () => {
  const f = fresh('/direct/t/1/', { replace() {}, assign() {} });
  f.install();
  const w = f.w;
  f.dom.reconfigure({ url: B + '/p/ABC/embed/captioned/' });
  const prof = click(w, link(w, '/someone/'));
  assert.strictEqual(prof.defaultPrevented, false);
  const item = click(w, link(w, '/p/OTHER/'));
  assert.strictEqual(item.defaultPrevented, true);
});

test('T9: navigate 이벤트 취소 가능하면 취소', () => {
  const f = fresh('/direct/inbox/');
  const handlers = [];
  f.w.navigation = { addEventListener: (n, h) => handlers.push(h) };
  f.install();
  let prevented = 0;
  const ev = (url, cancelable) => ({ destination: { url }, cancelable, preventDefault() { prevented++; } });
  handlers[0](ev(B + '/explore/', true));
  handlers[0](ev(B + '/direct/t/1/', true));
  handlers[0](ev(B + '/explore/', false));
  assert.strictEqual(prevented, 1);
  assert.ok(f.w.document.querySelector('[data-onlydm-toast]'));
});

test('T9: 이미 넘어간 경우 history.back 우선, 이후 안 되면 replace', () => {
  const { win, calls, timers, dom } = setup('/direct/inbox/');
  win.history.pushState({}, '', '/direct/t/1/');
  let backs = 0;
  win.history.back = () => { backs++; };
  dom.reconfigure({ url: B + '/explore/' });
  Object.defineProperty(win.history, 'length', { value: 3 });
  win.dispatchEvent(new win.PopStateEvent('popstate'));
  assert.strictEqual(backs, 1);
  assert.strictEqual(calls.length, 0);
  assert.ok(toast(win));
  const fb = timers[timers.length - 1];
  assert.strictEqual(fb.ms, 600);
  fb.fn();
  assert.strictEqual(calls.length, 1);
});

test('T9: replace 되돌리기는 토스트 요청을 남기고 다음 로드에서 표시', () => {
  const { win, calls } = setup('/direct/inbox/');
  win.history.pushState({}, '', '/explore/');
  assert.strictEqual(calls.length, 1);
  assert.strictEqual(win.sessionStorage.getItem('onlydm.pendingToast'), '1');
  const f = fresh('/direct/inbox/');
  f.w.sessionStorage.setItem('onlydm.pendingToast', '1');
  f.install();
  assert.ok(f.w.document.querySelector('[data-onlydm-toast]'));
  assert.strictEqual(f.w.sessionStorage.getItem('onlydm.pendingToast'), null);
});

test('T11: DM에서 임베드 클릭 -> assign -> 새 문서 로드 검사가 allow', () => {
  const opened = [];
  const f = fresh('/direct/t/1/', { replace() {}, assign: (u) => opened.push(u) });
  const ns = f.install();
  const w = f.w;
  click(w, link(w, '/p/ABC/'));
  const emb = opened[0];
  assert.strictEqual(emb, B + '/p/ABC/embed/captioned/');
  // 새 문서: 같은 sessionStorage, 현재 주소가 임베드
  const dom2 = new JSDOM('<!doctype html><body></body>', { url: emb });
  dom2.window.sessionStorage.setItem('onlydm.lastAllowed', w.sessionStorage.getItem('onlydm.lastAllowed'));
  const reverted = [];
  dom2.window.__onlydm = { decide };
  const ns2 = install(dom2.window, { replace: (u) => reverted.push(u) });
  assert.deepStrictEqual(reverted, []);
  assert.strictEqual(ns2.check(emb), 'allow');
  assert.strictEqual(ns2.check(emb + '#x'), 'allow');
  assert.strictEqual(decide(emb, emb), 'block'); // 규칙은 guard의 check에만 있다
  assert.ok(ns);
});

test('T11: check는 lastAllowed와 다른 단일 항목 주소는 막는다', () => {
  const f = fresh('/someone/', { replace() {} });
  const ns = f.install();
  assert.strictEqual(ns.check(B + '/p/ABC/'), 'block');
});

test('T12: DM 단일 항목 클릭은 이동 없이 openViewer 호출', () => {
  const opened = [];
  const assigned = [];
  const f = fresh('/direct/t/1/', { replace() {}, assign: (u) => assigned.push(u) });
  f.w.__onlydm.openViewer = (p) => opened.push(p);
  f.install();
  const e = click(f.w, link(f.w, '/p/ABC/'));
  assert.strictEqual(e.defaultPrevented, true);
  assert.deepStrictEqual(opened, ['/p/ABC/embed/captioned/']);
  assert.deepStrictEqual(assigned, []);
  assert.strictEqual(f.w.location.pathname, '/direct/t/1/');
});

test('T12: iframe 안에서는 guard install 생략(되돌리기 없음)', () => {
  const dom = new JSDOM('<!doctype html><body><iframe></iframe></body>', { url: B + '/direct/t/1/' });
  const w = dom.window.document.querySelector('iframe').contentWindow;
  w.__onlydm = { decide };
  const reverted = [];
  const ns = install(w, { replace: (u) => reverted.push(u) });
  assert.strictEqual(ns._guard, undefined);
  assert.deepStrictEqual(reverted, []);
});

test('T39 R12: 로그인 뒤 홈("/")에 내리면 로그인 화면이 아닌 /direct/inbox/로', () => {
  const dom = new JSDOM('<!doctype html><body></body>', { url: B + '/accounts/login/', pretendToBeVisual: true });
  const win = dom.window;
  const calls = [];
  win.__onlydm = { decide };
  install(win, { replace: (u) => calls.push(u) });
  assert.deepStrictEqual(calls, []); // 로그인 화면에서는 동작 안 함
  win.history.pushState({}, '', '/');
  assert.deepStrictEqual(calls, ['/direct/inbox/']);
  assert.strictEqual(toast(win), null);
});

test('T39 R12: 보안 확인 뒤 막힌 곳에 내려도 /direct/inbox/', () => {
  const dom = new JSDOM('<!doctype html><body></body>', { url: B + '/challenge/1/a/', pretendToBeVisual: true });
  const win = dom.window;
  const calls = [];
  win.__onlydm = { decide };
  install(win, { replace: (u) => calls.push(u) });
  win.history.pushState({}, '', '/explore/');
  assert.deepStrictEqual(calls, ['/direct/inbox/']);
});

test('T39 R12: 로그인 뒤 허용된 프로필 주소에 내려도 /direct/inbox/', () => {
  const dom = new JSDOM('<!doctype html><body></body>', { url: B + '/accounts/login/', pretendToBeVisual: true });
  const win = dom.window;
  const calls = [];
  win.__onlydm = { decide };
  install(win, { replace: (u) => calls.push(u) });
  win.history.pushState({}, '', '/accounts/onetap/');
  assert.deepStrictEqual(calls, []);
  win.history.pushState({}, '', '/someone/');
  assert.deepStrictEqual(calls, ['/direct/inbox/']);
  // 새 문서 로드로 프로필에 내린 경우
  const d2 = new JSDOM('<!doctype html><body></body>', { url: B + '/someone/', pretendToBeVisual: true });
  d2.window.sessionStorage.setItem('onlydm.lastAllowed', B + '/challenge/1/a/');
  const c2 = [];
  d2.window.__onlydm = { decide };
  install(d2.window, { replace: (u) => c2.push(u) });
  assert.deepStrictEqual(c2, ['/direct/inbox/']);
});

test('T72 JS 되돌리기는 인스타 http:// 주소를 https:// 로 연다', () => {
  const { toHttps } = require('./url-policy');
  const dom = new JSDOM('<!doctype html><body></body>', { url: B + '/direct/inbox/', pretendToBeVisual: true });
  const win = dom.window;
  const calls = [];
  win.setTimeout = () => 0;
  // http 주소는 history.back 대상으로 쓰지 않게 막아 replace 경로를 탄다.
  win.__onlydm = { decide: (u, p) => (/^http:/.test(u) ? 'block' : decide(u, p)), toHttps };
  install(win, { replace: (u) => calls.push(u) });
  win.sessionStorage.setItem('onlydm.lastAllowed', 'http://www.instagram.com/direct/t/1/');
  win.history.pushState({}, '', '/explore/');
  assert.deepStrictEqual(calls, ['https://www.instagram.com/direct/t/1/']);
});

test('T103: 스토리 보다가 막힌 주소로 가면 /direct/inbox/ 로 돌아간다', () => {
  const { win, calls } = setup('/direct/inbox/');
  win.history.pushState({}, '', '/stories/abc/');
  assert.strictEqual(win.location.pathname, '/stories/abc/');
  assert.deepStrictEqual(calls, []);
  win.history.pushState({}, '', '/explore/');
  assert.deepStrictEqual(calls, ['/direct/inbox/']);
});

test('T103: DM 목록을 거치지 않은 스토리 주소는 되돌림', () => {
  const { calls } = setup('/stories/abc/');
  assert.deepStrictEqual(calls, ['/direct/inbox/']);
});
