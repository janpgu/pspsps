import { mount } from 'svelte';
import { dismiss, detached, embedded, loadPopup } from './browser';
import { updateSettings } from './storage';
import App from './ui/App.svelte';
import './ui/style.css';

const target = document.getElementById('app')!;

loadPopup()
  .then((data) => {
    if (embedded) document.documentElement.classList.add('overlay');
    if (detached) {
      document.documentElement.classList.add('detached');
      window.addEventListener('blur', () => {
        // The native backup file picker temporarily takes focus from the window.
        if (!document.querySelector('input[type=file][data-choosing]')) dismiss();
      });
    }
    mount(App, { target, props: { data } });
    if (data.welcome) {
      void updateSettings({ kind: 'welcome' }).catch((error) => {
        console.warn('Could not save the welcome preference.', error);
      });
    }
    if (embedded) {
      // Freeze the first visible height so filtering doesn't move the search field.
      const observer = new ResizeObserver(([entry]) => {
        if (!entry?.contentRect.height) return;
        document.documentElement.style.setProperty(
          '--initial-height',
          entry.contentRect.height + 'px',
        );
        observer.disconnect();
      });
      observer.observe(document.body);
      document.addEventListener('pointerdown', (event) => {
        if (event.target === document.documentElement) dismiss();
      });
      window.parent.postMessage('pspsps:ready', '*');
    }
  })
  .catch((error) => {
    if (embedded) {
      window.parent.postMessage('pspsps:failed', '*');
      return;
    }
    console.error(error);
    target.setAttribute('role', 'alert');
    target.textContent = 'pspsps could not start. Reopen the extension to try again.';
  });
