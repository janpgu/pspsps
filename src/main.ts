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
  let enter: KeyboardEvent | undefined;
  field.oninput = () => {
    enter = undefined;
  };
  field.addEventListener('compositionstart', () => {
    composing = true;
  });
  field.addEventListener('compositionend', () => {
    composing = false;
  });
  field.onkeydown = (event) => {
    if (event.isComposing) return;
    if (event.key === 'Escape') {
      if (embedded) window.parent.postMessage('pspsps:close', '*');
      else dismiss();
    }
    if (event.key === 'Enter' && field.value.trim()) enter = event;
  };
  const [data, { show }] = await Promise.all([loadData(tab), import('./popup')]);
  if (composing)
    await new Promise((resolve) =>
      field.addEventListener('compositionend', resolve, { once: true }),
    );
  header.remove();
  show(target, data, field.value);
  if (enter) {
    const { ctrlKey, metaKey } = enter;
    target
      .querySelector('[role=combobox]')
      ?.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', ctrlKey, metaKey, bubbles: true }),
      );
  }
}

function failed(error: unknown) {
  if (embedded) {
    window.parent.postMessage('pspsps:failed', '*');
    return;
  }
  console.error(error);
  target.setAttribute('role', 'alert');
  target.textContent = 'pspsps could not start. Reopen the extension to try again.';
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
