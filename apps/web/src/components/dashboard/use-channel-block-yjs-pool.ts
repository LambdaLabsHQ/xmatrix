import type React from "react";
import { useCallback, useContext, useEffect, useMemo, useRef } from "react";
import { warmSessionPoolBudget } from "@/lib/document/warm-session-lru-pool";
import { ChannelBlockYjsPool, type ChannelBlockYjsPoolRejectedEvent } from "./channel-block-yjs-pool";
import { flowFailure } from "./flow-edit-memory";
import { isInlineEditBypassTarget } from "./live-block-dom-helpers";
import { preloadLiveBlockEditor } from "./lazy-live-block-editor";
import { ChannelBlockStreamContext, FlowSyncContext } from "./use-channel-live";

const HOVER_PREWARM_DEBOUNCE_MS = 120;

export interface UseChannelBlockYjsPoolInput {
  readonly spaceId?: string | null;
  readonly channelId: string | null | undefined;
  readonly token: string | null | undefined;
  readonly viewerUserId: string | null | undefined;
  readonly viewerDisplayName: string;
  readonly localCrdtUserColor: string;
  readonly onSessionRejected?: (event: ChannelBlockYjsPoolRejectedEvent) => void;
}

/**
 * Owns a per-timeline `ChannelBlockYjsPool` with zero module-level state:
 * syncs its `(channelId, token)` scope, drains parked sessions on unmount,
 * and exposes a `prewarmBlock` callback that preloads the editor bundle and
 * silently warms the target block's hibernatable CRDT WebSocket.
 */
export function useChannelBlockYjsPool(input: UseChannelBlockYjsPoolInput): {
  readonly pool: ChannelBlockYjsPool;
  readonly prewarmBlock: (blockId: string) => void;
} {
  const blockStreamStore = useContext(ChannelBlockStreamContext);
  const flowSync = useContext(FlowSyncContext);
  const blockStreamStoreRef = useRef(blockStreamStore);
  blockStreamStoreRef.current = blockStreamStore;
  const latestRef = useRef(input);
  latestRef.current = input;
  const pool = useMemo(
    () =>
      new ChannelBlockYjsPool({
        ...warmSessionPoolBudget(),
        onSessionCommitted: ({ channelId, blockId, body, entityVersion }) => {
          flowSync?.projectFlush(channelId, blockId, body, entityVersion);
        },
        onFlushConfirmed: (channelId, blockId, opId) => flowSync?.settleFlush(channelId, blockId, opId),
        onSessionRejected: (event) => {
          const failure = flowFailure(undefined, event.code);
          const opIds = new Set<string>();
          if (event.opId) opIds.add(event.opId);
          for (const recId of event.settledRecoveryOpIds ?? []) {
            if (recId) opIds.add(recId);
          }
          if (opIds.size > 0) {
            for (const id of opIds) flowSync?.settleFlush(event.channelId, event.blockId, id, failure);
          } else {
            flowSync?.settleFlush(event.channelId, event.blockId, null, failure);
          }
          latestRef.current.onSessionRejected?.(event);
        },
      }),
    [flowSync],
  );

  useEffect(() => {
    pool.setScope(input.channelId ?? null, input.token ?? null);
  }, [input.channelId, input.token, pool]);

  useEffect(() => () => {
    pool.destroyAll({ drainFlush: true });
  }, [pool]);

  const prewarmBlock = useCallback((blockId: string) => {
    const cur = latestRef.current;
    if (!cur.channelId || !cur.token || !blockId) return;
    if (blockStreamStoreRef.current?.isStreaming(blockId)) return;
    void preloadLiveBlockEditor();
    pool.prewarm({
      channelId: cur.channelId,
      blockId,
      token: cur.token,
      user: {
        ...(cur.viewerUserId ? { id: cur.viewerUserId } : {}),
        name: cur.viewerDisplayName,
        color: cur.localCrdtUserColor,
      },
    });
  }, [pool]);

  return { pool, prewarmBlock };
}

/**
 * Returns `pointerdown` (immediate) and debounced `mouseenter`/`mouseleave`
 * handlers for a read-mode block so the CRDT ticket + WebSocket handshake
 * overlaps human click/hover latency (~80–250ms) and mounts on Frame 0.
 */
export function useBlockEditPrewarmHandlers(
  enabled: boolean,
  blockId: string | undefined,
  onPrewarm: ((blockId: string) => void) | undefined,
): {
  readonly onPointerDown: (event: React.PointerEvent<HTMLDivElement>) => void;
  readonly onMouseEnter: () => void;
  readonly onMouseLeave: () => void;
} {
  const timerRef = useRef<number | null>(null);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => clearTimer, []);

  return {
    onPointerDown: (event) => {
      if (
        !enabled
        || !blockId
        || event.pointerType === "touch"
        || event.button !== 0
        || isInlineEditBypassTarget(event.target)
      ) {
        return;
      }
      clearTimer();
      onPrewarm?.(blockId);
    },
    onMouseEnter: () => {
      if (!enabled || !blockId || !onPrewarm || timerRef.current !== null) return;
      const targetId = blockId;
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        onPrewarm(targetId);
      }, HOVER_PREWARM_DEBOUNCE_MS);
    },
    onMouseLeave: clearTimer,
  };
}
