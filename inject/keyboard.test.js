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

function setupChat(path, body, opts) {
  const html = body || '<div id="box" role="textbox" contenteditable="true"><p id="inner">hi</p></div><input id="outside">';
  const dom = new JSDOM('<!doctype html><body>' + html + '</body>', { url: 'https://www.instagram.com' + path });
  const win = dom.window;
  if (!opts || opts.testFlag !== false) win.__onlydm = { _keyboardTest: true };
  keyboard.install(win);
  return {
    win,
    doc: win.document,
    box: win.document.getElementById('box'),
    inner: win.document.getElementById('inner'),
    outside: win.document.getElementById('outside')
  };
}

test('T95: /direct/ 대화 입력창에서 Enter keydown은 페이지 리스너에 닿지 않고 줄바꿈을 넣는다', () => {
  const { win, doc, box, inner } = setupChat('/direct/t/123/');
  const execCalls = [];
  doc.execCommand = (cmd, ui, val) => { execCalls.push([cmd, ui, val]); return true; };

  let pageCalls = 0;
  box.addEventListener('keydown', () => { pageCalls++; });
  doc.addEventListener('keydown', () => { pageCalls++; });
  win.addEventListener('keydown', () => { pageCalls++; });

  const ev1 = new win.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
  const ret1 = box.dispatchEvent(ev1);
  assert.strictEqual(ret1, false);
  assert.strictEqual(ev1.defaultPrevented, true);
  assert.strictEqual(pageCalls, 0);
  assert.deepStrictEqual(execCalls, [['insertLineBreak', false, null]]);

  const ev2 = new win.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
  inner.dispatchEvent(ev2);
  assert.strictEqual(ev2.defaultPrevented, true);
  assert.strictEqual(pageCalls, 0);
  assert.strictEqual(execCalls.length, 2);
});

test('T95: execCommand가 없으면 beforeinput insertLineBreak를 보낸다', () => {
  const { win, doc, box } = setupChat('/direct/t/123/');
  assert.strictEqual(typeof doc.execCommand, 'undefined');
  const beforeInputs = [];
  box.addEventListener('beforeinput', (e) => { beforeInputs.push(e.inputType); });

  box.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  assert.deepStrictEqual(beforeInputs, ['insertLineBreak']);
});

test('T95: 입력창 밖, Shift+Enter, isComposing, 비-/direct/ 경로, 비신뢰 이벤트는 그대로 통과', () => {
  // 1. 입력창 밖
  let c = setupChat('/direct/t/123/');
  let hits = 0;
  c.outside.addEventListener('keydown', () => { hits++; });
  c.outside.dispatchEvent(new c.win.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  assert.strictEqual(hits, 1);

  // 2. Shift+Enter
  hits = 0;
  c.box.addEventListener('keydown', () => { hits++; });
  const shiftEv = new c.win.KeyboardEvent('keydown', { key: 'Enter', shiftKey: true, bubbles: true, cancelable: true });
  c.box.dispatchEvent(shiftEv);
  assert.strictEqual(hits, 1);
  assert.strictEqual(shiftEv.defaultPrevented, false);

  // 3. isComposing / keyCode 229
  hits = 0;
  c.box.dispatchEvent(new c.win.KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true, cancelable: true }));
  c.box.dispatchEvent(new c.win.KeyboardEvent('keydown', { key: 'Enter', keyCode: 229, bubbles: true, cancelable: true }));
  assert.strictEqual(hits, 2);

  // 4. 비-/direct/ 경로
  c = setupChat('/explore/');
  hits = 0;
  c.box.addEventListener('keydown', () => { hits++; });
  c.box.dispatchEvent(new c.win.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  assert.strictEqual(hits, 1);

  // 5. 신뢰되지 않은 이벤트(_keyboardTest 없음)
  c = setupChat('/direct/t/123/', null, { testFlag: false });
  hits = 0;
  c.box.addEventListener('keydown', () => { hits++; });
  c.box.dispatchEvent(new c.win.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  assert.strictEqual(hits, 1);
});

test('T95: /direct/ 대화 입력창에 enterkeyhint="enter"가 붙고 동적 추가·SPA 이동에도 적용된다', async () => {
  const { win, doc, box } = setupChat('/direct/t/123/');
  assert.strictEqual(box.getAttribute('enterkeyhint'), 'enter');

  // 동적으로 추가되는 입력창
  const late = doc.createElement('div');
  late.setAttribute('role', 'textbox');
  late.setAttribute('contenteditable', 'true');
  doc.body.appendChild(late);
  await new Promise((r) => setTimeout(r, 250));
  assert.strictEqual(late.getAttribute('enterkeyhint'), 'enter');

  // /direct/ 밖에서는 붙지 않음
  const other = setupChat('/explore/');
  assert.strictEqual(other.box.getAttribute('enterkeyhint'), null);

  // SPA로 /direct/t/999/ 이동 시 적용
  other.win.history.pushState({}, '', '/direct/t/999/');
  other.win.__onlydm.scanKeyboard();
  assert.strictEqual(other.box.getAttribute('enterkeyhint'), 'enter');
});

function attachLexical(box) {
  const lineBreakCmd = { type: 'INSERT_LINE_BREAK_COMMAND' };
  const otherCmd = { type: 'OTHER_COMMAND' };
  const dispatched = [];
  box.__lexicalEditor = {
    _commands: new Map([
      [otherCmd, []],
      [lineBreakCmd, []]
    ]),
    dispatchCommand(cmd, payload) {
      dispatched.push([cmd, payload]);
      return true;
    }
  };
  return { lineBreakCmd, dispatched };
}

test('T95 R1-B1/B3: __lexicalEditor가 있으면 keydown Enter는 INSERT_LINE_BREAK_COMMAND를 동기 호출하고 execCommand는 부르지 않는다', () => {
  const { win, doc, box, inner } = setupChat('/direct/t/123/');
  const { lineBreakCmd, dispatched } = attachLexical(box);
  const execCalls = [];
  doc.execCommand = (cmd, ui, val) => { execCalls.push([cmd, ui, val]); return true; };

  let pageCalls = 0;
  box.addEventListener('keydown', () => { pageCalls++; });

  const ev1 = new win.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
  box.dispatchEvent(ev1);
  assert.strictEqual(ev1.defaultPrevented, true);
  assert.strictEqual(pageCalls, 0);
  assert.deepStrictEqual(dispatched, [[lineBreakCmd, false]]);
  assert.strictEqual(execCalls.length, 0);

  // keyCode 13 (e.g. Unidentified)
  const ev2 = new win.KeyboardEvent('keydown', { key: 'Unidentified', keyCode: 13, bubbles: true, cancelable: true });
  inner.dispatchEvent(ev2);
  assert.strictEqual(ev2.defaultPrevented, true);
  assert.strictEqual(pageCalls, 0);
  assert.deepStrictEqual(dispatched, [[lineBreakCmd, false], [lineBreakCmd, false]]);
  assert.strictEqual(execCalls.length, 0);

  // 명령이 없으면 execCommand로 폴백
  box.__lexicalEditor._commands = new Map();
  box.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  assert.deepStrictEqual(execCalls, [['insertLineBreak', false, null]]);
});

test('T95 R1-B2: 한국어 IME input(insertLineBreak/insertParagraph)은 전파를 막고 setTimeout(0) 뒤 Lexical 명령을 호출한다', async () => {
  const { win, doc, box, inner, outside } = setupChat('/direct/t/123/');
  const { lineBreakCmd, dispatched } = attachLexical(box);

  let pageInputCalls = 0;
  box.addEventListener('input', () => { pageInputCalls++; });
  doc.addEventListener('input', () => { pageInputCalls++; });
  win.addEventListener('input', () => { pageInputCalls++; });

  inner.dispatchEvent(new win.InputEvent('input', { inputType: 'insertLineBreak', bubbles: true }));
  assert.strictEqual(pageInputCalls, 0);
  assert.strictEqual(dispatched.length, 0);

  await new Promise((r) => setTimeout(r, 15));
  assert.deepStrictEqual(dispatched, [[lineBreakCmd, false]]);

  box.dispatchEvent(new win.InputEvent('input', { inputType: 'insertParagraph', bubbles: true }));
  assert.strictEqual(pageInputCalls, 0);
  assert.strictEqual(dispatched.length, 1);

  await new Promise((r) => setTimeout(r, 15));
  assert.strictEqual(dispatched.length, 2);

  // 일반 입력(insertText) 및 입력창 밖 input은 통과
  box.dispatchEvent(new win.InputEvent('input', { inputType: 'insertText', bubbles: true }));
  outside.dispatchEvent(new win.InputEvent('input', { inputType: 'insertLineBreak', bubbles: true }));
  assert.strictEqual(pageInputCalls, 5);
});
