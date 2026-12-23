/* eslint-disable no-restricted-properties -- inlined pre-bundle <head> bootstrap cannot import api-client (~716 KB). */
import { getDesktopBridge } from "@/lib/desktop/bridge";
import { extensionEmbedParent } from "@/lib/extension-embed-origins";
import { HUB_READ_TOTAL_MS, readStallTimer, type StartupRead } from "@/lib/query/read-hop";
import { sharesAuthSite } from "@/lib/shares-auth-site";
import { readScopedStorage } from "@/lib/user-space-local-state";

// Keep this inline startup script free of `@xmatrix/protocol` and `api-client`
// imports so it stays small and fires session + catalog + deep-linked `/open`
// reads during HTML parse (before React or the workspace chunks download) on
// both native shells (`native-session`) and browser Web (`get-session`).
const NATIVE_SESSION_PATH = "/api/xmatrix/native-session";
const BROWSER_PROXY_SESSION_PATH = "/api/xmatrix/browser-auth/get-session";
const HUB_AUTH_SESSION_SUFFIX = "/api/auth/get-session";
const DEFAULT_HUB_ORIGIN = "https://xmatrix-hub.xmatrix.sh";
const CATALOG_PAGE_PATH = "/api/xmatrix/channels/page";
const CHANNEL_OPEN_PATH = "/api/xmatrix/channels/open";
const WORKING_SPACE_PREFIX = "xmatrix:working-space:";
const SESSION_TIMEOUT_MS = 15_000;
const WORKSPACE_SLOT_TTL_MS = 20_000;
const INITIAL_OPEN_HISTORY_LIMIT = 40;
const SESSION_SLOT = "__xmatrixNativeSessionRead";
const BROWSER_SESSION_SLOT = "__xmatrixBrowserSessionRead";
const CATALOG_SLOT = "__xmatrixStartupCatalogRead";
const CHANNEL_OPEN_SLOT = "__xmatrixStartupChannelOpenRead";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

function trimTrailingSlash(value: string): string {
  let end = value.length;
  while (end > 0 && value.charCodeAt(end - 1) === 47) end -= 1;
  return end === value.length ? value : value.slice(0, end);
}

function isSiteOnlyOrigin(origin: string): boolean {
  const appOrigin = trimTrailingSlash(process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://xmatrix.page");
  const siteOrigin = trimTrailingSlash(process.env.NEXT_PUBLIC_SITE_URL?.trim() || appOrigin);
  if (siteOrigin !== appOrigin && origin === siteOrigin) return true;
  const legacyRaw = process.env.NEXT_PUBLIC_LEGACY_ORIGINS?.trim();
  if (!legacyRaw) return false;
  for (const item of legacyRaw.split(",")) {
    const legacy = trimTrailingSlash(item.trim());
    if (legacy && legacy !== appOrigin && legacy === origin) return true;
  }
  return false;
}

function resolveBrowserSessionUrl(): string {
  const authOrigin =
    trimTrailingSlash(process.env.NEXT_PUBLIC_AUTH_BASE_URL?.trim() ?? "")
    || trimTrailingSlash(process.env.NEXT_PUBLIC_XMATRIX_HUB_URL?.trim() ?? "")
    || DEFAULT_HUB_ORIGIN;
  if (sharesAuthSite(window.location.origin, authOrigin)) {
    return `${window.location.origin}${BROWSER_PROXY_SESSION_PATH}`;
  }
  return `${authOrigin}${HUB_AUTH_SESSION_SUFFIX}`;
}

function extractDeepLinkedChannelId(pathname: string): string | null {
  const parts = pathname.split("/").filter(Boolean);
  let rawKey: string | undefined;
  if ((parts[0] === "channels" || parts[0] === "c") && parts.length === 2) {
    rawKey = parts[1];
  } else if (parts[0] === "app" && (parts[2] === "channels" || parts[2] === "c")) {
    rawKey = parts[3];
  }
  if (!rawKey) return null;
  let decoded = rawKey;
  try {
    decoded = decodeURIComponent(rawKey);
  } catch {
    // Keep raw segment on malformed percent encoding.
  }
  const trimmed = decoded.trim();
  const sep = trimmed.lastIndexOf("--");
  const candidate = sep >= 0 ? trimmed.slice(sep + 2).trim() : trimmed;
  return UUID_RE.test(candidate) ? candidate : null;
}

// Finish the body under the same deadline as the headers. A completed
// response can then wait in its slot even if booting React takes longer.
function startWorkspaceRead(url: string, init: RequestInit): StartupRead {
  const controller = new AbortController();
  const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(HUB_READ_TOTAL_MS)]);
  const { clear, finish } = readStallTimer(controller, signal);
  const promise = window.fetch(url, { ...init, signal }).then(finish).finally(clear);
  void promise.catch(() => undefined);
  return { controller, promise };
}

function keepSlot(key: string, entry: object, ttl = WORKSPACE_SLOT_TTL_MS): void {
  Reflect.set(window, key, entry);
  window.setTimeout(() => {
    if (Reflect.get(window, key) === entry) Reflect.deleteProperty(window, key);
  }, ttl);
}

function startPreReactWorkspacePrefetch(token: string, userId: string): void {
  const bearerHeaders = { authorization: `Bearer ${token}` };
  const spaceId = readScopedStorage(WORKING_SPACE_PREFIX + userId)?.trim();
  if (spaceId && !Reflect.get(window, CATALOG_SLOT)) {
    const params = new URLSearchParams({ spaceId, view: "flat", filter: "all", includeCounts: "false" });
    const url = `${CATALOG_PAGE_PATH}?${params.toString()}`;
    const init: RequestInit & { priority?: string } = {
      headers: bearerHeaders,
      priority: "high",
    };
    const entry = { url, token, ...startWorkspaceRead(url, init) };
    keepSlot(CATALOG_SLOT, entry);
  }

  const channelId = extractDeepLinkedChannelId(window.location.pathname);
  if (channelId && !Reflect.get(window, CHANNEL_OPEN_SLOT)) {
    const openInit: RequestInit & { priority?: string } = {
      method: "POST",
      headers: { ...bearerHeaders, "content-type": "application/json" },
      body: JSON.stringify({
        channelId,
        historyLimit: INITIAL_OPEN_HISTORY_LIMIT,
        order: "position",
        includeOpenBundle: true,
      }),
      priority: "high",
    };
    const entry = { channelId, token, limit: INITIAL_OPEN_HISTORY_LIMIT, ...startWorkspaceRead(CHANNEL_OPEN_PATH, openInit) };
    keepSlot(CHANNEL_OPEN_SLOT, entry);
  }
}

function handleNativeSessionPrefetch(sessionResponse: Response): void {
  if (!sessionResponse.ok) return;
  void sessionResponse.clone().json().then((payload: unknown) => {
    const record = payload && typeof payload === "object"
      ? (payload as { session?: { token?: unknown; user?: { id?: unknown } } })
      : null;
    const token = record?.session?.token;
    const userId = record?.session?.user?.id;
    if (typeof token !== "string" || !token || typeof userId !== "string" || !userId) return;
    startPreReactWorkspacePrefetch(token, userId);
  }).catch(() => undefined);
}

type BrowserSessionPrefetchEntry = {
  url: string;
  promise: Promise<Response>;
  resolved?: { token: string; payload: unknown };
};

function handleBrowserSessionPrefetch(sessionResponse: Response, entry: BrowserSessionPrefetchEntry): void {
  if (!sessionResponse.ok) return;
  const token = sessionResponse.headers.get("set-auth-jwt")?.trim();
  if (!token) return;
  void sessionResponse.clone().json().then((payload: unknown) => {
    const record = payload && typeof payload === "object"
      ? (payload as { user?: { id?: unknown; email?: unknown } })
      : null;
    const userId = record?.user?.id;
    const email = record?.user?.email;
    if (typeof userId !== "string" || !userId) return;
    if (typeof email === "string" && email) {
      entry.resolved = { token, payload };
    }
    startPreReactWorkspacePrefetch(token, userId);
  }).catch(() => undefined);
}

if (
  typeof window !== "undefined"
  && !extensionEmbedParent()
  && (!process.env.NEXT_PUBLIC_XMATRIX_MOCK_AUTH_TOKEN?.trim() || Reflect.get(window, "__xmatrixDisableMockAuth"))
) {
  if (getDesktopBridge()) {
    if (!Reflect.get(window, SESSION_SLOT)) {
      const promise = window.fetch(NATIVE_SESSION_PATH, {
        cache: "no-store",
        signal: AbortSignal.timeout(SESSION_TIMEOUT_MS),
      });
      keepSlot(SESSION_SLOT, promise, SESSION_TIMEOUT_MS);
      void promise.then(handleNativeSessionPrefetch).catch(() => undefined);
    }
  } else if (!isSiteOnlyOrigin(window.location.origin) && !Reflect.get(window, BROWSER_SESSION_SLOT)) {
    const url = resolveBrowserSessionUrl();
    const promise = window.fetch(url, {
      cache: "no-store",
      credentials: "include",
      signal: AbortSignal.timeout(SESSION_TIMEOUT_MS),
    });
    const entry: BrowserSessionPrefetchEntry = { url, promise };
    keepSlot(BROWSER_SESSION_SLOT, entry, SESSION_TIMEOUT_MS);
    void promise.then((res) => handleBrowserSessionPrefetch(res, entry)).catch(() => undefined);
  }
}
