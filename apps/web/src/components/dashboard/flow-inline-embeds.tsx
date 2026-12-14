"use client";

import {
  createContext,
  memo,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { loneMessageReference, type PageMessageEdit } from "@xmatrix/protocol";
import type { Node as PmNode } from "prosemirror-model";
import { Plugin, PluginKey } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import { markForeignEditorUiRoot } from "@/components/document/editor-foreign-ui";
import type { SelectionHastNode } from "./collaborative-selection";
import { PullRequestSlip } from "./conversation-activity-row";
import {
  CONNECTOR_EMBED_LINK_CLASS,
  CONNECTOR_EMBED_SCHEME,
  parseConnectorEmbedHref,
  planProseMirrorParagraphEmbeds,
  type MessageInlineEmbedItems,
  type MessageInlineEmbedLayout,
  type ParagraphInlineEmbedSlot,
} from "./flow-inline-embeds-model";
import { useMarkdownSourceBaseOffset } from "./mention-read-chip";
import { MessageMemoryEmbeds } from "./message-memory-embeds";
import { PageEditCards } from "./page-edit-cards";
import { PAGE_REFERENCE_CHIP_CLASS } from "./page-reference-chip";
import type { PrReviewState } from "./timeline-auto-fold";
import type { TimelineItem } from "./workspace-shell-message-model";

const FLOW_INLINE_EMBED_SLOT_CLASS =
  "my-2 flex w-full max-w-[var(--app-doc-max-width,48rem)] flex-col gap-2";

export interface FlowInlineEmbedsContextValue {
  readonly channelId: string;
  readonly messageId: string;
  readonly layout: MessageInlineEmbedLayout;
  readonly items: MessageInlineEmbedItems;
  readonly prReviewStates?: ReadonlyMap<string, PrReviewState>;
  readonly renderConnectorGroup?: (group: TimelineItem) => ReactNode;
  /** Persistent portal host owned by `MessageRow` so Read and Edit reuse the exact same mounted DOM & React subtree. */
  readonly getSlotHost?: (slotKey: string) => HTMLDivElement | null;
}

export interface FlowEditInlineEmbedsConfig {
  readonly items: MessageInlineEmbedItems;
  readonly getSlotHost: (slotKey: string) => HTMLDivElement | null;
}

const FlowInlineEmbedsContext = createContext<FlowInlineEmbedsContextValue | undefined>(undefined);

export function FlowInlineEmbedsProvider({
  value,
  children,
}: {
  readonly value: FlowInlineEmbedsContextValue | undefined;
  readonly children: ReactNode;
}) {
  return <FlowInlineEmbedsContext.Provider value={value}>{children}</FlowInlineEmbedsContext.Provider>;
}

function EmbeddedSlotInner({
  slot,
  ctx,
}: {
  readonly slot: ParagraphInlineEmbedSlot;
  readonly ctx: FlowInlineEmbedsContextValue;
}) {
  return (
    <>
      {slot.pageEdits.length > 0 && (
        <PageEditCards edits={slot.pageEdits} channelId={ctx.channelId} messageId={ctx.messageId} />
      )}
      {slot.memoryEmbeds.length > 0 && (
        <MessageMemoryEmbeds targets={slot.memoryEmbeds} channelId={ctx.channelId} messageId={ctx.messageId} />
      )}
      {slot.githubSlips.length > 0 && (
        <div data-testid="flow-inline-github-slip">
          <PullRequestSlip entries={slot.githubSlips} reviewStatesByPr={ctx.prReviewStates} />
        </div>
      )}
      {slot.connectorGroups.length > 0 && ctx.renderConnectorGroup && (
        <div data-testid="flow-inline-connector-groups" className="flex flex-col gap-1">
          {slot.connectorGroups.map((group) => (
            <div key={group.id}>{ctx.renderConnectorGroup!(group)}</div>
          ))}
        </div>
      )}
    </>
  );
}

function EmbeddedSlotContent({
  slot,
  ctx,
}: {
  readonly slot: ParagraphInlineEmbedSlot;
  readonly ctx: FlowInlineEmbedsContextValue;
}) {
  return (
    <div
      data-testid="flow-paragraph-inline-embeds"
      className={FLOW_INLINE_EMBED_SLOT_CLASS}
      onClick={(event) => event.stopPropagation()}
    >
      <EmbeddedSlotInner slot={slot} ctx={ctx} />
    </div>
  );
}

function createPersistentSlotHost(slotKey: string): HTMLDivElement {
  const host = markForeignEditorUiRoot(document.createElement("div")) as HTMLDivElement;
  host.dataset.testid = "flow-paragraph-inline-embeds";
  host.dataset.flowEmbedSlotKey = slotKey;
  host.className = FLOW_INLINE_EMBED_SLOT_CLASS;
  return host;
}

/**
 * Owns persistent portal host elements for every inline paragraph embed slot above
 * the Read/Edit branch in `MessageRow`. Switching between Read (`RichMessageContent`)
 * and Edit (`LiveBlockEditor`) reparents the exact same already-rendered DOM node
 * synchronously before paint (and before `posAtCoords` runs) with ZERO unmount,
 * ZERO remount, ZERO collapse-state reset, and 0px layout shift.
 */
export function useFlowInlineEmbedPortals(
  ctx: Omit<FlowInlineEmbedsContextValue, "getSlotHost"> | undefined,
): {
  readonly getSlotHost: (slotKey: string) => HTMLDivElement | null;
  readonly portals: ReactNode;
} {
  const hostsRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const activeSlots = useMemo(() => ctx?.layout.orderedSlots ?? [], [ctx?.layout.orderedSlots]);

  if (typeof document !== "undefined" && activeSlots.length > 0) {
    for (const slot of activeSlots) {
      if (!hostsRef.current.has(slot.slotKey)) {
        hostsRef.current.set(slot.slotKey, createPersistentSlotHost(slot.slotKey));
      }
    }
  }

  useEffect(() => {
    const keep = new Set(activeSlots.map((slot) => slot.slotKey));
    for (const [key, host] of hostsRef.current) {
      if (!keep.has(key)) {
        host.remove();
        hostsRef.current.delete(key);
      }
    }
  }, [activeSlots]);

  useEffect(() => {
    const hosts = hostsRef.current;
    return () => {
      for (const host of hosts.values()) {
        host.remove();
      }
      hosts.clear();
    };
  }, []);

  const getSlotHost = useCallback((slotKey: string): HTMLDivElement | null => {
    if (typeof document === "undefined") return null;
    let host = hostsRef.current.get(slotKey);
    if (!host) {
      host = createPersistentSlotHost(slotKey);
      hostsRef.current.set(slotKey, host);
    }
    return host;
  }, []);

  const portals = ctx && typeof document !== "undefined" && activeSlots.length > 0
    ? activeSlots.map((slot) => {
        const host = hostsRef.current.get(slot.slotKey);
        if (!host) return null;
        return createPortal(<EmbeddedSlotInner slot={slot} ctx={ctx} />, host, slot.slotKey);
      })
    : null;

  return { getSlotHost, portals };
}

function FlowInlineEmbedPortalAnchor({
  host,
}: {
  readonly host: HTMLDivElement;
}) {
  const anchorRef = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    if (!anchor) return;
    if (host.parentNode !== anchor) {
      anchor.replaceChildren(host);
    }
  }, [host]);
  return <div ref={anchorRef} className="contents" onClick={(event) => event.stopPropagation()} />;
}

/**
 * Renders Memory, GitHub PR/Run, and Connector cards declared inside a prose
 * paragraph right beneath that exact `<p>` (including bullet `<li><p>`), keeping
 * static Markdown caching intact via Context lookup and reusing the exact same
 * mounted portal host as Edit mode.
 */
export const FlowParagraphInlineEmbeds = memo(function FlowParagraphInlineEmbeds({
  node,
  splitPart,
}: {
  readonly node: SelectionHastNode;
  readonly splitPart?: string;
}) {
  const ctx = useContext(FlowInlineEmbedsContext);
  const baseOffset = useMarkdownSourceBaseOffset();
  if (!ctx || splitPart === "cont") return null;
  const rawOffset = node.position?.start?.offset;
  if (typeof rawOffset !== "number") return null;
  const slot = ctx.layout.byParagraphOffset.get(baseOffset + rawOffset);
  if (!slot) return null;
  const host = ctx.getSlotHost?.(slot.slotKey) ?? null;
  if (host) {
    return <FlowInlineEmbedPortalAnchor host={host} />;
  }
  return <EmbeddedSlotContent slot={slot} ctx={ctx} />;
});

export const flowInlineEmbedsKey = new PluginKey<DecorationSet>("flow-inline-embeds");

function buildFlowInlineEmbedDecorations(
  doc: PmNode,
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

/** Renders any absorbed GitHub slips or Connector groups that did not map to a `<p>` (e.g. headings/tables). */
export const FlowUnplacedEmbeddedCards = memo(function FlowUnplacedEmbeddedCards({
  githubSlips,
  connectorGroups,
  prReviewStates,
  renderConnectorGroup,
}: {
  readonly githubSlips?: readonly import("./workspace-shell-message-model").GitHubSlipEntry[];
  readonly connectorGroups?: readonly TimelineItem[];
  readonly prReviewStates?: ReadonlyMap<string, PrReviewState>;
  readonly renderConnectorGroup?: (group: TimelineItem) => ReactNode;
}) {
  const hasGitHub = Boolean(githubSlips && githubSlips.length > 0);
  const hasConnectors = Boolean(connectorGroups && connectorGroups.length > 0 && renderConnectorGroup);
  if (!hasGitHub && !hasConnectors) return null;
  return (
    <div className="mt-2 flex w-full max-w-[var(--app-doc-max-width,48rem)] flex-col gap-2">
      {hasGitHub && (
        <div data-testid="flow-unplaced-github-slip">
          <PullRequestSlip entries={githubSlips!} reviewStatesByPr={prReviewStates} />
        </div>
      )}
      {hasConnectors && (
        <div data-testid="flow-unplaced-connector-groups" className="flex flex-col gap-1">
          {connectorGroups!.map((group) => (
            <div key={group.id}>{renderConnectorGroup!(group)}</div>
          ))}
        </div>
      )}
    </div>
  );
});

export type { PageMessageEdit };
