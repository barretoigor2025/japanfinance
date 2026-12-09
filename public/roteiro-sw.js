const cacheName = 'japanfinance-roteiro-offline-v1';
const page = new URL('./roteiro.html', self.location.href).href;

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll([page, './roteiro-192.png'])));
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  const isPage = url.origin + url.pathname === page && event.request.mode === 'navigate';
  const isIcon = url.href === new URL('./roteiro-192.png', self.location.href).href;
  if (event.request.method !== 'GET' || (!isPage && !isIcon)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    try {
      const response = await fetch(event.request);
      if (response.ok) {
        try { await cache.put(isPage ? page : url.href, response.clone()); }
        catch { /* A resposta da rede continua disponível. */ }
      }
      return response;
    } catch {
      return await cache.match(isPage ? page : url.href) || Response.error();
    }
  })());
});
