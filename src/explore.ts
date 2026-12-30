import { SettingsError } from './storage';
import { mount } from 'svelte';
import { loadExplore } from './browser';
import Explore from './ui/Explore.svelte';
import './ui/style.css';

const target = document.getElementById('app')!;
loadExplore()
  .then((data) => mount(Explore, { target, props: { data } }))
  .catch((error) => {
    console.error(error);
    target.setAttribute('role', 'alert');
    target.textContent =
      error instanceof SettingsError
        ? error.message
        : 'Could not load shortcuts. Reload this tab to try again.';
  });
