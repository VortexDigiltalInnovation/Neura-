# NEURA — Free AI English Tutor

NEURA è una PWA gratuita per imparare e praticare l’inglese con un tutor vocale interattivo.

## Avvio

```bash
npm install
cp .env.example .env
# inserisci OPENROUTER_API_KEY nel file .env
npm start
```

Apri http://localhost:3001

## OpenRouter predefinito

NEURA usa **OpenRouter** come provider predefinito. Puoi inserire la chiave direttamente in **Impostazioni → API Key** oppure nel file `.env`.

Nel campo dell’app incolla una chiave OpenRouter, che di norma inizia con `sk-or-v1-`.

Modello predefinito: `openai/gpt-4o-mini`. Puoi cambiarlo nel file `.env` con:

```env
OPENROUTER_MODEL=nome/modello
```

## API Key nell’app

Puoi inserire la tua API key direttamente in **Impostazioni → API Key**. La chiave viene salvata solo nel browser e inviata al backend per ogni richiesta.

Per sicurezza, usa una chiave con limiti di spesa e non condividerla. Se non inserisci una chiave, il backend usa quella presente nel file `.env`.

## Funzioni gratuite

- Conversazioni vocali illimitate
- Sei scenari: free talk, travel, restaurant, job interview, business, IELTS
- Livelli CEFR A2–C1
- Drill di pronuncia e valutazione
- Vocabolario personale
- Lezioni e quiz
- Progressi salvati sul dispositivo
- Modalità offline per interfaccia e analisi locale
- Installabile come app su Android, iPhone e desktop

## Logo

Il nuovo logo è un monogramma “N” neon su forma esagonale/rotonda, con gradiente ciano-viola-magenta e alone luminoso.
