# Project: Retro Stage Runner Game

## Goal
Build a lightweight, addictive mobile-first game using:
- Vite (vanilla JS)
- Anime.js (for animations)
- DOM-based rendering (no canvas, no heavy engines)

## Core Gameplay
- Auto-running character
- Player taps to jump
- Each stage is 10–20 seconds
- Very easy early stages → gradual difficulty
- Instant progression to next level

## Design Principles
- One-thumb gameplay
- Minimal UI
- Fast feedback (animations on every action)
- Small bundle size
- No heavy frameworks

## Tech Constraints
- No React / Vue / Angular
- No game engines (Phaser, Unity, etc.)
- Use only:
  - Vanilla JS
  - Anime.js (granular imports: `animejs/animation`, `animejs/timeline`, `animejs/utils`)
  - CSS (system font stack only)
- Production: Vite + esbuild minify, PWA manifest + Workbox service worker (`vite-plugin-pwa`; `npm` uses `legacy-peer-deps` for Vite 8 peer range)

## Architecture
- game.js → game logic
- difficulty.js → difficulty scalar → speed / spawn / gap
- adaptive.js → session offset (quick deaths → easier; streak / full win → slightly harder)
- stages.js → stage metadata (duration, gravity, jump)
- themes.js → per-stage `--bg-start` / `--bg-end` / `--accent` (applied via `ui.applyTheme`)
- ui.js → UI and screens
- main.js → entry point
- styles.css → styling

## Performance Rules
- Use transform (translate, scale) for animations
- Avoid layout-heavy animations (top/left)
- Keep DOM elements minimal
- No large dependencies

## Target Platforms
- Web (primary)
- Mobile via PWA / Capacitor (later)

## MVP Features
- 1 character
- 5 stages
- Jump mechanic
- Collision detection
- Stage complete animation
- Restart on fail