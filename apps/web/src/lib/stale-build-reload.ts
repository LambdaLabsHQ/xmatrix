import { xmatrixApiRequest } from "@/lib/query/api-client";
import { pemCanAutoReloadStaleBuild } from "#mbt/page_editor_models";
import { currentWebBuildId } from "@/lib/web-release-meta";

export { currentWebBuildId };

export const STALE_BUILD_RELOAD_STORAGE_KEY = "xmatrix:stale-build-reload:v1";
export const STALE_BUILD_RELOAD_COOLDOWN_MS = 60_000;
export const WEB_BUILD_CHECK_MIN_INTERVAL_MS = 5 * 60_000;
export const WEB_BUILD_POLL_INTERVAL_MS = 10 * 60_000;
export const WEB_BUILD_HIDDEN_RELOAD_DELAY_MS = 15_000;
const WEB_BUILD_CHECK_TIMEOUT_MS = 5_000;

type StorageLike = Pick<Storage, "getItem" | "setItem">;
interface ReloadAttemptRecord { buildId: string; at: number }

function browserSessionStorage(): StorageLike | null {
  if (typeof window === "undefined") return null;
  try { return window.sessionStorage; } catch { return null; }
}

function readReloadAttempt(storage: StorageLike): ReloadAttemptRecord | null {
  const raw = storage.getItem(STALE_BUILD_RELOAD_STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<ReloadAttemptRecord> | null;
    if (parsed && typeof parsed === "object" && typeof parsed.buildId === "string" &&
        typeof parsed.at === "number" && Number.isFinite(parsed.at)) {
      return { buildId: parsed.buildId, at: parsed.at };
    }
  } catch { /* ignore corrupted marker */ }
  return null;
}

export function canAutoReloadStaleBuild(options: {
  buildId?: string; storage?: StorageLike | null; now?: number; cooldownMs?: number;
} = {}): boolean {
  const storage = options.storage === undefined ? browserSessionStorage() : options.storage;
  if (!storage) return false;
  const buildId = options.buildId ?? currentWebBuildId();
  const now = options.now ?? Date.now();
  const cooldownMs = options.cooldownMs ?? STALE_BUILD_RELOAD_COOLDOWN_MS;
  try {
    const previous = readReloadAttempt(storage);
    return pemCanAutoReloadStaleBuild(
      previous !== null,
      previous?.buildId ?? "",
      previous?.at ?? 0,
      buildId,
      now,
      cooldownMs,
    );
  } catch {
    return false;
  }
}

export function tryReloadStaleBuild(options: {
  buildId?: string; storage?: StorageLike | null; now?: number; cooldownMs?: number; reload?: () => void;
} = {}): boolean {
  const storage = options.storage === undefined ? browserSessionStorage() : options.storage;
  const buildId = options.buildId ?? currentWebBuildId();
  const now = options.now ?? Date.now();
  if (!canAutoReloadStaleBuild({ buildId, storage, now, cooldownMs: options.cooldownMs })) return false;
  try {
    storage!.setItem(STALE_BUILD_RELOAD_STORAGE_KEY, JSON.stringify({ buildId, at: now }));
  } catch {
    return false;
  }
  const reload = options.reload ?? (() => { if (typeof window !== "undefined") window.location.reload(); });
  reload();
  return true;
}

async function fetchLatestWebBuildId(signal: AbortSignal): Promise<string> {
  const payload = await xmatrixApiRequest<{ buildId?: unknown }>({ url: "/api/web-build", signal });
  return typeof payload?.buildId === "string" ? payload.buildId.trim() : "";
}

export interface WebBuildMonitorOptions {
  currentBuildId?: string;
  canReloadQuietly: () => boolean;
  onBeforeReload?: () => void;
  fetchBuildId?: (signal: AbortSignal) => Promise<string>;
  storage?: StorageLike | null;
  reload?: () => void;
  now?: () => number;
  isHidden?: () => boolean;
  isOnline?: () => boolean;
  subscribeVisibility?: (listener: () => void) => () => void;
  setTimer?: (callback: () => void, ms: number) => ReturnType<typeof setTimeout>;
  clearTimer?: (handle: ReturnType<typeof setTimeout>) => void;
  setPeriodic?: (callback: () => void, ms: number) => ReturnType<typeof setInterval>;
  clearPeriodic?: (handle: ReturnType<typeof setInterval>) => void;
  minCheckIntervalMs?: number;
  pollIntervalMs?: number;
  hiddenReloadDelayMs?: number;
  checkTimeoutMs?: number;
  /**
   * Check once as the page starts (default on). The app shell is served from
   * the Service Worker cache first, so the first open after a deploy can run
   * the build before it. The owner decides whether startup is still quiet
   * when the check returns. Otherwise the update waits for the background.
   */
  checkOnStart?: boolean;
  /** Evaluated when the first check resolves. A veto defers to the hidden timer. */
  canReloadOnStart?: () => boolean;
}

function handleSlot<H>(clear: (handle: H) => void) {
  let active: H | null = null;
  return {
    get active() { return active !== null; },
    set(next: H) { if (active !== null) clear(active); active = next; },
    clear() { if (active !== null) { clear(active); active = null; } },
  };
}

/**
 * Watches `/api/web-build` on deployed builds and silently reloads once a
 * newer deploy is live and the tab has rested in the background with nothing
 * unsafe in flight. Inactive when no build id is embedded (local dev / fixtures).
 */
export function startWebBuildMonitor(options: WebBuildMonitorOptions): () => void {
  const buildId = (options.currentBuildId ?? currentWebBuildId()).trim();
  if (!buildId) return () => {};

  const now = options.now ?? Date.now;
  const isHidden = options.isHidden ?? (() => typeof document !== "undefined" && document.visibilityState === "hidden");
  const isOnline = options.isOnline ?? (() => typeof navigator === "undefined" || navigator.onLine !== false);
  const fetchBuildId = options.fetchBuildId ?? fetchLatestWebBuildId;
  const setTimer = options.setTimer ?? ((cb, ms) => setTimeout(cb, ms));
  const clearTimer = options.clearTimer ?? ((h) => clearTimeout(h));
  const setPeriodic = options.setPeriodic ?? ((cb, ms) => setInterval(cb, ms));
  const clearPeriodic = options.clearPeriodic ?? ((h) => clearInterval(h));
  const minCheckIntervalMs = options.minCheckIntervalMs ?? WEB_BUILD_CHECK_MIN_INTERVAL_MS;
  const pollIntervalMs = options.pollIntervalMs ?? WEB_BUILD_POLL_INTERVAL_MS;
  const hiddenReloadDelayMs = options.hiddenReloadDelayMs ?? WEB_BUILD_HIDDEN_RELOAD_DELAY_MS;
  const checkTimeoutMs = options.checkTimeoutMs ?? WEB_BUILD_CHECK_TIMEOUT_MS;
  const subscribeVisibility = options.subscribeVisibility ?? ((listener) => {
    if (typeof document === "undefined") return () => {};
    document.addEventListener("visibilitychange", listener);
    return () => document.removeEventListener("visibilitychange", listener);
  });

  const life = new AbortController();
  const hiddenReload = handleSlot<ReturnType<typeof setTimeout>>(clearTimer);
  const poll = handleSlot<ReturnType<typeof setInterval>>(clearPeriodic);
  let updateReady = false;
  let inFlight: AbortController | null = null;
  let lastCheckedAt = now();
  let hiddenAt: number | null = isHidden() ? lastCheckedAt : null;

  const reloadIfSafe = (): boolean => {
    if (life.signal.aborted || !updateReady || !isOnline() || !options.canReloadQuietly()) return false;
    options.onBeforeReload?.();
    return tryReloadStaleBuild({ buildId, storage: options.storage, now: now(), reload: options.reload });
  };

  const scheduleHiddenReload = () => {
    if (life.signal.aborted || !updateReady || !isHidden() || hiddenReload.active) return;
    hiddenReload.set(setTimer(() => {
      hiddenReload.clear();
      if (!isHidden()) return;
      reloadIfSafe();
    }, hiddenReloadDelayMs));
  };

  // Asks for the live build once; when it is newer than this page, polling stops and `onNewer` decides.
  const fetchLatest = (onNewer: () => void) => {
    const controller = new AbortController();
    inFlight = controller;
    const timeout = setTimer(() => controller.abort(), checkTimeoutMs);
    void fetchBuildId(controller.signal)
      .then((latest) => {
        if (life.signal.aborted || !latest || latest === buildId) return;
        updateReady = true;
        poll.clear();
        onNewer();
      })
      .catch(() => undefined)
      .finally(() => {
        clearTimer(timeout);
        if (inFlight === controller) inFlight = null;
      });
  };

  const checkForUpdate = () => {
    if (life.signal.aborted || updateReady || inFlight || isHidden() || !isOnline()) return;
    const currentTime = now();
    if (currentTime - lastCheckedAt < minCheckIntervalMs) return;
    lastCheckedAt = currentTime;

    fetchLatest(() => {
      if (isHidden()) scheduleHiddenReload();
    });
  };

  const unsubscribeVisibility = subscribeVisibility(() => {
    if (life.signal.aborted) return;
    if (isHidden()) {
      hiddenAt ??= now();
      scheduleHiddenReload();
      return;
    }
    const elapsedHiddenMs = hiddenAt !== null ? now() - hiddenAt : 0;
    hiddenAt = null;
    hiddenReload.clear();
    // Mobile OSes (such as iOS WKWebView) suspend background JS timers, so the
    // hidden timer never fires during suspension. If an update was already ready
    // and the page rested hidden for at least the quiet delay, reload on resume.
    if (updateReady && elapsedHiddenMs >= hiddenReloadDelayMs && reloadIfSafe()) return;
    checkForUpdate();
  });
  poll.set(setPeriodic(checkForUpdate, pollIntervalMs));

  if (options.checkOnStart ?? true) {
    fetchLatest(() => {
      // Check at response time: the reader may already be working.
      if (isOnline() && (options.canReloadOnStart?.() ?? true) && options.canReloadQuietly()) {
        options.onBeforeReload?.();
        if (tryReloadStaleBuild({ buildId, storage: options.storage, now: now(), reload: options.reload })) return;
      }
      if (isHidden()) scheduleHiddenReload();
    });
  }

  return () => {
    life.abort();
    unsubscribeVisibility();
    hiddenReload.clear();
    poll.clear();
    inFlight?.abort();
    inFlight = null;
  };
}
