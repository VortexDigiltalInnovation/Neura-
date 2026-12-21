# neura-api: account e sincronizzazione

Servizio separato dal worker AI (non lo tocca). Gestisce nome utente + password, sessioni firmate e i progressi di ogni utente (D1).

## Messa online (una volta sola)
1. `cd worker && npx wrangler d1 create neura-db`, poi incolla l'`database_id` in `wrangler.toml`.
2. `npx wrangler d1 execute neura-db --remote --file=schema.sql`
3. Segreti:
   - `npx wrangler secret put SESSION_SECRET` (una stringa lunga e casuale, obbligatoria)
   - `npx wrangler secret put AI_TOKEN` (il token del worker AI: lo ricevono solo gli utenti che hanno fatto l'accesso, così non devono incollarlo)
   - `npx wrangler secret put INVITE_CODE` (facoltativo: senza il codice nessuno può creare account)
4. In `wrangler.toml` metti in `ALLOWED_ORIGIN` l'indirizzo dell'app su GitHub Pages.
5. `npx wrangler deploy`. L'indirizzo atteso è `https://neura-api.vortexdigitalinnovation.workers.dev` (è quello scritto in `index.html` come `API`).

## Prove in locale
`node --test worker/test/worker.test.mjs` (Node 22+, nessuna dipendenza).

## Note
- Password: PBKDF2-SHA256, 100.000 iterazioni, sale casuale. Blocco dopo 8 tentativi sbagliati in 15 minuti.
- Il codice di recupero (mostrato una sola volta alla creazione) serve a reimpostare la password; senza email non c'è altro modo.
- I progressi si uniscono tra dispositivi senza perdite (parole, errori, lezioni, punteggi).
