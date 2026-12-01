"use client";

import { useEffect, useRef, useState } from "react";
import { Layers, SquareTerminal, type LucideIcon } from "lucide-react";
import type { AgentRuntimeWaiting } from "@xmatrix/protocol";

import { useAnimationActivity, useDecorationAnimationGroup } from "@/components/ui/decoration-animation";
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

export function useNow(intervalMs = TICK_MS, active = true): number {
  const paneActive = useAnimationActivity();
  const ticking = active && paneActive;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!ticking) return;
    const sync = () => {
      if (!document.hidden) setNow(Date.now());
    };
    const timer = window.setInterval(sync, intervalMs);
    document.addEventListener("visibilitychange", sync);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [intervalMs, ticking]);
  return now;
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

/** The ink stays in place while a feathered window carries the highlight.
 * Its duplicate is a hidden paint layer, never a second accessible label. */
function createIntentInkEffects(element: HTMLElement): readonly KeyframeEffect[] {
  const window = element.querySelector<HTMLElement>(".app-agent-work-intent-ink-window");
  const shine = element.querySelector<HTMLElement>(".app-agent-work-intent-ink-shine");
  if (!window || !shine) return [];
  const timing: KeyframeEffectOptions = { duration: 2200, iterations: Infinity, easing: "linear" };
  return [
    new KeyframeEffect(window, [{ transform: "translateX(0)" }, { transform: "translateX(333.333333%)" }], timing),
    new KeyframeEffect(shine, [{ transform: "translateX(80%)" }, { transform: "translateX(-120%)" }], timing),
  ];
}

function intentInkVisibility(element: HTMLElement) {
  return {
    element,
    root: element.closest<HTMLElement>(".app-material-scroll-viewport"),
  };
}

export function IntentInk({ text, animated }: { text: string | undefined; animated: boolean }) {
  const animationRef = useDecorationAnimationGroup(createIntentInkEffects, animated, intentInkVisibility);
  return <span ref={animationRef} className="app-agent-work-intent-ink truncate">
    <span className="app-agent-work-intent-ink-base">{text}</span>
    <span className="app-agent-work-intent-ink-window" aria-hidden="true">
      <span className="app-agent-work-intent-ink-shine" data-ink={text} />
    </span>
  </span>;
}
