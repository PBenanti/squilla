/* Squilla: Copyright (c) 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0. Vedi LICENSE.md. */
/* La versione in uso, da confrontare con quella pubblicata in versione.json. I due numeri devono coincidere a ogni rilascio. */
export const VERSIONE = '0.4.3';
export function piuNuova(a, b) {
  const n = (v) => (/^\d+\.\d+\.\d+$/.test(v) ? v.split('.').map(Number) : null), x = n(a), y = n(b);
  if (!x || !y) return false;
  const i = x.findIndex((k, j) => k !== y[j]);
  return i >= 0 && x[i] > y[i];
}
export async function pubblicata() {
  const r = await fetch('versione.json', { cache: 'no-store' });
  if (!r.ok) throw new Error(String(r.status));
  const v = (await r.json()).versione;
  if (!/^\d+\.\d+\.\d+$/.test(v)) throw new Error('versione');
  return v;
}
