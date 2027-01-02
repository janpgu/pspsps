import { SettingsError } from './storage';
import { dismiss, detached, embedded, loadData, sourceTab } from './launch';
import './ui/style.css';

const target = document.getElementById('app')!;

async function start(ticket: string) {
  const tab = await sourceTab(ticket);
  if (embedded) document.documentElement.classList.add('overlay');
  if (detached) {
    document.documentElement.classList.add('detached');
    window.addEventListener('blur', () => {
      // The native backup file picker temporarily takes focus from the window.
      if (!document.querySelector('input[type=file][data-choosing]')) dismiss();
    });
  }
  // Accept input in the authorized extension document while Chrome loads the
  // library and UI. Never listen to keystrokes on the page behind the frame.
  const field = document.createElement('input');
  field.autocomplete = 'off';
  field.spellcheck = false;
  field.maxLength = 160;
  field.placeholder = 'Jump to a page…';
  field.setAttribute('aria-label', 'Jump to a page');
  const header = document.createElement('header');
  header.className = 'search';
  header.append(field);
  target.append(header);
  field.focus({ preventScroll: true });
  const restoreFocus = () => {
    if (field.isConnected && document.activeElement === document.body)
      field.focus({ preventScroll: true });
  };
  requestAnimationFrame(restoreFocus);
  let composing = false;
  const pending: KeyboardEventInit[] = [];
  field.oninput = () => {
    pending.length = 0;
  };
  field.addEventListener('compositionstart', () => {
    composing = true;
  });
  field.addEventListener('compositionend', () => {
    composing = false;
  });
  field.onkeydown = (event) => {
    if (composing || event.isComposing) return;
    if (event.key === 'Escape') {
      if (embedded) window.parent.postMessage('pspsps:close', '*');
      else dismiss();
    }
    const { key, ctrlKey, metaKey } = event;
    if (key === 'ArrowDown' || key === 'ArrowUp' || (key === 'Enter' && field.value.trim())) {
      event.preventDefault();
      if (pending.at(-1)?.key !== 'Enter') pending.push({ key, ctrlKey, metaKey, bubbles: true });
    }
  };
  const [data, { show }] = await Promise.all([loadData(tab), import('./popup')]);
  if (composing)
    await new Promise((resolve) =>
      field.addEventListener('compositionend', resolve, { once: true }),
    );
  header.remove();
  show(target, data, field.value);
  if (!embedded && !detached) {
    // Let Chrome size the popup before capping the results on short screens.
    // Using 100vh here would prevent the popup growing again after a short search.
    const observer = new ResizeObserver(() => {
      requestAnimationFrame(() => {
        if (innerHeight > 0 && target.offsetHeight > innerHeight + 1) {
          target.style.setProperty('--popup-height', innerHeight + 'px');
          observer.disconnect();
        }
      });
    });
    observer.observe(target);
  }
  // A fast arrow followed by Enter must open the highlighted row, even on a cold launch.
  const input = target.querySelector('[role=combobox]');
  for (const key of pending) input?.dispatchEvent(new KeyboardEvent('keydown', key));
}

function failed(error: unknown) {
  if (embedded) {
    window.parent.postMessage('pspsps:failed', '*');
    return;
  }
  console.error(error);
  target.setAttribute('role', 'alert');
  target.textContent =
    error instanceof SettingsError
      ? error.message
      : 'pspsps could not start. Reopen the extension to try again.';
}

if (embedded) {
  window.addEventListener('message', (event) => {
    if (
      !event.isTrusted ||
      event.source !== window.parent ||
      event.data?.type !== 'pspsps:resume' ||
      typeof event.data.ticket !== 'string' ||
      target.childElementCount
    )
      return;
    void start(event.data.ticket).catch(failed);
  });
}
void start(location.hash.slice(1)).catch(failed);
