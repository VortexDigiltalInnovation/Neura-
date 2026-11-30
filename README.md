# NEURA v2.2

Tutor di inglese con AI, conversazione vocale, lezioni, pronuncia, vocabolario e progressi.

## Avvio

```bash
npm install
cp .env.example .env
npm start
```

Apri: http://localhost:3001

## Configurazione AI

In `.env`:

```env
OPENROUTER_API_KEY=la-tua-chiave-openrouter
OPENROUTER_MODEL=openai/gpt-4o-mini
PORT=3001
```

La chiave resta soltanto sul server.

## Funzioni collegate

- **Lezione → Tutor:** “Pratica con NEURA” avvia una conversazione basata sulla lezione scelta.
- **Errori → Tutor:** gli errori più frequenti entrano nel contesto della conversazione.
- **Vocabolario → Tutor:** le ultime parole salvate possono essere riprese naturalmente.
- **Pronuncia → Microfono:** l’app confronta la ripetizione con la parola target.
- **Scenario → Memoria:** cambiando scenario, la conversazione riparte con il contesto corretto.

## Miglioramenti

- Italiano dell’interfaccia reso più naturale e coerente.
- Tutor più contextuale: risponde al contenuto della frase e propone un follow-up.
- Lezioni apribili in modo più robusto.
- Esercizi di pronuncia collegati al riconoscimento vocale.
- Cache aggiornata per evitare versioni obsolete.
