'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { JSDOM } = require('jsdom');
const rr = require('./remote-rules');
const sharecard = require('./sharecard');
const hide = require('./hide');

const doc = new JSDOM('<!doctype html><body></body>').window.document;
const v = (x) => rr.validate(x, doc);

test('허용 키만 통과하고 모르는 키는 버린다', () => {
  const out = v({ shareArticle: '[role=row]', textPostKo: '글', evil: 'x', __proto__: { a: 1 } });
  assert.deepStrictEqual(out, { shareArticle: '[role=row]', textPostKo: '글' });
});

test('JS와 Kotlin의 허용 키 목록이 일치하고 스토리 라벨도 통과한다', () => {
  const fs = require('node:fs');
  const kt = fs.readFileSync(require('node:path').join(__dirname, '..', 'android/app/src/main/java/app/onlydm/RemoteRules.kt'), 'utf8');
  const strings = [...kt.match(/private val STRING_KEYS = setOf\(([\s\S]*?)\n    \)/)[1].matchAll(/"([^"]+)"/g)].map(x => x[1]).sort();
  const lists = [...kt.match(/private val LIST_KEYS = setOf\(([^)]*)\)/)[1].matchAll(/"([^"]+)"/g)].map(x => x[1]).sort();
  assert.deepStrictEqual(Object.keys(rr.KEYS).filter(k => !rr.KEYS[k].list).sort(), strings);
  assert.deepStrictEqual(Object.keys(rr.KEYS).filter(k => rr.KEYS[k].list).sort(), lists);
  assert.deepStrictEqual(v({ storyViewLabel: '보기', storyCloseLabel: '닫기' }), { storyViewLabel: '보기', storyCloseLabel: '닫기' });
});

test('구조가 틀리면 빈 객체(내장 규칙)', () => {
  assert.deepStrictEqual(v(null), {});
  assert.deepStrictEqual(v([1]), {});
  assert.deepStrictEqual(v('not json'), {});
  assert.deepStrictEqual(v('"str"'), {});
});

test('문자열 JSON도 받는다', () => {
  assert.deepStrictEqual(v('{"sharePost":"a[href^=\\"/p/\\"]"}'), { sharePost: 'a[href^="/p/"]' });
});

test('값 검사: 타입·길이·선택자 문법·CSS 주입 문자', () => {
  assert.deepStrictEqual(v({ shareReel: 5 }), {});
  assert.deepStrictEqual(v({ shareReel: '' }), {});
  assert.deepStrictEqual(v({ shareReel: 'a'.repeat(201) }), {});
  assert.deepStrictEqual(v({ shareReel: 'div[[[' }), {});
  assert.deepStrictEqual(v({ shareReel: 'a}body{display:none' }), {});
  assert.deepStrictEqual(v({ closeLabels: [] }), {});
  assert.deepStrictEqual(v({ closeLabels: ['ok', 3] }), {});
  assert.deepStrictEqual(v({ closeLabels: ['a"]{x'] }), {});
  assert.deepStrictEqual(v({ closeLabels: Array(9).fill('a') }), {});
  assert.deepStrictEqual(v({ closeLabels: ['닫기', 'X'], backLabels: ['Back'] }), { closeLabels: ['닫기', 'X'], backLabels: ['Back'] });
});

test('덮어쓰기는 유효한 키만, 나머지는 내장 규칙', () => {
  const R = sharecard.withRemote(v({ shareArticle: '.card', textPostEn: 'bad"', textReelEn: 'A reel' }));
  assert.strictEqual(R.article, '.card');
  assert.strictEqual(R.reel, sharecard.RULES.reel);
  assert.strictEqual(R.text.post.en, sharecard.RULES.text.post.en);
  assert.strictEqual(R.text.reel.en, 'A reel');
  assert.deepStrictEqual(sharecard.withRemote({}), JSON.parse(JSON.stringify(sharecard.RULES)));
});

function page(remote, safe) {
  const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>',
    { url: 'https://www.instagram.com/direct/inbox/', runScripts: 'outside-only' });
  const w = dom.window;
  if (safe) w.document.documentElement.setAttribute('data-onlydm-safe', '1');
  w.__onlydmRemoteRules = remote;
  rr.install(w);
  sharecard.install(w);
  hide.install(w);
  return w;
}

test('설치하면 원격 규칙이 CSS에 반영되고 코드로 실행되지 않는다', () => {
  const w = page({ shareArticle: '.card', textPostEn: 'Post!' });
  const css = w.document.getElementById('onlydm-share-style').textContent;
  assert.ok(css.includes('.card') && css.includes('Post!'));
  const bad = page('{"shareArticle":"x","__proto__":{"x":1}}');
  assert.deepStrictEqual(Object.keys(bad.__onlydm.remoteRules), ['shareArticle']);
});

test('안전 모드에서는 원격 규칙이 있어도 스타일을 붙이지 않는다', () => {
  const w = page({ shareArticle: '.card' }, true);
  assert.strictEqual(w.document.getElementById('onlydm-share-style'), null);
  assert.strictEqual(w.document.getElementById('onlydm-hide'), null);
});

test('빈 규칙 {}은 통과하고 내장 규칙을 그대로 쓴다', () => {
  const fs = require('node:fs');
  const file = fs.readFileSync(require('node:path').join(__dirname, '..', 'rules', 'remote-rules.json'), 'utf8');
  assert.deepStrictEqual(v(file), {});
  assert.deepStrictEqual(sharecard.withRemote(v(file)), JSON.parse(JSON.stringify(sharecard.RULES)));
});

test('sel 값에 , \\ /* */ 가 있으면 그 키를 버린다', () => {
  for (const bad of ['a, b', 'a[x="\\"]', 'a/*x', 'a*/b', 'a /* c */ b']) {
    assert.deepStrictEqual(v({ shareReel: bad, textPostKo: '글' }), { textPostKo: '글' }, bad);
  }
});

test('내장 RULES 선택자는 새 검증을 통과한다(쉼표 목록은 항목별로 검사)', () => {
  const R = sharecard.RULES;
  const sels = [R.article, R.post, R.story];
  // 내장 reel은 쉼표로 이은 두 선택자라 항목별로 나눠 검사한다(원격 값은 단일 선택자만 허용).
  R.reel.split(/,\s*(?=svg)/).forEach((s) => sels.push(s));
  assert.ok(sels.length > 4);
  for (const s of sels) assert.deepStrictEqual(v({ shareArticle: s }), { shareArticle: s }, s);
});
