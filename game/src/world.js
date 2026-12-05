// Builds the sector: 28 star systems with planets, sites worth reaching,
// wonders for the discovery atlas, and one roaming solar storm.
import { SYSTEM_COUNT, MAP_W, MAP_H, SITE_TYPES, STAR_NAMES, WONDER_NAMES } from "./config.js";
import { makeRng, randInt, pick } from "./rng.js";

export function buildWorld(seed) {
  const rng = makeRng(seed);
  const systems = [];
  // Poisson-ish placement: rejection sample with a minimum separation.
  let guard = 0;
  while (systems.length < SYSTEM_COUNT && guard++ < 4000) {
    const x = 60 + rng() * (MAP_W - 120);
    const y = 110 + rng() * (MAP_H - 200);
    if (systems.every((s) => Math.hypot(s.x - x, s.y - y) > 92)) {
      systems.push({ id: systems.length, x, y });
    }
  }
  // Homeport sits low-left so expeditions sweep up and right.
  systems[0].x = 120; systems[0].y = 660;
  const wonderPool = [...WONDER_NAMES];
  for (const s of systems) {
    s.name = STAR_NAMES[s.id];
    s.starColor = pick(rng, ["#ffd75e", "#ffb35e", "#7fd4ff", "#ff9ad5", "#c99aff", "#a8f0c8"]);
    s.starSize = 7 + rng() * 7;
    s.planets = randInt(rng, 1, 4);
    s.charted = s.id === 0;
    s.scanned = s.id === 0;
    s.site = s.id === 0 ? SITE_TYPES[0] : pick(rng, SITE_TYPES);
    s.wonder = null;
    s.looted = false;
    s.distress = false;
  }
  // Twelve wonders hide in twelve systems: the atlas goal.
  const shuffled = [...systems.slice(1)].sort(() => rng() - 0.5);
  for (let i = 0; i < 12; i++) {
    shuffled[i].wonder = wonderPool[i];
    shuffled[i].site = SITE_TYPES[4];
  }
  // Three systems start with a distress beacon for the contract board.
  for (let i = 12; i < 15; i++) shuffled[i].distress = true;
  const storm = { x: 640, y: 210, r: 105, vx: -6, vy: 4 };
  return { systems, storm, rng };
}

export function distance(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

// Nearest systems to a point, used for chain suggestions and keyboard picks.
export function nearestSystems(world, from, count) {
  return [...world.systems]
    .filter((s) => s.id !== from.id)
    .sort((a, b) => distance(from, a) - distance(from, b))
    .slice(0, count);
}
