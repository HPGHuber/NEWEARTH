import { readFace, calibrate, median, percentile, Smooth, Blinks } from './gaze.js';
import { COLOURS, splashShape, edgePath, drawStep, drawPicture } from './paint.js';

const $ = id => document.getElementById(id);
const wait = ms => new Promise(r => setTimeout(r, ms));
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

/* ---------- saved things ---------- */
const load = (k, d) => { try { return JSON.parse(localStorage.getItem('eyesplash-' + k)) ?? d; } catch { return d; } };
const store = (k, v) => { try { localStorage.setItem('eyesplash-' + k, JSON.stringify(v)); return true; } catch { return false; } };
const set = { steer: 'eyes', blink: 220, pick: 'blink', sound: true, brush: 'splash', colour: 0, ...load('settings', {}) };
let pictures = load('pictures', []);
let warned = false;
const keepSettings = () => store('settings', set);
const keepPictures = () => { if (!store('pictures', pictures) && !warned) { warned = true; toast("This browser can't save any more pictures. Delete some in the gallery."); } };

/* ---------- sound: you can hear the blink register while your eyes are shut ---------- */
let audio;
function tone(from, to, secs, type = 'sine', vol = .15) {
  if (!audio || !set.sound) return;
  const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
  o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + secs);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + secs);
  o.connect(g).connect(audio.destination); o.start(); o.stop(t + secs);
}
function wake() { // must run inside a tap
  try { audio ??= new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch { /* silent */ }
  try { speechSynthesis.speak(new SpeechSynthesisUtterance('')); } catch { /* no voice */ }
}
function say(text) {
  toast(text, true);
  try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = 'en'; speechSynthesis.speak(u); } catch { /* shown on screen anyway */ }
}
let toastTimer;
function toast(text, big = false) {
  $('toast').textContent = text; $('toast').className = big ? 'on big' : 'on';
  clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').className = '', big ? 3000 : 3800);
}

/* ---------- pointing: one path for eyes, head and finger ---------- */
const gaze = { x: innerWidth / 2, y: innerHeight / 2, live: false };
let mode = 'off';                       // off | eyes (camera running) | finger
let screen = 'start', over = null, overSince = 0, history = [], blinks = new Blinks();
let rest = { x: 0, y: 0 };
let nudge = { x: 0, y: 0 };             // slow drift correction, learned from chosen buttons
const targets = () => screen === 'paint' ? [...$('bar').children] : screen === 'grid' ? [...$('cells').children] : [];
const far = (el, x, y) => { const r = el.getBoundingClientRect(); return Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom)); };

function aim(x, y) {
  let hit = null;
  if (screen === 'grid') {
    // The nearest button always counts, and the current one is a little sticky.
    let best = Infinity;
    for (const el of targets()) { const d = far(el, x, y) - (el === over ? 14 : 0); if (d < best) { best = d; hit = el; } }
  } else if (screen === 'paint') {
    hit = targets().find(el => far(el, x, y) <= (el === over ? 12 : 0)) ?? null;
  }
  if (hit !== over) { over?.classList.remove('over'); hit?.classList.add('over'); over = hit; overSince = performance.now(); }
}

function feed(t, x, y, shut) {
  if (screen === 'start' || screen === 'setup') return;
  const event = blinks.update(t, shut);
  if (event?.type === 'shut') rest = restingPoint(); // taken before the lids moved
  if (blinks.start === null && !event) {
    gaze.x = Math.max(0, Math.min(innerWidth, x)); gaze.y = Math.max(0, Math.min(innerHeight, y));
    history.push({ t, x: gaze.x, y: gaze.y });
    while (t - history[0].t > 900) history.shift();
    aim(gaze.x, gaze.y);
    if (pen) extendLine();
    if (set.pick === 'dwell' && mode === 'eyes' && over && t - overSince > 1400) { const el = over; overSince = t + 900; choose(el); }
  }
  if (event?.type === 'held') tone(620, 620, .09);
  if (event?.type === 'long') { tone(330, 330, .12); setTimeout(() => tone(220, 220, .18), 130); }
  if (event?.type === 'blink') blinked(event.ms);
  if (event?.type === 'back') goBack();
  showCursor(t);
}

function lost(t) { blinks.cancel(); gaze.live = false; showCursor(t); }

function showCursor(t) {
  const c = $('cursor'), shut = blinks.start !== null;
  c.hidden = mode === 'off' || screen === 'start' || screen === 'setup';
  c.classList.toggle('lost', !gaze.live);
  c.style.transform = `translate(${gaze.x}px,${gaze.y}px)`;
  let left = 0;
  if (shut) left = 1 - Math.min(1, (t - blinks.start) / Math.max(1, blinks.min));
  else if (set.pick === 'dwell' && mode === 'eyes' && over) left = 1 - Math.max(0, Math.min(1, (t - overSince) / 1400));
  c.style.setProperty('--left', left);
}

// Closing lids drag the reading downwards, so use where the eyes rested just before.
function restingPoint() {
  const end = history.at(-1)?.t ?? 0;
  if (mode !== 'eyes') return { x: gaze.x, y: gaze.y };
  let h = history.filter(p => end - p.t > 90 && end - p.t < 420);
  if (!h.length) h = history;
  return h.length ? { x: median(h.map(p => p.x)), y: median(h.map(p => p.y)) } : { x: gaze.x, y: gaze.y };
}

function blinked(ms) {
  const p = rest;
  aim(p.x, p.y);
  history = [];
  if (over) return choose(over, p);
  if (screen === 'paint') paintAt(p.x, p.y, ms);
}

function choose(el, p) {
  if (p && mode === 'eyes') {
    const r = el.getBoundingClientRect(), lim = v => Math.max(-70, Math.min(70, v));
    if (Math.min(r.width, r.height) < 260) nudge = { x: lim(nudge.x + .12 * (r.left + r.width / 2 - p.x)), y: lim(nudge.y + .12 * (r.top + r.height / 2 - p.y)) };
  }
  tone(520, 880, .12);
  el.act();
}

/* ---------- screens ---------- */
let back = home;
function show(name) {
  for (const id of ['start', 'setup', 'grid', 'paint']) $(id).hidden = id !== name;
  screen = name; over = null; history = []; blinks.cancel();
}
function goBack() { back(); }

function button(cls, { label, note, c, i = '#17130f', icon, wide, act, draw }) {
  const b = document.createElement('button');
  b.className = cls + (wide ? ' wide' : '');
  if (c) { b.style.setProperty('--c', c); b.style.setProperty('--i', i); }
  if (draw) { const cv = document.createElement('canvas'); b.append(cv); requestAnimationFrame(() => draw(cv)); }
  if (icon) b.insertAdjacentHTML('beforeend', `<svg viewBox="0 0 100 100" fill="currentColor" aria-hidden="true">${icon}</svg>`);
  b.insertAdjacentHTML('beforeend', `<span>${esc(label)}</span>${note ? `<small>${esc(note)}</small>` : ''}`);
  b.act = act;
  // With finger control, holding and letting go already counts as the blink.
  b.onclick = e => { if (mode !== 'finger' || e.detail === 0) { e.preventDefault(); act(); } };
  return b;
}

function grid(title, hint, cells, onBack) {
  endLine();
  show('grid');
  back = onBack ?? home;
  $('gridTitle').textContent = title; $('gridHint').textContent = hint;
  $('cells').style.setProperty('--wide', Math.min(4, Math.ceil(cells.length / 2)));
  $('cells').replaceChildren(...cells.map(c => button('cell', c)));
}

const RED = { c: '#e8203c', i: '#fff' }, SUN = { c: '#ffc81e' }, BLUE = { c: '#0a5fd8', i: '#fff' }, INK = { c: '#17130f', i: '#fff' }, PAPER = { c: '#fff' }, PINK = { c: '#ff8fc0' };
const svgSplash = seed => {
  const { edge, drops } = splashShape(seed), P = { d: '', moveTo(x, y) { this.d += `M${x.toFixed(2)} ${y.toFixed(2)}`; }, quadraticCurveTo(...a) { this.d += 'Q' + a.map(v => v.toFixed(2)).join(' '); }, closePath() { this.d += 'z'; } };
  return `<path d="${edgePath(edge, P).d}"/>` + drops.map(([x, y, r]) => `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${r.toFixed(2)}"/>`).join('');
};
const ICON = {
  paint: `<g transform="translate(50 50) scale(25)">${svgSplash(11)}</g>`,
  gallery: '<path fill-rule="evenodd" d="M8 14h84v72H8zm9 9v54h66V23z"/><path d="M20 74l20-28 14 17 10-11 16 22z"/><circle cx="66" cy="38" r="7"/>',
  talk: '<path d="M16 12h68a10 10 0 0 1 10 10v40a10 10 0 0 1-10 10H50L28 92V72H16A10 10 0 0 1 6 62V22a10 10 0 0 1 10-10z"/>',
  tune: '<path d="M8 24h84v8H8zM8 47h84v8H8zM8 70h84v8H8z"/><circle cx="66" cy="28" r="12"/><circle cx="32" cy="51" r="12"/><circle cx="58" cy="74" r="12"/>',
};

function home() {
  grid('EyeSplash', set.pick === 'dwell' && mode === 'eyes' ? 'Look at a field and stay on it.' : mode === 'finger' ? 'Point at a field, then press.' : 'Look at a field, then blink slowly.', [
    { label: 'Paint', ...RED, icon: ICON.paint, act: openPaint },
    { label: 'Gallery', ...SUN, icon: ICON.gallery, act: () => gallery(0) },
    { label: 'Talk', ...BLUE, icon: ICON.talk, act: talk },
    { label: 'Settings', ...PAPER, icon: ICON.tune, act: settings },
  ], home);
}

function talk() {
  const says = (label, look) => ({ label, ...look, act: () => say(label) });
  grid('Talk', 'Your phone says it out loud.', [
    says('Yes', RED), says('No', SUN), says('Please come here', PAPER), says('Water, please', BLUE), says('Thank you', PINK),
    { label: 'Home', ...INK, act: home },
  ]);
}

function settings() {
  const flip = (key, a, b) => () => { set[key] = set[key] === a ? b : a; keepSettings(); settings(); };
  const next = { 150: 220, 220: 400, 400: 150 };
  grid('Settings', mode === 'finger' ? 'Finger control is on. These apply once the camera runs.' : 'Look and choose to change one.', [
    { label: 'Calibrate again', note: mode === 'finger' ? 'Starts the camera' : 'About 20 seconds', ...RED, act: () => mode === 'finger' ? stopFinger() : setup() },
    { label: set.steer === 'eyes' ? 'Steer: eyes' : 'Steer: head', note: set.steer === 'eyes' ? 'Head still' : 'Turn your head to point', ...SUN, act: () => { set.steer = set.steer === 'eyes' ? 'head' : 'eyes'; keepSettings(); if (mode === 'eyes') setup(); else settings(); } },
    { label: { 150: 'Blink: short', 220: 'Blink: normal', 400: 'Blink: long' }[set.blink], note: 'How long to shut your eyes', ...PAPER, act: () => { set.blink = next[set.blink] ?? 220; blinks.min = mode === 'finger' ? 0 : set.blink; keepSettings(); settings(); } },
    { label: set.pick === 'blink' ? 'Choose: blink' : 'Choose: stare', note: 'Painting always uses a blink', ...BLUE, act: flip('pick', 'blink', 'dwell') },
    { label: set.sound ? 'Sound: on' : 'Sound: off', ...PINK, act: flip('sound', true, false) },
    { label: 'Home', ...INK, act: home },
  ]);
}

function gallery(page) {
  const list = pictures.filter(p => p.steps.length).reverse(), shown = list.slice(page * 4, page * 4 + 4), more = list.length > page * 4 + 4;
  const cells = shown.map((p, i) => ({ label: `Picture ${list.length - page * 4 - i}`, ...PAPER, draw: cv => thumb(cv, p), act: () => picture(p, page) }));
  if (!shown.length) cells.push({ label: 'Paint your first picture', ...RED, icon: ICON.paint, wide: true, act: openPaint });
  if (more || page) cells.push({ label: more ? 'More' : 'Newest', ...SUN, act: () => gallery(more ? page + 1 : 0) });
  cells.push({ label: 'Home', ...INK, wide: (cells.length % 2 === 0) || !shown.length, act: home });
  grid('Gallery', shown.length ? 'Choose a picture to open it.' : 'Every picture you paint lands here by itself.', cells);
}
function thumb(cv, p) {
  const k = devicePixelRatio || 1; cv.width = cv.clientWidth * k; cv.height = cv.clientHeight * k;
  drawPicture(cv.getContext('2d'), p, cv.width, cv.height);
}
function picture(p, page) {
  grid('Your picture', 'Keep going, save it or remove it.', [
    { label: 'Keep painting', ...PAPER, wide: true, draw: cv => thumb(cv, p), act: () => { current = p; openPaint(); } },
    { label: 'Save image', ...RED, act: () => saveImage(p) },
    { label: 'Delete', ...SUN, act: () => grid('Delete this picture?', 'It cannot be brought back.', [
      { label: 'Keep it', ...BLUE, wide: true, act: () => picture(p, page) },
      { label: 'Delete it', ...INK, wide: true, act: () => { pictures = pictures.filter(q => q !== p); if (current === p) current = null; keepPictures(); gallery(0); } },
    ], () => picture(p, page)) },
    { label: 'Back', ...INK, wide: true, act: () => gallery(page) },
  ], () => gallery(page));
}
async function saveImage(p) {
  const cv = document.createElement('canvas'), k = Math.min(3, 2400 / Math.max(p.w, p.h));
  cv.width = p.w * k; cv.height = p.h * k;
  drawPicture(cv.getContext('2d'), p, cv.width, cv.height);
  const data = await new Promise(r => cv.toBlob(r, 'image/png'));
  try {
    if (window.claude?.use) {
      const d = await window.claude.use('downloads');
      if (!d) return toast('Saving images is not available here. Take a screenshot instead.');
      await d.save({ filename: 'eyesplash.png', data });
    } else {
      const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = 'eyesplash.png'; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    }
  } catch { toast('The image was not saved.'); }
}

/* ---------- painting ---------- */
let current = null, box = null, wetSteps = [], pen = null, lastSpot = null, hinted = false;
const BRUSHES = { splash: ['Splash', 'Each blink throws paint'], line: ['Follow', 'Blink to start and stop a line'], join: ['Join', 'Straight line from blink to blink'] };

function openPaint() {
  if (!current) { current = { id: Date.now(), w: innerWidth, h: innerHeight - $('bar').offsetHeight || innerHeight - 104, steps: [] }; pictures.push(current); }
  endLine(); show('paint'); back = paintMenu; lastSpot = null;
  drawBar(); 
  if (!current.steps.length) current.h = innerHeight - $('bar').offsetHeight, current.w = innerWidth;
  sizePaper();
  $('paintHint').textContent = hinted || current.steps.length ? '' : mode === 'finger' ? 'Press anywhere. Hold longer for a bigger splash.' : 'Look somewhere and close your eyes for a moment. Longer means bigger.';
}
function drawBar() {
  const auto = set.colour < 0, [name, c, i] = COLOURS[auto ? 0 : set.colour];
  $('bar').replaceChildren(
    button('tool', { label: auto ? 'Mixed' : name, c: auto ? '#fff' : c, i: auto ? '#17130f' : i, act: colours }),
    button('tool', { label: 'Undo', c: '#ececec', act: undo }),
    button('tool', { label: 'Menu', c: '#17130f', i: '#fff', act: paintMenu }));
}
function sizePaper() {
  const k = Math.min(3, devicePixelRatio || 1);
  for (const id of ['paper', 'wet']) { $(id).width = innerWidth * k; $(id).height = innerHeight * k; $(id).getContext('2d').scale(k, k); }
  redraw();
}
const areaH = () => innerHeight - $('bar').offsetHeight;
function redraw() { box = drawPicture($('paper').getContext('2d'), { ...current, steps: current.steps.filter(s => !wetSteps.some(q => q.s === s)) }, innerWidth, areaH()); }
const put = (ctx, s, grow) => { ctx.save(); ctx.translate(box.x, box.y); ctx.beginPath(); ctx.rect(0, 0, box.w, box.h); ctx.clip(); drawStep(ctx, s, box.w, box.h, grow); ctx.restore(); };
const inside = (x, y) => [Math.max(0, Math.min(1, (x - box.x) / box.w)), Math.max(0, Math.min(1, (y - box.y) / box.h))].map(v => +v.toFixed(4));
const colour = () => COLOURS[set.colour < 0 ? Math.floor(Math.random() * COLOURS.length) : set.colour][1];

function add(s, animate) {
  current.steps.push(s); keepPictures(); hinted = true; $('paintHint').textContent = '';
  if (!animate || calm.matches) return redraw();
  wetSteps.push({ s, t: performance.now() });
  if (wetSteps.length === 1) requestAnimationFrame(dry);
}
function dry(now) {
  const ctx = $('wet').getContext('2d');
  const done = wetSteps.filter(q => now - q.t >= 900);
  wetSteps = wetSteps.filter(q => now - q.t < 900);
  if (done.length && current) redraw();
  ctx.clearRect(0, 0, innerWidth, innerHeight);
  for (const q of wetSteps) put(ctx, q.s, Math.max(0, now - q.t) / 900);
  if (pen) put(ctx, pen);
  if (wetSteps.length) requestAnimationFrame(dry);
}
function paintAt(x, y, ms) {
  const [px, py] = inside(x, y);
  if (set.brush === 'line') { if (pen) return endLine(); pen = { t: 'line', c: colour(), r: .03, p: [[px, py]], end: null }; tone(400, 600, .15); return; }
  if (set.brush === 'join') {
    const c = lastSpot?.c && set.colour >= 0 && lastSpot.c === COLOURS[set.colour][1] ? lastSpot.c : colour();
    add({ t: 'line', c, r: lastSpot ? .03 : .05, p: lastSpot ? [lastSpot.p, [px, py]] : [[px, py], [px, py]] });
    lastSpot = { p: [px, py], c }; tone(300, 420, .1); return;
  }
  const size = 1 + Math.min(1, Math.max(0, ms - blinks.min) / 1000) * 1.4;
  add({ t: 'splash', x: px, y: py, c: colour(), r: +(.085 * size).toFixed(4), seed: Math.floor(Math.random() * 1e9) }, true);
  tone(240 / size, 50, .28, 'triangle', .35);
}
function extendLine() {
  const now = history.at(-1).t, h = history.filter(p => now - p.t > 100), p = h.at(-1); // stay 0.1 s behind, clear of the closing lid
  if (!p || p.t < (pen.t0 ??= now)) return;
  const q = inside(p.x, p.y), l = pen.p.at(-1);
  if (Math.hypot(q[0] - l[0], q[1] - l[1]) > .008) pen.p.push(q);
  if (!wetSteps.length) { const ctx = $('wet').getContext('2d'); ctx.clearRect(0, 0, innerWidth, innerHeight); put(ctx, pen); }
}
function endLine() {
  if (!pen) return;
  const { t, c, r, p } = pen; pen = null;
  $('wet').getContext('2d').clearRect(0, 0, innerWidth, innerHeight);
  if (p.length > 1) add({ t, c, r, p });
  tone(600, 400, .15);
}
function undo() {
  if (pen) { pen = null; $('wet').getContext('2d').clearRect(0, 0, innerWidth, innerHeight); return; }
  if (!current.steps.length) return toast('Nothing to undo.');
  const s = current.steps.pop(); wetSteps = wetSteps.filter(q => q.s !== s); lastSpot = null;
  keepPictures(); redraw();
}
function colours() {
  const pick = n => () => { set.colour = n; keepSettings(); openPaint(); };
  grid('Colour', '', [...COLOURS.map(([label, c, i], n) => ({ label, c, i, act: pick(n) })),
    { label: 'Mixed', note: 'A new colour each time', ...PAPER, act: pick(-1) }, { label: 'Back', c: '#ececec', act: openPaint }], openPaint);
}
function paintMenu() {
  grid('Menu', '', [
    { label: 'Keep painting', ...RED, act: openPaint },
    { label: 'Brush', note: BRUSHES[set.brush][0], ...SUN, act: brushes },
    { label: 'New picture', note: 'This one stays in the gallery', ...BLUE, act: () => { if (current?.steps.length) current = null; openPaint(); } },
    { label: 'Clear paper', note: 'Undo brings it back', ...PAPER, act: () => { openPaint(); if (current.steps.length) add({ t: 'clear' }); } },
    { label: 'Gallery', ...PINK, act: () => gallery(0) },
    { label: 'Home', ...INK, act: home },
  ], home);
}
function brushes() {
  const look = [RED, SUN, BLUE];
  grid('Brush', '', Object.entries(BRUSHES).map(([k, [label, note]], n) => ({ label, note, ...look[n], act: () => { set.brush = k; keepSettings(); openPaint(); } }))
    .concat({ label: 'Back', ...INK, act: openPaint }), openPaint);
}

/* ---------- finger or mouse stands in for the eyes ---------- */
let press = null;
function startFinger() { mode = 'finger'; blinks = new Blinks(0); gaze.live = true; home(); }
function stopFinger() { mode = 'off'; show('start'); $('cursor').hidden = true; $('go').click(); }
addEventListener('pointerdown', e => {
  if (mode !== 'finger' || !e.isPrimary || screen === 'start') return;
  const t = performance.now(); feed(t, e.clientX, e.clientY, false);
  press = { x: e.clientX, y: e.clientY }; feed(t, e.clientX, e.clientY, true);
});
addEventListener('pointermove', e => {
  if (mode !== 'finger' || !e.isPrimary) return;
  if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 14) { press = null; blinks.cancel(); }
  if (!press) feed(performance.now(), e.clientX, e.clientY, false);
});
addEventListener('pointerup', e => { if (mode === 'finger' && press) { press = null; feed(performance.now(), e.clientX, e.clientY, false); } });
addEventListener('pointercancel', () => { press = null; if (mode === 'finger') blinks.cancel(); });
(function tick() { if (press) { feed(performance.now(), gaze.x, gaze.y, true); } requestAnimationFrame(tick); })();

/* ---------- camera ---------- */
const FILES = [['vendor/vision_wasm_internal.wasm', 9574032], ['vendor/face_landmarker.bin', 3758596]];
let tracker, stream, face = null, seen = 0, onFace = null, map = null, lid = { shut: .5, open: .4 }, isShut = false;
const sx = new Smooth(), sy = new Smooth();

async function fetchAll(progress) {
  const total = FILES.reduce((s, f) => s + f[1], 0); let got = 0;
  return Promise.all(FILES.map(async ([url]) => {
    const res = await fetch(url); if (!res.ok) throw new Error(url + ' ' + res.status);
    const parts = [];
    for (const reader = res.body.getReader(); ;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; progress(got / total); }
    return new Uint8Array(await new Blob(parts).arrayBuffer());
  }));
}
async function loadTracker() {
  if (tracker) return;
  const [{ FaceLandmarker }, [, model]] = await Promise.all([import('./vendor/vision_bundle.js'), fetchAll(v => $('load').value = v)]);
  const files = { wasmLoaderPath: new URL('vendor/vision_wasm_internal.js', import.meta.url).href, wasmBinaryPath: new URL(FILES[0][0], import.meta.url).href };
  const make = delegate => FaceLandmarker.createFromOptions(files, { baseOptions: { modelAssetBuffer: model.slice(), delegate }, runningMode: 'VIDEO', numFaces: 1, outputFaceBlendshapes: true });
  tracker = await make('GPU').catch(() => make('CPU'));
}

async function startCamera() {
  $('problem').hidden = true; $('go').disabled = true;
  wake();
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('', 'NotAllowedError');
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } });
    stream.getVideoTracks()[0].onended = () => stopCamera('The camera stopped. Start again to go on.');
    $('video').srcObject = stream; await $('video').play();
    show('setup'); $('setup').className = ''; $('dot').hidden = true;
    $('setupTitle').textContent = 'Mixing the paint'; $('setupHint').textContent = 'Loading the eye tracker, 13 MB the first time.'; $('load').hidden = false;
    await loadTracker();
    navigator.wakeLock?.request('screen').catch(() => {});
    mode = 'eyes'; blinks = new Blinks(set.blink);
    requestAnimationFrame(look);
    setup();
  } catch (e) {
    console.error(e);
    stopCamera({
      NotAllowedError: 'The camera is blocked. If you just allowed it, press Start again. Inside the Claude app the camera is not available: open this page in Safari or Chrome.',
      NotFoundError: 'No camera was found on this device.',
      NotReadableError: 'Another app is using the camera. Close it and try again.',
    }[e.name] ?? 'The eye tracker could not start here. Check your connection and try again.');
  } finally { $('go').disabled = false; }
}
function stopCamera(message) {
  stream?.getTracks().forEach(t => t.stop()); stream = null; run++; mode = 'off'; endLine(); show('start'); $('cursor').hidden = true;
  $('problem').textContent = message; $('problem').hidden = false; $('problem').scrollIntoView({ block: 'end' });
}

let frameTime = -1;
function look() {
  if (!stream) return;
  requestAnimationFrame(look);
  const v = $('video');
  if (v.currentTime === frameTime || v.readyState < 2) return;
  frameTime = v.currentTime;
  const t = performance.now();
  face = readFace(tracker.detectForVideo(v, t), v.videoWidth, v.videoHeight);
  if (face) {
    seen = t; gaze.live = true;
    isShut = face.blink > (isShut ? lid.open : lid.shut);
    onFace?.(face, t);
    if (map && screen !== 'setup') {
      const closing = isShut || face.blink > lid.open;
      const p = closing ? null : map(face);
      if (p) feed(t, sx.next(p.x, t) + nudge.x, sy.next(p.y, t) + nudge.y, false);
      else if (isShut) feed(t, gaze.x, gaze.y, true);
    }
  } else if (t - seen > 400 && screen !== 'setup') {
    lost(t);
    if (t - seen > 2500 && t - seen < 2700) toast("I can't see your eyes. Move back in front of the camera.");
  }
}

/* ---------- setup: hands-free from here on ---------- */
let run = 0;
class Stopped extends Error {}
/** Hands every visible face to fn until it returns something. */
const until = (id, fn) => new Promise((ok, no) => {
  const check = setInterval(() => { if (id !== run) { clearInterval(check); no(new Stopped()); } }, 200);
  onFace = (f, t) => { if (id !== run) return; const r = fn(f, t); if (r !== undefined) { onFace = null; clearInterval(check); ok(r); } };
});
const pause = async (id, ms) => { await wait(ms); if (id !== run) throw new Stopped(); };
const tell = (title, hint) => { $('setupTitle').textContent = title; $('setupHint').textContent = hint; };

async function setup() {
  const id = ++run;
  endLine(); show('setup'); map = null; nudge = { x: 0, y: 0 }; sx.reset(); sy.reset(); isShut = false;
  $('cursor').hidden = true; $('load').hidden = true; $('dot').hidden = true; $('setup').className = '';
  try {
    // 1. Face in place
    tell('Find your face', 'Bring your face into the oval.');
    let good = null;
    await until(id, (f, t) => {
      const off = Math.hypot(f.centre[0] - .5, f.centre[1] - .45);
      const hint = f.size * $('video').videoWidth < 90 ? 'Come a little closer.' : off > .3 ? 'Move to the middle.' : '';
      $('oval').className = hint ? '' : 'good';
      if (hint) { good = null; $('setupHint').textContent = hint; return; }
      good ??= t; $('setupHint').textContent = 'Good. Stay like this.';
      if (t - good > 1500) return true;
    });
    $('setup').className = 'dots';
    const open = [], W = innerWidth, H = innerHeight;
    let error = null;
    if (set.steer === 'eyes') {
      // 2. Nine dots
      tell('Follow the dot', 'Keep your head still. Only move your eyes.');
      await pause(id, 2400);
      tell('', '');
      const samples = [], spots = [[.5, .5], [.1, .07], [.5, .07], [.9, .07], [.9, .5], [.9, .93], [.5, .93], [.1, .93], [.1, .5]];
      $('dot').hidden = false;
      for (const [n, [fx, fy]] of spots.entries()) {
        Object.assign($('dot').style, { left: fx * W + 'px', top: fy * H + 'px' }); $('dot').className = '';
        await pause(id, n ? 950 : 1200);
        $('dot').className = 'read';
        const got = []; let t0 = null;
        await until(id, (f, t) => { t0 ??= t; got.push(f); if (t - t0 > 1000 && got.length >= 8) return true; });
        const usual = median(got.map(f => f.blink)), kept = got.filter(f => f.blink < usual + .15);
        for (const f of kept) { samples.push({ f: f.features, x: fx * W, y: fy * H, dot: n }); open.push(f.blink); }
        tone(500 + n * 40, 500 + n * 40, .06);
      }
      $('dot').hidden = true;
      const cal = calibrate(samples);
      error = cal.error; map = f => cal.predict(f.features);
    } else {
      // 2. Head pointing needs only a resting position
      tell('Look straight ahead', 'Hold your head in a comfortable position.');
      await pause(id, 1500);
      const got = []; let t0 = null;
      await until(id, (f, t) => { t0 ??= t; got.push(f); open.push(f.blink); if (t - t0 > 1200) return true; });
      const nx = median(got.map(f => f.head[0])), ny = median(got.map(f => f.head[1]));
      // The camera sees you unmirrored: turning right moves the nose to the left of its picture.
      map = f => ({ x: W / 2 - (f.head[0] - nx) / .22 * W, y: H / 2 + (f.head[1] - ny) / .2 * H });
    }
    // 3. Three slow blinks set how closed counts as shut for this pair of eyes
    const usual = percentile(open, .9), floor = usual + .12, peaks = [];
    tell('Now blink slowly', 'Close your eyes until you hear the tone. Three times.');
    await pause(id, 600);
    let from = null, peak = 0, told = false, began = null;
    await until(id, (f, t) => {
      began ??= t;
      if (f.blink > floor) {
        if (from === null) { from = t; peak = 0; told = false; }
        peak = Math.max(peak, f.blink);
        if (!told && t - from > set.blink) { told = true; tone(620, 620, .15); }
      } else if (from !== null) {
        if (told) { peaks.push(peak); $('setupTitle').textContent = ['', 'Two more', 'One more', 'Got it'][peaks.length]; }
        from = null;
      }
      if (peaks.length === 3 || t - began > 25000) return true;
    });
    const top = peaks.length ? median(peaks) : Math.max(usual + .35, .6);
    lid = { shut: usual + .5 * (top - usual), open: usual + .32 * (top - usual) };
    blinks.min = set.blink;
    if (peaks.length < 3) {
      set.pick = 'dwell'; keepSettings();
      tell('Blinks are hard to see', 'So staring at a button now chooses it. More light on your face helps.'); await pause(id, 4500);
    } else if (error !== null && error > .24 * Math.min(W, H)) {
      tell('This will be a bit wobbly', 'For a steadier aim, add light, hold your head still and calibrate again. Or steer with your head in Settings.'); await pause(id, 5000);
    } else await pause(id, 700);
    home();
  } catch (e) { if (!(e instanceof Stopped)) throw e; }
}

/* ---------- start ---------- */
$('irisArt').innerHTML = `<g transform="translate(204 146) scale(50)" fill="#e8203c">${svgSplash(5)}</g><circle cx="204" cy="146" r="24" fill="#17130f"/><circle cx="214" cy="135" r="8" fill="#fff"/>`;
$('go').onclick = startCamera;
$('demo').onclick = () => { wake(); startFinger(); };
let width = innerWidth, sizing;
addEventListener('resize', () => {
  clearTimeout(sizing);
  sizing = setTimeout(() => {
    if (screen === 'paint') sizePaper();
    if (innerWidth !== width && mode === 'eyes') setup(); // the learned map no longer fits the turned screen
    width = innerWidth;
  }, 250);
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { blinks.cancel(); endLine(); }
  else if (stream) { $('video').play().catch(() => {}); navigator.wakeLock?.request('screen').catch(() => {}); }
});
