'use strict';

// Smoke test para el sistema de skins/temas visuales de game.js.
// Autocontenido: no depende de ningún paquete npm ni de otros archivos de
// test. Usa el módulo `vm` de Node para stubear document/localStorage/canvas
// y cargar game.js real, exponiendo el estado que necesitamos vía una
// función "sonda" concatenada al final del código fuente (game.js no usa
// module.exports; sus const/let top-level solo son visibles dentro de su
// propio scope léxico).

const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert');

const handlers = {};
const store = new Map();
const els = new Map();

function makeEl(id) {
  return {
    id,
    textContent: '',
    value: '',
    checked: false,
    style: {},
    innerHTML: '',
    width: 300,
    height: 600,
    classList: {
      _s: new Set(),
      add(...c) { c.forEach(x => this._s.add(x)); },
      remove(...c) { c.forEach(x => this._s.delete(x)); },
      contains(c) { return this._s.has(c); },
    },
    addEventListener(type, fn) { (this._listeners ??= {})[type] = fn; },
    _fire(type, ev) { this._listeners?.[type]?.(ev); },
    appendChild() {}, focus() {}, blur() {},
    getContext: () => currentCtxFactory(),
  };
}

// Fábrica de contexto 2D configurable: permite simular la presencia o
// ausencia de ctx.roundRect según el test que se esté ejecutando.
let currentCtxFactory = () => makeCtx({ withRoundRect: false });

function makeCtx({ withRoundRect }) {
  const handler = {
    calls: [],
    _shadowBlur: 0,
  };
  return new Proxy(handler, {
    get(t, k) {
      if (k === 'calls') return t.calls;
      if (k === 'shadowBlur') return t._shadowBlur;
      if (k === 'roundRect') {
        if (!withRoundRect) return undefined;
        return (...args) => t.calls.push(['roundRect', ...args]);
      }
      return (...args) => t.calls.push([k, ...args]);
    },
    set(t, k, v) {
      if (k === 'shadowBlur') t._shadowBlur = v;
      t.calls.push(['set:' + k, v]);
      return true;
    },
  });
}

function makeContext() {
  return vm.createContext({
    document: {
      getElementById: id => els.get(id) ?? (els.set(id, makeEl(id)), els.get(id)),
      createElement: makeEl,
      addEventListener: (type, fn) => { handlers[type] = fn; },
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
}

const src = fs.readFileSync(path.join(__dirname, '..', 'game.js'), 'utf8');

const ctx = makeContext();
vm.runInContext(
  src +
    '\n;globalThis.__probe = () => ({ ' +
    'SKINS, currentSkin, gridColor, applySkin, initSkin, drawBlock, draw, ctx, canvas, skinSelect, board, current, LINE_SCORES, clearLines' +
    ' });',
  ctx
);

const probe = ctx.__probe;
const state = probe();

// 0. Regresión: game.js debe seguir declarando LINE_SCORES (usado por
//    clearLines() para puntuar). Cualquier edición que reordene el bloque
//    de constantes de cabecera podría eliminarlo por accidente sin que
//    `node --check` lo detecte (solo es un ReferenceError en tiempo de
//    ejecución, dentro de clearLines(), que este smoke test no ejercita
//    de otro modo).
// Nota: state.LINE_SCORES es un array del realm del vm.createContext, con
// un Array.prototype distinto al de este proceso — deepStrictEqual directo
// fallaría por identidad de prototipo aunque los valores coincidan. Se
// clona con spread (produce un array "normal" de este realm) para comparar.
assert.deepStrictEqual([...state.LINE_SCORES], [0, 100, 300, 500, 800], 'LINE_SCORES debe seguir definido e intacto');
assert.strictEqual(typeof state.clearLines, 'function', 'clearLines debe seguir existiendo');

// 1. Las 4 skins existen, cada una con exactamente 9 entradas de color
//    (índice 0 = null).
const expectedSkins = ['retro', 'neon', 'pastel', 'pixel'];
for (const name of expectedSkins) {
  assert.ok(state.SKINS[name], `SKINS.${name} debe existir`);
  const colors = state.SKINS[name].colors;
  assert.strictEqual(colors.length, 9, `SKINS.${name}.colors debe tener 9 entradas`);
  assert.strictEqual(colors[0], null, `SKINS.${name}.colors[0] debe ser null`);
  assert.strictEqual(typeof state.SKINS[name].drawBlock, 'function', `SKINS.${name}.drawBlock debe ser función`);
}

// 2. applySkin('neon') persiste en localStorage bajo tetris-skin y provoca
//    un redibujado inmediato (fillRect se llamó de nuevo tras aplicar).
state.ctx.calls.length = 0;
state.applySkin('neon');
assert.strictEqual(store.get('tetris-skin'), 'neon', "applySkin('neon') debe guardar 'neon' en localStorage bajo tetris-skin");
assert.strictEqual(probe().currentSkin, state.SKINS.neon, 'currentSkin debe ser SKINS.neon tras applySkin');
const calledFillRect = state.ctx.calls.some(c => c[0] === 'fillRect' || c[0] === 'clearRect');
assert.ok(calledFillRect, 'applySkin debe provocar un redibujado inmediato (fillRect/clearRect) sin recargar');

// 3. Tras dibujar un bloque con la skin neon, el shadowBlur del contexto
//    queda en 0 al finalizar (no se filtra a dibujos posteriores).
const neonCtx = makeCtx({ withRoundRect: false });
state.drawBlock(neonCtx, 0, 0, 1, 30);
assert.strictEqual(neonCtx.shadowBlur, 0, 'shadowBlur debe quedar en 0 tras dibujar un bloque con la skin neon');
// Confirma que sí se usó shadowBlur > 0 en algún punto del dibujo (glow real).
const usedGlow = neonCtx.calls.some(c => c[0] === 'set:shadowBlur' && c[1] === 12);
assert.ok(usedGlow, 'drawBlock de la skin neon debe fijar shadowBlur = 12 en algún momento');

// 4. Un valor de skin inválido o ausente en localStorage cae a 'retro'.
store.delete('tetris-skin');
state.applySkin('no-existe');
assert.strictEqual(probe().currentSkin, state.SKINS.retro, "applySkin('no-existe') debe caer a la skin 'retro'");
assert.strictEqual(store.get('tetris-skin'), 'retro', "el fallback también debe persistir 'retro' en localStorage");

store.delete('tetris-skin');
state.initSkin();
assert.strictEqual(probe().currentSkin, state.SKINS.retro, 'initSkin() sin valor guardado debe caer a la skin retro');

// 5. Con un stub de canvas SIN roundRect, aplicar la skin pastel y dibujar
//    no lanza excepción (usa el fallback a fillRect).
const pastelCtxNoRoundRect = makeCtx({ withRoundRect: false });
assert.doesNotThrow(() => {
  state.applySkin('pastel');
  state.drawBlock(pastelCtxNoRoundRect, 0, 0, 2, 30);
}, 'dibujar con la skin pastel en un contexto sin roundRect no debe lanzar excepción');
const usedFillRectFallback = pastelCtxNoRoundRect.calls.some(c => c[0] === 'fillRect');
assert.ok(usedFillRectFallback, 'sin roundRect, la skin pastel debe recurrir al fallback fillRect');

// Cobertura extra: con roundRect disponible, la skin pastel lo usa en vez
// del fallback.
const pastelCtxWithRoundRect = makeCtx({ withRoundRect: true });
state.drawBlock(pastelCtxWithRoundRect, 0, 0, 2, 30);
const usedRoundRect = pastelCtxWithRoundRect.calls.some(c => c[0] === 'roundRect');
assert.ok(usedRoundRect, 'con roundRect disponible, la skin pastel debe usarlo');

console.log('smoke-skins: todos los asserts pasaron correctamente.');
