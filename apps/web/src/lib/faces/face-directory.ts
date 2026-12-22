import { HUB_ROUTES, MAX_FACES_PER_READ, WEB_PROXY_ROUTES, type FacesRead } from "@xmatrix/protocol";
import { createScope, type Disposer } from "@/lib/lifecycle/scope";
import { xmatrixHubRead } from "@/lib/query/hub-read";

/** What is known of one face: its picture or none, and when that was read. */
export interface FaceEntry {
  imageUrl: string | null;
  at: number;
}

export interface FaceDirectoryOptions {
  saveDelayMs?: number;
  flushDelayMs?: number;
  now?: () => number;
}

const STORAGE_KEY = "xmatrix.faces.v1";
const FRESH_MS = 10 * 60_000;
const RETRY_MS = 30_000;
const MAX_KEPT = 2_000;
const READ_CHUNK = Math.min(50, MAX_FACES_PER_READ);

function buildFacesSearch(keys: readonly string[]): string {
  const query = new URLSearchParams();
  for (const key of keys) {
    const [kind, ...id] = key.split(":");
    query.append(kind === "user" ? "user" : "agent", id.join(":"));
  }
  return `?${query.toString()}`;
}

function readStoredFaces(storageKey: string): Map<string, FaceEntry> {
  const entries = new Map<string, FaceEntry>();
  if (typeof window === "undefined") return entries;
  try {
    const kept = JSON.parse(window.localStorage.getItem(storageKey) ?? "{}") as Record<string, FaceEntry>;
    for (const [key, entry] of Object.entries(kept)) {
      if (entry && typeof entry.at === "number" && (typeof entry.imageUrl === "string" || entry.imageUrl === null)) {
        entries.set(key, entry);
      }
    }
  } catch { /* A store that cannot be read starts empty. */ }
  return entries;
}

/**
 * Functional face cache backed by structured `Scope` lifetimes.
 * Switching accounts or signing out disposes the active scope, automatically
 * cancelling pending flush/save timers and ignoring stale in-flight reads.
 */
export function createFaceDirectory(options: FaceDirectoryOptions = {}) {
  const saveDelayMs = options.saveDelayMs ?? 1_000;
  const flushDelayMs = options.flushDelayMs ?? 0;
  const now = options.now ?? Date.now;

  const entries = new Map<string, FaceEntry>();
  const listeners = new Set<() => void>();
  const keyListeners = new Map<string, Set<() => void>>();
  const wanted = new Map<string, { token: string; keys: Set<string> }>();
  const reading = new Set<string>();
  let scope = createScope("account", "face-directory");
  let cancelFlush: Disposer | null = null;
  let cancelSave: Disposer | null = null;
  let restored = false;
  let accountId: string | null = null;
  let storageBound = false;

  const storageKey = () => (accountId ? `${STORAGE_KEY}:${accountId}` : STORAGE_KEY);

  const ensureCrossTabSync = () => {
    if (storageBound || typeof window === "undefined" || typeof window.addEventListener !== "function") return;
    storageBound = true;
    window.addEventListener("storage", (event: StorageEvent) => {
      if (event.key !== storageKey() && event.key !== STORAGE_KEY && event.key !== null) return;
      entries.clear();
      restored = false;
      if (event.newValue !== null) restore();
      notify();
    });
  };

  const restore = () => {
    ensureCrossTabSync();
    if (restored) return;
    restored = true;
    for (const [key, entry] of readStoredFaces(storageKey())) entries.set(key, entry);
  };

  const notify = (keys?: Iterable<string>) => {
    for (const listener of listeners) listener();
    const buckets = keys
      ? [...keys].map((key) => keyListeners.get(key)).filter((bucket): bucket is Set<() => void> => Boolean(bucket))
      : [...keyListeners.values()];
    for (const bucket of buckets) for (const listener of bucket) listener();
  };

  const save = () => {
    cancelSave = null;
    if (typeof window === "undefined") return;
    try {
      const newest = [...entries].sort((a, b) => b[1].at - a[1].at).slice(0, MAX_KEPT);
      window.localStorage.setItem(storageKey(), JSON.stringify(Object.fromEntries(newest)));
    } catch { /* Full or unavailable storage only costs the next reload a read. */ }
  };

  const changed = (keys?: Iterable<string>) => {
    notify(keys);
    cancelSave ??= scope.timeout(save, saveDelayMs);
  };

  const resetInMemory = () => {
    scope.dispose();
    scope = createScope("account", "face-directory");
    cancelFlush = null;
    cancelSave = null;
    entries.clear();
    wanted.clear();
    reading.clear();
    restored = false;
  };

  const readChunk = async (spaceId: string, token: string, keys: string[], activeScope: typeof scope) => {
    for (const key of keys) reading.add(key);
    const search = buildFacesSearch(keys);
    const touched = new Set(keys);
    try {
      const read = await xmatrixHubRead<FacesRead>({
        hubPath: `${HUB_ROUTES.space_faces(spaceId)}${search}`,
        webUrl: `${WEB_PROXY_ROUTES.space_faces(spaceId)}${search}`,
        token,
      });
      if (!activeScope.alive) return;
      const at = now();
      for (const key of keys) entries.set(key, { imageUrl: null, at });
      for (const [prefix, list] of [["user", read.users], ["agent", read.agents]] as const) {
        for (const face of list) {
          const key = `${prefix}:${face.id}`;
          entries.set(key, { imageUrl: face.imageUrl, at });
          touched.add(key);
        }
      }
    } catch {
      if (!activeScope.alive) return;
      const at = now() - FRESH_MS + RETRY_MS;
      for (const key of keys) entries.set(key, { imageUrl: entries.get(key)?.imageUrl ?? null, at });
    } finally {
      if (activeScope.alive) {
        for (const key of keys) reading.delete(key);
        changed(touched);
      }
    }
  };

  const flush = () => {
    cancelFlush = null;
    const batch = [...wanted];
    wanted.clear();
    const activeScope = scope;
    for (const [spaceId, { token, keys }] of batch) {
      const all = [...keys];
      for (let start = 0; start < all.length; start += READ_CHUNK) {
        void readChunk(spaceId, token, all.slice(start, start + READ_CHUNK), activeScope);
      }
    }
  };

  return {
    setAccount(userId: string | null) {
      const next = userId?.trim() || null;
      if (accountId === next) return;
      resetInMemory();
      accountId = next;
      notify();
    },
    clear() {
      const currentKey = storageKey();
      resetInMemory();
      if (typeof window !== "undefined") {
        try {
          window.localStorage.removeItem?.(currentKey);
          window.localStorage.removeItem?.(STORAGE_KEY);
        } catch { /* Storage removal failure must not block sign-out. */ }
      }
      notify();
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    subscribeKey(key: string, listener: () => void) {
      let bucket = keyListeners.get(key);
      if (!bucket) keyListeners.set(key, (bucket = new Set()));
      bucket.add(listener);
      return () => {
        bucket.delete(listener);
        if (bucket.size === 0) keyListeners.delete(key);
      };
    },
    get(key: string): FaceEntry | undefined {
      restore();
      return entries.get(key);
    },
    want(key: string, spaceId: string, token: string) {
      const entry = this.get(key);
      if ((entry && now() - entry.at < FRESH_MS) || reading.has(key)) return;
      const space = wanted.get(spaceId) ?? { token, keys: new Set<string>() };
      space.token = token;
      space.keys.add(key);
      wanted.set(spaceId, space);
      cancelFlush ??= scope.timeout(flush, flushDelayMs);
    },
    set(key: string, imageUrl: string | null) {
      restore();
      entries.set(key, { imageUrl, at: now() });
      notify([key]);
      // Persist explicit writes immediately so an immediate reload never resurrects
      // a stale cached face for the rest of the FRESH_MS window.
      cancelSave?.();
      save();
    },
  };
}

export const faceDirectory = createFaceDirectory({ flushDelayMs: 48 });
