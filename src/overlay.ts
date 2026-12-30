// Chrome serializes this function into the tab's isolated world. Keep it self-contained.
export function togglePalette(url: string, ticket: string): Promise<boolean> {
  const scope = globalThis as typeof globalThis & {
    togglePspsps?: (ticket: string) => Promise<boolean>;
  };
  if (scope.togglePspsps) return scope.togglePspsps(ticket);

  const host = document.createElement('div');
  const shadow = host.attachShadow({ mode: 'closed' });
  const dialog = document.createElement('dialog');
  const frame = document.createElement('iframe');
  const origin = new URL(url).origin;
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
  frame.title = 'pspsps';
  dialog.setAttribute('aria-label', 'pspsps');
  shadow.append(dialog);
  dialog.append(frame);
  const events = new AbortController();
  const options = { signal: events.signal };
  let timer: number;
  let finish: (ok: boolean) => void;

  function focusFrame() {
    if (dialog.open && document.hasFocus() && shadow.activeElement !== frame)
      frame.focus({ preventScroll: true });
  }
  function dispose(success = true) {
    clearTimeout(timer);
    events.abort();
    delete scope.togglePspsps;
    dialog.close();
    host.remove();
    finish(success);
  }
  function toggle(token: string): Promise<boolean> {
    if (dialog.open) {
      dispose();
      return Promise.resolve(true);
    }
    clearTimeout(timer);
    return new Promise((resolve) => {
      finish = resolve;
      dialog.style.opacity = '0';
      if (!host.isConnected) {
        frame.src = url + '#' + token;
        document.documentElement.append(host);
      } else {
        frame.contentWindow?.postMessage({ type: 'pspsps:resume', ticket: token }, origin);
      }
      timer = window.setTimeout(() => dispose(false), 2000);
      dialog.showModal();
      frame.focus();
    });
  }

  scope.togglePspsps = toggle;
  window.addEventListener(
    'message',
    (event) => {
      if (
        !event.isTrusted ||
        !dialog.open ||
        event.source !== frame.contentWindow ||
        event.origin !== origin
      )
        return;
      if (event.data === 'pspsps:ready') {
        dialog.style.opacity = '1';
        clearTimeout(timer);
        focusFrame();
        finish(true);
      } else if (event.data === 'pspsps:idle') {
        // Only a frame that has unmounted its UI can be reused.
        dialog.close();
        clearTimeout(timer);
        finish(true);
        if (document.hidden) dispose();
        else timer = window.setTimeout(() => dispose(), 20000);
      } else if (event.data === 'pspsps:close') dispose();
      else if (event.data === 'pspsps:failed') dispose(false);
    },
    options,
  );
  window.addEventListener('focus', () => queueMicrotask(focusFrame), options);
  window.addEventListener('pagehide', () => dispose(), options);
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden && !dialog.open) dispose();
    },
    options,
  );
  dialog.addEventListener('cancel', () => dispose(), options);
  return toggle(ticket);
}
