<script lang="ts">
  import { siGithub, siGooglechrome } from 'simple-icons';
  import { tick } from 'svelte';
  import type { Result } from '../src/core/resolve';
  import Directory from './Directory.svelte';
  import Observatory from './Observatory.svelte';
  import Palette from './Palette.svelte';
  import demo from '../docs/pspsps.mp4';
  import poster from './assets/demo.webp';
  import rooftops from './assets/rooftops.webp';

  const repo = 'https://github.com/janpgu/pspsps';
  let palette: Palette;
  let video: HTMLVideoElement;
  let started = $state(false);
  let paused = $state(true);

  async function toggleVideo() {
    if (!paused) return video.pause();
    started = true;
    await tick();
    video.focus({ preventScroll: true });
    try {
      await video.play();
    } catch {
      // Keep native controls available if the browser blocks playback.
      video.controls = true;
    }
  }

  function tryCommand(command: string, result?: Result) {
    palette.tryCommand(command, result);
    window.scrollTo(0, 0);
  }
</script>

<header id="top">
  <Observatory />
  <div class="frame">
    <div class="hero">
      <nav aria-label="Main">
        <button onclick={() => palette.focus()}>Try it</button>
        <a href="#demo">Demo</a>
        <a href="#shortcuts">Shortcuts</a>
        <a href={repo}>
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d={siGithub.path} />
          </svg> GitHub
        </a>
      </nav>
      <h1>pspsps</h1>
      <p class="motto">Summon your shortcuts.</p>
      <p class="intro">
        You know the page you want.<br />You just can’t remember where it’s buried.
      </p>
      <Palette bind:this={palette} />
      <a class="install" href={repo + '#install-in-chrome'}>
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d={siGooglechrome.path} />
        </svg> Add to Chrome
      </a>
      <p class="benefits">Free <span>·</span> Open source <span>·</span> Private by design</p>
    </div>
  </div>
</header>

<main>
  <div class="frame">
    <section id="demo">
      <div>
        <h2>Skip the <br /><em>menu hunt.</em></h2>
        <p>
          Press <kbd>Alt</kbd> <kbd>J</kbd>, type a few letters and hit Enter. On a Mac, use Control
          + J.
        </p>
        <button class="watch" onclick={toggleVideo}>
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d={paused ? 'M6 3L22 12 6 21Z' : 'M6 3h4v18H6zM14 3h4v18h-4z'} />
          </svg>
          {#if !paused}Pause demo{:else if started}Resume demo{:else}Watch the demo · 0:39{/if}
        </button>
      </div>
      <div class="screen">
        <video
          bind:this={video}
          bind:paused
          src={demo}
          {poster}
          preload="none"
          playsinline
          controls={started}
          onended={() => (started = false)}
          aria-label="pspsps shortcut demonstration"
        >
          <track kind="captions" src="./demo.vtt" srclang="en" label="English" />
        </video>
        {#if !started}
          <button aria-label="Play the demo" onclick={toggleVideo}>
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M6 4Q6 2 8 3L22 11Q23 12 22 13L8 21Q6 22 6 20Z" />
            </svg>
          </button>
        {/if}
      </div>
    </section>
    <div class="divider" aria-hidden="true"><i class="spark"></i></div>
    <Directory ontry={tryCommand} />
  </div>
  <aside>
    <img src={rooftops} width="1983" height="793" alt="" loading="lazy" />
    <div class="frame">
      <div class="privacy">
        <h2>Your shortcuts stay <em>yours.</em></h2>
        <p>
          Search runs on your device. pspsps encrypts your saved shortcuts in your browser and never
          reads your browsing history.
        </p>
        <a href={repo + '/blob/main/PRIVACY.md'}>Read the privacy policy</a>
      </div>
    </div>
  </aside>
</main>
<footer>
  <div class="frame">
    <div class="links">
      <a href="#top" class="brand">pspsps</a>
      <a href={repo}>GitHub</a>
      <a href={repo + '/issues'}>Support</a>
      <a href="#top">Back to top ↑</a>
    </div>
  </div>
</footer>
