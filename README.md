# NEURA v2.9

- Tutor AI con feedback JSON: correzione, punteggi ed errori etichettati.
- Analisi audio locale: durata, pause, parole al minuto, energia vocale e stima del tono.
- Valutazione della pronuncia per parola e per fonema target, basata su trascrizione, metriche acustiche e confronto AI.
- Registrazione audio di 6 secondi con riproduzione immediata.
- Vocabolario SRS: 1, 3, 7, 14 e 30 giorni.
- Onboarding, diagnostica, export CSV e smoke test.
- Server proxy-only, validazione Zod, rate limiting, Helmet e whitelist modelli.

```bash
npm install
cp .env.example .env
# inserisci OPENROUTER_API_KEY
npm start
npm test
```

Apri http://localhost:3001

Nota: la valutazione dei fonemi è una stima didattica basata su trascrizione e parole target, non un’analisi acustica fonema-per-fonema.
