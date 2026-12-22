"use client";

import { useEffect, useRef } from "react";
import type { ChannelMessage } from "@xmatrix/protocol";
import { isAutoMergeableFlowFailure, rebaseFlowBody, type LocalFlowChange } from "./flow-edit-memory";

const AUTO_SYNC_BACKOFF_MS = [1500, 3000, 6000, 12000, 20000, 30000] as const;

export function nextAutoSyncDelayMs(attempt: number): number {
  const index = Math.max(0, Math.min(Math.trunc(attempt), AUTO_SYNC_BACKOFF_MS.length - 1));
  return AUTO_SYNC_BACKOFF_MS[index]!;
}

export type FlowAutoSyncStep =
  | { readonly action: "acknowledge"; readonly change: LocalFlowChange }
  | { readonly action: "sync"; readonly change: LocalFlowChange; readonly mergedBody: string; readonly baseBody: string };

/**
 * Computes deterministic background CRDT/3-way merge actions for buffered local Flow edits
 * that experienced slow-network or concurrent-edit failures. Never triggers on terminal
 * errors (`denied`, `invalid`, `files`) or recalled deletions.
 */
export function planFlowAutoSyncBatch(
  changes: readonly LocalFlowChange[],
  messagesForChannel: (channelId: string) => readonly ChannelMessage[],
  inFlightKeys: ReadonlySet<string>,
): readonly FlowAutoSyncStep[] {
  const steps: FlowAutoSyncStep[] = [];
  for (const change of changes) {
    if (change.status !== "failed" || change.recalledAt) continue;
    if (!isAutoMergeableFlowFailure(change.failure)) continue;
    const key = `${change.channelId}\u0000${change.messageId}`;
    if (inFlightKeys.has(key)) continue;
    const remote = messagesForChannel(change.channelId).find((row) => row.messageId === change.messageId);
    if (!remote || remote.recalledAt || remote.deletedAt) {
      if (remote?.recalledAt || remote?.deletedAt) steps.push({ action: "acknowledge", change });
      continue;
    }
    const merged = rebaseFlowBody(change, remote.body);
    if (merged.body === remote.body) {
      steps.push({ action: "acknowledge", change });
      continue;
    }
    steps.push({ action: "sync", change, mergedBody: merged.body, baseBody: remote.body });
  }
  return steps;
}

/**
 * Unidirectional background auto-merge & sync loop for buffered Flow edits.
 * Local edits stay buffered in `HistoryBook` (`flowEditMemory`) and converge
 * silently via `rebaseFlowBody` (`mergePageConverging`) + server-side converging
 * merge whenever network connectivity or fresh revisions arrive, eliminating
 * manual "Retry / Save my version / Compare" prompts on slow networks.
 */
export function useFlowAutoSync(input: {
  readonly historyCacheRevision: number;
  readonly token: string | null;
  readonly selectedChannelId: string | null;
  readonly getPendingChanges: (channelId: string) => readonly LocalFlowChange[];
  readonly getMessages: (channelId: string) => readonly ChannelMessage[];
  readonly getLocalChange: (channelId: string, messageId: string) => LocalFlowChange | undefined;
  readonly acknowledgeConverged: (change: LocalFlowChange) => void;
  readonly syncEdit: (change: LocalFlowChange, mergedBody: string, baseBody: string) => Promise<void>;
}): void {
  const {
    historyCacheRevision,
    token,
    selectedChannelId,
    getPendingChanges,
    getMessages,
    getLocalChange,
    acknowledgeConverged,
    syncEdit,
  } = input;
  const latestRef = useRef({
    token,
    selectedChannelId,
    getPendingChanges,
    getMessages,
    getLocalChange,
    acknowledgeConverged,
    syncEdit,
  });
  latestRef.current = {
    token,
    selectedChannelId,
    getPendingChanges,
    getMessages,
    getLocalChange,
    acknowledgeConverged,
    syncEdit,
  };
  const inFlightRef = useRef<Set<string>>(new Set());
  const attemptsRef = useRef<Map<string, number>>(new Map());
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const clearTimer = () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };

    const schedule = (delayMs: number) => {
      clearTimer();
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        runPass();
      }, delayMs);
    };

    const runPass = () => {
      const {
        token: activeToken,
        selectedChannelId: activeChannelId,
        getPendingChanges: readPending,
        getMessages: readMessages,
        acknowledgeConverged: acknowledge,
        syncEdit: commit,
      } = latestRef.current;
      if (!activeToken || !activeChannelId) return;
      if (typeof navigator !== "undefined" && navigator.onLine === false) return;
      const pending = readPending(activeChannelId);
      const activeKeys = new Set(pending.map((c) => `${c.channelId}\u0000${c.messageId}`));
      for (const key of attemptsRef.current.keys()) {
        if (!activeKeys.has(key)) attemptsRef.current.delete(key);
      }
      const steps = planFlowAutoSyncBatch(pending, readMessages, inFlightRef.current);
      if (steps.length === 0) return;

      for (const step of steps) {
        if (step.action === "acknowledge") {
          acknowledge(step.change);
          continue;
        }
        const key = `${step.change.channelId}\u0000${step.change.messageId}`;
        inFlightRef.current.add(key);
        const attempt = attemptsRef.current.get(key) ?? 0;
        attemptsRef.current.set(key, attempt + 1);
        void commit(step.change, step.mergedBody, step.baseBody)
          .catch(() => undefined)
          .finally(() => {
            inFlightRef.current.delete(key);
            const current = latestRef.current.getLocalChange(step.change.channelId, step.change.messageId);
            if (!current) {
              attemptsRef.current.delete(key);
              return;
            }
            if (current.status === "failed" && isAutoMergeableFlowFailure(current.failure) && !current.recalledAt) {
              schedule(nextAutoSyncDelayMs(attemptsRef.current.get(key) ?? 0));
            } else {
              attemptsRef.current.delete(key);
            }
          });
      }
    };

    const recoverable = selectedChannelId
      ? latestRef.current
          .getPendingChanges(selectedChannelId)
          .filter((change) => change.status === "failed" && !change.recalledAt && isAutoMergeableFlowFailure(change.failure))
      : [];
    if (recoverable.length > 0 && token && selectedChannelId) {
      const minAttempt = recoverable.reduce((min, change) => {
        const key = `${change.channelId}\u0000${change.messageId}`;
        return Math.min(min, attemptsRef.current.get(key) ?? 0);
      }, Number.POSITIVE_INFINITY);
      schedule(minAttempt === 0 ? 800 : nextAutoSyncDelayMs(minAttempt));
    }

    const onReconnectSignal = () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      for (const key of attemptsRef.current.keys()) attemptsRef.current.set(key, 0);
      runPass();
    };
    if (typeof window !== "undefined") {
      window.addEventListener("online", onReconnectSignal);
      window.addEventListener("focus", onReconnectSignal);
    }
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", onReconnectSignal);
    }
    return () => {
      clearTimer();
      if (typeof window !== "undefined") {
        window.removeEventListener("online", onReconnectSignal);
        window.removeEventListener("focus", onReconnectSignal);
      }
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onReconnectSignal);
      }
    };
  }, [historyCacheRevision, selectedChannelId, token]);
}
