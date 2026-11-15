<script lang="ts">
  import { flagEmoji, flagsSupported } from './lib/currencies';
  let { code, size = 28 }: { code: string; size?: number } = $props();
  const emoji = $derived(flagsSupported() ? flagEmoji(code) : null);
</script>

{#if emoji}
  <span class="inline-block leading-none flex-none text-center" style="font-size: {size}px; width: {Math.round(size * 1.25)}px" data-flag={code} aria-hidden="true">{emoji}</span>
{:else}
  <span class="inline-grid place-items-center flex-none rounded-md bg-key2 text-mut font-bold tracking-tight leading-none"
    style="width: {Math.round(size * 1.25)}px; height: {Math.round(size * 0.86)}px; font-size: {Math.max(9, Math.round(size * 0.36))}px" data-flag={code} data-badge aria-hidden="true">{code}</span>
{/if}
