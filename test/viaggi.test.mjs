import test from 'node:test';
import assert from 'node:assert/strict';
process.env.TZ = 'Europe/Rome';
import * as V from '../js/viaggi.js';
import { bilancio, anniCon } from '../js/bilancio.js';
import { componiBriefing } from '../js/briefing.js';
import { controlla, domanda } from '../js/gemini.js';
import { Google } from '../js/google.js';
import { segnapostoRimasti, riempi } from '../js/posta.js';

test('importi scritti in modi diversi', () => {
  const c = { '45,90': 4590, '45.9': 4590, '1.234,50': 123450, '1,234.50': 123450, '1.200': 120000, '€ 12': 1200, '12 EUR': 1200, '1.234.567': 123456700, '0,05': 5 };
  for (const [k, v] of Object.entries(c)) assert.equal(V.leggiImporto(k), v, k);
  for (const k of ['', 'dodici', '0', '-5', '12,345', '1,2,3', '12.34.567', '12,3,4.5x', '99999999999']) assert.equal(V.leggiImporto(k), null, k);
  assert.equal(V.importo(123456789), '1.234.567,89 €'); assert.equal(V.importo(5, 'USD'), '0,05 USD');
  assert.equal(V.totali([{ importo: 1010, valuta: 'USD' }, { importo: 20, valuta: 'EUR' }, { importo: 30 }]), '0,50 € + 10,10 USD');
});
test('rimborsi: attesa, testo della mail, foglio', () => {
  const s = { titolo: 'Treno', data: '2026-11-02', importo: 8990, rimborso: 'chiesto', chiestoIl: '2026-11-20' };
  assert.ok(!V.fermo(s, '2026-12-20')); assert.ok(V.fermo(s, '2026-12-21')); assert.ok(!V.fermo({ ...s, rimborso: 'ricevuto' }, '2027-12-21'));
  const p = { titolo: 'Lezione', contatto: 'Sara Venier, s@x.org' }, r = riempi(V.testoRimborso(p, [s], false, 'P. B.'), p), q = riempi(V.testoRimborso(p, [s], true), p);
  assert.match(r, /^Gentile Sara Venier,/); assert.match(r, /- 2 nov 2026, Treno: 89,90 €\n\nTotale: 89,90 €/); assert.equal(segnapostoRimasti(r).length, 1); assert.match(q, /richiesto in data 20 nov 2026/); assert.equal(segnapostoRimasti(q).length, 0);
  const csv = V.csvSpese([{ ...s, titolo: '=HYPERLINK("x")', genere: 'trasporto' }], () => 'A; B'); assert.match(csv, /2026-11-02;"A; B";"'=HYPERLINK\(""x""\)";Trasporto;89,90;EUR;Chiesto;2026-11-20/);
});
test('un viaggio va dalla prima partenza all’ultimo arrivo', () => {
  const [v] = V.viaggiDi([{ id: 'p' }, { id: 'q' }], [{ praticaId: 'p', data: '2027-01-05', ora: '18:00' }, { praticaId: 'p', data: '2027-01-03', dataFine: '2027-01-06', mezzo: 'alloggio' }]);
  assert.deepEqual([v.da, v.a, v.tappe[0].mezzo], ['2027-01-03', '2027-01-06', 'alloggio']);
});
test('la tappa in agenda conserva le ore locali', () => {
  const c = Google.corpoTappa({ mezzo: 'volo', da: 'Roma', a: 'Seattle', data: '2027-02-01', ora: '10:00', oraFine: '12:30', fusoDa: 'Europe/Rome', fusoA: 'America/Los_Angeles' }, 'V');
  assert.deepEqual([c.start.dateTime, c.start.timeZone, c.end.dateTime, c.end.timeZone], ['2027-02-01T10:00:00', 'Europe/Rome', '2027-02-01T12:30:00', 'America/Los_Angeles']);
  assert.equal(Google.corpoTappa({ mezzo: 'treno', data: '2027-02-01', ora: '23:30' }, 'T').end.dateTime, '2027-02-02T00:30:00');
  assert.deepEqual(Google.corpoTappa({ mezzo: 'alloggio', data: '2027-02-01', dataFine: '2027-02-03' }, 'A').end.date, '2027-02-03'); assert.equal(Google.corpoTappa({ mezzo: 'alloggio', data: '2027-02-01' }, 'A').end.date, '2027-02-02');
});
test('bilancio: giorni unici, anni a cavallo, testi senza giornate', () => {
  const pratiche = [
    { id: 'a', tipo: 'conferenza', stato: 'concluso', inizio: '2026-12-30', fine: '2027-01-02', creatoIl: '2026-10-01T10:00:00Z', archiviata: true },
    { id: 'b', tipo: 'lezione', stato: 'accettato', inizio: '2027-01-02', creatoIl: '2027-01-01T10:00:00Z' }, { id: 'c', tipo: 'scritto', stato: 'confermato', inizio: '2027-03-01', creatoIl: '2027-01-01T10:00:00Z' },
    { id: 'd', tipo: 'lezione', stato: 'rifiutato', inizio: '2027-03-01', creatoIl: '2027-01-01T10:00:00Z' }, { id: 'e', tipo: 'lezione', stato: 'ricevuto', creatoIl: '2027-01-01T10:00:00Z' }];
  const decisioni = [0, 1, 4].map((n) => ({ creatoIl: '2027-01-01T10:00:00Z', decisaIl: `2027-01-0${1 + n}T10:00:00Z` })), tappe = [{ praticaId: 'a', data: '2026-12-29', dataFine: '2027-01-03' }, { praticaId: 'd', data: '2027-03-01' }];
  const b = bilancio({ pratiche, decisioni, tappe, anno: '2027' });
  assert.deepEqual([b.impegni, b.giornate, b.fuori, b.arrivate, b.accettate, b.rifiutate, b.sospese], [3, 2, 3, 4, 2, 1, 1]); assert.deepEqual(b.mesi[0], { impegni: 2, giornate: 2 }); assert.deepEqual(b.mesi[2], { impegni: 1, giornate: 0 });
  assert.equal(b.tipi.find((t) => t.tipo === 'scritto').giornate, 0); assert.deepEqual(b.risposta, { mediana: 1, su: 3 }); assert.equal(bilancio({ pratiche, decisioni, tappe, anno: '2026' }).giornate, 2);
  assert.deepEqual(anniCon(pratiche, '2028-01-01'), ['2028', '2027', '2026']);
});
test('briefing: partenze per entrambi, rimborsi a chi li segue', () => {
  const b = (ruolo) => componiBriefing({ oggi: '2027-01-05', ruolo, eventi: [], decisioni: [], attivita: [], pratiche: [{ id: 'p', titolo: 'Lezione', stato: 'concluso' }, { id: 'r', stato: 'rifiutato', titolo: 'No' }], tappe: [{ praticaId: 'p', mezzo: 'treno', da: 'Roma', a: 'Siena', data: '2027-01-06', ora: '08:05', codice: 'X1' }, { praticaId: 'r', mezzo: 'volo', data: '2027-01-05' }], spese: [{ praticaId: 'p', rimborso: 'chiesto', chiestoIl: '2026-11-01' }] }).righe.map((r) => r.testo);
  assert.deepEqual(b('titolare'), ['Domani in viaggio: Treno Roma–Siena, ore 08:05, codice X1.']); assert.equal(b('assistente').length, 2); assert.match(b('assistente')[1], /oltre 30 giorni: Lezione/);
});
test('prenotazione: si tengono solo le tappe con una data', () => {
  const r = controlla('viaggio', { tappe: [{ mezzo: 'razzo', da: 'Roma', a: 'Siena', data: '2027-01-06', ora: '8', codice: 'X' }, { mezzo: 'treno', da: 'Roma', a: 'Siena', data: 'domani' }, null] });
  assert.equal(r.tappe.length, 1); assert.deepEqual([r.tappe[0].mezzo, r.tappe[0].ora], ['altro', '']); assert.throws(() => controlla('viaggio', { tappe: [] }), /prenotazioni/);
  assert.match(domanda('viaggio', { nomi: { titolare: 'A', assistente: 'B' }, oggi: '2027-01-01', testo: 'PNR' }), /<<<TESTO\nPNR/);
});
