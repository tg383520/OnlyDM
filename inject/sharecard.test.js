'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { JSDOM } = require('jsdom');
const share = require('./sharecard');

const REEL = '<div role="article" id="r"><div role="none"><div role="button" id="rb"><span>x</span>' +
  '<div><img><div><a role="link" href="/u/"><span>u</span></a></div><svg role="img" aria-label="클립"></svg></div></div></div></div>';
const POST = '<div role="article" id="p"><div role="none"><div role="button"><span>x</span>' +
  '<div><a role="link" href="/u/">u</a><svg role="img" aria-label="인증됨"></svg><a role="link" href="/p/X/" id="pl"><div><img></div></a></div></div></div></div>';
const PHOTO = '<div role="article" id="ph"><div role="none"><img></div></div>';
const TEXT = '<div id="tx">안녕</div>';

function setup(html, lang, page) {
  const dom = new JSDOM('<!doctype html><html' + (lang ? ' lang="' + lang + '"' : '') + '><body>' + html + '</body></html>',
    { url: 'https://www.instagram.com/direct/t/1/', pretendToBeVisual: true });
  const win = dom.window;
  if (page !== null) win.document.documentElement.setAttribute('data-onlydm-page', page || 'thread');
  win.__onlydm = {};
  share.install(win);
  return win;
}
const click = (win, el) => el.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
const styleText = (win) => win.document.getElementById('onlydm-share-style').textContent;

test('R1 주입된 style에 :has 규칙과 문구가 들어 있고 DOM은 그대로다', () => {
  const win = setup(REEL + POST, 'ko');
  const css = styleText(win);
  assert.ok(css.includes('html[data-onlydm-page=thread]:not([data-onlydm-share-preview]) [role=article]'));
  assert.ok(css.includes(':has(' + share.RULES.reel + ')'));
  assert.ok(css.includes(':has(a[href^="/p/"])'));
  assert.ok(css.includes('display:none !important'));
  assert.ok(css.includes('::before{content:'));
  assert.ok(css.includes('Sent a reel.') && css.includes('Sent a post.'));
  assert.ok(css.includes('[lang^="ko" i]'));
  assert.strictEqual(win.document.querySelectorAll('[data-onlydm-share],[data-onlydm-share-text]').length, 0);
  assert.ok(win.document.getElementById('rb'));
});

test('R1 릴스 규칙이 게시물 규칙보다 뒤에 있다', () => {
  const css = share.buildCss();
  assert.ok(css.lastIndexOf('Sent a reel.') > css.lastIndexOf('Sent a post.') - 1000);
  assert.ok(css.indexOf('Sent a post.') < css.indexOf('Sent a reel.'));
});

test('R2 카드를 눌러도 원래 핸들러가 호출되지 않는다', () => {
  const win = setup(REEL + POST, 'ko');
  let calls = 0;
  win.document.getElementById('rb').addEventListener('click', () => { calls++; });
  win.document.getElementById('pl').addEventListener('click', () => { calls++; });
  click(win, win.document.getElementById('rb'));
  click(win, win.document.getElementById('pl'));
  assert.strictEqual(calls, 0);
});

test('미리보기 속성이 있으면 클릭이 통과한다', () => {
  const win = setup(REEL, 'ko');
  win.__onlydm.setSharePreview(true);
  let calls = 0;
  win.document.getElementById('rb').addEventListener('click', () => { calls++; });
  click(win, win.document.getElementById('rb'));
  assert.strictEqual(calls, 1);
});

test('R3 나중에 추가된 카드도 클릭 시점에 검사되어 막힌다', () => {
  const win = setup('', 'ko');
  win.document.body.insertAdjacentHTML('beforeend', REEL);
  let calls = 0;
  win.document.getElementById('rb').addEventListener('click', () => { calls++; });
  click(win, win.document.getElementById('rb'));
  assert.strictEqual(calls, 0);
  win.__onlydm.refreshShareCards();
});

test('R6 일반 사진·글은 막지 않고 thread가 아니면 건드리지 않는다', () => {
  const win = setup(PHOTO + TEXT, 'ko');
  let calls = 0;
  win.document.getElementById('ph').addEventListener('click', () => { calls++; });
  win.document.getElementById('tx').addEventListener('click', () => { calls++; });
  click(win, win.document.querySelector('#ph img'));
  click(win, win.document.getElementById('tx'));
  assert.strictEqual(calls, 2);
  const win2 = setup(REEL, 'ko', 'inbox');
  let c2 = 0;
  win2.document.getElementById('rb').addEventListener('click', () => { c2++; });
  click(win2, win2.document.getElementById('rb'));
  assert.strictEqual(c2, 1);
});

test('규칙이 한 상수 객체에 모여 있다', () => {
  assert.ok(share.RULES.reel.includes('클립'));
  assert.strictEqual(share.RULES.post, 'a[href^="/p/"]');
  assert.strictEqual(share.RULES.text.reel.ko, '릴스를 보냈습니다.');
});

test('R1-B1 UTF-8 문자열 검증 (ASCII 이스케이프만 사용)', () => {
  assert.strictEqual(share.RULES.text.reel.ko, '릴스를 보냈습니다.');
  assert.strictEqual(share.RULES.text.post.ko, '게시물을 보냈습니다.');
  assert.ok(share.RULES.reel.includes('aria-label="클립"'));
});

test('R1-B1 style 문구는 ASCII 이스케이프로 들어간다', () => {
  const css = share.buildCss();
  assert.ok(css.includes('content:"\\b9b4 \\c2a4 \\b97c  \\bcf4 ' ));
  assert.ok(!css.includes('릴스를'));
});

test('R1-B1 한국어 규칙은 html 복합 선택자에 lang 조건이 있다', () => {
  const css = share.buildCss();
  const ko = css.split('\n').filter((l) => l.includes('[lang^="ko" i]'));
  assert.strictEqual(ko.length, 2);
  for (const line of ko) {
    const sel = line.slice(0, line.indexOf('{'));
    assert.ok(sel.startsWith('html[lang^="ko" i]'), sel);
    assert.ok(!/\s[^\s]*\[lang\^=/.test(sel), 'descendant lang: ' + sel);
    const prefix = sel.slice(0, sel.indexOf(' '));
    const ko1 = new JSDOM('<html lang="ko-KR"></html>').window.document.documentElement;
    ko1.setAttribute('data-onlydm-page', 'thread');
    assert.ok(ko1.matches(prefix), prefix);
    const en = new JSDOM('<html lang="en"></html>').window.document.documentElement;
    en.setAttribute('data-onlydm-page', 'thread');
    assert.ok(!en.matches(prefix));
  }
});
