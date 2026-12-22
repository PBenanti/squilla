# Squilla

Agenda, decisioni e pratiche per due persone che lavorano insieme. App web installabile su Windows, Mac, iPhone e Android, collegata a Google Workspace.

Versione 0.4.1: Oggi, Briefing, Verbali, Decisioni, Pratiche, Attività, File, Posta, Manuale, Registro.

- [Prima configurazione](configurazione.html)
- [Guida all’uso](guida.html)

## Struttura

Nessuna compilazione: il repository si pubblica così com’è con GitHub Pages. Non contiene indirizzi, chiavi o dati: la configurazione si inserisce nell’app e resta sul dispositivo.

| File | Contenuto |
| --- | --- |
| `js/dominio.js` | Regole di dominio, lettura della riga sola, regole di Firestore |
| `js/archivio.js` | Archivio di prova e archivio condiviso |
| `js/google.js` | Calendar e Drive |
| `js/posta.js` | Composizione delle mail e lettura delle intestazioni |
| `js/briefing.js` | Regole del briefing del mattino |
| `js/verbali.js` | Lettura degli appunti di Meet |
| `js/gemini.js` | Domande a Claude o Gemini e controllo delle risposte |
| `servizio/` | Il campanaro, per Google Apps Script |
| `js/campanaro.js` | Prepara lo script con la configurazione |
| `js/app.js` | Interfaccia |
| `attrezzi/` | Generatori di icone e librerie incluse |

Prove: `npm test`. Le regole di accesso sono provate nella logica; la sintassi la controlla la console Firebase alla pubblicazione.

## Licenza

© 2026 Paolo Benanti. [PolyForm Noncommercial 1.0.0](LICENSE.md): uso commerciale vietato. Vedi [NOTICE.md](NOTICE.md).
