# Currency

A small currency converter for phones. Type once, see the amount in all your currencies.

- **Works offline.** The app and the last downloaded rates are stored on the device. Without a connection it shows the saved rates and their date. A snapshot of rates is built into the app for the very first launch.
- **Collects nothing, sends nothing.** No accounts, analytics, ads or cookies. The only network requests download exchange rates from the source selected in Settings → Rates.
- **Fast input.** Whole numbers by default; decimals appear only when you type the decimal point. Every key recalculates all rows.
- **2–5 currencies** on screen, each with its flag. Tap a row to type into it; the rows stay in place and the active one is highlighted.
- **iOS-style editing.** Swipe a row left for Delete (a full swipe deletes, with Undo), **Edit** to delete with ⊖ or drag ≡ to reorder, **+ Add currency** opens the list. At least two currencies stay on screen.
- **Calculator keypad:** 7 8 9 / 4 5 6 / 1 2 3 / . 0 ⌫, tap ⌫ to delete a digit; touch and hold it, or swipe left from it, to clear the amount.
- The currency list puts the ones you pick most often and most recently first; search (by code, English or Russian name) is above the list.
- **One-tap copy** of any amount. Touch and hold the active amount to paste a number (formats like `1 234,50`, `1,234.50`, `€100` are understood).

## Exchange rates

| Source | Notes |
| --- | --- |
| [fawazahmed0/exchange-api](https://github.com/fawazahmed0/exchange-api) via jsDelivr | default, free, no key, updated daily |
| the same data on `currency-api.pages.dev` | mirror, used if jsDelivr fails |
| [open.er-api.com](https://www.exchangerate-api.com/docs/free) | fallback, free, no key |

Settings → Rates: update interval (6 h to 7 days, or manual), source (Automatic tries them in the order above, or pick one, or a custom URL returning the same JSON format), manual rate for a pair, and **Update now**. Rates are reference rates, not for trading.

## What is stored on the device

`localStorage` of this site only: visible currencies and their order, the active currency and amount, settings, recently picked currencies, and the last downloaded rates. Settings → Data can export all of it as JSON or delete it. The service worker caches the app files.

## Install

- **iPhone / iPad:** open the link in Safari → Share → **Add to Home Screen**.
- **Android:** open in Chrome → menu → **Install app** (or **Add to Home screen**).

## Development

```sh
npm install
npm run build        # snapshot rates → vite build → dist/ with sw.js; fails if the bundle budget is exceeded
npm run check        # svelte-check
node tests/serve.mjs dist 8818 &
npm test             # Playwright, iPhone emulation (CHROME=/path/to/chrome to use a system browser)
```

Svelte 5, Tailwind CSS 4, Vite. The output in `dist/` is static and can be hosted anywhere over HTTPS; all paths are relative, so it also works from a subpath. `.github/workflows/pages.yml` builds and deploys it to GitHub Pages on every push to `main`.

## License

MIT, see [LICENSE](LICENSE).
