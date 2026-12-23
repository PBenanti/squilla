/* Squilla: Copyright (c) 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0. Vedi LICENSE.md. */
/* Due archivi con la stessa interfaccia: quello di prova vive nel browser, quello condiviso in Firestore. */
import { esempi } from './esempi.js';

export const SERVIZIO = ['briefing', 'servizio', 'verbali', 'richieste'];
export const RACCOLTE = ['pratiche', 'decisioni', 'attivita', 'file', 'manuale', 'commenti', 'tappe', 'spese', 'messaggi', 'registro'];
/* Arrivate con la 0.5.0: finché le regole sono quelle vecchie, l'archivio le rifiuta. */
export const NUOVE = ['tappe', 'spese'];
export const nuovoId = () => {
  const a = crypto.getRandomValues(new Uint8Array(15));
  return Array.from(a, (b) => 'abcdefghijklmnopqrstuvwxyzABCDEF0123456789'[b % 42]).join('');
};
const senzaVuoti = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

/* Un'operazione: { in: 'pratiche', id, dati } oppure { in, id, via: true }.
   Una voce di registro: { azione, oggetto, rif }. */

export class ArchivioProva {
  constructor(chiave = 'squilla.prova') { this.chiave = chiave; this.ascolti = []; this.ruolo = 'titolare'; }
  async avvia() {
    try { this.dati = JSON.parse(localStorage.getItem(this.chiave)); } catch { /* memoria del browser non disponibile */ }
    if (!this.dati) this.azzera();
  }
  azzera() { this.dati = esempi(); this.conserva(); this.ascolti.forEach((f) => f()); }
  conserva() { try { localStorage.setItem(this.chiave, JSON.stringify(this.dati)); } catch { /* resta in memoria */ } }
  ascolta(raccolta, fn) {
    const emetti = () => fn(Object.entries(this.dati[raccolta] || {}).map(([id, d]) => ({ id, ...d })).filter((x) => (raccolta === 'verbali' ? this.ruolo === 'titolare' || x.condiviso : raccolta === 'richieste' ? x.di === this.ruolo : true)));
    this.ascolti.push(emetti); emetti();
    return () => { this.ascolti = this.ascolti.filter((f) => f !== emetti); };
  }
  async scrivi(ops, voce) {
    const ora = new Date().toISOString();
    for (const o of ops) {
      const r = (this.dati[o.in] ||= {});
      if (o.via) { delete r[o.id]; continue; }
      const id = o.id || nuovoId(), c = r[id];
      if (o.sostituisci) { r[id] = { ...senzaVuoti(o.dati), aggiornatoIl: ora, aggiornatoDa: this.ruolo }; continue; }
      r[id] = { ...(c || { creatoIl: ora, creatoDa: this.ruolo }), ...senzaVuoti(o.dati), aggiornatoIl: ora, aggiornatoDa: this.ruolo };
    }
    if (voce) this.dati.registro[nuovoId()] = { ...voce, chi: this.ruolo, quando: ora };
    this.conserva(); this.ascolti.forEach((f) => f());
  }
}

export class ArchivioCondiviso {
  constructor(config, fb) {
    this.fb = fb; this.config = config;
    this.app = fb.initializeApp(config.firebase);
    this.auth = fb.getAuth(this.app);
    this.db = fb.initializeFirestore(this.app, {
      localCache: fb.persistentLocalCache({ tabManager: fb.persistentMultipleTabManager() }),
    });
    this.noti = {};
  }
  ascoltaUtente(fn) { return this.fb.onAuthStateChanged(this.auth, fn); }
  ruoloDi(email) {
    const e = (email || '').toLowerCase();
    return e === this.config.titolare.email ? 'titolare' : e === this.config.assistente.email ? 'assistente' : null;
  }
  async accedi(ambiti, email) {
    const p = new this.fb.GoogleAuthProvider();
    ambiti.forEach((a) => p.addScope(a));
    if (email) p.setCustomParameters({ login_hint: email });
    const r = await this.fb.signInWithPopup(this.auth, p);
    return { utente: r.user, gettone: this.fb.GoogleAuthProvider.credentialFromResult(r)?.accessToken };
  }
  async esci() {
    await this.fb.signOut(this.auth);
    await this.fb.terminate(this.db);
    await this.fb.clearIndexedDbPersistence(this.db).catch(() => {});
  }
  ascolta(raccolta, fn, errore) {
    const f = this.fb, c = f.collection(this.db, raccolta);
    const q = raccolta === 'registro' ? f.query(c, f.orderBy('quando', 'desc'), f.limit(300)) : raccolta === 'messaggi' ? f.query(c, f.orderBy('creatoIl', 'desc'), f.limit(300)) : raccolta === 'briefing' ? f.query(c, f.where('per', '==', this.ruolo)) : raccolta === 'richieste' ? f.query(c, f.where('di', '==', this.ruolo)) : raccolta === 'verbali' && this.ruolo === 'assistente' ? f.query(c, f.where('condiviso', '==', true)) : c;
    return f.onSnapshot(q, { includeMetadataChanges: false }, (s) => {
      const v = s.docs.map((d) => {
        const x = d.data({ serverTimestamps: 'estimate' });
        if (x.quando?.toDate) x.quando = x.quando.toDate().toISOString();
        return { id: d.id, ...x };
      });
      this.noti[raccolta] = new Set(v.map((x) => x.id));
      fn(v);
    }, errore);
  }
  /* La promessa si chiude quando il server conferma: senza rete resta in sospeso e la modifica è già visibile. */
  scrivi(ops, voce) {
    const f = this.fb, b = f.writeBatch(this.db), ora = new Date().toISOString();
    for (const o of ops) {
      const id = o.id || nuovoId(), r = f.doc(this.db, o.in, id);
      if (o.via) { b.delete(r); continue; }
      if (o.sostituisci) { b.set(r, { ...senzaVuoti(o.dati), aggiornatoIl: ora, aggiornatoDa: this.ruolo }); continue; }
      const nuovo = !this.noti[o.in]?.has(id) && !o.esiste;
      b.set(r, { ...(nuovo ? { creatoIl: ora, creatoDa: this.ruolo } : {}), ...senzaVuoti(o.dati), aggiornatoIl: ora, aggiornatoDa: this.ruolo }, { merge: true });
    }
    if (voce) b.set(f.doc(this.db, 'registro', nuovoId()), { ...voce, chi: this.ruolo, quando: f.serverTimestamp() });
    return b.commit();
  }
  /* Avvisi ad app chiusa: registra questo dispositivo e restituisce il suo identificativo. */
  async registraDispositivo(sw) {
    const f = this.fb;
    if (!(await f.isSupported())) throw Object.assign(new Error('non supportato'), { code: 'non-supportato' });
    const m = f.getMessaging(this.app);
    return new Promise((si, no) => {
      const t = setTimeout(() => no(new Error('Il servizio di avvisi non risponde')), 25000);
      const via = f.onRegistered(m, (id) => { clearTimeout(t); setTimeout(() => via?.()); si(id); });
      f.register(m, { serviceWorkerRegistration: sw }).catch((e) => { clearTimeout(t); no(e); });
    });
  }
  async togliDispositivo() { const f = this.fb; if (await f.isSupported()) await f.unregister(f.getMessaging(this.app)); }
  /* Chiede al server, non alla copia locale: evita che due dispositivi aprano due volte la stessa pratica. */
  async esiste(raccolta, id) { return (await this.fb.getDocFromServer(this.fb.doc(this.db, raccolta, id))).exists(); }
  /* Prova dal vivo delle regole: da account assistente questi due tentativi devono fallire. */
  async verificaProtezione() {
    const f = this.fb, negato = (p) => p.then(() => false, (e) => e.code === 'permission-denied');
    if (this.ruolo !== 'assistente') return null;
    return {
      riservate: await negato(f.getDocsFromServer(f.collection(this.db, 'riservate'))),
      cancellazione: await negato(f.deleteDoc(f.doc(this.db, 'pratiche', 'prova-protezione'))),
    };
  }
}
