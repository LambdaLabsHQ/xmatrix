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

export const AGENT_WORK_ACTION_CLASS =
  "app-agent-work-action inline-flex h-8 items-center justify-center gap-[0.3125rem] px-[0.5625rem] border-0! rounded-lg bg-transparent! text-muted-foreground text-[0.6875rem] font-[750] leading-none outline-none [transition:background-color_120ms_ease,color_120ms_ease]! backdrop-filter-none! shadow-none! motion-reduce:transition-none! disabled:cursor-not-allowed disabled:opacity-[0.45] focus-visible:[box-shadow:inset_0_0_0_1px_currentColor]! data-[action=pause]:hover:bg-[color-mix(in_oklch,oklch(0.74_0.15_70)_14%,transparent)]! data-[action=pause]:hover:text-[oklch(0.68_0.15_65)] data-[action=pause]:focus-visible:bg-[color-mix(in_oklch,oklch(0.74_0.15_70)_14%,transparent)]! data-[action=pause]:focus-visible:text-[oklch(0.68_0.15_65)] data-[action=resume]:hover:bg-[color-mix(in_oklch,oklch(0.69_0.17_155)_14%,transparent)]! data-[action=resume]:hover:text-[oklch(0.63_0.16_155)] data-[action=resume]:focus-visible:bg-[color-mix(in_oklch,oklch(0.69_0.17_155)_14%,transparent)]! data-[action=resume]:focus-visible:text-[oklch(0.63_0.16_155)] data-[action=reborn]:hover:bg-[color-mix(in_oklch,oklch(0.68_0.14_240)_14%,transparent)]! data-[action=reborn]:hover:text-[oklch(0.58_0.15_245)] data-[action=reborn]:focus-visible:bg-[color-mix(in_oklch,oklch(0.68_0.14_240)_14%,transparent)]! data-[action=reborn]:focus-visible:text-[oklch(0.58_0.15_245)] [&:is([data-action=handoff],[data-action=handoff-successor],[data-action=back],[data-action=trace]):is(:hover,:focus-visible)]:bg-[color-mix(in_oklch,var(--foreground)_8%,transparent)]! [&:is([data-action=handoff],[data-action=handoff-successor],[data-action=back],[data-action=trace]):is(:hover,:focus-visible)]:text-foreground [&:is([data-action=stop]:is(:hover,:focus-visible),[data-armed])]:bg-[color-mix(in_oklch,var(--destructive)_12%,transparent)]! [&:is([data-action=stop]:is(:hover,:focus-visible),[data-armed])]:text-destructive";

export function IntentInk({ text, animated }: { text: string | undefined; animated: boolean }) {
  const animationRef = useDecorationAnimationGroup(createIntentInkEffects, animated, intentInkVisibility);
  return <span ref={animationRef} className="app-agent-work-intent-ink relative truncate">
    <span className="app-agent-work-intent-ink-base block truncate opacity-[0.52] motion-reduce:opacity-100">{text}</span>
    <span className="app-agent-work-intent-ink-window absolute inset-y-0 -left-[80%] block w-[60%] translate-x-0 overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_50%,transparent)] [-webkit-mask-image:linear-gradient(to_right,transparent,black_50%,transparent)] motion-reduce:hidden" aria-hidden="true">
      <span className="app-agent-work-intent-ink-shine block w-[166.666667%] translate-x-[80%] truncate before:content-[attr(data-ink)]" data-ink={text} />
    </span>
  </span>;
}
