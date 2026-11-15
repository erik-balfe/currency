<script lang="ts">
  import { onMount } from 'svelte';
  import { app } from './lib/state.svelte';
  import { t } from './lib/i18n.svelte';
  import { tap } from './lib/touch';
  let value = $state('');
  let input: HTMLInputElement;
  // Focus inside the long-press gesture (mount happens synchronously on pointerup).
  onMount(() => input.focus());
  const close = () => { input?.blur(); app.overlay = 'none'; };
  const use = (txt: string) => { if (app.paste(txt)) close(); };
  function onpaste(e: ClipboardEvent) { e.preventDefault(); use(e.clipboardData?.getData('text') || ''); }
</script>

<div class="fixed inset-x-0 z-30 bg-black/35 flex justify-center items-start" style="top: var(--vvt, 0px); height: var(--vvh, 100%); padding-top: calc(env(safe-area-inset-top) + 80px)"
  role="presentation" onpointerdown={(e) => { if (e.target === e.currentTarget) close(); }}>
  <div class="w-[min(340px,90vw)] bg-sheet rounded-2xl p-4 shadow-2xl" role="dialog" aria-modal="true" aria-label={t('Paste a number')}>
    <div class="font-semibold mb-2.5">{t('Paste a number')}</div>
    <input class="field" bind:this={input} bind:value inputmode="decimal" autocomplete="off" placeholder={t('Touch and hold, then Paste')}
      {onpaste} onkeydown={(e) => e.key === 'Enter' && use(value)} data-testid="paste-in" />
    <div class="flex justify-end gap-2 mt-3">
      <button class="press h-10 px-4 rounded-xl font-semibold" use:tap={{ fn: close }}>{t('Cancel')}</button>
      <button class="h-10 px-4 rounded-xl font-semibold bg-acc text-[var(--on-acc)]" use:tap={{ fn: () => use(value) }}>{t('Use')}</button>
    </div>
  </div>
</div>
