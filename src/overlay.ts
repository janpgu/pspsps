// Chrome serializes this function into the tab's isolated world. Keep it self-contained.
export function togglePalette(url: string, ticket: string): Promise<boolean> {
  const scope = globalThis as typeof globalThis & { dismissPalette?: () => void };
  if (scope.dismissPalette) {
    scope.dismissPalette();
    return Promise.resolve(true);
  }

  return new Promise((resolve) => {
    const host = document.createElement('div');
    const shadow = host.attachShadow({ mode: 'closed' });
    const dialog = document.createElement('dialog');
    const frame = document.createElement('iframe');
    const styles = new CSSStyleSheet();
    styles.replaceSync(`
      :host { all: initial !important; }
      dialog { position: fixed; inset: 0; width: 100%; height: 100%; max-width: none;
        max-height: none; padding: 0; border: 0; margin: 0; background: transparent; }
      dialog::backdrop { background: transparent; }
      /* Chrome paints an opaque canvas if the frame and its document use different schemes. */
      iframe { color-scheme: light dark; display: block; width: 100%; height: 100%; border: 0; }
    `);
    shadow.adoptedStyleSheets = [styles];
    dialog.style.opacity = '0';
    frame.src = url + '#' + ticket;
    frame.title = 'pspsps';
    dialog.setAttribute('aria-label', 'pspsps');
    shadow.append(dialog);
    dialog.append(frame);
    const events = new AbortController();
    const timeout = setTimeout(() => close(false), 2000);

    function focusFrame() {
      if (dialog.open && document.hasFocus() && shadow.activeElement !== frame) {
        frame.focus({ preventScroll: true });
      }
    }

    function close(success = true) {
      clearTimeout(timeout);
      events.abort();
      delete scope.dismissPalette;
      dialog.close();
      host.remove();
      resolve(success);
    }

    scope.dismissPalette = () => close();
    window.addEventListener(
      'message',
      (event) => {
        if (event.source !== frame.contentWindow || event.origin !== new URL(url).origin) return;
        if (event.data === 'pspsps:ready') {
          dialog.style.opacity = '1';
          clearTimeout(timeout);
          // Wait for the page's focus change to finish before returning to the modal.
          window.addEventListener('focus', () => queueMicrotask(focusFrame), {
            signal: events.signal,
          });
          focusFrame();
          resolve(true);
        }
        if (event.data === 'pspsps:close') close();
        if (event.data === 'pspsps:failed') close(false);
      },
      { signal: events.signal },
    );
    window.addEventListener('pagehide', () => close(), { signal: events.signal });
    dialog.addEventListener('cancel', () => close(), { signal: events.signal });
    document.documentElement.append(host);
    dialog.showModal();
    frame.focus();
  });
}
