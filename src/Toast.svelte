<script lang="ts">
  import { app } from './lib/state.svelte';
  import { tap } from './lib/touch';
  let show = $state(false);
  let timer = 0;
  const cur = $derived(app.toast);
  $effect(() => {
    const tst = app.toast;
    if (!tst) { show = false; return; }
    show = true;
    clearTimeout(timer);
    timer = window.setTimeout(() => (show = false), tst.action ? 5000 : 1500);
  });
</script>

<div class="fixed left-1/2 z-50 flex items-center gap-1 pl-4 rounded-full text-sm font-semibold whitespace-nowrap shadow-lg transition-all duration-150
  {cur?.action ? 'pr-1 py-1' : 'pr-4 py-2.5'} {show ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-2 pointer-events-none'}"
  style="top: calc(env(safe-area-inset-top) + 10px); transform: translateX(-50%); background: var(--toast-bg); color: var(--toast-fg)"
  role="status" aria-live="polite" data-testid="toast">
  <span>{cur?.msg ?? ''}</span>
  {#if cur?.action && show}
    <button class="h-8 px-3 rounded-full font-bold" style="color: var(--acc); background: color-mix(in srgb, var(--toast-fg) 12%, transparent)" data-testid="undo"
      use:tap={{ fn: () => cur.action!.fn() }}>{cur.action.label}</button>
  {/if}
</div>
