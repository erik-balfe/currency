// Number formatting and parsing. Internal amounts are plain strings: digits, optional '.', no grouping.
export type Fmt = { group: string; dec: string };
export type FormatId = 'thin' | 'comma' | 'dotc' | 'spacec' | 'apos' | 'plain' | 'locale';
export type Decimals = 'auto' | 0 | 1 | 2 | 3 | 4;

const THIN = '\u2009';
export const FORMATS: Record<Exclude<FormatId, 'locale'>, Fmt> = {
  thin: { group: THIN, dec: '.' },
  comma: { group: ',', dec: '.' },
  dotc: { group: '.', dec: ',' },
  spacec: { group: THIN, dec: ',' },
  apos: { group: '’', dec: '.' },
  plain: { group: '', dec: '.' },
};

export function localeFmt(locale?: string): Fmt {
  try {
    const parts = new Intl.NumberFormat(locale).formatToParts(12345.6);
    let group = parts.find((p) => p.type === 'group')?.value ?? '';
    const dec = parts.find((p) => p.type === 'decimal')?.value ?? '.';
    if (/[\s\u00a0\u202f]/.test(group)) group = THIN;
    return { group, dec };
  } catch {
    return FORMATS.thin;
  }
}

export function resolveFmt(id: FormatId, locale?: string): Fmt {
  return id === 'locale' ? localeFmt(locale) : FORMATS[id] || FORMATS.thin;
}

const groupInt = (s: string, g: string) => (g ? s.replace(/\B(?=(\d{3})+(?!\d))/g, g) : s);

/** Apply separators to a plain internal string. Keeps a trailing '.' while typing. */
export function applyFmt(plain: string, f: Fmt): string {
  const neg = plain.startsWith('-');
  const [i, d] = (neg ? plain.slice(1) : plain).split('.');
  return (neg ? '-' : '') + groupInt(i || '0', f.group) + (d !== undefined ? f.dec + d : '');
}

/** Round a computed amount to a plain string according to the decimals setting. */
export function roundOut(n: number, decimals: Decimals = 'auto'): string {
  if (!isFinite(n)) return '';
  const a = Math.abs(n);
  if (a === 0) return '0';
  if (decimals !== 'auto') {
    const s = n.toFixed(decimals);
    if (Number(s) !== 0) return s;
    // Tiny amounts would round to zero: show two significant digits instead.
    return sig(n, 2);
  }
  if (a >= 1) {
    const r = Math.round(n * 100) / 100;
    return Number.isInteger(r) ? String(r) : r.toFixed(2);
  }
  const s = sig(n, 3);
  const dec = (s.split('.')[1] || '').length;
  return dec < 2 ? Number(s).toFixed(2) : s;
}

function sig(n: number, digits: number): string {
  let s = String(Number(n.toPrecision(digits)));
  if (s.includes('e')) s = n.toFixed(10).replace(/0+$/, '');
  return s;
}

export const formatOut = (n: number, d: Decimals, f: Fmt) => {
  const s = roundOut(n, d);
  return s ? applyFmt(s, f) : '—';
};

/** Amount suitable as a new typing start: no trailing zeros. */
export function toInput(n: number): string {
  if (!n || !isFinite(n)) return '';
  let s = roundOut(n, 'auto');
  if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '');
  return s.length > 18 ? '' : s;
}

export const MAX_INT = 12;
export const MAX_DEC = 6;

export function pressKey(s: string, k: string): string {
  if (k === 'back') return s.slice(0, -1);
  if (k === 'clear') return '';
  if (k === '.') return s.includes('.') ? s : (s || '0') + '.';
  if (/^\d$/.test(k)) {
    const [i, d] = s.split('.');
    if (d !== undefined ? d.length >= MAX_DEC : (i || '').length >= MAX_INT) return s;
    return s === '0' ? k : s + k;
  }
  return s;
}

/** Parse pasted text: "1 234,50", "1,234.50", "₾100", "1.234.567", "12,5". Returns plain string or null. */
export function parsePaste(t: string): string | null {
  let s = String(t || '').replace(/[\s\u00a0\u2009\u202f'’]/g, '').replace(/[^\d.,]/g, '');
  if (!/\d/.test(s)) return null;
  const lc = s.lastIndexOf(','), ld = s.lastIndexOf('.');
  let dec: string | null = null;
  if (lc >= 0 && ld >= 0) dec = lc > ld ? ',' : '.';
  else if (lc >= 0) dec = s.split(',').length === 2 && s.length - lc - 1 !== 3 ? ',' : null;
  else if (ld >= 0) dec = s.split('.').length === 2 ? '.' : null;
  const thousands = dec === ',' ? '.' : dec === '.' ? ',' : ',.';
  for (const ch of thousands) s = s.split(ch).join('');
  if (dec) s = s.replace(dec, '.');
  let [i, d] = s.split('.');
  i = (i || '0').replace(/^0+(?=\d)/, '').slice(0, MAX_INT);
  d = d !== undefined ? d.replace(/0+$/, '').slice(0, MAX_DEC) : '';
  return d ? i + '.' + d : i;
}
