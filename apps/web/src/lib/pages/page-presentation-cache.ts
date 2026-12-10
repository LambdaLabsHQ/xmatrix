"use client";

import type { PageDocument, PageSummary } from "@xmatrix/protocol";
import { browserTailCacheNamespace } from "@/components/dashboard/workspace-shell-modules";
import { ProductTailCacheStore } from "@/lib/relay-v2/product-tail-cache-store";

let activeUserId: string | null = null;
let activeStorePromise: Promise<ProductTailCacheStore | null> | null = null;
let activeStore: ProductTailCacheStore | null = null;

function closeActiveStore(): void {
  const previous = activeStore;
  activeStore = null;
  activeStorePromise = null;
  activeUserId = null;
  previous?.close();
}

/**
 * Reuses a single per-user IndexedDB handle across Page tree & document reads/writes
 * instead of calling `indexedDB.open()` + `close()` on every Page access (which
 * triggers 15-50ms IPC stalls in iOS WKWebView).
 */
async function acquireStore(userId: string): Promise<ProductTailCacheStore | null> {
  if (activeUserId !== userId) {
    closeActiveStore();
    activeUserId = userId;
  }
  if (activeStore) return activeStore;
  if (!activeStorePromise) {
    const requestedUserId = userId;
    activeStorePromise = ProductTailCacheStore.open(browserTailCacheNamespace(requestedUserId)).then((opened) => {
      if (activeUserId !== requestedUserId) {
        opened?.close();
        return null;
      }
      if (!opened) {
        activeStorePromise = null;
        return null;
      }
      activeStore = opened;
      return opened;
    }).catch(() => {
      if (activeUserId === requestedUserId) activeStorePromise = null;
      return null;
    });
  }
  return activeStorePromise;
}

async function withStore<T>(
  userId: string | null | undefined,
  action: (store: ProductTailCacheStore) => Promise<T>,
  fallback: T,
): Promise<T> {
  if (!userId) return fallback;
  const store = await acquireStore(userId);
  if (!store) return fallback;
  try {
    return await action(store);
  } catch {
    closeActiveStore();
    return fallback;
  }
}

/** Presentation-only IndexedDB lookup for a Space's Page tree; Hub remains authoritative. */
export function readCachedPageTree(userId: string | null | undefined, spaceId: string): Promise<PageSummary[] | null> {
  return withStore(userId, (store) => store.readPageTree(spaceId), null);
}

/** Write-through persistence for an authenticated Space Page tree. */
export function writeCachedPageTree(userId: string | null | undefined, spaceId: string, pages: PageSummary[]): Promise<void> {
  return withStore(userId, (store) => store.putPageTree(spaceId, pages), undefined);
}

/** Presentation-only IndexedDB lookup for a Page document, verified against known server head revision. */
export function readCachedPageDocument(
  userId: string | null | undefined,
  spaceId: string,
  pageId: string,
  knownServerRevision?: number,
): Promise<PageDocument | null> {
  return withStore(userId, (store) => store.readPageDoc(spaceId, pageId, knownServerRevision), null);
}

/** Write-through persistence for an authenticated Page document. */
export function writeCachedPageDocument(userId: string | null | undefined, spaceId: string, page: PageDocument): Promise<void> {
  return withStore(userId, (store) => store.putPageDoc(spaceId, page), undefined);
}
