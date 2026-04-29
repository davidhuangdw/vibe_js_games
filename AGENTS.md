# AGENTS.md

## How to run
```bash
npm install          # required — vite, three, gsap
npm run dev          # starts Vite dev server (default port 5173)
npm run build        # production build via vite (multi-page, outputs to dist/)
npm run preview      # preview production build locally
```
The root `index.html` is an arcade hub linking to all four games. Each game is served from its own subdirectory (e.g. `/abyssal_rush/`).

## Build / test / lint
No test framework, no linting, no typechecking. This is a zero-config static site with Vite as the bundler only.

## Tech stack
- **Three.js ^0.184.0** — installed via npm, imported as `import * as THREE from 'three'`
- Post-processing addons (`EffectComposer`, `UnrealBloomPass`, `RenderPass`) imported from `three/addons/postprocessing/...`
- **GSAP ^3.15.0** — used only in the root `index.html` for hub entrance animations
- **Vite ^8.0.10** — dev server and production build; multi-page app configured in `vite.config.js` with 5 entry points
- Audio is procedural Web Audio API — no audio asset files exist
- Fonts are from Google Fonts CDN (`Rajdhani`, `Teko`, `Inter`)

## Repository structure
Four self-contained games, each in its own directory:

| Directory | Genre | JS Modules |
|---|---|---|
| `abyssal_rush/` | 3D boss rush | 7 (core, player, bosses, state, input, audio, main) |
| `aegis_protocol/` | Grid defense | 3 (main, grid, entities) |
| `moto_hero/` | Racing | 6 (main, core, bike, state, input, audio) |
| `zenith_shift/` | Endless runner | 1 (main.js) |

Each game is fully independent — no shared code, no cross-references between directories. All games have `index.html`, `css/`, and `js/` subdirectories.

## Architecture notes
- Each game creates its own Three.js renderer, scene, and camera inside its own `index.html` `<script type="module">` entry point.
- All games use the Pointer Lock API for mouse-look controls. Right-click behavior is intercepted (`contextmenu` prevented) since many games use it for heavy/secondary attacks.
- `abyssal_rush` and `moto_hero` split code into logical modules (core, player/bike, state, input, audio) with `main.js` as the orchestrator. `zenith_shift` is a single monolithic file.
- No shared state or communication between games.
- Each game's `index.html` contains a back link (`../index.html`) to the hub.
- Vite config defines all 5 entry points explicitly in `vite.config.js` — if adding a new game, add it there.
