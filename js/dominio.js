/* Squilla: Copyright (c) 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0. Vedi LICENSE.md. */
/* Regole di dominio: nessun accesso a rete, pagina o archivio. Si prova con node --test. */

export const STATI = {
  ricevuto: 'Ricevuta', valutazione: 'In valutazione', accettato: 'Accettata',
  confermato: 'Confermata', concluso: 'Conclusa', rifiutato: 'Rifiutata',
};
export const TIPI = {
  conferenza: 'Conferenza', intervista: 'Intervista', lezione: 'Lezione', viaggio: 'Viaggio',
  scritto: 'Scritto', riunione: 'Riunione', progetto: 'Progetto', altro: 'Altro',
};
export const CATEGORIE = {
  regole: 'Regole d’agenda', viaggi: 'Viaggi', biografie: 'Biografie',
  risposte: 'Risposte modello', firma: 'Firma', liste: 'Liste tipo', altro: 'Altro',
};
export const RICORRENZE = { '': 'Una volta sola', giorno: 'Ogni giorno', settimana: 'Ogni settimana', mese: 'Ogni mese' };
export const ALTRO = { titolare: 'assistente', assistente: 'titolare' };

/* Chi può spostare una pratica da uno stato all'altro. Le stesse condizioni stanno nelle regole dell'archivio. */
export function puoPassare(ruolo, da, a) {
  if (ruolo === 'titolare' || da === a) return true;
  const prima = ['ricevuto', 'valutazione'], dopo = ['accettato', 'confermato', 'concluso'];
  return (prima.includes(da) && prima.includes(a)) || (dopo.includes(da) && dopo.includes(a));
}
export const statiPossibili = (ruolo, da) => Object.keys(STATI).filter((a) => puoPassare(ruolo, da, a));

/* ---------- date: sempre 'AAAA-MM-GG' nel fuso del dispositivo ---------- */
const due = (n) => String(n).padStart(2, '0');
export const iso = (d) => `${d.getFullYear()}-${due(d.getMonth() + 1)}-${due(d.getDate())}`;
export const daIso = (s) => { const [a, m, g] = s.split('-').map(Number); return new Date(a, m - 1, g); };
export function piuGiorni(s, n) { const d = daIso(s); d.setDate(d.getDate() + n); return iso(d); }
export function piuMesi(s, n) {
  const d = daIso(s), g = d.getDate();
  d.setDate(1); d.setMonth(d.getMonth() + n);
  d.setDate(Math.min(g, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  return iso(d);
}
export const giorniFra = (a, b) => Math.round((daIso(b) - daIso(a)) / 864e5);
const GIORNI = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
export function dataBreve(s, oggi) {
  if (!s) return '';
  if (oggi) {
    const n = giorniFra(oggi, s);
    if (n === 0) return 'oggi';
    if (n === 1) return 'domani';
    if (n === -1) return 'ieri';
    if (n > 1 && n < 7) return GIORNI[daIso(s).getDay()];
  }
  const d = daIso(s), anno = !oggi || d.getFullYear() !== daIso(oggi).getFullYear();
  return `${d.getDate()} ${MESI[d.getMonth()].slice(0, 3)}${anno ? ' ' + d.getFullYear() : ''}`;
}
export function dataLunga(s) { const d = daIso(s); return `${GIORNI[d.getDay()]} ${d.getDate()} ${MESI[d.getMonth()]}`; }

/* ---------- la riga sola: «Chiamare la redazione domani alle 15:30 @assistente» ---------- */
const senzaAccento = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['’]$/, '');
function valida(a, m, g) { const d = new Date(a, m - 1, g); return d.getMonth() === m - 1 && d.getDate() === g ? iso(d) : null; }

export function leggiRiga(testo, oggi, ruolo) {
  let t = ' ' + testo.trim() + ' ';
  const esito = { titolo: '', data: '', ora: '', responsabile: '' };
  const prendi = (re, fn) => {
    const m = t.match(re);
    if (!m) return false;
    const v = fn(m);
    if (!v) return false;
    t = t.slice(0, m.index) + ' ' + t.slice(m.index + m[0].length);
    return true;
  };
  const P = '(?<![\\p{L}\\d@])', F = '(?![\\p{L}\\d])';

  prendi(/(?<=\s)@(\p{L}+)(?=[\s,.;])/u, (m) => {
    const n = senzaAccento(m[1]);
    if (['me', 'io'].includes(n)) return (esito.responsabile = ruolo);
    if (['prof', 'professore', 'titolare'].includes(n)) return (esito.responsabile = 'titolare');
    if (['staff', 'assistente'].includes(n)) return (esito.responsabile = 'assistente');
    return null;
  });

  const annoDi = (m, g, a) => {
    if (a) return valida(a < 100 ? 2000 + a : a, m, g);
    const y = daIso(oggi).getFullYear(), v = valida(y, m, g);
    return v && v < oggi ? valida(y + 1, m, g) || v : v || valida(y + 1, m, g);
  };
  const PREP = '(?:(?:entro|per|dal|il|di)\\s+)*(?:(?:entro|per)\\s+)?(?:l[’\'])?';
  prendi(new RegExp(`${P}${PREP}(\\d{1,2})[/](\\d{1,2})(?:[/](\\d{4}|\\d{2}))?${F}`, 'iu'), (m) => (esito.data = annoDi(+m[2], +m[1], m[3] && +m[3])))
  || prendi(new RegExp(`${P}${PREP}(\\d{1,2})°?\\s+(${MESI.join('|')})(?:\\s+(\\d{4}))?${F}`, 'iu'), (m) => (esito.data = annoDi(MESI.indexOf(m[2].toLowerCase()) + 1, +m[1], m[3] && +m[3])))
  || prendi(new RegExp(`${P}(?:entro\\s+|per\\s+)?(dopodomani|domani|oggi|stasera|stamattina)${F}`, 'iu'), (m) => {
    const w = m[1].toLowerCase();
    return (esito.data = piuGiorni(oggi, w === 'domani' ? 1 : w === 'dopodomani' ? 2 : 0));
  })
  || prendi(new RegExp(`${P}(?:entro\\s+|per\\s+)?(luned[iì]|marted[iì]|mercoled[iì]|gioved[iì]|venerd[iì]|sabato|domenica)['’]?(?:\\s+prossim[oa])?${F}`, 'iu'), (m) => {
    const n = GIORNI.map(senzaAccento).indexOf(senzaAccento(m[1])), ora = daIso(oggi).getDay();
    return (esito.data = piuGiorni(oggi, ((n - ora + 6) % 7) + 1));
  });

  const orario = (m) => (+m[1] < 24 && +(m[2] || 0) < 60 ? (esito.ora = `${due(+m[1])}:${due(+(m[2] || 0))}`) : null);
  prendi(new RegExp(`${P}(?:entro\\s+)?(?:alle|ore|h)\\s*(\\d{1,2})(?:[:.](\\d{2}))?${F}`, 'iu'), orario)
  || prendi(new RegExp(`${P}(\\d{1,2}):(\\d{2})${F}`, 'u'), orario);
  esito.data = esito.data || ''; esito.ora = esito.ora || '';
  if (esito.ora && !esito.data) esito.data = oggi;

  esito.titolo = t.replace(/\s+/g, ' ').replace(/\s+([,.;:])/g, '$1').replace(/^[\s,;:]+|[\s,;:]+$/g, '');
  if (esito.titolo) esito.titolo = esito.titolo[0].toUpperCase() + esito.titolo.slice(1);
  return esito;
}

/* ---------- attività ---------- */
export function prossima(att, oggi) {
  if (!att.ricorrenza) return null;
  let s = att.scadenza || oggi, n = 0;
  const base = s;
  do {
    n += 1;
    s = att.ricorrenza === 'mese' ? piuMesi(base, n) : piuGiorni(base, n * (att.ricorrenza === 'settimana' ? 7 : 1));
  } while (s <= oggi);
  return s;
}
export function gruppoAttivita(a, oggi) {
  if (a.stato === 'attesa') return 'attesa';
  if (!a.scadenza) return 'senza';
  const n = giorniFra(oggi, a.scadenza);
  return n < 0 ? 'ritardo' : n === 0 ? 'oggi' : n <= 7 ? 'settimana' : 'dopo';
}
export const GRUPPI = {
  ritardo: 'In ritardo', oggi: 'Oggi', settimana: 'Nei prossimi sette giorni',
  dopo: 'Più avanti', senza: 'Senza data', attesa: 'In attesa di qualcuno',
};
export const ordineAttivita = (a, b) =>
  (a.scadenza || '9999').localeCompare(b.scadenza || '9999') || (a.ora || '99').localeCompare(b.ora || '99') || (a.creatoIl || '').localeCompare(b.creatoIl || '');

export function vociLista(manuale, tipo) {
  const l = manuale.find((m) => m.categoria === 'liste' && m.tipo === tipo && !m.archiviata);
  return l ? l.testo.split('\n').map((r) => r.replace(/^[-*•\s]+/, '').trim()).filter(Boolean) : [];
}

/* ---------- configurazione ---------- */
const b64 = {
  a: (s) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
  da: (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))),
};
export const creaCodice = (c) => b64.a(JSON.stringify(c));
export function leggiCodice(s) {
  try {
    const c = JSON.parse(b64.da(s.trim().replace(/^.*#collega=/, '')));
    return c.firebase?.projectId && c.firebase?.apiKey && emailValida(c.titolare?.email) && emailValida(c.assistente?.email) ? c : null;
  } catch { return null; }
}
export const emailValida = (e) => typeof e === 'string' && /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(e);
export function leggiFirebase(testo) {
  const c = {};
  for (const k of ['apiKey', 'authDomain', 'projectId', 'storageBucket', 'messagingSenderId', 'appId']) {
    const m = testo.match(new RegExp(`["']?${k}["']?\\s*:\\s*["']([^"']+)["']`));
    if (m) c[k] = m[1];
  }
  return c.apiKey && c.authDomain && c.projectId && c.appId ? c : null;
}

export function regole(titolare, assistente) {
  if (!emailValida(titolare) || !emailValida(assistente)) throw new Error('Indirizzi non validi');
  return `rules_version = '2';
// Regole di Squilla: entrano soltanto due account Google, ciascuno con il proprio ruolo.
service cloud.firestore {
  match /databases/{database}/documents {
    function accesso() {
      return request.auth != null
        && request.auth.token.email_verified == true
        && request.auth.token.firebase.sign_in_provider == 'google.com';
    }
    function titolare() { return accesso() && request.auth.token.email == '${titolare}'; }
    function assistente() { return accesso() && request.auth.token.email == '${assistente}'; }
    function membro() { return titolare() || assistente(); }
    function ruolo() { return titolare() ? 'titolare' : 'assistente'; }
    function prima(s) { return s in ['ricevuto', 'valutazione']; }
    function dopo(s) { return s in ['accettato', 'confermato', 'concluso']; }
    function nuovo() { return request.resource.data; }
    function vecchio() { return resource.data; }

    // Accettare o rifiutare un impegno spetta al titolare.
    match /pratiche/{id} {
      allow read: if membro();
      allow create: if titolare() || (assistente() && prima(nuovo().stato));
      allow update: if titolare() || (assistente() && (
        nuovo().stato == vecchio().stato
        || (prima(vecchio().stato) && prima(nuovo().stato))
        || (dopo(vecchio().stato) && dopo(nuovo().stato))));
      allow delete: if titolare();
    }

    // L'assistente propone e ripropone; la risposta la scrive il titolare.
    match /decisioni/{id} {
      allow read: if membro();
      allow create: if titolare()
        || (assistente() && nuovo().stato == 'attesa' && nuovo().get('risposta', '') == '');
      allow update: if titolare() || (assistente() && (
        (vecchio().stato in ['attesa', 'parliamone'] && nuovo().stato == 'attesa'
          && nuovo().get('risposta', '') == vecchio().get('risposta', ''))
        || nuovo().diff(vecchio()).affectedKeys().hasOnly(['vista', 'archiviata', 'aggiornatoIl', 'aggiornatoDa'])));
      allow delete: if titolare();
    }

    match /attivita/{id} {
      allow read, create, update: if membro();
      allow delete: if titolare();
    }
    match /file/{id} {
      allow read, create, update: if membro();
      allow delete: if titolare();
    }
    match /manuale/{id} {
      allow read, create, update: if membro();
      allow delete: if titolare();
    }
    match /commenti/{id} {
      allow read: if membro();
      allow create: if membro() && nuovo().creatoDa == ruolo();
      allow delete: if titolare();
    }

    // Note che l'assistente non può leggere, nemmeno fuori dall'app.
    match /riservate/{id} {
      allow read, write: if titolare();
    }

    // Ognuno vede e gestisce soltanto i propri dispositivi.
    match /dispositivi/{id} {
      allow read, delete: if membro() && vecchio().ruolo == ruolo();
      allow create: if membro() && nuovo().ruolo == ruolo();
      allow update: if membro() && vecchio().ruolo == ruolo() && nuovo().ruolo == ruolo();
    }
    // Il briefing lo scrive il campanaro; ciascuno legge il proprio.
    match /briefing/{id} {
      allow read: if membro() && vecchio().per == ruolo();
    }
    // I verbali li deposita il campanaro. L'assistente vede solo quelli condivisi.
    match /verbali/{id} {
      allow read: if titolare() || (assistente() && vecchio().condiviso == true);
      allow update: if titolare() || (assistente() && vecchio().condiviso == true && nuovo().condiviso == true);
      allow delete: if titolare();
    }
    // Richieste a Gemini: ciascuno vede le proprie.
    match /richieste/{id} {
      allow read, delete: if membro() && vecchio().di == ruolo();
      allow create: if membro() && nuovo().di == ruolo() && nuovo().stato == 'attesa';
    }
    match /servizio/{id} {
      allow read: if membro();
      allow create, update: if titolare() && id == 'impostazioni';
    }

    // Il registro si può solo allungare.
    match /registro/{id} {
      allow read: if membro();
      allow create: if membro() && nuovo().chi == ruolo() && nuovo().quando == request.time;
    }
  }
}
`;
}
