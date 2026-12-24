// node serve.mjs  ->  serves ./hero to this computer and to phones on the same Wi-Fi
import http from 'node:http'; import { readFile } from 'node:fs/promises'; import path from 'node:path'; import os from 'node:os'; import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), 'hero'), port = +process.env.PORT || 4173;
const T = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.json': 'application/json' };
http.createServer(async (q, s) => {
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(root, p); if (!f.startsWith(root + path.sep)) { s.writeHead(403).end(); return; }
  try { const b = await readFile(f); s.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }).end(b); }
  catch { s.writeHead(404).end('Not found'); }
}).listen(port, '0.0.0.0', () => { for (const [n, l] of Object.entries(os.networkInterfaces())) for (const a of l) if (a.family === 'IPv4') console.log(`${n}: http://${a.address}:${port}`); });
