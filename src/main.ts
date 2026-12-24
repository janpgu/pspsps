import { mount } from 'svelte';
import { loadPopup } from './browser';
import App from './ui/App.svelte';
import './ui/style.css';

const target = document.getElementById('app')!;
loadPopup()
  .then((data) => mount(App, { target, props: { data } }))
  .catch((error) => {
    console.error(error);
    target.setAttribute('role', 'alert');
    target.textContent = 'Jump could not start. Reopen the extension to try again.';
  });
