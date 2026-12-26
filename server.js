// Server statico minimo per Render. Nessuna dipendenza e nessun segreto.
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
const PUBLIC = /^\/(index\.html|worker-config\.js|lezioni\.js|scrittura\.js|sw\.js|manifest\.json|icons\/[\w.-]+\.png|assets\/[\w.-]+\.(png|jpg|webp))$/;
const TEXT = new Set(['.html', '.js', '.json']);
// Se cambi l'indirizzo del worker in index.html, aggiornalo anche qui e nel <meta> CSP.
const CSP = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob: data:; connect-src https://*.workers.dev 'self' https://bitter-lab-755f.vortexdigitalinnovation.workers.dev https://neura-api.vortexdigitalinnovation.workers.dev; manifest-src 'self'; worker-src 'self'; base-uri 'self'; form-action 'self'; object-src 'none'; frame-ancestors 'none'";
const SECURITY = {
  'Content-Security-Policy': CSP,
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'microphone=(self), camera=(), geolocation=()',
};
const cache = new Map(); // url -> { mtime, data, etag, gz, br }

function load(url, cb) {
  const file = path.join(__dirname, url);
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return cb(err || new Error('nf'));
    const hit = cache.get(url);
    if (hit && hit.mtime === st.mtimeMs) return cb(null, hit);
    fs.readFile(file, (err2, data) => {
      if (err2) return cb(err2);
      const ext = path.extname(url), e = { mtime: st.mtimeMs, data, etag: '"' + st.size.toString(36) + '-' + Math.round(st.mtimeMs).toString(36) + '"' };
      if (TEXT.has(ext)) { e.gz = zlib.gzipSync(data, { level: 9 }); e.br = zlib.brotliCompressSync(data); }
      cache.set(url, e);
      cb(null, e);
    });
  });
}

http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { Allow: 'GET, HEAD' }); return res.end(); }
  if (url === '/api/health') { res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); return res.end('{"ok":true}'); }
  const target = url === '/' ? '/index.html' : url;
  if (!PUBLIC.test(target)) { res.writeHead(404); return res.end('Not found'); }
  load(target, (err, e) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    const ext = path.extname(target), asset = /^\/(assets|icons)\//.test(target);
    const headers = {
      ...SECURITY,
      'Content-Type': TYPES[ext] || 'application/octet-stream',
      // sw.js, pagina e manifest sempre ricontrollati (ETag); immagini e icone in cache una settimana
      'Cache-Control': asset ? 'public, max-age=604800' : 'no-cache',
      ETag: e.etag, Vary: 'Accept-Encoding',
    };
    if (req.headers['if-none-match'] === e.etag) { res.writeHead(304, headers); return res.end(); }
    let body = e.data;
    const ae = String(req.headers['accept-encoding'] || '');
    if (e.br && /\bbr\b/.test(ae)) { body = e.br; headers['Content-Encoding'] = 'br'; }
    else if (e.gz && /\bgzip\b/.test(ae)) { body = e.gz; headers['Content-Encoding'] = 'gzip'; }
    headers['Content-Length'] = body.length;
    res.writeHead(200, headers);
    res.end(req.method === 'HEAD' ? undefined : body);
  });
}).listen(process.env.PORT || 3000, '0.0.0.0');
