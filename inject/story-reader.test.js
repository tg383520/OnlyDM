'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { JSDOM } = require('jsdom');
const reader = require('./story-reader');

function item(id, unseen, src) {
  return '<div role="button" aria-label="' + id + '님의 스토리, ' + (unseen ? '확인하지 않음' : '') + '"><canvas></canvas>' +
    '<img src="' + (src === undefined ? 'https://scontent.cdninstagram.com/' + id + '.jpg' : src) + '"><span>' + id + '</span></div>';
}
const doc = (body) => new JSDOM('<!doctype html><body>' + body + '</body>').window.document;

test('항목에서 아이디·사진·안 봄을 읽는다', () => {
  const r = reader.read(doc(item('a.b_1', true) + item('c', false)));
  assert.deepStrictEqual(r.map((x) => [x.id, x.unseen]), [['a.b_1', true], ['c', false]]);
  assert.strictEqual(r[0].photo, 'https://scontent.cdninstagram.com/a.b_1.jpg');
});

test('캔버스 없는 버튼·라벨이 다른 버튼·사진 없는 항목·중복은 버린다', () => {
  const body = '<div role="button" aria-label="x님의 스토리"><img src="https://a/x"></div>' +
    '<div role="button" aria-label="알림"><canvas></canvas><img src="https://a/y"></div>' +
    item('nophoto', true, '') + item('dup', true) + item('dup', false);
  assert.deepStrictEqual(reader.read(doc(body)).map((x) => x.id), ['dup']);
});

test('아이디 형식이 틀리면 버리고 최대 30개', () => {
  assert.deepStrictEqual(reader.read(doc(item('bad id', true))), []);
  let many = '';
  for (let i = 0; i < 40; i++) many += item('u' + i, false);
  assert.strictEqual(reader.read(doc(many)).length, 30);
});

test('선택자를 넘기면 그것을 따르고 틀린 선택자는 빈 배열', () => {
  const d = doc('<ul><li data-s="1" aria-label="z님의 스토리"><img src="https://a/z"></li></ul>');
  assert.strictEqual(reader.read(d, 'li[data-s]')[0].id, 'z');
  assert.deepStrictEqual(reader.read(d, '!!bad'), []);
});

test('install: 줄이 없으면 null, 있으면 JSON, 원격 storyItem을 따른다', () => {
  const dom = new JSDOM('<!doctype html><body></body>');
  const w = dom.window;
  reader.install(w);
  assert.strictEqual(w.__onlydmReadStories(), null);
  w.document.body.innerHTML = '<p data-r aria-label="q님의 스토리"><img src="https://b/q"></p>';
  assert.strictEqual(w.__onlydmReadStories(), null);
  w.__onlydmRemoteRules = JSON.stringify({ storyItem: 'p[data-r]' });
  assert.strictEqual(JSON.parse(w.__onlydmReadStories())[0].id, 'q');
});

test('install: 홈이 다 불러와졌는데 항목이 없으면 "[]", 불러오는 중이면 null', () => {
  const dom = new JSDOM('<!doctype html><body><main></main></body>');
  const w = dom.window;
  reader.install(w);
  Object.defineProperty(w.document, 'readyState', { configurable: true, get: () => 'loading' });
  assert.strictEqual(w.__onlydmReadStories(), null);
  Object.defineProperty(w.document, 'readyState', { configurable: true, get: () => 'complete' });
  const realNow = Date.now;
  let t = 1000;
  Date.now = () => t;
  try {
    assert.strictEqual(w.__onlydmReadStories(), null); // t=0
    t = 1000 + 4999;
    assert.strictEqual(w.__onlydmReadStories(), null);
    // 중간에 항목이 나타나면 목록을 주고 타이머를 처음부터
    w.document.querySelector('main').innerHTML = '<div role="button" aria-label="kim님의 스토리, "><canvas></canvas><img src="https://a/k"></div>';
    assert.strictEqual(JSON.parse(w.__onlydmReadStories())[0].id, 'kim');
    w.document.querySelector('main').innerHTML = '';
    t = 1000 + 6000;
    assert.strictEqual(w.__onlydmReadStories(), null); // 다시 0부터
    t = 1000 + 6000 + 5000;
    assert.strictEqual(w.__onlydmReadStories(), '[]');
    w.document.querySelector('main').remove();
    assert.strictEqual(w.__onlydmReadStories(), null);
  } finally { Date.now = realNow; }
});

test('문구를 옵션으로 바꿀 수 있다(다른 언어)', () => {
  const d = doc('<div role="button" aria-label="kim\'s story, unseen"><canvas></canvas><img src="https://a/k"></div>');
  assert.deepStrictEqual(reader.read(d), []);
  const r = reader.read(d, undefined, { label: "'s story", unseen: 'unseen' });
  assert.deepStrictEqual(r.map((x) => [x.id, x.unseen]), [['kim', true]]);
});

function withPixel(d, px) {
  d.querySelectorAll('canvas').forEach((c) => {
    c.getContext = () => ({ getImageData: () => { if (px === 'throw') throw new Error('tainted'); return { data: px }; } });
  });
  return d;
}

test('close: 테두리 canvas 점이 초록이면 true, 아니면 false', () => {
  const body = item('a', true);
  assert.strictEqual(reader.read(withPixel(doc(body), [28, 209, 79, 255]))[0].close, true);
  assert.strictEqual(reader.read(withPixel(doc(body), [54, 54, 54, 255]))[0].close, false);
  assert.strictEqual(reader.read(withPixel(doc(body), [255, 0, 105, 255]))[0].close, false);
  assert.strictEqual(reader.read(withPixel(doc(body), [0, 0, 0, 0]))[0].close, false);
});

test('close: 읽기 실패·컨텍스트 없음이면 false', () => {
  assert.strictEqual(reader.read(withPixel(doc(item('a', true)), 'throw'))[0].close, false);
  assert.strictEqual(reader.read(doc(item('a', true)))[0].close, false);
});

test('install: 원격 storyLabel·storyUnseen을 따르고 틀린 값은 내장값', () => {
  const dom = new JSDOM('<!doctype html><body><div role="button" aria-label="kim\'s story, new"><canvas></canvas><img src="https://a/k"></div></body>');
  const w = dom.window;
  reader.install(w);
  w.__onlydmRemoteRules = JSON.stringify({ storyLabel: "'s story", storyUnseen: 'new' });
  const r = JSON.parse(w.__onlydmReadStories());
  assert.deepStrictEqual([r[0].id, r[0].unseen], ['kim', true]);
  w.__onlydmRemoteRules = JSON.stringify({ storyLabel: 'a"b', storyUnseen: '' });
  assert.strictEqual(w.__onlydmReadStories(), null);
});
