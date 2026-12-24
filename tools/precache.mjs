// يحدّث قائمة ملفات عامل الخدمة وبصماتها.
//   node tools/precache.mjs          يكتب القائمة
//   node tools/precache.mjs --check  يفشل إن كانت قديمة
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const TEXT = /\.(html|js|css|json)$/;
const walk = (dir) => readdirSync(join(root, dir), { withFileTypes: true })
  .flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));

const files = [
  'index.html', 'manifest.json', 'mahami-cards-180.png', 'mahami-cards-192.png', 'mahami-cards-512.png', 'mahami-cards-512-maskable.png',
  ...walk('css'), ...walk('fonts').filter((f) => f.endsWith('.woff2')), ...walk('js'),
].sort();

// GitHub Pages ينشر الملفات بنهايات أسطر LF كما هي في git
const bytes = (f) => (TEXT.test(f) ? Buffer.from(readFileSync(join(root, f), 'utf8').replace(/\r\n/g, '\n')) : readFileSync(join(root, f)));
const sri = (buf) => `sha256-${createHash('sha256').update(buf).digest('base64')}`;

const path = join(root, 'service-worker.js');
const source = readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
const block = /\/\* precache:start \*\/[\s\S]*?\/\* precache:end \*\//;
const assets = Object.fromEntries(files.map((f) => [f, sri(bytes(f))]));
const version = createHash('sha256').update(source.replace(block, '') + JSON.stringify(assets)).digest('hex').slice(0, 12);
const next = source.replace(block, () => `/* precache:start */\nconst VERSION = '${version}';\nconst ASSETS = ${JSON.stringify(assets, null, 2)};\n/* precache:end */`);

if (process.argv.includes('--check')) {
  if (next !== source) { console.error('service-worker.js قديم. شغّل: node tools/precache.mjs'); process.exit(1); }
  console.log(`ok ${version} (${files.length})`);
} else {
  writeFileSync(path, next);
  console.log(`${version} (${files.length} files)`);
}
