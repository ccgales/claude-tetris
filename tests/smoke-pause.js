'use strict';
// Smoke test for the pause menu feature.
// Self-contained: no dependencies, no test runner. Stubs document/localStorage/
// canvas/requestAnimationFrame, loads the real game.js in a vm context, and
// asserts against a "probe" function appended to the source so it shares the
// script's top-level lexical scope (consts/lets are not otherwise reachable
// from outside a vm-executed plain script).

const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert');

const handlers = {};
const store = new Map();

function makeEl(id) {
  return {
    id, textContent: '', value: '', checked: false, style: {}, innerHTML: '',
    classList: {
      _s: new Set(),
      add(...c) { c.forEach(x => this._s.add(x)); },
      remove(...c) { c.forEach(x => this._s.delete(x)); },
      contains(c) { return this._s.has(c); },
    },
    addEventListener(type, fn) { (this._listeners ??= {})[type] = fn; },
    _fire(type, ev) { this._listeners?.[type]?.(ev); },
    appendChild() {}, focus() { this._focused = true; }, blur() { this._focused = false; },
    getContext: () => makeCtx(),
  };
}
function makeCtx() {
  return new Proxy({ calls: [] }, {
    get(t, k) { if (k === 'calls') return t.calls; return (...args) => t.calls.push([k, ...args]); },
    set(t, k, v) { t.calls.push(['set:' + k, v]); return true; },
  });
}

const els = new Map();
let activeElement = null;

const documentStub = {
  getElementById: id => els.get(id) ?? (els.set(id, makeEl(id)), els.get(id)),
  createElement: makeEl,
  addEventListener: (type, fn) => { handlers[type] = fn; },
  documentElement: { setAttribute() {}, style: { setProperty() {} } },
  get activeElement() { return activeElement; },
};

const ctx = vm.createContext({
  document: documentStub,
  getComputedStyle: () => ({ getPropertyValue: () => '#22222e' }),
  localStorage: {
    getItem: k => store.has(k) ? store.get(k) : null,
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k),
  },
  requestAnimationFrame: () => 1,
  cancelAnimationFrame: () => {},
  performance: { now: () => 0 },
  confirm: () => true,
  Math, JSON, Array, Object, String, Number, Date, console,
});

const gamePath = path.join(__dirname, '..', 'game.js');
const src = fs.readFileSync(gamePath, 'utf8');
vm.runInContext(
  src + `
;globalThis.__probe = () => ({
  level, score, lines, paused, gameOver, dropInterval, startLevel, pauseView,
  board, current,
});
;globalThis.__clearLines = clearLines;
`,
  ctx
);

const probe = ctx.__probe;

// Track "focus" ourselves: our blur() stub on elements just flips _focused,
// but document.activeElement needs to reflect the last-focused element so we
// can assert the blur-on-resume behavior. Patch the resume button's focus to
// register as activeElement, mimicking a real click-focus in the browser.
const resumeBtn = els.get('resume-btn');
resumeBtn.focus = function () { this._focused = true; activeElement = this; };
resumeBtn.blur = function () { this._focused = false; if (activeElement === this) activeElement = null; };

function key(code, extra) {
  let defaultPrevented = false;
  const ev = { code, preventDefault() { defaultPrevented = true; }, ...extra };
  handlers.keydown(ev);
  return defaultPrevented;
}

// --- Test 1: KeyP toggles paused ---
let p = probe();
assert.strictEqual(p.paused, false, 'game should start unpaused');
key('KeyP');
assert.strictEqual(probe().paused, true, 'KeyP should pause the game');
key('KeyP');
assert.strictEqual(probe().paused, false, 'KeyP should resume the game');

// --- Test 2: Escape toggles paused ---
key('Escape');
assert.strictEqual(probe().paused, true, 'Escape should pause the game');
key('Escape');
assert.strictEqual(probe().paused, false, 'Escape should resume the game');

// --- Test 3: with the menu open, ArrowLeft does not move the piece and preventDefault is called ---
key('KeyP'); // pause -> menu open
const beforeX = probe().current.x;
const prevented = key('ArrowLeft');
assert.strictEqual(probe().current.x, beforeX, 'ArrowLeft must not move the piece while the pause menu is open');
assert.strictEqual(prevented, true, 'ArrowLeft must call preventDefault while the pause menu is open');

// --- Test 4: Escape from the controls view returns to the main menu without resuming ---
els.get('controls-btn')._fire('click');
assert.strictEqual(probe().pauseView, 'controls', 'controls button should switch to controls view');
key('Escape');
let p2 = probe();
assert.strictEqual(p2.pauseView, 'menu', 'Escape in controls view should return to the main menu');
assert.strictEqual(p2.paused, true, 'Escape in controls view must NOT resume the game');

// resume to leave a clean state for subsequent tests
key('Escape');
assert.strictEqual(probe().paused, false, 'Escape from main pause menu should resume the game');

// --- Test 5: choosing start level 5 and calling init() leaves level === 5 and dropInterval === 640 ---
const startLevelSelect = els.get('start-level');
startLevelSelect.value = '5';
startLevelSelect._fire('change');
ctx.init();
let p3 = probe();
assert.strictEqual(p3.startLevel, 5, 'startLevel should be 5 after selecting it');
assert.strictEqual(p3.level, 5, 'level should start at startLevel (5) after init()');
assert.strictEqual(p3.dropInterval, 640, 'dropInterval should be 1000 - (5-1)*90 = 640');

// startLevel should have been persisted to localStorage under the tetris- prefix
assert.strictEqual(store.get('tetris-start-level'), '5', 'startLevel must be persisted under tetris-start-level');

// --- Test 6: after clearing 10 lines with startLevel = 5, level === 6 (startLevel not overwritten) ---
// Drive clearLines() directly (the exact function containing the bug fix) by
// filling row 0 of the live board and invoking it, 10 times in a row. Each
// call splices out the completed row and unshifts a fresh empty row at index
// 0, so refilling board[0] before each call reliably produces one cleared
// line per iteration without depending on random-piece collision physics.
const board6 = probe().board;
for (let i = 0; i < 10; i++) {
  board6[0] = new Array(board6[0].length).fill(1);
  ctx.__clearLines();
}
let p4 = probe();
assert.strictEqual(p4.lines, 10, `expected exactly 10 cleared lines, got ${p4.lines}`);
assert.strictEqual(p4.level, 6, `level should be startLevel(5) + floor(10/10) = 6, got ${p4.level}`);

// --- Test 7: clicking "Reiniciar" in the pause menu resets score to 0 and clears the board ---
key('KeyP'); // open pause menu
els.get('menu-restart-btn')._fire('click');
let p5 = probe();
assert.strictEqual(p5.score, 0, 'score should be 0 after clicking Reiniciar in the pause menu');
const boardEmpty = p5.board.every(row => row.every(cell => cell === 0));
assert.strictEqual(boardEmpty, true, 'board should be empty after clicking Reiniciar in the pause menu');
assert.strictEqual(p5.paused, false, 'game should be unpaused after restarting from the pause menu');

console.log('All smoke-pause assertions passed.');
process.exit(0);
