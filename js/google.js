/* Squilla: Copyright (c) 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0. Vedi LICENSE.md. */
/* Agenda e Drive. L'autorizzazione dura circa un'ora e si rinnova con un clic. */
import { piuGiorni, iso } from './dominio.js';

export const AMBITI = ['https://www.googleapis.com/auth/calendar.events', 'https://www.googleapis.com/auth/drive.file'];
const MEM = 'squilla.google';
/* Posta: intestazioni e invio. Con questi permessi l'app non può leggere il testo dei messaggi. */
export const AMBITI_POSTA = ['https://www.googleapis.com/auth/gmail.metadata', 'https://www.googleapis.com/auth/gmail.send', 'https://www.googleapis.com/auth/gmail.labels'];
export const ETICHETTA = 'Squilla';
const GMAIL = 'https://gmail.googleapis.com/gmail/v1/users/me';
export class DaRicollegare extends Error {}

export class Google {
  constructor(mem = MEM) {
    this.mem = mem;
    try { this.g = JSON.parse(sessionStorage.getItem(mem)); } catch { this.g = null; }
  }
  get pronto() { return !!this.g && this.g.fino > Date.now(); }
  imposta(gettone) {
    this.g = gettone ? { gettone, fino: Date.now() + 55 * 60e3 } : null;
    try { gettone ? sessionStorage.setItem(this.mem, JSON.stringify(this.g)) : sessionStorage.removeItem(this.mem); } catch { /* solo memoria */ }
  }
  async chiama(url, opz = {}) {
    if (!this.pronto) throw new DaRicollegare();
    const r = await fetch(url, { ...opz, headers: { Authorization: `Bearer ${this.g.gettone}`, ...(opz.corpo ? { 'Content-Type': 'application/json' } : {}), ...opz.headers }, body: opz.corpo ? JSON.stringify(opz.corpo) : opz.body });
    if (r.status === 401) { this.imposta(null); throw new DaRicollegare(); }
    if (!r.ok) {
      const e = await r.json().catch(() => ({}));
      const err = new Error(e.error?.message || `Google ha risposto ${r.status}`);
      err.stato = r.status; throw err;
    }
    return r.status === 204 ? null : r.json();
  }

  /* ---------- agende: ciascuno legge quella dell'altro con il permesso ricevuto in Google Calendar ---------- */
  async agenda(calendario, daGiorno, giorni) {
    const q = new URLSearchParams({
      timeMin: new Date(daGiorno + 'T00:00').toISOString(), timeMax: new Date(piuGiorni(daGiorno, giorni) + 'T00:00').toISOString(),
      singleEvents: 'true', orderBy: 'startTime', maxResults: '250',
    });
    const r = await this.chiama(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendario)}/events?${q}`);
    return (r.items || []).filter((e) => e.status !== 'cancelled').map((e) => ({ ...Google.evento(e), uid: e.iCalUID || '' }));
  }
  static evento(e) {
    const tutto = !!e.start?.date, i = tutto ? null : new Date(e.start.dateTime), f = tutto ? null : new Date(e.end.dateTime);
    const ora = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    return {
      id: e.id, di: e.di || '', titolo: e.summary || 'Occupato', luogo: e.location || '', url: e.htmlLink || '', meet: e.hangoutLink || '',
      data: tutto ? e.start.date : iso(i), fine: tutto ? piuGiorni(e.end.date, -1) : iso(f),
      ora: tutto ? '' : ora(i), oraFine: tutto ? '' : ora(f),
      opzione: e.status === 'tentative', pratica: e.extendedProperties?.private?.squilla || '',
    };
  }
  static corpoEvento(p, opzione) {
    const fuso = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const c = {
      summary: (opzione ? 'Opzione: ' : '') + p.titolo, location: p.luogo || '',
      description: [p.committente, p.contatto, p.postaUrl].filter(Boolean).join('\n'),
      status: opzione ? 'tentative' : 'confirmed',
      extendedProperties: { private: { squilla: p.id } },
    };
    if (p.ora) {
      const i = new Date(`${p.inizio}T${p.ora}`);
      let f = p.oraFine ? new Date(`${p.fine || p.inizio}T${p.oraFine}`) : new Date(+i + 36e5);
      if (f <= i) f = new Date(+i + 36e5);
      c.start = { dateTime: i.toISOString(), date: null, timeZone: fuso }; c.end = { dateTime: f.toISOString(), date: null, timeZone: fuso };
    } else {
      c.start = { date: p.inizio, dateTime: null, timeZone: null }; c.end = { date: piuGiorni(p.fine && p.fine > p.inizio ? p.fine : p.inizio, 1), dateTime: null, timeZone: null };
    }
    return c;
  }
  /* Una tappa ha due fusi: quello di partenza e quello di arrivo. L'ora resta quella scritta sul biglietto. */
  static corpoTappa(t, titolo) {
    const qui = Intl.DateTimeFormat().resolvedOptions().timeZone, fd = t.fusoDa || qui, c = { summary: titolo, location: (t.mezzo === 'alloggio' ? t.a : t.da) || '', description: [t.codice && `Codice: ${t.codice}`, t.nota].filter(Boolean).join('\n'), status: 'confirmed' };
    if (!t.ora || t.mezzo === 'alloggio') { c.start = { date: t.data, dateTime: null, timeZone: null }; c.end = { date: piuGiorni(t.dataFine && t.dataFine > t.data ? t.dataFine : t.data, t.mezzo === 'alloggio' && t.dataFine > t.data ? 0 : 1), dateTime: null, timeZone: null }; return c; }
    c.start = { dateTime: `${t.data}T${t.ora}:00`, date: null, timeZone: fd };
    const h = Number(t.ora.slice(0, 2));
    c.end = t.oraFine ? { dateTime: `${t.dataFine || t.data}T${t.oraFine}:00`, date: null, timeZone: t.fusoA || fd }
      : { dateTime: `${h === 23 ? piuGiorni(t.data, 1) : t.data}T${String((h + 1) % 24).padStart(2, '0')}${t.ora.slice(2)}:00`, date: null, timeZone: fd };
    return c;
  }
  async salvaEvento(calendario, p, opzione, pronto) {
    const base = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendario)}/events`, corpo = pronto || Google.corpoEvento(p, opzione);
    if (p.eventoId) {
      try { return await this.chiama(`${base}/${encodeURIComponent(p.eventoId)}`, { method: 'PATCH', corpo }); }
      catch (e) { if (![404, 410].includes(e.stato)) throw e; }
    }
    return this.chiama(base, { method: 'POST', corpo });
  }

  async togliEvento(calendario, id) {
    try { await this.chiama(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendario)}/events/${encodeURIComponent(id)}`, { method: 'DELETE' }); }
    catch (e) { if (![404, 410].includes(e.stato)) throw e; }
  }

  /* ---------- Gmail del titolare ---------- */
  async etichetta() {
    if (this.idEtichetta) return this.idEtichetta;
    const l = (await this.chiama(`${GMAIL}/labels`)).labels || [];
    const e = l.find((x) => x.name.toLowerCase() === ETICHETTA.toLowerCase()) || await this.chiama(`${GMAIL}/labels`, { method: 'POST', corpo: { name: ETICHETTA, labelListVisibility: 'labelShow', messageListVisibility: 'show' } });
    return (this.idEtichetta = e.id);
  }
  async fili() {
    const v = []; let p = '';
    do {
      const r = await this.chiama(`${GMAIL}/threads?labelIds=${encodeURIComponent(await this.etichetta())}&maxResults=100${p ? `&pageToken=${p}` : ''}`);
      v.push(...(r.threads || [])); p = r.nextPageToken;
    } while (p && v.length < 300);
    return v;
  }
  filo(id) {
    return this.chiama(`${GMAIL}/threads/${encodeURIComponent(id)}?format=metadata&${['Subject', 'From', 'To', 'Reply-To', 'Message-ID', 'References'].map((h) => `metadataHeaders=${h}`).join('&')}`);
  }
  invia(raw, filo) { return this.chiama(`${GMAIL}/messages/send`, { method: 'POST', corpo: { raw, ...(filo ? { threadId: filo } : {}) } }); }

  /* ---------- Drive: l'app vede solo le cartelle e i file che ha creato lei ---------- */
  async creaCartella(nome, altroEmail) {
    const D = 'https://www.googleapis.com/drive/v3/files', TIPO = 'application/vnd.google-apps.folder';
    const q = encodeURIComponent("appProperties has { key='squilla' and value='radice' } and trashed=false");
    let radice = (await this.chiama(`${D}?q=${q}&fields=files(id)`)).files?.[0];
    if (!radice) radice = await this.chiama(`${D}?fields=id`, { method: 'POST', corpo: { name: 'Squilla', mimeType: TIPO, appProperties: { squilla: 'radice' } } });
    const c = await this.chiama(`${D}?fields=id,webViewLink`, { method: 'POST', corpo: { name: nome, mimeType: TIPO, parents: [radice.id] } });
    let condivisa = true;
    try {
      await this.chiama(`${D}/${c.id}/permissions?sendNotificationEmail=false`, { method: 'POST', corpo: { role: 'writer', type: 'user', emailAddress: altroEmail } });
    } catch { condivisa = false; }
    return { id: c.id, url: c.webViewLink, condivisa };
  }
  async carica(file, cartella) {
    const conf = 'squilla' + Math.random().toString(36).slice(2);
    const body = new Blob([
      `--${conf}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name: file.name, parents: [cartella] })}\r\n--${conf}\r\nContent-Type: ${file.type || 'application/octet-stream'}\r\n\r\n`,
      file, `\r\n--${conf}--`,
    ]);
    return this.chiama('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink', { method: 'POST', body, headers: { 'Content-Type': `multipart/related; boundary=${conf}` } });
  }
}
