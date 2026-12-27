// prima la rete, poi la copia salvata (per giocare senza connessione)
self.addEventListener('fetch', e => { if (e.request.method !== 'GET') return; e.respondWith(caches.open('u1').then(async c => { try { const r = await fetch(e.request); if (r.ok) c.put(e.request, r.clone()); return r; } catch (x) { return (await c.match(e.request)) || Response.error(); } })); });
