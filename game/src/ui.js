// Side-panel UI: HUD figures, contract board with countdowns, the ship log
// of what was found, and the 4-line upgrade bay. All numbers the title
// promises are visible here: fuel, hull, credits, cargo, charted, chain.
import { UPGRADE_LINES } from "./config.js";
import { cargoCap, maxHull } from "./ship.js";

const $ = (id) => document.getElementById(id);

export function refreshHud(state) {
  const { ship } = state;
  $("stFuel").textContent = Math.round(ship.fuel);
  $("barFuel").style.width = Math.max(0, Math.min(100, ship.fuel)) + "%";
  $("barFuel").style.background = ship.fuel < 25 ? "#ff8a5e" : "#57d977";
  $("stHull").textContent = Math.round(ship.hull) + "/" + maxHull(ship);
  $("barHull").style.width = Math.max(0, (ship.hull / maxHull(ship)) * 100) + "%";
  $("stCredits").textContent = ship.credits;
  $("stCargo").textContent = ship.cargo + "/" + cargoCap(ship) + (ship.cargoGood ? " " + ship.cargoGood : "");
  const charted = state.world.systems.filter((s) => s.charted).length;
  $("stCharted").textContent = charted + "/28 · ✦" + ship.wondersFound + "/12";
  $("stChain").textContent = state.plan ? "x" + state.plan.chain : "x1";
  renderContracts(state);
  renderUpgrades(state);
}

function renderContracts(state) {
  const el = $("contracts");
  el.innerHTML = state.contracts.map((c) => {
    if (c.done && !c.failed) return `<div class="contract">✅ ${c.label} — paid ${c.reward} cr</div>`;
    if (c.failed) return `<div class="contract">❌ ${c.label} — expired</div>`;
    const urgent = c.jumpsLeft <= 2 ? " ⏰" : "";
    return `<div class="contract">${c.label} · <b>${c.reward} cr</b> · <span class="timer">${c.jumpsLeft} jumps left${urgent}</span></div>`;
  }).join("");
}

function renderUpgrades(state) {
  const el = $("upgrades");
  el.innerHTML = UPGRADE_LINES.map((u) => {
    const tier = state.ship.upgrades[u.id];
    const pips = "●".repeat(tier) + "○".repeat(3 - tier);
    const next = tier < 3 ? `${u.costs[tier]} cr` : "MAX";
    return `<div class="upg"><span>${u.icon} <b>${u.name}</b> <span class="pips">${pips}</span><br><small>${u.desc}</small></span><button data-upg="${u.id}" ${tier >= 3 || state.ship.credits < u.costs[tier] ? "disabled" : ""}>${next}</button></div>`;
  }).join("");
  el.querySelectorAll("button[data-upg]").forEach((b) => {
    b.addEventListener("click", () => state.onUpgrade && state.onUpgrade(b.dataset.upg));
  });
}

export function pushLog(state, text, cls = "") {
  state.logLines.unshift({ text, cls });
  state.logLines = state.logLines.slice(0, 6);
  $("log").innerHTML = state.logLines.map((l) => `<div class="${l.cls}">${l.text}</div>`).join("");
}

export function setBanner(title, text) {
  $("bannerTitle").textContent = title;
  $("bannerText").textContent = text;
}

export function showOverlay(title, html, btnLabel, onClick) {
  $("ovTitle").textContent = title;
  $("ovText").innerHTML = html;
  const btn = $("ovBtn");
  btn.textContent = btnLabel;
  btn.onclick = () => { hideOverlay(); onClick && onClick(); };
  $("overlay").style.display = "flex";
}
export function hideOverlay() { $("overlay").style.display = "none"; }

export function addFloater(state, text, color = "#8df0a8") {
  state.floaters.push({ text, color, life: 110 });
  state.floaters = state.floaters.slice(-3);
}
