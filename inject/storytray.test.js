'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { JSDOM } = require('jsdom');
const st = require('./storytray');

const MEMO = '<div id="list"><div id="block"><div><div><div role="presentation" data-interactable="1"><div id="u"><ul id="memo"><li><img src="x"><span>a</span></li></ul></div></div><button><svg></svg></button></div></div></div><div id="msg"><span>메시지</span><span>요청</span></div><div id="threads">t</div></div>';
const NESTED = MEMO;
const PHOTO = 'https://scontent-ssn1-1.cdninstagram.com/v/a.jpg';

function setup(tray, page, html) {
  const dom = new JSDOM('<!doctype html><body><div id="wrap">' + (html === undefined ? MEMO : html) + '</div></body>', { url: 'https://www.instagram.com/direct/inbox/' });
  const win = dom.window;
  win.document.documentElement.setAttribute('data-onlydm-page', page || 'inbox');
  win.__onlydm = { getTraySetting: () => tray, storySelector: '#memo' };
  st.install(win);
  return win;
}
const row = (win) => win.document.getElementById('onlydm-story-row');

test('story 모드: 메모 줄 앞에 동그라미+아이디를 그리고 안 본 것은 테두리 색이 다르다', () => {
  const win = setup('story');
  win.__onlydm.setStoryTray(JSON.stringify([
    { id: 'abc', photo: PHOTO, unseen: true },
    { id: 'def.g', photo: 'https://x.fbcdn.net/p.jpg', unseen: false },
  ]));
  const r = row(win);
  assert.ok(r);
  assert.strictEqual(r.nextSibling, win.document.getElementById('block'));
  const cells = r.querySelectorAll('[data-onlydm-story-id]');
  assert.deepStrictEqual([...cells].map((c) => c.textContent), ['abc', 'def.g']);
  const [a, b] = [...cells].map((c) => c.querySelector('[data-unseen]'));
  assert.notStrictEqual(a.getAttribute('style'), b.getAttribute('style'));
  assert.strictEqual(cells[0].querySelector('img').getAttribute('src'), PHOTO);
});

test('R6: 사진 74px, 종류별 테두리(안 봄 그라데이션·본 것 #363636·친한 친구 #1cd14f)', () => {
  const win = setup('story');
  win.__onlydm.setStoryTray(JSON.stringify([
    { id: 'u', photo: PHOTO, unseen: true, close: false },
    { id: 's', photo: PHOTO, unseen: false, close: false },
    { id: 'c', photo: PHOTO, unseen: true, close: true },
  ]));
  const rings = [...row(win).querySelectorAll('[data-ring]')];
  assert.deepStrictEqual(rings.map((r) => r.getAttribute('data-ring')), ['unseen', 'seen', 'close']);
  const css = rings.map((r) => r.getAttribute('style'));
  assert.ok(/linear-gradient\(to (top right|right top)/.test(css[0]) && css[0].includes('rgb(255, 214, 0) 12.18%'));
  assert.ok(css[1].includes('rgb(54, 54, 54)'));
  assert.ok(css[2].includes('rgb(28, 209, 79)'));
  assert.strictEqual(new Set(css).size, 3);
  const img = rings[0].querySelector('img');
  assert.ok(rings[0].firstChild.getAttribute('style').includes('var(--ig-primary-background, 0, 0, 0)'));
  assert.strictEqual(img.style.width, '74px');
  assert.strictEqual(img.style.height, '74px');
});

test('close 검사: 없으면 false, 불리언이 아니면 버린다', () => {
  const r = st.validate([
    { id: 'a', photo: PHOTO, unseen: true },
    { id: 'b', photo: PHOTO, unseen: true, close: true },
    { id: 'c', photo: PHOTO, unseen: true, close: 'yes' },
  ]);
  assert.deepStrictEqual(r.map((x) => [x.id, x.close]), [['a', false], ['b', true]]);
});

test('다시 불러도 줄은 하나만', () => {
  const win = setup('story');
  const j = JSON.stringify([{ id: 'abc', photo: PHOTO, unseen: true }]);
  win.__onlydm.setStoryTray(j);
  win.__onlydm.setStoryTray(j);
  assert.strictEqual(win.document.querySelectorAll('#onlydm-story-row').length, 1);
});

test('목록이 없거나 비면 줄을 그리지 않는다', () => {
  const win = setup('story');
  win.__onlydm.setStoryTray('[]');
  assert.strictEqual(row(win), null);
  win.__onlydm.setStoryTray('not json');
  assert.strictEqual(row(win), null);
  win.__onlydm.setStoryTray(null);
  assert.strictEqual(row(win), null);
});

test('story 모드가 아니거나 받은편지함이 아니면 그리지 않는다', () => {
  const j = JSON.stringify([{ id: 'abc', photo: PHOTO, unseen: true }]);
  for (const t of ['off', 'instant']) {
    const win = setup(t);
    win.__onlydm.setStoryTray(j);
    assert.strictEqual(row(win), null);
  }
  const win = setup('story', 'thread');
  win.__onlydm.setStoryTray(j);
  assert.strictEqual(row(win), null);
});

test('XSS: 이름은 글자로만, 나쁜 주소·아이디는 버린다', () => {
  const win = setup('story');
  win.__onlydm.setStoryTray(JSON.stringify([
    { id: '<img src=x onerror=alert(1)>', photo: PHOTO, unseen: true },
    { id: 'evil1', photo: 'javascript:alert(1)', unseen: true },
    { id: 'evil2', photo: 'http://a.cdninstagram.com/p.jpg', unseen: true },
    { id: 'evil3', photo: 'https://cdninstagram.com.evil.com/p.jpg', unseen: true },
    { id: 'evil4', photo: 'https://evil.com/a.cdninstagram.com/p.jpg', unseen: true },
    { id: 'evil5', photo: 'data:image/png;base64,AAAA', unseen: true },
    { id: 'evil6', photo: PHOTO, unseen: 'yes' },
    { id: 'good', photo: PHOTO + '?a=1&b=2', unseen: false },
  ]));
  const r = row(win);
  assert.ok(r);
  assert.deepStrictEqual([...r.querySelectorAll('[data-onlydm-story-id]')].map((c) => c.textContent), ['good']);
  assert.strictEqual(r.querySelectorAll('img').length, 1);
  assert.ok(!r.innerHTML.includes('onerror'));
});

test('검사: 중복 아이디 앞의 것만, 최대 30개', () => {
  const many = Array.from({ length: 40 }, (_, i) => ({ id: 'u' + i, photo: PHOTO, unseen: false }));
  assert.strictEqual(st.validate(many).length, 30);
  const dup = st.validate([{ id: 'a', photo: PHOTO, unseen: true }, { id: 'a', photo: PHOTO, unseen: false }]);
  assert.strictEqual(dup.length, 1);
  assert.strictEqual(dup[0].unseen, true);
});


test('실제 구조: 줄은 메모 블록 밖(앞 형제)에 들어가고 블록은 story 모드에서만 숨는다', () => {
  const j = JSON.stringify([{ id: 'abc', photo: PHOTO, unseen: true }]);
  const win = setup('story', 'inbox', NESTED);
  const d = win.document;
  assert.strictEqual(st.findMemoBlock(d.getElementById('memo')), d.getElementById('block'));
  win.__onlydm.setStoryTray(j);
  const r = row(win);
  assert.ok(r);
  assert.ok(!d.getElementById('block').contains(r));
  assert.strictEqual(r.nextSibling, d.getElementById('block'));
  assert.ok(d.getElementById('block').hasAttribute('data-onlydm-memo-block'));
  assert.ok(d.getElementById('onlydm-story-row-style').textContent.includes('data-onlydm-tray=story'));
  assert.strictEqual(r.style.height, 'auto');
  // 모드가 바뀌면 표시를 걷는다
  win.__onlydm.getTraySetting = () => 'instant';
  win.__onlydm.renderStoryTray();
  assert.strictEqual(row(win), null);
  assert.ok(!d.getElementById('block').hasAttribute('data-onlydm-memo-block'));
});

test('instant: 메모 블록에 표시를 달지 않고 그대로 보인다', () => {
  const j = JSON.stringify([{ id: 'abc', photo: PHOTO, unseen: true }]);
  const win = setup('instant', 'inbox', NESTED);
  win.document.documentElement.setAttribute('data-onlydm-tray', 'instant');
  win.__onlydm.setStoryTray(j);
  assert.strictEqual(win.document.querySelector('[data-onlydm-memo-block]'), null);
  assert.strictEqual(row(win), null);
  assert.notStrictEqual(win.getComputedStyle(win.document.getElementById('block')).display, 'none');
});

test('off: 메모 블록 전체가 display:none, 스토리 줄은 없다', () => {
  const win = setup('off', 'inbox', NESTED);
  const d = win.document;
  d.documentElement.setAttribute('data-onlydm-tray', 'off');
  win.__onlydm.setStoryTray('[]');
  assert.ok(d.getElementById('block').hasAttribute('data-onlydm-memo-block'));
  assert.strictEqual(row(win), null);
  assert.strictEqual(win.getComputedStyle(d.getElementById('block')).display, 'none');
  assert.notStrictEqual(win.getComputedStyle(d.getElementById('msg')).display, 'none');
});
