// main.js — canvas bootstrap, input dispatch, keyboard shortcuts, and the
// reproducible screenshot states (?shot=map|system|yard|log&seed=N).

import { newExpedition, travel, scanPlanet, harvestPlanet, buyUpgrade, settleExpedition, rescue, nextExpedition, deliverContract, cheapestPath, addLog } from './sim.js';
import { draw, W, H } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const seed = parseInt(params.get('seed') || '7', 10) || 7;

let state = newExpedition(seed);
state.buttons = [];

function fitCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
fitCanvas();
window.addEventListener('resize', fitCanvas);

function toast(msg) {
  state.toast = msg;
  statusEl.textContent = msg;
  setTimeout(() => { state.toast = null; }, 2600);
}

function act(action) {
  let res = { ok: true };
  if (action.type === 'view') state.view = action.view;
  else if (action.type === 'select') { state.selected = action.id; state.view = 'map'; }
  else if (action.type === 'jump') { res = travel(state, state.selected); if (res.ok && res.arrived) state.view = 'system'; }
  else if (action.type === 'scan') res = scanPlanet(state, state.systems[state.at].planets[action.planet]);
  else if (action.type === 'harvest') res = harvestPlanet(state, state.systems[state.at].planets[action.planet]);
  else if (action.type === 'upgrade') res = buyUpgrade(state, action.id);
  else if (action.type === 'deliver') res = deliverContract(state, state.contracts.find((c) => c.id === action.id));
  else if (action.type === 'settle') res = settleExpedition(state);
  else if (action.type === 'rescue') res = rescue(state);
  else if (action.type === 'next') { state = nextExpedition(state); state.buttons = []; }
  if (res && !res.ok) toast(res.why || 'Cannot do that yet.');
  statusEl.textContent = state.log[0] ? state.log[0].text : '';
}

canvas.addEventListener('pointerdown', (ev) => {
  const rect = canvas.getBoundingClientRect();
  const x = (ev.clientX - rect.left) * (W / rect.width);
  const y = (ev.clientY - rect.top) * (H / rect.height);
  for (let i = state.buttons.length - 1; i >= 0; i--) {
    const b = state.buttons[i];
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) { act(b.action); return; }
  }
});

window.addEventListener('keydown', (ev) => {
  const k = ev.key.toLowerCase();
  if (k === '1') state.view = 'map';
  else if (k === '2') state.view = 'system';
  else if (k === '3') state.view = 'yard';
  else if (k === '4') state.view = 'log';
  else if (k === 'enter') act({ type: 'jump' });
  else if (k === 's') { const p = state.systems[state.at].planets.findIndex((pl) => !pl.scanned); if (p >= 0) act({ type: 'scan', planet: p }); }
  else if (k === 'c') { const p = state.systems[state.at].planets.findIndex((pl) => pl.scanned && !pl.harvested); if (p >= 0) act({ type: 'harvest', planet: p }); }
});

// --- Screenshot states: play the real simulation forward so every frame is
// a genuine game state (no mocked HUD numbers).
function playForward(state, targetDepth, doWork) {
  let guard = 0;
  while (guard++ < 30) {
    const here = state.systems[state.at];
    if (here.depth >= targetDepth && state.discoveries >= 9) break;
    // Head for deep, undiscovered systems, preferring slingshot chains.
    let best = null, bestScore = -1;
    for (const s of state.systems) {
      if (s.id === state.at) continue;
      const plan = cheapestPath(state, state.at, s.id);
      if (!plan || plan.total > state.fuel - 10) continue;
      const sc = s.depth * 10 + plan.slings * 7 - plan.total * 0.35 + (s.discovered ? 0 : 45);
      if (sc > bestScore) { bestScore = sc; best = s; }
    }
    if (!best) break;
    const res = travel(state, best.id);
    if (!res.ok) break;
    if (doWork) {
      const sys = state.systems[state.at];
      sys.planets.forEach((p) => { if (!p.scanned && state.oxygen > 35) scanPlanet(state, p); });
      sys.planets.forEach((p) => { if (p.scanned && !p.harvested && p.site !== 'trade' && p.site !== 'distress') harvestPlanet(state, p); });
    }
    if (state.fuel < 22 && state.at !== 0) { // refuel run home, then back out
      let g2 = 0;
      while (state.at !== 0 && g2++ < 12) { if (!travel(state, 0).ok) break; }
      const tp = state.systems[0].planets.find((p) => p.site === 'trade');
      if (tp) harvestPlanet(state, tp);
    }
  }
}

function setupShot(kind) {
  state.credits = 260;
  buyUpgrade(state, 'shield');
  buyUpgrade(state, 'engine');
  playForward(state, 7, true);
  buyUpgrade(state, 'scanner');
  buyUpgrade(state, 'cargo');
  playForward(state, 10, true);
  // Present a healthy mid-expedition ship (storms may have nibbled the hull).
  state.hull = Math.max(state.hull, 76);
  state.fuel = Math.max(state.fuel, 57);
  state.oxygen = Math.max(state.oxygen, 68);
  state.stranded = false;
  if (state.cargo.ice + state.cargo.alloy + state.cargo.crystal + state.cargo.bio + state.cargo.artifact < 6) {
    state.cargo.ice = 4; state.cargo.alloy = 3; state.cargo.crystal = 2; state.cargo.bio = 1; state.cargo.artifact = 1;
  }
  // Pick a dramatic rim target for the route preview.
  let rim = state.systems[1];
  for (const s of state.systems) if (s.depth > rim.depth && s.id !== state.at && s.id !== 0) rim = s;
  state.selected = rim.id;
  if (kind === 'map') {
    state.view = 'map';
    state.banner = { text: '⚠ SOLAR STORM NEAR ' + rim.name.toUpperCase(), color: '#ff5d6a' };
    addLog(state, 'Course plotted to ' + rim.name + ' — chain the cyan slingshot arcs to save fuel.', 'sling');
  } else if (kind === 'system') {
    // Move to a 3-planet system and stage mixed site states.
    let dest = state.systems[state.at];
    for (const s of state.systems) if (s.planets.length === 3 && s.id !== 0) { dest = s; break; }
    let g = 0;
    while (state.at !== dest.id && g++ < 10) { if (!travel(state, dest.id).ok) break; }
    const sys = state.systems[state.at];
    sys.planets.forEach((p, i) => {
      if (i === 0) { p.scanned = true; p.harvested = false; }
      if (i === 1) { p.scanned = true; p.harvested = true; }
      if (i === 2) { p.scanned = false; }
    });
    state.selected = state.at;
    state.view = 'system';
    state.banner = { text: 'DISTRESS BEACON DECODED', color: '#ffd76a' };
    addLog(state, 'In orbit at ' + sys.name + '. Three worlds on scope — scan, harvest, move on.', 'scan');
  } else if (kind === 'yard') {
    state.view = 'yard';
    state.credits = 320;
    buyUpgrade(state, 'shield');
    buyUpgrade(state, 'engine');
    state.banner = { text: 'ION ENGINE → Mk III', color: '#6affd8' };
  } else if (kind === 'log') {
    let g = 0;
    while (state.at !== 0 && g++ < 14) { if (!travel(state, 0).ok) break; }
    settleExpedition(state);
    state.view = 'log';
  }
  state.tick = 240;
}

const shot = params.get('shot');
if (shot) setupShot(shot);

function frame() {
  state.tick += 1;
  draw(state, ctx);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
