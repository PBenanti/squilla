import test from 'node:test';
import assert from 'node:assert/strict';
import { stanzaMeet, statoChiamata, daLeggere, inArrivo, perGiorno, titoloDa } from '../js/filo.js';
const T0 = Date.parse('2026-12-23T10:00:00Z'), il = (min) => new Date(T0 + min * 6e4).toISOString();
test('Indirizzo della stanza', () => {
  for (const u of ['https://meet.google.com/abc-defg-hij', 'meet.google.com/abc-defg-hij', 'abc-defg-hij', ' https://meet.google.com/ABC-defg-hij?authuser=0 ']) assert.equal(stanzaMeet(u), 'https://meet.google.com/abc-defg-hij');
  for (const u of ['', null, 'https://meet.google.com/', 'http://meet.google.com/abc-defg-hij', 'https://meet.google.com.altro.it/abc-defg-hij', 'javascript:alert(1)', 'https://zoom.us/abc-defg-hij']) assert.equal(stanzaMeet(u), '');
});
test('Chiamate: squillano tre minuti, conta l’ultima', () => {
  const c = { id: 'c', tipo: 'chiamata', stato: 'squilla', creatoDa: 'titolare', creatoIl: il(0) };
  assert.equal(statoChiamata(c, T0 + 6e4), 'squilla'); assert.equal(statoChiamata(c, T0 + 4 * 6e4), 'persa');
  assert.equal(inArrivo([c], 'assistente', T0 + 6e4).id, 'c'); assert.equal(inArrivo([c], 'titolare', T0 + 6e4), null);
  assert.equal(inArrivo([c, { ...c, id: 'd', stato: 'annullata', creatoIl: il(1) }], 'assistente', T0 + 6e4), null);
});
test('Conversazione: da leggere, giorni e messaggi vicini', () => {
  const l = [{ id: 'b', creatoDa: 'titolare', creatoIl: il(2), letto: false }, { id: 'a', creatoDa: 'titolare', creatoIl: il(0), letto: true }, { id: 'c', creatoDa: 'assistente', creatoIl: il(3), letto: false }, { id: 'd', creatoDa: 'assistente', creatoIl: il(60 * 24), letto: false }];
  assert.equal(daLeggere(l, 'assistente').length, 1); const g = perGiorno(l);
  assert.equal(g.length, 2); assert.deepEqual(g[0].messaggi.map((m) => [m.id, m.segue]), [['a', false], ['b', true], ['c', false]]);
  assert.equal(titoloDa('uno\n due'), 'uno due'); assert.equal(titoloDa('x'.repeat(200)).length, 140);
});
