/* The browser's push receiver and 0-RTT app-shell cache.
   - Push: shows what the Hub pushed when no xMatrix window is focused and opens
     that conversation on click.
   - App-shell cache: serves canonical `/app*` navigation HTML stale-while-revalidate
     and content-addressed static assets (`/_next/static/`, hashed fonts/textures)
     cache-first, so repeat opens paint immediately with 0 network RTT.
   - Security boundary: NEVER caches `/api/*`, auth/OAuth routes, or user data. */

const SHELL_CACHE = "xmatrix-app-shell-v1";
const STATIC_CACHE = "xmatrix-static-assets-v1";
const SHELL_KEY = "/app";
const MAX_STATIC_ENTRIES = 220;

const APP_SHELL_SEGMENTS = new Set([
  "activity", "admin", "agents", "apps", "automation", "channels", "local", "machines",
  "more", "pages", "profile", "projects", "search", "security", "settings", "status", "team",
]);

function isAppShellPath(pathname) {
  const parts = pathname.split("/");
  const [empty, app, space, segment, channel, ...rest] = parts;
  if (empty !== "" || app !== "app" || rest.length > 0) return false;
  if (space === undefined) return true;
  if (!space) return false;
  if (segment === undefined) return true;
  if (channel === undefined) return APP_SHELL_SEGMENTS.has(segment);
  return segment === "channels" && channel !== "";
}

function isImmutableStaticPath(pathname) {
  const filename = pathname.split("/").at(-1) || "";
  if (
    /^\/_next\/static\/(?:chunks|css)\//.test(pathname) &&
    /(?:^|[-.])[0-9a-f]{8,}\.(?:js|css)$/.test(filename)
  ) {
    return true;
  }
  return /^\/(?:fonts|textures)\/[^/]+\.[0-9a-f]{10}\.(?:woff2|webp)$/.test(pathname);
}

async function trimStaticCache(cache) {
  try {
    const keys = await cache.keys();
    if (keys.length <= MAX_STATIC_ENTRIES) return;
    const excess = keys.length - MAX_STATIC_ENTRIES;
    await Promise.all(keys.slice(0, excess).map((key) => cache.delete(key)));
  } catch {
    // Ignore storage trimming failures.
  }
}

async function fetchAndCacheShell(cache) {
  const fresh = await fetch(new Request(SHELL_KEY, { cache: "no-cache" }));
  if (fresh.ok && fresh.type === "basic") {
    const contentType = fresh.headers.get("content-type") || "";
    if (contentType.includes("text/html")) {
      await cache.put(SHELL_KEY, fresh.clone());
    }
  }
  return fresh;
}

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys().catch(() => []);
    await Promise.all(
      names
        .filter((name) => (name.startsWith("xmatrix-app-shell-") || name.startsWith("xmatrix-static-assets-")) &&
          name !== SHELL_CACHE && name !== STATIC_CACHE)
        .map((name) => caches.delete(name)),
    );
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept API, auth, or non-shell routes.
  if (isImmutableStaticPath(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(STATIC_CACHE);
      const cached = await cache.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok && response.type === "basic") {
        event.waitUntil(cache.put(request, response.clone()).then(() => trimStaticCache(cache)));
      }
      return response;
    })());
    return;
  }

  if (request.mode === "navigate" && isAppShellPath(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(SHELL_CACHE);
      // A reload the person asked for (⌘R is `no-cache`, a hard reload `reload`) wants the deploy that is live
      // now, never the shell an earlier visit cached; the cache stays the offline fallback.
      if (request.cache === "reload" || request.cache === "no-cache") {
        try {
          return await fetchAndCacheShell(cache);
        } catch {
          const fallback = await cache.match(SHELL_KEY);
          if (fallback) return fallback;
          throw new Error("Offline and no cached app shell available");
        }
      }
      const cached = await cache.match(SHELL_KEY);
      if (cached) {
        event.waitUntil(fetchAndCacheShell(cache).catch(() => undefined));
        return cached;
      }
      return fetchAndCacheShell(cache);
    })());
  }
});

function conversationPath(channelId) {
  // A canonical conversation link carries the Channel id after "--"; the app resolves the rest.
  return `/app/space/channels/channel--${encodeURIComponent(channelId)}`;
}

self.addEventListener("push", (event) => {
  let notification = {};
  try { notification = event.data ? event.data.json() : {}; } catch { notification = {}; }
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    // An open page already tells its reader; the push is for when none is looking.
    if (windows.some((client) => client.visibilityState === "visible" && client.focused)) return;
    await self.registration.showNotification(String(notification.title || "xMatrix"), {
      body: String(notification.body || ""),
      tag: String(notification.channelId || "xmatrix"),
      icon: "/icon-192.png",
      badge: "/icon-48.png",
      data: { channelId: notification.channelId || null },
    });
  })());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const channelId = event.notification.data && event.notification.data.channelId;
  const path = channelId ? conversationPath(channelId) : "/app";
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const open = windows.find((client) => new URL(client.url).pathname.startsWith("/app"));
    if (open) {
      await open.focus();
      if ("navigate" in open) await open.navigate(path).catch(() => undefined);
      return;
    }
    await self.clients.openWindow(path);
  })());
});
