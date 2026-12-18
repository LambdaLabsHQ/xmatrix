"use client";

import { startTransition, useEffect, useState } from "react";
import { createPostPaintScheduler } from "./post-paint-scheduler";

/**
 * Defers enabling non-layout-blocking channel sidecar fetches until after the
 * new scope's first frame has painted (`rAF -> setTimeout(0)`). Any data
 * already hydrated in `QueryCache` (e.g. from `ChannelOpenBundle`) is still
 * returned synchronously on Frame 0 by TanStack Query even while `enabled` is
 * `false`.
 */
export function usePostPaintScopeReady(
  scopeKey: string | null | undefined,
  enabled = true,
): boolean {
  const [readyKey, setReadyKey] = useState<string | null>(null);
  const isReady = Boolean(enabled && scopeKey && readyKey === scopeKey);

  useEffect(() => {
    if (!enabled || !scopeKey || readyKey === scopeKey) return;
    const scheduler = createPostPaintScheduler(() => {
      startTransition(() => {
        setReadyKey(scopeKey);
      });
    });
    scheduler.enqueue();
    return () => {
      scheduler.cancel();
    };
  }, [enabled, readyKey, scopeKey]);

  return isReady;
}
