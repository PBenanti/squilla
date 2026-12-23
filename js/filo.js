/* Squilla: Copyright (c) 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0. Vedi LICENSE.md. */
/* Filo diretto: messaggi e chiamate fra le due persone. */
import { iso } from './dominio.js';

export const LUNGO = 4000;
/* Una chiamata resta aperta tre minuti: ad app chiusa l'avviso può impiegarne uno. */
export const ATTESA = 3 * 60e3;

/* L'indirizzo di una stanza Meet, comunque sia stato copiato; vuoto se non lo è. */
export function stanzaMeet(t) {
  const s = String(t || '').trim();
  try {
    const u = new URL(/^https?:/i.test(s) ? s : `https://${/^[a-z]{3}-[a-z]{4}-[a-z]{3}$/i.test(s) ? 'meet.google.com/' : ''}${s}`), m = u.pathname.match(/^\/([a-z]{3}-[a-z]{4}-[a-z]{3})\/?$/i);
    return u.protocol === 'https:' && u.hostname === 'meet.google.com' && m ? `https://meet.google.com/${m[1].toLowerCase()}` : '';
  } catch { return ''; }
}
export function statoChiamata(m, ora = Date.now()) {
  if (m.tipo !== 'chiamata') return '';
  return m.stato === 'squilla' && ora - new Date(m.creatoIl) > ATTESA ? 'persa' : m.stato;
}
export const inOrdine = (l) => [...l].sort((a, b) => (a.creatoIl || '').localeCompare(b.creatoIl || ''));
export const daLeggere = (l, ruolo) => l.filter((m) => m.creatoDa !== ruolo && !m.letto);
/* La chiamata che sta squillando per questa persona: conta solo l'ultima. */
export function inArrivo(l, ruolo, ora = Date.now()) {
  const m = inOrdine(l.filter((x) => x.tipo === 'chiamata')).pop();
  return m && m.creatoDa !== ruolo && statoChiamata(m, ora) === 'squilla' ? m : null;
}
/* Per giorno; i messaggi vicini della stessa persona stanno insieme. */
export function perGiorno(l) {
  const giorni = [];
  for (const m of inOrdine(l)) {
    const g = iso(new Date(m.creatoIl)); let u = giorni[giorni.length - 1];
    if (u?.giorno !== g) giorni.push(u = { giorno: g, messaggi: [] });
    const p = u.messaggi[u.messaggi.length - 1];
    u.messaggi.push({ ...m, segue: !!p && p.creatoDa === m.creatoDa && p.tipo !== 'chiamata' && m.tipo !== 'chiamata' && new Date(m.creatoIl) - new Date(p.creatoIl) < 5 * 60e3 });
  }
  return giorni;
}
/* Un titolo di una riga, da un messaggio. */
export const titoloDa = (t) => { const s = String(t || '').replace(/\s+/g, ' ').trim(); return s.length > 140 ? `${s.slice(0, 139)}…` : s; };
