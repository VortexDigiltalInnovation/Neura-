// Crea dist/index.html: un solo file con immagini, icone e manifest incorporati.
// Uso: npm run build   (nessuna dipendenza)
const fs = require('fs'), path = require('path');
const root = __dirname;
const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
const uri = (f) => 'data:' + MIME[path.extname(f)] + ';base64,' + fs.readFileSync(path.join(root, f)).toString('base64');
const must = (html, from, to) => { if (!html.includes(from)) throw new Error('Non trovo nel sorgente: ' + from.slice(0, 60)); return html.replace(from, to); };

let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
html = must(html, '<script src="./worker-config.js"></script>', '<script>' + fs.readFileSync(path.join(root, 'worker-config.js'), 'utf8') + '</script>');
html = must(html, '<script src="./lezioni.js"></script>', () => '<script>' + fs.readFileSync(path.join(root, 'lezioni.js'), 'utf8') + '</script>');

html = must(html, '<script src="./scrittura.js"></script>', () => '<script>' + fs.readFileSync(path.join(root, 'scrittura.js'), 'utf8') + '</script>');

// 1. immagini: ogni ./assets/xxx diventa un data URI
html = html.replace(/\.\/assets\/([\w-]+\.(?:png|jpg|webp))/g, (_, n) => uri('assets/' + n));

// 2. manifest generato al volo (serve un indirizzo assoluto per start_url) e icona per iOS
const m = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
delete m.version;
m.icons = m.icons.map((i) => ({ ...i, src: uri(i.src.replace(/^\.\//, '')) }));
html = must(html, '<link rel="manifest" href="manifest.json">', '');
html = must(html, '<link rel="icon" type="image/png" sizes="32x32" href="icons/favicon-32.png">', '<link rel="icon" type="image/png" sizes="32x32" href="' + uri('icons/favicon-32.png') + '">');
html = must(html, '<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">', '<link rel="apple-touch-icon" href="' + uri('icons/apple-touch-icon.png') + '">');
const boot = '<script>(function(){try{var m=' + JSON.stringify(m) + ';var u=location.href.split("#")[0].split("?")[0];m.start_url=u;m.id=u;m.scope=u.replace(/[^\\/]*$/,"");' +
  'var l=document.createElement("link");l.rel="manifest";l.href=URL.createObjectURL(new Blob([JSON.stringify(m)],{type:"application/manifest+json"}));document.head.appendChild(l)}catch(e){}})()</script>';
html = must(html, '</head>', boot + '</head>');
html = must(html, "manifest-src 'self'", "manifest-src 'self' blob:");
// 3. un file solo non può avere un service worker (serve uno script separato): niente registrazione, niente richiesta a sw.js
html = must(html, "if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});", '');

fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist', 'index.html'), html);
console.log('dist/index.html', (Buffer.byteLength(html) / 1024).toFixed(0) + ' KB');
