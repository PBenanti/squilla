/* Squilla: Copyright (c) 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0. Vedi LICENSE.md. */
/* Il briefing del mattino. Solo regole: nessun modello linguistico, ogni riga viene da un dato dell'archivio o dell'agenda. */
import { giorniFra, piuGiorni, ordineAttivita } from './dominio.js';
import { righeViaggio } from './viaggi.js';

const inMinuti = (o) => { const [h, m] = o.split(':').map(Number); return h * 60 + m; };
const conta = (n, uno, molti) => (n === 1 ? uno : `${n} ${molti}`);
const maiuscola = (s) => s[0].toUpperCase() + s.slice(1);
const elenca = (l) => (l.length > 3 ? `${l.slice(0, 3).join('; ')} e altre ${l.length - 3}` : l.join('; '));

export function componiBriefing({ oggi, ruolo, eventi, pratiche, decisioni, attivita, tappe = [], spese = [] }) {
  const righe = [], di = (testo, vai = '', attenzione = false) => righe.push({ testo, vai, attenzione });
  const vive = (l) => l.filter((x) => !x.archiviata && !x.cancellata);
  const P = vive(pratiche), A = vive(attivita), d = vive(decisioni).filter((x) => x.stato === 'attesa');
  const aperte = (p) => A.filter((a) => a.praticaId === p.id && a.stato !== 'fatta').length;
  const ore = eventi.filter((e) => e.ora && e.data === oggi).sort((a, b) => a.ora.localeCompare(b.ora));

  const sintesi = [];
  sintesi.push(eventi.length ? `${conta(eventi.length, 'un impegno', 'impegni')}${ore.length ? `, il primo alle ${ore[0].ora}` : ''}` : 'nessun impegno in agenda');
  const sue = d.filter((x) => !x.autonoma); /* le mail che l'assistente invia da sola non aspettano una risposta */
  if (ruolo === 'titolare' && sue.length) sintesi.push(conta(sue.length, 'una decisione in attesa', 'decisioni in attesa'));

  for (let i = 0; i < ore.length; i += 1) {
    for (let j = i + 1; j < ore.length; j += 1) {
      if (ore[i].fine === oggi && ore[j].ora < ore[i].oraFine) di(`Si sovrappongono: ${ore[i].titolo} (fino alle ${ore[i].oraFine}) e ${ore[j].titolo} (dalle ${ore[j].ora}).`, '', true);
    }
    const n = ore[i + 1];
    if (n && ore[i].fine === oggi && n.ora >= ore[i].oraFine && ore[i].luogo && n.luogo && ore[i].luogo !== n.luogo) {
      const m = inMinuti(n.ora) - inMinuti(ore[i].oraFine);
      if (m < 45) di(`${m ? `Solo ${m} minuti` : 'Nessun intervallo'} fra ${ore[i].titolo} e ${n.titolo}, in luoghi diversi.`, '', true);
    }
  }
  const opzioni = eventi.filter((e) => e.opzione);
  if (opzioni.length) di(`Ancora da confermare oggi: ${elenca(opzioni.map((e) => e.titolo.replace(/^Opzione: /, '')))}.`, '', true);

  if (ruolo === 'titolare') {
    const urgenti = d.filter((x) => !x.autonoma && x.entro && x.entro <= oggi);
    if (urgenti.length) di(`Da decidere entro oggi: ${elenca(urgenti.map((x) => x.domanda.replace(/[?.]+$/, '')))}.`, '#/decisioni', true);
  }
  const mie = A.filter((a) => a.responsabile === ruolo).sort(ordineAttivita);
  const ritardo = mie.filter((a) => a.stato === 'aperta' && a.scadenza && a.scadenza < oggi), perOggi = mie.filter((a) => a.stato === 'aperta' && a.scadenza === oggi);
  if (ritardo.length) di(`In ritardo: ${elenca(ritardo.map((a) => a.titolo))}.`, '#/attivita', true);
  if (perOggi.length) di(`Da fare oggi: ${elenca(perOggi.map((a) => (a.ora ? `${a.titolo} (${a.ora})` : a.titolo)))}.`, '#/attivita');
  const silenzi = mie.filter((a) => a.stato === 'attesa' && a.scadenza && a.scadenza <= oggi);
  if (silenzi.length) di(`Risposte che non sono arrivate: ${elenca(silenzi.map((a) => (a.attesaDi ? `${a.attesaDi} (${a.titolo.replace(/^Risposta attesa: /, '')})` : a.titolo)))}.`, '#/attivita', true);

  const viaggio = righeViaggio({ oggi, ruolo, pratiche, tappe, spese });
  righe.push(...viaggio.filter((r) => r.vai !== '#/viaggi'));
  P.filter((p) => p.inizio === piuGiorni(oggi, 1) && ['accettato', 'confermato'].includes(p.stato)).forEach((p) => {
    const n = aperte(p);
    di(`Domani: ${p.titolo}${p.ora ? ` alle ${p.ora}` : ''}${p.luogo ? `, ${p.luogo}` : ''}.${n ? ` ${n === 1 ? 'Resta una cosa' : `Restano ${n} cose`} da fare.` : ''}`, `#/dossier/${p.id}`, n > 0);
  });
  if (ruolo === 'assistente') {
    const vecchia = (p, g) => p.creatoIl && giorniFra(p.creatoIl.slice(0, 10), oggi) >= g;
    const ferme = P.filter((p) => p.stato === 'ricevuto' && vecchia(p, 3)), senza = P.filter((p) => p.stato === 'valutazione' && vecchia(p, 7) && !d.some((x) => x.praticaId === p.id));
    if (ferme.length) di(`Richieste non ancora istruite: ${elenca(ferme.map((p) => p.titolo))}.`, '#/pratiche');
    if (senza.length) di(`In valutazione, ma senza una domanda in coda: ${elenca(senza.map((p) => p.titolo))}.`, '#/pratiche');
  }
  righe.push(...viaggio.filter((r) => r.vai === '#/viaggi'));
  return { sintesi: maiuscola(sintesi.join(', ')) + '.', righe };
}
