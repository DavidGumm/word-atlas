// A tiny local web server for docs/. No installs needed.
// Run: node serve.mjs            then open http://localhost:8040
// To reach it from other devices on your network or Tailscale: HOST=0.0.0.0 node serve.mjs
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, normalize, extname } from 'node:path';
const root = new URL('docs/', import.meta.url).pathname, port = +(process.env.PORT || 8040), host = process.env.HOST || '127.0.0.1';
const TYPES = { '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.md': 'text/markdown; charset=utf-8' };
createServer(async (req, res) => {
  let path;
  try { path = normalize('/' + decodeURIComponent(req.url.split(/[?#]/)[0])); } catch { res.writeHead(400).end(); return; }
  if (path.endsWith('/')) path += 'index.html';
  const file = join(root, path);
  if (!file.startsWith(root) || req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(403).end(); return; }
  try { const body = await readFile(file); res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' }).end(body); }
  catch { res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found'); }
}).listen(port, host, () => console.log(`Serving docs/ at http://${host === '0.0.0.0' ? 'localhost' : host}:${port}`));
