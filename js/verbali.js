/* Squilla: Copyright (c) 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0. Vedi LICENSE.md. */
/* Appunti di Meet: titolo pulito e passaggi successivi già scritti da Google. Nessun accesso a rete o pagina. */
const TITOLO_PASSI = /^(?:suggested\s+)?next steps\b|^passaggi successivi\b|^prossimi (?:passi|passaggi)\b|^azioni da intraprendere\b/i;
const pulisciMd = (s) => s.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\\([\\`*_{}[\]()#+\-.!~>|])/g, '$1').replace(/(\*\*|__)(.*?)\1/g, '$2').replace(/(^|\W)[*_](\S.*?)[*_](?=\W|$)/g, '$1$2').replace(/\s+/g, ' ').trim();

export function titoloVerbale(nome) {
  const t = nome.replace(/\s*[-–—]\s*\d{4}[/\-. ]\d{1,2}[/\-. ]\d{1,2}\b.*$/, '').replace(/\s*[-–—]\s*(?:notes by gemini|appunti di gemini|note di gemini)\s*$/i, '').trim();
  return t || 'Riunione';
}
/* Riconosce la sezione “Passaggi successivi” e ne legge le voci. Il responsabile si deduce dai nomi, altrimenti resta all'assistente. */
export function passiDa(md, nomi) {
  const righe = md.replace(/\r/g, '').split('\n'), v = []; let dentro = false;
  for (const r of righe) {
    const punto = r.match(/^\s*(?:[-*•+]|\d+[.)])\s+(?:\[[ xX]?\]\s*|\\\[[ xX]?\\\]\s*)?(.+)$/), nudo = pulisciMd(r.replace(/^\s*#+\s*/, ''));
    if (!punto && TITOLO_PASSI.test(nudo)) { dentro = true; continue; }
    if (!dentro) continue;
    if (/^\s*#/.test(r) || (!punto && /^\s*\*\*.+\*\*\s*$/.test(r))) { if (v.length) break; continue; }
    if (punto) v.push(pulisciMd(punto[1]));
  }
  const suo = (t, n) => { const p = (n || '').trim().split(/\s+/)[0]; return p.length > 2 && new RegExp(`(?<![\\p{L}])${p.replace(/[^\p{L}]/gu, '.')}(?![\\p{L}])`, 'iu').test(t); };
  return v.filter((t) => t.length > 2).slice(0, 30).map((t) => ({ testo: t.slice(0, 300), responsabile: suo(t, nomi.titolare) && !suo(t, nomi.assistente) ? 'titolare' : 'assistente', scadenza: '' }));
}
