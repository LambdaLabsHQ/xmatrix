/* The browser's push receiver and 0-RTT app-shell cache.
   - Push: shows what the Hub pushed when no xMatrix window is focused and opens
     that conversation on click.
   - App-shell cache: serves canonical `/app*` navigation HTML stale-while-revalidate
     and content-addressed static assets (Vite, Astro and Mermaid, hashed fonts/textures)
     cache-first, so repeat opens paint immediately with 0 network RTT.
   - Security boundary: NEVER caches `/api/*`, auth/OAuth routes, or user data. */

const SHELL_CACHE = "xmatrix-app-shell-v1";
const STATIC_CACHE = "xmatrix-static-assets-v1";
const SHELL_KEY = "/app";
const MAX_STATIC_ENTRIES = 220;
const STATIC_RETRY_DELAY_MS = 200;
const SW_ERROR_COOLDOWN_MS = 60 * 1000;
const SW_ERROR_MAX_REPORTS = 5;
const inFlightStatic = new Map();
const swErrorSentAt = new Map();
let swErrorReportCount = 0;

const APP_SHELL_SEGMENTS = new Set([
  "activity", "admin", "agents", "apps", "automation", "channels", "import", "local", "machines",
  "more", "pages", "profile", "projects", "search", "security", "settings", "status", "team",
]);

function stripQueryPath(rawUrl) {
  try {
    const parsed = new URL(rawUrl, self.location.origin);
    return parsed.pathname;
  } catch {
    return "";
  }
}

async function reportSwError(kind, targetUrl) {
  if (swErrorReportCount >= SW_ERROR_MAX_REPORTS) return;
  if (typeof self.navigator !== "undefined" && self.navigator.onLine === false) return;
  const path = stripQueryPath(targetUrl);
  const key = `${kind}|${path}`;
  const now = Date.now();
  if (now - (swErrorSentAt.get(key) || 0) < SW_ERROR_COOLDOWN_MS) return;
  swErrorSentAt.set(key, now);
  swErrorReportCount += 1;
  try {
    if (!self.clients || typeof self.clients.matchAll !== "function") return;
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      if (typeof client.postMessage === "function") {
        client.postMessage({ type: "SW_ERROR", kind, path });
      }
    }
  } catch {
    // Ignore client messaging failures.
  }
}

function isCacheableBasicOk(response) {
  return Boolean(response && response.ok && (response.status === undefined || response.status === 200) && response.type === "basic");
}

// Storage can be blocked even when the origin and its assets are reachable.
async function openCache(name) {
  try { return await caches.open(name); } catch { return null; }
}

function cachedResponse(cache, key) {
  return cache?.match(key).catch(() => undefined);
}

function safeCachePut(cache, key, response, event, afterWrite) {
  if (!isCacheableBasicOk(response)) return;
  let copy;
  try { copy = response.clone(); } catch { return; }
  const write = Promise.resolve(cache.put(key, copy))
    .then(() => (afterWrite ? afterWrite() : undefined))
    .catch(() => undefined);
  if (event && typeof event.waitUntil === "function") event.waitUntil(write);
}

function networkErrorResponse() {
  return typeof Response !== "undefined" && typeof Response.error === "function"
    ? Response.error()
    : new Response(null, { status: 503 });
}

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
    /^\/(?:assets|_astro)\//.test(pathname) &&
    /(?:^|[-.])[a-zA-Z0-9_-]{8,}\.(?:js|css)$/.test(filename)
  ) {
    return true;
  }
  if (/^\/static\/mermaid\/[0-9A-Za-z._-]+\/(?:mermaid\.esm\.min\.mjs|chunks\/mermaid\.esm\.min\/[^/]+\.mjs)$/.test(pathname)) {
    return true;
  }
  if (/^\/static\/katex\/[0-9A-Za-z._-]+\/(?:katex\.mjs|katex-swap\.min\.css|fonts\/[^/]+\.woff2)$/.test(pathname)) {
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

// A cached HTML document is the commit point. Until its exact JS and CSS
// graph is local, keep the previous document and all its dependencies.
let shellGeneration = 0;
let shellWrites = Promise.resolve();

function openingFiles(html) {
  const manifest = /<meta name="xmatrix-opening-files" content="([^"]*)"/.exec(html);
  if (!manifest) return []; // Older releases have no manifest.
  const files = [...new Set(manifest[1].split(" "))];
  if (files.length > 160 || files.some(path =>
    !/^\/assets\/[a-zA-Z0-9_.-]+\.(js|css)$/.test(path) || !isImmutableStaticPath(path))) {
    throw new Error("Invalid opening files");
  }
  return files;
}

async function stageShell(cache, shell, generation) {
  if (generation !== shellGeneration) return;
  cache ??= await caches.open(SHELL_CACHE);
  const files = openingFiles(await shell.clone().text());
  const keys = await cache.keys();
  const held = new Set(keys.map(key => new URL(key.url || key, self.location.origin).pathname));
  const missing = files.filter(path => !held.has(path));
  const retain = new Set(files);
  retain.add(SHELL_KEY);
  // Bound interrupted staging to one previous deployment. Never remove a
  // file the active document needs, even on quota or network failure.
  const previous = await cache.match(SHELL_KEY);
  if (previous) for (const path of openingFiles(await previous.text())) retain.add(path);
  await Promise.all(keys.filter(key => !retain.has(new URL(key.url || key, self.location.origin).pathname))
    .map(key => cache.delete(key)));
  let failed = false;
  const fill = async () => {
    while (missing.length && !failed && generation === shellGeneration) {
      const path = missing.pop();
      try {
        const response = await fetch(new URL(path, self.location.origin).href, {
          priority: "low", credentials: "omit", redirect: "error",
        });
        const type = response.headers.get("content-type") || "";
        if (!isCacheableBasicOk(response) ||
            !(path.endsWith(".css") ? /^text\/css\b/i : /javascript|ecmascript/i).test(type)) {
          failed = true;
          return;
        }
        await cache.put(path, response);
      } catch {
        failed = true;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, missing.length) }, fill));
  if (!failed && generation === shellGeneration) await cache.put(SHELL_KEY, shell);
}

async function fetchAndCacheShell(cache, event) {
  const generation = ++shellGeneration;
  const fresh = await fetch(new Request(SHELL_KEY, { cache: "no-cache" }));
  if (isCacheableBasicOk(fresh) && !fresh.redirected && (fresh.headers.get("content-type") || "").includes("text/html")) {
    const shell = fresh.clone();
    shellWrites = shellWrites.then(() => stageShell(cache, shell, generation)).catch(() => undefined);
    if (event) event.waitUntil(shellWrites);
    else await shellWrites;
  }
  return fresh;
}

self.addEventListener("message", event => {
  if (event.origin !== self.location.origin) return;
  if (event.data?.type !== "PREPARE_APP" || !event.source?.url) return;
  const source = new URL(event.source.url);
  if (source.origin !== self.location.origin || !isAppShellPath(source.pathname)) return;
  event.waitUntil(fetchAndCacheShell().catch(() => undefined));
});

async function fetchStaticWithRetry(url, mode, credentials, isAllAborted) {
  const init = {};
  if (mode) init.mode = mode;
  if (credentials) init.credentials = credentials;
  try {
    return await fetch(url, init);
  } catch (firstError) {
    if (isAllAborted()) throw firstError;
    await new Promise((resolve) => setTimeout(resolve, STATIC_RETRY_DELAY_MS));
    if (isAllAborted()) throw firstError;
    return fetch(url, { ...init, cache: "no-store" });
  }
}

async function handleImmutableStatic(request, event) {
  // Opening assets live with their document, outside the eviction queue
  // for optional views and diagrams.
  if (new URL(request.url).pathname.startsWith("/assets/")) {
    const local = await cachedResponse(await openCache(SHELL_CACHE), request);
    if (local) return local;
  }
  const cache = await openCache(STATIC_CACHE);
  const cached = await cachedResponse(cache, request);
  if (cached) return cached;
  if (request.signal && request.signal.aborted) return networkErrorResponse();

  const mode = request.mode === "navigate" ? "same-origin" : (request.mode || "");
  const credentials = request.credentials || "";
  const flightKey = `${request.url}|${mode}|${credentials}`;
  let entry = inFlightStatic.get(flightKey);
  const isOwner = !entry;
  if (!entry) {
    const signals = [request.signal];
    const isAllAborted = () => signals.length > 0 && signals.every((s) => Boolean(s && s.aborted));
    entry = {
      signals,
      promise: fetchStaticWithRetry(request.url, mode, credentials, isAllAborted)
        .finally(() => { inFlightStatic.delete(flightKey); }),
    };
    inFlightStatic.set(flightKey, entry);
  } else {
    entry.signals.push(request.signal);
  }

  try {
    const response = await entry.promise;
    if (isOwner && cache) safeCachePut(cache, request, response, event, () => trimStaticCache(cache));
    return typeof response.clone === "function" ? response.clone() : response;
  } catch {
    const fallback = await cachedResponse(cache, request);
    if (fallback) return fallback;
    if (!(request.signal && request.signal.aborted) && typeof event.waitUntil === "function") {
      event.waitUntil(reportSwError("static_asset_fetch_failed", request.url));
    }
    return networkErrorResponse();
  }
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
    event.respondWith(handleImmutableStatic(request, event));
    return;
  }

  if (request.mode === "navigate" && isAppShellPath(url.pathname)) {
    event.respondWith((async () => {
      // On reload, start the live request before touching storage. Only
      // background staging or offline recovery needs the cache in this case.
      const reload = request.cache === "no-cache" || request.cache === "reload";
      const cache = reload ? null : await openCache(SHELL_CACHE);
      if (cache) {
        const cached = await cachedResponse(cache, SHELL_KEY);
        if (cached) {
          event.waitUntil(fetchAndCacheShell(cache).catch(() => undefined));
          return cached;
        }
      }
      try {
        return await fetchAndCacheShell(cache, event);
      } catch {
        const fallback = await cachedResponse(cache ?? await openCache(SHELL_CACHE), SHELL_KEY);
        if (fallback) return fallback;
        if (!(request.signal && request.signal.aborted)) event.waitUntil(reportSwError("shell_navigation_failed", SHELL_KEY));
        return networkErrorResponse();
      }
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
