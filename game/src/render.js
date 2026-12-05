// Canvas rendering: star map, slingshot chain arcs, storm cell, beacons,
// the ship with visible thrust and drift, and the discovery atlas view.
import { MAP_W, MAP_H, SYSTEM_COUNT } from "./config.js";
import { arcControl, arcPoint } from "./ship.js";
import { makeRng } from "./rng.js";

const bgStars = (() => {
  const rng = makeRng(777);
  return Array.from({ length: 260 }, () => ({ x: rng() * MAP_W, y: rng() * MAP_H, r: 0.6 + rng() * 1.6, a: 0.25 + rng() * 0.75 }));
})();

export function drawScene(ctx, state, t) {
  if (state.view === "atlas") { drawAtlas(ctx, state); return; }
  drawSpace(ctx, t);
  drawStorm(ctx, state, t);
  drawRoutePreview(ctx, state, t);
  drawSystems(ctx, state, t);
  drawConvoy(ctx, state, t);
  drawShip(ctx, state, t);
  drawFloaters(ctx, state);
  drawMapCaption(ctx, state);
}

function drawSpace(ctx, t) {
  const g = ctx.createRadialGradient(440, 380, 60, 440, 380, 640);
  g.addColorStop(0, "#101c3f"); g.addColorStop(0.55, "#0a1128"); g.addColorStop(1, "#05070f");
  ctx.fillStyle = g; ctx.fillRect(0, 0, MAP_W, MAP_H);
  // Nebula washes so regions read as places, not dots on black.
  const neb = [["#3b2a6b", 210, 210, 190], ["#173a5e", 690, 520, 220], ["#5e2438", 640, 160, 150], ["#14453a", 180, 560, 170]];
  for (const [c, x, y, r] of neb) {
    const ng = ctx.createRadialGradient(x, y, 4, x, y, r);
    ng.addColorStop(0, c + "55"); ng.addColorStop(1, c + "00");
    ctx.fillStyle = ng; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  }
  for (const s of bgStars) {
    ctx.globalAlpha = s.a * (0.75 + 0.25 * Math.sin(t / 900 + s.x));
    ctx.fillStyle = "#dbeaff"; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawStorm(ctx, state, t) {
  const st = state.world.storm;
  const g = ctx.createRadialGradient(st.x, st.y, 6, st.x, st.y, st.r);
  g.addColorStop(0, "rgba(255,150,40,0.5)"); g.addColorStop(0.6, "rgba(255,90,40,0.28)"); g.addColorStop(1, "rgba(255,80,40,0)");
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, 7); ctx.fill();
  ctx.strokeStyle = "rgba(255,170,60,0.85)"; ctx.lineWidth = 2; ctx.setLineDash([8, 6]);
  ctx.beginPath(); ctx.arc(st.x, st.y, st.r * 0.72, t / 1400, t / 1400 + 5.2); ctx.stroke(); ctx.setLineDash([]);
  ctx.font = "26px sans-serif"; ctx.textAlign = "center";
  ctx.fillText("☀", st.x, st.y + 9);
  ctx.font = "bold 13px sans-serif"; ctx.fillStyle = "#ffb35e";
  ctx.fillText("SOLAR STORM", st.x, st.y + st.r * 0.72 + 18);
}

function drawSystems(ctx, state, t) {
  const { world, ship } = state;
  for (const s of world.systems) {
    const isHere = s.id === ship.at, isSel = s.id === state.selected;
    // Orbit rings + planets make each system read as a place.
    ctx.strokeStyle = "rgba(140,180,240,0.35)"; ctx.lineWidth = 1;
    for (let p = 0; p < s.planets; p++) {
      const rr = s.starSize + 7 + p * 6;
      ctx.beginPath(); ctx.arc(s.x, s.y, rr, 0, 7); ctx.stroke();
      const a = t / (2400 + p * 900) + p * 2.1 + s.id;
      ctx.fillStyle = ["#7fd4ff", "#ffb35e", "#a8f0c8", "#ff9ad5"][p % 4];
      ctx.beginPath(); ctx.arc(s.x + Math.cos(a) * rr, s.y + Math.sin(a) * rr, 2.6, 0, 7); ctx.fill();
    }
    const glow = ctx.createRadialGradient(s.x, s.y, 1, s.x, s.y, s.starSize * 3.2);
    glow.addColorStop(0, s.starColor); glow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(s.x, s.y, s.starSize * 3.2, 0, 7); ctx.fill();
    ctx.fillStyle = s.starColor; ctx.beginPath(); ctx.arc(s.x, s.y, s.starSize * 0.62, 0, 7); ctx.fill();
    ctx.font = "15px sans-serif"; ctx.textAlign = "center";
    ctx.fillText(s.site.icon, s.x + s.starSize + 12, s.y - s.starSize - 4);
    if (s.distress) {
      const pulse = 12 + 5 * Math.sin(t / 220);
      ctx.strokeStyle = "#ff5a5a"; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(s.x, s.y, pulse + 8, 0, 7); ctx.stroke();
      ctx.font = "bold 12px sans-serif"; ctx.fillStyle = "#ff8a8a";
      ctx.fillText("🆘 SOS", s.x, s.y - 26);
    }
    if (isSel) {
      ctx.strokeStyle = "#ffd75e"; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.starSize + 16, 0, 7); ctx.stroke();
    }
    ctx.font = (isHere || isSel ? "bold " : "") + "12px sans-serif";
    ctx.fillStyle = s.charted ? "#e8f2ff" : "#7fa5d4";
    ctx.fillText(s.charted ? s.name : s.name + " ?", s.x, s.y + s.starSize + 22);
  }
}

// The signature visual: chained slingshot arcs bending past intermediate
// stars, with per-leg fuel tags and a big CHAIN badge.
function drawRoutePreview(ctx, state, t) {
  const plan = state.plan;
  if (!plan || plan.legs.length < 2) return;
  for (let i = 1; i < plan.legs.length; i++) {
    const a = plan.legs[i - 1], b = plan.legs[i];
    const c = arcControl(a, plan.mids[Math.min(i - 1, plan.mids.length - 1)] || b, b);
    const trace = () => {
      ctx.beginPath(); ctx.moveTo(a.x, a.y);
      for (let k = 1; k <= 28; k++) { const p = arcPoint(a, c, b, k / 28); ctx.lineTo(p.x, p.y); }
    };
    // Glow underlay first so the chain reads at contact-sheet size.
    ctx.lineWidth = 9; ctx.strokeStyle = plan.stormRisk ? "rgba(255,138,94,0.3)" : "rgba(87,230,168,0.3)";
    trace(); ctx.stroke();
    ctx.lineWidth = 3.5; ctx.strokeStyle = plan.stormRisk ? "#ffb35e" : "#57e6a8";
    ctx.setLineDash([10, 5]); ctx.lineDashOffset = -t / 40;
    trace(); ctx.stroke(); ctx.setLineDash([]);
    // Fuel tag at leg midpoint.
    const mid = arcPoint(a, c, b, 0.5);
    const legCost = Math.round(plan.fuelCost / (plan.legs.length - 1));
    ctx.font = "bold 12px sans-serif"; ctx.textAlign = "center";
    ctx.fillStyle = "rgba(6,12,26,0.85)";
    const label = `⛽${legCost}`;
    ctx.fillRect(mid.x - 22, mid.y - 22, 44, 17);
    ctx.fillStyle = "#8df0a8"; ctx.fillText(label, mid.x, mid.y - 9);
    if (plan.mids.includes(b)) {
      ctx.font = "bold 13px sans-serif"; ctx.fillStyle = "#ffd75e";
      ctx.fillText("↩ SLING", b.x, b.y - b.starSize - 24);
    }
  }
  // Chain badge, bottom-centre of the map where the sector is emptiest.
  const bx = 330, by = MAP_H - 92;
  ctx.fillStyle = "rgba(8,16,34,0.92)"; ctx.strokeStyle = "#ffd75e"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(bx, by, 330, 80, 10); ctx.fill(); ctx.stroke();
  ctx.textAlign = "left"; ctx.fillStyle = "#ffd75e";
  ctx.font = "bold 20px sans-serif";
  ctx.fillText(`🔗 SLINGSHOT CHAIN x${plan.chain}`, bx + 14, by + 28);
  ctx.font = "bold 14px sans-serif"; ctx.fillStyle = "#8df0a8";
  ctx.fillText(`Fuel ${plan.fuelCost} (direct ${plan.directCost}) · saves ${plan.saved} ⛽`, bx + 14, by + 50);
  ctx.fillStyle = "#9fc3ee"; ctx.font = "13px sans-serif";
  ctx.fillText(`Scan finds x${plan.scanBonus.toFixed(2)}${plan.stormRisk ? " · ⚠ storm on route!" : ""}`, bx + 14, by + 69);
}

function drawConvoy(ctx, state, t) {
  // A trade convoy crossing the sector: ambient life on the cover frame.
  const x = 180 + ((t / 90) % 560), y = 470 + Math.sin(t / 700) * 14;
  ctx.font = "17px sans-serif"; ctx.textAlign = "center";
  ctx.fillText("🚢", x, y); ctx.fillText("🚢", x - 30, y + 10); ctx.fillText("🚢", x - 58, y - 4);
  ctx.font = "11px sans-serif"; ctx.fillStyle = "#9fc3ee";
  ctx.fillText("trade convoy", x - 28, y + 28);
}

function drawShip(ctx, state, t) {
  const ship = state.ship;
  let x = ship.x, y = ship.y, ang = ship.angle;
  if (state.flight) {
    const f = state.flight;
    const leg = Math.min(f.legIndex, f.plan.legs.length - 2);
    const a = f.plan.legs[leg], b = f.plan.legs[leg + 1];
    const c = arcControl(a, f.plan.mids[Math.min(leg, f.plan.mids.length - 1)] || b, b);
    const p = arcPoint(a, c, b, f.progress);
    const p2 = arcPoint(a, c, b, Math.min(1, f.progress + 0.03));
    x = p.x; y = p.y; ang = Math.atan2(p2.y - p.y, p2.x - p.x);
    // Thrust trail: fading dots behind the ship show drift.
    for (let k = 1; k <= 8; k++) {
      const tp = arcPoint(a, c, b, Math.max(0, f.progress - k * 0.02));
      ctx.globalAlpha = 0.5 - k * 0.05; ctx.fillStyle = "#ffb35e";
      ctx.beginPath(); ctx.arc(tp.x, tp.y, 3.4 - k * 0.3, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
  ctx.fillStyle = "#e8f2ff";
  ctx.beginPath(); ctx.moveTo(15, 0); ctx.lineTo(-9, -8); ctx.lineTo(-5, 0); ctx.lineTo(-9, 8); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#ffd75e"; ctx.beginPath(); ctx.arc(3, 0, 3.4, 0, 7); ctx.fill();
  const flame = 7 + 3 * Math.sin(t / 60);
  ctx.fillStyle = "#ff9a3e"; ctx.beginPath(); ctx.moveTo(-6, -3.4); ctx.lineTo(-6 - flame, 0); ctx.lineTo(-6, 3.4); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.font = "bold 12px sans-serif"; ctx.textAlign = "center"; ctx.fillStyle = "#fff";
  ctx.fillText("YOU", x, y - 20);
}

function drawFloaters(ctx, state) {
  // Floaters stack in fixed slots so labels never overlap (readability).
  ctx.textAlign = "center"; ctx.font = "bold 15px sans-serif";
  state.floaters.forEach((f, i) => {
    const y = 150 + i * 24;
    ctx.globalAlpha = Math.min(1, f.life / 30);
    ctx.fillStyle = "rgba(6,12,26,0.8)";
    const w = ctx.measureText(f.text).width + 18;
    ctx.fillRect(MAP_W / 2 - w / 2, y - 16, w, 22);
    ctx.fillStyle = f.color; ctx.fillText(f.text, MAP_W / 2, y);
  });
  ctx.globalAlpha = 1;
}

function drawMapCaption(ctx, state) {
  const charted = state.world.systems.filter((s) => s.charted).length;
  ctx.textAlign = "right"; ctx.font = "bold 14px sans-serif"; ctx.fillStyle = "#9fc3ee";
  ctx.fillText(`${SYSTEM_COUNT} SYSTEMS · ${charted} CHARTED · DAY ${state.ship.day}`, MAP_W - 14, 26);
}

function drawAtlas(ctx, state) {
  drawSpace(ctx, 0);
  ctx.textAlign = "left"; ctx.fillStyle = "#ffd75e"; ctx.font = "bold 26px sans-serif";
  ctx.fillText("🗺 DISCOVERY ATLAS — 28 STAR SYSTEMS", 26, 48);
  ctx.font = "14px sans-serif"; ctx.fillStyle = "#9fc3ee";
  const charted = state.world.systems.filter((s) => s.charted).length;
  ctx.fillText(`Charted ${charted}/28 · Wonders found ${state.ship.wondersFound}/12 · Goal: chart all 28 and find all 12 wonders`, 26, 72);
  const cols = 7, cw = 118, ch = 152, ox = 26, oy = 92;
  const shortSite = { trade: "Trade", fuel: "Fuel", ruins: "Ruins", colony: "Colony", wonder: "Wonder", mine: "Mine" };
  state.world.systems.forEach((s, i) => {
    const x = ox + (i % cols) * cw, y = oy + Math.floor(i / cols) * ch;
    ctx.fillStyle = s.charted ? "#12244a" : "#0a1128";
    ctx.strokeStyle = s.wonder && s.scanned ? "#ff9ad5" : "#274a78"; ctx.lineWidth = s.wonder && s.scanned ? 2.5 : 1.2;
    ctx.beginPath(); ctx.roundRect(x, y, cw - 8, ch - 10, 9); ctx.fill(); ctx.stroke();
    ctx.fillStyle = s.starColor; ctx.beginPath(); ctx.arc(x + 22, y + 24, 8, 0, 7); ctx.fill();
    ctx.font = "17px sans-serif"; ctx.fillText(s.site.icon, x + 44, y + 30);
    ctx.font = "bold 12.5px sans-serif"; ctx.fillStyle = s.charted ? "#e8f2ff" : "#5f7fa8";
    ctx.fillText(s.charted ? s.name : "— uncharted —", x + 10, y + 54);
    ctx.font = "10.5px sans-serif"; ctx.fillStyle = "#9fc3ee";
    ctx.fillText(s.charted ? `${s.planets} planet${s.planets > 1 ? "s" : ""} · ${shortSite[s.site.kind]}` : "fly here to chart", x + 10, y + 74);
    if (s.wonder) {
      ctx.fillStyle = s.scanned ? "#ff9ad5" : "#5f7fa8"; ctx.font = "bold 10px sans-serif";
      const label = s.scanned ? "✦ " + s.wonder : "✦ wonder hidden";
      ctx.fillText(label.length > 22 ? label.slice(0, 21) + "…" : label, x + 10, y + 94);
    }
    if (s.charted) { ctx.fillStyle = "#8df0a8"; ctx.font = "11px sans-serif"; ctx.fillText("✓ charted", x + 10, y + 114); }
    if (s.id === state.ship.at) { ctx.fillStyle = "#ffd75e"; ctx.font = "bold 11px sans-serif"; ctx.fillText("▲ YOU ARE HERE", x + 10, y + 132); }
  });
  ctx.font = "bold 15px sans-serif"; ctx.fillStyle = "#8df0a8"; ctx.textAlign = "center";
  ctx.fillText("Press M or click the map to return to the star map", MAP_W / 2, MAP_H - 18);
}
