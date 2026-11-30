# NEURA v2.3

## Avvio con server (consigliato)
```bash
npm install
cp .env.example .env   # inserisci OPENROUTER_API_KEY
npm start
```
Apri http://localhost:3001

## Uso da telefono / app installata
Se l'app è ospitata come sito statico (senza Node), apri **Preferenze**, inserisci la chiave OpenRouter e salva: NEURA chiamerà OpenRouter direttamente. Con un server attivo viene usato prima il server.

Ordine di funzionamento: server → modalità diretta → offline.
