import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import worker from '../src/index.js';
import { makeEnv } from './harness.mjs';

const call = async (env, method, path, body, token, headers = {}) => {
  if (path === '/auth/register') body = { adult: true, invite: 'codice', ...body };
  const res = await worker.fetch(new Request('https://x.test' + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) }), env);
  return { status: res.status, json: await res.json().catch(() => null), headers: res.headers };
};

test('registrazione, accesso e codice di recupero', async () => {
  const env = makeEnv();
  const r = await call(env, 'POST', '/auth/register', { username: 'Marco_1', password: 'password-lunga' });
  assert.equal(r.status, 201);
  assert.equal(r.json.user.username, 'marco_1');
  assert.match(r.json.recovery, /^[A-Z2-9]{4}(-[A-Z2-9]{4}){3}$/);
  assert.equal(r.json.aiToken, null); // un utente qualsiasi non riceve il token IA
  assert.equal(r.json.progress, null);
  const l = await call(env, 'POST', '/auth/login', { username: 'MARCO_1', password: 'password-lunga' });
  assert.equal(l.status, 200);
  const dup = await call(env, 'POST', '/auth/register', { username: 'marco_1', password: 'altra-password' });
  assert.equal(dup.status, 409);
});

test('validazione di nome utente e password', async () => {
  const env = makeEnv();
  assert.equal((await call(env, 'POST', '/auth/register', { username: 'a', password: 'password-lunga' })).status, 400);
  assert.equal((await call(env, 'POST', '/auth/register', { username: 'ok_user', password: 'corta' })).status, 400);
  assert.equal((await call(env, 'POST', '/auth/register', { username: 'bad user!', password: 'password-lunga' })).status, 400);
});

test('password errata e blocco dopo troppi tentativi', async () => {
  const env = makeEnv();
  await call(env, 'POST', '/auth/register', { username: 'anna', password: 'password-lunga' });
  for (let i = 0; i < 8; i++) assert.equal((await call(env, 'POST', '/auth/login', { username: 'anna', password: 'sbagliata!!' })).status, 401);
  assert.equal((await call(env, 'POST', '/auth/login', { username: 'anna', password: 'sbagliata!!' })).status, 429);
  // anche la password giusta è bloccata durante la finestra
  assert.equal((await call(env, 'POST', '/auth/login', { username: 'anna', password: 'password-lunga' })).status, 429);
});

test('utente inesistente: stesso errore, nessuna rivelazione', async () => {
  const env = makeEnv();
  const r = await call(env, 'POST', '/auth/login', { username: 'nessuno', password: 'password-lunga' });
  assert.equal(r.status, 401);
  assert.equal(r.json.error.code, 'credentials');
});

test('invito richiesto quando impostato', async () => {
  const env = makeEnv({ INVITE_CODE: 'bussola' });
  assert.equal((await call(env, 'GET', '/auth/config')).json.invite, true);
  assert.equal((await call(env, 'POST', '/auth/register', { username: 'luca', password: 'password-lunga' })).status, 403);
  assert.equal((await call(env, 'POST', '/auth/register', { username: 'luca', password: 'password-lunga', invite: 'bussola' })).status, 201);
});

test('sincronizzazione: salvataggio, versioni e conflitto', async () => {
  const env = makeEnv();
  const { json: a } = await call(env, 'POST', '/auth/register', { username: 'sara', password: 'password-lunga' });
  const t = a.token;
  assert.deepEqual((await call(env, 'GET', '/sync', undefined, t)).json, { version: 0, data: null, updated: 0 });
  const p1 = await call(env, 'PUT', '/sync', { base: 0, data: { level: 'A2', done: { 1: 1 } } }, t);
  assert.equal(p1.status, 200); assert.equal(p1.json.version, 1);
  const p2 = await call(env, 'PUT', '/sync', { base: 1, data: { level: 'B1' } }, t);
  assert.equal(p2.json.version, 2);
  // un altro dispositivo con base vecchia
  const stale = await call(env, 'PUT', '/sync', { base: 1, data: { level: 'A0' } }, t);
  assert.equal(stale.status, 409);
  assert.equal(stale.json.version, 2);
  assert.equal(stale.json.data.level, 'B1');
  // al nuovo accesso arrivano i progressi
  const l = await call(env, 'POST', '/auth/login', { username: 'sara', password: 'password-lunga' });
  assert.equal(l.json.progress.version, 2);
  assert.equal(l.json.progress.data.level, 'B1');
});

test('i progressi di un utente non sono leggibili da un altro', async () => {
  const env = makeEnv();
  const a = (await call(env, 'POST', '/auth/register', { username: 'uno', password: 'password-lunga' })).json;
  const b = (await call(env, 'POST', '/auth/register', { username: 'due', password: 'password-lunga' })).json;
  await call(env, 'PUT', '/sync', { base: 0, data: { segreto: 1 } }, a.token);
  const r = await call(env, 'GET', '/sync', undefined, b.token);
  assert.equal(r.json.data, null);
});

test('sessione: richiesta senza token, token manomesso, token scaduto per cambio password', async () => {
  const env = makeEnv();
  const a = (await call(env, 'POST', '/auth/register', { username: 'zeno', password: 'password-lunga' })).json;
  assert.equal((await call(env, 'GET', '/sync')).status, 401);
  assert.equal((await call(env, 'GET', '/sync', undefined, a.token.slice(0, -2) + 'xx')).status, 401);
  const c = await call(env, 'POST', '/auth/password', { old: 'password-lunga', password: 'nuova-password-1' }, a.token);
  assert.equal(c.status, 200);
  assert.equal((await call(env, 'GET', '/sync', undefined, a.token)).status, 401, 'il vecchio token non vale più');
  assert.equal((await call(env, 'GET', '/sync', undefined, c.json.token)).status, 200);
  assert.equal((await call(env, 'POST', '/auth/login', { username: 'zeno', password: 'nuova-password-1' })).status, 200);
});

test('recupero della password con il codice, che si rinnova', async () => {
  const env = makeEnv();
  const a = (await call(env, 'POST', '/auth/register', { username: 'gigi', password: 'password-lunga' })).json;
  await call(env, 'PUT', '/sync', { base: 0, data: { x: 1 } }, a.token);
  assert.equal((await call(env, 'POST', '/auth/reset', { username: 'gigi', recovery: 'AAAA-BBBB-CCCC-DDDD', password: 'nuova-password-1' })).status, 401);
  const r = await call(env, 'POST', '/auth/reset', { username: 'gigi', recovery: a.recovery.toLowerCase(), password: 'nuova-password-1' });
  assert.equal(r.status, 200);
  assert.notEqual(r.json.recovery, a.recovery);
  assert.equal(r.json.progress.data.x, 1, 'i progressi restano');
  assert.equal((await call(env, 'POST', '/auth/reset', { username: 'gigi', recovery: a.recovery, password: 'ancora-un-altra' })).status, 401, 'il vecchio codice non vale più');
});

test('eliminazione account', async () => {
  const env = makeEnv();
  const a = (await call(env, 'POST', '/auth/register', { username: 'exu', password: 'password-lunga' })).json;
  assert.equal((await call(env, 'DELETE', '/account', { password: 'no-no-no-no' }, a.token)).status, 401);
  assert.equal((await call(env, 'DELETE', '/account', { password: 'password-lunga' }, a.token)).status, 200);
  assert.equal((await call(env, 'POST', '/auth/login', { username: 'exu', password: 'password-lunga' })).status, 401);
});

test('CORS: solo le origini ammesse', async () => {
  const env = makeEnv({ ALLOWED_ORIGIN: 'https://app.example' });
  const r = await call(env, 'GET', '/auth/config', undefined, null, { Origin: 'https://evil.example' });
  assert.equal(r.headers.get('Access-Control-Allow-Origin'), 'https://app.example');
  const ok = await call(env, 'GET', '/auth/config', undefined, null, { Origin: 'https://app.example' });
  assert.equal(ok.headers.get('Access-Control-Allow-Origin'), 'https://app.example');
});

test('senza SESSION_SECRET il server rifiuta tutto', async () => {
  const env = makeEnv({ SESSION_SECRET: '' });
  assert.equal((await call(env, 'POST', '/auth/register', { username: 'abc', password: 'password-lunga' })).status, 500);
});

const reg = (env, username, extra = {}) => call(env, 'POST', '/auth/register', { username, password: 'password-lunga', ...extra });

test('account separati per app', async () => {
  const env = makeEnv();
  assert.equal((await reg(env, 'mario')).status, 201);
  const s = await reg(env, 'mario', { app: 'stylista' });
  assert.equal(s.status, 201);
  assert.equal(s.json.user.username, 'mario');
  assert.equal((await reg(env, 'luca', { app: 'altra' })).status, 400);
  const l = await call(env, 'POST', '/auth/login', { app: 'vortex', username: 'mario', password: 'password-lunga' });
  assert.equal(l.status, 401);
  const me = await call(env, 'GET', '/session', undefined, s.json.token);
  assert.equal(me.json.app, 'stylista');
});

test('maggiore età e codice obbligatori, registrazione chiusa senza codice sul server', async () => {
  assert.equal((await reg(makeEnv(), 'mario', { adult: false })).status, 400);
  assert.equal((await reg(makeEnv(), 'mario', { invite: 'sbagliato' })).status, 403);
  assert.equal((await reg(makeEnv({ INVITE_CODE: '' }), 'mario')).status, 503);
});

test('token IA solo al proprietario; disattivazione blocca sessione, accesso e recupero', async () => {
  const env = makeEnv();
  const boss = await reg(env, 'capo');
  const guest = await reg(env, 'ospite');
  env.DB.raw.exec("UPDATE users SET role = 'owner' WHERE username = 'capo'");
  const owner = await call(env, 'GET', '/me', undefined, boss.json.token);
  assert.equal(owner.json.aiToken, 'ai-token-123');
  assert.equal((await call(env, 'GET', '/admin/users', undefined, guest.json.token)).status, 403);
  const list = await call(env, 'GET', '/admin/users', undefined, boss.json.token);
  const id = list.json.users.find((u) => u.username === 'ospite').id;
  assert.equal((await call(env, 'POST', '/admin/disable', { id, disabled: true }, boss.json.token)).status, 200);
  assert.equal((await call(env, 'GET', '/session', undefined, guest.json.token)).status, 401);
  assert.equal((await call(env, 'POST', '/auth/login', { username: 'ospite', password: 'password-lunga' })).status, 403);
  assert.equal((await call(env, 'POST', '/auth/reset', { username: 'ospite', password: 'nuova-password', recovery: guest.json.recovery })).status, 403);
  const bossId = list.json.users.find((u) => u.username === 'capo').id;
  assert.equal((await call(env, 'POST', '/admin/disable', { id: bossId, disabled: true }, boss.json.token)).status, 404);
});

test('esportazione dei propri dati, senza password', async () => {
  const env = makeEnv();
  const r = await reg(env, 'mario');
  await call(env, 'PUT', '/sync', { base: 0, data: { xp: 5 } }, r.json.token);
  const x = await call(env, 'GET', '/account/export', undefined, r.json.token);
  assert.equal(x.json.progress.data.xp, 5);
  assert.ok(!JSON.stringify(x.json).includes('pbkdf2'));
});

test('database esistente: la migrazione porta alle stesse colonne dello schema nuovo', () => {
  const sql = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
  const cols = (db) => db.prepare('PRAGMA table_info(users)').all().map((c) => c.name).sort();
  const nuovo = new DatabaseSync(':memory:');
  nuovo.exec(sql('schema.sql'));
  const vecchio = new DatabaseSync(':memory:');
  vecchio.exec('CREATE TABLE users (id INTEGER PRIMARY KEY, username TEXT, pass TEXT, recovery TEXT, tver INTEGER, created INTEGER, last_login INTEGER)');
  vecchio.exec(sql('migrazione-002.sql'));
  assert.deepEqual(cols(vecchio), cols(nuovo));
});
