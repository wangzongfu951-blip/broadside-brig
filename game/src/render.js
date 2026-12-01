// Rendering: an aged sea-chart look — deep teal water, parchment islands,
// rhumb lines, a compass rose — drawn with plain canvas paths. The static
// chart is pre-rendered once to an offscreen canvas.
import { WORLD } from './main.js';
import { makeRng, range } from './random.js';

let chartCanvas = null;

function buildChart(G) {
  const c = document.createElement('canvas');
  c.width = WORLD.w; c.height = WORLD.h;
  const x = c.getContext('2d');
  const rng = makeRng(4242);
  // sea
  const grad = x.createRadialGradient(WORLD.w / 2, WORLD.h / 2, 200, WORLD.w / 2, WORLD.h / 2, 1700);
  grad.addColorStop(0, '#16424f');
  grad.addColorStop(0.55, '#0f3440');
  grad.addColorStop(1, '#0a2833');
  x.fillStyle = grad;
  x.fillRect(0, 0, WORLD.w, WORLD.h);
  // depth contour rings around islands
  for (const isl of G.islands) {
    for (let i = 5; i >= 1; i--) {
      x.beginPath();
      x.strokeStyle = `rgba(120,190,190,${0.05 + (5 - i) * 0.03})`;
      x.lineWidth = 2;
      x.arc(isl.x, isl.y, isl.r + i * 34, 0, Math.PI * 2);
      x.stroke();
    }
  }
  // rhumb lines from the compass rose
  const rose = { x: 1300, y: 900 };
  x.strokeStyle = 'rgba(232,213,168,0.10)';
  x.lineWidth = 1;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    x.beginPath();
    x.moveTo(rose.x, rose.y);
    x.lineTo(rose.x + Math.cos(a) * 1900, rose.y + Math.sin(a) * 1900);
    x.stroke();
  }
  // latitude/longitude grid
  x.strokeStyle = 'rgba(207,232,228,0.06)';
  for (let gx = 0; gx <= WORLD.w; gx += 200) { x.beginPath(); x.moveTo(gx, 0); x.lineTo(gx, WORLD.h); x.stroke(); }
  for (let gy = 0; gy <= WORLD.h; gy += 200) { x.beginPath(); x.moveTo(0, gy); x.lineTo(WORLD.w, gy); x.stroke(); }
  // wave flecks
  x.strokeStyle = 'rgba(207,232,228,0.13)';
  x.lineWidth = 1.6;
  for (let i = 0; i < 700; i++) {
    const wx = range(rng, 0, WORLD.w), wy = range(rng, 0, WORLD.h), wl = range(rng, 8, 26);
    x.beginPath();
    x.moveTo(wx, wy);
    x.quadraticCurveTo(wx + wl / 2, wy - 3, wx + wl, wy);
    x.stroke();
  }
  // islands: parchment land with inked coast
  for (const isl of G.islands) {
    const irng = makeRng(isl.seed);
    x.beginPath();
    const pts = 14;
    for (let i = 0; i <= pts; i++) {
      const a = (i / pts) * Math.PI * 2;
      const r = isl.r * (0.78 + irng() * 0.4);
      const px = isl.x + Math.cos(a) * r, py = isl.y + Math.sin(a) * r * 0.82;
      if (i === 0) x.moveTo(px, py); else x.lineTo(px, py);
    }
    x.closePath();
    x.fillStyle = '#d9c28a';
    x.fill();
    x.strokeStyle = '#8f7114';
    x.lineWidth = 3;
    x.stroke();
    x.strokeStyle = 'rgba(143,113,20,0.35)';
    x.lineWidth = 7;
    x.stroke();
    // palms / hills marks
    x.fillStyle = '#6d7a3a';
    for (let i = 0; i < 6; i++) {
      const px = isl.x + range(irng, -isl.r * 0.5, isl.r * 0.5);
      const py = isl.y + range(irng, -isl.r * 0.35, isl.r * 0.35);
      x.beginPath(); x.arc(px, py, range(irng, 5, 10), 0, Math.PI * 2); x.fill();
    }
  }
  // compass rose
  drawCompassRose(x, rose.x, rose.y, 120);
  // chart border
  x.strokeStyle = 'rgba(201,162,39,0.5)';
  x.lineWidth = 6;
  x.strokeRect(14, 14, WORLD.w - 28, WORLD.h - 28);
  x.strokeStyle = 'rgba(232,213,168,0.25)';
  x.lineWidth = 2;
  x.strokeRect(28, 28, WORLD.w - 56, WORLD.h - 56);
  return c;
}

function drawCompassRose(x, cx, cy, r) {
  x.save();
  x.translate(cx, cy);
  x.strokeStyle = 'rgba(232,213,168,0.55)';
  x.fillStyle = 'rgba(232,213,168,0.35)';
  x.lineWidth = 1.5;
  x.beginPath(); x.arc(0, 0, r, 0, Math.PI * 2); x.stroke();
  x.beginPath(); x.arc(0, 0, r * 0.62, 0, Math.PI * 2); x.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const len = i % 2 === 0 ? r : r * 0.62;
    x.beginPath();
    x.moveTo(Math.cos(a) * len, Math.sin(a) * len);
    x.lineTo(Math.cos(a + 0.16) * r * 0.2, Math.sin(a + 0.16) * r * 0.2);
    x.lineTo(Math.cos(a - 0.16) * r * 0.2, Math.sin(a - 0.16) * r * 0.2);
    x.closePath(); x.fill();
  }
  x.fillStyle = 'rgba(232,213,168,0.8)';
  x.font = 'bold 20px Georgia, serif';
  x.textAlign = 'center';
  x.fillText('N', 0, -r - 8);
  x.restore();
}

function drawShip(x, s, isPlayer, t) {
  x.save();
  x.translate(s.x, s.y);
  x.rotate(s.heading);
  x.rotate(s.heel || 0);
  const sink = s.hull <= 0 ? Math.min(1, (s.sinkT || 0) / 1.4) : 0;
  x.globalAlpha = 1 - sink * 0.75;
  x.scale(1, 1 - sink * 0.35);
  // wake handled outside (world space)
  // hull
  x.beginPath();
  x.moveTo(34, 0);
  x.quadraticCurveTo(18, 13, -16, 12);
  x.quadraticCurveTo(-30, 10, -32, 0);
  x.quadraticCurveTo(-30, -10, -16, -12);
  x.quadraticCurveTo(18, -13, 34, 0);
  x.closePath();
  x.fillStyle = isPlayer ? '#5a3a1e' : '#3d2c22';
  x.fill();
  x.strokeStyle = '#2a1a0d'; x.lineWidth = 2; x.stroke();
  // deck stripe
  x.fillStyle = isPlayer ? '#c9a227' : '#b3392e';
  x.fillRect(-28, -2.5, 56, 5);
  // cannons
  x.fillStyle = '#1c1c1c';
  for (const cy of [-13, 13]) for (let i = 0; i < 4; i++) x.fillRect(-18 + i * 11, cy - 1.5, 6, 3);
  // masts & sails (billow with sail trim)
  const billow = 4 + s.sail * 9 + Math.sin(t * 2.2 + s.x * 0.02) * 1.2;
  for (const mx of [12, -12]) {
    x.strokeStyle = '#2a1a0d'; x.lineWidth = 2.5;
    x.beginPath(); x.moveTo(mx, -16); x.lineTo(mx, 16); x.stroke();
    x.beginPath();
    x.moveTo(mx, -15);
    x.quadraticCurveTo(mx - billow, 0, mx, 15);
    x.quadraticCurveTo(mx + billow * 0.35, 0, mx, -15);
    x.closePath();
    x.fillStyle = isPlayer ? '#f3e9cf' : '#d8cdb4';
    x.fill();
    x.strokeStyle = 'rgba(90,58,30,0.6)'; x.lineWidth = 1; x.stroke();
  }
  // flag
  x.fillStyle = isPlayer ? '#c9a227' : '#b3392e';
  x.beginPath();
  x.moveTo(12, -16); x.lineTo(24 + Math.sin(t * 6) * 2, -13); x.lineTo(12, -10);
  x.closePath(); x.fill();
  x.restore();
}

export function drawWorld(ctx, canvas, G, helpers) {
  const { mouse, cannonArc, broadsideSide, screenToWorld } = helpers;
  if (!chartCanvas) chartCanvas = buildChart(G);
  const W = canvas.width, H = canvas.height;
  // trauma shake (summed sines, camera only)
  const sh = G.trauma * G.trauma * 16;
  const shX = sh * (Math.sin(G.t * 47 + G.shakeSeed) * 0.6 + Math.sin(G.t * 31) * 0.4);
  const shY = sh * (Math.cos(G.t * 43 + G.shakeSeed) * 0.6 + Math.sin(G.t * 37) * 0.4);
  const camX = G.cam.x + shX, camY = G.cam.y + shY;

  ctx.fillStyle = '#0a2833';
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.translate(W / 2 - camX, H / 2 - camY);
  ctx.drawImage(chartCanvas, 0, 0);

  // ports
  for (const p of G.ports) {
    ctx.save();
    ctx.translate(p.x, p.y);
    // harbour ring
    ctx.strokeStyle = 'rgba(201,162,39,0.5)';
    ctx.setLineDash([8, 6]);
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, 78, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    // town blocks
    const prng = makeRng(p.seed);
    for (let i = 0; i < 9; i++) {
      const bx = range(prng, -46, 46), by = range(prng, -34, 34);
      ctx.fillStyle = '#e8d5a8';
      ctx.strokeStyle = '#8f7114';
      ctx.lineWidth = 1.2;
      ctx.fillRect(bx, by, 14, 11);
      ctx.strokeRect(bx, by, 14, 11);
      ctx.fillStyle = '#b3392e';
      ctx.beginPath();
      ctx.moveTo(bx - 1, by); ctx.lineTo(bx + 7, by - 6); ctx.lineTo(bx + 15, by);
      ctx.closePath(); ctx.fill();
    }
    // lighthouse
    ctx.fillStyle = '#f3e9cf';
    ctx.fillRect(-4, -52, 8, 26);
    ctx.fillStyle = '#ffd873';
    ctx.beginPath(); ctx.arc(0, -56, 5 + Math.sin(G.t * 2 + p.seed) * 1.2, 0, Math.PI * 2); ctx.fill();
    // name
    ctx.font = 'bold 17px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(10,30,38,0.65)';
    const label = `⚓ ${p.name}`;
    const w = ctx.measureText(label).width;
    ctx.fillRect(-w / 2 - 8, 52, w + 16, 24);
    ctx.fillStyle = '#e8d5a8';
    ctx.fillText(label, 0, 69);
    ctx.restore();
  }

  // loot flotsam
  for (const L of G.loot) {
    const bob = Math.sin(G.t * 2 + L.x) * 3;
    ctx.save(); ctx.translate(L.x, L.y + bob);
    ctx.fillStyle = '#7a4a12';
    ctx.fillRect(-13, -7, 26, 14);
    ctx.strokeStyle = '#c9a227'; ctx.lineWidth = 2; ctx.strokeRect(-13, -7, 26, 14);
    ctx.fillStyle = '#ffd873';
    ctx.beginPath(); ctx.arc(0, -1, 4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // wakes
  for (const s of [G.ship, ...G.enemies]) {
    for (const w of s.wake) {
      ctx.fillStyle = `rgba(207,232,228,${w.a * 0.35})`;
      ctx.beginPath(); ctx.arc(w.x, w.y, 5 + (0.5 - w.a) * 22, 0, Math.PI * 2); ctx.fill();
    }
  }

  // cannon arc preview (player, aimed side)
  const s = G.ship;
  if (G.mode === 'play' && s.reload <= 0 && s.cargo.powder > 0) {
    const aim = screenToWorld(mouse.x, mouse.y);
    const side = broadsideSide(s, aim.x, aim.y);
    const pts = cannonArc(s, side, 520);
    ctx.strokeStyle = 'rgba(255,216,115,0.75)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (const pt of pts) ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    ctx.setLineDash([]);
    // range rings at the far end
    const end = pts[pts.length - 1];
    ctx.strokeStyle = 'rgba(255,216,115,0.5)';
    ctx.beginPath(); ctx.arc(end.x, end.y, 26, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(end.x, end.y, 13, 0, Math.PI * 2); ctx.stroke();
  }

  // ships
  for (const e of G.enemies) drawShip(ctx, e, false, G.t);
  drawShip(ctx, s, true, G.t);

  // enemy name + hull pips
  ctx.font = '13px Georgia, serif';
  ctx.textAlign = 'center';
  for (const e of G.enemies) {
    if (e.hull <= 0) continue;
    ctx.fillStyle = 'rgba(10,30,38,0.6)';
    const label = e.name;
    const w = ctx.measureText(label).width;
    ctx.fillRect(e.x - w / 2 - 6, e.y - 52, w + 12, 30);
    ctx.fillStyle = '#f0c9c2';
    ctx.fillText(label, e.x, e.y - 38);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(e.x - 22, e.y - 33, 44, 4);
    ctx.fillStyle = '#b3392e';
    ctx.fillRect(e.x - 22, e.y - 33, 44 * Math.max(0, e.hull / 70), 4);
  }

  // cannonballs
  ctx.fillStyle = '#14181c';
  for (const b of G.balls) {
    ctx.beginPath(); ctx.arc(b.x, b.y, 3.4, 0, Math.PI * 2); ctx.fill();
  }
  // particles
  for (const p of G.particles) {
    const f = 1 - p.t / p.life;
    if (p.kind === 'smoke') ctx.fillStyle = `rgba(220,220,215,${0.35 * f})`;
    else if (p.kind === 'splash') ctx.fillStyle = `rgba(207,232,228,${0.8 * f})`;
    else ctx.fillStyle = `rgba(201,138,62,${0.9 * f})`;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (p.kind === 'smoke' ? (2 - f) : 1), 0, Math.PI * 2); ctx.fill();
  }
  // floaters
  ctx.font = 'bold 16px Georgia, serif';
  for (const f of G.floaters) {
    ctx.globalAlpha = Math.max(0, 1 - f.t / f.life);
    ctx.fillStyle = f.color;
    ctx.strokeStyle = 'rgba(10,30,38,0.7)';
    ctx.lineWidth = 3;
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  drawMinimap(ctx, G, W, H);
}

function drawMinimap(ctx, G, W, H) {
  const mw = 190, mh = 132, mx = W - mw - 14, my = 92;
  const sx = mw / WORLD.w, sy = mh / WORLD.h;
  ctx.save();
  ctx.fillStyle = 'rgba(18,33,43,0.82)';
  ctx.strokeStyle = '#c9a227';
  ctx.lineWidth = 1.5;
  ctx.fillRect(mx, my, mw, mh);
  ctx.strokeRect(mx, my, mw, mh);
  ctx.fillStyle = '#d9c28a';
  for (const isl of G.islands) {
    ctx.beginPath(); ctx.arc(mx + isl.x * sx, my + isl.y * sy, Math.max(2, isl.r * sx), 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#ffd873';
  for (const p of G.ports) ctx.fillRect(mx + p.x * sx - 2.5, my + p.y * sy - 2.5, 5, 5);
  ctx.fillStyle = '#b3392e';
  for (const e of G.enemies) if (e.hull > 0) {
    ctx.beginPath(); ctx.arc(mx + e.x * sx, my + e.y * sy, 3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(mx + G.ship.x * sx, my + G.ship.y * sy, 3.6, 0, Math.PI * 2); ctx.fill();
  ctx.font = '10px Georgia, serif';
  ctx.fillStyle = '#e8d5a8';
  ctx.textAlign = 'left';
  ctx.fillText('CHART', mx + 6, my + 13);
  ctx.restore();
}
