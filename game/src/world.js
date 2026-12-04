// world.js — seeded galaxy generation: 28 star systems, planets, sites, routes.
// A route that passes close to a third star becomes a gravity-slingshot lane:
// cheaper in fuel, drawn as a bent arc. Everything derives from the seed.

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function rng() {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const SYL_A = ['Ke', 'Va', 'Or', 'Th', 'Mi', 'Za', 'Lu', 'Ar', 'No', 'Se', 'Ty', 'Ul', 'Is', 'Fo', 'Gr', 'Ha'];
const SYL_B = ['pler', 'ndor', 'vion', 'mira', 'thos', 'lune', 'gard', 'nix', 'rune', 'sara', 'vel', 'dor', 'xis', 'phar', 'une', 'tek'];
const STAR_CLASSES = [
  { cls: 'O', color: '#9db8ff', glow: '#5f7dff' },
  { cls: 'B', color: '#c3d4ff', glow: '#7d9bff' },
  { cls: 'A', color: '#eef2ff', glow: '#aebfff' },
  { cls: 'F', color: '#fff3cf', glow: '#ffd76a' },
  { cls: 'G', color: '#ffe9a8', glow: '#ffb84d' },
  { cls: 'K', color: '#ffc98a', glow: '#ff8c42' },
  { cls: 'M', color: '#ff9d7a', glow: '#ff5d3a' },
];

export const SITE_TYPES = [
  { id: 'ice', name: 'Ice Mine', icon: '❄', color: '#8fe3ff', res: 'ice', verb: 'Mine ice' },
  { id: 'crystal', name: 'Crystal Field', icon: '◆', color: '#e08fff', res: 'crystal', verb: 'Harvest crystals' },
  { id: 'ruins', name: 'Ancient Ruins', icon: '▲', color: '#ffd76a', res: 'artifact', verb: 'Excavate ruins' },
  { id: 'bio', name: 'Bio World', icon: '✿', color: '#7dff9a', res: 'bio', verb: 'Sample biosphere' },
  { id: 'alloy', name: 'Alloy Belt', icon: '⬢', color: '#ffb84d', res: 'alloy', verb: 'Strip-mine belt' },
  { id: 'derelict', name: 'Derelict Hulk', icon: '✚', color: '#ff8c7a', res: 'alloy', verb: 'Salvage hulk' },
  { id: 'trade', name: 'Trade Station', icon: '◉', color: '#6affd8', res: null, verb: 'Dock & trade' },
  { id: 'distress', name: 'Distress Beacon', icon: '!', color: '#ff5d6a', res: null, verb: 'Answer distress call' },
];

export const RESOURCES = [
  { id: 'ice', name: 'Ice', icon: '❄', color: '#8fe3ff', price: 4 },
  { id: 'alloy', name: 'Alloy', icon: '⬢', color: '#ffb84d', price: 7 },
  { id: 'crystal', name: 'Crystal', icon: '◆', color: '#e08fff', price: 14 },
  { id: 'bio', name: 'Bio-sample', icon: '✿', color: '#7dff9a', price: 11 },
  { id: 'artifact', name: 'Artifact', icon: '▲', color: '#ffd76a', price: 30 },
];

export function resourceById(id) {
  return RESOURCES.find((r) => r.id === id);
}
export function siteById(id) {
  return SITE_TYPES.find((s) => s.id === id);
}

function systemName(rng, used) {
  for (let i = 0; i < 40; i++) {
    const n = SYL_A[Math.floor(rng() * SYL_A.length)] + SYL_B[Math.floor(rng() * SYL_B.length)];
    if (!used.has(n)) { used.add(n); return n; }
  }
  const n = 'Sys-' + used.size;
  used.add(n);
  return n;
}

function planetName(rng, sysName, idx) {
  const suffix = ['Prime', 'Minor', 'Reach', 'Deep', 'Haven', 'Spire', 'Veil', 'Fall'][Math.floor(rng() * 8)];
  return sysName + ' ' + suffix + (idx > 0 ? ' ' + (idx + 1) : '');
}

export function generateGalaxy(seed) {
  const rng = makeRng(seed);
  const systems = [];
  const used = new Set();
  const CX = 430, CY = 400, R = 330;
  for (let i = 0; i < 28; i++) {
    const ang = rng() * Math.PI * 2;
    const rad = i === 0 ? 12 : 40 + Math.sqrt(rng()) * R;
    const x = CX + Math.cos(ang) * rad;
    const y = CY + Math.sin(ang) * rad * 0.82;
    const sc = STAR_CLASSES[Math.floor(rng() * STAR_CLASSES.length)];
    const name = i === 0 ? 'Homeport' : systemName(rng, used);
    const depth = Math.min(10, Math.round((rad / R) * 10)); // 0 core .. 10 rim: richer, riskier
    const planets = [];
    const nP = 1 + Math.floor(rng() * 3);
    for (let p = 0; p < nP; p++) {
      const site = SITE_TYPES[Math.floor(rng() * SITE_TYPES.length)];
      planets.push({
        name: planetName(rng, name, p),
        site: site.id,
        orbit: 70 + p * 52 + rng() * 14,
        angle: rng() * Math.PI * 2,
        size: 9 + rng() * 9,
        richness: 1 + Math.floor(rng() * 3) + (depth > 6 ? 1 : 0),
        scanned: false,
        harvested: false,
      });
    }
    if (i === 0) planets[0].site = 'trade';
    systems.push({
      id: i, name, x, y,
      starClass: sc.cls, color: sc.color, glow: sc.glow,
      starSize: 4 + rng() * 5,
      depth, planets,
      discovered: i === 0,
      visited: i === 0,
      storm: rng() < 0.14,
    });
  }
  // Routes: link each system to its 3 nearest neighbours (undirected, deduped).
  const routes = [];
  const seen = new Set();
  for (const a of systems) {
    const near = systems
      .filter((b) => b.id !== a.id)
      .map((b) => ({ b, d: Math.hypot(b.x - a.x, b.y - a.y) }))
      .sort((p, q) => p.d - q.d)
      .slice(0, 4);
    for (const { b, d } of near) {
      const key = Math.min(a.id, b.id) + '-' + Math.max(a.id, b.id);
      if (seen.has(key)) continue;
      seen.add(key);
      // Slingshot check: does the straight line pass near a third star?
      let sling = null;
      for (const c of systems) {
        if (c.id === a.id || c.id === b.id) continue;
        const t = Math.max(0, Math.min(1, ((c.x - a.x) * (b.x - a.x) + (c.y - a.y) * (b.y - a.y)) / (d * d)));
        const px = a.x + (b.x - a.x) * t, py = a.y + (b.y - a.y) * t;
        if (Math.hypot(c.x - px, c.y - py) < 46 && t > 0.15 && t < 0.85) { sling = c.id; break; }
      }
      routes.push({ a: a.id, b: b.id, dist: d, sling });
    }
  }
  return { systems, routes, rng };
}
