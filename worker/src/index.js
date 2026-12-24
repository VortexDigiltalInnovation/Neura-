// NEURA API — account con password e sincronizzazione dei progressi.
// Cloudflare Worker + D1. Non tocca il worker AI esistente: è un servizio a parte.
//
// Variabili / segreti (vedi worker/README.md):
//   DB              binding D1
//   SESSION_SECRET  segreto lungo e casuale per firmare le sessioni (obbligatorio)
//   AI_TOKEN        (opzionale) il token del worker AI: lo riceve SOLO il proprietario (role = 'owner')
//   INVITE_CODE     (opzionale) se impostato, serve per creare un account
//   ALLOWED_ORIGIN  (opzionale) origini ammesse, separate da virgola

const enc = new TextEncoder();
const PBKDF2_ITERS = 100000; // massimo ammesso da Workers
const SESSION_DAYS = 45;
const MAX_DATA = 900000; // byte per i progressi di un utente
const USER_RE = /^[a-z0-9][a-z0-9_.-]{2,23}$/;
const APPS = ['neura', 'vortex', 'stylista', 'hub'];
// Account separati per app. Il nome in tabella è "app:nome" (Neura resta senza prefisso: account esistenti validi).
// USER_RE esclude ":", quindi un nome scelto dall'utente non può invadere un'altra app.
const appOf = (a) => (a === undefined || a === null || a === '' ? 'neura' : APPS.includes(a) ? a : null);
const dbName = (app, u) => (app === 'neura' ? u : app + ':' + u);
const shown = (stored) => stored.slice(stored.indexOf(':') + 1);
const aiFor = (env, user) => (user.role === 'owner' ? env.AI_TOKEN || null : null);

const b64 = (buf) => { let s = ''; const a = new Uint8Array(buf); for (let i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const b64u = (buf) => b64(buf).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s) => unb64(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
const now = () => Date.now();

function same(a, b) { // confronto a tempo costante
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a[i] ^ b[i];
  return r === 0;
}

async function pbkdf2(password, salt, iters) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iters }, key, 256));
}
async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${PBKDF2_ITERS}$${b64(salt)}$${b64(await pbkdf2(password, salt, PBKDF2_ITERS))}`;
}
async function checkPassword(password, stored) {
  const [alg, it, salt, hash] = String(stored).split('$');
  if (alg !== 'pbkdf2') return false;
  return same(await pbkdf2(password, unb64(salt), +it), unb64(hash));
}
async function sha256(text) { return b64(await crypto.subtle.digest('SHA-256', enc.encode(text))); }

function newRecoveryCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // senza 0/O/1/I
  const r = crypto.getRandomValues(new Uint8Array(16));
  let s = '';
  for (let i = 0; i < 16; i++) { s += A[r[i] % A.length]; if (i % 4 === 3 && i < 15) s += '-'; }
  return s;
}

async function hmac(secret, data) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(data)));
}
async function signSession(env, user) {
  const payload = b64u(enc.encode(JSON.stringify({ u: user.id, v: user.tver, a: user.app, e: now() + SESSION_DAYS * 864e5 })));
  return payload + '.' + b64u(await hmac(env.SESSION_SECRET, payload));
}
async function readSession(env, req) {
  const m = /^Bearer\s+(.+)$/.exec(req.headers.get('Authorization') || '');
  if (!m || !env.SESSION_SECRET) return null;
  const [payload, sig] = m[1].split('.');
  if (!payload || !sig) return null;
  let given;
  try { given = unb64u(sig); } catch (_) { return null; }
  if (!same(await hmac(env.SESSION_SECRET, payload), given)) return null;
  let p;
  try { p = JSON.parse(new TextDecoder().decode(unb64u(payload))); } catch (_) { return null; }
  if (!p || p.e < now()) return null;
  const user = await env.DB.prepare('SELECT id, username, tver, app, role, disabled FROM users WHERE id = ?').bind(p.u).first();
  if (!user || user.disabled || user.tver !== p.v) return null;
  return user;
}

function cors(env, req) {
  const origin = req.headers.get('Origin') || '';
  const list = String(env.ALLOWED_ORIGIN || '').split(',').map((x) => x.trim()).filter(Boolean);
  const allow = !list.length ? '*' : list.includes(origin) ? origin : list[0];
  return { 'Access-Control-Allow-Origin': allow, 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS', 'Access-Control-Max-Age': '86400', Vary: 'Origin' };
}
const json = (env, req, body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...cors(env, req) } });
const fail = (env, req, status, code, message) => json(env, req, { error: { code, message } }, status);

// Limite ai tentativi: stessa chiave = stesso contatore, si azzera dopo la finestra.
async function limited(env, key, max, windowMs) {
  const t = now();
  const row = await env.DB.prepare('SELECT n, reset_at FROM attempts WHERE k = ?').bind(key).first();
  if (!row || row.reset_at < t) return false;
  return row.n >= max;
}
async function hit(env, key, windowMs) {
  const t = now();
  const row = await env.DB.prepare('SELECT n, reset_at FROM attempts WHERE k = ?').bind(key).first();
  if (!row || row.reset_at < t) await env.DB.prepare('INSERT OR REPLACE INTO attempts (k, n, reset_at) VALUES (?, 1, ?)').bind(key, t + windowMs).run();
  else await env.DB.prepare('UPDATE attempts SET n = n + 1 WHERE k = ?').bind(key).run();
}
const clear = (env, key) => env.DB.prepare('DELETE FROM attempts WHERE k = ?').bind(key).run();

async function body(req) { try { return await req.json(); } catch (_) { return null; } }
const normUser = (u) => String(u || '').trim().toLowerCase();
const goodPass = (p) => typeof p === 'string' && p.length >= 8 && p.length <= 128;

async function authPayload(env, user, extra = {}) {
  const prog = await env.DB.prepare('SELECT version, data, updated FROM progress WHERE user_id = ?').bind(user.id).first();
  return {
    token: await signSession(env, user),
    user: { username: shown(user.username), app: user.app, role: user.role },
    aiToken: aiFor(env, user),
    progress: prog ? { version: prog.version, data: JSON.parse(prog.data), updated: prog.updated } : null,
    ...extra,
  };
}

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(env, req) });
    const url = new URL(req.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';
    const ip = req.headers.get('CF-Connecting-IP') || 'local';
    try {
      if (!env.SESSION_SECRET || !env.DB) return fail(env, req, 500, 'config', 'Il server non è configurato');

      if (path === '/health') return json(env, req, { ok: true });
      if (path === '/auth/config') return json(env, req, { invite: !!env.INVITE_CODE });

      // ---------- registrazione ----------
      if (path === '/auth/register' && req.method === 'POST') {
        const b = await body(req); if (!b) return fail(env, req, 400, 'bad_json', 'Richiesta non valida');
        if (await limited(env, 'reg:' + ip, 10, 3600e3)) return fail(env, req, 429, 'rate', 'Troppe registrazioni da questa rete. Riprova più tardi.');
        const app = appOf(b.app);
        if (!app) return fail(env, req, 400, 'app', 'App non riconosciuta.');
        const username = normUser(b.username);
        if (!USER_RE.test(username)) return fail(env, req, 400, 'username', 'Nome utente: 3–24 caratteri, solo lettere, numeri, punto, trattino e underscore.');
        if (!goodPass(b.password)) return fail(env, req, 400, 'password', 'La password deve avere almeno 8 caratteri.');
        if (b.adult !== true) return fail(env, req, 400, 'adult', 'Devi dichiarare di essere maggiorenne.');
        if (!env.INVITE_CODE) return fail(env, req, 503, 'closed', 'Registrazioni chiuse.');
        if (String(b.invite || '').trim() !== env.INVITE_CODE) { await hit(env, 'reg:' + ip, 3600e3); return fail(env, req, 403, 'invite', 'Codice di invito non valido.'); }
        if (await env.DB.prepare('SELECT 1 AS x FROM users WHERE username = ?').bind(dbName(app, username)).first()) return fail(env, req, 409, 'taken', 'Questo nome utente è già in uso.');
        const recovery = newRecoveryCode();
        const pass = await hashPassword(b.password);
        const rec = await sha256('rec:' + recovery.replace(/-/g, ''));
        const r = await env.DB.prepare('INSERT INTO users (username, pass, recovery, tver, created, last_login, app, adult_at) VALUES (?, ?, ?, 1, ?, ?, ?, ?)').bind(dbName(app, username), pass, rec, now(), now(), app, now()).run();
        await hit(env, 'reg:' + ip, 3600e3);
        const user = { id: r.meta.last_row_id, username, tver: 1, app, role: 'user' };
        return json(env, req, await authPayload(env, user, { recovery }), 201);
      }

      // ---------- accesso ----------
      if (path === '/auth/login' && req.method === 'POST') {
        const b = await body(req); if (!b) return fail(env, req, 400, 'bad_json', 'Richiesta non valida');
        const app = appOf(b.app);
        if (!app) return fail(env, req, 400, 'app', 'App non riconosciuta.');
        const username = dbName(app, normUser(b.username)), kU = 'login:' + username, kI = 'loginip:' + ip;
        if (await limited(env, kU, 8, 900e3) || await limited(env, kI, 40, 900e3)) return fail(env, req, 429, 'rate', 'Troppi tentativi. Riprova tra 15 minuti.');
        const user = await env.DB.prepare('SELECT id, username, pass, tver, app, role, disabled FROM users WHERE username = ?').bind(username).first();
        // anche se l'utente non esiste facciamo il calcolo, per non rivelarlo dai tempi
        const ok = user ? await checkPassword(String(b.password || ''), user.pass) : (await pbkdf2('x', new Uint8Array(16), PBKDF2_ITERS), false);
        if (!ok) { await hit(env, kU, 900e3); await hit(env, kI, 900e3); return fail(env, req, 401, 'credentials', 'Nome utente o password non corretti.'); }
        if (user.disabled) return fail(env, req, 403, 'disabled', 'Account disattivato.');
        await clear(env, kU);
        await env.DB.prepare('UPDATE users SET last_login = ? WHERE id = ?').bind(now(), user.id).run();
        return json(env, req, await authPayload(env, user));
      }

      // ---------- recupero password con il codice ----------
      if (path === '/auth/reset' && req.method === 'POST') {
        const b = await body(req); if (!b) return fail(env, req, 400, 'bad_json', 'Richiesta non valida');
        const app = appOf(b.app);
        if (!app) return fail(env, req, 400, 'app', 'App non riconosciuta.');
        const username = dbName(app, normUser(b.username)), kU = 'reset:' + username;
        if (await limited(env, kU, 5, 3600e3)) return fail(env, req, 429, 'rate', 'Troppi tentativi. Riprova più tardi.');
        if (!goodPass(b.password)) return fail(env, req, 400, 'password', 'La nuova password deve avere almeno 8 caratteri.');
        const user = await env.DB.prepare('SELECT id, username, recovery, tver, app, role, disabled FROM users WHERE username = ?').bind(username).first();
        const code = String(b.recovery || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        const ok = user && same(enc.encode(await sha256('rec:' + code)), enc.encode(user.recovery));
        if (!ok) { await hit(env, kU, 3600e3); return fail(env, req, 401, 'recovery', 'Nome utente o codice di recupero non corretti.'); }
        if (user.disabled) return fail(env, req, 403, 'disabled', 'Account disattivato.');
        const recovery = newRecoveryCode();
        const tver = user.tver + 1;
        await env.DB.prepare('UPDATE users SET pass = ?, recovery = ?, tver = ? WHERE id = ?').bind(await hashPassword(b.password), await sha256('rec:' + recovery.replace(/-/g, '')), tver, user.id).run();
        await clear(env, kU);
        return json(env, req, await authPayload(env, { ...user, tver }, { recovery }));
      }

      // ---------- da qui serve la sessione ----------
      const user = await readSession(env, req);
      if (!user) return fail(env, req, 401, 'session', 'Sessione scaduta: accedi di nuovo.');

      if (path === '/me' && req.method === 'GET') return json(env, req, { user: { username: shown(user.username), app: user.app, role: user.role }, aiToken: aiFor(env, user), token: await signSession(env, user) });

      // usata dal worker AI per sapere chi chiama: niente dati, niente nuovo token
      if (path === '/session' && req.method === 'GET') return json(env, req, { id: user.id, app: user.app, role: user.role });

      if (path === '/account/export' && req.method === 'GET') {
        const u = await env.DB.prepare('SELECT created, last_login, adult_at FROM users WHERE id = ?').bind(user.id).first();
        const p = await env.DB.prepare('SELECT version, data, updated FROM progress WHERE user_id = ?').bind(user.id).first();
        return json(env, req, { account: { username: shown(user.username), app: user.app, ...u }, progress: p ? { version: p.version, updated: p.updated, data: JSON.parse(p.data) } : null });
      }

      if (path.startsWith('/admin/')) {
        if (user.role !== 'owner') return fail(env, req, 403, 'forbidden', 'Solo il proprietario.');
        if (path === '/admin/users' && req.method === 'GET') {
          const { results } = await env.DB.prepare('SELECT id, username, app, role, disabled, created, last_login FROM users ORDER BY id').all();
          return json(env, req, { users: results.map((x) => ({ ...x, username: shown(x.username) })) });
        }
        if (path === '/admin/disable' && req.method === 'POST') {
          const b = await body(req);
          if (!b || !Number.isInteger(b.id) || typeof b.disabled !== 'boolean') return fail(env, req, 400, 'bad_body', 'Richiesta non valida');
          // tver + 1: le sessioni già aperte smettono di valere. Il proprietario non si può disattivare.
          const x = await env.DB.prepare("UPDATE users SET disabled = ?, tver = tver + 1 WHERE id = ? AND role <> 'owner'").bind(b.disabled ? 1 : 0, b.id).run();
          return x.meta.changes ? json(env, req, { ok: true }) : fail(env, req, 404, 'not_found', 'Utente non trovato.');
        }
      }

      if (path === '/sync' && req.method === 'GET') {
        const p = await env.DB.prepare('SELECT version, data, updated FROM progress WHERE user_id = ?').bind(user.id).first();
        return json(env, req, p ? { version: p.version, data: JSON.parse(p.data), updated: p.updated } : { version: 0, data: null, updated: 0 });
      }

      if (path === '/sync' && req.method === 'PUT') {
        const raw = await req.text();
        if (raw.length > MAX_DATA + 2000) return fail(env, req, 413, 'too_big', 'Troppi dati da salvare.');
        let b; try { b = JSON.parse(raw); } catch (_) { return fail(env, req, 400, 'bad_json', 'Richiesta non valida'); }
        if (!b || typeof b.data !== 'object' || b.data === null || Array.isArray(b.data) || !Number.isInteger(b.base)) return fail(env, req, 400, 'bad_body', 'Richiesta non valida');
        const data = JSON.stringify(b.data);
        if (data.length > MAX_DATA) return fail(env, req, 413, 'too_big', 'Troppi dati da salvare.');
        const cur = await env.DB.prepare('SELECT version, data, updated FROM progress WHERE user_id = ?').bind(user.id).first();
        const curV = cur ? cur.version : 0;
        if (b.base !== curV) return json(env, req, { conflict: true, version: curV, data: cur ? JSON.parse(cur.data) : null, updated: cur ? cur.updated : 0 }, 409);
        const t = now();
        if (!cur) await env.DB.prepare('INSERT INTO progress (user_id, version, data, updated) VALUES (?, 1, ?, ?)').bind(user.id, data, t).run();
        else {
          // aggiornamento condizionato: se nel frattempo un altro dispositivo ha scritto, non cambia nulla
          const r = await env.DB.prepare('UPDATE progress SET version = version + 1, data = ?, updated = ? WHERE user_id = ? AND version = ?').bind(data, t, user.id, curV).run();
          if (!r.meta || !r.meta.changes) {
            const c2 = await env.DB.prepare('SELECT version, data, updated FROM progress WHERE user_id = ?').bind(user.id).first();
            return json(env, req, { conflict: true, version: c2.version, data: JSON.parse(c2.data), updated: c2.updated }, 409);
          }
        }
        return json(env, req, { version: curV + 1, updated: t });
      }

      if (path === '/auth/password' && req.method === 'POST') {
        const b = await body(req); if (!b) return fail(env, req, 400, 'bad_json', 'Richiesta non valida');
        if (await limited(env, 'pw:' + user.id, 6, 900e3)) return fail(env, req, 429, 'rate', 'Troppi tentativi. Riprova più tardi.');
        const row = await env.DB.prepare('SELECT pass FROM users WHERE id = ?').bind(user.id).first();
        if (!(await checkPassword(String(b.old || ''), row.pass))) { await hit(env, 'pw:' + user.id, 900e3); return fail(env, req, 401, 'credentials', 'La password attuale non è corretta.'); }
        if (!goodPass(b.password)) return fail(env, req, 400, 'password', 'La nuova password deve avere almeno 8 caratteri.');
        const tver = user.tver + 1;
        await env.DB.prepare('UPDATE users SET pass = ?, tver = ? WHERE id = ?').bind(await hashPassword(b.password), tver, user.id).run();
        return json(env, req, { ok: true, token: await signSession(env, { ...user, tver }) });
      }

      if (path === '/account' && req.method === 'DELETE') {
        const b = await body(req); if (!b) return fail(env, req, 400, 'bad_json', 'Richiesta non valida');
        if (await limited(env, 'pw:' + user.id, 6, 900e3)) return fail(env, req, 429, 'rate', 'Troppi tentativi. Riprova più tardi.');
        const row = await env.DB.prepare('SELECT pass FROM users WHERE id = ?').bind(user.id).first();
        if (!(await checkPassword(String(b.password || ''), row.pass))) { await hit(env, 'pw:' + user.id, 900e3); return fail(env, req, 401, 'credentials', 'La password non è corretta.'); }
        await env.DB.prepare('DELETE FROM progress WHERE user_id = ?').bind(user.id).run();
        await env.DB.prepare('DELETE FROM users WHERE id = ?').bind(user.id).run();
        return json(env, req, { ok: true });
      }

      return fail(env, req, 404, 'not_found', 'Non trovato');
    } catch (e) {
      return fail(env, req, 500, 'server', 'Errore del server');
    }
  },
};
