# Deploy su GitHub Pages + Render

## Frontend
1. Carica i file nella root del repository.
2. GitHub → Settings → Pages → Source: Deploy from a branch → main / root.
3. Apri l’URL GitHub Pages.

## Backend
1. Su Render crea un Web Service e collega il repository.
2. Build command: `npm install`
3. Start command: `npm start`
4. Aggiungi le variabili:
   - `OPENROUTER_API_KEY`
   - `ALLOWED_ORIGIN=https://tuo-utente.github.io`
   - `PUBLIC_URL=https://tuo-backend.onrender.com`
5. Dopo il deploy, copia l’URL del backend.

## Collegare frontend e backend
1. Apri l’app su GitHub Pages.
2. Vai in **Preferenze**.
3. In **Indirizzo del server AI** inserisci:
   `https://tuo-backend.onrender.com/api/tutor`
4. Salva.

## Pronuncia
Microfono e riconoscimento vocale funzionano su GitHub Pages perché è HTTPS.
La valutazione AI della pronuncia richiede il backend; senza backend l’app usa la valutazione locale.
