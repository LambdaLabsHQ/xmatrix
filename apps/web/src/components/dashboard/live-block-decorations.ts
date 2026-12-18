// Only the mounted editor needs ProseMirror view. Reading a Flow shares
// placement and span models without loading the editor's decoration engine.
import { loneMessageReference } from "@xmatrix/protocol";
import type { Node as DocNode } from "prosemirror-model";
import { Plugin, PluginKey } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import type { FlowEditInlineEmbedsConfig } from "./flow-inline-embeds";
import {
  CONNECTOR_EMBED_LINK_CLASS,
  CONNECTOR_EMBED_SCHEME,
  parseConnectorEmbedHref,
  planProseMirrorParagraphEmbeds,
} from "./flow-inline-embeds-model";
import type { LiveBlockInvocationSpan, LiveBlockInvocationPortalTarget } from "./live-block-invocation-spans";
import { isAttachmentPictureRowParagraph } from "./live-block-node-views";
import { PAGE_REFERENCE_CHIP_CLASS } from "./page-reference-chip";

export const flowInlineEmbedsKey = new PluginKey<DecorationSet>("flow-inline-embeds");

function buildFlowInlineEmbedDecorations(
  doc: DocNode,
  config: FlowEditInlineEmbedsConfig | undefined,
): DecorationSet {
  const decorations: Decoration[] = [];

  // Always match Read mode's pill/chip rendering for connector and `page:`/`channel:` markdown links.
  doc.descendants((node, pos) => {
    if (!node.isText) return true;
    for (const mark of node.marks) {
      if (mark.type.name !== "link") continue;
      const href = typeof mark.attrs?.href === "string" ? mark.attrs.href : "";
      if (href.startsWith(CONNECTOR_EMBED_SCHEME)) {
        const provider = parseConnectorEmbedHref(href);
        if (!provider) continue;
        decorations.push(
          Decoration.inline(pos, pos + node.nodeSize, {
            class: CONNECTOR_EMBED_LINK_CLASS,
            "data-connector-embed-ref": provider,
          }),
        );
        continue;
      }
      const refSpan = loneMessageReference(href);
      if (refSpan && (refSpan.kind === "page" || refSpan.kind === "channel")) {
        decorations.push(
          Decoration.inline(pos, pos + node.nodeSize, {
            class: PAGE_REFERENCE_CHIP_CLASS,
            ...(refSpan.kind === "page"
              ? {
                  "data-page-id": refSpan.pageId,
                  ...(refSpan.blockId ? { "data-block-id": refSpan.blockId } : {}),
                }
              : { "data-channel-id": refSpan.channelId }),
          }),
        );
      }
    }
    return false;
  });

  if (config) {
    const placements = planProseMirrorParagraphEmbeds(doc, config.items);
    for (const { paraEndPos, slot } of placements) {
      const host = config.getSlotHost(slot.slotKey);
      if (!host) continue;
      decorations.push(
        Decoration.widget(paraEndPos, () => host, {
          key: `flow-embed:${slot.slotKey}`,
          side: -1,
          ignoreSelection: true,
          stopEvent: () => true,
        }),
      );
    }
  }

  return decorations.length > 0 ? DecorationSet.create(doc, decorations) : DecorationSet.empty;
}

/**
 * ProseMirror plugin mounted inside `LiveBlockEditor` that places the exact same
 * persistent `MessageRow` inline-embed portal hosts right beneath their referencing
 * paragraphs (and styles `xmatrix:connector/` links identically to Read mode).
 */
export function flowInlineEmbedsPlugin(
  getConfig: () => FlowEditInlineEmbedsConfig | undefined,
): Plugin<DecorationSet> {
  return new Plugin<DecorationSet>({
    key: flowInlineEmbedsKey,
    state: {
      init: (_config, state) => buildFlowInlineEmbedDecorations(state.doc, getConfig()),
      apply: (tr, prev, _old, state) =>
        tr.docChanged || tr.getMeta(flowInlineEmbedsKey)
          ? buildFlowInlineEmbedDecorations(state.doc, getConfig())
          : prev,
    },
    props: {
      decorations: (state) => flowInlineEmbedsKey.getState(state) ?? DecorationSet.empty,
    },
  });
}

const PICTURE_ROW_KEY = new PluginKey<DecorationSet>("live-block-picture-row");

function buildPictureRowDecorations(doc: DocNode): DecorationSet {
  const decorations: Decoration[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name === "paragraph") {
      if (isAttachmentPictureRowParagraph(node)) {
        decorations.push(Decoration.node(pos, pos + node.nodeSize, { class: "message-picture-row" }));
      }
      return false;
    }
    return true;
  });
  return decorations.length > 0 ? DecorationSet.create(doc, decorations) : DecorationSet.empty;
}

export function liveBlockPictureRowDecorations(): Plugin {
  return new Plugin<DecorationSet>({
    key: PICTURE_ROW_KEY,
    state: {
      init: (_config, state) => buildPictureRowDecorations(state.doc),
      apply: (tr, set, _old, state) => (tr.docChanged ? buildPictureRowDecorations(state.doc) : set),
    },
    props: {
      decorations: (state) => PICTURE_ROW_KEY.getState(state) ?? DecorationSet.empty,
    },
  });
}

/**
 * Builds ProseMirror decorations for landed invocation spans: hides the raw
 * Markdown span with `.page-reference-source` (already styled for
 * `.app-live-block-editor` in `page-document.css`) and portals the shared
 * `InteractionSegmentView` just before its hidden source. ProseMirror marks
 * widgets at the start of a mutated text node dirty, even with a stable key.
 * Keep the source between the widget and the prose being typed after it.
 * Positive side leaves the caret at `from` before the chip.
 */
export function buildLiveBlockInvocationDecorations(
  spans: readonly LiveBlockInvocationSpan[],
  portals: LiveBlockInvocationPortalTarget,
): Decoration[] {
  if (spans.length === 0) return [];
  const decorations: Decoration[] = [];
  for (const span of spans) {
    decorations.push(Decoration.inline(span.from, span.to, { class: "page-reference-source" }));
    decorations.push(
      Decoration.widget(
        span.from,
        () => {
          const element = document.createElement("span");
          element.className = "live-block-invocation-widget inline";
          element.contentEditable = "false";
          element.dataset.liveInvocationWidget = "true";
          // Remember the layout this widget opened with. A chip already showing
          // its routing details should keep them when the author clicks to edit.
          const { segment } = span;
          if (segment.presentationRef === "launch.v1" && segment.boundOrdinal === undefined
            && !segment.launch && !segment.rejection && !segment.reused) {
            // Reserve the stage width left-aligned so the separator hugs the
            // address with no empty gap while following IME prose stays still.
            element.classList.add(
              "[[data-live-block-focused]_&_.app-mention-invocation-status]:min-w-[7.25em]",
              "[[data-live-block-focused]_&_.app-mention-invocation-status]:justify-start",
              "[[data-live-block-focused]_&_.app-summon-fill]:hidden",
            );
          }
          // Opening/clicking the invocation popover leaves the editor's selection
          // outside the raw mention span so ProseMirror does not collapse the chip.
          element.addEventListener("mousedown", (event) => event.preventDefault());
          portals.mount(element, span.key);
          return element;
        },
        {
          side: 1,
          ignoreSelection: true,
          stopEvent: () => true,
          marks: [],
          key: `live-inv:${span.key}`,
          destroy: (node) => {
            if (node instanceof HTMLElement) portals.unmount(node);
          },
        },
      ),
    );
  }
  return decorations;
}
