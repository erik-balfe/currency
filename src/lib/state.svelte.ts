import { SNAPSHOT, POPULAR, defaultRows, currencyName, flag, searchText } from './currencies';
import { BUILT_IN, fetchRates, type ProviderId, type RateSet } from './rates';
import { pressKey, parsePaste, toInput, formatOut, applyFmt, roundOut, resolveFmt, type Decimals, type FormatId } from './num';
import { L, t, resolveLang } from './i18n.svelte';

export type Override = { from: string; to: string; rate: number };
export type Prefs = {
  v: 1;
  rows: string[];
  active: number;
  input: string;
  interval: number; // hours, 0 = manual
  provider: ProviderId;
  customUrl: string;
  overrides: Override[];
  decimals: Decimals;
  format: FormatId;
  theme: 'auto' | 'light' | 'dark';
  lang: 'auto' | 'en' | 'ru';
  select: boolean;
};

const K = { prefs: 'cx.prefs', fr: 'cx.fr', rates: 'cx.rates' };
const read = <T>(k: string): T | null => { try { const s = localStorage.getItem(k); return s ? (JSON.parse(s) as T) : null; } catch { return null; } };
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

function loadRates(): RateSet {
  const r = read<RateSet>(K.rates);
  if (r && r.rates && r.rates.EUR && r.date) {
    // A newer built-in snapshot beats older saved rates (e.g. after an app update while offline).
    return r.date >= SNAPSHOT.date ? r : BUILT_IN;
  }
  return BUILT_IN;
}

const INTERVALS = [0, 6, 12, 24, 168];
function sane(p: Partial<Prefs> | null, known: Set<string>): Prefs {
  const d: Prefs = {
    v: 1, rows: defaultRows(known), active: 0, input: '100', interval: 24, provider: 'auto', customUrl: '', overrides: [],
    decimals: 'auto', format: 'thin', theme: 'auto', lang: 'auto', select: false,
  };
  if (!p || typeof p !== 'object') return d;
  const one = <T>(v: unknown, ok: readonly T[], def: T): T => (ok.includes(v as T) ? (v as T) : def);
  const rows = Array.isArray(p.rows) ? [...new Set(p.rows.filter((c) => typeof c === 'string' && known.has(c)))].slice(0, 5) : [];
  return {
    v: 1,
    rows: rows.length >= 2 ? rows : d.rows,
    active: rows.length >= 2 && Number.isInteger(p.active) && p.active! >= 0 && p.active! < rows.length ? p.active! : 0,
    input: typeof p.input === 'string' && /^\d{0,12}(\.\d{0,6})?$/.test(p.input) ? p.input : d.input,
    interval: one(p.interval, INTERVALS, 24),
    provider: one(p.provider, ['auto', 'jsdelivr', 'pages', 'erapi', 'custom'] as const, 'auto'),
    customUrl: typeof p.customUrl === 'string' ? p.customUrl.slice(0, 500) : '',
    overrides: Array.isArray(p.overrides) ? p.overrides.filter((o) => o && known.has(o.from) && known.has(o.to) && o.rate > 0).slice(0, 20) : [],
    decimals: one(p.decimals, ['auto', 0, 1, 2, 3, 4] as const, 'auto'),
    format: one(p.format, ['thin', 'comma', 'dotc', 'spacec', 'apos', 'plain', 'locale'] as const, 'thin'),
    theme: one(p.theme, ['auto', 'light', 'dark'] as const, 'auto'),
    lang: one(p.lang, ['auto', 'en', 'ru'] as const, 'auto'),
    select: p.select === true,
  };
}

const DAY = 864e5;

class App {
  rates = $state.raw<RateSet>(loadRates());
  prefs = $state<Prefs>(null as unknown as Prefs);
  fr = $state<Record<string, number[]>>(read(K.fr) || {});
  online = $state(typeof navigator === 'undefined' ? true : navigator.onLine);
  loading = $state(false);
  failed = $state(false);
  toast = $state.raw<{ msg: string; id: number; action?: { label: string; fn: () => void } } | null>(null);
  openRow = $state(''); // row with swipe actions open
  editing = $state(false); // Edit mode: ⊖ delete and drag to reorder
  overlay = $state<'none' | 'picker' | 'settings' | 'paste'>('none');
  pickerRow = $state(-1); // -1 = add a row

  constructor() {
    this.prefs = sane(read<Prefs>(K.prefs), this.known);
    $effect.root(() => {
      $effect(() => write(K.prefs, $state.snapshot(this.prefs)));
      $effect(() => write(K.fr, $state.snapshot(this.fr)));
      $effect(() => { L.lang = resolveLang(this.prefs.lang); document.documentElement.lang = L.lang; });
    });
  }

  get known(): Set<string> { return new Set([...Object.keys(SNAPSHOT.rates), ...Object.keys(this.rates.rates)]); }
  get fmt() { return resolveFmt(this.prefs.format, navigator.language); }
  get rows() { return this.prefs.rows; }
  get active() { return this.prefs.active; }
  get offline() { return !this.online; }

  rate(c: string): number { return this.rates.rates[c] ?? SNAPSHOT.rates[c] ?? NaN; }
  override(from: string, to: string): number | null {
    for (const o of this.prefs.overrides) {
      if (o.from === from && o.to === to) return o.rate;
      if (o.from === to && o.to === from) return 1 / o.rate;
    }
    return null;
  }
  convert(n: number, from: string, to: string): number {
    if (from === to) return n;
    const o = this.override(from, to);
    return o != null ? n * o : (n / this.rate(from)) * this.rate(to);
  }
  get amount(): number { return parseFloat(this.prefs.input || '0') || 0; }
  value(i: number): number { return i === this.active ? this.amount : this.convert(this.amount, this.rows[this.active], this.rows[i]); }
  display(i: number): string {
    return i === this.active ? applyFmt(this.prefs.input || '0', this.fmt) : formatOut(this.value(i), this.prefs.decimals, this.fmt);
  }
  isManual(i: number): boolean { return i !== this.active && this.override(this.rows[this.active], this.rows[i]) != null; }

  clearing = $state(false); // amount is sliding out before it clears
  #clearTimer = 0;
  /** Clear everything; animated (slide left + fade, ~200 ms) unless the user prefers reduced motion. */
  clearAll(animated = true) {
    clearTimeout(this.#clearTimer);
    const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!animated || reduce || !this.prefs.input) { this.clearing = false; this.prefs.input = ''; return; }
    this.clearing = true;
    this.#clearTimer = window.setTimeout(() => { this.prefs.input = ''; this.clearing = false; }, 200);
  }
  #flushClear() { if (this.clearing) { clearTimeout(this.#clearTimer); this.prefs.input = ''; this.clearing = false; } }
  press(k: string) {
    this.#flushClear();
    if (k === 'clear') { this.prefs.input = ''; return; }
    const s = pressKey(this.prefs.input, k);
    if (s === this.prefs.input && /^\d$/.test(k)) haptic(20);
    this.prefs.input = s;
  }
  setActive(i: number) {
    this.#flushClear();
    if (i === this.active || i < 0 || i >= this.rows.length) return;
    const v = this.value(i);
    this.prefs.active = i;
    this.prefs.input = toInput(v);
  }
  bump(c: string) { this.fr[c] = [...(this.fr[c] || []), Date.now()].slice(-12); }
  setCode(i: number, c: string) {
    this.bump(c);
    const rows = [...this.rows];
    const j = rows.indexOf(c);
    if (j >= 0 && j !== i) rows[j] = rows[i];
    rows[i] = c;
    this.prefs.rows = rows;
  }
  addRow(c: string) {
    if (this.rows.length >= 5) return;
    this.bump(c);
    if (this.rows.includes(c)) return;
    this.prefs.rows = [...this.rows, c];
  }
  removeRow(i: number) {
    if (this.rows.length <= 2) return;
    const rows = [...this.rows];
    if (i === this.active) {
      const n = i === 0 ? 1 : 0;
      this.prefs.input = toInput(this.value(n));
      this.prefs.active = n > i ? n - 1 : n;
      rows.splice(i, 1);
    } else {
      rows.splice(i, 1);
      if (i < this.active) this.prefs.active--;
    }
    this.prefs.rows = rows;
  }
  moveRow(i: number, d: -1 | 1) {
    const j = i + d;
    if (j < 0 || j >= this.rows.length) return;
    const rows = [...this.rows];
    [rows[i], rows[j]] = [rows[j], rows[i]];
    const a = this.active;
    this.prefs.rows = rows;
    this.prefs.active = a === i ? j : a === j ? i : a;
  }

  moveTo(from: number, to: number) {
    if (from === to || to < 0 || to >= this.rows.length) return;
    const activeCode = this.rows[this.active];
    const rows = [...this.rows];
    const [c] = rows.splice(from, 1);
    rows.splice(to, 0, c);
    this.prefs.rows = rows;
    this.prefs.active = rows.indexOf(activeCode);
  }
  score(c: string): number {
    const now = Date.now();
    return (this.fr[c] || []).reduce((s, ts) => s + Math.pow(0.5, (now - ts) / (7 * DAY)), 0);
  }
  /** Picker order: frecency, then visible rows, then popular, then A–Z. */
  list(q: string) {
    const query = q.trim().toLowerCase();
    const codes = [...this.known].sort();
    const rank = (c: string) => { const r = this.rows.indexOf(c); if (r >= 0) return r; const p = POPULAR.indexOf(c); return p >= 0 ? 10 + p : 999; };
    const lang = L.lang;
    return codes
      .filter((c) => !query || searchText(c).includes(query))
      .map((c) => ({ code: c, flag: flag(c), name: currencyName(c, lang), alt: currencyName(c, lang === 'ru' ? 'en' : 'ru'), score: this.score(c), starts: c.toLowerCase().startsWith(query) }))
      .sort((a, b) => (query ? Number(b.starts) - Number(a.starts) : 0) || b.score - a.score || rank(a.code) - rank(b.code) || a.code.localeCompare(b.code));
  }
  resetFrecency() { this.fr = {}; this.say(t('Frequent currencies reset')); }

  say(msg: string, action?: { label: string; fn: () => void }) { this.toast = { msg, id: Date.now(), action }; }
  /** Remove with an Undo toast (swipe delete). */
  removeWithUndo(i: number) {
    if (this.rows.length <= 2) return;
    const snap = { rows: [...this.rows], active: this.active, input: this.prefs.input };
    const code = this.rows[i];
    this.removeRow(i);
    this.say(t('Removed {c}', { c: code }), { label: t('Undo'), fn: () => { this.prefs.rows = snap.rows; this.prefs.active = snap.active; this.prefs.input = snap.input; this.toast = null; } });
  }
  copyText(i: number): string {
    const plain = i === this.active ? (this.prefs.input || '0').replace(/\.$/, '') : roundOut(this.value(i), this.prefs.decimals);
    return this.fmt.dec === '.' ? plain : plain.replace('.', this.fmt.dec);
  }
  async copy(i: number) {
    const txt = this.copyText(i);
    let ok = false;
    try { await navigator.clipboard.writeText(txt); ok = true; } catch {
      const ta = document.createElement('textarea');
      ta.value = txt; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;opacity:0';
      document.body.appendChild(ta); ta.select();
      try { ok = document.execCommand('copy'); } catch {}
      ta.remove();
    }
    haptic(10);
    this.say(ok ? t('Copied {v}', { v: this.display(i) + ' ' + this.rows[i] }) : t('Copy failed'));
  }
  paste(text: string): boolean {
    const v = parsePaste(text);
    if (v == null) { this.say(t('No number found')); return false; }
    this.prefs.input = v;
    return true;
  }

  get stale(): boolean { const h = this.prefs.interval; return h > 0 && Date.now() - this.rates.fetchedAt > h * 3600e3; }
  async refresh(manual = false) {
    if (this.loading) return;
    this.loading = true;
    try {
      const r = await fetchRates(this.prefs.provider, this.prefs.customUrl);
      this.rates = r; write(K.rates, r);
      this.failed = false; this.online = true;
      if (manual) this.say(t('Rates updated'));
    } catch {
      this.failed = true;
      if (manual) this.say(t('Could not update rates. Showing rates of {d}.', { d: this.dateLabel(true) }));
    } finally {
      this.loading = false;
    }
  }
  maybeRefresh() { if (this.stale && navigator.onLine) this.refresh(); }

  dateLabel(long = false): string {
    const d = new Date(this.rates.date + 'T12:00:00Z');
    const opts: Intl.DateTimeFormatOptions = long ? { day: 'numeric', month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' };
    try { return d.toLocaleDateString(L.lang === 'ru' ? 'ru-RU' : 'en-GB', opts); } catch { return this.rates.date; }
  }

  exportJSON(): string {
    return JSON.stringify({ app: 'currency', version: __APP_VERSION__, exported: new Date().toISOString(), prefs: $state.snapshot(this.prefs), frequent: $state.snapshot(this.fr), rates: { date: this.rates.date, source: this.rates.source } }, null, 2);
  }
  resetAll() {
    for (const k of Object.values(K)) try { localStorage.removeItem(k); } catch {}
    location.reload();
  }
}

export function haptic(ms = 8) { try { navigator.vibrate?.(ms); } catch {} }

export const app = new App();
if (typeof window !== 'undefined') (window as any).__cx = app;
