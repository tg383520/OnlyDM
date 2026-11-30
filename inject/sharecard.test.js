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
const texts = (win) => [...win.document.querySelectorAll('[data-onlydm-share-text]')].map((n) => n.textContent);
const click = (win, el) => el.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));

test('R1 릴스·게시물 카드가 글자로 바뀌고 원래 노드는 남는다', () => {
  const win = setup(REEL + POST, 'ko');
  win.__onlydm.scanShareCards();
  assert.deepStrictEqual(texts(win), ['릴스를 보냈습니다.', '게시물을 보냈습니다.']);
  assert.ok(win.document.getElementById('rb'));
  assert.ok(win.document.getElementById('pl'));
  assert.ok(win.document.getElementById('onlydm-share-style').textContent.includes('display:none'));
});

test('R1 영문 lang은 영문 문구', () => {
  const win = setup(REEL + POST, 'en');
  win.__onlydm.scanShareCards();
  assert.deepStrictEqual(texts(win), ['Sent a reel.', 'Sent a post.']);
});

test('R2 바뀐 카드를 눌러도 원래 핸들러가 호출되지 않는다', () => {
  const win = setup(REEL + POST, 'ko');
  win.__onlydm.scanShareCards();
  let calls = 0;
  win.document.getElementById('rb').addEventListener('click', () => { calls++; });
  win.document.getElementById('pl').addEventListener('click', () => { calls++; });
  click(win, win.document.getElementById('rb'));
  click(win, win.document.getElementById('pl'));
  click(win, win.document.querySelector('#r [data-onlydm-share-text]'));
  assert.strictEqual(calls, 0);
});

test('미리보기 속성이 있으면 클릭이 통과한다', () => {
  const win = setup(REEL, 'ko');
  win.__onlydm.scanShareCards();
  win.__onlydm.setSharePreview(true);
  let calls = 0;
  win.document.getElementById('rb').addEventListener('click', () => { calls++; });
  click(win, win.document.getElementById('rb'));
  assert.strictEqual(calls, 1);
});

test('R3 나중에 추가된 카드도 바뀌고 두 번 붙지 않는다', () => {
  const win = setup(REEL, 'ko');
  win.__onlydm.scanShareCards();
  win.__onlydm.scanShareCards();
  assert.strictEqual(texts(win).length, 1);
  win.document.body.insertAdjacentHTML('beforeend', POST);
  win.__onlydm.scanShareCards();
  win.__onlydm.scanShareCards();
  assert.deepStrictEqual(texts(win), ['릴스를 보냈습니다.', '게시물을 보냈습니다.']);
});

test('R3 디바운스된 옵저버로도 바뀐다', async () => {
  const win = setup('', 'ko');
  win.document.body.insertAdjacentHTML('beforeend', REEL);
  await new Promise((r) => setTimeout(r, 400));
  assert.strictEqual(texts(win).length, 1);
});

test('R6 일반 사진·글 메시지는 바뀌지 않고 thread가 아니면 건드리지 않는다', () => {
  const win = setup(PHOTO + TEXT, 'ko');
  win.__onlydm.scanShareCards();
  assert.strictEqual(texts(win).length, 0);
  assert.strictEqual(win.document.querySelectorAll('[data-onlydm-share]').length, 0);
  const win2 = setup(REEL, 'ko', 'inbox');
  win2.__onlydm.scanShareCards();
  assert.strictEqual(texts(win2).length, 0);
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
