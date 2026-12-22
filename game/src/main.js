// Lagoon Legends Kart GP — a top-down kart racer on the Lumen Lagoon circuit.
// 8 karts, 3 laps, item boxes (boost / shield / banana / star), drift-boosts,
// boost pads, skid marks and a live minimap. Keyboard + mouse, synthesized
// sound, no libraries, no network, no assets: every pixel is drawn in code.
//
// Screenshot poses (honest mid-race states for the entry screenshots):
//   ?shot=grid    countdown on the start grid, all 8 karts lined up
//   ?shot=race    lap 2 battle, item boxes ahead, banana in hand
//   ?shot=boost   final lap, star-boost flames and a shield bubble
//   ?shot=finish  crossing the line first, confetti + results board
import { PTS, SAMPLES as N, TRACK_W, WORLD, at, nearest, scenery, ITEM_ROWS, BOOST_PADS } from './track.js';
import { Sfx } from './audio.js';

const cv = document.getElementById('game'), ctx = cv.getContext('2d');
const W = 1280, H = 720, LAPS = 3;
const sfx = new Sfx();
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const SCENE = scenery();

const RACERS = [
  { name: 'YOU · Pip', body: '#12b5a5', trim: '#0a6e64', helmet: '#ffd23f' },
  { name: 'Momo', body: '#ef476f', trim: '#a4133c', helmet: '#ffffff' },
  { name: 'Rex', body: '#f4841f', trim: '#9a4a08', helmet: '#263238' },
  { name: 'Luna', body: '#7b5ea7', trim: '#4a3570', helmet: '#e8dff5' },
  { name: 'Bolt', body: '#2f7fe0', trim: '#17508f', helmet: '#ffe45e' },
  { name: 'Ivy', body: '#57a639', trim: '#33691e', helmet: '#fff3d6' },
  { name: 'Ziggy', body: '#e63946', trim: '#8d1d27', helmet: '#f1fa8c' },
  { name: 'Nori', body: '#f2c14e', trim: '#a97b12', helmet: '#37474f' },
];
const ITEMS = ['boost', 'shield', 'banana', 'star'];
const ITEM_LABEL = { boost: 'TURBO BOOST', shield: 'BUBBLE SHIELD', banana: 'BANANA PEEL', star: 'LAGOON STAR' };

let state, keys = {}, mouse = { x: 0, y: 0, down: false };
function fit() {
  const s = Math.min(innerWidth / W, innerHeight / H);
  cv.style.width = Math.floor(W * s) + 'px'; cv.style.height = Math.floor(H * s) + 'px';
}
addEventListener('resize', fit); fit();

function makeKart(i, gridSlot) {
  const row = Math.floor(gridSlot / 2), col = gridSlot % 2;
  const idx = -14 - row * 11, lat = col ? 46 : -46;
  const p = at(idx, lat);
  return {
    i, name: RACERS[i].name, x: p.x, y: p.y, ang: p.ang, vx: 0, vy: 0,
    idx: ((idx % N) + N) % N, prog: idx, lap: 1, finished: false, finishTime: 0,
    item: null, shield: 0, star: 0, boost: 0, spin: 0, drift: 0, driftCharge: 0,
    skill: i === 0 ? 1 : 0.9 + ((i * 37) % 10) / 90, lane: (i % 3 - 1) * 34,
    aiItemTimer: 4 + i * 1.7, offroad: false, speed: 0,
  };
}
function newRace() {
  const order = [1, 2, 3, 4, 0, 5, 6, 7];           // player starts 5th on the grid
  const karts = RACERS.map((_, i) => makeKart(i, order.indexOf(i)));
  return {
    mode: 'title', t: 0, raceTime: 0, count: 3.6, countShown: 4, karts,
    boxes: ITEM_ROWS.flatMap(r => [-52, 0, 52].map(lat => ({ ...at(r, lat), idx: r, lat, timer: 0 }))),
    bananas: [], particles: [], skids: [], confetti: [],
    cam: { x: karts[0].x, y: karts[0].y, zoom: 0.92 },
    msg: '', msgUntil: 0, help: false, paused: false, results: null, shake: 0,
  };
}
state = newRace();
const player = () => state.karts[0];
const standings = () => [...state.karts].sort((a, b) =>
  (b.finished - a.finished) || (a.finished ? a.finishTime - b.finishTime : b.prog - a.prog));
const positionOf = k => standings().indexOf(k) + 1;
function say(msg, dur = 2.2) { state.msg = msg; state.msgUntil = state.t + dur; }
const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}.${Math.floor((s % 1) * 10)}`;
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };

// ---------- race logic ----------
function giveItem(k) {
  const pos = positionOf(k);
  const pool = pos <= 2 ? ['banana', 'shield', 'boost'] : pos >= 6 ? ['star', 'boost', 'boost', 'shield'] : ITEMS;
  k.item = pool[Math.floor(Math.random() * pool.length)];
  if (k.i === 0) { sfx.pickup(); say('Got ' + ITEM_LABEL[k.item] + ' — SPACE to use!'); }
}
function useItem(k) {
  if (!k.item || k.spin > 0) return;
  const it = k.item; k.item = null;
  if (it === 'boost') { k.boost = Math.max(k.boost, 1.5); if (k.i === 0) sfx.boost(); }
  if (it === 'shield') { k.shield = 9; if (k.i === 0) sfx.shield(); }
  if (it === 'star') { k.star = 5; k.boost = Math.max(k.boost, 5); if (k.i === 0) { sfx.boost(); say('LAGOON STAR! Invincible!'); } }
  if (it === 'banana') {
    state.bananas.push({ x: k.x - Math.cos(k.ang) * 40, y: k.y - Math.sin(k.ang) * 40, owner: k.i, age: 0 });
    if (k.i === 0) sfx.banana();
  }
}
function spinOut(k) {
  if (k.shield > 0) { k.shield = 0; burst(k.x, k.y, '#7fd8ff', 16); if (k.i === 0) { sfx.shield(); say('Shield saved you!'); } return; }
  if (k.star > 0) return;
  k.spin = 1.15; k.vx *= 0.25; k.vy *= 0.25;
  burst(k.x, k.y, '#ffd23f', 14);
  if (k.i === 0) { sfx.spin(); say('You slipped on a banana!'); state.shake = 0.35; }
}
function burst(x, y, color, n, spd = 130) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.28, v = spd * (0.3 + Math.random());
    state.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.5 + Math.random() * 0.5, color, r: 2 + Math.random() * 4 });
  }
}
function driveKart(k, dt, input) {
  const fx = Math.cos(k.ang), fy = Math.sin(k.ang);
  let fSpeed = k.vx * fx + k.vy * fy;
  const boosting = k.boost > 0;
  const maxF = (k.offroad && !boosting ? 205 : 392) * (k.i === 0 ? 1 : k.skill) * (boosting ? 1.38 : 1);
  if (k.spin > 0) { k.spin -= dt; k.ang += dt * 11; }
  else {
    const steerAuthority = Math.min(1, Math.abs(fSpeed) / 130) * (fSpeed < 0 ? -1 : 1);
    const drifting = input.drift && Math.abs(fSpeed) > 215 && input.steer !== 0;
    k.ang += input.steer * (drifting ? 2.55 : 2.05) * steerAuthority * dt;
    if (drifting) {
      k.driftCharge = Math.min(1.4, k.driftCharge + dt);
      if (Math.random() < 0.75) state.particles.push({ x: k.x - fx * 20, y: k.y - fy * 20, vx: -k.vx * 0.2, vy: -k.vy * 0.2, life: 0.45, color: k.driftCharge > 0.75 ? '#ffb703' : '#cfd8dc', r: 4 + Math.random() * 5 });
    } else if (k.driftCharge > 0.75) { k.boost = Math.max(k.boost, 0.85); if (k.i === 0) { sfx.boost(); say('Drift boost!'); } k.driftCharge = 0; }
    else k.driftCharge = Math.max(0, k.driftCharge - dt * 2);
    if (input.gas && fSpeed < maxF) { k.vx += fx * 335 * dt; k.vy += fy * 335 * dt; }
    if (input.brake) {
      if (fSpeed > 25) { k.vx -= fx * 460 * dt; k.vy -= fy * 460 * dt; }
      else if (fSpeed > -135) { k.vx -= fx * 210 * dt; k.vy -= fy * 210 * dt; }
    }
    if (boosting) { k.vx += fx * 520 * dt; k.vy += fy * 520 * dt; }
  }
  // grip: kill sideways velocity (less while drifting = slides), plus drag
  const nfx = Math.cos(k.ang), nfy = Math.sin(k.ang);
  const fwd = k.vx * nfx + k.vy * nfy;
  let latx = k.vx - nfx * fwd, laty = k.vy - nfy * fwd;
  const grip = Math.exp(-(input.drift && k.spin <= 0 ? 2.1 : 7.5) * dt);
  latx *= grip; laty *= grip;
  const drag = Math.exp(-(k.offroad ? 0.85 : 0.32) * dt);
  k.vx = (nfx * fwd + latx) * drag; k.vy = (nfy * fwd + laty) * drag;
  k.x += k.vx * dt; k.y += k.vy * dt;
  k.x = Math.max(30, Math.min(WORLD.w - 30, k.x));
  k.y = Math.max(30, Math.min(WORLD.h - 30, k.y));
  k.speed = Math.hypot(k.vx, k.vy);
  k.boost = Math.max(0, k.boost - dt); k.shield = Math.max(0, k.shield - dt); k.star = Math.max(0, k.star - dt);
  // skid marks + exhaust
  const sliding = Math.hypot(latx, laty) > 95 && k.speed > 180;
  if (sliding || (boosting && k.speed > 300)) {
    for (const s of [-13, 13]) state.skids.push({ x: k.x - nfx * 16 - nfy * s, y: k.y - nfy * 16 + nfx * s, life: 9 });
    if (state.skids.length > 900) state.skids.splice(0, state.skids.length - 900);
  }
  if (boosting) for (let i = 0; i < 2; i++)
    state.particles.push({ x: k.x - nfx * 26, y: k.y - nfy * 26, vx: -nfx * 260 + (Math.random() - 0.5) * 70, vy: -nfy * 260 + (Math.random() - 0.5) * 70, life: 0.32, color: ['#ff8500', '#ffb703', '#ffe45e'][i % 3], r: 6 + Math.random() * 7 });
  else if (input.gas && Math.random() < 0.35)
    state.particles.push({ x: k.x - nfx * 24, y: k.y - nfy * 24, vx: -nfx * 60, vy: -nfy * 60 - 18, life: 0.5, color: 'rgba(255,255,255,.75)', r: 4 + Math.random() * 4 });
  // progress / laps
  const near = nearest(k.x, k.y, k.idx);
  let d = near.idx - k.idx;
  if (d > N / 2) d -= N; if (d < -N / 2) d += N;
  k.prog += d; k.idx = near.idx; k.offroad = Math.abs(near.lat) > TRACK_W / 2 - 6;
  const newLap = Math.min(LAPS, Math.floor(Math.max(0, k.prog) / N) + 1);
  if (newLap > k.lap && !k.finished) {
    k.lap = newLap;
    if (k.i === 0) { sfx.lap(); say(newLap === LAPS ? 'FINAL LAP!' : `Lap ${newLap} of ${LAPS}`); }
  }
  if (!k.finished && k.prog >= LAPS * N) {
    k.finished = true; k.finishTime = state.raceTime;
    if (k.i === 0) finishRace();
  }
  // boost pads
  for (const pad of BOOST_PADS) {
    const p = at(pad, 0);
    if ((k.x - p.x) ** 2 + (k.y - p.y) ** 2 < 62 ** 2 && k.boost < 0.7) {
      k.boost = Math.max(k.boost, 0.95);
      if (k.i === 0) sfx.boost();
    }
  }
}
function aiInput(k, dt) {
  const look = 14 + k.speed * 0.045;
  // gentle rubber-banding keeps the pack honest but beatable
  const gap = player().prog - k.prog;
  const target = at(k.idx + look, k.lane + Math.sin(state.t * 0.35 + k.i * 2.1) * 22);
  const want = Math.atan2(target.y - k.y, target.x - k.x);
  const diff = angDiff(want, k.ang);
  const curveAhead = PTS[(k.idx + 34) % N].curve;
  const targetSpeed = (curveAhead > 0.34 ? 238 : curveAhead > 0.2 ? 300 : 400) * k.skill * (gap > 90 ? 1.045 : gap < -90 ? 0.965 : 1);
  k.aiItemTimer -= dt;
  if (k.item && k.aiItemTimer <= 0) { useItem(k); k.aiItemTimer = 5 + Math.random() * 6; }
  // swerve around bananas just ahead
  let steer = Math.max(-1, Math.min(1, diff * 2.4));
  for (const b of state.bananas) {
    const dx = b.x - k.x, dy = b.y - k.y, dist = Math.hypot(dx, dy);
    if (dist < 105 && dx * Math.cos(k.ang) + dy * Math.sin(k.ang) > 30)
      steer += (dx * -Math.sin(k.ang) + dy * Math.cos(k.ang)) > 0 ? -0.9 : 0.9;
  }
  return { steer: Math.max(-1, Math.min(1, steer)), gas: k.speed < targetSpeed + 40, brake: k.speed > targetSpeed + 55 && Math.abs(diff) > 0.25, drift: Math.abs(diff) > 0.62 && k.speed > 270 };
}
function finishRace() {
  state.mode = 'finished';
  const rows = standings().map((k, i) => ({
    name: k.name, i: k.i, pos: i + 1,
    time: k.finished ? k.finishTime : state.raceTime + Math.max(0, (LAPS * N - k.prog)) / 95,
  }));
  state.results = rows;
  sfx.fanfare();
  for (let i = 0; i < 160; i++) state.confetti.push({
    x: player().x + (Math.random() - 0.5) * 700, y: player().y - 320 + Math.random() * 420,
    vx: (Math.random() - 0.5) * 60, vy: 90 + Math.random() * 130, a: Math.random() * 6.28,
    color: ['#ef476f', '#ffd23f', '#12b5a5', '#2f7fe0', '#f4841f'][i % 5],
  });
}
function update(dt) {
  state.t += dt;
  for (const p of state.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
  state.particles = state.particles.filter(p => p.life > 0);
  for (const s of state.skids) s.life -= dt;
  state.skids = state.skids.filter(s => s.life > 0);
  for (const c of state.confetti) { c.x += c.vx * dt; c.y += c.vy * dt; c.a += dt * 5; }
  state.shake = Math.max(0, state.shake - dt);
  if (state.mode === 'countdown') {
    state.count -= dt;
    const shown = Math.ceil(state.count);
    if (shown !== state.countShown && shown >= 0) { state.countShown = shown; sfx.count(shown === 0); }
    if (state.count <= 0) { state.mode = 'race'; say('GO! GO! GO!', 1.4); }
    return;
  }
  if (state.mode !== 'race' && state.mode !== 'finished') return;
  state.raceTime += dt;
  const p = player();
  const input = state.mode === 'finished'
    ? aiInput(p, dt)
    : {
        steer: (keys.left ? -1 : 0) + (keys.right ? 1 : 0) + (mouse.down && mouse.y > H - 150 ? (mouse.x < W / 2 ? -1 : 1) : 0),
        gas: !!keys.gas || (mouse.down && mouse.y <= H - 150),
        brake: !!keys.brake, drift: !!keys.drift,
      };
  driveKart(p, dt, input);
  for (const k of state.karts) if (k.i !== 0) driveKart(k, dt, aiInput(k, dt));
  // kart-vs-kart bumps (star karts plough through)
  for (let a = 0; a < 8; a++) for (let b = a + 1; b < 8; b++) {
    const A = state.karts[a], B = state.karts[b];
    const dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy);
    if (d > 0 && d < 46) {
      const push = (46 - d) / 2, ux = dx / d, uy = dy / d;
      A.x -= ux * push; A.y -= uy * push; B.x += ux * push; B.y += uy * push;
      if (A.star > 0 && B.spin <= 0) spinOut(B);
      if (B.star > 0 && A.spin <= 0) spinOut(A);
      if ((A.i === 0 || B.i === 0) && Math.abs(A.speed - B.speed) > 90) { sfx.bump(); state.shake = Math.max(state.shake, 0.14); }
    }
  }
  // item boxes
  for (const box of state.boxes) {
    box.timer = Math.max(0, box.timer - dt);
    if (box.timer > 0) continue;
    for (const k of state.karts)
      if (!k.item && (k.x - box.x) ** 2 + (k.y - box.y) ** 2 < 40 ** 2) { giveItem(k); box.timer = 6; break; }
  }
  // bananas
  for (const b of state.bananas) b.age += dt;
  state.bananas = state.bananas.filter(b => {
    for (const k of state.karts)
      if (b.age > 0.6 && k.spin <= 0 && (k.x - b.x) ** 2 + (k.y - b.y) ** 2 < 30 ** 2) { spinOut(k); return false; }
    return b.age < 45;
  });
  sfx.engine(Math.min(1, p.speed / 480), state.mode === 'race');
}

// ---------- drawing ----------
const rr = (x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
function trackPath() {
  ctx.beginPath();
  PTS.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
  ctx.closePath();
}
function drawWorld() {
  const p = player();
  const lookX = p.x + Math.cos(p.ang) * 90, lookY = p.y + Math.sin(p.ang) * 90;
  if (!SHOT) {
    state.cam.x += (lookX - state.cam.x) * 0.08;
    state.cam.y += (lookY - state.cam.y) * 0.08;
  }
  const zoom = state.cam.zoom;
  ctx.save();
  ctx.translate(W / 2, H / 2); ctx.scale(zoom, zoom);
  const sh = state.shake * 14;
  ctx.translate(-state.cam.x + (Math.random() - 0.5) * sh, -state.cam.y + (Math.random() - 0.5) * sh);
  const vx = state.cam.x - W / zoom / 2 - 80, vy = state.cam.y - H / zoom / 2 - 80;
  const vw = W / zoom + 160, vh = H / zoom + 160;
  const vis = (x, y, m = 90) => x > vx - m && x < vx + vw + m && y > vy - m && y < vy + vh + m;
  // meadow with mowing stripes
  const grad = ctx.createLinearGradient(0, 0, WORLD.w, WORLD.h);
  grad.addColorStop(0, '#69b455'); grad.addColorStop(0.55, '#57a047'); grad.addColorStop(1, '#478a3c');
  ctx.fillStyle = grad; ctx.fillRect(vx, vy, vw, vh);
  ctx.fillStyle = 'rgba(255,255,255,.05)';
  for (let x = Math.floor(vx / 180) * 180; x < vx + vw; x += 360) ctx.fillRect(x, vy, 180, vh);
  // lagoon lake in the infield
  ctx.save(); ctx.translate(1290, 830); ctx.rotate(-0.18);
  const lake = ctx.createRadialGradient(-60, -40, 40, 0, 0, 330);
  lake.addColorStop(0, '#8fe3f0'); lake.addColorStop(0.7, '#3fb6cf'); lake.addColorStop(1, '#2a93ad');
  ctx.fillStyle = lake; ctx.beginPath(); ctx.ellipse(0, 0, 335, 205, 0, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#e8d9a0'; ctx.lineWidth = 16; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 4;
  for (const [x, y, r] of [[-140, -50, 70], [60, 30, 95], [170, -80, 55], [-40, 95, 60]]) {
    ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.32, 0, 0.3, 2.6); ctx.stroke();
  }
  ctx.restore();
  // flowers + rocks
  const fc = ['#ffd23f', '#ff8fab', '#ffffff', '#c77dff', '#ff9e5e'];
  for (const f of SCENE.flowers) if (vis(f.x, f.y, 20)) {
    ctx.fillStyle = fc[f.c]; ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#fff7cc'; ctx.beginPath(); ctx.arc(f.x, f.y, f.r * 0.4, 0, 6.29); ctx.fill();
  }
  for (const r of SCENE.rocks) if (vis(r.x, r.y)) {
    ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(r.x + 5, r.y + 7, r.r, r.r * 0.7, r.a, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#9aa5a1'; ctx.beginPath(); ctx.ellipse(r.x, r.y, r.r, r.r * 0.78, r.a, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#bcc6c2'; ctx.beginPath(); ctx.ellipse(r.x - r.r * 0.3, r.y - r.r * 0.3, r.r * 0.5, r.r * 0.34, r.a, 0, 6.29); ctx.fill();
  }
  // kerbs, asphalt, edge + centre lines
  ctx.lineJoin = ctx.lineCap = 'round';
  trackPath(); ctx.strokeStyle = '#f4f1e6'; ctx.lineWidth = TRACK_W + 30; ctx.stroke();
  trackPath(); ctx.strokeStyle = '#d63a3a'; ctx.lineWidth = TRACK_W + 30;
  ctx.setLineDash([46, 46]); ctx.stroke(); ctx.setLineDash([]);
  trackPath(); ctx.strokeStyle = '#3d4348'; ctx.lineWidth = TRACK_W; ctx.stroke();
  trackPath(); ctx.strokeStyle = '#454c52'; ctx.lineWidth = TRACK_W - 34; ctx.stroke();
  trackPath(); ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 5;
  ctx.setLineDash([34, 40]); ctx.stroke(); ctx.setLineDash([]);
  // skid marks
  ctx.fillStyle = 'rgba(20,20,22,.4)';
  for (const s of state.skids) if (vis(s.x, s.y, 20)) { ctx.globalAlpha = Math.min(0.5, s.life / 9); ctx.beginPath(); ctx.arc(s.x, s.y, 5.5, 0, 6.29); ctx.fill(); }
  ctx.globalAlpha = 1;
  // start/finish checker strip + grid slots
  const s0 = PTS[0];
  ctx.save(); ctx.translate(s0.x + s0.tx * 36, s0.y + s0.ty * 36); ctx.rotate(Math.atan2(s0.ty, s0.tx));
  for (let r = 0; r < 2; r++) for (let c = 0; c < 12; c++) {
    ctx.fillStyle = (r + c) % 2 ? '#16181a' : '#ffffff';
    ctx.fillRect(-14 + r * 14, -TRACK_W / 2 + c * (TRACK_W / 12), 14, TRACK_W / 12);
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 4;
  for (let slot = 0; slot < 8; slot++) {
    const g = at(-14 - Math.floor(slot / 2) * 11, slot % 2 ? 46 : -46);
    ctx.save(); ctx.translate(g.x, g.y); ctx.rotate(g.ang);
    ctx.strokeRect(-30, -22, 60, 44); ctx.restore();
  }
  // boost pads
  for (const pad of BOOST_PADS) {
    const q = at(pad, 0); if (!vis(q.x, q.y, 140)) continue;
    ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.ang);
    ctx.fillStyle = 'rgba(255,150,20,.9)'; rr(-34, -52, 68, 104, 10); ctx.fill();
    ctx.strokeStyle = '#fff3d6'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    for (const ox of [-18, 2, 22]) { ctx.beginPath(); ctx.moveTo(ox - 12, -30); ctx.lineTo(ox + 10, 0); ctx.lineTo(ox - 12, 30); ctx.stroke(); }
    ctx.restore();
  }
  // item boxes: spinning rainbow cubes with a ?
  for (const box of state.boxes) {
    if (box.timer > 0 || !vis(box.x, box.y, 80)) continue;
    const bob = Math.sin(state.t * 3 + box.idx) * 4;
    ctx.save(); ctx.translate(box.x, box.y + bob); ctx.rotate(Math.sin(state.t * 2 + box.idx) * 0.35);
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(4, 24 - bob, 22, 8, 0, 0, 6.29); ctx.fill();
    const g = ctx.createLinearGradient(-22, -22, 22, 22);
    g.addColorStop(0, '#ff8fab'); g.addColorStop(0.35, '#ffd23f'); g.addColorStop(0.7, '#4cc9f0'); g.addColorStop(1, '#7b5ea7');
    ctx.fillStyle = g; rr(-23, -23, 46, 46, 9); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = 3.5; rr(-23, -23, 46, 46, 9); ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.font = '900 32px system-ui,sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('?', 0, 2);
    ctx.restore();
  }
  // bananas
  for (const b of state.bananas) drawBanana(b.x, b.y, 1.15);
  // grandstand + tents near the start
  for (const tr of SCENE.trees) if (vis(tr.x, tr.y, 110)) drawTree(tr);
  drawGrandstand(140, 600);
  drawTent(2280, 1080, '#ef476f'); drawTent(2380, 980, '#2f7fe0'); drawTent(180, 1420, '#f4841f');
  // start arch banner
  drawArch();
  // karts, sorted so lower ones overlap naturally
  for (const k of [...state.karts].sort((a, b) => a.y - b.y)) drawKart(k);
  // particles + confetti
  for (const pt of state.particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, pt.life * 2)); ctx.fillStyle = pt.color;
    ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, 6.29); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const c of state.confetti) {
    ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.a); ctx.fillStyle = c.color;
    ctx.fillRect(-6, -3, 12, 6); ctx.restore();
  }
  ctx.restore();
  // soft vignette
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(4,26,22,.34)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
}
function drawBanana(x, y, s = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.rotate(0.6);
  ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.beginPath(); ctx.ellipse(3, 9, 15, 5, 0, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 8; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(0, -4, 13, 0.25, 2.7); ctx.stroke();
  ctx.strokeStyle = '#e0a800'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(0, -4, 13, 0.25, 2.7); ctx.stroke();
  ctx.fillStyle = '#6d4c00'; ctx.fillRect(9, -17, 5, 8);
  ctx.restore();
}
function drawTree(tr) {
  ctx.fillStyle = 'rgba(0,0,0,.2)';
  ctx.beginPath(); ctx.ellipse(tr.x + tr.r * 0.35, tr.y + tr.r * 0.4, tr.r, tr.r * 0.62, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#7a4a21'; ctx.beginPath(); ctx.arc(tr.x, tr.y, tr.r * 0.2, 0, 6.29); ctx.fill();
  const greens = ['#2e7d32', '#388e3c', '#43a047', '#2f9e63'];
  for (const [ox, oy, rr2, ci] of [[0, 0, 1, 0], [-0.45, -0.3, 0.66, 1], [0.45, -0.25, 0.62, 2], [0, -0.55, 0.58, 3], [-0.15, 0.4, 0.6, 1]]) {
    ctx.fillStyle = greens[(ci + Math.floor(tr.hue * 3)) % 4];
    ctx.beginPath(); ctx.arc(tr.x + ox * tr.r, tr.y + oy * tr.r, tr.r * rr2, 0, 6.29); ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,220,.35)';
  ctx.beginPath(); ctx.arc(tr.x - tr.r * 0.3, tr.y - tr.r * 0.45, tr.r * 0.34, 0, 6.29); ctx.fill();
}
function drawTent(x, y, color) {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.ellipse(8, 34, 62, 18, 0, 0, 6.29); ctx.fill();
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i % 2 ? '#ffffff' : color;
    ctx.beginPath(); ctx.moveTo(0, -58);
    ctx.lineTo(-62 + i * 21, 30); ctx.lineTo(-62 + (i + 1) * 21, 30); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#37474f'; ctx.fillRect(-2, -86, 4, 30);
  ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(2, -86); ctx.lineTo(30, -78); ctx.lineTo(2, -70); ctx.closePath(); ctx.fill();
  ctx.restore();
}
function drawGrandstand(x, y) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(0.5);
  ctx.fillStyle = 'rgba(0,0,0,.22)'; rr(-118, -52, 250, 128, 12); ctx.fill();
  ctx.fillStyle = '#eceff1'; rr(-126, -62, 250, 128, 12); ctx.fill();
  const crowd = ['#ef476f', '#ffd23f', '#2f7fe0', '#57a639', '#f4841f', '#7b5ea7', '#ffffff'];
  let seed = 99; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let row = 0; row < 5; row++) for (let i = 0; i < 26; i++) {
    ctx.fillStyle = crowd[Math.floor(rnd() * crowd.length)];
    ctx.beginPath(); ctx.arc(-108 + i * 8.6 + rnd() * 3, -38 + row * 17, 4.6, 0, 6.29); ctx.fill();
  }
  ctx.fillStyle = '#d63a3a'; rr(-126, -62, 250, 20, 9); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.font = '900 15px system-ui,sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('LAGOON GRANDSTAND', 0, -48);
  ctx.restore();
}
function drawArch() {
  const s0 = PTS[0], ang = Math.atan2(s0.ty, s0.tx);
  ctx.save(); ctx.translate(s0.x, s0.y); ctx.rotate(ang);
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#37474f'; rr(-13, side * (TRACK_W / 2 + 16) - 13, 26, 26, 5); ctx.fill();
    ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(0, side * (TRACK_W / 2 + 16), 8, 0, 6.29); ctx.fill();
  }
  ctx.fillStyle = '#0a6e64'; rr(-17, -TRACK_W / 2 - 30, 34, TRACK_W + 60, 10); ctx.fill();
  ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 3; rr(-17, -TRACK_W / 2 - 30, 34, TRACK_W + 60, 10); ctx.stroke();
  ctx.save(); ctx.rotate(Math.PI / 2);
  ctx.fillStyle = '#ffffff'; ctx.font = '900 25px system-ui,sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('★ LUMEN LAGOON GP ★', 0, 1);
  ctx.restore(); ctx.restore();
}
function drawKart(k) {
  const c = RACERS[k.i];
  ctx.save(); ctx.translate(k.x, k.y);
  ctx.fillStyle = 'rgba(0,0,0,.3)';
  ctx.beginPath(); ctx.ellipse(4, 9, 30, 19, k.ang, 0, 6.29); ctx.fill();
  ctx.rotate(k.ang);
  // wheels
  ctx.fillStyle = '#1c1f22';
  for (const [x, y] of [[17, -19], [17, 19], [-17, -20], [-17, 20]]) { rr(x - 9, y - 6, 18, 12, 4); ctx.fill(); }
  ctx.fillStyle = '#eceff1';
  for (const [x, y] of [[17, -19], [17, 19], [-17, -20], [-17, 20]]) { ctx.beginPath(); ctx.arc(x, y, 3.6, 0, 6.29); ctx.fill(); }
  // body: nose, side pods, seat, spoiler
  const g = ctx.createLinearGradient(-26, 0, 30, 0);
  g.addColorStop(0, c.trim); g.addColorStop(0.55, c.body); g.addColorStop(1, c.body);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(32, 0); ctx.quadraticCurveTo(28, -15, 12, -16); ctx.lineTo(-14, -17);
  ctx.quadraticCurveTo(-26, -16, -26, -7); ctx.lineTo(-26, 7);
  ctx.quadraticCurveTo(-26, 16, -14, 17); ctx.lineTo(12, 16);
  ctx.quadraticCurveTo(28, 15, 32, 0); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.28)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#ffffff'; rr(6, -5, 22, 10, 5); ctx.fill();            // nose stripe
  ctx.fillStyle = c.trim; rr(-31, -21, 9, 42, 4); ctx.fill();              // spoiler
  ctx.fillStyle = '#263238'; rr(-16, -12, 20, 24, 7); ctx.fill();          // seat
  // driver: suit, arms, helmet with visor
  ctx.fillStyle = c.trim; ctx.beginPath(); ctx.arc(-4, 0, 11, 0, 6.29); ctx.fill();
  ctx.strokeStyle = c.trim; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-2, -8); ctx.lineTo(9, -9); ctx.moveTo(-2, 8); ctx.lineTo(9, 9); ctx.stroke();
  ctx.strokeStyle = '#263238'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(11, 0, 7, -1.2, 1.2); ctx.stroke();             // steering wheel
  ctx.fillStyle = c.helmet; ctx.beginPath(); ctx.arc(-5, 0, 10.5, 0, 6.29); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = '#263238'; ctx.beginPath(); ctx.ellipse(0, 0, 6, 8, 0, -1.25, 1.25); ctx.fill(); // visor
  ctx.fillStyle = c.body; rr(-15, -3, 12, 6, 3); ctx.fill();               // helmet stripe
  if (k.star > 0) {
    ctx.fillStyle = '#ffe45e'; ctx.font = '30px system-ui'; ctx.textAlign = 'center';
    ctx.fillText('★', -4, -22 + Math.sin(state.t * 9) * 3);
  }
  ctx.restore();
  if (k.shield > 0) {
    ctx.strokeStyle = 'rgba(127,216,255,.95)'; ctx.lineWidth = 3.5;
    ctx.fillStyle = 'rgba(127,216,255,.18)';
    ctx.beginPath(); ctx.arc(k.x, k.y, 40 + Math.sin(state.t * 6) * 2.5, 0, 6.29); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(k.x, k.y, 34, state.t * 2.4, state.t * 2.4 + 1.7); ctx.stroke();
  }
  // name tag
  ctx.font = k.i === 0 ? '900 15px system-ui,sans-serif' : '700 13px system-ui,sans-serif';
  ctx.textAlign = 'center';
  const label = k.i === 0 ? '▼ YOU · Pip' : k.name;
  const wdt = ctx.measureText(label).width + 14;
  ctx.fillStyle = k.i === 0 ? 'rgba(10,110,100,.92)' : 'rgba(18,28,26,.62)';
  rr(k.x - wdt / 2, k.y - 56, wdt, 21, 10); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.fillText(label, k.x, k.y - 41);
}

// ---------- HUD ----------
const BTNS = [];
function button(id, x, y, w, h, label, fill = '#0a6e64') {
  BTNS.push({ id, x, y, w, h });
  const hover = mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
  ctx.fillStyle = 'rgba(0,0,0,.28)'; rr(x, y + 4, w, h, 13); ctx.fill();
  ctx.fillStyle = hover ? '#12b5a5' : fill; rr(x, y, w, h, 13); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 2; rr(x, y, w, h, 13); ctx.stroke();
  ctx.fillStyle = '#ffffff'; ctx.font = '900 21px system-ui,sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label, x + w / 2, y + h / 2 + 1);
  ctx.textBaseline = 'alphabetic';
}
function panel(x, y, w, h, alpha = 0.82) {
  ctx.fillStyle = `rgba(9,32,29,${alpha})`; rr(x, y, w, h, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(255,210,63,.75)'; ctx.lineWidth = 2.5; rr(x, y, w, h, 16); ctx.stroke();
}
function drawItemIcon(kind, cx, cy, s) {
  ctx.save(); ctx.translate(cx, cy); ctx.scale(s, s);
  if (kind === 'boost') {
    ctx.fillStyle = '#ff8500'; ctx.beginPath();
    ctx.moveTo(4, -26); ctx.lineTo(-14, 4); ctx.lineTo(-2, 4); ctx.lineTo(-6, 26); ctx.lineTo(16, -6); ctx.lineTo(3, -6);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffe45e'; ctx.beginPath();
    ctx.moveTo(2, -14); ctx.lineTo(-7, 3); ctx.lineTo(0, 3); ctx.lineTo(-2, 15); ctx.lineTo(9, -4); ctx.lineTo(1, -4);
    ctx.closePath(); ctx.fill();
  } else if (kind === 'shield') {
    ctx.strokeStyle = '#7fd8ff'; ctx.lineWidth = 5; ctx.fillStyle = 'rgba(127,216,255,.25)';
    ctx.beginPath(); ctx.arc(0, 0, 22, 0, 6.29); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(0, 0, 15, -2.4, -0.9); ctx.stroke();
  } else if (kind === 'banana') drawBanana(0, 4, 1.7);
  else if (kind === 'star') {
    ctx.fillStyle = '#ffd23f'; ctx.strokeStyle = '#e0a800'; ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 12 : 27, a = -Math.PI / 2 + i * Math.PI / 5;
      i ? ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r) : ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#263238';
    ctx.beginPath(); ctx.arc(-6, -2, 2.6, 0, 6.29); ctx.arc(6, -2, 2.6, 0, 6.29); ctx.fill();
    ctx.strokeStyle = '#263238'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(0, 3, 7, 0.25, Math.PI - 0.25); ctx.stroke();
  }
  ctx.restore();
}
function drawHUD() {
  BTNS.length = 0;
  const p = player(), pos = positionOf(p);
  // position + lap (top-left)
  panel(18, 16, 252, 104);
  ctx.textAlign = 'left'; ctx.fillStyle = '#ffd23f';
  ctx.font = '900 56px system-ui,sans-serif';
  ctx.fillText(pos + (pos === 1 ? 'st' : pos === 2 ? 'nd' : pos === 3 ? 'rd' : 'th'), 36, 78);
  ctx.fillStyle = '#ffffff'; ctx.font = '800 19px system-ui,sans-serif';
  ctx.fillText(`of 8 racers`, 150, 52);
  ctx.font = '900 24px system-ui,sans-serif';
  ctx.fillText(`LAP ${Math.min(LAPS, p.lap)}/${LAPS}`, 150, 84);
  ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.font = '700 16px system-ui,sans-serif';
  ctx.fillText('⏱ ' + fmt(state.raceTime), 36, 108);
  const fin = state.mode === 'finished';
  // standings (top-right)
  if (!fin) {
  panel(W - 226, 16, 208, 196, 0.72);
  ctx.fillStyle = '#ffd23f'; ctx.font = '900 16px system-ui,sans-serif';
  ctx.fillText('STANDINGS', W - 208, 42);
  standings().forEach((k, i) => {
    const y = 66 + i * 18;
    ctx.fillStyle = RACERS[k.i].body; ctx.beginPath(); ctx.arc(W - 196, y - 5, 6, 0, 6.29); ctx.fill();
    ctx.fillStyle = k.i === 0 ? '#ffd23f' : '#ffffff';
    ctx.font = k.i === 0 ? '900 15px system-ui,sans-serif' : '700 15px system-ui,sans-serif';
    ctx.fillText(`${i + 1}. ${k.name}`, W - 182, y);
  });
  }
  // item slot (bottom-left, clickable)
  panel(18, H - 128, 112, 112, 0.85);
  BTNS.push({ id: 'item', x: 18, y: H - 128, w: 112, h: 112 });
  ctx.textAlign = 'center'; ctx.fillStyle = '#ffd23f'; ctx.font = '900 14px system-ui,sans-serif';
  ctx.fillText('ITEM · SPACE', 74, H - 104);
  if (p.item) { drawItemIcon(p.item, 74, H - 62, 1); ctx.fillStyle = '#fff'; ctx.font = '800 13px system-ui,sans-serif'; ctx.fillText(ITEM_LABEL[p.item], 74, H - 26); }
  else { ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.font = '900 40px system-ui,sans-serif'; ctx.fillText('?', 74, H - 48); }
  if (!fin) {
  // speed (bottom-right)
  panel(W - 196, H - 104, 178, 88, 0.78);
  ctx.textAlign = 'right'; ctx.fillStyle = '#ffffff'; ctx.font = '900 44px system-ui,sans-serif';
  ctx.fillText(String(Math.round(p.speed * 0.32)), W - 78, H - 48);
  ctx.font = '800 16px system-ui,sans-serif'; ctx.fillStyle = '#ffd23f';
  ctx.fillText('km/h', W - 36, H - 48);
  ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.font = '700 14px system-ui,sans-serif';
  ctx.fillText(p.boost > 0 ? '🔥 BOOSTING!' : p.offroad ? '🌿 off-road!' : 'Shift = drift', W - 36, H - 26);
  // minimap (bottom centre-right)
  const mx = W - 372, my = H - 314, mw = 330, mh = 176;
  panel(mx - 8, my - 8, mw + 16, mh + 16, 0.66);
  const sx = x => mx + (x / WORLD.w) * mw, sy = y => my + (y / WORLD.h) * mh;
  ctx.beginPath();
  PTS.forEach((q, i) => i ? ctx.lineTo(sx(q.x), sy(q.y)) : ctx.moveTo(sx(q.x), sy(q.y)));
  ctx.closePath();
  ctx.strokeStyle = '#f4f1e6'; ctx.lineWidth = 9; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.strokeStyle = '#3d4348'; ctx.lineWidth = 5.5; ctx.stroke();
  for (const k of state.karts) {
    ctx.fillStyle = RACERS[k.i].body;
    ctx.strokeStyle = k.i === 0 ? '#ffd23f' : '#ffffff'; ctx.lineWidth = k.i === 0 ? 3 : 1.5;
    ctx.beginPath(); ctx.arc(sx(k.x), sy(k.y), k.i === 0 ? 7 : 5, 0, 6.29); ctx.fill(); ctx.stroke();
  }
  // icon buttons
  button('pause', W - 226, 224, 62, 44, state.paused ? '▶' : '❚❚');
  button('help', W - 154, 224, 62, 44, '?');
  button('sound', W - 82, 224, 62, 44, sfx.muted ? '✕♪' : '♪');
  }
  // centre message
  if (state.msg && state.t < state.msgUntil && state.mode !== 'title') {
    ctx.textAlign = 'center'; ctx.font = '900 40px system-ui,sans-serif';
    ctx.lineWidth = 8; ctx.strokeStyle = 'rgba(9,32,29,.85)';
    ctx.strokeText(state.msg, W / 2, 108);
    ctx.fillStyle = '#ffd23f'; ctx.fillText(state.msg, W / 2, 108);
  }
  ctx.textAlign = 'left';
}
function drawCountdown() {
  const n = Math.ceil(state.count);
  // start lights
  panel(W / 2 - 128, 64, 256, 84, 0.88);
  for (let i = 0; i < 3; i++) {
    const lit = state.count > 0 ? i < 4 - n : true;
    ctx.fillStyle = lit ? (state.count <= 0 ? '#37d67a' : '#e63946') : '#37474f';
    ctx.beginPath(); ctx.arc(W / 2 - 72 + i * 72, 106, 27, 0, 6.29); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.5)';
    ctx.beginPath(); ctx.arc(W / 2 - 82 + i * 72, 96, 8, 0, 6.29); ctx.fill();
  }
  ctx.textAlign = 'center'; ctx.font = '900 96px system-ui,sans-serif';
  ctx.lineWidth = 12; ctx.strokeStyle = 'rgba(9,32,29,.85)';
  const label = state.count > 0 ? String(Math.max(1, n)) : 'GO!';
  ctx.strokeText(label, W / 2, 268);
  ctx.fillStyle = state.count > 0 ? '#ffffff' : '#37d67a';
  ctx.fillText(label, W / 2, 268);
  ctx.font = '800 22px system-ui,sans-serif'; ctx.fillStyle = '#ffffff';
  ctx.strokeText('Hold ↑ / W to launch — release on GO for a clean start!', W / 2, 312);
  ctx.fillText('Hold ↑ / W to launch — release on GO for a clean start!', W / 2, 312);
}
function drawTitle() {
  ctx.fillStyle = 'rgba(6,34,30,.45)'; ctx.fillRect(0, 0, W, H);
  panel(W / 2 - 420, 86, 840, 500, 0.9);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23f'; ctx.font = '900 26px system-ui,sans-serif';
  ctx.fillText('★  LUMEN LAGOON CIRCUIT  ★', W / 2, 148);
  ctx.fillStyle = '#ffffff'; ctx.font = '900 74px system-ui,sans-serif';
  ctx.fillText('LAGOON LEGENDS', W / 2, 222);
  ctx.fillStyle = '#12b5a5'; ctx.font = '900 58px system-ui,sans-serif';
  ctx.fillText('KART  GRAND  PRIX', W / 2, 288);
  ctx.fillStyle = '#ffffff'; ctx.font = '700 21px system-ui,sans-serif';
  ctx.fillText('8 karts · 3 laps · item boxes, bananas and drift-boosts.', W / 2, 334);
  ctx.fillText('You are Pip, starting 5th. Beat Momo, Rex, Luna and the pack home!', W / 2, 364);
  // rival strip
  RACERS.forEach((r, i) => {
    const x = W / 2 - 315 + i * 90;
    ctx.fillStyle = r.body; rr(x - 32, 392, 64, 40, 12); ctx.fill();
    ctx.fillStyle = r.helmet; ctx.beginPath(); ctx.arc(x, 412, 14, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.font = '800 14px system-ui,sans-serif';
    ctx.fillText(i === 0 ? 'YOU' : r.name, x, 452);
  });
  button('start', W / 2 - 170, 478, 340, 64, '🏁  START RACE');
  ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.font = '700 17px system-ui,sans-serif';
  ctx.fillText('↑↓←→ / WASD drive · Shift drift · Space item · P pause · H help · M sound', W / 2, 574);
}
function drawResults() {
  const rows = state.results || [];
  const myPos = rows.find(r => r.i === 0)?.pos || 8;
  panel(W - 520, 120, 452, 470, 0.92);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23f'; ctx.font = '900 30px system-ui,sans-serif';
  ctx.fillText(myPos === 1 ? '🏆 YOU WIN THE GP!' : `🏁 FINISHED ${myPos}${myPos === 2 ? 'nd' : myPos === 3 ? 'rd' : 'th'}`, W - 294, 172);
  ctx.fillStyle = '#ffffff'; ctx.font = '700 17px system-ui,sans-serif';
  ctx.fillText('Lumen Lagoon · 3 laps · official results', W - 294, 200);
  rows.forEach((r, i) => {
    const y = 240 + i * 36;
    if (r.i === 0) { ctx.fillStyle = 'rgba(255,210,63,.22)'; rr(W - 492, y - 25, 396, 33, 9); ctx.fill(); }
    ctx.fillStyle = RACERS[r.i].body; ctx.beginPath(); ctx.arc(W - 462, y - 8, 9, 0, 6.29); ctx.fill();
    ctx.textAlign = 'left'; ctx.fillStyle = r.i === 0 ? '#ffd23f' : '#ffffff';
    ctx.font = r.i === 0 ? '900 20px system-ui,sans-serif' : '700 20px system-ui,sans-serif';
    ctx.fillText(`${r.pos}.  ${r.name}${r.pos === 1 ? '  👑' : ''}`, W - 442, y);
    ctx.textAlign = 'right'; ctx.fillText(fmt(r.time), W - 112, y); ctx.textAlign = 'center';
  });
  button('again', W - 464, 516, 340, 56, '↻  RACE AGAIN');
}
function drawHelp() {
  ctx.fillStyle = 'rgba(6,34,30,.55)'; ctx.fillRect(0, 0, W, H);
  panel(W / 2 - 380, 110, 760, 500, 0.94);
  ctx.textAlign = 'center'; ctx.fillStyle = '#ffd23f'; ctx.font = '900 38px system-ui,sans-serif';
  ctx.fillText('HOW TO RACE', W / 2, 172);
  ctx.textAlign = 'left'; ctx.fillStyle = '#ffffff'; ctx.font = '700 21px system-ui,sans-serif';
  const lines = [
    '↑ / W  accelerate        ↓ / S  brake & reverse',
    '← → / A D  steer          Shift  hold in corners to drift',
    'SPACE / E  use item       Click the item box to use it too',
    'Mouse: hold to accelerate, hold low-left / low-right to steer',
    'P pause · R restart · M sound · H this help',
    '',
    'Drive through rainbow ? boxes for a Turbo Boost, Bubble',
    'Shield, Banana Peel or the invincible Lagoon Star. Orange',
    'chevron pads boost you; grass slows you down. Drift long',
    'enough for gold sparks, release Shift, and rocket away!',
  ];
  lines.forEach((l, i) => ctx.fillText(l, W / 2 - 330, 226 + i * 34));
  button('closehelp', W / 2 - 110, 578 - 62, 220, 52, 'GOT IT!');
}
function draw() {
  drawWorld();
  if (state.mode === 'title') drawTitle();
  else {
    drawHUD();
    if (state.mode === 'countdown') drawCountdown();
    if (state.mode === 'finished') drawResults();
  }
  if (state.paused && state.mode !== 'title') {
    ctx.fillStyle = 'rgba(6,34,30,.5)'; ctx.fillRect(0, 0, W, H);
    panel(W / 2 - 220, 250, 440, 210, 0.94);
    ctx.textAlign = 'center'; ctx.fillStyle = '#ffffff'; ctx.font = '900 46px system-ui,sans-serif';
    ctx.fillText('PAUSED', W / 2, 330);
    button('resume', W / 2 - 130, 362, 260, 56, '▶  RESUME');
  }
  if (state.help) drawHelp();
}

// ---------- input ----------
function startRace() {
  const keepMuted = sfx.muted;
  state = newRace(); state.mode = 'countdown';
  sfx.ensure(); sfx.muted = keepMuted; sfx.click();
  document.getElementById('status').textContent = 'Race starting. Three laps against seven rivals.';
}
function act(id) {
  sfx.ensure();
  if (id === 'start' || id === 'again') startRace();
  else if (id === 'item') useItem(player());
  else if (id === 'pause') state.paused = !state.paused;
  else if (id === 'resume') state.paused = false;
  else if (id === 'help') state.help = !state.help;
  else if (id === 'closehelp') state.help = false;
  else if (id === 'sound') { sfx.muted = !sfx.muted; if (sfx.muted) sfx.engine(0, false); }
}
cv.addEventListener('pointermove', e => {
  const r = cv.getBoundingClientRect();
  mouse.x = (e.clientX - r.left) / r.width * W;
  mouse.y = (e.clientY - r.top) / r.height * H;
});
cv.addEventListener('pointerdown', e => {
  const r = cv.getBoundingClientRect();
  mouse.x = (e.clientX - r.left) / r.width * W;
  mouse.y = (e.clientY - r.top) / r.height * H;
  mouse.down = true; sfx.ensure();
  const b = [...BTNS].reverse().find(b => mouse.x >= b.x && mouse.x <= b.x + b.w && mouse.y >= b.y && mouse.y <= b.y + b.h);
  if (b) { act(b.id); mouse.down = false; }
});
addEventListener('pointerup', () => mouse.down = false);
addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  sfx.ensure();
  if (k === 'arrowup' || k === 'w') keys.gas = true;
  if (k === 'arrowdown' || k === 's') keys.brake = true;
  if (k === 'arrowleft' || k === 'a') keys.left = true;
  if (k === 'arrowright' || k === 'd') keys.right = true;
  if (k === 'shift') keys.drift = true;
  if (k === ' ' || k === 'e') { if (state.mode === 'title' || state.mode === 'finished') startRace(); else useItem(player()); }
  if (k === 'enter' && state.mode !== 'race') startRace();
  if (k === 'p' || k === 'escape') { if (state.help) state.help = false; else state.paused = !state.paused; }
  if (k === 'h' || k === '?') state.help = !state.help;
  if (k === 'm') act('sound');
  if (k === 'r') startRace();
});
addEventListener('keyup', e => {
  const k = e.key.toLowerCase();
  if (k === 'arrowup' || k === 'w') keys.gas = false;
  if (k === 'arrowdown' || k === 's') keys.brake = false;
  if (k === 'arrowleft' || k === 'a') keys.left = false;
  if (k === 'arrowright' || k === 'd') keys.right = false;
  if (k === 'shift') keys.drift = false;
});

// ---------- screenshot poses ----------
function place(k, idx, lat, prog, speed = 330) {
  const q = at(idx, lat);
  k.x = q.x; k.y = q.y; k.ang = q.ang;
  k.vx = Math.cos(q.ang) * speed; k.vy = Math.sin(q.ang) * speed;
  k.idx = ((Math.round(idx) % N) + N) % N; k.prog = prog;
  k.lap = Math.min(LAPS, Math.floor(Math.max(0, prog) / N) + 1); k.speed = speed;
}
function stageShot(name) {
  state = newRace(); state.t = 12.4;
  const p = player();
  if (name === 'grid') {
    state.mode = 'countdown'; state.count = 2.4; state.countShown = 3;
    state.cam = { x: PTS[0].x + 60, y: PTS[0].y - 40, zoom: 0.95 };
    say('', 0);
  } else if (name === 'race') {
    state.mode = 'race'; state.raceTime = 31.6;
    place(p, 196, -18, N + 196); p.item = 'banana';
    place(state.karts[1], 214, 34, N + 214);
    place(state.karts[2], 182, 48, N + 182);
    place(state.karts[3], 168, -52, N + 168);
    place(state.karts[4], 150, 10, N + 150);
    place(state.karts[5], 132, -40, N + 132);
    place(state.karts[6], 238, -30, N + 238);
    place(state.karts[7], 118, 44, N + 118);
    state.bananas.push({ ...at(226, -6), owner: 1, age: 3 });
    for (let i = 0; i < 26; i++) { const q = at(196 - i * 0.8, -18 - i * 0.7); state.skids.push({ x: q.x, y: q.y + 13, life: 8 }); state.skids.push({ x: q.x, y: q.y - 13, life: 8 }); }
    state.cam = { x: p.x + 70, y: p.y - 30, zoom: 0.92 };
    say('Lap 2 — item boxes ahead!', 99);
  } else if (name === 'boost') {
    state.mode = 'race'; state.raceTime = 47.2;
    place(p, 452, 0, 2 * N + 452, 520); p.boost = 1.4; p.star = 4; p.shield = 6;
    place(state.karts[1], 428, 42, 2 * N + 428);
    place(state.karts[2], 410, -46, 2 * N + 410);
    place(state.karts[3], 486, 36, 2 * N + 486);
    place(state.karts[4], 392, 8, 2 * N + 392);
    place(state.karts[5], 374, -38, 2 * N + 374);
    place(state.karts[6], 356, 44, 2 * N + 356);
    place(state.karts[7], 338, -12, 2 * N + 338);
    state.bananas.push({ ...at(436, -20), owner: 0, age: 2 });
    for (let i = 0; i < 40; i++)
      state.particles.push({ x: p.x - Math.cos(p.ang) * (26 + i * 3.4) + (Math.random() - 0.5) * 22, y: p.y - Math.sin(p.ang) * (26 + i * 3.4) + (Math.random() - 0.5) * 22, vx: 0, vy: 0, life: 0.9, color: ['#ff8500', '#ffb703', '#ffe45e'][i % 3], r: 5 + Math.random() * 8 });
    state.cam = { x: p.x + 40, y: p.y, zoom: 0.92 };
    say('FINAL LAP — LAGOON STAR!', 99);
  } else if (name === 'finish') {
    state.mode = 'race'; state.raceTime = 58.4;
    place(p, 16, -14, 3 * N + 16, 430); p.finished = true; p.finishTime = 58.4;
    place(state.karts[1], 694, 30, 2 * N + 694);
    place(state.karts[2], 672, -44, 2 * N + 672);
    place(state.karts[3], 648, 40, 2 * N + 648);
    place(state.karts[4], 620, -16, 2 * N + 620);
    place(state.karts[5], 596, 46, 2 * N + 596);
    place(state.karts[6], 566, -40, 2 * N + 566);
    place(state.karts[7], 536, 12, 2 * N + 536);
    finishRace();
    state.cam = { x: PTS[0].x + 190, y: PTS[0].y - 30, zoom: 0.92 };
    say('', 0);
  }
}
if (SHOT) stageShot(SHOT);

let last = performance.now(), acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (SHOT) { draw(); return; }                       // frozen honest pose
  if (!state.paused && !state.help) {
    acc += dt;
    while (acc >= 1 / 60) { update(1 / 60); acc -= 1 / 60; }
  } else sfx.engine(0, false);
  draw();
}
requestAnimationFrame(frame);
