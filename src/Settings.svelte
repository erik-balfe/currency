<script lang="ts">
  import { onMount } from 'svelte';
  import { app } from './lib/state.svelte';
  import { t, L } from './lib/i18n.svelte';
  import { tap } from './lib/touch';
  import Flag from './Flag.svelte';
  import { currencyName } from './lib/currencies';
  import { PROVIDERS } from './lib/rates';
  import { FORMATS, applyFmt, localeFmt } from './lib/num';

  let open = $state(false);
  let confirmReset = $state(false);
  let ovFrom = $state(app.rows[0]);
  let ovTo = $state(app.rows[1]);
  let ovRate = $state('');
  let customUrl = $state(app.prefs.customUrl);
  onMount(() => requestAnimationFrame(() => (open = true)));
  function close() { (document.activeElement as HTMLElement)?.blur?.(); open = false; setTimeout(() => (app.overlay = 'none'), 220); }

  const P = app.prefs;
  const intervals: [number, string][] = [[6, '6 hours'], [12, '12 hours'], [24, '24 hours'], [168, '7 days'], [0, 'Manually']];
  const sample = (f: { group: string; dec: string }) => applyFmt('1234567.89', f);
  const formats = $derived([
    ['thin', sample(FORMATS.thin)], ['comma', sample(FORMATS.comma)], ['dotc', sample(FORMATS.dotc)], ['spacec', sample(FORMATS.spacec)],
    ['apos', sample(FORMATS.apos)], ['plain', sample(FORMATS.plain)], ['locale', t('Device format') + ' · ' + sample(localeFmt(navigator.language))],
  ] as [string, string][]);
  const market = $derived(app.convert(1, ovFrom, ovTo));
  const sourceName = (s: string) => s === 'built-in' ? t('built into the app') : s === 'custom' ? t('Custom URL') : (PROVIDERS as any)[s]?.label || s;
  const ago = $derived.by(() => {
    if (!app.rates.fetchedAt) return '';
    const m = Math.round((Date.now() - app.rates.fetchedAt) / 60000);
    const rtf = new Intl.RelativeTimeFormat(L.lang, { numeric: 'auto' });
    return m < 60 ? rtf.format(-m, 'minute') : m < 48 * 60 ? rtf.format(-Math.round(m / 60), 'hour') : rtf.format(-Math.round(m / 1440), 'day');
  });

  function addOverride() {
    const r = parseFloat(ovRate.replace(',', '.'));
    if (!(r > 0) || ovFrom === ovTo) return;
    P.overrides = [...P.overrides.filter((o) => !((o.from === ovFrom && o.to === ovTo) || (o.from === ovTo && o.to === ovFrom))), { from: ovFrom, to: ovTo, rate: r }];
    ovRate = '';
  }
  function saveUrl() { P.customUrl = customUrl.trim(); }
  function exportData() {
    const blob = new Blob([app.exportJSON()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'currency-data.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  function reset() {
    if (!confirmReset) { confirmReset = true; setTimeout(() => (confirmReset = false), 3500); return; }
    app.resetAll();
  }
</script>

{#snippet section(title: string)}<h2 class="text-[13px] uppercase tracking-wider text-mut font-semibold px-5 pt-6 pb-2">{title}</h2>{/snippet}

<div class="fixed left-0 right-0 z-20 bg-bg flex flex-col safe-x transition-transform duration-[250ms] ease-[cubic-bezier(.2,.8,.2,1)] {open ? 'translate-x-0' : 'translate-x-full'}"
  style="top: var(--vvt, 0px); height: var(--vvh, 100%); padding-top: env(safe-area-inset-top)" id="settings" role="dialog" aria-modal="true" aria-label={t('Settings')}>
  <div class="h-[54px] flex items-center justify-between px-2 flex-none border-b border-line">
    <span class="w-20"></span>
    <b class="text-[17px]">{t('Settings')}</b>
    <button class="press h-11 px-3 w-20 rounded-xl text-acc font-semibold text-right" data-testid="done" use:tap={{ fn: close }}>{t('Done')}</button>
  </div>
  <div class="scroll flex-1 min-h-0 text-[15px]" style="padding-bottom: calc(env(safe-area-inset-bottom) + 24px)">
    <!-- Rates -->
    {@render section(t('Rates'))}
    <div class="mx-4 rounded-2xl bg-key/60 divide-y divide-line">
      <div class="px-4 py-3">
        <div class="font-semibold" data-testid="rates-date">{t('Rates of {d}', { d: app.dateLabel(true) })}</div>
        <div class="text-[13px] text-mut mt-0.5">{sourceName(app.rates.source)}{ago ? ' · ' + t('checked {t}', { t: ago }) : ''}</div>
        <button class="mt-2.5 h-10 px-4 rounded-xl bg-acc text-[var(--on-acc)] font-semibold disabled:opacity-50" data-testid="refresh"
          disabled={app.loading} use:tap={{ fn: () => app.refresh(true) }}>{app.loading ? t('Updating…') : t('Update now')}</button>
      </div>
      <label class="flex items-center justify-between gap-3 px-4 h-12">
        <span>{t('Update every')}</span>
        <select class="bg-transparent text-right text-mut outline-none" bind:value={P.interval} data-testid="interval">
          {#each intervals as [h, l]}<option value={h}>{t(l)}</option>{/each}
        </select>
      </label>
      <label class="flex items-center justify-between gap-3 px-4 h-12">
        <span>{t('Source')}</span>
        <select class="bg-transparent text-right text-mut outline-none max-w-[60%]" bind:value={P.provider} data-testid="provider">
          <option value="auto">{t('Automatic')}</option>
          {#each Object.entries(PROVIDERS) as [id, p]}<option value={id}>{p.label}</option>{/each}
          <option value="custom">{t('Custom URL')}</option>
        </select>
      </label>
      {#if P.provider === 'custom'}
        <div class="px-4 py-3">
          <input class="field" type="url" inputmode="url" placeholder="https://…/usd.json" bind:value={customUrl} onchange={saveUrl} onblur={saveUrl}
            autocomplete="off" autocapitalize="off" spellcheck="false" data-testid="custom-url" />
        </div>
      {/if}
    </div>

    <h3 class="px-5 pt-5 pb-1 font-semibold">{t('Manual rates')}</h3>
    <p class="px-5 pb-2 text-[13px] text-mut">{t('Used instead of the market rate for this pair.')}</p>
    <div class="mx-4 rounded-2xl bg-key/60 divide-y divide-line">
      {#each P.overrides as o, i (o.from + o.to)}
        <div class="flex items-center justify-between px-4 h-12">
          <span class="num">1 {o.from} = {applyFmt(String(o.rate), app.fmt)} {o.to}</span>
          <button class="press w-10 h-10 rounded-xl text-mut" aria-label={t('Remove')} use:tap={{ fn: () => (P.overrides = P.overrides.filter((_, j) => j !== i)) }}>✕</button>
        </div>
      {/each}
      <div class="flex items-center gap-2 px-4 py-3">
        <span>1</span>
        <select class="field !w-auto !px-2" bind:value={ovFrom} data-testid="ov-from">{#each app.rows as c}<option value={c}>{c}</option>{/each}</select>
        <span>=</span>
        <input class="field !px-2 min-w-0 flex-1" inputmode="decimal" placeholder={app.fmt && isFinite(market) ? String(Number(market.toPrecision(5))) : ''} bind:value={ovRate} data-testid="ov-rate" />
        <select class="field !w-auto !px-2" bind:value={ovTo} data-testid="ov-to">{#each app.rows as c}<option value={c}>{c}</option>{/each}</select>
        <button class="h-11 px-3 rounded-xl bg-acc text-[var(--on-acc)] font-semibold" data-testid="ov-add" use:tap={{ fn: addOverride }}>{t('Add')}</button>
      </div>
    </div>

    <!-- Numbers -->
    {@render section(t('Numbers'))}
    <div class="mx-4 rounded-2xl bg-key/60 divide-y divide-line">
      <label class="flex items-center justify-between gap-3 px-4 h-12">
        <span>{t('Decimal places')}</span>
        <select class="bg-transparent text-right text-mut outline-none" bind:value={P.decimals} data-testid="decimals">
          <option value="auto">{t('Auto')}</option>
          {#each [0, 1, 2, 3, 4] as d}<option value={d}>{d}</option>{/each}
        </select>
      </label>
      <label class="flex items-center justify-between gap-3 px-4 h-12">
        <span>{t('Number format')}</span>
        <select class="bg-transparent text-right text-mut outline-none max-w-[60%]" bind:value={P.format} data-testid="format">
          {#each formats as [id, l]}<option value={id}>{l}</option>{/each}
        </select>
      </label>
    </div>

    <!-- Currencies -->
    {@render section(t('Currencies'))}
    <p class="px-5 pb-2 -mt-1 text-[13px] text-mut">{t('Shown on the main screen, 2 to 5.')}</p>
    <div class="mx-4 rounded-2xl bg-key/60 divide-y divide-line" data-testid="cur-list">
      {#each app.rows as c, i (c)}
        <div class="flex items-center gap-2 pl-4 pr-1 h-[52px]" data-cur={c}>
          <Flag code={c} size={22} /><b class="w-11">{c}</b>
          <span class="flex-1 truncate text-mut text-[14px]">{currencyName(c, L.lang)}</span>
          <button class="press w-9 h-10 rounded-lg disabled:opacity-25" aria-label={t('Move up')} disabled={i === 0} use:tap={{ fn: () => app.moveRow(i, -1) }}>↑</button>
          <button class="press w-9 h-10 rounded-lg disabled:opacity-25" aria-label={t('Move down')} disabled={i === app.rows.length - 1} use:tap={{ fn: () => app.moveRow(i, 1) }}>↓</button>
          <button class="press w-9 h-10 rounded-lg text-mut disabled:opacity-25" aria-label={t('Remove')} disabled={app.rows.length <= 2} use:tap={{ fn: () => app.removeRow(i) }}>✕</button>
        </div>
      {/each}
      {#if app.rows.length < 5}
        <button class="press w-full text-left px-4 h-12 text-acc font-semibold" use:tap={{ fn: () => { app.pickerRow = -1; app.overlay = 'picker'; } }}>+ {t('Add currency')}</button>
      {/if}
    </div>
    <button class="press mx-4 mt-2 px-4 h-11 rounded-xl text-acc font-semibold" data-testid="reset-fr" use:tap={{ fn: () => app.resetFrecency() }}>{t('Reset frequent currencies')}</button>

    <!-- Appearance -->
    {@render section(t('Appearance'))}
    <div class="mx-4 rounded-2xl bg-key/60 divide-y divide-line">
      <div class="px-4 py-3">
        <div class="mb-2">{t('Theme')}</div>
        <div class="seg" data-testid="theme">
          {#each [['auto', 'System'], ['light', 'Light'], ['dark', 'Dark']] as [v, l]}<button class:on={P.theme === v} data-v={v} use:tap={{ fn: () => (P.theme = v as any) }}>{t(l)}</button>{/each}
        </div>
      </div>
      <div class="px-4 py-3">
        <div class="mb-2">{t('Language')}</div>
        <div class="seg" data-testid="lang">
          {#each [['auto', t('Auto')], ['en', 'English'], ['ru', 'Русский']] as [v, l]}<button class:on={P.lang === v} data-v={v} use:tap={{ fn: () => (P.lang = v as any) }}>{l}</button>{/each}
        </div>
      </div>
      <label class="flex items-center justify-between px-4 h-12">
        <span>{t('Allow text selection')}</span>
        <input type="checkbox" class="w-5 h-5 accent-[var(--acc)]" bind:checked={P.select} data-testid="select" />
      </label>
    </div>

    <!-- Data -->
    {@render section(t('Data'))}
    <div class="mx-4 rounded-2xl bg-key/60 divide-y divide-line">
      <button class="press w-full text-left px-4 h-12" data-testid="export" use:tap={{ fn: exportData }}>{t('Export data')}</button>
      <button class="press w-full text-left px-4 h-12 text-danger font-medium" data-testid="reset-all" use:tap={{ fn: reset }}>{confirmReset ? t('Tap again to delete everything') : t('Reset all data')}</button>
    </div>

    <!-- About -->
    {@render section(t('About'))}
    <div class="mx-4 rounded-2xl bg-key/60 px-4 py-3 space-y-2.5 text-[14px] leading-snug" data-testid="about" data-text>
      <p>{t('Works offline and converts as you type.')}</p>
      <p>{t('Nothing is collected or sent. The only network requests download exchange rates from the source selected in Rates.')}</p>
      <p>{t('Rates are daily reference rates from the free fawazahmed0 currency-api (jsDelivr, mirror on currency-api.pages.dev), with open.er-api.com as a fallback. For reference, not for trading.')}</p>
      <p>{t('Stored only on this device: your currencies, settings, recently used currencies and the last downloaded rates. Data → Reset all data removes everything.')}</p>
      <p>{t('Install on iPhone: open in Safari, tap Share, then Add to Home Screen. On Android: Chrome menu, then Install app.')}</p>
      <p class="text-mut text-[13px]">{t('Version {v}', { v: __APP_VERSION__ })} · {__APP_BUILD__}</p>
    </div>
  </div>
</div>
