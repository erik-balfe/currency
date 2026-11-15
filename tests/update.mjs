// Checks that a running install picks up a new deploy: old SW cache → new SW cache and new build.
// Usage: node tests/update.mjs <url> before   (opens and caches the current build, keeps a profile)
//        node tests/update.mjs <url> after    (same profile: reopen, expect the new build)
import { chromium } from 'playwright';
const [url, phase] = process.argv.slice(2);
const dir = '/tmp/cx-update-profile';
const ctx = await chromium.launchPersistentContext(dir, { ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}), headless: true, viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true,
  ...(process.env.PROXY ? { proxy: { server: process.env.PROXY } } : {}) });
const page = ctx.pages()[0] || (await ctx.newPage());
await page.goto(url); await page.waitForFunction(() => window.__ready);
await page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 15000 });
const info = async () => page.evaluate(async () => ({ caches: await caches.keys(), sw: navigator.serviceWorker.controller?.scriptURL, rows: window.__cx.prefs.rows.join(), edit: !!document.querySelector('[data-testid=edit]') }));
if (phase === 'before') {
  await page.evaluate(() => { window.__cx.prefs.rows = ['USD', 'EUR', 'TRY']; });
  await page.waitForTimeout(300);
  console.log('before', JSON.stringify(await info()));
} else {
  // Like reopening the home-screen app: the page checks sw.js, the new worker installs and takes over,
  // and the app reloads quietly while hidden.
  const changed = page.waitForEvent('framenavigated', { timeout: 20000 }).catch(() => null);
  await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update(); });
  await page.waitForFunction(() => navigator.serviceWorker.controller && navigator.serviceWorker.controller.state === 'activated', null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(1500);
  await page.reload(); await page.waitForFunction(() => window.__ready);
  console.log('after', JSON.stringify(await info()));
}
await ctx.close();
