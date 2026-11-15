// Fetches today's rates and writes the built-in snapshot used on first launch without network.
import { writeFileSync } from 'node:fs';
const URLS = [
  'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.min.json',
  'https://latest.currency-api.pages.dev/v1/currencies/usd.min.json',
];
const iso = new Set(Intl.supportedValuesOf('currency'));
// Not money people convert: precious metals, fund codes, test codes.
const SKIP = new Set(['XAU', 'XAG', 'XPT', 'XPD', 'XDR', 'XTS', 'XXX', 'XSU', 'XUA', 'CHE', 'CHW', 'COU', 'MXV', 'UYI', 'UYW', 'BOV', 'CLF', 'USN']);
let data;
for (const u of URLS) {
  try { const r = await fetch(u); if (r.ok) { data = await r.json(); break; } } catch {}
}
if (!data) { console.error('snapshot: no source reachable, keeping existing file'); process.exit(0); }
const rates = {};
for (const [k, v] of Object.entries(data.usd)) {
  const c = k.toUpperCase();
  if (!iso.has(c) || SKIP.has(c) || !(v > 0)) continue;
  rates[c] = Number(v.toPrecision(8));
}
writeFileSync(new URL('../src/lib/snapshot.json', import.meta.url), JSON.stringify({ date: data.date, rates }) + '\n');
console.log('snapshot', data.date, Object.keys(rates).length, 'currencies');
