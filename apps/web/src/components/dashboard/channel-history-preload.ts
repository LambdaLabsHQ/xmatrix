import { isCachedHistoryStaleForChannel, type ChannelCatalogVersion } from "./channel-history-warmup";

type Preload<T> = {
  key: string;
  controller: AbortController;
  expiresAt: number;
  timer: ReturnType<typeof setTimeout>;
  promise: Promise<T | undefined>;
  settled?: { readonly value: T | undefined };
};

function cancel(entry?: Preload<unknown>): void {
  if (!entry) return;
  clearTimeout(entry.timer);
  entry.controller.abort();
}

/** One speculative read and the one already claimed by the active Channel.
 * Neither grants permission to render. */
export class ChannelHistoryPreload<T extends {
  historyHeadSequence?: number;
  contentRevision?: number;
  messages: readonly { sequence?: number }[];
}> {
  private pending?: Preload<T>;
  private opening?: Preload<T>;

  start(key: string, read: (signal: AbortSignal) => Promise<T>, now = Date.now()): void {
    if (this.pending?.key === key && this.pending.expiresAt > now) return;
    if (this.opening?.key === key && this.opening.expiresAt > now) return;
    cancel(this.pending);
    const controller = new AbortController();
    const entry: Preload<T> = {
      key, controller, expiresAt: now + 15_000,
      timer: setTimeout(() => {
        if (this.pending?.controller === controller) this.pending = undefined;
        if (this.opening?.controller === controller) this.opening = undefined;
        controller.abort();
      }, 15_000),
      // A speculative failure must not become an unhandled rejection or poison
      // the normal authorized read's retry path.
      promise: Promise.resolve(undefined),
    };
    entry.promise = read(controller.signal).then(
      (value) => {
        if (!controller.signal.aborted) entry.settled = { value };
        return value;
      },
      () => {
        entry.settled = { value: undefined };
        return undefined;
      },
    );
    this.pending = entry;
  }

  has(key: string, now = Date.now()): boolean {
    return (
      (this.pending?.key === key && this.pending.expiresAt > now)
      || (this.opening?.key === key && this.opening.expiresAt > now)
    );
  }

  takeResolved(key: string, catalog: () => ChannelCatalogVersion | undefined, now = Date.now()): T | undefined {
    const entry =
      (this.opening?.key === key && this.opening.expiresAt > now ? this.opening : undefined)
      ?? (this.pending?.key === key && this.pending.expiresAt > now ? this.pending : undefined);
    if (!entry || !entry.settled || entry.controller.signal.aborted) return undefined;
    if (this.pending === entry) this.pending = undefined;
    if (this.opening === entry) this.opening = undefined;
    clearTimeout(entry.timer);
    const page = entry.settled.value;
    return page && !isCachedHistoryStaleForChannel(page, catalog()) ? page : undefined;
  }

  async take(key: string, catalog: () => ChannelCatalogVersion | undefined, now = Date.now()): Promise<T | undefined> {
    const joinedOpening = this.opening?.key === key && this.opening.expiresAt > now ? this.opening : undefined;
    let entry: Preload<T> | undefined = joinedOpening;
    if (!entry) {
      const candidate = this.pending;
      if (!candidate || candidate.key !== key) return undefined;
      this.pending = undefined;
      if (candidate.expiresAt <= now) {
        cancel(candidate);
        return undefined;
      }
      // Moving across the sidebar may replace the next hover, never the
      // network read the active history query is already waiting on.
      cancel(this.opening);
      this.opening = candidate;
      entry = candidate;
    }
    const page = await entry.promise;
    if (entry.controller.signal.aborted) return undefined;
    if (this.opening === entry) {
      clearTimeout(entry.timer);
      this.opening = undefined;
    }
    // Read the bound after awaiting hover, since the directory can advance
    // while the page is in flight. The same verified predicate admits a
    // position tail with sequence evidence but no explicit head field.
    return page && !isCachedHistoryStaleForChannel(page, catalog()) ? page : undefined;
  }

  clear(): void {
    cancel(this.pending);
    cancel(this.opening);
    this.opening = undefined;
    this.pending = undefined;
  }
}
