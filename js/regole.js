/* Squilla: Copyright (c) 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0. Vedi LICENSE.md. */
/* Le regole di accesso di Firestore, compilate con i due indirizzi. */
import { emailValida } from './dominio.js';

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
    match /tappe/{id} {
      allow read, create, update: if membro();
      allow delete: if titolare();
    }
    match /spese/{id} {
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

    // Filo diretto: nessuno scrive a nome dell'altro o cambia un testo già inviato.
    match /messaggi/{id} {
      allow read: if membro();
      allow create: if membro() && nuovo().creatoDa == ruolo() && nuovo().letto == false
        && nuovo().testo is string && nuovo().testo.size() <= 4000;
      allow update: if membro()
        && nuovo().diff(vecchio()).affectedKeys().hasOnly(['letto', 'stato', 'fatto', 'aggiornatoIl', 'aggiornatoDa']);
      allow delete: if titolare() || (membro() && vecchio().creatoDa == ruolo());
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
    // Richieste a Claude o Gemini: ciascuno vede le proprie.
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
