-- Eseguire UNA sola volta sul database esistente. Solo aggiunte: nessuna tabella viene ricreata.
ALTER TABLE users ADD COLUMN app TEXT NOT NULL DEFAULT 'neura';
ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user';
ALTER TABLE users ADD COLUMN disabled INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN adult_at INTEGER;
