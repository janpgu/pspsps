<script lang="ts">
  import { onMount } from 'svelte';
  import { isServerId, type Service, type Shortcut } from '../core/types';

  let {
    draft,
    apps,
    setup,
    page,
    title,
    project,
    save,
    busy,
  }: {
    draft?: Shortcut;
    apps: Service[];
    setup?: Service;
    page?: URL;
    title?: string;
    project?: string;
    save: (item: Shortcut) => void;
    busy: boolean;
  } = $props();

  let service = $state('');
  function selectApp(id: string) {
    const next = apps.find((app) => app.id === id);
    if (!name || name === apps.find((app) => app.id === service)?.name) name = next?.name ?? '';
    if (
      id === 'jira' &&
      !url &&
      page?.protocol === 'https:' &&
      page.hostname.endsWith('.atlassian.net')
    )
      url = page.origin + '/';
    service = id;
  }
  let nameInput: HTMLInputElement;
  let kind = $state<Shortcut['kind']>('link');
  let name = $state('');
  let url = $state('');
  function choose(type: Shortcut['kind']) {
    kind = type;
    name = type === 'project' ? (project?.split('/')[1] ?? '') : '';
    url =
      type === 'project'
        ? project
          ? 'https://github.com/' + project
          : ''
        : type === 'link' && page?.protocol === 'https:'
          ? page.href
          : '';
    if (type === 'link' && url && title) {
      name = title
        .trim()
        .replace(/\s+/g, ' ')
        .slice(0, 80)
        .replace(/[\uD800-\uDBFF]$/, '');
    }
    if (type === 'server') selectApp(setup?.id ?? '');
    nameInput.focus();
    nameInput.select();
  }
  onMount(() => {
    if (draft) {
      ({ kind, name, url } = draft);
      if (draft.kind === 'server') service = draft.service;
      nameInput.focus();
    } else choose(setup?.id === 'github' ? 'project' : setup ? 'server' : 'link');
  });
  function submit(e: SubmitEvent) {
    e.preventDefault();
    const item = { id: draft?.id ?? crypto.randomUUID(), name, url };
    if (kind !== 'server') save({ ...item, kind });
    else if (isServerId(service)) save({ ...item, kind, service });
  }
</script>

<form onsubmit={submit}>
  {#if !draft && !setup}
    <div class="switch" role="group" aria-label="Shortcut type">
      <button type="button" aria-pressed={kind === 'link'} onclick={() => choose('link')}>
        Page
      </button>
      <button type="button" aria-pressed={kind === 'project'} onclick={() => choose('project')}>
        GitHub repository
      </button>
      <button type="button" aria-pressed={kind === 'server'} onclick={() => choose('server')}>
        Server
      </button>
    </div>
  {/if}
  {#if kind === 'server'}
    <label>
      App
      <select
        required
        disabled={!!setup}
        value={service}
        onchange={(event) => selectApp(event.currentTarget.value)}
      >
        <option value="" disabled>Choose an app</option>
        {#each apps as app (app.id)}
          <option value={app.id}>{app.name}</option>
        {/each}
      </select>
    </label>
  {/if}
  <label>
    Name<input
      bind:this={nameInput}
      bind:value={name}
      maxlength="80"
      required
      placeholder={kind === 'project' ? 'kronk' : 'Expenses'}
      autocomplete="off"
      spellcheck="false"
    />
  </label>
  <label>
    {kind === 'project' ? 'Repository URL' : kind === 'server' ? 'Server URL' : 'Page URL'}<textarea
      rows="3"
      autocomplete="off"
      bind:value={url}
      required
      spellcheck="false"
      placeholder={kind === 'server' && service === 'jira'
        ? 'https://your-team.atlassian.net/'
        : kind === 'server'
          ? 'https://nas.example.net/sonarr/'
          : 'https://'}></textarea>
  </label>
  {#if kind === 'project'}
    <p>
      Save the repository root to use “{name.trim() || 'kronk'} ci” and “{name.trim() || 'kronk'} releases”
      anywhere.
    </p>
  {:else if kind === 'server'}
    <p>
      {#if service === 'jira'}
        Enter your Jira site, for example https://your-team.atlassian.net/. Leave out the project or
        issue.
      {:else}
        Enter the app’s base URL, including its port or path prefix. Leave out page names and API
        keys.
      {/if}
    </p>
    {#if /^http:/i.test(url.trim())}
      <p class="warning" role="status">HTTP is unencrypted. Only use it on a network you trust.</p>
    {/if}
  {:else if /[?#]/.test(url)}
    <p class="warning">Check the full URL for private data or access tokens before saving.</p>
  {/if}
  <div class="actions">
    <small>Encrypted on this device</small><button class="primary" disabled={busy}> Save </button>
  </div>
</form>
