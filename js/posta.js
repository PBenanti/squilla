/* Squilla: Copyright (c) 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0. Vedi LICENSE.md. */
/* Posta: composizione dei messaggi e lettura delle intestazioni. Nessun accesso a rete o pagina. */
import { dataLunga } from './dominio.js';

const byte = (s) => new TextEncoder().encode(s);
const base64 = (u) => { let s = ''; for (const b of u) s += String.fromCharCode(b); return btoa(s); };
const unaRiga = (s) => String(s || '').replace(/[\r\n\t\u0000-\u001f]+/g, ' ').trim();

/* Intestazioni con lettere accentate: parole codificate secondo RFC 2047. */
export function codifica(s) {
  s = unaRiga(s);
  if (/^[\x20-\x7e]*$/.test(s)) return s;
  const pezzi = []; let p = '';
  for (const c of s) { if (byte(p + c).length > 42) { pezzi.push(p); p = ''; } p += c; }
  if (p) pezzi.push(p);
  return pezzi.map((x) => `=?UTF-8?B?${base64(byte(x))}?=`).join('\r\n ');
}
const INDIRIZZO = /^[^\s@<>,;:"()\\]+@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$/i;
export function persona(s) {
  const m = unaRiga(s).match(/^(.*?)<([^<>]+)>$/), email = (m ? m[2] : unaRiga(s)).trim();
  return { nome: m ? m[1].trim().replace(/^"|"$/g, '').replace(/\\(.)/g, '$1') : '', email: INDIRIZZO.test(email) ? email.toLowerCase() : '' };
}
/* Elenco di destinatari separati da virgola o punto e virgola. Restituisce null se anche uno solo non è valido. */
export function destinatari(s) {
  const v = unaRiga(s).split(/[,;](?=(?:[^"]*"[^"]*")*[^"]*$)/).map((x) => x.trim()).filter(Boolean).map((x) => persona(x).email);
  return v.every(Boolean) ? [...new Set(v)] : null;
}
export function componi({ a, cc, oggetto, testo, msgId, rif }) {
  const A = destinatari(a), CC = destinatari(cc || '');
  if (!A?.length || !CC) throw new Error('Un indirizzo non è valido');
  const id = (s) => (unaRiga(s).match(/<[^<>\s]+>/g) || []);
  const ultimo = id(msgId).slice(-1), catena = [...id(rif).filter((x) => x !== ultimo[0]).slice(-20), ...ultimo];
  return [
    `To: ${A.join(', ')}`, CC.length && `Cc: ${CC.join(', ')}`, `Subject: ${codifica(oggetto)}`,
    ultimo.length && `In-Reply-To: ${ultimo[0]}`, catena.length && `References: ${catena.join('\r\n ')}`,
    'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '',
    base64(byte(testo.replace(/\r?\n/g, '\r\n'))).replace(/.{76}/g, '$&\r\n'),
  ].filter((x) => x !== false && x !== 0).join('\r\n');
}
export const grezzo = (m) => base64(byte(m)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export const senzaRe = (s) => { let t = unaRiga(s), u; do { u = t; t = t.replace(/^(?:re|r|rif|fwd?|i|inoltra)\s*:\s*/i, ''); } while (t !== u); return t; };
export const conRe = (s) => `Re: ${senzaRe(s)}`;

/* Da un thread di Gmail (sole intestazioni) ai dati utili alla pratica. `nostri`: indirizzi del titolare e dell'assistente. */
export function riassumi(filo, nostri) {
  const m = (filo.messages || []).filter((x) => !(x.labelIds || []).some((l) => ['DRAFT', 'TRASH', 'SPAM'].includes(l)));
  if (!m.length) return null;
  const h = (x, n) => x.payload?.headers?.find((y) => y.name.toLowerCase() === n)?.value || '';
  const nostro = (x) => nostri.includes(persona(h(x, 'from')).email);
  const loro = m.filter((x) => !nostro(x)), ultimo = m[m.length - 1], chi = loro[loro.length - 1];
  const mittente = persona(h(chi || m[0], 'from')), risposta = chi ? persona(h(chi, 'reply-to')).email || mittente.email : persona(h(m[0], 'to')).email;
  return {
    titolo: senzaRe(h(m[0], 'subject')) || 'Mail senza oggetto', oggetto: unaRiga(h(ultimo, 'subject')),
    contatto: mittente.nome ? `${mittente.nome}, ${mittente.email}` : mittente.email, mittente: mittente.nome || mittente.email,
    rispondiA: risposta, msgId: unaRiga(h(ultimo, 'message-id')), rif: unaRiga(h(ultimo, 'references')).slice(-1500),
    storia: String(filo.historyId || ''), messaggi: m.length, attendeNoi: !nostro(ultimo),
    quando: new Date(+ultimo.internalDate || Date.now()).toISOString(),
  };
}

/* Segnaposto dei modelli: {nome}, {titolo}, {data}, {luogo}, {committente}. Quelli senza valore restano visibili. */
export function riempi(testo, p) {
  const v = p ? { nome: p.contatto && !/^\S+@/.test(p.contatto) ? p.contatto.split(',')[0].trim() : '', titolo: p.titolo, data: p.inizio && dataLunga(p.inizio), luogo: p.luogo, committente: p.committente } : {};
  return testo.replace(/\{(nome|titolo|data|luogo|committente)\}/g, (t, k) => v[k] || t);
}
export const segnapostoRimasti = (t) => [...new Set(t.match(/\{(?:nome|titolo|data|luogo|committente)\}|…,|\[da completare[^\]]*\]/g) || [])];

export function linkGmail(p, ruolo, titolare, casella) {
  const id = (p.postaMsgId || '').replace(/[<>]/g, '');
  if (ruolo === 'titolare') return p.postaThread ? `https://mail.google.com/mail/?authuser=${encodeURIComponent(titolare)}#all/${encodeURIComponent(p.postaThread)}` : p.postaUrl || '';
  if (p.postaThread) return casella && id ? `${casella}#search/${encodeURIComponent('rfc822msgid:' + id)}` : '';
  return p.postaUrl || '';
}
export const leggiCasella = (s) => { try { const u = new URL(s.trim()); return u.origin === 'https://mail.google.com' && /^\/mail\/(u\/\d+\/)?d\//.test(u.pathname) ? u.origin + u.pathname : ''; } catch { return ''; } };
