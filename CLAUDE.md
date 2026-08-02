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

- **`index.html`** — DOM structure: the main `<canvas id="board">` (300×600, i.e. `COLS×BLOCK` by `ROWS×BLOCK`), a side panel (score/lines/level/next-piece preview), and a pause/game-over overlay.
- **`style.css`** — dark/retro arcade visual theme.
- **`game.js`** — all game logic, structured as top-level state variables + functions (no classes, no modules):
  - **Board model**: `board` is a `ROWS × COLS` matrix; each cell is `0` (empty) or a piece color index `1–7`.
  - **Pieces**: `PIECES` are square matrices; rotation (`rotateCW`) is transpose + row reversal, not stored per-rotation-state.
  - **Collision** (`collide`) checks board bounds and occupied cells.
  - **Wall kicks** (`tryRotate`) attempt offsets `[0, -1, 1, -2, 2]` after a rotation before giving up.
  - **Game loop** (`loop`) uses `requestAnimationFrame`, accumulating elapsed time (`dropAccum`) against `dropInterval` to drop the piece one row at a time.
  - **Line clearing** (`clearLines`) scans bottom-up, splices full rows out and unshifts empty rows at the top.
  - **Scoring**: `LINE_SCORES = [0, 100, 300, 500, 800]` multiplied by `level`; hard drop = 2 pts/cell, soft drop = 1 pt/row.
  - **Level/speed**: level increases every 10 lines; `dropInterval = max(100, 1000 - (level-1) * 90)` ms.
  - **Ghost piece** (`ghostY`) projects the current piece straight down and renders it at `globalAlpha = 0.2`.

Flow: `init()` builds the board, seeds `next`, calls `spawn()`, and starts the `requestAnimationFrame` loop. `spawn()` promotes `next` to `current` and generates a new `next`; if the newly spawned piece immediately collides, `endGame()` fires and the Game Over overlay is shown. Keyboard input (`keydown`) drives movement/rotation/soft-drop/hard-drop/pause directly against the same state.

## Tunable constants (in `game.js`)

`COLS`, `ROWS`, `BLOCK`, `COLORS`, `LINE_SCORES`, `dropInterval`. If `COLS`/`ROWS`/`BLOCK` change, update the `<canvas id="board">` `width`/`height` in `index.html` to match (`COLS×BLOCK` by `ROWS×BLOCK`).

## Notes

- README.md is written in Spanish and contains the same architectural detail as above, in more depth — consult it for the full control scheme and customization table.
- UI text (overlay titles, button labels) is in Spanish; keep new user-facing strings consistent with that.
