// Drawing. A picture is a list of steps, so undo, saving and redrawing are all the same thing.
// Positions and sizes are fractions of the picture, so it fits any screen.

export const COLOURS = [
  ['Red', '#e8203c', '#fff'], ['Yellow', '#ffc81e', '#17130f'], ['Blue', '#0a5fd8', '#fff'],
  ['Green', '#0b8a4b', '#fff'], ['Pink', '#ff8fc0', '#17130f'], ['Black', '#17130f', '#fff'],
];

function random(seed) {
  return () => { seed = seed + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

/** The splash as shapes around 0,0 with radius 1. */
export function splashShape(seed) {
  const r = random(seed), arms = 9 + Math.floor(r() * 5), edge = [], drops = [];
  for (let i = 0; i < arms; i++) {
    const a = (i + r() * .5) / arms * Math.PI * 2, reach = 1.15 + r() ** 2 * .9, w = .1 + r() * .08;
    edge.push([a - w * 1.9, .78 + r() * .1], [a - w * .7, reach * .82], [a, reach], [a + w * .7, reach * .82], [a + w * 1.9, .78 + r() * .1]);
    if (r() < .75) { const d = reach + .2 + r() * .7; drops.push([Math.cos(a) * d, Math.sin(a) * d, .04 + r() * .12]); }
    if (r() < .4) { const d = reach + .7 + r() * .7; drops.push([Math.cos(a + .1) * d, Math.sin(a + .1) * d, .02 + r() * .05]); }
  }
  const drips = Array.from({ length: 1 + Math.floor(r() * 3) }, () => [(r() - .5) * 1.1, .9 + r() * 1.5, .05 + r() * .06]);
  return { edge: edge.map(([a, d]) => [Math.cos(a) * d, Math.sin(a) * d]), drops, drips };
}

export function edgePath(points, path = new Path2D()) {
  const m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], n = points.length;
  path.moveTo(...m(points[n - 1], points[0]));
  points.forEach((p, i) => path.quadraticCurveTo(...p, ...m(p, points[(i + 1) % n])));
  path.closePath();
  return path;
}

function splash(ctx, s, w, h, grow) {
  const { edge, drops, drips } = splashShape(s.seed), size = s.r * Math.min(w, h);
  const g = 1 - (1 - Math.min(1, grow / .45)) ** 3, run = Math.max(0, (grow - .3) / .7);
  ctx.save();
  ctx.translate(s.x * w, s.y * h); ctx.scale(size, size);
  ctx.fillStyle = s.c;
  for (const [x, len, half] of drips) {
    const end = len * (2 - run) * run;
    ctx.beginPath(); ctx.roundRect(x - half, 0, half * 2, .5 + end, half); ctx.fill();
    ctx.beginPath(); ctx.arc(x, .5 + end - half, half * 1.45 * Math.min(1, run * 3), 0, 7); ctx.fill();
  }
  for (const [x, y, r] of drops) { ctx.beginPath(); ctx.arc(x * g, y * g, r * g, 0, 7); ctx.fill(); }
  ctx.scale(g, g);
  ctx.fill(edgePath(edge));
  ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = .07; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(0, 0, .56, 3.5, 4.4); ctx.stroke();
  ctx.restore();
}

function line(ctx, s, w, h) {
  const p = s.p.map(([x, y]) => [x * w, y * h]);
  if (!p.length) return;
  ctx.strokeStyle = ctx.fillStyle = s.c; ctx.lineCap = ctx.lineJoin = 'round'; ctx.lineWidth = s.r * Math.min(w, h);
  ctx.beginPath(); ctx.moveTo(...p[0]);
  for (let i = 1; i < p.length - 1; i++) ctx.quadraticCurveTo(...p[i], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2);
  ctx.lineTo(...p[p.length - 1]); ctx.stroke();
}

export function drawStep(ctx, s, w, h, grow = 1) {
  if (s.t === 'splash') splash(ctx, s, w, h, grow);
  else if (s.t === 'line') line(ctx, s, w, h);
  else if (s.t === 'clear') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); }
}

/** Draws a whole picture, centred and undistorted. Returns where it was placed. */
export function drawPicture(ctx, pic, W, H) {
  const k = Math.min(W / pic.w, H / pic.h), w = pic.w * k, h = pic.h * k, x = (W - w) / 2, y = (H - h) / 2;
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.translate(x, y); ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
  for (const s of pic.steps) drawStep(ctx, s, w, h);
  ctx.restore();
  return { x, y, w, h };
}
