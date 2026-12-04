// Tiny local preview of the generated README: node scripts/serve.mjs
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, resolve, sep, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const assets = join(root, 'assets');
const types = { '.html': 'text/html; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png' };
createServer(async (req, res) => {
  try {
    const p = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const file = resolve(root, '.' + p);
    if (p !== '/' && (!p.startsWith('/assets/') || !file.startsWith(assets + sep))) {
      res.writeHead(404); res.end('not found'); return;
    }
    const body = p === '/'
      ? `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Farm preview</title><style>body{max-width:896px;margin:24px auto;padding:0 12px;background:#fff7e7}img{max-width:100%;height:auto}</style><body>${(await readFile(join(root, 'README.md'), 'utf8')).replace(/^<!--[^]*?-->\s*/, '')}</body></html>`
      : await readFile(file);
    res.writeHead(200, { 'Content-Type': p === '/' ? types['.html'] : types[extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(body);
  } catch { res.writeHead(404); res.end('not found'); }
}).listen(process.env.PORT || 4782, '127.0.0.1', () => console.log('http://localhost:' + (process.env.PORT || 4782)));
