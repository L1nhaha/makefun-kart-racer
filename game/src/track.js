// Lumen Lagoon circuit: a closed Catmull-Rom spline sampled into a centerline.
// Everything (physics, AI, minimap, scenery placement) reads from these samples.
export const TRACK_W = 196;                 // asphalt width in world units
export const WORLD = { w: 2500, h: 1700 };
const CTRL = [
  [430, 860], [640, 520], [980, 400], [1330, 500], [1620, 360], [1980, 470],
  [2140, 820], [1920, 1120], [1560, 1040], [1280, 1260], [900, 1180],
  [620, 1320], [380, 1150],
];
const N = 720;
function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [0, 1].map(i => 0.5 * ((2 * p1[i]) + (-p0[i] + p2[i]) * t +
    (2 * p0[i] - 5 * p1[i] + 4 * p2[i] - p3[i]) * t2 +
    (-p0[i] + 3 * p1[i] - 3 * p2[i] + p3[i]) * t3));
}
export const PTS = [];
for (let s = 0; s < N; s++) {
  const u = (s / N) * CTRL.length, i = Math.floor(u), t = u - i, m = CTRL.length;
  const [x, y] = catmull(CTRL[(i - 1 + m) % m], CTRL[i % m], CTRL[(i + 1) % m], CTRL[(i + 2) % m], t);
  PTS.push({ x, y, tx: 0, ty: 0, nx: 0, ny: 0, curve: 0 });
}
for (let s = 0; s < N; s++) {
  const a = PTS[(s - 2 + N) % N], b = PTS[(s + 2) % N], p = PTS[s];
  const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  p.tx = (b.x - a.x) / d; p.ty = (b.y - a.y) / d; p.nx = -p.ty; p.ny = p.tx;
  const c = PTS[(s + 14) % N];
  p.curve = Math.abs(Math.atan2(c.y - p.y, c.x - p.x) - Math.atan2(p.ty, p.tx));
  if (p.curve > Math.PI) p.curve = 2 * Math.PI - p.curve;
}
export const at = (idx, lat = 0) => {
  const p = PTS[((Math.round(idx) % N) + N) % N];
  return { x: p.x + p.nx * lat, y: p.y + p.ny * lat, ang: Math.atan2(p.ty, p.tx), p };
};
// nearest sample near a hint index (window search keeps it cheap and unambiguous)
export function nearest(x, y, hint) {
  let best = hint, bd = Infinity;
  for (let o = -46; o <= 46; o++) {
    const i = ((hint + o) % N + N) % N, p = PTS[i];
    const d = (p.x - x) ** 2 + (p.y - y) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  const p = PTS[best];
  const lat = (x - p.x) * p.nx + (y - p.y) * p.ny;
  return { idx: best, dist: Math.sqrt(bd), lat };
}
export const SAMPLES = N;
// item-box rows and boost pads, as sample indices around the lap
export const ITEM_ROWS = [70, 210, 350, 500, 640];
export const BOOST_PADS = [150, 300, 455, 590];
// deterministic scenery that keeps clear of the asphalt
export function scenery() {
  let seed = 1234567;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const trees = [], flowers = [], rocks = [];
  const clear = (x, y, m) => PTS.every((p, i) => i % 6 || (p.x - x) ** 2 + (p.y - y) ** 2 > m * m);
  for (let i = 0; i < 900 && trees.length < 150; i++) {
    const x = 60 + rnd() * (WORLD.w - 120), y = 60 + rnd() * (WORLD.h - 120);
    if (clear(x, y, 175)) trees.push({ x, y, r: 26 + rnd() * 30, hue: rnd() });
  }
  for (let i = 0; i < 1400 && flowers.length < 420; i++) {
    const x = 40 + rnd() * (WORLD.w - 80), y = 40 + rnd() * (WORLD.h - 80);
    if (clear(x, y, 128)) flowers.push({ x, y, c: Math.floor(rnd() * 5), r: 3 + rnd() * 4 });
  }
  for (let i = 0; i < 300 && rocks.length < 46; i++) {
    const x = 60 + rnd() * (WORLD.w - 120), y = 60 + rnd() * (WORLD.h - 120);
    if (clear(x, y, 150)) rocks.push({ x, y, r: 10 + rnd() * 18, a: rnd() * 6.28 });
  }
  return { trees, flowers, rocks };
}
