/* Squilla: Copyright (c) 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0. Vedi LICENSE.md. */
import * as D from './dominio.js';
import { ArchivioProva, ArchivioCondiviso, RACCOLTE, SERVIZIO, NUOVE, nuovoId } from './archivio.js';
import { Google, AMBITI, AMBITI_POSTA, ETICHETTA, DaRicollegare } from './google.js';
import * as M from './posta.js';
import { preparaCampanaro, manifesto, VIVO, SCRIPT, indirizzoScript } from './campanaro.js';
import { regole } from './regole.js';
import * as V from './viaggi.js';
import { bilancio, anniCon, SENZA_GIORNATE } from './bilancio.js';
import { VERSIONE, piuNuova, pubblicata } from './versione.js';
import { manualeIniziale, geminiFinto } from './esempi.js';
import { MODELLI } from './modelli.js';
import { LINGUE } from './gemini.js';
import { Casella, CasellaProva, VISTE, AMBITI_CASELLA, preparaRisposta } from './gmail.js';
import { stanzaMeet, statoChiamata, daLeggere, inArrivo, perGiorno, inOrdine, titoloDa, LUNGO } from './filo.js';
import { SIMBOLI } from './simboli.js';

const $ = (s, r = document) => r.querySelector(s);
const RADICE = $('#app'), FIN = $('#finestra');
/* La finestrella del filo diretto è la stessa app, aperta con “?filo”: mostra solo la conversazione. */
const SOLO = new URLSearchParams(location.search).has('filo');

/* ---------- piccoli strumenti ---------- */
class Html { constructor(s) { this.s = s; } toString() { return this.s; } }
const sicuro = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pezzo = (v) => (v === null || v === undefined || v === false || v === true ? '' : v instanceof Html ? v.s : Array.isArray(v) ? v.map(pezzo).join('') : sicuro(v));
const h = (t, ...v) => new Html(t.reduce((a, s, i) => a + s + (i < v.length ? pezzo(v[i]) : ''), ''));
const icona = (n, c = '') => new Html(`<svg class="ico ${c}" viewBox="0 0 24 24" aria-hidden="true">${SIMBOLI[n]}</svg>`);
const righe = (s) => new Html(sicuro(s || '').replace(/\n/g, '<br>'));
const url = (u) => { try { const x = new URL(u); return ['https:', 'http:', 'mailto:'].includes(x.protocol) ? x.href : ''; } catch { return ''; } };
const mem = {
  leggi(k) { try { return JSON.parse(localStorage.getItem('squilla.' + k)); } catch { return null; } },
  scrivi(k, v) { try { v === null ? localStorage.removeItem('squilla.' + k) : localStorage.setItem('squilla.' + k, JSON.stringify(v)); } catch { /* solo memoria */ } },
};
const oggi = () => D.iso(new Date());
const plurale = (n, uno, molti) => `${n} ${n === 1 ? uno : molti}`;

const S = { scheda: '', rubrica: new Set(), firmaMail: '', posta: null,
  modo: null, ruolo: null, dati: {}, pronte: new Set(), pagina: 'oggi', id: '',
  filtroPratiche: 'aperte', cerca: '', filtroAttivita: 'tutte', agenda: mem.leggi('agenda') || null, fermi: [], scartate: new Set(), inPartenza: new Map(), erroreAgenda: '', errorePosta: '', regoleVecchie: false, filoChiuso: false, zitta: '',
};
let config = null, archivio = null, google = new Google(), ultimoGiorno = oggi();

const nome = (r) => (r === 'servizio' ? 'Squilla' : (S.modo === 'condiviso' && config?.[r]?.nome) || (r === 'titolare' ? 'Professore' : 'Assistente'));
const vivi = (r) => (S.dati[r] || []).filter((x) => !x.archiviata);
const trova = (r, id) => (S.dati[r] || []).find((x) => x.id === id);
const altro = () => D.ALTRO[S.ruolo];
/* Ognuno aggiunge gli eventi alla propria agenda; un evento già segnato resta in quella dove è nato. */
const calendarioDi = (x) => config?.[x?.eventoId ? x.eventoDi || 'titolare' : S.ruolo]?.email;

/* ---------- scrittura ---------- */
function scrivi(ops, voce) {
  return Promise.resolve(archivio.scrivi(ops, voce)).catch((e) => {
    console.error(e);
    avviso(e.code === 'permission-denied' ? 'L’archivio ha rifiutato la modifica: questo passaggio spetta all’altro account.' : 'La modifica non è stata salvata. Controlli la connessione e riprovi.', { errore: true });
  });
}
const voce = (azione, oggetto, rif) => ({ azione, oggetto, rif: rif || '' });

/* ---------- avvisi ---------- */
function avviso(testo, { annulla, errore, vai } = {}) {
  const n = document.createElement('div');
  n.className = 'avviso' + (errore ? ' errore' : '');
  n.innerHTML = h`<span>${testo}</span>${annulla ? h`<button type="button" data-si>Annulla</button>` : ''}${vai ? h`<button type="button" data-si>Apri</button>` : ''}<button type="button" class="nudo" data-no aria-label="Chiudi">${icona('x')}</button>`;
  $('#avvisi').append(n); while ($('#avvisi').children.length > 3) $('#avvisi').firstChild.remove();
  const via = () => n.remove(), t = setTimeout(via, errore ? 9000 : 6500);
  n.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if ('si' in b.dataset) { annulla?.(); if (vai) location.hash = vai; }
    clearTimeout(t); via();
  });
}
let audio;
function suona() {
  if (mem.leggi('suono') === false) return;
  try {
    audio ||= new AudioContext();
    if (audio.state === 'suspended') return;
    const t = audio.currentTime;
    [[880, 0.16, 1.5], [1760 * 1.19, 0.05, 0.8], [2640, 0.03, 0.5]].forEach(([f, v, d]) => {
      const o = audio.createOscillator(), g = audio.createGain();
      o.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g).connect(audio.destination); o.start(t); o.stop(t + d);
    });
  } catch { /* audio non disponibile */ }
}
addEventListener('pointerdown', () => { try { audio ||= new AudioContext(); audio.resume(); } catch { /* idem */ } }, { once: true });

async function squillo(testo, vai) {
  if (SOLO) return;
  avviso(testo, { vai }); suona();
  if (document.hidden && !mem.leggi('push') && 'Notification' in self && Notification.permission === 'granted') {
    const r = await navigator.serviceWorker?.getRegistration();
    r?.showNotification('Squilla', { body: testo, icon: 'icons/icona-notifica-192.png', badge: 'icons/distintivo-96.png', tag: vai, data: './' + vai });
  }
}
function novita(raccolta, prima, dopo) {
  if (raccolta === 'messaggi') return novitaFilo(prima, dopo);
  const p = new Map(prima.map((x) => [x.id, x])), io = S.ruolo, chi = nome(altro()), n = [];
  for (const x of dopo) {
    const v = p.get(x.id);
    if (raccolta === 'richieste' && S.traduzione?.id === x.id && v?.stato === 'attesa' && x.stato !== 'attesa') { traduzionePronta(x); continue; }
    if (x.aggiornatoDa === io || x.archiviata) continue;
    if (raccolta === 'decisioni') {
      if (io === 'titolare' && x.stato === 'attesa' && !x.autonoma && (v?.stato !== 'attesa' || v.autonoma)) n.push([x.bozza ? `Da approvare: ${x.domanda}` : `Da decidere: ${x.domanda}`, '#/decisioni']);
      if (io === 'assistente' && v && v.stato === 'attesa' && x.stato !== 'attesa') n.push([`${x.inviataIl ? 'Inviata' : ESITI[x.stato]}: ${x.domanda}`, '#/decisioni']);
    }
    if (raccolta === 'attivita' && x.responsabile === io && x.stato !== 'fatta' && v?.responsabile !== io) n.push([`${chi} le ha affidato: ${x.titolo}`, '#/attivita']);
    if (raccolta === 'pratiche' && x.postaThread && (io === 'assistente' || x.aggiornatoDa === 'servizio')) {
      if (!v) n.push([`Nuova richiesta dalla posta: ${x.titolo}`, `#/pratica/${x.id}`]);
      else if (x.postaNuova && x.postaNuova !== v.postaNuova) n.push([`Nuova mail: ${x.titolo}`, `#/pratica/${x.id}`]);
    }
    if (raccolta === 'verbali' && !v && x.stato === 'nuovo') n.push([io === 'titolare' ? `Verbale pronto: ${x.titolo}` : `${chi} ha condiviso un verbale: ${x.titolo}`, `#/verbale/${x.id}`]);
    if (raccolta === 'richieste' && v?.stato === 'attesa' && x.stato !== 'attesa' && DI_SERVIZIO[x.tipo]) { if (x.stato !== 'inviando') servizioFinito(x); continue; }
    if (raccolta === 'richieste' && v?.stato === 'attesa' && x.stato !== 'attesa') n.push([x.stato === 'fatta' ? `${motore()} ha finito: il risultato è da controllare` : `${motore()} non è riuscito: ${x.errore}`, x.tipo === 'verbale' ? `#/verbale/${x.verbaleId}` : '#/oggi']);
    if (raccolta === 'richieste' && v?.stato === 'inviando' && x.stato === 'errore') servizioFinito(x);
    if (raccolta === 'commenti' && !v) n.push([`${chi} ha scritto: ${x.testo.slice(0, 80)}`, `#/pratica/${x.praticaId}`]);
  }
  if (n.length > 2) squillo(plurale(n.length, 'novità', 'novità') + ` da ${chi}`, '#/oggi'); else n.forEach((a) => squillo(...a));
}
const ESITI = { attesa: 'In attesa', si: 'Sì', no: 'No', parliamone: 'Parliamone' };
const daVedere = () => (S.ruolo === 'titolare' ? vivi('decisioni').filter((d) => d.stato === 'attesa' && !d.autonoma) : vivi('decisioni').filter((d) => d.stato !== 'attesa' && !d.vista && d.creatoDa !== undefined));
const mieUrgenti = () => vivi('attivita').filter((a) => a.responsabile === S.ruolo && a.stato === 'aperta' && a.scadenza && a.scadenza <= oggi());
function segnaContatore() {
  if (SOLO) { const m = nonLetti(); document.title = m ? `(${m}) Filo diretto` : 'Filo diretto'; return; }
  const n = S.ruolo ? daVedere().length : 0;
  document.title = n ? `(${n}) Squilla` : 'Squilla';
  const f = $('#favicon'); if (f && !f.dataset.fisso) f.href = n ? 'icons/favicon-notifica-32.png' : 'icons/favicon-32.png';
  try { n ? navigator.setAppBadge?.(n) : navigator.clearAppBadge?.(); } catch { /* non supportato */ }
}

/* ---------- aggiornamenti: si confronta la versione in uso con quella pubblicata ---------- */
const aggiorna = { nuova: '', esito: '', quando: null };
async function controllaVersione(aMano) {
  if (self.SQUILLA_PROVA || !location.protocol.startsWith('http')) return;
  try {
    const v = await pubblicata();
    aggiorna.nuova = piuNuova(v, VERSIONE) ? v : ''; aggiorna.esito = 'ok'; aggiorna.quando = new Date().toISOString();
  } catch { aggiorna.esito = 'ignoto'; }
  striscione(aMano); disegna();
  if (aMano && !aggiorna.nuova) avviso(aggiorna.esito === 'ok' ? `Squilla è aggiornata: versione ${VERSIONE}.` : 'Non riesco a controllare: serve la connessione.', { errore: aggiorna.esito !== 'ok' });
}
let rimandata = '';
function striscione(aMano) {
  const c = $('#aggiorna'), v = aggiorna.nuova;
  if (aMano) rimandata = '';
  if (!v || rimandata === v) { c.hidden = true; return; }
  if (!c.hidden && c.dataset.v === v) return;
  c.dataset.v = v; c.hidden = false;
  c.innerHTML = h`<span>È disponibile Squilla ${v}. Ricarichi per usarla.</span><button type="button" data-ricarica>Ricarica</button><button type="button" class="nudo" data-dopo aria-label="Più tardi">${icona('x')}</button>`;
}
async function ricarica() {
  if (S.inPartenza.size) return avviso('Una mail sta per partire: ricarichi fra qualche secondo.');
  try { await (await navigator.serviceWorker?.getRegistration())?.update(); } catch { /* si ricarica comunque */ }
  location.reload();
}
$('#aggiorna').addEventListener('click', (e) => {
  if (e.target.closest('[data-ricarica]')) ricarica();
  else if (e.target.closest('[data-dopo]')) { rimandata = aggiorna.nuova; striscione(); }
});
function vVersione() {
  if (self.SQUILLA_PROVA) return h`<p>Squilla ${VERSIONE}.</p>`;
  const ora = aggiorna.quando ? ` Ultimo controllo: ${momento(aggiorna.quando)}.` : '';
  return h`<p>${aggiorna.nuova ? h`<b>È disponibile la versione ${aggiorna.nuova}.</b> Questo dispositivo usa la ${VERSIONE}.` : aggiorna.esito === 'ok' ? `Squilla ${VERSIONE}, aggiornata.${ora}` : aggiorna.esito === 'ignoto' ? `Squilla ${VERSIONE}. Non riesco a controllare se ci sono aggiornamenti.${ora}` : `Squilla ${VERSIONE}.`}</p>
    <div class="riga">${aggiorna.nuova ? h`<button class="b primo" data-az="ricarica">Ricarica</button>` : h`<button class="b" data-az="controlla-versione">Controlla aggiornamenti</button>`}</div>`;
}
function dettoAggiornata() {
  const prima = mem.leggi('versione'); mem.scrivi('versione', VERSIONE);
  if (prima && piuNuova(VERSIONE, prima)) avviso(`Squilla è stata aggiornata alla versione ${VERSIONE}.`);
}

/* ---------- avvio ---------- */
async function avvia() {
  document.documentElement.dataset.tema = mem.leggi('tema') || 'auto';
  sipario();
  const m = location.hash.match(/^#collega=(.+)/);
  if (m) {
    const c = D.leggiCodice(m[1]);
    history.replaceState(null, '', location.pathname + location.search);
    if (c) { mem.scrivi('config', c); mem.scrivi('modo', 'condiviso'); } else avviso('Il collegamento non è completo: chieda di copiarlo di nuovo.', { errore: true });
  }
  config = mem.leggi('config');
  const modo = mem.leggi('modo');
  if (modo === 'prova' || self.SQUILLA_PROVA) return entraProva();
  if (config && modo === 'condiviso') return entraCondiviso();
  schermo(benvenuto());
}
function sipario() {
  const a = $('#avvio'); if (!a) return;
  let visto = false; try { visto = sessionStorage.getItem('squilla.avvio'); sessionStorage.setItem('squilla.avvio', '1'); } catch { /* si mostra */ }
  const calma = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (visto) a.classList.add('subito');
  const via = () => { a.classList.add('via'); setTimeout(() => a.remove(), 450); };
  setTimeout(via, visto ? 150 : calma ? 700 : 2100);
  a.addEventListener('click', via);
}
function segui() {
  S.fermi.forEach((f) => f()); S.fermi = []; S.dati = {}; S.pronte.clear();
  const tutte = S.ruolo === 'titolare' ? [...RACCOLTE, 'riservate'] : RACCOLTE;
  for (const r of SOLO ? ['messaggi', 'pratiche', 'servizio'] : [...tutte, ...SERVIZIO]) {
    S.fermi.push(archivio.ascolta(r, (v) => {
      const prima = S.dati[r];
      if (r === 'pratiche') { v.filter((x) => x.cancellata).forEach((x) => S.scartate.add(x.postaThread)); v = v.filter((x) => !x.cancellata); }
      S.dati[r] = v;
      if (S.pronte.has(r) && prima) novita(r, prima, v);
      S.pronte.add(r); if (r === 'messaggi') { segnaLetti(); guardaChiamata(); } disegna();
    }, (e) => {
      console.error(r, e);
      if (e.code === 'permission-denied' && r === 'messaggi') { S.filoChiuso = true; return disegna(); }
      if (e.code === 'permission-denied' && [...SERVIZIO, ...NUOVE].includes(r)) { S.regoleVecchie = true; return disegna(); }
      if (e.code === 'permission-denied') avviso(`Le regole dell’archivio non permettono di leggere “${r}”. Vanno pubblicate dalla console Firebase.`, { errore: true });
    }));
  }
}
async function entraProva() {
  S.modo = 'prova'; S.ruolo = mem.leggi('ruoloProva') || 'titolare';
  archivio = new ArchivioProva(); archivio.ruolo = S.ruolo;
  await archivio.avvia(); segui(); naviga();
}
async function entraCondiviso() {
  S.modo = 'condiviso'; schermo(attesa());
  try {
    const fb = await import('../vendor/firebase.js');
    archivio = new ArchivioCondiviso(config, fb);
  } catch (e) { console.error(e); return schermo(problema('Non riesco ad aprire l’archivio. La configurazione potrebbe essere incompleta.')); }
  archivio.ascoltaUtente((u) => {
    if (!u) { S.ruolo = null; S.fermi.forEach((f) => f()); S.fermi = []; return schermo(accesso()); }
    const r = archivio.ruoloDi(u.email);
    if (!r) return schermo(problema(`L’account ${u.email} non fa parte di questo spazio di lavoro.`, true));
    if (S.ruolo === r) return;
    S.ruolo = archivio.ruolo = r; segui(); naviga(); caricaAgenda();
    if (mem.leggi('push') && !SOLO) registraPush().catch((e) => console.warn(e));
  });
}
const postaAttiva = () => S.ruolo === 'titolare' && mem.leggi('posta') === true;
async function collegaGoogle() {
  if (S.modo !== 'condiviso') return avviso('Nella modalità di prova agenda e Drive non sono collegati.');
  try {
    const r = await archivio.accedi(postaAttiva() ? [...AMBITI, ...AMBITI_POSTA] : AMBITI, S.ruolo ? config[S.ruolo].email : '');
    if (S.ruolo && archivio.ruoloDi(r.utente.email) !== S.ruolo) return location.reload();
    google.imposta(r.gettone); caricaAgenda();
  } catch (e) {
    if (['auth/popup-closed-by-user', 'auth/cancelled-popup-request'].includes(e.code)) return;
    console.error(e);
    avviso(e.code === 'auth/popup-blocked' ? 'Il browser ha bloccato la finestra di accesso: va consentita per questo sito.'
      : e.code === 'auth/unauthorized-domain' ? 'Questo indirizzo web va aggiunto ai domini autorizzati in Firebase Authentication.'
      : `Accesso non riuscito (${e.code || e.message}).`, { errore: true });
  }
}
async function caricaAgenda() {
  if (SOLO) return;
  if (S.modo !== 'condiviso' || !google.pronto) return disegna();
  try {
    const mia = await google.agenda(config[S.ruolo].email, oggi(), 60), sua = await google.agenda(config[altro()].email, oggi(), 60).catch((e) => { if ([403, 404].includes(e.stato)) return []; throw e; }), uid = new Set(mia.map((e) => e.uid && `${e.uid} ${e.data} ${e.ora}`));
    S.agenda = { eventi: [...mia.map((e) => ({ ...e, di: S.ruolo })), ...sua.filter((e) => !e.uid || !uid.has(`${e.uid} ${e.data} ${e.ora}`)).map((e) => ({ ...e, di: altro() }))], quando: new Date().toISOString() };
    mem.scrivi('agenda', S.agenda); S.erroreAgenda = '';
  } catch (e) {
    if (!(e instanceof DaRicollegare)) S.erroreAgenda = e.stato === 404 ? 'L’agenda non è condivisa con questo account.' : e.stato === 403 ? 'Google non ha concesso l’accesso all’agenda. Controlli che l’API Calendar sia attiva e che il permesso sia stato dato.' : 'L’agenda non risponde.';
  }
  disegna(); guardaPosta();
}

/* ---------- posta: legge le intestazioni dei thread con l'etichetta Squilla ---------- */
const stato = () => trova('servizio', 'stato'), campanaroVivo = () => !!stato()?.battito && Date.now() - new Date(stato().battito) < VIVO;
let guardando = false;
async function guardaPosta(aMano) {
  if (!aMano && campanaroVivo()) return;
  if (guardando || S.modo !== 'condiviso' || !postaAttiva() || !google.pronto || !S.pronte.has('pratiche') || !navigator.onLine) return;
  guardando = true;
  const nostri = [config.titolare.email, config.assistente.email], fatte = { nuove: 0, mail: 0 };
  try {
    for (const f of await google.fili()) {
      if (S.scartate.has(f.id)) continue;
      const p = (S.dati.pratiche || []).find((x) => x.postaThread === f.id);
      if (p && (p.archiviata || (f.historyId && p.postaStoria === String(f.historyId)))) continue;
      const r = M.riassumi(await google.filo(f.id), nostri); if (!r) continue;
      const posta = { postaMsgId: r.msgId, postaRif: r.rif, postaA: r.rispondiA, postaOggetto: r.oggetto, postaStoria: String(f.historyId || r.storia) };
      if (!p) {
        const id = 'm' + f.id;
        if (await archivio.esiste('pratiche', id)) continue;
        scrivi([{ in: 'pratiche', id, dati: { titolo: r.titolo, tipo: 'altro', stato: 'ricevuto', contatto: r.contatto, postaThread: f.id, ...posta } }], voce('ha ricevuto dalla posta', r.titolo, id));
        fatte.nuove += 1; continue;
      }
      const arrivata = r.msgId !== p.postaMsgId && r.attendeNoi;
      const ops = [{ in: 'pratiche', id: p.id, dati: { ...posta, ...(arrivata ? { postaNuova: r.quando, postaNuovaDa: r.mittente } : {}) } }];
      if (arrivata) {
        vivi('attivita').filter((a) => a.praticaId === p.id && a.daPosta && a.stato === 'attesa').forEach((a) => ops.push({ in: 'attivita', id: a.id, dati: { stato: 'aperta', attesaDi: '', titolo: `Leggere la risposta: ${p.titolo}`, scadenza: oggi() } }));
        fatte.mail += 1;
      }
      scrivi(ops, arrivata ? voce('ha ricevuto una mail', p.titolo, p.id) : null);
    }
    S.errorePosta = '';
    const t = [fatte.nuove && plurale(fatte.nuove, 'nuova pratica dalla posta', 'nuove pratiche dalla posta'), fatte.mail && plurale(fatte.mail, 'nuova mail', 'nuove mail')].filter(Boolean).join(', ');
    if (t) squillo(t + '.', '#/pratiche'); else if (aMano) avviso(`Nessuna novità sotto l’etichetta “${ETICHETTA}”.`);
  } catch (e) {
    console.error(e);
    if (!(e instanceof DaRicollegare)) S.errorePosta = e.stato === 403 ? 'Google non ha concesso l’accesso alla posta. Controlli che la Gmail API sia attiva nel progetto e che i permessi siano stati dati.' : 'La posta non risponde.';
    if (aMano) avviso(S.errorePosta || 'L’autorizzazione è scaduta: ricolleghi Google.', { errore: true });
  }
  guardando = false; disegna();
}
/* L'invio parte dopo qualche secondo, il tempo di ripensarci. Il testo spedito è quello che era sullo schermo. */
async function approva(d, versione) {
  if (S.inPartenza.has(d.id)) return;
  if (versione && versione !== d.aggiornatoIl) { avviso('La bozza è appena cambiata: la rilegga prima di approvare.'); return disegna(); }
  const resti = M.segnapostoRimasti(d.bozza.testo);
  if (resti.length) return avviso(`Nel testo è rimasto ${resti.join(' ')}: va completato prima dell’invio.`, { errore: true });
  /* Senza un accesso a Google aperto, con gli allegati o dall'account dell'assistente, la mail la spedisce lo script. */
  const daScript = S.modo === 'condiviso' && (S.ruolo === 'assistente' || !!d.bozza.allegati?.length || (scriptDa('0.6.0') && !(google.pronto && postaAttiva())));
  if (daScript && !scriptDa('0.6.0')) return avviso(`Per ${S.ruolo === 'assistente' ? 'questo invio' : 'gli allegati'} serve il campanaro nella versione 0.6.0, acceso.`, { errore: true });
  if (S.modo === 'condiviso' && !daScript) {
    if (!postaAttiva()) mem.scrivi('posta', true), google.imposta(null);
    if (!google.pronto) { await collegaGoogle(); if (!google.pronto) return; }
  }
  const p = d.praticaId && trova('pratiche', d.praticaId), b = { ...d.bozza };
  const ferma = () => { clearTimeout(S.inPartenza.get(d.id)); S.inPartenza.delete(d.id); disegna(); };
  S.inPartenza.set(d.id, setTimeout(async () => {
    if (daScript) {
      S.inPartenza.delete(d.id);
      const x = trova('decisioni', d.id); if (!x || x.stato !== 'attesa' || x.archiviata) return disegna();
      const falliti = (S.dati.richieste || []).filter((r) => r.tipo === 'invio' && r.decisioneId === d.id && r.stato === 'errore').map((r) => ({ in: 'richieste', id: r.id, via: true }));
      return scrivi([...falliti, { in: 'richieste', id: nuovoId(), dati: { tipo: 'invio', decisioneId: d.id, versione: x.aggiornatoIl, praticaId: d.praticaId || '', di: S.ruolo, stato: 'attesa' } }]);
    }
    let r = { threadId: p?.postaThread || '' };
    try {
      if (S.modo === 'condiviso') r = await google.invia(M.grezzo(M.componi({ ...b, msgId: p?.postaMsgId, rif: p?.postaRif })), M.senzaRe(b.oggetto) === M.senzaRe(p?.postaOggetto) ? p?.postaThread : '');
    } catch (e) {
      console.error(e); S.inPartenza.delete(d.id); disegna();
      return avviso(e instanceof DaRicollegare ? 'La mail non è partita: ricolleghi Google e approvi di nuovo.' : e.stato === 403 ? 'La mail non è partita: Google non ha concesso il permesso di inviare.' : `La mail non è partita: ${e.message}`, { errore: true });
    }
    const ora = new Date().toISOString(), ops = [{ in: 'decisioni', id: d.id, dati: { stato: 'si', bozza: b, inviataIl: ora, decisaIl: ora, inviataDa: S.ruolo, vista: S.ruolo === 'assistente' } }];
    if (d.attesaEntro) ops.push({ in: 'attivita', id: nuovoId(), dati: { titolo: `Risposta attesa: ${p?.titolo || b.oggetto}`, responsabile: 'assistente', stato: 'attesa', attesaDi: b.a, scadenza: d.attesaEntro, praticaId: d.praticaId || '', daPosta: true } });
    if (p && !p.postaThread && r.threadId) ops.push({ in: 'pratiche', id: p.id, dati: { postaThread: r.threadId, postaOggetto: b.oggetto, postaA: b.a } });
    S.inPartenza.delete(d.id);
    scrivi(ops, voce(S.modo === 'prova' ? 'ha inviato (per prova)' : 'ha inviato una mail', b.oggetto, d.praticaId));
    avviso(S.modo === 'prova' ? 'Nella prova nessuna mail parte davvero: la risposta è segnata come inviata.' : `Mail inviata a ${b.a}.`);
  }, 7000));
  disegna(); avviso(`Fra pochi secondi parte la mail a ${b.a}.`, { annulla: ferma });
}
addEventListener('beforeunload', (e) => { if (S.inPartenza.size) e.preventDefault(); });
async function conGoogle(fn) {
  if (S.modo !== 'condiviso') { avviso('Nella modalità di prova agenda e Drive non sono collegati.'); return null; }
  if (!google.pronto) { await collegaGoogle(); if (!google.pronto) return null; }
  try { return await fn(); } catch (e) {
    console.error(e);
    avviso(e instanceof DaRicollegare ? 'L’autorizzazione è scaduta: ricolleghi Google.' : `Google non ha completato l’operazione: ${e.message}`, { errore: true });
    return null;
  }
}

/* ---------- avvisi ad app chiusa ---------- */
async function registraPush(nuovo) {
  const sw = await navigator.serviceWorker.ready, id = await archivio.registraDispositivo(sw), prima = mem.leggi('push');
  const u = navigator.userAgent, d = /iPad|Macintosh/.test(u) && navigator.maxTouchPoints > 1 ? 'iPad' : /iPhone/.test(u) ? 'iPhone' : /Android/.test(u) ? 'Android' : /Mac/.test(u) ? 'Mac' : /Windows/.test(u) ? 'Windows' : 'Altro';
  const ops = [{ in: 'dispositivi', id, sostituisci: true, dati: { ruolo: S.ruolo, nome: d } }];
  if (prima && prima !== id) ops.push({ in: 'dispositivi', id: prima, via: true });
  await archivio.scrivi(ops, nuovo ? voce('ha attivato gli avvisi', d) : null);
  mem.scrivi('push', id);
}
async function attivaPush() {
  if (S.modo !== 'condiviso') return avviso('Nella prova gli avvisi non arrivano ad app chiusa.');
  const mela = /iPhone|iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  if (mela && !navigator.standalone) return avviso('Su iPhone e iPad gli avvisi funzionano solo nell’app installata: Condividi, “Aggiungi alla schermata Home”, poi la apra da lì.', { errore: true });
  if (!('Notification' in self) || !('serviceWorker' in navigator)) return avviso('Questo browser non riceve avvisi.', { errore: true });
  if (await Notification.requestPermission() !== 'granted') { disegna(); return avviso('Il permesso per le notifiche non è stato dato. Si cambia dalle impostazioni del dispositivo.', { errore: true }); }
  avviso('Registro questo dispositivo…');
  try { await registraPush(true); avviso(campanaroVivo() ? 'Fatto. Entro un minuto arriva un avviso di prova.' : 'Fatto. Gli avvisi cominceranno quando il campanaro sarà attivo.'); }
  catch (e) { console.error(e); avviso(e.code === 'permission-denied' ? 'Le regole dell’archivio vanno aggiornate prima di attivare gli avvisi.' : e.code === 'non-supportato' ? 'Questo browser non riceve avvisi.' : `Registrazione non riuscita: ${e.message}`, { errore: true }); }
  disegna();
}
async function fermaPush() {
  const id = mem.leggi('push'); mem.scrivi('push', null);
  if (id) await Promise.race([archivio.scrivi([{ in: 'dispositivi', id, via: true }]).catch(() => {}), new Promise((r) => setTimeout(r, 1500))]);
  await archivio.togliDispositivo?.().catch(() => {}); disegna();
}

/* ---------- schermate fuori dall'app ---------- */
const PAV = $('#avvio svg')?.outerHTML || '';
function schermo(corpo) { RADICE.innerHTML = h`<div class="soglia"><div class="soglia-pav">${new Html(PAV)}</div><main class="soglia-corpo">${corpo}</main></div>`; segnaContatore(); }
const attesa = () => h`<h1>Squilla</h1><p>Apro l’archivio…</p>`;
const benvenuto = () => h`<h1>Squilla</h1>
  <p class="grande">Agenda, decisioni e pratiche per due persone che lavorano insieme.</p>
  <div class="pila">
    <button class="b primo" data-az="prova">Provi l’app con dati inventati</button>
    <button class="b" data-az="mostra-codice">Ho un codice di collegamento</button>
    <button class="b" data-az="mostra-config">Prima configurazione</button>
  </div>`;
const accesso = () => h`<h1>Squilla</h1>
  <p class="grande">Entri con il suo account di lavoro.</p>
  <div class="pila"><button class="b primo" data-az="google">Accedi con Google</button></div>
  <p class="nota">Google chiederà due permessi: gli eventi dell’agenda e i file creati da Squilla in Drive.</p>
  <p class="nota"><button class="testo" data-az="scollega">Usare un’altra configurazione</button></p>`;
const problema = (t, esci) => h`<h1>Squilla</h1><p class="grande">${t}</p><div class="pila">
  ${esci ? h`<button class="b primo" data-az="esci">Cambia account</button>` : ''}<button class="b" data-az="scollega">Ricomincia dalla configurazione</button></div>`;
const conCodice = () => h`<h1>Codice di collegamento</h1><p>Lo trova nelle Impostazioni di Squilla sul dispositivo già configurato.</p>
  <form data-invio="codice"><label>Codice o indirizzo<textarea name="codice" rows="4" required spellcheck="false"></textarea></label>
  <div class="riga"><button class="b primo">Collega</button><button type="button" class="b" data-az="indietro">Indietro</button></div></form>`;
const configura = () => h`<h1>Prima configurazione</h1>
  <p>Serve una volta sola. La guida <a href="configurazione.html" target="_blank" rel="noopener">spiega i passaggi nella console Firebase</a>.</p>
  <form data-invio="config">
    <label>Configurazione dell’app web, copiata da Firebase<textarea name="firebase" rows="7" required spellcheck="false" placeholder="const firebaseConfig = { … }"></textarea></label>
    <div class="due"><label>Email di chi decide<input name="te" type="email" required autocomplete="off"></label><label>Nome<input name="tn" required placeholder="come comparirà nell’app"></label></div>
    <div class="due"><label>Email dell’assistente<input name="ae" type="email" required autocomplete="off"></label><label>Nome<input name="an" required></label></div>
    <div class="riga"><button class="b primo">Salva e prosegui</button><button type="button" class="b" data-az="indietro">Indietro</button></div>
  </form>`;
const mostraRegole = () => h`<h1>Regole dell’archivio</h1>
  <p>Copi questo testo nella console Firebase, in Firestore, scheda Regole, e lo pubblichi. Senza questo passaggio nessuno dei due può entrare.</p>
  <textarea class="codice" rows="12" readonly>${regole(config.titolare.email, config.assistente.email)}</textarea>
  <div class="riga"><button class="b primo" data-az="copia-regole">Copia le regole</button><button class="b" data-az="prosegui">Fatto, vado all’accesso</button></div>`;

/* ---------- navigazione ---------- */
/* Sette voci per il lavoro di ogni giorno, le altre raccolte sotto “Strumenti”: a menu ridotto restano solo le prime. */
const LAVORO = [['oggi', 'Oggi', 'sun'], ['decisioni', 'Decisioni', 'bell'], ['filo', 'Filo diretto', 'messages-square'], ['pratiche', 'Pratiche', 'folder-open'], ['attivita', 'Attività', 'list-checks'], ['posta', 'Posta', 'mail'], ['calendario', 'Calendario', 'calendar-days']];
const STRUMENTI = [['viaggi', 'Viaggi', 'plane'], ['verbali', 'Verbali', 'notebook-pen'], ['bilancio', 'Bilancio', 'chart-column'], ['manuale', 'Manuale', 'book-open'], ['registro', 'Registro', 'history']];
const PAGINE = [...LAVORO, ...STRUMENTI, ['impostazioni', 'Impostazioni', 'settings']];
/* Sul telefono, in basso: ciò che serve più in fretta. Il resto sta in “Altro”. */
const FONDO = ['oggi', 'decisioni', 'filo', 'pratiche'].map((k) => LAVORO.find((x) => x[0] === k));
const MADRE = { pratica: 'pratiche', dossier: 'pratiche', verbale: 'verbali' };
const MELA = /Mac|iPad|iPhone/.test(navigator.platform || navigator.userAgent), tasto = (k) => (MELA ? `⌘${k}` : `Ctrl ${k}`);
const menuRidotto = () => mem.leggi('menu') === 'ridotto' || (!mem.leggi('menu') && matchMedia('(max-width: 1100px)').matches);
const guidaUrl = () => `${self.SQUILLA_PROVA ? 'https://pbenanti.github.io/squilla/' : ''}guida.html#${S.ruolo}`;
function naviga() {
  if (!S.ruolo) return;
  if (SOLO) { S.pagina = 'filo'; return disegna(); }
  const [p, id, scheda] = location.hash.replace(/^#\//, '').split('/');
  if (p === 'nuova') { history.replaceState(null, '', '#/oggi'); S.pagina = 'oggi'; disegna(); return finestraNuova(); }
  const nuova = ['pratica', 'verbale', 'dossier'].includes(p) || (p !== 'calendario' && PAGINE.some((x) => x[0] === p)) ? p : 'oggi';
  const cambia = nuova !== S.pagina || (id || '') !== S.id || (scheda || '') !== S.scheda;
  S.pagina = nuova; S.id = id || ''; S.scheda = scheda || '';
  if (nuova === 'posta') caricaPosta();
  if (nuova === 'filo') { S.inFondo = true; segnaLetti(); }
  disegna(); if (cambia) scrollTo(0, 0);
}
addEventListener('hashchange', () => { if (/^#collega=/.test(location.hash)) return location.reload(); naviga(); });

let inCoda = false;
function disegna() { if (!inCoda) { inCoda = true; queueMicrotask(() => { inCoda = false; if (S.ruolo) quadro(); }); } }
function quadro() {
  if (aggiornaFilo()) return;
  const campi = new Map(), attivo = document.activeElement?.id;
  let sel = null;
  RADICE.querySelectorAll('main [id]').forEach((c) => { if (c.dataset.tieni === undefined) return; if (c.type === 'checkbox') { if (c.checked !== c.defaultChecked) campi.set(c.id, c.checked); } else if (c.tagName === 'SELECT' ? ![...c.options].find((o) => o.defaultSelected)?.selected : c.value !== c.defaultValue) campi.set(c.id, c.value); });
  if (attivo && RADICE.contains(document.activeElement)) { try { sel = [document.activeElement.selectionStart, document.activeElement.selectionEnd]; } catch { /* campo senza selezione */ } }
  const n = daVedere().length, u = mieUrgenti().length, m = nonLetti(), filo0 = posizioneFilo();
  const qui = MADRE[S.pagina] || S.pagina, ridotto = menuRidotto();
  const voci = (l) => l.map(([k, t, i]) => k === 'calendario' ? voceCalendario() : h`<a href="#/${k}" ${new Html(k === 'filo' && filoFuori() ? 'data-filo' : '')} data-nome="${t}" ${new Html(qui === k ? 'aria-current="page"' : '')}>${icona(i)}<span>${t}</span>${k === 'decisioni' && n ? h`<b class="conta">${n}<span class="muto"> in attesa</span></b>` : k === 'attivita' && u ? h`<b class="conta quieta">${u}<span class="muto"> in scadenza</span></b>` : k === 'filo' && m ? h`<b class="conta">${m}<span class="muto"> da leggere</span></b>` : ''}</a>`);
  const aperti = new Set([...RADICE.querySelectorAll('main details[id][open]')].map((d) => d.id)), chiusi = new Set([...RADICE.querySelectorAll('main details[id]:not([open])')].map((d) => d.id)), scorre = RADICE.querySelector('.lato')?.scrollTop;
  const corpo = { oggi: vOggi, decisioni: vDecisioni, filo: vFilo, pratiche: vPratiche, pratica: vPratica, attivita: vAttivita, viaggi: vViaggi, posta: vPosta, bilancio: vBilancio, verbali: vVerbali, verbale: vVerbale, dossier: vDossier, manuale: vManuale, registro: vRegistro, impostazioni: vImpostazioni }[S.pagina]();
  if (SOLO) { RADICE.innerHTML = h`<main id="corpo" class="solo" tabindex="-1">${corpo}</main>`; dopoFilo(filo0); rimetti(campi, attivo, sel); return segnaContatore(); }
  const strumentiAperti = mem.leggi('strumenti') !== false || STRUMENTI.some(([k]) => k === qui);
  RADICE.innerHTML = h`<div class="telaio ${ridotto ? 'ridotto' : ''} ${S.pagina === 'filo' ? 'su-filo' : ''}"><a class="salta" href="#corpo" data-salta>Vai al contenuto</a>
    <nav class="lato" aria-label="Menu"><div class="capo"><a class="marchio" href="#/oggi" data-nome="Squilla, Oggi"><img src="${self.SQUILLA_ICONE?.[n ? 'accesa' : 'spenta'] || (n ? 'icons/icona-notifica.svg' : 'icons/icona.svg')}" alt=""><span>Squilla</span></a>
      <button class="nudo" data-az="menu" aria-expanded="${String(!ridotto)}" data-nome="${ridotto ? 'Allarga il menu' : 'Riduci il menu'} (${tasto('B')})" aria-label="${ridotto ? 'Allarga il menu' : 'Riduci il menu alle sole icone'}">${icona(ridotto ? 'panel-left-open' : 'panel-left-close')}</button></div>
      <button class="crea" data-az="nuova" data-nome="Nuovo (N)">${icona('plus')}<span>Nuovo</span></button>
      <button class="cercatutto" data-az="cerca" data-nome="Cerca (${tasto('K')})">${icona('search')}<span>Cerca</span><kbd>${tasto('K')}</kbd></button>
      ${voci(LAVORO)}
      ${ridotto ? h`${voci(STRUMENTI.filter(([k]) => k === qui))}<button data-az="altro" data-nome="Altro" ${new Html(qui === 'impostazioni' ? 'aria-current="page"' : '')}>${icona('ellipsis')}<span>Altro</span></button>` : h`<button class="gruppo" data-az="strumenti" aria-expanded="${String(strumentiAperti)}"><span>Strumenti</span>${icona('chevron-down')}</button>${strumentiAperti ? voci(STRUMENTI) : ''}
      <div class="piede">${self.SQUILLA_PROVA ? '' : h`<a href="${guidaUrl()}" target="_blank" rel="noopener">${icona('circle-help')}<span>Guida</span></a>`}${voci([['impostazioni', 'Impostazioni', 'settings']])}</div>`}
      <div class="chi" data-nome="${nome(S.ruolo)}">${icona('user')}<span>${nome(S.ruolo)}${self.SQUILLA_PROVA ? '' : h`<small>${aggiorna.nuova ? h`<button class="testo" data-az="ricarica">Aggiorna alla ${aggiorna.nuova}</button>` : `Versione ${VERSIONE}${aggiorna.esito === 'ok' ? ', aggiornata' : ''}`}</small>`}</span></div></nav>
    <div class="colonna">
      ${S.modo === 'prova' ? h`<div class="prova"><span>Dati inventati. Lei è: <b>${nome(S.ruolo)}</b></span><button class="testo" data-az="cambia-ruolo">Passa a ${nome(altro())}</button>${self.SQUILLA_PROVA ? '' : h`<button class="testo" data-az="fine-prova">Esci dalla prova</button>`}</div>` : ''}
      <main id="corpo" tabindex="-1">${corpo}</main>
    </div>
    <button class="nuova" data-az="nuova" aria-label="Nuova voce">${icona('plus')}</button>
    <nav class="fondo" aria-label="Menu">${voci(FONDO)}<button data-az="altro" ${new Html(FONDO.some(([k]) => k === qui) ? '' : 'aria-current="page"')}>${icona('menu')}<span>Altro</span></button></nav>
  </div>`;
  aperti.forEach((id) => { const d = document.getElementById(id); if (d) d.open = true; }); chiusi.forEach((id) => { const d = document.getElementById(id); if (d) d.open = false; });
  if (scorre) RADICE.querySelector('.lato').scrollTop = scorre;
  dopoFilo(filo0); rimetti(campi, attivo, sel);
  segnaContatore();
}
function rimetti(campi, attivo, sel) {
  campi.forEach((v, id) => { const c = document.getElementById(id); if (c) typeof v === 'boolean' ? (c.checked = v) : (c.value = v); });
  const f = attivo && document.getElementById(attivo);
  if (f && f !== document.activeElement && !FIN.open) { f.focus({ preventScroll: true }); if (sel?.[0] != null) try { f.setSelectionRange(...sel); } catch { /* idem */ } }
}
const testa = (titolo, sotto, azioni) => h`<header class="testa"><div><h1>${titolo}</h1>${sotto ? h`<p>${sotto}</p>` : ''}</div>${azioni ? h`<div class="riga">${azioni}</div>` : ''}</header>`;
const vuoto = (t, b) => h`<div class="vuoto"><p>${t}</p>${b || ''}</div>`;

/* ---------- Oggi ---------- */
/* L'agenda la copia il campanaro ogni cinque minuti; senza di lui vale quella letta dal browser. */
const docAgenda = () => scriptDa('0.6.1') && S.modo === 'condiviso' && (S.dati.briefing || []).find((x) => x.tipo === 'agenda');
let agendaLetta = { testo: '', eventi: null };
function agendaCampanaro() {
  const a = docAgenda(); if (!a) return null;
  if (a.eventi !== agendaLetta.testo) { try { agendaLetta = { testo: a.eventi, eventi: JSON.parse(a.eventi).map((e) => Google.evento({ ...e, extendedProperties: { private: { squilla: e.squilla } } })) }; } catch { return null; } }
  return agendaLetta;
}
const agenda = () => agendaCampanaro() || S.agenda;
const eventiDel = (g) => (agenda()?.eventi || []).filter((e) => e.data <= g && e.fine >= g);
function giornata(g) {
  const ev = eventiDel(g).map((e) => ({ ...e, pratica: e.pratica && trova('pratiche', e.pratica) ? e.pratica : '' }));
  const gia = new Set(ev.map((e) => e.pratica).filter(Boolean));
  const pr = vivi('pratiche').filter((p) => p.inizio && p.stato !== 'rifiutato' && p.inizio <= g && (p.fine || p.inizio) >= g && !gia.has(p.id))
    .map((p) => ({ titolo: p.titolo, luogo: p.luogo, ora: p.inizio === g ? p.ora || '' : '', oraFine: p.oraFine || '', fine: p.fine || p.inizio, pratica: p.id, opzione: ['ricevuto', 'valutazione'].includes(p.stato) }));
  const inAgenda = new Map(ev.map((e) => [e.id, e])), tp = [];
  if (!S.regoleVecchie) for (const t of vivi('tappe')) {
    const p = trova('pratiche', t.praticaId); if (!p || p.stato === 'rifiutato') continue;
    const e = t.eventoId && inAgenda.get(t.eventoId);
    if (e) e.pratica = p.id;
    else if (t.data === g) tp.push({ titolo: V.titoloTappa(t), luogo: [t.codice && `codice ${t.codice}`, t.nota].filter(Boolean).join(', '), biglietto: true, ora: t.ora || '', oraFine: t.dataFine && t.dataFine > t.data ? '' : t.oraFine || '', fine: t.dataFine || t.data, pratica: p.id });
  }
  return [...ev, ...pr, ...tp].sort((a, b) => (a.ora || '').localeCompare(b.ora || ''));
}
/* Concluso: finito oggi. Senza un'ora di fine vale un'ora dopo l'inizio; ciò che dura tutto il giorno o prosegue domani non lo è mai. */
function concluso(e, g = oggi(), ora = new Date()) {
  if (g !== oggi() || !e.ora || (e.fine && e.fine > g)) return false;
  const min = (t) => { const [o, m] = t.split(':').map(Number); return o * 60 + m; };
  return (e.oraFine ? min(e.oraFine) : min(e.ora) + 60) <= ora.getHours() * 60 + ora.getMinutes();
}
let conclusi = '';
const segnoConclusi = () => giornata(oggi()).map((e) => +concluso(e)).join('');
setInterval(() => { if (S.ruolo && S.pagina === 'oggi' && !document.hidden) { const s = segnoConclusi(); if (s !== conclusi) { conclusi = s; disegna(); } } }, 30e3);
const rigaGiornata = (e, passato) => h`<li class="impegno ${e.opzione ? 'opzione' : ''} ${passato === true ? 'concluso' : ''}">${passato === true ? h`<span class="muto">Concluso:</span>` : ''}<time>${e.ora || 'tutto il giorno'}${e.oraFine ? h`<small>${e.oraFine}</small>` : ''}</time><div>
  ${e.pratica ? h`<a href="#/pratica/${e.pratica}">${e.titolo}</a>` : e.url && url(e.url) ? h`<a href="${conMe(e.url)}" target="_blank" rel="noopener" data-finestra="squilla-calendario">${e.titolo}</a>` : h`<span>${e.titolo}</span>`}
  ${e.opzione ? h`<em>da confermare</em>` : ''}${e.luogo ? h`<small>${icona(e.biglietto ? 'receipt-text' : 'map-pin')}${e.luogo}</small>` : ''}${e.meet ? h`<small><a href="${conMe(e.meet)}" target="_blank" rel="noopener" data-finestra="squilla-meet">Entra in Meet</a></small>` : ''}</div></li>`;

const linkRegole = () => `https://console.firebase.google.com/project/${encodeURIComponent(config.firebase.projectId)}/firestore/rules`;
const strisciaRegole = () => ((S.regoleVecchie || S.filoChiuso) && S.ruolo === 'titolare' ? h`<div class="striscia"><span>Questa versione ha bisogno delle nuove regole dell’archivio: le copi, le pubblichi al posto delle precedenti e ricarichi.</span><span class="riga"><button class="b" data-az="copia-regole">Copia le regole</button><a class="b" href="${linkRegole()}" target="_blank" rel="noopener">Apri Firestore</a><button class="b" data-az="ricarica">Ricarica</button></span></div>` : '');
function vBriefing(g) {
  const b = (S.dati.briefing || []).find((x) => x.data === g && x.per === S.ruolo);
  return h`${strisciaRegole()}${b && mem.leggi('briefingLetto') !== g ? h`<section class="briefing"><header><h2>Il briefing di oggi</h2><button class="nudo" data-az="briefing-letto" aria-label="Chiudi il briefing">${icona('x')}</button></header><p class="grande">${b.sintesi}</p>
    ${b.righe?.length ? h`<ul>${b.righe.map((r) => h`<li class="${r.attenzione ? 'forte' : ''}">${/^#\//.test(r.vai) ? h`<a href="${r.vai}">${r.testo}</a>` : r.testo}</li>`)}</ul>` : ''}</section>` : ''}`;
}
function vCampanaro() {
  const s = stato(), i = trova('servizio', 'impostazioni') || {}, vivo = campanaroVivo(), cond = S.modo === 'condiviso', mio = S.ruolo === 'titolare';
  const passi = h`<ol class="passi"><li>Apra <a href="https://script.google.com/home/projects/create" target="_blank" rel="noopener">un nuovo progetto Apps Script</a> con il suo account e lo chiami “Campanaro”.</li>
    <li>Nelle impostazioni del progetto (l’ingranaggio) attivi “Show appsscript.json manifest file”. Più in basso, in “Google Cloud Platform (GCP) Project”, prema “Change project” e scriva il numero <code>${config?.firebase.messagingSenderId}</code>.</li>
    <li>Nell’editor sostituisca tutto il contenuto di <code>Code.gs</code> (o <code>Codice.gs</code>) con lo script. <button class="b" data-az="copia-campanaro">${icona('copy')}Copia lo script</button></li>
    <li>Sostituisca il contenuto di <code>appsscript.json</code> con il manifest. <button class="b" data-az="copia-manifesto">${icona('copy')}Copia il manifest</button></li>
    <li>Salvi, scelga la funzione <code>avvia</code>, prema “Run” e conceda i permessi.</li></ol>`;
  const conGemini = h`<details><summary>Assistenza ai testi: ${s?.gemini ? motore() : 'non attiva'}</summary><p>Compila una pratica da un testo, abbozza le mail, rilegge i verbali. Serve una chiave a pagamento di Claude o di Gemini, che resta nello script e non passa da Squilla: <a href="configurazione.html#gemini" target="_blank" rel="noopener">come attivarla</a>.</p></details>`;
  return h`<section class="carta"><h2>Campanaro</h2><p>${vivo ? `Al lavoro: ultimo segnale ${momento(s.battito)}.` : s?.battito ? `Fermo: ultimo segnale ${momento(s.battito)}.` : 'Non ancora installato.'} Manda gli avvisi ad app chiusa, controlla la posta, raccoglie i verbali di Meet e prepara il briefing.</p>
    ${cond && mio && s?.battito ? h`<div class="riga"><a class="b" href="${indirizzoScript(i.scriptUrl) || 'https://script.google.com/home'}" target="_blank" rel="noopener">${icona('external-link')}${indirizzoScript(i.scriptUrl) ? 'Apri lo script' : 'Apri Apps Script'}</a></div>
      ${S.regoleVecchie ? '' : h`<details><summary>${indirizzoScript(i.scriptUrl) ? 'Cambia l’indirizzo dello script' : 'Aprire direttamente il Campanaro'}</summary><p>In Apps Script apra il progetto Campanaro, copi l’indirizzo dalla barra del browser e lo incolli qui. Basta una volta, per tutti i dispositivi.</p><form data-invio="script"><label>Indirizzo dello script<input type="url" name="scriptUrl" id="s-script" data-tieni value="${i.scriptUrl || ''}" placeholder="https://script.google.com/home/projects/…/edit"></label><button class="b">Salva</button></form></details>`}` : ''}
    ${vivo && s.errore ? h`<p class="nota rosso">Ultimo problema: ${s.errore}</p>` : ''}
    ${cond && mio && vivo && s.versione !== SCRIPT ? h`<p>È disponibile una versione nuova dello script: sostituisca in Apps Script sia lo script sia il manifest, salvi ed esegua di nuovo <code>avvia</code>. <button class="b" data-az="copia-campanaro">${icona('copy')}Copia lo script</button> <button class="b" data-az="copia-manifesto">${icona('copy')}Copia il manifest</button></p>` : ''}
    ${cond && mio && !S.regoleVecchie ? (vivo ? h`<details><summary>Come reinstallarlo</summary>${passi}</details>${conGemini}` : passi) : ''}
    ${mio && !S.regoleVecchie ? h`<form data-invio="servizio"><div class="due"><label>Briefing alle<input type="time" name="briefingOra" id="s-ora" data-tieni value="${i.briefingOra || '07:00'}" required></label><span></span></div>
      <label class="interruttore"><input type="checkbox" name="briefing" ${new Html(i.briefing === false ? '' : 'checked')}>Prepara il briefing</label>
      <label class="interruttore"><input type="checkbox" name="fineSettimana" ${new Html(i.fineSettimana ? 'checked' : '')}>Anche sabato e domenica</label>
      <div class="due"><label>Nessun avviso dalle<input type="time" name="silenzioDa" id="s-da" data-tieni value="${i.silenzioDa || ''}"></label><label>alle<input type="time" name="silenzioA" id="s-a" data-tieni value="${i.silenzioA || ''}"></label></div><button class="b">Salva</button></form>` : ''}</section>`;
}
/* Le cose da sapere stanno in un solo riquadro, una riga ciascuna. */
const daSapere = (l) => { const v = l.filter((x) => pezzo(x).trim()); return v.length ? h`<div class="strisce">${v}</div>` : ''; };
/* Primi passi: un elenco che si spunta da solo, diverso per ruolo, finché non è finito o non lo si chiude. */
function passiIniziali() {
  const i = impostazioni(), a = docAgenda(), m = S.dati.manuale || [], push = !!mem.leggi('push'), modelli = m.some((x) => x.id.startsWith('modello-')), firma = m.some((x) => x.categoria === 'firma' && !x.archiviata);
  return S.ruolo === 'titolare' ? [
    ['Installare il campanaro', 'Avvisi, agenda, posta e copie dipendono da lui.', campanaroVivo(), '#/impostazioni/campanaro'],
    [`Collegare ${nome('assistente')}`, 'Le mandi l’indirizzo di collegamento.', (S.dati.registro || []).some((r) => r.chi === 'assistente'), '#/impostazioni/dati'],
    ['Vedere entrambe le agende', 'Quella dell’assistente va condivisa con la sua.', !!a && !a.manca, '#/impostazioni/posta'],
    ['Aggiungere la chiave di Claude o Gemini', 'Facoltativa: bozze, traduzioni, pratiche da un testo.', geminiAttivo(), '#/impostazioni/campanaro'],
    ['Indicare la cartella degli allegati', 'Foto, biografie e documenti che servono spesso.', !!i.allegatiId, '#/impostazioni/posta'],
    ['Scrivere la firma e le regole d’agenda', 'Nel Manuale, una volta sola.', firma, '#/manuale'],
    ['Indicare la stanza per le chiamate', 'Una stanza fissa di Google Meet, per il filo diretto.', !!stanza(), '#/impostazioni/posta'],
    ['Attivare gli avvisi su questo dispositivo', '', push, '#/impostazioni'],
  ] : [
    ['Attivare gli avvisi su questo dispositivo', '', push, '#/impostazioni'],
    ['Condividere la propria agenda', `Con ${config?.titolare.email || 'chi decide'}, permettendo le modifiche agli eventi.`, !!a && !a.manca, '#/impostazioni/posta'],
    ['Indicare la casella delegata', 'Serve per aprire in Gmail le mail delle pratiche.', !!mem.leggi('casella'), '#/impostazioni/posta'],
    ['Verificare la protezione dei dati', 'Conferma che le note riservate restano riservate.', !!mem.leggi('protezione'), '#/impostazioni/dati'],
    ['Aggiungere le risposte modello', 'Dal Manuale, poi si correggono.', modelli, '#/manuale'],
    ['Aprire la prima pratica', 'Con “Nuovo”, oppure dall’etichetta “Squilla” in Gmail.', vivi('pratiche').length > 0, '#/pratiche'],
  ];
}
function primiPassi() {
  if (S.modo !== 'condiviso' || mem.leggi('primiPassi') === 'chiusi' || !S.pronte.has('manuale') || !S.pronte.has('servizio')) return '';
  const l = passiIniziali(), fatti = l.filter((x) => x[2]).length; if (fatti === l.length) return '';
  return h`<details class="primi carta" id="primi-passi" ${new Html(fatti < 4 ? 'open' : '')}><summary><strong>Primi passi</strong><small>${fatti} di ${l.length}</small><progress max="${l.length}" value="${fatti}" aria-label="Passi completati"></progress></summary><ul>${l.map(([t, sotto, si, vai]) => h`<li class="${si ? 'fatto' : ''}">${icona(si ? 'check' : 'arrow-left')}${si ? h`<span>${t}</span>` : h`<a href="${vai}">${t}</a>`}${!si && sotto ? h`<small>${sotto}</small>` : ''}</li>`)}</ul><p><button class="testo" data-az="primi-passi-via">Non mostrare più</button>${self.SQUILLA_PROVA ? '' : h` <a href="${guidaUrl()}" target="_blank" rel="noopener">Apri la guida</a>`}</p></details>`;
}
function vOggi() {
  const g = oggi(), n = daVedere(), impegni = giornata(g), att = mieUrgenti().sort(D.ordineAttivita);
  const poi = Array.from({ length: 7 }, (_, i) => D.piuGiorni(g, i + 1)).map((d) => [d, giornata(d)]).filter(([, l]) => l.length);
  const ricevute = S.ruolo === 'assistente' ? vivi('pratiche').filter((p) => p.stato === 'ricevuto') : [];
  const ora = new Date().getHours();
  return h`${testa(D.dataLunga(g)[0].toUpperCase() + D.dataLunga(g).slice(1), `${ora < 13 ? 'Buongiorno' : ora < 18 ? 'Buon pomeriggio' : 'Buonasera'}, ${nome(S.ruolo)}.`)}
  <form class="veloce" data-invio="veloce"><label class="muto" for="veloce">Nuova attività in una riga</label>${icona('plus')}
    <input id="veloce" name="riga" data-tieni autocomplete="off" placeholder="Chiamare la redazione domani alle 15 ${S.ruolo === 'titolare' ? '@assistente' : '@prof'}"><button class="b primo">Aggiungi</button></form>
  ${vBriefing(g)}${primiPassi()}${daSapere([strisciaVigilia(g), vRichieste(), strisciaRimborsi(g), h`${S.modo === 'condiviso' && S.ruolo === 'titolare' && !campanaroVivo() && google.pronto && (!postaAttiva() || S.errorePosta) && mem.leggi('posta') !== false ? h`<div class="striscia"><span>${S.errorePosta || 'Squilla può aprire una pratica dalle mail con l’etichetta “Squilla”.'}</span><span class="riga"><button class="b" data-az="collega-posta">${S.errorePosta ? 'Riprova' : 'Collega la posta'}</button>${S.errorePosta ? '' : h`<button class="testo" data-az="posta-no">Non ora</button>`}</span></div>` : ''}`, h`${S.modo === 'condiviso' && !agendaCampanaro() && (!google.pronto || S.erroreAgenda) ? h`<div class="striscia"><span>${S.erroreAgenda || (S.agenda ? 'L’agenda mostrata è l’ultima copia scaricata.' : 'L’agenda di Google non è ancora collegata.')}</span><button class="b" data-az="google">Collega Google</button></div>` : ''}`])}
  <div class="oggi">
    <div>
      <section><h2>${S.ruolo === 'titolare' ? 'Attendono una risposta' : 'Risposte ricevute'}</h2>${n.length ? n.slice(0, 3).map((d) => cartaDecisione(d, true)) : h`<p class="quieto">${S.ruolo === 'titolare' ? 'Nessuna decisione in sospeso.' : 'Nessuna risposta nuova.'}</p>`}
        ${n.length > 3 ? h`<p><a href="#/decisioni">Vedi tutte (${n.length})</a></p>` : ''}</section>
      ${verbaliNuovi().length ? h`<section><h2>Verbali da guardare</h2><ul class="elenco">${verbaliNuovi().map(rigaVerbale)}</ul></section>` : ''}
      ${ricevute.length ? h`<section><h2>Richieste da istruire</h2><ul class="elenco">${ricevute.map(rigaPratica)}</ul></section>` : ''}
      <section><h2>Da fare entro oggi</h2>${att.length ? h`<ul class="attivita">${att.map(rigaAttivita)}</ul>` : h`<p class="quieto">Niente in scadenza.</p>`}</section>
    </div>
    <div class="agenda">
      <section><h2>In agenda</h2>${impegni.length ? h`<ol class="giorno">${impegni.map((e) => rigaGiornata(e, concluso(e, g)))}</ol>` : h`<p class="quieto">Giornata libera.</p>`}</section>
      ${poi.length ? h`<section><h2>Prossimi giorni</h2>${poi.map(([d, l]) => h`<h3>${D.dataBreve(d, g)}</h3><ol class="giorno">${l.map(rigaGiornata)}</ol>`)}</section>` : ''}
    </div>
  </div>`;
}

/* ---------- Decisioni ---------- */
function cartaDecisione(d, breve) {
  breve = breve === true;
  const p = d.praticaId && trova('pratiche', d.praticaId), g = oggi();
  const stesso = p?.inizio && d.stato === 'attesa' ? giornata(p.inizio).filter((e) => e.pratica !== p.id) : [];
  const tardi = d.stato === 'attesa' && d.entro && d.entro <= g;
  return h`<article class="decisione ${d.stato}">
    <header><h3>${d.domanda}</h3>${d.stato === 'attesa' ? (d.entro ? h`<span class="etichetta ${tardi ? 'viva' : ''}">entro ${D.dataBreve(d.entro, g)}</span>` : '') : h`<span class="esito ${d.stato}">${d.inviataIl ? 'Inviata' : ESITI[d.stato]}</span>`}</header>
    ${d.proposta ? h`<p>${righe(d.proposta)}</p>` : ''}
    ${p ? h`<p class="contesto"><a href="#/pratica/${p.id}">${p.titolo}</a>${p.inizio ? h`, ${D.dataBreve(p.inizio, g)}${p.ora ? ` alle ${p.ora}` : ''}` : ''}${p.luogo ? `, ${p.luogo}` : ''}${p.compenso ? h`<br>${p.compenso}` : ''}${stesso.length ? h`<br>Stesso giorno: ${stesso.map((e) => (e.ora ? e.ora + ' ' : '') + e.titolo).join('; ')}` : ''}</p>` : ''}
    ${d.bozza ? h`${breve ? h`<p class="contesto">A ${d.bozza.a}: ${d.bozza.oggetto}</p>` : ''}<details class="leggi" id="l-${breve ? 'b' : ''}${d.id}" ${new Html(breve || d.inviataIl ? '' : 'open')}><summary>${breve ? 'Leggi la mail' : 'Testo della mail'}</summary><div class="lettera"><p><small>A</small> ${d.bozza.a}${d.bozza.cc ? h`<br><small>Cc</small> ${d.bozza.cc}` : ''}<br><small>Oggetto</small> ${d.bozza.oggetto}</p><p>${righe(d.bozza.testo)}</p>${d.bozza.allegati?.length ? h`<p class="contesto">${icona('paperclip')} ${d.bozza.allegati.map((x) => x.nome).join(', ')}</p>` : ''}</div></details>${d.inviataIl ? h`<p class="nota">Inviata ${momento(d.inviataIl)}${d.inviataDa ? ` da ${nome(d.inviataDa)}` : ''}.</p>` : d.attesaEntro ? h`<p class="nota">Dopo l’invio, risposta attesa entro ${D.dataBreve(d.attesaEntro, g)}.</p>` : ''}` : ''}
    ${d.risposta ? h`<blockquote>${righe(d.risposta)}</blockquote>` : ''}
    ${d.stato === 'attesa' && inUscita(d) ? h`<p class="nota">In partenza…</p>` : d.stato === 'attesa' && S.ruolo === 'titolare' ? h`
      <div class="risposte ${d.bozza ? 'quattro' : ''}">${d.bozza ? h`<button class="b si" data-az="approva" data-id="${d.id}" data-v="${d.aggiornatoIl}">Approva e invia</button><button class="b" data-az="riproponi" data-id="${d.id}">Correggi</button>` : h`<button class="b si" data-az="rispondi" data-id="${d.id}" data-v="si">Sì</button>`}<button class="b no" data-az="rispondi" data-id="${d.id}" data-v="no">No</button><button class="b" data-az="rispondi" data-id="${d.id}" data-v="parliamone">Parliamone</button></div>
      ${d.accetta && p && ['ricevuto', 'valutazione'].includes(p.stato) ? h`<p class="nota">Un sì accetta l’impegno, un no lo declina.</p>` : ''}<details class="leggi" id="dn-${d.id}"><summary>Aggiungi una nota alla risposta</summary><label class="muto" for="n-${d.id}">Nota</label><input id="n-${d.id}" data-tieni autocomplete="off" placeholder="Poi scelga la risposta"></details>` : ''}
    ${S.ruolo === 'assistente' && d.stato !== 'attesa' && !d.vista ? h`<div class="riga">${d.stato === 'parliamone' ? h`<button class="b" data-az="riproponi" data-id="${d.id}">Riproponi</button>` : ''}<button class="b" data-az="vista" data-id="${d.id}">Ho visto</button></div>` : ''}
    ${S.ruolo === 'assistente' && d.stato === 'attesa' && !inUscita(d) ? h`<div class="riga">${d.bozza && inviaDaSola() ? h`<button class="b primo" data-az="approva" data-id="${d.id}" data-v="${d.aggiornatoIl}">${icona('send')}Invia</button>` : ''}<button class="${d.bozza ? 'b' : 'testo'}" data-az="riproponi" data-id="${d.id}">${d.bozza ? 'Correggi' : 'Modifica la proposta'}</button><button class="testo" data-az="archivia" data-r="decisioni" data-id="${d.id}">Ritira</button></div>` : ''}
  </article>`;
}
function vDecisioni() {
  const t = vivi('decisioni'), sue = t.filter((d) => d.stato === 'attesa' && d.autonoma), a = t.filter((d) => d.stato === 'attesa' && !d.autonoma).sort((x, y) => (x.entro || '9999').localeCompare(y.entro || '9999'));
  const r = t.filter((d) => d.stato !== 'attesa').sort((x, y) => (y.decisaIl || '').localeCompare(x.decisaIl || ''));
  return h`${testa('Decisioni', a.length ? plurale(a.length, 'questione aperta', 'questioni aperte') : '', h`<button class="b primo" data-az="nuova-decisione">${icona('plus')}Nuova questione</button>`)}
  <div class="stretta">${a.length ? a.map((d) => cartaDecisione(d)) : vuoto('Nessuna questione in attesa.')}
  ${sue.length ? h`<h2>${S.ruolo === 'assistente' ? 'Mail da inviare' : `Mail che invia ${nome('assistente')}`}</h2>${sue.map((d) => cartaDecisione(d))}` : ''}
  ${r.length ? h`<h2>Già decise</h2>${r.slice(0, 40).map((d) => cartaDecisione(d))}` : ''}</div>`;
}
function opsAccetta(p) {
  const ops = [{ in: 'pratiche', id: p.id, dati: { stato: 'accettato' } }];
  if (!(S.dati.attivita || []).some((a) => a.praticaId === p.id && a.daLista)) {
    D.vociLista(S.dati.manuale || [], p.tipo).forEach((titolo) => ops.push({ in: 'attivita', id: nuovoId(), dati: { titolo, responsabile: 'assistente', stato: 'aperta', praticaId: p.id, daLista: true } }));
  }
  return ops;
}
async function rispondi(id, v) {
  const d = trova('decisioni', id), nota = $(`#n-${CSS.escape(id)}`)?.value.trim() || '', p = d.praticaId && trova('pratiche', d.praticaId);
  const tocca = d.accetta && p && ['ricevuto', 'valutazione'].includes(p.stato), prima = p?.stato;
  const ops = [{ in: 'decisioni', id, dati: { stato: v, risposta: nota, decisaIl: new Date().toISOString(), vista: false } }];
  if (tocca && v === 'si') ops.push(...opsAccetta(p));
  if (tocca && v === 'no') ops.push({ in: 'pratiche', id: p.id, dati: { stato: 'rifiutato' } });
  scrivi(ops, voce(`ha risposto ${ESITI[v].toLowerCase()}`, d.domanda, d.praticaId));
  const create = ops.filter((o) => o.in === 'attivita');
  avviso(create.length ? `Accettato: aggiunte ${plurale(create.length, 'attività', 'attività')} alla pratica.` : `Risposta registrata: ${ESITI[v].toLowerCase()}.`, {
    annulla: () => scrivi([{ in: 'decisioni', id, dati: { stato: 'attesa', risposta: d.risposta || '', decisaIl: '' } }, ...(tocca && v !== 'parliamone' ? [{ in: 'pratiche', id: p.id, dati: { stato: prima } }] : []), ...create.map((o) => ({ ...o, via: true }))], voce('ha annullato la risposta', d.domanda, d.praticaId)),
  });
  if (tocca && v === 'si' && p.eventoId && (google.pronto || daCampanaro())) setTimeout(() => agendaPratica(p.id, false), 7000);
}

/* ---------- Pratiche ---------- */
const FILTRI = { aperte: 'Aperte', concluse: 'Concluse', rifiutate: 'Rifiutate', tutte: 'Tutte' };
const aperteDi = (p) => vivi('attivita').filter((a) => a.praticaId === p.id && a.stato !== 'fatta');
const rigaPratica = (p) => {
  const n = aperteDi(p).length;
  return h`<li><a class="scheda" href="#/pratica/${p.id}"><strong>${p.titolo}</strong><span>${[p.inizio && D.dataBreve(p.inizio, oggi()), p.luogo].filter(Boolean).join(', ') || D.TIPI[p.tipo]}</span>
  ${p.committente ? h`<small>${p.committente}</small>` : ''}${n ? h`<small class="fili">${icona('list-checks')}${plurale(n, 'cosa da fare', 'cose da fare')}</small>` : ''}</a></li>`;
};
function vPratiche() {
  const q = S.cerca.toLowerCase(), tutte = vivi('pratiche').filter((p) => !q || [p.titolo, p.committente, p.contatto, p.luogo, p.note].join(' ').toLowerCase().includes(q));
  const ord = (a, b) => (a.inizio || '9999').localeCompare(b.inizio || '9999');
  const aperti = ['ricevuto', 'valutazione', 'accettato', 'confermato'];
  const l = S.filtroPratiche === 'concluse' ? tutte.filter((p) => p.stato === 'concluso') : S.filtroPratiche === 'rifiutate' ? tutte.filter((p) => p.stato === 'rifiutato') : tutte;
  const colonne = S.filtroPratiche === 'aperte';
  const codaRimborsi = tutte.filter((p) => p.stato === 'concluso' && aperteDi(p).length);
  return h`${testa('Pratiche', '', h`<button class="b primo" data-az="nuova-pratica">${icona('plus')}Nuova pratica</button>`)}
  <div class="strumenti"><div class="scelte" role="group" aria-label="Filtro">${Object.entries(FILTRI).map(([k, t]) => h`<button data-az="filtro-pratiche" data-v="${k}" aria-pressed="${String(S.filtroPratiche === k)}">${t}</button>`)}</div>
    <label class="cerca">${icona('search')}<span class="muto">Cerca nelle pratiche</span><input id="cerca" type="search" value="${S.cerca}" placeholder="Cerca" data-digita="cerca"></label></div>
  ${colonne ? h`<div class="colonne">${aperti.map((s) => { const x = l.filter((p) => p.stato === s).sort(ord); return h`<section class="${x.length ? '' : 'vuota'}"><h2>${D.STATI[s]}<b>${x.length || ''}</b></h2><ul class="elenco">${x.map(rigaPratica)}</ul></section>`; })}</div>
    ${codaRimborsi.length ? h`<h2>Concluse, con qualcosa da chiudere</h2><ul class="elenco griglia">${codaRimborsi.map(rigaPratica)}</ul>` : ''}`
  : l.length ? h`<ul class="elenco griglia">${l.sort((a, b) => ord(b, a)).map(rigaPratica)}</ul>` : vuoto('Nessuna pratica in questo elenco.')}`;
}
/* Che cosa manca adesso, e a chi tocca: una sola azione in evidenza. */
function prossimoPasso(p, dec, att) {
  if (p.archiviata) return '';
  const g = oggi(), pre = ['ricevuto', 'valutazione'].includes(p.stato), aperta = dec.find((d) => d.stato === 'attesa' && !d.autonoma && !d.bozza) || dec.find((d) => d.stato === 'attesa' && !d.autonoma), io = S.ruolo === 'titolare', fine = p.fine || p.inizio, passata = fine && fine < g, resta = att.filter((a) => a.stato !== 'fatta').length;
  const b = (az, t, i, extra = '') => h`<button class="b primo" data-az="${az}" data-id="${p.id}" ${new Html(extra)}>${icona(i)}${t}</button>`, stato = (s, t) => b('stato-pratica', t, 'check', `data-v="${s}"`);
  const cose = plurale(resta, 'cosa da fare', 'cose da fare');
  let v;
  if (p.stato === 'rifiutato') v = p.eventoId ? ['Rifiutata, ma l’evento è ancora in agenda.', b('togli-evento', 'Togli dall’agenda', 'calendar-days')] : ['Rifiutata. Se ha già risposto, si può archiviare.'];
  else if (pre && aperta) v = io ? [`${aperta.bozza ? `Aspetta la sua approvazione: mail a ${aperta.bozza.a}` : `Aspetta la sua risposta: ${aperta.domanda}`}`, h`<a class="b primo" href="#/decisioni">${icona('bell')}Vai alla decisione</a>`] : [`In attesa della risposta di ${nome('titolare')}.`];
  else if (pre) v = io ? ['Da valutare: la accetta?', h`${stato('accettato', 'Accetta')}<button class="b" data-az="stato-pratica" data-v="rifiutato" data-id="${p.id}">Rifiuta</button>`] : ['Raccolga i dati che mancano, poi chieda la decisione con una proposta.', b('nuova-decisione', 'Chiedi una decisione', 'bell')];
  else if (p.stato === 'concluso') v = !S.regoleVecchie && diPratica('spese', p.id).some((x) => x.rimborso === 'chiedere') ? ['Conclusa. Ci sono spese di cui chiedere il rimborso.', h`<a class="b primo" href="#/viaggi">${icona('banknote')}Vai ai rimborsi</a>`] : [resta ? `Conclusa. Restano ancora: ${cose}.` : 'Conclusa: non resta nulla da fare.'];
  else if (passata) v = [`La data è passata${resta ? `. Restano ancora: ${cose}` : ''}.`, stato('concluso', 'Segna come conclusa')];
  else if (p.inizio && !p.eventoId) v = ['Accettata, ma non è ancora in agenda.', b('crea-evento', 'Metti in agenda', 'calendar-days')];
  else if (p.eventoOpzione) v = ['Accettata: in agenda è ancora un’opzione.', b('conferma-evento', 'Conferma in agenda', 'calendar-days')];
  else v = [resta ? `${cose[0].toUpperCase()}${cose.slice(1)}${p.inizio ? `, prima di ${D.dataBreve(p.inizio, g)}` : ''}.` : p.inizio ? 'Tutto pronto.' : 'Nessuna cosa da fare in elenco.'];
  return h`<div class="passo"><span><small>Prossimo passo</small>${v[0]}</span>${v[1] ? h`<span class="riga">${v[1]}</span>` : ''}</div>`;
}
function vPratica() {
  const p = trova('pratiche', S.id);
  if (!p) return S.pronte.has('pratiche') ? vuoto('Questa pratica non esiste più.', h`<a class="b" href="#/pratiche">Torna alle pratiche</a>`) : h`<p class="quieto">Carico…</p>`;
  const g = oggi(), dec = vivi('decisioni').filter((d) => d.praticaId === p.id), att = vivi('attivita').filter((a) => a.praticaId === p.id);
  const file = vivi('file').filter((f) => f.praticaId === p.id), com = (S.dati.commenti || []).filter((c) => c.praticaId === p.id).sort((a, b) => a.creatoIl.localeCompare(b.creatoIl));
  const stesso = p.inizio ? giornata(p.inizio).filter((e) => e.pratica !== p.id) : [], verb = vivi('verbali').filter((x) => x.praticaId === p.id);
  const pre = ['ricevuto', 'valutazione'].includes(p.stato), posta = S.modo === 'condiviso' ? url(M.linkGmail(p, S.ruolo, config.titolare.email, mem.leggi('casella'))) : url(p.postaUrl);
  const quando = p.inizio ? `${D.dataLunga(p.inizio)}${p.fine && p.fine !== p.inizio ? ' – ' + D.dataLunga(p.fine) : ''}${p.ora ? `, ore ${p.ora}${p.oraFine ? '–' + p.oraFine : ''}` : ''}` : '';
  const dato = (i, t, v) => (v ? h`<div><dt>${icona(i)}${t}</dt><dd>${v}</dd></div>` : '');
  const nViaggio = S.regoleVecchie ? 0 : diPratica('tappe', p.id).length + diPratica('spese', p.id).length, SP = [['', 'Panoramica'], ...(S.regoleVecchie ? [] : [['viaggio', 'Viaggio e spese', nViaggio]]), ['file', verb.length ? 'File e verbali' : 'File', file.length + verb.length + (p.cartellaUrl ? 1 : 0)], ['storia', 'Storia']];
  const scheda = SP.some(([k]) => k === S.scheda) ? S.scheda : '';
  return h`<p class="ritorno"><a href="#/pratiche">${icona('arrow-left')}Pratiche</a></p>
  ${testa(p.titolo, [D.TIPI[p.tipo], p.committente].filter(Boolean).join(', '), h`<label class="muto" for="stato">Stato</label><select id="stato" data-cambia="stato" data-id="${p.id}">${D.statiPossibili(S.ruolo, p.stato).map((s) => h`<option value="${s}" ${new Html(s === p.stato ? 'selected' : '')}>${D.STATI[s]}</option>`)}</select><a class="b" href="#/dossier/${p.id}">${icona('file-text')}Dossier</a>${tendina('Altro', [
    h`<button data-az="modifica-pratica" data-id="${p.id}">${icona('pencil')}Modifica i dati</button>`,
    url(p.eventoUrl) ? h`<a href="${conMe(p.eventoUrl)}" target="_blank" rel="noopener" data-finestra="squilla-calendario">${icona('external-link')}Apri l’evento</a>` : '',
    p.inizio && p.eventoId ? h`<button data-az="aggiorna-evento" data-id="${p.id}">${icona('calendar-days')}Aggiorna in agenda</button>` : '',
    p.archiviata ? '' : h`<button data-az="archivia" data-r="pratiche" data-id="${p.id}">${icona('archive')}Archivia</button>`,
    S.ruolo === 'titolare' ? h`<button class="rosso" data-az="cancella-pratica" data-id="${p.id}">${icona('trash-2')}Cancella per sempre</button>` : ''])}`)}
  ${prossimoPasso(p, dec, att)}
  ${daSapere([vRichieste(p.id), h`${p.archiviata ? h`<div class="striscia"><span>Pratica archiviata.</span><button class="b" data-az="ripristina" data-id="${p.id}">Ripristina</button></div>` : ''}
  ${p.postaNuova ? h`<div class="striscia"><span>Nuova mail da ${p.postaNuovaDa || p.postaA}, ${momento(p.postaNuova)}.</span><button class="b" data-az="mail-letta" data-id="${p.id}">Segna come vista</button></div>` : ''}
  ${p.eventoId && p.eventoOpzione && !pre ? h`<div class="striscia"><span>${p.stato === 'rifiutato' ? 'L’opzione è ancora in agenda.' : 'In agenda è ancora un’opzione.'}</span><button class="b" data-az="${p.stato === 'rifiutato' ? 'togli-evento' : 'conferma-evento'}" data-id="${p.id}">${p.stato === 'rifiutato' ? 'Togli dall’agenda' : 'Conferma in agenda'}</button></div>` : ''}`])}
  ${schede(SP, scheda, `#/pratica/${p.id}`)}
  ${scheda === 'viaggio' ? h`<div class="stretta">${vViaggioPratica(p)}</div>` : scheda === 'file' ? h`<div class="stretta"><section><h2>File</h2><ul class="file">${url(p.cartellaUrl) ? h`<li><a href="${url(p.cartellaUrl)}" target="_blank" rel="noopener">${icona('folder-open')}Cartella in Drive</a></li>` : ''}${file.map((f) => h`<li><a href="${url(f.url) || '#'}" target="_blank" rel="noopener">${icona('link')}${f.nome}</a><button class="nudo" data-az="archivia" data-r="file" data-id="${f.id}" aria-label="Togli ${f.nome}">${icona('x')}</button></li>`)}</ul>
        <div class="riga">${p.cartellaId || daCampanaro() ? h`<label class="b">${icona('upload')}Carica<input type="file" class="muto" multiple data-cambia="carica" data-id="${p.id}"></label>` : ''}${p.cartellaId ? '' : h`<button class="b" data-az="crea-cartella" data-id="${p.id}">${icona('folder-open')}Crea la cartella</button>`}<button class="b" data-az="nuovo-link" data-id="${p.id}">${icona('link')}Aggiungi un collegamento</button></div></section>
      ${verb.length ? h`<section><h2>Verbali</h2><ul class="elenco">${verb.map(rigaVerbale)}</ul></section>` : ''}</div>` : scheda === 'storia' ? h`<div class="stretta"><section><h2 class="muto">Storia</h2><ul class="storia">${(S.dati.registro || []).filter((r) => r.rif === p.id).sort((a, b) => b.quando.localeCompare(a.quando)).slice(0, 60).map((r) => h`<li><small>${momento(r.quando)}</small> ${nome(r.chi)} ${r.azione}</li>`)}</ul></section></div>` : h`<div class="pratica">
    <div>
      <section class="carta"><dl>${dato('calendar-days', 'Quando', quando)}${dato('map-pin', 'Dove', p.luogo)}${dato('user', 'Committente', p.committente)}${dato('mail', 'Contatto', p.contatto)}${dato('banknote', 'Compenso', p.compenso)}</dl>
        ${stesso.length ? h`<p class="contesto">Stesso giorno: ${stesso.map((e) => (e.ora ? e.ora + ' ' : '') + e.titolo).join('; ')}</p>` : ''}
        ${p.note ? h`<p>${righe(p.note)}</p>` : ''}
        <div class="riga"><button class="b" data-az="nuova-risposta" data-id="${p.id}">${icona('mail')}${p.postaThread ? 'Rispondi' : 'Scrivi una mail'}</button>
        ${p.inizio && !p.eventoId && p.stato !== 'rifiutato' ? h`<button class="b" data-az="crea-evento" data-id="${p.id}">${icona('calendar-days')}${pre ? 'Segna un’opzione' : 'Metti in agenda'}</button>` : ''}
        ${tendina('Mail', [posta ? h`<a href="${posta}" target="_blank" rel="noopener">${icona('external-link')}Apri in Gmail</a>` : p.postaThread && S.ruolo === 'assistente' && S.modo === 'condiviso' ? h`<a href="#/impostazioni/posta">${icona('settings')}Indichi la casella delegata</a>` : '', geminiAttivo() ? h`<button data-az="gemini-risposta" data-id="${p.id}">${icona('pencil')}Bozza con ${motore()}</button>` : '', p.postaThread && traduce() ? h`<button data-az="traduci-mail" data-id="${p.id}">${icona('languages')}Traduci la mail</button>` : ''])}</div></section>
      <section><h2>Decisioni</h2>${dec.map((d) => cartaDecisione(d))}<button class="b" data-az="nuova-decisione" data-id="${p.id}">${icona('bell')}${S.ruolo === 'assistente' ? 'Chiedi una decisione' : 'Aggiungi una questione'}</button></section>
      <section><h2>Da fare</h2><ul class="attivita">${att.sort((a, b) => (a.stato === 'fatta') - (b.stato === 'fatta') || D.ordineAttivita(a, b)).map(rigaAttivita)}</ul>
        <form class="veloce" data-invio="veloce" data-id="${p.id}"><label class="muto" for="va-${p.id}">Nuova attività</label>${icona('plus')}<input id="va-${p.id}" name="riga" data-tieni autocomplete="off" placeholder="Aggiungi, per esempio: abstract entro venerdì"><button class="b">Aggiungi</button></form></section>
    </div>
    <div>
      <section><h2>Scambi</h2><ol class="scambi">${com.map((c) => h`<li class="${c.creatoDa === S.ruolo ? 'mio' : ''}"><small>${nome(c.creatoDa)}, ${momento(c.creatoIl)}</small><p>${righe(c.testo)}</p></li>`)}</ol>
        <form data-invio="commento" data-id="${p.id}"><label class="muto" for="c-${p.id}">Scrivi</label><textarea id="c-${p.id}" name="testo" data-tieni rows="2" required placeholder="Scrivi a ${nome(altro())}"></textarea><button class="b">Invia</button></form></section>
      ${S.ruolo === 'titolare' ? h`<section class="riservata"><h2>${icona('lock')}Solo mie</h2><form data-invio="riservata" data-id="${p.id}"><label class="muto" for="r-${p.id}">Nota riservata</label><textarea id="r-${p.id}" name="testo" data-tieni rows="3" placeholder="${nome('assistente')} non vede questa nota">${trova('riservate', p.id)?.testo || ''}</textarea><button class="b">Salva la nota</button></form></section>` : ''}
    </div>
  </div>`}`;
}
const momento = (s) => { const d = new Date(s), g = D.iso(d); return `${D.dataBreve(g, oggi())}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

async function agendaPratica(id, opzione) {
  const p = trova('pratiche', id);
  if (daCampanaro()) return chiediEvento('pratiche', id, Google.corpoEvento(p, opzione), opzione);
  const e = await conGoogle(() => google.salvaEvento(calendarioDi(p), p, opzione));
  if (!e) return;
  await Promise.race([scrivi([{ in: 'pratiche', id, dati: { eventoId: e.id, eventoUrl: e.htmlLink, eventoOpzione: opzione, eventoDi: p.eventoId ? p.eventoDi || 'titolare' : S.ruolo } }], voce(opzione ? 'ha segnato un’opzione in agenda' : p.eventoId ? 'ha aggiornato l’agenda' : 'ha messo in agenda', p.titolo, id)), new Promise((r) => setTimeout(r, 1500))]);
  avviso(opzione ? 'Opzione segnata in agenda.' : 'Agenda aggiornata.'); caricaAgenda();
}
function cambiaStato(id, stato) {
  const p = trova('pratiche', id), prima = p.stato;
  const ops = stato === 'accettato' && ['ricevuto', 'valutazione', 'rifiutato'].includes(prima) ? opsAccetta(p) : [{ in: 'pratiche', id, dati: { stato } }];
  scrivi(ops, voce(`ha portato a “${D.STATI[stato]}”`, p.titolo, id));
  const create = ops.filter((o) => o.in === 'attivita'), n = aperteDi(p).length;
  if (create.length) avviso(`Aggiunte ${plurale(create.length, 'attività', 'attività')} dalla lista tipo.`);
  else if (stato === 'concluso' && n) avviso(`Pratica conclusa, con ${plurale(n, 'cosa ancora aperta', 'cose ancora aperte')}.`);
}

/* ---------- verbali di Meet ---------- */
const motore = () => stato()?.motore || 'Gemini';
const geminiAttivo = () => !!stato()?.gemini && campanaroVivo();
const verbaliNuovi = () => vivi('verbali').filter((v) => v.stato === 'nuovo').sort((a, b) => b.data.localeCompare(a.data));
const rigaVerbale = (v) => h`<li><a class="scheda" href="#/verbale/${v.id}"><strong>${v.titolo}</strong><span>${D.dataBreve(v.data, oggi())}${v.stato === 'nuovo' && v.passi?.length ? `, ${plurale(v.passi.length, 'azione proposta', 'azioni proposte')}` : ''}</span>${S.ruolo === 'titolare' ? h`<small>${v.condiviso ? `Condiviso con ${nome('assistente')}` : 'Lo vede solo lei'}</small>` : ''}</a></li>`;
function vVerbali() {
  const v = vivi('verbali').sort((a, b) => b.data.localeCompare(a.data)), n = v.filter((x) => x.stato === 'nuovo'), f = v.filter((x) => x.stato !== 'nuovo');
  return h`${testa('Verbali', S.ruolo === 'titolare' ? 'Gli appunti che Gemini prende nelle riunioni di Meet. Restano riservati finché non li condivide.' : `Gli appunti delle riunioni che ${nome('titolare')} ha condiviso.`)}
  ${n.length ? h`<h2>Da guardare</h2><ul class="elenco griglia">${n.map(rigaVerbale)}</ul>` : ''}${f.length ? h`<h2>Già visti</h2><ul class="elenco griglia">${f.map(rigaVerbale)}</ul>` : ''}
  ${v.length ? '' : vuoto(S.ruolo === 'titolare' ? 'Ancora nessun verbale. Arrivano da soli quando in Meet si attiva “Prendi appunti per me”.' : 'Nessun verbale condiviso.')}`;
}
function vVerbale() {
  const v = trova('verbali', S.id), mio = S.ruolo === 'titolare';
  if (!v) return S.pronte.has('verbali') ? vuoto('Questo verbale non è disponibile.', h`<a class="b" href="#/verbali">Torna ai verbali</a>`) : h`<p class="quieto">Carico…</p>`;
  const r = (S.dati.richieste || []).filter((x) => x.tipo === 'verbale' && x.verbaleId === v.id).sort((a, b) => b.creatoIl.localeCompare(a.creatoIl))[0];
  const passi = r?.stato === 'fatta' ? r.esito.passi : v.passi || [], k = r?.stato === 'fatta' ? r.id : v.id;
  return h`<p class="ritorno"><a href="#/verbali">${icona('arrow-left')}Verbali</a></p>
  ${testa(v.titolo, D.dataLunga(v.data), h`${url(v.url) ? h`<a class="b" href="${url(v.url)}" target="_blank" rel="noopener">${icona('external-link')}Apri in Drive</a>` : ''}${mio ? h`<button class="b" data-az="condividi-verbale" data-id="${v.id}">${v.condiviso ? 'Togli la condivisione' : `Condividi con ${nome('assistente')}`}</button>` : ''}`)}
  <div class="stretta">${v.stato !== 'nuovo' ? h`<p class="quieto">Verbale già lavorato. Il testo completo resta in Drive.</p>` : h`
    <section class="carta"><h2>Azioni proposte</h2>
      ${r?.stato === 'attesa' ? h`<p class="nota">${motore()} sta leggendo gli appunti: di solito basta un minuto.</p>` : r?.stato === 'errore' ? h`<p class="nota rosso">${r.errore}</p>` : r?.stato === 'fatta' ? h`<p class="nota">Elenco ricavato da ${motore()}: lo controlli prima di confermare.</p>` : ''}
      <form data-invio="verbale" data-id="${v.id}" data-r="${r?.stato === 'fatta' ? r.id : ''}">
      ${passi.length ? h`<ul class="proposte">${passi.map((x, i) => h`<li><input type="checkbox" name="si${i}" id="k${k}${i}" data-tieni checked aria-label="Crea questa attività"><div><input name="t${i}" id="t${k}${i}" data-tieni value="${x.testo}" aria-label="Attività"><div class="due"><select name="r${i}" id="r${k}${i}" data-tieni aria-label="Responsabile">${opzioni(persone(), x.responsabile)}</select><input type="date" name="d${i}" id="d${k}${i}" data-tieni value="${x.scadenza}" aria-label="Scadenza"></div></div></li>`)}</ul>` : h`<p class="quieto">Negli appunti non ho riconosciuto azioni già elencate.</p>`}
      <label>Pratica<select name="praticaId" id="p${v.id}" data-tieni>${opzioni(elencoPratiche(), v.praticaId)}</select></label>
      <div class="riga"><button class="b primo">${passi.length ? 'Crea le attività scelte' : 'Segna come visto'}</button>${passi.length ? h`<button type="button" class="b" data-az="chiudi-verbale" data-id="${v.id}">Chiudi senza creare</button>` : ''}${geminiAttivo() && v.testo && r?.stato !== 'attesa' ? h`<button type="button" class="b" data-az="gemini-verbale" data-id="${v.id}">Rileggi con ${motore()}</button>` : ''}</div></form></section>
    ${v.testo ? h`<details open><summary>Gli appunti</summary><div class="appunti">${righe(v.testo.replace(/^#+\s*/gm, '').replace(/\*\*/g, '').replace(/\\([[\]\-.*_])/g, '$1'))}</div></details>` : ''}`}
    ${mio ? h`<p><button class="testo rosso" data-az="cancella-verbale" data-id="${v.id}">Cancella da Squilla</button></p>` : ''}</div>`;
}
function chiudiVerbale(id, scelti, praticaId) {
  const v = trova('verbali', id), ops = scelti.map((x) => ({ in: 'attivita', id: nuovoId(), dati: { titolo: x.testo, responsabile: x.responsabile, scadenza: x.scadenza, stato: 'aperta', praticaId } }));
  ops.push({ in: 'verbali', id, dati: { stato: 'chiuso', testo: '', passi: [], praticaId } });
  (S.dati.richieste || []).filter((r) => r.verbaleId === id).forEach((r) => ops.push({ in: 'richieste', id: r.id, via: true }));
  const perAltro = scelti.filter((x) => x.responsabile !== S.ruolo).length, n = (k) => `${plurale(k, 'attività', 'attività')} da una riunione`;
  scrivi(ops, perAltro ? voce(`ha affidato a ${nome(altro())}`, n(perAltro), praticaId) : scelti.length ? voce('ha aggiunto', n(scelti.length), praticaId) : null);
  avviso(scelti.length ? `Create ${plurale(scelti.length, 'attività', 'attività')}.` : 'Verbale chiuso.'); location.hash = praticaId ? `#/pratica/${praticaId}` : '#/verbali';
}

/* ---------- Gemini: la richiesta passa dal campanaro, il risultato torna qui da confermare ---------- */
const DI_SERVIZIO = { invio: 'la mail', copia: 'la copia di sicurezza', ripristino: 'il ripristino', allegati: 'l’elenco degli allegati', evento: 'l’agenda', cartella: 'la cartella', carica: 'il caricamento', pezzo: '' };
/* Lo script in funzione è almeno di questa versione? */
const scriptDa = (v) => S.modo === 'prova' || (campanaroVivo() && !piuNuova(v, stato()?.versione || ''));
const impostazioni = () => trova('servizio', 'impostazioni') || {};
const inviaDaSola = () => S.ruolo === 'titolare' || (scriptDa('0.6.0') && impostazioni().invioDiretto !== false);
const inUscita = (d) => S.inPartenza.has(d.id) || (S.dati.richieste || []).some((r) => r.tipo === 'invio' && r.decisioneId === d.id && ['attesa', 'inviando'].includes(r.stato));
/* Agenda e Drive passano dal campanaro, che ha un permesso stabile. Il browser resta la seconda strada. */
const daCampanaro = () => S.modo === 'condiviso' && scriptDa('0.6.2');
const attese = new Map();
function servizioFinito(r) {
  const chi = attese.get(r.id); if (chi) { attese.delete(r.id); chi(r.stato === 'fatta' ? r.esito : null); }
  if (r.stato === 'errore') return squillo(r.tipo === 'invio' ? `La mail non è partita. ${r.errore}` : r.errore, r.tipo === 'invio' ? '#/decisioni' : '#/oggi');
  avviso(r.esito?.testo || 'Fatto.'); scarta(r.id);
}
const chiediEvento = (raccolta, rif, corpo, opzione) => chiediServizio({ tipo: 'evento', raccolta, rif, azione: corpo ? 'metti' : 'togli', corpo: corpo ? JSON.stringify(corpo) : '', opzione: !!opzione }, corpo ? 'L’evento arriva in agenda entro un minuto.' : 'L’evento sparisce dall’agenda entro un minuto.');
/* Il file viaggia a pezzi nell'archivio; lo script lo ricompone in Drive e cancella i pezzi. */
async function mandaFile(praticaId, file, nomeFile, spesaId) {
  const dati = await new Promise((si, no) => { const l = new FileReader(); l.onload = () => si(String(l.result).split(',')[1] || ''); l.onerror = no; l.readAsDataURL(file); });
  if (!dati) { avviso('Il file è vuoto.', { errore: true }); return null; }
  const id = nuovoId(), pezzi = dati.match(/.{1,700000}/g);
  avviso('Carico il file: di solito basta un minuto.');
  for (let i = 0; i < pezzi.length; i += 1) await scrivi([{ in: 'richieste', id: nuovoId(), dati: { tipo: 'pezzo', per: id, n: i, testo: pezzi[i], di: S.ruolo, stato: 'attesa' } }]);
  const fine = new Promise((si) => { attese.set(id, si); });
  scrivi([{ in: 'richieste', id, dati: { tipo: 'carica', praticaId, nome: nomeFile, mime: file.type, pezzi: pezzi.length, spesaId: spesaId || '', di: S.ruolo, stato: 'attesa' } }]);
  return fine;
}
function chiediServizio(dati, detto, id = nuovoId()) { scrivi([{ in: 'richieste', id, dati: { ...dati, di: S.ruolo, stato: 'attesa' } }]); avviso(detto); }
function chiedi(dati) {
  const id = nuovoId();
  scrivi([{ in: 'richieste', id, dati: { ...dati, di: S.ruolo, stato: 'attesa' } }]);
  avviso(`Richiesta inviata a ${motore()}. Di solito basta un minuto: può continuare a lavorare.`);
  if (S.modo === 'prova') setTimeout(() => { if (trova('richieste', id)) archivio.scrivi([{ in: 'richieste', id, dati: { stato: 'fatta', testo: '', esito: geminiFinto(dati) } }]); }, 1800);
  return id;
}
const scarta = (id) => scrivi([{ in: 'richieste', id, via: true }]);
function vRichieste(praticaId) {
  const errori = (S.dati.richieste || []).filter((r) => r.tipo !== 'pezzo' && DI_SERVIZIO[r.tipo] && r.stato !== 'inviando' && (r.tipo !== 'invio' || r.stato === 'errore' || Date.now() - new Date(r.creatoIl) > 3e5) && (!praticaId || r.praticaId === praticaId));
  const servizio = errori.map((r) => h`<div class="striscia"><span>${r.stato === 'errore' ? (r.tipo === 'invio' ? `La mail non è partita. ${r.errore}` : `Non riuscito, ${DI_SERVIZIO[r.tipo]}: ${r.errore}`) : r.stato === 'fatta' ? r.esito?.testo : r.tipo === 'invio' ? 'Una mail aspetta ancora di partire: controlli che il campanaro sia al lavoro.' : `In corso: ${DI_SERVIZIO[r.tipo]}…`}</span><span class="riga">${r.tipo === 'invio' && r.stato === 'errore' ? h`<a class="b" href="#/decisioni">Apri la bozza</a>` : ''}${r.stato === 'attesa' && r.tipo !== 'invio' ? '' : h`<button class="testo" data-az="scarta-esito" data-id="${r.id}">${r.stato === 'attesa' ? 'Non inviare' : 'Chiudi'}</button>`}</span></div>`);
  const l = (S.dati.richieste || []).filter((r) => r.tipo !== 'verbale' && !DI_SERVIZIO[r.tipo] && r.tipo !== 'pezzo' && r.id !== S.traduzione?.id && (!praticaId || r.praticaId === praticaId)).sort((a, b) => b.creatoIl.localeCompare(a.creatoIl)), che = { invito: 'la pratica dal testo', risposta: 'la bozza di mail', viaggio: 'le tappe del viaggio', traduci: 'la traduzione' };
  return h`${servizio}${l.map((r) => h`<div class="striscia"><span>${r.stato === 'attesa' ? (Date.now() - new Date(r.creatoIl) > 6e5 ? `${motore()} non risponde da dieci minuti. Controlli il campanaro in Impostazioni.` : `${motore()} sta preparando ${che[r.tipo]}…`) : r.stato === 'errore' ? `${motore()} non è riuscito: ${r.errore}` : `${motore()} ha preparato ${che[r.tipo]}, da controllare.`}</span><span class="riga">${r.stato === 'fatta' ? h`<button class="b" data-az="apri-esito" data-id="${r.id}">Apri</button>` : ''}<button class="testo" data-az="scarta-esito" data-id="${r.id}">${r.stato === 'errore' ? 'Chiudi' : 'Scarta'}</button></span></div>`)}`;
}

/* ---------- Viaggi, spese e rimborsi ---------- */
const ICONE_TAPPA = { treno: 'train-front', volo: 'plane', auto: 'car', alloggio: 'bed', altro: 'map-pin' };
const viaggiAttivi = () => !S.regoleVecchie;
/* Le tappe da una prenotazione chiedono allo script della 0.5.0. */
const leggePrenotazioni = () => geminiAttivo() && (S.modo === 'prova' || !piuNuova('0.5.0', stato()?.versione || ''));
const diPratica = (r, id) => vivi(r).filter((x) => x.praticaId === id);
function rigaTappa(t) {
  const f = t.dataFine && t.dataFine > t.data, casa = t.mezzo === 'alloggio', fusi = t.fusoDa && t.fusoA && t.fusoDa !== t.fusoA;
  const quando = casa ? `dal ${D.dataBreve(t.data)}${f ? ` al ${D.dataBreve(t.dataFine)}` : ''}` : `${D.dataLunga(t.data)}${t.ora ? `, ${t.ora}` : ''}${t.oraFine ? `–${t.oraFine}${f ? `, arrivo ${D.dataLunga(t.dataFine)}` : ''}${fusi ? ' (ore locali)' : ''}` : ''}`;
  return h`<li class="tappa">${icona(ICONE_TAPPA[t.mezzo] || 'map-pin')}<button class="cosa" data-az="modifica-tappa" data-id="${t.id}"><span>${V.titoloTappa(t)}</span><small><b>${quando}</b>${t.codice ? h`<b>codice ${t.codice}</b>` : ''}${t.nota ? h`<b>${t.nota}</b>` : ''}</small></button>
    ${t.data >= oggi() || t.eventoId ? h`<button class="nudo ${t.eventoId ? 'fatto' : ''}" data-az="tappa-agenda" data-id="${t.id}" aria-label="${t.eventoId ? 'Aggiorna in agenda' : 'Metti in agenda'}: ${V.titoloTappa(t)}" title="${t.eventoId ? 'In agenda. Prema per aggiornare' : 'Metti in agenda'}">${icona(t.eventoId ? 'check' : 'calendar-days')}</button>` : ''}</li>`;
}
function rigaSpesa(s) {
  const tardi = V.fermo(s, oggi());
  return h`<li class="tappa"><button class="cosa" data-az="modifica-spesa" data-id="${s.id}"><span>${s.titolo}</span><small><b>${D.dataBreve(s.data)}</b><b class="${tardi ? 'tardi' : ''}">${V.RIMBORSI[s.rimborso]}${s.rimborso === 'chiesto' && s.chiestoIl ? ` il ${D.dataBreve(s.chiestoIl)}` : ''}</b></small></button>
    ${url(s.ricevutaUrl) ? h`<a class="nudo" href="${url(s.ricevutaUrl)}" target="_blank" rel="noopener" aria-label="Ricevuta: ${s.titolo}" title="Apri la ricevuta">${icona('receipt-text')}</a>` : ''}<strong class="importo">${V.importo(s.importo, s.valuta)}</strong></li>`;
}
function vViaggioPratica(p) {
  if (!viaggiAttivi()) return '';
  const t = diPratica('tappe', p.id).sort(V.ordineTappe), s = diPratica('spese', p.id).sort((a, b) => a.data.localeCompare(b.data));
  return h`<section><h2>Viaggio</h2>${t.length ? h`<ul class="tappe">${t.map(rigaTappa)}</ul>` : ''}
      <div class="riga"><button class="b" data-az="nuova-tappa" data-id="${p.id}">${icona('plus')}Aggiungi una tappa</button>${leggePrenotazioni() ? h`<button class="b" data-az="gemini-viaggio" data-id="${p.id}">${icona('receipt-text')}Tappe da una prenotazione</button>` : ''}</div></section>
    <section><h2>Spese</h2>${s.length ? h`<ul class="tappe">${s.map(rigaSpesa)}</ul><p class="totale"><span>Totale</span><strong>${V.totali(s)}</strong></p>` : ''}
      <div class="riga"><button class="b" data-az="nuova-spesa" data-id="${p.id}">${icona('plus')}Aggiungi una spesa</button>${s.some((x) => ['chiedere', 'chiesto'].includes(x.rimborso)) ? h`<a class="b" href="#/viaggi">Gestisci i rimborsi</a>` : ''}</div></section>`;
}
const praticheVive = () => vivi('pratiche').filter((p) => p.stato !== 'rifiutato');
function rimborsi() {
  return [...new Set(vivi('spese').filter((s) => ['chiedere', 'chiesto'].includes(s.rimborso)).map((s) => s.praticaId))].map((id) => trova('pratiche', id)).filter(Boolean)
    .map((p) => ({ p, chiedere: diPratica('spese', p.id).filter((s) => s.rimborso === 'chiedere'), chiesto: diPratica('spese', p.id).filter((s) => s.rimborso === 'chiesto') }));
}
function strisciaRimborsi(g) {
  if (S.ruolo !== 'assistente' || !viaggiAttivi()) return '';
  const r = rimborsi(), n = r.filter((x) => x.chiedere.length && x.p.stato === 'concluso').length, lenti = r.filter((x) => x.chiesto.some((s) => V.fermo(s, g))).length;
  if (!n && !lenti) return '';
  return h`<div class="striscia"><span>Rimborsi: ${[n && `${n} da chiedere`, lenti && `${lenti} senza risposta da oltre ${V.ATTESA_RIMBORSO} giorni`].filter(Boolean).join(', ')}.</span><a class="b" href="#/viaggi">Apri</a></div>`;
}
function cartaRimborso({ p, chiedere, chiesto }) {
  const dal = chiesto.map((s) => s.chiestoIl).filter(Boolean).sort()[0], giorni = dal ? D.giorniFra(dal, oggi()) : null, tardi = chiesto.some((s) => V.fermo(s, oggi()));
  const parte = (l, testo, azioni) => (l.length ? h`<div class="rimborso"><p>${testo} <strong class="importo">${V.totali(l)}</strong> <small>${plurale(l.length, 'spesa', 'spese')}</small></p><div class="riga">${azioni}</div></div>` : '');
  return h`<section class="carta"><h3><a href="#/pratica/${p.id}/viaggio">${p.titolo}</a></h3>${p.committente ? h`<p class="contesto">${p.committente}</p>` : ''}
    ${parte(chiedere, 'Da chiedere:', h`<button class="b" data-az="mail-rimborso" data-id="${p.id}" data-v="chiedere">${icona('mail')}Prepara la richiesta</button><button class="b" data-az="segna-rimborso" data-id="${p.id}" data-v="chiesto">${icona('check')}Segna come chiesto</button>`)}
    ${parte(chiesto, giorni === null ? 'Chiesto:' : h`<span class="${tardi ? 'tardi' : ''}">Chiesto ${giorni === 0 ? 'oggi' : giorni === 1 ? 'ieri' : `da ${giorni} giorni`}:</span>`, h`<button class="b" data-az="segna-rimborso" data-id="${p.id}" data-v="ricevuto">${icona('check')}Segna come ricevuto</button><button class="b" data-az="mail-rimborso" data-id="${p.id}" data-v="chiesto">${icona('mail')}Prepara un sollecito</button>`)}</section>`;
}
function vViaggi() {
  const testata = testa('Viaggi', 'Itinerari, spese e rimborsi. Tappe e spese si aggiungono dalla pratica.', self.SQUILLA_PROVA || !vivi('spese').length ? '' : h`<button class="b" data-az="csv-spese">${icona('download')}Scarica le spese</button>`);
  if (!viaggiAttivi()) return h`${testata}${strisciaRegole() || vuoto('Questa sezione si attiva quando vengono pubblicate le nuove regole dell’archivio.')}`;
  const g = oggi(), v = V.viaggiDi(praticheVive(), vivi('tappe')), poi = v.filter((x) => x.a >= g), prima = v.filter((x) => x.a < g).reverse(), r = rimborsi();
  const carta = (x) => h`<section class="carta"><h3><a href="#/pratica/${x.p.id}/viaggio">${x.p.titolo}</a></h3><p class="contesto">${x.da <= g && x.a >= g ? 'In corso, ' : ''}${D.dataBreve(x.da)}${x.a !== x.da ? ` – ${D.dataBreve(x.a)}` : ''}${['ricevuto', 'valutazione'].includes(x.p.stato) ? ', da confermare' : ''}</p><ul class="tappe">${x.tappe.map(rigaTappa)}</ul></section>`;
  return h`${testata}<div class="pratica"><div><h2>Prossimi</h2>${poi.length ? poi.map(carta) : h`<p class="quieto">Nessun viaggio in programma.</p>`}
    ${prima.length ? h`<details><summary>Viaggi passati (${prima.length})</summary>${prima.slice(0, 20).map(carta)}</details>` : ''}</div>
    <div><h2>Rimborsi</h2>${r.length ? r.map(cartaRimborso) : h`<p class="quieto">Nessun rimborso aperto.</p>`}</div></div>`;
}
const fusi = () => { try { return Intl.supportedValuesOf('timeZone'); } catch { return []; } };
function finestraTappa(praticaId, t) {
  const qui = Intl.DateTimeFormat().resolvedOptions().timeZone, F = fusi(), altri = t?.fusoDa || t?.fusoA;
  finestra(t ? 'Tappa' : 'Nuova tappa', h`
    <div class="due"><label>Mezzo<select name="mezzo" autofocus>${opzioni(V.MEZZI, t?.mezzo || 'treno')}</select></label><label>Codice di prenotazione<input name="codice" autocomplete="off" value="${t?.codice}"></label></div>
    <div class="due" data-luoghi><label data-solo="tragitto">Da<input name="da" value="${t?.da}"></label><label><span data-nome="a">A</span><input name="a" required value="${t?.a}"></label></div>
    <div class="due"><label><span data-nome="data">Parte il</span><input type="date" name="data" required value="${t?.data || trova('pratiche', praticaId)?.inizio}"></label><label><span data-nome="ora">Alle</span><input type="time" name="ora" value="${t?.ora}"></label></div>
    <div class="due"><label><span data-nome="dataFine">Arriva il, se è un altro giorno</span><input type="date" name="dataFine" value="${t?.dataFine}"></label><label><span data-nome="oraFine">Alle</span><input type="time" name="oraFine" value="${t?.oraFine}"></label></div>
    <details data-solo="tragitto" ${new Html(altri ? 'open' : '')}><summary>Fusi orari diversi</summary><datalist id="fusi">${F.map((x) => h`<option value="${x}"></option>`)}</datalist><div class="due"><label>Alla partenza<input name="fusoDa" list="fusi" autocomplete="off" placeholder="${qui}" value="${t?.fusoDa}"></label><label>All’arrivo<input name="fusoA" list="fusi" autocomplete="off" placeholder="America/Los_Angeles" value="${t?.fusoA}"></label></div><p class="nota">Le ore restano quelle locali scritte sul biglietto. I fusi servono all’agenda.</p></details>
    <label>Nota<input name="nota" value="${t?.nota}" placeholder="Carrozza, posto, terminal"></label>
    ${t ? h`<button type="button" class="testo rosso" data-az="togli-tappa" data-id="${t.id}">Togli la tappa</button>` : ''}`, t ? 'Salva' : 'Aggiungi', (v, f) => {
    const no = (k, m) => { const d = f[k].closest('details'); if (d) d.open = true; f[k].setCustomValidity(m); f.reportValidity(); f[k].oninput = () => f[k].setCustomValidity(''); return false; };
    if (v.mezzo === 'alloggio') { v.da = ''; v.fusoDa = ''; v.fusoA = ''; }
    for (const k of ['fusoDa', 'fusoA']) if (v[k] && F.length && !F.includes(v[k])) return no(k, 'Scelga un fuso dall’elenco.');
    const stessoFuso = (v.fusoDa || qui) === (v.fusoA || v.fusoDa || qui);
    if (v.dataFine && v.dataFine < v.data && (stessoFuso || v.mezzo === 'alloggio')) return no('dataFine', 'L’arrivo precede la partenza.');
    if (v.mezzo !== 'alloggio' && stessoFuso && v.ora && v.oraFine && v.oraFine <= v.ora) { if (!v.dataFine) v.dataFine = D.piuGiorni(v.data, 1); else if (v.dataFine === v.data) return no('oraFine', 'L’arrivo precede la partenza.'); }
    const id = t?.id || nuovoId(), dati = { ...v, praticaId };
    scrivi([{ in: 'tappe', id, dati }], voce(t ? 'ha modificato la tappa' : 'ha aggiunto la tappa', V.titoloTappa(v), praticaId));
    if (t?.eventoId) tappaInAgenda({ ...t, ...dati, id });
    return true;
  });
  const f = $('form', FIN), nomi = { tragitto: { a: 'A', data: 'Parte il', ora: 'Alle', dataFine: 'Arriva il, se è un altro giorno', oraFine: 'Alle' }, casa: { a: 'Nome e indirizzo', data: 'Arrivo il', ora: 'Check-in dalle', dataFine: 'Partenza il', oraFine: 'Check-out entro le' } };
  const adatta = () => { const casa = f.mezzo.value === 'alloggio'; f.querySelectorAll('[data-solo=tragitto]').forEach((x) => { x.hidden = casa; }); f.querySelector('[data-luoghi]').classList.toggle('uno', casa); f.querySelectorAll('[data-nome]').forEach((x) => { x.textContent = nomi[casa ? 'casa' : 'tragitto'][x.dataset.nome]; }); };
  f.mezzo.onchange = adatta; adatta();
}
async function tappaInAgenda(t) {
  if (daCampanaro()) return chiediEvento('tappe', t.id, Google.corpoTappa(t, V.titoloTappa(t)));
  const e = await conGoogle(() => google.salvaEvento(calendarioDi(t), t, false, Google.corpoTappa(t, V.titoloTappa(t)))); if (!e) return;
  scrivi([{ in: 'tappe', id: t.id, dati: { eventoId: e.id, eventoDi: t.eventoId ? t.eventoDi || 'titolare' : S.ruolo } }], t.eventoId ? null : voce('ha messo in agenda', V.titoloTappa(t), t.praticaId));
  avviso('Agenda aggiornata.'); caricaAgenda();
}
function finestraSpesa(praticaId, s) {
  finestra(s ? 'Spesa' : 'Nuova spesa', h`
    <label>Che cosa<input name="titolo" required autofocus autocomplete="off" value="${s?.titolo}" placeholder="Taxi dall’aeroporto"></label>
    <div class="due"><label>Importo<input name="importo" required inputmode="decimal" autocomplete="off" value="${s ? (s.importo / 100).toFixed(2).replace('.', ',') : ''}" placeholder="45,90"></label><label>Valuta<select name="valuta">${opzioni(V.VALUTE, s?.valuta || 'EUR')}</select></label></div>
    <div class="due"><label>Data<input type="date" name="data" required value="${s?.data || oggi()}"></label><label>Tipo<select name="genere">${opzioni(V.SPESE, s?.genere || 'trasporto')}</select></label></div>
    <label>Rimborso<select name="rimborso">${opzioni(V.RIMBORSI, s?.rimborso || 'chiedere')}</select></label>
    <label>${s?.ricevutaUrl ? 'Sostituisci la ricevuta' : 'Ricevuta'}<input type="file" name="ricevuta" accept="image/*,application/pdf"><small>Foto o PDF. Va nella cartella della pratica in Drive.</small></label>
    ${s ? h`<button type="button" class="testo rosso" data-az="archivia" data-r="spese" data-id="${s.id}">Togli la spesa</button>` : ''}`, s ? 'Salva' : 'Aggiungi', (v, f) => {
    const n = V.leggiImporto(v.importo);
    if (!n) { f.importo.setCustomValidity('Scriva un importo, per esempio 45,90.'); f.reportValidity(); f.importo.oninput = () => f.importo.setCustomValidity(''); return false; }
    const id = s?.id || nuovoId(), { ricevuta, ...dati } = v; dati.importo = n; dati.praticaId = praticaId;
    if (v.rimborso === 'chiesto' && !s?.chiestoIl) dati.chiestoIl = oggi();
    if (v.rimborso === 'chiedere') dati.chiestoIl = '';
    dati.ricevutoIl = v.rimborso === 'ricevuto' ? s?.ricevutoIl || oggi() : '';
    scrivi([{ in: 'spese', id, dati }], voce(s ? 'ha modificato la spesa' : 'ha aggiunto la spesa', `${v.titolo}, ${V.importo(n, v.valuta)}`, praticaId));
    if (ricevuta?.size) caricaRicevuta(id, praticaId, ricevuta, `${v.data} ${v.titolo}`);
    return true;
  });
}
const PESO_CAMPANARO = 10e6; /* oltre, il file passa dal browser */
async function caricaRicevuta(id, praticaId, file, titolo) {
  const est = (file.name.match(/\.[a-z0-9]{2,5}$/i) || [''])[0], nomeFile = `Ricevuta ${titolo.replace(/[\\/:*?"<>|]/g, ' ')}${est}`;
  if (daCampanaro() && file.size <= PESO_CAMPANARO) return mandaFile(praticaId, file, nomeFile, id);
  const r = await caricaInPratica(praticaId, file, nomeFile);
  if (r) { scrivi([{ in: 'spese', id, dati: { ricevutaUrl: r.webViewLink } }]); avviso('Ricevuta caricata.'); }
}
function segnaRimborso(id, a) {
  const da = a === 'chiesto' ? 'chiedere' : 'chiesto', l = diPratica('spese', id).filter((s) => s.rimborso === da), p = trova('pratiche', id); if (!l.length) return;
  scrivi(l.map((s) => ({ in: 'spese', id: s.id, dati: { rimborso: a, ...(a === 'chiesto' ? { chiestoIl: oggi() } : { ricevutoIl: oggi() }) } })), voce(a === 'chiesto' ? 'ha chiesto il rimborso' : 'ha ricevuto il rimborso', `${p.titolo}, ${V.totali(l)}`, id));
  avviso(a === 'chiesto' ? 'Rimborsi segnati come chiesti.' : 'Rimborsi segnati come ricevuti.', { annulla: () => scrivi(l.map((s) => ({ in: 'spese', id: s.id, dati: { rimborso: da, chiestoIl: s.chiestoIl || '', ricevutoIl: '' } })), voce('ha annullato il passaggio del rimborso', p.titolo, id)) });
}
function mailRimborso(id, stato0) {
  const p = trova('pratiche', id), l = diPratica('spese', id).filter((s) => s.rimborso === stato0), firma = vivi('manuale').find((x) => x.categoria === 'firma')?.testo;
  finestraRisposta(id, null, M.riempi(V.testoRimborso(p, l, stato0 === 'chiesto', firma), p));
}

/* ---------- Dossier della vigilia ---------- */
function giorniDi(p) {
  const v = S.regoleVecchie ? null : V.viaggiDi([p], vivi('tappe'))[0], tutti = [p.inizio, p.fine, v?.da, v?.a].filter(Boolean).sort(); if (!tutti.length) return [];
  const l = []; for (let g = tutti[0]; g <= tutti[tutti.length - 1] && l.length < 14; g = D.piuGiorni(g, 1)) l.push(g); return l;
}
function strisciaVigilia(g) {
  const b = mem.leggi('briefingLetto') !== g && (S.dati.briefing || []).find((x) => x.data === g && x.per === S.ruolo), detti = new Set((b?.righe || []).map((r) => r.vai));
  const l = vivi('pratiche').filter((p) => ['accettato', 'confermato'].includes(p.stato)).map((p) => [p, giorniDi(p)]).filter(([p, d]) => d.length && d[0] <= D.piuGiorni(g, 1) && d[d.length - 1] >= g && !detti.has(`#/dossier/${p.id}`));
  return l.slice(0, 3).map(([p, d]) => h`<div class="striscia"><span>${d[0] > g ? 'Domani' : d[0] === g ? 'Oggi' : 'In corso'}: ${p.titolo}.</span><a class="b" href="#/dossier/${p.id}">${icona('file-text')}Apri il dossier</a></div>`);
}
function vDossier() {
  const p = trova('pratiche', S.id);
  if (!p) return S.pronte.has('pratiche') ? vuoto('Questa pratica non esiste più.', h`<a class="b" href="#/pratiche">Torna alle pratiche</a>`) : h`<p class="quieto">Carico…</p>`;
  const g = giorniDi(p), att = aperteDi(p).sort(D.ordineAttivita), file = vivi('file').filter((f) => f.praticaId === p.id && url(f.url)), dec = vivi('decisioni').filter((d) => d.praticaId === p.id && !d.bozza && ['si', 'no'].includes(d.stato));
  const tappe = S.regoleVecchie ? [] : diPratica('tappe', p.id).sort(V.ordineTappe), verb = vivi('verbali').filter((x) => x.praticaId === p.id && url(x.url)), dato = (t, v) => (v ? h`<div><dt>${t}</dt><dd>${v}</dd></div>` : '');
  const riga = (e) => h`<li><time>${e.ora || ''}${e.oraFine ? `–${e.oraFine}` : ''}</time><span>${e.pratica === p.id && !e.biglietto ? h`<strong>${e.titolo}</strong>` : e.titolo}${e.luogo ? h`<small>${e.luogo}</small>` : ''}</span></li>`;
  const alloggi = tappe.filter((t) => t.mezzo === 'alloggio'), tel = (s) => String(s || '').split(/(\+?\d[\d ./-]{6,}\d|[^\s,;<>]+@[^\s,;<>]+\.[a-z]{2,})/i).map((x, i) => (i % 2 ? h`<a href="${/@/.test(x) ? 'mailto:' + x : 'tel:' + x.replace(/[^\d+]/g, '')}">${x}</a>` : x));
  return h`<p class="ritorno"><a href="#/pratica/${p.id}">${icona('arrow-left')}Torna alla pratica</a></p>
  <article class="dossier">${testa(p.titolo, [D.TIPI[p.tipo], p.committente].filter(Boolean).join(', '), h`<button class="b primo" data-az="stampa">${icona('printer')}Stampa o salva in PDF</button>`)}
  <section class="carta"><dl>${dato('Quando', p.inizio && `${D.dataLunga(p.inizio)}${p.fine && p.fine !== p.inizio ? ` – ${D.dataLunga(p.fine)}` : ''}${p.ora ? `, ore ${p.ora}${p.oraFine ? `–${p.oraFine}` : ''}` : ''}`)}${dato('Dove', p.luogo && h`<a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.luogo)}" target="_blank" rel="noopener">${p.luogo}</a>`)}${dato('Contatto', p.contatto && tel(p.contatto))}${dato('Compenso', p.compenso)}</dl>${p.note ? h`<p>${tel(p.note).map((x) => (typeof x === 'string' ? righe(x) : x))}</p>` : ''}</section>
  ${g.length ? h`<section><h2>Programma</h2>${g.map((d) => { const l = giornata(d).sort((a, b) => (a.ora || '').localeCompare(b.ora || '')); return h`<div class="gg"><h3>${D.dataLunga(d)}</h3>${l.length ? h`<ol>${l.map(riga)}</ol>` : h`<p class="quieto">Niente in agenda.</p>`}</div>`; })}</section>` : ''}
  ${tappe.length ? h`<section><h2>Viaggio e alloggio</h2><ul class="bio">${tappe.map((t) => h`<li><strong>${V.titoloTappa(t)}</strong><br>${D.dataLunga(t.data)}${t.ora ? `, ${t.ora}` : ''}${t.oraFine || t.dataFine ? ` – ${[t.dataFine && t.dataFine !== t.data && D.dataLunga(t.dataFine), t.oraFine].filter(Boolean).join(', ')}` : ''}${t.codice ? h`<br>Codice <strong>${t.codice}</strong>` : ''}${t.nota ? h`<br>${t.nota}` : ''}${alloggi.includes(t) ? h`<br><a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(t.a)}" target="_blank" rel="noopener">Apri la mappa</a>` : ''}</li>`)}</ul></section>` : ''}
  ${dec.length ? h`<section><h2>Deciso</h2><ul class="bio">${dec.map((d) => h`<li>${d.domanda} <strong>${ESITI[d.stato]}</strong>${d.risposta ? `. ${d.risposta}` : ''}</li>`)}</ul></section>` : ''}
  ${att.length ? h`<section><h2>Ancora da fare</h2><ul class="bio">${att.map((a) => h`<li>${a.titolo} <small>${nome(a.responsabile)}${a.scadenza ? `, entro ${D.dataBreve(a.scadenza)}` : ''}</small></li>`)}</ul></section>` : ''}
  ${file.length || url(p.cartellaUrl) || verb.length ? h`<section><h2>File</h2><ul class="bio">${url(p.cartellaUrl) ? h`<li><a href="${url(p.cartellaUrl)}" target="_blank" rel="noopener">Cartella in Drive</a></li>` : ''}${file.map((f) => h`<li><a href="${url(f.url)}" target="_blank" rel="noopener">${f.nome}</a></li>`)}${verb.map((x) => h`<li><a href="${url(x.url)}" target="_blank" rel="noopener">Verbale: ${x.titolo}</a></li>`)}</ul></section>` : ''}
  <p class="nota">Preparato con Squilla il ${D.dataBreve(oggi())}${S.modo === 'condiviso' && !agenda() ? '. L’agenda di Google non era collegata: il programma contiene solo i dati di Squilla' : ''}.</p></article>`;
}

/* ---------- Traduzioni ---------- */
const traduce = () => geminiAttivo() && scriptDa('0.6.0');
const scegliLingua = (id, v) => h`<select name="lingua" id="${id}" aria-label="Lingua">${LINGUE.map((x) => h`<option ${new Html(x === v ? 'selected' : '')}>${x}</option>`)}</select>`;
function finestraTraduci(praticaId, pronto) {
  finestra(praticaId ? 'Traduci la mail' : 'Traduzione', h`<label>Traduci in${scegliLingua('lingua', mem.leggi('linguaLetta') || 'italiano')}</label>
    ${praticaId ? h`<p>${motore()} legge l’ultima mail ricevuta in questa pratica.</p><details><summary>Oppure incolli un altro testo</summary><textarea name="testo" rows="8" aria-label="Testo"></textarea></details>` : h`<label>Testo<textarea name="testo" rows="10" required autofocus>${pronto || ''}</textarea></label>`}
    <p class="nota">Il testo passa per ${motore()}. Squilla conserva solo la traduzione, finché non la scarta e al massimo per qualche giorno.</p>`, 'Traduci', (v) => { mem.scrivi('linguaLetta', v.lingua); chiedi({ tipo: 'traduci', lingua: v.lingua, testo: (v.testo || '').slice(0, 30000), praticaId: praticaId || '' }); });
}
function traduciBozza() {
  const f = $('form', FIN), t = f.testo.value.trim(); if (!t) return avviso('Scriva prima il testo.');
  mem.scrivi('linguaScritta', f.lingua.value); S.originale = f.testo.value;
  S.traduzione = { id: '', testo: f.testo.value, form: f }; S.traduzione.id = chiedi({ tipo: 'traduci', lingua: f.lingua.value, testo: t, praticaId: f.dataset.pratica || '' });
  $('#stato-traduzione').innerHTML = h`Traduco: di solito basta un minuto. Lasci aperta questa finestra.`; $('[data-az=traduci-bozza]', f).disabled = true;
}
/* Se nel frattempo la finestra è stata chiusa o il testo è cambiato, la traduzione si ritrova in Oggi. */
function traduzionePronta(r) {
  const t = S.traduzione, f = t.form, viva = FIN.open && FIN.contains(f); S.traduzione = null;
  if (!viva) { disegna(); return squillo(r.stato === 'errore' ? r.errore : 'La traduzione è pronta.', '#/oggi'); }
  const st = $('#stato-traduzione'); $('[data-az=traduci-bozza]', f).disabled = false;
  if (r.stato === 'errore') { st.innerHTML = h`<span class="rosso">${r.errore}</span>`; return scarta(r.id); }
  if (f.testo.value !== t.testo) { st.innerHTML = h`Il testo è cambiato mentre traducevo, quindi non l’ho sostituito: la traduzione è in Oggi.`; return disegna(); }
  f.testo.value = r.esito.testo; st.innerHTML = h`Tradotto${r.esito.lingua ? `, lingua di partenza: ${r.esito.lingua}` : ''}${r.esito.tagliato ? ', solo la prima parte' : ''}. <button type="button" class="testo" data-az="bozza-originale">Torna al testo di prima</button>`; scarta(r.id);
}

/* ---------- Cerca e comandi: un solo campo per trovare e per fare ---------- */
const liscio = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function indice() {
  const v = [], di = (gruppo, titolo, sotto, ic, cosa, parole = '') => v.push({ gruppo, titolo, sotto, ic, ...cosa, t: liscio(titolo), tutto: liscio(`${titolo} ${sotto} ${parole}`) });
  const az = (titolo, sotto, ic, a, parole) => di('Azioni', titolo, sotto, ic, { az: a }, parole);
  az('Nuova attività', '', 'list-checks', 'nuova-attivita', 'aggiungi crea compito'); az('Nuova pratica', '', 'folder-open', 'nuova-pratica', 'aggiungi crea invito'); az('Nuova mail', '', 'mail', 'nuova-mail', 'scrivi'); az(S.ruolo === 'assistente' ? 'Chiedi una decisione' : 'Nuova questione', '', 'bell', 'nuova-decisione', 'domanda');
  if (geminiAttivo()) az('Pratica da un testo', `${motore()} legge un invito`, 'mail', 'gemini-invito', 'ai intelligenza'); if (traduce()) az('Traduci un testo', '', 'languages', 'traduci-testo', 'traduzione lingua');
  az(menuRidotto() ? 'Allarga il menu' : 'Riduci il menu alle icone', tasto('B'), 'panel-left-close', 'menu', 'barra laterale');
  PAGINE.filter(([k]) => k !== 'calendario').forEach(([k, t, ic]) => di('Pagine', t, '', ic, { vai: `#/${k}` }));
  Object.entries(SCHEDE_IMPOSTAZIONI).filter(([k]) => k).forEach(([k, t]) => di('Pagine', t, 'Impostazioni', 'settings', { vai: `#/impostazioni/${k}` }, { posta: 'allegati firma invio calendario condivisa', campanaro: 'script chiave claude gemini briefing', dati: 'copia di sicurezza ripristina protezione dispositivi codice' }[k]));
  [...vivi('pratiche')].sort((a, b) => (b.aggiornatoIl || '').localeCompare(a.aggiornatoIl || '')).forEach((p) => di('Pratiche', p.titolo, [D.STATI[p.stato], p.inizio && D.dataBreve(p.inizio, oggi()), p.luogo].filter(Boolean).join(', '), 'folder-open', { vai: `#/pratica/${p.id}` }, `${p.committente} ${p.contatto} ${p.note}`));
  vivi('attivita').filter((a) => a.stato !== 'fatta').forEach((a) => di('Attività', a.titolo, a.scadenza ? D.dataBreve(a.scadenza, oggi()) : '', 'list-checks', { fai: () => finestraAttivita(trova('attivita', a.id)) }, a.attesaDi));
  vivi('manuale').forEach((m) => di('Manuale', m.titolo, D.CATEGORIE[m.categoria], 'book-open', { fai: () => finestraVoce(trova('manuale', m.id)) }, m.testo));
  vivi('file').forEach((f) => { if (url(f.url)) di('File', f.nome, trova('pratiche', f.praticaId)?.titolo || '', 'link', { fai: () => open(url(f.url), '_blank', 'noopener') }); });
  return v;
}
function trovati(v, q) {
  const p = liscio(q).split(/\s+/).filter(Boolean);
  if (!p.length) return [...v.filter((x) => x.gruppo === 'Pratiche').slice(0, 4), ...v.filter((x) => x.gruppo === 'Azioni').slice(0, 5), ...v.filter((x) => x.gruppo === 'Pagine').slice(0, 11)];
  const voto = (x) => (x.t.startsWith(p[0]) ? 0 : p.every((w) => x.t.includes(w)) ? 1 : 2), l = v.filter((x) => p.every((w) => x.tutto.includes(w))).map((x) => [voto(x), x]), gruppi = new Map();
  l.forEach(([n, x]) => gruppi.set(x.gruppo, Math.min(gruppi.get(x.gruppo) ?? 9, n)));
  return l.sort((a, b) => gruppi.get(a[1].gruppo) - gruppi.get(b[1].gruppo) || a[1].gruppo.localeCompare(b[1].gruppo) || a[0] - b[0]).slice(0, 30).map(([, x]) => x);
}
function finestraCerca() {
  const v = indice(); let l = [], k = 0;
  FIN.innerHTML = h`<div class="cerca-tutto"><div class="campo">${icona('search')}<input id="cerca-tutto" type="search" autocomplete="off" role="combobox" aria-expanded="true" aria-controls="esiti" aria-label="Cerca pratiche, attività, testi, oppure un comando" placeholder="Cerca una pratica, un’attività, un comando"><button class="nudo" data-chiudi aria-label="Chiudi">${icona('x')}</button></div><div id="esiti" role="listbox" aria-label="Risultati"></div><p class="tasti"><kbd>↑</kbd> <kbd>↓</kbd> per scegliere, <kbd>Invio</kbd> per aprire, <kbd>Esc</kbd> per chiudere</p></div>`;
  const campo = $('#cerca-tutto'), box = $('#esiti');
  const segna = (muovi) => { box.querySelectorAll('[role=option]').forEach((o, i) => { o.setAttribute('aria-selected', String(i === k)); if (i === k) { campo.setAttribute('aria-activedescendant', o.id); if (muovi) o.scrollIntoView({ block: 'nearest' }); } }); };
  const mostra = () => {
    l = trovati(v, campo.value); k = 0; let g = '';
    box.innerHTML = l.length ? h`${l.map((x, i) => { const t = x.gruppo !== g ? h`<p class="gr" role="presentation">${campo.value.trim() || x.gruppo !== 'Pratiche' ? x.gruppo : 'Pratiche recenti'}</p>` : ''; g = x.gruppo; return h`${t}<div role="option" id="es${i}" data-i="${i}">${icona(x.ic)}<span>${x.titolo}</span><small>${x.sotto}</small></div>`; })}` : h`<p class="quieto">Nessun risultato per “${campo.value}”.</p>`;
    segna();
  };
  const fai = (x) => { if (!x) return; FIN.close(); if (x.vai) location.hash = x.vai; else if (x.az) AZIONI[x.az]({ dataset: {} }); else x.fai(); };
  campo.oninput = mostra;
  campo.onkeydown = (e) => { if (e.key === 'Escape') { e.preventDefault(); FIN.close(); } else if (['ArrowDown', 'ArrowUp'].includes(e.key) && l.length) { e.preventDefault(); k = (k + (e.key === 'ArrowDown' ? 1 : l.length - 1)) % l.length; segna(true); } else if (e.key === 'Enter') { e.preventDefault(); fai(l[k]); } };
  box.onclick = (e) => { const o = e.target.closest('[data-i]'); if (o) fai(l[+o.dataset.i]); };
  box.onmousemove = (e) => { const o = e.target.closest('[data-i]'); if (o && +o.dataset.i !== k) { k = +o.dataset.i; segna(); } };
  mostra(); if (!FIN.open) FIN.showModal(); campo.focus();
}

/* ---------- etichette del menu ridotto e menu a tendina ---------- */
const etichetta = document.createElement('div'); etichetta.className = 'etichetta-menu'; etichetta.setAttribute('aria-hidden', 'true'); document.body.append(etichetta);
function mostraEtichetta(e) {
  const x = e.target.closest?.('.ridotto .lato [data-nome]');
  if (!x || matchMedia('(pointer: coarse)').matches) { etichetta.hidden = true; return; }
  const r = x.getBoundingClientRect(); etichetta.textContent = x.dataset.nome; etichetta.hidden = false; etichetta.style.top = `${r.top + r.height / 2}px`; etichetta.style.left = `${r.right + 10}px`;
}
etichetta.hidden = true;
document.addEventListener('mouseover', mostraEtichetta); document.addEventListener('focusin', (e) => { if (e.target.matches?.(':focus-visible')) mostraEtichetta(e); else etichetta.hidden = true; });
document.addEventListener('click', (e) => {
  etichetta.hidden = true;
  document.querySelectorAll('details.tendina[open]').forEach((d) => { if (!d.contains(e.target) || e.target.closest('.voci-tendina')) d.open = false; });
  const salta = e.target.closest('[data-salta]'); if (salta) { e.preventDefault(); $('#corpo').focus(); }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { etichetta.hidden = true; const d = document.querySelector('details.tendina[open]'); if (d) { d.open = false; $('summary', d).focus(); } } });
const tendina = (testo, voci) => { const v = voci.filter((x) => x && pezzo(x)); return v.length ? h`<details class="tendina"><summary class="b">${icona('ellipsis')}${testo}</summary><div class="voci-tendina">${v}</div></details>` : ''; };
const schede = (l, qui, base) => h`<nav class="schede" aria-label="Sezioni della pagina">${l.map(([k, t, n]) => h`<a href="${base}${k ? `/${k}` : ''}" ${new Html(k === qui ? 'aria-current="page"' : '')}>${t}${n ? h`<b>${n}</b>` : ''}</a>`)}</nav>`;

/* ---------- Calendario e Gmail in una finestra a parte ---------- */
const contoGoogle = (base, dopo = '') => `${base}${S.modo === 'condiviso' ? `?authuser=${encodeURIComponent(config[S.ruolo].email)}` : ''}${dopo}`;
/* Lo stesso per un indirizzo già completo: si apre con l'account di chi usa Squilla. */
const conMe = (u) => { const x = url(u); if (!x || S.modo !== 'condiviso' || !/^https:\/\/(www|calendar|meet)\.google\.com\//.test(x)) return x; const y = new URL(x); y.searchParams.set('authuser', config[S.ruolo].email); return y.href; };
const voceCalendario = (scelta) => h`<a href="${contoGoogle('https://calendar.google.com/calendar/r')}" target="_blank" rel="noopener" data-finestra="squilla-calendario" data-nome="Calendario, in un’altra finestra">${icona('calendar-days')}<span>${scelta ? h`<strong>Calendario</strong>` : 'Calendario'}</span>${icona('external-link', 'fuori')}</a>`;
/* Sul computer una finestra affiancata, sempre la stessa; su telefono e tablet una scheda. */
function finestraFuori(a, e) {
  if (FIN.open) FIN.close();
  if (matchMedia('(pointer: coarse)').matches || e.ctrlKey || e.metaKey || e.shiftKey) return;
  const w = Math.min(1280, screen.availWidth - 60), t = Math.min(900, screen.availHeight - 60);
  const f = open(a.href, a.dataset.finestra, `popup,width=${w},height=${t},left=${Math.max(0, screen.availWidth - w - 20)},top=30`);
  if (f) { e.preventDefault(); f.focus(); }
}

/* ---------- Filo diretto ---------- */
const messaggi = () => vivi('messaggi'), nonLetti = () => (S.ruolo ? daLeggere(messaggi(), S.ruolo).length : 0);
const stanza = () => stanzaMeet(impostazioni().stanza);
const computer = () => !matchMedia('(pointer: coarse)').matches;
const filoFuori = () => S.modo === 'condiviso' && !SOLO && computer();
const guardaFilo = () => S.pagina === 'filo' && !document.hidden && document.hasFocus();
/* La finestrella tiene un blocco finché è aperta: così l'app sa che c'è e non suona due volte. */
if (SOLO) navigator.locks?.request('squilla-filo', () => new Promise(() => {}));
const filoAltrove = async () => { if (SOLO) return false; try { return (await navigator.locks.query()).held.some((l) => l.name === 'squilla-filo'); } catch { return false; } };
let finestrella = null;
function apriFilo(e) {
  if (finestrella && !finestrella.closed) { e?.preventDefault(); return finestrella.focus(); }
  const w = 420, t = Math.min(720, screen.availHeight - 80);
  finestrella = open('./?filo', 'squilla-filo', `popup,width=${w},height=${t},left=${Math.max(0, screen.availWidth - w - 24)},top=40`);
  if (finestrella) { e?.preventDefault(); finestrella.focus(); } else location.hash = '#/filo';
}
const inviaFilo = (dati, id = nuovoId()) => scrivi([{ in: 'messaggi', id, dati: { letto: false, avviso: 'attesa', ...dati } }]);
function segnaLetti() {
  if (!S.ruolo || !guardaFilo()) return;
  const l = daLeggere(messaggi(), S.ruolo).filter((m) => statoChiamata(m) !== 'squilla');
  if (l.length) scrivi(l.slice(0, 200).map((m) => ({ in: 'messaggi', id: m.id, esiste: true, dati: { letto: true } })));
}
addEventListener('focus', segnaLetti); document.addEventListener('visibilitychange', segnaLetti);
async function avvisoLocale(titolo, corpo) {
  if (!document.hidden || !('Notification' in self) || Notification.permission !== 'granted') return;
  const r = await navigator.serviceWorker?.getRegistration();
  r?.showNotification(titolo, { body: corpo, icon: 'icons/icona-notifica-192.png', badge: 'icons/distintivo-96.png', tag: titolo + corpo, data: './#/filo' });
}
async function novitaFilo(prima, dopo) {
  const gia = new Map(prima.map((x) => [x.id, x])), chi = nome(altro());
  const nuovi = dopo.filter((x) => !gia.has(x.id) && x.creatoDa === altro() && x.tipo !== 'chiamata' && Date.now() - new Date(x.creatoIl) < 864e5);
  for (const x of dopo) {
    const v = gia.get(x.id);
    if (v?.stato === 'squilla' && x.creatoDa === S.ruolo && x.aggiornatoDa === altro() && !await filoAltrove()) {
      if (x.stato === 'risposta') avviso(`${chi} ha risposto.`); if (x.stato === 'rifiutata') avviso(`${chi} non può rispondere ora.`);
    }
  }
  if (!nuovi.length || await filoAltrove()) return;
  const u = inOrdine(nuovi).pop();
  if (S.pagina !== 'filo') avviso(nuovi.length > 1 ? `${nuovi.length} messaggi da ${chi}` : `${chi}: ${titoloDa(u.testo).slice(0, 90)}`, { vai: '#/filo' });
  suona(); avvisoLocale(nuovi.length > 1 ? `${nuovi.length} messaggi da ${chi}` : chi, u.testo.slice(0, 140));
}
/* La chiamata in arrivo sta in una finestra propria, sopra a tutto. Chiuderla la silenzia soltanto. */
const SQUILLO = document.createElement('dialog'); SQUILLO.id = 'squillo'; SQUILLO.setAttribute('aria-labelledby', 'chi-chiama'); document.body.append(SQUILLO);
let battaglio = 0, scade = 0;
const nellaStanza = (testo, ic, az, id, primo) => (S.modo === 'prova' ? h`<button type="button" class="b ${primo ? 'primo' : ''}" data-az="${az}" data-id="${id}">${icona(ic)}${testo}</button>` : h`<a class="b ${primo ? 'primo' : ''}" href="${contoGoogle(stanza())}" target="_blank" rel="noopener" data-finestra="squilla-meet" data-az="${az}" data-id="${id}">${icona(ic)}${testo}</a>`);
async function guardaChiamata() {
  const m = S.ruolo && inArrivo(messaggi(), S.ruolo);
  clearTimeout(scade); if (S.ruolo && messaggi().some((x) => statoChiamata(x) === 'squilla')) scade = setTimeout(() => { guardaChiamata(); disegna(); }, 15e3);
  if (!m || S.zitta === m.id || (!stanza() && S.modo !== 'prova')) { clearInterval(battaglio); battaglio = 0; if (SQUILLO.open) SQUILLO.close(); return; }
  if (SQUILLO.open && SQUILLO.dataset.id === m.id) return;
  SQUILLO.dataset.id = m.id;
  SQUILLO.innerHTML = h`<div class="onde" aria-hidden="true">${icona(m.modo === 'video' ? 'video' : 'phone')}</div><h2 id="chi-chiama" tabindex="-1" autofocus>${nome(altro())} la chiama</h2><p>${m.modo === 'video' ? 'Videochiamata' : 'Chiamata a voce: in Meet tenga spenta la videocamera'}</p>
    <div class="riga">${nellaStanza('Rispondi', m.modo === 'video' ? 'video' : 'phone', 'chiama-rispondi', m.id, true)}<button type="button" class="b" data-az="chiama-no" data-id="${m.id}">Non ora</button></div>`;
  if (!SQUILLO.open) SQUILLO.showModal(); $('h2', SQUILLO).focus();
  avvisoLocale(`${nome(altro())} la chiama`, 'Tocchi per rispondere.');
  clearInterval(battaglio); battaglio = 0; if (await filoAltrove() || !SQUILLO.open) return;
  let n = 0; suona(); battaglio = setInterval(() => { suona(); if ((n += 1) > 20) { clearInterval(battaglio); battaglio = 0; } }, 2200);
}
SQUILLO.addEventListener('close', () => { S.zitta = SQUILLO.dataset.id; clearInterval(battaglio); battaglio = 0; });
function esitoChiamata(id, stato) {
  if (SQUILLO.open) SQUILLO.close();
  const m = trova('messaggi', id); if (m?.stato !== 'squilla') return;
  scrivi([{ in: 'messaggi', id, esiste: true, dati: { stato, ...(m.creatoDa === S.ruolo ? {} : { letto: true }) } }]);
}
function chiama(modo) {
  const ops = messaggi().filter((m) => m.creatoDa === S.ruolo && m.stato === 'squilla').map((m) => ({ in: 'messaggi', id: m.id, esiste: true, dati: { stato: 'annullata' } }));
  S.inFondo = true;
  scrivi([...ops, { in: 'messaggi', id: nuovoId(), dati: { tipo: 'chiamata', modo, stato: 'squilla', testo: '', letto: false, avviso: 'attesa' } }]);
  avviso(S.modo === 'prova' ? `Nella prova la stanza non si apre. Passi a ${nome(altro())} per vedere la chiamata in arrivo.` : `Chiamo ${nome(altro())}. ${modo === 'voce' ? 'In Meet tenga spenta la videocamera.' : ''}`);
}
const segnaFatto = (m, testo, vai) => { scrivi([{ in: 'messaggi', id: m.id, esiste: true, dati: { fatto: { testo, vai } } }]); avviso(`Aggiunto: ${testo.toLowerCase()}.`); };
function azioniMessaggio(m) {
  const v = (az, ic, t, s) => h`<button data-az="${az}" data-id="${m.id}">${icona(ic)}<span><strong>${t}</strong>${s ? h`<small>${s}</small>` : ''}</span></button>`;
  FIN.innerHTML = h`<div class="scelta"><header><h2>Dal messaggio</h2><button class="nudo" data-chiudi aria-label="Chiudi">${icona('x')}</button></header>
    ${v('filo-attivita', 'list-checks', 'Fanne un’attività', 'Riconosce data, ora e persona')}${v('filo-decisione', 'bell', S.ruolo === 'assistente' ? 'Chiedi una decisione' : 'Fanne una questione', 'Finisce fra le decisioni')}${v('filo-pratica', 'folder-open', 'Portalo in una pratica', 'Compare fra gli scambi')}${v('filo-copia', 'copy', 'Copia il testo')}${m.creatoDa === S.ruolo ? v('filo-cancella', 'trash-2', 'Cancella') : ''}</div>`;
  FIN.showModal();
}
function inPratica(m) {
  finestra('Porta in una pratica', h`<blockquote>${righe(m.testo)}</blockquote><label>Pratica<select name="praticaId" required>${opzioni({ ...elencoPratiche(), '': 'Scelga' }, '')}</select></label>`, 'Porta', (v) => {
    const p = trova('pratiche', v.praticaId); if (!p) return false;
    scrivi([{ in: 'commenti', id: nuovoId(), dati: { praticaId: p.id, testo: m.creatoDa === S.ruolo ? m.testo : `${nome(m.creatoDa)}, dal filo diretto: ${m.testo}` } }], voce('ha portato un messaggio nella pratica', p.titolo, p.id));
    segnaFatto(m, 'Pratica', `#/pratica/${p.id}`); return true;
  });
}
const oraDi = (s) => { const d = new Date(s); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
function rigaMessaggio(m, ultimoMio) {
  const mio = m.creatoDa === S.ruolo, st = statoChiamata(m), chi = nome(m.creatoDa);
  if (m.tipo === 'chiamata') {
    const persa = ['persa', 'annullata'].includes(st) || (st === 'rifiutata' && !mio), cosa = m.modo === 'video' ? 'videochiamata' : 'chiamata';
    const detto = st === 'squilla' ? (mio ? `Chiamo ${nome(altro())}…` : `${chi} la chiama`) : st === 'risposta' ? `${cosa[0].toUpperCase()}${cosa.slice(1)} di ${mio ? nome(S.ruolo) : chi}` : mio ? (st === 'rifiutata' ? `${nome(altro())} non poteva rispondere` : `Nessuna risposta alla ${cosa}`) : `Ha perso una ${cosa} di ${chi}`;
    return h`<li class="telefonata ${persa ? 'persa' : ''} ${st === 'squilla' ? 'viva' : ''}">${icona(persa ? 'phone-missed' : m.modo === 'video' ? 'video' : 'phone')}<span>${detto}</span><time>${oraDi(m.creatoIl)}</time>${st === 'squilla' ? mio ? h`<button class="b" data-az="chiama-annulla" data-id="${m.id}">Annulla</button>` : nellaStanza('Rispondi', 'phone', 'chiama-rispondi', m.id, true) : ''}</li>`;
  }
  return h`<li class="fumetto ${mio ? 'mio' : ''} ${m.segue ? 'segue' : ''}"><div><span class="muto">${chi}:</span><p>${conLink(m.testo)}</p>${m.fatto?.testo && /^#\//.test(m.fatto.vai) ? h`<a class="fatto" href="${m.fatto.vai}">${icona('check')}${m.fatto.testo}</a>` : ''}<time>${oraDi(m.creatoIl)}${m.id === ultimoMio ? h`<span>${m.letto ? 'Letto' : 'Inviato'}</span>` : ''}</time></div><button class="nudo" data-az="filo-azioni" data-id="${m.id}" aria-label="Azioni sul messaggio">${icona('ellipsis')}</button></li>`;
}
function vListaFilo() {
  const l = messaggi(), ultimo = inOrdine(l.filter((m) => m.creatoDa === S.ruolo && m.tipo !== 'chiamata')).pop()?.id;
  return l.length ? perGiorno(l).map(({ giorno, messaggi: v }) => h`<li class="data"><h2>${D.dataBreve(giorno, oggi())}</h2></li>${v.map((m) => rigaMessaggio(m, ultimo))}`) : h`<li class="quieto">Qui vi scrivete e vi chiamate. I messaggi restano fra voi due.</li>`;
}
function vChiamate() {
  if (stanza() || S.modo === 'prova') return ['voce', 'video'].map((v) => { const t = v === 'voce' ? 'Chiama' : 'Video', ic = v === 'voce' ? 'phone' : 'video'; return S.modo === 'prova' ? h`<button class="b" data-az="chiama" data-v="${v}">${icona(ic)}${t}</button>` : h`<a class="b" href="${contoGoogle(stanza())}" target="_blank" rel="noopener" data-finestra="squilla-meet" data-az="chiama" data-v="${v}">${icona(ic)}${t}</a>`; });
  return S.ruolo === 'titolare' ? h`<a class="b" href="#/impostazioni/posta">${icona('phone')}Prepara le chiamate</a>` : '';
}
function vFilo() {
  if (S.filoChiuso) return h`${testa('Filo diretto')}${S.ruolo === 'titolare' ? strisciaRegole() : vuoto(`Il filo diretto si apre quando ${nome('titolare')} pubblica le nuove regole dell’archivio.`)}`;
  return h`<div class="filo"><header class="testa filo-capo"><div><h1>${SOLO ? nome(altro()) : 'Filo diretto'}</h1>${SOLO ? '' : h`<p>Con ${nome(altro())}</p>`}</div><div class="riga">${vChiamate()}${filoFuori() ? h`<button class="nudo" data-az="filo-finestra" aria-label="Apri in una finestra a parte" title="Apri in una finestra a parte">${icona('external-link')}</button>` : ''}</div></header>
    <ol id="filo-lista" tabindex="0" aria-label="Messaggi">${vListaFilo()}</ol>
    <form data-invio="filo" class="filo-scrivi"><label class="muto" for="filo-testo">Messaggio per ${nome(altro())}</label><textarea id="filo-testo" name="testo" data-tieni rows="1" maxlength="${LUNGO}" required placeholder="Scriva a ${nome(altro())}"></textarea><button class="b primo" aria-label="Invia">${icona('arrow-up')}</button></form></div>`;
}
function posizioneFilo() { const l = $('#filo-lista'); return l && { alto: l.scrollTop, fondo: l.scrollHeight - l.scrollTop - l.clientHeight < 80 }; }
function dopoFilo(p) { const l = $('#filo-lista'); if (!l) return; l.scrollTop = !p || p.fondo || S.inFondo ? l.scrollHeight : p.alto; S.inFondo = false; }
/* Mentre si scrive si aggiorna solo l'elenco: rifare il campo chiuderebbe la tastiera del telefono. */
function aggiornaFilo() {
  const c = $('#filo-testo'); if (S.pagina !== 'filo' || !c || document.activeElement !== c || S.filoChiuso) return false;
  const p = posizioneFilo(); $('#filo-lista').innerHTML = pezzo(vListaFilo()); dopoFilo(p); segnaContatore(); return true;
}
document.addEventListener('keydown', (e) => { if (e.target.id === 'filo-testo' && e.key === 'Enter' && !e.shiftKey && !e.isComposing && computer()) { e.preventDefault(); e.target.form.requestSubmit(); } });
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[data-filo]'); if (a && !e.ctrlKey && !e.metaKey && !e.shiftKey) return apriFilo(e);
  /* Dalla finestrella le pagine si aprono nell'app, non al posto della conversazione. */
  const v = SOLO && e.target.closest('a[href^="#/"]'); if (!v) return;
  e.preventDefault(); const p = opener; if (p && !p.closed) { p.location.hash = v.getAttribute('href'); p.focus(); } else open('./' + v.getAttribute('href'), '_blank');
});
function vStanza() {
  const mio = S.ruolo === 'titolare', s = stanza();
  return h`<section class="carta"><h2>Filo diretto</h2><p>${s ? h`Le chiamate si aprono in <a href="${contoGoogle(s)}" target="_blank" rel="noopener">${s.replace('https://', '')}</a>.` : mio ? 'Per chiamarvi serve una stanza di Google Meet, sempre la stessa.' : `Per chiamarvi serve una stanza di Google Meet: la indica ${nome('titolare')}.`}</p>
    ${mio && !S.regoleVecchie ? h`<details ${new Html(s ? '' : 'open')}><summary>${s ? 'Cambia stanza' : 'Come prepararla'}</summary><ol class="passi"><li>Apra <a href="${contoGoogle('https://meet.google.com/')}" target="_blank" rel="noopener">Google Meet</a>.</li><li>Prema “Nuova riunione”, poi “Crea una riunione per dopo”.</li><li>Copi l’indirizzo e lo incolli qui.</li></ol><form data-invio="stanza"><label>Indirizzo della stanza<input name="stanza" id="s-stanza" data-tieni autocomplete="off" value="${s}" placeholder="https://meet.google.com/abc-defg-hij"></label><button class="b">Salva</button></form></details>` : ''}</section>`;
}

/* ---------- Posta: la casella di chi usa l'app ---------- */
const caselle = new Map();
function casella() { const k = `${S.modo} ${S.ruolo}`; if (!caselle.has(k)) caselle.set(k, S.modo === 'condiviso' ? new Casella() : new CasellaProva('io@example.org')); return caselle.get(k); }
const ioMail = () => (S.modo === 'condiviso' ? config[S.ruolo].email : 'io@example.org');
const firmaMail = () => S.firmaMail || (S.ruolo === 'titolare' ? vivi('manuale').find((x) => x.categoria === 'firma')?.testo : '') || '';
async function apriCasella() {
  if (S.modo !== 'condiviso') return true;
  try {
    const r = await archivio.accedi(AMBITI_CASELLA, ioMail());
    if (archivio.ruoloDi(r.utente.email) !== S.ruolo) { location.reload(); return false; }
    casella().imposta(r.gettone); if (S.posta) S.posta.errore = '';
    casella().firma().then((f) => { S.firmaMail = f; }).catch(() => {});
    if (S.pagina === 'posta') caricaPosta(true);
    return true;
  } catch (e) {
    if (!['auth/popup-closed-by-user', 'auth/cancelled-popup-request'].includes(e.code)) { console.error(e); avviso(e.code === 'auth/popup-blocked' ? 'Il browser ha bloccato la finestra di accesso: prema “Apri la posta”.' : `Accesso non riuscito (${e.code || e.message}).`, { errore: true }); }
    return false;
  }
}
const erroreMail = (e) => (e instanceof DaRicollegare ? '' : e.stato === 403 ? 'Google non ha concesso l’accesso alla posta. Controlli che la Gmail API sia attiva e che il permesso sia stato dato.' : `Gmail non risponde: ${e.message}`);
const ricercaMail = () => S.posta.q || VISTE[S.posta.vista || 'arrivo'][1];
async function caricaPosta(daCapo) {
  S.posta ||= { vista: 'arrivo', q: '', fili: null };
  if (!casella().pronta) return disegna();
  const p = S.posta, id = S.id;
  try {
    if (id) {
      if (p.filo === id && p.messaggi && !daCapo) return disegna();
      p.filo = id; p.messaggi = null; disegna();
      const m = await casella().filo(id); if (S.posta !== p || S.id !== id) return;
      p.messaggi = m; p.errore = ''; m.forEach((x) => { S.rubrica.add(x.daEmail); });
      if (m.some((x) => x.daLeggere)) { casella().etichette(id, [], ['UNREAD']).catch(() => {}); const f = p.fili?.find((x) => x.id === id); if (f) f.daLeggere = false; }
    } else if (!p.fili || daCapo) {
      p.carico = true; disegna(); const r = await casella().elenco(ricercaMail(), '', ioMail()); if (S.posta !== p) return;
      p.fili = r.fili; p.pagina = r.pagina; p.errore = '';
    }
  } catch (e) { console.error(e); p.errore = erroreMail(e); }
  p.carico = false; disegna();
}
async function altreMail() {
  const p = S.posta; p.carico = true; disegna();
  try { const r = await casella().elenco(ricercaMail(), p.pagina, ioMail()); p.fili = [...p.fili, ...r.fili.filter((x) => !p.fili.some((y) => y.id === x.id))]; p.pagina = r.pagina; } catch (e) { p.errore = erroreMail(e); }
  p.carico = false; disegna();
}
async function muoviFilo(id, detto, fai, torna) {
  try { await fai(); } catch (e) { return avviso(erroreMail(e) || 'L’accesso alla posta è scaduto: prema “Apri la posta”.', { errore: true }); }
  S.posta.fili = null; if (S.id) location.hash = '#/posta'; else caricaPosta(true);
  avviso(detto, torna ? { annulla: () => torna().then(() => caricaPosta(true)).catch((e) => avviso(erroreMail(e), { errore: true })) } : {});
}
async function mailInPratica(id) {
  const m = S.posta.messaggi, loro = m.find((x) => x.daEmail !== ioMail()) || m[0], titolo = M.senzaRe(m[0].oggetto) || 'Mail senza oggetto';
  if (S.ruolo === 'assistente' || S.modo !== 'condiviso') return finestraPratica(null, { titolo, tipo: 'altro', contatto: loro.da !== loro.daEmail ? `${loro.da}, ${loro.daEmail}` : loro.daEmail });
  const gia = vivi('pratiche').find((p) => p.postaThread === id); if (gia) { location.hash = `#/pratica/${gia.id}`; return; }
  try {
    const e = await casella().idEtichetta(ETICHETTA); if (!e) return avviso(`In Gmail non c’è ancora l’etichetta “${ETICHETTA}”.`, { errore: true });
    await casella().etichette(id, [e], []); avviso('La pratica si apre da sola entro cinque minuti, con questa mail collegata.');
  } catch (x) { avviso(erroreMail(x), { errore: true }); }
}
async function scaricaAllegato(b) {
  b.disabled = true;
  try {
    const u = Uint8Array.from(atob(await casella().allegato(b.dataset.id, b.dataset.allegato)), (c) => c.charCodeAt(0)), a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([u], { type: 'application/octet-stream' })); a.download = b.dataset.nome; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  } catch (e) { avviso(erroreMail(e), { errore: true }); }
  b.disabled = false;
}
const conLink = (t) => new Html(t.split(/(https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]])/).map((x, i) => (i % 2 ? `<a href="${sicuro(url(x))}" target="_blank" rel="noopener noreferrer">${sicuro(x)}</a>` : sicuro(x).replace(/\n/g, '<br>'))).join(''));
function vMessaggio(m, ultimo) {
  const breve = M.senzaCitazioni(m.testo || ''), taglio = breve.length < (m.testo || '').trim().length - 20;
  const corpo = h`<p class="contesto">A: ${m.a}${m.cc ? h`<br>Cc: ${m.cc}` : ''}</p><div class="corpo">${m.testo ? conLink(taglio ? breve : m.testo) : h`<em>Questa mail non contiene testo: la apra in Gmail.</em>`}</div>${taglio ? h`<details><summary>Testo citato</summary><div class="corpo quieto">${conLink(m.testo)}</div></details>` : ''}
    ${m.allegati.length ? h`<div class="riga">${m.allegati.map((x) => h`<button class="b" data-az="scarica-allegato" data-id="${m.id}" data-allegato="${x.id}" data-nome="${x.nome}">${icona('paperclip')}${x.nome}<small>${peso(x.peso)}</small></button>`)}</div>` : ''}
    <div class="riga">${m.bozza ? h`<p class="nota">Bozza: si completa in Gmail.</p>` : h`<button class="b primo" data-az="rispondi-mail" data-v="rispondi" data-id="${m.id}">Rispondi</button>${(m.a + m.cc).split('@').length > 2 ? h`<button class="b" data-az="rispondi-mail" data-v="tutti" data-id="${m.id}">Rispondi a tutti</button>` : ''}<button class="b" data-az="rispondi-mail" data-v="inoltra" data-id="${m.id}">Inoltra</button>${traduce() && m.testo ? h`<button class="b" data-az="traduci-messaggio" data-id="${m.id}">${icona('languages')}Traduci</button>` : ''}`}</div>`;
  const testata = h`<strong>${m.daEmail === ioMail() ? 'Io' : m.da}</strong> <small>${momento(m.quando)}</small>`;
  return ultimo ? h`<article class="carta messaggio"><p>${testata}</p>${corpo}</article>` : h`<details class="carta messaggio"><summary>${testata}</summary>${corpo}</details>`;
}
function vPosta() {
  const p = S.posta || { vista: 'arrivo', q: '' }, gmail = (dopo = '') => h`<a class="b" href="${contoGoogle('https://mail.google.com/mail/', dopo)}" target="_blank" rel="noopener" data-finestra="squilla-gmail">${icona('external-link')}Apri in Gmail</a>`;
  if (!casella().pronta) return h`${testa('Posta', ioMail(), gmail())}<div class="stretta"><section class="carta"><p>${S.posta?.errore || 'Qui legge e scrive le mail della sua casella, senza uscire da Squilla.'}</p><p class="nota">Google apre per un attimo una finestra di conferma, circa una volta all’ora. Le mail restano in Gmail: Squilla non le conserva.</p><div class="riga"><button class="b primo" data-az="apri-casella">${icona('mail')}Apri la posta</button></div></section></div>`;
  const errore = p.errore ? h`<div class="striscia"><span>${p.errore}</span><button class="b" data-az="aggiorna-posta">Riprova</button></div>` : '', trad = vRichieste();
  if (S.id) {
    const m = p.filo === S.id && p.messaggi;
    return h`<p class="ritorno"><a href="#/posta">${icona('arrow-left')}Posta</a></p>${testa(m ? m[0]?.oggetto || '(senza oggetto)' : 'Carico…', '', m ? h`<button class="b" data-az="mail-pratica" data-id="${S.id}">${icona('folder-open')}Apri una pratica</button><button class="b" data-az="archivia-mail" data-id="${S.id}">${icona('archive')}Archivia</button><button class="b" data-az="non-letta" data-id="${S.id}">Segna da leggere</button><button class="b" data-az="cestina-mail" data-id="${S.id}">${icona('trash-2')}Cestina</button>${gmail(`#all/${S.id}`)}` : '')}${errore}${trad}
    <div class="stretta fila">${m ? m.map((x, i) => vMessaggio(x, i === m.length - 1)) : ''}</div>`;
  }
  return h`${testa('Posta', ioMail(), h`<button class="b primo" data-az="nuova-mail">${icona('pencil')}Scrivi</button>${gmail()}`)}${errore}${trad}
  <div class="strumenti"><div class="scelte" role="group" aria-label="Cartella">${Object.entries(VISTE).filter(([k]) => k !== 'squilla' || S.ruolo === 'titolare').map(([k, [t]]) => h`<button data-az="vista-posta" data-v="${k}" aria-pressed="${String(!p.q && p.vista === k)}">${t}</button>`)}</div>
    <form class="cerca" data-invio="cerca-posta">${icona('search')}<label class="muto" for="q-posta">Cerca nella posta</label><input id="q-posta" name="q" type="search" data-tieni value="${p.q}" placeholder="Cerca nella posta"></form></div>
  ${p.fili ? (p.fili.length ? h`<ul class="mail">${p.fili.map((f) => h`<li class="${f.daLeggere ? 'nuova-mail' : ''}"><a href="#/posta/${f.id}"><span class="chi-mail">${f.chi}${f.quanti > 1 ? h` <small>${f.quanti}</small>` : ''}</span><span class="che-mail"><b>${f.oggetto}</b> <small>${f.sunto}</small></span><time>${D.iso(new Date(f.quando)) === oggi() ? momento(f.quando).split(', ')[1] : D.dataBreve(D.iso(new Date(f.quando)), oggi())}</time></a></li>`)}</ul>${p.pagina ? h`<p><button class="b" data-az="altre-mail">${p.carico ? 'Carico…' : 'Altre mail'}</button></p>` : ''}` : vuoto(p.q ? 'Nessuna mail trovata.' : 'Nessuna mail.')) : h`<p class="quieto">${p.errore ? '' : 'Carico la posta…'}</p>`}
  ${p.fili ? h`<p><button class="testo" data-az="aggiorna-posta">Aggiorna</button></p>` : ''}`;
}
/* Scrivere: una mail nuova, una risposta o un inoltro. Parte dalla casella di chi scrive. */
function finestraMail(b = {}, modo = '', idMessaggio = '') {
  const modelli = vivi('manuale').filter((x) => ['risposte', 'biografie'].includes(x.categoria)), firma = firmaMail(), file = (b.inoltra || []).map((x) => ({ nome: x.nome, mime: x.mime, peso: x.peso, da: x.id })).concat(b.file || []);
  finestra({ rispondi: 'Rispondi', tutti: 'Rispondi a tutti', inoltra: 'Inoltra' }[modo] || 'Nuova mail', h`<p class="nota">Da ${ioMail()}</p><datalist id="rubrica">${[...S.rubrica].slice(-300).map((x) => h`<option value="${x}"></option>`)}</datalist>
    <label>A<input name="a" required ${new Html(b.a ? '' : 'autofocus')} autocomplete="off" list="rubrica" value="${b.a || ''}"></label>
    <details ${new Html(b.cc || b.ccn ? 'open' : '')}><summary>Copia e copia nascosta</summary><div class="due"><label>Cc<input name="cc" autocomplete="off" list="rubrica" value="${b.cc || ''}"></label><label>Ccn<input name="ccn" autocomplete="off" list="rubrica" value="${b.ccn || ''}"></label></div></details>
    <label>Oggetto<input name="oggetto" value="${b.oggetto || ''}"></label>
    ${modelli.length ? h`<label>Inserisci dal Manuale<select name="modello"><option value="">Scelga un testo</option>${modelli.map((x) => h`<option value="${x.id}">${x.titolo}</option>`)}</select></label>` : ''}
    <label>Testo<textarea name="testo" rows="11" required ${new Html(b.a ? 'autofocus' : '')}>
${b.testo ?? (firma ? `\n\n${firma}` : '')}</textarea></label>
    ${b.coda ? h`<details><summary>${modo === 'inoltra' ? 'Messaggio inoltrato' : 'Testo citato'}</summary><textarea name="coda" rows="8" aria-label="Testo citato">${b.coda}</textarea></details>` : ''}
    ${traduce() ? h`<div class="traduci"><span>Traduci in</span>${scegliLingua('lingua-bozza', mem.leggi('linguaScritta') || 'inglese')}<button type="button" class="b" data-az="traduci-bozza">${icona('languages')}Traduci con ${motore()}</button><small id="stato-traduzione" role="status"></small></div>` : ''}
    <div class="riga" id="file-mail"></div><div class="riga"><label class="b">${icona('paperclip')}Allega<input type="file" class="muto" multiple data-cambia="mail-file"></label></div>`, 'Invia', (v, f) => {
    const no = (k, m) => { const d = f[k].closest('details'); if (d) d.open = true; f[k].setCustomValidity(m); f.reportValidity(); f[k].oninput = () => f[k].setCustomValidity(''); return false; };
    for (const k of ['a', 'cc', 'ccn']) if (!M.destinatari(v[k]) || (k === 'a' && !v.a)) return no(k, 'Un indirizzo non è valido.');
    const resti = M.segnapostoRimasti(v.testo); if (resti.length && !v._secondo) return no('testo', `Prima di inviare va completato ${resti.join(' ')}`);
    if (file.reduce((t, x) => t + x.peso, 0) > 18e6) { avviso('Gli allegati superano i 18 MB.', { errore: true }); return false; }
    spedisciMail({ ...b, a: v.a, cc: v.cc, ccn: v.ccn, oggetto: v.oggetto, testo: f.testo.value.trimEnd(), coda: f.coda?.value || '', file, inoltra: null }, modo, idMessaggio, v._secondo); return true;
  }, 'Salva in bozze');
  const f = $('form', FIN), mostra = () => { $('#file-mail').innerHTML = h`${file.map((x, i) => h`<span class="allegato">${icona('paperclip')}${x.nome}<small>${peso(x.peso)}</small><button type="button" class="nudo" data-togli="${i}" aria-label="Togli ${x.nome}">${icona('x')}</button></span>`)}`; };
  f.aggiungi = (c) => { file.push(...[...c.files].map((x) => ({ nome: x.name, mime: x.type, peso: x.size, file: x }))); c.value = ''; mostra(); };
  $('#file-mail').onclick = (e) => { const t = e.target.closest('[data-togli]'); if (t) { file.splice(+t.dataset.togli, 1); mostra(); } }; mostra();
  if (f.modello) f.modello.onchange = () => { const x = trova('manuale', f.modello.value); if (!x) return; const c = f.testo.value, vuota = !c.replace(firma, '').trim(); f.testo.value = vuota ? `${x.testo}${firma ? `\n\n${firma}` : ''}` : `${x.testo}\n\n${c}`; f.modello.value = ''; };
  if (b.a) { f.testo.focus(); f.testo.setSelectionRange(0, 0); }
}
const inBase64 = (x) => new Promise((si, no) => { const l = new FileReader(); l.onload = () => si(String(l.result).split(',')[1] || ''); l.onerror = no; l.readAsDataURL(x); });
async function spedisciMail(b, modo, idMessaggio, bozza) {
  if (!casella().pronta && !await apriCasella()) { avviso('Senza l’accesso a Gmail la mail non può partire.', { errore: true }); return finestraMail(b, modo, idMessaggio); }
  const chiave = `mail-${nuovoId()}`, parti = async () => {
    try {
      const allegati = []; for (const x of b.file) allegati.push({ nome: x.nome, mime: x.mime, dati: x.file ? await inBase64(x.file) : await casella().allegato(idMessaggio, x.da) });
      await casella().manda(M.componi({ ...b, testo: b.coda ? `${b.testo}\n\n${b.coda}` : b.testo, allegati }), modo === 'inoltra' ? '' : b.filo, bozza);
      S.inPartenza.delete(chiave); M.destinatari(b.a).forEach((x) => S.rubrica.add(x));
      avviso(S.modo === 'prova' ? 'Nella prova nessuna mail parte davvero.' : bozza ? 'Salvata nelle bozze di Gmail.' : `Mail inviata a ${b.a}.`);
      if (S.pagina === 'posta') caricaPosta(true); else if (S.posta) S.posta.fili = null;
    } catch (e) { console.error(e); S.inPartenza.delete(chiave); avviso(`La mail non è ${bozza ? 'stata salvata' : 'partita'}. ${erroreMail(e) || 'L’accesso alla posta è scaduto.'}`, { errore: true }); if (!FIN.open) finestraMail(b, modo, idMessaggio); }
  };
  if (bozza) return parti();
  S.inPartenza.set(chiave, setTimeout(parti, 7000));
  avviso(`Fra pochi secondi parte la mail a ${b.a}.`, { annulla: () => { clearTimeout(S.inPartenza.get(chiave)); S.inPartenza.delete(chiave); finestraMail(b, modo, idMessaggio); } });
}

/* ---------- Allegati ---------- */
const peso = (n) => (!n ? '' : n < 1e6 ? `${Math.max(1, Math.round(n / 1e3))} kB` : `${(n / 1e6).toFixed(1).replace('.', ',')} MB`);
function vAllegati(p, scelti) {
  const std = trova('servizio', 'allegati')?.voci || [], visti = new Set(), gruppi = [];
  const gruppo = (titolo, l) => { const x = l.filter((a) => a.id && !visti.has(a.id) && visti.add(a.id)); if (x.length) gruppi.push([titolo, x]); };
  gruppo('Già scelti', scelti);
  gruppo('Cartella degli allegati', std.filter((x) => !x.cartella)); [...new Set(std.map((x) => x.cartella).filter(Boolean))].forEach((c) => gruppo(c, std.filter((x) => x.cartella === c)));
  if (p) { gruppo('File della pratica', vivi('file').filter((f) => f.praticaId === p.id).map((f) => ({ id: M.idDrive(f.url), nome: f.nome }))); if (!S.regoleVecchie) gruppo('Ricevute', diPratica('spese', p.id).filter((s) => s.ricevutaUrl).map((s) => ({ id: M.idDrive(s.ricevutaUrl), nome: `Ricevuta: ${s.titolo}` }))); }
  const casella = (x, si) => h`<label class="interruttore"><input type="checkbox" name="allegato" value="${JSON.stringify({ id: x.id, nome: x.nome, peso: x.peso || 0 })}" ${new Html(si ? 'checked' : '')}>${x.nome}<small>${peso(x.peso)}</small></label>`;
  return h`<details class="allegati" ${new Html(scelti.length ? 'open' : '')}><summary>${icona('paperclip')}Allegati<b id="quanti-allegati">${scelti.length ? ` (${scelti.length})` : ''}</b></summary><div id="elenco-allegati">${gruppi.map(([t, l]) => h`<p class="contesto">${t}</p>${l.map((x) => casella(x, scelti.some((y) => y.id === x.id)))}`)}</div>
    ${gruppi.length ? '' : h`<p class="quieto">Nessun file disponibile.${S.modo === 'condiviso' && !impostazioni().allegatiId ? ' La cartella degli allegati si indica in Impostazioni, “Posta e agende”.' : ''}</p>`}
    ${p ? h`<label class="b">${icona('upload')}Dal dispositivo<input type="file" class="muto" data-cambia="allegato-nuovo" data-id="${p.id}"></label>` : ''}<p class="nota">In tutto al massimo 18 MB. I documenti di Google partono in PDF.</p></details>`;
}
async function caricaInPratica(praticaId, file, nomeFile) {
  const p = trova('pratiche', praticaId);
  return conGoogle(async () => {
    let cartella = p.cartellaId;
    if (!cartella) {
      const c = await google.creaCartella([p.inizio, p.titolo].filter(Boolean).join(' '), config[altro()].email); cartella = c.id;
      scrivi([{ in: 'pratiche', id: praticaId, dati: { cartellaId: c.id, cartellaUrl: c.url } }], voce('ha creato la cartella', p.titolo, praticaId));
    }
    try { return await google.carica(new File([file], nomeFile, { type: file.type }), cartella); }
    catch (x) { if ([403, 404].includes(x.stato)) throw new Error('la cartella della pratica è stata creata dall’altro account. Il file va aggiunto da Drive'); throw x; }
  });
}
async function allegaDalDispositivo(c) {
  const file = c.files[0], f = c.form; if (!file) return;
  if (file.size > 18e6) { c.value = ''; return avviso('Il file supera i 18 MB.', { errore: true }); }
  const script = daCampanaro() && file.size <= PESO_CAMPANARO, tasto = c.closest('label'), scritta = tasto.childNodes[1];
  c.disabled = true; if (script) scritta.textContent = 'Carico, resti in questa finestra…';
  const x = script ? await mandaFile(c.dataset.id, file, file.name) : await caricaInPratica(c.dataset.id, file, file.name), r = x && { id: x.id, name: x.name || x.nome, webViewLink: x.webViewLink };
  c.disabled = false; c.value = ''; if (script) scritta.textContent = 'Dal dispositivo'; if (!r) return;
  if (!script) scrivi([{ in: 'file', id: nuovoId(), dati: { nome: r.name, url: r.webViewLink, praticaId: c.dataset.id } }], voce('ha caricato', r.name, c.dataset.id));
  if (!FIN.contains(f)) return;
  $('#elenco-allegati').insertAdjacentHTML('beforeend', h`<label class="interruttore"><input type="checkbox" name="allegato" value="${JSON.stringify({ id: r.id, nome: r.name, peso: file.size })}" checked>${r.name}<small>${peso(file.size)}</small></label>`); contaAllegati(f);
}
const contaAllegati = (f) => { const n = f.querySelectorAll('[name=allegato]:checked').length; $('#quanti-allegati').textContent = n ? ` (${n})` : ''; };
function vAgende() {
  if (S.modo !== 'condiviso') return '';
  const a = docAgenda(), t = config.titolare, s = config.assistente;
  return h`<section class="carta"><h2>Agende</h2><p>Gli eventi che aggiunge ${nome('titolare')} vanno in ${t.email}, quelli di ${nome('assistente')} in ${s.email}. Squilla le mostra insieme; gli eventi privati dell’altra persona appaiono come “Occupato”.</p>
    ${a?.manca ? h`<p class="rosso">Il campanaro non vede l’agenda di ${s.email}. Dall’account di ${nome('assistente')}, in Google Calendar, va condivisa con ${t.email} con il permesso di apportare modifiche agli eventi.</p>` : ''}</section>`;
}
function vInvio() {
  if (S.modo !== 'condiviso' || !campanaroVivo()) return '';
  const i = impostazioni(), a = trova('servizio', 'allegati'), mio = S.ruolo === 'titolare', link = i.allegatiId && `https://drive.google.com/drive/folders/${i.allegatiId}`;
  if (!scriptDa('0.6.0')) return mio ? h`<section class="carta"><h2>Invio e allegati</h2><p>L’invio da parte di ${nome('assistente')}, gli allegati e le traduzioni si attivano con il nuovo script del campanaro.</p></section>` : '';
  return h`<section class="carta"><h2>Invio e allegati</h2>
    ${mio ? h`<label class="interruttore"><input type="checkbox" data-cambia="invio-diretto" ${new Html(i.invioDiretto === false ? '' : 'checked')}>${nome('assistente')} invia le mail senza la mia approvazione</label>` : h`<p>${i.invioDiretto === false ? `Le mail partono dopo l’approvazione di ${nome('titolare')}.` : `Le mail che prepara partono subito, dall’indirizzo di ${nome('titolare')}.`}</p>`}
    <p>${link ? (a?.errore || `Cartella degli allegati: ${plurale(a?.voci?.length || 0, 'file', 'file')}. Si aggiorna ogni quarto d’ora.`) : 'La cartella degli allegati raccoglie foto, biografie e documenti che servono spesso.'}</p>
    <div class="riga">${link ? h`<a class="b" href="${link}" target="_blank" rel="noopener">${icona('folder-open')}Apri la cartella</a><button class="b" data-az="aggiorna-allegati">Aggiorna l’elenco</button>` : mio ? h`<button class="b" data-az="crea-allegati">${icona('folder-open')}Crea la cartella</button>` : ''}</div>
    ${mio && !S.regoleVecchie ? h`<details><summary>${link ? 'Usa un’altra cartella' : 'Ho già una cartella'}</summary><p>Incolli l’indirizzo della cartella di Drive. Se ${nome('assistente')} deve aggiungere file, la condivida anche con il suo account.</p><form data-invio="allegati"><label>Indirizzo della cartella<input type="url" name="cartella" id="s-cartella" data-tieni value="${link || ''}" placeholder="https://drive.google.com/drive/folders/…"></label><button class="b">Salva</button></form></details>` : ''}</section>`;
}
function vCopie() {
  const l = trova('servizio', 'copie')?.voci || [], u = l[0], vecchia = u && Date.now() - new Date(u.quando) > 10 * 864e5;
  return h`<p class="${vecchia ? 'tardi' : ''}">${u ? `Ultima copia in Drive: ${momento(u.quando)}, ${u.voci} voci.` : 'La prima copia in Drive arriva entro pochi minuti.'}</p><p>Squilla ne salva una ogni settimana e tiene le ultime dodici, in una cartella che vede solo lei. Contengono anche le note riservate: non condivida quella cartella.</p>
    <details><summary>Ripristina una copia</summary><form data-invio="ripristino">${l.length ? h`<label>Copia<select name="copiaId">${l.map((x) => h`<option value="${x.id}">${momento(x.quando)}, ${x.voci} voci${/prima-del-ripristino/.test(x.nome) ? ', prima di un ripristino' : ''}</option>`)}</select></label>` : ''}
      <label>${l.length ? 'Oppure un file scaricato' : 'File scaricato'}<input type="file" name="file" accept=".json,application/json"></label>
      <label class="interruttore"><input type="radio" name="modo" value="manca" checked>Rimetti solo ciò che manca</label><label class="interruttore"><input type="radio" name="modo" value="tutto">Riporta le voci com’erano nella copia</label><button class="b">Ripristina</button></form></details>`;
}

/* ---------- Bilancio ---------- */
function vBilancio() {
  const tutte = S.dati.pratiche || [], anni = anniCon(tutte, oggi()), anno = anni.includes(S.anno) ? S.anno : oggi().slice(0, 4);
  const b = bilancio({ pratiche: tutte, decisioni: S.dati.decisioni || [], tappe: S.regoleVecchie ? [] : S.dati.tappe || [], anno }), nomiMese = Array.from({ length: 12 }, (_, i) => new Date(2026, i, 1).toLocaleDateString('it-IT', { month: 'long' }));
  const maxT = Math.max(1, ...b.tipi.map((t) => t.impegni)), maxM = Math.max(1, ...b.mesi.map((m) => m.giornate));
  const barra = (n, max) => h`<span class="barra"><i style="width:${(n / max * 100).toFixed(1)}%"></i></span>`;
  const spese = S.regoleVecchie ? [] : vivi('spese').filter((s) => s.data.startsWith(anno)), aperte = spese.filter((s) => ['chiedere', 'chiesto'].includes(s.rimborso));
  const dato = (n, t) => h`<div><dt>${t}</dt><dd>${n}</dd></div>`, gg = (n) => (n === 1 ? '1 giornata' : `${n} giornate`);
  return h`${testa('Bilancio', 'Quanto spazio occupano gli impegni accettati, compresi quelli già in programma.', h`<label class="muto" for="anno">Anno</label><select id="anno" data-cambia="anno">${anni.map((a) => h`<option ${new Html(a === anno ? 'selected' : '')}>${a}</option>`)}</select>`)}
  <dl class="cifre">${dato(b.impegni, b.impegni === 1 ? 'impegno accettato' : 'impegni accettati')}${dato(b.giornate, b.giornate === 1 ? 'giornata occupata' : 'giornate occupate')}${dato(b.fuori, b.fuori === 1 ? 'giorno in viaggio' : 'giorni in viaggio')}</dl>
  <div class="pratica"><div>
    <section class="carta"><h2>Mese per mese</h2><table class="barre"><thead class="muto"><tr><th>Mese</th><th>Grafico</th><th>Giornate</th></tr></thead><tbody>${b.mesi.map((m, i) => h`<tr class="${m.giornate || m.impegni ? '' : 'zero'}"><th scope="row">${nomiMese[i]}</th><td aria-hidden="true">${barra(m.giornate, maxM)}</td><td>${gg(m.giornate)}</td></tr>`)}</tbody></table></section>
    <section class="carta"><h2>Per tipo</h2>${b.tipi.length ? h`<table class="barre"><thead class="muto"><tr><th>Tipo</th><th>Grafico</th><th>Impegni</th></tr></thead><tbody>${b.tipi.map((t) => h`<tr><th scope="row">${D.TIPI[t.tipo]}</th><td aria-hidden="true">${barra(t.impegni, maxT)}</td><td>${t.impegni}<small>${SENZA_GIORNATE.includes(t.tipo) ? '' : gg(t.giornate)}</small></td></tr>`)}</tbody></table>` : h`<p class="quieto">Nessun impegno accettato in questo anno.</p>`}</section></div>
    <div><section class="carta"><h2>Richieste aperte nel ${anno}</h2><dl>${dato(b.arrivate, 'In tutto')}${dato(b.accettate, 'Accettate')}${dato(b.rifiutate, 'Rifiutate')}${dato(b.sospese, 'In sospeso')}</dl>${b.risposta ? h`<p class="contesto">Tempo di risposta alle decisioni: metà entro ${b.risposta.mediana === 0 ? 'il giorno stesso' : `${String(b.risposta.mediana).replace('.', ',')} ${b.risposta.mediana === 1 ? 'giorno' : 'giorni'}`} (${b.risposta.su} ${b.risposta.su === 1 ? 'risposta' : 'risposte'}).</p>` : ''}</section>
      ${spese.length ? h`<section class="carta"><h2>Spese del ${anno}</h2><dl>${dato(V.totali(spese), 'Sostenute')}${aperte.length ? dato(V.totali(aperte), 'Ancora da rientrare') : ''}</dl></section>` : ''}
      <p class="nota">Conta le pratiche accettate, confermate o concluse che hanno una data, anche archiviate. Testi e progetti non occupano giornate. Un giorno con due impegni vale una giornata. I giorni in viaggio vanno dalla prima all’ultima tappa.</p></div></div>`;
}

/* ---------- Attività ---------- */
function rigaAttivita(a) {
  const g = oggi(), p = a.praticaId && S.pagina !== 'pratica' && trova('pratiche', a.praticaId), fatta = a.stato === 'fatta';
  const chi = a.responsabile === S.ruolo ? '' : nome(a.responsabile);
  return h`<li class="${fatta ? 'fatta' : ''}"><button class="spunta" role="checkbox" aria-checked="${String(fatta)}" aria-label="${fatta ? 'Riapri' : 'Fatto'}: ${a.titolo}" data-az="spunta" data-id="${a.id}">${fatta ? icona('check') : ''}</button>
    <button class="cosa" data-az="modifica-attivita" data-id="${a.id}"><span>${a.titolo}</span><small>${[
      a.stato === 'attesa' && h`<b>${icona('hourglass')}in attesa${a.attesaDi ? ` di ${a.attesaDi}` : ''}</b>`,
      a.scadenza && h`<b class="${!fatta && a.scadenza < g ? 'tardi' : ''}">${D.dataBreve(a.scadenza, g)}${a.ora ? `, ${a.ora}` : ''}</b>`,
      a.ricorrenza && h`<b>${icona('repeat')}${D.RICORRENZE[a.ricorrenza].toLowerCase()}</b>`,
      chi && h`<b>${chi}</b>`, p && h`<b>${p.titolo}</b>`]}</small></button></li>`;
}
function vAttivita() {
  const g = oggi(), f = S.filtroAttivita, l = vivi('attivita').filter((a) => a.stato !== 'fatta' && (f === 'tutte' || a.responsabile === f)).sort(D.ordineAttivita);
  const fatte = vivi('attivita').filter((a) => a.stato === 'fatta' && (f === 'tutte' || a.responsabile === f)).sort((a, b) => b.aggiornatoIl.localeCompare(a.aggiornatoIl)).slice(0, 15);
  return h`${testa('Attività', '', h`<button class="b primo" data-az="nuova-attivita">${icona('plus')}Nuova attività</button>`)}
  <div class="strumenti"><div class="scelte" role="group" aria-label="Filtro">${[['tutte', 'Tutte'], [S.ruolo, 'Mie'], [altro(), nome(altro())]].map(([k, t]) => h`<button data-az="filtro-attivita" data-v="${k}" aria-pressed="${String(f === k)}">${t}</button>`)}</div></div>
  <div class="stretta">${l.length ? Object.entries(D.GRUPPI).map(([k, t]) => { const x = l.filter((a) => D.gruppoAttivita(a, g) === k); return x.length ? h`<section><h2 class="${k === 'ritardo' ? 'tardi' : ''}">${t}</h2><ul class="attivita">${x.map(rigaAttivita)}</ul></section>` : ''; }) : vuoto('Niente da fare in questo elenco.')}
  ${fatte.length ? h`<details><summary>Fatte di recente</summary><ul class="attivita">${fatte.map(rigaAttivita)}</ul></details>` : ''}</div>`;
}
function spunta(id) {
  const a = trova('attivita', id);
  if (a.stato === 'fatta') return scrivi([{ in: 'attivita', id, dati: { stato: 'aperta' } }], voce('ha riaperto', a.titolo, a.praticaId));
  const ops = [{ in: 'attivita', id, dati: { stato: 'fatta' } }], dopo = D.prossima(a, oggi());
  let nid;
  if (dopo) { nid = nuovoId(); ops.push({ in: 'attivita', id: nid, dati: { titolo: a.titolo, responsabile: a.responsabile, scadenza: dopo, ora: a.ora || '', ricorrenza: a.ricorrenza, praticaId: a.praticaId || '', stato: 'aperta' } }); }
  scrivi(ops, voce('ha completato', a.titolo, a.praticaId));
  avviso(dopo ? `Fatto. La prossima è fissata per ${D.dataBreve(dopo, oggi())}.` : 'Fatto.', { annulla: () => scrivi([{ in: 'attivita', id, dati: { stato: a.stato } }, ...(nid ? [{ in: 'attivita', id: nid, dati: { archiviata: true } }] : [])], voce('ha riaperto', a.titolo, a.praticaId)) });
}

/* ---------- Manuale, Registro, Impostazioni ---------- */
function vManuale() {
  const m = vivi('manuale');
  return h`${testa('Manuale', 'Le regole e i testi che servono a lavorare senza chiedere ogni volta.', h`<button class="b primo" data-az="nuova-voce">${icona('plus')}Nuova voce</button>`)}
  ${S.pronte.has('manuale') && !m.some((x) => x.categoria === 'liste') ? h`<div class="striscia"><span>Le liste tipo creano le attività quando un impegno viene accettato.</span><button class="b" data-az="liste-iniziali">Aggiungi tre liste di partenza</button></div>` : ''}
  ${S.pronte.has('manuale') && !(S.dati.manuale || []).some((x) => x.id.startsWith('modello-')) ? h`<div class="striscia"><span>Quindici risposte pronte, dieci in italiano e cinque in inglese, da correggere come si vuole.</span><button class="b" data-az="modelli-iniziali">Aggiungi le risposte modello</button></div>` : ''}
  ${Object.entries(D.CATEGORIE).map(([k, t]) => { const x = m.filter((v) => v.categoria === k); return x.length ? h`<section><h2>${t}</h2><div class="voci">${x.map((v) => h`<article class="carta"><h3>${v.titolo}</h3>${k === 'liste' ? h`<ul>${D.vociLista([v], v.tipo).map((r) => h`<li>${r}</li>`)}</ul>` : h`<p>${righe(v.testo)}</p>`}<div class="riga"><button class="testo" data-az="copia-voce" data-id="${v.id}">Copia</button><button class="testo" data-az="modifica-voce" data-id="${v.id}">Modifica</button></div></article>`)}</div></section>` : ''; })}
  ${m.length ? '' : vuoto('Il manuale è vuoto.')}`;
}
function vRegistro() {
  const r = [...(S.dati.registro || [])].sort((a, b) => b.quando.localeCompare(a.quando)), giorni = [...new Set(r.map((x) => D.iso(new Date(x.quando))))];
  return h`${testa('Registro', 'Chi ha fatto che cosa. Le voci non si possono modificare.')}<div class="stretta">${giorni.map((g) => h`<section><h2>${D.dataBreve(g, oggi())}</h2><ul class="storia">${r.filter((x) => D.iso(new Date(x.quando)) === g).map((x) => h`<li><small>${momento(x.quando).split(', ')[1]}</small> ${nome(x.chi)} ${x.azione}: ${x.rif && trova('pratiche', x.rif) ? h`<a href="#/pratica/${x.rif}">${x.oggetto}</a>` : x.oggetto}</li>`)}</ul></section>`)}${r.length ? '' : vuoto('Ancora nessuna voce.')}</div>`;
}
const SCHEDE_IMPOSTAZIONI = { '': 'Generali', posta: 'Posta e agende', campanaro: 'Campanaro', dati: 'Dati e sicurezza' };
function vImpostazioni() {
  const cond = S.modo === 'condiviso', tema = mem.leggi('tema') || 'auto', notifiche = 'Notification' in self ? Notification.permission : 'assenti', qui = S.id in SCHEDE_IMPOSTAZIONI ? S.id : '';
  const corpo = {
    '': () => h`${cond ? h`<section class="carta"><h2>Account</h2><p>${nome(S.ruolo)}, ${config[S.ruolo].email}</p><div class="riga"><button class="b" data-az="google">${google.pronto ? 'Rinnova l’accesso a Google' : 'Collega Google'}</button><button class="b" data-az="esci">${icona('log-out')}Esci</button></div></section>` : ''}
  <section class="carta"><h2>Avvisi</h2><p>${mem.leggi('push') && notifiche === 'granted' ? 'Questo dispositivo riceve gli avvisi anche ad app chiusa.' : notifiche === 'denied' ? 'Le notifiche sono bloccate nelle impostazioni del dispositivo.' : 'Questo dispositivo può ricevere gli avvisi anche ad app chiusa. Su iPhone e iPad serve l’app installata nella schermata Home.'}</p>
    <div class="riga">${self.SQUILLA_PROVA ? '' : mem.leggi('push') && notifiche === 'granted' ? h`<button class="b" data-az="ferma-push">Disattiva qui</button>` : h`<button class="b" data-az="notifiche">${icona('bell')}Attiva su questo dispositivo</button>`}<button class="b" data-az="prova-suono">Ascolta la squilla</button><label class="interruttore"><input type="checkbox" data-cambia="suono" ${new Html(mem.leggi('suono') === false ? '' : 'checked')}>Suono</label></div></section>
  <section class="carta"><h2>Aspetto</h2><div class="scelte" role="group" aria-label="Tema">${[['auto', 'Come il dispositivo'], ['chiaro', 'Chiaro'], ['scuro', 'Scuro']].map(([k, t]) => h`<button data-az="tema" data-v="${k}" aria-pressed="${String(tema === k)}">${t}</button>`)}</div><p class="nota">Il menu si riduce alle sole icone con il pulsante in alto a sinistra, oppure con ${tasto('B')}.</p></section>
  <section class="carta"><h2>Informazioni</h2>${vVersione()}<p>© 2026 Paolo Benanti. Uso non commerciale secondo la licenza PolyForm Noncommercial 1.0.0. Per la licenza: <a href="mailto:info@paolobenanti.com">info@paolobenanti.com</a>.</p><p class="nota">L’icona e la schermata d’avvio sono una stilizzazione del disegno di Michelangelo per la piazza del Campidoglio.</p>${self.SQUILLA_PROVA ? '' : h`<p><a href="${guidaUrl()}" target="_blank" rel="noopener">Guida all’uso</a></p>`}</section>`,
    posta: () => (cond ? h`<section class="carta"><h2>Posta</h2>${S.ruolo === 'titolare' ? (postaAttiva() ? h`<p>${S.errorePosta || `Collegata. Le mail con l’etichetta “${ETICHETTA}” diventano pratiche quando Squilla è aperta su questo dispositivo. L’app vede oggetto, mittente e date, non il testo.`}</p><div class="riga"><button class="b" data-az="guarda-posta">${icona('mail')}Controlla ora</button><button class="b" data-az="scollega-posta">Scollega la posta</button></div>` : h`<p>Le mail con l’etichetta “${ETICHETTA}” possono diventare pratiche, e le risposte approvate partire dalla sua casella. L’app vede oggetto, mittente e date, non il testo.</p><div class="riga"><button class="b" data-az="collega-posta">${icona('mail')}Collega la posta</button></div>`)
    : h`<p>Per aprire le mail dalle pratiche, entri in Gmail nella casella delegata di ${nome('titolare')}, copi l’indirizzo dalla barra del browser e lo incolli qui.</p><form data-invio="casella"><label>Indirizzo della casella delegata<input name="casella" type="url" placeholder="https://mail.google.com/mail/u/0/d/…" value="${mem.leggi('casella')}"></label><button class="b">Salva</button></form>`}</section>
  ${vStanza()}${vAgende()}${vInvio()}` : vuoto('Nella prova posta e agende sono finte: qui non c’è nulla da impostare.')),
    campanaro: () => vCampanaro(),
    dati: () => h`${S.ruolo === 'titolare' ? h`<section class="carta"><h2>Copia di sicurezza</h2>${cond && scriptDa('0.6.0') ? vCopie() : h`<p>Scarica un file con tutti i dati, comprese le note riservate.</p>`}<div class="riga">${cond && scriptDa('0.6.0') ? h`<button class="b" data-az="copia-ora">Fai una copia adesso</button>` : ''}${self.SQUILLA_PROVA ? '' : h`<button class="b" data-az="esporta">${icona('download')}Scarica i dati</button>`}${cond ? '' : h`<button class="b" data-az="azzera">Rimetti i dati di esempio</button>`}</div></section>` : ''}
  ${cond ? h`<section class="carta"><h2>Altri dispositivi</h2><p>Con questo codice si collega un altro PC, Mac o telefono, oppure il dispositivo di ${nome(altro())}. Non contiene password: per entrare serve comunque uno dei due account.</p><div class="riga"><button class="b" data-az="copia-codice">${icona('copy')}Copia il codice</button><button class="b" data-az="copia-link">${icona('link')}Copia l’indirizzo</button></div></section>
  <section class="carta"><h2>Protezione dei dati</h2><p>${S.ruolo === 'titolare' ? 'Le regole dell’archivio stabiliscono chi può leggere e modificare. La verifica va eseguita dall’account dell’assistente.' : 'La verifica prova a leggere le note riservate e a cancellare una pratica inesistente: entrambi i tentativi devono essere respinti.'}</p><div class="riga">${S.ruolo === 'assistente' ? h`<button class="b" data-az="verifica">${icona('shield-check')}Verifica la protezione</button>` : h`<button class="b" data-az="copia-regole">${icona('copy')}Copia le regole</button>`}</div></section>` : ''}`,
  };
  return h`${testa('Impostazioni')}${schede(Object.entries(SCHEDE_IMPOSTAZIONI), qui, '#/impostazioni')}<div class="stretta">${corpo[qui]()}</div>`;
}

/* ---------- finestre ---------- */
function finestra(titolo, corpo, tasto, fatto, secondo) {
  FIN.innerHTML = h`<form method="dialog"><header><h2>${titolo}</h2><button type="button" class="nudo" data-chiudi aria-label="Chiudi">${icona('x')}</button></header>${corpo}<footer class="riga"><button type="button" class="b" data-chiudi>Annulla</button>${secondo ? h`<button class="b" name="_secondo">${secondo}</button>` : ''}<button class="b primo">${tasto}</button></footer></form>`;
  const f = $('form', FIN);
  f.onsubmit = (e) => { e.preventDefault(); const v = Object.fromEntries([...new FormData(f)].map(([k, x]) => [k, typeof x === 'string' ? x.trim() : x])); if (e.submitter?.name === '_secondo') v._secondo = true; if (fatto(v, f) !== false) FIN.close(); };
  if (!FIN.open) FIN.showModal();
  $('[autofocus]', FIN)?.focus();
}
FIN.addEventListener('click', (e) => { if (e.target === FIN || e.target.closest('[data-chiudi]')) FIN.close(); });
const opzioni = (o, v) => Object.entries(o).map(([k, t]) => h`<option value="${k}" ${new Html(k === (v || '') ? 'selected' : '')}>${t}</option>`);
const persone = () => ({ [S.ruolo]: 'Me', [altro()]: nome(altro()) });
const elencoPratiche = () => ({ '': 'Nessuna', ...Object.fromEntries(vivi('pratiche').filter((p) => p.stato !== 'rifiutato').map((p) => [p.id, p.titolo])) });

function finestraNuova() {
  FIN.innerHTML = h`<div class="scelta"><header><h2>Che cosa aggiungo?</h2><button class="nudo" data-chiudi aria-label="Chiudi">${icona('x')}</button></header>
    <button data-az="nuova-attivita">${icona('list-checks')}<span><strong>Attività</strong><small>Una cosa da fare, con chi e quando</small></span></button>
    <button data-az="nuova-pratica">${icona('folder-open')}<span><strong>Pratica</strong><small>Un invito, un viaggio, un progetto</small></span></button>
    <button data-az="nuova-mail">${icona('mail')}<span><strong>Mail</strong><small>${S.modo === 'condiviso' ? `Parte da ${config[S.ruolo].email}` : 'Una mail rapida dalla propria casella'}</small></span></button>
    ${geminiAttivo() ? h`<button data-az="gemini-invito">${icona('mail')}<span><strong>Pratica da un testo</strong><small>${motore()} legge un invito e compila la scheda</small></span></button>` : ''}
    ${traduce() ? h`<button data-az="traduci-testo">${icona('languages')}<span><strong>Traduzione</strong><small>Una mail o un messaggio, nella lingua che serve</small></span></button>` : ''}
    <button data-az="nuova-decisione">${icona('bell')}<span><strong>Decisione</strong><small>${S.ruolo === 'assistente' ? 'Una domanda a cui serve una risposta' : 'Una questione da non lasciare in sospeso'}</small></span></button></div>`;
  FIN.showModal();
}
function finestraAttivita(a, praticaId, testo, fatto) {
  finestra(a ? 'Attività' : 'Nuova attività', h`
    <label>Che cosa<input name="titolo" required autofocus autocomplete="off" value="${a?.titolo || testo}">${a ? '' : h`<small>Può scrivere anche data, ora e persona: “domani alle 15 @assistente”.</small>`}</label>
    <div class="due"><label>Chi<select name="responsabile">${opzioni(persone(), a?.responsabile || S.ruolo)}</select></label><label>Pratica<select name="praticaId">${opzioni(elencoPratiche(), a?.praticaId || praticaId)}</select></label></div>
    <div class="due"><label>Entro<input type="date" name="scadenza" value="${a?.scadenza}"></label><label>Ora<input type="time" name="ora" value="${a?.ora}"></label></div>
    <div class="due"><label>Si ripete<select name="ricorrenza">${opzioni(D.RICORRENZE, a?.ricorrenza)}</select></label><label>In attesa di<input name="attesaDi" autocomplete="off" placeholder="chi deve rispondere" value="${a?.attesaDi}"></label></div>
    ${a ? h`<button type="button" class="testo" data-az="archivia" data-r="attivita" data-id="${a.id}">Togli dall’elenco</button>` : ''}`, a ? 'Salva' : 'Aggiungi', (v) => {
    if (!a) { const r = D.leggiRiga(v.titolo, oggi(), S.ruolo); if (r.titolo) { v.titolo = r.titolo; v.scadenza ||= r.data; v.ora ||= r.ora; if (r.responsabile) v.responsabile = r.responsabile; } }
    if (v.ora && !v.scadenza) v.scadenza = oggi();
    v.stato = a?.stato === 'fatta' ? 'fatta' : v.attesaDi ? 'attesa' : 'aperta';
    scrivi([{ in: 'attivita', id: a?.id || nuovoId(), dati: v }], voce(a ? 'ha modificato l’attività' : v.responsabile === S.ruolo ? 'ha aggiunto l’attività' : `ha affidato a ${nome(v.responsabile)}`, v.titolo, v.praticaId));
    fatto?.();
  });
}
function finestraPratica(p0, bozza, fatto) {
  const p = p0, x = p0 || bozza;
  finestra(p ? 'Modifica la pratica' : 'Nuova pratica', h`
    <label>Titolo<input name="titolo" required autofocus autocomplete="off" value="${x?.titolo}"></label>
    <div class="due"><label>Tipo<select name="tipo">${opzioni(D.TIPI, x?.tipo || 'conferenza')}</select></label><label>Luogo<input name="luogo" value="${x?.luogo}"></label></div>
    <div class="due"><label>Data<input type="date" name="inizio" value="${x?.inizio}"></label><label>Fino al<input type="date" name="fine" value="${x?.fine}"></label></div>
    <div class="due"><label>Dalle<input type="time" name="ora" value="${x?.ora}"></label><label>Alle<input type="time" name="oraFine" value="${x?.oraFine}"></label></div>
    <div class="due"><label>Committente<input name="committente" value="${x?.committente}"></label><label>Contatto<input name="contatto" value="${x?.contatto}"></label></div>
    <div class="due"><label>Compenso<input name="compenso" value="${x?.compenso}"></label><label>Collegamento alla mail<input name="postaUrl" type="url" placeholder="https://mail.google.com/…" value="${x?.postaUrl}"></label></div>
    <label>Note<textarea name="note" rows="3">${x?.note}</textarea></label>`, p ? 'Salva' : 'Crea', (v, f) => {
    if (v.fine && !v.inizio) v.inizio = v.fine;
    if (v.fine && v.fine < v.inizio) { f.fine.setCustomValidity('La data finale precede quella iniziale.'); f.reportValidity(); f.fine.oninput = () => f.fine.setCustomValidity(''); return false; }
    const id = p?.id || nuovoId();
    scrivi([{ in: 'pratiche', id, dati: { ...v, ...(p ? {} : { stato: 'ricevuto' }) } }], voce(p ? 'ha modificato la pratica' : 'ha aperto la pratica', v.titolo, id));
    fatto?.();
    if (!p) location.hash = `#/pratica/${id}`;
    return true;
  });
}
function finestraDecisione(praticaId, d, testo, fatto) {
  const p = praticaId && trova('pratiche', praticaId), pre = p && ['ricevuto', 'valutazione'].includes(p.stato);
  finestra(d ? 'La questione' : S.ruolo === 'assistente' ? 'Chiedi una decisione' : 'Nuova questione', h`
    <label>Domanda<input name="domanda" required autofocus autocomplete="off" value="${d?.domanda || testo || (pre ? `Accettiamo: ${p.titolo}?` : '')}"></label>
    <label>${S.ruolo === 'assistente' ? 'La mia proposta' : 'Elementi utili'}<textarea name="proposta" rows="4">${d?.proposta}</textarea></label>
    <div class="due"><label>Entro<input type="date" name="entro" value="${d?.entro}"></label><label>Pratica<select name="praticaId">${opzioni(elencoPratiche(), d?.praticaId || praticaId)}</select></label></div>
    <label class="interruttore"><input type="checkbox" name="accetta" ${new Html((d ? d.accetta : pre || !praticaId) ? 'checked' : '')}>Se la pratica è in valutazione, un sì la accetta e un no la declina</label>`, d ? 'Riproponi' : 'Metti in coda', (v) => {
    const id = d?.id || nuovoId(), q = v.praticaId && trova('pratiche', v.praticaId);
    scrivi([{ in: 'decisioni', id, dati: { ...v, accetta: !!v.accetta && !!v.praticaId, stato: 'attesa', vista: false, ...(d ? {} : { risposta: '' }) } },
      ...(q?.stato === 'ricevuto' ? [{ in: 'pratiche', id: q.id, dati: { stato: 'valutazione' } }] : [])], voce(d ? 'ha riproposto' : 'ha chiesto una decisione', v.domanda, v.praticaId));
    fatto?.();
  });
}
function finestraVoce(m) {
  finestra(m ? 'Modifica la voce' : 'Nuova voce', h`
    <label>Titolo<input name="titolo" required autofocus value="${m?.titolo}"></label>
    <div class="due"><label>Categoria<select name="categoria">${opzioni(D.CATEGORIE, m?.categoria || 'regole')}</select></label><label>Per le liste: tipo di pratica<select name="tipo">${opzioni(D.TIPI, m?.tipo || 'conferenza')}</select></label></div>
    <label>Testo<textarea name="testo" rows="9" required>${m?.testo}</textarea><small>Nelle liste tipo, una voce per riga.</small></label>
    ${m ? h`<button type="button" class="testo" data-az="archivia" data-r="manuale" data-id="${m.id}">Togli dal manuale</button>` : ''}`, 'Salva', (v) => {
    if (v.categoria !== 'liste') v.tipo = '';
    scrivi([{ in: 'manuale', id: m?.id || nuovoId(), dati: v }], voce(m ? 'ha aggiornato nel manuale' : 'ha aggiunto al manuale', v.titolo));
  });
}
function finestraRisposta(praticaId, d, bozza, fatto) {
  const p = praticaId && trova('pratiche', praticaId), m = vivi('manuale'), firma = m.find((x) => x.categoria === 'firma')?.testo;
  const modelli = m.filter((x) => ['risposte', 'biografie'].includes(x.categoria)), mia = S.ruolo === 'titolare';
  const b = d?.bozza || { a: p?.postaA || M.persona((p?.contatto || '').split(',').pop()).email, cc: '', oggetto: p?.postaOggetto ? M.conRe(p.postaOggetto) : p?.titolo || '', testo: bozza || (firma ? `\n\n${firma}` : '') };
  const sola = inviaDaSola(), conAllegati = scriptDa('0.6.0');
  finestra(d ? 'La risposta' : p?.postaThread ? 'Prepara una risposta' : 'Prepara una mail', h`
    <div class="due"><label>A<input name="a" required value="${b.a}" autocomplete="off"></label><label>Cc<input name="cc" value="${b.cc}" autocomplete="off"></label></div>
    <label>Oggetto<input name="oggetto" required value="${b.oggetto}"></label>
    ${modelli.length ? h`<label>Inserisci dal Manuale<select name="modello"><option value="">Scelga un testo</option>${modelli.map((x) => h`<option value="${x.id}">${x.titolo}</option>`)}</select></label>` : ''}
    <label>Testo<textarea name="testo" rows="10" required autofocus>
${b.testo}</textarea></label>
    ${traduce() ? h`<div class="traduci"><span>Traduci in</span>${scegliLingua('lingua-bozza', mem.leggi('linguaScritta') || 'inglese')}<button type="button" class="b" data-az="traduci-bozza">${icona('languages')}Traduci con ${motore()}</button><small id="stato-traduzione" role="status"></small></div>` : ''}
    ${conAllegati ? vAllegati(p, b.allegati || []) : ''}
    <label>Aspetto una risposta entro<input type="date" name="attesaEntro" value="${d?.attesaEntro}"><small>Facoltativo. Crea un promemoria che si chiude quando arriva la risposta.</small></label>`, sola ? 'Invia' : 'Manda in approvazione', (v, f) => {
    const no = (k, m) => { f[k].setCustomValidity(m); f.reportValidity(); f[k].oninput = () => f[k].setCustomValidity(''); return false; };
    for (const k of ['a', 'cc']) if (!M.destinatari(v[k]) || (k === 'a' && !v.a)) return no(k, 'Un indirizzo non è valido.');
    const parte = sola && !v._secondo, resti = M.segnapostoRimasti(v.testo);
    if (parte && resti.length) return no('testo', `Prima di inviare va completato ${resti.join(' ')}`);
    const allegati = conAllegati ? [...f.querySelectorAll('[name=allegato]:checked')].map((x) => JSON.parse(x.value)) : b.allegati || [];
    if (allegati.length > 10 || allegati.reduce((t, x) => t + x.peso, 0) > 18e6) { avviso('Gli allegati sono troppi o superano i 18 MB.', { errore: true }); return false; }
    const id = d?.id || nuovoId(), bozza = { a: M.destinatari(v.a).join(', '), cc: M.destinatari(v.cc).join(', '), oggetto: v.oggetto, testo: v.testo, allegati }, autonoma = parte && !mia;
    const dati = { domanda: `${p?.postaThread ? 'Risposta' : 'Mail'} a ${bozza.a}`, bozza, attesaEntro: v.attesaEntro, praticaId: praticaId || '', stato: 'attesa', accetta: false, vista: false, autonoma, ...(d ? {} : { risposta: '' }) };
    scrivi([{ in: 'decisioni', id, dati }], parte ? null : voce(d && !d.autonoma ? 'ha corretto la mail' : 'ha preparato una mail', v.oggetto, praticaId));
    fatto?.(); if (parte) approva({ ...d, id, ...dati });
    return true;
  }, sola ? (mia ? 'Salva senza inviare' : 'Chiedi l’approvazione') : '');
  const f = $('form', FIN); f.dataset.pratica = praticaId || ''; f.addEventListener('change', (e) => { if (e.target.name === 'allegato') contaAllegati(f); });
  if (f.modello) f.modello.onchange = () => {
    const x = trova('manuale', f.modello.value); if (!x) return;
    const t = M.riempi(x.testo, p), c = f.testo.value, vuota = !c.replace(firma || '', '').trim();
    f.testo.value = vuota ? t + (firma && x.categoria === 'risposte' ? `\n\n${firma}` : '') : `${c}\n\n${t}`; f.modello.value = '';
  };
}
function finestraGemini(tipo, praticaId) {
  const viaggio = tipo === 'viaggio', invito = tipo === 'invito' || viaggio;
  finestra(viaggio ? 'Tappe da una prenotazione' : invito ? 'Pratica da un testo' : `Bozza con ${motore()}`, h`${invito ? '' : h`<label>Che cosa vuole dire<textarea name="istruzione" rows="3" required autofocus placeholder="Accetto, chiedo di spostare l’inizio alle 18 e di avere le domande in anticipo"></textarea></label>`}
    <label>${viaggio ? 'Testo della prenotazione' : invito ? 'Testo dell’invito' : 'Mail ricevuta, se serve'}<textarea name="testo" rows="${invito ? 10 : 6}" ${new Html(invito ? 'required autofocus' : '')} placeholder="${invito ? 'Incolli qui la mail o il messaggio' : 'Facoltativo: la incolli da Gmail'}"></textarea></label>
    <p class="nota">Il testo passa per ${motore()} e viene cancellato da Squilla appena letto. ${viaggio ? 'Tolga prima i numeri di documento e di carta: non servono. Le tappe torneranno qui da controllare.' : invito ? 'Prima di creare la pratica potrà correggere ogni campo.' : 'La mail non parte: la bozza torna qui da controllare.'}</p>`, `Chiedi a ${motore()}`, (v) => { chiedi({ tipo, testo: (v.testo || '').slice(0, 30000), istruzione: v.istruzione || '', praticaId: praticaId || '' }); });
}
function apriEsito(id) {
  const r = trova('richieste', id), via = () => scarta(id);
  if (r.tipo === 'traduci') {
    const e = r.esito;
    return finestra('Traduzione', h`<p class="nota">${[e.da && `Mail di ${e.da}, ${momento(e.quando)}`, e.lingua && `lingua di partenza: ${e.lingua}`].filter(Boolean).join(', ')}${e.tagliato ? '. Il testo era lungo: qui c’è solo la prima parte' : ''}${e.da || e.lingua ? '.' : ''} È una traduzione automatica: per date, cifre e condizioni guardi l’originale.</p><textarea rows="14" readonly aria-label="Traduzione">${e.testo}</textarea>`, 'Copia', (v) => { if (v._secondo) setTimeout(() => finestraRisposta(r.praticaId)); else copia(e.testo, 'Traduzione copiata.'); }, r.praticaId ? 'Rispondi' : '');
  }
  if (r.tipo === 'viaggio') {
    const l = r.esito.tappe, p = trova('pratiche', r.praticaId);
    if (!p) { avviso('La pratica non esiste più.'); return via(); }
    return finestra(`Tappe per “${p.titolo}”`, h`<p class="nota">Le confronti con la prenotazione. Dopo l’aggiunta ogni tappa si può correggere.</p><ul class="proposte">${l.map((t, i) => h`<li><input type="checkbox" name="si${i}" id="tp${i}" checked><label for="tp${i}">${V.titoloTappa(t)}<small>${D.dataBreve(t.data)}${t.ora ? `, ${t.ora}` : ''}${t.oraFine || t.dataFine ? ` – ${[t.dataFine && t.dataFine !== t.data && D.dataBreve(t.dataFine), t.oraFine].filter(Boolean).join(', ')}` : ''}${t.codice ? `, codice ${t.codice}` : ''}${t.nota ? `, ${t.nota}` : ''}</small></label></li>`)}</ul>`, 'Aggiungi le tappe scelte', (v) => {
      const scelte = l.filter((_, i) => v[`si${i}`]); via();
      if (scelte.length) scrivi(scelte.map((t) => ({ in: 'tappe', id: nuovoId(), dati: { ...t, praticaId: p.id } })), voce('ha aggiunto al viaggio', plurale(scelte.length, 'tappa', 'tappe'), p.id));
      location.hash = `#/pratica/${p.id}/viaggio`;
    });
  }
  if (r.tipo === 'invito') finestraPratica(null, r.esito, via); else finestraRisposta(r.praticaId, null, r.esito.testo, via);
}
const conferma = (t, testo, tasto, fatto) => finestra(t, h`<p>${testo}</p>`, tasto, () => { fatto(); });
async function copia(t, detto) {
  try { await navigator.clipboard.writeText(t); avviso(detto); }
  catch { finestra('Copi il testo', h`<textarea class="codice" rows="10" readonly>${t}</textarea>`, 'Fatto', () => {}); $('textarea', FIN).select(); }
}

function scaricaFile(testo, tipo, nomeFile) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([testo], { type: tipo }));
  a.download = nomeFile; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* ---------- azioni ---------- */
const AZIONI = {
  ricarica() { ricarica(); }, 'controlla-versione'() { controllaVersione(true); },
  prova() { mem.scrivi('modo', 'prova'); entraProva(); },
  'fine-prova'() { mem.scrivi('modo', config ? 'condiviso' : null); location.hash = ''; location.reload(); },
  'cambia-ruolo'() { S.posta = null; caselle.clear(); S.ruolo = archivio.ruolo = altro(); S.filtroAttivita = 'tutte'; mem.scrivi('ruoloProva', S.ruolo); segui(); },
  'mostra-codice'() { schermo(conCodice()); }, 'mostra-config'() { schermo(configura()); }, indietro() { schermo(benvenuto()); },
  prosegui() { mem.scrivi('modo', 'condiviso'); entraCondiviso(); },
  scollega() { mem.scrivi('modo', null); mem.scrivi('config', null); mem.scrivi('agenda', null); location.reload(); },
  google: collegaGoogle,
  async esci() { if (mem.leggi('push')) await fermaPush(); google.imposta(null); casella().imposta(null); mem.scrivi('agenda', null); S.fermi.forEach((f) => f()); S.fermi = []; await archivio.esci(); location.reload(); },
  nuova: finestraNuova,
  altro() {
    const telefono = matchMedia('(max-width: 760px)').matches, l = [...(telefono ? LAVORO.filter((x) => !FONDO.includes(x)) : []), ...STRUMENTI, ['impostazioni', 'Impostazioni', 'settings']];
    FIN.innerHTML = h`<div class="scelta fitta"><header><h2>Altro</h2><button class="nudo" data-chiudi aria-label="Chiudi">${icona('x')}</button></header><button data-az="cerca">${icona('search')}<span><strong>Cerca</strong></span></button>${l.map(([k, t, i]) => k === 'calendario' ? voceCalendario(true) : h`<a href="#/${k}" data-chiudi>${icona(i)}<span><strong>${t}</strong></span></a>`)}${self.SQUILLA_PROVA ? '' : h`<a href="${guidaUrl()}" target="_blank" rel="noopener" data-chiudi>${icona('circle-help')}<span><strong>Guida</strong></span></a>`}</div>`; FIN.showModal();
  },
  menu() { document.activeElement?.blur(); mem.scrivi('menu', menuRidotto() ? 'largo' : 'ridotto'); disegna(); setTimeout(() => $('[data-az=menu]')?.focus({ preventScroll: true })); },
  strumenti() { mem.scrivi('strumenti', mem.leggi('strumenti') === false); disegna(); }, cerca: finestraCerca,
  'primi-passi-via'() { mem.scrivi('primiPassi', 'chiusi'); disegna(); },
  'nuova-attivita'() { finestraAttivita(null, S.pagina === 'pratica' ? S.id : ''); }, 'modifica-attivita'(b) { finestraAttivita(trova('attivita', b.dataset.id)); },
  'nuova-pratica'() { finestraPratica(); }, 'stato-pratica'(b) { cambiaStato(b.dataset.id, b.dataset.v); }, 'modifica-pratica'(b) { finestraPratica(trova('pratiche', b.dataset.id)); },
  'nuova-decisione'(b) { finestraDecisione(b.dataset.id || (S.pagina === 'pratica' ? S.id : '')); }, riproponi(b) { const d = trova('decisioni', b.dataset.id); d.bozza ? finestraRisposta(d.praticaId, d) : finestraDecisione(d.praticaId, d); },
  'nuova-risposta'(b) { finestraRisposta(b.dataset.id); }, approva(b) { approva(trova('decisioni', b.dataset.id), b.dataset.v); },
  'traduci-mail'(b) { finestraTraduci(b.dataset.id); }, 'traduci-testo'() { finestraTraduci(); }, 'traduci-bozza'() { traduciBozza(); }, 'bozza-originale'() { const f = $('form', FIN); f.testo.value = S.originale; $('#stato-traduzione').innerHTML = ''; },
  'copia-ora'() { chiediServizio({ tipo: 'copia' }, 'Copia richiesta: compare qui fra un minuto.'); }, 'aggiorna-allegati'() { chiediServizio({ tipo: 'allegati' }, 'Aggiorno l’elenco: di solito basta un minuto.'); },
  async 'crea-allegati'() {
    if (daCampanaro()) return chiediServizio({ tipo: 'cartella', scopo: 'allegati' }, 'La cartella arriva entro un minuto.');
    const c = await conGoogle(() => google.creaCartella('Allegati standard', config[altro()].email)); if (!c) return;
    await scrivi([{ in: 'servizio', id: 'impostazioni', dati: { allegatiId: c.id } }], voce('ha creato la cartella', 'Allegati standard')); chiediServizio({ tipo: 'allegati' }, c.condivisa ? `Cartella creata e condivisa con ${nome(altro())}.` : 'Cartella creata, ma va condivisa a mano da Drive.');
  },
  stampa() { print(); },
  'nuova-tappa'(b) { finestraTappa(b.dataset.id); }, 'modifica-tappa'(b) { const t = trova('tappe', b.dataset.id); finestraTappa(t.praticaId, t); }, 'tappa-agenda'(b) { tappaInAgenda(trova('tappe', b.dataset.id)); },
  async 'togli-tappa'(b) {
    const t = trova('tappe', b.dataset.id), n = V.titoloTappa(t); if (FIN.open) FIN.close();
    if (t.eventoId && daCampanaro()) chiediEvento('tappe', t.id);
    else if (t.eventoId && !await conGoogle(async () => { await google.togliEvento(calendarioDi(t), t.eventoId); return true; })) return avviso('La tappa è ancora in agenda, quindi non l’ho tolta.', { errore: true });
    scrivi([{ in: 'tappe', id: t.id, dati: { archiviata: true, ...(daCampanaro() ? {} : { eventoId: '' }) } }], voce('ha tolto la tappa', n, t.praticaId)); if (t.eventoId) caricaAgenda();
    avviso(`Tolta: ${n}`, { annulla: () => scrivi([{ in: 'tappe', id: t.id, dati: { archiviata: false } }], voce('ha ripristinato', n, t.praticaId)) });
  },
  'apri-casella': apriCasella, 'nuova-mail'() { finestraMail(); }, 'aggiorna-posta'() { caricaPosta(true); }, 'altre-mail'() { altreMail(); },
  'vista-posta'(b) { S.posta = { vista: b.dataset.v, q: '', fili: null }; if (S.id) location.hash = '#/posta'; else caricaPosta(true); },
  'rispondi-mail'(b) { const m = S.posta.messaggi.find((x) => x.id === b.dataset.id); finestraMail(preparaRisposta(m, ioMail(), b.dataset.v, `Il ${D.dataBreve(D.iso(new Date(m.quando)))} alle ${momento(m.quando).split(', ')[1]}`, firmaMail()), b.dataset.v, m.id); },
  'archivia-mail'(b) { const id = b.dataset.id; muoviFilo(id, 'Archiviata.', () => casella().etichette(id, [], ['INBOX']), () => casella().etichette(id, ['INBOX'], [])); },
  'cestina-mail'(b) { const id = b.dataset.id; muoviFilo(id, 'Nel cestino.', () => casella().cestina(id), () => casella().ripesca(id)); },
  'non-letta'(b) { const id = b.dataset.id; muoviFilo(id, 'Segnata da leggere.', () => casella().etichette(id, ['UNREAD'], [])); },
  'mail-pratica'(b) { mailInPratica(b.dataset.id); }, 'traduci-messaggio'(b) { finestraTraduci('', S.posta.messaggi.find((x) => x.id === b.dataset.id).testo); }, 'scarica-allegato'(b) { scaricaAllegato(b); },
  'nuova-spesa'(b) { finestraSpesa(b.dataset.id); }, 'modifica-spesa'(b) { const s = trova('spese', b.dataset.id); finestraSpesa(s.praticaId, s); },
  'segna-rimborso'(b) { segnaRimborso(b.dataset.id, b.dataset.v); }, 'mail-rimborso'(b) { mailRimborso(b.dataset.id, b.dataset.v); }, 'gemini-viaggio'(b) { finestraGemini('viaggio', b.dataset.id); },
  'csv-spese'() { scaricaFile(V.csvSpese(vivi('spese'), (id) => trova('pratiche', id)?.titolo || ''), 'text/csv;charset=utf-8', `squilla-spese-${oggi()}.csv`); },
  'gemini-invito'() { finestraGemini('invito'); }, 'gemini-risposta'(b) { finestraGemini('risposta', b.dataset.id); }, 'apri-esito'(b) { apriEsito(b.dataset.id); }, 'scarta-esito'(b) { scarta(b.dataset.id); },
  'gemini-verbale'(b) { (S.dati.richieste || []).filter((r) => r.verbaleId === b.dataset.id).forEach((r) => scarta(r.id)); chiedi({ tipo: 'verbale', verbaleId: b.dataset.id }); },
  'condividi-verbale'(b) { const v = trova('verbali', b.dataset.id); scrivi([{ in: 'verbali', id: v.id, dati: { condiviso: !v.condiviso } }], v.condiviso ? null : voce('ha condiviso un verbale', v.titolo, v.praticaId)); avviso(v.condiviso ? 'Ora lo vede solo lei.' : `${nome('assistente')} può leggere questo verbale.`); },
  'chiudi-verbale'(b) { chiudiVerbale(b.dataset.id, [], trova('verbali', b.dataset.id).praticaId || ''); },
  'cancella-verbale'(b) { const id = b.dataset.id; conferma('Cancellare il verbale da Squilla?', 'Gli appunti restano in Drive. Se la riunione è di questi giorni, il campanaro può raccoglierli di nuovo: in quel caso usi “Chiudi senza creare”.', 'Cancella', () => { scrivi([{ in: 'verbali', id, via: true }]); location.hash = '#/verbali'; }); },
  'mail-letta'(b) { scrivi([{ in: 'pratiche', id: b.dataset.id, dati: { postaNuova: '' } }]); },
  async 'collega-posta'() { mem.scrivi('posta', true); google.imposta(null); await collegaGoogle(); if (!google.pronto) mem.scrivi('posta', null); disegna(); },
  'posta-no'() { mem.scrivi('posta', false); disegna(); }, 'scollega-posta'() { mem.scrivi('posta', false); google.imposta(null); disegna(); avviso('Squilla non guarda più la posta. Ricolleghi Google per l’agenda.'); },
  'guarda-posta'() { guardaPosta(true); },
  'nuova-voce'() { finestraVoce(); }, 'modifica-voce'(b) { finestraVoce(trova('manuale', b.dataset.id)); },
  'copia-voce'(b) { copia(trova('manuale', b.dataset.id).testo, 'Testo copiato.'); },
  'modelli-iniziali'() { scrivi(Object.entries(MODELLI).map(([id, dati]) => ({ in: 'manuale', id, dati: { ...dati, archiviata: false } })), voce('ha aggiunto al manuale', 'le risposte modello')); },
  'liste-iniziali'() { scrivi(Object.entries(manualeIniziale()).map(([id, dati]) => ({ in: 'manuale', id, dati: { ...dati, archiviata: false } })), voce('ha aggiunto al manuale', 'le liste tipo di partenza')); },
  rispondi(b) { rispondi(b.dataset.id, b.dataset.v); },
  vista(b) { scrivi([{ in: 'decisioni', id: b.dataset.id, dati: { vista: true } }]); },
  spunta(b) { spunta(b.dataset.id); },
  archivia(b) {
    const { r, id } = b.dataset, x = trova(r, id), t = x.titolo || x.domanda || x.nome; if (FIN.open) FIN.close();
    scrivi([{ in: r, id, dati: { archiviata: true } }], voce('ha archiviato', t, r === 'pratiche' ? id : x.praticaId)); if (r === 'pratiche') location.hash = '#/pratiche';
    avviso(`Archiviato: ${t}`, { annulla: () => scrivi([{ in: r, id, dati: { archiviata: false } }], voce('ha ripristinato', t, r === 'pratiche' ? id : x.praticaId)) });
  },
  ripristina(b) { scrivi([{ in: 'pratiche', id: b.dataset.id, dati: { archiviata: false } }], voce('ha ripristinato', trova('pratiche', b.dataset.id).titolo, b.dataset.id)); },
  'cancella-pratica'(b) {
    const id = b.dataset.id, p = trova('pratiche', id);
    conferma('Cancellare la pratica?', `“${p.titolo}” sparirà con decisioni, attività, tappe, spese, scambi e note collegate. I file in Drive e l’evento in agenda restano dove sono. L’operazione non si può annullare.`, 'Cancella per sempre', () => {
      const ops = [p.postaThread ? { in: 'pratiche', id, sostituisci: true, dati: { cancellata: true, archiviata: true, postaThread: p.postaThread } } : { in: 'pratiche', id, via: true }];
      for (const r of ['decisioni', 'attivita', 'file', 'commenti', ...(S.regoleVecchie ? [] : NUOVE)]) (S.dati[r] || []).filter((x) => x.praticaId === id).forEach((x) => ops.push({ in: r, id: x.id, via: true }));
      if (trova('riservate', id)) ops.push({ in: 'riservate', id, via: true });
      scrivi(ops, voce('ha cancellato la pratica', p.titolo)); location.hash = '#/pratiche';
    });
  },
  'filtro-pratiche'(b) { S.filtroPratiche = b.dataset.v; disegna(); }, 'filtro-attivita'(b) { S.filtroAttivita = b.dataset.v; disegna(); },
  'crea-evento'(b) { agendaPratica(b.dataset.id, ['ricevuto', 'valutazione'].includes(trova('pratiche', b.dataset.id).stato)); },
  'aggiorna-evento'(b) { agendaPratica(b.dataset.id, ['ricevuto', 'valutazione'].includes(trova('pratiche', b.dataset.id).stato)); },
  'conferma-evento'(b) { agendaPratica(b.dataset.id, false); },
  async 'togli-evento'(b) {
    const p = trova('pratiche', b.dataset.id);
    if (daCampanaro()) return chiediEvento('pratiche', p.id);
    const ok = await conGoogle(async () => { await google.togliEvento(calendarioDi(p), p.eventoId); return true; });
    if (ok) { scrivi([{ in: 'pratiche', id: p.id, dati: { eventoId: '', eventoUrl: '', eventoOpzione: false } }], voce('ha tolto dall’agenda', p.titolo, p.id)); caricaAgenda(); }
  },
  async 'crea-cartella'(b) {
    const p = trova('pratiche', b.dataset.id); b.disabled = true;
    if (daCampanaro()) return chiediServizio({ tipo: 'cartella', praticaId: p.id }, 'La cartella arriva entro un minuto.');
    const c = await conGoogle(() => google.creaCartella([p.inizio, p.titolo].filter(Boolean).join(' '), config[altro()].email));
    b.disabled = false; if (!c) return;
    scrivi([{ in: 'pratiche', id: p.id, dati: { cartellaId: c.id, cartellaUrl: c.url } }], voce('ha creato la cartella', p.titolo, p.id));
    if (!c.condivisa) avviso('La cartella c’è, ma va condivisa a mano da Drive.', { errore: true });
  },
  'nuovo-link'(b) {
    const id = b.dataset.id;
    finestra('Aggiungi un collegamento', h`<label>Indirizzo<input name="url" type="url" required autofocus placeholder="https://"></label><label>Nome<input name="nome" required></label>`, 'Aggiungi', (v) => { scrivi([{ in: 'file', id: nuovoId(), dati: { ...v, praticaId: id } }], voce('ha aggiunto il file', v.nome, id)); });
  },
  tema(b) { mem.scrivi('tema', b.dataset.v); document.documentElement.dataset.tema = b.dataset.v; disegna(); },
  notifiche: attivaPush, 'ferma-push': fermaPush,
  'briefing-letto'() { mem.scrivi('briefingLetto', oggi()); disegna(); },
  async 'copia-campanaro'() { try { copia(await preparaCampanaro(config, SCRIPT), 'Script copiato.'); } catch { avviso('Lo script non si scarica: controlli la connessione.', { errore: true }); } },
  async 'copia-manifesto'() { try { copia(await manifesto(), 'Manifest copiato.'); } catch { avviso('Il manifest non si scarica: controlli la connessione.', { errore: true }); } },
  'prova-suono'() { const p = mem.leggi('suono'); mem.scrivi('suono', true); suona(); mem.scrivi('suono', p); },
  'copia-regole'() { copia(regole(config.titolare.email, config.assistente.email), 'Regole copiate.'); },
  'copia-codice'() { copia(D.creaCodice(config), 'Codice copiato.'); }, 'copia-link'() { copia(`${location.origin}${location.pathname}#collega=${D.creaCodice(config)}`, 'Indirizzo copiato.'); },
  async verifica() {
    const r = await archivio.verificaProtezione().catch(() => null);
    if (!r) return avviso('Verifica non riuscita: serve la connessione.', { errore: true });
    mem.scrivi('protezione', !!(r.riservate && r.cancellazione)); disegna();
    avviso(r.riservate && r.cancellazione ? 'Protezione attiva: entrambi i tentativi sono stati respinti.' : 'Attenzione: le regole dell’archivio non sono quelle di Squilla. Vanno pubblicate di nuovo.', { errore: !(r.riservate && r.cancellazione) });
  },
  'filo-finestra'() { apriFilo(); },
  'filo-azioni'(b) { azioniMessaggio(trova('messaggi', b.dataset.id)); },
  'filo-attivita'(b) { const m = trova('messaggi', b.dataset.id); finestraAttivita(null, '', titoloDa(m.testo), () => segnaFatto(m, 'Attività', '#/attivita')); },
  'filo-decisione'(b) { const m = trova('messaggi', b.dataset.id); finestraDecisione('', null, titoloDa(m.testo), () => segnaFatto(m, 'Decisione', '#/decisioni')); },
  'filo-pratica'(b) { inPratica(trova('messaggi', b.dataset.id)); },
  'filo-copia'(b) { copia(trova('messaggi', b.dataset.id).testo, 'Testo copiato.'); },
  'filo-cancella'(b) { const id = b.dataset.id; conferma('Cancellare il messaggio?', `Sparisce anche per ${nome(altro())}.`, 'Cancella', () => scrivi([{ in: 'messaggi', id, via: true }])); },
  chiama(b) { chiama(b.dataset.v); }, 'chiama-annulla'(b) { esitoChiamata(b.dataset.id, 'annullata'); },
  'chiama-rispondi'(b) { esitoChiamata(b.dataset.id, 'risposta'); if (S.modo === 'prova') avviso('Nella prova la stanza non si apre.'); },
  'chiama-no'(b) { esitoChiamata(b.dataset.id, 'rifiutata'); },
  esporta() {
    scaricaFile(JSON.stringify({ app: 'Squilla', versione: VERSIONE, esportatoIl: new Date().toISOString(), dati: S.dati }, null, 2), 'application/json', `squilla-${oggi()}.json`);
  },
  azzera() { conferma('Rimettere i dati di esempio?', 'Le modifiche fatte durante la prova andranno perse.', 'Rimetti', () => archivio.azzera()); },
};
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[data-finestra]'); if (a) return finestraFuori(a, e);
  /* La finestra di Google va aperta dal clic, altrimenti il browser la blocca. */
  if (e.target.closest('a[href="#/posta"]') && S.modo === 'condiviso' && !casella().pronta) apriCasella();
});
document.addEventListener('click', (e) => { const b = e.target.closest('[data-az]'); if (b) { if (FIN.open && b.closest('.scelta')) FIN.close(); const fai = () => AZIONI[b.dataset.az]?.(b); b.tagName === 'A' ? setTimeout(fai) : fai(); } });

const INVII = {
  verbale(f, v) {
    const scelti = []; for (let i = 0; `t${i}` in v; i += 1) if (v[`si${i}`] && v[`t${i}`]) scelti.push({ testo: v[`t${i}`], responsabile: v[`r${i}`], scadenza: v[`d${i}`] });
    chiudiVerbale(f.dataset.id, scelti, v.praticaId);
  },
  servizio(f, v) {
    if (!!v.silenzioDa !== !!v.silenzioA) return avviso('Per il silenzio servono entrambi gli orari.', { errore: true });
    scrivi([{ in: 'servizio', id: 'impostazioni', dati: { briefingOra: v.briefingOra, briefing: !!v.briefing, fineSettimana: !!v.fineSettimana, silenzioDa: v.silenzioDa, silenzioA: v.silenzioA } }]); avviso('Salvato.');
  },
  allegati(f, v) {
    const id = M.idDrive(v.cartella);
    if (v.cartella && (!id || !/folders/.test(v.cartella))) return avviso('Non sembra l’indirizzo di una cartella di Drive.', { errore: true });
    scrivi([{ in: 'servizio', id: 'impostazioni', dati: { allegatiId: id } }]); chiediServizio({ tipo: 'allegati' }, 'Salvato. L’elenco dei file arriva in un minuto.');
  },
  async ripristino(f, v) {
    const file = f.file.files[0], modo = v.modo;
    if (!file && !v.copiaId) return avviso('Scelga una copia o un file.', { errore: true });
    let testo = '';
    if (file) {
      try { testo = await file.text(); const c = JSON.parse(testo); if (c.app !== 'Squilla' || !c.dati) throw new Error(); } catch { return avviso('Questo file non è una copia di Squilla.', { errore: true }); }
      if (testo.length > 15e6) return avviso('Il file è troppo grande.', { errore: true });
    }
    conferma('Ripristinare questa copia?', modo === 'tutto' ? 'Le voci presenti nella copia torneranno com’erano allora; quelle create dopo restano. Le mail già inviate non cambiano. Prima Squilla salva una copia dello stato attuale.' : 'Squilla rimette le voci che non ci sono più, comprese quelle cancellate di proposito, e non tocca le altre. Prima salva una copia dello stato attuale.', 'Ripristina', async () => {
      const id = nuovoId(), pezzi = testo.match(/[\s\S]{1,200000}/g) || [];
      for (let i = 0; i < pezzi.length; i += 1) await scrivi([{ in: 'richieste', id: nuovoId(), dati: { tipo: 'pezzo', per: id, n: i, testo: pezzi[i], di: S.ruolo, stato: 'attesa' } }]);
      chiediServizio({ tipo: 'ripristino', modo, copiaId: file ? '' : v.copiaId, pezzi: pezzi.length }, 'Ripristino richiesto: di solito bastano un paio di minuti.', id);
    });
  },
  script(f, v) {
    const u = indirizzoScript(v.scriptUrl);
    if (v.scriptUrl && !u) return avviso('Non sembra l’indirizzo di uno script: comincia con “https://script.google.com/” e contiene “/projects/”.', { errore: true });
    scrivi([{ in: 'servizio', id: 'impostazioni', dati: { scriptUrl: u } }]); avviso(u ? 'Salvato: ora il pulsante apre il Campanaro.' : 'Indirizzo tolto.');
  },
  'cerca-posta'(f, v) { S.posta = { ...S.posta, q: v.q, vista: v.q ? '' : 'arrivo', fili: null }; if (S.id) location.hash = '#/posta'; else caricaPosta(true); },
  casella(f, v) { const c = M.leggiCasella(v.casella); if (v.casella && !c) return avviso('Non sembra l’indirizzo di una casella delegata: deve contenere “/d/”.', { errore: true }); mem.scrivi('casella', c || null); avviso('Salvato.'); },
  stanza(f, v) {
    const u = stanzaMeet(v.stanza);
    if (v.stanza && !u) return avviso('Non sembra l’indirizzo di una stanza: ha la forma “https://meet.google.com/abc-defg-hij”.', { errore: true });
    scrivi([{ in: 'servizio', id: 'impostazioni', dati: { stanza: u } }]); avviso(u ? 'Salvato: ora potete chiamarvi dal filo diretto.' : 'Stanza tolta.');
  },
  filo(f, v) { if (!v.testo) return; f.reset(); S.inFondo = true; inviaFilo({ tipo: 'testo', testo: v.testo }); $('#filo-testo')?.focus(); },
  veloce(f, v) {
    if (!v.riga) return;
    const r = D.leggiRiga(v.riga, oggi(), S.ruolo), chi = r.responsabile || S.ruolo, praticaId = f.dataset.id || '';
    if (!r.titolo) return avviso('Manca che cosa c’è da fare.');
    f.reset(); scrivi([{ in: 'attivita', id: nuovoId(), dati: { titolo: r.titolo, scadenza: r.data, ora: r.ora, responsabile: chi, stato: 'aperta', praticaId } }], voce(chi === S.ruolo ? 'ha aggiunto l’attività' : `ha affidato a ${nome(chi)}`, r.titolo, praticaId));
    avviso(`${r.titolo}: ${chi === S.ruolo ? 'a me' : nome(chi)}${r.data ? `, ${D.dataBreve(r.data, oggi())}` : ', senza data'}${r.ora ? ` alle ${r.ora}` : ''}.`);
  },
  commento(f, v) { if (!v.testo) return; f.reset(); const p = trova('pratiche', f.dataset.id); scrivi([{ in: 'commenti', id: nuovoId(), dati: { testo: v.testo, praticaId: p.id } }], voce('ha scritto un messaggio', p.titolo, p.id)); },
  riservata(f, v) { scrivi([{ in: 'riservate', id: f.dataset.id, dati: { testo: v.testo } }]); avviso('Nota salvata. La vede solo lei.'); },
  codice(f, v) { const c = D.leggiCodice(v.codice); if (!c) return avviso('Il codice non è completo.', { errore: true }); config = c; mem.scrivi('config', c); mem.scrivi('modo', 'condiviso'); entraCondiviso(); },
  config(f, v) {
    const fb = D.leggiFirebase(v.firebase), te = v.te.toLowerCase(), ae = v.ae.toLowerCase();
    if (!fb) return avviso('Nella configurazione mancano alcuni valori: la copi per intero, da “const firebaseConfig” alla parentesi finale.', { errore: true });
    if (!D.emailValida(te) || !D.emailValida(ae) || te === ae) return avviso('Servono due indirizzi validi e diversi.', { errore: true });
    config = { firebase: fb, titolare: { email: te, nome: v.tn }, assistente: { email: ae, nome: v.an } };
    mem.scrivi('config', config); schermo(mostraRegole());
  },
};
document.addEventListener('submit', (e) => {
  const k = e.target.dataset.invio; if (!k) return;
  e.preventDefault(); INVII[k](e.target, Object.fromEntries([...new FormData(e.target)].map(([a, b]) => [a, String(b).trim()])));
});
document.addEventListener('change', async (e) => {
  const c = e.target, k = c.dataset.cambia;
  if (k === 'stato') cambiaStato(c.dataset.id, c.value);
  if (k === 'invio-diretto') scrivi([{ in: 'servizio', id: 'impostazioni', dati: { invioDiretto: c.checked } }], voce(c.checked ? 'ha permesso l’invio senza approvazione' : 'ha tolto l’invio senza approvazione', nome('assistente')));
  if (k === 'allegato-nuovo') await allegaDalDispositivo(c);
  if (k === 'mail-file') c.form.aggiungi(c);
  if (k === 'anno') { S.anno = c.value; disegna(); }
  if (k === 'suono') mem.scrivi('suono', c.checked);
  if (k === 'carica') {
    const p = trova('pratiche', c.dataset.id);
    for (const f of c.files) {
      if (daCampanaro() && f.size <= PESO_CAMPANARO) { if (!await mandaFile(p.id, f, f.name)) break; continue; }
      const r = await conGoogle(async () => {
        try { return await google.carica(f, p.cartellaId); }
        catch (x) { if ([403, 404].includes(x.stato)) throw new Error('questa cartella è stata creata dall’altro account. Apra la cartella in Drive e aggiunga lì il file'); throw x; }
      });
      if (!r) break;
      scrivi([{ in: 'file', id: nuovoId(), dati: { nome: r.name, url: r.webViewLink, praticaId: p.id } }], voce('ha caricato', r.name, p.id));
    }
  }
});
document.addEventListener('input', (e) => { if (e.target.dataset.digita === 'cerca') { S.cerca = e.target.value; disegna(); } });
document.addEventListener('keydown', (e) => {
  const t = e.key.toLowerCase(), comando = (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey;
  if (comando && t === 'k' && S.ruolo) { e.preventDefault(); if (FIN.open && $('#cerca-tutto')) return FIN.close(); if (!FIN.open) finestraCerca(); return; }
  if (comando && t === 'b' && S.ruolo && !FIN.open && matchMedia('(min-width: 761px)').matches) { e.preventDefault(); AZIONI.menu(); return; }
  if (e.key.toLowerCase() === 'n' && !e.ctrlKey && !e.metaKey && !e.altKey && S.ruolo && !FIN.open && !e.target.closest('input,textarea,select')) { e.preventDefault(); finestraNuova(); }
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) controllaVersione(); });
setInterval(() => { if (!document.hidden) controllaVersione(); }, 15 * 60e3);
dettoAggiornata(); controllaVersione();
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.ruolo) { if (ultimoGiorno !== oggi()) ultimoGiorno = oggi(); caricaAgenda(); } });
setInterval(() => { if (S.ruolo && (ultimoGiorno !== oggi() || !document.hidden)) { ultimoGiorno = oggi(); caricaAgenda(); } }, 5 * 60e3);
if ('serviceWorker' in navigator && location.protocol.startsWith('http') && !self.SQUILLA_PROVA) navigator.serviceWorker.register('sw.js').catch(() => {});

avvia();
