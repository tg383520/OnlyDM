'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { decide, externalTarget, RESERVED_PATHS } = require('./url-policy');

const B = 'https://www.instagram.com';
const DM = B + '/direct/inbox/';

test('DM 허용', () => {
  assert.strictEqual(decide(B + '/direct/inbox/'), 'allow');
  assert.strictEqual(decide(B + '/direct/t/123/'), 'allow');
  assert.strictEqual(decide('https://m.instagram.com/direct/inbox/'), 'allow');
});
test('로그인·인증 허용', () => {
  assert.strictEqual(decide(B + '/accounts/login/'), 'allow');
  assert.strictEqual(decide(B + '/challenge/abc/'), 'allow');
  assert.strictEqual(decide(B + '/two_factor/'), 'allow');
  assert.strictEqual(decide('https://accountscenter.instagram.com/'), 'allow');
});
test('프로필', () => {
  assert.strictEqual(decide(B + '/someone/'), 'allow');
  assert.strictEqual(decide(B + '/someone'), 'allow');
  assert.strictEqual(decide(B + '/someone/?hl=ko#x'), 'allow');
  assert.strictEqual(decide(B + '/someone/reels/'), 'block');
  assert.strictEqual(decide(B + '/someone/tagged/'), 'block');
  assert.strictEqual(decide(B + '/someone/saved/'), 'block');
});
test('예약어는 프로필 아님', () => {
  for (const w of ['explore', 'reels', 'stories', 'web', 'api', 'privacy', 'igtv', 'topics']) {
    assert.strictEqual(decide(B + '/' + w + '/'), 'block', w);
  }
  assert.ok(RESERVED_PATHS.includes('direct'));
});
test('DM에서 연 단일 항목', () => {
  for (const p of ['/reel/abc/', '/reels/abc/', '/p/abc/', '/tv/abc/']) {
    assert.strictEqual(decide(B + p, DM), 'allow', p);
    assert.strictEqual(decide(B + p), 'block', p);
    assert.strictEqual(decide(B + p, B + '/someone/'), 'block', p);
  }
});
// R1-B1 처리: 리뷰 지적은 spec 문구 문제였고 spec R1을 수정함. DM에서 연 /reels/<id>/는 allow가 맞다.
test('R1-B1(spec 수정): DM에서 연 /reels/<id>/ 는 allow', () => {
  assert.strictEqual(decide(B + '/reels/ABC/', B + '/direct/t/123/'), 'allow');
});
test('R1-B1(spec 수정): 릴스에서 다른 /reels/<id>/ 는 block', () => {
  assert.strictEqual(decide(B + '/reels/DEF/', B + '/reels/ABC/'), 'block');
});
test('R1-B1(spec 수정): prevUrl 없음 또는 / 에서 /reels/<id>/ 는 block', () => {
  assert.strictEqual(decide(B + '/reels/ABC/'), 'block');
  assert.strictEqual(decide(B + '/reels/ABC/', ''), 'block');
  assert.strictEqual(decide(B + '/reels/ABC/', B + '/'), 'block');
});
test('R1-B1(spec 수정): /reels/ 탭은 block', () => {
  assert.strictEqual(decide(B + '/reels/'), 'block');
  assert.strictEqual(decide(B + '/reels/', DM), 'block');
});
test('릴스 넘기기 차단', () => {
  assert.strictEqual(decide(B + '/reel/b/', B + '/reel/a/'), 'block');
  assert.strictEqual(decide(B + '/reels/b/', B + '/p/a/'), 'block');
});
test('홈·탐색', () => {
  assert.strictEqual(decide(B + '/'), 'block');
  assert.strictEqual(decide('https://instagram.com'), 'block');
  assert.strictEqual(decide(B + '/explore/'), 'block');
  assert.strictEqual(decide(B + '/explore/tags/x/'), 'block');
  assert.strictEqual(decide(B + '/stories/x/1/'), 'block');
});
test('외부', () => {
  assert.strictEqual(decide('https://example.com/'), 'external');
  assert.strictEqual(decide('https://evilinstagram.com/'), 'external');
  assert.strictEqual(decide('intent://x#Intent;end'), 'external');
  assert.strictEqual(decide('mailto:a@b.c'), 'external');
});
test('내부 스킴 허용, 빈 값 차단', () => {
  assert.strictEqual(decide('about:blank'), 'allow');
  assert.strictEqual(decide('data:text/html,x'), 'allow');
  assert.strictEqual(decide('blob:https://www.instagram.com/x'), 'allow');
  assert.strictEqual(decide(''), 'block');
  assert.strictEqual(decide(null), 'block');
  assert.strictEqual(decide('not a url'), 'block');
});
test('l.instagram.com', () => {
  const u = 'https://l.instagram.com/?u=' + encodeURIComponent('https://example.com/a?b=1') + '&e=x';
  assert.strictEqual(decide(u), 'external');
  assert.strictEqual(externalTarget(u), 'https://example.com/a?b=1');
  assert.strictEqual(externalTarget('https://example.com/'), 'https://example.com/');
});
test('T9: DM에서 embed 경로 allow, 임베드에서 나가는 단일 항목은 block', () => {
  assert.strictEqual(decide(B + '/p/A/embed/captioned/', DM), 'allow');
  assert.strictEqual(decide(B + '/reel/A/embed/', DM), 'allow');
  assert.strictEqual(decide(B + '/p/A/embed/captioned/', B + '/'), 'block');
  assert.strictEqual(decide(B + '/p/B/', B + '/p/A/embed/captioned/'), 'block');
  assert.strictEqual(decide(B + '/someone/', B + '/p/A/embed/captioned/'), 'allow');
});
test('T9: /<user>/(p|reel)/<id>/ 는 DM에서만 allow', () => {
  assert.strictEqual(decide(B + '/u/p/A/', DM), 'allow');
  assert.strictEqual(decide(B + '/u/reel/A/', DM), 'allow');
  assert.strictEqual(decide(B + '/u/p/A/'), 'block');
  assert.strictEqual(decide(B + '/u/p/A/', B + '/p/X/embed/captioned/'), 'block');
});

test('T39 R12: 로그인·계정 추가·보안 확인·전환 주소는 allow', () => {
  for (const p of ['/accounts/login/', '/accounts/login/two_factor', '/accounts/onetap/', '/accounts/suspended/',
    '/accounts/emailsignup/', '/challenge/123/abc/', '/two_factor/', '/two_factor/login/', '/api/v1/web/accounts/login/ajax/']) {
    const want = p.indexOf('/api/') === 0 ? 'block' : 'allow';
    assert.strictEqual(decide(B + p), want, p);
  }
  assert.strictEqual(decide('https://accountscenter.instagram.com/password_and_security/'), 'allow');
  assert.strictEqual(decide(B + '/'), 'block');
});

test('T72 toHttps: 인스타 호스트 http:// 는 https:// 로', () => {
  const { toHttps } = require('./url-policy');
  assert.strictEqual(toHttps('http://www.instagram.com/direct/inbox/'), 'https://www.instagram.com/direct/inbox/');
  assert.strictEqual(toHttps('HTTP://Instagram.com/x/?a=1#h'), 'https://instagram.com/x/?a=1#h');
  assert.strictEqual(toHttps('http://m.instagram.com'), 'https://m.instagram.com');
  assert.strictEqual(toHttps('http://u:p@www.instagram.com:80/direct/'), 'https://www.instagram.com/direct/');
  assert.strictEqual(toHttps('http://accountscenter.instagram.com/'), 'https://accountscenter.instagram.com/');
  // 그 밖은 그대로
  assert.strictEqual(toHttps('https://www.instagram.com/direct/'), 'https://www.instagram.com/direct/');
  assert.strictEqual(toHttps('/direct/inbox/'), '/direct/inbox/');
  assert.strictEqual(toHttps('http://example.com/'), 'http://example.com/');
  assert.strictEqual(toHttps('http://www.instagram.com.evil.com/'), 'http://www.instagram.com.evil.com/');
  assert.strictEqual(toHttps('http://l.instagram.com/?u=x'), 'http://l.instagram.com/?u=x');
  assert.strictEqual(toHttps(null), null);
});
test('T103: 스토리 주소는 DM 목록·스토리 보기 중에서만 허용', () => {
  const DM = B + '/direct/inbox/';
  assert.strictEqual(decide(B + '/stories/abc/', DM), 'allow');
  assert.strictEqual(decide(B + '/stories/abc/123/', B + '/stories/xyz/'), 'allow');
  assert.strictEqual(decide(B + '/stories/abc/'), 'block');
  assert.strictEqual(decide(B + '/stories/abc/', B + '/explore/'), 'block');
  assert.strictEqual(decide(B + '/stories/', DM), 'block');
  assert.strictEqual(decide(B + '/stories/highlights/1/', DM), 'block');
  // 스토리 안에서 추천·광고·프로필·피드로 가는 것은 막힌다
  assert.strictEqual(decide(B + '/', B + '/stories/abc/'), 'block');
  assert.strictEqual(decide(B + '/explore/', B + '/stories/abc/'), 'block');
  assert.strictEqual(decide(B + '/reel/a/', B + '/stories/abc/'), 'block');
  assert.strictEqual(decide(B + '/p/a/', B + '/stories/abc/'), 'block');
  assert.strictEqual(decide(B + '/someone/p/a/', B + '/stories/abc/'), 'block');
  assert.strictEqual(decide(B + '/someone/a/b/', B + '/stories/abc/'), 'block');
});
