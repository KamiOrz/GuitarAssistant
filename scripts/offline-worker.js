const scope = new URL(self.registration.scope);
const { version, digest, entries, bytes } = OFFLINE_RELEASE;
const prefix = `guitar-assistant-static:${scope.href}:`;
const cacheName = prefix + digest;
const files = new Set(entries.map(path => new URL(path, scope).pathname));

function fileUrl(url) {
  if (files.has(url.pathname)) return new URL(url.pathname, scope);
  if (url.pathname.endsWith('/') && files.has(url.pathname + 'index.html')) {
    return new URL(url.pathname + 'index.html', scope);
  }
  return null;
}

async function previousCaches() {
  return (await caches.keys()).filter(name => name.startsWith(prefix) && name !== cacheName);
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    try {
      await cache.addAll(entries.map(path => new Request(new URL(path, scope), { cache: 'reload' })));
    } catch (error) {
      await caches.delete(cacheName);
      throw error;
    }
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const prior = await previousCaches();
    // Older tabs may still request a lazily loaded chunk from the preceding release.
    await Promise.all(prior.slice(0, -1).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

function rangeResult(response, range) {
  if (!range) return response;
  return (async () => {
    const data = await response.arrayBuffer();
    const length = data.byteLength;
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!match || !length || (!match[1] && !match[2])) {
      return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${length}` } });
    }
    const [, from, to] = match;
    const start = from ? Number(from) : Math.max(0, length - Number(to));
    const end = Math.min(length - 1, from && to ? Number(to) : length - 1);
    if (start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${length}` } });
    return new Response(data.slice(start, end + 1), { status: 206, headers: {
      'Accept-Ranges': 'bytes',
      'Content-Length': String(end - start + 1),
      'Content-Range': `bytes ${start}-${end}/${length}`,
      'Content-Type': response.headers.get('Content-Type') || 'application/octet-stream',
    } });
  })();
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  const file = fileUrl(url);
  if (!file && request.mode === 'navigate' && files.has(url.pathname + '/index.html')) {
    const target = new URL(url);
    target.pathname += '/';
    event.respondWith(Response.redirect(target.href, 302));
    return;
  }
  const versionedAsset = url.pathname.startsWith(scope.pathname + 'assets/');
  if (!file && !versionedAsset) return;
  event.respondWith((async () => {
    const range = request.headers.get('Range');
    if (file) {
      const found = await caches.match(file.href, { cacheName });
      if (found) return rangeResult(found, range);
    } else {
      for (const prior of (await previousCaches()).reverse()) {
        const found = await (await caches.open(prior)).match(url.href);
        if (found) return rangeResult(found, range);
      }
    }
    return fetch(request);
  })());
});

self.addEventListener('message', event => {
  const destination = event.ports[0];
  switch (event.data?.type) {
    case 'STATUS':
      event.waitUntil((async () => {
        const ready = Boolean(await caches.match(new URL('index.html', scope).href, { cacheName }));
        destination?.postMessage({ version, digest, bytes, count: entries.length, ready });
      })());
      break;
    case 'APPLY':
      event.waitUntil(self.skipWaiting());
      break;
    case 'REMOVE':
      event.waitUntil((async () => {
        await Promise.all((await caches.keys()).filter(name => name.startsWith(prefix)).map(name => caches.delete(name)));
        await self.registration.unregister();
        destination?.postMessage({ removed: true });
      })());
      break;
  }
});
