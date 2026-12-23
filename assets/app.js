{
const REPO = document.documentElement.dataset.repo;
const inFrame = !!self.claude; // Vorschau auf claude.ai: kein Druck, kein Service Worker
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
let lang = store.get('lang') || (navigator.language?.startsWith('de') ? 'de' : 'en');
const L = o => esc(o[lang]);
const T = (de, en) => lang === 'de' ? de : en;

const STOPS = [
  { p: 'I', s: { de: '0 h', en: '0 h' }, t: { de: 'Stunde 0–12', en: 'Hours 0–12' }, goal: { de: 'Schaden stoppen. Systeme trennen, bevor Geld abfließt.', en: 'Stop the damage. Disconnect systems before money drains away.' } },
  { p: 'I', s: { de: '12 h', en: '12 h' }, t: { de: 'Stunde 12–72', en: 'Hours 12–72' }, goal: { de: 'Schlüssel sichern, Kommunikation halten, Produktion umstellen.', en: 'Secure keys, keep communication up, switch production.' } },
  { p: 'II', s: { de: 'W 1', en: 'W 1' }, t: { de: 'Woche 1–2', en: 'Weeks 1–2' }, goal: { de: 'Essen und Energie für alle, Zahlungsfristen ausgesetzt.', en: 'Food and energy for everyone, payment deadlines suspended.' } },
  { p: 'II', s: { de: 'W 3', en: 'W 3' }, t: { de: 'Woche 3–4', en: 'Weeks 3–4' }, goal: { de: 'Wieder bezahlen, auch ohne Internet.', en: 'Paying again, even without internet.' } },
  { p: 'II', s: { de: 'W 5', en: 'W 5' }, t: { de: 'Woche 5–8', en: 'Weeks 5–8' }, goal: { de: 'Klären, wem was gehört, und Löhne auszahlen.', en: 'Establish who owns what, and pay wages.' } },
  { p: 'III', s: { de: 'M 1', en: 'M 1' }, t: { de: 'Monat 1–3', en: 'Months 1–3' }, goal: { de: 'Stufe A: NECO international festlegen und technisch bauen.', en: 'Stage A: define NECO internationally and build the technology.' } },
  { p: 'III', s: { de: 'M 3', en: 'M 3' }, t: { de: 'Monat 3–9', en: 'Months 3–9' }, goal: { de: 'Stufe B: umtauschen, kleine Guthaben schützen.', en: 'Stage B: exchange money and protect small savings.' } },
  { p: 'III', s: { de: 'M 9', en: 'M 9' }, t: { de: 'Ab Monat 9', en: 'From month 9' }, goal: { de: 'Stufe C: Welthandel in NECO, öffentlich geprüft.', en: 'Stage C: world trade in NECO, publicly audited.' } }
];
const PAY = [
  { de: 'Karten und Automaten stehen still. Ob Euro-Bargeld gilt, lässt der Plan offen.', en: 'Cards and ATMs are down. The plan does not say whether euro cash is valid.' },
  { de: 'Karten und Automaten stehen still. Ob Euro-Bargeld gilt, lässt der Plan offen.', en: 'Cards and ATMs are down. The plan does not say whether euro cash is valid.' },
  { de: 'Mit Wertgutscheinen und zugeteiltem Notbargeld.', en: 'With value vouchers and allocated emergency cash.' },
  { de: 'Mit Gutscheinen, Notbargeld und Offline-Notkarten.', en: 'With vouchers, emergency cash and offline emergency cards.' },
  { de: 'Mit Gutscheinen, Notbargeld und Offline-Notkarten.', en: 'With vouchers, emergency cash and offline emergency cards.' },
  { de: 'Weiter mit den Übergangsmitteln.', en: 'Still with the interim means of payment.' },
  { de: 'Mit NECO-Noten, NECO-Wallets und weiter mit Gutscheinen.', en: 'With NECO notes, NECO wallets and still with vouchers.' },
  { de: 'Mit NECO, als Note oder Wallet.', en: 'With NECO, as notes or in a wallet.' }
];
const MONEY = [
  { n: { de: 'Euro-Konten', en: 'Euro accounts' }, seg: [[0, 5, 'off', { de: 'eingefroren, Stand wird rekonstruiert', en: 'frozen, balances being reconstructed' }], [6, 6, 'pIII', { de: 'Umtausch', en: 'Exchange' }]] },
  { n: { de: 'Wertgutscheine', en: 'Value vouchers' }, seg: [[2, 6, 'pII', { de: 'Lebensmittel und Energie, später parallel zu NECO', en: 'food and energy, later alongside NECO' }]] },
  { n: { de: 'Notbargeld', en: 'Emergency cash' }, seg: [[2, 4, 'pII', { de: 'zugeteilt', en: 'allocated' }], [5, 6, 'off', { de: 'Ende offen', en: 'end undecided' }]] },
  { n: { de: 'Offline-Notkarten', en: 'Offline cards' }, seg: [[3, 4, 'pII', { de: 'per NFC', en: 'via NFC' }], [5, 6, 'off', { de: 'Ende offen', en: 'end undecided' }]] },
  { n: { de: 'NECO', en: 'NECO' }, seg: [[5, 5, 'off', { de: 'Aufbau', en: 'build' }], [6, 7, 'pIII', { de: 'Noten und Wallets', en: 'notes and wallets' }]] }
];
const GATES = [
  { t: { de: 'Stufe A, Aufbau', en: 'Stage A, build' }, l: [{ de: 'Internationales Mandat mit benanntem Herausgeber und Haftung', en: 'International mandate with a named issuer and liability' }, { de: 'Korb, Gewichte und Messverfahren veröffentlicht', en: 'Basket, weights and measurement published' }, { de: 'Quelloffener Code für Ledger und Wallet', en: 'Open-source code for ledger and wallet' }] },
  { t: { de: 'Stufe B, Umtausch', en: 'Stage B, exchange' }, l: [{ de: 'Unabhängige Sicherheitsprüfung bestanden, Notabschaltung geübt', en: 'Independent security audit passed, emergency shutdown rehearsed' }, { de: 'Guthaben rekonstruiert, Einspruchsweg für jede Person offen', en: 'Balances reconstructed, appeal route open to everyone' }, { de: 'Freibetrag und Kurs gesetzlich beschlossen und verständlich erklärt', en: 'Allowance and rate set in law and explained in plain words' }, { de: 'Bezahlen ohne Smartphone, Strom und Internet nachgewiesen', en: 'Payment without smartphone, power or internet demonstrated' }] },
  { t: { de: 'Stufe C, Welthandel', en: 'Stage C, world trade' }, l: [{ de: 'Unabhängige Kontrollbehörde arbeitet', en: 'Independent oversight authority operating' }, { de: 'Reservenachweis von Dritten nachgerechnet', en: 'Proof of reserves recalculated by third parties' }, { de: 'Rückweg beschrieben, falls NECO selbst ausfällt', en: 'Fallback described in case NECO itself fails' }] }
];
const STATE = { vorbereitung: ['in Vorbereitung', 'preparing'], arbeit: ['in Arbeit', 'in progress'], bereit: ['einsatzbereit', 'ready'] };
const stateName = s => STATE[s] ? T(...STATE[s]) : '';

let D, reports = [], live = 'load', stop = 0, trigger = 'cyber', timer = 0;
const actor = id => D.actors.find(a => a.id === id);
const taskState = t => D.commitments.some(c => c.task === t.id) ? 'ok' : reports.some(r => r.task === t.id) ? 'rep' : 'open';
const stateText = { ok: () => T('bestätigt', 'confirmed'), rep: () => T('gemeldet, ungeprüft', 'reported, unverified'), open: () => T('noch niemand', 'nobody yet') };
const who = t => t.actors.length ? t.actors.map(a => esc(actor(a).short)).join(', ') : T('niemand benannt', 'nobody named');
const ext = (u, s) => `<a href="${esc(u)}" rel="noopener">${s}</a>`;
const claimUrl = t => `https://github.com/${REPO}/issues/new?` + new URLSearchParams({ template: 'aufgabe.yml', title: `[${t.id}] ${t.title[lang]}` });

function drawNow() {
  const s = STOPS[stop], due = D.tasks.filter(t => t.from <= stop && t.to >= stop && (t.when === 'all' || t.when === trigger));
  document.body.dataset.phase = s.p;
  $('scale').innerHTML = STOPS.map((x, i) => `<button type="button" data-i="${i}" aria-pressed="${i === stop}" aria-label="${L(x.t)}">${L(x.s)}</button>`).join('');
  $('now').innerHTML = `<div><b class="t">${L(s.t)}</b><p class="goal">${L(s.goal)}</p><dl><dt>${T('Womit bezahlen die Menschen?', 'How do people pay?')}</dt><dd>${L(PAY[stop])}</dd></dl></div>
  <ul>${due.map(t => `<li><span>${who(t)}</span><a href="#${t.id}" data-open="${t.id}">${L(t.title)}</a></li>`).join('')}</ul>`;
  $('play').textContent = timer ? T('Übung anhalten', 'Pause the drill') : T('Übung abspielen', 'Play the drill');
}
function setStop(i, focus) { stop = i; drawNow(); if (focus) $('scale').children[i].focus(); }
function halt() { clearInterval(timer); timer = 0; }

function drawBoard() {
  const open = new Set([...document.querySelectorAll('#board details[open]')].map(d => d.id));
  const n = { ok: 0, rep: 0, open: 0 }; D.tasks.forEach(t => n[taskState(t)]++);
  $('counts').innerHTML = ['open', 'rep', 'ok'].map(k => `<div><b>${n[k]}</b><span class="st ${k}">${stateText[k]()}</span></div>`).join('');
  $('live').textContent = { load: T('Meldungen werden von GitHub geladen …', 'Loading reports from GitHub …'), ok: T(`Meldungen live aus GitHub: ${reports.length}`, `Live reports from GitHub: ${reports.length}`), err: T('GitHub ist gerade nicht erreichbar. Neue Meldungen fehlen, der Plan selbst ist vollständig.', 'GitHub cannot be reached right now. New reports are missing; the plan itself is complete.') }[live];
  const q = $('q').value.trim().toLowerCase(), fa = $('f-actor').value, fs = $('f-state').value;
  const hit = t => (!fa || (fa === '-' ? !t.actors.length : t.actors.includes(fa))) && (!fs || taskState(t) === fs) &&
    (!q || [t.id, t.title[lang], t.text[lang], ...t.actors.map(a => actor(a).name[lang] + actor(a).short), ...reports.filter(r => r.task === t.id).map(r => r.who)].join(' ').toLowerCase().includes(q));
  const groups = [['I', 'I', T('Feuerwehrplan', 'Fire plan'), T('Stunde 0–72', 'Hours 0–72')], ['II', 'II', T('Katastrophenplan', 'Disaster plan'), T('Woche 1–8', 'Weeks 1–8')], ['III', 'III', T('Übergang zu NECO', 'Transition to NECO'), T('Monat 1–9+', 'Months 1–9+')], ['I–III', 'Q', T('In allen Phasen', 'In every phase'), T('durchgehend', 'throughout')]];
  $('board').innerHTML = groups.map(([p, c, name, w]) => {
    const list = D.tasks.filter(t => t.phase === p && hit(t));
    return list.length ? `<h3 class="phase p${c}">${name}<span class="w">${w}</span></h3>` + list.map(t => row(t, open.has(t.id))).join('') : '';
  }).join('') || `<p class="none">${T('Keine Aufgabe passt zu diesem Filter.', 'No task matches this filter.')}</p>`;
}
function row(t, open) {
  const st = taskState(t), com = D.commitments.filter(c => c.task === t.id), rep = reports.filter(r => r.task === t.id), ev = D.evidence.filter(e => e.tasks.includes(t.id)), gp = D.gaps.filter(g => g.tasks.includes(t.id));
  const span = STOPS[t.from].t[lang] + (t.to > t.from ? T(' bis ', ' to ') + STOPS[t.to].t[lang] : '');
  const work = com.map(c => `<li><strong>${esc(c.who)}</strong>: ${stateName(c.state)}, ${T('bestätigt', 'confirmed')} ${esc(c.updated)}, ${ext(c.evidence, T('Beleg', 'evidence'))}</li>`)
    .concat(rep.map(r => `<li><strong>${esc(r.who)}</strong>: ${esc(stateName(r.state) || T('ohne Angabe', 'not stated'))}. ${T('Ungeprüft, gemeldet von', 'Unverified, reported by')} ${esc(r.user)}, ${esc(r.date)}. ${ext(r.url, T('Meldung', 'Report'))}</li>`));
  return `<details id="${t.id}"${open ? ' open' : ''}><summary><span class="id">${t.id}</span><span class="ti">${L(t.title)}</span><span>${who(t)}</span><span class="bar" role="img" aria-label="${esc(span)}">${STOPS.map((s, i) => `<i${i >= t.from && i <= t.to ? ` class="o${s.p}"` : ''}></i>`).join('')}</span><span class="st ${st}">${stateText[st]()}</span></summary>
  <div class="body"><div><p>${L(t.text)}</p><p>${esc(span)}${t.when === 'cyber' ? T('. Nur bei Cyberangriff', '. Cyberattack only') : ''}. ${T('Fahrplan, Abschnitt', 'Roadmap, section')} ${esc(t.src)}.</p><a class="btn" href="${esc(claimUrl(t))}" rel="noopener">${T('Aufgabe übernehmen', 'Take on this task')}</a></div>
  <div><h4>${T('Wer arbeitet daran?', 'Who is working on it?')}</h4><ul>${work.join('') || `<li>${T('Bisher keine Meldung.', 'No reports yet.')}</li>`}</ul>
  ${ev.length ? `<h4>${T('Öffentlich belegte Vorarbeiten (unabhängig von diesem Plan)', 'Publicly documented groundwork (independent of this plan)')}</h4><ul>${ev.map(e => `<li><strong>${esc(e.who)}</strong>: ${L(e.text)} ${ext(e.url, T('Quelle', 'Source'))}</li>`).join('')}</ul>` : ''}
  ${gp.length ? `<h4>${T('Offene Punkte', 'Open issues')}</h4><ul>${gp.map(g => `<li><a href="#${g.id}">${L(g.title)}</a></li>`).join('')}</ul>` : ''}</div></div></details>`;
}
function drawRest() {
  $('money').innerHTML = `<div class="head"><span></span><div class="tr">${STOPS.map(s => `<span>${L(s.s)}</span>`).join('')}</div></div>` +
    MONEY.map(m => `<div><strong>${L(m.n)}</strong><div class="tr">${m.seg.map(([a, b, c, x]) => `<span class="${c}" style="grid-row:1;grid-column:${a + 1}/${b + 2}"><em style="font-style:normal">${L(x)}</em></span>`).join('')}</div></div>`).join('');
  $('gates').innerHTML = GATES.map(g => `<div><h4>${L(g.t)}</h4><ul>${g.l.map(x => `<li>${L(x)}</li>`).join('')}</ul></div>`).join('');
  $('gaps').innerHTML = D.gaps.map(g => `<article id="${g.id}"><h3>${L(g.title)}</h3><p>${L(g.text)}</p><div class="lk">${g.tasks.map(t => `<a href="#${t}" data-open="${t}">${T('Aufgabe', 'Task')} ${t}</a>`).join('')}${g.url ? ext(g.url, T('Quelle', 'Source')) : ''}${ext(`https://github.com/${REPO}/issues/new?` + new URLSearchParams({ template: 'luecke.yml', title: `[${g.id}] ${g.title[lang]}` }), T('Vorschlag machen', 'Suggest a solution'))}</div></article>`).join('');
  $('actors').innerHTML = D.actors.map(a => {
    const ts = D.tasks.filter(t => t.actors.includes(a.id)), ok = D.commitments.some(c => c.actor === a.id);
    return `<tr><td><strong>${L(a.name)}</strong></td><td>${L(a.role)}</td><td>${ts.map(t => `<a href="#${t.id}" data-open="${t.id}">${t.id}</a>`).join(', ') || T('noch keine', 'none yet')}</td><td>${ok ? T('bestätigt', 'confirmed') : T('nicht bestätigt', 'not confirmed')}</td></tr>`;
  }).join('');
  const s = D.status;
  $('status-text').innerHTML = L(s.note) + (s.source ? ' ' + ext(s.source, T('Amtliche Meldung', 'Official announcement')) : '');
}
function drawFilters() {
  const a = $('f-actor').value, s = $('f-state').value;
  $('f-actor').innerHTML = `<option value="">${T('Alle', 'All')}</option><option value="-">${T('Niemand benannt', 'Nobody named')}</option>` + D.actors.map(x => `<option value="${x.id}">${esc(x.short)}</option>`).join('');
  $('f-state').innerHTML = `<option value="">${T('Alle', 'All')}</option>` + ['open', 'rep', 'ok'].map(k => `<option value="${k}">${stateText[k]()}</option>`).join('');
  $('f-actor').value = a; $('f-state').value = s;
}
function drawAll() {
  document.documentElement.lang = lang; $('lang').textContent = T('English', 'Deutsch');
  document.title = T('Feuerwehrplan Geldsystem', 'Money system fire plan');
  drawFilters(); drawNow(); drawBoard(); drawRest(); offlineNote();
}
let offline = false;
const offlineNote = () => $('offline').textContent = offline ? T('Diese Seite ist auf deinem Gerät gespeichert und öffnet sich auch ohne Internet.', 'This page is saved on your device and opens without internet.') : '';
function openTask(id) {
  const t = D.tasks.find(x => x.id === id); if (!t) return;
  if (!$(id)) { $('filter').reset(); drawBoard(); }
  $(id).open = true; $(id).scrollIntoView();
}
// Offene Issues mit "[F-01] …" im Titel sind Meldungen. Fremder Text: immer durch esc().
function parseIssue(i) {
  const m = /^\[([FKNQ]-\d\d)\]/.exec(i.title); if (!m || i.pull_request || !D.tasks.some(t => t.id === m[1])) return null;
  const field = n => new RegExp(`### ${n}[^\\n]*\\n+([^\\n]+)`).exec(i.body || '')?.[1].trim();
  const st = field('Stand') || '';
  return { task: m[1], who: (field('Wer') || i.user.login).slice(0, 80), state: /Vorbereitung/.test(st) ? 'vorbereitung' : /Arbeit/.test(st) ? 'arbeit' : /bereit/.test(st) ? 'bereit' : '', user: i.user.login, date: i.updated_at.slice(0, 10), url: i.html_url };
}
async function loadReports() {
  try {
    let all = [];
    for (let p = 1; p <= 5; p++) {
      const r = await fetch(`https://api.github.com/repos/${REPO}/issues?state=open&per_page=100&page=${p}`); if (!r.ok) throw r.status;
      const page = await r.json(); all = all.concat(page); if (page.length < 100) break;
    }
    reports = all.map(parseIssue).filter(Boolean); live = 'ok';
  } catch { live = 'err'; }
  drawBoard();
}

$('scale').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { halt(); setStop(+b.dataset.i, true); } });
$('scale').addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); halt(); setStop(Math.min(7, Math.max(0, stop + d)), true); } });
$('play').addEventListener('click', () => {
  if (timer) halt(); else { if (stop === 7) stop = 0; timer = setInterval(() => { if (stop < 7) stop++; if (stop === 7) halt(); drawNow(); }, 4000); }
  drawNow();
});
document.querySelectorAll('[data-trigger]').forEach(b => b.addEventListener('click', () => { trigger = b.dataset.trigger; document.querySelectorAll('[data-trigger]').forEach(x => x.setAttribute('aria-pressed', x === b)); drawNow(); }));
$('lang').addEventListener('click', () => { lang = lang === 'de' ? 'en' : 'de'; store.set('lang', lang); drawAll(); });
$('filter').addEventListener('input', drawBoard);
$('filter').addEventListener('submit', e => e.preventDefault());
$('filter').addEventListener('reset', () => setTimeout(drawBoard));
document.addEventListener('click', e => { const a = e.target.closest('[data-open]'); if (a) { e.preventDefault(); history.replaceState(null, '', '#' + a.dataset.open); openTask(a.dataset.open); } });
addEventListener('hashchange', () => openTask(location.hash.slice(1)));
$('print').hidden = inFrame;
$('print').addEventListener('click', () => print());
addEventListener('beforeprint', () => document.querySelectorAll('#board details').forEach(d => d.open = true));

const names = ['actors', 'tasks', 'evidence', 'gaps', 'commitments', 'status'];
Promise.all(names.map(n => fetch(`data/${n}.json`).then(r => { if (!r.ok) throw Error(n); return r.json(); }))).then(v => {
  D = Object.fromEntries(names.map((n, i) => [n, v[i]]));
  drawAll(); const h = location.hash.slice(1); if (h) D.tasks.some(t => t.id === h) ? openTask(h) : $(h)?.scrollIntoView();
  loadReports();
  if (!inFrame && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(() => { offline = true; offlineNote(); }).catch(() => {});
}).catch(() => { document.documentElement.lang = lang; $('now').textContent = T('Die Plandaten konnten nicht geladen werden. Bitte über einen Webserver öffnen, siehe README.', 'Plan data could not be loaded. Please open via a web server, see README.'); });
}
