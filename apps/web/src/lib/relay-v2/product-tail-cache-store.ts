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

function pageDocKey(spaceId: string, pageId: string): string {
  return `${spaceId}\u0000${pageId}`;
}

function pageRevisionKey(spaceId: string, pageId: string, revision: number): string {
  return `${spaceId}\u0000${pageId}\u0000${revision}`;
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

function syncStartupCatalogKey(userId: string, spaceId: string | null): string {
  return `${SYNC_STARTUP_CATALOG_STORAGE_PREFIX}${userId}:${spaceId || "__all__"}`;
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
  const bounded = channels.slice(0, SYNC_STARTUP_CATALOG_MAX_CHANNELS).map(catalogChannelForDisk);
  writeScopedStorage(
    key,
    JSON.stringify({ userId, spaceId: spaceId || null, cachedAt: Date.now(), channels: bounded }),
  );
}

function clearSyncStartupCatalogMirrors(userId: string): void {
  if (!userId) return;
  const prefix = `${SYNC_STARTUP_CATALOG_STORAGE_PREFIX}${userId}:`;
  for (const key of listScopedStorageKeys(prefix)) {
    removeScopedStorage(key);
  }
  clearSyncStartupTailMirrors(userId);
}

function syncStartupTailKey(userId: string, channelId: string): string {
  return `${SYNC_STARTUP_TAIL_STORAGE_PREFIX}${userId}:${channelId}`;
}

function writeSyncStartupTailMirror(userId: string, entry: ProductTailCacheEntry): void {
  if (!userId || !entry.channelId || entry.userId !== userId) return;
  if (entry.schemaVersion !== PRODUCT_TAIL_CACHE_SCHEMA_VERSION) return;
  try {
    const serialized = JSON.stringify(entry);
    if (serialized.length > SYNC_STARTUP_TAIL_MAX_BYTES) return;
    const key = syncStartupTailKey(userId, entry.channelId);
    writeScopedStorage(key, serialized);
    const prefix = `${SYNC_STARTUP_TAIL_STORAGE_PREFIX}${userId}:`;
    const keys = listScopedStorageKeys(prefix);
    if (keys.length > SYNC_STARTUP_TAIL_MAX_CHANNELS) {
      const candidates = keys
        .filter((k) => k !== key)
        .map((k) => {
          try {
            const parsed = JSON.parse(readScopedStorage(k) ?? "") as { lastAccessAt?: unknown; cachedAt?: unknown };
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
    }
  } catch {
    // Best-effort presentation mirror.
  }
}

function deleteSyncStartupTailMirror(userId: string, channelId: string): void {
  if (!userId || !channelId) return;
  removeScopedStorage(syncStartupTailKey(userId, channelId));
}

function clearSyncStartupTailMirrors(userId: string): void {
  if (!userId) return;
  const prefix = `${SYNC_STARTUP_TAIL_STORAGE_PREFIX}${userId}:`;
  for (const key of listScopedStorageKeys(prefix)) {
    removeScopedStorage(key);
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
        if (!db.objectStoreNames.contains(CHANNELS_STORE)) {
          db.createObjectStore(CHANNELS_STORE, { keyPath: "channelId" });
        }
        if (!db.objectStoreNames.contains(CATALOG_STORE)) {
          db.createObjectStore(CATALOG_STORE, { keyPath: "key" });
        }
        if (!db.objectStoreNames.contains(SPACE_CATALOGS_STORE)) {
          db.createObjectStore(SPACE_CATALOGS_STORE, { keyPath: "spaceId" });
        }
        if (!db.objectStoreNames.contains(PAGE_TREES_STORE)) {
          db.createObjectStore(PAGE_TREES_STORE, { keyPath: "spaceId" });
        }
        if (!db.objectStoreNames.contains(PAGE_DOCS_STORE)) {
          db.createObjectStore(PAGE_DOCS_STORE, { keyPath: "key" });
        }
        if (!db.objectStoreNames.contains(PAGE_REVISIONS_STORE)) {
          db.createObjectStore(PAGE_REVISIONS_STORE, { keyPath: "key" });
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
      const userId = window.localStorage.getItem(LAST_CATALOG_USER_STORAGE_KEY)?.trim();
      return userId || null;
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
    const candidates = spaceId ? [spaceId, null] : [null];
    for (const keySpace of candidates) {
      const raw = readScopedStorage(syncStartupCatalogKey(userId, keySpace));
      if (!raw) continue;
      try {
        const parsed = JSON.parse(raw) as {
          userId?: unknown;
          spaceId?: unknown;
          channels?: unknown;
        };
        if (parsed?.userId !== userId || !Array.isArray(parsed.channels) || parsed.channels.length === 0) continue;
        const rows = (parsed.channels as ChannelSnapshot[]).slice(0, SYNC_STARTUP_CATALOG_MAX_CHANNELS);
        if (spaceId) {
          const scoped = rows.filter((ch) => ch && ch.spaceId === spaceId);
          if (scoped.length > 0) return scoped;
          continue;
        }
        return rows;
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
    const raw = readScopedStorage(syncStartupTailKey(userId, channelId));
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
        removeScopedStorage(syncStartupTailKey(userId, channelId));
        return null;
      }
      // Page bodies and immutable revisions live only in IndexedDB. Admitting
      // the mirror first would mark the window ready without its edit cards.
      if (parsed.openBundle?.pageDocIds?.length || parsed.openBundle?.pageRevisionRefs?.length) return null;
      return parsed;
    } catch {
      removeScopedStorage(syncStartupTailKey(userId, channelId));
      return null;
    }
  }

  static deleteSyncStartupTail(userId: string, channelId: string): void {
    deleteSyncStartupTailMirror(userId, channelId);
  }

  /** Fast single-key read for the active route channel so cold open never waits on an 8 MB getAll(). */
  async read(channelId: string): Promise<ProductTailCacheEntry | null> {
    if (!channelId) return null;
    try {
      const tx = this.db.transaction(CHANNELS_STORE, "readonly");
      const row = await request(tx.objectStore(CHANNELS_STORE).get(channelId)) as ProductTailCacheEntry | undefined;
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
      const rows = await request(tx.objectStore(CHANNELS_STORE).getAll());
      const valid: ProductTailCacheEntry[] = [];
      for (const row of rows as ProductTailCacheEntry[]) {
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
      for (const channelId of deleteIds) deleteSyncStartupTailMirror(this.userId, channelId);
      if (entries.length > 0) {
        const beforeBuckets = Math.floor(this.putCount / EVICTION_CHECK_EVERY_PUTS);
        this.putCount += entries.length;
        if (Math.floor(this.putCount / EVICTION_CHECK_EVERY_PUTS) > beforeBuckets) {
          await this.enforceBudget();
        }
      }
    } catch {
      this.metadataByChannel = null;
      // Storage pressure or a closed database: the in-memory path continues.
    }
  }

  async readCatalog(): Promise<ChannelSnapshot[]> {
    try {
      const tx = this.db.transaction(CATALOG_STORE, "readonly");
      const row = await request(tx.objectStore(CATALOG_STORE).get(CATALOG_KEY)) as
        ProductChannelCatalogSnapshot | undefined;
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
      const tx = this.db.transaction(SPACE_CATALOGS_STORE, "readonly");
      const row = await request(tx.objectStore(SPACE_CATALOGS_STORE).get(spaceId)) as
        ProductSpaceCatalogSnapshot | undefined;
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
      const tx = this.db.transaction(SPACE_CATALOGS_STORE, "readwrite");
      tx.objectStore(SPACE_CATALOGS_STORE).put(snapshot);
      await awaitTransaction(tx);
      writeSyncStartupCatalogMirror(this.userId, spaceId, snapshot.channels);
      await this.trimStoreByCachedAt(SPACE_CATALOGS_STORE, "spaceId", SPACE_CATALOG_LIMIT);
    } catch {
      // Presentation-only cache; network remains authoritative.
    }
  }

  async readPageTree(spaceId: string): Promise<PageSummary[] | null> {
    try {
      const tx = this.db.transaction(PAGE_TREES_STORE, "readonly");
      const row = await request(tx.objectStore(PAGE_TREES_STORE).get(spaceId)) as
        ProductPageTreeSnapshot | undefined;
      if (!row || row.userId !== this.userId || row.spaceId !== spaceId || !Array.isArray(row.pages)) return null;
      return row.pages;
    } catch {
      return null;
    }
  }

  async putPageTree(spaceId: string, pages: PageSummary[]): Promise<void> {
    if (!spaceId) return;
    try {
      const snapshot: ProductPageTreeSnapshot = {
        spaceId,
        userId: this.userId,
        cachedAt: Date.now(),
        pages,
      };
      const tx = this.db.transaction(PAGE_TREES_STORE, "readwrite");
      tx.objectStore(PAGE_TREES_STORE).put(snapshot);
      await awaitTransaction(tx);
      await this.trimStoreByCachedAt(PAGE_TREES_STORE, "spaceId", SPACE_CATALOG_LIMIT);
    } catch {
      // Presentation-only cache.
    }
  }

  async readPageDoc(spaceId: string, pageId: string, knownServerRevision?: number): Promise<PageDocument | null> {
    try {
      const tx = this.db.transaction(PAGE_DOCS_STORE, "readonly");
      const row = await request(tx.objectStore(PAGE_DOCS_STORE).get(pageDocKey(spaceId, pageId))) as
        ProductPageDocumentSnapshot | undefined;
      if (!row?.page) return null;
      const admitted = pageCacheAdmitted({
        ownerMatch: row.userId === this.userId,
        spaceMatch: row.spaceId === spaceId,
        pageMatch: row.pageId === pageId && row.page.pageId === pageId,
        knownServerRevision,
        cachedRevision: row.page.headRevision ?? 0,
      });
      return admitted ? row.page : null;
    } catch {
      return null;
    }
  }

  async putPageDoc(spaceId: string, page: PageDocument): Promise<void> {
    if (!spaceId || !page?.pageId) return;
    try {
      const snapshot: ProductPageDocumentSnapshot = {
        key: pageDocKey(spaceId, page.pageId),
        spaceId,
        pageId: page.pageId,
        userId: this.userId,
        cachedAt: Date.now(),
        page,
      };
      const tx = this.db.transaction(PAGE_DOCS_STORE, "readwrite");
      tx.objectStore(PAGE_DOCS_STORE).put(snapshot);
      await awaitTransaction(tx);
      await this.trimStoreByCachedAt(PAGE_DOCS_STORE, "key", PAGE_DOC_LIMIT);
    } catch {
      // Presentation-only cache.
    }
  }

  private async readAdmittedPageRevisionSnapshot(
    spaceId: string,
    pageId: string,
    revision: number,
  ): Promise<ProductPageRevisionSnapshot | null> {
    if (!spaceId || !pageId || !Number.isSafeInteger(revision) || revision < 1) return null;
    try {
      const tx = this.db.transaction(PAGE_REVISIONS_STORE, "readonly");
      const row = await request(tx.objectStore(PAGE_REVISIONS_STORE).get(pageRevisionKey(spaceId, pageId, revision))) as
        ProductPageRevisionSnapshot | undefined;
      if (!row || typeof row.body !== "string") return null;
      const admitted = pageCacheAdmitted({
        ownerMatch: row.userId === this.userId,
        spaceMatch: row.spaceId === spaceId,
        pageMatch: row.pageId === pageId && row.revision === revision,
        knownServerRevision: revision,
        cachedRevision: row.revision,
      });
      return admitted ? row : null;
    } catch {
      return null;
    }
  }

  private async writePageRevisionSnapshot(
    spaceId: string,
    pageId: string,
    revision: number,
    body: string,
    page?: PageDocument,
  ): Promise<void> {
    if (!spaceId || !pageId || !Number.isSafeInteger(revision) || revision < 1) return;
    try {
      const snapshot: ProductPageRevisionSnapshot = {
        key: pageRevisionKey(spaceId, pageId, revision),
        spaceId,
        pageId,
        revision,
        userId: this.userId,
        cachedAt: Date.now(),
        body,
        ...(page ? { page } : {}),
      };
      const tx = this.db.transaction(PAGE_REVISIONS_STORE, "readwrite");
      tx.objectStore(PAGE_REVISIONS_STORE).put(snapshot);
      await awaitTransaction(tx);
      await this.trimStoreByCachedAt(PAGE_REVISIONS_STORE, "key", PAGE_REVISION_LIMIT);
    } catch {
      // Presentation-only cache.
    }
  }

  /** Presentation-only lookup for an immutable page revision body (0 RTT across reloads). */
  async readPageRevision(spaceId: string, pageId: string, revision: number): Promise<string | null> {
    const row = await this.readAdmittedPageRevisionSnapshot(spaceId, pageId, revision);
    return row ? row.body : null;
  }

  /** Write-through persistence for an immutable page revision body. */
  async putPageRevision(spaceId: string, pageId: string, revision: number, body: string): Promise<void> {
    await this.writePageRevisionSnapshot(spaceId, pageId, revision, body);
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
        if (!row?.page) continue;
        const knownRev = knownHeadRevisions?.[pageId];
        const admitted = pageCacheAdmitted({
          ownerMatch: row.userId === this.userId,
          spaceMatch: row.spaceId === spaceId,
          pageMatch: row.pageId === pageId && row.page.pageId === pageId,
          knownServerRevision: knownRev,
          cachedRevision: row.page.headRevision ?? 0,
        });
        if (admitted) pageDocuments[pageId] = row.page;
      }
      for (const [bundleKey, ref, row] of revRows) {
        if (!row?.page || row.page.pageId !== ref.pageId) continue;
        const admitted = pageCacheAdmitted({
          ownerMatch: row.userId === this.userId,
          spaceMatch: row.spaceId === spaceId,
          pageMatch: row.pageId === ref.pageId && row.revision === ref.revision,
          knownServerRevision: ref.revision,
          cachedRevision: row.revision,
        });
        if (admitted) pageRevisions[bundleKey] = row.page;
      }
    } catch {
      // Presentation-only cache.
    }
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
        if (!item?.pageId || !item.page?.pageId || item.page.pageId !== item.pageId || !Number.isSafeInteger(item.revision) || item.revision < 1) {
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
    } catch {
      // Presentation-only cache.
    }
  }

  private async trimStoreByCachedAt(storeName: string, keyField: string, maxEntries: number): Promise<void> {
    const tx = this.db.transaction(storeName, "readwrite");
    const store = tx.objectStore(storeName);
    const total = await request(store.count());
    if (total <= maxEntries) return;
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
    deleteSyncStartupTailMirror(this.userId, channelId);
    try {
      const tx = this.db.transaction(CHANNELS_STORE, "readwrite");
      tx.objectStore(CHANNELS_STORE).delete(channelId);
      this.metadataByChannel?.delete(channelId);
      await awaitTransaction(tx);
    } catch {
      this.metadataByChannel = null;
      // A failed durable purge keeps the gate closed; admission re-purges.
    }
  }

  /** Durably purges one channel's cached tail and removes it from persisted catalog snapshots and mirrors. */
  async deleteCatalogChannel(channelId: string, spaceId?: string | null): Promise<void> {
    if (!channelId) return;
    deleteSyncStartupTailMirror(this.userId, channelId);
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
      // In-memory withdrawal has already cleared the provisional presentation.
    }
  }

  async clear(): Promise<void> {
    clearSyncStartupTailMirrors(this.userId);
    try {
      const tx = this.db.transaction(CHANNELS_STORE, "readwrite");
      tx.objectStore(CHANNELS_STORE).clear();
      this.metadataByChannel?.clear();
      await awaitTransaction(tx);
    } catch {
      this.metadataByChannel = null;
      // Same as delete: the render gate never opens from a failed purge.
    }
  }

  /** Synchronously removes startup catalog/tail mirrors and last-catalog marker from localStorage. */
  static clearStartupMirrors(userId?: string | null): void {
    const target = userId?.trim() || null;
    if (target) {
      if (readScopedStorage(LAST_CATALOG_USER_STORAGE_KEY)?.trim() === target) {
        removeScopedStorage(LAST_CATALOG_USER_STORAGE_KEY);
      }
      clearSyncStartupCatalogMirrors(target);
      return;
    }
    removeScopedStorage(LAST_CATALOG_USER_STORAGE_KEY);
    for (const key of listScopedStorageKeys(SYNC_STARTUP_CATALOG_STORAGE_PREFIX)) {
      removeScopedStorage(key);
    }
    for (const key of listScopedStorageKeys(SYNC_STARTUP_TAIL_STORAGE_PREFIX)) {
      removeScopedStorage(key);
    }
  }

  /** Durably purges one page's cached document and historical revisions. */
  async deletePageDoc(spaceId: string, pageId: string): Promise<void> {
    if (!spaceId || !pageId) return;
    try {
      const tx = this.db.transaction([PAGE_DOCS_STORE, PAGE_REVISIONS_STORE], "readwrite");
      tx.objectStore(PAGE_DOCS_STORE).delete(pageDocKey(spaceId, pageId));
      const revStore = tx.objectStore(PAGE_REVISIONS_STORE);
      const revPrefix = `${spaceId}:${pageId}:`;
      const revKeys = await request(revStore.getAllKeys()) as string[];
      for (const key of revKeys) {
        if (typeof key === "string" && key.startsWith(revPrefix)) {
          revStore.delete(key);
        }
      }
      await awaitTransaction(tx);
    } catch {
      // Presentation-only cache.
    }
  }

  /** Durably purges one Space's cached page tree. */
  async deletePageTree(spaceId: string): Promise<void> {
    if (!spaceId) return;
    try {
      const tx = this.db.transaction(PAGE_TREES_STORE, "readwrite");
      tx.objectStore(PAGE_TREES_STORE).delete(spaceId);
      await awaitTransaction(tx);
    } catch {
      // Presentation-only cache.
    }
  }

  /** Durably purges all cached channels, catalogs, startup mirrors, and Memory pages for a revoked/deleted Space. */
  async deleteSpaceData(spaceId: string): Promise<void> {
    if (!spaceId) return;
    removeScopedStorage(syncStartupCatalogKey(this.userId, spaceId));
    try {
      const tx = this.db.transaction(
        [CHANNELS_STORE, CATALOG_STORE, SPACE_CATALOGS_STORE, PAGE_TREES_STORE, PAGE_DOCS_STORE, PAGE_REVISIONS_STORE],
        "readwrite",
      );
      const removedChannelIds = new Set<string>();
      const spaceStore = tx.objectStore(SPACE_CATALOGS_STORE);
      const spaceRow = await request(spaceStore.get(spaceId)) as ProductSpaceCatalogSnapshot | undefined;
      if (spaceRow && Array.isArray(spaceRow.channels)) {
        for (const ch of spaceRow.channels) removedChannelIds.add(ch.id);
      }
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
      const channelRows = await request(channelsStore.getAll()) as ProductTailCacheEntry[];
      for (const row of channelRows) {
        if (row.openBundle?.spaceId === spaceId || removedChannelIds.has(row.channelId)) {
          removedChannelIds.add(row.channelId);
          channelsStore.delete(row.channelId);
          this.metadataByChannel?.delete(row.channelId);
        }
      }

      tx.objectStore(PAGE_TREES_STORE).delete(spaceId);
      const pagePrefix = `${spaceId}:`;
      for (const storeName of [PAGE_DOCS_STORE, PAGE_REVISIONS_STORE] as const) {
        const store = tx.objectStore(storeName);
        const keys = await request(store.getAllKeys()) as string[];
        for (const key of keys) {
          if (typeof key === "string" && key.startsWith(pagePrefix)) store.delete(key);
        }
      }

      await awaitTransaction(tx);
      for (const channelId of removedChannelIds) {
        deleteSyncStartupTailMirror(this.userId, channelId);
      }
      if (nextCatalog !== null) {
        writeSyncStartupCatalogMirror(this.userId, null, nextCatalog);
      }
    } catch {
      this.metadataByChannel = null;
    }
  }

  async clearAll(): Promise<void> {
    try {
      const tx = this.db.transaction(
        [CHANNELS_STORE, CATALOG_STORE, SPACE_CATALOGS_STORE, PAGE_TREES_STORE, PAGE_DOCS_STORE, PAGE_REVISIONS_STORE],
        "readwrite",
      );
      tx.objectStore(CHANNELS_STORE).clear();
      tx.objectStore(CATALOG_STORE).clear();
      tx.objectStore(SPACE_CATALOGS_STORE).clear();
      tx.objectStore(PAGE_TREES_STORE).clear();
      tx.objectStore(PAGE_DOCS_STORE).clear();
      tx.objectStore(PAGE_REVISIONS_STORE).clear();
      this.metadataByChannel?.clear();
      await awaitTransaction(tx);
    } catch {
      this.metadataByChannel = null;
      // Logout/user-switch presentation is already closed in memory.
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
    if (evictions.length === 0 || this.closed) return;
    await this.putMany([], evictions);
  }

  close(): void {
    this.closed = true;
    if (this.evictionTimer !== null) {
      clearTimeout(this.evictionTimer);
      this.evictionTimer = null;
    }
    try {
      this.db.close();
    } catch {
      // Already closed.
    }
  }
}
