<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import { personalize } from '../core/personalization';
  import { navigate, type loadExplore } from '../browser';
  import { categories, inCategory, popular, shortcuts } from '../core/explore';
  import type { Shortcut } from '../core/types';
  import { useLibrary } from './library.svelte';
  import Recovery from './Recovery.svelte';
  import { requestRecovery, type Recovery as RecoveryRequest } from '../storage';
  import Profile from './Profile.svelte';
  import Editor from './Editor.svelte';
  import Icon from './Icon.svelte';
  import Midnight from './Midnight.svelte';
  import PrefixTip from './PrefixTip.svelte';
  import ServiceView from './ServiceView.svelte';

  let { data }: { data: Awaited<ReturnType<typeof loadExplore>> } = $props();
  const library = useLibrary(untrack(() => data));
  const { run, change, togglePin } = library;
  const { saved, defaultMarket, prefs, username } = $derived(library.settings);
  const readOnly = $derived(!!library.recovery);
  let notice = $state('');
  const services = $derived(personalize(data.catalog, prefs.services).services);
  const apps = $derived(services.filter((s) => s.origin === 'server'));
  const filters = Object.keys(categories) as (keyof typeof categories)[];
  let category = $state<keyof typeof categories>();
  let query = $state('');
  let input = $state<HTMLInputElement>();
  let dialog = $state<HTMLDialogElement>();
  let editing = $state<'profile' | 'shortcut'>();
  let blink = $state(false);
  let id = $state(location.hash.slice(1));
  const service = $derived(services.find((site) => site.id === id));
  const matches = $derived(
    services
      .filter((site) => !category || inCategory(site, category))
      .map((site) => ({
        site,
        entries: shortcuts(site, query),
        server: site.origin === 'server',
        configured: saved.some((item) => item.kind === 'server' && item.service === site.id),
      }))
      .filter((card) => card.entries.length),
  );
  const count = $derived(matches.reduce((sum, card) => sum + card.entries.length, 0));
  const featured = $derived(
    !category && !query.trim()
      ? popular.flatMap((key) => matches.filter((card) => card.site.id === key))
      : [],
  );
  const other = $derived(matches.filter((card) => !featured.includes(card)));
  let returnTo: string | undefined;
  let initialScroll = 0;

  onMount(() => input?.focus({ preventScroll: true }));

  async function route() {
    editing = undefined;
    blink = false;
    library.clearError();
    id = location.hash.slice(1);
    await tick();
    if (service) window.scrollTo(0, 0);
    else {
      window.scrollTo(0, initialScroll);
      const card = returnTo && document.getElementById('card-' + returnTo);
      (card || input)?.focus({ preventScroll: true });
    }
  }

  function back() {
    if (returnTo) history.back();
    else location.hash = '';
  }

  function setup(type: 'profile' | 'shortcut' = 'shortcut') {
    editing = type;
    blink = false;
    library.clearError();
    void tick().then(() => {
      dialog?.showModal();
      dialog?.querySelector('input')?.select();
    });
  }

  function save(action: { kind: 'save'; item: Shortcut } | { kind: 'profile'; username: string }) {
    void run(async () => {
      await change(action);
      dialog?.close();
      blink = true;
    });
  }

  function recover(request: RecoveryRequest) {
    void run(async () => {
      await requestRecovery(request);
      await library.refresh();
      notice = request.action === 'restore' ? 'Backup restored.' : 'Saved data erased.';
      blink = true;
      location.hash = '';
    });
  }

  function keydown(event: KeyboardEvent) {
    if (event.key !== 'Escape' || event.isComposing || editing) return;
    if (id === 'recover') location.hash = '';
    else if (service) back();
    else if (query) query = '';
    else category = undefined;
  }
</script>

<svelte:window onhashchange={route} onkeydown={keydown} />
<div class="masthead">
  <Midnight sleeping={!service && !matches.length} {blink} />
  <div class="brand"><b>pspsps</b> <span>Explore</span></div>
  {#if data.binding}<span class="hint">Summon with <kbd>{data.binding}</kbd></span>{/if}
</div>

<main class={{ detail: !!service }}>
  {#if library.error && !editing}<p role="alert">{library.error}</p>{/if}
  {#if notice}<p class="confirmation" role="status">{notice}</p>{/if}
  {#if readOnly && (id !== 'recover' || data.incognito)}
    <p class="confirmation">
      Your saved shortcuts are unavailable.
      {#if data.incognito}Open pspsps in a regular window to recover them.{:else}<a href="#recover">
          Recover shortcuts
        </a>{/if}
    </p>
  {/if}
  {#if library.recovery && id === 'recover' && !data.incognito}
    {#key library.recovery}
      <Recovery revision={library.recovery} catalog={data.catalog} busy={library.busy} {recover} />
    {/key}
  {:else if service}
    {#key service.id}
      <ServiceView
        initialFilter={query}
        {service}
        standalone
        {saved}
        {defaultMarket}
        pins={prefs.pins}
        {readOnly}
        {togglePin}
        {username}
        profile={() => setup('profile')}
        setup={() => setup()}
        {back}
        open={(item) =>
          run(() => navigate(undefined, item, true, saved, !readOnly && prefs.usage !== null))}
      />
    {/key}
    {#if editing && !readOnly}
      <dialog
        bind:this={dialog}
        aria-label="Teach pspsps"
        onclose={() => {
          editing = undefined;
          library.clearError();
        }}
      >
        <header>
          <button class="icon" aria-label="Back" onclick={() => dialog?.close()}>
            <Icon name="back" />
          </button>
          <h1>
            {editing === 'profile'
              ? 'GitHub profile'
              : service.origin === 'server'
                ? 'Set up ' + service.name
                : 'Add repository'}
          </h1>
        </header>
        {#if editing === 'profile'}
          <Profile
            {username}
            save={(value) => save({ kind: 'profile', username: value })}
            busy={library.busy}
          />
        {:else}
          <Editor
            {apps}
            setup={service}
            save={(item) => save({ kind: 'save', item })}
            busy={library.busy}
          />
        {/if}
        {#if library.error}<p role="alert">{library.error}</p>{/if}
      </dialog>
    {/if}
  {:else}
    <h1>Explore shortcuts</h1>
    <p class="subtitle"><PrefixTip {services} /></p>
    {#if prefs.services?.some((entry) => entry.hidden)}
      <p>Manage hidden services in Saved shortcuts → Aliases &amp; hidden services.</p>
    {/if}
    <label class="find">
      <Icon name="search" size={22} />
      <input
        type="search"
        aria-label="Search services and shortcuts"
        placeholder="Search services and shortcuts…"
        bind:value={query}
        bind:this={input}
        autocomplete="off"
        spellcheck="false"
        onkeydown={(e) => {
          if (e.key === 'Enter' && !e.isComposing && matches.length === 1)
            document.querySelector<HTMLAnchorElement>('.card')?.click();
        }}
      />
      <span role="status">
        {count}
        {count === 1 ? 'shortcut' : 'shortcuts'} · {matches.length}
        {matches.length === 1 ? 'service' : 'services'}
      </span>
    </label>
    <nav aria-label="Categories">
      <button aria-pressed={!category} onclick={() => (category = undefined)}>All</button>
      {#each filters as filter}
        <button aria-pressed={category === filter} onclick={() => (category = filter)}>
          {filter}
        </button>
      {/each}
    </nav>
    {#if featured.length}
      <h2>Popular</h2>
      {@render grid(featured)}
    {/if}
    {#if other.length}
      <h2>{query.trim() ? 'Search results' : (category ?? 'More services')}</h2>
      {@render grid(other)}
    {:else if !featured.length}
      <div class="empty">
        <strong>No matching shortcuts{category ? ' in ' + category : ''}.</strong>
        <button
          class="primary"
          onclick={() => {
            category = undefined;
            query = '';
            input?.focus();
          }}
        >
          Show all services
        </button>
      </div>
    {/if}
  {/if}
</main>

{#snippet grid(cards: typeof matches)}
  <div class="cards">
    {#each cards as { site, entries, server, configured } (site.id)}
      <a
        id={'card-' + site.id}
        class="card"
        href={'#' + site.id}
        onclick={(event) => {
          if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
          returnTo = site.id;
          initialScroll = window.scrollY;
        }}
      >
        <span class="service" data-service={site.name}><Icon name={site.name} size={24} /></span>
        <span class="name">
          <strong>{site.name}</strong>
          <small>
            {entries.length}
            {entries.length === 1 ? 'shortcut' : 'shortcuts'}{server
              ? configured
                ? ' · Configured'
                : ' · Set up'
              : ''}
          </small>
        </span>
        <span class="arrow" aria-hidden="true">→</span>
        <span class="preview">
          {entries
            .slice(0, 2)
            .map((entry) => entry.name)
            .join(' · ')}
        </span>
      </a>
    {/each}
  </div>
{/snippet}

<style>
  :global(.directory body) {
    width: auto;
    max-height: none;
  }
  :global(.directory) {
    background: color-mix(in srgb, var(--surface), var(--hover) 38%);
  }
  .masthead {
    position: relative;
    background: #322044;
    color: #f6e0ff;
  }
  .masthead :global(.sky) {
    max-width: 1456px;
    margin: 0 auto;
    mask-image: linear-gradient(
      to right,
      transparent,
      #0004 24%,
      #000 39%,
      #000 61%,
      #0004 76%,
      transparent
    );
  }
  .masthead :global(.banner) {
    min-height: 90px;
    object-fit: cover;
  }
  .masthead :global(.sky svg) {
    min-width: 862px;
    left: 50%;
    transform: translateX(-50%);
  }
  .brand,
  .hint {
    display: flex;
    align-items: center;
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    gap: 13px;
  }
  .brand,
  .hint {
    text-shadow: 0 1px 5px #24132e;
  }
  .brand {
    left: max(calc(50% - 510px), 5%);
    font-size: 17px;
  }
  b {
    font-weight: 800;
    letter-spacing: -1px;
    font-size: 26px;
  }
  .brand span {
    border-left: 1px solid #ffffff50;
    padding-left: 13px;
  }
  .hint {
    right: max(calc(50% - 510px), 5%);
    color: #fff3dd;
    font-size: 14px;
    gap: 8px;
  }
  kbd {
    border-color: #ffffff60;
    height: 27px;
    padding: 3px 8px;
  }
  main {
    width: min(1020px, 90%);
    margin: 38px auto 72px;
  }
  .confirmation a {
    color: inherit;
  }
  .detail,
  dialog {
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: 18px;
    overflow: hidden;
    color: var(--ink);
  }
  .detail {
    max-width: 840px;
  }
  dialog {
    width: min(95vw, 490px);
    padding: 0;
    overflow: auto;
  }
  dialog::backdrop {
    background: rgb(18 11 28 / 45%);
  }
  main > h1 {
    font-weight: 800;
    font-size: 32px;
    letter-spacing: -1px;
    margin: 0;
  }
  .subtitle {
    font-size: 16px;
    margin: 3px 0 22px;
    color: var(--muted);
  }
  .find {
    display: flex;
    gap: 12px;
    align-items: center;
    border: 1px solid var(--line);
    border-radius: 14px;
    background: var(--surface);
    padding: 15px 19px;
    color: var(--muted);
    box-shadow: 0 3px 15px #27103906;
  }
  .find:focus-within {
    border-color: var(--accent);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 10%, transparent);
  }
  .find input {
    flex: 1;
    font-size: 17px;
    color: var(--ink);
    outline-offset: 3px;
  }
  nav {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 18px;
  }
  nav button {
    border-radius: 20px;
    padding: 7px 15px;
    color: var(--muted);
    font-weight: 650;
  }
  nav [aria-pressed='true'] {
    background: var(--selected);
    color: var(--accent);
  }
  h2 {
    margin: 30px 0 13px;
    font-size: 20px;
    letter-spacing: -0.4px;
  }
  .cards {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(290px, 100%), 1fr));
    gap: 14px;
  }
  .card {
    display: grid;
    grid-template-columns: auto 1fr auto;
    align-items: center;
    gap: 14px;
    padding: 19px;
    border-radius: 16px;
    background: var(--surface);
    border: 1px solid var(--line);
    color: var(--ink);
    text-decoration: none;
    min-width: 0;
  }
  .card:hover,
  .card:focus-visible {
    border-color: var(--accent);
    box-shadow: 0 4px 18px #2410380a;
  }
  .service {
    width: 44px;
    height: 44px;
    border-radius: 13px;
    background: var(--hover);
    border: none;
  }
  .card strong {
    font-size: 17px;
    letter-spacing: -0.3px;
  }
  .card small {
    font-size: 13px;
  }
  .arrow {
    font-size: 20px;
    color: var(--accent);
  }
  .preview {
    grid-column: 1/-1;
    color: var(--muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  @media (max-width: 670px) {
    .hint,
    .brand span {
      display: none;
    }
    main {
      margin-top: 20px;
    }
    .find {
      flex-wrap: wrap;
      gap: 6px;
      padding: 12px;
    }
    .find span {
      width: 100%;
      padding-left: 30px;
      font-size: 12px;
    }
    .find input {
      font-size: 15px;
    }
    nav button {
      padding: 6px 10px;
    }
  }
</style>
