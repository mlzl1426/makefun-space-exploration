// Expedition events: scanning, site interactions, contracts, storm drift,
// and the return-and-settle accounting that closes the play loop.
import { HOME_ID, GOODS } from "./config.js";
import { cargoCap, maxHull } from "./ship.js";
import { randInt, pick } from "./rng.js";

export function newContracts(world, rng) {
  const distressed = world.systems.filter((s) => s.distress);
  const list = distressed.map((s, i) => ({
    id: i, kind: "rescue", target: s.id, label: `🆘 Rescue ${s.name}`,
    reward: 90 + i * 25, jumpsLeft: 6 - i, done: false,
  }));
  const tradeTarget = world.systems[7 + randInt(rng, 0, 8)];
  list.push({
    id: 3, kind: "deliver", target: tradeTarget.id,
    label: `⚖ Deliver cargo to ${tradeTarget.name}`, reward: 70, jumpsLeft: 8, done: false,
  });
  return list;
}

export function scanSystem(state, system) {
  const { ship, world } = state;
  const finds = [];
  system.scanned = true; system.charted = true;
  const bonus = state.lastChainBonus || 1;
  const base = 8 + system.planets * 4;
  const value = Math.round(base * bonus * (1 + ship.upgrades.scanner * 0.3));
  ship.credits += value;
  finds.push(`Charted ${system.name}: ${system.planets} planets, ${system.site.label}. Survey data +${value} cr.`);
  if (system.wonder && !ship.discoveries.includes(system.wonder)) {
    ship.discoveries.push(system.wonder);
    ship.wondersFound++;
    const wv = Math.round(60 * bonus);
    ship.credits += wv;
    finds.push(`✦ WONDER FOUND: ${system.wonder}! Atlas ${ship.wondersFound}/12. +${wv} cr.`);
  }
  if (system.distress) finds.push(`🆘 Distress beacon confirmed at ${system.name} — rescue contract live.`);
  return finds;
}

export function interactSite(state, system) {
  const { ship, world } = state;
  const rng = world.rng;
  const out = [];
  if (system.distress) {
    system.distress = false;
    const c = state.contracts.find((k) => k.kind === "rescue" && k.target === system.id && !k.done);
    const pay = c ? c.reward : 60;
    if (c) c.done = true;
    ship.credits += pay; ship.hull = Math.min(maxHull(ship), ship.hull + 6);
    out.push(`🆘 Rescued the ${system.name} crew. Contract paid +${pay} cr, hull patched +6.`);
    return out;
  }
  switch (system.site.kind) {
    case "fuel": {
      const need = 100 - ship.fuel; const cost = Math.min(ship.credits, need);
      ship.fuel += cost; ship.credits -= cost;
      out.push(cost > 0 ? `⛽ Refuelled +${cost} for ${cost} cr at ${system.name}.` : "⛽ Tanks already full.");
      break;
    }
    case "trade": case "colony": {
      if (ship.cargo > 0) {
        const price = randInt(rng, 14, 26);
        const gain = ship.cargo * price;
        ship.credits += gain;
        out.push(`⚖ Sold ${ship.cargo} ${ship.cargoGood} at ${system.name} for +${gain} cr.`);
        ship.cargo = 0; ship.cargoGood = null;
        const c = state.contracts.find((k) => k.kind === "deliver" && k.target === system.id && !k.done);
        if (c) { c.done = true; ship.credits += c.reward; out.push(`📋 Delivery contract complete +${c.reward} cr.`); }
      } else {
        const good = pick(rng, GOODS); const price = randInt(rng, 5, 9);
        const n = Math.min(cargoCap(ship), Math.floor(ship.credits / price));
        if (n > 0) { ship.cargo = n; ship.cargoGood = good; ship.cargoCost = price; ship.credits -= n * price; out.push(`⚖ Bought ${n} ${good} at ${price} cr each. Sell where prices run high.`); }
        else out.push("⚖ Not enough credits to load cargo.");
      }
      break;
    }
    case "ruins": {
      if (system.looted) { out.push("🏛 These ruins are picked clean."); break; }
      system.looted = true;
      if (rng() < 0.65) { const loot = randInt(rng, 40, 110); ship.credits += loot; out.push(`🏛 Ruins of ${system.name} yield relics worth +${loot} cr.`); }
      else { ship.hull -= 12; out.push(`🏛 A defence trap in the ${system.name} ruins bites: hull -12, no loot.`); }
      break;
    }
    case "mine": {
      const n = Math.min(cargoCap(ship) - ship.cargo, randInt(rng, 2, 4));
      if (n > 0) { ship.cargo += n; ship.cargoGood = ship.cargoGood || "ore"; out.push(`⛏ Mined +${n} ore at ${system.name}.`); }
      else out.push("⛏ Cargo hold is full.");
      break;
    }
    case "wonder": out.push(system.wonder ? `✦ ${system.wonder} recorded in the discovery atlas.` : "✦ A quiet, beautiful system."); break;
    default: out.push(`Visited ${system.name}.`);
  }
  return out;
}

export function driftStorm(state) {
  const st = state.world.storm;
  st.x += st.vx; st.y += st.vy;
  if (st.x < 120 || st.x > 780) st.vx *= -1;
  if (st.y < 140 || st.y > 640) st.vy *= -1;
  st.x = Math.max(90, Math.min(800, st.x)); st.y = Math.max(120, Math.min(680, st.y));
}

export function stormHit(state) {
  const { ship, world } = state;
  const sys = world.systems[ship.at];
  const near = Math.hypot(sys.x - world.storm.x, sys.y - world.storm.y) < world.storm.r;
  if (!near) return null;
  const dmg = Math.max(4, 18 - ship.upgrades.hull * 3);
  ship.hull -= dmg;
  return `☀ SOLAR STORM at ${sys.name}: hull -${dmg}. Route around the storm cell!`;
}

export function tickContracts(state) {
  const msgs = [];
  for (const c of state.contracts) {
    if (c.done) continue;
    c.jumpsLeft--;
    if (c.jumpsLeft < 0) { c.done = true; c.failed = true; msgs.push(`📋 Contract expired: ${c.label}.`); }
  }
  return msgs;
}

export function settleExpedition(state) {
  const { ship } = state;
  const charted = state.world.systems.filter((s) => s.charted).length;
  const cargoValue = ship.cargo * 10;
  const bonus = charted * 3 + ship.wondersFound * 25;
  ship.credits += cargoValue + bonus;
  const lines = [
    `Charted systems: ${charted}/28 (+${charted * 3} cr atlas bonus)`,
    `Wonders in atlas: ${ship.wondersFound}/12 (+${ship.wondersFound * 25} cr)`,
    `Cargo sold at dock: +${cargoValue} cr`,
    `Jumps flown: ${ship.jumps} · Day ${ship.day}`,
    `Credits now: ${ship.credits} cr — spend them in the upgrade bay, then fly again.`,
  ];
  ship.cargo = 0; ship.cargoGood = null; ship.day++;
  ship.fuel = 100; ship.hull = Math.min(maxHull(ship), ship.hull + 30);
  return lines;
}

export function gameOverReason(state) {
  const { ship, world } = state;
  if (ship.hull <= 0) return "Hull breached. The Atlas drifts silent — expedition lost.";
  if (ship.fuel <= 0 && ship.at !== HOME_ID && world.systems[ship.at].site.kind !== "fuel") {
    return "Stranded with empty tanks. A tow crew hauls you home for half your credits.";
  }
  return null;
}
export function expeditionWon(state) {
  return state.world.systems.every((s) => s.charted) && state.ship.wondersFound >= 12;
}
