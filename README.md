# LLM Games

A collection of four browser-based 3D mini games built with Three.js and Vite.

## Games

| Game | Description | Controls |
|------|-------------|----------|
| **Abyssal Rush** | 3D boss-rush arena fighter — defeat 5 guardians of the abyss | WASD move, Shift sprint, Space roll, Left/Right click attack |
| **Aegis Protocol** | Endless grid-defense — build nodes, manage energy, defend the Core | Left click build, Right click drag rotate camera |
| **Moto Hero** | Low-poly sportbike racing on procedural 3D tracks | W/S accel/brake, A/D steer, C camera view |
| **Zenith Shift** | Gravity-flip endless runner through a neon tunnel | A/D or ←/→ move, Space or click flip gravity |

## Quick start

```bash
npm install
npm run dev
```

Open `http://localhost:5173`. The root page is an arcade hub linking to all four games.

## Commands

| Command | Description |
|---------|-------------|
| `npm run dev` | Vite dev server with hot reload |
| `npm run build` | Production build to `dist/` |
| `npm run preview` | Preview production build locally |

## Tech stack

- **Three.js ^0.184.0** — 3D rendering, post-processing (UnrealBloomPass)
- **GSAP ^3.15.0** — hub page entrance animations
- **Vite ^8.0.10** — dev server and multi-page production build
- **Web Audio API** — all sound effects are procedural, no audio files

## Structure

```
├── index.html              # Arcade hub
├── vite.config.js           # Multi-page entry points
├── abyssal_rush/            # Boss rush (7 JS modules)
├── aegis_protocol/          # Grid defense (3 JS modules)
├── moto_hero/               # Racing (6 JS modules)
├── zenith_shift/            # Endless runner (1 JS module)
└── assets/img/              # Thumbnails
```

Each game is fully self-contained — no shared code between directories.
