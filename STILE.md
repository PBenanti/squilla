# Regole di stile

Le scelte d’interfaccia dalla versione 0.8.0, con le fonti da cui vengono. Chi modifica l’app parte da qui.

## Il menu

| Scelta | Perché |
| --- | --- |
| Il menu laterale parte aperto, con icona e testo | Un’icona da sola si interpreta male, e una navigazione nascosta si usa meno ([NN/g](https://www.nngroup.com/articles/icon-usability/), [NN/g](https://www.nngroup.com/topic/icons/)) |
| Si riduce alle sole icone per scelta, con un pulsante o Ctrl B (⌘B); la scelta resta sul dispositivo | Material 3 ha sostituito il cassetto laterale con una barra che si allarga e si riduce ([9to5Google](https://9to5google.com/2025/05/14/material-3-expressive-navigation/)) |
| Sotto 1100 px parte ridotto | Lo spazio serve al contenuto |
| Ridotto, mostra solo le voci di ogni giorno; il resto sta sotto “…” | La barra ridotta regge da tre a sette destinazioni ([SAP su Material 3](https://www.sap.com/design-system/fiori-design-android/v26-4/components/m3-standard-components/navigation-rail/usage)) |
| Il nome compare al passaggio del mouse e con la tastiera; sugli schermi a tocco resta scritto sotto l’icona | Al tocco il passaggio del mouse non esiste |
| Due gruppi: le voci di ogni giorno e “Strumenti”, che si chiude | Dodici voci alla pari non si scorrono con lo sguardo |

## Le schermate

- **Un’azione principale per schermata.** Le altre sono pulsanti neutri; quelle rare stanno in “Altro”.
- **Prima ciò che aspetta chi legge**, poi il resto. Oggi si apre con le risposte da dare.
- **Ogni pratica dice il prossimo passo**, con il pulsante per compierlo.
- **Le pagine lunghe si dividono in schede**, con un indirizzo proprio: si possono salvare e il tasto Indietro funziona.
- **Le comunicazioni dell’app stanno in un solo riquadro.** Al massimo tre avvisi insieme.
- **Tutto si raggiunge da Cerca**, con Ctrl K (⌘K). La scorciatoia è scritta nel campo.
- **La guida si apre sulla parte che riguarda chi la apre.**

## Filo diretto

- **Una sola conversazione, sempre allo stesso posto**: nel menu, in basso sul telefono, in una finestrella sul computer.
- **La barra in basso del telefono ha cinque voci**: Oggi, Decisioni, Filo diretto, Pratiche, Altro. Attività è in Altro, perché Oggi mostra già quelle in scadenza.
- **La chat non trattiene ciò che va ricordato.** Ogni messaggio si può portare fra attività, decisioni o pratiche, e il messaggio lo segnala.
- **Mentre si scrive, il campo non si tocca**: si aggiorna solo l’elenco, così la tastiera del telefono resta aperta.
- **Una chiamata in arrivo sta sopra a tutto**, ma nessun pulsante è già selezionato: un Invio battuto per caso non risponde.
- **Le chiamate usano Google Meet.** Sull’iPhone l’audio di un’app web si interrompe a schermo bloccato ([segnalazione ad Apple](https://developer.apple.com/forums/thread/774239)).

## Accessibilità

Riferimento: [WCAG 2.2](https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/), livello AA.

- Bersagli di almeno 24 px, 44 px per i comandi principali al tocco.
- L’elemento attivo da tastiera si vede sempre e niente lo copre.
- Il colore non è mai l’unico segnale: accanto c’è un testo o un numero.
- Tema chiaro e scuro hanno lo stesso contrasto minimo.
- Il primo tasto Tab propone “Vai al contenuto”.

## Le parole

- Verbi sui pulsanti: “Aggiungi”, “Invia”, “Salva la nota”.
- Lo stesso nome per la stessa cosa, nell’app e nella guida.
- Un errore dice che cosa è successo e che cosa fare.
- Chi usa l’app riceve il “lei”.

## Le immagini della guida

Si rifanno con `python3 attrezzi/schermate.py` (servono Playwright e Pillow). Lo script apre l’app con un archivio finto e dati inventati. Non si pubblicano mai schermate con dati veri.
