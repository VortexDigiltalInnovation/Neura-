# neura-api: account e sincronizzazione

Servizio separato dal worker AI (non lo tocca). Gestisce nome utente + password, sessioni firmate e i progressi di ogni utente (D1).

## Messa online (una volta sola)
1. `cd worker && npx wrangler d1 create neura-db`, poi incolla l'`database_id` in `wrangler.toml`.
2. Database nuovo: `npx wrangler d1 execute neura-db --remote --file=schema.sql`. Database creato con una versione precedente (senza la colonna `app`): esegui invece, una sola volta, `--file=migrazione-002.sql`.
3. Segreti:
   - `npx wrangler secret put SESSION_SECRET` (una stringa lunga e casuale, obbligatoria)
   - `npx wrangler secret put AI_TOKEN` (il token del worker AI: lo riceve solo l'account proprietario)
   - `npx wrangler secret put INVITE_CODE` (necessario per aprire le registrazioni: finché non è impostato nessuno può creare account)
4. In `wrangler.toml` metti in `ALLOWED_ORIGIN` l'indirizzo dell'app su GitHub Pages.
5. `npx wrangler deploy`. L'indirizzo atteso è `https://neura-api.vortexdigitalinnovation.workers.dev` (è quello scritto in `index.html` come `API`).

6. Dopo aver creato il tuo account dall'app, rendilo proprietario: `npx wrangler d1 execute neura-db --remote --command "UPDATE users SET role='owner' WHERE username='IL_TUO_NOME'"`

## Prove in locale
`node --test worker/test/worker.test.mjs` (Node 22+, nessuna dipendenza).

## Note
- Password: PBKDF2-SHA256, 100.000 iterazioni, sale casuale. Blocco dopo 8 tentativi sbagliati in 15 minuti.
- Il codice di recupero (mostrato una sola volta alla creazione) serve a reimpostare la password; senza email non c'è altro modo.
- I progressi si uniscono tra dispositivi senza perdite (parole, errori, lezioni, punteggi).
