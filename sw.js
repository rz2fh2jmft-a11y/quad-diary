const C = "sizhang-v5";
const F = [
  "./",
  "index.html",
  "style.css",
  "app.js",
  "manifest.webmanifest",
  "icon.svg",
  "apple-touch-icon.png",
  "icon-192.png",
  "icon-512.png",
];
function isPage(req) {
  if (req.mode === "navigate") return true;
  const path = new URL(req.url).pathname;
  if (/(?:^|\/)(index\.html|style\.css)$/.test(path)) return true;
  if (path.endsWith("/")) return true;
  return false;
}
async function fromCache(c, req) {
  const hit = await c.match(req, { ignoreSearch: true });
  if (hit) return hit;
  const path = new URL(req.url).pathname;
  if (req.mode === "navigate" || path.endsWith("/") || path.endsWith("index.html")) {
    const page = await c.match("index.html", { ignoreSearch: true });
    if (page) return page;
    const root = await c.match("./", { ignoreSearch: true });
    if (root) return root;
  }
  if (path.endsWith("style.css")) {
    const css = await c.match("style.css", { ignoreSearch: true });
    if (css) return css;
  }
  return null;
}
self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(C).then((c) => c.addAll(F)).then(() => self.skipWaiting()),
  );
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== C).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  if (isPage(e.request)) {
    e.respondWith(
      caches.open(C).then(async (c) => {
        try {
          const r = await fetch(e.request);
          if (r.ok) c.put(e.request, r.clone());
          return r;
        } catch (err) {
          const hit = await fromCache(c, e.request);
          if (hit) return hit;
          throw err;
        }
      }),
    );
    return;
  }
  e.respondWith(
    caches.open(C).then(async (c) => {
      const hit = await c.match(e.request, { ignoreSearch: true });
      const net = fetch(e.request)
        .then((r) => {
          if (r) {
            if (r.ok) c.put(e.request, r.clone());
          }
          return r;
        })
        .catch(() => hit);
      if (hit) {
        e.waitUntil(net);
        return hit;
      }
      return net;
    }),
  );
});
