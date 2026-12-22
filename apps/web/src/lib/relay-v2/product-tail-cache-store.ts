import { pageCacheAdmitted, spaceCatalogCacheAdmitted } from "@xmatrix/core-mbt";
import {
  PRODUCT_TAIL_CACHE_SCHEMA_VERSION,
  planProductTailCacheEviction,
  type ProductTailCacheEntry,
} from "./product-tail-cache";
import type { ChannelSnapshot, PageDocument, PageSummary } from "@xmatrix/protocol";
import {
  listScopedStorageKeys,
  readScopedStorage,
  removeScopedStorage,
  writeScopedStorage,
} from "../user-space-local-state";

const DB_NAME_PREFIX = "xmatrix-product-tail-cache";
const DB_VERSION = 4;
const CHANNELS_STORE = "channels";
const CATALOG_STORE = "catalog";
const SPACE_CATALOGS_STORE = "space_catalogs";
const PAGE_TREES_STORE = "page_trees";
const PAGE_DOCS_STORE = "page_docs";
const PAGE_REVISIONS_STORE = "page_revisions";
const ALL_STORES = [
  CHANNELS_STORE,
  CATALOG_STORE,
  SPACE_CATALOGS_STORE,
  PAGE_TREES_STORE,
  PAGE_DOCS_STORE,
  PAGE_REVISIONS_STORE,
] as const;
const STORE_KEY_PATHS: ReadonlyArray<readonly [string, string]> = [
  [CHANNELS_STORE, "channelId"],
  [CATALOG_STORE, "key"],
  [SPACE_CATALOGS_STORE, "spaceId"],
  [PAGE_TREES_STORE, "spaceId"],
  [PAGE_DOCS_STORE, "key"],
  [PAGE_REVISIONS_STORE, "key"],
];
const CATALOG_KEY = "current";
const CATALOG_CHANNEL_LIMIT = 2_000;
const SPACE_CATALOG_LIMIT = 16;
const PAGE_DOC_LIMIT = 48;
const PAGE_REVISION_LIMIT = 80;
const LAST_CATALOG_USER_STORAGE_KEY = "xmatrix-product-tail-cache:last-catalog-user";
const SYNC_STARTUP_CATALOG_STORAGE_PREFIX = "xmatrix-startup-catalog-mirror:v1:";
const SYNC_STARTUP_CATALOG_MAX_CHANNELS = 32;
const SYNC_STARTUP_TAIL_STORAGE_PREFIX = "xmatrix-startup-tail-mirror:v1:";
const SYNC_STARTUP_TAIL_MAX_CHANNELS = 4;
const SYNC_STARTUP_TAIL_MAX_BYTES = 128 * 1024;
const EVICTION_CHECK_EVERY_PUTS = 25;
const OPEN_EVICTION_DELAY_MS = 5_000;

export interface ProductTailCacheStoreNamespace {
  hubOrigin: string;
  userId: string;
  clientProfileId: string;
}

interface ProductChannelCatalogSnapshot {
  key: typeof CATALOG_KEY;
  userId: string;
  cachedAt: number;
  channels: ChannelSnapshot[];
}

interface ProductSpaceCatalogSnapshot {
  spaceId: string;
  userId: string;
  cachedAt: number;
  channels: ChannelSnapshot[];
}

interface ProductPageTreeSnapshot {
  spaceId: string;
  userId: string;
  cachedAt: number;
  pages: PageSummary[];
}

interface ProductPageDocumentSnapshot {
  key: string;
  spaceId: string;
  pageId: string;
  userId: string;
  cachedAt: number;
  page: PageDocument;
}

interface ProductPageRevisionSnapshot {
  key: string;
  spaceId: string;
  pageId: string;
  revision: number;
  userId: string;
  cachedAt: number;
  body: string;
  page?: PageDocument;
}

const pageDocKey = (spaceId: string, pageId: string) => `${spaceId}\u0000${pageId}`;
const pageRevisionKey = (spaceId: string, pageId: string, revision: number) =>
  `${spaceId}\u0000${pageId}\u0000${revision}`;
const syncStartupCatalogKey = (userId: string, spaceId: string | null) =>
  `${SYNC_STARTUP_CATALOG_STORAGE_PREFIX}${userId}:${spaceId || "__all__"}`;
const syncStartupTailKey = (userId: string, channelId: string) =>
  `${SYNC_STARTUP_TAIL_STORAGE_PREFIX}${userId}:${channelId}`;

function removeStoragePrefix(prefix: string): void {
  for (const key of listScopedStorageKeys(prefix)) removeScopedStorage(key);
}

function catalogChannelForDisk(channel: ChannelSnapshot): ChannelSnapshot {
  const display = { ...channel };
  display.presence = undefined;
  delete display.visibleHumanMemberIds;
  if (channel.metadata && typeof channel.metadata === "object") {
    const slim: Record<string, unknown> = {};
    for (const key of ["kind", "threadRootChannelId", "threadRootMessageId", "dream"] as const) {
      if (channel.metadata[key] !== undefined) slim[key] = channel.metadata[key];
    }
    if (Object.keys(slim).length > 0) display.metadata = slim;
    else delete display.metadata;
  } else {
    delete display.metadata;
  }
  return display;
}

function writeSyncStartupCatalogMirror(
  userId: string,
  spaceId: string | null,
  channels: readonly ChannelSnapshot[],
): void {
  if (!userId) return;
  const key = syncStartupCatalogKey(userId, spaceId);
  if (channels.length === 0) {
    removeScopedStorage(key);
    return;
  }
  writeScopedStorage(
    key,
    JSON.stringify({
      userId,
      spaceId: spaceId || null,
      cachedAt: Date.now(),
      channels: channels.slice(0, SYNC_STARTUP_CATALOG_MAX_CHANNELS).map(catalogChannelForDisk),
    }),
  );
}

function writeSyncStartupTailMirror(userId: string, entry: ProductTailCacheEntry): void {
  if (!userId || !entry.channelId || entry.userId !== userId) return;
  if (entry.schemaVersion !== PRODUCT_TAIL_CACHE_SCHEMA_VERSION) return;
  try {
    const serialized = JSON.stringify(entry);
    if (serialized.length > SYNC_STARTUP_TAIL_MAX_BYTES) return;
    const key = syncStartupTailKey(userId, entry.channelId);
    writeScopedStorage(key, serialized);
    const keys = listScopedStorageKeys(`${SYNC_STARTUP_TAIL_STORAGE_PREFIX}${userId}:`);
    if (keys.length <= SYNC_STARTUP_TAIL_MAX_CHANNELS) return;
    const candidates = keys
      .filter((k) => k !== key)
      .map((k) => {
        try {
          const parsed = JSON.parse(readScopedStorage(k) ?? "") as {
            lastAccessAt?: unknown;
            cachedAt?: unknown
          };
          const ts = Number(parsed?.lastAccessAt ?? parsed?.cachedAt ?? 0);
          return { k, ts: Number.isFinite(ts) ? ts : 0 };
        } catch {
          return { k, ts: 0 };
        }
      })
      .sort((a, b) => a.ts - b.ts);
    const excess = keys.length - SYNC_STARTUP_TAIL_MAX_CHANNELS;
    for (let i = 0; i < excess && i < candidates.length; i += 1) {
      removeScopedStorage(candidates[i]!.k);
    }
  } catch {
    // Best-effort presentation mirror.
  }
}

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB request failed"));
  });
}

function awaitTransaction(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed"));
  });
}

async function deleteKeysWithPrefix(store: IDBObjectStore, prefix: string): Promise<void> {
  const keys = await request(store.getAllKeys()) as string[];
  for (const key of keys) {
    if (typeof key === "string" && key.startsWith(prefix)) store.delete(key);
  }
}

/**
 * Durable storage for admitted tail-cache entries. All failures degrade to
 * "no cache" (open returns null, reads return empty) — the cache is an
 * optimization and must never block the network path. Purges are awaited by
 * callers that need durability barriers.
 */
export class ProductTailCacheStore {
  private putCount = 0;
  private evictionTimer: ReturnType<typeof setTimeout> | null = null;
  private closed = false;
  private metadataByChannel: Map<string, Pick<ProductTailCacheEntry, "channelId" | "encodedBytes" | "lastAccessAt">> | null = null;
  private readonly diskCatalogProjection = new WeakMap<ChannelSnapshot, ChannelSnapshot>();

  private readonly projectCatalogChannel = (channel: ChannelSnapshot): ChannelSnapshot => {
    let projected = this.diskCatalogProjection.get(channel);
    if (!projected) {
      projected = catalogChannelForDisk(channel);
      this.diskCatalogProjection.set(channel, projected);
    }
    return projected;
  };

  private constructor(
    private readonly db: IDBDatabase,
    private readonly userId: string,
  ) {}

  private async readOne<T>(storeName: string, key: IDBValidKey): Promise<T | undefined> {
    const tx = this.db.transaction(storeName, "readonly");
    return await request(tx.objectStore(storeName).get(key)) as T | undefined;
  }

  private async putAndTrim(
    storeName: string,
    keyField: string,
    maxEntries: number,
    value: unknown,
  ): Promise<void> {
    const tx = this.db.transaction(storeName, "readwrite");
    tx.objectStore(storeName).put(value);
    await awaitTransaction(tx);
    await this.trimStoreByCachedAt(storeName, keyField, maxEntries);
  }

  private isPageDocAdmitted(
    row: ProductPageDocumentSnapshot | undefined,
    spaceId: string,
    pageId: string,
    knownServerRevision?: number,
  ): row is ProductPageDocumentSnapshot {
    if (!row?.page) return false;
    return pageCacheAdmitted({
      ownerMatch: row.userId === this.userId,
      spaceMatch: row.spaceId === spaceId,
      pageMatch: row.pageId === pageId && row.page.pageId === pageId,
      knownServerRevision,
      cachedRevision: row.page.headRevision ?? 0,
    });
  }

  private isPageRevAdmitted(
    row: ProductPageRevisionSnapshot | undefined,
    spaceId: string,
    pageId: string,
    revision: number,
  ): row is ProductPageRevisionSnapshot {
    if (!row) return false;
    return pageCacheAdmitted({
      ownerMatch: row.userId === this.userId,
      spaceMatch: row.spaceId === spaceId,
      pageMatch: row.pageId === pageId && row.revision === revision,
      knownServerRevision: revision,
      cachedRevision: row.revision,
    });
  }

  static async open(
    namespace: ProductTailCacheStoreNamespace,
  ): Promise<ProductTailCacheStore | null> {
    if (typeof indexedDB === "undefined") return null;
    try {
      const name =
        `${DB_NAME_PREFIX}:${namespace.hubOrigin}|${namespace.userId}|${namespace.clientProfileId}`;
      const openRequest = indexedDB.open(name, DB_VERSION);
      openRequest.onupgradeneeded = () => {
        const db = openRequest.result;
        for (const [storeName, keyPath] of STORE_KEY_PATHS) {
          if (!db.objectStoreNames.contains(storeName)) {
            db.createObjectStore(storeName, { keyPath });
          }
        }
      };
      const db = await request(openRequest);
      const store = new ProductTailCacheStore(db, namespace.userId);
      // Defer full-store LRU eviction off the critical startup path so open()
      // completes immediately and lets the first catalog/history paint land.
      store.scheduleIdleEviction();
      return store;
    } catch {
      return null;
    }
  }

  static lastCatalogUserId(): string | null {
    try {
      return window.localStorage.getItem(LAST_CATALOG_USER_STORAGE_KEY)?.trim() || null;
    } catch {
      return null;
    }
  }

  /**
   * Synchronous <1ms cold-start presentation mirror for the first screen of a
   * user's Space so cold launch paints immediately before IndexedDB opens.
   */
  static readSyncStartupCatalog(userId: string, spaceId?: string | null): ChannelSnapshot[] {
    if (!userId) return [];
    for (const keySpace of spaceId ? [spaceId, null] : [null]) {
      const raw = readScopedStorage(syncStartupCatalogKey(userId, keySpace));
      if (!raw) continue;
      try {
        const parsed = JSON.parse(raw) as { userId?: unknown; channels?: unknown };
        if (parsed?.userId !== userId || !Array.isArray(parsed.channels) || parsed.channels.length === 0) continue;
        const rows = (parsed.channels as ChannelSnapshot[]).slice(0, SYNC_STARTUP_CATALOG_MAX_CHANNELS);
        if (!spaceId) return rows;
        const scoped = rows.filter((ch) => ch && ch.spaceId === spaceId);
        if (scoped.length > 0) return scoped;
      } catch {
        continue;
      }
    }
    return [];
  }

  /**
   * Synchronous <1ms warm-startup mirror for recently opened channels so warm
   * reloads hydrate `historyBook` + `openBundle` on Render 1 without waiting
   * for IndexedDB `open()`. Subject to the exact same provisional & catalog
   * `contentRevision` admission gates as IndexedDB entries.
   */
  static readSyncStartupTail(userId: string, channelId: string): ProductTailCacheEntry | null {
    if (!userId || !channelId) return null;
    const key = syncStartupTailKey(userId, channelId);
    const raw = readScopedStorage(key);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as ProductTailCacheEntry;
      if (
        !parsed
        || parsed.schemaVersion !== PRODUCT_TAIL_CACHE_SCHEMA_VERSION
        || parsed.userId !== userId
        || parsed.channelId !== channelId
        || !Array.isArray(parsed.messages)
      ) {
        removeScopedStorage(key);
        return null;
      }
      // Page bodies and immutable revisions live only in IndexedDB. Admitting
      // the mirror first would mark the window ready without its edit cards.
      if (parsed.openBundle?.pageDocIds?.length || parsed.openBundle?.pageRevisionRefs?.length) return null;
      return parsed;
    } catch {
      removeScopedStorage(key);
      return null;
    }
  }

  static deleteSyncStartupTail(userId: string, channelId: string): void {
    if (userId && channelId) removeScopedStorage(syncStartupTailKey(userId, channelId));
  }

  /** Fast single-key read for the active route channel so cold open never waits on an 8 MB getAll(). */
  async read(channelId: string): Promise<ProductTailCacheEntry | null> {
    if (!channelId) return null;
    try {
      const row = await this.readOne<ProductTailCacheEntry>(CHANNELS_STORE, channelId);
      if (!row) return null;
      if (row.schemaVersion === PRODUCT_TAIL_CACHE_SCHEMA_VERSION && row.userId === this.userId) {
        return row;
      }
      void this.delete(channelId);
      return null;
    } catch {
      return null;
    }
  }

  async readAll(): Promise<ProductTailCacheEntry[]> {
    try {
      const tx = this.db.transaction(CHANNELS_STORE, "readonly");
      const rows = await request(tx.objectStore(CHANNELS_STORE).getAll()) as ProductTailCacheEntry[];
      const valid: ProductTailCacheEntry[] = [];
      for (const row of rows) {
        if (!row) continue;
        if (row.schemaVersion === PRODUCT_TAIL_CACHE_SCHEMA_VERSION && row.userId === this.userId) {
          valid.push(row);
        } else if (typeof row.channelId === "string" && row.channelId) {
          // Stale-schema bytes are invisible to admission AND to the byte
          // budget; reclaim them instead of letting them sit forever.
          void this.delete(row.channelId);
        }
      }
      this.metadataByChannel = new Map(
        valid.map((entry) => [
          entry.channelId,
          { channelId: entry.channelId, encodedBytes: entry.encodedBytes, lastAccessAt: entry.lastAccessAt },
        ]),
      );
      return valid;
    } catch {
      return [];
    }
  }

  hasKnownKey(channelId: string): boolean | undefined {
    return this.metadataByChannel ? this.metadataByChannel.has(channelId) : undefined;
  }

  async put(entry: ProductTailCacheEntry): Promise<void> {
    await this.putMany([entry]);
  }

  async putMany(entries: readonly ProductTailCacheEntry[], deleteIds: readonly string[] = []): Promise<void> {
    if (entries.length === 0 && deleteIds.length === 0) return;
    try {
      const tx = this.db.transaction(CHANNELS_STORE, "readwrite");
      const store = tx.objectStore(CHANNELS_STORE);
      for (const entry of entries) store.put(entry);
      for (const channelId of deleteIds) store.delete(channelId);
      if (this.metadataByChannel) {
        for (const entry of entries) {
          this.metadataByChannel.set(entry.channelId, {
            channelId: entry.channelId,
            encodedBytes: entry.encodedBytes,
            lastAccessAt: entry.lastAccessAt,
          });
        }
        for (const channelId of deleteIds) this.metadataByChannel.delete(channelId);
      }
      await awaitTransaction(tx);
      for (const entry of entries) writeSyncStartupTailMirror(this.userId, entry);
      for (const channelId of deleteIds) ProductTailCacheStore.deleteSyncStartupTail(this.userId, channelId);
      if (entries.length > 0) {
        const beforeBuckets = Math.floor(this.putCount / EVICTION_CHECK_EVERY_PUTS);
        this.putCount += entries.length;
        if (Math.floor(this.putCount / EVICTION_CHECK_EVERY_PUTS) > beforeBuckets) {
          await this.enforceBudget();
        }
      }
    } catch {
      this.metadataByChannel = null;
    }
  }

  async readCatalog(): Promise<ChannelSnapshot[]> {
    try {
      const row = await this.readOne<ProductChannelCatalogSnapshot>(CATALOG_STORE, CATALOG_KEY);
      if (!row || row.userId !== this.userId || !Array.isArray(row.channels)) return [];
      return row.channels.slice(0, CATALOG_CHANNEL_LIMIT);
    } catch {
      return [];
    }
  }

  async putCatalog(channels: ChannelSnapshot[]): Promise<void> {
    try {
      const snapshot: ProductChannelCatalogSnapshot = {
        key: CATALOG_KEY,
        userId: this.userId,
        cachedAt: Date.now(),
        channels: channels.slice(0, CATALOG_CHANNEL_LIMIT).map(this.projectCatalogChannel),
      };
      const tx = this.db.transaction(CATALOG_STORE, "readwrite");
      tx.objectStore(CATALOG_STORE).put(snapshot);
      await awaitTransaction(tx);
      window.localStorage.setItem(LAST_CATALOG_USER_STORAGE_KEY, this.userId);
      writeSyncStartupCatalogMirror(this.userId, null, snapshot.channels);
    } catch {
      // Catalog persistence is presentation-only; the network path continues.
    }
  }

  async readSpaceCatalog(spaceId: string): Promise<ChannelSnapshot[]> {
    try {
      const row = await this.readOne<ProductSpaceCatalogSnapshot>(SPACE_CATALOGS_STORE, spaceId);
      if (!row || !Array.isArray(row.channels)) return [];
      const admitted = spaceCatalogCacheAdmitted({
        ownerMatch: row.userId === this.userId,
        spaceMatch: row.spaceId === spaceId,
        channelCount: row.channels.length,
      });
      return admitted ? row.channels.slice(0, CATALOG_CHANNEL_LIMIT) : [];
    } catch {
      return [];
    }
  }

  async putSpaceCatalog(spaceId: string, channels: ChannelSnapshot[]): Promise<void> {
    if (!spaceId || channels.length === 0) return;
    try {
      const snapshot: ProductSpaceCatalogSnapshot = {
        spaceId,
        userId: this.userId,
        cachedAt: Date.now(),
        channels: channels.slice(0, CATALOG_CHANNEL_LIMIT).map(this.projectCatalogChannel),
      };
      await this.putAndTrim(SPACE_CATALOGS_STORE, "spaceId", SPACE_CATALOG_LIMIT, snapshot);
      writeSyncStartupCatalogMirror(this.userId, spaceId, snapshot.channels);
    } catch {
      // Presentation-only cache; network remains authoritative.
    }
  }

  async readPageTree(spaceId: string): Promise<PageSummary[] | null> {
    try {
      const row = await this.readOne<ProductPageTreeSnapshot>(PAGE_TREES_STORE, spaceId);
      if (!row || row.userId !== this.userId || row.spaceId !== spaceId || !Array.isArray(row.pages)) return null;
      return row.pages;
    } catch {
      return null;
    }
  }

  async putPageTree(spaceId: string, pages: PageSummary[]): Promise<void> {
    if (!spaceId) return;
    try {
      await this.putAndTrim(PAGE_TREES_STORE, "spaceId", SPACE_CATALOG_LIMIT, {
        spaceId,
        userId: this.userId,
        cachedAt: Date.now(),
        pages,
      } satisfies ProductPageTreeSnapshot);
    } catch {}
  }

  async readPageDoc(spaceId: string, pageId: string, knownServerRevision?: number): Promise<PageDocument | null> {
    try {
      const row = await this.readOne<ProductPageDocumentSnapshot>(PAGE_DOCS_STORE, pageDocKey(spaceId, pageId));
      return this.isPageDocAdmitted(row, spaceId, pageId, knownServerRevision) ? row.page : null;
    } catch {
      return null;
    }
  }

  async putPageDoc(spaceId: string, page: PageDocument): Promise<void> {
    if (!spaceId || !page?.pageId) return;
    try {
      await this.putAndTrim(PAGE_DOCS_STORE, "key", PAGE_DOC_LIMIT, {
        key: pageDocKey(spaceId, page.pageId),
        spaceId,
        pageId: page.pageId,
        userId: this.userId,
        cachedAt: Date.now(),
        page,
      } satisfies ProductPageDocumentSnapshot);
    } catch {}
  }

  /** Presentation-only lookup for an immutable page revision body (0 RTT across reloads). */
  async readPageRevision(spaceId: string, pageId: string, revision: number): Promise<string | null> {
    if (!spaceId || !pageId || !Number.isSafeInteger(revision) || revision < 1) return null;
    try {
      const row = await this.readOne<ProductPageRevisionSnapshot>(
        PAGE_REVISIONS_STORE,
        pageRevisionKey(spaceId, pageId, revision),
      );
      return row && typeof row.body === "string" && this.isPageRevAdmitted(row, spaceId, pageId, revision)
        ? row.body
        : null;
    } catch {
      return null;
    }
  }

  /** Write-through persistence for an immutable page revision body. */
  async putPageRevision(spaceId: string, pageId: string, revision: number, body: string): Promise<void> {
    if (!spaceId || !pageId || !Number.isSafeInteger(revision) || revision < 1) return;
    try {
      await this.putAndTrim(PAGE_REVISIONS_STORE, "key", PAGE_REVISION_LIMIT, {
        key: pageRevisionKey(spaceId, pageId, revision),
        spaceId,
        pageId,
        revision,
        userId: this.userId,
        cachedAt: Date.now(),
        body,
      } satisfies ProductPageRevisionSnapshot);
    } catch {}
  }

  /** Single-transaction batch read of PageDocuments and immutable PageRevisions for a Flow open bundle. */
  async readPageBundleSnapshots(
    spaceId: string,
    docPageIds: readonly string[],
    revisionRefs: ReadonlyArray<{ readonly pageId: string; readonly revision: number }>,
    knownHeadRevisions?: Readonly<Record<string, number>>,
  ): Promise<{ pageDocuments: Record<string, PageDocument>; pageRevisions: Record<string, PageDocument> }> {
    const pageDocuments: Record<string, PageDocument> = {};
    const pageRevisions: Record<string, PageDocument> = {};
    if (!spaceId || (docPageIds.length === 0 && revisionRefs.length === 0)) {
      return { pageDocuments, pageRevisions };
    }
    try {
      const uniqueDocs = [...new Set(docPageIds.filter((id) => typeof id === "string" && id.length > 0))];
      const uniqueRevs = new Map<string, { pageId: string; revision: number }>();
      for (const ref of revisionRefs) {
        if (!ref?.pageId || !Number.isSafeInteger(ref.revision) || ref.revision < 1) continue;
        uniqueRevs.set(`${ref.pageId}:${ref.revision}`, { pageId: ref.pageId, revision: ref.revision });
      }
      const tx = this.db.transaction([PAGE_DOCS_STORE, PAGE_REVISIONS_STORE], "readonly");
      const docStore = tx.objectStore(PAGE_DOCS_STORE);
      const revStore = tx.objectStore(PAGE_REVISIONS_STORE);
      const [docRows, revRows] = await Promise.all([
        Promise.all(uniqueDocs.map((pageId) =>
          request(docStore.get(pageDocKey(spaceId, pageId))).then(
            (row) => [pageId, row as ProductPageDocumentSnapshot | undefined] as const,
          ),
        )),
        Promise.all([...uniqueRevs.entries()].map(([bundleKey, ref]) =>
          request(revStore.get(pageRevisionKey(spaceId, ref.pageId, ref.revision))).then(
            (row) => [bundleKey, ref, row as ProductPageRevisionSnapshot | undefined] as const,
          ),
        )),
      ]);
      for (const [pageId, row] of docRows) {
        if (this.isPageDocAdmitted(row, spaceId, pageId, knownHeadRevisions?.[pageId])) {
          pageDocuments[pageId] = row.page;
        }
      }
      for (const [bundleKey, ref, row] of revRows) {
        if (row?.page && row.page.pageId === ref.pageId && this.isPageRevAdmitted(row, spaceId, ref.pageId, ref.revision)) {
          pageRevisions[bundleKey] = row.page;
        }
      }
    } catch {}
    return { pageDocuments, pageRevisions };
  }

  /** Single-transaction write-through for PageDocuments and immutable PageRevisions from an open bundle. */
  async putPageBundleSnapshots(
    spaceId: string,
    docs: ReadonlyArray<PageDocument>,
    revisions: ReadonlyArray<{ readonly pageId: string; readonly revision: number; readonly page: PageDocument }>,
  ): Promise<void> {
    if (!spaceId || (docs.length === 0 && revisions.length === 0)) return;
    try {
      const now = Date.now();
      const tx = this.db.transaction([PAGE_DOCS_STORE, PAGE_REVISIONS_STORE], "readwrite");
      const docStore = tx.objectStore(PAGE_DOCS_STORE);
      const revStore = tx.objectStore(PAGE_REVISIONS_STORE);
      let wroteDocs = false;
      let wroteRevs = false;
      for (const page of docs) {
        if (!page?.pageId) continue;
        docStore.put({
          key: pageDocKey(spaceId, page.pageId),
          spaceId,
          pageId: page.pageId,
          userId: this.userId,
          cachedAt: now,
          page,
        } satisfies ProductPageDocumentSnapshot);
        wroteDocs = true;
      }
      for (const item of revisions) {
        if (
          !item?.pageId
          || !item.page?.pageId
          || item.page.pageId !== item.pageId
          || !Number.isSafeInteger(item.revision)
          || item.revision < 1
        ) {
          continue;
        }
        revStore.put({
          key: pageRevisionKey(spaceId, item.pageId, item.revision),
          spaceId,
          pageId: item.pageId,
          revision: item.revision,
          userId: this.userId,
          cachedAt: now,
          body: item.page.body,
          page: item.page,
        } satisfies ProductPageRevisionSnapshot);
        wroteRevs = true;
      }
      await awaitTransaction(tx);
      if (wroteDocs) await this.trimStoreByCachedAt(PAGE_DOCS_STORE, "key", PAGE_DOC_LIMIT);
      if (wroteRevs) await this.trimStoreByCachedAt(PAGE_REVISIONS_STORE, "key", PAGE_REVISION_LIMIT);
    } catch {}
  }

  private async trimStoreByCachedAt(storeName: string, keyField: string, maxEntries: number): Promise<void> {
    const tx = this.db.transaction(storeName, "readwrite");
    const store = tx.objectStore(storeName);
    if (await request(store.count()) <= maxEntries) return;
    const rows = await request(store.getAll()) as Array<Record<string, unknown>>;
    if (rows.length <= maxEntries) return;
    rows.sort((left, right) => Number(left.cachedAt ?? 0) - Number(right.cachedAt ?? 0));
    const excess = rows.length - maxEntries;
    for (let i = 0; i < excess; i += 1) {
      const key = rows[i]?.[keyField];
      if (typeof key === "string") store.delete(key);
    }
    await awaitTransaction(tx);
  }

  async delete(channelId: string): Promise<void> {
    ProductTailCacheStore.deleteSyncStartupTail(this.userId, channelId);
    try {
      const tx = this.db.transaction(CHANNELS_STORE, "readwrite");
      tx.objectStore(CHANNELS_STORE).delete(channelId);
      this.metadataByChannel?.delete(channelId);
      await awaitTransaction(tx);
    } catch {
      this.metadataByChannel = null;
    }
  }

  /** Durably purges one channel's cached tail and removes it from persisted catalog snapshots and mirrors. */
  async deleteCatalogChannel(channelId: string, spaceId?: string | null): Promise<void> {
    if (!channelId) return;
    ProductTailCacheStore.deleteSyncStartupTail(this.userId, channelId);
    try {
      const tx = this.db.transaction([CHANNELS_STORE, CATALOG_STORE, SPACE_CATALOGS_STORE], "readwrite");
      tx.objectStore(CHANNELS_STORE).delete(channelId);
      this.metadataByChannel?.delete(channelId);
      const catalogStore = tx.objectStore(CATALOG_STORE);
      const catalogRow = await request(catalogStore.get(CATALOG_KEY)) as ProductChannelCatalogSnapshot | undefined;
      let nextCatalog: ChannelSnapshot[] | null = null;
      if (catalogRow && catalogRow.userId === this.userId && Array.isArray(catalogRow.channels)) {
        const filtered = catalogRow.channels.filter((row) => row.id !== channelId);
        if (filtered.length !== catalogRow.channels.length) {
          nextCatalog = filtered;
          catalogStore.put({ ...catalogRow, channels: filtered });
        }
      }
      const spaceStore = tx.objectStore(SPACE_CATALOGS_STORE);
      const updatedSpaces: Array<{ spaceId: string; channels: ChannelSnapshot[] }> = [];
      const spaceRows = spaceId
        ? [await request(spaceStore.get(spaceId)) as ProductSpaceCatalogSnapshot | undefined]
        : (await request(spaceStore.getAll()) as ProductSpaceCatalogSnapshot[]);
      for (const spaceRow of spaceRows) {
        if (!spaceRow || spaceRow.userId !== this.userId || !Array.isArray(spaceRow.channels)) continue;
        const filtered = spaceRow.channels.filter((row) => row.id !== channelId);
        if (filtered.length !== spaceRow.channels.length) {
          updatedSpaces.push({ spaceId: spaceRow.spaceId, channels: filtered });
          spaceStore.put({ ...spaceRow, channels: filtered });
        }
      }
      await awaitTransaction(tx);
      if (nextCatalog) writeSyncStartupCatalogMirror(this.userId, null, nextCatalog);
      for (const updated of updatedSpaces) {
        writeSyncStartupCatalogMirror(this.userId, updated.spaceId, updated.channels);
      }
    } catch {
      this.metadataByChannel = null;
    }
  }

  async clear(): Promise<void> {
    if (this.userId) removeStoragePrefix(`${SYNC_STARTUP_TAIL_STORAGE_PREFIX}${this.userId}:`);
    try {
      const tx = this.db.transaction(CHANNELS_STORE, "readwrite");
      tx.objectStore(CHANNELS_STORE).clear();
      this.metadataByChannel?.clear();
      await awaitTransaction(tx);
    } catch {
      this.metadataByChannel = null;
    }
  }

  /** Synchronously removes startup catalog/tail mirrors and last-catalog marker from localStorage. */
  static clearStartupMirrors(userId?: string | null): void {
    const target = userId?.trim() || null;
    if (target) {
      if (readScopedStorage(LAST_CATALOG_USER_STORAGE_KEY)?.trim() === target) {
        removeScopedStorage(LAST_CATALOG_USER_STORAGE_KEY);
      }
      removeStoragePrefix(`${SYNC_STARTUP_CATALOG_STORAGE_PREFIX}${target}:`);
      removeStoragePrefix(`${SYNC_STARTUP_TAIL_STORAGE_PREFIX}${target}:`);
      return;
    }
    removeScopedStorage(LAST_CATALOG_USER_STORAGE_KEY);
    removeStoragePrefix(SYNC_STARTUP_CATALOG_STORAGE_PREFIX);
    removeStoragePrefix(SYNC_STARTUP_TAIL_STORAGE_PREFIX);
  }

  /** Durably purges one page's cached document and historical revisions. */
  async deletePageDoc(spaceId: string, pageId: string): Promise<void> {
    if (!spaceId || !pageId) return;
    try {
      const tx = this.db.transaction([PAGE_DOCS_STORE, PAGE_REVISIONS_STORE], "readwrite");
      tx.objectStore(PAGE_DOCS_STORE).delete(pageDocKey(spaceId, pageId));
      await deleteKeysWithPrefix(tx.objectStore(PAGE_REVISIONS_STORE), `${spaceId}:${pageId}:`);
      await awaitTransaction(tx);
    } catch {}
  }

  /** Durably purges one Space's cached page tree. */
  async deletePageTree(spaceId: string): Promise<void> {
    if (!spaceId) return;
    try {
      const tx = this.db.transaction(PAGE_TREES_STORE, "readwrite");
      tx.objectStore(PAGE_TREES_STORE).delete(spaceId);
      await awaitTransaction(tx);
    } catch {}
  }

  /** Durably purges all cached channels, catalogs, startup mirrors, and Memory pages for a revoked/deleted Space. */
  async deleteSpaceData(spaceId: string): Promise<void> {
    if (!spaceId) return;
    removeScopedStorage(syncStartupCatalogKey(this.userId, spaceId));
    try {
      const tx = this.db.transaction([...ALL_STORES], "readwrite");
      const removedChannelIds = new Set<string>();
      const spaceStore = tx.objectStore(SPACE_CATALOGS_STORE);
      const spaceRow = await request(spaceStore.get(spaceId)) as ProductSpaceCatalogSnapshot | undefined;
      for (const ch of spaceRow?.channels ?? []) removedChannelIds.add(ch.id);
      spaceStore.delete(spaceId);

      const catalogStore = tx.objectStore(CATALOG_STORE);
      const catalogRow = await request(catalogStore.get(CATALOG_KEY)) as ProductChannelCatalogSnapshot | undefined;
      let nextCatalog: ChannelSnapshot[] | null = null;
      if (catalogRow && catalogRow.userId === this.userId && Array.isArray(catalogRow.channels)) {
        const filtered: ChannelSnapshot[] = [];
        for (const row of catalogRow.channels) {
          if (row.spaceId === spaceId) removedChannelIds.add(row.id);
          else filtered.push(row);
        }
        if (filtered.length !== catalogRow.channels.length) {
          nextCatalog = filtered;
          catalogStore.put({ ...catalogRow, channels: filtered });
        }
      }

      const channelsStore = tx.objectStore(CHANNELS_STORE);
      for (const row of await request(channelsStore.getAll()) as ProductTailCacheEntry[]) {
        if (row.openBundle?.spaceId === spaceId || removedChannelIds.has(row.channelId)) {
          removedChannelIds.add(row.channelId);
          channelsStore.delete(row.channelId);
          this.metadataByChannel?.delete(row.channelId);
        }
      }

      tx.objectStore(PAGE_TREES_STORE).delete(spaceId);
      await deleteKeysWithPrefix(tx.objectStore(PAGE_DOCS_STORE), `${spaceId}:`);
      await deleteKeysWithPrefix(tx.objectStore(PAGE_REVISIONS_STORE), `${spaceId}:`);

      await awaitTransaction(tx);
      for (const channelId of removedChannelIds) {
        ProductTailCacheStore.deleteSyncStartupTail(this.userId, channelId);
      }
      if (nextCatalog !== null) writeSyncStartupCatalogMirror(this.userId, null, nextCatalog);
    } catch {
      this.metadataByChannel = null;
    }
  }

  async clearAll(): Promise<void> {
    try {
      const tx = this.db.transaction([...ALL_STORES], "readwrite");
      for (const storeName of ALL_STORES) tx.objectStore(storeName).clear();
      this.metadataByChannel?.clear();
      await awaitTransaction(tx);
    } catch {
      this.metadataByChannel = null;
    } finally {
      ProductTailCacheStore.clearStartupMirrors(this.userId);
    }
  }

  private scheduleIdleEviction(): void {
    if (this.closed || this.evictionTimer !== null) return;
    this.evictionTimer = setTimeout(() => {
      this.evictionTimer = null;
      if (!this.closed) void this.enforceBudget().catch(() => undefined);
    }, OPEN_EVICTION_DELAY_MS);
  }

  private async enforceBudget(): Promise<void> {
    if (this.closed) return;
    const summaries = this.metadataByChannel
      ? Array.from(this.metadataByChannel.values())
      : await this.readAll();
    if (this.closed) return;
    const evictions = planProductTailCacheEviction(summaries);
    if (evictions.length > 0 && !this.closed) await this.putMany([], evictions);
  }

  close(): void {
    this.closed = true;
    if (this.evictionTimer !== null) {
      clearTimeout(this.evictionTimer);
      this.evictionTimer = null;
    }
    try {
      this.db.close();
    } catch {}
  }
}
