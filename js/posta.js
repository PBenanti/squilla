/* Squilla: Copyright (c) 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0. Vedi LICENSE.md. */
/* Posta: composizione dei messaggi e lettura delle intestazioni. Nessun accesso a rete o pagina. */
import { dataLunga } from './dominio.js';

/* Senza TextEncoder e btoa: queste righe girano anche in Apps Script, dove non esistono. */
const byte = (s) => { const v = [], t = unescape(encodeURIComponent(String(s).replace(/[\ud800-\udbff](?![\udc00-\udfff])|(^|[^\ud800-\udbff])[\udc00-\udfff]/g, '$1\ufffd'))); for (let i = 0; i < t.length; i += 1) v.push(t.charCodeAt(i)); return v; };
const ALFABETO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const base64 = (u) => {
  const v = [];
  for (let i = 0; i < u.length; i += 3) {
    const n = (u[i] << 16) | ((u[i + 1] || 0) << 8) | (u[i + 2] || 0);
    v.push(ALFABETO[n >> 18] + ALFABETO[(n >> 12) & 63] + (i + 1 < u.length ? ALFABETO[(n >> 6) & 63] : '=') + (i + 2 < u.length ? ALFABETO[n & 63] : '='));
  }
  return v.join('');
};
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
const aRighe = (b) => b.replace(/.{76}(?=.)/g, '$&\r\n');
/* Nome di un allegato: versione semplice per i programmi vecchi, versione completa secondo RFC 2231 per gli altri. */
function nomeAllegato(n) {
  const t = unaRiga(n).replace(/[\\/"]/g, '_').slice(0, 150) || 'allegato', pc = encodeURIComponent(t).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return `filename="${t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7e]/g, '_')}";\r\n filename*=UTF-8''${pc}`;
}
/* `allegati`: { nome, mime, dati }, con i dati già in base64. */
export function componi({ a, cc, ccn, oggetto, testo, msgId, rif, allegati = [] }) {
  const A = destinatari(a), CC = destinatari(cc || ''), CCN = destinatari(ccn || '');
  if (!A?.length || !CC || !CCN) throw new Error('Un indirizzo non è valido');
  const id = (s) => (unaRiga(s).match(/<[^<>\s]+>/g) || []);
  const ultimo = id(msgId).slice(-1), catena = [...id(rif).filter((x) => x !== ultimo[0]).slice(-20), ...ultimo];
  const corpo = ['Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', aRighe(base64(byte(testo.replace(/\r?\n/g, '\r\n'))))];
  const conf = `squilla_${allegati.length}_${base64(byte(oggetto + testo.length)).replace(/[^A-Za-z0-9]/g, '').slice(0, 30)}`;
  const parti = allegati.length ? [`Content-Type: multipart/mixed; boundary="${conf}"`, '', `--${conf}`, ...corpo,
    ...allegati.flatMap((x) => [`--${conf}`, `Content-Type: ${/^[\w.+-]+\/[\w.+-]+$/.test(x.mime) ? x.mime : 'application/octet-stream'}`, 'Content-Transfer-Encoding: base64', `Content-Disposition: attachment; ${nomeAllegato(x.nome)}`, '', aRighe(x.dati)]), `--${conf}--`, ''] : corpo;
  return [
    `To: ${A.join(', ')}`, CC.length && `Cc: ${CC.join(', ')}`, CCN.length && `Bcc: ${CCN.join(', ')}`, `Subject: ${codifica(oggetto)}`,
    ultimo.length && `In-Reply-To: ${ultimo[0]}`, catena.length && `References: ${catena.join('\r\n ')}`,
    'MIME-Version: 1.0', ...parti,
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

/* Il testo dell'ultima mail ricevuta in un thread, senza le citazioni in coda. `decodifica` trasforma il base64 di Gmail in testo. */
export function daHtml(t) {
  const E = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', ndash: '–', mdash: '—', hellip: '…', agrave: 'à', egrave: 'è', eacute: 'é', igrave: 'ì', ograve: 'ò', ugrave: 'ù', euro: '€' };
  return t.replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, '').replace(/\s+/g, ' ').replace(/<br\s*\/?>|<\/(p|div|tr|h\d|li|blockquote)>/gi, '\n').replace(/<li[^>]*>/gi, '- ').replace(/<[^>]+>/g, '')
    .replace(/&(#x?[0-9a-f]+|\w+);/gi, (x, e) => { if (e[0] !== '#') return E[e] || E[e.toLowerCase()] || x; const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1)); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ''; });
}
export function senzaCitazioni(t) {
  const r = t.replace(/\r/g, '').split('\n');
  let i = r.findIndex((x, n) => n > 0 && (/^\s*(-{2,}\s*(Original Message|Messaggio originale|Forwarded message)|_{10,}\s*$)/i.test(x) || /^\s*(On|Il|Le|El|Am|Em)\b.{5,200}(wrote|scritto|écrit|escribió|schrieb|escreveu)\s*:?\s*$/i.test(x + (/:\s*$/.test(x) ? '' : ` ${r[n + 1] || ''}`).trimEnd())));
  if (i < 0 || !r.slice(0, i).join('').trim()) i = r.length;
  const v = r.slice(0, i).filter((x) => !/^\s*>/.test(x)).join('\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  return v || t.trim();
}
export function ultimaRicevuta(filo, nostri, decodifica) {
  const m = (filo.messages || []).filter((x) => !(x.labelIds || []).some((l) => ['DRAFT', 'TRASH', 'SPAM'].includes(l))), h = (x, n) => ((x.payload && x.payload.headers || []).find((y) => y.name.toLowerCase() === n) || {}).value || '';
  const x = m.filter((y) => !nostri.includes(persona(h(y, 'from')).email)).pop() || m[m.length - 1];
  if (!x) return null;
  const trova = (p, tipo) => (!p ? null : p.mimeType === tipo && p.body && p.body.data && !p.filename ? p : (p.parts || []).reduce((a, q) => a || trova(q, tipo), null));
  const piano = trova(x.payload, 'text/plain'), html = !piano && trova(x.payload, 'text/html'), scelto = piano || html;
  if (!scelto) return null;
  const set = ((scelto.headers || []).map((y) => (y.name.toLowerCase() === 'content-type' ? (y.value.match(/charset="?([\w-]+)/i) || [])[1] : '')).find(Boolean)) || '', t = decodifica(scelto.body.data, set), chi = persona(h(x, 'from'));
  return { testo: senzaCitazioni(html ? daHtml(t).replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n') : t), da: chi.nome || chi.email, quando: new Date(+x.internalDate || Date.now()).toISOString() };
}
/* L'identificativo di un file dal suo indirizzo in Drive o in Documenti. */
export function idDrive(u) {
  try { const x = new URL(String(u).trim()), m = x.pathname.match(/\/(?:d|folders)\/([\w-]{10,})/); return x.protocol === 'https:' && ['drive.google.com', 'docs.google.com'].includes(x.hostname) ? (m ? m[1] : (x.searchParams.get('id') || '').match(/^[\w-]{10,}$/)?.[0] || '') : ''; } catch { return ''; }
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
