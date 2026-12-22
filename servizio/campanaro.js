/* Squilla, il campanaro: Copyright (c) 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0.
   Gira in Google Apps Script con l'account di chi decide. Non si incolla a mano da qui:
   Squilla prepara la versione completa in Impostazioni, sezione “Campanaro”. */
const CONFIG = {/*CONFIG*/};

/* Da eseguire una volta sola dall'editor. Ripeterla non crea doppioni. */
function avvia() {
  ferma();
  leggiDoc_('servizio', 'impostazioni');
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
    if (ora - Number(p.getProperty('postaAl') || 0) > 5 * 60e3 - 5e3) { p.setProperty('postaAl', String(ora)); prova('posta', posta_); }
    if (ora - Number(p.getProperty('verbaliAl') || 0) > 15 * 60e3 - 5e3) { p.setProperty('verbaliAl', String(ora)); prova('verbali', verbali_); }
    prova('modello', () => gemini_(p));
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
function cerca_(raccolta, filtri, ordine, limite) {
  const f = (filtri || []).map(([c, op, v]) => ({ fieldFilter: { field: { fieldPath: c }, op, value: a_(v) } }));
  const q = { from: [{ collectionId: raccolta }], ...(f.length ? { where: f.length === 1 ? f[0] : { compositeFilter: { op: 'AND', filters: f } } } : {}), ...(ordine ? { orderBy: [{ field: { fieldPath: ordine } }] } : {}), ...(limite ? { limit: limite } : {}) };
  return chiama_(FS_ + ':runQuery', 'post', { structuredQuery: q }).filter((r) => r.document).map((r) => ({ id: r.document.name.split('/').pop(), ...doc_(r.document.fields) }));
}
function scrittura_(raccolta, id, dati, nuovo) {
  return { update: { name: `${BASE_}/${raccolta}/${id}`, fields: campi_(dati) }, updateMask: { fieldPaths: Object.keys(dati) }, ...(nuovo ? { currentDocument: { exists: false } } : {}) };
}
function voce_(azione, oggetto, rif) {
  return { update: { name: `${BASE_}/registro/s${Utilities.getUuid().replace(/-/g, '')}`, fields: campi_({ chi: 'servizio', azione, oggetto, rif }) }, updateTransforms: [{ fieldPath: 'quando', setToServerValue: 'REQUEST_TIME' }] };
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
  const dec = ruolo === 'titolare' ? cerca_('decisioni', [['stato', 'EQUAL', 'attesa']]) : cerca_('decisioni', [['vista', 'EQUAL', false]]).filter((x) => x.stato !== 'attesa');
  const conta = String(dec.filter((x) => !x.archiviata).length);
  d.forEach((x) => {
    try {
      chiama_(`https://fcm.googleapis.com/v1/projects/${CONFIG.progetto}/messages:send`, 'post', { message: { fid: x.id, data: { titolo: a.titolo, corpo: a.corpo || '', vai: a.vai || '#/oggi', conta }, webpush: { headers: { Urgency: 'high', TTL: '43200' } } } });
    } catch (e) {
      if (e.stato === 404) scrivi_([{ delete: `${BASE_}/dispositivi/${x.id}` }]); else throw e;
    }
  });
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

/* ---------- briefing ---------- */
function agenda_(oggi) {
  const da = daIso(oggi), a = daIso(piuGiorni(oggi, 1));
  const r = chiama_(`https://www.googleapis.com/calendar/v3/calendars/primary/events?singleEvents=true&orderBy=startTime&maxResults=100&timeMin=${encodeURIComponent(da.toISOString())}&timeMax=${encodeURIComponent(a.toISOString())}`);
  const ora = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return (r.items || []).filter((e) => e.status !== 'cancelled' && !(e.attendees || []).some((x) => x.self && x.responseStatus === 'declined') && !['workingLocation', 'birthday'].includes(e.eventType)).map((e) => {
    const i = e.start.dateTime && new Date(e.start.dateTime), f = e.end.dateTime && new Date(e.end.dateTime);
    return { titolo: e.summary || 'Senza titolo', luogo: e.location || '', data: i ? iso(i) : e.start.date, fine: f ? iso(f) : piuGiorni(e.end.date, -1), ora: i ? ora(i) : '', oraFine: f ? ora(f) : '', opzione: e.status === 'tentative', privato: ['private', 'confidential'].includes(e.visibility) };
  });
}
function briefing_(p, imp) {
  const { oggi, ora, giorno } = adesso_(), alle = imp.briefingOra || '07:00';
  if (imp.briefing === false || p.getProperty('briefing') === oggi || ora < alle || Number(ora.slice(0, 2)) - Number(alle.slice(0, 2)) > 5) return;
  if (!imp.fineSettimana && (giorno === 0 || giorno === 6)) return;
  const eventi = agenda_(oggi), dati = { pratiche: cerca_('pratiche'), decisioni: cerca_('decisioni', [['stato', 'EQUAL', 'attesa']]), attivita: cerca_('attivita'), tappe: cerca_('tappe', [['data', 'GREATER_THAN', piuGiorni(oggi, -1)]]), spese: [...cerca_('spese', [['rimborso', 'EQUAL', 'chiedere']]), ...cerca_('spese', [['rimborso', 'EQUAL', 'chiesto']])] };
  p.setProperty('briefing', oggi);
  ['titolare', 'assistente'].forEach((ruolo) => {
    const visti = ruolo === 'titolare' ? eventi : eventi.map((e) => (e.privato ? { ...e, titolo: 'Occupato', luogo: '' } : e));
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
function gemini_(p) {
  const l = cerca_('richieste', [['stato', 'EQUAL', 'attesa']], null, 5);
  l.forEach((r) => {
    let esito;
    try { esito = { stato: 'fatta', esito: controlla(r.tipo, chiediModello_(p, r.tipo, materiale_(r))) }; }
    catch (e) { console.warn('modello', e.message); esito = { stato: 'errore', errore: e.message.slice(0, 300) }; }
    try { scrivi_([{ ...scrittura_('richieste', r.id, { ...esito, testo: '', ...firmato_() }), currentDocument: { exists: true } }]); } catch (e) { if (e.stato !== 404 && e.stato !== 400) throw e; }
    if (Date.now() - new Date(r.creatoIl) > 9e4) avvisa_(r.di, { titolo: esito.stato === 'fatta' ? 'La proposta è pronta' : 'La richiesta non è riuscita', corpo: esito.stato === 'fatta' ? 'Il risultato è da controllare.' : esito.errore, vai: '#/oggi' });
  });
}
/* Lo script vede tutto l'archivio: qui si controlla che chi chiede abbia diritto a ciò che chiede. */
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
      ? { model: m.modello, max_tokens: 8000, messages: [{ role: 'user', content: testo }], output_config: { format: { type: 'json_schema', schema: schemaJson(SCHEMI[tipo]) } } }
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
