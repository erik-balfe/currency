<script lang="ts">
  import { flushSync } from 'svelte';
  import { app } from './lib/state.svelte';
  import { t } from './lib/i18n.svelte';
    import { key, tap, backKey } from './lib/touch';
  import Row from './Row.svelte';
  import Picker from './Picker.svelte';
  import Settings from './Settings.svelte';
  import Paste from './Paste.svelte';
  import Toast from './Toast.svelte';
  import { L } from './lib/i18n.svelte';

  // Theme, selection and status-bar colour follow settings.
  const media = matchMedia('(prefers-color-scheme: dark)');
  let sysDark = $state(media.matches);
  media.addEventListener?.('change', () => (sysDark = media.matches));
  $effect(() => {
    const root = document.documentElement;
    const th = app.prefs.theme;
    if (th === 'auto') root.removeAttribute('data-theme'); else root.dataset.theme = th;
    root.dataset.select = app.prefs.select ? '1' : '0';
    const dark = th === 'dark' || (th === 'auto' && sysDark);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#000000' : '#ffffff');
  });

  const status = $derived(
    app.loading && app.rates.fetchedAt === 0 ? t('Updating…')
    : app.offline ? t('Offline · rates {d}', { d: app.dateLabel() })
    : t('Rates {d}', { d: app.dateLabel() })
  );
  const decLabel = $derived(app.fmt.dec);
  // Rates that could not be refreshed and are several days old are shown in the warning colour.
  const oldRates = $derived(app.failed && Date.now() - Date.parse(app.rates.date + 'T00:00:00Z') > 3 * 864e5);

  function openPicker(i: number) { app.pickerRow = i; app.overlay = 'picker'; }
  // iPhone Calculator order: 7 8 9 / 4 5 6 / 1 2 3 / . 0 ⌫ — twelve equal keys.
  const KEYS = ['7', '8', '9', '4', '5', '6', '1', '2', '3', '.', '0', 'back'];

  // Edit mode: drag the ≡ handle to reorder (rows follow the finger, like Reminders).
  let list: HTMLDivElement;
  function dragStart(i: number, e: PointerEvent) {
    let from = i;
    const code = app.rows[i];
    const el = () => list.querySelector<HTMLElement>(`[data-row="${code}"]`)!.parentElement as HTMLElement;
    const startY = e.clientY;
    const startTop = el().offsetTop;
    el().style.zIndex = '5';
    el().style.transition = 'none';
    const mv = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      const node = el();
      const y = startTop + (ev.clientY - startY);
      const mid = y + node.offsetHeight / 2;
      const items = [...list.querySelectorAll<HTMLElement>('[data-slot]')];
      let to = 0;
      items.forEach((it, k) => { if (k !== from && it.offsetTop + it.offsetHeight / 2 < mid) to++; });
      if (to !== from) { app.moveTo(from, to); from = to; flushSync(); }
      node.style.transform = `translateY(${y - el().offsetTop}px)`;
    };
    const end = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      removeEventListener('pointermove', mv); removeEventListener('pointerup', end); removeEventListener('pointercancel', end);
      const node = el();
      node.style.transition = 'transform .15s'; node.style.transform = ''; node.style.zIndex = '';
    };
    addEventListener('pointermove', mv); addEventListener('pointerup', end); addEventListener('pointercancel', end);
  }

  // Hardware keyboard and Cmd/Ctrl+V when no field is focused.
  function onKey(e: KeyboardEvent) {
    if (app.overlay !== 'none' || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key;
    if (/^\d$/.test(k)) app.press(k);
    else if (k === '.' || k === ',') app.press('.');
    else if (k === 'Backspace') app.press('back');
    else if (k === 'Escape' || k === 'Delete') app.clearAll(false);
    else return;
    e.preventDefault();
  }
  function onPaste(e: ClipboardEvent) {
    if (app.overlay !== 'none') return;
    const txt = e.clipboardData?.getData('text');
    if (txt) { e.preventDefault(); app.paste(txt); }
  }
</script>

<svelte:window onkeydown={onKey} onpaste={onPaste} />

<main class="fixed inset-0 flex flex-col safe-x" style="padding-top: env(safe-area-inset-top)">
  <!-- Navigation bar: Edit · rates status · Settings -->
  <header class="flex-none flex items-center justify-between h-12 px-2">
    <button class="press h-10 px-3 rounded-xl text-acc font-semibold text-[16px] min-w-[72px] text-left" data-testid="edit"
      use:tap={{ fn: () => { app.editing = !app.editing; app.openRow = ''; } }}>{app.editing ? t('Done') : t('Edit')}</button>
    <span class="text-[12px] text-mut truncate {app.offline || oldRates ? '!text-warn' : ''}" data-testid="status" role="status">{#if app.loading}<span class="inline-block w-1.5 h-1.5 rounded-full bg-acc animate-pulse mr-1.5 align-middle"></span>{/if}{status}</span>
    <span class="min-w-[72px] flex justify-end">
      <button class="press grid place-items-center w-10 h-10 rounded-full text-mut" aria-label={t('Settings')} data-testid="settings"
        use:tap={{ fn: () => (app.overlay = 'settings') }}>
        <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>
      </button>
    </span>
  </header>

  <!-- Currencies stay in place; the active one is highlighted and larger. -->
  <div class="scroll flex-[0_1_auto] min-h-0 px-2 flex flex-col gap-1" bind:this={list} data-testid="others">
    {#each app.rows as code, i (code)}
      <div class="relative" data-slot><Row {i} {code} onpick={openPicker} ondragstart={dragStart} /></div>
    {/each}
    {#if app.rows.length < 5 && !app.editing}
      <button class="press flex items-center gap-2 h-[46px] px-3 mb-1 rounded-[10px] text-acc font-semibold text-[15px] self-start" data-testid="add"
        use:tap={{ fn: () => openPicker(-1) }}><span class="text-[22px] leading-none">+</span>{t('Add currency')}</button>
    {/if}
  </div>

  <!-- Keypad: iPhone Calculator grid, 3 × 4 equal keys, fills the rest of the screen -->
  <div class="keypad flex-1 min-h-[232px] flex flex-col justify-end px-3 pt-2" style="padding-bottom: calc(env(safe-area-inset-bottom) + 10px)">
    <div class="grid grid-cols-3 grid-rows-4 gap-2 h-full max-h-[400px]" data-testid="grid">
      {#each KEYS as k (k)}
        {#if k === 'back'}
          <button class="k press rounded-2xl bg-key grid place-items-center" data-k="back" aria-label={t('Backspace') + '. ' + t('Hold or swipe left to clear')} title={t('Hold or swipe left to clear')}
            use:backKey={{ del: () => app.press('back'), clear: () => app.clearAll() }}>
            <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M9 5h11v14H9l-6-7z"/><path d="M12.5 9.5l5 5m0-5l-5 5"/></svg>
          </button>
        {:else}
          <button class="k press rounded-2xl bg-key text-[30px] grid place-items-center" data-k={k} use:key={{ fn: () => app.press(k) }}>{k === '.' ? decLabel : k}</button>
        {/if}
      {/each}
    </div>
  </div>
</main>

{#if app.overlay === 'picker'}<Picker />{/if}
{#if app.overlay === 'settings'}<Settings />{/if}
{#if app.overlay === 'paste'}<Paste />{/if}
<Toast />

<style>
  :global(.k.down) { background-color: var(--key2); scale: .95; }
  /* hold/swipe threshold reached on ⌫ */
  :global(.k.armed) { background-color: color-mix(in srgb, var(--acc) 22%, var(--key)); color: var(--acc); scale: .95; }
</style>
