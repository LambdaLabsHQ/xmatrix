/* eslint-disable no-restricted-properties -- inlined < 2 KB pre-bundle <head> bootstrap cannot import api-client (~716 KB). */
import { getDesktopBridge } from "@/lib/desktop/bridge";
import { extensionEmbedParent } from "@/lib/extension-embed-origins";
import { readScopedStorage } from "@/lib/user-space-local-state";

// Keep this inline startup script free of `@xmatrix/protocol` and `api-client`
// imports so it stays < 1 KB and fires `/api/xmatrix/native-session` during
// HTML parse (before React or the workspace chunks download) on desktop, iOS,
// and Android shells. AuthProvider still owns all session decisions via
// `nativeSessionRead.take()`.
const NATIVE_SESSION_PATH = "/api/xmatrix/native-session";
const CATALOG_PAGE_PATH = "/api/xmatrix/channels/page";
const WORKING_SPACE_PREFIX = "xmatrix:working-space:";
const SESSION_TIMEOUT_MS = 15_000;
const CATALOG_TIMEOUT_MS = 20_000;
const SESSION_SLOT = "__xmatrixNativeSessionRead";
const CATALOG_SLOT = "__xmatrixStartupCatalogRead";

function startPreReactCatalogPrefetch(sessionResponse: Response): void {
  if (!sessionResponse.ok) return;
  void sessionResponse.clone().json().then((payload: unknown) => {
    const record = payload && typeof payload === "object" ? (payload as { session?: { token?: unknown; user?: { id?: unknown } } }) : null;
    const token = record?.session?.token;
    const userId = record?.session?.user?.id;
    if (typeof token !== "string" || !token || typeof userId !== "string" || !userId) return;
    const spaceId = readScopedStorage(WORKING_SPACE_PREFIX + userId)?.trim();
    if (!spaceId) return;
    const params = new URLSearchParams({ spaceId, view: "flat", filter: "all", includeCounts: "false" });
    const url = `${CATALOG_PAGE_PATH}?${params.toString()}`;
    const init: RequestInit & { priority?: string } = {
      headers: { authorization: `Bearer ${token}` },
      priority: "high",
      signal: AbortSignal.timeout(CATALOG_TIMEOUT_MS),
    };
    const promise = window.fetch(url, init);
    void promise.catch(() => undefined);
    const entry = { url, token, promise };
    Reflect.set(window, CATALOG_SLOT, entry);
    window.setTimeout(() => {
      if (Reflect.get(window, CATALOG_SLOT) === entry) Reflect.deleteProperty(window, CATALOG_SLOT);
    }, CATALOG_TIMEOUT_MS);
  }).catch(() => undefined);
}

if (
  typeof window !== "undefined"
  && getDesktopBridge()
  && !extensionEmbedParent()
  && (!process.env.NEXT_PUBLIC_XMATRIX_MOCK_AUTH_TOKEN?.trim() || Reflect.get(window, "__xmatrixDisableMockAuth"))
  && !Reflect.get(window, SESSION_SLOT)
) {
  const promise = window.fetch(NATIVE_SESSION_PATH, {
    cache: "no-store",
    signal: AbortSignal.timeout(SESSION_TIMEOUT_MS),
  });
  Reflect.set(window, SESSION_SLOT, promise);
  void promise.then(startPreReactCatalogPrefetch).catch(() => undefined);
  window.setTimeout(() => {
    if (Reflect.get(window, SESSION_SLOT) === promise) Reflect.deleteProperty(window, SESSION_SLOT);
  }, SESSION_TIMEOUT_MS);
}
