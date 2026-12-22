/* Squilla: Copyright (c) 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0. Vedi LICENSE.md. */
/* Tappe, spese e rimborsi. Gli importi sono in centesimi; le valute non si convertono e non si sommano fra loro. */
import { dataBreve, piuGiorni, giorniFra } from './dominio.js';

export const MEZZI = { treno: 'Treno', volo: 'Volo', auto: 'Auto', alloggio: 'Alloggio', altro: 'Altro' };
export const SPESE = { trasporto: 'Trasporto', alloggio: 'Alloggio', pasti: 'Pasti', altro: 'Altro' };
export const RIMBORSI = { chiedere: 'Da chiedere', chiesto: 'Chiesto', ricevuto: 'Ricevuto', no: 'Non rimborsabile' };
export const VALUTE = { EUR: 'Euro', USD: 'Dollari USA', GBP: 'Sterline', CHF: 'Franchi svizzeri' };
export const ATTESA_RIMBORSO = 30;

export const titoloTappa = (t) => (t.mezzo === 'alloggio' ? `Alloggio${t.a ? `: ${t.a}` : ''}` : `${MEZZI[t.mezzo] || 'Tappa'} ${[t.da, t.a].filter(Boolean).join('–')}`.trim());
export const ordineTappe = (a, b) => `${a.data} ${a.ora || '99'}`.localeCompare(`${b.data} ${b.ora || '99'}`);
export const finoA = (t) => (t.dataFine && t.dataFine > t.data ? t.dataFine : t.data);

/* «1.234,50», «45.90», «1.200» (milleduecento), «€ 12». */
export function leggiImporto(s) {
  let t = String(s || '').replace(/[€$£\s\u00a0]|EUR|USD|GBP|CHF/gi, '');
  if (!/^\d[\d.,]*$/.test(t)) return null;
  const v = t.lastIndexOf(','), p = t.lastIndexOf('.');
  const dec = v >= 0 && p >= 0 ? (v > p ? ',' : '.') : v >= 0 ? ',' : p >= 0 && t.length - p !== 4 ? '.' : '';
  const i = dec ? t.lastIndexOf(dec) : t.length, intero = t.slice(0, i), resto = t.slice(i + 1);
  if (!/^(\d+|\d{1,3}(\.\d{3})+|\d{1,3}(,\d{3})+)$/.test(intero) || !/^\d{0,2}$/.test(resto)) return null;
  t = `${intero.replace(/[.,]/g, '')}.${resto || '0'}`;
  const n = Math.round(Number(t) * 100);
  return n > 0 && n < 1e9 ? n : null;
}
export function importo(cent, valuta = 'EUR') {
  const [i, d] = (cent / 100).toFixed(2).split('.');
  return `${i.replace(/\B(?=(\d{3})+$)/g, '.')},${d} ${valuta === 'EUR' ? '€' : valuta}`;
}
export function totali(spese) {
  const t = {}; spese.forEach((s) => { const v = s.valuta || 'EUR'; t[v] = (t[v] || 0) + s.importo; });
  return Object.keys(t).sort((a, b) => (b === 'EUR') - (a === 'EUR') || a.localeCompare(b)).map((v) => importo(t[v], v)).join(' + ');
}
export const fermo = (s, oggi) => s.rimborso === 'chiesto' && !!s.chiestoIl && giorniFra(s.chiestoIl, oggi) > ATTESA_RIMBORSO;

/* Una pratica con almeno una tappa è un viaggio: dalla prima partenza all'ultimo arrivo. */
export function viaggiDi(pratiche, tappe) {
  return pratiche.map((p) => {
    const l = tappe.filter((t) => t.praticaId === p.id && t.data).sort(ordineTappe);
    return l.length ? { p, tappe: l, da: l[0].data, a: l.map(finoA).sort().pop() } : null;
  }).filter(Boolean).sort((x, y) => x.da.localeCompare(y.da));
}

const rigaSpesa = (s) => `- ${dataBreve(s.data)}, ${s.titolo}: ${importo(s.importo, s.valuta)}`;
export function testoRimborso(p, spese, sollecito, firma) {
  const l = [...spese].sort((a, b) => a.data.localeCompare(b.data)), elenco = `${l.map(rigaSpesa).join('\n')}\n\nTotale: ${totali(l)}`;
  const dal = l.map((s) => s.chiestoIl).filter(Boolean).sort()[0];
  const corpo = sollecito
    ? `le scrivo per il rimborso delle spese relative a “${p.titolo}”, richiesto in data ${dal ? dataBreve(dal) : '[da completare: data della richiesta]'}. Non ci risulta ancora ricevuto.\n\n${elenco}\n\nPuò dirmi a che punto è la pratica e quando è previsto il pagamento?`
    : `le invio il riepilogo delle spese sostenute per “${p.titolo}”, di cui chiediamo il rimborso.\n\n${elenco}\n\nPer il pagamento: [da completare: dati per il bonifico]. Se occorrono le ricevute o un modulo, ci indichi come inviarli.`;
  return `Gentile {nome},\n\n${corpo}\n\nUn cordiale saluto${firma ? `\n\n${firma}` : ''}`;
}

/* Foglio di calcolo italiano: punto e virgola, virgola decimale. Le celle che sembrano formule vengono disinnescate. */
const cella = (v) => { let t = String(v ?? ''); if (/^[=+\-@\t\r]/.test(t)) t = `'${t}`; return /[";\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
export function csvSpese(spese, titolo) {
  const testa = ['Data', 'Pratica', 'Voce', 'Tipo', 'Importo', 'Valuta', 'Rimborso', 'Chiesto il', 'Ricevuto il', 'Ricevuta'];
  const righe = [...spese].sort((a, b) => a.data.localeCompare(b.data)).map((s) => [s.data, titolo(s.praticaId), s.titolo, SPESE[s.genere], (s.importo / 100).toFixed(2).replace('.', ','), s.valuta || 'EUR', RIMBORSI[s.rimborso], s.chiestoIl, s.ricevutoIl, s.ricevutaUrl]);
  return '\ufeff' + [testa, ...righe].map((r) => r.map(cella).join(';')).join('\r\n');
}

/* Righe per il briefing: partenze di oggi e domani per entrambi, rimborsi per chi li segue. */
export function righeViaggio({ oggi, ruolo, pratiche, tappe, spese }) {
  const righe = [], P = new Map(pratiche.filter((p) => !p.archiviata && !p.cancellata && p.stato !== 'rifiutato').map((p) => [p.id, p]));
  const T = tappe.filter((t) => !t.archiviata && P.has(t.praticaId)).sort(ordineTappe), S = spese.filter((s) => !s.archiviata && P.has(s.praticaId));
  [['Oggi', oggi], ['Domani', piuGiorni(oggi, 1)]].forEach(([nome, g]) => T.filter((t) => t.data === g).forEach((t) => {
    righe.push({ testo: `${nome} in viaggio: ${titoloTappa(t)}${t.ora ? `, ore ${t.ora}` : ''}${t.codice ? `, codice ${t.codice}` : ''}.`, vai: `#/pratica/${t.praticaId}`, attenzione: nome === 'Oggi' });
  }));
  if (ruolo === 'assistente') {
    const nomi = (l) => { const n = [...new Set(l.map((s) => P.get(s.praticaId).titolo))]; return n.length > 3 ? `${n.slice(0, 3).join('; ')} e altri ${n.length - 3}` : n.join('; '); };
    const lenti = S.filter((s) => fermo(s, oggi)), daFare = S.filter((s) => s.rimborso === 'chiedere' && P.get(s.praticaId).stato === 'concluso');
    if (lenti.length) righe.push({ testo: `Rimborsi senza risposta da oltre ${ATTESA_RIMBORSO} giorni: ${nomi(lenti)}.`, vai: '#/viaggi', attenzione: true });
    if (daFare.length) righe.push({ testo: `Rimborsi da chiedere: ${nomi(daFare)}.`, vai: '#/viaggi', attenzione: false });
  }
  return righe;
}
