'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { JSDOM } = require('jsdom');
const { RESERVED_PATHS } = require('./url-policy');
const hide = require('./hide');

const B = 'https://www.instagram.com';

function setup(path, html) {
  const dom = new JSDOM('<!doctype html><body>' + (html || '') + '</body>', { url: B + path, pretendToBeVisual: true });
  const win = dom.window;
  win.innerHeight = 800;
  win.__onlydm = { RESERVED_PATHS };
  hide.install(win);
  return win;
}

// 픽스처: 요소의 style 속성을 getComputedStyle 결과로, data-top을 rect.top으로 쓴다.
function fixture(win) {
  const real = win.getComputedStyle.bind(win);
  win.getComputedStyle = (el) => {
    const s = el.style;
    return { position: s.position || '', scrollSnapType: el.getAttribute('data-snap') || '', real: real(el) };
  };
  win.Element.prototype.getBoundingClientRect = function () {
    return { top: Number(this.getAttribute('data-top') || 0) };
  };
}

test('페이지 종류 판별', () => {
  const k = (p) => hide.pageKind(p, RESERVED_PATHS);
  assert.strictEqual(k('/direct/inbox/'), 'inbox');
  assert.strictEqual(k('/direct/'), 'inbox');
  assert.strictEqual(k('/direct/t/123/'), 'thread');
  assert.strictEqual(k('/someone/'), 'profile');
  assert.strictEqual(k('/p/abc/embed/captioned/'), 'embed');
  assert.strictEqual(k('/explore/'), 'other');
  assert.strictEqual(k('/'), 'other');
});

test('html[data-onlydm-page] 기록 및 pushState 후 갱신', () => {
  const win = setup('/direct/inbox/');
  const de = win.document.documentElement;
  assert.strictEqual(de.dataset.onlydmPage, 'inbox');
  win.history.pushState({}, '', '/direct/t/1/');
  assert.strictEqual(de.dataset.onlydmPage, 'thread');
  win.history.replaceState({}, '', '/someone/');
  assert.strictEqual(de.dataset.onlydmPage, 'profile');
});

test('style 한 개, 셀렉터에 inbox 한정 돌아가기/Back과 하단 링크, 프로필 격자 포함', () => {
  const win = setup('/direct/inbox/');
  const styles = win.document.querySelectorAll('style#onlydm-hide');
  assert.strictEqual(styles.length, 1);
  win.__onlydm.scanHide();
  assert.strictEqual(win.document.querySelectorAll('style#onlydm-hide').length, 1);
  const css = styles[0].textContent;
  assert.ok(css.includes('html[data-onlydm-page=inbox] [role=button]:has(> div > svg[aria-label="돌아가기"])'));
  assert.ok(css.includes('html[data-onlydm-page=inbox] [role=button]:has(> div > svg[aria-label="Back"])'));
  assert.ok(css.includes('html[data-onlydm-page=inbox] [role=button]:has(svg[aria-label="돌아가기"])'));
  assert.ok(!/(^|\n)\[role=button\]:has/.test(css));
  for (const s of ['a[href="/"]', 'a[href="/explore/"]', 'a[href^="/explore/"]', 'a[href="/reels/"]',
    'html[data-onlydm-page=profile] main a[href*="/p/"]', 'main a[href*="/reel/"]']) {
    assert.ok(css.includes(s), s);
  }
});

test('앱 사용 배너(아래쪽 fixed)만 숨기고 위쪽 닫기는 둔다', () => {
  const win = setup('/someone/',
    '<div id="bn" style="position:fixed"><div role="button"><svg aria-label="닫기" data-top="750"></svg></div></div>' +
    '<div id="top" style="position:fixed"><svg aria-label="Close" data-top="20"></svg></div>' +
    '<div id="free"><svg aria-label="Close" data-top="750"></svg></div>');
  fixture(win);
  win.__onlydm.scanHide();
  const d = win.document;
  assert.ok(d.getElementById('bn').hasAttribute('data-onlydm-hidden'));
  assert.ok(!d.getElementById('top').hasAttribute('data-onlydm-hidden'));
  assert.ok(!d.getElementById('free').hasAttribute('data-onlydm-hidden'));
});

const REEL = '<div id="ov" style="position:fixed">' +
  '<div role="button" id="x"><svg aria-label="닫기" data-top="30"></svg></div>' +
  '<div id="box" data-snap="y mandatory"><video id="v1"></video><video id="v2"></video><video id="v3"></video></div></div>';

test('릴스 덮개 잠금: overflow/touch-action, 스크롤 되돌림, 다음 영상 pause', () => {
  const win = setup('/direct/t/1/', REEL);
  fixture(win);
  const paused = [];
  Object.defineProperty(win.HTMLMediaElement.prototype, 'paused', { get() { return false; }, configurable: true });
  win.HTMLMediaElement.prototype.pause = function () { paused.push(this.id); };
  win.__onlydm.scanHide();
  const box = win.document.getElementById('box');
  assert.strictEqual(box.style.overflowY, 'hidden');
  assert.strictEqual(box.style.touchAction, 'none');
  assert.deepStrictEqual(paused, ['v2', 'v3']);
  box.scrollTop = 300;
  box.dispatchEvent(new win.Event('scroll'));
  assert.strictEqual(box.scrollTop, 0);
});

test('closeOverlay: 덮개 있으면 위쪽 닫기 클릭 후 true, 없으면 false', () => {
  const win = setup('/direct/t/1/', REEL);
  fixture(win);
  assert.strictEqual(win.__onlydm.closeOverlay(), false);
  win.__onlydm.scanHide();
  let clicks = 0;
  win.document.getElementById('x').addEventListener('click', () => { clicks++; });
  assert.strictEqual(win.__onlydm.closeOverlay(), true);
  assert.strictEqual(clicks, 1);
  win.document.getElementById('ov').remove();
  assert.strictEqual(win.__onlydm.closeOverlay(), false);
});

test('T11: 돌아가기/하단 링크는 visibility:hidden + pointer-events:none, 격자는 display:none', () => {
  const win = setup('/direct/inbox/');
  const css = win.document.getElementById('onlydm-hide').textContent;
  assert.ok(/a\[href="\/reels\/"\]\{visibility:hidden !important;pointer-events:none !important\}/.test(css));
  assert.ok(/svg\[aria-label="Back"\]\)\{visibility:hidden !important;pointer-events:none !important\}/.test(css));
  assert.ok(/a\[href\*="\/reel\/"\]\{display:none !important\}/.test(css));
});

test('T11: 이미 처리한 덮개·배너·dataset은 다시 쓰지 않는다', () => {
  const win = setup('/direct/t/1/', REEL +
    '<div id="bn" style="position:fixed"><svg aria-label="닫기" data-top="750"></svg></div>');
  fixture(win);
  const paused = [];
  Object.defineProperty(win.HTMLMediaElement.prototype, 'paused', { get() { return false; }, configurable: true });
  win.HTMLMediaElement.prototype.pause = function () { paused.push(this.id); };
  win.__onlydm.scanHide();
  const box = win.document.getElementById('box');
  const bn = win.document.getElementById('bn');
  assert.ok(box.hasAttribute('data-onlydm-locked'));
  assert.ok(bn.hasAttribute('data-onlydm-hidden'));
  const writes = [];
  const obs = new win.MutationObserver((rs) => rs.forEach((r) => writes.push(r.attributeName)));
  obs.observe(win.document.documentElement, { attributes: true, subtree: true });
  win.__onlydm.updatePage();
  win.__onlydm.scanHide();
  assert.deepStrictEqual(obs.takeRecords().map((r) => r.attributeName), []);
  assert.deepStrictEqual(writes, []);
});
