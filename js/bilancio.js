/* Squilla: Copyright (c) 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0. Vedi LICENSE.md. */
/* Il bilancio di un anno. Contano anche le pratiche archiviate; quelle cancellate non lasciano dati. */
import { TIPI, piuGiorni, giorniFra } from './dominio.js';
import { viaggiDi } from './viaggi.js';

const PRESI = ['accettato', 'confermato', 'concluso'];
/* Per testi e progetti la data è una consegna, non una giornata occupata. */
export const SENZA_GIORNATE = ['scritto', 'progetto'];
function giorniNell(anno, da, a) {
  const v = [], ultimo = a > `${anno}-12-31` ? `${anno}-12-31` : a;
  for (let g = da < `${anno}-01-01` ? `${anno}-01-01` : da; g <= ultimo; g = piuGiorni(g, 1)) v.push(g);
  return v;
}
export const anniCon = (pratiche, oggi) => [...new Set([oggi.slice(0, 4), ...pratiche.flatMap((p) => [p.inizio, p.creatoIl]).filter(Boolean).map((d) => d.slice(0, 4))])].sort().reverse();
export function bilancio({ pratiche, decisioni, tappe, anno }) {
  const nell = (d) => !!d && d.slice(0, 4) === anno;
  const arrivate = pratiche.filter((p) => nell(p.creatoIl));
  const presi = pratiche.filter((p) => PRESI.includes(p.stato) && p.inizio && p.inizio <= `${anno}-12-31` && (p.fine || p.inizio) >= `${anno}-01-01`);
  const tutte = new Set(), mesi = Array.from({ length: 12 }, () => ({ impegni: 0, giorni: new Set() })), tipi = {};
  presi.forEach((p) => {
    const giorni = giorniNell(anno, p.inizio, p.fine && p.fine > p.inizio ? p.fine : p.inizio), t = (tipi[p.tipo] = tipi[p.tipo] || { impegni: 0, giorni: new Set() });
    t.impegni += 1; mesi[Number(giorni[0].slice(5, 7)) - 1].impegni += 1;
    if (!SENZA_GIORNATE.includes(p.tipo)) giorni.forEach((g) => { t.giorni.add(g); tutte.add(g); mesi[Number(g.slice(5, 7)) - 1].giorni.add(g); });
  });
  const fuori = new Set(); viaggiDi(presi, tappe.filter((t) => !t.archiviata)).forEach((v) => giorniNell(anno, v.da, v.a).forEach((g) => fuori.add(g)));
  const attese = decisioni.filter((d) => !d.bozza && nell(d.decisaIl) && d.creatoIl).map((d) => Math.max(0, giorniFra(d.creatoIl.slice(0, 10), d.decisaIl.slice(0, 10)))).sort((a, b) => a - b);
  const m = attese.length >> 1;
  return {
    arrivate: arrivate.length, accettate: arrivate.filter((p) => PRESI.includes(p.stato)).length, rifiutate: arrivate.filter((p) => p.stato === 'rifiutato').length, sospese: arrivate.filter((p) => ['ricevuto', 'valutazione'].includes(p.stato)).length,
    impegni: presi.length, giornate: tutte.size, fuori: fuori.size,
    tipi: Object.keys(TIPI).filter((k) => tipi[k]).map((k) => ({ tipo: k, impegni: tipi[k].impegni, giornate: tipi[k].giorni.size })).sort((a, b) => b.impegni - a.impegni || b.giornate - a.giornate),
    mesi: mesi.map((x) => ({ impegni: x.impegni, giornate: x.giorni.size })),
    risposta: attese.length ? { mediana: attese.length % 2 ? attese[m] : (attese[m - 1] + attese[m]) / 2, su: attese.length } : null,
  };
}
