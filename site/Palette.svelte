<script lang="ts">
  import { tick } from 'svelte';
  import type { Result } from '../src/core/resolve';
  import Icon from '../src/ui/Icon.svelte';
  import { search } from './catalog';

  let palette: HTMLDivElement;
  let input: HTMLInputElement;
  let preview: HTMLDialogElement;
  let query = $state('gmail rules');
  let picked = $state<Result>();
  const matches = $derived(search(query));
  let position = $derived(matches.ambiguous ? -1 : 0);
  // Keep the first option available for a click while Enter waits for a selection.
  const result = $derived(picked ?? matches.results[Math.max(position, 0)]);

  export function focus() {
    const { top, bottom } = palette.getBoundingClientRect();
    if (top < 0 || bottom > innerHeight) palette.scrollIntoView({ block: 'center' });
    input.focus({ preventScroll: true });
    input.select();
  }

  export async function tryCommand(value: string, destination?: Result) {
    query = value;
    picked = destination;
    position = 0;
    await tick();
    focus();
  }

  function keydown(event: KeyboardEvent) {
    if (event.isComposing) return;
    if (event.key === 'Escape') input.blur();
    if (event.key === 'Enter' && result && position >= 0) {
      event.preventDefault();
      preview.showModal();
      return;
    }
    const count = matches.results.length;
    if (!count || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    const previous = event.key === 'ArrowUp';
    const next =
      position < 0 ? (previous ? count - 1 : 0) : (position + (previous ? -1 : 1) + count) % count;
    picked = undefined;
    position = next;
  }
</script>

<div class="palette" bind:this={palette}>
  <label>
    <Icon name="search" />
    <input
      bind:this={input}
      bind:value={query}
      aria-label="Try a shortcut"
      aria-describedby="hint"
      autocomplete="off"
      spellcheck="false"
      placeholder="Jump to a page…"
      onfocus={() => input.select()}
      oninput={() => (picked = undefined)}
      onkeydown={keydown}
    />
    <kbd>Alt</kbd><kbd>J</kbd>
  </label>
  <span class="sr-only" id="hint">
    Use the up and down arrows to change the result. Enter previews the address using example
    settings.
  </span>
  <button
    class="result"
    disabled={!result}
    aria-haspopup="dialog"
    onclick={() => preview.showModal()}
  >
    <span class="logo"><Icon name={result?.service ?? 'search'} /></span>
    <span class="match" aria-live="polite">
      <span>{result?.title ?? 'No shortcut found'} <small>{result?.service ?? ''}</small></span>
      <span>
        {result?.url.replace(/^https:\/\/(www\.)?/, '') ??
          'Try “yt subscriptions” or browse shortcuts below.'}
      </span>
    </span>
    {#if result && position < 0}
      <span class="sr-only">Use the arrow keys to select a result or click to preview.</span>
      <kbd aria-hidden="true">↑ ↓</kbd>
    {:else if result}
      <Icon name="enter" />
    {/if}
  </button>
</div>
<div class="examples">
  <span>Try</span>
  {#each ['spotify cancel', 'yt subscriptions', 'ci'] as command}
    <button onclick={() => tryCommand(command)}>{command}</button>
  {/each}
</div>
<dialog bind:this={preview} aria-labelledby="destination">
  <div class="destination">
    <span class="logo"><Icon name={result?.service ?? 'search'} /></span>
    <h2 id="destination"><small>{result?.service}</small>{result?.title}</h2>
  </div>
  <p class="address">
    {#each result?.url.split(/(?<=[/?&])/) ?? [] as part}{part}<wbr />{/each}
  </p>
  <p>This demo shows the address. In the extension, Enter takes you there.</p>
  <form method="dialog"><button>Close preview</button></form>
</dialog>

<style>
  .palette {
    width: 44cqw;
    margin: 2.1cqw auto 0;
    padding: 0.68cqw;
    border: 1px solid #9876ae;
    border-radius: 1.5cqw;
    background: #221c2f;
    box-shadow:
      0 1.2cqw 3.5cqw #14042066,
      0 0 0 0.36cqw #ddb4fa12;
    text-align: left;
  }
  .palette:focus-within {
    border-color: var(--gold);
    outline: 1px solid var(--gold);
  }
  label,
  .result,
  .examples {
    display: flex;
    align-items: center;
  }
  label {
    gap: 0.65em;
    padding: 0.35em 0.5em 0.6em;
    font-size: 1.25rem;
    color: var(--pale);
  }
  kbd + kbd {
    margin-left: -0.55em;
  }
  .result {
    width: 100%;
    border-radius: 0.9cqw;
    padding: 0.5em 0.7em;
    gap: 0.7em;
    text-align: left;
    color: var(--gold);
    background: #4b365f;
    font-size: 1.125rem;
  }
  .result:enabled:hover {
    background: #59406e;
  }
  .result:disabled {
    background: #342b44;
    color: #e8d8f6;
  }
  .match {
    flex: 1;
    min-width: 0;
    font-weight: 850;
  }
  .match span {
    display: block;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .match small,
  .match span + span {
    font-size: max(12px, 0.78em);
    font-weight: 600;
    color: #f0dfef;
  }
  .match small {
    margin-left: 0.3em;
  }
  .logo {
    font-size: 1.35em;
  }
  .examples {
    justify-content: center;
    gap: 1em;
    font-size: 0.9375rem;
    margin-top: 0.65em;
    color: #e8d8f6;
  }
  .examples button {
    border-bottom: 1px dotted #e2c8f76b;
  }
  .examples span {
    font: 700 1.45em Caveat;
    color: var(--gold);
  }
  dialog {
    background: #241834;
    color: #fff4ec;
    border: 1px solid #9978af;
    border-radius: 1.1em;
    padding: 1.35em;
    width: 29em;
    max-width: 92%;
    text-align: left;
    font-size: 1.125rem;
    box-shadow: 0 1em 4em #10062599;
  }
  dialog::backdrop {
    background: #100625aa;
  }
  .destination {
    display: flex;
    align-items: center;
    gap: 0.75em;
  }
  .destination .logo {
    font-size: 1.85em;
  }
  h2 {
    font-size: 1.28em;
    letter-spacing: -0.02em;
    text-wrap: balance;
    overflow-wrap: anywhere;
  }
  h2 small {
    display: block;
    font-size: 0.65em;
    color: var(--pale);
    letter-spacing: normal;
    margin-bottom: 0.25em;
  }
  p {
    margin: 1em 0;
    text-wrap: pretty;
    overflow-wrap: anywhere;
  }
  .address {
    margin-top: 1.35em;
    background: #190f27;
    padding: 0.7em 0.85em;
    border-radius: 0.65em;
    font-size: 0.93em;
    color: var(--pale);
    user-select: all;
  }
  form button {
    color: #321b3e;
    background: var(--gold);
    padding: 0.62em 1.2em;
    border-radius: 2em;
    font-size: 0.94em;
  }
  form button:hover {
    background: #ffeba8;
  }
  @media (max-width: 800px) {
    .palette {
      margin-top: 22px;
      border-radius: 14px;
      padding: 6px;
      width: min(90%, 22rem);
    }
    .result {
      border-radius: 8px;
    }
    .examples {
      flex-wrap: wrap;
      gap: 0.75em;
    }
  }
  @media (max-width: 480px) {
    label {
      font-size: 1.125rem;
    }
    .result {
      font-size: 1rem;
    }
  }
</style>
