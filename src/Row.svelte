<script lang="ts">
  import { flushSync } from 'svelte';
  import { app, haptic } from './lib/state.svelte';
  import { t, L } from './lib/i18n.svelte';
  import { currencyName } from './lib/currencies';
  import { tap, fit } from './lib/touch';
  import Flag from './Flag.svelte';

  let { i, code, onpick, ondragstart }: { i: number; code: string; onpick: (i: number) => void; ondragstart: (i: number, e: PointerEvent) => void } = $props();

  const act = $derived(i === app.active);
  const text = $derived(app.display(i));
  const canDelete = $derived(app.rows.length > 2);
  const ACTION = 88; // width of the trailing Delete button

  // ---- iOS-style swipe actions: short swipe reveals Delete, full swipe deletes ----
  let x = $state(0);
  let dragging = $state(false);
  let leaving = $state(false);
  let wrap: HTMLDivElement;
  let sx = 0, sy = 0, base = 0, pid = -1, mode: 'idle' | 'pending' | 'h' | 'v' = 'idle', width = 0;
  const EDGE = 20, SLOP = 30;

  $effect(() => { if (app.openRow !== code && !dragging && x !== 0) x = 0; });
  $effect(() => { if (app.editing) { x = 0; } });

  function down(e: PointerEvent) {
    if (e.button > 0 || app.editing) return;
    const inActions = (e.target as Element).closest('[data-actions]');
    if (app.openRow === code && x !== 0 && !inActions) {
      // Tap on an open row closes it and does nothing else.
      e.stopPropagation(); e.preventDefault();
      mode = 'idle'; app.openRow = ''; x = 0;
      return;
    }
    if (inActions) return;
    if (app.openRow && app.openRow !== code) app.openRow = '';
    if (e.clientX < EDGE || e.clientX > innerWidth - EDGE) { mode = 'idle'; return; } // leave edges to system gestures
    sx = e.clientX; sy = e.clientY; base = x; pid = e.pointerId; mode = 'pending'; width = wrap.clientWidth;
  }
  function move(e: PointerEvent) {
    if (e.pointerId !== pid || mode === 'idle' || mode === 'v') return;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (mode === 'pending') {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { mode = 'v'; return; }
      if (Math.abs(dx) < SLOP || Math.abs(dx) < 2 * Math.abs(dy)) return; // ~27° cone
      mode = 'h'; dragging = true;
      try { wrap.setPointerCapture(pid); } catch {}
    }
    let nx = Math.min(0, base + dx);
    if (!canDelete) nx = Math.max(nx, -ACTION) * 0.5; // rubber band, no full swipe
    x = nx;
  }
  function up(e: PointerEvent) {
    if (e.pointerId !== pid) return;
    const was = mode;
    mode = 'idle'; pid = -1;
    if (was !== 'h') return;
    dragging = false;
    if (canDelete && x < -width * 0.55) {
      haptic(15);
      leaving = true; x = -width;
      setTimeout(() => { app.openRow = ''; app.removeWithUndo(app.rows.indexOf(code)); }, 180);
    } else if (canDelete && x < -ACTION * 0.5) {
      x = -ACTION; app.openRow = code;
    } else {
      if (!canDelete && x < -20) app.say(t('At least 2 currencies'));
      x = 0; app.openRow = '';
    }
  }
  function cancel() { if (mode === 'h') { dragging = false; x = 0; } mode = 'idle'; pid = -1; }
  function del() { app.openRow = ''; x = 0; app.removeWithUndo(app.rows.indexOf(code)); }
  // In Edit mode ⊖ reveals Delete, like Mail and Reminders.
  function minus() { if (!canDelete) { app.say(t('At least 2 currencies')); return; } x = x ? 0 : -ACTION; app.openRow = x ? code : ''; }
  // Native listener: Svelte's delegated onpointerdown would never see events stopped by the row's tap handler.
  function grab(node: HTMLElement) {
    const h = (e: PointerEvent) => { e.stopPropagation(); e.preventDefault(); ondragstart(i, e); };
    node.addEventListener('pointerdown', h);
    return { destroy: () => node.removeEventListener('pointerdown', h) };
  }
  const full = $derived(canDelete && x < -width * 0.55);
</script>

<div class="relative overflow-hidden rounded-2xl" style="touch-action: pan-y" role="group" bind:this={wrap} data-row={code} data-active={act ? '1' : '0'}
  onpointerdowncapture={down} onpointermove={move} onpointerup={up} onpointercancel={cancel}>
  {#if x < 0}
    <div class="absolute inset-y-0 right-0 flex justify-end bg-[var(--destructive)]" style="width: {Math.max(-x, ACTION)}px" data-actions>
      <button class="h-full text-white font-semibold text-[15px] transition-[width] duration-150" style="width: {full ? Math.max(-x, ACTION) : ACTION}px"
        data-testid="delete" use:tap={{ fn: del }}>{t('Delete')}</button>
    </div>
  {/if}
  <div class="relative flex items-center bg-bg {act ? 'h-[84px]' : 'h-[58px]'} {dragging ? '' : 'transition-[transform,height] duration-200 ease-out'} {leaving ? 'opacity-0' : ''}"
    style="transform: translateX({x}px)" role="button" tabindex="0" data-content
    aria-label="{currencyName(code, L.lang)}, {text}" aria-pressed={act}
    use:tap={{ fn: () => { if (!app.editing) app.setActive(i); }, long: () => { if (act && !app.editing) { app.overlay = 'paste'; flushSync(); } } }}>
    <div class="absolute inset-0 rounded-2xl pointer-events-none transition-opacity duration-200 {act ? 'opacity-100' : 'opacity-0'}" style="background: color-mix(in srgb, var(--acc) 9%, transparent); box-shadow: inset 3px 0 0 var(--acc)"></div>
    {#if app.editing}
      <button class="relative grid place-items-center w-10 h-11 ml-1 flex-none" aria-label={t('Delete')} data-testid="minus" use:tap={{ fn: minus }}>
        <span class="grid place-items-center w-[22px] h-[22px] rounded-full bg-[var(--destructive)] text-white text-[17px] leading-none font-bold {canDelete ? '' : 'opacity-30'}">−</span>
      </button>
    {/if}
    <button class="press relative flex items-center gap-2.5 h-[50px] pl-2 pr-2 rounded-xl min-w-0 flex-none" aria-label={t('Change currency')} data-testid="code"
      use:tap={{ fn: () => !app.editing && onpick(i) }}>
      <Flag {code} size={act ? 32 : 28} />
      <span class="flex flex-col items-start leading-tight">
        <span class="font-semibold {act ? 'text-[18px]' : 'text-[16px]'}">{code}</span>
        {#if act}<span class="text-[12px] text-mut max-w-[110px] truncate">{currencyName(code, L.lang)}</span>{/if}
      </span>
    </button>
    <div class="relative flex-1 min-w-0 text-right num overflow-hidden pr-1 {act ? 'font-bold tracking-tight' : 'font-medium'} {act && !app.prefs.input ? 'text-mut' : ''}"
      data-text data-testid="amount" class:clearing={act && app.clearing} use:fit={{ text, max: act ? 40 : 22, min: act ? 20 : 14 }}>
      {#if app.isManual(i)}<span class="text-[11px] text-mut align-middle mr-1.5 font-normal">{t('manual')}</span>{/if}{text}{#if act}<span class="caret" aria-hidden="true"></span>{/if}
    </div>
    {#if app.editing}
      <div class="relative grid place-items-center w-11 h-full flex-none text-mut cursor-grab" style="touch-action: none" aria-label={t('Reorder')} data-testid="handle"
        role="button" tabindex="-1" use:grab>
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M5 8h14M5 12h14M5 16h14"/></svg>
      </div>
    {:else}
      <button class="press relative grid place-items-center w-10 h-[46px] rounded-[10px] text-mut flex-none" aria-label="{t('Copy')} {code}" data-copy={code}
        use:tap={{ fn: () => app.copy(i) }}>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/></svg>
      </button>
    {/if}
  </div>
</div>

<style>
  .clearing { animation: slide-out 200ms ease-in forwards; }
  @keyframes slide-out { to { transform: translateX(-48px); opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .clearing { animation: none; } }
</style>
