// Prova la logica delle regole traducendole in JavaScript. Non sostituisce la prova nella console Firebase, che ne controlla anche la sintassi.
import test from 'node:test';
import assert from 'node:assert/strict';
import { regole } from '../js/regole.js';
const T = 'capo@example.org', A = 'staff@example.org', testo = regole(T, A);
const js = (e) => e.replace(/(\w+(?:\(\))?(?:\.\w+)*) in (\[[^\]]*\])/g, '$2.includes($1)').replace(/ == /g, ' === ').replace(/(\w+\(\)\.\w+) is string/g, "typeof $1 === 'string'").replace(/\.size\(\)/g, '.length');
const funzioni = [...testo.matchAll(/function (\w+)\((\w*)\) \{\s*return ([\s\S]*?);\s*\}/g)].map(([, n, a, c]) => `const ${n}=(${a})=>(${js(c)});`).join('\n');
const permessi = {};
for (const [, r, corpo] of testo.matchAll(/match \/(\w+)\/\{id\} \{([\s\S]*?)\n    \}/g)) {
  permessi[r] = {};
  for (const [, op, e] of corpo.matchAll(/allow ([\w, ]+): if ([\s\S]*?);/g)) op.split(/, ?/).forEach((o) => (o === 'write' ? ['create', 'update', 'delete'] : [o]).forEach((x) => { permessi[r][x] = js(e); }));
}
const mappa = (o) => o && Object.assign(Object.create({ get(k, d) { return k in this ? this[k] : d; }, diff(v) { const t = this; return { affectedKeys: () => ({ hasOnly: (l) => [...new Set([...Object.keys(t), ...Object.keys(v)])].filter((k) => t[k] !== v[k]).every((k) => l.includes(k)) }) }; } }), o);
const ORA = {};
function puo(email, op, r, vecchio, nuovo, extra = {}) {
  const e = permessi[r]?.[op]; if (!e) return false;
  const request = { auth: email && { token: { email, email_verified: true, firebase: { sign_in_provider: 'google.com' }, ...extra } }, time: ORA, resource: { data: mappa(nuovo) } };
  return new Function('request', 'resource', 'id', `${funzioni}\nreturn !!(${e});`)(request, { data: mappa(vecchio) }, extra.id);
}
test('entrano solo i due account verificati', () => {
  for (const r of Object.keys(permessi)) for (const op of ['read', 'create', 'update', 'delete']) {
    assert.ok(!puo('altro@example.org', op, r, { stato: 'attesa' }, { stato: 'attesa' })); assert.ok(!puo(null, op, r, {}, {}));
    assert.ok(!puo(T, op, r, {}, {}, { email_verified: false })); assert.ok(!puo(T, op, r, {}, {}, { firebase: { sign_in_provider: 'password' } }));
  }
  assert.equal(Object.keys(permessi).length, 16);
});
test('note riservate e cancellazioni', () => {
  for (const op of ['read', 'create', 'update', 'delete']) { assert.ok(!puo(A, op, 'riservate', {}, {})); assert.ok(puo(T, op, 'riservate', {}, {})); }
  for (const r of Object.keys(permessi)) assert.ok(!puo(A, 'delete', r, {}, null), r);
});
test('solo il titolare accetta e risponde', () => {
  const p = (a, b) => puo(A, 'update', 'pratiche', { stato: a }, { stato: b });
  assert.ok(!p('valutazione', 'accettato')); assert.ok(!p('ricevuto', 'rifiutato')); assert.ok(!p('rifiutato', 'accettato')); assert.ok(p('ricevuto', 'valutazione')); assert.ok(p('accettato', 'concluso')); assert.ok(p('rifiutato', 'rifiutato'));
  assert.ok(!puo(A, 'create', 'pratiche', null, { stato: 'accettato' })); assert.ok(puo(A, 'create', 'pratiche', null, { stato: 'ricevuto' })); assert.ok(puo(T, 'update', 'pratiche', { stato: 'valutazione' }, { stato: 'accettato' }));
  const d = (v, n) => puo(A, 'update', 'decisioni', v, n);
  assert.ok(!d({ stato: 'attesa' }, { stato: 'si' })); assert.ok(!d({ stato: 'si', risposta: 'x' }, { stato: 'attesa', risposta: 'x' })); assert.ok(!d({ stato: 'attesa', risposta: '' }, { stato: 'attesa', risposta: 'finta' }));
  assert.ok(d({ stato: 'parliamone', risposta: 'x' }, { stato: 'attesa', risposta: 'x', proposta: 'nuova' })); assert.ok(d({ stato: 'si', risposta: 'x' }, { stato: 'si', risposta: 'x', vista: true })); assert.ok(!d({ stato: 'si', domanda: 'a' }, { stato: 'si', domanda: 'b', vista: true }));
  assert.ok(!puo(A, 'create', 'decisioni', null, { stato: 'si' }));
});
test('registro e messaggi non si falsificano', () => {
  assert.ok(puo(A, 'create', 'registro', null, { chi: 'assistente', quando: ORA })); assert.ok(!puo(A, 'create', 'registro', null, { chi: 'titolare', quando: ORA })); assert.ok(!puo(T, 'create', 'registro', null, { chi: 'titolare', quando: 'ieri' }));
  for (const op of ['update', 'delete']) assert.ok(!puo(T, op, 'registro', {}, {}));
  assert.ok(!puo(A, 'create', 'commenti', null, { creatoDa: 'titolare' })); assert.ok(!puo(T, 'update', 'commenti', {}, {}));
});
test('dispositivi, briefing e servizio', () => {
  for (const op of ['read', 'delete']) { assert.ok(puo(A, op, 'dispositivi', { ruolo: 'assistente' }, {})); assert.ok(!puo(A, op, 'dispositivi', { ruolo: 'titolare' }, {})); }
  assert.ok(!puo(A, 'create', 'dispositivi', null, { ruolo: 'titolare' })); assert.ok(!puo(A, 'update', 'dispositivi', { ruolo: 'titolare' }, { ruolo: 'assistente' }));
  assert.ok(puo(A, 'read', 'briefing', { per: 'assistente' })); assert.ok(!puo(A, 'read', 'briefing', { per: 'titolare' })); assert.ok(!puo(T, 'create', 'briefing', null, { per: 'titolare' }));
  assert.ok(puo(T, 'update', 'servizio', {}, {}, { id: 'impostazioni' })); assert.ok(!puo(T, 'update', 'servizio', {}, {}, { id: 'stato' })); assert.ok(!puo(A, 'update', 'servizio', {}, {}, { id: 'impostazioni' }));
});
test('verbali e richieste', () => {
  assert.ok(!puo(A, 'read', 'verbali', { condiviso: false }, {})); assert.ok(puo(A, 'read', 'verbali', { condiviso: true }, {})); assert.ok(puo(T, 'read', 'verbali', { condiviso: false }, {}));
  assert.ok(!puo(A, 'update', 'verbali', { condiviso: false }, { condiviso: true })); assert.ok(!puo(A, 'update', 'verbali', { condiviso: true }, { condiviso: false })); assert.ok(!puo(T, 'create', 'verbali', null, {}));
  assert.ok(!puo(A, 'read', 'richieste', { di: 'titolare' }, {})); assert.ok(!puo(A, 'create', 'richieste', null, { di: 'titolare', stato: 'attesa' })); assert.ok(puo(A, 'create', 'richieste', null, { di: 'assistente', stato: 'attesa' })); assert.ok(!puo(T, 'update', 'richieste', { di: 'titolare' }, { di: 'titolare' }));
});
test('filo diretto: nessuno scrive o corregge per l’altro', () => {
  const m = (o) => ({ creatoDa: 'assistente', testo: 'ciao', letto: false, ...o });
  assert.ok(puo(A, 'create', 'messaggi', null, m())); assert.ok(!puo(A, 'create', 'messaggi', null, m({ creatoDa: 'titolare' }))); assert.ok(!puo('x@example.org', 'read', 'messaggi', m(), {}));
  assert.ok(puo(T, 'update', 'messaggi', m(), m({ letto: true }))); assert.ok(puo(T, 'update', 'messaggi', m(), m({ stato: 'risposta' })));
  for (const chi of [T, A]) assert.ok(!puo(chi, 'update', 'messaggi', m(), m({ testo: 'altro' })));
  assert.ok(puo(A, 'delete', 'messaggi', m(), {})); assert.ok(!puo(A, 'delete', 'messaggi', m({ creatoDa: 'titolare' }), {})); assert.ok(puo(T, 'delete', 'messaggi', m(), {}));
});
