'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const order = JSON.parse(fs.readFileSync(path.join(__dirname, 'bundle-order.json'), 'utf8'));
const bundle = order.map((f) => fs.readFileSync(path.join(__dirname, f), 'utf8')).join('\n;\n');

test('설정 파일 셋은 core 뒤에 gear, wizard 순서로 있고 번들에서 모든 공개 API를 채운다', () => {
  assert.ok(order.indexOf('core.js') < order.indexOf('settings.js'));
  assert.ok(order.indexOf('settings.js') < order.indexOf('settings-gear.js'));
  assert.ok(order.indexOf('settings-gear.js') < order.indexOf('settings-wizard.js'));
  const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://www.instagram.com/direct/inbox/', runScripts: 'outside-only' });
  dom.window.eval(bundle);
  const ns = dom.window.__onlydm;
  ['scanSettings', 'startSetupWizard', 'wizardBack', 'refreshNotifyStatus', 'setTraySetting', 'getTraySetting',
    'setSharePreviewSetting', 'setStorySetting'].forEach((k) => assert.strictEqual(typeof ns[k], 'function', k));
  dom.window.close();
});
