import { renderHome } from './ui/home.js';
import { renderSettings } from './ui/settings.js';
import { renderEditor } from './ui/editor.js';

const root = document.getElementById('app');

async function route() {
  const parts = (location.hash || '#/').replace(/^#\/?/, '').split('/');
  document.querySelectorAll('.scrim').forEach((s) => s.remove());
  if (parts[0] === 'q' && parts[1]) await renderEditor(root, parts[1], parts[2]);
  else if (parts[0] === 'settings') await renderSettings(root);
  else await renderHome(root);
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', route);
route().then(() => { window.appReady = true; });
