/* Squilla, il campanaro: Copyright (c) 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0.
   Gira in Google Apps Script con l'account di chi decide. Non si incolla a mano da qui:
   Squilla prepara la versione completa in Impostazioni, sezione “Campanaro”. */
const CONFIG = {/*CONFIG*/};

/* Da eseguire una volta sola dall'editor. Ripeterla non crea doppioni. */
function avvia() {
  ferma();
  leggiDoc_('servizio', 'impostazioni');
  try { chiama_('https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=1&q=in%3Ainbox'); }
  catch (e) { if (e.stato === 403) throw new Error('Mancano i nuovi permessi: copi da Squilla anche il manifest (appsscript.json), salvi ed esegua di nuovo avvia. Dettaglio: ' + e.message); throw e; }
  const p = PropertiesService.getScriptProperties();
  if (!p.getProperty('ultimo')) p.setProperty('ultimo', new Date().toISOString());
  ScriptApp.newTrigger('ogniMinuto').timeBased().everyMinutes(1).create();
  battito_('');
  avvisa_('titolare', { titolo: 'Il campanaro è al lavoro', corpo: 'Da ora gli avvisi arrivano anche ad app chiusa.', vai: '#/oggi' });
  console.log('Tutto pronto. Può chiudere questa pagina.');
}
function ferma() { ScriptApp.getProjectTriggers().forEach((t) => ScriptApp.deleteTrigger(t)); }

function ogniMinuto() {
  const chiave = LockService.getScriptLock();
  if (!chiave.tryLock(500)) return;
  const errori = [], prova = (nome, f) => { try { f(); } catch (e) { console.error(nome, e); errori.push(`${nome}: ${e.message}`); } };
  try {
    const p = PropertiesService.getScriptProperties(), ora = Date.now();
    let imp = {};
    prova('impostazioni', () => { imp = leggiDoc_('servizio', 'impostazioni') || {}; });
    prova('avvisi', () => suona_(p, imp));
    prova('promemoria', () => promemoria_(p));
    prova('briefing', () => briefing_(p, imp));
    if (ora - Number(p.getProperty('agendaAl') || 0) > 5 * 60e3 - 5e3) { p.setProperty('agendaAl', String(ora)); prova('agenda', copiaAgenda_); }
    if (ora - Number(p.getProperty('postaAl') || 0) > 5 * 60e3 - 5e3) { p.setProperty('postaAl', String(ora)); prova('posta', posta_); }
    if (ora - Number(p.getProperty('verbaliAl') || 0) > 15 * 60e3 - 5e3) { p.setProperty('verbaliAl', String(ora)); prova('verbali', verbali_); }
    if (ora - Number(p.getProperty('allegatiAl') || 0) > 15 * 60e3 - 5e3) { p.setProperty('allegatiAl', String(ora)); prova('allegati', () => elencaAllegati_(imp)); }
    if (ora - Number(p.getProperty('copiaAl') || 0) > 7 * 864e5 && ora - Number(p.getProperty('copiaProva') || 0) > 36e5) {
      p.setProperty('copiaProva', String(ora)); prova('copia', () => { copia_(); p.setProperty('copiaAl', String(ora)); });
    }
    /* Se qualcuno sta lavorando, si resta in ascolto per il resto del minuto: la richiesta successiva non deve aspettare. */
    let lavoro = 0, ultima = Date.now();
    prova('richieste', () => { lavoro = richieste_(p, imp); });
    prova('filo', () => { lavoro += filo_(imp); });
    while (lavoro !== 0 && Date.now() - ora < 48e3 && Date.now() - ultima < 24e3) { Utilities.sleep(4000); prova('richieste', () => { if (richieste_(p, imp)) ultima = Date.now(); }); prova('filo', () => { if (filo_(imp)) ultima = Date.now(); }); }
    if (errori.length || ora - Number(p.getProperty('battitoAl') || 0) > 10 * 60e3) { p.setProperty('battitoAl', String(ora)); prova('battito', () => battito_(errori.join(' | ').slice(0, 400))); }
  } finally { chiave.releaseLock(); }
}
function battito_(errore) { const m = motore_(); salva_('servizio', 'stato', { battito: new Date().toISOString(), versione: CONFIG.versione, errore, gemini: !!m, motore: m ? m.nome : '' }); }

/* ---------- Google ---------- */
function chiama_(url, metodo, corpo, testoSemplice) {
  const r = UrlFetchApp.fetch(url, {
    method: metodo || 'get', muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
    ...(corpo ? { contentType: 'application/json', payload: JSON.stringify(corpo) } : {}),
  });
  const stato = r.getResponseCode(), t = r.getContentText();
  if (stato >= 300) {
    let m = t.slice(0, 200); try { const j = JSON.parse(t); m = (j.error || j[0].error).message; } catch (e) { /* testo semplice */ }
    const err = new Error(`${stato} ${m}`); err.stato = stato; throw err;
  }
  return testoSemplice ? t : t ? JSON.parse(t) : null;
}
const BASE_ = `projects/${CONFIG.progetto}/databases/(default)/documents`, FS_ = 'https://firestore.googleapis.com/v1/' + BASE_;
function a_(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(a_) } };
  if (v.istante) return { timestampValue: v.istante };
  return { mapValue: { fields: campi_(v) } };
}
function campi_(o) { return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, a_(v)])); }
function da_(v) {
  if ('integerValue' in v) return Number(v.integerValue);
  if ('mapValue' in v) return doc_(v.mapValue.fields);
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(da_);
  if ('nullValue' in v) return null;
  return Object.values(v)[0];
}
function doc_(f) { return Object.fromEntries(Object.entries(f || {}).map(([k, v]) => [k, da_(v)])); }
function leggiDoc_(raccolta, id) {
  try { return doc_(chiama_(`${FS_}/${raccolta}/${encodeURIComponent(id)}`).fields); } catch (e) { if (e.stato === 404 && !/does not exist/i.test(e.message)) return null; throw e; }
}
function cerca_(raccolta, filtri, ordine, limite, campi) {
  const f = (filtri || []).map(([c, op, v]) => ({ fieldFilter: { field: { fieldPath: c }, op, value: a_(v) } }));
  const q = { ...(campi ? { select: { fields: campi.map((c) => ({ fieldPath: c })) } } : {}), from: [{ collectionId: raccolta }], ...(f.length ? { where: f.length === 1 ? f[0] : { compositeFilter: { op: 'AND', filters: f } } } : {}), ...(ordine ? { orderBy: [{ field: { fieldPath: ordine } }] } : {}), ...(limite ? { limit: limite } : {}) };
  return chiama_(FS_ + ':runQuery', 'post', { structuredQuery: q }).filter((r) => r.document).map((r) => ({ id: r.document.name.split('/').pop(), ...doc_(r.document.fields) }));
}
function scrittura_(raccolta, id, dati, nuovo) {
  return { update: { name: `${BASE_}/${raccolta}/${id}`, fields: campi_(dati) }, updateMask: { fieldPaths: Object.keys(dati) }, ...(nuovo ? { currentDocument: { exists: false } } : {}) };
}
function voce_(azione, oggetto, rif, chi) {
  return { update: { name: `${BASE_}/registro/s${Utilities.getUuid().replace(/-/g, '')}`, fields: campi_({ chi: chi || 'servizio', azione, oggetto, rif: rif || '' }) }, updateTransforms: [{ fieldPath: 'quando', setToServerValue: 'REQUEST_TIME' }] };
}
function scrivi_(writes) { return chiama_(FS_ + ':commit', 'post', { writes }); }
function salva_(raccolta, id, dati) { scrivi_([scrittura_(raccolta, id, dati)]); }
const firmato_ = (nuovo) => { const ora = new Date().toISOString(); return { ...(nuovo ? { creatoIl: ora, creatoDa: 'servizio' } : {}), aggiornatoIl: ora, aggiornatoDa: 'servizio' }; };

/* ---------- avvisi ---------- */
function adesso_() { const d = new Date(); return { oggi: iso(d), ora: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`, giorno: d.getDay() }; }
function silenzio_(imp, ora) { const da = imp.silenzioDa, a = imp.silenzioA; return !!da && !!a && da !== a && (da < a ? ora >= da && ora < a : ora >= da || ora < a); }

/* Quale avviso spetta a chi, a partire da una riga del registro. */
function rilevante_(r, ruolo) {
  if (r.azione === 'ha attivato gli avvisi') return r.chi === ruolo ? { titolo: 'Avvisi attivi', corpo: 'Questo dispositivo riceverà gli avvisi di Squilla.', vai: '#/oggi' } : null;
  if (r.chi === ruolo) return null;
  const chi = CONFIG.nomi[r.chi] || 'Squilla', pratica = r.rif ? `#/pratica/${r.rif}` : '#/oggi', si = (vai) => ({ titolo: `${chi} ${r.azione}`, corpo: r.oggetto, vai });
  if (/^ha ricevuto (dalla posta|una mail)/.test(r.azione)) return { titolo: /una mail/.test(r.azione) ? 'Nuova mail' : 'Nuova pratica dalla posta', corpo: r.oggetto, vai: pratica };
  if (ruolo === 'titolare' && /^ha (chiesto una decisione|riproposto|preparato una mail|corretto la mail)/.test(r.azione)) return si('#/decisioni');
  if (ruolo === 'assistente' && /^ha (risposto|annullato la risposta|inviato una mail)/.test(r.azione)) return si('#/decisioni');
  if (/^ha affidato a /.test(r.azione)) return { titolo: `${chi} le ha affidato`, corpo: r.oggetto, vai: r.rif ? pratica : '#/attivita' };
  if (/^ha scritto un messaggio/.test(r.azione)) return si(pratica);
  return null;
}
function suona_(p, imp) {
  if (silenzio_(imp, adesso_().ora)) return;
  const righe = cerca_('registro', [['quando', 'GREATER_THAN', { istante: p.getProperty('ultimo') }]], 'quando', 100);
  if (!righe.length) return;
  p.setProperty('ultimo', righe[righe.length - 1].quando);
  ['titolare', 'assistente'].forEach((ruolo) => {
    const v = righe.map((r) => rilevante_(r, ruolo)).filter(Boolean).filter((x, i, l) => l.findIndex((y) => y.titolo === x.titolo && y.corpo === x.corpo) === i);
    if (v.length > 3) avvisa_(ruolo, { titolo: `${v.length} novità`, corpo: v.slice(0, 3).map((x) => x.corpo).join('; ') + '…', vai: '#/oggi' });
    else v.forEach((x) => avvisa_(ruolo, x));
  });
}
function avvisa_(ruolo, a) {
  const d = cerca_('dispositivi', [['ruolo', 'EQUAL', ruolo]]);
  if (!d.length) return;
  const dec = ruolo === 'titolare' ? cerca_('decisioni', [['stato', 'EQUAL', 'attesa']]).filter((x) => !x.autonoma) : cerca_('decisioni', [['vista', 'EQUAL', false]]).filter((x) => x.stato !== 'attesa');
  const conta = String(dec.filter((x) => !x.archiviata).length);
  d.forEach((x) => {
    try {
      chiama_(`https://fcm.googleapis.com/v1/projects/${CONFIG.progetto}/messages:send`, 'post', { message: { fid: x.id, data: { titolo: a.titolo, corpo: a.corpo || '', vai: a.vai || '#/oggi', conta }, webpush: { headers: { Urgency: 'high', TTL: '43200' } } } });
    } catch (e) {
      if (e.stato === 404) scrivi_([{ delete: `${BASE_}/dispositivi/${x.id}` }]); else throw e;
    }
  });
}
/* Filo diretto: avvisa dei messaggi non ancora letti. Restituisce quanti ne aspettavano, così lo script resta in ascolto. */
function filo_(imp) {
  if (silenzio_(imp, adesso_().ora)) return 0;
  const tutti = cerca_('messaggi', [['avviso', 'EQUAL', 'attesa']], null, 100), ora = Date.now(), eta = (m) => ora - new Date(m.creatoIl);
  /* Chi ha la conversazione davanti la segna letta in un paio di secondi: i messaggi appena scritti aspettano il giro dopo. */
  const l = tutti.filter((m) => m.tipo === 'chiamata' || m.letto || eta(m) > 5e3 || eta(m) < 0).sort((a, b) => String(a.creatoIl).localeCompare(String(b.creatoIl)));
  if (!l.length) return tutti.length;
  scrivi_(l.map((m) => ({ ...scrittura_('messaggi', m.id, { avviso: '' }), currentDocument: { exists: true } })));
  ['titolare', 'assistente'].forEach((ruolo) => {
    const miei = l.filter((m) => m.creatoDa !== ruolo && !m.letto), chi = CONFIG.nomi[ruolo === 'titolare' ? 'assistente' : 'titolare'];
    const testi = miei.filter((m) => m.tipo !== 'chiamata'), c = miei.filter((m) => m.tipo === 'chiamata').pop();
    if (testi.length) avvisa_(ruolo, { titolo: testi.length === 1 ? chi : `${testi.length} messaggi da ${chi}`, corpo: testi[testi.length - 1].testo.slice(0, 140), vai: '#/filo' });
    if (!c || c.stato === 'risposta' || c.stato === 'rifiutata') return;
    if (c.stato === 'squilla' && eta(c) < 3 * 60e3) avvisa_(ruolo, { titolo: `${chi} la chiama`, corpo: 'Tocchi per rispondere.', vai: '#/filo' });
    else avvisa_(ruolo, { titolo: 'Chiamata persa', corpo: `${chi} ha provato a chiamarla.`, vai: '#/filo' });
  });
  return tutti.length;
}
/* Dieci minuti prima dell'ora indicata nell'attività. */
function promemoria_(p) {
  const { oggi, ora } = adesso_(), min = (o) => Number(o.slice(0, 2)) * 60 + Number(o.slice(3));
  let fatti = JSON.parse(p.getProperty('promemoria') || '{}'); if (fatti.giorno !== oggi) fatti = { giorno: oggi, id: [] };
  cerca_('attivita', [['scadenza', 'EQUAL', oggi]]).filter((a) => a.ora && a.stato === 'aperta' && !a.archiviata && !fatti.id.includes(a.id + a.ora)).forEach((a) => {
    const n = min(a.ora) - min(ora);
    if (n > 10 || n < -30) return;
    fatti.id.push(a.id + a.ora); p.setProperty('promemoria', JSON.stringify(fatti));
    avvisa_(a.responsabile, { titolo: n > 0 ? `Alle ${a.ora}` : `Era per le ${a.ora}`, corpo: a.titolo, vai: a.praticaId ? `#/pratica/${a.praticaId}` : '#/attivita' });
  });
}

/* ---------- agende: quella di chi decide e quella di chi assiste, se è condivisa ---------- */
const calendario_ = (di) => `https://www.googleapis.com/calendar/v3/calendars/${di === 'assistente' ? encodeURIComponent(CONFIG.email.assistente) : 'primary'}/events`;
function leggiAgende_(da, a) {
  const q = `singleEvents=true&orderBy=startTime&maxResults=250&timeMin=${encodeURIComponent(daIso(da).toISOString())}&timeMax=${encodeURIComponent(daIso(a).toISOString())}`, visti = new Set(), eventi = []; let manca = false;
  ['titolare', 'assistente'].forEach((di) => {
    let l; try { l = chiama_(`${calendario_(di)}?${q}`).items || []; } catch (e) { if (di === 'titolare' || (e.stato !== 404 && e.stato !== 403)) throw e; manca = true; return; }
    l.filter((e) => e.start && e.end && e.status !== 'cancelled' && !(e.attendees || []).some((x) => x.self && x.responseStatus === 'declined') && !['workingLocation', 'birthday'].includes(e.eventType)).forEach((e) => {
      const chiave = e.iCalUID ? `${e.iCalUID} ${e.start.dateTime ? new Date(e.start.dateTime).getTime() : e.start.date}` : `${di} ${e.id}`;
      if ((e.iCalUID || e.id) && visti.has(chiave)) return; /* lo stesso invito in tutte e due */
      visti.add(chiave); eventi.push({ ...e, di, privato: ['private', 'confidential'].includes(e.visibility) });
    });
  });
  const inizio = (e) => (e.start.dateTime ? new Date(e.start.dateTime).toISOString() : daIso(e.start.date).toISOString());
  return { eventi: eventi.sort((x, y) => inizio(x).localeCompare(inizio(y))), manca };
}
/* Due mesi, copiati per l'app. Gli eventi privati dell'altra persona arrivano come “Occupato”. */
function copiaAgenda_() {
  const da = piuGiorni(adesso_().oggi, -1), { eventi: l, manca } = leggiAgende_(da, piuGiorni(da, 62));
  const breve = (t) => String(t || '').slice(0, 300), quando = (t) => (t.dateTime ? { dateTime: t.dateTime } : { date: t.date || '' });
  ['titolare', 'assistente'].forEach((per) => {
    const eventi = l.map((e) => {
      const base = { id: e.id || '', di: e.di, status: e.status || '', start: quando(e.start), end: quando(e.end) };
      if (e.privato && e.di !== per) return { ...base, summary: 'Occupato' };
      return { ...base, summary: breve(e.summary) || 'Senza titolo', location: breve(e.location), htmlLink: e.htmlLink || '', hangoutLink: e.hangoutLink || '', squilla: (e.extendedProperties && e.extendedProperties.private && e.extendedProperties.private.squilla) || '' };
    });
    const id = `agenda-${per}`, prima = leggiDoc_('briefing', id), testo = JSON.stringify(eventi);
    if (!prima || prima.eventi !== testo || !!prima.manca !== manca) salva_('briefing', id, { per, tipo: 'agenda', eventi: testo, manca, aggiornatoIl: new Date().toISOString() });
  });
}

/* ---------- briefing ---------- */
function agenda_(oggi) {
  const ora = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return leggiAgende_(oggi, piuGiorni(oggi, 1)).eventi.map((e) => {
    const i = e.start.dateTime && new Date(e.start.dateTime), f = e.end.dateTime && new Date(e.end.dateTime);
    return { titolo: e.summary || 'Senza titolo', luogo: e.location || '', data: i ? iso(i) : e.start.date, fine: f ? iso(f) : piuGiorni(e.end.date, -1), ora: i ? ora(i) : '', oraFine: f ? ora(f) : '', opzione: e.status === 'tentative', privato: e.privato, di: e.di };
  });
}
function briefing_(p, imp) {
  const { oggi, ora, giorno } = adesso_(), alle = imp.briefingOra || '07:00';
  if (imp.briefing === false || p.getProperty('briefing') === oggi || ora < alle || Number(ora.slice(0, 2)) - Number(alle.slice(0, 2)) > 5) return;
  if (!imp.fineSettimana && (giorno === 0 || giorno === 6)) return;
  const eventi = agenda_(oggi), dati = { pratiche: cerca_('pratiche'), decisioni: cerca_('decisioni', [['stato', 'EQUAL', 'attesa']]), attivita: cerca_('attivita'), tappe: cerca_('tappe', [['data', 'GREATER_THAN', piuGiorni(oggi, -1)]]), spese: [...cerca_('spese', [['rimborso', 'EQUAL', 'chiedere']]), ...cerca_('spese', [['rimborso', 'EQUAL', 'chiesto']])] };
  p.setProperty('briefing', oggi);
  ['titolare', 'assistente'].forEach((ruolo) => {
    const visti = eventi.map((e) => (e.privato && e.di !== ruolo ? { ...e, titolo: 'Occupato', luogo: '' } : e));
    const b = componiBriefing({ oggi, ruolo, eventi: visti, ...dati });
    salva_('briefing', `${oggi}-${ruolo}`, { per: ruolo, data: oggi, sintesi: b.sintesi, righe: b.righe, creatoIl: new Date().toISOString() });
    const forti = b.righe.filter((r) => r.attenzione).length;
    avvisa_(ruolo, { titolo: 'Il briefing di oggi', corpo: b.sintesi + (forti ? ` ${forti === 1 ? 'Un punto' : forti + ' punti'} da guardare.` : ''), vai: '#/oggi' });
  });
  const passate = cerca_('richieste', [['creatoIl', 'LESS_THAN', new Date(Date.now() - 3 * 864e5).toISOString()]]);
  if (passate.length) scrivi_(passate.map((v) => ({ delete: `${BASE_}/richieste/${v.id}` })));
  const vecchi = cerca_('briefing', [['data', 'LESS_THAN', piuGiorni(oggi, -7)]]);
  if (vecchi.length) scrivi_(vecchi.map((v) => ({ delete: `${BASE_}/briefing/${v.id}` })));
}

/* ---------- posta: solo intestazioni dei thread con l'etichetta ---------- */
function posta_() {
  const G = 'https://gmail.googleapis.com/gmail/v1/users/me', e = (chiama_(`${G}/labels`).labels || []).find((x) => x.name.toLowerCase() === 'squilla');
  if (!e) return;
  const fili = chiama_(`${G}/threads?labelIds=${encodeURIComponent(e.id)}&maxResults=100`).threads || [];
  if (!fili.length) return;
  const note = new Map(cerca_('pratiche').filter((p) => p.postaThread).map((p) => [p.postaThread, p]));
  const testate = ['Subject', 'From', 'To', 'Reply-To', 'Message-ID', 'References'].map((x) => `metadataHeaders=${x}`).join('&');
  fili.forEach((f) => {
    const p = note.get(f.id);
    if (p && (p.cancellata || p.archiviata || (f.historyId && p.postaStoria === String(f.historyId)))) return;
    const r = riassumi(chiama_(`${G}/threads/${f.id}?format=metadata&${testate}`), [CONFIG.email.titolare, CONFIG.email.assistente]);
    if (!r) return;
    const posta = { postaMsgId: r.msgId, postaRif: r.rif, postaA: r.rispondiA, postaOggetto: r.oggetto, postaStoria: String(f.historyId || r.storia) };
    if (!p) {
      const id = 'm' + f.id;
      try { scrivi_([scrittura_('pratiche', id, { titolo: r.titolo, tipo: 'altro', stato: 'ricevuto', contatto: r.contatto, postaThread: f.id, ...posta, ...firmato_(true) }, true), voce_('ha ricevuto dalla posta', r.titolo, id)]); }
      catch (x) { if (x.stato !== 409 && x.stato !== 400) throw x; }
      return;
    }
    const arrivata = r.msgId !== p.postaMsgId && r.attendeNoi, w = [scrittura_('pratiche', p.id, { ...posta, ...(arrivata ? { postaNuova: r.quando, postaNuovaDa: r.mittente } : {}), ...firmato_() })];
    if (arrivata) {
      cerca_('attivita', [['praticaId', 'EQUAL', p.id]]).filter((a) => a.daPosta && a.stato === 'attesa' && !a.archiviata).forEach((a) => w.push(scrittura_('attivita', a.id, { stato: 'aperta', attesaDi: '', titolo: `Leggere la risposta: ${p.titolo}`, scadenza: adesso_().oggi, ...firmato_() })));
      w.push(voce_('ha ricevuto una mail', p.titolo, p.id));
    }
    scrivi_(w);
  });
}

/* ---------- verbali di Meet: li vede solo chi decide, finché non li condivide ---------- */
function verbali_() {
  const M = 'https://meet.googleapis.com/v2/', D = 'https://www.googleapis.com/drive/v3/files/', da = new Date(Date.now() - 48 * 36e5).toISOString();
  const riunioni = chiama_(`${M}conferenceRecords?pageSize=50&filter=${encodeURIComponent(`end_time>="${da}"`)}`).conferenceRecords || [];
  riunioni.filter((r) => r.endTime).forEach((r) => {
    (chiama_(`${M}${r.name}/smartNotes`).smartNotes || []).filter((n) => n.state === 'FILE_GENERATED' && n.docsDestination && n.docsDestination.document).forEach((n) => {
      const id = n.docsDestination.document;
      if (leggiDoc_('verbali', id)) return;
      let nome, testo;
      try {
        nome = chiama_(`${D}${id}?fields=name&supportsAllDrives=true`).name;
        testo = chiama_(`${D}${id}/export?mimeType=${encodeURIComponent('text/markdown')}`, 'get', null, true);
      } catch (e) { if (e.stato === 403 || e.stato === 404) return; throw e; }
      const inizio = new Date(r.startTime), evento = eventoDi_(id, inizio), titolo = evento && evento.summary ? evento.summary : titoloVerbale(nome);
      const pratica = evento && evento.extendedProperties && evento.extendedProperties.private && evento.extendedProperties.private.squilla;
      const passi = passiDa(testo, CONFIG.nomi);
      try {
        scrivi_([scrittura_('verbali', id, { titolo, data: iso(inizio), fine: r.endTime, url: n.docsDestination.exportUri || `https://docs.google.com/document/d/${id}`, praticaId: pratica || '', testo: testo.slice(0, 60000), passi, stato: 'nuovo', condiviso: false, ...firmato_(true) }, true)]);
      } catch (e) { if (e.stato === 409) return; throw e; }
      avvisa_('titolare', { titolo: 'Verbale pronto', corpo: `${titolo}${passi.length ? `: ${passi.length === 1 ? 'un’azione proposta' : passi.length + ' azioni proposte'}` : ''}`, vai: `#/verbale/${id}` });
    });
  });
}
function eventoDi_(idDoc, inizio) {
  const t = (n) => encodeURIComponent(new Date(+inizio + n * 36e5).toISOString());
  const l = chiama_(`https://www.googleapis.com/calendar/v3/calendars/primary/events?singleEvents=true&maxResults=50&timeMin=${t(-2)}&timeMax=${t(2)}`).items || [];
  return l.find((e) => (e.attachments || []).some((a) => a.fileId === idDoc));
}

/* ---------- Claude o Gemini: facoltativo. Si attiva con la proprietà dello script CLAUDE_KEY oppure GEMINI_KEY ---------- */
function motore_() {
  const p = PropertiesService.getScriptProperties(), k = (n) => (p.getProperty(n) || '').trim();
  if (k('CLAUDE_KEY')) return { nome: 'Claude', chiave: k('CLAUDE_KEY'), modello: k('CLAUDE_MODELLO') || 'claude-sonnet-5-6' };
  if (k('GEMINI_KEY')) return { nome: 'Gemini', chiave: k('GEMINI_KEY'), modello: k('GEMINI_MODELLO') || 'gemini-3.8-flash' };
  return null;
}
/* Le richieste dell'app, nell'ordine di arrivo. Restituisce quante ne ha lavorate. */
function richieste_(p, imp) {
  /* Prima solo i tipi: i pezzi di un file in arrivo pesano, e si leggono quando servono. */
  const l = cerca_('richieste', [['stato', 'EQUAL', 'attesa']], null, null, ['tipo', 'creatoIl']).filter((r) => r.tipo !== 'pezzo').sort((a, b) => String(a.creatoIl).localeCompare(String(b.creatoIl))).slice(0, 5)
    .map((r) => { const d = leggiDoc_('richieste', r.id); return d && { ...d, id: r.id }; }).filter(Boolean);
  cerca_('richieste', [['stato', 'EQUAL', 'inviando']]).forEach((r) => chiudi_(r, { stato: 'errore', errore: 'L’invio si è interrotto: controlli nella posta inviata se la mail è partita' }));
  l.forEach((r) => {
    let esito;
    try {
      if (r.tipo === 'invio') { invio_(r, imp); scrivi_([{ delete: `${BASE_}/richieste/${r.id}` }]); return; }
      if (r.tipo === 'copia') esito = { testo: copia_().detto };
      else if (r.tipo === 'evento') esito = { testo: evento_(r) };
      else if (r.tipo === 'cartella') esito = nuovaCartella_(r);
      else if (r.tipo === 'carica') esito = carica_(r);
      else if (r.tipo === 'ripristino') esito = { testo: ripristina_(r) };
      else if (r.tipo === 'allegati') { elencaAllegati_(leggiDoc_('servizio', 'impostazioni') || {}); esito = { testo: 'Elenco degli allegati aggiornato.' }; }
      else { const d = materiale_(r); esito = { ...controlla(r.tipo, chiediModello_(p, r.tipo, d)), ...(d.mail || {}), ...(d.tagliato ? { tagliato: true } : {}) }; }
      esito = { stato: 'fatta', esito };
    } catch (e) { console.warn(r.tipo, e.message); esito = { stato: 'errore', errore: e.message.slice(0, 300) }; }
    chiudi_(r, esito);
    if (Date.now() - new Date(r.creatoIl) > 9e4 || (r.tipo === 'invio' && esito.stato === 'errore')) avvisa_(r.di, { titolo: esito.stato === 'fatta' ? (SCHEMI[r.tipo] ? 'La proposta è pronta' : 'Fatto') : r.tipo === 'invio' ? 'La mail non è partita' : 'La richiesta non è riuscita', corpo: esito.stato !== 'fatta' ? esito.errore : SCHEMI[r.tipo] ? 'Il risultato è da controllare.' : esito.esito.testo, vai: '#/oggi' });
  });
  return l.length;
}
function chiudi_(r, esito) {
  try { scrivi_([{ ...scrittura_('richieste', r.id, { ...esito, testo: '', ...firmato_() }), currentDocument: { exists: true } }]); } catch (e) { if (e.stato !== 404 && e.stato !== 400) throw e; }
}

/* ---------- invio: la mail parte dalla casella di chi decide ---------- */
const DRIVE_ = 'https://www.googleapis.com/drive/v3/files';
function invio_(r, imp) {
  if (r.di !== 'titolare' && imp.invioDiretto === false) throw new Error('L’invio senza approvazione è disattivato nelle Impostazioni');
  const d = leggiDoc_('decisioni', r.decisioneId);
  if (!d || !d.bozza || d.archiviata) throw new Error('La bozza non c’è più');
  if (d.stato !== 'attesa') throw new Error('Questa mail risulta già inviata o ritirata');
  if (r.versione !== d.aggiornatoIl) throw new Error('La bozza è cambiata nel frattempo: la rilegga e la invii di nuovo');
  const b = d.bozza, resti = segnapostoRimasti(b.testo);
  if (resti.length) throw new Error(`Nel testo è rimasto ${resti.join(' ')}`);
  const p = d.praticaId ? leggiDoc_('pratiche', d.praticaId) : null, filo = p && p.postaThread && senzaRe(b.oggetto) === senzaRe(p.postaOggetto) ? p.postaThread : '';
  const mail = componi({ ...b, allegati: allegati_(b.allegati || [], r.di), msgId: p ? p.postaMsgId : '', rif: p ? p.postaRif : '' });
  salva_('richieste', r.id, { stato: 'inviando' });
  let m;
  try { m = spedisci_(mail, filo); } catch (e) { throw e.stato ? new Error(`Gmail non ha accettato la mail: ${e.message}`) : new Error('Gmail non ha risposto: controlli nella posta inviata se la mail è partita'); }
  const ora = new Date().toISOString(), w = [scrittura_('decisioni', r.decisioneId, { stato: 'si', inviataIl: ora, decisaIl: ora, inviataDa: r.di, vista: r.di === 'assistente', ...firmato_() }), voce_('ha inviato una mail', b.oggetto, d.praticaId, r.di)];
  if (d.attesaEntro) w.push(scrittura_('attivita', `i${Utilities.getUuid().replace(/-/g, '')}`, { titolo: `Risposta attesa: ${p ? p.titolo : b.oggetto}`, responsabile: 'assistente', stato: 'attesa', attesaDi: b.a, scadenza: d.attesaEntro, praticaId: d.praticaId || '', daPosta: true, ...firmato_(true) }));
  if (p && !p.postaThread && m.threadId) w.push(scrittura_('pratiche', d.praticaId, { postaThread: m.threadId, postaOggetto: b.oggetto, postaA: b.a, ...firmato_() }));
  try { scrivi_(w); } catch (e) { console.error(e); throw new Error('La mail è partita, ma Squilla non è riuscita a registrarla: non la invii di nuovo'); }
}
function spedisci_(mail, filo) {
  const conf = 'squillainvio' + Utilities.getUuid().replace(/-/g, '');
  const r = UrlFetchApp.fetch('https://gmail.googleapis.com/upload/gmail/v1/users/me/messages/send?uploadType=multipart', {
    method: 'post', muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, contentType: `multipart/related; boundary=${conf}`,
    payload: `--${conf}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(filo ? { threadId: filo } : {})}\r\n--${conf}\r\nContent-Type: message/rfc822\r\n\r\n${mail}\r\n--${conf}--`,
  });
  return leggiRisposta_(r);
}
function leggiRisposta_(r) {
  const stato = r.getResponseCode(), t = r.getContentText();
  if (stato >= 300) { let m = t.slice(0, 200); try { m = JSON.parse(t).error.message; } catch (e) { /* testo semplice */ } const err = new Error(`${stato} ${m}`); err.stato = stato; throw err; }
  return t ? JSON.parse(t) : {};
}
/* L'assistente allega ciò che può già aprire da sé, oppure ciò che sta nella cartella degli allegati. */
function allegati_(lista, di) {
  if (lista.length > 10) throw new Error('Gli allegati sono più di dieci');
  const pronti = lista.length ? ((leggiDoc_('servizio', 'allegati') || {}).voci || []).map((x) => x.id) : []; let peso = 0;
  return lista.map((x) => {
    if (!/^[\w-]{10,}$/.test(x.id)) throw new Error(`L’allegato “${x.nome}” non è valido`);
    let f; try { f = chiama_(`${DRIVE_}/${x.id}?supportsAllDrives=true&fields=${encodeURIComponent('id,name,mimeType,size,trashed,owners(emailAddress),permissions(emailAddress,type)')}`); }
    catch (e) { if (e.stato === 404) throw new Error(`L’allegato “${x.nome}” non si trova in Drive`); throw e; }
    if (f.trashed) throw new Error(`L’allegato “${x.nome}” è nel cestino di Drive`);
    const suo = pronti.includes(f.id) || (f.owners || []).some((o) => o.emailAddress === CONFIG.email.assistente) || (f.permissions || []).some((o) => o.emailAddress === CONFIG.email.assistente || o.type === 'anyone' || o.type === 'domain');
    if (di !== 'titolare' && !suo) throw new Error(`L’allegato “${x.nome}” non è condiviso con ${CONFIG.nomi.assistente}`);
    const google = /^application\/vnd\.google-apps\./.test(f.mimeType);
    if (google && !/\.(document|spreadsheet|presentation|drawing)$/.test(f.mimeType)) throw new Error(`“${x.nome}” non si può allegare: è una cartella o un collegamento`);
    if (peso + Number(f.size || 0) > 18e6) throw new Error('Gli allegati superano i 18 MB');
    const r = UrlFetchApp.fetch(google ? `${DRIVE_}/${f.id}/export?mimeType=application%2Fpdf` : `${DRIVE_}/${f.id}?alt=media&supportsAllDrives=true`, { muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() } });
    if (r.getResponseCode() !== 200) throw new Error(`L’allegato “${x.nome}” non si scarica (${r.getResponseCode()})`);
    const b = r.getBlob().getBytes(); peso += b.length;
    if (peso > 18e6) throw new Error('Gli allegati superano i 18 MB');
    return { nome: google ? `${f.name.replace(/\.pdf$/i, '')}.pdf` : f.name, mime: google ? 'application/pdf' : f.mimeType, dati: Utilities.base64Encode(b) };
  });
}
/* La cartella degli allegati, con un livello di sottocartelle. */
function elencaAllegati_(imp) {
  const id = imp.allegatiId, prima = leggiDoc_('servizio', 'allegati');
  if (!id || !/^[\w-]{10,}$/.test(id)) { if (prima && (prima.voci || []).length) salva_('servizio', 'allegati', { cartellaId: '', voci: [], errore: '', ...firmato_() }); return; }
  const CARTELLA = 'application/vnd.google-apps.folder', voci = []; let errore = '';
  const figli = (c) => chiama_(`${DRIVE_}?pageSize=200&orderBy=name_natural&supportsAllDrives=true&includeItemsFromAllDrives=true&fields=${encodeURIComponent('files(id,name,mimeType,size)')}&q=${encodeURIComponent(`'${c}' in parents and trashed=false`)}`).files || [];
  const metti = (f, cartella) => { if (f.mimeType !== CARTELLA && voci.length < 200) voci.push({ id: f.id, nome: f.name, mime: f.mimeType, peso: Number(f.size || 0), cartella }); };
  try {
    chiama_(`${DRIVE_}/${id}?supportsAllDrives=true&fields=id`);
    const primi = figli(id); primi.forEach((f) => metti(f, ''));
    primi.filter((f) => f.mimeType === CARTELLA).slice(0, 15).forEach((c) => figli(c.id).forEach((f) => metti(f, c.name)));
  } catch (e) { if (e.stato !== 404 && e.stato !== 403) throw e; errore = 'La cartella non si trova, oppure questo account non può aprirla.'; }
  if (!prima || prima.cartellaId !== id || prima.errore !== errore || JSON.stringify((prima.voci || []).map((x) => [x.id, x.nome, x.peso, x.cartella])) !== JSON.stringify(voci.map((x) => [x.id, x.nome, x.peso, x.cartella]))) salva_('servizio', 'allegati', { cartellaId: id, voci, errore, ...firmato_() });
}

/* ---------- scritture in agenda e in Drive per conto dell'app: così il permesso si dà una volta sola ---------- */
function pezzi_(r) {
  const l = cerca_('richieste', [['per', 'EQUAL', r.id]]).filter((x) => x.tipo === 'pezzo' && x.di === r.di).sort((a, b) => a.n - b.n);
  l.forEach((x) => scrivi_([{ delete: `${BASE_}/richieste/${x.id}` }]));
  if (!l.length || l.length !== r.pezzi) throw new Error('Il file non è arrivato intero: riprovi');
  return l.map((x) => x.testo).join('');
}
function evento_(r) {
  const tappa = r.raccolta === 'tappe';
  if (!tappa && r.raccolta !== 'pratiche') throw new Error('Richiesta sconosciuta');
  const x = leggiDoc_(r.raccolta, r.rif); if (!x) throw new Error('La voce non c’è più');
  /* Un evento nuovo va nell'agenda di chi lo aggiunge; quelli già segnati restano dove sono. */
  const id = x.eventoId, di = id ? x.eventoDi || 'titolare' : r.di === 'assistente' ? 'assistente' : 'titolare', C = calendario_(di), nome = tappa ? titoloTappa(x) : x.titolo, pratica = tappa ? x.praticaId : r.rif; let c = null;
  if (id) {
    try { c = chiama_(`${C}/${encodeURIComponent(id)}`); if (c.status === 'cancelled') c = null; } catch (e) { if (e.stato !== 404 && e.stato !== 410) throw e; }
    if (c && r.di !== di && ['private', 'confidential'].includes(c.visibility)) throw new Error(`Questo evento è privato: lo può cambiare solo ${CONFIG.nomi[di]}`);
  }
  if (r.azione === 'togli') {
    if (c) chiama_(`${C}/${encodeURIComponent(id)}`, 'delete');
    scrivi_([scrittura_(r.raccolta, r.rif, { eventoId: '', eventoDi: '', ...(tappa ? {} : { eventoUrl: '', eventoOpzione: false }), ...firmato_() }), voce_('ha tolto dall’agenda', nome, pratica, r.di)]);
    copiaAgenda_(); return `Tolto dall’agenda: ${nome}.`;
  }
  let dato; try { dato = JSON.parse(r.corpo); } catch (e) { throw new Error('L’evento non è leggibile'); }
  const corpo = {}; ['summary', 'location', 'description', 'status', 'start', 'end', 'extendedProperties'].forEach((k) => { if (dato[k] !== undefined) corpo[k] = dato[k]; });
  let e; try { e = c ? chiama_(`${C}/${encodeURIComponent(id)}`, 'patch', corpo) : chiama_(C, 'post', corpo); }
  catch (y) {
    if (di === 'assistente' && (y.stato === 403 || y.stato === 404)) throw new Error(`Non posso scrivere nell’agenda di ${CONFIG.email.assistente}: in Google Calendar va condivisa con ${CONFIG.email.titolare}, con il permesso di apportare modifiche agli eventi`);
    throw y;
  }
  scrivi_([scrittura_(r.raccolta, r.rif, { eventoId: e.id, eventoDi: di, ...(tappa ? {} : { eventoUrl: e.htmlLink || '', eventoOpzione: !!r.opzione }), ...firmato_() }), voce_(r.opzione ? 'ha segnato un’opzione in agenda' : c ? 'ha aggiornato l’agenda' : 'ha messo in agenda', nome, pratica, r.di)]);
  copiaAgenda_(); return `${r.opzione ? 'Opzione segnata in agenda' : 'Agenda aggiornata'}: ${nome}.`;
}
/* Le cartelle nascono nel Drive di chi decide, dentro “Squilla, pratiche”, e si condividono con chi assiste. */
function creaCartella_(nome) {
  const p = PropertiesService.getScriptProperties(), TIPO = 'application/vnd.google-apps.folder'; let radice = p.getProperty('radice');
  if (radice) { try { if (chiama_(`${DRIVE_}/${radice}?fields=id,trashed`).trashed) radice = ''; } catch (e) { if (e.stato !== 404) throw e; radice = ''; } }
  if (!radice) { radice = chiama_(`${DRIVE_}?fields=id`, 'post', { name: 'Squilla, pratiche', mimeType: TIPO }).id; p.setProperty('radice', radice); }
  const c = chiama_(`${DRIVE_}?fields=id,webViewLink`, 'post', { name: String(nome).slice(0, 200), mimeType: TIPO, parents: [radice] });
  let condivisa = true; try { chiama_(`${DRIVE_}/${c.id}/permissions?sendNotificationEmail=false`, 'post', { role: 'writer', type: 'user', emailAddress: CONFIG.email.assistente }); } catch (e) { condivisa = false; console.warn('condivisione', e.message); }
  return { id: c.id, url: c.webViewLink || `https://drive.google.com/drive/folders/${c.id}`, condivisa };
}
function cartellaPratica_(id, p, di) {
  const c = creaCartella_([p.inizio, p.titolo].filter(Boolean).join(' ')), w = [];
  if (p.cartellaId) w.push(scrittura_('file', `c${Utilities.getUuid().replace(/-/g, '')}`, { nome: 'Cartella precedente', url: p.cartellaUrl || `https://drive.google.com/drive/folders/${p.cartellaId}`, praticaId: id, ...firmato_(true) }));
  scrivi_([...w, scrittura_('pratiche', id, { cartellaId: c.id, cartellaUrl: c.url, ...firmato_() }), voce_('ha creato la cartella', p.titolo, id, di)]);
  return c;
}
function nuovaCartella_(r) {
  const avviso = (c) => (c.condivisa ? '' : ' Va condivisa a mano da Drive.');
  if (r.scopo === 'allegati') {
    if (r.di !== 'titolare') throw new Error('Questa cartella la crea chi decide');
    const c = creaCartella_('Allegati standard'); salva_('servizio', 'impostazioni', { allegatiId: c.id, ...firmato_() }); elencaAllegati_({ allegatiId: c.id });
    return { testo: `Cartella degli allegati creata.${avviso(c)}` };
  }
  const p = leggiDoc_('pratiche', r.praticaId); if (!p) throw new Error('La pratica non c’è più');
  if (p.cartellaId) return { testo: 'La cartella c’era già.' };
  return { testo: `Cartella creata.${avviso(cartellaPratica_(r.praticaId, p, r.di))}` };
}
function carica_(r) {
  const dati = pezzi_(r), p = leggiDoc_('pratiche', r.praticaId); if (!p) throw new Error('La pratica non c’è più');
  if (!/^[A-Za-z0-9+/]+=*$/.test(dati)) throw new Error('Il file non è leggibile');
  const nome = String(r.nome || 'File').replace(/[\r\n]/g, ' ').slice(0, 200), mime = /^[\w.+-]+\/[\w.+-]+$/.test(r.mime) ? r.mime : 'application/octet-stream';
  const manda = (cartella) => {
    const conf = 'squillafile' + Utilities.getUuid().replace(/-/g, '');
    return leggiRisposta_(UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,name,webViewLink', {
      method: 'post', muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, contentType: `multipart/related; boundary=${conf}`,
      payload: `--${conf}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name: nome, parents: [cartella] })}\r\n--${conf}\r\nContent-Type: ${mime}\r\nContent-Transfer-Encoding: base64\r\n\r\n${dati}\r\n--${conf}--`,
    }));
  };
  let f;
  /* In una cartella nata dal browser lo script può non avere accesso: ne apre una sua e tiene il collegamento all'altra. */
  try { f = manda(p.cartellaId || cartellaPratica_(r.praticaId, p, r.di).id); }
  catch (e) { if (!p.cartellaId || (e.stato !== 403 && e.stato !== 404)) throw e; f = manda(cartellaPratica_(r.praticaId, p, r.di).id); }
  const url = f.webViewLink || `https://drive.google.com/file/d/${f.id}/view`;
  if (r.spesaId) { if (leggiDoc_('spese', r.spesaId)) salva_('spese', r.spesaId, { ricevutaUrl: url, ...firmato_() }); }
  else scrivi_([scrittura_('file', `f${Utilities.getUuid().replace(/-/g, '')}`, { nome, url, praticaId: r.praticaId, ...firmato_(true) }), voce_('ha caricato', nome, r.praticaId, r.di)]);
  return { testo: r.spesaId ? 'Ricevuta caricata.' : `Caricato: ${nome}.`, id: f.id, nome };
}

/* ---------- lettura di una mail da tradurre: solo thread con l'etichetta Squilla, il testo originale non si conserva ---------- */
function leggiMail_(p) {
  if (!p || !p.postaThread || !/^[\w-]+$/.test(p.postaThread)) throw new Error('A questa pratica non è collegata nessuna mail: incolli il testo');
  const G = 'https://gmail.googleapis.com/gmail/v1/users/me', e = (chiama_(`${G}/labels`).labels || []).find((x) => x.name.toLowerCase() === 'squilla'), f = chiama_(`${G}/threads/${p.postaThread}?format=full`);
  if (!e || !(f.messages || []).some((m) => (m.labelIds || []).includes(e.id))) throw new Error('La mail non ha l’etichetta “Squilla”: la assegni in Gmail e riprovi');
  const testo = (b, set) => { const t = Utilities.newBlob(Utilities.base64DecodeWebSafe(b)); let x = t.getDataAsString('UTF-8'); if (x.includes('\ufffd') && set) { try { x = t.getDataAsString(set); } catch (y) { /* resta com'è */ } } return x; };
  const m = ultimaRicevuta(f, [CONFIG.email.titolare, CONFIG.email.assistente], testo);
  if (!m || !m.testo) throw new Error('In questa mail non c’è testo da leggere');
  return m;
}

/* ---------- copie di sicurezza ---------- */
const DA_COPIARE_ = ['pratiche', 'decisioni', 'attivita', 'file', 'manuale', 'commenti', 'tappe', 'spese', 'messaggi', 'riservate', 'verbali', 'registro'];
function cartellaCopie_() {
  const p = PropertiesService.getScriptProperties(), id = p.getProperty('cartellaCopie');
  if (id) { try { if (!chiama_(`${DRIVE_}/${id}?fields=id,trashed`).trashed) return id; } catch (e) { if (e.stato !== 404) throw e; } }
  const c = chiama_(`${DRIVE_}?fields=id`, 'post', { name: 'Squilla, copie di sicurezza', mimeType: 'application/vnd.google-apps.folder', description: 'Contiene tutti i dati di Squilla, comprese le note riservate. Non va condivisa.' });
  p.setProperty('cartellaCopie', c.id); return c.id;
}
function copia_(perche) {
  const dati = {}; let n = 0; DA_COPIARE_.forEach((r) => { dati[r] = cerca_(r); n += dati[r].length; });
  dati.impostazioni = leggiDoc_('servizio', 'impostazioni') || {};
  const quando = new Date().toISOString(), a = adesso_(), nome = `squilla-${a.oggi}-${a.ora.replace(':', '')}${perche ? '-' + perche : ''}.json`, conf = 'squillacopia' + Utilities.getUuid().replace(/-/g, '');
  const f = leggiRisposta_(UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,size,webViewLink', {
    method: 'post', muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, contentType: `multipart/related; boundary=${conf}`,
    payload: Utilities.newBlob(`--${conf}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name: nome, mimeType: 'application/json', parents: [cartellaCopie_()] })}\r\n--${conf}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify({ app: 'Squilla', versione: CONFIG.versione, esportatoIl: quando, dati })}\r\n--${conf}--`).getBytes(),
  }));
  const voci = [{ id: f.id, nome, quando, voci: n, url: f.webViewLink || '' }, ...((leggiDoc_('servizio', 'copie') || {}).voci || [])];
  salva_('servizio', 'copie', { voci: voci.slice(0, 12), ...firmato_() });
  voci.slice(12).forEach((x) => { try { chiama_(`${DRIVE_}/${x.id}`, 'patch', { trashed: true }); } catch (e) { if (e.stato !== 404) throw e; } });
  return { detto: `Copia salvata in Drive: ${n} voci.` };
}
function ripristina_(r) {
  if (r.di !== 'titolare') throw new Error('Il ripristino spetta a chi decide');
  let testo;
  if (r.copiaId) {
    if (!((leggiDoc_('servizio', 'copie') || {}).voci || []).some((x) => x.id === r.copiaId)) throw new Error('Questa copia non è fra quelle di Squilla');
    const x = UrlFetchApp.fetch(`${DRIVE_}/${encodeURIComponent(r.copiaId)}?alt=media`, { muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() } });
    if (x.getResponseCode() !== 200) throw new Error('La copia non si trova più in Drive');
    testo = x.getContentText();
  } else {
    testo = pezzi_(r);
  }
  let c; try { c = JSON.parse(testo); } catch (e) { throw new Error('Il file non è leggibile'); }
  if (!c || c.app !== 'Squilla' || !c.dati) throw new Error('Non è una copia di Squilla');
  const tutto = r.modo === 'tutto', w = [];
  copia_('prima-del-ripristino');
  DA_COPIARE_.forEach((nome) => {
    const ora = new Map(cerca_(nome).map((x) => [x.id, x]));
    (Array.isArray(c.dati[nome]) ? c.dati[nome] : []).forEach((x) => {
      if (!x || !/^[\w-]{1,200}$/.test(x.id)) return;
      const gia = ora.get(x.id);
      /* Una mail già partita non torna mai fra le bozze; il registro si può solo allungare. */
      if (gia && (!tutto || nome === 'registro' || (nome === 'decisioni' && gia.inviataIl))) return;
      const dati = { ...x }; delete dati.id;
      if (nome === 'registro') { if (Number.isNaN(Date.parse(dati.quando))) return; dati.quando = { istante: new Date(dati.quando).toISOString() }; }
      if (gia) { const g = { ...gia }; delete g.id; if (JSON.stringify(a_(g)) === JSON.stringify(a_(dati))) return; }
      w.push({ update: { name: `${BASE_}/${nome}/${x.id}`, fields: campi_(dati) } });
    });
  });
  for (let i = 0; i < w.length; i += 200) scrivi_(w.slice(i, i + 200));
  if (tutto && c.dati.impostazioni && Object.keys(c.dati.impostazioni).length) salva_('servizio', 'impostazioni', c.dati.impostazioni);
  scrivi_([voce_('ha ripristinato i dati da una copia', `${w.length === 1 ? 'una voce' : w.length + ' voci'}`, '', 'titolare')]);
  return w.length ? `Ripristino completato: ${w.length === 1 ? 'una voce' : w.length + ' voci'}.` : 'Non c’era niente da ripristinare.';
}
function materiale_(r) {
  const d = { nomi: CONFIG.nomi, oggi: adesso_().oggi, testo: r.testo || '' };
  if (!SCHEMI[r.tipo]) throw new Error('Richiesta sconosciuta');
  if (['invito', 'viaggio'].includes(r.tipo) && !d.testo.trim()) throw new Error('Il testo è arrivato vuoto: lo incolli di nuovo');
  if (r.tipo === 'verbale') {
    const v = leggiDoc_('verbali', r.verbaleId);
    if (!v || (r.di !== 'titolare' && !v.condiviso)) throw new Error('Questo verbale non è condiviso');
    if (!v.testo) throw new Error('Il testo del verbale non è più disponibile');
    d.testo = v.testo;
  }
  if (r.tipo === 'traduci') {
    d.lingua = r.lingua;
    if (!d.testo.trim() && r.praticaId) { const m = leggiMail_(leggiDoc_('pratiche', r.praticaId)); d.testo = m.testo; d.mail = { da: m.da, quando: m.quando }; }
    if (!d.testo.trim()) throw new Error('Non c’è testo da tradurre');
    if (d.testo.length > LIMITE_TRADUZIONE) { d.testo = d.testo.slice(0, LIMITE_TRADUZIONE).replace(/\s+\S*$/, ''); d.tagliato = true; }
  }
  if (r.tipo === 'risposta') {
    const p = r.praticaId ? leggiDoc_('pratiche', r.praticaId) : null, m = cerca_('manuale').filter((x) => !x.archiviata), firma = m.find((x) => x.categoria === 'firma');
    const campi = ['titolo', 'tipo', 'stato', 'committente', 'contatto', 'luogo', 'inizio', 'fine', 'ora', 'oraFine', 'compenso', 'note', 'postaOggetto'];
    d.istruzione = r.istruzione; d.pratica = p ? campi.filter((k) => p[k]).map((k) => `${k}: ${p[k]}`).join('\n') : ''; d.firma = firma ? firma.testo : '';
    d.manuale = m.filter((x) => ['regole', 'risposte', 'viaggi'].includes(x.categoria)).map((x) => `${x.titolo}: ${x.testo}`).join('\n\n').slice(0, 12000);
  }
  return d;
}
function chiediModello_(p, tipo, d) {
  const m = motore_(), oggi = adesso_().oggi;
  if (!m) throw new Error('Non è attivo: manca la chiave nello script');
  let uso = JSON.parse(p.getProperty('usiModello') || '{}'); if (uso.giorno !== oggi) uso = { giorno: oggi, n: 0 };
  if (uso.n >= 100) throw new Error('Raggiunto il limite di 100 richieste al giorno');
  uso.n += 1; p.setProperty('usiModello', JSON.stringify(uso));
  const testo = domanda(tipo, d), claude = m.nome === 'Claude';
  const r = UrlFetchApp.fetch(claude ? 'https://api.anthropic.com/v1/messages' : `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m.modello)}:generateContent`, {
    method: 'post', muteHttpExceptions: true, contentType: 'application/json',
    headers: claude ? { 'x-api-key': m.chiave, 'anthropic-version': '2023-06-01' } : { 'x-goog-api-key': m.chiave },
    payload: JSON.stringify(claude
      ? { model: m.modello, max_tokens: tipo === 'traduci' ? 16000 : 8000, messages: [{ role: 'user', content: testo }], output_config: { format: { type: 'json_schema', schema: schemaJson(SCHEMI[tipo]) } } }
      : { contents: [{ role: 'user', parts: [{ text: testo }] }], generationConfig: { responseMimeType: 'application/json', responseSchema: SCHEMI[tipo] } }),
  });
  const stato = r.getResponseCode(); let j = {}; try { j = JSON.parse(r.getContentText()); } catch (e) { /* risposta vuota */ }
  if (stato !== 200) {
    const msg = j.error ? j.error.message || '' : '';
    if (stato === 402 || /credit balance/i.test(msg)) throw new Error(`Il credito di ${m.nome} è finito: va ricaricato`);
    if (stato === 401 || (stato === 400 && /api key/i.test(msg))) throw new Error(`La chiave di ${m.nome} non è valida`);
    if (stato === 404) throw new Error(`Il modello ${m.modello} non è disponibile`);
    if (stato === 429 || stato >= 500) throw new Error(`${m.nome} è occupato: riprovi più tardi`);
    throw new Error(`${m.nome} ha risposto ${stato}: ${msg}`);
  }
  if (j.stop_reason === 'refusal') throw new Error('Claude ha preferito non rispondere a questa richiesta');
  if (j.stop_reason === 'max_tokens') throw new Error('Il testo è troppo lungo');
  const parti = claude ? (j.content || []).filter((x) => x.type === 'text') : ((((j.candidates || [])[0] || {}).content || {}).parts || []).filter((x) => x.text && !x.thought);
  const t = parti.map((x) => x.text).join('');
  if (!t) throw new Error(`${m.nome} non ha dato una risposta`);
  try { return JSON.parse(t); } catch (e) { throw new Error(`La risposta di ${m.nome} non è leggibile`); }
}
/*LIBRERIE*/
