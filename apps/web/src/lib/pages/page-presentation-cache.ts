"use client";

import type { PageDocument, PageSummary } from "@xmatrix/protocol";
import { browserTailCacheNamespace } from "@/components/dashboard/workspace-shell-helpers";
import { ProductTailCacheStore } from "@/lib/relay-v2/product-tail-cache-store";

interface PagePresentationStoreSlot {
  userId: string;
  store: ProductTailCacheStore | null;
  pending: Promise<ProductTailCacheStore | null> | null;
}

const pagePresentationStoreByScope = new WeakMap<object, PagePresentationStoreSlot>();

function presentationScopeKey(): object {
  return typeof window !== "undefined" ? window : globalThis;
}

/** Closes and detaches any pooled Page presentation IDB store for the current window. */
export function closeCachedPagePresentationStore(): void {
  const scope = presentationScopeKey();
  const previous = pagePresentationStoreByScope.get(scope);
  pagePresentationStoreByScope.delete(scope);
  previous?.store?.close();
}

/**
 * Reuses a single per-user IndexedDB handle bound to the current window across
 * Page tree & document reads/writes instead of calling `indexedDB.open()` + `close()`
 * on every Page access (which triggers 15-50ms IPC stalls in iOS WKWebView).
 */
async function acquireStore(userId: string): Promise<ProductTailCacheStore | null> {
  const scope = presentationScopeKey();
  const existing = pagePresentationStoreByScope.get(scope);
  if (existing && existing.userId !== userId) {
    closeCachedPagePresentationStore();
  }
  const slot = pagePresentationStoreByScope.get(scope);
  if (slot?.store) return slot.store;
  if (slot?.pending) return slot.pending;

  let namespace: ReturnType<typeof browserTailCacheNamespace>;
  try {
    namespace = browserTailCacheNamespace(userId);
  } catch {
    return null;
  }

  const nextSlot: PagePresentationStoreSlot = { userId, store: null, pending: null };
  pagePresentationStoreByScope.set(scope, nextSlot);
  nextSlot.pending = ProductTailCacheStore.open(namespace).then((opened) => {
    if (pagePresentationStoreByScope.get(scope) !== nextSlot) {
      opened?.close();
      return null;
    }
    if (!opened) {
      pagePresentationStoreByScope.delete(scope);
      return null;
    }
    nextSlot.store = opened;
    nextSlot.pending = null;
    return opened;
  }).catch(() => {
    if (pagePresentationStoreByScope.get(scope) === nextSlot) {
      pagePresentationStoreByScope.delete(scope);
    }
    return null;
  });
  return nextSlot.pending;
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
    closeCachedPagePresentationStore();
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

/** Presentation-only IndexedDB lookup for an immutable historical Page revision body. */
export function readCachedPageRevisionBody(
  userId: string | null | undefined,
  spaceId: string,
  pageId: string,
  revision: number,
): Promise<string | null> {
  return withStore(userId, (store) => store.readPageRevision(spaceId, pageId, revision), null);
}

/** Write-through persistence for an immutable historical Page revision body. */
export function writeCachedPageRevisionBody(
  userId: string | null | undefined,
  spaceId: string,
  pageId: string,
  revision: number,
  body: string,
): Promise<void> {
  return withStore(userId, (store) => store.putPageRevision(spaceId, pageId, revision, body), undefined);
}

/** Durably purges one revoked/reset Page document and its cached revisions from IDB. */
export function deleteCachedPageDocument(
  userId: string | null | undefined,
  spaceId: string,
  pageId: string,
): Promise<void> {
  return withStore(userId, (store) => store.deletePageDoc(spaceId, pageId), undefined);
}

/** Durably purges one revoked/deleted Space's cached channels and pages from IDB. */
export function deleteCachedSpaceData(
  userId: string | null | undefined,
  spaceId: string,
): Promise<void> {
  return withStore(userId, (store) => store.deleteSpaceData(spaceId), undefined);
}

/** Durably clears all cached presentation stores for `userId` and closes any pooled IDB handle. */
export async function clearCachedPagePresentationData(userId: string | null | undefined): Promise<void> {
  if (userId) {
    await withStore(userId, (store) => store.clearAll(), undefined);
  }
  closeCachedPagePresentationStore();
}
