"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { faceOfSender, type FaceOf } from "@xmatrix/protocol";
import { earliestPositionCursor, samePositionCursor, type HistoryPositionCursor } from "./channel-history";
import { fetchChannelHistory } from "./workspace-admin-views";
import type { TimelineItem } from "./workspace-shell-message-model";

/** Marks a timeline row with its row id, so what is on screen can be read back. */
export const TIMELINE_ROW_ID_ATTRIBUTE = "data-timeline-row-id";

export type SaidByHuman = {
  readonly messageId: string;
  readonly sequence?: number;
  readonly senderId?: string;
  readonly author: string;
  readonly face: FaceOf;
};

/** What the timeline shows decides the way back: a person's message in view
 * needs none, one loaded above it is the target, and with none loaded the Hub
 * is asked for the last one before what is loaded. */
type HumanAbove = { row: SaidByHuman } | { cursor: HistoryPositionCursor } | undefined;

function saidByHuman(row: TimelineItem | undefined): row is TimelineItem & { messageId: string } {
  return Boolean(row && !row.folded && !row.isEvent && row.senderKind === "user" && row.messageId);
}

function humanAboveView(scrollRoot: HTMLElement, rows: readonly TimelineItem[],
  byId: ReadonlyMap<string, number>): HumanAbove {
  const view = scrollRoot.getBoundingClientRect();
  let topmost: { index: number; top: number } | undefined;
  for (const element of scrollRoot.querySelectorAll<HTMLElement>(`[${TIMELINE_ROW_ID_ATTRIBUTE}]`)) {
    const rect = element.getBoundingClientRect();
    if (rect.height === 0 || rect.bottom <= view.top || rect.top >= view.bottom) continue;
    const index = byId.get(element.getAttribute(TIMELINE_ROW_ID_ATTRIBUTE) ?? "");
    if (index === undefined) continue;
    if (saidByHuman(rows[index])) return undefined;
    if (!topmost || rect.top < topmost.top) topmost = { index, top: rect.top };
  }
  if (!topmost) return undefined;
  for (let index = topmost.index - 1; index >= 0; index -= 1) {
    const row = rows[index];
    if (saidByHuman(row)) return { row };
  }
  const oldestCursor = earliestPositionCursor(
    rows
      .filter((row): row is TimelineItem & { messageId: string } => Boolean(row.messageId))
      .map((row) => ({ messageId: row.messageId, position: row.position, sequence: row.sequence })),
  );
  return oldestCursor ? { cursor: oldestCursor } : undefined;
}

function sameAbove(previous: HumanAbove, next: HumanAbove): boolean {
  if (!previous || !next) return previous === next;
  if ("row" in previous) return "row" in next && previous.row.messageId === next.row.messageId;
  return "cursor" in next && samePositionCursor(previous.cursor, next.cursor);
}

/**
 * Resolves the last Human message scrolled above the viewport so the timeline's
 * unified top solid-color cursor rail can surface it alongside off-viewport
 * Agent/Human cursors (zero separate beige floating pill).
 */
export function useHumanAboveViewTarget({ scrollRoot, rows, hidden, channelId, token, hasOlderMessages }: {
  scrollRoot: HTMLElement | null;
  rows: readonly TimelineItem[];
  hidden: boolean;
  channelId?: string;
  token: string | null;
  hasOlderMessages: boolean;
}): SaidByHuman | null {
  const [above, setAbove] = useState<HumanAbove>();
  const lastAboveRef = useRef<HumanAbove>(undefined);
  const byId = useMemo(() => new Map(rows.map((row, index) => [row.id, index])), [rows]);
  const mayHaveHumanAbove = useMemo(
    () => hasOlderMessages || rows.some((row) => saidByHuman(row)),
    [hasOlderMessages, rows],
  );
  useEffect(() => {
    if (!scrollRoot || hidden || !mayHaveHumanAbove) {
      if (lastAboveRef.current !== undefined) {
        lastAboveRef.current = undefined;
        setAbove(undefined);
      }
      return;
    }
    let frame = 0;
    let timer = 0;
    let lastRun = 0;
    const SCROLL_THROTTLE_MS = 120;
    const measure = () => {
      frame = 0;
      lastRun = performance.now();
      const next = humanAboveView(scrollRoot, rows, byId);
      if (!sameAbove(lastAboveRef.current, next)) {
        lastAboveRef.current = next;
        setAbove(next);
      }
    };
    const scheduleImmediate = () => {
      if (timer) {
        window.clearTimeout(timer);
        timer = 0;
      }
      if (!frame) frame = requestAnimationFrame(measure);
    };
    const scheduleScroll = () => {
      const elapsed = performance.now() - lastRun;
      if (elapsed >= SCROLL_THROTTLE_MS) {
        scheduleImmediate();
        return;
      }
      if (!timer) {
        timer = window.setTimeout(() => {
          timer = 0;
          scheduleImmediate();
        }, SCROLL_THROTTLE_MS - elapsed);
      }
    };
    scheduleImmediate();
    scrollRoot.addEventListener("scroll", scheduleScroll, { passive: true });
    const resize = new ResizeObserver(scheduleImmediate);
    resize.observe(scrollRoot);
    return () => {
      cancelAnimationFrame(frame);
      if (timer) window.clearTimeout(timer);
      scrollRoot.removeEventListener("scroll", scheduleScroll);
      resize.disconnect();
    };
  }, [scrollRoot, rows, byId, hidden, mayHaveHumanAbove]);
  const beforePosition = above && "cursor" in above && hasOlderMessages ? above.cursor.beforePosition : undefined;
  const beforeMessageId = above && "cursor" in above && hasOlderMessages ? above.cursor.beforeMessageId : undefined;
  const earlier = useQuery({
    queryKey: ["timeline-human-above", channelId, beforePosition, beforeMessageId ?? null],
    enabled: Boolean(token && channelId && beforePosition),
    staleTime: 60_000,
    queryFn: async ({ signal }): Promise<SaidByHuman | null> => {
      const page = await fetchChannelHistory(token!, channelId!, {
        limit: 1,
        beforePosition,
        ...(beforeMessageId ? { beforeMessageId } : {}),
        senderKind: "user",
        signal,
      });
      const message = page.messages.at(-1);
      return message ? {
        messageId: message.messageId,
        sequence: message.sequence,
        senderId: message.from.identityId || (message.from.userId ? `user:${message.from.userId}` : undefined),
        author: message.from.label,
        face: faceOfSender(message.from),
      } : null;
    },
  });
  const target = above && "row" in above ? above.row : beforePosition ? earlier.data : undefined;
  return target ?? null;
}
