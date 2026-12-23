/* Squilla: Copyright (c) 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0. Vedi LICENSE.md. */
/* Dati inventati per la modalità di prova. Nomi, enti e somme non corrispondono a persone o fatti reali. */
import { iso, piuGiorni } from './dominio.js';

export const LISTE = {
  conferenza: 'Titolo e abstract\nBiografia e foto\nViaggio e alloggio\nLiberatoria e dati per il compenso\nPresentazione',
  intervista: 'Domande in anticipo\nRilettura del testo prima della pubblicazione',
  scritto: 'Consegna del testo\nCorrezione delle bozze\nContratto o liberatoria',
};
export function manualeIniziale() {
  const m = {};
  Object.entries(LISTE).forEach(([tipo, testo]) => { m['lista-' + tipo] = { categoria: 'liste', tipo, titolo: 'Dopo il sì: ' + tipo, testo }; });
  return m;
}

export function esempi() {
  const oggi = iso(new Date()), g = (n) => piuGiorni(oggi, n);
  const ora = (ore) => new Date(Date.now() - ore * 36e5).toISOString();
  const base = (chi, ore) => ({ creatoDa: chi, creatoIl: ora(ore), aggiornatoDa: chi, aggiornatoIl: ora(ore) });
  const A = 'assistente', T = 'titolare';
  const man = manualeIniziale();
  Object.values(man).forEach((x) => Object.assign(x, base(A, 200)));
  return {
    pratiche: {
      p1: { titolo: 'Festival delle Idee di Valchiara', tipo: 'conferenza', stato: 'valutazione', committente: 'Fondazione Valchiara (esempio)', contatto: 'Marta Lodi, programma@example.org', luogo: 'Valchiara, Teatro civico', inizio: g(23), ora: '18:00', oraFine: '19:30', compenso: '€ 1.200 lordi più viaggio', note: 'Chiedono una lezione aperta di quaranta minuti, poi domande dal pubblico.', ...base(A, 20) },
      p2: { titolo: 'Intervista per “Il Quaderno”', tipo: 'intervista', stato: 'ricevuto', committente: 'Il Quaderno, mensile (esempio)', contatto: 'redazione@example.org', luogo: 'Videochiamata', inizio: g(5), ora: '11:00', compenso: '', note: '', postaThread: 'esempio', postaMsgId: '<esempio@example.org>', postaA: 'redazione@example.org', postaOggetto: 'Intervista per “Il Quaderno”', ...base(A, 3) },
      p3: { titolo: 'Seminario sui sistemi di decisione', tipo: 'lezione', stato: 'accettato', committente: 'Collegio San Severo (esempio)', contatto: 'Segreteria, 06 0000 000', luogo: 'Aula magna', inizio: g(1), ora: '15:00', oraFine: '17:00', compenso: 'A titolo gratuito', note: 'Trenta dottorandi. Hanno letto il materiale inviato la settimana scorsa.', ...base(A, 160) },
      p4: { titolo: 'Capitolo per il volume collettivo', tipo: 'scritto', stato: 'confermato', committente: 'Edizioni Ponte (esempio)', contatto: 'bozze@example.org', luogo: '', inizio: g(34), compenso: '', note: 'Dodici cartelle, note a piè di pagina.', ...base(T, 300) },
      p5: { titolo: 'Tavola rotonda a Lione', tipo: 'viaggio', stato: 'concluso', committente: 'Cercle des Alpes (esempio)', contatto: '', luogo: 'Lione', inizio: g(-9), fine: g(-8), compenso: 'Rimborso spese', note: '', ...base(A, 500) },
      p6: { titolo: 'Convegno sulla cura', tipo: 'conferenza', stato: 'accettato', committente: 'Istituto Parco Nord (esempio)', contatto: 'Luca Ferri, convegno@example.org', luogo: 'Torino', inizio: g(12), ora: '10:00', oraFine: '12:00', compenso: 'Rimborso spese', note: '', ...base(A, 260) },
      p7: { titolo: 'Lezione a Trieste', tipo: 'lezione', stato: 'concluso', committente: 'Scuola del Molo (esempio)', contatto: 'Sara Venier, scuola@example.org', luogo: 'Trieste', inizio: g(-60), compenso: 'Rimborso spese', note: '', ...base(A, 1900) },
    },
    tappe: {
      t1: { praticaId: 'p6', mezzo: 'treno', da: 'Roma Termini', a: 'Torino Porta Nuova', data: g(11), ora: '14:10', oraFine: '18:32', codice: 'ESEMPIO1', nota: 'Carrozza 4, posto 12', ...base(A, 40) },
      t2: { praticaId: 'p6', mezzo: 'alloggio', a: 'Albergo del Parco (esempio), Torino', data: g(11), dataFine: g(12), codice: 'ESEMPIO2', ...base(A, 40) },
      t3: { praticaId: 'p6', mezzo: 'treno', da: 'Torino Porta Nuova', a: 'Roma Termini', data: g(12), ora: '17:00', oraFine: '21:20', codice: 'ESEMPIO1', ...base(A, 40) },
      t4: { praticaId: 'p5', mezzo: 'volo', da: 'Roma Fiumicino', a: 'Lione', data: g(-9), ora: '09:40', oraFine: '11:15', ...base(A, 480) },
      t5: { praticaId: 'p5', mezzo: 'volo', da: 'Lione', a: 'Roma Fiumicino', data: g(-8), ora: '18:05', oraFine: '19:40', ...base(A, 480) },
    },
    spese: {
      s1: { praticaId: 'p5', titolo: 'Volo di andata e ritorno', genere: 'trasporto', data: g(-30), importo: 21450, valuta: 'EUR', rimborso: 'chiedere', ...base(A, 470) },
      s2: { praticaId: 'p5', titolo: 'Taxi dall’aeroporto', genere: 'trasporto', data: g(-9), importo: 4800, valuta: 'EUR', rimborso: 'chiedere', ...base(T, 200) },
      s3: { praticaId: 'p7', titolo: 'Treno per Trieste', genere: 'trasporto', data: g(-62), importo: 8990, valuta: 'EUR', rimborso: 'chiesto', chiestoIl: g(-41), ...base(A, 1000) },
    },
    decisioni: {
      d1: { domanda: 'Accettiamo il Festival di Valchiara?', proposta: 'Direi di sì: la sera prima è libera, il treno delle 14:05 arriva in tempo e il giorno dopo non ci sono lezioni.', praticaId: 'p1', entro: g(2), stato: 'attesa', accetta: true, risposta: '', ...base(A, 5) },
      d2: { domanda: 'Va bene spostare il ricevimento studenti a giovedì?', proposta: 'Martedì si sovrappone al consiglio di dipartimento. Giovedì alle 10 l’aula è disponibile.', entro: g(0), stato: 'attesa', risposta: '', ...base(A, 2) },
      d4: { domanda: 'Risposta a Il Quaderno', praticaId: 'p2', stato: 'attesa', risposta: '', bozza: { a: 'redazione@example.org', cc: '', oggetto: 'Re: Intervista per “Il Quaderno”', testo: 'Gentile redazione,\n\ngrazie per l’invito. Prima di fissare l’ora vi chiedo di inviarci le domande e di indicarci la lunghezza prevista.\n\nUn cordiale saluto' }, attesaEntro: g(3), ...base(A, 1) },
      d3: { domanda: 'Quale foto mandiamo per la locandina del seminario?', proposta: 'Quella in bianco e nero, già usata l’anno scorso.', praticaId: 'p3', stato: 'si', risposta: 'Sì, ma nella versione senza ritaglio.', decisaIl: ora(26), ...base(T, 26) },
    },
    attivita: {
      a1: { titolo: 'Stampare i materiali per il seminario', responsabile: A, scadenza: g(0), ora: '17:00', stato: 'aperta', praticaId: 'p3', ...base(T, 30) },
      a2: { titolo: 'Rileggere le slide del seminario', responsabile: T, scadenza: g(0), stato: 'aperta', praticaId: 'p3', ...base(A, 28) },
      a3: { titolo: 'Sollecitare il rimborso di Lione', responsabile: A, scadenza: g(-2), stato: 'aperta', praticaId: 'p5', ...base(A, 100) },
      a4: { titolo: 'Risposta della redazione sulle domande', responsabile: A, stato: 'attesa', attesaDi: 'Il Quaderno', praticaId: 'p2', ...base(A, 2) },
      a5: { titolo: 'Consegnare il capitolo', responsabile: T, scadenza: g(20), stato: 'aperta', praticaId: 'p4', ...base(T, 290) },
      a6: { titolo: 'Punto della settimana', responsabile: T, scadenza: g(4), ora: '09:30', stato: 'aperta', ricorrenza: 'settimana', ...base(T, 180) },
    },
    file: { f1: { praticaId: 'p3', nome: 'Programma del seminario.pdf', url: 'https://example.org/programma', ...base(A, 90) } },
    manuale: {
      ...man,
      m1: { categoria: 'regole', titolo: 'Quando non fissare impegni', testo: 'Mai prima delle 9. La domenica resta libera. Dopo un viaggio lungo, mezza giornata senza appuntamenti.', ...base(T, 400) },
      m2: { categoria: 'viaggi', titolo: 'Treni', testo: 'Posto corridoio, carrozza silenziosa. Arrivo almeno un’ora prima dell’inizio.', ...base(T, 400) },
      m4: { categoria: 'firma', titolo: 'Firma', testo: 'Il professore', ...base(T, 400) },
      m3: { categoria: 'risposte', titolo: 'Invito declinato', testo: 'Gentile {nome},\n\nla ringrazio per l’invito. In quel periodo gli impegni già presi non permettono di accettare. Spero ci sia un’altra occasione.\n\nUn cordiale saluto', ...base(A, 380) },
    },
    commenti: { c1: { praticaId: 'p1', testo: 'Ho sentito Marta Lodi: possono registrare, ma chiedono la liberatoria in anticipo.', ...base(A, 4) } },
    riservate: {},
    briefing: {
      b1: { per: T, data: oggi, sintesi: '2 impegni, il primo alle 10:00, 3 decisioni in attesa.', righe: [
        { testo: 'Solo 20 minuti fra Consiglio e Ricevimento, in luoghi diversi.', vai: '', attenzione: true },
        { testo: 'Da decidere entro oggi: Va bene spostare il ricevimento studenti a giovedì.', vai: '#/decisioni', attenzione: true },
        { testo: 'Domani: Seminario sui sistemi di decisione alle 15:00, Aula magna. Restano 2 cose da fare.', vai: '#/dossier/p3', attenzione: true }], ...base('servizio', 3) },
      b2: { per: A, data: oggi, sintesi: '2 impegni, il primo alle 10:00.', righe: [
        { testo: 'In ritardo: Sollecitare il rimborso di Lione.', vai: '#/attivita', attenzione: true },
        { testo: 'Domani: Seminario sui sistemi di decisione alle 15:00, Aula magna. Restano 2 cose da fare.', vai: '#/dossier/p3', attenzione: true }], ...base('servizio', 3) },
    },
    verbali: {
      v1: { titolo: 'Riunione di redazione', data: g(-1), url: 'https://example.org/verbale', praticaId: 'p4', stato: 'nuovo', condiviso: false, testo: 'Riepilogo\n\nLa redazione conferma l’uscita del volume in primavera. L’editore chiede il capitolo entro la fine del mese e propone una presentazione a marzo.\n\nPassaggi successivi\n\n- Mandare la bozza del capitolo\n- Verificare le date di marzo con la libreria', passi: [{ testo: 'Mandare la bozza del capitolo', responsabile: T, scadenza: g(9) }, { testo: 'Verificare le date di marzo con la libreria', responsabile: A, scadenza: '' }], ...base('servizio', 20) },
    },
    richieste: {},
    messaggi: {
      f1: { testo: 'Buongiorno. La fondazione di Valchiara chiede se può arrivare la sera prima.', tipo: 'testo', letto: true, avviso: '', ...base(A, 26) },
      f2: { testo: 'Sì, volentieri. Cerchi un albergo vicino al teatro.', tipo: 'testo', letto: true, avviso: '', ...base(T, 25.8) },
      f3: { testo: '', tipo: 'chiamata', modo: 'voce', stato: 'risposta', letto: true, avviso: '', ...base(A, 25) },
      f4: { testo: 'Mandare la scheda biografica al Quaderno entro venerdì', tipo: 'testo', letto: true, avviso: '', fatto: { testo: 'Attività', vai: '#/attivita' }, ...base(T, 4) },
      f5: { testo: 'Fatto. Aggiungo il programma: https://example.org/programma', tipo: 'testo', letto: false, avviso: '', ...base(A, 1) },
      f6: { testo: 'Il relatore prima di lei ha rinunciato. Può parlare venti minuti in più?', tipo: 'testo', letto: false, avviso: '', ...base(A, 0.9) },
    },
    servizio: { allegati: { cartellaId: 'esempio', voci: [{ id: 'esempio-foto-1', nome: 'Ritratto a colori.jpg', mime: 'image/jpeg', peso: 2400000, cartella: 'Foto' }, { id: 'esempio-foto-2', nome: 'Ritratto in bianco e nero.jpg', mime: 'image/jpeg', peso: 1900000, cartella: 'Foto' }, { id: 'esempio-bio-1', nome: 'Biografia breve', mime: 'application/vnd.google-apps.document', peso: 0, cartella: '' }, { id: 'esempio-bio-2', nome: 'Biography, short', mime: 'application/vnd.google-apps.document', peso: 0, cartella: '' }] }, stato: { battito: new Date().toISOString(), versione: 'prova', errore: '', gemini: true, motore: 'Claude' }, impostazioni: { briefingOra: '07:00' } },
    registro: {
      r1: { chi: A, quando: ora(5), azione: 'ha chiesto una decisione', oggetto: 'Accettiamo il Festival di Valchiara?', rif: 'p1' },
      r2: { chi: T, quando: ora(26), azione: 'ha risposto sì', oggetto: 'Quale foto mandiamo per la locandina del seminario?', rif: 'p3' },
    },
  };
}

/* Nella prova nessun modello viene chiamato: queste risposte sono scritte a mano. */
export function geminiFinto(r) {
  const oggi = iso(new Date());
  if (r.tipo === 'invito') return { titolo: 'Dialoghi sul futuro (esempio)', tipo: 'conferenza', committente: 'Associazione Lucerna (esempio)', contatto: 'Elena Sarti, dialoghi@example.org', luogo: 'Biblioteca civica', inizio: piuGiorni(oggi, 40), fine: '', ora: '17:30', oraFine: '19:00', compenso: 'Rimborso delle spese', note: 'Chiedono un intervento di trenta minuti e una risposta entro dieci giorni.' };
  if (r.tipo === 'traduci') return r.testo ? { lingua: 'italiano', testo: `[Nella prova la traduzione è finta: qui comparirebbe il testo in ${r.lingua}]\n\n${r.testo}` } : { lingua: 'inglese', da: 'Redazione (esempio)', quando: new Date().toISOString(), testo: 'Gentile professore,\n\nvorremmo intervistarla per il numero di primavera. Le andrebbe bene una videochiamata alle 11?\n\nCordiali saluti\nLa redazione' };
  if (r.tipo === 'viaggio') return { tappe: [{ mezzo: 'treno', da: 'Roma Termini', a: 'Bologna Centrale', data: piuGiorni(oggi, 20), ora: '08:05', dataFine: '', oraFine: '10:12', codice: 'PROVA7', nota: 'Carrozza 3, posto 7' }, { mezzo: 'treno', da: 'Bologna Centrale', a: 'Roma Termini', data: piuGiorni(oggi, 20), ora: '19:48', dataFine: '', oraFine: '21:59', codice: 'PROVA7', nota: '' }] };
  if (r.tipo === 'verbale') return { passi: [{ testo: 'Mandare la bozza del capitolo', responsabile: 'titolare', scadenza: piuGiorni(oggi, 9) }, { testo: 'Verificare le date di marzo con la libreria', responsabile: 'assistente', scadenza: '' }, { testo: 'Chiedere all’editore i tempi di stampa', responsabile: 'assistente', scadenza: '' }] };
  return { testo: 'Gentile dottoressa,\n\ngrazie per l’invito. Accetto volentieri e le chiedo di confermarmi [da completare: orario di inizio].\n\nUn cordiale saluto\n\nIl professore' };
}
