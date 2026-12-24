// D1 finto basato su node:sqlite, per provare il worker in locale (Node 22+).
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const here = path.dirname(fileURLToPath(import.meta.url));

export function makeDB() {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  db.exec(readFileSync(path.join(here, '..', 'schema.sql'), 'utf8'));
  db.exec(readFileSync(path.join(here, '..', 'migrazione-002.sql'), 'utf8'));
  return {
    raw: db,
    prepare(sql) {
      const st = db.prepare(sql);
      let args = [];
      const o = {
        bind(...a) { args = a; return o; },
        async first() { return st.get(...args) ?? null; },
        async all() { return { results: st.all(...args) }; },
        async run() { const r = st.run(...args); return { meta: { last_row_id: Number(r.lastInsertRowid), changes: r.changes } }; },
      };
      return o;
    },
  };
}
export function makeEnv(extra = {}) {
  return { DB: makeDB(), SESSION_SECRET: 'test-secret-test-secret-test-secret', AI_TOKEN: 'ai-token-123', INVITE_CODE: 'codice', ...extra };
}
