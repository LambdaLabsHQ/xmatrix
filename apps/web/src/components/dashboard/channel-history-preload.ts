import { isCachedHistoryStaleForChannel, type ChannelCatalogVersion } from "./channel-history-warmup";

/** One bounded, presentation-only read. It never grants permission to render. */
export class ChannelHistoryPreload<T extends {
  historyHeadSequence?: number;
  contentRevision?: number;
  messages: readonly { sequence?: number }[];
}> {
  private pending?: {
    key: string;
    controller: AbortController;
    expiresAt: number;
    timer: ReturnType<typeof setTimeout>;
    promise: Promise<T | undefined>;
  };

  start(key: string, read: (signal: AbortSignal) => Promise<T>, now = Date.now()): void {
    if (this.pending?.key === key && this.pending.expiresAt > now) return;
    this.clear();
    const controller = new AbortController();
    this.pending = {
      key, controller, expiresAt: now + 15_000,
      timer: setTimeout(() => {
        if (this.pending?.controller === controller) this.clear();
      }, 15_000),
      // A speculative failure must not become an unhandled rejection or poison
      // the normal authorized read's retry path.
      promise: read(controller.signal).catch(() => undefined),
    };
  }

  has(key: string, now = Date.now()): boolean {
    return this.pending?.key === key && this.pending.expiresAt > now;
  }

  async take(key: string, catalog: () => ChannelCatalogVersion | undefined, now = Date.now()): Promise<T | undefined> {
    const entry = this.pending;
    if (!entry || entry.key !== key) return undefined;
    if (entry.expiresAt <= now) {
      this.clear();
      return undefined;
    }
    const page = await entry.promise;
    if (this.pending !== entry) return undefined;
    clearTimeout(entry.timer);
    this.pending = undefined;
    // Read the bound after awaiting hover, since the directory can advance
    // while the page is in flight. The same verified predicate admits a
    // position tail with sequence evidence but no explicit head field.
    return page && !isCachedHistoryStaleForChannel(page, catalog()) ? page : undefined;
  }

  clear(): void {
    if (this.pending) clearTimeout(this.pending.timer);
    this.pending?.controller.abort();
    this.pending = undefined;
  }
}
