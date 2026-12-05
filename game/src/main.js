// Game loop and input: pick a star, preview its slingshot chain, fly,
// scan, interact, ride out storms, then return home to settle and upgrade.
import { buildWorld } from "./world.js";
import { newShip, planRoute, cargoCap } from "./ship.js";
import { newContracts, scanSystem, interactSite, driftStorm, stormHit, tickContracts, settleExpedition, gameOverReason, expeditionWon } from "./events.js";
import { drawScene } from "./render.js";
import { refreshHud, pushLog, setBanner, showOverlay, addFloater } from "./ui.js";
import { applyShot } from "./shots.js";
import { UPGRADE_LINES, HOME_ID } from "./config.js";

const params = new URLSearchParams(location.search);
const seed = parseInt(params.get("seed") || "20261204", 10);
const world = buildWorld(seed);
const ship = newShip();
const state = {
  world, ship, view: "map", selected: 1, plan: null, flight: null,
  contracts: newContracts(world, world.rng), logLines: [], floaters: [],
  lastChainBonus: 1, bannerShot: null, settleShot: false, onUpgrade: buyUpgrade,
};
ship.x = world.systems[0].x; ship.y = world.systems[0].y;

const canvas = document.getElementById("map");
const ctx = canvas.getContext("2d");

function selectSystem(id) {
  if (state.flight && !state.flight.frozen) return;
  state.selected = id;
  state.plan = id === ship.at ? null : planRoute(world, ship, id);
  const s = world.systems[id];
  if (state.plan) {
    setBanner(`→ ${s.name} · CHAIN x${state.plan.chain}`,
      `Fuel ${state.plan.fuelCost} (direct ${state.plan.directCost}, saves ${state.plan.saved}) · scan x${state.plan.scanBonus.toFixed(2)}${state.plan.stormRisk ? " · ⚠ storm on route" : ""}. Press Travel to fly.`);
  } else {
    setBanner(s.name, `${s.site.icon} ${s.site.label} · ${s.planets} planets. Scan or Interact here.`);
  }
  refreshHud(state);
}

function travel() {
  if (!state.plan || state.flight) return;
  if (ship.fuel < state.plan.fuelCost) {
    pushLog(state, `⛽ Not enough fuel: need ${state.plan.fuelCost}, have ${Math.round(ship.fuel)}. Refuel or chain more stars.`, "bad");
    return;
  }
  ship.fuel -= state.plan.fuelCost;
  state.lastChainBonus = state.plan.scanBonus;
  state.flight = { plan: state.plan, legIndex: 0, progress: 0 };
  pushLog(state, `🚀 Departing on a chain x${state.plan.chain} route to ${world.systems[state.plan.destId].name}. Fuel -${state.plan.fuelCost}.`, "");
  refreshHud(state);
}

function arrive() {
  const plan = state.flight.plan;
  state.flight = null;
  ship.at = plan.destId;
  const s = world.systems[ship.at];
  ship.x = s.x; ship.y = s.y; ship.jumps++;
  state.plan = null;
  driftStorm(state);
  for (const m of tickContracts(state)) pushLog(state, m, "bad");
  const hit = stormHit(state);
  if (hit) { pushLog(state, hit, "bad"); addFloater(state, hit, "#ffb35e"); }
  pushLog(state, `🛬 Arrived at ${s.name} (${s.site.icon} ${s.site.label}). Chain bonus x${plan.scanBonus.toFixed(2)} armed for the next scan.`, "good");
  if (plan.chain >= 3) addFloater(state, `🔗 CHAIN x${plan.chain}! Saved ${plan.saved} fuel`);
  selectSystem(ship.at);
  checkEnd();
}

function doScan() {
  if (state.flight) return;
  const s = world.systems[ship.at];
  for (const line of scanSystem(state, s)) {
    pushLog(state, line, line.includes("WONDER") ? "good" : "");
    if (line.includes("WONDER")) addFloater(state, "✦ WONDER FOUND!");
  }
  state.lastChainBonus = 1;
  refreshHud(state);
  checkEnd();
}

function doInteract() {
  if (state.flight) return;
  const s = world.systems[ship.at];
  for (const line of interactSite(state, s)) pushLog(state, line, line.includes("-12") ? "bad" : "good");
  refreshHud(state);
  checkEnd();
}

function returnHome() {
  if (state.flight) return;
  if (ship.at !== HOME_ID) { selectSystem(HOME_ID); travel(); return; }
  const lines = settleExpedition(state);
  state.contracts = newContracts(world, world.rng);
  showOverlay("🏠 EXPEDITION SETTLED", lines.map((l) => `• ${l}`).join("<br>") + `<br><br>🏅 Medals: ${ship.wondersFound >= 5 ? "Atlas Keeper" : "—"} ${ship.jumps >= 15 ? "· Chain Runner" : ""}`, "Upgrade & fly again", () => refreshHud(state));
  for (const l of lines) pushLog(state, l, "good");
  refreshHud(state);
  checkEnd();
}

function buyUpgrade(id) {
  const line = UPGRADE_LINES.find((u) => u.id === id);
  const tier = ship.upgrades[id];
  if (tier >= 3 || ship.credits < line.costs[tier]) return;
  ship.credits -= line.costs[tier];
  ship.upgrades[id]++;
  if (id === "hull") ship.hull += 25;
  pushLog(state, `⚙ ${line.icon} ${line.name} upgraded to tier ${tier + 1} (${line.desc}).`, "good");
  addFloater(state, `⚙ ${line.name} tier ${tier + 1}!`);
  if (state.plan) state.plan = planRoute(world, ship, state.plan.destId);
  refreshHud(state);
}

function checkEnd() {
  const over = gameOverReason(state);
  if (over) {
    if (ship.fuel <= 0 && ship.hull > 0) { ship.credits = Math.floor(ship.credits / 2); ship.at = HOME_ID; ship.fuel = 60; ship.x = world.systems[0].x; ship.y = world.systems[0].y; }
    showOverlay("⚠ EXPEDITION OVER", over + `<br><br>Charted ${world.systems.filter((s) => s.charted).length}/28 · Wonders ${ship.wondersFound}/12 · Credits ${ship.credits}.`, "Start a new expedition", () => location.reload());
    return;
  }
  if (expeditionWon(state)) {
    showOverlay("🏆 ATLAS COMPLETE!", `All 28 star systems charted and all 12 wonders found in ${ship.jumps} jumps. Final credits: ${ship.credits}. You are the Slingshot Atlas legend.`, "Play again", () => location.reload());
  }
}

canvas.addEventListener("click", (ev) => {
  if (state.view === "atlas") { state.view = "map"; return; }
  const r = canvas.getBoundingClientRect();
  const mx = (ev.clientX - r.left) * (canvas.width / r.width);
  const my = (ev.clientY - r.top) * (canvas.height / r.height);
  let best = null, bd = 46;
  for (const s of world.systems) {
    const d = Math.hypot(s.x - mx, s.y - my);
    if (d < bd) { bd = d; best = s; }
  }
  if (best) selectSystem(best.id);
});

document.getElementById("btnTravel").addEventListener("click", travel);
document.getElementById("btnScan").addEventListener("click", doScan);
document.getElementById("btnAct").addEventListener("click", doInteract);
document.getElementById("btnHome").addEventListener("click", returnHome);

window.addEventListener("keydown", (ev) => {
  if (ev.key === "m" || ev.key === "M") { state.view = state.view === "atlas" ? "map" : "atlas"; return; }
  if (state.view === "atlas") return;
  const cur = world.systems[state.selected];
  const dirs = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  if (dirs[ev.key]) {
    const [dx, dy] = dirs[ev.key];
    let best = null, bs = 1e9;
    for (const s of world.systems) {
      if (s.id === cur.id) continue;
      const vx = s.x - cur.x, vy = s.y - cur.y;
      const dot = vx * dx + vy * dy;
      if (dot <= 0) continue;
      const score = Math.hypot(vx, vy) - dot * 0.7;
      if (score < bs) { bs = score; best = s; }
    }
    if (best) selectSystem(best.id);
    ev.preventDefault();
  } else if (ev.key === "Enter") travel();
  else if (ev.key === " ") { doScan(); ev.preventDefault(); }
  else if (ev.key === "r" || ev.key === "R") returnHome();
});

// Screenshot presets set a deterministic state; normal play starts fresh.
const shot = params.get("shot");
if (shot) {
  applyShot(state, shot);
  if (state.bannerShot) setBanner(state.bannerShot[0], state.bannerShot[1]);
  if (state.settleShot) {
    showOverlay("🏠 EXPEDITION SETTLED",
      `• Charted systems: 19/28 (+57 cr atlas bonus)<br>• Wonders in atlas: 5/12 (+125 cr)<br>• Cargo sold at dock: +70 cr<br>• Contracts paid: 2 rescues (+215 cr)<br>• Jumps flown: 14 · Day 3<br><br>🏅 Medals: Atlas Keeper · Chain Runner<br>💰 Credits now: 1,240 cr — spend them in the upgrade bay, then fly again.`,
      "Upgrade & fly again", () => {});
  }
} else {
  pushLog(state, "🛫 Undocked at Homeport. Click a star: routes that bend past other stars chain their gravity and save fuel.", "good");
  selectSystem(1);
}
refreshHud(state);
if (state.logLines.length) {
  document.getElementById("log").innerHTML = state.logLines.map((l) => `<div class="${l.cls}">${l.text}</div>`).join("");
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(50, now - last); last = now;
  // The DOM banner would cover the atlas title; hide it in atlas view.
  document.getElementById("banner").style.display = state.view === "atlas" ? "none" : "block";
  if (state.flight && !state.flight.frozen) {
    state.flight.progress += dt / 1400;
    if (state.flight.progress >= 1) {
      state.flight.legIndex++; state.flight.progress = 0;
      if (state.flight.legIndex >= state.flight.plan.legs.length - 1) arrive();
    }
  }
  state.floaters.forEach((f) => f.life--);
  state.floaters = state.floaters.filter((f) => f.life > 0);
  drawScene(ctx, state, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
