// The build injects the matching HTML and a whitelist of hashed assets.
const scope = self.registration.scope;
const current = 'workouts:' + scope;
const assets = new Set(build.assets.map((name) => new URL(name, scope).href));
self.addEventListener('install', (event) =>
  event.waitUntil(self.skipWaiting())
);
self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      await self.clients.claim();
      const cache = await caches.open(current);
      for (const request of await cache.keys()) {
        if (!assets.has(request.url)) await cache.delete(request);
      }
    })()
  )
);

async function asset(request, event, prime = false) {
  const cache = await caches.open(current).catch(() => null);
  const hit = await cache?.match(request, { ignoreVary: true });
  if (hit) return hit;
  let response = await fetch(request, prime ? { cache: 'force-cache' } : {});
  // A dynamic import cannot reuse a partially downloaded module. Check the
  // large map library before handing it to the browser module loader.
  if (
    !prime &&
    request.url.includes('/mapbox-gl-') &&
    request.url.endsWith('.js')
  ) {
    try {
      if (
        !response.ok ||
        response.headers.get('content-type')?.includes('text/html')
      )
        throw new Error('Map unavailable');
      await response.clone().arrayBuffer();
    } catch {
      response = await fetch(request, { cache: 'reload' });
    }
  }
  if (
    response.status === 200 &&
    !response.headers.get('content-type')?.includes('text/html')
  ) {
    // Commit only completed transfers. Never cache a Surge SPA fallback as JS.
    if (cache) {
      const save = cache.put(request, response.clone()).catch(() => {});
      if (prime) await save;
      else event.waitUntil(save);
    }
  }
  return response;
}

// On the first visit some resources arrived before the worker took control.
self.addEventListener('message', (event) => {
  if (!Array.isArray(event.data)) return;
  const urls = event.data.filter((url) => assets.has(url));
  event.waitUntil(
    Promise.allSettled(urls.map((url) => asset(new Request(url), event, true)))
  );
});

async function navigate(request) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2000);
  try {
    const response = await fetch(request, { signal: controller.signal });
    if (response.ok) return response;
  } catch {
  } finally {
    clearTimeout(timer);
  }
  return new Response(build.html, {
    headers: { 'Content-Type': 'text/html;charset=utf-8' },
  });
}
self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return;
  if (assets.has(request.url) && !request.headers.has('range')) {
    event.respondWith(asset(request, event).catch(() => fetch(request)));
  } else if (
    request.mode === 'navigate' &&
    /^(?:|index[.]html|classic|classic[/]summary|dashboard(?:[/][^/.]+)?|summary)[/]?$/.test(
      request.url.slice(scope.length).split('?')[0]
    )
  ) {
    event.respondWith(navigate(request));
  }
});
