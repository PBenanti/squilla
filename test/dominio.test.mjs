import test from 'node:test';
import { regole } from '../js/regole.js';
import assert from 'node:assert/strict';
import * as D from '../js/dominio.js';
const O = '2026-12-22'; // martedì
const L = (s, r = 'titolare') => { const { titolo, data, ora, responsabile } = D.leggiRiga(s, O, r); return [titolo, data, ora, responsabile]; };
test('la riga sola', () => {
  assert.deepEqual(L('chiamare la redazione domani alle 15:30 @assistente'), ['Chiamare la redazione', '2026-12-23', '15:30', 'assistente']);
  assert.deepEqual(L('Inviare abstract entro il 15 gennaio'), ['Inviare abstract', '2027-01-15', '', '']);
  assert.deepEqual(L('Inviare abstract entro venerdì'), ['Inviare abstract', '2026-12-25', '', '']);
  assert.deepEqual(L('Punto martedi'), ['Punto', '2026-12-29', '', '']);
  assert.deepEqual(L('Bozze per lunedì prossimo ore 9 @me', 'assistente'), ['Bozze', '2026-12-28', '09:00', 'assistente']);
  assert.deepEqual(L('Riunione 3/2/27 10:15'), ['Riunione', '2027-02-03', '10:15', '']);
  assert.deepEqual(L('Riunione alle 18'), ['Riunione', O, '18:00', '']);
  assert.deepEqual(L('Dopodomani treno per Lione'), ['Treno per Lione', '2026-12-24', '', '']);
  assert.deepEqual(L("Consegna entro l'8 gennaio"), ['Consegna', '2027-01-08', '', '']);
});
test('la riga sola non inventa date', () => {
  assert.deepEqual(L('Leggere 3 capitoli su Agostino'), ['Leggere 3 capitoli su Agostino', '', '', '']);
  assert.deepEqual(L('Scrivere a info@example.org'), ['Scrivere a info@example.org', '', '', '']);
  assert.deepEqual(L('Rivedere il punto 4.12'), ['Rivedere il punto 4.12', '', '', '']);
  assert.equal(L('Incontro 31/2')[1], '');
  assert.deepEqual(L('Il sabatico di Oggioni'), ['Il sabatico di Oggioni', '', '', '']);
});
test('ricorrenze', () => {
  assert.equal(D.prossima({ scadenza: '2026-01-31', ricorrenza: 'mese' }, '2026-02-01'), '2026-02-28');
  assert.equal(D.prossima({ scadenza: '2026-01-31', ricorrenza: 'mese' }, '2026-03-01'), '2026-03-31');
  assert.equal(D.prossima({ scadenza: '2026-12-01', ricorrenza: 'settimana' }, O), '2026-12-29');
  assert.equal(D.prossima({ scadenza: O }, O), null);
});
test('ora legale', () => { assert.equal(D.piuGiorni('2026-10-24', 2), '2026-10-26'); assert.equal(D.giorniFra('2026-03-28', '2026-03-30'), 2); });
test('chi decide', () => {
  assert.ok(!D.puoPassare('assistente', 'valutazione', 'accettato')); assert.ok(!D.puoPassare('assistente', 'ricevuto', 'rifiutato'));
  assert.ok(!D.puoPassare('assistente', 'accettato', 'ricevuto')); assert.ok(D.puoPassare('assistente', 'accettato', 'confermato')); assert.ok(D.puoPassare('titolare', 'valutazione', 'accettato'));
});
test('codice di collegamento e configurazione', () => {
  const firebase = D.leggiFirebase(`const firebaseConfig = { apiKey: "AIza1", authDomain: "x.firebaseapp.com", projectId: "x", appId: "1:2:web:3" };`);
  assert.equal(firebase.projectId, 'x'); assert.equal(D.leggiFirebase('ciao'), null);
  const c = { firebase, titolare: { email: 'a@b.it', nome: 'Niccolò' }, assistente: { email: 'c@b.it', nome: 'È' } };
  assert.deepEqual(D.leggiCodice('https://x/#collega=' + D.creaCodice(c)), c); assert.equal(D.leggiCodice('zzz'), null);
  assert.throws(() => regole("a'||true@b.it", 'c@b.it'));
  assert.match(regole('a@b.it', 'c@b.it'), /email == 'a@b\.it'/);
});
