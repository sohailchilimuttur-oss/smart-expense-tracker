const CACHE_NAME = "smart-expense-tracker-v1";

const PRECACHE_ASSETS = [
    "./fonts/Inter-400.woff2",
    "./fonts/Inter-500.woff2",
    "./fonts/Inter-600.woff2",
    "./fonts/Inter-700.woff2",
    "./fonts/PlusJakartaSans-600.woff2",
    "./fonts/PlusJakartaSans-700.woff2",
    "./fonts/PlusJakartaSans-800.woff2",
    "./",
    "./index.html",
    "./style.css",
    "./script.js",
    "./offline-db.js",
    "./vendor/chart.min.js",
    "./manifest.webmanifest",
    "./icons/icon.svg",
    "./icons/icon-192.png",
    "./icons/icon-512.png"
];

self.addEventListener("install", event => {
    event.waitUntil(
        caches.open(CACHE_NAME).then(cache => cache.addAll(PRECACHE_ASSETS))
    );
    self.skipWaiting();
});

self.addEventListener("activate", event => {
    event.waitUntil(
        caches.keys().then(keys =>
            Promise.all(
                keys
                    .filter(key => key !== CACHE_NAME)
                    .map(key => caches.delete(key))
            )
        )
    );
    self.clients.claim();
});

self.addEventListener("fetch", event => {
    const request = event.request;
    if (request.method !== "GET") return;

    const url = new URL(request.url);

    // Never intercept backend API requests
    if (url.pathname.startsWith("/api/") || (url.hostname === "localhost" && url.port === "5000")) {
        return;
    }

    // Navigation requests: Network-First with offline fallback to cached index.html
    if (request.mode === "navigate") {
        event.respondWith(
            fetch(request)
                .then(response => {
                    if (response && response.ok) {
                        const copy = response.clone();
                        caches.open(CACHE_NAME).then(cache => cache.put("./index.html", copy));
                    }
                    return response;
                })
                .catch(() => caches.match("./index.html"))
        );
        return;
    }

    // Same-origin static assets: Cache-First with background refresh (Stale-While-Revalidate)
    if (url.origin === self.location.origin) {
        event.respondWith(
            caches.match(request).then(cached => {
                const networkFetch = fetch(request)
                    .then(response => {
                        if (response && response.ok) {
                            const copy = response.clone();
                            caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
                        }
                        return response;
                    })
                    .catch(() => cached);

                return cached || networkFetch;
            })
        );
        return;
    }

    // External font requests: Cache when available online, fail gracefully offline
    if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {
        event.respondWith(
            caches.match(request).then(cached => {
                if (cached) return cached;
                return fetch(request)
                    .then(response => {
                        if (response && response.ok) {
                            const copy = response.clone();
                            caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
                        }
                        return response;
                    })
                    .catch(() => new Response("", { status: 200, headers: { "Content-Type": "text/css" } }));
            })
        );
    }
});
