// Screenshot presets: deterministic mid-expedition states so the cover is
// the busiest frame — a slingshot chain in flight, storm, SOS and convoy
// on one map — and the other shots show atlas, upgrades and settlement.
import { planRoute } from "./ship.js";

export function applyShot(state, shot) {
  const { world, ship } = state;
  // Shared mid-game progress: 19 charted, 5 wonders, healthy expedition.
  world.systems.forEach((s, i) => {
    if (i < 19) { s.charted = true; s.scanned = true; }
  });
  ship.discoveries = ["Glass Reef of Vela", "Singing Monolith", "Frozen Aurora", "Mirror Nebula", "Velvet Void Bloom"];
  ship.wondersFound = 5;
  ship.credits = 1240; ship.fuel = 62; ship.hull = 84;
  ship.cargo = 7; ship.cargoGood = "antiques";
  ship.upgrades = { engine: 2, hull: 1, scanner: 2, cargo: 1 };
  ship.jumps = 14; ship.day = 3;
  state.logLines = [];
  const log = (text, cls) => state.logLines.push({ text, cls });

  if (shot === "cover" || shot === "play") {
    // Ship mid-chain: pick the longest chain route available from system 4.
    ship.at = 4;
    const from = world.systems[4];
    ship.x = from.x; ship.y = from.y;
    let best = null;
    for (const s of world.systems) {
      if (s.id === 4) continue;
      const p = planRoute(world, ship, s.id);
      if (!best || p.chain > best.chain || (p.chain === best.chain && p.saved > best.saved)) best = p;
    }
    state.plan = best;
    state.selected = best.destId;
    state.lastChainBonus = best.scanBonus;
    // Freeze mid-flight on the second leg so arcs + ship + trail all show.
    state.flight = { plan: best, legIndex: Math.min(1, best.legs.length - 2), progress: 0.45, frozen: true };
    log(`✦ WONDER FOUND: Mirror Nebula! Atlas 5/12. +96 cr.`, "good");
    log(`🔗 Chain x${best.chain} locked: fuel ${best.fuelCost} instead of ${best.directCost}.`, "good");
    log(`🆘 Distress beacon confirmed — rescue contract: 4 jumps left.`, "warn");
    log(`☀ Solar storm drifting near the route. Hull 84 — flyable.`, "warn");
    log(`Charted Veridia: 3 planets, Trade Port. Survey data +38 cr.`, "");
    state.bannerShot = ["🔗 SLINGSHOT CHAIN x" + best.chain + " — gravity does the work",
      `Bending past ${best.mids.map((m) => m.name).join(" → ") || "a star"} saves ${best.saved} fuel and boosts scan finds x${best.scanBonus.toFixed(2)}. Storm ☀ and SOS 🆘 on the same map — route smart.`];
  }
  if (shot === "atlas") {
    state.view = "atlas";
    ship.at = 9;
    log(`🗺 Atlas: 19/28 systems charted, 5/12 wonders recorded.`, "good");
    log(`✦ Frozen Aurora added to the atlas.`, "good");
    log(`Next targets: the uncharted rim systems pay triple survey data.`, "");
  }
  if (shot === "upgrades") {
    ship.at = 0; ship.x = 120; ship.y = 660;
    ship.credits = 1240;
    log(`🏠 Docked at Homeport. Settlement paid.`, "good");
    log(`⚙ Engine tier 2 fitted: -24% fuel on every route.`, "good");
    log(`📋 New contracts posted: 2 rescues, 1 delivery.`, "warn");
    state.bannerShot = ["⚙ UPGRADE BAY — 4 lines, 3 tiers each",
      "Engine cuts fuel, Hull shrugs off storms, Scanner multiplies finds, Cargo carries more. Credits 1,240 cr ready to spend."];
  }
  if (shot === "settle") {
    ship.at = 0; ship.x = 120; ship.y = 660;
    state.settleShot = true;
    state.bannerShot = ["🏠 EXPEDITION SETTLED — the loop closes",
      "Survey data, wonders, cargo and contracts all pay out at Homeport. Then upgrade and fly further."];
    log(`🏠 Expedition settled at Homeport.`, "good");
    log(`✦ Wonders in atlas: 5/12. Charted: 19/28.`, "good");
  }
  return state;
}
