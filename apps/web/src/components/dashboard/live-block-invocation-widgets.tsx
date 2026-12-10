"use client";

import { memo, useMemo, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import {
  collectLiveBlockInvocationSegments,
  type LiveBlockInvocationPortalTarget,
} from "./live-block-invocation-spans";
import {
  InteractionSegmentView,
  MentionReadMessageScopeProvider,
  useSummonStarting,
  type MentionReadMessageScope,
} from "./mention-read-chip";
import type { InteractionSegment } from "./mention-invocation-state";
import type { MentionReadTarget } from "./mention-read-state";

export interface LiveBlockPortalEntry<Target> {
  readonly key: string;
  readonly element: HTMLElement;
  readonly target: Target;
  readonly targetKey: string;
}

/**
 * Shared per-editor registry of ProseMirror DOM portal hosts (used by both
 * inline media NodeViews and landed `@` invocation widgets). Coalesces
 * mount/unmount notifications into one microtask so ProseMirror's synchronous
 * DOM updates never trigger nested React renders.
 */
export class LiveBlockPortalRegistry<Target> {
  private entries = new Map<HTMLElement, LiveBlockPortalEntry<Target>>();
  private listeners = new Set<() => void>();
  private current: LiveBlockPortalEntry<Target>[] = [];
  private nextKey = 0;
  private notifyScheduled = false;

  constructor(
    private readonly prefix: string,
    private readonly targetKeyOf: (target: Target) => string,
  ) {}

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  snapshot = () => this.current;

  mount(element: HTMLElement, target: Target): void {
    const nextTargetKey = this.targetKeyOf(target);
    const existing = this.entries.get(element);
    if (existing && existing.targetKey === nextTargetKey) return;
    const key = existing?.key ?? `${this.prefix}-${++this.nextKey}`;
    this.entries.set(element, { key, element, target, targetKey: nextTargetKey });
    this.changed();
  }

  unmount(element: HTMLElement): void {
    if (this.entries.delete(element)) this.changed();
  }

  private changed(): void {
    this.current = [...this.entries.values()];
    if (this.notifyScheduled) return;
    this.notifyScheduled = true;
    queueMicrotask(() => {
      this.notifyScheduled = false;
      for (const listener of this.listeners) listener();
    });
  }
}

export function createLiveBlockInvocationPortals(): LiveBlockPortalRegistry<string> & LiveBlockInvocationPortalTarget {
  return new LiveBlockPortalRegistry<string>("live-inv-portal", (spanKey) => spanKey);
}

/**
 * Portals Read mode's exact `InteractionSegmentView` into each landed `@`
 * invocation widget inside `LiveBlockEditor`, guaranteeing 100% shared status
 * vocabulary, step ladder, popover, and retry UX across manual Enter, edit,
 * and AI auto-summon paths.
 */
export const LiveBlockInvocationPortals = memo(function LiveBlockInvocationPortals({
  portals,
  text,
  scope,
}: {
  readonly portals: LiveBlockPortalRegistry<string>;
  readonly text: string;
  readonly scope: MentionReadMessageScope | null;
}) {
  const entries = useSyncExternalStore(portals.subscribe, portals.snapshot, portals.snapshot);
  const starting = useSummonStarting(
    entries.length > 0 && scope && !scope.launchStatusUnavailable
      ? (scope.summonSentAt ?? scope.sentAt)
      : undefined,
  );
  const segmentsByKey = useMemo(() => {
    const map = new Map<string, InteractionSegment<MentionReadTarget>>();
    if (entries.length === 0 || !scope) return map;
    for (const item of collectLiveBlockInvocationSegments(text, scope)) {
      map.set(item.key, item.segment);
    }
    return map;
  }, [entries.length, text, scope]);

  if (entries.length === 0 || !scope) return null;

  return (
    <MentionReadMessageScopeProvider scope={scope}>
      {entries.map((entry) => {
        const segment = segmentsByKey.get(entry.target);
        if (!segment) return null;
        return createPortal(
          <InteractionSegmentView segment={segment} scope={scope} starting={starting} />,
          entry.element,
          entry.key,
        );
      })}
    </MentionReadMessageScopeProvider>
  );
});
