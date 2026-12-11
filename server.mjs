import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT ?? 4173);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be an integer from 1 to 65535.');
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const publicFiles = new Set(['index.html', 'styles.css', 'app.js', 'sudoku.js', 'worker.js', 'art.js', 'audio.js', 'quips.js', 'songlabs.png', 'manifest.webmanifest', 'icon.svg', `icons${sep}icon-192.png`, `icons${sep}icon-512.png`, 'sw.js']);

const server = http.createServer(async (request, response) => {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' }); response.end('Method not allowed'); return;
  }
  let pathname;
  try { pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname); }
  catch { response.writeHead(400); response.end('Invalid URL'); return; }
  const relative = pathname === '/' ? 'index.html' : pathname.slice(1).replaceAll('/', sep);
  const file = resolve(root, relative);
  if (!publicFiles.has(relative) || !file.startsWith(root + sep)) {
    response.writeHead(404); response.end('Not found'); return;
  }
  try {
    const body = await readFile(file);
    response.writeHead(200, {
      'Content-Type': mime[extname(file)] ?? 'application/octet-stream',
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    });
    response.end(request.method === 'HEAD' ? undefined : body);
  } catch (error) {
    if (error.code === 'ENOENT') { response.writeHead(404); response.end('Not found'); }
    else { console.error('Could not serve asset:', error); response.writeHead(500); response.end('Asset could not be read'); }
  }
});
server.on('error', error => { console.error(`BBBSudoku server failed: ${error.message}`); process.exitCode = 1; });
server.listen(port, '127.0.0.1', () => console.log(`BBBSudoku is ready at http://localhost:${port}\nPress Ctrl+C to stop. No internet or npm install needed.`));
