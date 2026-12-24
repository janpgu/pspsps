import { mount, tick } from 'svelte';
import { dismiss, embedded, loadPopup } from './browser';
import App from './ui/App.svelte';
import './ui/style.css';

const target = document.getElementById('app')!;

loadPopup()
  .then(async (data) => {
    if (embedded) document.documentElement.classList.add('overlay');
    mount(App, { target, props: { data } });
    if (embedded) {
      await tick();
      // Keep the search field still when filtering shortens the list.
      document.documentElement.style.setProperty(
        '--initial-height',
        document.body.offsetHeight + 'px',
      );
      document.addEventListener('pointerdown', (event) => {
        if (event.target === document.documentElement) dismiss();
      });
      window.parent.postMessage('jump:ready', '*');
    }
  })
  .catch((error) => {
    if (embedded) {
      window.parent.postMessage('jump:failed', '*');
      return;
    }
    console.error(error);
    target.setAttribute('role', 'alert');
    target.textContent = 'Jump could not start. Reopen the extension to try again.';
  });
