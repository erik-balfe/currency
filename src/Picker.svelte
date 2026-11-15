<script lang="ts">
  import { onMount } from 'svelte';
  import { app } from './lib/state.svelte';
  import { t } from './lib/i18n.svelte';
  import { tap } from './lib/touch';
  import Flag from './Flag.svelte';

  const row = app.pickerRow; // -1 = add
  const current = row >= 0 ? app.rows[row] : '';
  let query = $state('');
  let open = $state(false);
  let list: HTMLDivElement;
  let sbox: HTMLDivElement;
  let input: HTMLInputElement;
  const items = $derived(app.list(query));

  onMount(() => {
    // The search field sits above the list, scrolled out of view: pull down or tap Search.
    list.scrollTop = sbox.offsetHeight;
    requestAnimationFrame(() => (open = true));
  });
  function close() { input?.blur(); open = false; setTimeout(() => (app.overlay = 'none'), 220); }
  function pick(c: string) {
    if (row >= 0) app.setCode(row, c); else app.addRow(c);
    close();
  }
  function search() { list.scrollTop = 0; input.focus(); }
</script>

<div class="fixed inset-0 z-10 bg-black/30 transition-opacity duration-200 {open ? 'opacity-100' : 'opacity-0'}" role="presentation" onpointerdown={close}></div>
<div class="fixed left-0 right-0 z-20 bg-sheet flex flex-col safe-x rounded-t-[14px] shadow-2xl transition-transform duration-[250ms] ease-[cubic-bezier(.2,.8,.2,1)] {open ? 'translate-y-0' : 'translate-y-full'}"
  style="top: calc(var(--vvt, 0px) + env(safe-area-inset-top) + 10px); height: calc(var(--vvh, 100%) - env(safe-area-inset-top) - 10px)" id="picker" role="dialog" aria-modal="true" aria-label={t('Currency')}>
  <div class="w-9 h-[5px] rounded-full bg-line mx-auto mt-1.5 flex-none"></div>
  <div class="h-[50px] flex items-center justify-between px-2 flex-none">
    <button class="press h-11 px-3 rounded-xl text-acc font-semibold" use:tap={{ fn: close }}>{t('Cancel')}</button>
    <b class="text-[17px]">{current || t('Add currency')}</b>
    <button class="press h-11 px-3 rounded-xl text-acc font-semibold" data-testid="search" use:tap={{ fn: search }}>{t('Search')}</button>
  </div>
  <div class="scroll flex-1 min-h-0" bind:this={list} style="padding-bottom: env(safe-area-inset-bottom)">
    <div class="px-4 pt-1.5 pb-2.5" bind:this={sbox}>
      <input class="field" bind:this={input} bind:value={query} type="search" enterkeyhint="search" placeholder={t('Code or name')}
        autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" data-testid="q" />
    </div>
    {#if row >= 0 && app.rows.length > 2 && !query}
      <button class="press mx-5 mb-2 h-11 w-[calc(100%-40px)] rounded-xl bg-key text-danger font-semibold" data-testid="remove"
        use:tap={{ fn: () => { app.removeRow(row); close(); } }}>{t('Remove {c} from the list', { c: current })}</button>
    {/if}
    {#each items as x (x.code)}
      <div class="press flex items-center gap-3 h-[58px] px-5 border-b border-line" data-c={x.code} role="button" tabindex="0" use:tap={{ fn: () => pick(x.code) }}>
        <Flag code={x.code} size={28} />
        <span class="font-bold w-[46px]">{x.code}</span>
        <span class="flex-1 min-w-0"><span class="block truncate text-[15px]">{x.name}</span><span class="block truncate text-[12px] text-mut">{x.alt}</span></span>
        {#if x.code === current}<span class="text-acc font-bold">✓</span>{/if}
      </div>
    {:else}
      <div class="text-center text-mut text-sm py-6">{t('No matches')}</div>
    {/each}
  </div>
</div>
