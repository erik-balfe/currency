import { SNAPSHOT } from './currencies';

export type ProviderId = 'auto' | 'jsdelivr' | 'pages' | 'erapi' | 'custom';
export type RateSet = { date: string; rates: Record<string, number>; source: string; fetchedAt: number };

export const PROVIDERS: Record<Exclude<ProviderId, 'auto' | 'custom'>, { label: string; url: string }> = {
  jsdelivr: { label: 'jsDelivr · fawazahmed0', url: 'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.min.json' },
  pages: { label: 'currency-api.pages.dev', url: 'https://latest.currency-api.pages.dev/v1/currencies/usd.min.json' },
  erapi: { label: 'open.er-api.com', url: 'https://open.er-api.com/v6/latest/USD' },
};

export const BUILT_IN: RateSet = { date: SNAPSHOT.date, rates: SNAPSHOT.rates, source: 'built-in', fetchedAt: 0 };

let iso: Set<string> | null = null;
function isoSet(): Set<string> {
  if (iso) return iso;
  iso = new Set(Object.keys(SNAPSHOT.rates));
  try { for (const c of (Intl as any).supportedValuesOf('currency') as string[]) iso.add(c); } catch {}
  return iso;
}

/** Accepts fawazahmed0 ({date, usd:{...}}) and exchangerate-api style ({base_code, rates:{...}}) JSON. */
export function normalize(j: any): { date: string; rates: Record<string, number> } | null {
  if (!j || typeof j !== 'object') return null;
  let raw: Record<string, number> | undefined;
  let date = '';
  if (j.usd && typeof j.usd === 'object') {
    raw = {};
    for (const [k, v] of Object.entries(j.usd)) raw[k.toUpperCase()] = Number(v);
    raw.USD = 1;
    date = String(j.date || '');
  } else if (j.rates && typeof j.rates === 'object') {
    const base = String(j.base_code || j.base || 'USD').toUpperCase();
    const r: Record<string, number> = {};
    for (const [k, v] of Object.entries(j.rates)) r[k.toUpperCase()] = Number(v);
    r[base] = r[base] || 1;
    const usd = r.USD;
    if (!(usd > 0)) return null;
    raw = {};
    for (const [k, v] of Object.entries(r)) raw[k] = v / usd;
    date = j.time_last_update_unix ? new Date(j.time_last_update_unix * 1000).toISOString().slice(0, 10) : String(j.date || '');
  }
  if (!raw) return null;
  const known = isoSet();
  const rates: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw)) if (known.has(k) && v > 0 && isFinite(v)) rates[k] = v;
  if (!rates.EUR || Object.keys(rates).length < 20) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) date = new Date().toISOString().slice(0, 10);
  return { date, rates };
}

async function get(url: string, ms = 8000): Promise<any> {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(url, { cache: 'no-store', signal: ac.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}

export async function fetchRates(provider: ProviderId, customUrl: string): Promise<RateSet> {
  const order: [string, string][] =
    provider === 'auto' ? (Object.entries(PROVIDERS).map(([k, p]) => [k, p.url]) as [string, string][])
    : provider === 'custom' ? [['custom', customUrl]]
    : [[provider, PROVIDERS[provider].url]];
  let last: unknown = null;
  for (const [id, url] of order) {
    if (!/^https:\/\//.test(url)) { last = new Error('bad url'); continue; }
    try {
      const n = normalize(await get(url));
      if (n) return { ...n, source: id, fetchedAt: Date.now() };
      last = new Error('bad data');
    } catch (e) {
      last = e;
    }
  }
  throw last || new Error('no source');
}
