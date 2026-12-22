/* Squilla: Copyright (c) 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0. Vedi LICENSE.md. */
/* La casella di chi usa l'app: lettura, risposta, invio. Le mail restano in Gmail; qui stanno solo in memoria, finché la pagina è aperta. */
import { Google } from './google.js';
import { persona, daHtml } from './posta.js';

export const AMBITI_CASELLA = ['https://www.googleapis.com/auth/gmail.modify'];
export const VISTE = { arrivo: ['Posta in arrivo', 'in:inbox'], nuove: ['Da leggere', 'in:inbox is:unread'], inviate: ['Inviate', 'in:sent'], bozze: ['Bozze', 'in:draft'], squilla: ['Squilla', 'label:squilla'] };
const API = 'https://gmail.googleapis.com/gmail/v1/users/me';

const intestazione = (m, n) => m.payload?.headers?.find((h) => h.name.toLowerCase() === n)?.value || '';
export function decodifica(b, set) {
  const u = Uint8Array.from(atob(String(b).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)), t = new TextDecoder('utf-8').decode(u);
  if (set && t.includes('\ufffd')) try { return new TextDecoder(set).decode(u); } catch { /* insieme di caratteri sconosciuto */ }
  return t;
}
/* Da un messaggio di Gmail a ciò che serve per mostrarlo e per rispondere. Il corpo diventa sempre testo: nessun HTML altrui entra nella pagina. */
export function leggiMessaggio(m) {
  const allegati = [], testi = { 'text/plain': [], 'text/html': [] };
  const visita = (p) => {
    if (!p) return;
    if (p.filename && p.body?.attachmentId) { allegati.push({ id: p.body.attachmentId, nome: p.filename, mime: p.mimeType, peso: p.body.size || 0 }); return; }
    if (testi[p.mimeType] && p.body?.data) testi[p.mimeType].push(decodifica(p.body.data, (p.headers || []).map((h) => (h.name.toLowerCase() === 'content-type' ? h.value.match(/charset="?([\w-]+)/i)?.[1] : '')).find(Boolean)));
    (p.parts || []).forEach(visita);
  };
  visita(m.payload);
  const piano = testi['text/plain'].join('\n').trim(), testo = piano || daHtml(testi['text/html'].join('\n')).replace(/[ \t\u00a0]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  const da = persona(intestazione(m, 'from')), l = m.labelIds || [];
  return {
    id: m.id, filo: m.threadId, da: da.nome || da.email, daEmail: da.email, rispondiA: persona(intestazione(m, 'reply-to')).email || da.email, a: intestazione(m, 'to'), cc: intestazione(m, 'cc'), ccn: intestazione(m, 'bcc'),
    oggetto: intestazione(m, 'subject'), msgId: intestazione(m, 'message-id'), rif: intestazione(m, 'references').slice(-1500),
    quando: new Date(+m.internalDate || Date.now()).toISOString(), testo: testo.replace(/\r/g, ''), allegati, daLeggere: l.includes('UNREAD'), bozza: l.includes('DRAFT'), inviata: l.includes('SENT'),
  };
}
/* Una riga dell'elenco. */
export function riassuntoFilo(f, io) {
  const m = (f.messages || []).filter((x) => !(x.labelIds || []).includes('TRASH')); if (!m.length) return null;
  const chi = [...new Set(m.map((x) => persona(intestazione(x, 'from'))).map((p) => (p.email === io ? 'io' : p.nome || p.email)))], u = m[m.length - 1], solo = chi.length === 1 && chi[0] === 'io', a = persona(intestazione(u, 'to').split(',')[0] || '');
  return { id: f.id, chi: solo ? `A: ${a.nome || a.email || 'nessuno'}` : chi.slice(-3).join(', '), oggetto: intestazione(m[0], 'subject') || '(senza oggetto)', quanti: m.length, quando: new Date(+u.internalDate || Date.now()).toISOString(), daLeggere: m.some((x) => (x.labelIds || []).includes('UNREAD')), sunto: daHtml(String(u.snippet || '')).slice(0, 160), bozza: m.some((x) => (x.labelIds || []).includes('DRAFT')) };
}
const elenco = (s) => String(s || '').split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map((x) => persona(x).email).filter(Boolean);
const re = (s) => (/^\s*re\s*:/i.test(s) ? s : `Re: ${s}`);
const cita = (t) => t.split('\n').map((r) => (r.startsWith('>') ? `>${r}` : `> ${r}`)).join('\n');
export function preparaRisposta(m, io, modo, quando, firma) {
  /* Il testo citato sta a parte: si traduce e si corregge solo ciò che si scrive. */
  const testo = firma ? `\n\n${firma}` : '';
  if (modo === 'inoltra') return { a: '', cc: '', oggetto: /^\s*(fwd?|i)\s*:/i.test(m.oggetto) ? m.oggetto : `Fwd: ${m.oggetto}`, testo, coda: `---------- Messaggio inoltrato ----------\nDa: ${m.da} <${m.daEmail}>\nData: ${quando}\nOggetto: ${m.oggetto}\nA: ${m.a}\n\n${m.testo}`, inoltra: m.allegati };
  const a = m.daEmail === io ? elenco(m.a) : [m.rispondiA], cc = modo === 'tutti' ? [...new Set([...(m.daEmail === io ? [] : elenco(m.a)), ...elenco(m.cc)])].filter((x) => x !== io && !a.includes(x)) : [];
  return { a: a.join(', '), cc: cc.join(', '), oggetto: re(m.oggetto), testo, coda: `${quando}, ${m.da} ha scritto:\n${cita(m.testo)}`, filo: m.filo, msgId: m.msgId, rif: m.rif, inoltra: [] };
}

export class Casella {
  constructor() { this.g = new Google('squilla.casella'); }
  get pronta() { return this.g.pronto; }
  imposta(gettone) { this.g.imposta(gettone); }
  async elenco(ricerca, pagina, io) {
    const r = await this.g.chiama(`${API}/threads?maxResults=25&q=${encodeURIComponent(ricerca)}${pagina ? `&pageToken=${encodeURIComponent(pagina)}` : ''}`);
    const campi = 'format=metadata&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Subject', fili = [], l = r.threads || [];
    for (let i = 0; i < l.length; i += 10) fili.push(...await Promise.all(l.slice(i, i + 10).map((t) => this.g.chiama(`${API}/threads/${t.id}?${campi}`).then((f) => ({ ...f, messages: (f.messages || []).map((m) => ({ ...m, snippet: m.snippet || t.snippet })) })))));
    return { fili: fili.map((f) => riassuntoFilo(f, io)).filter(Boolean), pagina: r.nextPageToken || '' };
  }
  async filo(id) { const f = await this.g.chiama(`${API}/threads/${encodeURIComponent(id)}?format=full`); return (f.messages || []).filter((m) => !(m.labelIds || []).includes('TRASH')).map(leggiMessaggio); }
  etichette(id, metti, togli) { return this.g.chiama(`${API}/threads/${encodeURIComponent(id)}/modify`, { method: 'POST', corpo: { addLabelIds: metti || [], removeLabelIds: togli || [] } }); }
  cestina(id) { return this.g.chiama(`${API}/threads/${encodeURIComponent(id)}/trash`, { method: 'POST' }); }
  ripesca(id) { return this.g.chiama(`${API}/threads/${encodeURIComponent(id)}/untrash`, { method: 'POST' }); }
  async allegato(messaggio, id) { return (await this.g.chiama(`${API}/messages/${encodeURIComponent(messaggio)}/attachments/${encodeURIComponent(id)}`)).data.replace(/-/g, '+').replace(/_/g, '/'); }
  async idEtichetta(nome) { return ((await this.g.chiama(`${API}/labels`)).labels || []).find((x) => x.name.toLowerCase() === nome.toLowerCase())?.id; }
  /* `mail`: testo del messaggio già composto, solo caratteri ASCII. */
  manda(mail, filo, bozza) {
    const conf = `squilla${Math.random().toString(36).slice(2)}`, dati = filo ? { threadId: filo } : {};
    return this.g.chiama(`https://gmail.googleapis.com/upload/gmail/v1/users/me/${bozza ? 'drafts' : 'messages/send'}?uploadType=multipart`, { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${conf}` },
      body: new Blob([`--${conf}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(bozza ? { message: dati } : dati)}\r\n--${conf}\r\nContent-Type: message/rfc822\r\n\r\n`, mail, `\r\n--${conf}--`]) });
  }
  async firma() { const l = (await this.g.chiama(`${API}/settings/sendAs`)).sendAs || [], x = l.find((y) => y.isDefault) || l[0]; return x?.signature ? daHtml(x.signature).replace(/ *\n */g, '\n').trim() : ''; }
}

/* Nella prova la casella è finta e nessuna mail parte. */
export class CasellaProva {
  constructor(io) {
    const g = (ore) => String(Date.now() - ore * 36e5), b = (t) => btoa(String.fromCharCode(...new TextEncoder().encode(t))).replace(/\+/g, '-').replace(/\//g, '_');
    const m = (id, filo, da, a, oggetto, ore, testo, labelIds = ['INBOX'], extra = []) => ({ id, threadId: filo, internalDate: g(ore), labelIds, snippet: testo.slice(0, 90), payload: { mimeType: 'multipart/mixed', headers: [['From', da], ['To', a], ['Subject', oggetto], ['Message-ID', `<${id}@example.org>`]].map(([name, value]) => ({ name, value })), parts: [{ mimeType: 'text/plain', body: { data: b(testo) } }, ...extra] } });
    this.fili = {
      f1: [m('m1', 'f1', 'Marta Lodi <programma@example.org>', io, 'Festival delle Idee: orario della lezione', 3, 'Gentile professore,\n\npossiamo spostare la lezione alle 18:30? Il teatro apre mezz’ora dopo.\n\nTrova in allegato la pianta della sala: https://example.org/teatro\n\nCordiali saluti\nMarta Lodi', ['INBOX', 'UNREAD'], [{ filename: 'pianta.pdf', mimeType: 'application/pdf', body: { attachmentId: 'a1', size: 48000 } }])],
      f2: [m('m2', 'f2', 'The Quarterly <editor@example.com>', io, 'Your essay for the spring issue', 26, 'Dear Professor,\n\nThe proofs are ready. Could you send your corrections by Friday? We also need a short biography.\n\nBest wishes,\nThe editors', ['INBOX', 'UNREAD'])],
      f3: [m('m3', 'f3', 'Segreteria del Collegio <segreteria@example.org>', io, 'Aula magna', 50, 'Buongiorno, l’aula è confermata per mercoledì alle 15.'), m('m4', 'f3', io, 'segreteria@example.org', 'Re: Aula magna', 49, 'Grazie, a mercoledì.', ['SENT'])],
    };
    this.pronta = true;
  }
  imposta() {}
  async elenco(q, p, io) { const l = Object.entries(this.fili).map(([id, messages]) => ({ id, messages })).filter(({ messages: m }) => (/in:inbox/.test(q) ? m.some((x) => x.labelIds.includes('INBOX')) : /in:sent/.test(q) ? m.some((x) => x.labelIds.includes('SENT')) : /in:draft/.test(q) ? m.some((x) => x.labelIds.includes('DRAFT')) : /label:/.test(q) ? m.some((x) => x.labelIds.includes('SQ')) : JSON.stringify(m).toLowerCase().includes(q.toLowerCase())) && (!/unread/.test(q) || m.some((x) => x.labelIds.includes('UNREAD')))); return { fili: l.map((f) => riassuntoFilo(f, io)).sort((x, y) => y.quando.localeCompare(x.quando)), pagina: '' }; }
  async filo(id) { return this.fili[id].map(leggiMessaggio); }
  async etichette(id, metti, togli) { this.fili[id].forEach((m) => { m.labelIds = [...new Set([...m.labelIds.filter((l) => !(togli || []).includes(l)), ...(metti || [])])]; }); }
  async cestina(id) { this.via = this.fili[id]; delete this.fili[id]; }
  async ripesca(id) { this.fili[id] = this.via; }
  async allegato() { return btoa('Allegato di prova'); }
  async idEtichetta() { return 'SQ'; }
  async manda() { return { id: 'prova' }; }
  async firma() { return ''; }
}
