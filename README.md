# NEURA v2.0

Tutor di inglese con AI, pratica vocale, lezioni, role-play e tracciamento dei progressi.

## Avvio

```bash
npm install
cp .env.example .env
npm start
```

Apri: http://localhost:3001

## Configurazione AI

Nel file `.env` inserisci:

```env
OPENROUTER_API_KEY=la-tua-chiave-openrouter
OPENROUTER_MODEL=openai/gpt-4o-mini
PORT=3001
```

La chiave non viene più inserita nel browser né salvata in `localStorage`: viene usata soltanto dal server.

## Miglioramenti v2.0

- API key protetta: rimossa dall’interfaccia e dal traffico browser/server.
- Stato AI più affidabile: “AI CONNESSA” compare solo dopo una risposta valida.
- Messaggi chiari per chiave mancante, non valida o limiti OpenRouter raggiunti.
- Endpoint `/api/health` per verificare rapidamente server e configurazione AI.
- Aggiunta vocabolario reale: puoi inserire parola inglese e traduzione italiana.
- Rendering vocabolario sicuro contro codice HTML/JavaScript inserito dall’utente.
- Cronologia conversazione pulita e limitata prima dell’invio al modello.
- Istruzioni AI migliorate: correzione, spiegazione in italiano e follow-up naturale.
- Risposta AI più lunga e controllata, fino a 320 token.

## Uso

- Scegli un livello A2–C1 e uno scenario.
- Parla con il microfono oppure scrivi in inglese.
- NEURA corregge la frase, spiega l’errore in italiano e propone un follow-up.
- Usa “Ripeti” per riascoltare la risposta.
- Salva le parole nuove in Vocabolario e ripassale.
- Esporta i progressi dalle Impostazioni.
