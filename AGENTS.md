# AGENTS.md

## How to run
Serve the repo root with any static HTTP server:
```bash
python3 -m http.server 8000
```
Then open `http://localhost:8000`. The root `index.html` is the arcade hub linking to all four games. Each game is served from its own subdirectory (e.g. `http://localhost:8000/abyssal_rush/`).

## Build / test / lint
No build step, no bundler, no package manager (`package.json` does not exist). No test framework, no linting, no typechecking. This is a zero-config static site.

## Tech stack
- **Three.js v0.160.0** loaded via CDN (`unpkg.com`) through native ES module `importmap`
- All games use identical importmap boilerplate — if adding a new game, copy the `<script type="importmap">` block from any existing `index.html`
- Post-processing addons (`EffectComposer`, `UnrealBloomPass`) are loaded from `three/addons/` via the importmap
- Audio is procedural Web Audio API — no audio asset files exist
- Fonts are from Google Fonts CDN (`Rajdhani`, `Teko`, `Inter`)

## Repository structure
Four self-contained games, each in its own directory:

| Directory | Genre | Modules |
|---|---|---|
| `abyssal_rush/` | 3D boss rush | 7 JS modules (core, player, bosses, state, input, audio) |
| `aegis_protocol/` | Grid defense | 3 JS modules (main, grid, entities) |
| `moto_hero/` | Racing | 6 JS modules (main, core, bike, state, input, audio) |
| `zenith_shift/` | Endless runner | 1 self-contained JS file (main.js) |

Each game is fully independent — no shared code, no cross-references between directories.

## Architecture notes
- Each game creates its own Three.js renderer, scene, and camera inside its own `index.html` `<script type="module">` entry point.
- All games use the Pointer Lock API for mouse-look controls. Right-click behavior is intercepted (`contextmenu` prevented) since many games use it for heavy/secondary attacks.
- `abyssal_rush` and `moto_hero` split code into logical modules (core, player/bike, state, input, audio) with `main.js` as the orchestrator. `zenith_shift` is a single monolithic file.
- No shared state or communication between games.
