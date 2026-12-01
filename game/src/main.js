// Broadside Brig — sail, trade, and fight cannon broadsides on a charted sea.
// You sail a brig across a charted sea, buy low and sell high between ports,
// and fight broadsides against rival sails to bank doubloons before your hull
// gives out. Win at 1,200 doubloons; lose when the hull reaches zero.
import { makeRng, range, pick } from './random.js';
import * as sfx from './audio.js';
import { drawWorld } from './render.js';

export const WORLD = { w: 2600, h: 1800 };
export const GOAL = 1200;
const GOODS = [
  { id: 'rum', name: 'Rum', base: 9 },
  { id: 'spice', name: 'Spice', base: 16 },
  { id: 'silk', name: 'Silk', base: 24 },
  { id: 'powder', name: 'Powder', base: 13 },
];
const PORT_DEFS = [
  { name: 'Port Royal', x: 380, y: 360 },
  { name: 'Tortuga Reach', x: 2150, y: 330 },
  { name: 'New Providence', x: 1300, y: 900 },
  { name: 'Maracaibo', x: 420, y: 1450 },
  { name: 'Havana Roads', x: 2200, y: 1420 },
];
const ISLAND_DEFS = [
  { x: 900, y: 420, r: 130 }, { x: 1750, y: 800, r: 160 }, { x: 700, y: 1150, r: 120 },
  { x: 1600, y: 1350, r: 140 }, { x: 1250, y: 300, r: 100 }, { x: 350, y: 850, r: 90 },
  { x: 2300, y: 900, r: 110 },
];
const ENEMY_NAMES = ['Crimson Gull', 'Salt Viper', 'Drowned Bell', 'Iron Widow', 'Black Marlin', 'Gallows Petrel'];

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const $ = (id) => document.getElementById(id);

const shotParam = new URLSearchParams(location.search).get('shot');
const SHOT = shotParam ? Number(shotParam) : 0;
const rng = makeRng(SHOT ? 1201 + SHOT : (Date.now() % 100000) + 7);

let G;
function newGame() {
  const ports = PORT_DEFS.map((p, i) => {
    const prices = {};
    for (const g of GOODS) prices[g.id] = Math.max(3, Math.round(g.base * range(rng, 0.55, 1.75)));
    return { ...p, prices, seed: i * 17 + 3 };
  });
  G = {
    mode: 'title', // title | play | trade | over
    t: 0, timeScale: 1, hitStop: 0, trauma: 0,
    wind: { dir: range(rng, 0, Math.PI * 2), strength: range(rng, 0.7, 1.15) },
    ship: {
      x: 700, y: 700, vx: 0, vy: 0, heading: -0.6, sail: 0.55, hull: 100, crew: 14,
      gold: 120, cargo: { rum: 0, spice: 0, silk: 0, powder: 6 }, holdCap: 40,
      reload: 0, reloadMax: 2.6, heel: 0, wake: [],
    },
    ports, islands: ISLAND_DEFS.map((d) => ({ ...d, seed: Math.floor(range(rng, 1, 999)) })),
    enemies: [], balls: [], particles: [], floaters: [], loot: [],
    cam: { x: 700, y: 700 }, aim: { x: 0, y: 0, active: false },
    docked: null, spawnTimer: 6, sunk: 0, trades: 0, shakeSeed: rng() * 1000,
    message: '', messageT: 0,
  };
  spawnEnemy(1500, 500);
  spawnEnemy(500, 1300);
  return G;
}

function spawnEnemy(x, y) {
  G.enemies.push({
    x, y, vx: 0, vy: 0, heading: range(rng, 0, Math.PI * 2), sail: 0.8,
    hull: 70, name: pick(rng, ENEMY_NAMES), reload: range(rng, 1.5, 3.5),
    state: 'hunt', loot: Math.round(range(rng, 60, 160)), wake: [], heel: 0, sinkT: 0,
  });
}

const keys = {};
let mouse = { x: 640, y: 360 };
addEventListener('keydown', (e) => {
  keys[e.key.toLowerCase()] = true;
  if (G.mode === 'title' && e.key !== 'm') startPlay();
  if (e.key.toLowerCase() === 'm') { sfx.setMuted(!sfx.isMuted()); toast(sfx.isMuted() ? 'Sound off' : 'Sound on'); }
  if (e.key.toLowerCase() === 'r' && (G.mode === 'over' || G.mode === 'play')) restart();
  if (e.key === ' ') { e.preventDefault(); tryFire(); }
  if (e.key.toLowerCase() === 'e') toggleDock();
});
addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });
canvas.addEventListener('mousemove', (e) => {
  const r = canvas.getBoundingClientRect();
  mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
  mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
  G.aim.active = true;
});
canvas.addEventListener('mousedown', () => { if (G.mode === 'title') startPlay(); else tryFire(); });

function startPlay() {
  if (G.mode !== 'title') return;
  G.mode = 'play';
  $('banner').classList.add('hidden');
  toast('Make sail, Captain — trade and take prizes to bank 1,200 doubloons.');
}
function restart() {
  newGame();
  $('end').style.display = 'none';
  $('trade').style.display = 'none';
  $('banner').classList.remove('hidden');
  G.mode = 'play';
  $('banner').classList.add('hidden');
  toast('A fresh brig, a fair wind. Bank 1,200 doubloons.');
}

function toast(msg, secs = 3.2) {
  G.message = msg; G.messageT = secs;
  const el = $('toast'); el.textContent = msg; el.style.opacity = '1';
}

// ---- sailing physics -------------------------------------------------------
function pointOfSail(heading, windDir) {
  // windDir = direction wind blows TOWARD. Best on a reach, dead into the wind is slow.
  let rel = Math.abs(((heading - windDir) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI);
  // rel 0 = running with wind, PI = straight into it
  if (rel > Math.PI * 0.82) return 0.18; // in irons
  return 0.45 + 0.55 * Math.sin(Math.min(rel, Math.PI * 0.82) / (Math.PI * 0.82) * Math.PI * 0.5 + 0.2);
}

function sailShip(s, dt, steer, sailTrim) {
  const turnRate = 0.85 * (0.35 + Math.min(1, Math.hypot(s.vx, s.vy) / 60 + 0.3));
  s.heading += steer * turnRate * dt;
  s.sail = Math.max(0, Math.min(1, s.sail + sailTrim * dt * 0.7));
  const eff = pointOfSail(s.heading, G.wind.dir);
  const targetSpeed = 165 * s.sail * eff * G.wind.strength;
  const tx = Math.cos(s.heading) * targetSpeed;
  const ty = Math.sin(s.heading) * targetSpeed;
  const k = 1 - Math.exp(-dt * 0.55);
  s.vx += (tx - s.vx) * k; s.vy += (ty - s.vy) * k;
  s.x += s.vx * dt; s.y += s.vy * dt;
  s.x = Math.max(40, Math.min(WORLD.w - 40, s.x));
  s.y = Math.max(40, Math.min(WORLD.h - 40, s.y));
  s.heel += ((steer * -0.14 + Math.sin(G.t * 0.7 + s.x * 0.01) * 0.03) - s.heel) * Math.min(1, dt * 3);
  // island collision: push out, scrape hull for the player
  for (const isl of G.islands) {
    const dx = s.x - isl.x, dy = s.y - isl.y;
    const d = Math.hypot(dx, dy);
    if (d < isl.r + 26 && d > 0.01) {
      s.x = isl.x + (dx / d) * (isl.r + 26);
      s.y = isl.y + (dy / d) * (isl.r + 26);
      if (s === G.ship && Math.hypot(s.vx, s.vy) > 55) {
        damageShip(s, 4, true); toast('Shoal water! The hull scrapes the reef.');
      }
      s.vx *= 0.4; s.vy *= 0.4;
    }
  }
  // wake trail
  s.wake.push({ x: s.x - Math.cos(s.heading) * 26, y: s.y - Math.sin(s.heading) * 26, a: 0.5 });
  if (s.wake.length > 46) s.wake.shift();
  for (const w of s.wake) w.a *= Math.exp(-dt * 0.8);
}

function damageShip(s, dmg, quiet = false) {
  s.hull -= dmg;
  if (!quiet) spawnParticles(s.x, s.y, 10, 'splinter');
  if (s === G.ship) {
    G.trauma = Math.min(1, G.trauma + dmg / 55);
    if (s.hull <= 0) gameOver(false);
  }
}

function spawnParticles(x, y, n, kind) {
  for (let i = 0; i < n; i++) {
    if (G.particles.length > 420) return;
    const a = range(rng, 0, Math.PI * 2), sp = range(rng, 20, kind === 'smoke' ? 30 : 130);
    G.particles.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (kind === 'splash' ? 40 : 0),
      life: range(rng, 0.4, kind === 'smoke' ? 1.6 : 0.9), t: 0, kind,
      size: range(rng, 2, kind === 'smoke' ? 14 : 5),
    });
  }
}
function floater(x, y, text, color = '#ffd873') {
  G.floaters.push({ x, y, text, color, t: 0, life: 1.6 });
}

// ---- combat ----------------------------------------------------------------
function broadsideSide(s, aimX, aimY) {
  // Which side faces the aim point: +1 starboard (right of heading), -1 port.
  const rel = Math.atan2(aimY - s.y, aimX - s.x) - s.heading;
  const wrapped = Math.atan2(Math.sin(rel), Math.cos(rel));
  return wrapped >= 0 ? 1 : -1;
}
function cannonArc(s, side, range_) {
  const base = s.heading + side * Math.PI / 2;
  const pts = [];
  for (let i = 0; i <= 14; i++) {
    const f = i / 14;
    const d = range_ * f;
    const spread = (f - 0.5) * 0.16;
    pts.push({ x: s.x + Math.cos(base + spread) * d, y: s.y + Math.sin(base + spread) * d });
  }
  return pts;
}
function fireBroadside(s, side, power = 1) {
  const base = s.heading + side * Math.PI / 2;
  const n = 6;
  for (let i = 0; i < n; i++) {
    const off = (i - (n - 1) / 2) * 9;
    const ox = s.x + Math.cos(s.heading) * off + Math.cos(base) * 14;
    const oy = s.y + Math.sin(s.heading) * off + Math.sin(base) * 14;
    const spread = range(rng, -0.05, 0.05);
    const sp = range(rng, 330, 400) * power;
    G.balls.push({
      x: ox, y: oy, vx: Math.cos(base + spread) * sp + s.vx * 0.4,
      vy: Math.sin(base + spread) * sp + s.vy * 0.4, t: 0, life: 1.35, from: s,
    });
  }
  spawnParticles(s.x + Math.cos(base) * 22, s.y + Math.sin(base) * 22, 12, 'smoke');
  sfx.boom(s === G.ship);
  if (s === G.ship) G.trauma = Math.min(1, G.trauma + 0.22);
}
function tryFire() {
  if (G.mode !== 'play') return;
  const s = G.ship;
  if (s.reload > 0) return;
  if (s.cargo.powder <= 0) { toast('No powder aboard! Buy powder at a port.'); return; }
  const aim = screenToWorld(mouse.x, mouse.y);
  const side = broadsideSide(s, aim.x, aim.y);
  s.cargo.powder -= 1;
  s.reload = s.reloadMax * (14 / Math.max(6, s.crew));
  fireBroadside(s, side);
}

function screenToWorld(sx, sy) {
  return { x: sx - canvas.width / 2 + G.cam.x, y: sy - canvas.height / 2 + G.cam.y };
}

// ---- trading ---------------------------------------------------------------
function nearestPort(s) {
  let best = null, bd = 1e9;
  for (const p of G.ports) {
    const d = Math.hypot(s.x - p.x, s.y - p.y);
    if (d < bd) { bd = d; best = p; }
  }
  return bd < 150 ? best : null;
}
function cargoUsed(s) { return GOODS.reduce((a, g) => a + s.cargo[g.id], 0); }
function toggleDock() {
  if (G.mode === 'trade') { closeTrade(); return; }
  if (G.mode !== 'play') return;
  const p = nearestPort(G.ship);
  if (!p) { toast('No port within hail. Sail closer to a harbour.'); return; }
  G.docked = p; G.mode = 'trade';
  openTrade(p);
}
function openTrade(p) {
  $('t-port').textContent = `⚓ ${p.name} — harbour market`;
  renderTrade();
  $('trade').style.display = 'block';
}
function renderTrade() {
  const p = G.docked, s = G.ship;
  const tbody = $('t-rows'); tbody.innerHTML = '';
  for (const g of GOODS) {
    const tr = document.createElement('tr');
    const price = p.prices[g.id];
    tr.innerHTML = `<td>${g.name}</td><td>${price} d</td><td>${s.cargo[g.id]}</td>`;
    const buy = document.createElement('button'); buy.textContent = 'Buy';
    buy.disabled = s.gold < price || cargoUsed(s) >= s.holdCap;
    buy.onclick = () => { s.gold -= price; s.cargo[g.id]++; G.trades++; sfx.coin(); renderTrade(); };
    const sell = document.createElement('button'); sell.textContent = 'Sell';
    sell.disabled = s.cargo[g.id] <= 0;
    sell.onclick = () => { s.gold += price; s.cargo[g.id]--; G.trades++; sfx.coin(); renderTrade(); };
    const tdB = document.createElement('td'); tdB.appendChild(buy);
    const tdS = document.createElement('td'); tdS.appendChild(sell);
    tr.appendChild(tdB); tr.appendChild(tdS);
    tbody.appendChild(tr);
  }
  $('t-gold').textContent = `Purse: ${s.gold} doubloons`;
  $('t-hold').textContent = `Hold: ${cargoUsed(s)} / ${s.holdCap}`;
  $('t-repair').disabled = s.hull >= 100 || s.gold < 2;
  $('t-hire').disabled = s.gold < 25 || s.crew >= 30;
}
$('t-repair').onclick = () => {
  const s = G.ship;
  const pts = Math.min(100 - s.hull, Math.floor(s.gold / 2), 25);
  if (pts > 0) { s.hull += pts; s.gold -= pts * 2; sfx.coin(); renderTrade(); }
};
$('t-hire').onclick = () => {
  const s = G.ship;
  if (s.gold >= 25 && s.crew < 30) { s.gold -= 25; s.crew++; sfx.coin(); renderTrade(); }
};
$('t-close').onclick = () => closeTrade();
function closeTrade() {
  $('trade').style.display = 'none';
  G.docked = null; G.mode = 'play';
  // prices drift a little each visit
  for (const port of G.ports) for (const g of GOODS)
    port.prices[g.id] = Math.max(3, Math.round(port.prices[g.id] * range(rng, 0.85, 1.18)));
  checkWin();
}

function checkWin() {
  if (G.ship.gold >= GOAL && G.mode !== 'over') gameOver(true);
}
function gameOver(win) {
  G.mode = 'over';
  $('trade').style.display = 'none';
  $('e-title').textContent = win ? '🏴‍☠️ Fortune made!' : '☠ Davy Jones claims the brig';
  $('e-text').textContent = win
    ? `You banked ${G.ship.gold} doubloons, sank ${G.sunk} rival sail${G.sunk === 1 ? '' : 's'} and struck ${G.trades} bargains. The chart is yours, Captain.`
    : `The Gilded Wake went down with ${G.ship.gold} doubloons aboard after sinking ${G.sunk} rival sail${G.sunk === 1 ? '' : 's'}. The sea keeps its ledger.`;
  $('end').style.display = 'block';
  sfx.fanfare(win);
}
$('e-again').onclick = () => restart();

// ---- update ----------------------------------------------------------------
function update(dt) {
  G.t += dt;
  if (G.messageT > 0) { G.messageT -= dt; if (G.messageT <= 0) $('toast').style.opacity = '0'; }
  G.trauma = Math.max(0, G.trauma - dt * 1.4);
  if (G.hitStop > 0) { G.hitStop -= dt; }
  const ts = G.hitStop > 0 ? 0.12 : 1;
  const wdt = dt * ts;

  const s = G.ship;
  if (G.mode === 'play') {
    let steer = 0, trim = 0;
    if (keys['a'] || keys['arrowleft']) steer -= 1;
    if (keys['d'] || keys['arrowright']) steer += 1;
    if (keys['w'] || keys['arrowup']) trim += 1;
    if (keys['s'] || keys['arrowdown']) trim -= 1;
    sailShip(s, wdt, steer, trim);
    if (Math.random() < wdt * 0.12) sfx.creak();
    s.reload = Math.max(0, s.reload - wdt);
    // wind slowly veers
    G.wind.dir += Math.sin(G.t * 0.013) * 0.0006;
    // loot pickup
    for (let i = G.loot.length - 1; i >= 0; i--) {
      const L = G.loot[i];
      if (Math.hypot(s.x - L.x, s.y - L.y) < 46) {
        s.gold += L.value; floater(s.x, s.y - 34, `+${L.value} doubloons`);
        sfx.coin(); G.loot.splice(i, 1); checkWin();
      }
    }
    // spawn rivals
    G.spawnTimer -= wdt;
    if (G.spawnTimer <= 0 && G.enemies.length < 3) {
      const a = range(rng, 0, Math.PI * 2);
      spawnEnemy(
        Math.max(80, Math.min(WORLD.w - 80, s.x + Math.cos(a) * 900)),
        Math.max(80, Math.min(WORLD.h - 80, s.y + Math.sin(a) * 900)),
      );
      G.spawnTimer = range(rng, 18, 30);
      toast('A strange sail on the horizon!');
    }
  } else if (G.mode === 'title') {
    // gentle demo sail behind the title
    sailShip(s, wdt * 0.6, Math.sin(G.t * 0.25) * 0.4, 0);
  }

  // enemies
  for (let i = G.enemies.length - 1; i >= 0; i--) {
    const e = G.enemies[i];
    if (e.hull <= 0) {
      e.sinkT += wdt;
      if (e.sinkT === wdt) { spawnParticles(e.x, e.y, 26, 'splash'); sfx.splash(); }
      if (e.sinkT > 1.4) {
        G.loot.push({ x: e.x, y: e.y, value: e.loot, t: 0 });
        floater(e.x, e.y - 30, `${e.name} struck!`, '#cfe8e4');
        G.sunk++; G.enemies.splice(i, 1);
      }
      continue;
    }
    if (G.mode === 'play') {
      const dx = s.x - e.x, dy = s.y - e.y;
      const dist = Math.hypot(dx, dy);
      let want = dist > 300 ? Math.atan2(dy, dx) : Math.atan2(dy, dx) + Math.PI / 2.2; // close, then present broadside
      // keep off the reefs: veer away from any island close ahead
      for (const isl of G.islands) {
        const idx = e.x - isl.x, idy = e.y - isl.y;
        const id = Math.hypot(idx, idy);
        if (id < isl.r + 130) want = Math.atan2(idy, idx) + 0.6;
      }
      let rel = Math.atan2(Math.sin(want - e.heading), Math.cos(want - e.heading));
      const steer = Math.max(-1, Math.min(1, rel * 1.6));
      sailShip(e, wdt, steer, 0);
      e.reload -= wdt;
      if (dist < 430 && e.reload <= 0) {
        const side = broadsideSide(e, s.x, s.y);
        fireBroadside(e, side, 0.92);
        e.reload = range(rng, 3.2, 4.6);
      }
    } else {
      sailShip(e, wdt * 0.5, Math.sin(G.t * 0.2 + i) * 0.3, 0);
    }
  }

  // cannonballs
  for (let i = G.balls.length - 1; i >= 0; i--) {
    const b = G.balls[i];
    b.t += wdt; b.x += b.vx * wdt; b.y += b.vy * wdt;
    let dead = b.t > b.life;
    const targets = b.from === s ? G.enemies : [s];
    if (!dead) for (const tg of targets) {
      if (tg.hull <= 0) continue;
      if (Math.hypot(b.x - tg.x, b.y - tg.y) < 34) {
        damageShip(tg, Math.round(range(rng, 6, 11)));
        spawnParticles(b.x, b.y, 8, 'splinter');
        if (tg === s) { G.hitStop = 0.06; floater(s.x, s.y - 36, 'Hull hit!', '#ff9a8a'); }
        else { floater(tg.x, tg.y - 36, 'Hit!', '#ffd873'); G.hitStop = 0.045; }
        dead = true; break;
      }
    }
    if (dead) {
      if (b.t >= b.life) { spawnParticles(b.x, b.y, 6, 'splash'); sfx.splash(); }
      G.balls.splice(i, 1);
    }
  }
  // particles & floaters
  for (let i = G.particles.length - 1; i >= 0; i--) {
    const p = G.particles[i]; p.t += wdt;
    p.x += p.vx * wdt; p.y += p.vy * wdt;
    p.vx *= Math.exp(-wdt * 1.6); p.vy *= Math.exp(-wdt * 1.6);
    if (p.kind === 'splash') p.vy += 260 * wdt;
    if (p.t > p.life) G.particles.splice(i, 1);
  }
  for (let i = G.floaters.length - 1; i >= 0; i--) {
    const f = G.floaters[i]; f.t += dt; f.y -= 26 * dt;
    if (f.t > f.life) G.floaters.splice(i, 1);
  }
  for (const L of G.loot) L.t += dt;

  // camera follows with a little lead
  const leadX = s.x + s.vx * 0.35, leadY = s.y + s.vy * 0.35;
  G.cam.x += (leadX - G.cam.x) * Math.min(1, dt * 3);
  G.cam.y += (leadY - G.cam.y) * Math.min(1, dt * 3);
  G.cam.x = Math.max(canvas.width / 2 - 120, Math.min(WORLD.w - canvas.width / 2 + 120, G.cam.x));
  G.cam.y = Math.max(canvas.height / 2 - 120, Math.min(WORLD.h - canvas.height / 2 + 120, G.cam.y));

  updateHud();
}

function updateHud() {
  const s = G.ship;
  $('h-gold').textContent = s.gold;
  $('h-hull').textContent = Math.max(0, Math.round(s.hull));
  $('h-hullbar').style.width = `${Math.max(0, s.hull)}%`;
  $('h-crew').textContent = s.crew;
  $('h-cargo').textContent = `${cargoUsed(s)} / ${s.holdCap}`;
  $('h-speed').textContent = `${Math.round(Math.hypot(s.vx, s.vy) / 9)} kn`;
  $('h-reload').textContent = s.reload > 0 ? `reloading ${s.reload.toFixed(1)}s` : (s.cargo.powder > 0 ? 'ready' : 'no powder!');
  const deg = ((G.wind.dir * 180 / Math.PI) % 360 + 360) % 360;
  const dirs = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
  $('c-dir').textContent = `blowing ${dirs[Math.round(deg / 45) % 8]}`;
  $('c-arrow').style.transform = `rotate(${deg}deg)`;
  const p = G.mode === 'play' ? nearestPort(s) : null;
  if (p && G.messageT <= 0) toast(`⚓ ${p.name} within hail — press E to dock and trade.`, 2.5);
}

// ---- deterministic screenshot scenes ---------------------------------------
function stageShot(n) {
  newGame();
  const s = G.ship;
  $('banner').classList.add('hidden');
  G.mode = 'play';
  if (n === 1) {
    // Ship under sail on a charted sea, islands and a port in view.
    s.x = 980; s.y = 640; s.heading = -0.35; s.sail = 0.9;
    s.vx = Math.cos(s.heading) * 120; s.vy = Math.sin(s.heading) * 120;
    s.gold = 340; s.cargo = { rum: 6, spice: 4, silk: 2, powder: 8 };
    G.enemies.length = 0;
    for (let i = 0; i < 40; i++) sailShip(s, 0.06, 0.1, 0);
    G.cam.x = s.x; G.cam.y = s.y;
    toast('Fair winds off New Providence — 340 doubloons in the purse.', 30);
  } else if (n === 2) {
    // Docked: cargo & crew panel open at a port.
    const p = G.ports[2];
    s.x = p.x + 60; s.y = p.y + 40; s.heading = 0.4; s.sail = 0.1;
    s.gold = 512; s.crew = 18; s.hull = 82;
    s.cargo = { rum: 8, spice: 5, silk: 3, powder: 4 };
    G.enemies.length = 0;
    G.cam.x = s.x; G.cam.y = s.y;
    G.docked = p; G.mode = 'trade'; openTrade(p);
  } else if (n === 3) {
    // Enemy sail on the horizon, cannon arc drawn on the water, broadside away.
    s.x = 1150; s.y = 850; s.heading = 0.15; s.sail = 0.85;
    s.vx = 90; s.vy = 14; s.gold = 640; s.hull = 88;
    s.cargo = { rum: 4, spice: 6, silk: 2, powder: 9 };
    G.enemies.length = 0;
    spawnEnemy(1560, 700);
    const e = G.enemies[0]; e.heading = 2.6; e.hull = 64;
    mouse = { x: 900, y: 300 }; G.aim.active = true;
    fireBroadside(s, broadsideSide(s, 1560, 700));
    for (let i = 0; i < 10; i++) update(0.05);
    G.cam.x = s.x + 140; G.cam.y = s.y - 40;
    toast('Enemy sail! Lay the broadside on her!', 30);
  } else if (n === 4) {
    // Mid-battle: splashes, smoke, a sinking prize and loot.
    s.x = 820; s.y = 1050; s.heading = -0.9; s.sail = 0.8;
    s.vx = -40; s.vy = -95; s.gold = 905; s.hull = 63; s.crew = 16;
    s.cargo = { rum: 10, spice: 7, silk: 4, powder: 3 };
    G.enemies.length = 0;
    spawnEnemy(1180, 880);
    const e = G.enemies[0]; e.hull = 0; e.sinkT = 0.6; e.heading = 2.2;
    spawnEnemy(480, 760);
    G.enemies[1].heading = 0.7;
    G.loot.push({ x: 1050, y: 960, value: 140, t: 1 });
    spawnParticles(1000, 930, 18, 'splash');
    spawnParticles(880, 990, 14, 'smoke');
    spawnParticles(1150, 900, 12, 'splinter');
    floater(1180, 830, 'Crimson Gull struck!', '#cfe8e4');
    for (let i = 0; i < 6; i++) update(0.05);
    G.cam.x = 950; G.cam.y = 960;
    toast('Prize struck! Sail over the flotsam to claim 140 doubloons.', 30);
  }
  updateHud();
  drawWorld(ctx, canvas, G, { mouse, cannonArc, broadsideSide, screenToWorld, GOODS });
  window.__shotReady = true;
}

// ---- main loop -------------------------------------------------------------
newGame();
if (SHOT) {
  stageShot(SHOT);
} else {
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    drawWorld(ctx, canvas, G, { mouse, cannonArc, broadsideSide, screenToWorld, GOODS });
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
