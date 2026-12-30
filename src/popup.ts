import { mount, unmount } from 'svelte';
import { popupData } from './browser';
import { dismiss, embedded, type loadData } from './launch';
import { updateSettings } from './storage';
import App from './ui/App.svelte';

export function show(
  target: HTMLElement,
  loaded: Awaited<ReturnType<typeof loadData>>,
  initialQuery: string,
) {
  const data = popupData(loaded);
  const app = mount(App, { target, props: { data, initialQuery } });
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
    const outside = (event: PointerEvent) => {
      if (event.target === document.documentElement) dismiss();
    };
    document.addEventListener('pointerdown', outside);
    window.addEventListener(
      'pspsps:dismiss',
      async () => {
        observer.disconnect();
        document.removeEventListener('pointerdown', outside);
        await unmount(app);
        document.documentElement.style.removeProperty('--initial-height');
        window.parent.postMessage('pspsps:idle', '*');
      },
      { once: true },
    );
    window.parent.postMessage('pspsps:ready', '*');
  }
}
