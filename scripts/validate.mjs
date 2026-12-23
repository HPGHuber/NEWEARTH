// Prüft alle Dateien in data/. Läuft lokal mit `node scripts/validate.mjs` und bei jedem Push.
import { readFileSync } from 'node:fs';
const read = f => JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url), 'utf8'));
const errors = [], ok = (c, m) => c || errors.push(m);
const two = (v, m) => ok(v?.de && v?.en, `${m}: de und en nötig`);
const https = u => { try { return new URL(u).protocol === 'https:'; } catch { return false; } };
const day = d => /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(Date.parse(d));
const uniq = (list, m) => ok(new Set(list).size === list.length, `${m}: doppelte Kennung`);

const [actors, tasks, evidence, gaps, commitments, status] = ['actors', 'tasks', 'evidence', 'gaps', 'commitments', 'status'].map(read);
const actorIds = actors.map(a => a.id), taskIds = tasks.map(t => t.id);
uniq(actorIds, 'actors'); uniq(taskIds, 'tasks'); uniq(gaps.map(g => g.id), 'gaps');
for (const a of actors) { two(a.name, a.id); two(a.role, a.id); }
for (const t of tasks) {
  two(t.title, t.id); two(t.text, t.id);
  ok(['I', 'II', 'III', 'I–III'].includes(t.phase), `${t.id}: phase`);
  ok(['all', 'cyber', 'default'].includes(t.when), `${t.id}: when`);
  ok(Number.isInteger(t.from) && Number.isInteger(t.to) && t.from >= 0 && t.from <= t.to && t.to <= 7, `${t.id}: from/to`);
  for (const a of t.actors) ok(actorIds.includes(a), `${t.id}: unbekannter Akteur ${a}`);
}
const refs = (x, m) => { ok(x.tasks?.length, `${m}: tasks fehlt`); for (const t of x.tasks ?? []) ok(taskIds.includes(t), `${m}: unbekannte Aufgabe ${t}`); };
for (const e of evidence) { refs(e, e.url); two(e.text, e.url); ok(https(e.url), `${e.url}: https nötig`); ok(day(e.seen), `${e.url}: seen`); }
for (const g of gaps) { refs(g, g.id); two(g.title, g.id); two(g.text, g.id); if (g.url) ok(https(g.url), `${g.id}: url`); }
// Vier-Augen-Prinzip: ohne Beleg und zwei verschiedene Prüfende keine bestätigte Zusage.
commitments.forEach((c, i) => {
  const m = `commitments[${i}]`;
  ok(taskIds.includes(c.task), `${m}: unbekannte Aufgabe`);
  if (c.actor) ok(actorIds.includes(c.actor), `${m}: unbekannter Akteur`);
  ok(typeof c.who === 'string' && c.who.trim(), `${m}: who fehlt`);
  ok(['vorbereitung', 'arbeit', 'bereit'].includes(c.state), `${m}: state`);
  ok(https(c.evidence), `${m}: evidence (https) fehlt`);
  ok(day(c.updated), `${m}: updated`);
  ok(new Set((c.reviewedBy ?? []).map(r => String(r).toLowerCase())).size >= 2, `${m}: zwei verschiedene Prüfende nötig`);
});
ok(['normal', 'beobachtung', 'krisenfall'].includes(status.level), 'status: level'); two(status.note, 'status'); ok(day(status.updated), 'status: updated');
if (status.level !== 'normal') ok(https(status.source), 'status: Abweichung von „normal“ nur mit amtlicher Quelle (https)');

if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log(`OK: ${tasks.length} Aufgaben, ${actors.length} Akteure, ${evidence.length} Belege, ${gaps.length} offene Punkte, ${commitments.length} bestätigte Zusagen`);
