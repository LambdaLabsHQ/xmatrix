"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { WorkingPresenceInput, WorkingPresenceRecord } from "@xmatrix/protocol";
import type { ChannelLive } from "./channel-live";
import {
  AUTO_FOLLOW_WORKING_CURSOR,
  partitionWorkingCursorsByViewport,
  type BlockVerticalBounds,
  type WorkingCursorStore,
  type WorkingCursorViewportPartition,
} from "./working-cursor-state";

interface WorkingCursorContextValue {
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
  topClippedBlockIds: [],
};
const noopUnsubscribe = () => {};

function useWorkingCursorStoreValue<T>(read: (store: WorkingCursorStore) => T, fallback: T): T {
  const ctx = useContext(WorkingCursorContext);
  const subscribe = useCallback(
    (notify: () => void) => (ctx ? ctx.store.subscribe(notify) : noopUnsubscribe),
    [ctx],
  );
  const snapshot = useCallback(() => (ctx ? read(ctx.store) : fallback), [ctx, read, fallback]);
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

/** All active working-presence records for the focused Channel (from `working_presence` + `instance_live`). */
export function useWorkingCursors(): readonly WorkingPresenceRecord[] {
  return useWorkingCursorStoreValue(
    useCallback((store: WorkingCursorStore) => store.records(), []),
    NO_CURSORS,
  );
}

/** Active working-presence record for one Agent Instance in the focused Channel. */
export function useWorkingCursorForAgent(instanceId: string | undefined): WorkingPresenceRecord | undefined {
  return useWorkingCursorStoreValue(
    useCallback(
      (store: WorkingCursorStore) => (instanceId ? store.recordFor({ kind: "agent", id: instanceId }) : undefined),
      [instanceId],
    ),
    undefined,
  );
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
 * Measures where each active working cursor's target block sits relative to `scrollRoot`
 * (combining exact DOM bounds for mounted rows and timeline index order for Virtuoso-virtualized
 * off-screen rows) without ever auto-scrolling the viewport.
 */
export function useWorkingCursorViewportPartition(
  scrollRoot: HTMLElement | null,
  rows: readonly { id: string; messageId?: string }[],
  records: readonly WorkingPresenceRecord[],
): WorkingCursorViewportPartition {
  const [partition, setPartition] = useState<WorkingCursorViewportPartition>(NO_PARTITION);

  useEffect(() => {
    if (!scrollRoot || records.length === 0) {
      setPartition(NO_PARTITION);
      return;
    }

    const indexByBlockId = new Map<string, number>();
    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i]!;
      indexByBlockId.set(row.id, i);
      if (row.messageId) indexByBlockId.set(row.messageId, i);
    }

    let rafId: number | null = null;
    const measure = () => {
      rafId = null;
      const hostRect = scrollRoot.getBoundingClientRect();
      const bounds = new Map<string, BlockVerticalBounds>();
      const seen = new Set<string>();

      // Track mounted row index window for Virtuoso-virtualized blocks not currently in DOM.
      let minVisibleIdx = Number.POSITIVE_INFINITY;
      let maxVisibleIdx = -1;
      for (const node of scrollRoot.querySelectorAll<HTMLElement>("[data-timeline-row-id]")) {
        const rowId = node.getAttribute("data-timeline-row-id");
        if (!rowId) continue;
        const idx = indexByBlockId.get(rowId);
        if (idx === undefined) continue;
        const rect = node.getBoundingClientRect();
        if (rect.bottom >= hostRect.top && rect.top <= hostRect.bottom) {
          if (idx < minVisibleIdx) minVisibleIdx = idx;
          if (idx > maxVisibleIdx) maxVisibleIdx = idx;
        }
      }

      for (const record of records) {
        if (!record.blockId || seen.has(record.blockId)) continue;
        seen.add(record.blockId);
        const escaped = typeof CSS !== "undefined" && typeof CSS.escape === "function"
          ? CSS.escape(record.blockId)
          : record.blockId.replaceAll('"', '\\"');
        const el = document.getElementById(`message:${record.blockId}`)
          ?? scrollRoot.querySelector<HTMLElement>(`[data-timeline-row-id="${escaped}"]`);
        if (el && scrollRoot.contains(el)) {
          const rect = el.getBoundingClientRect();
          bounds.set(record.blockId, {
            top: rect.top - hostRect.top,
            bottom: rect.bottom - hostRect.top,
          });
          continue;
        }
        const idx = indexByBlockId.get(record.blockId);
        if (idx !== undefined && maxVisibleIdx >= 0) {
          if (idx < minVisibleIdx) {
            bounds.set(record.blockId, { top: -100, bottom: -50 });
          } else if (idx > maxVisibleIdx) {
            bounds.set(record.blockId, { top: hostRect.height + 50, bottom: hostRect.height + 100 });
          }
        }
      }

      const next = partitionWorkingCursorsByViewport(records, bounds, 0, hostRect.height);
      if (AUTO_FOLLOW_WORKING_CURSOR) {
        const firstOffscreen = next.aboveBlockIds[0] ?? next.belowBlockIds[0];
        if (firstOffscreen) {
          document.getElementById(`message:${firstOffscreen}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      }
      setPartition((prev) => (
        prev.aboveBlockIds.join("\n") === next.aboveBlockIds.join("\n")
        && prev.belowBlockIds.join("\n") === next.belowBlockIds.join("\n")
        && prev.topClippedBlockIds.join("\n") === next.topClippedBlockIds.join("\n")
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
    scrollRoot.addEventListener("scroll", schedule, { passive: true });
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(schedule) : null;
    observer?.observe(scrollRoot);
    return () => {
      scrollRoot.removeEventListener("scroll", schedule);
      observer?.disconnect();
      if (rafId !== null && typeof cancelAnimationFrame === "function") cancelAnimationFrame(rafId);
    };
  }, [scrollRoot, rows, records]);

  return partition;
}
