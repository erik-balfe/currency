// Build: snapshot rates → vite build → service worker with precache list → budget and path checks.
import { build } from 'vite';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join, relative } from 'node:path';
import { execFileSync } from 'node:child_process';

const root = new URL('..', import.meta.url).pathname;
if (process.env.SNAPSHOT !== '0') execFileSync('node', [join(root, 'scripts/snapshot.mjs')], { stdio: 'inherit' });

const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const h = createHash('sha256');
for (const f of [...walk(join(root, 'src')), ...walk(join(root, 'public')), join(root, 'index.html'), join(root, 'package.json')].sort()) h.update(f).update(readFileSync(f));
const BUILD = h.digest('hex').slice(0, 10);
process.env.APP_BUILD = BUILD;

await build({ root, logLevel: 'warn' });

const dist = join(root, 'dist');
const files = walk(dist).map((f) => relative(dist, f)).filter((f) => f !== 'sw.js').sort();
const precache = ['./', ...files.map((f) => './' + f)];
const sw = readFileSync(join(root, 'scripts/sw.template.js'), 'utf8')
  .replace('__BUILD__', BUILD)
  .replace('__FILES__', JSON.stringify(precache));
writeFileSync(join(dist, 'sw.js'), sw);

// Checks
const html = readFileSync(join(dist, 'index.html'), 'utf8');
if (/(src|href)="\/(?!\/)/.test(html)) throw new Error('index.html has absolute paths');
const gz = (f) => gzipSync(readFileSync(join(dist, f))).length;
let initial = 0, total = 0;
console.log('file'.padEnd(34), 'raw', 'gzip');
for (const f of files.concat('sw.js')) {
  const g = gz(f);
  if (/\.(js|css)$/.test(f)) { total += g; if (f !== 'sw.js' && html.includes(`./${f}"`)) initial += g; } // initial = loaded by index.html
  console.log(f.padEnd(34), String(statSync(join(dist, f)).size).padStart(7), String(g).padStart(6));
}
// Budget (gzip): initial JS+CSS ≤ 55 KB, all ≤ 106 KB.
const KB = 1024;
console.log(`build ${BUILD} · initial ${(initial / KB).toFixed(1)} KB gz · total ${(total / KB).toFixed(1)} KB gz`);
if (initial > 55 * KB || total > 106 * KB) throw new Error('bundle budget exceeded');
