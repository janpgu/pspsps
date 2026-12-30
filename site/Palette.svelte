<script lang="ts">
  import { tick } from 'svelte';
  import type { Result } from '../src/core/resolve';
  import Icon from '../src/ui/Icon.svelte';
  import { search } from './catalog';

  let input: HTMLInputElement;
  let preview: HTMLDialogElement;
  let query = $state('gmail rules');
  let position = $state(0);
  let picked = $state<Result>();
  const matches = $derived(search(query).results);
  const result = $derived(picked ?? matches[position]);

  export function focus() {
    input.focus({ preventScroll: true });
    input.select();
  }

  export async function tryCommand(value: string, destination?: Result) {
    query = value;
    position = 0;
    picked = destination;
    await tick();
    focus();
  }

  function keydown(event: KeyboardEvent) {
    if (event.isComposing) return;
    if (event.key === 'Escape') input.blur();
    if (event.key === 'Enter' && result) {
      event.preventDefault();
      preview.showModal();
      return;
    }
    if (!matches.length || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    picked = undefined;
    position = (position + (event.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length;
  }
</script>

<div class="palette">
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
      oninput={() => {
        picked = undefined;
        position = 0;
      }}
      onkeydown={keydown}
    />
    <kbd>Alt</kbd><kbd>J</kbd>
  </label>
  <span class="sr-only" id="hint">
    Use the up and down arrows to change the result. Enter previews the address using example
    settings.
  </span>
  <button class="result" disabled={!result} onclick={() => preview.showModal()}>
    <span class="logo"><Icon name={result?.service ?? 'search'} /></span>
    <span class="match" aria-live="polite">
      <span>{result?.title ?? 'No shortcut found'} <small>{result?.service ?? ''}</small></span>
      <span>
        {result?.url.replace(/^https:\/\/(www\.)?/, '') ??
          'Try “yt subscriptions” or browse shortcuts below.'}
      </span>
    </span>
    <Icon name="enter" />
  </button>
</div>
<div class="examples">
  <span>Try</span>
  {#each ['spotify cancel', 'yt subscriptions', 'ci'] as command}
    <button onclick={() => tryCommand(command)}>{command}</button>
  {/each}
</div>
<dialog bind:this={preview} aria-labelledby="destination">
  <h2 id="destination">{result?.service} · {result?.title}</h2>
  <p>{result?.url}</p>
  <p>This demo uses example settings. In Chrome, pressing Enter opens the page.</p>
  <form method="dialog"><button>Close preview</button></form>
</dialog>

<style>
  .palette {
    width: clamp(310px, 43cqw, 39rem);
    max-width: 92%;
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
    font-size: max(16px, 1.85cqw);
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
    font-size: max(14px, 1.65cqw);
  }
  .result:hover {
    background: #59406e;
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
    font-size: max(13px, 1.45cqw);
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
    border-radius: 18px;
    padding: 24px;
    width: min(90%, 30rem);
    text-align: left;
    font-size: 1rem;
  }
  dialog::backdrop {
    background: #100625aa;
  }
  h2 {
    font-size: 1.25rem;
  }
  p {
    margin: 1em 0;
    overflow-wrap: anywhere;
  }
  p:first-of-type,
  form button {
    color: var(--gold);
  }
  @media (max-width: 800px) {
    .palette {
      margin-top: 22px;
      border-radius: 14px;
      padding: 6px;
      width: min(90%, 360px);
    }
    .result {
      border-radius: 8px;
    }
    .examples {
      gap: 0.75em;
    }
  }
</style>
