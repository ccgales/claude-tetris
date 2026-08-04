# Tetris

Implementación del clásico **Tetris** en JavaScript vanilla, usando HTML5 Canvas y CSS. Sin dependencias externas, sin frameworks, sin proceso de build: solo abrir y jugar.

![Tech](https://img.shields.io/badge/HTML5-Canvas-orange)
![Tech](https://img.shields.io/badge/CSS3-blueviolet)
![Tech](https://img.shields.io/badge/JavaScript-Vanilla-yellow)

---

## Tabla de contenidos

- [Tetris](#tetris)
  - [Tabla de contenidos](#tabla-de-contenidos)
  - [Qué hace el proyecto](#qué-hace-el-proyecto)
  - [Tabla de récords](#tabla-de-récords)
  - [Cómo ejecutar el juego](#cómo-ejecutar-el-juego)
    - [Opción 1: abrir el archivo directamente](#opción-1-abrir-el-archivo-directamente)
    - [Opción 2: servidor local (recomendado)](#opción-2-servidor-local-recomendado)
  - [Controles](#controles)
  - [Cómo funciona](#cómo-funciona)
    - [1. `index.html`](#1-indexhtml)
    - [2. `style.css`](#2-stylecss)
    - [3. `game.js`](#3-gamejs)
    - [Flujo del juego](#flujo-del-juego)
  - [Tecnologías](#tecnologías)
  - [Estructura del proyecto](#estructura-del-proyecto)
  - [Personalización](#personalización)
  - [Tests](#tests)
  - [Licencia](#licencia)

---

## Qué hace el proyecto

Es una versión jugable del Tetris clásico con todas las mecánicas que esperarías:

- Tablero de **10 × 20** celdas.
- Las **7 piezas estándar** (I, O, T, S, Z, J, L) más una pieza extra **N ("tuerca")**, un anillo 3×3 con un agujero vacío en el centro, con colores diferenciados.
- **Rotación** con _wall kicks_ básicos (pequeños desplazamientos para que la pieza pueda rotar pegada a la pared).
- **Soft drop** (bajada acelerada) y **hard drop** (caída instantánea).
- **Pieza fantasma** (_ghost piece_): muestra dónde aterrizará la pieza actual.
- **Vista previa** de la siguiente pieza.
- **Sistema de puntuación** clásico de Tetris (100 / 300 / 500 / 800 multiplicado por nivel).
- **Niveles** que aumentan cada 10 líneas y aceleran la caída.
- **Combo clásico**: contador que sube por cada pieza consecutiva que limpia al menos una línea, y se resetea a 0 en cuanto una pieza aterriza sin limpiar ninguna. Es puramente informativo — no otorga puntos extra.
- **Tabla de récords local** (top 5, persistida en `localStorage`) con el "mejor combo" y "máx. líneas" alcanzados históricamente.
- **Pantalla de inicio** con la tabla de récords, desde la que se arranca la partida con el botón **JUGAR**.
- **Pausa** y **Game Over** con opción de reinicio; al terminar una partida que entra en el top 5 se puede guardar el nombre del jugador.

---

## Tabla de récords

Al terminar la partida, si la puntuación entra en el **top 5** histórico se muestra
un campo de texto (máx. 10 caracteres) para guardar el nombre del jugador; si no
entra, solo se muestra la tabla. Los datos se guardan en `localStorage` bajo la
clave `tetris-highscores` con esta forma:

```js
{
  scores: [{ name, score, lines, level, date }], // top 5, orden descendente por score
  bestCombo: 0, // mejor combo alcanzado en toda la historia
  maxLines: 0,  // mayor número de líneas conseguidas en una sola partida
}
```

- El top 5 se ordena por `score` de forma descendente; en caso de **empate**, gana
  la entrada **insertada primero** (la más antigua).
- Un nombre vacío o compuesto solo de espacios se guarda como `"ANÓNIMO"`.
- Si el JSON guardado está corrupto o no existe, el juego cae automáticamente a un
  estado vacío sin lanzar ningún error.
- Desde la pantalla de inicio, el botón **Resetear récords** borra toda la tabla
  (pide confirmación antes de hacerlo).

---

## Cómo ejecutar el juego

No hay nada que instalar ni compilar. Tienes dos opciones:

### Opción 1: abrir el archivo directamente

```bash
open index.html        # macOS
xdg-open index.html    # Linux
start index.html       # Windows
```

### Opción 2: servidor local (recomendado)

Cualquier servidor estático funciona. Algunos ejemplos:

```bash
# Con Python 3
python3 -m http.server 8000

# Con Node.js (npx)
npx serve .

# Con PHP
php -S localhost:8000
```

Después abre `http://localhost:8000` en el navegador.

---

## Controles

| Tecla     | Acción                            |
| --------- | --------------------------------- |
| `←` / `→` | Mover la pieza horizontalmente    |
| `↑` o `X` | Rotar la pieza en sentido horario |
| `↓`       | Soft drop (bajar más rápido)      |
| `Espacio` | Hard drop (caída instantánea)     |
| `P`       | Pausar / reanudar                 |

---

## Cómo funciona

El juego se compone de tres archivos que cooperan:

### 1. `index.html`

Define la estructura visual:

- Un `<canvas id="board">` de **300 × 600** píxeles donde se renderiza el tablero.
- Un panel lateral con `SCORE`, `LINES`, `LEVEL`, `COMBO`, vista de la siguiente pieza y la lista de controles.
- Un overlay para los estados **PAUSA** y **GAME OVER** (este último incluye, condicionalmente, el formulario para guardar el nombre y la tabla de récords).
- Una **pantalla de inicio** (`#start-screen`) que se muestra al cargar la página, con la tabla de récords, "Mejor combo"/"Máx. líneas" globales, el botón **JUGAR** y el botón **Resetear récords**.

### 2. `style.css`

Aporta el aspecto visual con estética _dark / retro arcade_: fondo oscuro, tipografía monoespaciada para los marcadores y _backdrop blur_ en los overlays. Todas las variables de color (incluidas las nuevas para la tabla de récords: `--highlight-bg`, `--secondary-btn-text`, `--secondary-btn-hover-bg`) están definidas tanto en `:root` (tema oscuro) como en `[data-theme="light"]`.

### 3. `game.js`

Contiene toda la lógica del juego. A grandes rasgos:

- **Modelo del tablero**: una matriz `ROWS × COLS` donde cada celda guarda `0` (vacía) o un índice de color (1–8) que identifica la pieza.
- **Piezas**: definidas como matrices cuadradas. Para rotar se calcula la transposición + reverso de filas (`rotateCW`).
- **Detección de colisiones** (`collide`): comprueba que ninguna celda de la pieza salga del tablero ni se solape con bloques ya fijados.
- **Wall kicks** (`tryRotate`): si la rotación choca, intenta desplazar la pieza ±1 y ±2 columnas antes de descartar el giro.
- **Game loop** (`loop`): basado en `requestAnimationFrame`, acumula el tiempo transcurrido y baja la pieza una fila cuando se supera `dropInterval`.
- **Limpieza de líneas** (`clearLines`): recorre el tablero de abajo hacia arriba; cada fila completa se elimina y se inserta una vacía en la cima; devuelve el número de líneas limpiadas (`cleared`), que `lockPiece()` usa para actualizar el combo.
- **Puntuación**: usa la tabla clásica `[0, 100, 300, 500, 800]` multiplicada por el nivel actual; el hard drop suma 2 puntos por celda recorrida y el soft drop 1 punto por fila. El combo **no** afecta a la puntuación.
- **Nivel y velocidad**: el nivel sube cada 10 líneas; la velocidad de caída se calcula como `max(100, 1000 − (level − 1) × 90)` milisegundos.
- **Ghost piece** (`ghostY`): proyecta la posición final de la pieza actual hacia abajo y la dibuja con `globalAlpha = 0.2`.
- **Combo** (`combo`, `maxCombo`): `combo` sube en 1 cada vez que `lockPiece()` limpia al menos una línea y se resetea a 0 en cuanto una pieza se bloquea sin limpiar ninguna; `maxCombo` guarda el máximo alcanzado en la partida actual.
- **Récords** (`loadHighscores`, `saveHighscores`, `addHighscore`, `wouldQualifyForTop5`, `updateGlobalBests`, `resetHighscores`): leen/escriben `localStorage['tetris-highscores']` con manejo `try/catch` para que un JSON corrupto o `localStorage` inaccesible nunca lance una excepción — el juego cae a un estado vacío por defecto.
- **Pantalla de inicio** (`started`, `renderStartScreen`): `init()` ya no se ejecuta automáticamente al cargar la página; el botón **JUGAR** es quien la dispara. El flag `started` evita que el teclado interactúe con una partida que todavía no ha arrancado.

### Flujo del juego

```
carga de página
  ├─ initTheme()
  └─ renderStartScreen()             → pinta el top-5 / mejor combo / máx. líneas
        ↓
   click en "JUGAR" → oculta #start-screen → init()
        ↓
init()
  ├─ createBoard()                  → matriz vacía
  ├─ combo = 0, maxCombo = 0
  ├─ next = randomPiece()
  ├─ spawn()                        → mueve next a current y genera nueva next
  └─ requestAnimationFrame(loop)
        ↓
   loop(timestamp)
     ├─ acumula dt
     ├─ si dt ≥ dropInterval → baja la pieza o llama a lockPiece()
     │     lockPiece() → merge() + clearLines() → actualiza combo → spawn()
     ├─ draw()  (grid + tablero + ghost + pieza actual)
     └─ requestAnimationFrame(loop)

   keydown → mover / rotar / soft-drop / hard-drop / pausa (ignorado si el juego no ha arrancado)
```

Cuando una pieza recién generada ya colisiona al aparecer (`spawn`), se dispara `endGame()`: se actualizan `bestCombo`/`maxLines` globales, se renderiza la tabla de récords y, si la puntuación entra en el top 5, se muestra el formulario para guardar el nombre del jugador.

---

## Tecnologías

- **HTML5** — marcado y dos elementos `<canvas>` (tablero y vista previa).
- **CSS3** — _flexbox_, variables de color, `backdrop-filter` y `box-shadow`.
- **JavaScript (ES6+) vanilla** — `const`/`let`, _arrow functions_, _spread operator_, `Array.from`, _template literals_…
- **Canvas 2D API** — para todo el renderizado del juego.
- **`requestAnimationFrame`** — para el bucle de juego sincronizado con el navegador.

**Sin dependencias.** No hay `package.json`, ni bundler, ni transpilador.

---

## Estructura del proyecto

```
03-tetris/
├── index.html               # Estructura del DOM, canvas, pantalla de inicio y overlays
├── style.css                # Estilos del juego (dark/light theme)
├── game.js                  # Toda la lógica del Tetris, combo y récords
├── tests/
│   └── smoke-records.js     # Test end-to-end (Node, sin dependencias) de récords y combo
└── README.md
```

---

## Personalización

Algunos parámetros fáciles de tunear en `game.js`:

| Constante         | Significado                              | Por defecto            |
| ------------------ | ---------------------------------------- | ---------------------- |
| `COLS`             | Columnas del tablero                     | `10`                   |
| `ROWS`             | Filas del tablero                        | `20`                   |
| `BLOCK`            | Tamaño en píxeles de cada celda          | `30`                   |
| `COLORS`           | Paleta de colores por tipo de pieza      | 8 colores               |
| `LINE_SCORES`      | Puntos por 1, 2, 3 o 4 líneas eliminadas | `[0,100,300,500,800]`  |
| `dropInterval`     | Velocidad inicial de caída en ms         | `1000`                 |
| `HIGHSCORES_KEY`   | Clave de `localStorage` para los récords | `'tetris-highscores'`  |

> Si cambias `COLS`, `ROWS` o `BLOCK`, recuerda ajustar también `width` y `height` del `<canvas id="board">` en `index.html` para que coincida (`COLS × BLOCK` × `ROWS × BLOCK`).

---

## Tests

No hay `package.json` ni test runner externo: el propio `tests/smoke-records.js`
es un harness autocontenido basado en el módulo `vm` de Node que carga `game.js`
real dentro de un contexto con stubs mínimos de `document`, `localStorage`,
canvas y `requestAnimationFrame`, y ejerce directamente las funciones de récords
y combo. Cubre: orden y truncado del top 5, desempate por antigüedad, tolerancia
a JSON corrupto en `localStorage`, subida/reseteo del combo, persistencia de
`bestCombo`/`maxLines`, reseteo de récords y el fallback de nombre a `"ANÓNIMO"`.

```bash
node --check game.js
node tests/smoke-records.js
```

Ambos comandos deben salir con código `0`.

---

## Licencia

Proyecto de uso libre con fines educativos y de práctica.
