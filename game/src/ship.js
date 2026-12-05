// Ship state and the signature mechanic: gravity-slingshot CHAIN routes.
// A route may pass through intermediate stars; each chained star bends the
// trajectory and cuts fuel, and the chain multiplier boosts scan finds.
import { FUEL_PER_UNIT, SLINGSHOT_SAVE, CHAIN_SCAN_BONUS } from "./config.js";
import { distance } from "./world.js";

export function newShip() {
  return {
    at: 0, x: 120, y: 660, angle: -0.6,
    fuel: 100, hull: 100, credits: 120, cargo: 0,
    upgrades: { engine: 0, hull: 0, scanner: 0, cargo: 0 },
    discoveries: [], wondersFound: 0, jumps: 0, day: 1,
    cargoGood: null, cargoCost: 0,
  };
}
export function maxFuel(ship) { return 100; }
export function maxHull(ship) { return 100 + ship.upgrades.hull * 25; }
export function cargoCap(ship) { return 8 + ship.upgrades.cargo * 4; }
export function engineFactor(ship) { return 1 - ship.upgrades.engine * 0.12; }

// Route = ordered star ids from current position to destination.
// Direct legs cost full fuel; every intermediate star is a slingshot that
// discounts the whole route and raises the scan multiplier.
export function planRoute(world, ship, destId) {
  const from = world.systems[ship.at];
  const dest = world.systems[destId];
  // Greedily chain stars that lie near the straight line and shorten nothing
  // but bend the path: a star within 70 units of the line is a free sling.
  const mids = world.systems
    .filter((s) => s.id !== from.id && s.id !== dest.id)
    .map((s) => ({ s, d: pointLineDistance(s, from, dest), along: alongFraction(s, from, dest) }))
    .filter((m) => m.d < 78 && m.along > 0.12 && m.along < 0.88)
    .sort((a, b) => a.along - b.along)
    .slice(0, 3)
    .map((m) => m.s);
  const legs = [from, ...mids, dest];
  let pathLen = 0;
  for (let i = 1; i < legs.length; i++) pathLen += distance(legs[i - 1], legs[i]);
  const directLen = distance(from, dest);
  const chain = mids.length + 1; // x1 direct, x2 one sling, up to x4
  const discount = Math.pow(1 - SLINGSHOT_SAVE, mids.length);
  const fuelCost = Math.max(2, Math.round(pathLen * FUEL_PER_UNIT * engineFactor(ship) * discount));
  const directCost = Math.max(2, Math.round(directLen * FUEL_PER_UNIT * engineFactor(ship)));
  const scanBonus = 1 + mids.length * CHAIN_SCAN_BONUS * (1 + ship.upgrades.scanner * 0.3);
  const stormRisk = legs.some((s) => Math.hypot(s.x - world.storm.x, s.y - world.storm.y) < world.storm.r + 30);
  return { legs, mids, chain, fuelCost, directCost, saved: Math.max(0, directCost - fuelCost), scanBonus, stormRisk, destId };
}

function pointLineDistance(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  return Math.abs((p.x - a.x) * dy - (p.y - a.y) * dx) / len;
}
function alongFraction(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const len2 = dx * dx + dy * dy || 1;
  return ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
}

// Quadratic bend control point for drawing a slingshot arc past a star.
// The control point overshoots the star so the arc visibly wraps around it:
// a chained route must read as a gravity bend at thumbnail size.
export function arcControl(a, star, b) {
  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
  const dx = star.x - mx, dy = star.y - my;
  const len = Math.hypot(dx, dy) || 1;
  const push = Math.max(46, len * 0.9);
  return { x: star.x + (dx / len) * push, y: star.y + (dy / len) * push };
}
export function arcPoint(a, c, b, t) {
  const u = 1 - t;
  return { x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y };
}
