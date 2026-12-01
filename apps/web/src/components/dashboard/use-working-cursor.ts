"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type RefObject,
} from "react";
import type { WorkingPresenceInput, WorkingPresenceRecord } from "@xmatrix/protocol";
import type { ChannelLive } from "./channel-live";
import {
  partitionWorkingCursorsByViewport,
  type BlockVerticalBounds,
  type WorkingCursorStore,
  type WorkingCursorViewportPartition,
} from "./working-cursor-state";

export interface WorkingCursorContextValue {
  readonly store: WorkingCursorStore;
  readonly reportHumanPresence: ChannelLive["reportHumanPresence"];
}

export const WorkingCursorContext = createContext<WorkingCursorContextValue | null>(null);

const NO_CURSORS: readonly WorkingPresenceRecord[] = [];
const NO_PARTITION: WorkingCursorViewportPartition = {
  above: [],
  inView: [],
  below: [],
  aboveBlockIds: [],
  belowBlockIds: [],
};
const noopUnsubscribe = () => {};

/** All active working-presence records for the focused Channel (from `working_presence` + `instance_live`). */
export function useWorkingCursors(): readonly WorkingPresenceRecord[] {
  const ctx = useContext(WorkingCursorContext);
  const subscribe = useCallback(
    (notify: () => void) => (ctx ? ctx.store.subscribe(notify) : noopUnsubscribe),
    [ctx],
  );
  const snapshot = useCallback(() => (ctx ? ctx.store.records() : NO_CURSORS), [ctx]);
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

/** Active working-presence record for one Agent Instance in the focused Channel. */
export function useWorkingCursorForAgent(instanceId: string | undefined): WorkingPresenceRecord | undefined {
  const ctx = useContext(WorkingCursorContext);
  const subscribe = useCallback(
    (notify: () => void) => (ctx ? ctx.store.subscribe(notify) : noopUnsubscribe),
    [ctx],
  );
  const snapshot = useCallback(
    () => (ctx && instanceId ? ctx.store.recordFor({ kind: "agent", id: instanceId }) : undefined),
    [ctx, instanceId],
  );
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

/**
 * Returns a deduplicated reporter for the viewing Human's working cursor
 * (`user_working_presence`). Emits immediately on block/verb change and avoids
 * duplicate frames for identical `(blockId, verb)` pairs within a short window.
 */
export function useReportHumanWorkingCursor(): (input: WorkingPresenceInput) => void {
  const ctx = useContext(WorkingCursorContext);
  const lastSentRef = useRef<{ key: string; at: number } | null>(null);
  return useCallback(
    (input: WorkingPresenceInput) => {
      if (!ctx) return;
      const key = `${input.verb}:${input.blockId ?? ""}:${input.object ?? ""}`;
      const now = Date.now();
      const prev = lastSentRef.current;
      // Re-send at most once per 30s for unchanged cursor (keeps 60s Human TTL fresh), immediately on change.
      if (prev && prev.key === key && now - prev.at < 30_000) return;
      if (ctx.reportHumanPresence(input)) {
        lastSentRef.current = { key, at: now };
      }
    },
    [ctx],
  );
}

/**
 * Measures where each active working cursor's target `[data-message-id]` block sits
 * relative to `scrollContainerRef` without ever scrolling the viewport automatically.
 */
export function useWorkingCursorViewportPartition(
  scrollContainerRef: RefObject<HTMLElement | null>,
  records: readonly WorkingPresenceRecord[],
): WorkingCursorViewportPartition {
  const [partition, setPartition] = useState<WorkingCursorViewportPartition>(NO_PARTITION);

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container || records.length === 0) {
      setPartition(NO_PARTITION);
      return;
    }

    let rafId: number | null = null;
    const measure = () => {
      rafId = null;
      const host = scrollContainerRef.current;
      if (!host) return;
      const hostRect = host.getBoundingClientRect();
      const bounds = new Map<string, BlockVerticalBounds>();
      const seen = new Set<string>();
      for (const record of records) {
        if (!record.blockId || seen.has(record.blockId)) continue;
        seen.add(record.blockId);
        const selectorId = typeof CSS !== "undefined" && typeof CSS.escape === "function"
          ? CSS.escape(record.blockId)
          : record.blockId.replaceAll('"', '\\"');
        const el = host.querySelector<HTMLElement>(`[data-message-id="${selectorId}"]`);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        bounds.set(record.blockId, {
          top: rect.top - hostRect.top,
          bottom: rect.bottom - hostRect.top,
        });
      }
      const next = partitionWorkingCursorsByViewport(records, bounds, 0, hostRect.height);
      setPartition((prev) => (
        prev.aboveBlockIds.join("\n") === next.aboveBlockIds.join("\n")
        && prev.belowBlockIds.join("\n") === next.belowBlockIds.join("\n")
        && prev.inView.length === next.inView.length
          ? prev
          : next
      ));
    };

    const schedule = () => {
      if (rafId !== null) return;
      rafId = typeof requestAnimationFrame === "function"
        ? requestAnimationFrame(measure)
        : (setTimeout(measure, 16) as unknown as number);
    };

    measure();
    container.addEventListener("scroll", schedule, { passive: true });
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(schedule) : null;
    observer?.observe(container);
    return () => {
      container.removeEventListener("scroll", schedule);
      observer?.disconnect();
      if (rafId !== null && typeof cancelAnimationFrame === "function") cancelAnimationFrame(rafId);
    };
  }, [scrollContainerRef, records]);

  return partition;
}
