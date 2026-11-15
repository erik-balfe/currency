import snap from './snapshot.json';

export const SNAPSHOT = snap as { date: string; rates: Record<string, number> };

// Currency → region whose flag represents it. Currencies without a country (metals, SDR, regional
// unions like XOF/XAF) get a neutral code badge instead.
const FLAG_REGION: Record<string, string> = { EUR: 'EU', ANG: 'CW' };
let regionNames: Intl.DisplayNames | null | undefined;
function validRegion(cc: string): boolean {
  if (regionNames === undefined) {
    try { regionNames = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' }); } catch { regionNames = null; }
  }
  if (!regionNames) return /^[A-Z]{2}$/.test(cc);
  try { return !!regionNames.of(cc); } catch { return false; }
}
/** Emoji flag for a currency, or null when the currency has no country. */
export function flagEmoji(code: string): string | null {
  if (!/^[A-Z]{3}$/.test(code)) return null;
  const cc = FLAG_REGION[code] || (code[0] === 'X' ? '' : code.slice(0, 2));
  if (!cc || !validRegion(cc)) return null;
  return String.fromCodePoint(...[...cc].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65));
}
/** Kept for callers that only need a string. */
export const flag = (code: string) => flagEmoji(code) || code;

let flagsOK: boolean | undefined;
/** True when the system renders flag emoji in colour (iOS, macOS, Android). Windows and minimal Linux do not. */
export function flagsSupported(): boolean {
  if (flagsOK !== undefined) return flagsOK;
  try {
    const c = document.createElement('canvas');
    c.width = c.height = 24;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.textBaseline = 'top';
    g.font = '20px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
    g.fillStyle = '#000';
    g.fillText('\u{1F1FA}\u{1F1F8}', 0, 0);
    const d = g.getImageData(0, 0, 24, 24).data;
    flagsOK = false;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 0 && (Math.abs(d[i] - d[i + 1]) > 30 || Math.abs(d[i + 1] - d[i + 2]) > 30)) { flagsOK = true; break; }
  } catch { flagsOK = true; }
  return flagsOK;
}

const dn: Record<string, Intl.DisplayNames | null> = {};
export function currencyName(code: string, lang: string): string {
  if (!(lang in dn)) {
    try { dn[lang] = new Intl.DisplayNames([lang], { type: 'currency' }); } catch { dn[lang] = null; }
  }
  try { return dn[lang]?.of(code) || code; } catch { return code; }
}

const searchCache: Record<string, string> = {};
export function searchText(code: string): string {
  return (searchCache[code] ??= (code + ' ' + currencyName(code, 'en') + ' ' + currencyName(code, 'ru')).toLowerCase());
}

// Region → currency where the ISO prefix rule does not apply.
const EURO = 'AD AT AX BE BL CY DE EE ES FI FR GF GP GR HR IE IT LT LU LV MC ME MF MQ MT NL PM PT RE SI SK SM TF VA XK YT';
const USD = 'AS BQ EC FM GU IO MH MP PA PR PW SV TC TL UM VG VI ZW';
const MAP: Record<string, string> = {};
for (const r of EURO.split(' ')) MAP[r] = 'EUR';
for (const r of USD.split(' ')) MAP[r] = 'USD';
for (const [cur, regions] of Object.entries({
  XOF: 'BJ BF CI GW ML NE SN TG', XAF: 'CM CF TD CG GQ GA', XCD: 'AG AI DM GD KN LC MS VC', XPF: 'NC PF WF',
  AUD: 'CC CX HM KI NF NR TV', NZD: 'CK NU PN TK', NOK: 'BV SJ', DKK: 'FO GL', CHF: 'LI', GBP: 'GG IM JE', MAD: 'EH', ANG: 'CW SX',
})) for (const r of regions.split(' ')) MAP[r] = cur;

export function regionCurrency(region: string | undefined, known: Set<string>): string | undefined {
  if (!region) return;
  const m = MAP[region];
  if (m && known.has(m)) return m;
  for (const c of known) if (c.startsWith(region)) return c;
}

export function detectRegion(): string | undefined {
  const langs = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language]).filter(Boolean);
  // Prefer an explicit region (en-GB, ru-KZ), then the likely region of the language (ja → JP).
  for (const l of langs) {
    try { const r = new Intl.Locale(l).region; if (r) return r; } catch {}
  }
  for (const l of langs) {
    try { const r = new Intl.Locale(l).maximize().region; if (r) return r; } catch {}
  }
}

export function defaultRows(known: Set<string>): string[] {
  const local = regionCurrency(detectRegion(), known);
  const rows: string[] = [];
  for (const c of [local, 'USD', 'EUR', 'GBP', 'JPY']) if (c && known.has(c) && !rows.includes(c) && rows.length < 3) rows.push(c);
  return rows;
}

/** Fallback order for currencies never picked: the default rows first, then widely used ones. */
export const POPULAR = ['USD', 'EUR', 'GBP', 'CNY', 'JPY', 'CHF', 'CAD', 'AUD', 'INR', 'TRY', 'AED', 'RUB', 'KZT', 'UAH', 'PLN', 'THB', 'BRL', 'MXN', 'KRW', 'SGD'];
