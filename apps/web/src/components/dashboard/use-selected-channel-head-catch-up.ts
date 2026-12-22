"use client";

import { useEffect, useRef } from "react";

/** Lets a live push or the socket focus page land before reading over HTTP. */
export const HEAD_CATCH_UP_DELAY_MS = 300;
export const HEAD_CATCH_UP_MAX_RETRY_MS = 30_000;

type Input = {
  channelId: string | null;
  /** The catalog's newest sequence: what the channel list already previews. */
  knownHead: number | undefined;
  /** Newest sequence on screen for this channel; 0 while nothing is painted. */
  presentedHead: number;
  /** Authoritative catalog contentRevision (advances on edits/recalls/deletes even when head stays constant). */
  knownContentRevision?: number | undefined;
  /** Applied contentRevision on the currently painted HistoryBook window (undefined/null when uncertified). */
  presentedContentRevision?: number | null | undefined;
  /** Reads rows after `afterSequence` (or rebuilds on contentRevision drift) into the open timeline. */
  catchUp(
    channelId: string,
    afterSequence: number,
    options?: { readonly revisionDrift?: boolean },
  ): Promise<{ ok: boolean; found: number }>;
  /** Rows the socket should have pushed arrived over HTTP: check the socket now. */
  onSocketMissedRows(): void;
};

/**
 * The open conversation never lags the channel list. When the catalog head or
 * `contentRevision` is past the painted window on screen, the socket failed to
 * deliver an append, edit, recall, or deletion (an iOS WebView resumes with a
 * socket that is still OPEN but dead), so catch up over HTTP instead of waiting.
 */
export function useSelectedChannelHeadCatchUp(input: Input): void {
  const inputRef = useRef(input);
  inputRef.current = input;
  // Per channel, the (head, contentRevision, presentedHead, presentedContentRevision) tuple
  // a completed read already covered. If presentedHead or presentedContentRevision later drops
  // (e.g. after cache eviction, invalidation, or provisional reload), the tuple no longer matches
  // and catch-up re-runs cleanly.
  const coveredRef = useRef(
    new Map<string, { head: number; revision: number; presentedHead: number; presentedRevision: number }>(),
  );
  const { channelId, knownHead, presentedHead, knownContentRevision, presentedContentRevision } = input;

  useEffect(() => {
    if (!channelId || presentedHead <= 0) return;
    const targetHead = knownHead ?? 0;
    const headBehind = knownHead !== undefined && targetHead > presentedHead;
    const normalizedPresentedRev =
      typeof presentedContentRevision === "number" && Number.isSafeInteger(presentedContentRevision)
        ? presentedContentRevision
        : -1;
    const targetRev =
      typeof knownContentRevision === "number" && Number.isSafeInteger(knownContentRevision)
        ? knownContentRevision
        : -1;
    const revisionBehind = targetRev >= 0 && targetRev > normalizedPresentedRev;
    if (!headBehind && !revisionBehind) return;

    const prev = coveredRef.current.get(channelId);
    const samePresentedFloor =
      prev !== undefined
      && prev.presentedHead === presentedHead
      && prev.presentedRevision === normalizedPresentedRev;
    if (
      samePresentedFloor
      && (!headBehind || prev.head >= targetHead)
      && (!revisionBehind || prev.revision >= targetRev)
    ) {
      return;
    }

    let cancelled = false;
    let timer: number | undefined;
    let retryMs = 2_000;
    const run = async () => {
      if (cancelled) return;
      const result = await inputRef.current
        .catchUp(channelId, presentedHead, { revisionDrift: revisionBehind })
        .catch(() => ({ ok: false, found: 0 }));
      // Applying the fetched rows can synchronously commit the new presented
      // head and clean up this effect before catchUp returns. That successful
      // read still proves the socket missed rows in the same open Channel.
      if (cancelled && (!result.ok || inputRef.current.channelId !== channelId)) return;
      if (result.ok) {
        const cur = coveredRef.current.get(channelId);
        const keepCur = cur && cur.presentedHead === presentedHead && cur.presentedRevision === normalizedPresentedRev;
        coveredRef.current.set(channelId, {
          head: Math.max(targetHead, keepCur ? cur.head : 0),
          revision: Math.max(targetRev, keepCur ? cur.revision : -1),
          presentedHead,
          presentedRevision: normalizedPresentedRev,
        });
        if (result.found > 0 || revisionBehind) inputRef.current.onSocketMissedRows();
        return;
      }
      timer = window.setTimeout(() => void run(), retryMs);
      retryMs = Math.min(retryMs * 2, HEAD_CATCH_UP_MAX_RETRY_MS);
    };
    timer = window.setTimeout(() => void run(), HEAD_CATCH_UP_DELAY_MS);
    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [channelId, knownHead, presentedHead, knownContentRevision, presentedContentRevision]);
}
