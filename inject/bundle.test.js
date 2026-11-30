'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

// Kotlin(MainActivity)은 assets의 같은 bundle-order.json 순서로 파일을 합쳐 주입한다.
const order = JSON.parse(fs.readFileSync(path.join(__dirname, 'bundle-order.json'), 'utf8'));
const bundle = order.map((f) => fs.readFileSync(path.join(__dirname, f), 'utf8')).join('\n;\n');

test('번들 순서대로 한 window에서 실행하면 모든 API가 있고 core 초기화는 1회', () => {
  const dom = new JSDOM('<!doctype html><body></body>', {
    url: 'https://www.instagram.com/direct/inbox/', runScripts: 'outside-only',
  });
  dom.window.eval(bundle);
  const ns = dom.window.__onlydm;
  assert.strictEqual(typeof ns.readUnreadFromTitle, 'function');
  assert.strictEqual(typeof ns.decide, 'function');
  assert.strictEqual(typeof ns.revert, 'function');
  assert.strictEqual(ns.initCount, 1);
  assert.strictEqual(typeof ns.closeOverlay, 'function');
  assert.strictEqual(dom.window.document.documentElement.dataset.onlydmPage, 'inbox');
});

test('순서 파일에 세 스크립트가 모두 있다', () => {
  assert.deepStrictEqual([...order].sort(), ['camera.js', 'core.js', 'guard.js', 'hide.js', 'openchat.js', 'settings.js', 'sharecard.js', 'url-policy.js']);
});
