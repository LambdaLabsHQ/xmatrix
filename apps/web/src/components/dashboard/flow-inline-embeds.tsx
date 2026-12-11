"use client";

import { createContext, memo, useContext, type ReactNode } from "react";
import type { PageMessageEdit } from "@xmatrix/protocol";
import type { SelectionHastNode } from "./collaborative-selection";
import { PullRequestSlip } from "./conversation-activity-row";
import type { MessageInlineEmbedLayout, ParagraphInlineEmbedSlot } from "./flow-inline-embeds-model";
import { useMarkdownSourceBaseOffset } from "./mention-read-chip";
import { MessageMemoryEmbeds } from "./message-memory-embeds";
import { PageEditCards } from "./page-edit-cards";
import type { PrReviewState } from "./timeline-auto-fold";
import type { TimelineItem } from "./workspace-shell-message-model";

export interface FlowInlineEmbedsContextValue {
  readonly channelId: string;
  readonly messageId: string;
  readonly layout: MessageInlineEmbedLayout;
  readonly prReviewStates?: ReadonlyMap<string, PrReviewState>;
  readonly renderConnectorGroup?: (group: TimelineItem) => ReactNode;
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
      className="my-2 flex w-full max-w-[var(--app-doc-max-width,48rem)] flex-col gap-2"
      onClick={(event) => event.stopPropagation()}
    >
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
    </div>
  );
}

/**
 * Renders Memory, GitHub PR/Run, and Connector cards declared inside a prose
 * paragraph right beneath that exact `<p>` (including bullet `<li><p>`), keeping
 * static Markdown caching intact via Context lookup.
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
  return <EmbeddedSlotContent slot={slot} ctx={ctx} />;
});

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
