import type { ChannelAttachment } from "@xmatrix/protocol";

/**
 * Resolved attachment media, owned above the virtualized row.
 *
 * The timeline is virtualized, so a row unmounts as soon as it scrolls out of
 * the rendered window. Holding resolved media on the row therefore revoked
 * every object URL and re-ran the entire load — capability recheck included —
 * the next time that row scrolled back in.
 *
 * One store per channel and viewer. Leaving a channel keeps its store among
 * the few most recent ones, so opening it again shows its media at once
 * instead of reading every attachment back and showing a skeleton for each.
 * The bytes are already in this browser's media Cache Storage for the same
 * viewer, so a recent store holds nothing that cache does not; it is released
 * when it falls out of the recent set, when the viewer changes, or on sign
 * out. Entries are keyed by `relayV2AttachmentMediaIdentity` (attachment id,
 * version, content hash and size), so a re-versioned attachment can never
 * read a stale entry.
 */
export interface MessageAttachmentMediaScope {
  channelId: string | null;
  viewerId: string;
  authenticated: boolean;
}

export interface MessageAttachmentMediaStore {
  /**
   * What this store's media was authorized for. Held so the boundary is a
   * property of the store rather than a convention its callers must remember.
   */
  scope: Readonly<MessageAttachmentMediaScope>;
  /**
   * A scope transition deactivates a store before React paints the next view.
   * In-flight reads may finish, but must not commit their bytes or object URL.
   */
  active: boolean;
  /** Final release has revoked every object URL and cleared all references. */
  released: boolean;
  resolved: Map<string, ChannelAttachment>;
  loads: Map<string, Promise<ChannelAttachment>>;
  objectUrls: Set<string>;
  /** Why media could not be loaded, by attachment identity. */
  failures: Map<string, string>;
  /** Bytes received so far for each in-flight load, by attachment identity. */
  progress: Map<string, MessageAttachmentMediaProgress>;
  /** Views redrawn when a load's progress moves; every row showing it follows the same load. */
  progressListeners: Set<() => void>;
  /** Loaded images, held so a remounted row paints them without reloading. */
  images: HTMLImageElement[];
  /** Decoded video dimensions, kept across virtualized row remounts. */
  videoDimensions: Map<string, { width: number; height: number }>;
  /** Expiration timestamps (epoch ms) for resolved signed stream URLs, by attachment identity. */
  streamExpiresAt: Map<string, number>;
  /** Bytes of the media this store holds, for the recent-store budget. */
  bytes: number;
  /** Mounted views using this store; only an unused store can be evicted. */
  users: number;
}

export interface MessageAttachmentMediaProgress {
  received: number;
  total: number | null;
}

/* Recent stores, least recently used first. A few channels' worth of media
   covers switching back and forth; the byte budget bounds a channel full of
   large screenshots. Mobile WebViews have a much tighter memory ceiling than
   desktop tabs, so keep fewer cached stores and a smaller RAM budget there. */
const RECENT_STORES_DESKTOP = 8;
const RECENT_STORE_BYTES_DESKTOP = 192 * 1024 * 1024;
const RECENT_STORES_MOBILE = 3;
const RECENT_STORE_BYTES_MOBILE = 32 * 1024 * 1024;
const recentStores = new Map<string, MessageAttachmentMediaStore>();
let currentViewer: string | undefined;

function recentStoreBudget(): { maxStores: number; maxBytes: number } {
  const isMobile =
    (typeof navigator !== "undefined" && /iPhone|iPad|iPod|Android|Mobile/iu.test(navigator.userAgent || "")) ||
    (typeof window !== "undefined" && Boolean(window.matchMedia?.("(pointer: coarse)")?.matches));
  return isMobile
    ? { maxStores: RECENT_STORES_MOBILE, maxBytes: RECENT_STORE_BYTES_MOBILE }
    : { maxStores: RECENT_STORES_DESKTOP, maxBytes: RECENT_STORE_BYTES_DESKTOP };
}

function viewerKey(scope: MessageAttachmentMediaScope): string {
  return `${scope.authenticated ? "user" : "anonymous"}:${scope.viewerId}`;
}

/**
 * The store for a channel view: the recent one when this viewer had the
 * channel open lately, else a new one. A different viewer releases every
 * store the previous one left behind.
 */
export function messageAttachmentMediaStoreFor(
  scope: MessageAttachmentMediaScope,
): MessageAttachmentMediaStore {
  const viewer = viewerKey(scope);
  if (viewer !== currentViewer) {
    currentViewer = viewer;
    trimMessageAttachmentMediaStores();
  }
  const key = `${viewer}\n${scope.channelId ?? ""}`;
  const recent = recentStores.get(key);
  if (recent && !recent.released) return recent;
  const store = createMessageAttachmentMediaStore(scope);
  recentStores.set(key, store);
  return store;
}

/** A mounted view starts using its store and marks it most recent. */
export function holdMessageAttachmentMediaStore(store: MessageAttachmentMediaStore): void {
  store.users += 1;
  activateMessageAttachmentMediaStore(store);
  const key = [...recentStores].find(([, recent]) => recent === store)?.[0];
  if (key === undefined) return;
  recentStores.delete(key);
  recentStores.set(key, store);
}

/** A view stops using its store; it stays recent until trimmed. */
export function letGoMessageAttachmentMediaStore(store: MessageAttachmentMediaStore): void {
  store.users = Math.max(0, store.users - 1);
  trimMessageAttachmentMediaStores();
}

/** Sign out: nothing this browser held for the old session survives it. */
export function releaseMessageAttachmentMediaStores(): void {
  currentViewer = undefined;
  for (const store of recentStores.values()) releaseMessageAttachmentMediaStore(store);
  recentStores.clear();
}

function trimMessageAttachmentMediaStores(): void {
  const { maxStores, maxBytes } = recentStoreBudget();
  let count = 0;
  let bytes = 0;
  for (const store of recentStores.values()) {
    count += 1;
    bytes += store.bytes;
  }
  for (const [key, store] of recentStores) {
    const otherViewer = viewerKey(store.scope) !== currentViewer;
    if (store.users > 0 || (!otherViewer && count <= maxStores && bytes <= maxBytes)) continue;
    recentStores.delete(key);
    count -= 1;
    bytes -= store.bytes;
    releaseMessageAttachmentMediaStore(store);
  }
}

export function createMessageAttachmentMediaStore(
  scope: MessageAttachmentMediaScope,
): MessageAttachmentMediaStore {
  return {
    scope: { ...scope },
    active: true,
    released: false,
    resolved: new Map(),
    loads: new Map(),
    objectUrls: new Set(),
    failures: new Map(),
    progress: new Map(),
    progressListeners: new Set(),
    images: [],
    videoDimensions: new Map(),
    streamExpiresAt: new Map(),
    bytes: 0,
    users: 0,
  };
}

/** Re-enable a store after React's development-only effect probe. */
export function activateMessageAttachmentMediaStore(
  store: MessageAttachmentMediaStore,
): void {
  if (!store.released) store.active = true;
}

/** Stop in-flight reads from committing to a view that has changed authority. */
export function deactivateMessageAttachmentMediaStore(
  store: MessageAttachmentMediaStore,
): void {
  store.active = false;
}

/**
 * Revoke every object URL the store handed out and drop its entries. Callers
 * release the store when the view it belongs to goes away — releasing it any
 * later would keep media alive past the authorization that produced it.
 */
export function releaseMessageAttachmentMediaStore(
  store: MessageAttachmentMediaStore,
): void {
  if (store.released) return;
  deactivateMessageAttachmentMediaStore(store);
  store.released = true;
  for (const objectUrl of store.objectUrls) URL.revokeObjectURL(objectUrl);
  store.objectUrls.clear();
  store.resolved.clear();
  store.loads.clear();
  store.failures.clear();
  store.progress.clear();
  store.progressListeners.clear();
  store.images = [];
  store.videoDimensions.clear();
  store.streamExpiresAt.clear();
  store.bytes = 0;
}

/** Remember decoded video dimensions while this authorization-scoped store is active. */
export function noteMessageAttachmentVideoDimensions(
  store: MessageAttachmentMediaStore,
  source: string,
  dimensions: { width: number; height: number },
): void {
  if (!store.active || store.released) return;
  if (dimensions.width <= 0 || dimensions.height <= 0) return;
  store.videoDimensions.set(source, dimensions);
}

/** Minimum remaining lifetime before a cached stream ticket is proactively refreshed. */
const STREAM_TICKET_REFRESH_MARGIN_MS = 60_000;

/**
 * For a new open or download, require a fresh ticket. Keep the mounted
 * player's source in place until its replacement is ready. A render during
 * renewal must not tear down playback or lose the seek position.
 */
export function resolvedMessageAttachmentMedia(
  store: MessageAttachmentMediaStore,
  identity: string,
  nowMs = Date.now(),
): ChannelAttachment | undefined {
  const resolved = store.resolved.get(identity);
  if (!resolved) return undefined;
  const expiresAt = store.streamExpiresAt.get(identity);
  return expiresAt !== undefined && expiresAt <= nowMs + STREAM_TICKET_REFRESH_MARGIN_MS
    ? undefined : resolved;
}

/** Commit a short-lived signed stream URL (non-blob, zero local RAM budget). */
export function commitMessageAttachmentStreamUrl(
  store: MessageAttachmentMediaStore,
  identity: string,
  attachment: ChannelAttachment,
  expiresAtMs: number,
): boolean {
  if (!store.active || store.released) return false;
  const previousUrl = store.resolved.get(identity)?.url;
  if (previousUrl && previousUrl !== attachment.url) store.videoDimensions.delete(previousUrl);
  store.resolved.set(identity, attachment);
  store.streamExpiresAt.set(identity, expiresAtMs);
  return true;
}

/** Stop reusing the failed URL without interrupting a mounted player during renewal. */
export function invalidateMessageAttachmentStreamUrl(
  store: MessageAttachmentMediaStore,
  identity: string,
): void {
  if (store.streamExpiresAt.has(identity)) store.streamExpiresAt.set(identity, 0);
}

/** Commit a late read only while its authorization-scoped owner is active. */
export function commitMessageAttachmentMedia(
  store: MessageAttachmentMediaStore,
  identity: string,
  attachment: ChannelAttachment,
  objectUrl: string,
  bytes = 0,
): boolean {
  if (!store.active || store.released) {
    URL.revokeObjectURL(objectUrl);
    return false;
  }
  store.objectUrls.add(objectUrl);
  store.streamExpiresAt.delete(identity);
  store.resolved.set(identity, attachment);
  store.bytes += bytes;
  if (attachment.kind === "image" && typeof Image === "function") {
    const image = new Image();
    image.src = objectUrl;
    store.images.push(image);
  }
  return true;
}

function seededMediaIdentity(attachment: ChannelAttachment): string | undefined {
  if (
    typeof attachment.contentHash !== "string" ||
    !/^[0-9a-f]{64}$/u.test(attachment.contentHash) ||
    (attachment.objectKey !== undefined && attachment.objectKey !== `objects/${attachment.contentHash}`)
  ) {
    return undefined;
  }
  const version = Number.isSafeInteger(attachment.version) && (attachment.version ?? 0) >= 1
    ? attachment.version!
    : 1;
  if (!Number.isSafeInteger(attachment.size) || attachment.size < 1) return undefined;
  return JSON.stringify([attachment.id, version, attachment.contentHash, attachment.size]);
}

/**
 * Seeds a channel's media store from an already-local uploaded attachment so
 * new-channel creation, promotion, and in-place block edits paint immediately
 * with zero R2 re-download, zero skeleton, and zero media disappearance.
 * Creates a store-owned blob URL from `localMediaBlob` when available so editor
 * cleanup can never revoke a live timeline/edit preview URL.
 */
export function seedMessageAttachmentMedia(
  store: MessageAttachmentMediaStore,
  localAttachment: ChannelAttachment,
  serverAttachment?: ChannelAttachment,
): boolean {
  if (!store.active || store.released) return false;
  const target = serverAttachment ?? localAttachment;
  const identity = seededMediaIdentity(target);
  if (!identity) return false;
  if (store.resolved.has(identity)) {
    const existing = store.resolved.get(identity);
    const src = existing?.url ?? "";
    const width = target.width ?? localAttachment.width;
    const height = target.height ?? localAttachment.height;
    if (src && width && height) {
      noteMessageAttachmentVideoDimensions(store, src, { width, height });
    }
    return true;
  }
  const localBlob = (localAttachment as ChannelAttachment & { localMediaBlob?: Blob }).localMediaBlob;
  let objectUrl: string | null = null;
  let ownedByStore = false;
  if (localBlob instanceof Blob && typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
    objectUrl = URL.createObjectURL(localBlob);
    ownedByStore = true;
  } else if (typeof localAttachment.url === "string" && localAttachment.url) {
    objectUrl = localAttachment.url;
  }
  if (!objectUrl) return false;
  const version = Number.isSafeInteger(target.version) && (target.version ?? 0) >= 1 ? target.version! : 1;
  const width = target.width ?? localAttachment.width;
  const height = target.height ?? localAttachment.height;
  const durationMs = target.durationMs ?? localAttachment.durationMs;
  const merged = {
    ...localAttachment,
    ...target,
    version,
    url: objectUrl,
    ...(localBlob instanceof Blob ? { localMediaBlob: localBlob } : {}),
    ...(width !== undefined ? { width } : {}),
    ...(height !== undefined ? { height } : {}),
    ...(durationMs !== undefined ? { durationMs } : {}),
  } as ChannelAttachment;
  const bytes = localBlob instanceof Blob ? localBlob.size : (target.size || localAttachment.size || 0);
  if (ownedByStore) {
    if (!commitMessageAttachmentMedia(store, identity, merged, objectUrl, bytes)) return false;
  } else {
    store.resolved.set(identity, merged);
    store.bytes += bytes;
    if (merged.kind === "image" && typeof Image === "function") {
      const image = new Image();
      image.src = objectUrl;
      store.images.push(image);
    }
  }
  store.failures.delete(identity);
  if (width && height) {
    noteMessageAttachmentVideoDimensions(store, objectUrl, { width, height });
  }
  return true;
}

/**
 * Seeds a channel's media store for every attachment carried by a just-sent or
 * just-edited message, optionally matching server-returned attachment records
 * against local uploaded blobs by `id` or `contentHash`.
 */
export function seedChannelAttachmentMedia(
  scope: MessageAttachmentMediaScope,
  localAttachments: readonly ChannelAttachment[],
  serverAttachments?: readonly ChannelAttachment[],
): void {
  if (!scope.channelId || localAttachments.length === 0) return;
  const store = messageAttachmentMediaStoreFor(scope);
  activateMessageAttachmentMediaStore(store);
  if (serverAttachments && serverAttachments.length > 0) {
    for (const serverAtt of serverAttachments) {
      const localMatch = localAttachments.find((item) =>
        item.id === serverAtt.id
        || (Boolean(serverAtt.contentHash) && item.contentHash === serverAtt.contentHash),
      );
      if (localMatch) {
        seedMessageAttachmentMedia(store, localMatch, serverAtt);
      }
    }
  }
  for (const localAtt of localAttachments) {
    seedMessageAttachmentMedia(store, localAtt);
  }
}

/**
 * Record a load's progress. Views redraw once per visible step — a whole
 * percent, or each MiB while the size is unknown — not on every network chunk.
 */
export function noteMessageAttachmentMediaProgress(
  store: MessageAttachmentMediaStore,
  identity: string,
  received: number,
  total: number | null,
): void {
  if (!store.active || store.released) return;
  const previous = store.progress.get(identity);
  store.progress.set(identity, { received, total });
  if (previous && progressStep(previous) === progressStep({ received, total })) return;
  for (const listener of store.progressListeners) listener();
}

/** A load finished or failed: it no longer has progress to show. */
export function clearMessageAttachmentMediaProgress(
  store: MessageAttachmentMediaStore,
  identity: string,
): void {
  store.progress.delete(identity);
}

function progressStep({ received, total }: MessageAttachmentMediaProgress): number {
  return total ? Math.floor((received / total) * 100) : Math.floor(received / (1024 * 1024));
}
