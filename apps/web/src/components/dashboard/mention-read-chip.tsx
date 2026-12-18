"use client";

/**
 * The `@` itself carries its invocation progress or independent read receipt.
 *
 * A mention renders as the mentioned member's avatar plus their name and a
 * compact receipt on the avatar corner, matching Feishu's `@` affordance.
 * Anchoring the marker to the avatar (not the outer chip) keeps it attached
 * when long summon labels wrap across lines. Activating that marker exposes
 * the state for this one mentioned person, without a duplicate receipt row
 * elsewhere in the message.
 *
 * Scope comes from two contexts so markdown components stay identity-stable:
 * the Channel scope (members and their cursors) changes when the Channel does,
 * and the message scope supplies the one sequence each mention compares
 * against. Neither forces the memoized markdown body to re-render.
 */
import { listenForOverlayDismissal } from "./use-overlay-dismiss";
import { createContext, Fragment, memo, use, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import type { ConnectorInvocation, FaceOf, SerializedAgentInvocationRejection } from "@xmatrix/protocol";
import {
  MENTION_CHIP_BASE_CLASS,
  MENTION_CHIP_CLASS,
  MENTION_CHIP_LABEL_CLASS,
  MENTION_CHIP_SELF_CLASS,
  MentionChipAvatar,
  SUMMON_CONDITION_CLASS,
  SUMMON_CONDITION_KEY_CLASS,
} from "./mention-chip-face";
import {
  mentionChipLabel,
  mentionInterruptMatches,
  mentionReadResolution,
  type MentionReadIndex,
  type MentionReadTarget,
} from "./mention-read-state";
import { cn } from "@/lib/utils";
import { statusInkClass } from "@/components/ui/status-tone";
import { MentionInvocationChip, MentionInvocationRejectionChip, MentionContinuationChip, InvocationPopoverGroup,
  MentionOnlyChip, MentionLaunchHintChip, MentionStopChip, MentionTurnInterruptChip, MentionSummonPending, MentionControlChip,
  MentionRefusedLifecycleChip } from "./mention-invocation-chip";
import { mentionOnly, summonStartingUntil } from "./summon-start";
import { addressedAgentFace, handoffSuccessorLaunch, launchFace, type InteractionSegment } from "./mention-invocation-state";
import { HandoffCard } from "./handoff-arrow";
import { type AutoLaunchMention, isLaunchHintRejection, nonOperationalMentionRanges, parsePresentedRoutingDecision } from "@xmatrix/protocol";
import { jevFilledAnnouncement, jevFilledTags, launchMachineLabel, type JevFilledTag } from "./jev-filled-tags";
import { JevFilledTagSpans } from "./jev-filled-tag-spans";
import { PageReferenceRichText } from "./page-reference-chip";
import { NornInstanceInvocationChip } from "./norn-instance-invocation-chip";
import { mentionSourceAbsoluteOffsets } from "./mention-source-offsets";
import {
  buildMentionReadMessageScope,
  type MentionReadMessageScope,
} from "./mention-invocation-scope";
import {
  LiveBlockChipActionsProvider,
  useLiveBlockChipActions,
} from "./invocation-inspector-context";
import { indexMentionInteractions, invocationSpanTargetSummary, projectMentionInteractions, segmentMentionBody } from "./live-block-invocation-spans";
export { mentionSourceAbsoluteOffsets } from "./mention-source-offsets";
export {
  buildMentionReadMessageScope,
  type BuildMentionReadMessageScopeInput,
  type MentionReadMessageScope,
} from "./mention-invocation-scope";

export type MentionReadChannelScope = {
  index: MentionReadIndex | null;
  /** Absent when the Channel payload cannot report member read state. */
  memberReadSequences?: Record<string, number>;
  currentUserIdentityId?: string;
  /** Subjects on an unreachable machine; their unread mentions say so. */
  machineOfflineSubjectIds?: ReadonlySet<string>;
};

export interface ChannelBlockInvocationSource {
  /** Builds the authoritative `MentionReadMessageScope` for an edited/bound block in this Channel. */
  readonly resolveScope: (input: {
    readonly blockId: string | null;
    readonly body: string;
    readonly nonOperationalRanges: MentionReadMessageScope["nonOperationalRanges"];
    readonly localLandedAt?: string;
  }) => MentionReadMessageScope | null;
}

const ChannelBlockInvocationContext = createContext<ChannelBlockInvocationSource | null>(null);

export function ChannelBlockInvocationProvider({
  source,
  children,
}: {
  source: ChannelBlockInvocationSource;
  children: ReactNode;
}) {
  return (
    <ChannelBlockInvocationContext.Provider value={source}>
      {children}
    </ChannelBlockInvocationContext.Provider>
  );
}

/**
 * Resolves the authoritative `MentionReadMessageScope` for a `LiveBlockEditor`
 * from the surrounding Channel timeline's single invocation query, falling back
 * to a local `summonSentAt` scope during the brief pre-bind window right after Enter.
 */
export function useChannelBlockInvocationScope(
  blockId: string | null,
  body: string,
  localLandedAt?: string,
): MentionReadMessageScope | null {
  // Only bodies that can draw invocation spans need the timeline's live
  // launch receipts. React re-subscribes on the first typed or remote @.
  const hasMention = /[@＠]/u.test(body);
  const source = hasMention ? use(ChannelBlockInvocationContext) : null;
  // Receipt updates can replace the context without changing the Markdown.
  const needsRanges = hasMention && Boolean(blockId || localLandedAt);
  const nonOperationalRanges = useMemo(
    () => needsRanges ? nonOperationalMentionRanges(body) : undefined,
    [body, needsRanges],
  );
  return useMemo(() => {
    if (!hasMention) return null;
    if (source) {
      return source.resolveScope({ blockId, body, nonOperationalRanges, localLandedAt });
    }
    if (!localLandedAt) return null;
    return buildMentionReadMessageScope({
      displayBody: body,
      nonOperationalRanges,
      localLandedAt,
    });
  }, [hasMention, source, blockId, body, nonOperationalRanges, localLandedAt]);
}

/** True while a just-sent or just-landed summon is within its starting window; flips off on its own. */
export function useSummonStarting(sentAt: string | undefined): boolean {
  const [tick, setTick] = useState(() => Date.now());
  const now = sentAt ? Math.max(tick, Date.now()) : tick;
  const until = summonStartingUntil(sentAt, now);
  useEffect(() => {
    if (until === undefined) return;
    const timer = setTimeout(() => setTick(Date.now()), Math.max(0, until - Date.now()) + 50);
    return () => clearTimeout(timer);
  }, [until]);
  return until !== undefined;
}

function RecordedRejectionChip({ rejection, labelContent, avatarInLabel, announcement, scope }: {
  rejection: SerializedAgentInvocationRejection; labelContent?: ReactNode; avatarInLabel?: boolean; announcement?: string; scope: MentionReadMessageScope | null;
}) {
  if (mentionOnly(rejection.code)) {
    const launchAnyway = scope?.onLaunchAnyway;
    return <MentionOnlyChip rejection={rejection} labelContent={labelContent}
      onStart={launchAnyway ? () => launchAnyway(rejection.sourceMention) : undefined} />;
  }
  // A hint (name the machine) is the card. A refusal that failed stays Failed.
  if (isLaunchHintRejection(rejection.code)) {
    return <MentionLaunchHintChip rejection={rejection} labelContent={labelContent} />;
  }
  return <MentionInvocationRejectionChip rejection={rejection} labelContent={labelContent} avatarInLabel={avatarInLabel} announcement={announcement} unavailable={scope?.launchStatusUnavailable} />;
}

/* The Channel scope reaches its readers in two parts. Every text run of every
   message reads who a written name is; only a mention's chip reads the cursors
   that say whether it was read. A cursor moves with each read and each
   presence report, and must not run all the text again. */
const MentionIndexContext = createContext<MentionReadIndex | null>(null);
const MentionReceiptContext = createContext<Omit<MentionReadChannelScope, "index"> | null>(null);
type ResolvedMentionReadMessageScope = MentionReadMessageScope & {
  interactionsByStart?: ReadonlyMap<number, InteractionSegment<MentionReadTarget>>;
};

const MessageScopeContext = createContext<ResolvedMentionReadMessageScope | null>(null);
const OperationalMentionContext = createContext(true);

export function useMentionReadIndex(active: boolean): MentionReadIndex | null {
  return active ? use(MentionIndexContext) : null;
}

export function NonOperationalMentions({ children }: { children: ReactNode }) {
  return <OperationalMentionContext.Provider value={false}>{children}</OperationalMentionContext.Provider>;
}

export function MentionReadChannelScopeProvider({
  scope,
  children,
}: {
  scope: MentionReadChannelScope;
  children: ReactNode;
}) {
  const { index, memberReadSequences, currentUserIdentityId, machineOfflineSubjectIds } = scope;
  const receipts = useMemo(
    () => ({ memberReadSequences, currentUserIdentityId, machineOfflineSubjectIds }),
    [memberReadSequences, currentUserIdentityId, machineOfflineSubjectIds],
  );
  return (
    <MentionIndexContext.Provider value={index}>
      <MentionReceiptContext.Provider value={receipts}>
        <InvocationPopoverGroup>{children}</InvocationPopoverGroup>
      </MentionReceiptContext.Provider>
    </MentionIndexContext.Provider>
  );
}

export function MentionReadMessageScopeProvider({
  scope,
  children,
  presegmented = false,
}: {
  scope: MentionReadMessageScope;
  children: ReactNode;
  /** Editor portals already have the resolved segments for this body. */
  presegmented?: boolean;
}) {
  const source = !presegmented && scope.sourceBody && /[@＠]/u.test(scope.sourceBody) ? scope.sourceBody : undefined;
  const index = useMentionReadIndex(Boolean(source));
  const value = useMemo(() => {
    if (!source) return scope;
    const interactionsByStart = indexMentionInteractions(segmentMentionBody(source, scope, index));
    return { ...scope, interactionsByStart };
  }, [scope, index, source]);
  return <MessageScopeContext.Provider value={value}>{children}</MessageScopeContext.Provider>;
}

/**
 * Replace resolved mentions inside plain-text children with read-state chips.
 * Only direct string children are rewritten: text nested in code spans, links,
 * or other markdown elements keeps whatever the author wrote.
 */
type SourcePosition = { start: number; end: number };

/**
 * When `prepareRichMessageContent` parses a top-level Markdown chunk alone
 * (streaming / post-commit block split), AST `position.offset` values are
 * relative to that chunk. Add this base so mention mapping still lands in the
 * full message `sourceBody`.
 */
const MarkdownSourceBaseOffsetContext = createContext(0);

export function MarkdownSourceBaseOffsetProvider({
  offset,
  children,
}: {
  offset: number;
  children: ReactNode;
}) {
  return (
    <MarkdownSourceBaseOffsetContext.Provider value={offset}>
      {children}
    </MarkdownSourceBaseOffsetContext.Provider>
  );
}

export function useMarkdownSourceBaseOffset(): number {
  return useContext(MarkdownSourceBaseOffsetContext);
}

export const MentionRichText = memo(function MentionRichText({ text, rawMarkdown = false, sourcePosition }: {
  text: string; rawMarkdown?: boolean; sourcePosition?: SourcePosition | null;
}) {
  const operational = useContext(OperationalMentionContext);
  const scope = useContext(MessageScopeContext);
  const chunkBaseOffset = useContext(MarkdownSourceBaseOffsetContext);
  const base = useMentionReadIndex(rawMarkdown || sourcePosition === undefined);
  const hasAt = /[@＠]/u.test(text);
  const starting = useSummonStarting(
    hasAt && !scope?.launchStatusUnavailable ? (scope?.summonSentAt ?? scope?.sentAt) : undefined,
  );
  const segments = useMemo(() => {
    if (rawMarkdown || sourcePosition === undefined) return segmentMentionBody(text, scope, base);
    const positions = sourcePosition && scope?.sourceBody && scope.interactionsByStart?.size
      ? mentionSourceAbsoluteOffsets(scope.sourceBody, sourcePosition, text, chunkBaseOffset)
      : undefined;
    return projectMentionInteractions(text, positions, scope?.interactionsByStart);
  }, [text, rawMarkdown, sourcePosition, chunkBaseOffset, base, scope]);
  if (!operational) return <PageReferenceRichText text={text} />;
  return <>{segments.map((segment, index) => {
    const rendered = <InteractionSegmentView segment={segment} scope={scope} starting={starting} />;
    if (segment.presentationRef === null) return <Fragment key={index}>{rendered}</Fragment>;
    return (
      <span key={index} data-hast-len={segment.text.length} className="inline">
        {rendered}
      </span>
    );
  })}</>;
});

function ReadModeDeclarationActions({
  segment,
  scope,
  children,
}: {
  readonly segment: InteractionSegment<MentionReadTarget>;
  readonly scope: MentionReadMessageScope | null;
  readonly children: ReactNode;
}) {
  const existing = useLiveBlockChipActions();
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (!armed) return;
    return listenForOverlayDismissal(
      (event) => {
        if (event.target instanceof Element && event.target.closest("[data-testid='live-block-chip-delete-confirm']")) {
          return;
        }
        setArmed(false);
      },
      () => setArmed(false),
    );
  }, [armed]);

  const supportsReadControls =
    !existing
    && Boolean(scope?.onEditDeclaration || scope?.onRemoveDeclaration)
    && (segment.presentationRef === "launch.v1"
      || segment.presentationRef === "reborn.v1"
      || segment.presentationRef === "handoff.v1")
    && !(
      segment.presentationRef === "launch.v1"
      && !segment.launch
      && segment.rejection
      && (mentionOnly(segment.rejection.code) || isLaunchHintRejection(segment.rejection.code))
    );

  if (!supportsReadControls) return <>{children}</>;

  const summary = invocationSpanTargetSummary(segment);
  return (
    <LiveBlockChipActionsProvider
      value={{
        spanKey: `read:${segment.presentationRef}:${segment.text}`,
        armed,
        armedByKeyboard: false,
        stopsInstance: summary.stopsInstance,
        targetLabel: summary.targetLabel,
        onEdit: () => {
          setArmed(false);
          scope?.onEditDeclaration?.(segment.text);
        },
        onArmDelete: () => setArmed(true),
        onConfirmDelete: () => {
          setArmed(false);
          void scope?.onRemoveDeclaration?.(segment.text);
        },
        onCancelDelete: () => setArmed(false),
      }}
    >
      {children}
    </LiveBlockChipActionsProvider>
  );
}

/**
 * Each presentation contract maps to the component that already draws it;
 * the protocol chooses the contract, never the markup. A text run with no
 * interaction keeps the page-reference rendering every plain run gets.
 */
function pendingSummonFace(mention: AutoLaunchMention, index: MentionReadIndex | null): FaceOf {
  if (mention.tags.harness) {
    return { kind: "agent", name: mention.tags.harness, harness: mention.tags.harness };
  }
  const head = (mention.text.replace(/^[@＠]/u, "").match(/^[^:\s]+/u)?.[0] ?? "").replace(/\?$/u, "");
  const lower = head.toLowerCase();
  if (lower) {
    const matched = index?.byToken.get(lower);
    if (matched) return matched.face;
  }
  if (!lower || lower === "auto") return { kind: "system", name: "auto" };
  return addressedAgentFace({ name: head, address: mention.text });
}

export function InteractionSegmentView({ segment, scope, starting }: {
  segment: InteractionSegment<MentionReadTarget>; scope: MentionReadMessageScope | null; starting: boolean;
}) {
  const mentionIndex = useContext(MentionIndexContext);
  const inner = renderInteractionSegment(segment, scope, starting, mentionIndex);
  return (
    <ReadModeDeclarationActions segment={segment} scope={scope}>
      {inner}
    </ReadModeDeclarationActions>
  );
}

function renderInteractionSegment(
  segment: InteractionSegment<MentionReadTarget>,
  scope: MentionReadMessageScope | null,
  starting: boolean,
  mentionIndex: MentionReadIndex | null,
) {
  switch (segment.presentationRef) {
    case null:
      return <PageReferenceRichText text={segment.text} />;
    case "reborn.v1":
      return "refused" in segment
        ? <MentionRefusedLifecycleChip kind="reborn" text={segment.text} agentName={segment.agentName}
          ordinal={segment.ordinal} notices={segment.refused} />
        : <MentionContinuationChip record={segment.record} unavailable={scope?.launchStatusUnavailable}
          declaration={segment.mention && { label: segment.mention.text.slice(1),
            content: <SummonExpression mention={segment.mention} filled={[]} /> }} />;
    case "handoff.v1":
      if ("refused" in segment) return <MentionRefusedLifecycleChip kind="handoff" text={segment.text}
        agentName={segment.agentName} ordinal={segment.ordinal} successor={segment.successor} notices={segment.refused} />;
      return "record" in segment
        ? <MentionContinuationChip record={segment.record} unavailable={scope?.launchStatusUnavailable}
          launch={handoffSuccessorLaunch(scope?.launches, segment.text)} />
        : <HandoffCard sourceName={segment.written.sourceName} sourceOrdinal={segment.written.sourceOrdinal}
          successorName={segment.written.successorName} successorText={segment.written.successorText}
          conditionFirst={segment.written.conditionFirst} tags={segment.written.tags}
          conditions={segment.written.conditions} sentAt={scope?.sentAt}
          launch={handoffSuccessorLaunch(scope?.launches, segment.text, segment.written.headText)}
          fillKey={scope?.sequence !== undefined ? `${scope.sequence}:${segment.text}` : undefined} />;
    case "launch.v1": {
      if (!segment.mention) {
        return segment.rejection ? <RecordedRejectionChip rejection={segment.rejection} scope={scope} /> : null;
      }
      /* The chip carries the whole `@` expression as written. Conditions the
         author typed are marked where they sit. What Jev and routing chose
         afterwards is drawn in the same highlight, after that text. The stored
         message is not edited: a quote, the CLI and the next Agent still read
         the original words. */
      const decision = parsePresentedRoutingDecision(segment.launch?.routingDecision ?? segment.rejection?.routingDecision);
      const filled = jevFilledTags(segment.mention, decision?.parameters,
        launchMachineLabel(decision, segment.mention.tags.machine));
      const fillKey = scope?.sequence !== undefined ? `${scope.sequence}:${segment.mention.start}` : undefined;
      const announcement = jevFilledAnnouncement(filled);
      // What the Hub said about any Run this summon started: a failed start, a fallback.
      const runIds = new Set([
        ...(segment.launch ? [segment.launch.runId] : []),
        ...(scope?.launches ?? []).filter(item => item.sourceMention === segment.text)
          .map(item => item.runId),
      ]);
      const notes = scope?.notices?.filter(notice => notice.runId && runIds.has(notice.runId));
      if (segment.launch) {
        const launchName = segment.launch.targetName || segment.launch.sourceMention?.replace(/^[@＠]/u, "") || "agent";
        const face = launchFace({ ...segment.launch, sourceMention: segment.launch.sourceMention || `@${launchName}` }, launchName);
        return <MentionInvocationChip label={segment.mention.text.replace(/^[@＠]/u, "")}
          labelContent={<SummonExpression mention={segment.mention} filled={filled} fillKey={fillKey} avatar={<MentionChipAvatar of={face} />} />}
          avatarInLabel announcement={announcement} notes={notes}
          launch={segment.launch} shared={false}
          boundOrdinal={segment.boundOrdinal}
          onRetry={scope?.onRetryLaunch}
          unavailable={scope?.launchStatusUnavailable} executions={scope?.executions ?? []} />;
      }
      if (segment.rejection) {
        const showAvatar = !mentionOnly(segment.rejection.code) && !isLaunchHintRejection(segment.rejection.code);
        const rejFace = showAvatar
          ? addressedAgentFace({
              name: segment.rejection.targetRef,
              address: segment.rejection.sourceMention,
              routingDecision: segment.rejection.routingDecision,
            })
          : undefined;
        return <RecordedRejectionChip rejection={segment.rejection}
          labelContent={<SummonExpression mention={segment.mention} filled={filled} fillKey={fillKey} avatar={rejFace ? <MentionChipAvatar of={rejFace} /> : undefined} />}
          avatarInLabel={showAvatar} announcement={announcement} scope={scope} />;
      }
      if (segment.reused) {
        const targetLabel = segment.reused.channelInstanceId
          ? `@${segment.reused.agentName}:${segment.reused.channelInstanceId}`
          : `@${segment.reused.agentName}`;
        const reusedFace: FaceOf = segment.reused.harness
          ? { kind: "agent", name: segment.reused.agentName, harness: segment.reused.harness }
          : addressedAgentFace({
              name: segment.reused.agentName,
              instanceId: segment.reused.instanceId,
              address: targetLabel,
            });
        const statusTitle = segment.reused.mode === "resting"
          ? `Waking ${targetLabel}`
          : `Reused ${targetLabel}`;
        return (
          <span
            className={MENTION_CHIP_BASE_CLASS}
            data-reused-instance={segment.reused.instanceId}
            data-reuse-mode={segment.reused.mode}
            title={`${segment.text} · ${statusTitle}`}
          >
            <span className={MENTION_CHIP_LABEL_CLASS}>
              <SummonExpression mention={segment.mention} filled={filled} fillKey={fillKey} avatar={<MentionChipAvatar of={reusedFace} />} />
              <span className="ml-1 opacity-70">→ {targetLabel}</span>
            </span>
          </span>
        );
      }
      const pendingFace = pendingSummonFace(segment.mention, mentionIndex);
      return <MentionSummonPending
        labelContent={<SummonExpression mention={segment.mention} filled={filled} fillKey={fillKey} avatar={<MentionChipAvatar of={pendingFace} />} />}
        avatarInLabel face={pendingFace} fillKey={fillKey}
        starting={starting && !segment.mention.error && segment.boundOrdinal === undefined} />;
    }
    case "stop.v1":
      return <MentionStopChip invocation={segment.invocation} receipts={segment.receipts}
        sentAt={scope?.sentAt} pending={scope?.stopReceiptsLoaded === false}
        unavailable={scope?.launchStatusUnavailable} notices={scope?.notices} />;
    case "turn-interrupt.v1":
      return <MentionTurnInterruptChip invocation={segment.invocation} sentAt={scope?.sentAt} notices={scope?.notices} />;
    case "runtime-control.v1":
      return <MentionControlChip invocation={segment.invocation} outcome={segment.outcome}
        notice={segment.notice} sentAt={scope?.sentAt} onRunCommand={scope?.onRunCommand}
        notes={scope?.notices?.filter(notice => !notice.controlOutcomes && notice.body)} />;
    case "norn-instance.v1":
      return scope?.nornDelivery && <NornInstanceInvocationChip delivery={scope.nornDelivery} executions={scope.executions}
        rejection={scope.rejections?.find(rejection => rejection.sourceMention === segment.text)} />;
    case "mention.v1":
      return <MentionReadChip target={segment.target} text={segment.text} token={segment.token} />;
    case "interrupt.v1": {
      const names = segment.interrupts
        .map((entry) => entry.channelInstanceId ? `@${entry.agentName}:${entry.channelInstanceId}` : `@${entry.agentName}`)
        .join(", ");
      const head = segment.text.replace(/^[@＠]/u, "").match(/^[^:\s]+/u)?.[0]?.toLowerCase() ?? "";
      const first = segment.interrupts[0];
      const interruptFace: FaceOf | undefined = (head ? mentionIndex?.byToken.get(head)?.face : undefined)
        ?? (head === "all" && segment.interrupts.length > 1
          ? { kind: "system", name: "all" }
          : first
            ? addressedAgentFace({ name: first.agentName, instanceId: first.instanceId, address: `@${first.agentName}` })
            : undefined);
      return (
        // A document reads the mention as text; the interrupt is provenance,
        // shown on hover, not a status painted into the prose.
        <span
          className={MENTION_CHIP_CLASS}
          data-interrupted="true"
          title={`${segment.text} · Interrupted ${names}`}
        >
          {interruptFace && <MentionChipAvatar of={interruptFace} />}
          <span className={MENTION_CHIP_LABEL_CLASS}>{segment.text}</span>
        </span>
      );
    }
    default:
      // A contract this client does not know stays the text it was written as.
      return <PageReferenceRichText text={(segment as { text: string }).text} />;
  }
}

/**
 * A summon drawn as the author wrote it, one highlight per condition, plus
 * the parameters Jev and routing filled after sending.
 *
 * Every character of the author's summon comes from the message: the grammar
 * reports where each `key:value` sits, and this only wraps those spans.
 * Nothing there is reordered, relabelled or left out, so a quote, the CLI and
 * the next Agent still read the original words. Filled choices are drawn after
 * that text, in summon order. They are a display of the decision, not an edit
 * of the message. Jev's choices and routing's Machine use the same grammar.
 *
 * A condition never breaks between its key and its value — `harness:` stranded
 * at the end of a line is the same phrase read twice — and the spaces between
 * conditions stay the break opportunities.
 */
function SummonExpression({ mention, filled, fillKey, avatar }: {
  mention: AutoLaunchMention; filled: readonly JevFilledTag[]; fillKey?: string; avatar?: ReactNode;
}) {
  const slice = (from: number, to: number) => mention.text.slice(from - mention.start, to - mention.start);
  const parts: ReactNode[] = [];
  let cursor = mention.start;
  let avatarPlaced = !avatar;
  const pushPlain = (key: string, text: string) => {
    if (!text) return;
    if (!avatarPlaced) {
      avatarPlaced = true;
      const split = text.match(/^(\S+)([\s\S]*)$/u);
      if (split) {
        parts.push(<Fragment key={key}><span className="whitespace-nowrap">{avatar}{split[1]}</span>{split[2]}</Fragment>);
        return;
      }
      parts.push(<Fragment key={key}>{avatar}{text}</Fragment>);
      return;
    }
    parts.push(<Fragment key={key}>{text}</Fragment>);
  };
  for (const condition of mention.conditions) {
    if (condition.start > cursor) pushPlain(`gap-${cursor}`, slice(cursor, condition.start));
    const keySlice = slice(condition.start, condition.valueStart);
    const valSlice = slice(condition.valueStart, condition.end);
    if (!avatarPlaced) {
      avatarPlaced = true;
      parts.push(<span key={condition.start} className="whitespace-nowrap">
        {avatar}
        <span className={SUMMON_CONDITION_CLASS}>
          <span className={SUMMON_CONDITION_KEY_CLASS}>{keySlice}</span>
          {valSlice}
        </span>
      </span>);
    } else {
      parts.push(<span key={condition.start} className={SUMMON_CONDITION_CLASS}>
        <span className={SUMMON_CONDITION_KEY_CLASS}>{keySlice}</span>
        {valSlice}
      </span>);
    }
    cursor = condition.end;
  }
  pushPlain("tail", slice(cursor, mention.end));
  if (!avatarPlaced) parts.unshift(<Fragment key="lead-avatar">{avatar}</Fragment>);
  if (filled.length) parts.push(
    <span key="jev-filled" className="app-summon-fill"><JevFilledTagSpans tags={filled} fillKey={fillKey} /></span>,
  );
  return <>{parts}</>;
}

export function MentionReadChip({
  target,
  text,
  token,
}: {
  target: MentionReadTarget;
  text: string;
  /** The address that resolved this mention; the label shows the name instead. */
  token?: string;
}) {
  const channelScope = useContext(MentionReceiptContext);
  const messageScope = useContext(MessageScopeContext);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const receiptRef = useRef<HTMLSpanElement | null>(null);
  const resolution = mentionReadResolution({
    target,
    messageSequence: messageScope?.sequence,
    memberReadSequences: channelScope?.memberReadSequences,
    serverStatuses: messageScope?.statuses,
  });
  const mentionsViewer = Boolean(
    channelScope?.currentUserIdentityId &&
    channelScope.currentUserIdentityId === target.subjectId
  );
  const label = mentionChipLabel(text, target.label, token);
  const interrupted = mentionInterruptMatches(text, target, messageScope?.interrupts);
  const wasInterrupted = interrupted.length > 0;
  // The existing unread receipt is the delivery indicator; it only adds why
  // this one will not be read until the machine comes back.
  const machineOffline = resolution.state === "unread" &&
    channelScope?.machineOfflineSubjectIds?.has(target.subjectId) === true;
  const stateCopy = mentionReadStateCopy(resolution.state, machineOffline);

  useEffect(() => {
    if (!receiptOpen) return;
    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (!receiptRef.current?.contains(event.target as Node)) setReceiptOpen(false);
    };
    return listenForOverlayDismissal(closeOnOutsidePointer, () => setReceiptOpen(false));
  }, [receiptOpen]);

  return (
    <span
      ref={receiptRef}
      className={cn(
        MENTION_CHIP_CLASS,
        "relative",
        mentionsViewer && MENTION_CHIP_SELF_CLASS
      )}
      data-read-state={resolution.state}
      {...(wasInterrupted ? { "data-interrupted": "true" } : {})}
      title={wasInterrupted ? `${label} · Interrupted · ${stateCopy}` : `${label} · ${stateCopy}`}
    >
      <button
        type="button"
        className="app-mention-chip-receipt-button inline cursor-pointer border-0 bg-transparent p-0 font-inherit text-inherit focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
        data-read-state={resolution.state}
        {...(machineOffline ? { "data-machine-offline": "true" } : {})}
        aria-label={`${label}: ${stateCopy}`}
        aria-expanded={receiptOpen}
        aria-haspopup="dialog"
        title={stateCopy}
        onClick={(event) => {
          event.stopPropagation();
          setReceiptOpen((current) => !current);
        }}
      >
        <span className={MENTION_CHIP_LABEL_CLASS}>
          <span className="whitespace-nowrap"><MentionChipAvatar of={target.face} />@{label}</span>
        </span>
      </button>
      {receiptOpen && (
        <span
          role="dialog"
          aria-label={`Read receipt for ${label}`}
          data-testid="mention-read-receipt"
          className="app-mention-chip-receipt-popover absolute left-0 top-[calc(100%+0.35rem)] z-20 flex min-w-[9.5rem] items-center justify-between gap-3 px-[0.55rem] py-[0.45rem] border border-border rounded-[0.45rem] bg-popover text-popover-foreground shadow-[0_0.55rem_1.2rem_color-mix(in_oklab,var(--foreground)_16%,transparent)] text-[0.75rem] leading-[1.2] whitespace-nowrap"
        >
          <span className="app-mention-chip-receipt-name max-w-[8rem] overflow-hidden font-bold text-ellipsis">@{label}</span>
          {wasInterrupted && (
            <span className={statusInkClass("attention", "font-bold")}>Interrupted current turn</span>
          )}
          <span className="app-mention-chip-receipt-state flex-none font-extrabold text-[oklch(0.54_0.12_235)] data-[read-state=unread]:text-[oklch(0.54_0.1_82)] data-[read-state=unknown]:text-muted-foreground" data-read-state={resolution.state}>
            {stateCopy}
          </span>
        </span>
      )}
    </span>
  );
}

/**
 * A connector command, highlighted whole like the `@` it is: the connector's
 * mark, then the command and its arguments exactly as written, with the
 * target marked where it sits, the way a summon's conditions are. Its result
 * is the connector's reply.
 */
/** A connector command as written: `@provider:action:` with clean typographic hierarchy for target and arguments. */
export function ConnectorCommandLabel({ invocation, text, showIcon = false }: {
  invocation: ConnectorInvocation;
  text: string;
  /** Glues the App mark to the opening `@` so narrow mobile widths never leave an orphan icon line. */
  showIcon?: boolean;
}) {
  const at = (offset: number) => Math.min(text.length, offset - invocation.start);
  const target = invocation.target;
  const prefix = text.slice(0, at(target?.start ?? invocation.commandEnd));
  const leadChar = showIcon && prefix.length > 0 ? prefix.slice(0, 1) : "";
  const restPrefix = showIcon && prefix.length > 0 ? prefix.slice(1) : prefix;
  return <>
    {showIcon ? (
      <span className="whitespace-nowrap">
        <MentionChipAvatar of={{ kind: "app", id: invocation.provider, name: invocation.provider }} />
        {leadChar ? <span className="app-connector-command-prefix font-medium opacity-75">{leadChar}</span> : null}
      </span>
    ) : null}
    {restPrefix ? <span className="app-connector-command-prefix font-medium opacity-75">{restPrefix}</span> : null}
    {target ? <span className="app-connector-command-target font-semibold">{text.slice(at(target.start), at(target.end))}</span> : null}
    {at(invocation.commandEnd) < text.length
      ? <span className="app-connector-command-arguments font-normal opacity-80">{text.slice(at(invocation.commandEnd))}</span> : null}
  </>;
}

export function ConnectorCommandChip({ invocation, text }: { invocation: ConnectorInvocation; text: string }) {
  return (
    <span className={`${MENTION_CHIP_CLASS} app-connector-command-chip`} data-connector={invocation.provider}>
      <span className={MENTION_CHIP_LABEL_CLASS}><ConnectorCommandLabel invocation={invocation} text={text} showIcon /></span>
    </span>
  );
}

export function mentionReadStateCopy(state: "read" | "unread" | "unknown", machineOffline = false): string {
  if (state === "read") return "Read";
  if (state === "unread") return machineOffline ? "Unread · machine offline" : "Unread";
  return "Unknown";
}

