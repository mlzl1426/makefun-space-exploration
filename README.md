# SLINGSHOT ATLAS — 28 star systems, gravity-slingshot CHAIN routes, solar storms, distress contracts, 4 upgrade lines, discovery atlas

[![make.fun](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/mlzl1426/makefun-space-exploration/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/mlzl1426/makefun-space-exploration/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)

A space exploration game for the make.fun bounty. You captain a survey ship
across 28 star systems. Routes that bend past intermediate stars chain their
gravity: every slingshot cuts fuel and boosts scan finds, so the map rewards
clever routing over brute-force jumps.

## How to play

- Click a star (or use arrow keys) to preview its slingshot chain route:
  fuel cost, savings versus direct flight, scan multiplier, storm warnings.
- Travel, then Scan to chart planets and sites and log discoveries.
  Twelve wonders hide in the sector for the discovery atlas (press M).
- Interact at sites: trade cargo, refuel, mine ore, loot ruins, rescue
  distressed crews against contract deadlines.
- A solar storm drifts across the sector and damages hulls it catches.
- Return to Homeport to settle the expedition: survey data, wonders, cargo
  and contracts pay out in credits. Spend them in the 4-line upgrade bay
  (Engine, Hull, Scanner, Cargo, 3 tiers each), then fly further.
- Win by charting all 28 systems and finding all 12 wonders.

Keyboard: arrows pick a star, Enter travels, Space scans, R returns home,
M toggles the discovery atlas. Mouse works everywhere too.

## Structure

- `game/index.html` — page shell, HUD panels, upgrade bay
- `game/src/config.js` — constants, site types, upgrade lines
- `game/src/world.js` — sector generation (28 systems, wonders, storm)
- `game/src/ship.js` — ship state and slingshot chain route maths
- `game/src/events.js` — scanning, sites, contracts, settlement
- `game/src/render.js` — star map, chain arcs, storm, atlas rendering
- `game/src/ui.js` — HUD, contract board, ship log, upgrade bay
- `game/src/shots.js` — deterministic screenshot presets
- `game/src/main.js` — game loop and input
- `main.ts` — hand-in program (copies game/ + screenshots/, writes dossier)
