// E2E on iPhone emulation (Chromium; WebKit cannot run on the build box). Usage: node tests/e2e.mjs [baseURL]
import { chromium } from 'playwright';
import { readFileSync, mkdirSync } from 'node:fs';

const BASE = process.argv[2] || 'http://127.0.0.1:8818/';
const SHOTS = process.env.SHOTS || '';
const MOCK = process.env.MOCK !== '0';
const snap = JSON.parse(readFileSync(new URL('../src/lib/snapshot.json', import.meta.url)));
const fawaz = (date) => JSON.stringify({ date, usd: Object.fromEntries(Object.entries(snap.rates).map(([k, v]) => [k.toLowerCase(), v])) });
const erapi = JSON.stringify({ result: 'success', base_code: 'USD', time_last_update_unix: Date.UTC(2099, 0, 3) / 1000, rates: snap.rates });

let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const IPHONE = { viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' };

const browser = await chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}), headless: true, ...(process.env.PROXY ? { proxy: { server: process.env.PROXY } } : {}) });

async function open(opts = {}, mock = { jsdelivr: 200, pages: 200, erapi: 200 }) {
  const ctx = await browser.newContext({ ...IPHONE, locale: 'en-US', colorScheme: 'light', permissions: ['clipboard-read', 'clipboard-write'], ...opts });
  const hits = [];
  if (MOCK && mock) {
    await ctx.route('**/cdn.jsdelivr.net/**', (r) => { hits.push('jsdelivr'); return mock.jsdelivr === 200 ? r.fulfill({ body: fawaz('2099-01-01'), contentType: 'application/json', headers: { 'access-control-allow-origin': '*' } }) : r.fulfill({ status: mock.jsdelivr }); });
    await ctx.route('**/latest.currency-api.pages.dev/**', (r) => { hits.push('pages'); return mock.pages === 200 ? r.fulfill({ body: fawaz('2099-01-02'), contentType: 'application/json', headers: { 'access-control-allow-origin': '*' } }) : r.fulfill({ status: mock.pages }); });
    await ctx.route('**/open.er-api.com/**', (r) => { hits.push('erapi'); return mock.erapi === 200 ? r.fulfill({ body: erapi, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' } }) : r.fulfill({ status: mock.erapi }); });
  }
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await page.goto(BASE);
  await page.waitForFunction(() => window.__ready);
  await page.waitForTimeout(400);
  return { ctx, page, errs, hits };
}
const st = (page) => page.evaluate(() => { const a = window.__cx; return { rows: [...a.prefs.rows], active: a.prefs.active, input: a.prefs.input, d: a.prefs.rows.map((_, i) => a.display(i)), date: a.rates.date, source: a.rates.source }; });
const key = (page, k) => page.locator(`.keypad [data-k="${k}"]`).tap();
const typeNum = async (page, s) => { await page.evaluate(() => window.__cx.press('clear')); for (const ch of s) await key(page, ch); };
async function hold(page, sel, ms = 700) {
  const b = await page.locator(sel).first().boundingBox();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: b.x + b.width / 2, y: b.y + b.height / 2 }] });
  await page.waitForTimeout(ms);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}
const box = (page, sel) => page.locator(sel).first().boundingBox();
async function drag(page, x1, y1, x2, y2, steps = 12, holdMs = 0) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x1, y: y1 }] });
  if (holdMs) await page.waitForTimeout(holdMs);
  for (let s = 1; s <= steps; s++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x1 + ((x2 - x1) * s) / steps, y: y1 + ((y2 - y1) * s) / steps }] }); await page.waitForTimeout(16); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
  await page.waitForTimeout(350);
}
const rowX = (page, c) => page.locator(`[data-row="${c}"] [data-content]`).evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m41);


// 1. Defaults come from the browser locale, not from anything hard-coded.
for (const [locale, first] of [['en-US', 'USD'], ['ja-JP', 'JPY'], ['ru-RU', 'RUB'], ['de-DE', 'EUR'], ['en-GB', 'GBP']]) {
  const { ctx, page } = await open({ locale });
  const s = await st(page);
  ok(s.rows[0] === first && s.rows.length === 3 && new Set(s.rows).size === 3, `defaults for ${locale}: ${s.rows.join(',')}`);
  await ctx.close();
}

// 2. Main flow
{
  const { ctx, page, errs, hits } = await open();
  let s = await st(page);
  ok(s.date === '2099-01-01' && s.source === 'jsdelivr' && hits[0] === 'jsdelivr', `background rates update on first open: ${s.date} from ${s.source}`);
  await typeNum(page, '1250'); s = await st(page);
  ok(s.d[0] === '1\u2009250', `integer input, thin-space thousands: "${s.d[0]}"`);
  const exp = await page.evaluate(() => window.__cx.display(1));
  ok(/^\d{1,3}(\u2009\d{3})*(\.\d{2})?$/.test(s.d[1]) && s.d[1] === exp, `others recalculated: ${s.d.join(' | ')}`);
  await key(page, '.'); await key(page, '5'); s = await st(page);
  ok(s.d[0] === '1\u2009250.5', `decimals only after the user types a dot: ${s.d[0]}`);
  await hold(page, '.keypad [data-k="back"]'); s = await st(page);
  ok(s.input === '', `hold ⌫ clears everything (input="${s.input}")`);
  await typeNum(page, '77'); await key(page, 'back'); s = await st(page);
  ok(s.input === '7', `⌫ deletes one digit → ${s.input}`);
  ok((await page.locator('.keypad [data-k="clear"]').count()) === 0, 'no separate clear key (hold ⌫ clears)');
  // calculator grid: 12 equal keys, 7 8 9 on top, . 0 ⌫ at the bottom
  const keys = await page.$$eval('[data-testid=grid] > button', (bs) => bs.map((b) => { return { k: b.dataset.k, w: b.offsetWidth, h: b.offsetHeight }; }));
  const eq = keys.length === 12 && keys.every((k) => Math.abs(k.w - keys[0].w) <= 1 && Math.abs(k.h - keys[0].h) <= 1);
  ok(eq && keys.map((k) => k.k).join('') === '789456123.0back' && keys[0].h >= 56, `keypad: 12 equal keys (${eq}) ${keys[0].w}×${keys[0].h} ${JSON.stringify(keys.map((k) => k.w + 'x' + k.h))}, order ${keys.map((k) => k.k).join(' ')}`);
  await typeNum(page, '100');
  ok((await page.locator('[data-active="1"] .caret').count()) === 1, 'caret marks where the number goes');

  // switch active currency, then reload: last used currency stays active
  const order0 = (await st(page)).rows.join();
  const y0 = (await box(page, '[data-row="EUR"]')).y;
  await page.locator('[data-row="EUR"] [data-testid=amount]').tap(); await page.waitForTimeout(300); s = await st(page);
  const y1 = (await box(page, '[data-row="EUR"]')).y;
  ok(s.rows[s.active] === 'EUR' && s.rows.join() === order0 && (await page.locator('[data-row="EUR"]').getAttribute('data-active')) === '1', `tap a row makes it active in place: ${s.rows.join()} (unchanged), EUR = ${s.input}`);
  ok(Math.abs(y1 - y0) < 30, `active row stays where it was (y ${Math.round(y0)}→${Math.round(y1)})`);
  ok((await page.locator('[data-row="EUR"] .caret').count()) === 1 && (await page.locator('.caret').count()) === 1, 'caret moved to the active row');
  await typeNum(page, '50');
  await page.reload(); await page.waitForFunction(() => window.__ready); s = await st(page);
  ok(s.rows[s.active] === 'EUR' && s.input === '50' && (await page.locator('[data-row="EUR"]').getAttribute('data-active')) === '1', `after reload EUR is still active with 50`);

  // copy
  await page.locator('[data-copy="USD"]').tap(); await page.waitForTimeout(150);
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  const toast = await page.locator('[data-testid=toast]').innerText();
  ok(clip === (await page.evaluate(() => window.__cx.copyText(window.__cx.prefs.rows.indexOf('USD')))) && /^Copied .*USD$/.test(toast), `copy one tap → "${clip}", toast "${toast}"`);
  await page.locator('[data-copy="EUR"]').tap(); await page.waitForTimeout(100);
  ok((await page.evaluate(() => navigator.clipboard.readText())) === '50', 'copy button on the active row copies the typed amount');

  // paste via long-press on the amount
  await hold(page, '[data-active="1"] [data-testid=amount]');
  await page.waitForTimeout(100);
  const focused = await page.evaluate(() => document.activeElement?.dataset?.testid);
  ok(focused === 'paste-in', `long-press amount opens paste field (focused: ${focused})`);
  await page.locator('[data-testid=paste-in]').fill('1 234,50'); await page.locator('[data-testid=paste-in]').press('Enter');
  s = await st(page); ok(s.input === '1234.5', `pasted "1 234,50" → ${s.input}`);
  const pp = await page.evaluate(() => ['1,234.50', '€100', '1.234.567', '12,5', 'abc'].map((x) => { const a = window.__cx; const before = a.prefs.input; const r = a.paste(x) ? a.prefs.input : null; a.prefs.input = before; return r; }));
  ok(JSON.stringify(pp) === JSON.stringify(['1234.5', '100', '1234567', '12.5', null]), `paste parsing ${JSON.stringify(pp)}`);
  ok((await page.locator('text=Paste').count()) === 0, 'no visible Paste button');

  // picker: change currency, hidden search (en + ru names), frecency
  await page.locator('[data-row="USD"] [data-testid=code]').tap(); await page.waitForTimeout(350);
  const sTop = await page.evaluate(() => { const l = document.querySelector('#picker .scroll'); return l.scrollTop; });
  ok(sTop > 20, `search field is hidden above the list (scrollTop ${sTop})`);
  await page.locator('[data-testid=search]').tap();
  ok((await page.evaluate(() => document.activeElement?.dataset?.testid)) === 'q', 'Search reveals and focuses the field');
  await page.locator('[data-testid=q]').fill('лира'); await page.waitForTimeout(80);
  ok((await page.locator('#picker [data-c]').first().getAttribute('data-c')) === 'TRY', 'search by Russian name "лира" → TRY');
  await page.locator('[data-testid=q]').fill('yen'); await page.waitForTimeout(80);
  ok((await page.locator('#picker [data-c]').first().getAttribute('data-c')) === 'JPY', 'search by English name "yen" → JPY');
  await page.locator('[data-testid=q]').fill('try'); await page.locator('#picker [data-c="TRY"]').tap(); await page.waitForTimeout(350);
  s = await st(page); ok(s.rows.includes('TRY') && !s.rows.includes('USD'), `USD row → TRY: ${s.rows}`);
  await page.locator('[data-active="1"] [data-testid=code]').tap(); await page.waitForTimeout(350);
  ok((await page.locator('#picker [data-c]').first().getAttribute('data-c')) === 'TRY', 'frecency: TRY is first next time');
  await page.locator('#picker [data-c="USD"]').tap(); await page.waitForTimeout(350);

  // add / remove rows
  await page.locator('[data-testid=add]').tap(); await page.waitForTimeout(350);
  await page.locator('#picker [data-c="JPY"]').tap(); await page.waitForTimeout(350);
  s = await st(page); ok(s.rows.length === 4 && s.rows.includes('JPY'), `add row → ${s.rows}`);
  await page.locator('[data-row="JPY"] [data-testid=code]').tap(); await page.waitForTimeout(350);
  await page.locator('[data-testid=remove]').tap(); await page.waitForTimeout(350);
  s = await st(page); ok(s.rows.length === 3 && !s.rows.includes('JPY'), `remove row → ${s.rows}`);

  // native feel
  const css = await page.evaluate(() => { const k = getComputedStyle(document.querySelector('.keypad [data-k="5"]')); return { us: k.userSelect || k.webkitUserSelect, ta: k.touchAction, vp: document.querySelector('meta[name=viewport]').content, ob: getComputedStyle(document.documentElement).overscrollBehaviorY }; });
  ok(css.us === 'none' && css.ta === 'none' && /maximum-scale=1/.test(css.vp) && /user-scalable=no/.test(css.vp) && css.ob === 'none', `no select/zoom/overscroll ${JSON.stringify(css)}`);
  await page.locator('[data-active="1"] [data-testid=amount]').dblclick();
  ok((await page.evaluate(() => getSelection().toString())) === '' && (await page.evaluate(() => visualViewport.scale)) === 1, 'double tap selects nothing and does not zoom');
  ok(errs.length === 0, `no JS errors ${errs.join(' ; ')}`);
  await ctx.close();
}

// 3. Settings
{
  const { ctx, page, errs } = await open();
  await typeNum(page, '1250');
  await page.locator('[data-testid=settings]').tap(); await page.waitForTimeout(350);
  await page.locator('[data-testid=decimals]').selectOption('0');
  let s = await st(page); ok(!/\./.test(s.d[1]), `decimals 0 → ${s.d[1]}`);
  await page.locator('[data-testid=decimals]').selectOption('auto');
  await page.locator('[data-testid=format]').selectOption('dotc'); s = await st(page);
  ok(s.d[0] === '1.250' && (await page.locator('.keypad [data-k="."]').innerText()) === ',', `format 1.234,56 → ${s.d[0]}, keypad shows ","`);
  await page.locator('[data-testid=format]').selectOption('thin');
  // manual rate
  await page.locator('[data-testid=ov-from]').selectOption('USD'); await page.locator('[data-testid=ov-to]').selectOption('EUR');
  await page.locator('[data-testid=ov-rate]').fill('2'); await page.locator('[data-testid=ov-add]').tap();
  s = await st(page); ok(s.d[1] === '2\u2009500', `manual rate 1 USD = 2 EUR → ${s.d[1]}`);
  // theme / language / selection
  await page.locator('[data-testid=theme] [data-v=dark]').tap();
  ok((await page.evaluate(() => document.documentElement.dataset.theme)) === 'dark', 'theme dark applied');
  await page.locator('[data-testid=theme] [data-v=auto]').tap();
  await page.locator('[data-testid=lang] [data-v=ru]').tap();
  ok((await page.locator('#settings').innerText()).includes('Настройки'), 'language ru');
  await page.locator('[data-testid=lang] [data-v=auto]').tap();
  await page.locator('[data-testid=select]').check();
  ok((await page.evaluate(() => document.documentElement.dataset.select)) === '1', 'allow text selection toggles');
  await page.locator('[data-testid=select]').uncheck();
  // currencies order
  await page.locator('[data-cur="EUR"] [aria-label="Move up"]').tap(); s = await st(page);
  ok(s.rows[0] === 'EUR', `reorder → ${s.rows}`);
  // update now with fallback chain is tested below; here the button works
  await page.locator('[data-testid=refresh]').tap(); await page.waitForTimeout(400);
  ok(/Rates updated/.test(await page.locator('[data-testid=toast]').innerText()), 'Update now → "Rates updated"');
  // export
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-testid=export]').tap()]);
  ok(dl.suggestedFilename() === 'currency-data.json', 'export downloads currency-data.json');
  const about = await page.locator('[data-testid=about]').innerText();
  ok(/Nothing is collected or sent/.test(about) && /Add to Home Screen/.test(about), 'About explains privacy, sources and install');
  // persisted
  await page.reload(); await page.waitForFunction(() => window.__ready); s = await st(page);
  const ov = await page.evaluate(() => window.__cx.prefs.overrides.length);
  ok(s.rows[0] === 'EUR' && ov === 1, 'settings persist after reload');
  // reset all
  await page.locator('[data-testid=settings]').tap(); await page.waitForTimeout(300);
  await page.locator('[data-testid=reset-all]').tap(); await page.locator('[data-testid=reset-all]').tap();
  await page.waitForFunction(() => window.__ready); await page.waitForTimeout(300); s = await st(page);
  ok(s.rows.join() === 'USD,EUR,GBP' && (await page.evaluate(() => window.__cx.prefs.overrides.length)) === 0, `reset all → defaults ${s.rows}`);
  ok(errs.length === 0, `settings: no JS errors ${errs.join(' ; ')}`);
  await ctx.close();
}

// 4. Rate source fallbacks
if (MOCK) {
  for (const [mock, want] of [[{ jsdelivr: 500, pages: 200, erapi: 200 }, 'pages'], [{ jsdelivr: 500, pages: 503, erapi: 200 }, 'erapi'], [{ jsdelivr: 500, pages: 500, erapi: 500 }, 'built-in']]) {
    const { ctx, page } = await open({}, mock);
    await page.waitForTimeout(300);
    const s = await st(page);
    ok(s.source === want && (await page.evaluate(() => window.__cx.display(1))) !== '—', `fallback ${JSON.stringify(mock)} → ${s.source} (${s.date})`);
    await ctx.close();
  }
}

// 5. Offline: service worker serves the app, saved rates and their date are shown
{
  const { ctx, page, errs } = await open();
  await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 10000 }).catch(() => {});
  const ctl = await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return { c: !!navigator.serviceWorker.controller, via: r && r.updateViaCache }; });
  ok(ctl.c && ctl.via === 'none', `service worker controls the page (updateViaCache=${ctl.via})`);
  await typeNum(page, '42');
  await ctx.setOffline(true);
  await page.reload(); await page.waitForFunction(() => window.__ready, null, { timeout: 8000 });
  await page.waitForTimeout(300);
  const s = await st(page);
  const status = await page.locator('[data-testid=status]').innerText();
  ok(s.input === '42' && s.date === '2099-01-01' && /Offline · rates 1 Jan/.test(status), `offline reload works: "${status}", ${s.d.join(' | ')}`);
  await ctx.setOffline(false);
  ok(errs.length === 0, `offline: no JS errors ${errs.join(' ; ')}`);
  await ctx.close();
}


// 5b. Rows: flags, iOS swipe actions with Undo, Edit mode (⊖ and drag), minimum of two rows
{
  const { ctx, page, errs } = await open();
  await page.evaluate(() => { const a = window.__cx; a.prefs.rows = ['USD', 'EUR', 'GBP', 'XOF']; a.prefs.active = 0; });
  await page.waitForTimeout(200);
  const flags = await page.$$eval('[data-row] [data-flag]', (els) => els.map((e) => [e.dataset.flag, e.hasAttribute('data-badge') ? 'badge' : e.textContent]));
  ok(flags.length === 4 && flags[1][1] === '🇪🇺' && flags[0][1] === '🇺🇸' && flags[3][1] === 'badge', `flags: ${JSON.stringify(flags)}`);
  const pf = await page.locator('[data-row="USD"] [data-flag]').boundingBox();
  ok(pf.x < 60 && pf.height >= 26, `flag is large and on the left (x ${Math.round(pf.x)}, h ${Math.round(pf.height)})`);

  const r = await box(page, '[data-row="GBP"]'); const cy = r.y + r.height / 2;
  // short swipe → Delete button
  await drag(page, 330, cy, 250, cy);
  ok((await page.locator('[data-row="GBP"] [data-testid=delete]').count()) === 1 && Math.round(await rowX(page, 'GBP')) === -88, `short swipe reveals Delete (x ${Math.round(await rowX(page, 'GBP'))})`);
  // tapping the open row closes it, no activation
  await page.locator('[data-row="GBP"] [data-testid=amount]').tap(); await page.waitForTimeout(300);
  let s = await st(page);
  ok(Math.round(await rowX(page, 'GBP')) === 0 && s.rows[s.active] === 'USD', 'tap on an open row closes it without activating');
  await drag(page, 330, cy, 250, cy);
  await page.locator('[data-row="GBP"] [data-testid=delete]').tap(); await page.waitForTimeout(250);
  s = await st(page);
  ok(!s.rows.includes('GBP') && /Removed GBP/.test(await page.locator('[data-testid=toast]').innerText()), `Delete removes with an Undo toast: ${s.rows}`);
  await page.locator('[data-testid=undo]').tap(); await page.waitForTimeout(250); s = await st(page);
  ok(s.rows.join() === 'USD,EUR,GBP,XOF', `Undo restores: ${s.rows}`);
  // full swipe deletes right away
  const r2 = await box(page, '[data-row="XOF"]'); const cy2 = r2.y + r2.height / 2;
  await drag(page, 360, cy2, 40, cy2, 16); s = await st(page);
  ok(!s.rows.includes('XOF'), `full swipe deletes: ${s.rows}`);
  await page.locator('[data-testid=undo]').tap(); await page.waitForTimeout(250); s = await st(page);
  ok(s.rows.includes('XOF'), 'Undo after full swipe');
  // edge start and steep diagonal are ignored
  await drag(page, 388, cy, 200, cy);
  ok(Math.round(await rowX(page, 'GBP')) === 0 && (await st(page)).rows.length === 4, 'swipe starting at the screen edge (system gesture zone) is ignored');
  await drag(page, 300, cy, 270, cy + 60);
  ok(Math.round(await rowX(page, 'GBP')) === 0, 'steep diagonal does not open the row');
  // the add button
  ok((await page.locator('[data-testid=add]').count()) === 1, '"Add currency" is visible below 5 rows');
  await page.evaluate(() => window.__cx.addRow('JPY')); await page.waitForTimeout(100);
  ok((await page.locator('[data-testid=add]').count()) === 0, 'no add button at 5 rows');

  // Edit mode: ⊖ reveals Delete; drag ≡ reorders
  await page.locator('[data-testid=edit]').tap(); await page.waitForTimeout(200);
  ok((await page.locator('[data-testid=minus]').count()) === 5 && (await page.locator('[data-testid=handle]').count()) === 5, 'Edit shows ⊖ and ≡ on every row');
  await page.locator('[data-row="JPY"] [data-testid=minus]').tap(); await page.waitForTimeout(250);
  await page.locator('[data-row="JPY"] [data-testid=delete]').tap(); await page.waitForTimeout(250);
  s = await st(page); ok(!s.rows.includes('JPY'), `⊖ → Delete in Edit mode: ${s.rows}`);
  const h0 = await box(page, '[data-row="USD"] [data-testid=handle]'); const target = await box(page, '[data-row="GBP"]');
  await drag(page, h0.x + h0.width / 2, h0.y + h0.height / 2, h0.x + h0.width / 2, target.y + target.height - 5, 20);
  s = await st(page);
  ok(s.rows.indexOf('USD') === 2 && s.rows[s.active] === 'USD', `drag ≡ reorders, active follows: ${s.rows} (active ${s.rows[s.active]})`);
  await page.locator('[data-testid=edit]').tap(); await page.waitForTimeout(200);
  ok((await page.locator('[data-testid=minus]').count()) === 0, 'Done leaves Edit mode');

  // minimum two rows
  await page.evaluate(() => { const a = window.__cx; a.prefs.rows = ['USD', 'EUR']; a.prefs.active = 0; });
  await page.waitForTimeout(200);
  const r3 = await box(page, '[data-row="EUR"]');
  await drag(page, 360, r3.y + r3.height / 2, 40, r3.y + r3.height / 2, 16);
  s = await st(page);
  ok(s.rows.length === 2 && /At least 2/.test(await page.locator('[data-testid=toast]').innerText()) && Math.round(await rowX(page, 'EUR')) === 0, 'cannot delete below 2 rows');
  ok(errs.length === 0, `rows: no JS errors ${errs.join(' ; ')}`);
  await ctx.close();
}
{
  // vertical scrolling of a long list is not taken as a swipe
  const { ctx, page } = await open({ viewport: { width: 320, height: 568 }, deviceScaleFactor: 2 });
  await page.evaluate(() => { const a = window.__cx; a.prefs.rows = ['USD', 'EUR', 'GBP', 'JPY', 'CHF']; a.prefs.active = 4; });
  await page.waitForTimeout(250);
  const l = await box(page, '[data-testid=others]');
  const before = await page.locator('[data-testid=others]').evaluate((el) => el.scrollTop);
  await drag(page, 250, l.y + l.height - 15, 262, l.y + 20, 14);
  const after = await page.locator('[data-testid=others]').evaluate((el) => el.scrollTop);
  const opened = await page.locator('[data-testid=delete]').count();
  ok(after > before && opened === 0, `vertical drag scrolls the list (${before}→${after}) and opens nothing`);
  await ctx.close();
}
{
  // without a colour emoji font every currency gets a code badge
  const nb = await chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}), headless: true, env: { ...process.env, FONTCONFIG_FILE: new URL('./fonts-no-emoji.conf', import.meta.url).pathname }, ...(process.env.PROXY ? { proxy: { server: process.env.PROXY } } : {}) });
  const ctx = await nb.newContext({ ...IPHONE, locale: 'en-US' });
  const page = await ctx.newPage();
  await page.goto(BASE); await page.waitForFunction(() => window.__ready); await page.waitForTimeout(300);
  const badges = await page.$$eval('[data-row] [data-flag]', (els) => els.map((e) => e.hasAttribute('data-badge')));
  ok(badges.length === 3 && badges.every(Boolean), `no emoji font → neutral code badges (${badges})`);
  if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: SHOTS + 'no-emoji-font-light.png' }); }
  await nb.close();
}


// 5c. Backspace: tap deletes one, hold 400 ms clears (armed cue), swipe left clears with a slide-out
async function touchSeq(page, steps) {
  const cdp = await page.context().newCDPSession(page);
  const out = {};
  for (const s of steps) {
    if (s.wait) await page.waitForTimeout(s.wait);
    if (s.probe) out[s.probe] = await page.evaluate(s.fn);
    if (s.type) await cdp.send('Input.dispatchTouchEvent', { type: s.type, touchPoints: s.type === 'touchEnd' ? [] : [{ x: s.x, y: s.y }] });
  }
  await cdp.detach();
  return out;
}
for (const reduced of [false, true]) {
  const { ctx, page, errs } = await open(reduced ? { reducedMotion: 'reduce' } : {});
  const B = await box(page, '.keypad [data-k="back"]'); const bx = B.x + B.width / 2, by = B.y + B.height / 2;
  const Z = await box(page, '.keypad [data-k="0"]'); const zx = Z.x + Z.width / 2, zy = Z.y + Z.height / 2;
  const input = () => page.evaluate(() => window.__cx.prefs.input);
  const set = (v) => page.evaluate((v) => { window.__cx.prefs.input = v; }, v);
  const tag = reduced ? ' [reduced motion]' : '';
  if (!reduced) {
    await set('1234'); await page.locator('.keypad [data-k="back"]').tap();
    ok((await input()) === '123', 'quick tap on ⌫ deletes one character');
    // hold: armed cue at the threshold, then everything clears
    await set('1234');
    const r = await touchSeq(page, [{ type: 'touchStart', x: bx, y: by }, { wait: 250, probe: 'early', fn: () => [window.__cx.prefs.input, document.querySelector('[data-k="back"]').classList.contains('armed')] },
      { wait: 200, probe: 'armed', fn: () => document.querySelector('[data-k="back"]').classList.contains('armed') }, { wait: 300, type: 'touchEnd' }, { wait: 50, probe: 'after', fn: () => window.__cx.prefs.input }]);
    ok(r.early[0] === '1234' && !r.early[1] && r.armed && r.after === '', `hold ⌫: nothing at 250 ms, armed at 450 ms, cleared (${JSON.stringify(r)})`);
    // moving > 10 px before the threshold cancels the hold and does not delete
    await set('1234');
    await touchSeq(page, [{ type: 'touchStart', x: bx, y: by }, { wait: 120, type: 'touchMove', x: bx, y: by - 16 }, { wait: 500, type: 'touchEnd' }, { wait: 100 }]);
    ok((await input()) === '1234', `finger moved off before 400 ms → hold cancelled, nothing deleted (${await input()})`);
    // no repeat-delete: a long hold clears once, the next tap types normally
    await set('98'); await touchSeq(page, [{ type: 'touchStart', x: bx, y: by }, { wait: 1300, type: 'touchEnd' }, { wait: 300 }]);
    await page.locator('.keypad [data-k="7"]').tap();
    ok((await input()) === '7', 'long hold clears once, no auto-repeat; typing continues');
    // too short / too steep / started elsewhere
    await set('1234'); await drag(page, bx, by, bx - 25, by, 6);
    ok((await input()) === '1234', 'swipe of 25 px does nothing');
    await set('1234'); await drag(page, bx, by, bx - 50, by - 70, 8);
    ok((await input()) === '1234', 'steep diagonal swipe does nothing');
    await set('1234'); await drag(page, zx, zy, zx - 90, zy, 8);
    ok((await input()) === '12340', `swipe starting on "0" does not clear (${await input()})`);
  }
  // swipe left from ⌫ ending on the neighbour key clears, with a slide-out unless reduced motion
  await set('1250');
  const r2 = await touchSeq(page, [{ type: 'touchStart', x: bx, y: by }, { wait: 16, type: 'touchMove', x: bx - 20, y: by + 2 }, { wait: 16, type: 'touchMove', x: bx - 45, y: by + 4 },
    { wait: 30, probe: 'mid', fn: () => [window.__cx.prefs.input, !!document.querySelector('[data-active="1"] .clearing')] }, { wait: 16, type: 'touchMove', x: zx, y: zy }, { type: 'touchEnd', wait: 16 },
    { wait: 300, probe: 'after', fn: () => window.__cx.prefs.input }]);
  if (reduced) ok(r2.mid[0] === '' && !r2.mid[1] && r2.after === '', `swipe left on ⌫ clears immediately${tag} (${JSON.stringify(r2)})`);
  else ok(r2.mid[0] === '1250' && r2.mid[1] && r2.after === '', `swipe left on ⌫ (ends on "0") clears with slide-out animation (${JSON.stringify(r2)})`);
  if (!reduced) {
    // typing during the animation starts a fresh number
    await set('555');
    await touchSeq(page, [{ type: 'touchStart', x: bx, y: by }, { wait: 16, type: 'touchMove', x: bx - 60, y: by }, { type: 'touchEnd', wait: 16 }]);
    await page.locator('.keypad [data-k="4"]').tap(); await page.waitForTimeout(300);
    ok((await input()) === '4', `key pressed during the slide-out starts fresh (${await input()})`);
  }
  ok(errs.length === 0, `backspace${tag}: no JS errors ${errs.join(' ; ')}`);
  await ctx.close();
}

// 6. Layout stays put: system keyboard in search, viewport changes, standalone, safe areas, narrow web views
async function layoutCheck(name, opts, before) {
  const { ctx, page, errs } = await open(opts);
  const cdp = await ctx.newCDPSession(page);
  if (before) await before(page, cdp);
  await page.waitForTimeout(200);
  const vh = await page.evaluate(() => innerHeight);
  const h0 = await box(page, '[data-testid=others]'), k0 = await box(page, '.keypad'), g0 = await box(page, '.keypad > div'), c0 = await box(page, '[data-testid=edit]');
  const fits = await page.evaluate(() => ({ sh: document.scrollingElement.scrollHeight, ih: innerHeight, sw: document.scrollingElement.scrollWidth, iw: innerWidth }));
  ok(k0.y + k0.height <= vh + 1 && k0.height >= 220 && fits.sh <= fits.ih && fits.sw <= fits.iw, `${name}: keypad fits (${Math.round(k0.y)}–${Math.round(k0.y + k0.height)} of ${vh}), no page overflow`);
  // open picker, focus search (system keyboard), simulate the keyboard shrinking the viewport and iOS scrolling the page
  await page.locator('[data-active="1"] [data-testid=code]').tap(); await page.waitForTimeout(300);
  await page.locator('[data-testid=search]').tap();
  const vp = page.viewportSize();
  await page.setViewportSize({ width: vp.width, height: Math.round(vp.height * 0.55) });
  await page.evaluate(() => { document.documentElement.style.height = '200%'; window.scrollTo(0, 180); });
  await page.waitForTimeout(150);
  const pk = await box(page, '#picker');
  const vvh = await page.evaluate(() => visualViewport.height);
  ok(pk && pk.height <= vvh + 1, `${name}: picker fits the visible area above the keyboard (${Math.round(pk.height)} ≤ ${Math.round(vvh)})`);
  await page.evaluate(() => { document.documentElement.style.height = ''; });
  await page.locator('[data-testid=q]').evaluate((el) => el.blur());
  await page.setViewportSize(vp);
  await page.locator('#picker button').first().tap(); await page.waitForTimeout(400);
  const h1 = await box(page, '[data-testid=others]'), k1 = await box(page, '.keypad'), c1 = await box(page, '[data-testid=edit]');
  const sy = await page.evaluate(() => [scrollX, scrollY, document.scrollingElement.scrollTop]);
  const same = (a, b) => Math.abs(a.y - b.y) < 1 && Math.abs(a.height - b.height) < 1;
  ok(same(h0, h1) && same(k0, k1) && same(c0, c1) && sy.every((v) => v === 0), `${name}: layout returns after keyboard (scroll ${sy}, list y ${Math.round(h0.y)}→${Math.round(h1.y)}, keypad y ${Math.round(k0.y)}→${Math.round(k1.y)})`);
  ok(errs.length === 0, `${name}: no JS errors ${errs.join(' ; ')}`);
  await ctx.close();
  return { c0, k0: g0 };
}
await layoutCheck('Safari 393×852', {});
const sa = await layoutCheck('standalone + safe areas', {}, async (page, cdp) => {
  await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'display-mode', value: 'standalone' }] }).catch(() => {});
  const r = await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 59, bottom: 34, left: 0, right: 0 } }).then(() => true).catch(() => false);
  await page.evaluate(() => document.body.offsetHeight);
  console.log('     standalone media:', await page.evaluate(() => matchMedia('(display-mode: standalone)').matches), '· safe-area override:', r);
});
ok(sa.c0.y >= 59 && sa.k0.y + sa.k0.height <= 852 - 34 + 1, `safe areas respected: nav bar y ${Math.round(sa.c0.y)} ≥ 59, keypad ends ${Math.round(sa.k0.y + sa.k0.height)} ≤ 818`);
await layoutCheck('in-app WebView 360×640', { viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, userAgent: IPHONE.userAgent + ' Instagram 300.0' });
await layoutCheck('small WebView 320×568', { viewport: { width: 320, height: 568 }, deviceScaleFactor: 2 });
{
  // five rows on a short screen: list scrolls, keypad keeps its size
  const { ctx, page } = await open({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 2 });
  for (const c of ['JPY', 'CHF']) await page.evaluate((c) => window.__cx.addRow(c), c);
  await page.waitForTimeout(150);
  const k = await box(page, '.keypad'), o = await box(page, '[data-testid=others]');
  ok(k.height >= 230 && o.y + o.height <= k.y + 1, `5 rows on 360×640: list ${Math.round(o.height)} px scrolls, keypad ${Math.round(k.height)} px`);
  await ctx.close();
}

// 7. Screenshots
if (SHOTS) {
  mkdirSync(SHOTS, { recursive: true });
  for (const scheme of ['light', 'dark']) {
    const { ctx, page } = await open({ colorScheme: scheme, locale: 'en-US' }, null); // real rates
    await page.evaluate(() => { const a = window.__cx; a.prefs.rows = ['USD', 'EUR', 'GBP', 'TRY']; a.prefs.active = 0; a.prefs.input = '1250'; });
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${SHOTS}main-${scheme}.png` });
    const g = await box(page, '[data-row="GBP"]');
    await drag(page, 330, g.y + g.height / 2, 250, g.y + g.height / 2);
    await page.screenshot({ path: `${SHOTS}swipe-${scheme}.png` });
    await page.locator('[data-row="GBP"] [data-testid=amount]').tap(); await page.waitForTimeout(300);
    await page.locator('[data-testid=edit]').tap(); await page.waitForTimeout(300);
    await page.screenshot({ path: `${SHOTS}edit-${scheme}.png` });
    await page.locator('[data-testid=edit]').tap(); await page.waitForTimeout(300);
    await page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 10000 }).catch(() => {});
    await ctx.setOffline(true); await page.reload(); await page.waitForFunction(() => window.__ready); await page.waitForTimeout(300);
    await page.screenshot({ path: `${SHOTS}offline-${scheme}.png` });
    await ctx.setOffline(false);
    await page.locator('[data-row="EUR"] [data-testid=code]').tap(); await page.waitForTimeout(450);
    await page.screenshot({ path: `${SHOTS}picker-${scheme}.png` });
    await page.locator('#picker button').first().tap(); await page.waitForTimeout(350);
    await page.locator('[data-testid=settings]').tap(); await page.waitForTimeout(450);
    await page.screenshot({ path: `${SHOTS}settings-${scheme}.png` });
    await page.locator('#settings .scroll').evaluate((el) => (el.scrollTop = el.scrollHeight));
    await page.waitForTimeout(150);
    await page.screenshot({ path: `${SHOTS}about-${scheme}.png` });
    await ctx.close();
  }
}

await browser.close();
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);
