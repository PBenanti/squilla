<p align="center"><img src="icons/icona-192.png" width="96" height="96" alt="Icona di Squilla: una campana vista dal basso"></p>

# Squilla

Agenda, decisioni e pratiche per due persone che lavorano insieme: una decide, l’altra prepara. La posta resta in Gmail, l’agenda in Google Calendar, i documenti in Drive; Squilla tiene il filo fra una cosa e l’altra.

La squilla è la campanella che chiama a raccolta.

**App:** https://pbenanti.github.io/squilla/

[Guida all’uso](https://pbenanti.github.io/squilla/guida.html) · [Prima configurazione](https://pbenanti.github.io/squilla/configurazione.html)

App web installabile su Windows, Mac, iPhone, iPad e Android. Al primo avvio si può provare con dati inventati, senza account. Versione 0.9.2.

![La schermata Oggi: menu, briefing, decisioni in attesa e agenda](guida/oggi.webp)

Nelle immagini i dati sono inventati.

## Da dove cominciare

| | |
| --- | --- |
| **Chi decide** e amministra l’app | [Prima configurazione](https://pbenanti.github.io/squilla/configurazione.html), poi la [guida per chi decide](https://pbenanti.github.io/squilla/guida.html#titolare) |
| **L’assistente** | [Guida per l’assistente](https://pbenanti.github.io/squilla/guida.html#assistente), dal primo giorno |

## Funzioni

| Sezione | Che cosa fa |
| --- | --- |
| **Oggi** | Briefing del mattino, decisioni in sospeso, impegni, scadenze; un’attività si aggiunge scrivendola in una riga |
| **Decisioni** | Domande con una proposta: sì, no, parliamone. Anche le mail, quando si chiede l’approvazione |
| **Filo diretto** | Chat fra le due persone, anche in una finestra a parte; chiamate a voce e video in una stanza fissa di Google Meet; un messaggio diventa attività, decisione o scambio di una pratica |
| **Pratiche** | Una scheda per ogni invito, viaggio o progetto: dati, decisioni, cose da fare, file, scambi, storia |
| **Dossier** | Una pagina da leggere o stampare alla vigilia: programma, contatti, tappe, file |
| **Attività** | Responsabile, scadenza, ricorrenze, risposte attese |
| **Posta** | La propria casella Gmail per l’uso rapido: leggere, rispondere, scrivere, tradurre, aprire una pratica |
| **Calendario** | Apre Google Calendar in una finestra a parte |
| **Viaggi** | Tappe, prenotazioni, spese, ricevute e rimborsi da chiedere o sollecitare |
| **Verbali** | Appunti di Meet e azioni proposte, riservati finché non vengono condivisi |
| **Bilancio** | Impegni accettati in un anno: per mese, per tipo, giornate occupate, giorni in viaggio |
| **Manuale** | Regole d’agenda, biografie, risposte modello, firma, liste tipo |
| **Registro** | Chi ha fatto che cosa |

## Muoversi nell’app

Il menu laterale si riduce alle sole icone, per scelta. “Cerca” trova pratiche, attività, testi e file, ed esegue comandi.

| Tasti | Effetto |
| --- | --- |
| Ctrl K, ⌘K | Cerca |
| Ctrl B, ⌘B | Riduce o allarga il menu |
| N | Nuovo |

![Il menu ridotto alle icone](guida/menu-ridotto.webp)

## Filo diretto

![La conversazione fra le due persone, con i pulsanti per chiamare](guida/filo.webp)

I messaggi arrivano subito ad app aperta, con un avviso ad app chiusa. Le chiamate usano Google Meet: l’app fa squillare l’altra parte e apre la stanza. Audio e video non passano da Squilla.

## Posta e intelligenza artificiale

La posta entra con un’etichetta di Gmail. Con una chiave di Claude o di Gemini, facoltativa, Squilla compila una pratica da un testo, ricava le tappe da una prenotazione, traduce le mail, abbozza le risposte e rilegge i verbali. L’assistente può inviare le mail, con allegati presi da Drive, dall’indirizzo di chi decide.

## Come funziona

- **L’app** gira nel browser. Questo repository ne contiene il codice, pubblicato con GitHub Pages; non contiene dati, chiavi o configurazioni.
- **I dati** stanno in Firestore, nel progetto Google Cloud di chi la usa, con una copia locale su ogni dispositivo collegato. Entrano solo due account Google, ciascuno con il proprio ruolo.
- **Il campanaro** è uno script di Google Apps Script, nell’account di chi decide: manda gli avvisi ad app chiusa, compresi messaggi e chiamate, controlla la posta, raccoglie i verbali, prepara il briefing, spedisce le mail dell’assistente e quelle con allegati, salva ogni settimana una copia dei dati in Drive.

## Per chi legge il codice

Nessuna compilazione: il repository si pubblica così com’è.

| File | Contenuto |
| --- | --- |
| `js/app.js` | Interfaccia |
| `js/dominio.js` | Regole di dominio, lettura della riga sola |
| `js/regole.js` | Regole di accesso di Firestore |
| `js/viaggi.js`, `js/bilancio.js` | Tappe, spese, rimborsi; bilancio di un anno |
| `js/archivio.js` | Archivio di prova e archivio condiviso |
| `js/google.js` | Calendar, Drive e Gmail |
| `js/gmail.js` | La pagina Posta: lettura e invio dalla propria casella |
| `js/filo.js` | Regole del filo diretto: chiamate, messaggi da leggere, indirizzo della stanza |
| `js/posta.js` | Composizione delle mail e lettura delle intestazioni |
| `js/briefing.js` | Regole del briefing del mattino |
| `js/verbali.js` | Lettura degli appunti di Meet |
| `js/gemini.js` | Domande a Claude o Gemini e controllo delle risposte |
| `js/campanaro.js` | Prepara lo script con la configurazione |
| `js/modelli.js` | Risposte modello di partenza |
| `js/versione.js`, `versione.json` | Versione in uso e versione pubblicata: vanno cambiate insieme |
| `js/esempi.js` | Dati inventati per la prova |
| `servizio/` | Il campanaro e il suo manifest |
| `guida.html`, `guida/` | Guida per ruolo e le sue immagini |
| `configurazione.html` | Prima installazione |
| [`STILE.md`](STILE.md) | Regole d’interfaccia e fonti |
| `attrezzi/` | Generatori delle icone, delle librerie incluse e delle schermate della guida |
| `test/` | Prove automatiche: `npm test` |

Le prove simulano i servizi di Google, di Anthropic e l’archivio. Delle regole di accesso verificano la logica; la sintassi la controlla la console Firebase alla pubblicazione.

## Licenza

© 2026 Paolo Benanti. [PolyForm Noncommercial 1.0.0](LICENSE.md): uso commerciale vietato. Per la licenza: info@paolobenanti.com. Componenti di terzi in [NOTICE.md](NOTICE.md).
