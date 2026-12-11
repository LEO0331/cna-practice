/* global self, caches, OFFLINE_VERSION, OFFLINE_FILES, OFFLINE_INTEGRITY */
// The build replaces this marker with a content-versioned manifest.
/* OFFLINE_MANIFEST */

const scope = new URL(self.registration.scope);
const cachePrefix = "cna-offline-" + encodeURIComponent(scope.pathname) + "-";
const cacheName = cachePrefix + OFFLINE_VERSION;
const entries = new Map(OFFLINE_FILES.map(file => [new URL(file, scope).href, OFFLINE_INTEGRITY[file]]));
const urls = [...entries.keys()];
const MIME = {
  html: /^(text\/html|application\/xhtml\+xml)$/,
  txt: /^(text\/plain|text\/x-component)$/,
  js: /^(text|application)\/(javascript|x-javascript|ecmascript)$/,
  css: /^text\/css$/,
  svg: /^image\/svg\+xml$/,
  png: /^image\/png$/, jpg: /^image\/jpeg$/, jpeg: /^image\/jpeg$/, webp: /^image\/webp$/,
  ico: /^image\/(x-icon|vnd\.microsoft\.icon)$/, woff: /^(font\/woff|application\/font-woff)$/, woff2: /^font\/woff2$/,
};
const installDeadlineMs = 180_000;
async function download(url, signal) {
  const expected = entries.get(url);
  const pathname = new URL(url).pathname;
  const extension = pathname.endsWith("/") ? "html" : pathname.split(".").pop();
  const response = await fetch(new Request(url, { cache: "reload", redirect: "error", signal }));
  const type = (response.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  if (!response.ok || !MIME[extension]?.test(type)) throw new Error("Invalid offline response: " + pathname);
  if (!response.body) throw new Error("Missing offline response body: " + pathname);
  const reader = response.clone().body.getReader();
  const bytes = new Uint8Array(expected.bytes);
  let offset = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (offset + value.byteLength > bytes.byteLength) throw new Error("Offline length mismatch: " + pathname);
      bytes.set(value, offset); offset += value.byteLength;
    }
  } catch (error) {
    void reader.cancel().catch(() => {});
    void response.body.cancel().catch(() => {});
    throw error;
  } finally { reader.releaseLock(); }
  if (offset !== expected.bytes) throw new Error("Offline length mismatch: " + pathname);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const hex = [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, "0")).join("");
  if (hex !== expected.sha256) throw new Error("Offline release mismatch: " + pathname);
  return response;
}
self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), installDeadlineMs);
    try {
      const cache = await caches.open(cacheName);
      for (let index = 0; index < urls.length; index += 8) {
        // Wait for every task to settle before cleanup; a failed sibling cannot
        // recreate a partially installed cache after it has been deleted.
        const batch = urls.slice(index, index + 8);
        const results = await Promise.allSettled(batch.map(async url => {
          try {
            const response = await download(url, controller.signal);
            if (controller.signal.aborted) throw new Error("Offline installation aborted");
            await cache.put(url, response);
          } catch (error) { controller.abort(); throw error; }
        }));
        const failure = results.find(result => result.status === "rejected");
        if (failure) throw failure.reason;
      }
    } catch (error) {
      await caches.delete(cacheName).catch(() => {});
      throw error;
    } finally { clearTimeout(timer); }
  })());
});
self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    // Cleanup failure should not stop the newly installed release from serving.
    try {
      const names = await caches.keys();
      await Promise.allSettled(names.filter(name => name.startsWith(cachePrefix) && name !== cacheName).map(name => caches.delete(name)));
    } catch { /* Storage may be unavailable. */ }
    await self.clients.claim();
  })());
});
self.addEventListener("message", event => {
  if (event.data?.type !== "CNA_OFFLINE_STATUS" || !event.ports?.[0]) return;
  const port = event.ports[0];
  event.waitUntil((async () => {
    let complete = false;
    try {
      if (await caches.has(cacheName)) {
        const cache = await caches.open(cacheName);
        const present = new Set((await cache.keys()).map(request => request.url));
        complete = urls.every(url => present.has(url));
      }
    } catch { /* Status remains unverified. */ }
    port.postMessage({ type: "CNA_OFFLINE_STATUS", complete, version: OFFLINE_VERSION });
  })());
});
self.addEventListener("fetch", event => {
  if (event.request.method !== "GET" || event.request.headers.has("range")) return;
  const url = new URL(event.request.url);
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  // Static document and RSC queries don't change their exported bytes; never
  // normalize arbitrary query strings on versioned JS/CSS/image/font assets.
  if (url.pathname.endsWith("/") || /\.(html|txt)$/.test(url.pathname)) url.search = "";
  url.hash = "";
  if (!entries.has(url.href)) return;
  event.respondWith((async () => {
    try {
      const cache = await caches.open(cacheName);
      const cached = await cache.match(url.href, { ignoreVary: true });
      if (cached) return cached;
    } catch { /* Online use survives unavailable Cache Storage. */ }
    return fetch(event.request);
  })());
});
