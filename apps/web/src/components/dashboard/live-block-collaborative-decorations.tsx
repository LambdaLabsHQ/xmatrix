"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Plugin, PluginKey, Selection } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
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

export class LiveBlockCollaborativeCursorRegistry {
  private readonly hosts = new Map<string, HTMLSpanElement>();
  private readonly slots = new Map<string, CollaborativeCursorPortalSlot>();
  private readonly listeners = new Set<() => void>();
  private version = 0;

  ensureHost(key: string, options: CollaborativeCursorNodeOptions): HTMLSpanElement {
    let host = this.hosts.get(key);
    if (!host) {
      host = document.createElement("span");
      host.className = "inline-flex items-baseline align-baseline";
      host.setAttribute("contenteditable", "false");
      host.dataset.liveBlockCollabCursor = key;
      this.hosts.set(key, host);
    }
    this.slots.set(key, { key, host, options });
    return host;
  }

  commit(activeKeys: ReadonlySet<string>): void {
    for (const key of Array.from(this.slots.keys())) {
      if (!activeKeys.has(key)) this.slots.delete(key);
    }
    for (const key of Array.from(this.hosts.keys())) {
      if (!activeKeys.has(key)) this.hosts.delete(key);
    }
    this.version += 1;
    for (const listener of this.listeners) listener();
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  snapshot(): { readonly version: number; readonly slots: readonly CollaborativeCursorPortalSlot[] } {
    return { version: this.version, slots: Array.from(this.slots.values()) };
  }
}

export function LiveBlockCollaborativeCursorPortals({
  registry,
}: {
  readonly registry: LiveBlockCollaborativeCursorRegistry;
}) {
  const [snap, setSnap] = useState(() => registry.snapshot());
  useEffect(() => {
    setSnap(registry.snapshot());
    return registry.subscribe(() => setSnap(registry.snapshot()));
  }, [registry]);
  if (snap.slots.length === 0) return null;
  return (
    <>
      {snap.slots.map((slot) =>
        createPortal(<PageCollaborativeCursor {...slot.options} />, slot.host, slot.key),
      )}
    </>
  );
}

function buildOverlayDecorations(
  state: import("prosemirror-state").EditorState,
  config: LiveBlockCollaborativeOverlayConfig | undefined,
  registry: LiveBlockCollaborativeCursorRegistry,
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
    decos.push(Decoration.inline(pmFrom, pmTo, { style, "data-collaborative-selection": "true" }));
  }

  if (config?.cursor) {
    const cursor = config.cursor;
    const endPos = Selection.atEnd(state.doc).to;
    const cursorOffset = typeof cursor.editEndOffset === "number"
      ? Math.max(0, Math.min(cursor.editEndOffset, markdown.length))
      : markdown.length;
    const pmPos = cursorOffset >= markdown.length
      ? endPos
      : proseMirrorPosOfMarkdownOffset(state.doc, cursorOffset, markdown);
    const primaryKey = cursor.actorKey ?? `${cursor.actorKind}:${cursor.label ?? "primary"}`;
    activeKeys.add(primaryKey);
    const primaryOptions: CollaborativeCursorNodeOptions = {
      actorKey: cursor.actorKey,
      blockId: cursor.blockId,
      textOffset: cursorOffset,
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
    const primaryHost = registry.ensureHost(primaryKey, primaryOptions);
    decos.push(
      Decoration.widget(pmPos, () => primaryHost, {
        key: `collab-cursor:${primaryKey}`,
        side: 1,
        ignoreSelection: true,
      }),
    );

    for (let i = 0; i < (cursor.extraCursors?.length ?? 0); i += 1) {
      const extra = cursor.extraCursors![i]!;
      const extraKey = extra.actorKey ?? `extra:${i}:${extra.label ?? ""}`;
      activeKeys.add(extraKey);
      const extraHost = registry.ensureHost(extraKey, extra);
      decos.push(
        Decoration.widget(endPos, () => extraHost, {
          key: `collab-cursor:${extraKey}`,
          side: 1,
          ignoreSelection: true,
        }),
      );
    }
  }

  registry.commit(activeKeys);
  return decos.length > 0 ? DecorationSet.create(state.doc, decos) : DecorationSet.empty;
}

export function createLiveBlockCollaborativeOverlayPlugin(
  getInitialConfig: () => LiveBlockCollaborativeOverlayConfig | undefined,
  registry: LiveBlockCollaborativeCursorRegistry,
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
        return buildOverlayDecorations(state, config, registry);
      },
    },
  });
}
