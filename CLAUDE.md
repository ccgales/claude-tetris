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

The game no longer auto-starts on page load: it shows a start screen (`#start-screen`) with the local highscore table; the `#play-btn` button ("JUGAR") is what triggers `init()`.

There are no lint or build commands in this repo. There is one test script, `tests/smoke-records.js` — see "Tests" below.

## Architecture

Three files, no modules/bundler — everything is loaded via plain `<script>`/`<link>` tags in `index.html`.

- **`index.html`** — DOM structure: the main `<canvas id="board">` (300×600, i.e. `COLS×BLOCK` by `ROWS×BLOCK`), a side panel (score/lines/level/combo/next-piece preview), a start screen (`#start-screen`) shown on load with the highscore table and the `#play-btn`/`#reset-records-btn` buttons, and a pause/game-over overlay (the game-over state additionally shows the highscore table and, if the score qualifies for the top 5, a name-entry form).
- **`style.css`** — dark/retro arcade visual theme; CSS custom properties defined in both `:root` (dark) and `[data-theme="light"]`.
- **`game.js`** — all game logic, structured as top-level state variables + functions (no classes, no modules):
  - **Board model**: `board` is a `ROWS × COLS` matrix; each cell is `0` (empty) or a piece color index `1–7`.
  - **Pieces**: `PIECES` are square matrices; rotation (`rotateCW`) is transpose + row reversal, not stored per-rotation-state.
  - **Collision** (`collide`) checks board bounds and occupied cells.
  - **Wall kicks** (`tryRotate`) attempt offsets `[0, -1, 1, -2, 2]` after a rotation before giving up.
  - **Game loop** (`loop`) uses `requestAnimationFrame`, accumulating elapsed time (`dropAccum`) against `dropInterval` to drop the piece one row at a time.
  - **Line clearing** (`clearLines`) scans bottom-up, splices full rows out and unshifts empty rows at the top; returns the number of lines cleared (`cleared`), which `lockPiece()` uses to update the combo.
  - **Scoring**: `LINE_SCORES = [0, 100, 300, 500, 800]` multiplied by `level`; hard drop = 2 pts/cell, soft drop = 1 pt/row. The combo counter never affects `score`.
  - **Level/speed**: level increases every 10 lines; `dropInterval = max(100, 1000 - (level-1) * 90)` ms.
  - **Ghost piece** (`ghostY`) projects the current piece straight down and renders it at `globalAlpha = 0.2`.
  - **Classic combo** (`combo`, `maxCombo`): `combo` increments each time `lockPiece()` clears ≥1 line, resets to `0` the moment a piece locks without clearing any; `maxCombo` tracks the best combo of the current game. Purely informational/recorded — grants no score bonus.
  - **Local highscores** (`loadHighscores`/`saveHighscores`/`addHighscore`/`wouldQualifyForTop5`/`updateGlobalBests`/`resetHighscores`) persist to `localStorage['tetris-highscores']` as `{ scores: [{name, score, lines, level, date}], bestCombo, maxLines }`. `loadHighscores()` wraps `JSON.parse` in `try/catch` and validates shape, falling back to an empty default rather than ever throwing. Top 5 sorted descending by `score`; ties keep the earliest-inserted entry (relies on `Array.prototype.sort` stability). Empty/whitespace-only player names are saved as `"ANÓNIMO"`.
  - **Start flag** (`started`): guards `togglePause()` and the `keydown` handler so keyboard input is a no-op before the player presses JUGAR (before `init()` runs, `current`/`gameOver` are `undefined`).

Flow: on load, `initTheme()` and `renderStartScreen()` run (no auto `init()`). Clicking `#play-btn` hides `#start-screen` and calls `init()`, which builds the board, resets `combo`/`maxCombo`, seeds `next`, calls `spawn()`, and starts the `requestAnimationFrame` loop. `spawn()` promotes `next` to `current` and generates a new `next`; if the newly spawned piece immediately collides, `endGame()` fires: it updates the global `bestCombo`/`maxLines` records, renders the highscore table into the overlay, and shows the name-entry form only if the score qualifies for the top 5. Keyboard input (`keydown`) drives movement/rotation/soft-drop/hard-drop/pause directly against the same state.

## Tunable constants (in `game.js`)

`COLS`, `ROWS`, `BLOCK`, `COLORS`, `LINE_SCORES`, `dropInterval`, `HIGHSCORES_KEY`. If `COLS`/`ROWS`/`BLOCK` change, update the `<canvas id="board">` `width`/`height` in `index.html` to match (`COLS×BLOCK` by `ROWS×BLOCK`).

## Tests

`tests/smoke-records.js` is a dependency-free Node harness (uses `node:vm`) that loads the real `game.js` inside a stubbed `document`/`localStorage`/canvas/`requestAnimationFrame` context and exercises the highscore/combo functions directly. Run:

```bash
node --check game.js
node tests/smoke-records.js
```

Both must exit `0`.

## Notes

- README.md is written in Spanish and contains the same architectural detail as above, in more depth — consult it for the full control scheme and customization table.
- UI text (overlay titles, button labels) is in Spanish; keep new user-facing strings consistent with that.
