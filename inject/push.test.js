'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const pushJs = fs.readFileSync(path.join(__dirname, 'push.js'), 'utf8');

function setup(url = 'https://www.instagram.com/direct/inbox/', init = null) {
  const dom = new JSDOM('<!doctype html><body></body>', { url, runScripts: 'outside-only' });
  const win = dom.window;
  const sent = [];
  const listeners = [];
  win.ServiceWorkerRegistration = function () {};
  win.onlydmNative = {
    postMessage(raw) { sent.push(JSON.parse(raw)); },
    addEventListener(type, fn) { if (type === 'message') listeners.push(fn); }
  };
  win.__onlydmPushInit = init;
  win.eval(pushJs);
  const reply = (obj) => {
    const ev = { data: JSON.stringify(obj) };
    for (const fn of listeners) fn(ev);
  };
  return { dom, win, sent, reply };
}

test('T149: https://www.instagram.com 최상위에서만 PushManager 대체 코드가 설치된다', () => {
  const { dom, win } = setup('https://www.instagram.com/direct/inbox/');
  assert.strictEqual(typeof win.PushManager, 'function');
  assert.strictEqual(typeof win.PushSubscription, 'function');
  assert.strictEqual(win.Notification.permission, 'granted');
  assert.ok(win.ServiceWorkerRegistration.prototype.pushManager instanceof win.PushManager);
  dom.window.close();

  const other = setup('https://example.com/');
  assert.strictEqual(other.win.PushManager, undefined);
  other.dom.window.close();
});

test('T149: getSubscription은 초기 구독이 없으면 null, 있으면 PushSubscription을 반환한다', async () => {
  const a = setup('https://www.instagram.com/direct/inbox/', null);
  const pmA = a.win.ServiceWorkerRegistration.prototype.pushManager;
  assert.strictEqual(await pmA.getSubscription(), null);
  a.dom.window.close();

  const b = setup('https://www.instagram.com/direct/inbox/', {
    endpoint: 'https://push.example/1',
    p256dh: 'AQID',
    auth: 'BAUG'
  });
  const pmB = b.win.ServiceWorkerRegistration.prototype.pushManager;
  const sub = await pmB.getSubscription();
  assert.strictEqual(sub.endpoint, 'https://push.example/1');
  assert.deepStrictEqual(Array.from(new Uint8Array(sub.getKey('p256dh'))), [1, 2, 3]);
  assert.deepStrictEqual(Array.from(new Uint8Array(sub.getKey('auth'))), [4, 5, 6]);
  assert.strictEqual(sub.getKey('other'), null);
  b.dom.window.close();
});

test('T149: subscribe는 ArrayBuffer·Uint8Array·base64url applicationServerKey를 앱에 보내고 PushSubscription을 만든다', async () => {
  const { dom, win, sent, reply } = setup();
  const pm = win.ServiceWorkerRegistration.prototype.pushManager;

  const bytes = new Uint8Array([4, 1, 2, 3, 255]);
  const p1 = pm.subscribe({ applicationServerKey: bytes.buffer });
  assert.strictEqual(sent[0].cmd, 'pushSubscribe');
  assert.strictEqual(sent[0].key, 'BAECA_8');
  reply({ type: 'pushSubscribe', reqId: sent[0].reqId, ok: true, endpoint: 'https://e/1', p256dh: 'AQID', auth: 'BAUG' });
  const sub1 = await p1;
  assert.strictEqual(sub1.endpoint, 'https://e/1');
  assert.strictEqual(sub1.toJSON().keys.p256dh, 'AQID');

  // Uint8Array with non-zero byteOffset
  const buf = new Uint8Array([99, 4, 1, 2, 3, 255, 88]).subarray(1, 6);
  const p2 = pm.subscribe({ applicationServerKey: buf });
  assert.strictEqual(sent[1].key, 'BAECA_8');
  reply({ type: 'pushSubscribe', reqId: sent[1].reqId, ok: true, endpoint: 'https://e/2', p256dh: 'AQID', auth: 'BAUG' });
  const sub2 = await p2;
  assert.strictEqual(sub2.endpoint, 'https://e/2');

  // base64url string
  const p3 = pm.subscribe({ applicationServerKey: 'BAECA_8=' });
  assert.strictEqual(sent[2].key, 'BAECA_8');
  reply({ type: 'pushSubscribe', reqId: sent[2].reqId, ok: false });
  await assert.rejects(p3, /Push subscribe failed/);

  dom.window.close();
});

test('T149: unsubscribe는 앱 구독 해지를 보내고 getSubscription을 null로 만든다', async () => {
  const { dom, win, sent } = setup('https://www.instagram.com/direct/inbox/', {
    endpoint: 'https://push.example/1',
    p256dh: 'AQID',
    auth: 'BAUG'
  });
  const pm = win.ServiceWorkerRegistration.prototype.pushManager;
  const sub = await pm.getSubscription();
  assert.ok(sub);
  assert.strictEqual(await sub.unsubscribe(), true);
  assert.deepStrictEqual(sent, [{ cmd: 'pushUnsubscribe' }]);
  assert.strictEqual(await pm.getSubscription(), null);
  dom.window.close();
});

test('앱이 만드는 스크립트는 인스타 최상위 프레임에만 구독을 넣는다', () => {
  // Kotlin이 붙이는 앞줄을 그대로 꺼내 실행한다. 형식이 바뀌면 여기서 실패한다.
  const kt = require('node:fs').readFileSync(
    require('node:path').join(__dirname, '../android/app/src/main/java/app/onlydm/InjectBundle.kt'), 'utf8');
  const line = kt.match(/return wrap\("(.*)\\n\$src"\)/);
  assert.ok(line, 'buildPushPolyfill의 앞줄을 찾지 못함');
  const sub = { endpoint: 'https://example.com/e', p256dh: 'AQ', auth: 'AQ' };
  const script = line[1].replace('$init', () => JSON.stringify(sub));
  const run = (origin, top) => {
    const win = { location: { origin } };
    win.window = win;
    win.top = top ? win : {};
    new Function('window', 'location', script)(win, win.location);
    return win;
  };
  assert.deepStrictEqual(run('https://www.instagram.com', true).__onlydmPushInit, sub);
  assert.strictEqual('__onlydmPushInit' in run('https://www.instagram.com', false), false);
  assert.strictEqual('__onlydmPushInit' in run('https://l.instagram.com', true), false);
  assert.strictEqual('__onlydmPushInit' in run('https://example.com', true), false);
});
