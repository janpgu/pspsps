<script lang="ts">
  import { onMount } from 'svelte';
  import { githubUsername } from '../core/urls';
  let { username, busy, save }: { username: string; busy: boolean; save: (value: string) => void } =
    $props();
  let value = $derived(username);
  let input: HTMLInputElement;
  const handle = $derived.by(() => {
    try {
      return githubUsername(value);
    } catch {
      return '';
    }
  });
  onMount(() => {
    input.focus();
    input.select();
  });
</script>

<form
  onsubmit={(event) => {
    event.preventDefault();
    if (handle) save(handle);
  }}
>
  <label>
    GitHub username
    <input
      bind:this={input}
      bind:value
      required
      maxlength="40"
      autocomplete="off"
      spellcheck="false"
      placeholder="octocat"
    />
  </label>
  {#if handle}
    <p>Type <strong>gh profile</strong> to open https://github.com/{handle}</p>
  {:else if value}
    <p class="warning">Enter a username without a URL.</p>
  {:else}
    <p>Save your username once to open your public profile from any tab.</p>
  {/if}
  <div class="actions">
    {#if username}<button class="danger" type="button" disabled={busy} onclick={() => save('')}>
        Forget username
      </button>
    {:else}<small>Saved on this device</small>{/if}
    <button class="primary" disabled={busy || !handle}>Save profile</button>
  </div>
</form>

<style>
  p {
    overflow-wrap: anywhere;
  }
</style>
