'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { JSDOM } = require('jsdom');
const keyboard = require('./keyboard');

function setup(path) {
  const dom = new JSDOM('<!doctype html><body><input id="i"><input id="o"></body>', { url: 'https://www.instagram.com' + path });
  const win = dom.window;
  win.__onlydm = { _keyboardTest: true }; // jsdom 이벤트는 isTrusted가 false
  keyboard.install(win);
  const i = win.document.getElementById('i');
  i.focus();
  return { win, i };
}

function press(win, el) {
  el.dispatchEvent(new win.Event('pointerdown', { bubbles: true }));
}

test('T37 R10: 새 메시지에서 누른 직후 크기 변경 중 blur()는 무시', () => {
  const { win, i } = setup('/direct/new/');
  press(win, i);
  win.dispatchEvent(new win.Event('resize'));
  i.blur();
  assert.strictEqual(win.document.activeElement, i);
});

test('T37 R10: 다른 경로, 누름 없음, 크기 변경 없음, 다른 요소면 blur() 통과', () => {
  let c = setup('/direct/t/1/');
  press(c.win, c.i);
  c.win.dispatchEvent(new c.win.Event('resize'));
  c.i.blur();
  assert.notStrictEqual(c.win.document.activeElement, c.i);

  c = setup('/direct/new/');
  c.win.dispatchEvent(new c.win.Event('resize'));
  c.i.blur();
  assert.notStrictEqual(c.win.document.activeElement, c.i);

  c = setup('/direct/new/');
  press(c.win, c.i);
  c.i.blur();
  assert.notStrictEqual(c.win.document.activeElement, c.i);

  c = setup('/direct/new/');
  press(c.win, c.win.document.getElementById('o'));
  c.win.dispatchEvent(new c.win.Event('resize'));
  c.i.blur();
  assert.notStrictEqual(c.win.document.activeElement, c.i);
});
