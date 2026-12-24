/* Impostazioni Worker condivise tra le app (stessa origine = stesso localStorage).
   Nessun token nel codice: si inserisce a mano una volta e vale per tutte le app. */
(function (g) {
  'use strict';
  var KU = 'hub:worker_url', KT = 'hub:worker_token';
  function get(k) { try { return (localStorage.getItem(k) || '').trim(); } catch (e) { return ''; } }
  function put(k, v) { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); return true; } catch (e) { return false; } }
  function cleanUrl(v) {
    v = String(v || '').trim().replace(/\/+$/, '');
    try { var u = new URL(v); return u.protocol === 'https:' && !u.username && !u.password && !u.search && !u.hash ? v : ''; } catch (e) { return ''; }
  }
  var api = {
    sharedUrl: function () { return cleanUrl(get(KU)); },
    sharedToken: function () { return get(KT); },
    url: function (def) { return api.sharedUrl() || String(def || '').replace(/\/+$/, ''); },
    token: function (own) { return get(KT) || String(own || '').trim(); },
    /* kind: 'vortex' (Authorization Bearer) oppure 'stylista' (X-Stylista-Token) */
    test: function (url, token, kind) {
      var sig = typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(15000) : undefined;
      var req = kind === 'stylista'
        ? fetch(url, { method: 'POST', signal: sig, headers: { 'Content-Type': 'application/json', 'X-Stylista-Token': token }, body: JSON.stringify({ action: 'usage' }) })
        : fetch(url + '/v1/backup/list', { signal: sig, headers: { Authorization: 'Bearer ' + token } })
            .then(function (r) { return r.status === 404 ? fetch(url + '/v1/diag', { signal: sig, headers: { Authorization: 'Bearer ' + token } }) : r; });
      return req.then(function (r) {
        if (r.ok) return { ok: true, text: 'Funziona: indirizzo e token accettati.' };
        if (r.status === 401) return { ok: false, text: 'Il Worker risponde ma rifiuta il token (401).' };
        if (r.status === 403) return { ok: false, text: 'Il Worker non accetta questo sito (403, ALLOWED_ORIGIN).' };
        return { ok: false, text: 'Risposta inattesa del Worker: HTTP ' + r.status + '.' };
      }).catch(function () { return { ok: false, text: 'Worker non raggiungibile: controlla indirizzo e connessione.' }; });
    },
    panel: function (host, o) {
      if (!host) return;
      o = o || {};
      var own = function () { return o.ownToken ? o.ownToken() : ''; };
      var css = 'display:block;width:100%;box-sizing:border-box;min-height:44px;margin:4px 0 10px;padding:8px 10px;font:inherit;font-size:16px;color:inherit;background:transparent;border:1px solid rgba(128,128,128,.55);border-radius:10px';
      var btn = 'min-height:44px;margin:0 8px 8px 0;padding:8px 14px;font:inherit;color:inherit;background:transparent;border:1px solid rgba(128,128,128,.55);border-radius:10px;cursor:pointer';
      host.innerHTML = '<b style="display:block;margin-bottom:6px">Worker</b>' +
        '<label style="display:block">Indirizzo<input data-w="url" type="url" autocomplete="off" autocapitalize="off" spellcheck="false" style="' + css + '"></label>' +
        '<label style="display:block">Token<input data-w="tok" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" style="' + css + '"></label>' +
        '<button type="button" data-w="eye" style="' + btn + '">Mostra token</button><button type="button" data-w="copy" style="' + btn + '">Copia</button><br>' +
        '<button type="button" data-w="save" style="' + btn + '">Salva</button><button type="button" data-w="test" style="' + btn + '">Prova</button><button type="button" data-w="reset" style="' + btn + '">Predefinito</button>' +
        '<small data-w="src" style="display:block;opacity:.75"></small><p data-w="msg" role="status" style="margin:6px 0 0"></p>';
      var q = function (n) { return host.querySelector('[data-w="' + n + '"]'); };
      function fill() {
        q('url').value = api.url(o.defUrl);
        q('tok').value = api.token(own());
        q('src').textContent = api.sharedToken() || api.sharedUrl() ? 'Salvato su questo dispositivo e condiviso tra le app.' : q('tok').value ? 'Token già presente in questa app. Premi Salva per condividerlo con le altre.' : 'Nessun token salvato.';
      }
      function read() {
        var url = cleanUrl(q('url').value), tok = q('tok').value.trim().replace(/^Bearer\s+/i, '');
        if (!url) { q('msg').textContent = 'Indirizzo non valido: deve iniziare con https://'; return null; }
        if (/[^\x21-\x7e]/.test(tok)) { q('msg').textContent = 'Token non valido: contiene spazi o caratteri strani.'; return null; }
        return { url: url, tok: tok };
      }
      q('eye').onclick = function () { var i = q('tok'), show = i.type === 'password'; i.type = show ? 'text' : 'password'; q('eye').textContent = show ? 'Nascondi token' : 'Mostra token'; };
      q('copy').onclick = function () {
        var done = function (t) { q('msg').textContent = t; };
        if (!q('tok').value) return done('Non c’è nessun token da copiare.');
        (navigator.clipboard ? navigator.clipboard.writeText(q('tok').value) : Promise.reject()).then(function () { done('Token copiato.'); }, function () { done('Copia non riuscita: tocca Mostra e copia a mano.'); });
      };
      q('save').onclick = function () {
        var v = read(); if (!v) return;
        var ok = put(KU, v.url === String(o.defUrl || '').replace(/\/+$/, '') ? '' : v.url) && put(KT, v.tok);
        if (o.onSave) o.onSave(v);
        fill(); q('msg').textContent = ok ? (o.savedText || 'Salvato.') : 'Il browser non permette di salvare (navigazione privata?).';
      };
      q('test').onclick = function () {
        var v = read(); if (!v) return;
        if (!v.tok) { q('msg').textContent = 'Inserisci il token.'; return; }
        q('msg').textContent = 'Provo…';
        api.test(v.url, v.tok, o.kind).then(function (r) { q('msg').textContent = r.text; });
      };
      q('reset').onclick = function () {
        put(KU, ''); q('url').value = String(o.defUrl || ''); q('msg').textContent = 'Indirizzo predefinito ripristinato. Il token è rimasto.';
        if (o.onSave) o.onSave({ url: String(o.defUrl || ''), tok: api.token(own()) });
      };
      fill();
    }
  };
  g.HubWorker = api;
})(window);
