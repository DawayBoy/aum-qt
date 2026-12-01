import { renderHome } from './ui/home.js';
import { renderSettings } from './ui/settings.js';
import { renderEditor } from './ui/editor.js';
import { renderPrices } from './ui/prices.js';
import { flushQueue, syncErrorText } from './sync.js';
import { toast } from './ui/components.js';

const root = document.getElementById('app');

async function route() {
  const [path, query = ''] = (location.hash || '#/').replace(/^#\/?/, '').split('?');
  const parts = path.split('/');
  const params = new URLSearchParams(query);
  document.querySelectorAll('.scrim').forEach((s) => s.remove());
  if (parts[0] === 'q' && parts[1]) await renderEditor(root, parts[1], parts[2], params);
  else if (parts[0] === 'settings') await renderSettings(root);
  else if (parts[0] === 'prices') await renderPrices(root);
  else await renderHome(root);
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', route);
function backgroundSync() {
  flushQueue().then((r) => {
    if (r?.conflicts?.length) toast(`${r.conflicts.join(', ')} ซ้ำกับใน Sheet — เปลี่ยนเลขที่ในขั้น 1`);
  }).catch((e) => { if (e?.code !== 'network') toast(syncErrorText(e)); });
}
window.addEventListener('online', () => { window.dispatchEvent(new Event('aum:synced')); backgroundSync(); });
window.addEventListener('offline', () => window.dispatchEvent(new Event('aum:synced')));
window.addEventListener('aum:changed', backgroundSync);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') backgroundSync(); });

route().then(() => { window.appReady = true; backgroundSync(); });

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
