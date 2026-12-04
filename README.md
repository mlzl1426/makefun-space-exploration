# SLINGSHOT ATLAS — 28 star systems, gravity-slingshot routes, scan-and-log discovery, 4 ship upgrade lines, solar storms and distress contracts

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/mlzl1426/makefun-space-exploration/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/mlzl1426/makefun-space-exploration/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

A space exploration game built around one rule: **gravity pays your fuel bill**.
Routes that bend past a third star become gravity-slingshot lanes at 42% fuel
cost, so the cheapest way to the galactic rim is a chain of slingshots, not a
straight burn. Plan the chain, watch fuel and oxygen, and come home rich.

## How to play

- **Star map**: click a star to preview the cheapest route (gold line, fuel per
  hop). Cyan arcs are slingshot lanes. Press JUMP (or Enter) to fly the next hop.
- **System view**: scan planets to reveal their site (ice mine, crystal field,
  ancient ruins, bio world, alloy belt, derelict hulk, trade station, distress
  beacon), then harvest, trade or rescue.
- **Resources**: fuel and oxygen gate every decision; hull suffers in solar
  storms. Cargo (ice, alloy, crystal, bio-samples, artifacts) sells at trade
  stations and fills delivery contracts.
- **Shipyard**: 4 upgrade lines × 4 tiers — Ion Engine, Deep Scanner, Cargo
  Hold, Aegis Shield.
- **Log & settle**: a codex of all 28 systems and your discovery log. Return to
  Homeport to settle the expedition (score + cargo value + discovery/slingshot/
  contract bonuses), then launch the next expedition with banked points.
- Keys: 1–4 switch views, Enter jumps, S scans, C collects.

## Structure

- `game/src/world.js` — seeded galaxy generation (28 systems, routes, slingshot detection)
- `game/src/sim.js` — travel costs, Dijkstra route planning, scanning, events, contracts, upgrades, settlement
- `game/src/render.js` — canvas drawing: star map, system view, shipyard, codex/log
- `game/src/main.js` — input, keyboard, reproducible screenshot states

Pure native JavaScript, no libraries, no network requests. Open
`game/index.html` in a desktop browser to play.
