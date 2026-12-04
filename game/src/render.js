// render.js — all canvas drawing: starfield, HUD, star map with slingshot arcs,
// system view, shipyard, discovery log and settlement. Buttons register hit
// rectangles into state.buttons for main.js to dispatch clicks.

import { RESOURCES, resourceById, siteById } from './world.js';
import { UPGRADES, cargoCap, cargoUsed, cheapestPath, jumpCost, routeBetween } from './sim.js';

export const W = 1280, H = 800;
const PANEL_X = 872;

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, fill) {
  rr(ctx, x, y, w, h, 10);
  ctx.fillStyle = fill || 'rgba(10,16,34,0.88)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,170,255,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, str, x, y, size, color, align, weight) {
  ctx.font = (weight || '600') + ' ' + size + 'px system-ui, sans-serif';
  ctx.fillStyle = color;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function wrap(ctx, str, x, y, maxW, size, color, lh) {
  ctx.font = '500 ' + size + 'px system-ui, sans-serif';
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const words = str.split(' ');
  let line = '', yy = y;
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width > maxW && line) { ctx.fillText(line, x, yy); yy += lh; line = w; }
    else line = test;
  }
  if (line) ctx.fillText(line, x, yy);
  return yy + lh;
}

function bar(ctx, x, y, w, h, frac, color, label, value) {
  rr(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.fill();
  const fw = Math.max(0, Math.min(1, frac)) * w;
  if (fw > 2) { rr(ctx, x, y, fw, h, h / 2); ctx.fillStyle = color; ctx.fill(); }
  text(ctx, label, x + 7, y + h / 2 + 1, 11, '#0a1020', 'left', '900');
  text(ctx, label, x + 6, y + h / 2, 11, '#ffffff', 'left', '900');
  text(ctx, value, x + w - 6, y + h / 2 + 1, 12, '#ffffff', 'right', '800');
}

function button(state, ctx, x, y, w, h, label, action, color, enabled) {
  const on = enabled !== false;
  rr(ctx, x, y, w, h, 8);
  ctx.fillStyle = on ? (color || '#1d4ed8') : 'rgba(90,100,120,0.5)';
  ctx.fill();
  ctx.strokeStyle = on ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.15)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, 14, on ? '#ffffff' : '#9aa4b5', 'center', '800');
  if (on) state.buttons.push({ x, y, w, h, action });
}

function drawBackground(ctx, state) {
  const g = ctx.createRadialGradient(430, 400, 60, 430, 400, 720);
  g.addColorStop(0, '#0b1230');
  g.addColorStop(0.55, '#070b1e');
  g.addColorStop(1, '#03040a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // Deterministic starfield (seeded by index, stable across frames).
  for (let i = 0; i < 220; i++) {
    const sx = ((i * 7919) % 1280) + ((i * 31) % 7);
    const sy = ((i * 104729) % 800) + ((i * 17) % 5);
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(state.tick * 0.02 + i));
    ctx.globalAlpha = tw * 0.8;
    ctx.fillStyle = i % 9 === 0 ? '#bcd4ff' : '#ffffff';
    const r = i % 23 === 0 ? 1.8 : 1;
    ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Nebula tints per view (triple-signal state colours, LESSONS #5).
  const tint = { map: 'rgba(70,110,255,0.07)', system: 'rgba(255,160,60,0.07)', yard: 'rgba(160,90,255,0.08)', log: 'rgba(60,255,190,0.06)' }[state.view];
  ctx.fillStyle = tint;
  ctx.beginPath(); ctx.ellipse(300, 220, 340, 150, 0.4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(640, 620, 300, 130, -0.3, 0, Math.PI * 2); ctx.fill();
}

function drawHud(state, ctx) {
  panel(ctx, 0, 0, W, 66, 'rgba(6,10,24,0.95)');
  text(ctx, 'SLINGSHOT ATLAS', 16, 22, 21, '#ffffff', 'left', '900');
  text(ctx, '28 star systems · gravity-slingshot routes · scan-and-log discovery', 16, 46, 12, '#8fb4ff', 'left', '600');
  bar(ctx, 470, 10, 190, 20, state.fuel / state.fuelMax, '#ffb84d', 'FUEL', Math.round(state.fuel) + '');
  bar(ctx, 470, 36, 190, 20, state.oxygen / state.oxygenMax, '#6affd8', 'OXYGEN', Math.round(state.oxygen) + '');
  bar(ctx, 672, 10, 170, 20, state.hull / 100, state.hull > 35 ? '#7dff9a' : '#ff5d6a', 'HULL', Math.round(state.hull) + '');
  text(ctx, '⬢ ' + state.credits + ' credits', 672, 46, 15, '#ffd76a', 'left', '800');
  text(ctx, 'SCORE ' + state.score, 1000, 22, 19, '#ffffff', 'left', '900');
  text(ctx, 'Expedition ' + state.expedition + ' · Banked ' + state.banked + ' · Discovered ' + state.discoveries + '/27', 1000, 46, 12, '#8fb4ff', 'left', '600');
  // View tabs (colour + icon + label per state).
  const tabs = [
    { id: 'map', label: '✦ STAR MAP', color: '#3b82f6' },
    { id: 'system', label: '◉ SYSTEM', color: '#f59e0b' },
    { id: 'yard', label: '⬡ SHIPYARD', color: '#a855f7' },
    { id: 'log', label: '✎ LOG & SETTLE', color: '#10b981' },
  ];
  let tx = 16;
  for (const t of tabs) {
    const active = state.view === t.id;
    rr(ctx, tx, 74, 150, 30, 8);
    ctx.fillStyle = active ? t.color : 'rgba(20,28,52,0.9)';
    ctx.fill();
    ctx.strokeStyle = t.color; ctx.lineWidth = 1.5; ctx.stroke();
    text(ctx, t.label, tx + 75, 90, 13, active ? '#ffffff' : '#c9d8ff', 'center', '800');
    state.buttons.push({ x: tx, y: 74, w: 150, h: 30, action: { type: 'view', view: t.id } });
    tx += 160;
  }
  if (state.banner) {
    rr(ctx, 640, 74, 220, 30, 8);
    ctx.fillStyle = state.banner.color;
    ctx.fill();
    text(ctx, state.banner.text, 750, 90, 12, '#0a1020', 'center', '900');
  }
}

function drawShip(ctx, x, y, angle, scale, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  ctx.fillStyle = color || '#ffffff';
  ctx.beginPath();
  ctx.moveTo(12, 0); ctx.lineTo(-8, 7); ctx.lineTo(-4, 0); ctx.lineTo(-8, -7); ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#6affd8';
  ctx.beginPath(); ctx.arc(2, 0, 2.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffb84d';
  ctx.beginPath(); ctx.moveTo(-8, 3); ctx.lineTo(-14, 0); ctx.lineTo(-8, -3); ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawMap(state, ctx) {
  // Routes first: plain lanes dim, slingshot lanes bright cyan arcs.
  for (const r of state.routes) {
    const a = state.systems[r.a], b = state.systems[r.b];
    const slung = r.sling !== null && r.sling !== undefined;
    ctx.beginPath();
    if (slung) {
      const c = state.systems[r.sling];
      const mx = (a.x + b.x) / 2 + (c.x - (a.x + b.x) / 2) * 0.55;
      const my = (a.y + b.y) / 2 + (c.y - (a.y + b.y) / 2) * 0.55;
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(mx, my, b.x, b.y);
      ctx.strokeStyle = 'rgba(106,255,216,0.55)';
      ctx.lineWidth = 2;
    } else {
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.strokeStyle = 'rgba(120,150,220,0.20)';
      ctx.lineWidth = 1;
    }
    ctx.stroke();
  }
  // Planned route preview (cheapest slingshot chain).
  const plan = state.selected !== state.at ? cheapestPath(state, state.at, state.selected) : null;
  if (plan) {
    ctx.strokeStyle = '#ffd76a';
    ctx.lineWidth = 3;
    let from = state.systems[state.at];
    for (const hop of plan.hops) {
      const to = state.systems[hop.to];
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      if (hop.route.sling !== null && hop.route.sling !== undefined) {
        const c = state.systems[hop.route.sling];
        ctx.quadraticCurveTo((from.x + to.x) / 2 + (c.x - (from.x + to.x) / 2) * 0.55, (from.y + to.y) / 2 + (c.y - (from.y + to.y) / 2) * 0.55, to.x, to.y);
      } else ctx.lineTo(to.x, to.y);
      ctx.stroke();
      const lx = (from.x + to.x) / 2, ly = (from.y + to.y) / 2 - 10;
      rr(ctx, lx - 16, ly - 9, 32, 18, 5);
      ctx.fillStyle = 'rgba(6,10,24,0.85)';
      ctx.fill();
      text(ctx, hop.cost + 'F', lx, ly + 1, 12, '#ffd76a', 'center', '900');
      from = to;
    }
  }
  // Systems.
  for (const s of state.systems) {
    const glow = ctx.createRadialGradient(s.x, s.y, 1, s.x, s.y, s.starSize * 3.4);
    glow.addColorStop(0, s.glow);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = s.discovered ? 0.85 : 0.4;
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(s.x, s.y, s.starSize * 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = s.color;
    ctx.beginPath(); ctx.arc(s.x, s.y, s.starSize, 0, Math.PI * 2); ctx.fill();
    if (s.storm && s.discovered) {
      ctx.strokeStyle = '#ff5d6a'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.starSize + 5 + Math.sin(state.tick * 0.1) * 1.5, 0, Math.PI * 2); ctx.stroke();
      text(ctx, '⚠', s.x + s.starSize + 8, s.y - 6, 13, '#ff5d6a', 'center', '900');
    }
    if (s.id === state.selected) {
      ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.starSize + 9, 0, Math.PI * 2); ctx.stroke();
    }
    if (s.id === 0) text(ctx, '⌂ HOMEPORT', s.x, s.y + s.starSize + 14, 12, '#6affd8', 'center', '900');
    else if (s.discovered) text(ctx, s.name, s.x, s.y + s.starSize + 13, 11, '#dbe7ff', 'center', '700');
    else text(ctx, '?', s.x, s.y + s.starSize + 13, 12, '#5f729e', 'center', '800');
    state.buttons.push({ x: s.x - 16, y: s.y - 16, w: 32, h: 32, action: { type: 'select', id: s.id } });
  }
  // Ship at current system, nose toward selection.
  const cur = state.systems[state.at], sel = state.systems[state.selected];
  drawShip(ctx, cur.x + 14, cur.y - 14, Math.atan2(sel.y - cur.y, sel.x - cur.x), 1.15);
  text(ctx, 'YOUR SHIP', cur.x + 14, cur.y - 32, 10, '#ffffff', 'center', '900');
  // Legend (anti-overlap: fixed rows, big type).
  panel(ctx, 16, 640, 330, 144);
  text(ctx, 'HOW TO FLY', 30, 662, 14, '#ffd76a', 'left', '900');
  text(ctx, 'Cyan arcs = gravity-slingshot lanes (fuel ×0.42)', 30, 686, 13, '#c9d8ff', 'left', '600');
  text(ctx, 'Click a star, then JUMP. Chain slingshots to the rim.', 30, 708, 13, '#c9d8ff', 'left', '600');
  text(ctx, 'Rim systems pay more. ⚠ = solar storm (shield up!).', 30, 730, 13, '#c9d8ff', 'left', '600');
  text(ctx, 'Return ⌂ Homeport to settle the expedition.', 30, 752, 13, '#c9d8ff', 'left', '600');
  text(ctx, 'Slingshots flown: ' + state.slingshots + ' · Jumps: ' + state.jumps, 30, 772, 12, '#8fb4ff', 'left', '700');
}

function drawRightPanel(state, ctx) {
  panel(ctx, PANEL_X, 112, W - PANEL_X - 12, 672);
  const sys = state.systems[state.view === 'system' ? state.at : state.selected];
  let y = 140;
  text(ctx, (sys.id === state.at ? '◉ YOU ARE HERE — ' : 'TARGET — ') + sys.name.toUpperCase(), PANEL_X + 18, y, 19, '#ffffff', 'left', '900');
  y += 26;
  text(ctx, sys.starClass + '-class star · depth ' + sys.depth + '/10 · ' + sys.planets.length + ' planets' + (sys.storm ? ' · ⚠ SOLAR STORM' : ''), PANEL_X + 18, y, 13, sys.storm ? '#ff8c7a' : '#8fb4ff', 'left', '700');
  y += 24;
  for (const p of sys.planets) {
    const site = siteById(p.site);
    text(ctx, (p.scanned ? site.icon : '?') + ' ' + p.name, PANEL_X + 18, y, 13, '#dbe7ff', 'left', '700');
    text(ctx, p.scanned ? site.name + ' · richness ' + p.richness + (p.harvested ? ' · harvested' : '') : 'unscanned — scan to reveal', PANEL_X + 36, y + 16, 11, p.scanned ? site.color : '#7d8fb3', 'left', '600');
    y += 36;
  }
  y += 6;
  if (state.selected !== state.at) {
    const plan = cheapestPath(state, state.at, state.selected);
    if (plan) {
      text(ctx, 'ROUTE: ' + plan.hops.length + ' hop' + (plan.hops.length > 1 ? 's' : '') + ' · ' + plan.total + ' fuel · ' + plan.slings + ' slingshot' + (plan.slings === 1 ? '' : 's'), PANEL_X + 18, y, 14, '#ffd76a', 'left', '900');
      y += 22;
      text(ctx, 'Next hop costs ' + plan.hops[0].cost + ' fuel' + (plan.hops[0].route.sling !== null && plan.hops[0].route.sling !== undefined ? ' (slingshot!)' : ''), PANEL_X + 18, y, 12, '#c9d8ff', 'left', '600');
      y += 26;
      button(state, ctx, PANEL_X + 18, y, 170, 38, '➤ JUMP · ' + plan.hops[0].cost + ' fuel', { type: 'jump' }, '#b45309', state.fuel >= plan.hops[0].cost);
      button(state, ctx, PANEL_X + 198, y, 170, 38, '◉ OPEN SYSTEM', { type: 'view', view: 'system' }, '#1d4ed8', state.at === state.selected);
      y += 52;
    }
  } else {
    button(state, ctx, PANEL_X + 18, y, 170, 38, '◉ OPEN SYSTEM', { type: 'view', view: 'system' }, '#1d4ed8', true);
    if (state.at === 0) button(state, ctx, PANEL_X + 198, y, 170, 38, '✎ SETTLE', { type: 'view', view: 'log' }, '#059669', true);
    y += 52;
  }
  if (state.stranded) {
    button(state, ctx, PANEL_X + 18, y, 350, 38, '✚ EMERGENCY RESCUE (half credits)', { type: 'rescue' }, '#dc2626', true);
    y += 52;
  }
  // Cargo strip.
  text(ctx, 'CARGO ' + cargoUsed(state) + '/' + cargoCap(state), PANEL_X + 18, y, 14, '#ffd76a', 'left', '900');
  y += 22;
  let cx = PANEL_X + 18;
  for (const r of RESOURCES) {
    text(ctx, r.icon + ' ' + state.cargo[r.id], cx, y, 15, r.color, 'left', '900');
    cx += 72;
  }
  y += 28;
  // Contracts.
  text(ctx, 'CONTRACTS', PANEL_X + 18, y, 14, '#ffd76a', 'left', '900');
  y += 22;
  for (const c of state.contracts) {
    const res = resourceById(c.res);
    const here = state.at === c.dest;
    text(ctx, (c.done ? '✓ ' : '▸ ') + 'Deliver ' + c.qty + ' ' + res.icon + ' to ' + c.destName + ' → ' + c.reward + 'cr', PANEL_X + 18, y, 12, c.done ? '#5f729e' : here ? '#7dff9a' : '#c9d8ff', 'left', '700');
    if (!c.done && here) button(state, ctx, PANEL_X + 270, y - 11, 98, 22, 'DELIVER', { type: 'deliver', id: c.id }, '#059669', state.cargo[c.res] >= c.qty);
    y += 24;
  }
  y += 8;
  // Mini discovery log (latest entries, fixed rows — no overlap).
  text(ctx, 'DISCOVERY LOG', PANEL_X + 18, y, 14, '#ffd76a', 'left', '900');
  y += 20;
  const colors = { discover: '#ffd76a', sling: '#6affd8', danger: '#ff8c7a', trade: '#7dff9a', harvest: '#a7f3d0', scan: '#8fe3ff', event: '#e08fff', upgrade: '#c4b5fd', settle: '#ffffff', info: '#c9d8ff' };
  for (const e of state.log.slice(0, 6)) {
    y = wrap(ctx, '• ' + e.text, PANEL_X + 18, y, 356, 11.5, colors[e.kind] || '#c9d8ff', 15);
    y += 3;
    if (y > 762) break;
  }
}

function drawSystem(state, ctx) {
  const sys = state.systems[state.at];
  const cx = 430, cy = 440;
  // Star with corona.
  const glow = ctx.createRadialGradient(cx, cy, 4, cx, cy, 120);
  glow.addColorStop(0, sys.glow);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(cx, cy, 120, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = sys.color;
  ctx.beginPath(); ctx.arc(cx, cy, 26, 0, Math.PI * 2); ctx.fill();
  text(ctx, sys.name.toUpperCase() + ' · ' + sys.starClass + '-CLASS', cx, cy + 48, 16, '#ffffff', 'center', '900');
  if (sys.storm) text(ctx, '⚠ SOLAR STORM ACTIVE — shield ' + (state.upgrades.shield >= 2 ? 'holding' : 'recommended'), cx, cy + 70, 13, '#ff8c7a', 'center', '800');
  // Orbiting planets with site cards.
  sys.planets.forEach((p, i) => {
    const site = siteById(p.site);
    ctx.strokeStyle = 'rgba(140,170,230,0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(cx, cy, p.orbit + 40, 0, Math.PI * 2); ctx.stroke();
    const ang = p.angle + state.tick * 0.002 * (i + 1);
    const px = cx + Math.cos(ang) * (p.orbit + 40);
    const py = cy + Math.sin(ang) * (p.orbit + 40) * 0.78;
    const pg = ctx.createRadialGradient(px - 3, py - 3, 1, px, py, p.size + 4);
    pg.addColorStop(0, '#ffffff');
    pg.addColorStop(0.35, site.color);
    pg.addColorStop(1, '#101a33');
    ctx.fillStyle = p.scanned ? pg : '#3a4763';
    ctx.beginPath(); ctx.arc(px, py, p.size, 0, Math.PI * 2); ctx.fill();
    text(ctx, p.scanned ? site.icon : '?', px, py + 1, 13, p.scanned ? '#0a1020' : '#c9d8ff', 'center', '900');
    // Site card under the planet (fixed offset rows keep text readable).
    const cardY = 690;
    const cardX = 40 + i * 272;
    panel(ctx, cardX, cardY, 256, 96, 'rgba(12,18,40,0.95)');
    text(ctx, site.icon + ' ' + p.name, cardX + 12, cardY + 18, 13, '#ffffff', 'left', '900');
    if (p.scanned) {
      text(ctx, site.name + ' · richness ' + p.richness + (site.res ? ' · yields ' + resourceById(site.res).name : ''), cardX + 12, cardY + 38, 11.5, site.color, 'left', '700');
      text(ctx, p.harvested ? 'Harvested — nothing left here.' : site.verb + ' to collect.', cardX + 12, cardY + 56, 11.5, '#c9d8ff', 'left', '600');
      button(state, ctx, cardX + 12, cardY + 64, 150, 26, site.verb.toUpperCase(), { type: 'harvest', planet: i }, '#b45309', !p.harvested);
    } else {
      text(ctx, 'Unscanned world — scan to reveal.', cardX + 12, cardY + 38, 11.5, '#8fb4ff', 'left', '600');
      text(ctx, 'Scan cost: ' + Math.max(1, 4 - state.upgrades.scanner) + ' oxygen', cardX + 12, cardY + 56, 11.5, '#c9d8ff', 'left', '600');
      button(state, ctx, cardX + 12, cardY + 64, 150, 26, '◎ SCAN PLANET', { type: 'scan', planet: i }, '#1d4ed8', true);
    }
  });
  // Ship in orbit.
  const sa = state.tick * 0.004;
  drawShip(ctx, cx + Math.cos(sa) * 95, cy + Math.sin(sa) * 74, sa + Math.PI / 2, 1.2);
  text(ctx, 'ORBITING — pick a site card below', cx, 150, 14, '#ffd76a', 'center', '900');
  text(ctx, 'Fuel ' + Math.round(state.fuel) + ' · Oxygen ' + Math.round(state.oxygen) + ' · Hull ' + Math.round(state.hull) + ' · Cargo ' + cargoUsed(state) + '/' + cargoCap(state), cx, 172, 13, '#c9d8ff', 'center', '700');
}

function drawYard(state, ctx) {
  text(ctx, 'SHIPYARD — 4 UPGRADE LINES', 430, 140, 24, '#ffffff', 'center', '900');
  text(ctx, 'Credits: ' + state.credits + ' · Earn more from trade stations, contracts and distress rescues.', 430, 168, 14, '#ffd76a', 'center', '700');
  UPGRADES.forEach((up, i) => {
    const x = 40 + (i % 2) * 420;
    const y = 200 + Math.floor(i / 2) * 240;
    panel(ctx, x, y, 400, 216, 'rgba(16,12,36,0.95)');
    text(ctx, up.icon + ' ' + up.name.toUpperCase(), x + 20, y + 30, 19, up.color, 'left', '900');
    text(ctx, 'Current: ' + up.tiers[state.upgrades[up.id]], x + 380, y + 30, 14, '#ffffff', 'right', '800');
    wrap(ctx, up.desc, x + 20, y + 62, 360, 13, '#c9d8ff', 18);
    // Tier pips.
    for (let t = 0; t < 4; t++) {
      const px = x + 20 + t * 92;
      rr(ctx, px, y + 108, 82, 34, 8);
      ctx.fillStyle = t <= state.upgrades[up.id] ? up.color : 'rgba(255,255,255,0.08)';
      ctx.fill();
      text(ctx, up.tiers[t], px + 41, y + 126, 13, t <= state.upgrades[up.id] ? '#0a1020' : '#7d8fb3', 'center', '900');
    }
    const tier = state.upgrades[up.id];
    if (tier < 3) {
      button(state, ctx, x + 20, y + 160, 200, 38, '⬆ UPGRADE — ' + up.cost[tier + 1] + 'cr', { type: 'upgrade', id: up.id }, '#7c3aed', state.credits >= up.cost[tier + 1]);
      text(ctx, 'Next: ' + up.tiers[tier + 1], x + 236, y + 180, 13, '#c9d8ff', 'left', '700');
    } else {
      text(ctx, '★ MAXED OUT', x + 20, y + 180, 16, '#ffd76a', 'left', '900');
    }
  });
  text(ctx, 'Engine + Shield make rim runs survivable; Scanner + Cargo make them profitable.', 430, 712, 13, '#8fb4ff', 'center', '600');
  text(ctx, 'Tip: chain slingshot lanes (cyan arcs) so the engine discount stacks with gravity.', 430, 734, 13, '#8fb4ff', 'center', '600');
}

function drawLog(state, ctx) {
  text(ctx, 'DISCOVERY LOG & CODEX', 430, 138, 24, '#ffffff', 'center', '900');
  // Codex grid: every system, discovered or not.
  panel(ctx, 24, 162, 812, 300, 'rgba(8,20,20,0.95)');
  text(ctx, 'CODEX — ' + state.discoveries + '/27 systems charted · ' + state.systems.reduce((a, s) => a + s.planets.filter((p) => p.scanned).length, 0) + ' planets scanned', 44, 186, 14, '#6affd8', 'left', '900');
  state.systems.forEach((s, i) => {
    const gx = 44 + (i % 7) * 112;
    const gy = 212 + Math.floor(i / 7) * 60;
    rr(ctx, gx, gy, 104, 52, 8);
    ctx.fillStyle = s.discovered ? 'rgba(16,60,48,0.95)' : 'rgba(24,30,48,0.9)';
    ctx.fill();
    ctx.strokeStyle = s.discovered ? '#10b981' : 'rgba(120,150,220,0.3)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = s.color;
    ctx.beginPath(); ctx.arc(gx + 14, gy + 16, 5, 0, Math.PI * 2); ctx.fill();
    text(ctx, s.discovered ? s.name : '???', gx + 24, gy + 17, 11.5, s.discovered ? '#ffffff' : '#5f729e', 'left', '800');
    text(ctx, s.discovered ? s.planets.map((p) => p.scanned ? siteById(p.site).icon : '·').join(' ') : 'uncharted', gx + 10, gy + 38, 11, s.discovered ? '#a7f3d0' : '#5f729e', 'left', '700');
  });
  // Full log.
  panel(ctx, 24, 476, 480, 308, 'rgba(8,16,28,0.95)');
  text(ctx, 'EXPEDITION LOG', 44, 498, 14, '#ffd76a', 'left', '900');
  const colors = { discover: '#ffd76a', sling: '#6affd8', danger: '#ff8c7a', trade: '#7dff9a', harvest: '#a7f3d0', scan: '#8fe3ff', event: '#e08fff', upgrade: '#c4b5fd', settle: '#ffffff', info: '#c9d8ff' };
  let ly = 522;
  for (const e of state.log.slice(0, 10)) {
    ly = wrap(ctx, '• ' + e.text, 44, ly, 444, 11.5, colors[e.kind] || '#c9d8ff', 15);
    ly += 4;
    if (ly > 768) break;
  }
  // Settlement panel.
  panel(ctx, 520, 476, 316, 308, 'rgba(20,16,8,0.97)');
  text(ctx, 'EXPEDITION SETTLEMENT', 540, 498, 15, '#ffd76a', 'left', '900');
  let sy = 528;
  const rows = [
    ['Discovery & action score', state.score],
    ['Discoveries charted', state.discoveries + ' × 15'],
    ['Slingshots flown', state.slingshots + ' × 10'],
    ['Contracts delivered', state.contracts.filter((c) => c.done).length + ' × 40'],
    ['Cargo value on board', Object.keys(state.cargo).reduce((a, r) => a + state.cargo[r] * resourceById(r).price, 0)],
    ['Banked total (incl. this expedition)', state.banked],
  ];
  for (const [k, v] of rows) {
    text(ctx, k, 540, sy, 12.5, '#c9d8ff', 'left', '600');
    text(ctx, '' + v, 816, sy, 13, '#ffffff', 'right', '900');
    sy += 24;
  }
  if (state.settled && state.lastSettlement) {
    text(ctx, 'SETTLED: +' + state.lastSettlement.total + ' PTS', 678, sy + 8, 19, '#7dff9a', 'center', '900');
    button(state, ctx, 560, sy + 30, 236, 40, '➤ NEXT EXPEDITION', { type: 'next' }, '#059669', true);
  } else if (state.at === 0) {
    button(state, ctx, 560, sy + 16, 236, 40, '✎ SETTLE EXPEDITION', { type: 'settle' }, '#b45309', true);
  } else {
    text(ctx, 'Return to ⌂ Homeport to settle.', 678, sy + 20, 13, '#ff8c7a', 'center', '800');
    button(state, ctx, 560, sy + 38, 236, 36, '✦ PLOT COURSE HOME', { type: 'select', id: 0 }, '#1d4ed8', true);
  }
}

export function draw(state, ctx) {
  state.buttons = [];
  drawBackground(ctx, state);
  if (state.view === 'map') drawMap(state, ctx);
  else if (state.view === 'system') drawSystem(state, ctx);
  else if (state.view === 'yard') drawYard(state, ctx);
  else drawLog(state, ctx);
  drawRightPanel(state, ctx);
  drawHud(state, ctx);
  if (state.toast) {
    rr(ctx, 300, 752, 560, 36, 9);
    ctx.fillStyle = 'rgba(220,38,38,0.92)';
    ctx.fill();
    text(ctx, state.toast, 580, 771, 14, '#ffffff', 'center', '800');
  }
}
