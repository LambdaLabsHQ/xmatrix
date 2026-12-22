import * as rlm from "#mbt/relay_and_lib_models";
import { pageCacheAdmitted, spaceCatalogCacheAdmitted } from "@xmatrix/core-mbt";
import { PRODUCT_TAIL_CACHE_SCHEMA_VERSION, planProductTailCacheEviction, type ProductTailCacheEntry } from "./product-tail-cache";
import type { ChannelSnapshot, PageDocument, PageSummary } from "@xmatrix/protocol";
import { listScopedStorageKeys, readScopedStorage, removeScopedStorage, writeScopedStorage } from "../user-space-local-state";

const DB_VERSION = 4;
const CHANNELS_STORE = "channels";
const CATALOG_STORE = "catalog";
const SPACE_CATALOGS_STORE = "space_catalogs";
const PAGE_TREES_STORE = "page_trees";
const PAGE_DOCS_STORE = "page_docs";
const PAGE_REVISIONS_STORE = "page_revisions";
const ALL_STORES = [CHANNELS_STORE, CATALOG_STORE, SPACE_CATALOGS_STORE, PAGE_TREES_STORE, PAGE_DOCS_STORE, PAGE_REVISIONS_STORE] as const;
const STORE_SCHEMAS: ReadonlyArray<readonly [string, string]> = [
  [CHANNELS_STORE, "channelId"], [CATALOG_STORE, "key"], [SPACE_CATALOGS_STORE, "spaceId"],
  [PAGE_TREES_STORE, "spaceId"], [PAGE_DOCS_STORE, "key"], [PAGE_REVISIONS_STORE, "key"],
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

export interface ProductTailCacheStoreNamespace { hubOrigin: string; userId: string; clientProfileId: string }
interface ProductChannelCatalogSnapshot { key: typeof CATALOG_KEY; userId: string; cachedAt: number; channels: ChannelSnapshot[] }
interface ProductSpaceCatalogSnapshot { spaceId: string; userId: string; cachedAt: number; channels: ChannelSnapshot[] }
interface ProductPageTreeSnapshot { spaceId: string; userId: string; cachedAt: number; pages: PageSummary[] }
interface ProductPageDocumentSnapshot { key: string; spaceId: string; pageId: string; userId: string; cachedAt: number; page: PageDocument }
interface ProductPageRevisionSnapshot { key: string; spaceId: string; pageId: string; revision: number; userId: string; cachedAt: number; body: string; page?: PageDocument }

function catalogChannelForDisk(channel: ChannelSnapshot): ChannelSnapshot {
  const display = { ...channel, presence: undefined };
  delete display.visibleHumanMemberIds;
  if (channel.metadata && typeof channel.metadata === "object") {
    const slim: Record<string, unknown> = {};
    for (const k of ["kind", "threadRootChannelId", "threadRootMessageId", "dream"] as const) {
      if (channel.metadata[k] !== undefined) slim[k] = channel.metadata[k];
    }
    if (Object.keys(slim).length > 0) display.metadata = slim;
    else delete display.metadata;
  } else {
    delete display.metadata;
  }
  return display;
}

function writeSyncStartupCatalogMirror(userId: string, spaceId: string | null, channels: readonly ChannelSnapshot[]): void {
  if (!userId) return;
  const key = rlm.tcSyncStartupCatalogKey(userId, spaceId ?? "");
  if (channels.length === 0) { removeScopedStorage(key); return; }
  writeScopedStorage(key, JSON.stringify({ userId, spaceId: spaceId || null, cachedAt: Date.now(), channels: channels.slice(0, SYNC_STARTUP_CATALOG_MAX_CHANNELS).map(catalogChannelForDisk) }));
}

function clearSyncStartupTailMirrors(userId: string): void {
  if (userId) for (const k of listScopedStorageKeys(`${SYNC_STARTUP_TAIL_STORAGE_PREFIX}${userId}:`)) removeScopedStorage(k);
}

function writeSyncStartupTailMirror(userId: string, entry: ProductTailCacheEntry): void {
  if (!userId || !entry.channelId || entry.userId !== userId || entry.schemaVersion !== PRODUCT_TAIL_CACHE_SCHEMA_VERSION) return;
  try {
    const serialized = JSON.stringify(entry);
    if (serialized.length > SYNC_STARTUP_TAIL_MAX_BYTES) return;
    const key = rlm.tcSyncStartupTailKey(userId, entry.channelId);
    writeScopedStorage(key, serialized);
    const keys = listScopedStorageKeys(`${SYNC_STARTUP_TAIL_STORAGE_PREFIX}${userId}:`);
    if (keys.length > SYNC_STARTUP_TAIL_MAX_CHANNELS) {
      const others = keys.filter((k) => k !== key);
      for (const victim of rlm.tcPlanTrimKeysByTimestamp(others, others.map((k) => rlm.tcExtractMirrorTimestamp(readScopedStorage(k) ?? "")), SYNC_STARTUP_TAIL_MAX_CHANNELS - 1)) {
        removeScopedStorage(victim);
      }
    }
  } catch { /* Best-effort presentation mirror. */ }
}

function deleteSyncStartupTailMirror(userId: string, channelId: string): void {
  if (userId && channelId) removeScopedStorage(rlm.tcSyncStartupTailKey(userId, channelId));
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

export class ProductTailCacheStore {
  private putCount = 0;
  private evictionTimer: ReturnType<typeof setTimeout> | null = null;
  private closed = false;
  private metadataByChannel: Map<string, Pick<ProductTailCacheEntry, "channelId" | "encodedBytes" | "lastAccessAt">> | null = null;
  private readonly diskCatalogProjection = new WeakMap<ChannelSnapshot, ChannelSnapshot>();

  private readonly projectCatalogChannel = (channel: ChannelSnapshot): ChannelSnapshot => {
    let projected = this.diskCatalogProjection.get(channel);
    if (!projected) { projected = catalogChannelForDisk(channel); this.diskCatalogProjection.set(channel, projected); }
    return projected;
  };

  private constructor(private readonly db: IDBDatabase, private readonly userId: string) {}

  static async open(namespace: ProductTailCacheStoreNamespace): Promise<ProductTailCacheStore | null> {
    if (typeof indexedDB === "undefined") return null;
    try {
      const openRequest = indexedDB.open(rlm.tcDbName(namespace.hubOrigin, namespace.userId, namespace.clientProfileId), DB_VERSION);
      openRequest.onupgradeneeded = () => {
        const db = openRequest.result;
        for (const [name, keyPath] of STORE_SCHEMAS) if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath });
      };
      const store = new ProductTailCacheStore(await request(openRequest), namespace.userId);
      store.scheduleIdleEviction();
      return store;
    } catch { return null; }
  }

  static lastCatalogUserId(): string | null {
    try { return window.localStorage.getItem(LAST_CATALOG_USER_STORAGE_KEY)?.trim() || null; } catch { return null; }
  }

  static readSyncStartupCatalog(userId: string, spaceId?: string | null): ChannelSnapshot[] {
    if (!userId) return [];
    for (const keySpace of spaceId ? [spaceId, null] : [null]) {
      const raw = readScopedStorage(rlm.tcSyncStartupCatalogKey(userId, keySpace ?? ""));
      if (!raw) continue;
      try {
        const parsed = JSON.parse(raw) as { userId?: unknown; channels?: unknown };
        if (parsed?.userId !== userId || !Array.isArray(parsed.channels) || parsed.channels.length === 0) continue;
        const rows = (parsed.channels as ChannelSnapshot[]).slice(0, SYNC_STARTUP_CATALOG_MAX_CHANNELS);
        if (!spaceId) return rows;
        const scoped = rows.filter((ch) => ch && ch.spaceId === spaceId);
        if (scoped.length > 0) return scoped;
      } catch { continue; }
    }
    return [];
  }

  static readSyncStartupTail(userId: string, channelId: string): ProductTailCacheEntry | null {
    if (!userId || !channelId) return null;
    const key = rlm.tcSyncStartupTailKey(userId, channelId);
    const raw = readScopedStorage(key);
    if (!raw) return null;
    const check = rlm.tcValidateSyncTailMirrorJson(raw, userId, channelId);
    if (check === "corrupt") { removeScopedStorage(key); return null; }
    return check === "defer_to_idb" ? null : (JSON.parse(raw) as ProductTailCacheEntry);
  }

  static deleteSyncStartupTail(userId: string, channelId: string): void { deleteSyncStartupTailMirror(userId, channelId); }

  private async getOne<T>(storeName: string, key: string): Promise<T | undefined> {
    return (await request(this.db.transaction(storeName, "readonly").objectStore(storeName).get(key))) as T | undefined;
  }

  private async putAndTrim(storeName: string, record: unknown, keyField?: string, limit?: number): Promise<void> {
    const tx = this.db.transaction(storeName, "readwrite");
    tx.objectStore(storeName).put(record);
    await awaitTransaction(tx);
    if (keyField && limit) await this.trimStoreByCachedAt(storeName, keyField, limit);
  }

  async read(channelId: string): Promise<ProductTailCacheEntry | null> {
    if (!channelId) return null;
    try {
      const row = await this.getOne<ProductTailCacheEntry>(CHANNELS_STORE, channelId);
      if (!row) return null;
      if (row.schemaVersion === PRODUCT_TAIL_CACHE_SCHEMA_VERSION && row.userId === this.userId) return row;
      void this.delete(channelId);
      return null;
    } catch { return null; }
  }

  async readAll(): Promise<ProductTailCacheEntry[]> {
    try {
      const rows = (await request(this.db.transaction(CHANNELS_STORE, "readonly").objectStore(CHANNELS_STORE).getAll())) as ProductTailCacheEntry[];
      const valid: ProductTailCacheEntry[] = [];
      for (const row of rows) {
        if (!row) continue;
        if (row.schemaVersion === PRODUCT_TAIL_CACHE_SCHEMA_VERSION && row.userId === this.userId) valid.push(row);
        else if (typeof row.channelId === "string" && row.channelId) void this.delete(row.channelId);
      }
      this.metadataByChannel = new Map(valid.map((e) => [e.channelId, { channelId: e.channelId, encodedBytes: e.encodedBytes, lastAccessAt: e.lastAccessAt }]));
      return valid;
    } catch { return []; }
  }

  hasKnownKey(channelId: string): boolean | undefined { return this.metadataByChannel ? this.metadataByChannel.has(channelId) : undefined; }
  async put(entry: ProductTailCacheEntry): Promise<void> { await this.putMany([entry]); }

  async putMany(entries: readonly ProductTailCacheEntry[], deleteIds: readonly string[] = []): Promise<void> {
    if (entries.length === 0 && deleteIds.length === 0) return;
    try {
      const tx = this.db.transaction(CHANNELS_STORE, "readwrite");
      const store = tx.objectStore(CHANNELS_STORE);
      for (const e of entries) store.put(e);
      for (const id of deleteIds) store.delete(id);
      if (this.metadataByChannel) {
        for (const e of entries) this.metadataByChannel.set(e.channelId, { channelId: e.channelId, encodedBytes: e.encodedBytes, lastAccessAt: e.lastAccessAt });
        for (const id of deleteIds) this.metadataByChannel.delete(id);
      }
      await awaitTransaction(tx);
      for (const e of entries) writeSyncStartupTailMirror(this.userId, e);
      for (const id of deleteIds) deleteSyncStartupTailMirror(this.userId, id);
      if (entries.length > 0) {
        const crossed = rlm.tcCrossedEvictionBucket(this.putCount, entries.length, EVICTION_CHECK_EVERY_PUTS);
        this.putCount += entries.length;
        if (crossed) await this.enforceBudget();
      }
    } catch { this.metadataByChannel = null; }
  }

  async readCatalog(): Promise<ChannelSnapshot[]> {
    try {
      const row = await this.getOne<ProductChannelCatalogSnapshot>(CATALOG_STORE, CATALOG_KEY);
      return row && row.userId === this.userId && Array.isArray(row.channels) ? row.channels.slice(0, CATALOG_CHANNEL_LIMIT) : [];
    } catch { return []; }
  }

  async putCatalog(channels: ChannelSnapshot[]): Promise<void> {
    try {
      const snapshot: ProductChannelCatalogSnapshot = { key: CATALOG_KEY, userId: this.userId, cachedAt: Date.now(), channels: channels.slice(0, CATALOG_CHANNEL_LIMIT).map(this.projectCatalogChannel) };
      await this.putAndTrim(CATALOG_STORE, snapshot);
      window.localStorage.setItem(LAST_CATALOG_USER_STORAGE_KEY, this.userId);
      writeSyncStartupCatalogMirror(this.userId, null, snapshot.channels);
    } catch { /* Presentation-only cache. */ }
  }

  async readSpaceCatalog(spaceId: string): Promise<ChannelSnapshot[]> {
    try {
      const row = await this.getOne<ProductSpaceCatalogSnapshot>(SPACE_CATALOGS_STORE, spaceId);
      if (!row || !Array.isArray(row.channels)) return [];
      const admitted = spaceCatalogCacheAdmitted({ ownerMatch: row.userId === this.userId, spaceMatch: row.spaceId === spaceId, channelCount: row.channels.length });
      return admitted ? row.channels.slice(0, CATALOG_CHANNEL_LIMIT) : [];
    } catch { return []; }
  }

  async putSpaceCatalog(spaceId: string, channels: ChannelSnapshot[]): Promise<void> {
    if (!spaceId || channels.length === 0) return;
    try {
      const snapshot: ProductSpaceCatalogSnapshot = { spaceId, userId: this.userId, cachedAt: Date.now(), channels: channels.slice(0, CATALOG_CHANNEL_LIMIT).map(this.projectCatalogChannel) };
      await this.putAndTrim(SPACE_CATALOGS_STORE, snapshot, "spaceId", SPACE_CATALOG_LIMIT);
      writeSyncStartupCatalogMirror(this.userId, spaceId, snapshot.channels);
    } catch { /* Presentation-only cache. */ }
  }

  async readPageTree(spaceId: string): Promise<PageSummary[] | null> {
    try {
      const row = await this.getOne<ProductPageTreeSnapshot>(PAGE_TREES_STORE, spaceId);
      return row && row.userId === this.userId && row.spaceId === spaceId && Array.isArray(row.pages) ? row.pages : null;
    } catch { return null; }
  }

  async putPageTree(spaceId: string, pages: PageSummary[]): Promise<void> {
    if (!spaceId) return;
    try { await this.putAndTrim(PAGE_TREES_STORE, { spaceId, userId: this.userId, cachedAt: Date.now(), pages } satisfies ProductPageTreeSnapshot, "spaceId", SPACE_CATALOG_LIMIT); }
    catch { /* Presentation-only cache. */ }
  }

  async readPageDoc(spaceId: string, pageId: string, knownServerRevision?: number): Promise<PageDocument | null> {
    try {
      const row = await this.getOne<ProductPageDocumentSnapshot>(PAGE_DOCS_STORE, rlm.tcPageDocKey(spaceId, pageId));
      if (!row?.page) return null;
      const admitted = pageCacheAdmitted({
        ownerMatch: row.userId === this.userId, spaceMatch: row.spaceId === spaceId,
        pageMatch: row.pageId === pageId && row.page.pageId === pageId, knownServerRevision, cachedRevision: row.page.headRevision ?? 0,
      });
      return admitted ? row.page : null;
    } catch { return null; }
  }

  async putPageDoc(spaceId: string, page: PageDocument): Promise<void> {
    if (!spaceId || !page?.pageId) return;
    try {
      await this.putAndTrim(PAGE_DOCS_STORE, {
        key: rlm.tcPageDocKey(spaceId, page.pageId), spaceId, pageId: page.pageId, userId: this.userId, cachedAt: Date.now(), page,
      } satisfies ProductPageDocumentSnapshot, "key", PAGE_DOC_LIMIT);
    } catch { /* Presentation-only cache. */ }
  }

  async readPageRevision(spaceId: string, pageId: string, revision: number): Promise<string | null> {
    if (!spaceId || !pageId || !Number.isSafeInteger(revision) || revision < 1) return null;
    try {
      const row = await this.getOne<ProductPageRevisionSnapshot>(PAGE_REVISIONS_STORE, rlm.tcPageRevisionKey(spaceId, pageId, revision));
      if (!row || typeof row.body !== "string") return null;
      const admitted = pageCacheAdmitted({
        ownerMatch: row.userId === this.userId, spaceMatch: row.spaceId === spaceId,
        pageMatch: row.pageId === pageId && row.revision === revision, knownServerRevision: revision, cachedRevision: row.revision,
      });
      return admitted ? row.body : null;
    } catch { return null; }
  }

  async putPageRevision(spaceId: string, pageId: string, revision: number, body: string): Promise<void> {
    if (!spaceId || !pageId || !Number.isSafeInteger(revision) || revision < 1) return;
    try {
      await this.putAndTrim(PAGE_REVISIONS_STORE, {
        key: rlm.tcPageRevisionKey(spaceId, pageId, revision), spaceId, pageId, revision, userId: this.userId, cachedAt: Date.now(), body,
      } satisfies ProductPageRevisionSnapshot, "key", PAGE_REVISION_LIMIT);
    } catch { /* Presentation-only cache. */ }
  }

  async readPageBundleSnapshots(
    spaceId: string,
    docPageIds: readonly string[],
    revisionRefs: ReadonlyArray<{ readonly pageId: string; readonly revision: number }>,
    knownHeadRevisions?: Readonly<Record<string, number>>,
  ): Promise<{ pageDocuments: Record<string, PageDocument>; pageRevisions: Record<string, PageDocument> }> {
    const pageDocuments: Record<string, PageDocument> = {};
    const pageRevisions: Record<string, PageDocument> = {};
    if (!spaceId || (docPageIds.length === 0 && revisionRefs.length === 0)) return { pageDocuments, pageRevisions };
    try {
      const uniqueDocs = rlm.tcDedupeNonEmptyStrings(docPageIds.map((id) => (typeof id === "string" ? id : "")), 0);
      const revIdx = rlm.tcDedupeRevisionRefIndices(
        revisionRefs.map((r) => r?.pageId ?? ""),
        revisionRefs.map((r) => (typeof r?.revision === "number" ? r.revision : -1)),
        0,
      );
      const tx = this.db.transaction([PAGE_DOCS_STORE, PAGE_REVISIONS_STORE], "readonly");
      const [docRows, revRows] = await Promise.all([
        Promise.all(uniqueDocs.map((pageId) => request(tx.objectStore(PAGE_DOCS_STORE).get(rlm.tcPageDocKey(spaceId, pageId))).then((row) => [pageId, row as ProductPageDocumentSnapshot | undefined] as const))),
        Promise.all(revIdx.map((i) => {
          const ref = revisionRefs[i]!;
          return request(tx.objectStore(PAGE_REVISIONS_STORE).get(rlm.tcPageRevisionKey(spaceId, ref.pageId, ref.revision)))
            .then((row) => [`${ref.pageId}:${ref.revision}`, ref, row as ProductPageRevisionSnapshot | undefined] as const);
        })),
      ]);
      for (const [pageId, row] of docRows) {
        if (!row?.page) continue;
        if (pageCacheAdmitted({ ownerMatch: row.userId === this.userId, spaceMatch: row.spaceId === spaceId, pageMatch: row.pageId === pageId && row.page.pageId === pageId, knownServerRevision: knownHeadRevisions?.[pageId], cachedRevision: row.page.headRevision ?? 0 })) {
          pageDocuments[pageId] = row.page;
        }
      }
      for (const [bundleKey, ref, row] of revRows) {
        if (!row?.page || row.page.pageId !== ref.pageId) continue;
        if (pageCacheAdmitted({ ownerMatch: row.userId === this.userId, spaceMatch: row.spaceId === spaceId, pageMatch: row.pageId === ref.pageId && row.revision === ref.revision, knownServerRevision: ref.revision, cachedRevision: row.revision })) {
          pageRevisions[bundleKey] = row.page;
        }
      }
    } catch { /* Presentation-only cache. */ }
    return { pageDocuments, pageRevisions };
  }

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
        docStore.put({ key: rlm.tcPageDocKey(spaceId, page.pageId), spaceId, pageId: page.pageId, userId: this.userId, cachedAt: now, page } satisfies ProductPageDocumentSnapshot);
        wroteDocs = true;
      }
      for (const item of revisions) {
        if (!item?.pageId || !item.page?.pageId || item.page.pageId !== item.pageId || !Number.isSafeInteger(item.revision) || item.revision < 1) continue;
        revStore.put({ key: rlm.tcPageRevisionKey(spaceId, item.pageId, item.revision), spaceId, pageId: item.pageId, revision: item.revision, userId: this.userId, cachedAt: now, body: item.page.body, page: item.page } satisfies ProductPageRevisionSnapshot);
        wroteRevs = true;
      }
      await awaitTransaction(tx);
      if (wroteDocs) await this.trimStoreByCachedAt(PAGE_DOCS_STORE, "key", PAGE_DOC_LIMIT);
      if (wroteRevs) await this.trimStoreByCachedAt(PAGE_REVISIONS_STORE, "key", PAGE_REVISION_LIMIT);
    } catch { /* Presentation-only cache. */ }
  }

  private async trimStoreByCachedAt(storeName: string, keyField: string, maxEntries: number): Promise<void> {
    const tx = this.db.transaction(storeName, "readwrite");
    const store = tx.objectStore(storeName);
    if ((await request(store.count())) <= maxEntries) return;
    const rows = (await request(store.getAll())) as Array<Record<string, unknown>>;
    for (const key of rlm.tcPlanTrimKeysByTimestamp(rows.map((r) => (typeof r[keyField] === "string" ? r[keyField] : "")), rows.map((r) => Number(r.cachedAt ?? 0)), maxEntries)) {
      if (key) store.delete(key);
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
    } catch { this.metadataByChannel = null; }
  }

  async deleteCatalogChannel(channelId: string, spaceId?: string | null): Promise<void> {
    if (!channelId) return;
    deleteSyncStartupTailMirror(this.userId, channelId);
    try {
      const tx = this.db.transaction([CHANNELS_STORE, CATALOG_STORE, SPACE_CATALOGS_STORE], "readwrite");
      tx.objectStore(CHANNELS_STORE).delete(channelId);
      this.metadataByChannel?.delete(channelId);
      const catalogStore = tx.objectStore(CATALOG_STORE);
      const catalogRow = (await request(catalogStore.get(CATALOG_KEY))) as ProductChannelCatalogSnapshot | undefined;
      let nextCatalog: ChannelSnapshot[] | null = null;
      if (catalogRow && catalogRow.userId === this.userId && Array.isArray(catalogRow.channels)) {
        const filtered = catalogRow.channels.filter((row) => row.id !== channelId);
        if (filtered.length !== catalogRow.channels.length) { nextCatalog = filtered; catalogStore.put({ ...catalogRow, channels: filtered }); }
      }
      const spaceStore = tx.objectStore(SPACE_CATALOGS_STORE);
      const updatedSpaces: Array<{ spaceId: string; channels: ChannelSnapshot[] }> = [];
      const spaceRows = spaceId ? [(await request(spaceStore.get(spaceId))) as ProductSpaceCatalogSnapshot | undefined] : ((await request(spaceStore.getAll())) as ProductSpaceCatalogSnapshot[]);
      for (const spaceRow of spaceRows) {
        if (!spaceRow || spaceRow.userId !== this.userId || !Array.isArray(spaceRow.channels)) continue;
        const filtered = spaceRow.channels.filter((row) => row.id !== channelId);
        if (filtered.length !== spaceRow.channels.length) { updatedSpaces.push({ spaceId: spaceRow.spaceId, channels: filtered }); spaceStore.put({ ...spaceRow, channels: filtered }); }
      }
      await awaitTransaction(tx);
      if (nextCatalog) writeSyncStartupCatalogMirror(this.userId, null, nextCatalog);
      for (const updated of updatedSpaces) writeSyncStartupCatalogMirror(this.userId, updated.spaceId, updated.channels);
    } catch { this.metadataByChannel = null; }
  }

  async clear(): Promise<void> {
    clearSyncStartupTailMirrors(this.userId);
    try {
      const tx = this.db.transaction(CHANNELS_STORE, "readwrite");
      tx.objectStore(CHANNELS_STORE).clear();
      this.metadataByChannel?.clear();
      await awaitTransaction(tx);
    } catch { this.metadataByChannel = null; }
  }

  static clearStartupMirrors(userId?: string | null): void {
    const target = userId?.trim() || null;
    if (target) {
      if (readScopedStorage(LAST_CATALOG_USER_STORAGE_KEY)?.trim() === target) removeScopedStorage(LAST_CATALOG_USER_STORAGE_KEY);
      for (const k of listScopedStorageKeys(`${SYNC_STARTUP_CATALOG_STORAGE_PREFIX}${target}:`)) removeScopedStorage(k);
      clearSyncStartupTailMirrors(target);
      return;
    }
    removeScopedStorage(LAST_CATALOG_USER_STORAGE_KEY);
    for (const prefix of [SYNC_STARTUP_CATALOG_STORAGE_PREFIX, SYNC_STARTUP_TAIL_STORAGE_PREFIX]) {
      for (const k of listScopedStorageKeys(prefix)) removeScopedStorage(k);
    }
  }

  async deletePageDoc(spaceId: string, pageId: string): Promise<void> {
    if (!spaceId || !pageId) return;
    try {
      const tx = this.db.transaction([PAGE_DOCS_STORE, PAGE_REVISIONS_STORE], "readwrite");
      tx.objectStore(PAGE_DOCS_STORE).delete(rlm.tcPageDocKey(spaceId, pageId));
      const revStore = tx.objectStore(PAGE_REVISIONS_STORE);
      const keys = ((await request(revStore.getAllKeys())) as unknown[]).filter((k): k is string => typeof k === "string");
      for (const k of rlm.tcFilterKeysByPrefix(keys, `${spaceId}:${pageId}:`)) revStore.delete(k);
      await awaitTransaction(tx);
    } catch { /* Presentation-only cache. */ }
  }

  async deletePageTree(spaceId: string): Promise<void> {
    if (!spaceId) return;
    try {
      const tx = this.db.transaction(PAGE_TREES_STORE, "readwrite");
      tx.objectStore(PAGE_TREES_STORE).delete(spaceId);
      await awaitTransaction(tx);
    } catch { /* Presentation-only cache. */ }
  }

  async deleteSpaceData(spaceId: string): Promise<void> {
    if (!spaceId) return;
    removeScopedStorage(rlm.tcSyncStartupCatalogKey(this.userId, spaceId));
    try {
      const tx = this.db.transaction([...ALL_STORES], "readwrite");
      const removedChannelIds = new Set<string>();
      const spaceStore = tx.objectStore(SPACE_CATALOGS_STORE);
      const spaceRow = (await request(spaceStore.get(spaceId))) as ProductSpaceCatalogSnapshot | undefined;
      if (spaceRow && Array.isArray(spaceRow.channels)) for (const ch of spaceRow.channels) removedChannelIds.add(ch.id);
      spaceStore.delete(spaceId);

      const catalogStore = tx.objectStore(CATALOG_STORE);
      const catalogRow = (await request(catalogStore.get(CATALOG_KEY))) as ProductChannelCatalogSnapshot | undefined;
      let nextCatalog: ChannelSnapshot[] | null = null;
      if (catalogRow && catalogRow.userId === this.userId && Array.isArray(catalogRow.channels)) {
        const part = rlm.tcPartitionCatalogBySpace(catalogRow.channels.map((r) => r.id), catalogRow.channels.map((r) => r.spaceId ?? ""), spaceId);
        for (const id of part.removed_channel_ids) removedChannelIds.add(id);
        if (part.changed) {
          nextCatalog = part.kept_indices.map((i) => catalogRow.channels[i]!);
          catalogStore.put({ ...catalogRow, channels: nextCatalog });
        }
      }

      const channelsStore = tx.objectStore(CHANNELS_STORE);
      for (const row of (await request(channelsStore.getAll())) as ProductTailCacheEntry[]) {
        if (row.openBundle?.spaceId === spaceId || removedChannelIds.has(row.channelId)) {
          removedChannelIds.add(row.channelId);
          channelsStore.delete(row.channelId);
          this.metadataByChannel?.delete(row.channelId);
        }
      }
      tx.objectStore(PAGE_TREES_STORE).delete(spaceId);
      for (const storeName of [PAGE_DOCS_STORE, PAGE_REVISIONS_STORE] as const) {
        const store = tx.objectStore(storeName);
        const keys = ((await request(store.getAllKeys())) as unknown[]).filter((k): k is string => typeof k === "string");
        for (const k of rlm.tcFilterKeysByPrefix(keys, `${spaceId}:`)) store.delete(k);
      }
      await awaitTransaction(tx);
      for (const channelId of removedChannelIds) deleteSyncStartupTailMirror(this.userId, channelId);
      if (nextCatalog !== null) writeSyncStartupCatalogMirror(this.userId, null, nextCatalog);
    } catch { this.metadataByChannel = null; }
  }

  async clearAll(): Promise<void> {
    try {
      const tx = this.db.transaction([...ALL_STORES], "readwrite");
      for (const s of ALL_STORES) tx.objectStore(s).clear();
      this.metadataByChannel?.clear();
      await awaitTransaction(tx);
    } catch { this.metadataByChannel = null; }
    finally { ProductTailCacheStore.clearStartupMirrors(this.userId); }
  }

  private scheduleIdleEviction(): void {
    if (this.closed || this.evictionTimer !== null) return;
    this.evictionTimer = setTimeout(() => { this.evictionTimer = null; if (!this.closed) void this.enforceBudget().catch(() => undefined); }, OPEN_EVICTION_DELAY_MS);
  }

  private async enforceBudget(): Promise<void> {
    if (this.closed) return;
    const summaries = this.metadataByChannel ? Array.from(this.metadataByChannel.values()) : await this.readAll();
    if (this.closed) return;
    const evictions = planProductTailCacheEviction(summaries);
    if (evictions.length > 0 && !this.closed) await this.putMany([], evictions);
  }

  close(): void {
    this.closed = true;
    if (this.evictionTimer !== null) { clearTimeout(this.evictionTimer); this.evictionTimer = null; }
    try { this.db.close(); } catch { /* Already closed. */ }
  }
}
