// Servidor local simples: node servir.js  ->  http://localhost:4173
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, 'sem-alibi'), port = process.env.PORT || 4173;
const T = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
http.createServer((q, r) => {
  let f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith(path.sep)) f += 'index.html';
  if (!f.startsWith(root + path.sep)) { r.writeHead(403); return r.end(); }
  fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'Content-Type': (T[path.extname(f)] || 'text/plain') + '; charset=utf-8', 'Cache-Control': 'no-store' }); r.end(e ? 'Não encontrado' : d); });
}).listen(port, '127.0.0.1', () => console.log('http://localhost:' + port));
