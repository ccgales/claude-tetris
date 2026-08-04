# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project overview

A classic Tetris implementation in vanilla JavaScript, HTML5 Canvas, and CSS. No dependencies, no build step, no `package.json`. The entire game logic lives in a single file, `game.js` (~300 lines).

## Running the game

There's nothing to install or build. Either open `index.html` directly in a browser, or serve it with any static file server, e.g.:

```bash
python3 -m http.server 8000
# or
npx serve .
```

There are no test, lint, or build commands in this repo.

## Architecture

Three files, no modules/bundler — everything is loaded via plain `<script>`/`<link>` tags in `index.html`.

- **`index.html`** — DOM structure: the main `<canvas id="board">` (300×600, i.e. `COLS×BLOCK` by `ROWS×BLOCK`), a side panel (score/lines/level/next-piece preview/skin selector), and a pause/game-over overlay.
- **`style.css`** — dark/retro arcade visual theme, with a `[data-theme="light"]` override block.
- **`game.js`** — all game logic, structured as top-level state variables + functions (no classes, no modules):
  - **Board model**: `board` is a `ROWS × COLS` matrix; each cell is `0` (empty) or a piece color index `1–8`.
  - **Pieces**: `PIECES` are square matrices; rotation (`rotateCW`) is transpose + row reversal, not stored per-rotation-state. Includes the "N" (tuerca/nut) piece, a 3×3 ring with a hole — do not remove or rename it.
  - **Collision** (`collide`) checks board bounds and occupied cells.
  - **Wall kicks** (`tryRotate`) attempt offsets `[0, -1, 1, -2, 2]` after a rotation before giving up.
  - **Game loop** (`loop`) uses `requestAnimationFrame`, accumulating elapsed time (`dropAccum`) against `dropInterval` to drop the piece one row at a time.
  - **Line clearing** (`clearLines`) scans bottom-up, splices full rows out and unshifts empty rows at the top.
  - **Scoring**: `LINE_SCORES = [0, 100, 300, 500, 800]` multiplied by `level`; hard drop = 2 pts/cell, soft drop = 1 pt/row.
  - **Level/speed**: level increases every 10 lines; `dropInterval = max(100, 1000 - (level-1) * 90)` ms.
  - **Ghost piece** (`ghostY`) projects the current piece straight down and renders it at `globalAlpha = 0.2`.
  - **Theme** (light/dark chrome only): `applyTheme`/`initTheme`, `localStorage` key `tetris-theme`. Toggled via `#theme-toggle`. Only affects page CSS vars (`[data-theme="light"]` in `style.css`) — never the canvas render.
  - **Skins** (canvas render only): `SKINS` is an object with 4 entries — `retro`, `neon`, `pastel`, `pixel`. Each skin owns a 9-entry color palette (index 0 = `null`, 1–8 = pieces), a `boardBg`, a `grid` color, and its own `drawBlock(context, x, y, colorIndex, size, alpha)` method. The module-level `drawBlock()` function is a thin dispatcher that delegates to `currentSkin.drawBlock` — `draw()`, `drawNext()`, and the ghost-piece render (`alpha = 0.2`) call it exactly as before and don't know which skin is active. `applySkin(name)` validates the name (falls back to `retro`), sets `currentSkin`/`gridColor`/canvas backgrounds, persists to `localStorage` key `tetris-skin`, and immediately re-runs `draw()` + `drawNext()` for a hot-swap (no reload). `initSkin()` restores the saved skin and must run *after* `init()`, since `applySkin` needs `board`/`current`/`next` to already exist. **Skin always wins over theme** for `gridColor` and the canvas background: `applyTheme()` ends by calling `applySkinVisuals()` so the light/dark toggle can never override what the active skin dictates (e.g. `neon` forces a black board in both themes).

Flow: `init()` builds the board, seeds `next`, calls `spawn()`, and starts the `requestAnimationFrame` loop. `spawn()` promotes `next` to `current` and generates a new `next`; if the newly spawned piece immediately collides, `endGame()` fires and the Game Over overlay is shown. Keyboard input (`keydown`) drives movement/rotation/soft-drop/hard-drop/pause directly against the same state. Startup order at the bottom of `game.js` is `initTheme(); init(); initSkin();` — keep `initSkin()` last if this sequence is ever refactored.

## Tunable constants (in `game.js`)

`COLS`, `ROWS`, `BLOCK`, `COLORS` (the `retro` skin's palette), `SKINS`, `LINE_SCORES`, `dropInterval`. If `COLS`/`ROWS`/`BLOCK` change, update the `<canvas id="board">` `width`/`height` in `index.html` to match (`COLS×BLOCK` by `ROWS×BLOCK`). To add a new skin, add an entry to `SKINS` (9-color palette + `boardBg` + `grid` + `drawBlock`) and a matching `<option>` in `#skin-select` in `index.html`.

## Testing

There is no test/lint/build tooling in this repo besides two manual checks: `node --check game.js` (syntax) and `node tests/smoke-skins.js` (a self-contained Node `vm`-based smoke test covering the skin system — palette shape, hot-swap persistence via `localStorage`, the `neon` skin's `shadowBlur` reset, invalid-skin fallback to `retro`, and the `pastel` skin's `roundRect` fallback). Both must exit 0; there is no browser or MCP tooling available in this environment.

## Notes

- README.md is written in Spanish and contains the same architectural detail as above, in more depth — consult it for the full control scheme, the theme/skin split, and the customization table.
- UI text (overlay titles, button labels, skin/theme selector labels) is in Spanish; keep new user-facing strings consistent with that.
- `localStorage` keys use a `tetris-` prefix (`tetris-theme`, `tetris-skin`); follow the same convention for any new persisted setting.
