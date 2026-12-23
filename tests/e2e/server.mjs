// خادم ملفات ثابتة للاختبار فقط، يحاكي GitHub Pages (ومنها صفحة 404).
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };

/** root يتبدّل لمحاكاة نشر إصدار آخر، و override(path) يعيد { status, body, type } لمحاكاة ملف مفقود. */
export async function serve({ port = 0, root = ROOT } = {}) {
  const state = { root, override: null, log: [] };
  const server = createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = path.endsWith('/') ? `${path}index.html` : path;
    state.log.push({ method: req.method, path });
    const custom = await state.override?.(file);
    if (custom) {
      res.writeHead(custom.status ?? 200, { 'content-type': custom.type ?? TYPES[extname(file)] ?? 'text/plain' });
      res.end(custom.body ?? '');
      return;
    }
    try {
      const body = await readFile(normalize(join(state.root, file)));
      res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'max-age=600' });
      res.end(body);
    } catch {
      res.writeHead(404, { 'content-type': 'text/html; charset=utf-8' });
      res.end('<!DOCTYPE html><title>404</title><h1>404: File not found</h1>');
    }
  });
  await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve));
  state.url = `http://127.0.0.1:${server.address().port}/`;
  state.close = () => new Promise((resolve) => { server.closeAllConnections(); server.close(resolve); });
  return state;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const s = await serve({ port: Number(process.argv[2] ?? 8099) });
  console.log(s.url);
}
