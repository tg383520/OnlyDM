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

test('T37 R9: 입력창 옆 돌아가기 버튼은 접고 입력창이 가로를 채운다', () => {
  const win = setup('/direct/inbox/');
  const css = win.document.getElementById('onlydm-hide').textContent;
  assert.ok(/\[role=button\]:has\(svg\[aria-label="돌아가기"\]\):has\(~ input\)[^{]*\{display:none !important\}/.test(css));
  assert.ok(/\[role=button\]:has\(svg\[aria-label="Back"\]\):has\(~ input\)\{display:none !important\}/.test(css));
  assert.ok(/svg\[aria-label="Back"\]"?\]?\) ~ input\{flex:1 1 auto !important/.test(css));
});

test('T37 R8: 받은편지함 검색 줄의 돌아가기 버튼을 눌러 닫고 true', () => {
  const win = setup('/direct/inbox/',
    '<div><div id="b" role="button" aria-label="돌아가기"><svg aria-label="돌아가기"></svg></div><input type="text" placeholder="검색"></div>');
  let clicks = 0;
  win.document.getElementById('b').addEventListener('click', () => { clicks++; });
  assert.strictEqual(win.__onlydm.closeOverlay(), true);
  assert.strictEqual(clicks, 1);
});

test('T37 R8: 입력창이 없거나 다른 화면이면 false', () => {
  let win = setup('/direct/inbox/', '<div><div role="button"><svg aria-label="돌아가기"></svg></div></div>');
  assert.strictEqual(win.__onlydm.closeOverlay(), false);
  win = setup('/direct/t/1/', '<div><div role="button"><svg aria-label="돌아가기"></svg></div><input></div>');
  assert.strictEqual(win.__onlydm.closeOverlay(), false);
});

test('T64: 표시된 잠금 상자는 영상 조상이 아니어도 잠근다(영상이 있을 때)', () => {
  const win = setup('/direct/t/1/', '<div id="mk" data-onlydm-locked=""></div><div><video id="v1"></video></div>');
  fixture(win);
  win.__onlydm.scanHide();
  const mk = win.document.getElementById('mk');
  assert.strictEqual(mk.getAttribute('data-onlydm-locked'), '1');
  assert.strictEqual(mk.style.overflowY, 'hidden');
  assert.strictEqual(mk.style.touchAction, 'none');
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

test('T145 R3/R4: 받은 릴스 댓글 쓰기 바와 음악 링크만 숨기고, 영상 폭 유지·댓글 목록·닫기·좋아요·DM 답장은 유지', () => {
  const html =
    '<div id="box" data-snap="y mandatory">' +
      '<div id="video-wrap"><video id="reel-video"></video></div>' +
      '<a id="audio-pill" role="link" href="/reels/audio/12/">오디오</a>' +
      '<a id="audio-icon" role="link" href="/reels/audio/12/"><svg></svg></a>' +
      '<button id="like" aria-label="좋아요">좋아요</button>' +
      '<button id="play">재생</button>' +
      '<textarea id="reply" placeholder="친구님에게 답글 남기기..."></textarea>' +
    '</div>' +
    '<button id="close" aria-label="닫기">닫기</button>' +
    '<div id="chat-input" role="textbox" aria-label="메시지"></div>' +
    '<div role="presentation" id="sheet" data-h="800">' +
      '<div id="sheet-body" data-h="588">' +
        '<div id="comment-list" data-h="500"><div id="comment-item" data-h="40">댓글 내용</div></div>' +
        '<div id="comment-bar" data-h="80">' +
          '<div id="profile-row" data-h="50">프로필</div>' +
          '<form id="comment-form" data-h="40"><div><textarea id="comment-input" aria-label="댓글 달기..." placeholder="댓글 달기..."></textarea></div></form>' +
        '</div>' +
      '</div>' +
    '</div>';
  const win = setup('/direct/t/1/', html);
  fixture(win);
  win.Element.prototype.getBoundingClientRect = function () {
    return { top: Number(this.getAttribute('data-top') || 0), height: Number(this.getAttribute('data-h') || 0) };
  };
  const css = win.document.getElementById('onlydm-hide').textContent;
  assert.match(css, /div\[data-onlydm-locked\] a\[role=link\]\[href\^="\/reels\/audio\/"\].*visibility:hidden.*pointer-events:none/);
  assert.match(css, /div\[data-onlydm-locked\] div:has\(video\)\{min-width:100% !important\}/);

  win.__onlydm.scanHide();

  const doc = win.document;
  assert.strictEqual(doc.getElementById('box').getAttribute('data-onlydm-locked'), '1');
  assert.strictEqual(doc.getElementById('comment-bar').getAttribute('data-onlydm-hidden'), 'reel-comment');
  for (const id of ['sheet', 'sheet-body', 'comment-list', 'comment-item']) {
    assert.strictEqual(doc.getElementById(id).closest('[data-onlydm-hidden]'), null, id + ' must not be hidden');
  }

  assert.ok(Array.from(doc.querySelectorAll('div[data-onlydm-locked] div:has(video)')).includes(doc.getElementById('video-wrap')));

  const hideSels = css.split('\n')
    .filter((l) => /visibility:hidden|display:none/.test(l))
    .map((l) => l.replace(/\{.*$/, ''))
    .filter(Boolean);
  for (const id of ['audio-pill', 'audio-icon']) {
    assert.ok(hideSels.some((s) => doc.getElementById(id).matches(s)), id + ' should match hiding selector');
  }
  for (const id of ['close', 'like', 'play', 'reel-video', 'reply', 'chat-input']) {
    const el = doc.getElementById(id);
    assert.strictEqual(el.closest('[data-onlydm-hidden]'), null, id + ' must not be inside data-onlydm-hidden');
    for (const s of hideSels) {
      let matched = false;
      try { matched = el.matches(s); } catch (e) { matched = false; }
      assert.strictEqual(matched, false, id + ' must not match ' + s);
    }
  }

  doc.getElementById('box').remove();
  win.__onlydm.scanHide();
  assert.strictEqual(doc.getElementById('comment-bar').hasAttribute('data-onlydm-hidden'), false);
  assert.strictEqual(doc.getElementById('comment-form').hasAttribute('data-onlydm-hidden'), false);
});

test('T145 R3: 영어 라벨(Add a comment…) 지원 및 열린 릴스가 없으면 댓글 창을 숨기지 않는다', () => {
  const html =
    '<div role="presentation" id="sheet" data-h="800">' +
      '<div id="sheet-body" data-h="588">' +
        '<div id="comment-list" data-h="500"><div>Comment</div></div>' +
        '<div id="comment-bar" data-h="80">' +
          '<form id="comment-form" data-h="40"><textarea aria-label="Add a comment…" placeholder="Add a comment…"></textarea></form>' +
        '</div>' +
      '</div>' +
    '</div>';
  const win = setup('/direct/t/1/', html);
  fixture(win);
  win.Element.prototype.getBoundingClientRect = function () {
    return { top: Number(this.getAttribute('data-top') || 0), height: Number(this.getAttribute('data-h') || 0) };
  };
  const doc = win.document;

  win.__onlydm.scanHide();
  assert.strictEqual(doc.getElementById('comment-bar').hasAttribute('data-onlydm-hidden'), false);
  assert.strictEqual(doc.getElementById('comment-form').hasAttribute('data-onlydm-hidden'), false);

  const box = doc.createElement('div');
  box.id = 'box';
  box.setAttribute('data-snap', 'y mandatory');
  box.innerHTML = '<video></video>';
  doc.body.prepend(box);
  win.__onlydm.scanHide();
  assert.strictEqual(doc.getElementById('comment-bar').getAttribute('data-onlydm-hidden'), 'reel-comment');
  assert.strictEqual(doc.getElementById('comment-list').closest('[data-onlydm-hidden]'), null);
});

test('T12: 뷰어 열기/닫기, iframe 속성, 스크롤 잠금, closeOverlay', () => {
  const win = setup('/direct/t/1/');
  win.document.documentElement.style.overflow = 'auto';
  const before = win.location.href;
  win.__onlydm.openViewer('/p/ABC/embed/captioned/');
  const v = win.document.getElementById('onlydm-viewer');
  assert.ok(v);
  const fr = v.querySelector('iframe');
  assert.strictEqual(fr.getAttribute('src'), '/p/ABC/embed/captioned/');
  assert.strictEqual(fr.getAttribute('sandbox'), 'allow-scripts allow-same-origin');
  assert.strictEqual(fr.getAttribute('allow'), 'autoplay; encrypted-media; picture-in-picture');
  assert.ok(v.querySelector('button[aria-label="닫기"]'));
  assert.strictEqual(win.document.documentElement.style.overflow, 'hidden');
  assert.strictEqual(win.__onlydm.closeOverlay(), true);
  assert.strictEqual(win.document.getElementById('onlydm-viewer'), null);
  assert.strictEqual(win.document.documentElement.style.overflow, 'auto');
  assert.strictEqual(win.location.href, before);
  assert.strictEqual(win.__onlydm.closeOverlay(), false);
});

test('T12: 닫기 버튼으로 닫힘', () => {
  const win = setup('/direct/t/1/');
  win.__onlydm.openViewer('/p/ABC/embed/captioned/');
  win.document.querySelector('#onlydm-viewer button').click();
  assert.strictEqual(win.document.getElementById('onlydm-viewer'), null);
});

test('T12: 하단 탭 줄 공통 조상 숨김', () => {
  const win = setup('/direct/inbox/',
    '<main><div id="bar"><div><a href="/">h</a></div><a href="/explore/">e</a><a href="/reels/">r</a><a href="/direct/inbox/">d</a></div></main>');
  win.__onlydm.scanHide();
  assert.strictEqual(win.document.getElementById('bar').getAttribute('data-onlydm-hidden'), 'tabbar');
});

test('T12: / 가 조상 밖이면 더 위 조상을 고름', () => {
  const win = setup('/direct/inbox/',
    '<div id="outer"><a href="/">h</a><div id="inner"><a href="/explore/">e</a><a href="/reels/">r</a><a href="/direct/inbox/">d</a></div></div>');
  win.__onlydm.scanHide();
  assert.strictEqual(win.document.getElementById('outer').getAttribute('data-onlydm-hidden'), 'tabbar');
  assert.strictEqual(win.document.getElementById('inner').hasAttribute('data-onlydm-hidden'), false);
});

test('T12: / 링크가 없으면 부분 숨김하지 않음', () => {
  const win = setup('/direct/inbox/',
    '<div id="bar"><a href="/explore/">e</a><a href="/reels/">r</a><a href="/direct/inbox/">d</a></div>');
  win.__onlydm.scanHide();
  assert.strictEqual(win.document.getElementById('bar').hasAttribute('data-onlydm-hidden'), false);
});

test('T12: 공통 조상이 main이면 숨기지 않음', () => {
  const win = setup('/direct/inbox/',
    '<main><a href="/explore/">e</a><a href="/reels/">r</a><a href="/direct/inbox/">d</a></main>');
  win.__onlydm.scanHide();
  assert.strictEqual(win.document.querySelector('main').hasAttribute('data-onlydm-hidden'), false);
});

test('T12: iframe 안에서는 install 생략', () => {
  const dom = new JSDOM('<!doctype html><body><iframe></iframe></body>', { url: B + '/direct/inbox/' });
  const w = dom.window.document.querySelector('iframe').contentWindow;
  hide.install(w);
  assert.strictEqual(w.__onlydm && w.__onlydm._hide, undefined);
});

test('T39: 받은편지함 규칙은 계정 전환 시트·라디오·계정 추가 버튼을 숨기지 않는다', () => {
  const win = setup('/direct/inbox/',
    '<div role="presentation" style="position:fixed"><h1>계정 전환</h1>' +
    '<span role="link"><img><span>name</span><input type="radio"></span>' +
    '<div role="button">계정 추가하기</div></div>');
  const css = win.document.getElementById('onlydm-hide').textContent;
  const sels = css.split('\n').map((l) => l.replace(/\{.*$/, '')).filter((s) => s && s.indexOf('}') < 0);
  for (const s of sels) {
    let n = 0;
    try { n = win.document.querySelectorAll(s).length; } catch (e) { n = 0; }
    assert.strictEqual(n, 0, s);
  }
  assert.ok(!/presentation|radio|h1/i.test(css));
});

test('T106 closeOverlay: 알림 권한 하위 화면이면 설정 화면으로만 돌아가고, 설정 화면이면 닫는다', () => {
  const { JSDOM } = require('jsdom');
  const win = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://www.instagram.com/direct/inbox/' }).window;
  win.__onlydm = {};
  require('./hide').install(win);
  const d = win.document.createElement('div');
  d.id = 'onlydm-settings-dialog';
  d.setAttribute('data-onlydm-sub', 'perm');
  const back = win.document.createElement('button');
  back.setAttribute('data-onlydm-sub-back', '1');
  let clicks = 0;
  back.addEventListener('click', () => { clicks++; d.removeAttribute('data-onlydm-sub'); });
  d.appendChild(back);
  win.document.body.appendChild(d);
  assert.strictEqual(win.__onlydm.closeOverlay(), true);
  assert.strictEqual(clicks, 1);
  assert.ok(win.document.getElementById('onlydm-settings-dialog'));
  assert.strictEqual(win.__onlydm.closeOverlay(), true);
  assert.ok(!win.document.getElementById('onlydm-settings-dialog'));
});

test('T118 closeOverlay: 첫 설정 마법사가 있으면 마법사 뒤로 규칙이 먼저 쓰인다', () => {
  const { JSDOM } = require('jsdom');
  const win = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://www.instagram.com/direct/inbox/' }).window;
  win.__onlydm = {};
  require('./hide').install(win);
  let calls = 0;
  win.__onlydm.wizardBack = () => { calls++; return true; };
  assert.strictEqual(win.__onlydm.closeOverlay(), true);
  assert.strictEqual(calls, 1);
});
