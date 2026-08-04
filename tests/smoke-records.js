'use strict';
// Smoke test end-to-end para la unidad de RÉCORDS.
// No depende de ningún paquete npm: usa el módulo `vm` de Node para cargar
// game.js real en un contexto con stubs mínimos de document/localStorage/canvas.
//
// Uso: node tests/smoke-records.js
// Sale con código 0 si todo pasa, distinto de 0 si algún assert falla.

const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert');

const store = new Map();

function makeEl(id) {
  return {
    id,
    textContent: '',
    value: '',
    checked: false,
    style: {},
    innerHTML: '',
    colSpan: undefined,
    placeholder: '',
    maxLength: undefined,
    classList: {
      _s: new Set(),
      add(...c) { c.forEach(x => this._s.add(x)); },
      remove(...c) { c.forEach(x => this._s.delete(x)); },
      contains(c) { return this._s.has(c); },
    },
    addEventListener(type, fn) { (this._listeners ??= {})[type] = fn; },
    _fire(type, ev) { this._listeners?.[type]?.(ev); },
    appendChild(child) { (this._children ??= []).push(child); },
    focus() {}, blur() {},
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
const documentHandlers = {};

const ctx = vm.createContext({
  document: {
    getElementById: id => els.get(id) ?? (els.set(id, makeEl(id)), els.get(id)),
    createElement: tag => makeEl(tag),
    addEventListener: (type, fn) => { documentHandlers[type] = fn; },
    documentElement: { setAttribute() {}, style: { setProperty() {} } },
  },
  getComputedStyle: () => ({ getPropertyValue: () => '#22222e' }),
  localStorage: {
    getItem: k => (store.has(k) ? store.get(k) : null),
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

const probe = `
;globalThis.__probe = () => ({
  level, score, lines, combo, maxCombo, board, current, gameOver, started, COLS, ROWS,
});
globalThis.__api = {
  loadHighscores, saveHighscores, resetHighscores, addHighscore,
  updateGlobalBests, wouldQualifyForTop5, init, lockPiece, endGame,
  renderStartScreen,
};
globalThis.__setState = (s) => {
  if ('score' in s) score = s.score;
  if ('lines' in s) lines = s.lines;
  if ('level' in s) level = s.level;
  if ('combo' in s) combo = s.combo;
  if ('maxCombo' in s) maxCombo = s.maxCombo;
};
globalThis.__forceFullRow = (rowIndex, exceptCol) => {
  board[rowIndex] = new Array(COLS).fill(1);
  if (exceptCol !== undefined) board[rowIndex][exceptCol] = 0;
};
globalThis.__setCurrent = (shape, x, y) => {
  current = { type: 1, shape, x, y };
};
`;

vm.runInContext(src + probe, ctx);

const probeFn = ctx.__probe;
const api = ctx.__api;

let failures = 0;
function check(name, fn) {
  try {
    fn();
    console.log(`OK   ${name}`);
  } catch (e) {
    failures++;
    console.error(`FAIL ${name}`);
    console.error(`     ${e.message}`);
  }
}

// ---------------------------------------------------------------------------
// 1. Top-5 ordenado desc por score, truncado a 5 aunque insertemos más.
// ---------------------------------------------------------------------------
check('top5 ordenado desc y truncado a 5', () => {
  api.resetHighscores();
  api.addHighscore('A', 100, 10, 1);
  api.addHighscore('B', 300, 20, 2);
  api.addHighscore('C', 200, 15, 2);
  api.addHighscore('D', 50, 5, 1);
  api.addHighscore('E', 400, 25, 3);
  api.addHighscore('F', 10, 1, 1); // 6ª entrada, debe quedar fuera

  const data = api.loadHighscores();
  assert.strictEqual(data.scores.length, 5, 'debe haber exactamente 5 entradas');
  const names = data.scores.map(s => s.name);
  assert.deepStrictEqual(names, ['E', 'B', 'C', 'A', 'D']);
  const scoresDesc = data.scores.map(s => s.score);
  for (let i = 1; i < scoresDesc.length; i++) {
    assert.ok(scoresDesc[i - 1] >= scoresDesc[i], 'debe estar ordenado descendente');
  }
  assert.ok(!names.includes('F'), 'F no debería entrar en el top 5');
});

// ---------------------------------------------------------------------------
// 2. Empate de score => gana la entrada insertada primero.
// ---------------------------------------------------------------------------
check('empate de score: gana la entrada más antigua', () => {
  api.resetHighscores();
  api.addHighscore('S1', 500, 1, 1);
  api.addHighscore('S2', 400, 1, 1);
  api.addHighscore('S3', 300, 1, 1);
  api.addHighscore('S4', 200, 1, 1);
  api.addHighscore('S5', 100, 1, 1); // top5 lleno: 500,400,300,200,100
  api.addHighscore('S6', 100, 1, 1); // empata con S5, inserta después

  const data = api.loadHighscores();
  assert.strictEqual(data.scores.length, 5);
  const names = data.scores.map(s => s.name);
  assert.deepStrictEqual(names, ['S1', 'S2', 'S3', 'S4', 'S5'], 'S5 (más antigua) debe ganar el empate sobre S6');
  assert.ok(!names.includes('S6'), 'S6 no debe entrar al empatar con una entrada más antigua');

  // Caso simple: dos entradas empatadas, sin truncar, deben conservar el orden de inserción.
  api.resetHighscores();
  api.addHighscore('X1', 100, 1, 1);
  api.addHighscore('X2', 100, 1, 1);
  const data2 = api.loadHighscores();
  assert.deepStrictEqual(data2.scores.map(s => s.name), ['X1', 'X2']);
});

// ---------------------------------------------------------------------------
// 3. JSON corrupto en localStorage no lanza excepción; cae a estado vacío.
// ---------------------------------------------------------------------------
check('JSON corrupto no lanza y cae a estado vacío', () => {
  const assertEmptyDefault = data => {
    assert.strictEqual(Array.isArray(data.scores), true);
    assert.strictEqual(data.scores.length, 0);
    assert.strictEqual(data.bestCombo, 0);
    assert.strictEqual(data.maxLines, 0);
  };

  store.set('tetris-highscores', '{ esto no es JSON válido ::: ');
  let data;
  assert.doesNotThrow(() => { data = api.loadHighscores(); });
  assertEmptyDefault(data);

  // También un valor que parsea pero con forma inválida (no objeto / sin scores array).
  store.set('tetris-highscores', JSON.stringify({ foo: 'bar' }));
  assert.doesNotThrow(() => { data = api.loadHighscores(); });
  assertEmptyDefault(data);

  store.set('tetris-highscores', JSON.stringify(42));
  assert.doesNotThrow(() => { data = api.loadHighscores(); });
  assertEmptyDefault(data);

  api.resetHighscores();
});

// ---------------------------------------------------------------------------
// 4. Combo: sube en limpiezas consecutivas, se resetea al no limpiar ninguna.
// ---------------------------------------------------------------------------
check('combo sube en limpiezas consecutivas y se resetea sin limpiar', () => {
  api.init();
  let p = probeFn();
  assert.strictEqual(p.combo, 0);
  assert.strictEqual(p.maxCombo, 0);

  // Primera limpieza: fila inferior llena salvo la última columna; la pieza
  // actual (1x1) completa esa columna al bloquearse.
  ctx.__forceFullRow(ctx.__probe().ROWS - 1, ctx.__probe().COLS - 1);
  ctx.__setCurrent([[1]], ctx.__probe().COLS - 1, ctx.__probe().ROWS - 1);
  api.lockPiece();
  p = probeFn();
  assert.strictEqual(p.combo, 1, 'combo debe subir a 1 tras la primera limpieza');
  assert.strictEqual(p.maxCombo, 1);

  // Segunda limpieza consecutiva.
  ctx.__forceFullRow(ctx.__probe().ROWS - 1, ctx.__probe().COLS - 1);
  ctx.__setCurrent([[1]], ctx.__probe().COLS - 1, ctx.__probe().ROWS - 1);
  api.lockPiece();
  p = probeFn();
  assert.strictEqual(p.combo, 2, 'combo debe subir a 2 tras la segunda limpieza consecutiva');
  assert.strictEqual(p.maxCombo, 2);

  // Pieza que aterriza sin limpiar ninguna línea => combo se resetea a 0.
  ctx.__setCurrent([[1]], 0, 5);
  api.lockPiece();
  p = probeFn();
  assert.strictEqual(p.combo, 0, 'combo debe resetearse a 0 al no limpiar ninguna línea');
  assert.strictEqual(p.maxCombo, 2, 'maxCombo conserva el máximo alcanzado en la partida');
});

// ---------------------------------------------------------------------------
// 5. bestCombo/maxLines persisten en localStorage tras un endGame que los supera.
// ---------------------------------------------------------------------------
check('bestCombo y maxLines persisten tras endGame', () => {
  api.resetHighscores();
  api.init();
  ctx.__setState({ score: 9999, lines: 55, level: 6, maxCombo: 7 });
  api.endGame();

  let data = api.loadHighscores();
  assert.strictEqual(data.bestCombo, 7);
  assert.strictEqual(data.maxLines, 55);

  // Una partida peor no debe hacer bajar los récords globales.
  api.init();
  ctx.__setState({ score: 0, lines: 10, level: 1, maxCombo: 2 });
  api.endGame();
  data = api.loadHighscores();
  assert.strictEqual(data.bestCombo, 7, 'bestCombo no debe disminuir');
  assert.strictEqual(data.maxLines, 55, 'maxLines no debe disminuir');

  // Una partida mejor sí debe actualizarlos.
  api.init();
  ctx.__setState({ score: 0, lines: 80, level: 1, maxCombo: 12 });
  api.endGame();
  data = api.loadHighscores();
  assert.strictEqual(data.bestCombo, 12);
  assert.strictEqual(data.maxLines, 80);
});

// ---------------------------------------------------------------------------
// 6. Resetear récords deja la tabla vacía.
// ---------------------------------------------------------------------------
check('resetear récords deja todo vacío', () => {
  api.addHighscore('Z', 1000, 1, 1);
  let data = api.loadHighscores();
  assert.ok(data.scores.length > 0);

  api.resetHighscores();
  data = api.loadHighscores();
  assert.strictEqual(data.scores.length, 0);
  assert.strictEqual(data.bestCombo, 0);
  assert.strictEqual(data.maxLines, 0);
});

// ---------------------------------------------------------------------------
// 7. Nombre vacío / solo espacios => se guarda como "ANÓNIMO".
// ---------------------------------------------------------------------------
check('nombre vacío o solo espacios se guarda como ANÓNIMO', () => {
  api.resetHighscores();
  api.addHighscore('', 500, 10, 2);
  api.addHighscore('    ', 400, 8, 2);
  const data = api.loadHighscores();
  assert.strictEqual(data.scores[0].name, 'ANÓNIMO');
  assert.strictEqual(data.scores[1].name, 'ANÓNIMO');
});

// ---------------------------------------------------------------------------
// Extra: wouldQualifyForTop5 respeta el mismo criterio de empate.
// ---------------------------------------------------------------------------
check('wouldQualifyForTop5 usa el mismo criterio de desempate', () => {
  api.resetHighscores();
  [500, 400, 300, 200, 100].forEach((s, i) => api.addHighscore('P' + i, s, 1, 1));
  assert.strictEqual(api.wouldQualifyForTop5(150), true, 'un score mayor al mínimo debe calificar');
  assert.strictEqual(api.wouldQualifyForTop5(100), false, 'un empate con el mínimo no debe calificar (gana el más antiguo)');
  assert.strictEqual(api.wouldQualifyForTop5(50), false);
});

api.resetHighscores();

console.log('---');
if (failures > 0) {
  console.error(`${failures} test(s) fallaron.`);
  process.exit(1);
} else {
  console.log('Todos los tests de récords pasaron.');
  process.exit(0);
}
