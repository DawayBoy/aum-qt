// Catalog persistence shared by step 2 and the price-update page.
import * as store from './store.js';
import { seedCatalog } from './catalog.js';

export async function loadCatalog() {
  const s = await store.getSettings();
  if (!s.catalogSeeded) {
    for (const c of seedCatalog()) await store.put('catalog', c);
    await store.saveSettings({ catalogSeeded: true });
  }
  return (await store.getAll('catalog')).filter((c) => !c.deleted);
}

export async function saveCatalog(c) {
  c.updatedAt = new Date().toISOString(); c.dirty = true;
  await store.put('catalog', c);
}
