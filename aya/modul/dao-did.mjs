// Erzeugt die AYA°DID der DAO und einen signierten Registereintrag. Schickt nichts ins Netz.
// Anlegen: node dao-did.mjs create <Schlüsseldatei außerhalb des Repositorys> <Zielordner> [did:iota:0x…]
// Prüfen:  node dao-did.mjs verify <Ordner>
import { webcrypto as c, createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
const alg = { name: 'ECDSA', namedCurve: 'P-384' }, sig = { name: 'ECDSA', hash: 'SHA-512' };
const sha = s => createHash('sha512').update(s).digest('hex');
// Schlüssel sortiert, damit Signatur und Prüfsumme überall gleich ausfallen.
const canon = v => Array.isArray(v) ? `[${v.map(canon)}]` : v && typeof v === 'object'
  ? `{${Object.keys(v).sort().map(k => `${JSON.stringify(k)}:${canon(v[k])}`)}}` : JSON.stringify(v);
const didOf = ({ crv, kty, x, y }) => `did:aya:pq1-${sha(canon({ crv, kty, x, y })).slice(0, 64)}`;
const body = ({ signature, ...rest }) => new TextEncoder().encode(canon(rest));
const [cmd, a, b, iota] = process.argv.slice(2);
const die = m => { console.error(m); process.exit(1); };

if (cmd === 'create' && a && b) {
  const key = resolve(a);
  for (let d = dirname(key); ; d = dirname(d)) {
    if (existsSync(join(d, '.git'))) die('Abbruch: Die Schlüsseldatei darf nicht in einem Git-Repository liegen.');
    if (d === dirname(d)) break;
  }
  if (iota && !/^did:iota:([0-9a-f]{8}:)?0x[0-9a-f]{64}$/.test(iota)) die('Abbruch: ungültige did:iota');
  const pair = await c.subtle.generateKey(alg, true, ['sign', 'verify']);
  const { crv, kty, x, y } = await c.subtle.exportKey('jwk', pair.publicKey);
  const did = didOf({ crv, kty, x, y }), vm = `${did}#key-1`;
  const doc = {
    '@context': ['https://www.w3.org/ns/did/v1'], id: did, alsoKnownAs: ['aya://dao', ...(iota ? [iota] : [])],
    verificationMethod: [{ id: vm, type: 'JsonWebKey2020', controller: did, publicKeyJwk: { crv, kty, x, y } }],
    authentication: [vm], assertionMethod: [vm],
  };
  const rec = {
    ans: '1.0', name: 'dao', uri: 'aya://dao', title: 'AYA DAO',
    description: 'Global members’ association of AYA. One person, one vote. Not an offer of securities or tokens.',
    ownerDid: did, kind: 'org', target: { mode: 'external-mirror', path: 'https://aya.interiorsphere.com/#token' },
    rootHash: `sha512-${sha(canon(doc))}`, createdAt: new Date().toISOString(),
  };
  const proof = Buffer.from(await c.subtle.sign(sig, pair.privateKey, body(rec))).toString('base64url');
  rec.signature = { algorithm: 'ECDSA-P384-SHA512', digestSha512: sha(body(rec)), proof };
  writeFileSync(key, JSON.stringify(await c.subtle.exportKey('jwk', pair.privateKey)), { mode: 0o600, flag: 'wx' });
  mkdirSync(b, { recursive: true });
  writeFileSync(join(b, 'dao.did.json'), JSON.stringify(doc, null, 2) + '\n');
  writeFileSync(join(b, 'dao.registry.json'), JSON.stringify(rec, null, 2) + '\n');
  console.log(`${did}\nPrivater Schlüssel: ${key}. Offline sichern und niemandem geben.`);
} else if (cmd === 'verify' && a) {
  const [doc, rec] = ['dao.did.json', 'dao.registry.json'].map(f => JSON.parse(readFileSync(join(a, f), 'utf8')));
  const jwk = doc.verificationMethod[0].publicKeyJwk;
  if (doc.id !== didOf(jwk)) die('FEHLER: Die DID passt nicht zum Schlüssel.');
  if (rec.ownerDid !== doc.id) die('FEHLER: Der Eintrag gehört einer anderen DID.');
  if (rec.rootHash !== `sha512-${sha(canon(doc))}`) die('FEHLER: Das DID-Dokument wurde verändert.');
  const pub = await c.subtle.importKey('jwk', jwk, alg, true, ['verify']);
  if (!await c.subtle.verify(sig, pub, Buffer.from(rec.signature.proof, 'base64url'), body(rec))) die('FEHLER: Die Signatur ist ungültig.');
  console.log(`OK ${doc.id}`);
} else die('Aufruf: create <Schlüsseldatei> <Zielordner> [did:iota] | verify <Ordner>');
