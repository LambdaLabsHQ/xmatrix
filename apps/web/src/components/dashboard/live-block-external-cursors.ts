import { Plugin, PluginKey } from "prosemirror-state";
import type { Node as PmNode } from "prosemirror-model";
import { Decoration, DecorationSet } from "prosemirror-view";
import type { Awareness } from "y-protocols/awareness";
import { staticFace } from "@xmatrix/protocol";
import { buildUnifiedPageCursorElement, syncPageCursorStatusNode } from "@/components/pages/page-cursor-dom";
import type { BlockAttachedCursorItem } from "./working-cursor-row";
import { mapRawRangeToRendered } from "./working-cursor-state";

export const externalWorkingCursorsKey = new PluginKey<number>("live-block-external-working-cursors");

interface TextSegment {
  readonly textStart: number;
  readonly textEnd: number;
  readonly pmStart: number;
}

/**
 * Resolves a raw Markdown `[charOffset, charEnd]` anchor onto a valid inline
 * ProseMirror position inside `doc`. When no explicit offset is provided, lands
 * at the end of the final textblock so trailing cursors sit inline beside the
 * last rendered character (matching Read mode with 0px vertical shift).
 */
export function resolveExternalCursorPmPos(
  doc: PmNode,
  rawMarkdown: string,
  charOffset?: number,
  charEnd?: number,
): number {
  let lastTextblockEnd = Math.min(1, doc.content.size);
  const segments: TextSegment[] = [];
  let textLen = 0;

  doc.descendants((node, pos) => {
    if (node.isTextblock) {
      lastTextblockEnd = pos + node.nodeSize - 1;
      if (textLen > 0) textLen += 1; // structural newline separator between blocks
    }
    if (node.isText && node.text) {
      const start = textLen;
      textLen += node.text.length;
      segments.push({ textStart: start, textEnd: textLen, pmStart: pos });
    }
    return true;
  });

  if (typeof charOffset !== "number" || !Number.isFinite(charOffset)) {
    return lastTextblockEnd;
  }

  let docText = "";
  let prevEnd = 0;
  for (const seg of segments) {
    if (seg.textStart > prevEnd) docText += "\n".repeat(seg.textStart - prevEnd);
    const slice = doc.textBetween(seg.pmStart, seg.pmStart + (seg.textEnd - seg.textStart));
    docText += slice;
    prevEnd = seg.textEnd;
  }

  const targetEnd = typeof charEnd === "number" && Number.isFinite(charEnd) ? Math.max(charOffset, charEnd) : charOffset;
  if (rawMarkdown.length > 0 && targetEnd >= rawMarkdown.length) {
    return lastTextblockEnd;
  }

  const mapped = rawMarkdown.length > 0
    ? mapRawRangeToRendered(rawMarkdown, docText, charOffset, targetEnd)
    : { start: Math.max(0, Math.min(charOffset, docText.length)), end: Math.max(0, Math.min(targetEnd, docText.length)) };

  const renderedOffset = Math.max(mapped.start, mapped.end);
  if (renderedOffset >= docText.length || segments.length === 0) {
    return lastTextblockEnd;
  }

  for (const seg of segments) {
    if (renderedOffset <= seg.textEnd) {
      const delta = Math.max(0, renderedOffset - seg.textStart);
      return Math.min(doc.content.size, seg.pmStart + delta);
    }
  }
  return lastTextblockEnd;
}

function activeYjsActorKeys(awareness: Awareness | null | undefined): Set<string> {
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

function buildExternalCursorWidget(
  cursor: BlockAttachedCursorItem,
  onClick?: (cursor: BlockAttachedCursorItem, event: MouseEvent) => void,
): HTMLElement {
  const actorKey = `${cursor.actorKind}:${cursor.actorId}`;
  const imageUrl = cursor.face ? staticFace(cursor.face)?.imageUrl : undefined;
  const el = buildUnifiedPageCursorElement(
    {
      id: cursor.actorId,
      name: cursor.label,
      color: cursor.color,
      kind: cursor.actorKind,
    },
    0,
    !cursor.showCaret,
    {
      ...(cursor.face ? { face: cursor.face } : {}),
      ...(imageUrl ? { imageUrl } : {}),
    },
  );
  el.contentEditable = "false";
  el.dataset.cursorActorKey = actorKey;
  el.dataset.cursorState = cursor.showCaret ? "active" : "idle";
  el.dataset.externalWorkingCursor = "true";
  el.dataset.pillPlacement = "inline";
  syncPageCursorStatusNode(el, cursor.showCaret ? (cursor.verbText || undefined) : undefined);

  if (onClick) {
    const flag = el.querySelector<HTMLElement>('[data-working-cursor-flag="true"]');
    if (flag) {
      flag.style.pointerEvents = "auto";
      flag.style.cursor = "pointer";
      flag.addEventListener("mousedown", (event) => {
        event.preventDefault();
        event.stopPropagation();
      });
      flag.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        onClick(cursor, event);
      });
    }
  }
  return el;
}

export function externalWorkingCursorsPlugin(options: {
  readonly getCursors: () => readonly BlockAttachedCursorItem[] | undefined;
  readonly getMarkdown: (doc: PmNode) => string;
  readonly getOnClick?: () => ((cursor: BlockAttachedCursorItem, event: MouseEvent) => void) | undefined;
  readonly getYjsAwareness?: () => Awareness | null | undefined;
}): Plugin<number> {
  return new Plugin<number>({
    key: externalWorkingCursorsKey,
    state: {
      init: () => 0,
      apply(tr, value) {
        return tr.getMeta(externalWorkingCursorsKey) ? value + 1 : value;
      },
    },
    props: {
      decorations(state) {
        const cursors = options.getCursors();
        if (!cursors || cursors.length === 0) return DecorationSet.empty;
        const yjsKeys = activeYjsActorKeys(options.getYjsAwareness?.());
        const visible = cursors.filter((cursor) => !yjsKeys.has(`${cursor.actorKind}:${cursor.actorId}`));
        if (visible.length === 0) return DecorationSet.empty;

        const hasAnyOffset = visible.some(
          (cursor) => typeof cursor.charOffset === "number" || typeof cursor.selectionStart === "number",
        );
        const rawMarkdown = hasAnyOffset ? options.getMarkdown(state.doc) : "";
        const onClick = options.getOnClick?.();
        const decos: Decoration[] = [];
        for (const cursor of visible) {
          const actorKey = `${cursor.actorKind}:${cursor.actorId}`;
          const startOffset = typeof cursor.charOffset === "number" ? cursor.charOffset : cursor.selectionStart;
          const endOffset = typeof cursor.charEnd === "number" ? cursor.charEnd : cursor.selectionEnd;
          const pos = resolveExternalCursorPmPos(state.doc, rawMarkdown, startOffset, endOffset);
          const widgetKey = `ext-cursor:${actorKey}:${cursor.showCaret ? "1" : "0"}:${cursor.verbText ?? ""}:${cursor.color}:${cursor.label}`;
          decos.push(
            Decoration.widget(
              pos,
              () => buildExternalCursorWidget(cursor, onClick),
              {
                side: 1,
                key: widgetKey,
                ignoreSelection: true,
                stopEvent: () => true,
              },
            ),
          );
        }
        return DecorationSet.create(state.doc, decos);
      },
    },
  });
}
