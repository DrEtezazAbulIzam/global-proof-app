/*
 * Global-Proof: the offline model downloaded with Background Fetch (Chrome). The browser keeps downloading
 * when the app is in the background or closed, with its own progress notification; when it is done the files
 * are put in the same cache the app reads (global-proof-models-v1). Imported by the app's service worker.
 */
const GP_MODEL_CACHE = 'global-proof-models-v1';
self.addEventListener('backgroundfetchsuccess', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(GP_MODEL_CACHE);
    for (const record of await event.registration.matchAll()) {
      const res = await record.responseReady;
      if (res && res.ok) await cache.put(record.request.url, res.clone());
    }
    try { await event.updateUI({ title: 'Global-Proof' }); } catch (e) { /* old browser */ }
  })());
});
self.addEventListener('backgroundfetchfail', (event) => {
  event.waitUntil((async () => { try { await event.updateUI({ title: 'Global-Proof' }); } catch (e) { /* old browser */ } })());
});
