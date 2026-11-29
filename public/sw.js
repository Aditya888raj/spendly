const VERSION = "v1";
const SHELL_CACHE = "spendly-shell-" + VERSION;
const API_CACHE = "spendly-api-" + VERSION;
const CDN_CACHE = "spendly-cdn-" + VERSION;
const CDN_HOSTS = ["cdn.jsdelivr.net", "fonts.googleapis.com", "fonts.gstatic.com"];

const SHELL_FILES = [
  "/", "/index.html", "/login.html", "/register.html", "/home.html", "/dashboard.html",
  "/expenses.html", "/insights.html", "/rewards.html", "/settings.html",
  "/css/style.css",
  "/js/theme.js", "/js/data.js", "/js/home.js", "/js/login.js", "/js/register.js",
  "/js/dashboard.js", "/js/expenses.js", "/js/insights.js", "/js/rewards.js",
  "/js/settings.js", "/js/scan.js", "/js/sms.js",
  "/manifest.json", "/icons/icon-192.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      // a missing file must not break the whole install
      .then((cache) => Promise.all(SHELL_FILES.map((url) => cache.add(url).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("spendly-") && !k.endsWith(VERSION))
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

// Try the network first (so you always get the newest version); use the saved copy if offline
async function networkFirst(req, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    const res = await fetch(req);
    if (res && res.ok) cache.put(req, res.clone());
    return res;
  } catch (err) {
    const cached = await cache.match(req, { ignoreSearch: req.mode === "navigate" });
    if (cached) return cached;
    if (req.mode === "navigate") {
      const home = await cache.match("/index.html");
      if (home) return home;
    }
    return Response.error();
  }
}

// For libraries and fonts from CDNs: use the saved copy right away, refresh it in the background
async function staleWhileRevalidate(req, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(req);
  const fresh = fetch(req)
    .then((res) => {
      if (res && (res.ok || res.type === "opaque")) cache.put(req, res.clone());
      return res;
    })
    .catch(() => null);
  return cached || (await fresh) || Response.error();
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  if (url.origin === self.location.origin) {
    if (url.pathname.startsWith("/api/")) {
      if (/\/receipt$/.test(url.pathname)) return; // receipt photos are large: online only
      event.respondWith(networkFirst(req, API_CACHE));
    } else {
      event.respondWith(networkFirst(req, SHELL_CACHE));
    }
    return;
  }

  if (CDN_HOSTS.includes(url.hostname)) {
    event.respondWith(staleWhileRevalidate(req, CDN_CACHE));
  }
});