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
import { createContext, Fragment, memo, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import type { CommandNotice } from "./command-notices";
import { parseAgentInterruptInvocation, parseAgentStopInvocation, type AgentControlInvocation, type ChannelMentionReadStatus, type CommandResultInterrupt, type ConnectorInvocation, type SerializedAgentLaunch, type SerializedAgentInvocationRejection, type SerializedAgentStop } from "@xmatrix/protocol";
import {
  MENTION_CHIP_AVATAR_CLASS,
  MENTION_CHIP_AVATAR_FACE_CLASS,
  MENTION_CHIP_CLASS,
  MENTION_CHIP_LABEL_CLASS,
  MENTION_CHIP_SELF_CLASS,
  MentionChipFace,
  SUMMON_CONDITION_CLASS,
} from "./mention-chip-face";
import {
  mentionChipLabel,
  mentionInterruptMatches,
  mentionReadResolution,
  splitMentionSegments,
  withInvocationMentionTargets,
  withWrittenInvocationTargets,
  type MentionReadIndex,
  type MentionReadTarget,
} from "./mention-read-state";
import { cn } from "@/lib/utils";
import { statusInkClass } from "@/components/ui/status-tone";
import { MentionInvocationChip, MentionInvocationRejectionChip, MentionContinuationChip, InvocationPopoverGroup,
  MentionOnlyChip, MentionLaunchHintChip, MentionStopChip, MentionTurnInterruptChip, MentionSummonPending, MentionControlChip,
  MentionRefusedLifecycleChip } from "./mention-invocation-chip";
import { mentionOnly, summonStartingUntil } from "./summon-start";
import { handoffSuccessorLaunch, matchMessageLaunches, segmentMessageInteraction, type InteractionSegment, type MessageLaunchMatches } from "./mention-invocation-state";
import { HandoffCard } from "./handoff-arrow";
import { type AutoLaunchMention, isLaunchHintRejection, isMentionAddressStart, isOperationalMentionStart, nonOperationalMentionRanges, parsePresentedRoutingDecision, type NonOperationalMentionRange } from "@xmatrix/protocol";
import { jevFilledAnnouncement, jevFilledTags, launchMachineLabel, type JevFilledTag } from "./jev-filled-tags";
import { JevFilledTagSpans } from "./jev-filled-tag-spans";
import { PageReferenceRichText } from "./page-reference-chip";
import { NornInstanceInvocationChip, type NornInstanceDelivery } from "./norn-instance-invocation-chip";
import { mentionSourceAbsoluteOffsets } from "./mention-source-offsets";
export { mentionSourceAbsoluteOffsets } from "./mention-source-offsets";

export type MentionReadChannelScope = {
  index: MentionReadIndex | null;
  /** Absent when the Channel payload cannot report member read state. */
  memberReadSequences?: Record<string, number>;
  currentUserIdentityId?: string;
  /** Subjects on an unreachable machine; their unread mentions say so. */
  machineOfflineSubjectIds?: ReadonlySet<string>;
};

export type MentionReadMessageScope = {
  sequence?: number;
  launches?: readonly SerializedAgentLaunch[];
  /** Receipts for this message's stop command. Present only when this message is allowed to show one. */
  stops?: readonly SerializedAgentStop[];
  /** False while the invocation query has not answered. Absent hides the stop chip. */
  stopReceiptsLoaded?: boolean;
  rejections?: readonly SerializedAgentInvocationRejection[];
  /** The model and effort statements this message is. Absent on a quote of it. */
  controls?: readonly AgentControlInvocation[];
  /** Hub receipts for this message's command, drawn on it instead of as rows. */
  notices?: readonly CommandNotice[];
  /** Live Instances whose running turn this message's `@` interrupted. */
  interrupts?: readonly CommandResultInterrupt[];
  continuations?: readonly import("@xmatrix/protocol").SerializedAgentContinuation[];
  executions?: readonly import("@xmatrix/protocol").SerializedAgentMessageExecution[];
  nornDelivery?: NornInstanceDelivery;
  sourceBody?: string;
  nonOperationalRanges?: readonly NonOperationalMentionRange[];
  launchStatusUnavailable?: boolean;
  onRetryLaunch?: (launch: SerializedAgentLaunch) => Promise<void>;
  /** Present only for the message's author: start a summon its send only mentioned. */
  onLaunchAnyway?: (sourceMention: string) => Promise<void>;
  /** Present only for the message's author: send the next step of a refused command. */
  onRunCommand?: (body: string) => Promise<void>;
  /** When the message was sent, so a fresh summon can show it starting. */
  sentAt?: string;
  statuses?: readonly ChannelMentionReadStatus[];
};

/** True while a just-sent summon is within its starting window; flips off on its own. */
function useSummonStarting(sentAt: string | undefined): boolean {
  const [now, setNow] = useState(() => Date.now());
  const until = summonStartingUntil(sentAt, now);
  useEffect(() => {
    if (until === undefined) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.max(0, until - Date.now()) + 50);
    return () => clearTimeout(timer);
  }, [until]);
  return until !== undefined;
}

function RecordedRejectionChip({ rejection, labelContent, announcement, scope }: {
  rejection: SerializedAgentInvocationRejection; labelContent?: ReactNode; announcement?: string; scope: MentionReadMessageScope | null;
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
  return <MentionInvocationRejectionChip rejection={rejection} labelContent={labelContent} announcement={announcement} unavailable={scope?.launchStatusUnavailable} />;
}

/* The Channel scope reaches its readers in two parts. Every text run of every
   message reads who a written name is; only a mention's chip reads the cursors
   that say whether it was read. A cursor moves with each read and each
   presence report, and must not run all the text again. */
const MentionIndexContext = createContext<MentionReadIndex | null>(null);
const MentionReceiptContext = createContext<Omit<MentionReadChannelScope, "index"> | null>(null);
type ResolvedMentionReadMessageScope = MentionReadMessageScope & {
  launchMatches?: MessageLaunchMatches;
};

const MessageScopeContext = createContext<ResolvedMentionReadMessageScope | null>(null);
const OperationalMentionContext = createContext(true);

export function useMentionReadIndex(): MentionReadIndex | null {
  return useContext(MentionIndexContext);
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
}: {
  scope: MentionReadMessageScope;
  children: ReactNode;
}) {
  const launchMatches = useMemo(() => {
    const source = scope.sourceBody;
    const launches = scope.launches ?? [];
    const rejections = scope.rejections ?? [];
    if (!source || (!launches.length && !rejections.length) || !/[@＠]/u.test(source)) {
      return undefined;
    }
    const ranges = scope.nonOperationalRanges ?? nonOperationalMentionRanges(source);
    return matchMessageLaunches(
      source,
      launches,
      rejections,
      (start) => isMentionAddressStart(source, start) && isOperationalMentionStart(start, ranges),
    );
  }, [scope.sourceBody, scope.launches, scope.rejections, scope.nonOperationalRanges]);
  const value = useMemo<ResolvedMentionReadMessageScope>(
    () => (launchMatches ? { ...scope, launchMatches } : scope),
    [scope, launchMatches],
  );
  return <MessageScopeContext.Provider value={value}>{children}</MessageScopeContext.Provider>;
}

/**
 * Replace resolved mentions inside plain-text children with read-state chips.
 * Only direct string children are rewritten: text nested in code spans, links,
 * or other markdown elements keeps whatever the author wrote.
 */
type SourcePosition = { start: number; end: number };
type MarkdownSourceNode = { children?: readonly { type: string; value?: unknown;
  position?: { start: { offset?: number }; end: { offset?: number } } }[] };

const INTERACTIVE_TEXT_TRIGGER = /[@＠/:]/u;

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

export function renderMentionChildren(children: ReactNode, node?: MarkdownSourceNode): ReactNode {
  let cursor = 0;
  const render = (text: string, key?: number) => {
    if (!INTERACTIVE_TEXT_TRIGGER.test(text)) return text;
    let sourcePosition: SourcePosition | null | undefined;
    if (node) {
      const index = node.children?.findIndex((child, index) => index >= cursor && child.type === "text" && child.value === text) ?? -1;
      const position = index >= 0 ? node.children?.[index]?.position : undefined;
      if (index >= 0) cursor = index + 1;
      sourcePosition = typeof position?.start.offset === "number" && typeof position.end.offset === "number"
        ? { start: position.start.offset, end: position.end.offset } : null;
    }
    return <MentionRichText key={key} text={text} sourcePosition={sourcePosition} />;
  };
  if (typeof children === "string") return render(children);
  if (!Array.isArray(children)) return children;
  return children.map((child, index) => typeof child === "string" ? render(child, index) : child);
}

export const MentionRichText = memo(function MentionRichText({ text, rawMarkdown = false, sourcePosition }: {
  text: string; rawMarkdown?: boolean; sourcePosition?: SourcePosition | null;
}) {
  const operational = useContext(OperationalMentionContext);
  const scope = useContext(MessageScopeContext);
  const chunkBaseOffset = useContext(MarkdownSourceBaseOffsetContext);
  const { allowed, sourceOffset } = useMemo(() => {
    if (rawMarkdown) {
      const ranges = /[@＠]/u.test(text) ? nonOperationalMentionRanges(text) : [];
      return {
        allowed: (start: number) => isMentionAddressStart(text, start) && isOperationalMentionStart(start, ranges),
        sourceOffset: undefined,
      };
    }
    if (sourcePosition === undefined) return { allowed: () => true, sourceOffset: undefined };
    if (!sourcePosition || !scope?.sourceBody) return { allowed: () => false, sourceOffset: undefined };
    const source = scope.sourceBody;
    const positions = mentionSourceAbsoluteOffsets(source, sourcePosition, text, chunkBaseOffset);
    const ranges = scope.nonOperationalRanges ?? nonOperationalMentionRanges(source);
    const toSourceOffset = (start: number) => positions?.get(start);
    return {
      allowed: (start: number) => {
        const absolute = toSourceOffset(start);
        return absolute !== undefined && isMentionAddressStart(source, absolute) && isOperationalMentionStart(absolute, ranges);
      },
      sourceOffset: toSourceOffset,
    };
  }, [rawMarkdown, text, sourcePosition, chunkBaseOffset, scope?.sourceBody, scope?.nonOperationalRanges]);
  const base = useContext(MentionIndexContext);
  const hasAt = /[@＠]/u.test(text);
  const starting = useSummonStarting(hasAt && !scope?.launchStatusUnavailable ? scope?.sentAt : undefined);
  const segments = useMemo(() => {
    const launches = scope?.launches ?? [];
    const index = base || launches.length
      ? (run: string) => withWrittenInvocationTargets(withInvocationMentionTargets(
        base ?? { tokens: [], byToken: new Map() }, launches), run)
      : null;
    const stopInvocation = scope?.stopReceiptsLoaded !== undefined && scope.sourceBody
      ? parseAgentStopInvocation(scope.sourceBody) : undefined;
    // Imperative :stop / /stop commands are retired; only render historical stop chips
    // when recorded receipts or a settled stop outcome notice exist for that message.
    const hasStopEvidence = (scope?.stops?.length ?? 0) > 0 || Boolean(scope?.notices?.some(n => n.stopOutcome));
    const stop = stopInvocation && hasStopEvidence ? { invocation: stopInvocation, receipts: scope?.stops ?? [] } : undefined;
    const rawTurnInterrupt = scope?.sentAt && scope.sourceBody
      ? parseAgentInterruptInvocation(scope.sourceBody) : undefined;
    const hasInterruptEvidence = Boolean(scope?.notices?.some(n => n.turnInterruptOutcomes?.length || n.body));
    const turnInterrupt = rawTurnInterrupt && hasInterruptEvidence ? rawTurnInterrupt : undefined;
    return segmentMessageInteraction<MentionReadTarget>(text, {
      continuations: scope?.continuations, rejections: scope?.rejections, launches,
      ...(sourceOffset && scope?.launchMatches ? { launchMatches: scope.launchMatches, sourceOffset } : {}),
      ...(stop ? { stop } : {}),
      ...(turnInterrupt ? { turnInterrupt } : {}),
      ...(scope?.controls ? { controls: scope.controls } : {}),
      ...(scope?.notices ? { notices: scope.notices } : {}),
      ...(scope?.interrupts?.length ? { interrupts: scope.interrupts } : {}),
      launchStatusUnavailable: scope?.launchStatusUnavailable,
      nornInstanceAddress: scope?.nornDelivery?.address,
      mentions: run => splitMentionSegments(run, index ? index(run) : null),
    }, allowed);
  }, [text, allowed, sourceOffset, base, scope?.continuations, scope?.rejections, scope?.launches, scope?.launchMatches,
    scope?.stops, scope?.stopReceiptsLoaded, scope?.controls, scope?.notices, scope?.interrupts, scope?.sourceBody, scope?.sentAt,
    scope?.launchStatusUnavailable, scope?.nornDelivery?.address]);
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

/**
 * Each presentation contract maps to the component that already draws it;
 * the protocol chooses the contract, never the markup. A text run with no
 * interaction keeps the page-reference rendering every plain run gets.
 */
function InteractionSegmentView({ segment, scope, starting }: {
  segment: InteractionSegment<MentionReadTarget>; scope: MentionReadMessageScope | null; starting: boolean;
}) {
  switch (segment.presentationRef) {
    case null:
      return <PageReferenceRichText text={segment.text} />;
    case "reborn.v1":
      return "refused" in segment
        ? <MentionRefusedLifecycleChip kind="reborn" text={segment.text} agentName={segment.agentName}
          ordinal={segment.ordinal} notices={segment.refused} />
        : <MentionContinuationChip record={segment.record} unavailable={scope?.launchStatusUnavailable} />;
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
      const expression = <SummonExpression mention={segment.mention} filled={filled} fillKey={fillKey} />;
      const announcement = jevFilledAnnouncement(filled);
      // What the Hub said about any Run this summon started: a failed start, a fallback.
      const runIds = new Set([
        ...(segment.launch ? [segment.launch.runId] : []),
        ...(scope?.launches ?? []).filter(item => item.sourceMention === segment.mention!.text)
          .map(item => item.runId),
      ]);
      const notes = scope?.notices?.filter(notice => notice.runId && runIds.has(notice.runId));
      return segment.launch
        ? <MentionInvocationChip label={segment.mention.text.replace(/^[@＠]/u, "")} labelContent={expression}
          announcement={announcement} notes={notes}
          launch={segment.launch} shared={false}
          boundOrdinal={segment.boundOrdinal}
          onRetry={scope?.onRetryLaunch}
          unavailable={scope?.launchStatusUnavailable} executions={scope?.executions ?? []} />
        : segment.rejection ? <RecordedRejectionChip rejection={segment.rejection} labelContent={expression} announcement={announcement} scope={scope} />
        : <MentionSummonPending labelContent={expression} fillKey={fillKey}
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
      return (
        // A document reads the mention as text; the interrupt is provenance,
        // shown on hover, not a status painted into the prose.
        <span
          className={MENTION_CHIP_CLASS}
          data-interrupted="true"
          title={`${segment.text} · Interrupted ${names}`}
        >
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
function SummonExpression({ mention, filled, fillKey }: {
  mention: AutoLaunchMention; filled: readonly JevFilledTag[]; fillKey?: string;
}) {
  const slice = (from: number, to: number) => mention.text.slice(from - mention.start, to - mention.start);
  const parts: ReactNode[] = [];
  let cursor = mention.start;
  for (const condition of mention.conditions) {
    if (condition.start > cursor) parts.push(<Fragment key={`gap-${cursor}`}>{slice(cursor, condition.start)}</Fragment>);
    parts.push(<span key={condition.start} className={SUMMON_CONDITION_CLASS}>
      {slice(condition.start, condition.valueStart)}
      {slice(condition.valueStart, condition.end)}
    </span>);
    cursor = condition.end;
  }
  parts.push(<Fragment key="tail">{slice(cursor, mention.end)}</Fragment>);
  if (filled.length) parts.push(<JevFilledTagSpans key="jev-filled" tags={filled} fillKey={fillKey} />);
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
        <span className={MENTION_CHIP_LABEL_CLASS}>@{label}</span>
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
/** A connector command as written: `@provider:action:` with its target marked, then its arguments. */
export function ConnectorCommandLabel({ invocation, text }: { invocation: ConnectorInvocation; text: string }) {
  const at = (offset: number) => Math.min(text.length, offset - invocation.start);
  const target = invocation.target;
  return <>
    {text.slice(0, at(target?.start ?? invocation.commandEnd))}
    {target ? <span className={SUMMON_CONDITION_CLASS}>{text.slice(at(target.start), at(target.end))}</span> : null}
    {at(invocation.commandEnd) < text.length
      ? <span className="app-connector-command-arguments font-normal">{text.slice(at(invocation.commandEnd))}</span> : null}
  </>;
}

export function ConnectorCommandChip({ invocation, text }: { invocation: ConnectorInvocation; text: string }) {
  return (
    <span className={`${MENTION_CHIP_CLASS} app-connector-command-chip`} data-connector={invocation.provider}>
      <span className={MENTION_CHIP_AVATAR_CLASS} aria-hidden="true">
        <span className={MENTION_CHIP_AVATAR_FACE_CLASS}>
          <MentionChipFace of={{ kind: "app", id: invocation.provider, name: invocation.provider }} />
        </span>
      </span>
      <span className={MENTION_CHIP_LABEL_CLASS}><ConnectorCommandLabel invocation={invocation} text={text} /></span>
    </span>
  );
}

export function mentionReadStateCopy(state: "read" | "unread" | "unknown", machineOffline = false): string {
  if (state === "read") return "Read";
  if (state === "unread") return machineOffline ? "Unread · machine offline" : "Unread";
  return "Unknown";
}

