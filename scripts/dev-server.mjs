import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const port = Number(process.env.PORT || 4173);

const mime = new Map([
  ['.css', 'text/css; charset=utf-8'],
  ['.html', 'text/html; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.webp', 'image/webp'],
  ['.svg', 'image/svg+xml'],
]);

const server = http.createServer((request, response) => {
  if (request.method === 'POST' && request.url === '/__api/save-slide') {
    let body = '';
    request.on('data', (chunk) => {
      body += chunk;
    });
    request.on('end', () => {
      try {
        const payload = JSON.parse(body || '{}');
        const relative = String(payload.file || '');
        const html = String(payload.html || '');
        const targetPath = path.normalize(path.join(root, relative));

        if (!relative || !relative.startsWith('slides/') || !targetPath.startsWith(path.join(root, 'slides'))) {
          response.writeHead(400, { 'content-type': 'application/json; charset=utf-8' });
          response.end(JSON.stringify({ ok: false, error: 'Invalid slide path' }));
          return;
        }

        fs.writeFileSync(targetPath, html.trim() + '\n');
        response.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
        response.end(JSON.stringify({ ok: true }));
      } catch (error) {
        response.writeHead(500, { 'content-type': 'application/json; charset=utf-8' });
        response.end(JSON.stringify({ ok: false, error: error instanceof Error ? error.message : 'Unknown error' }));
      }
    });
    return;
  }

  if (request.method === 'POST' && request.url === '/__api/write-state') {
    let body = '';
    request.on('data', (chunk) => {
      body += chunk;
    });
    request.on('end', () => {
      try {
        const payload = JSON.parse(body || '{}');
        const name = String(payload.name || '');
        const contents = String(payload.contents || '');
        const isAllowed = /^[A-Za-z0-9._-]+\.state\.json$/.test(name);
        const targetPath = path.normalize(path.join(root, name));

        if (!isAllowed || !targetPath.startsWith(root)) {
          response.writeHead(400, { 'content-type': 'application/json; charset=utf-8' });
          response.end(JSON.stringify({ ok: false, error: 'Invalid state file path' }));
          return;
        }

        fs.writeFileSync(targetPath, contents);
        response.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
        response.end(JSON.stringify({ ok: true }));
      } catch (error) {
        response.writeHead(500, { 'content-type': 'application/json; charset=utf-8' });
        response.end(JSON.stringify({ ok: false, error: error instanceof Error ? error.message : 'Unknown error' }));
      }
    });
    return;
  }

  const url = new URL(request.url || '/', `http://${request.headers.host}`);
  const pathname = decodeURIComponent(url.pathname);
  const relative = pathname === '/' ? 'index.html' : pathname.slice(1);
  const requested = path.normalize(path.join(root, relative));

  if (!requested.startsWith(root)) {
    response.writeHead(403);
    response.end('Forbidden');
    return;
  }

  fs.readFile(requested, (error, body) => {
    if (error) {
      response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      response.end('Not found');
      return;
    }

    response.writeHead(200, {
      'content-type': mime.get(path.extname(requested)) || 'application/octet-stream',
      'cache-control': 'no-store',
    });
    response.end(body);
  });
});

server.listen(port, '127.0.0.1', () => {
  console.log(`Portfolio deck running at http://127.0.0.1:${port}`);
});
