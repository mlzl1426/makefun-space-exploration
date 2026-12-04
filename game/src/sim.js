// sim.js — expedition simulation: slingshot travel costs, scanning, harvesting,
// events (solar storms, distress calls), contracts, upgrades and settlement.

import { generateGalaxy, resourceById, siteById } from './world.js';

export const UPGRADES = [
  { id: 'engine', name: 'Ion Engine', icon: '»', color: '#6affd8', tiers: ['Mk I', 'Mk II', 'Mk III', 'Mk IV'], cost: [0, 40, 90, 170], desc: 'Each tier cuts jump fuel 12% and deepens slingshot savings.' },
  { id: 'scanner', name: 'Deep Scanner', icon: '◎', color: '#8fe3ff', tiers: ['Mk I', 'Mk II', 'Mk III', 'Mk IV'], cost: [0, 35, 80, 150], desc: 'Reveals richer sites; scans cost less oxygen.' },
  { id: 'cargo', name: 'Cargo Hold', icon: '▣', color: '#ffb84d', tiers: ['Mk I', 'Mk II', 'Mk III', 'Mk IV'], cost: [0, 30, 70, 130], desc: 'Hold 12 / 20 / 30 / 44 units of cargo.' },
  { id: 'shield', name: 'Aegis Shield', icon: '⬡', color: '#e08fff', tiers: ['Mk I', 'Mk II', 'Mk III', 'Mk IV'], cost: [0, 45, 95, 180], desc: 'Blocks solar-storm hull damage; Mk III+ shrugs off storms.' },
];

export function cargoCap(state) {
  return [12, 20, 30, 44][state.upgrades.cargo];
}

export function newExpedition(seed) {
  const galaxy = generateGalaxy(seed);
  const state = {
    seed,
    systems: galaxy.systems,
    routes: galaxy.routes,
    rng: galaxy.rng,
    at: 0,
    selected: 1,
    view: 'map',
    fuel: 100, fuelMax: 100,
    oxygen: 100, oxygenMax: 100,
    hull: 100,
    credits: 60,
    cargo: { ice: 0, alloy: 0, crystal: 0, bio: 0, artifact: 0 },
    upgrades: { engine: 0, scanner: 0, cargo: 0, shield: 0 },
    log: [],
    contracts: [],
    discoveries: 0,
    jumps: 0,
    slingshots: 0,
    score: 0,
    banked: 0,
    expedition: 1,
    banner: null,
    settled: false,
    stranded: false,
    tick: 0,
  };
  addLog(state, 'Expedition 1 departs Homeport. Chart the rim, bend routes around stars, come home rich.', 'info');
  rollContracts(state);
  return state;
}

export function addLog(state, text, kind) {
  state.log.unshift({ text, kind: kind || 'info', tick: state.tick });
  if (state.log.length > 40) state.log.pop();
}

export function cargoUsed(state) {
  return Object.values(state.cargo).reduce((a, b) => a + b, 0);
}

export function routeBetween(state, a, b) {
  return state.routes.find((r) => (r.a === a && r.b === b) || (r.a === b && r.b === a)) || null;
}

export function neighbors(state, id) {
  const out = [];
  for (const r of state.routes) {
    if (r.a === id) out.push(r.b);
    else if (r.b === id) out.push(r.a);
  }
  return out;
}

// Fuel cost of one route. A slingshot lane (route bending past a third star)
// discounts fuel hard; the engine upgrade deepens both savings.
export function jumpCost(state, route) {
  const engineCut = 1 - state.upgrades.engine * 0.12;
  let cost = route.dist * 0.055 * engineCut;
  if (route.sling !== null && route.sling !== undefined) {
    cost *= 0.42 - state.upgrades.engine * 0.04;
  }
  return Math.max(2, Math.round(cost));
}

// Dijkstra over routes: cheapest fuel path from `from` to `to`, so the map can
// preview a multi-hop slingshot chain against a direct burn.
export function cheapestPath(state, from, to) {
  const dist = new Map([[from, 0]]);
  const prev = new Map();
  const open = new Set([from]);
  while (open.size) {
    let cur = null, best = Infinity;
    for (const id of open) if (dist.get(id) < best) { best = dist.get(id); cur = id; }
    open.delete(cur);
    if (cur === to) break;
    for (const r of state.routes) {
      let nxt = null;
      if (r.a === cur) nxt = r.b; else if (r.b === cur) nxt = r.a;
      if (nxt === null) continue;
      const nd = dist.get(cur) + jumpCost(state, r);
      if (nd < (dist.get(nxt) ?? Infinity)) {
        dist.set(nxt, nd);
        prev.set(nxt, { from: cur, route: r });
        open.add(nxt);
      }
    }
  }
  if (!dist.has(to)) return null;
  const hops = [];
  let cur = to;
  while (cur !== from) {
    const p = prev.get(cur);
    hops.unshift({ to: cur, route: p.route, cost: jumpCost(state, p.route) });
    cur = p.from;
  }
  return { hops, total: dist.get(to), slings: hops.filter((h) => h.route.sling !== null && h.route.sling !== undefined).length };
}

export function travel(state, targetId) {
  const plan = cheapestPath(state, state.at, targetId);
  if (!plan || plan.hops.length === 0) return { ok: false, why: 'No route charted.' };
  const hop = plan.hops[0];
  if (state.fuel < hop.cost) return { ok: false, why: 'Not enough fuel for the next hop (' + hop.cost + ').' };
  state.fuel -= hop.cost;
  state.oxygen = Math.max(0, state.oxygen - 3);
  state.jumps += 1;
  const slung = hop.route.sling !== null && hop.route.sling !== undefined;
  if (slung) {
    state.slingshots += 1;
    const star = state.systems[hop.route.sling];
    addLog(state, 'Slingshot around ' + star.name + ' — gravity paid ' + Math.round(hop.route.dist * 0.055 - hop.cost) + ' fuel for you.', 'sling');
  }
  state.at = hop.to;
  state.selected = hop.to;
  const sys = state.systems[hop.to];
  if (!sys.discovered) {
    sys.discovered = true;
    state.discoveries += 1;
    state.score += 25 + sys.depth * 5;
    addLog(state, 'DISCOVERY: ' + sys.name + ' (' + sys.starClass + '-class) charted. +' + (25 + sys.depth * 5) + ' pts.', 'discover');
  }
  sys.visited = true;
  if (sys.storm) stormHit(state, sys);
  checkStranded(state);
  return { ok: true, slung, arrived: hop.to === targetId };
}

function stormHit(state, sys) {
  const shield = state.upgrades.shield;
  if (shield >= 2) {
    addLog(state, 'Solar storm at ' + sys.name + ' — Aegis shield held. No damage.', 'event');
    state.banner = { text: 'SOLAR STORM — SHIELD HELD', color: '#e08fff' };
  } else {
    const dmg = shield === 1 ? 8 : 18;
    state.hull = Math.max(0, state.hull - dmg);
    addLog(state, 'Solar storm at ' + sys.name + '! Hull -' + dmg + '. Upgrade the Aegis shield.', 'danger');
    state.banner = { text: 'SOLAR STORM — HULL -' + dmg, color: '#ff5d6a' };
  }
}

function checkStranded(state) {
  const minHop = Math.min(...neighbors(state, state.at).map((n) => jumpCost(state, routeBetween(state, state.at, n))));
  if (state.fuel < minHop && state.at !== 0) {
    state.stranded = true;
    addLog(state, 'Stranded: fuel too low to jump. Emergency rescue will cost half your credits.', 'danger');
  }
  if (state.hull <= 0) {
    state.stranded = true;
    addLog(state, 'Hull critical. Emergency rescue inbound.', 'danger');
  }
}

export function scanPlanet(state, planet) {
  const cost = Math.max(1, 4 - state.upgrades.scanner);
  if (state.oxygen < cost) return { ok: false, why: 'Not enough oxygen to scan.' };
  state.oxygen -= cost;
  planet.scanned = true;
  const site = siteById(planet.site);
  state.score += 6;
  addLog(state, 'Scan: ' + planet.name + ' — ' + site.name + ' (richness ' + planet.richness + '). +6 pts.', 'scan');
  if (planet.site === 'distress') {
    addLog(state, 'Distress beacon decoded: a hauler is stranded nearby. Answer it for a reward.', 'event');
  }
  return { ok: true };
}

export function harvestPlanet(state, planet) {
  const site = siteById(planet.site);
  if (site.id === 'trade') return tradeAtStation(state);
  if (site.id === 'distress') return answerDistress(state, planet);
  if (!planet.scanned) return { ok: false, why: 'Scan the planet first.' };
  if (planet.harvested) return { ok: false, why: 'Site already harvested.' };
  const room = cargoCap(state) - cargoUsed(state);
  if (room <= 0) return { ok: false, why: 'Cargo hold full. Sell at a trade station.' };
  const yieldN = Math.min(room, planet.richness + state.upgrades.scanner);
  state.cargo[site.res] += yieldN;
  planet.harvested = true;
  state.oxygen = Math.max(0, state.oxygen - 2);
  const res = resourceById(site.res);
  state.score += yieldN * 4;
  addLog(state, site.verb + ': +' + yieldN + ' ' + res.name + ' from ' + planet.name + '. +' + yieldN * 4 + ' pts.', 'harvest');
  // Rim sites sometimes hide a bonus find.
  if (state.rng() < 0.22) {
    state.cargo.artifact += room > yieldN ? 1 : 0;
    if (room > yieldN) {
      state.score += 30;
      addLog(state, 'Bonus find: a pre-collapse Artifact buried at ' + planet.name + '! +30 pts.', 'discover');
    }
  }
  return { ok: true };
}

function tradeAtStation(state) {
  let sold = 0, gained = 0;
  for (const r of Object.keys(state.cargo)) {
    if (state.cargo[r] > 0) {
      gained += state.cargo[r] * resourceById(r).price;
      sold += state.cargo[r];
      state.cargo[r] = 0;
    }
  }
  const refuel = Math.min(state.fuelMax - state.fuel, 40);
  const reoxy = Math.min(state.oxygenMax - state.oxygen, 40);
  state.fuel += refuel;
  state.oxygen += reoxy;
  state.hull = Math.min(100, state.hull + 15);
  state.credits += gained;
  addLog(state, 'Trade station: sold ' + sold + ' cargo for ' + gained + ' credits, refuelled +' + refuel + ', oxygen +' + reoxy + ', hull patched +15.', 'trade');
  state.banner = { text: 'TRADE COMPLETE — +' + gained + ' CREDITS', color: '#6affd8' };
  return { ok: true };
}

function answerDistress(state, planet) {
  if (planet.harvested) return { ok: false, why: 'Crew already rescued.' };
  planet.harvested = true;
  const reward = 35 + state.systems[state.at].depth * 6;
  state.credits += reward;
  state.score += 40;
  state.hull = Math.max(0, state.hull - 5);
  addLog(state, 'Rescued the stranded hauler crew. Reward ' + reward + ' credits, +40 pts. Hull -5 from debris.', 'event');
  state.banner = { text: 'CREW RESCUED — +' + reward + ' CREDITS', color: '#ffd76a' };
  return { ok: true };
}

export function rollContracts(state) {
  const pool = state.systems.filter((s) => s.id !== 0);
  state.contracts = [];
  for (let i = 0; i < 3; i++) {
    const dest = pool[Math.floor(state.rng() * pool.length)];
    const res = ['ice', 'alloy', 'crystal', 'bio'][Math.floor(state.rng() * 4)];
    const qty = 2 + Math.floor(state.rng() * 4);
    state.contracts.push({
      id: 'c' + state.expedition + '-' + i,
      dest: dest.id, destName: dest.name, res, qty,
      reward: qty * resourceById(res).price + 25 + dest.depth * 4,
      done: false,
    });
  }
}

export function deliverContract(state, contract) {
  if (state.at !== contract.dest) return { ok: false, why: 'Deliver at ' + contract.destName + '.' };
  if (state.cargo[contract.res] < contract.qty) return { ok: false, why: 'Need ' + contract.qty + ' ' + resourceById(contract.res).name + '.' };
  state.cargo[contract.res] -= contract.qty;
  state.credits += contract.reward;
  state.score += 50;
  contract.done = true;
  addLog(state, 'Contract delivered at ' + contract.destName + ': +' + contract.reward + ' credits, +50 pts.', 'trade');
  return { ok: true };
}

export function buyUpgrade(state, id) {
  const up = UPGRADES.find((u) => u.id === id);
  const tier = state.upgrades[id];
  if (tier >= 3) return { ok: false, why: up.name + ' is maxed.' };
  const cost = up.cost[tier + 1];
  if (state.credits < cost) return { ok: false, why: 'Need ' + cost + ' credits.' };
  state.credits -= cost;
  state.upgrades[id] += 1;
  addLog(state, 'Upgraded ' + up.name + ' to ' + up.tiers[tier + 1] + ' for ' + cost + ' credits.', 'upgrade');
  state.banner = { text: up.name.toUpperCase() + ' → ' + up.tiers[tier + 1], color: up.color };
  return { ok: true };
}

export function settleExpedition(state) {
  if (state.at !== 0) return { ok: false, why: 'Return to Homeport to settle the expedition.' };
  let cargoValue = 0;
  for (const r of Object.keys(state.cargo)) cargoValue += state.cargo[r] * resourceById(r).price;
  const bonus = state.discoveries * 15 + state.slingshots * 10 + state.contracts.filter((c) => c.done).length * 40;
  const total = state.score + cargoValue + bonus;
  state.banked += total;
  state.settled = true;
  state.lastSettlement = {
    score: state.score, cargoValue, bonus, total,
    discoveries: state.discoveries, jumps: state.jumps, slingshots: state.slingshots,
    contracts: state.contracts.filter((c) => c.done).length,
  };
  addLog(state, 'Expedition ' + state.expedition + ' settled: ' + total + ' pts banked (score ' + state.score + ' + cargo ' + cargoValue + ' + bonuses ' + bonus + ').', 'settle');
  return { ok: true, total };
}

export function rescue(state) {
  const fee = Math.floor(state.credits / 2);
  state.credits -= fee;
  state.at = 0;
  state.selected = 0;
  state.fuel = 60;
  state.oxygen = 60;
  state.hull = Math.max(state.hull, 40);
  state.stranded = false;
  addLog(state, 'Emergency rescue towed you to Homeport. Fee ' + fee + ' credits.', 'danger');
  return { ok: true };
}

export function nextExpedition(state) {
  const banked = state.banked;
  const exp = state.expedition + 1;
  const fresh = newExpedition(state.seed + exp * 7919);
  fresh.banked = banked;
  fresh.expedition = exp;
  fresh.credits = 60 + Math.floor(banked / 20);
  addLog(fresh, 'Expedition ' + exp + ' begins with ' + fresh.credits + ' credits. Banked total: ' + banked + ' pts.', 'info');
  return fresh;
}
