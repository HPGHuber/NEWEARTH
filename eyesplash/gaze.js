// The maths behind EyeSplash: no DOM, no camera, so it can be tested in Node.

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
export const median = a => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
export const percentile = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };

/** Turns one MediaPipe face result into gaze features, or null if no face is visible. */
export function readFace(result, vw, vh) {
  const lm = result.faceLandmarks?.[0];
  if (!lm || lm.length < 478) return null;
  const p = i => [lm[i].x * vw, lm[i].y * vh];
  const shapes = {};
  for (const c of result.faceBlendshapes?.[0]?.categories ?? []) shapes[c.categoryName] = c.score;

  // Iris position inside each eye, measured along the eye's own axis so head tilt cancels out.
  const eye = (left, right, top, bottom, iris) => {
    const a = p(left), b = p(right), axis = sub(b, a), len2 = dot(axis, axis);
    const d = sub(p(iris), mid(a, b)), lid = sub(p(bottom), p(top)), down = [-axis[1], axis[0]];
    return [dot(d, axis) / len2, dot(d, down) / len2, dot(lid, down) / len2];
  };
  const r = eye(33, 133, 159, 145, 468), l = eye(362, 263, 386, 374, 473);
  const outerR = p(33), outerL = p(263), span = sub(outerL, outerR), size2 = dot(span, span);
  const centre = mid(outerR, outerL), nose = sub(p(1), centre), down = [-span[1], span[0]];
  const s = n => shapes[n] ?? 0;
  const head = [dot(nose, span) / size2, dot(nose, down) / size2];
  return {
    blink: Math.min(s('eyeBlinkLeft'), s('eyeBlinkRight')),
    head,
    size: Math.sqrt(size2) / vw,
    centre: [centre[0] / vw, centre[1] / vh],
    features: [
      (r[0] + l[0]) / 2, (r[1] + l[1]) / 2, (r[2] + l[2]) / 2,
      (s('eyeLookInLeft') + s('eyeLookOutRight') - s('eyeLookOutLeft') - s('eyeLookInRight')) / 2,
      (s('eyeLookUpLeft') + s('eyeLookUpRight') - s('eyeLookDownLeft') - s('eyeLookDownRight')) / 2,
      head[0], head[1], centre[0] / vw, centre[1] / vh,
    ],
  };
}

// Smallest spread each feature is scaled by. The head barely moves during calibration;
// without a floor, its noise would be blown up into large, wrong weights.
const FLOOR = [.004, .004, .008, .03, .03, .04, .04, .06, .06];

function solve(A, b) {
  const n = b.length, M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let best = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[best][c])) best = r;
    [M[c], M[best]] = [M[best], M[c]];
    for (let r = 0; r < n; r++) if (r !== c) {
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((row, i) => row[n] / row[i]);
}

function fit(samples, { lambda, curved }) {
  const n = samples.length, dims = samples[0].f.length;
  const mu = [], sd = [];
  for (let d = 0; d < dims; d++) {
    const col = samples.map(s => s.f[d]);
    mu[d] = mean(col);
    sd[d] = Math.max(FLOOR[d] ?? .01, Math.sqrt(mean(col.map(v => (v - mu[d]) ** 2))));
  }
  const expand = f => {
    const z = f.map((v, d) => Math.max(-4, Math.min(4, (v - mu[d]) / sd[d])));
    return curved ? [...z, z[0] ** 2 / 2, z[1] ** 2 / 2, z[0] * z[1] / 2] : z;
  };
  const X = samples.map(s => expand(s.f)), k = X[0].length;
  const xm = Array.from({ length: k }, (_, j) => mean(X.map(r => r[j])));
  const A = Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) =>
    X.reduce((s, r) => s + (r[i] - xm[i]) * (r[j] - xm[j]), 0) + (i === j ? lambda * n : 0)));
  const out = ['x', 'y'].map(key => {
    const ym = mean(samples.map(s => s[key]));
    const w = solve(A, xm.map((_, i) => X.reduce((s, r, q) => s + (r[i] - xm[i]) * (samples[q][key] - ym), 0)));
    return e => ym + e.reduce((s, v, i) => s + w[i] * (v - xm[i]), 0);
  });
  return f => { const e = expand(f); return { x: out[0](e), y: out[1](e) }; };
}

/**
 * Learns features -> screen position. samples: [{f, x, y, dot}].
 * Each dot is left out in turn to pick the model and to estimate its real error.
 */
export function calibrate(samples) {
  const dots = [...new Set(samples.map(s => s.dot))];
  let best = null;
  for (const curved of [false, true]) for (const lambda of [.005, .03, .15]) {
    const errors = dots.map(d => {
      const model = fit(samples.filter(s => s.dot !== d), { lambda, curved });
      const own = samples.filter(s => s.dot === d), g = own.map(s => model(s.f));
      return Math.hypot(median(g.map(q => q.x)) - own[0].x, median(g.map(q => q.y)) - own[0].y);
    });
    const error = mean(errors);
    if (!best || error < best.error) best = { error, curved, lambda };
  }
  return { predict: fit(samples, best), error: best.error };
}

/** One Euro filter: steady while the eye rests, quick when it jumps. */
export class Smooth {
  constructor(minCut = .7, beta = .006) { this.minCut = minCut; this.beta = beta; this.reset(); }
  reset() { this.v = null; this.d = 0; }
  next(v, t) {
    if (this.v === null) { this.v = v; this.t = t; return v; }
    const dt = Math.max(.001, (t - this.t) / 1000), a = c => 1 / (1 + 1 / (2 * Math.PI * c * dt));
    this.d += a(1) * ((v - this.v) / dt - this.d);
    this.v += a(this.minCut + this.beta * Math.abs(this.d)) * (v - this.v);
    this.t = t;
    return this.v;
  }
}

/**
 * Tells a meant blink from a natural one by how long the eyes stay shut.
 * update() returns null, {type:'shut'}, {type:'held'}, {type:'long'}, {type:'blink', ms}, {type:'back'} or {type:'none'}.
 */
export class Blinks {
  constructor(min = 220, long = 1500, rest = 6000) { Object.assign(this, { min, long, rest }); this.start = null; }
  cancel() { this.start = null; }
  update(t, shut) {
    if (shut && this.start === null) { this.start = t; this.stage = 0; return { type: 'shut' }; }
    if (this.start === null) return null;
    const ms = t - this.start;
    if (shut) {
      if (this.stage < 1 && ms >= this.min) { this.stage = 1; return { type: 'held' }; }
      if (this.stage < 2 && ms >= this.long) { this.stage = 2; return { type: 'long' }; }
      return null;
    }
    this.start = null;
    if (ms < this.min || ms > this.rest) return { type: 'none' };
    return ms >= this.long ? { type: 'back' } : { type: 'blink', ms };
  }
}
