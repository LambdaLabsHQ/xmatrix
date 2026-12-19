"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Layers, SquareTerminal, type LucideIcon } from "lucide-react";
import type { AgentRuntimeWaiting } from "@xmatrix/protocol";

import { useAnimationActivity } from "@/components/ui/decoration-animation";
import { NATIVE_RESUME_EVENT, NATIVE_SUSPEND_EVENT } from "@/lib/connectivity/connectivity";
import { resolveIosThermalPolicy } from "./mobile-dock-policy";
import type { AgentWorkItem } from "./workspace-shell-message-model";

/**
 * The Now line threshold (docs/design/conversation-activity.md §4.2):
 * when an Instance's intent has not changed for a while and it still reports
 * busy, the line turns to the attention colour.
 */
export const INTENT_STALE_MS = 5 * 60 * 1000;
const TICK_MS = 30_000;

/** When each Instance's current intent was first seen by this client. */
export function useIntentSince(items: readonly Pick<AgentWorkItem, "key" | "intent">[]): ReadonlyMap<string, number> {
  const seen = useRef(new Map<string, { intent: string; since: number }>());
  const [since, setSince] = useState<ReadonlyMap<string, number>>(() => new Map());
  useEffect(() => {
    const now = Date.now();
    const next = new Map<string, { intent: string; since: number }>();
    for (const item of items) {
      if (!item.intent) continue;
      const previous = seen.current.get(item.key);
      next.set(item.key, previous?.intent === item.intent ? previous : { intent: item.intent, since: now });
    }
    const changed = seen.current.size !== next.size ||
      [...next].some(([key, value]) => seen.current.get(key)?.since !== value.since);
    seen.current = next;
    // An external-store update can leave work on this fiber's alternate, so
    // even a setter returning the same state may schedule another commit.
    if (changed) setSince(new Map([...next].map(([key, value]) => [key, value.since])));
  }, [items]);
  return since;
}

interface SharedClockBucket {
  now: number;
  timer: number | null;
  listeners: Set<() => void>;
  /** Stops the interval while the page is hidden or the native shell suspended it; restarts it on return. */
  onLifecycle: (event: Event) => void;
}

const sharedClocksByWindow = new WeakMap<Window, Map<number, SharedClockBucket>>();
const noopClockUnsubscribe = () => {};

function clocksForWindow(win: Window): Map<number, SharedClockBucket> {
  let buckets = sharedClocksByWindow.get(win);
  if (!buckets) {
    buckets = new Map();
    sharedClocksByWindow.set(win, buckets);
  }
  return buckets;
}

function subscribeSharedClock(intervalMs: number, listener: () => void): () => void {
  if (typeof window === "undefined" || typeof document === "undefined") return noopClockUnsubscribe;
  const win = window;
  const buckets = clocksForWindow(win);
  const period = Math.max(100, Math.round(intervalMs));
  let bucket = buckets.get(period);
  if (!bucket) {
    const tick = () => {
      if (document.hidden) return;
      const current = buckets.get(period);
      if (!current) return;
      current.now = Date.now();
      for (const notify of current.listeners) notify();
    };
    const stop = () => {
      if (nextBucket.timer === null) return;
      win.clearInterval(nextBucket.timer);
      nextBucket.timer = null;
    };
    const start = () => {
      if (nextBucket.timer === null && !document.hidden) nextBucket.timer = win.setInterval(tick, period);
    };
    // A hidden page or suspended app needs no clock: a timer left running still
    // wakes the CPU every period just to find the page hidden.
    const nextBucket: SharedClockBucket = {
      now: Date.now(),
      timer: null,
      listeners: new Set(),
      onLifecycle: (event) => {
        if (event.type === NATIVE_SUSPEND_EVENT || document.hidden) {
          stop();
          return;
        }
        tick();
        start();
      },
    };
    start();
    document.addEventListener("visibilitychange", nextBucket.onLifecycle);
    win.addEventListener(NATIVE_SUSPEND_EVENT, nextBucket.onLifecycle);
    win.addEventListener(NATIVE_RESUME_EVENT, nextBucket.onLifecycle);
    buckets.set(period, nextBucket);
    bucket = nextBucket;
  }
  bucket.listeners.add(listener);
  return () => {
    const current = buckets.get(period);
    if (!current) return;
    current.listeners.delete(listener);
    if (current.listeners.size === 0) {
      if (current.timer !== null) win.clearInterval(current.timer);
      document.removeEventListener("visibilitychange", current.onLifecycle);
      win.removeEventListener(NATIVE_SUSPEND_EVENT, current.onLifecycle);
      win.removeEventListener(NATIVE_RESUME_EVENT, current.onLifecycle);
      buckets.delete(period);
    }
  };
}

function readSharedClock(intervalMs: number): number | undefined {
  if (typeof window === "undefined") return undefined;
  return sharedClocksByWindow.get(window)?.get(Math.max(100, Math.round(intervalMs)))?.now;
}

/**
 * Coalesced shared wall-clock hook: every active consumer using the same
 * `intervalMs` shares ONE `setInterval` and ONE `visibilitychange` listener,
 * cutting staggered mobile CPU wakeups and batching React commits.
 */
export function useNow(intervalMs = TICK_MS, active = true): number {
  const paneActive = useAnimationActivity();
  const effectiveMs = resolveIosThermalPolicy({
    wsPushLive: false,
    paneActive: active && paneActive,
    requestedClockMs: intervalMs,
  }).effectiveClockMs;
  const ticking = effectiveMs > 0;
  const heldRef = useRef<number>(0);
  if (heldRef.current === 0) heldRef.current = Date.now();
  const subscribe = useCallback(
    (notify: () => void) => (ticking ? subscribeSharedClock(effectiveMs, notify) : noopClockUnsubscribe),
    [effectiveMs, ticking],
  );
  const getSnapshot = useCallback(() => {
    if (!ticking) return heldRef.current;
    const shared = readSharedClock(effectiveMs);
    if (shared !== undefined) {
      heldRef.current = shared;
      return shared;
    }
    return heldRef.current;
  }, [effectiveMs, ticking]);
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/**
 * Waiting on CI or a build is normal, so a wait turns to the attention colour
 * only once it has gone on far longer than silence while working may
 * (docs/design/agent-status.md).
 */
export const WAITING_STALE_MS = 30 * 60 * 1000;

/** "waiting: cargo test · 4m": what a waiting Instance waits on, and for how long. */
export function agentWaitingPhrase(waiting: AgentRuntimeWaiting, now: number): string {
  return `waiting: ${agentWaitingSubject(waiting).word} · ${elapsedLabel(now - waiting.sinceMillis)}`;
}

/** What the plaque names after "Waiting": the runtime's label as it is, or its task count, with its kind's icon. */
export function agentWaitingSubject(waiting: AgentRuntimeWaiting): { word: string; icon: LucideIcon } {
  const background = waiting.kind === "background";
  const tasks = background && typeof waiting.count === "number"
    ? `${waiting.count} ${waiting.count === 1 ? "task" : "tasks"}` : undefined;
  return { word: tasks || waiting.label || (background ? "tasks" : "a tool call"), icon: background ? Layers : SquareTerminal };
}

export function elapsedLabel(ms: number): string {
  const minutes = Math.floor(Math.max(0, ms) / 60_000);
  if (minutes < 1) return "<1m";
  if (minutes < 60) return `${minutes}m`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

export function clockLabel(millis: number): string {
  return new Date(millis).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export const AGENT_WORK_ACTION_CLASS =
  "app-agent-work-action inline-flex h-8 items-center justify-center gap-[0.3125rem] px-[0.5625rem] border-0! rounded-lg bg-transparent! text-muted-foreground text-[0.6875rem] font-[750] leading-none outline-none [transition:background-color_120ms_ease,color_120ms_ease]! backdrop-filter-none! shadow-none! motion-reduce:transition-none! disabled:cursor-not-allowed disabled:opacity-[0.45] focus-visible:[box-shadow:inset_0_0_0_1px_currentColor]! data-[action=pause]:hover:bg-[color-mix(in_oklch,oklch(0.74_0.15_70)_14%,transparent)]! data-[action=pause]:hover:text-[oklch(0.68_0.15_65)] data-[action=pause]:focus-visible:bg-[color-mix(in_oklch,oklch(0.74_0.15_70)_14%,transparent)]! data-[action=pause]:focus-visible:text-[oklch(0.68_0.15_65)] data-[action=resume]:hover:bg-[color-mix(in_oklch,oklch(0.69_0.17_155)_14%,transparent)]! data-[action=resume]:hover:text-[oklch(0.63_0.16_155)] data-[action=resume]:focus-visible:bg-[color-mix(in_oklch,oklch(0.69_0.17_155)_14%,transparent)]! data-[action=resume]:focus-visible:text-[oklch(0.63_0.16_155)] data-[action=reborn]:hover:bg-[color-mix(in_oklch,oklch(0.68_0.14_240)_14%,transparent)]! data-[action=reborn]:hover:text-[oklch(0.58_0.15_245)] data-[action=reborn]:focus-visible:bg-[color-mix(in_oklch,oklch(0.68_0.14_240)_14%,transparent)]! data-[action=reborn]:focus-visible:text-[oklch(0.58_0.15_245)] [&:is([data-action=handoff],[data-action=handoff-successor],[data-action=back],[data-action=trace]):is(:hover,:focus-visible)]:bg-[color-mix(in_oklch,var(--foreground)_8%,transparent)]! [&:is([data-action=handoff],[data-action=handoff-successor],[data-action=back],[data-action=trace]):is(:hover,:focus-visible)]:text-foreground [&:is([data-action=stop]:is(:hover,:focus-visible),[data-armed])]:bg-[color-mix(in_oklch,var(--destructive)_12%,transparent)]! [&:is([data-action=stop]:is(:hover,:focus-visible),[data-armed])]:text-destructive";
