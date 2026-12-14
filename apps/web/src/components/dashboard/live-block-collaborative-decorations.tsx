"use client";

import { useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { sameValue } from "@xmatrix/protocol";
import type { Node as DocNode } from "prosemirror-model";
import { Plugin, PluginKey, Selection } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import type { Awareness } from "y-protocols/awareness";
import { EMPTY_TASK_PLAN_LIVE_STATE, type TaskPlanLiveState } from "@/components/document/document-editor-plugins";
import { resolveLiveTaskCursorSignal, type LiveTaskCursorEntry } from "@/components/document/task-list-model";
import { PageCollaborativeCursor, type CollaborativeCursorNodeOptions } from "@/components/pages/collaborative-cursor";
import {
  COEDIT_TRACE_ALPHA,
  COEDIT_TRACE_UNDERLINE_ALPHA,
  COLLABORATIVE_SELECTION_ALPHA,
  READING_SELECTION_ALPHA,
  collaborativeSelectionBackground,
  normalizeSelectionRange,
  type CollaborativeSelectionRange,
} from "./collaborative-selection";
import { editableMarkdownOf, proseMirrorPosOfMarkdownOffset } from "./live-block-editor-helpers";
import type { RichMessageCollaborativeCursor } from "./workspace-shell-rich-message";

export interface LiveBlockCollaborativeOverlayConfig {
  readonly cursor?: RichMessageCollaborativeCursor;
  readonly selections?: readonly CollaborativeSelectionRange[];
}

export const liveBlockCollaborativeOverlayKey = new PluginKey<LiveBlockCollaborativeOverlayConfig>(
  "live-block-collaborative-overlay",
);

export interface CollaborativeCursorPortalSlot {
  readonly key: string;
  readonly host: HTMLSpanElement;
  readonly options: CollaborativeCursorNodeOptions;
}

function sameCursorNodeOptions(
  a: CollaborativeCursorNodeOptions,
  b: CollaborativeCursorNodeOptions,
): boolean {
  return (
    a === b || (
      a.actorKey === b.actorKey
      && a.blockId === b.blockId
      && a.textOffset === b.textOffset
      && a.streaming === b.streaming
      && a.color === b.color
      && a.actorKind === b.actorKind
      && a.label === b.label
      && a.statusText === b.statusText
      && a.liveInstanceId === b.liveInstanceId
      && a.live === b.live
      && a.parked === b.parked
      && a.typing === b.typing
      && a.statusAriaLabel === b.statusAriaLabel
      && a.onFlagClick === b.onFlagClick
      && sameValue(a.face, b.face)
    )
  );
}

export class LiveBlockCollaborativeCursorRegistry {
  private readonly hosts = new Map<string, HTMLSpanElement>();
  private readonly slots = new Map<string, CollaborativeCursorPortalSlot>();
  private readonly listeners = new Set<() => void>();
  private cachedSnapshot: readonly CollaborativeCursorPortalSlot[] = [];

  ensureHost(key: string, options: CollaborativeCursorNodeOptions): HTMLSpanElement {
    let host = this.hosts.get(key);
    if (!host) {
      host = document.createElement("span");
      host.setAttribute("contenteditable", "false");
      host.dataset.workingCursorCaret = "true";
      host.dataset.inlineCaretFlag = "true";
      if (options.actorKey) host.dataset.cursorActorKey = options.actorKey;
      this.hosts.set(key, host);
    }
    const existing = this.slots.get(key);
    if (!existing || existing.host !== host || !sameCursorNodeOptions(existing.options, options)) {
      this.slots.set(key, { key, host, options });
    }
    return host;
  }

  commit(activeKeys: ReadonlySet<string>): void {
    for (const key of Array.from(this.slots.keys())) {
      if (!activeKeys.has(key)) this.slots.delete(key);
    }
    for (const key of Array.from(this.hosts.keys())) {
      if (!activeKeys.has(key)) this.hosts.delete(key);
    }
    const next = Array.from(this.slots.values());
    const prev = this.cachedSnapshot;
    if (
      next.length === prev.length
      && next.every((slot, index) => slot === prev[index])
    ) {
      return;
    }
    this.cachedSnapshot = next;
    for (const listener of this.listeners) listener();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  snapshot = (): readonly CollaborativeCursorPortalSlot[] => this.cachedSnapshot;
}

export function LiveBlockCollaborativeCursorPortals({
  registry,
}: {
  readonly registry: LiveBlockCollaborativeCursorRegistry;
}) {
  const slots = useSyncExternalStore(registry.subscribe, registry.snapshot, registry.snapshot);
  if (slots.length === 0) return null;
  return (
    <>
      {slots.map((slot) =>
        createPortal(<PageCollaborativeCursor {...slot.options} portalHost={slot.host} />, slot.host, slot.key),
      )}
    </>
  );
}

function activeYjsOverlayActorKeys(awareness: Awareness | null | undefined): Set<string> {
  const keys = new Set<string>();
  if (!awareness) return keys;
  for (const [clientId, state] of awareness.getStates()) {
    if (clientId === awareness.clientID) continue;
    const user = (state as { user?: { kind?: string; id?: string } } | undefined)?.user;
    if (!user?.id) continue;
    const kind = user.kind === "agent" ? "agent" : "user";
    keys.add(`${kind}:${user.id}`);
  }
  return keys;
}

export function toPrimaryCollaborativeCursorOptions(
  cursor: RichMessageCollaborativeCursor,
  textOffset: number,
  fallbackBlockId?: string,
): CollaborativeCursorNodeOptions {
  return {
    actorKey: cursor.actorKey,
    blockId: cursor.blockId ?? fallbackBlockId,
    textOffset,
    streaming: cursor.streaming,
    color: cursor.color,
    actorKind: cursor.actorKind,
    label: cursor.label,
    statusText: cursor.statusText,
    face: cursor.face,
    liveInstanceId: cursor.liveInstanceId,
    live: cursor.live,
    parked: cursor.parked,
    typing: cursor.typing,
    statusAriaLabel: cursor.statusAriaLabel,
    onFlagClick: cursor.onFlagClick,
  };
}

function buildOverlayDecorations(
  state: import("prosemirror-state").EditorState,
  config: LiveBlockCollaborativeOverlayConfig | undefined,
  registry: LiveBlockCollaborativeCursorRegistry,
  awareness?: Awareness | null,
): DecorationSet {
  const activeKeys = new Set<string>();
  const hasCursor = Boolean(config?.cursor);
  const nonAnchorSelections: CollaborativeSelectionRange[] = [
    ...(config?.selections?.filter((sel) => sel.kind !== "anchor") ?? []),
    ...(config?.cursor?.extraSelections?.filter((sel) => sel.kind !== "anchor") ?? []),
  ];
  if (
    config?.cursor
    && typeof config.cursor.selectionStart === "number"
    && typeof config.cursor.selectionEnd === "number"
    && config.cursor.selectionStart < config.cursor.selectionEnd
  ) {
    nonAnchorSelections.push({
      start: config.cursor.selectionStart,
      end: config.cursor.selectionEnd,
      color: config.cursor.color,
      ...(config.cursor.label ? { label: config.cursor.label } : {}),
      kind: "selection",
    });
  }
  if (!hasCursor && nonAnchorSelections.length === 0) {
    registry.commit(activeKeys);
    return DecorationSet.empty;
  }

  const markdown = editableMarkdownOf(state.doc);
  const decos: Decoration[] = [];

  for (const sel of nonAnchorSelections) {
    const normalized = normalizeSelectionRange(sel.start, sel.end, markdown.length);
    if (!normalized) continue;
    const pmFrom = proseMirrorPosOfMarkdownOffset(state.doc, normalized.start, markdown);
    const pmTo = proseMirrorPosOfMarkdownOffset(state.doc, normalized.end, markdown);
    if (pmTo <= pmFrom) continue;
    const alpha = sel.kind === "reading"
      ? READING_SELECTION_ALPHA
      : sel.kind === "coedit"
        ? COEDIT_TRACE_ALPHA
        : COLLABORATIVE_SELECTION_ALPHA;
    const bg = collaborativeSelectionBackground(sel.color, alpha);
    const style = sel.kind === "coedit"
      ? `background-color: ${bg}; border-bottom: 1.5px solid ${collaborativeSelectionBackground(sel.color, COEDIT_TRACE_UNDERLINE_ALPHA)}; border-radius: 2px;`
      : `background-color: ${bg}; border-radius: 2px;${sel.fading ? " opacity: 0.35; transition: opacity 650ms ease-out;" : ""}`;
    const attrs: Record<string, string> = { style, "data-collaborative-selection": "true" };
    if (sel.kind === "reading") attrs["data-reading-selection"] = "true";
    if (sel.kind === "coedit") attrs["data-coedit-selection"] = "true";
    decos.push(Decoration.inline(pmFrom, pmTo, attrs));
  }

  if (config?.cursor) {
    const cursor = config.cursor;
    const yjsActorKeys = activeYjsOverlayActorKeys(awareness);
    const endPos = Selection.atEnd(state.doc).to;
    const resolveOffset = (entry: {
      readonly editEndOffset?: number;
      readonly selectionStart?: number;
      readonly selectionEnd?: number;
    }): number => {
      if (typeof entry.editEndOffset === "number") {
        return Math.max(0, Math.min(entry.editEndOffset, markdown.length));
      }
      if (typeof entry.selectionEnd === "number") {
        return Math.max(0, Math.min(entry.selectionEnd, markdown.length));
      }
      if (typeof entry.selectionStart === "number") {
        return Math.max(0, Math.min(entry.selectionStart, markdown.length));
      }
      return markdown.length;
    };
    const resolvePmPos = (offset: number): number =>
      offset >= markdown.length ? endPos : proseMirrorPosOfMarkdownOffset(state.doc, offset, markdown);

    const primaryKey = cursor.actorKey ?? `${cursor.actorKind}:${cursor.label ?? "primary"}`;
    if (!yjsActorKeys.has(primaryKey)) {
      const cursorOffset = resolveOffset(cursor);
      const pmPos = resolvePmPos(cursorOffset);
      activeKeys.add(primaryKey);
      const primaryOptions = toPrimaryCollaborativeCursorOptions(cursor, cursorOffset);
      const primaryHost = registry.ensureHost(primaryKey, primaryOptions);
      decos.push(
        Decoration.widget(pmPos, () => primaryHost, {
          key: `collab-cursor:${primaryKey}`,
          side: 1,
          ignoreSelection: true,
          stopEvent: () => true,
        }),
      );
    }

    for (let i = 0; i < (cursor.extraCursors?.length ?? 0); i += 1) {
      const extra = cursor.extraCursors![i]!;
      const extraKey = extra.actorKey ?? `extra:${i}:${extra.label ?? ""}`;
      if (yjsActorKeys.has(extraKey)) continue;
      const extraOffset = resolveOffset(extra);
      const extraPos = resolvePmPos(extraOffset);
      activeKeys.add(extraKey);
      const extraHost = registry.ensureHost(extraKey, {
        ...extra,
        blockId: extra.blockId ?? cursor.blockId,
        textOffset: extraOffset,
      });
      decos.push(
        Decoration.widget(extraPos, () => extraHost, {
          key: `collab-cursor:${extraKey}`,
          side: 1,
          ignoreSelection: true,
          stopEvent: () => true,
        }),
      );
    }
  }

  registry.commit(activeKeys);
  return decos.length > 0 ? DecorationSet.create(state.doc, decos) : DecorationSet.empty;
}

export interface LiveBlockExternalTaskCursor {
  readonly actorKind: "agent" | "user";
  readonly showCaret?: boolean;
  readonly charOffset?: number;
  readonly charEnd?: number;
}

/**
 * Derives `TaskPlanLiveState` for `LiveBlockEditor` from the same live cursor
 * inputs used by the collaborative overlay and external cursor plugins.
 */
export function resolveLiveBlockTaskPlanState(
  doc: DocNode,
  cursor?: RichMessageCollaborativeCursor,
  externalCursors?: readonly LiveBlockExternalTaskCursor[],
): TaskPlanLiveState {
  const entries: LiveTaskCursorEntry[] = [];
  if (cursor) {
    entries.push(cursor);
    if (cursor.extraCursors) {
      for (const extra of cursor.extraCursors) entries.push(extra);
    }
  }
  if (externalCursors) {
    for (const ext of externalCursors) {
      entries.push({
        live: ext.showCaret,
        actorKind: ext.actorKind,
        editEndOffset: ext.charEnd ?? ext.charOffset,
      });
    }
  }
  const hasExplicitAgentOffset = entries.some(
    (entry) =>
      entry.live === true
      && entry.actorKind === "agent"
      && (typeof entry.editEndOffset === "number"
        || typeof entry.selectionEnd === "number"
        || typeof entry.selectionStart === "number"),
  );
  if (!hasExplicitAgentOffset) {
    const signal = resolveLiveTaskCursorSignal(entries, 0);
    return signal.liveWorking ? { liveWorking: true, focusedAgentPmPos: null } : EMPTY_TASK_PLAN_LIVE_STATE;
  }
  const markdown = editableMarkdownOf(doc);
  const signal = resolveLiveTaskCursorSignal(entries, markdown.length);
  if (!signal.liveWorking) return EMPTY_TASK_PLAN_LIVE_STATE;
  return {
    liveWorking: true,
    focusedAgentPmPos:
      signal.focusedAgentOffset !== null
        ? proseMirrorPosOfMarkdownOffset(doc, signal.focusedAgentOffset, markdown)
        : null,
  };
}

export function createLiveBlockCollaborativeOverlayPlugin(
  getInitialConfig: () => LiveBlockCollaborativeOverlayConfig | undefined,
  registry: LiveBlockCollaborativeCursorRegistry,
  getYjsAwareness?: () => Awareness | null | undefined,
): Plugin<LiveBlockCollaborativeOverlayConfig> {
  return new Plugin<LiveBlockCollaborativeOverlayConfig>({
    key: liveBlockCollaborativeOverlayKey,
    state: {
      init() {
        return getInitialConfig() ?? {};
      },
      apply(tr, prev) {
        const next = tr.getMeta(liveBlockCollaborativeOverlayKey) as LiveBlockCollaborativeOverlayConfig | undefined;
        return next !== undefined ? next : prev;
      },
    },
    props: {
      decorations(state) {
        const config = liveBlockCollaborativeOverlayKey.getState(state);
        return buildOverlayDecorations(state, config, registry, getYjsAwareness?.());
      },
    },
  });
}
