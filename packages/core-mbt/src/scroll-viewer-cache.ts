import {
  cache_entry_alive,
  cache_evict_count,
  decide_channel_switch_read,
  iv_burst_velocity_milli,
  iv_double_tap_scale_milli,
  iv_max_zoom_milli,
  iv_should_dismiss,
  iv_swipe_direction,
  page_cache_admitted,
  scroll_plan_reading_compensate_x10,
  scroll_plan_reading_scroll_event_x10,
  space_catalog_cache_admitted,
  warmup_dispatch_count,
} from "#mbt";
import { i64, int, nat, num } from "./primitives.js";

// --- 12. Timeline scroll anchor & deviation stability algebra ---

const SCROLL_COMPENSATE_ACTIONS = ["noop", "capture_current", "apply_layout", "update_baseline"] as const;
const SCROLL_EVENT_ACTIONS = ["noop", "capture_current", "apply_layout", "settle_held"] as const;

export const scrollPlanReadingCompensate = (input: {
  readonly layoutDelta: number;
  readonly scrollDelta: number;
  readonly blockWriteDuringScroll: boolean;
  readonly pendingPrepend: boolean;
}): {
  readonly action: (typeof SCROLL_COMPENSATE_ACTIONS)[number];
  readonly correction: number;
  readonly captureAfter: boolean;
} => {
  const raw = scroll_plan_reading_compensate_x10(
    Math.round(input.layoutDelta * 10),
    Math.round(input.scrollDelta * 10),
    input.blockWriteDuringScroll,
    input.pendingPrepend,
  ) as { action: number; correction_x10: number; capture_after: boolean };
  return {
    action: SCROLL_COMPENSATE_ACTIONS[raw.action] ?? "noop",
    correction: raw.correction_x10 / 10,
    captureAfter: raw.capture_after,
  };
};

export const scrollPlanReadingScrollEvent = (input: {
  readonly layoutDelta: number;
  readonly scrollDelta: number;
  readonly blockWriteDuringScroll: boolean;
  readonly pendingPrepend: boolean;
}): {
  readonly action: (typeof SCROLL_EVENT_ACTIONS)[number];
  readonly correction: number;
} => {
  const raw = scroll_plan_reading_scroll_event_x10(
    Math.round(input.layoutDelta * 10),
    Math.round(input.scrollDelta * 10),
    input.blockWriteDuringScroll,
    input.pendingPrepend,
  ) as { action: number; correction_x10: number };
  return {
    action: SCROLL_EVENT_ACTIONS[raw.action] ?? "noop",
    correction: raw.correction_x10 / 10,
  };
};

// --- 18. Image viewer gesture, zoom, swipe & dismiss algebra ---

const milli = (x: number) => i64(Math.round((Number.isFinite(x) ? x : 0) * 1000));

export const ivMaxZoom = (naturalScale: number): number => num(iv_max_zoom_milli(milli(naturalScale))) / 1000;
export const ivDoubleTapScale = (currentScale: number, naturalScale: number): number =>
  num(iv_double_tap_scale_milli(milli(currentScale), milli(naturalScale))) / 1000;
export const ivSwipeDirection = (offset: number, velocity: number, pageWidth: number, projectedOffset: number): -1 | 0 | 1 => {
  const pos = Number.isFinite(pageWidth) && pageWidth > 0;
  const shown = pos ? Math.round(offset / pageWidth) : 0;
  const proj = pos ? Math.round(projectedOffset / pageWidth) : 0;
  return iv_swipe_direction(pos, int(shown), int(proj), milli(velocity)) as -1 | 0 | 1;
};
export const ivShouldDismiss = (offset: number, projected: number, viewportHeight: number): boolean =>
  Number.isFinite(viewportHeight) && viewportHeight > 0 &&
  iv_should_dismiss(milli(offset), milli(projected), milli(viewportHeight));
export const ivBurstVelocity = (delta: number): number => iv_burst_velocity_milli(milli(delta)) / 1000;

// --- 19. SettledCache TTL & LRU eviction ---

export const cacheEntryAlive = (expiresAtMs: number, nowMs: number): boolean =>
  Number.isFinite(expiresAtMs) && Number.isFinite(nowMs) && cache_entry_alive(i64(expiresAtMs), i64(nowMs));
export const cacheEvictCount = (currentSize: number, maxEntries: number): number =>
  cache_evict_count(nat(currentSize), Math.max(1, int(maxEntries)));

// --- 27. Zero-delay channel switch, per-space/page cache admission & warmup dispatch ---

const CHANNEL_SWITCH_READ_ACTIONS = [
  "skip_already_fresh",
  "http_immediate",
  "wait_socket_painted_grace",
] as const;

export type ChannelSwitchReadAction = (typeof CHANNEL_SWITCH_READ_ACTIONS)[number];

export const decideChannelSwitchRead = (i: {
  readonly forceRefresh: boolean;
  readonly hasManifestGap: boolean;
  readonly focusAnswered: boolean;
  readonly hasPreload: boolean;
  readonly hasPaintedWindow: boolean;
  readonly socketWillServe: boolean;
}): ChannelSwitchReadAction =>
  CHANNEL_SWITCH_READ_ACTIONS[
    decide_channel_switch_read(
      i.forceRefresh,
      i.hasManifestGap,
      i.focusAnswered,
      i.hasPreload,
      i.hasPaintedWindow,
      i.socketWillServe,
    )
  ] ?? "http_immediate";

export const spaceCatalogCacheAdmitted = (i: {
  readonly ownerMatch: boolean;
  readonly spaceMatch: boolean;
  readonly channelCount: number;
}): boolean => space_catalog_cache_admitted(i.ownerMatch, i.spaceMatch, nat(i.channelCount));

export const pageCacheAdmitted = (i: {
  readonly ownerMatch: boolean;
  readonly spaceMatch: boolean;
  readonly pageMatch: boolean;
  readonly knownServerRevision?: number;
  readonly cachedRevision: number;
}): boolean =>
  page_cache_admitted(
    i.ownerMatch,
    i.spaceMatch,
    i.pageMatch,
    i.knownServerRevision !== undefined,
    nat(i.cachedRevision),
    nat(i.knownServerRevision ?? 0),
  );

export const warmupDispatchCount = (i: {
  readonly eligibleCount: number;
  readonly inFlight: number;
  readonly maxConcurrency: number;
  readonly maxChannels: number;
}): number =>
  warmup_dispatch_count(
    nat(i.eligibleCount),
    nat(i.inFlight),
    Math.max(1, int(i.maxConcurrency)),
    nat(i.maxChannels),
  );
