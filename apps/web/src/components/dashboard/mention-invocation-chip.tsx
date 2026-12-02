"use client";

import { AnimatedIcon } from "@/components/ui/animated-icon";

import { createContext, Fragment, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode, type Dispatch, type SetStateAction } from "react";
import { Popover } from "@base-ui/react/popover";
import { LiquidGlassCard } from "@/components/ui/material-surfaces";
import { statusInkClass } from "@/components/ui/status-tone";
import { cn } from "@/lib/utils";
import { Check, CircleHelp, Clock3, LoaderCircle, TriangleAlert, X, Zap } from "lucide-react";
import { launchRejectionCause, lifecycleRefusalCode, lifecycleRefusalWords, rejectionCause, STARTUP_FAILURES, startupFailureWords, type FaceOf, type LifecycleKind } from "@xmatrix/protocol";
import { noteJevReading } from "./jev-filled-tags";
import type { AgentControlInvocation, AgentControlOutcomeRecord, AgentInterruptInvocation, AgentStopInvocation, LaunchParameterEvidence, SerializedAgentMessageExecution, SerializedAgentStop, AgentLaunchActivity, SerializedAgentContinuation, SerializedAgentInvocationRejection, SerializedAgentLaunch } from "@xmatrix/protocol";
import { summonView, instanceCallView, invocationChipStatus, addressedAgentFace, continuationFaces, launchFace, operationFailureStageLabel, continuationView, handoffView, stopView, STOP_RECEIPT_PENDING_MS, turnInterruptView, TURN_INTERRUPT_RECEIPT_PENDING_MS, controlView, controlNextStep, CONTROL_RECEIPT_PENDING_MS, lifecycleRefusalView, type InvocationView, type InvocationStep } from "./mention-invocation-state";
import type { CommandNotice } from "./command-notices";
import { MentionChipFace } from "./mention-chip-face";
import { formatZonedDateTime } from "./time-display";
import { JevDecisionFiles, JevDecisionSection, useJevDecisions } from "./summon-decision-records";
import { MentionReplyRecovery } from "./mention-reply-recovery";
import { parsePresentedRoutingDecision, RoutingDecisionBoard, routingSelectionNote } from "./routing-decision-board";
import { HandoffArrowLabel, writtenHandoffSuccessor } from "./handoff-arrow";
import { useAppPortalContainer } from "./app-portal-container";
import { useNow } from "./agent-work-intent";
import { useReaderLocale } from "@/lib/onboarding-locale";
import { PROBLEM_COPY } from "@/lib/problem-copy";

const InvocationPopoverContext = createContext<{
  openId: string | null; setOpenId: Dispatch<SetStateAction<string | null>>;
} | null>(null);

export function InvocationPopoverGroup({ children }: { children: ReactNode }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const value = useMemo(() => ({ openId, setOpenId }), [openId]);
  return <InvocationPopoverContext.Provider value={value}>{children}</InvocationPopoverContext.Provider>;
}

function InvocationRuntimeDetails({ activity, view, unavailable }: {
  activity?: AgentLaunchActivity; view: InvocationView; unavailable?: boolean;
}) {
  return <>
    {activity?.operationFailure?.originStage && activity.operationFailure.originStage !== activity.operationFailure.stage &&
      <p className="app-invocation-description">Origin: {operationFailureStageLabel(activity.operationFailure.originStage)}.</p>}
    {activity?.connectionRetry && <p className="app-invocation-description">
      {activity.connectionRetry.kind === "channel_join" ? "Channel join retries"
        : activity.connectionRetry.kind === "credential_refresh" ? "Credential refresh retries" : "Connection retries"}: {activity.connectionRetry.attempt}.
      {activity.connectionRetry.nextAttemptAt && !view.terminal && !unavailable && !activity.evidenceStale && <> Next attempt scheduled for {formatZonedDateTime(activity.connectionRetry.nextAttemptAt)}.</>}
    </p>}
    {activity?.observedAt && <p className="app-invocation-description">Machine evidence updated {formatZonedDateTime(activity.observedAt)}.</p>}
  </>;
}

function RepositoryBaselineDetails({ baseline }: { baseline: NonNullable<AgentLaunchActivity["repositoryBaseline"]> }) {
  return <div className="app-invocation-description">
    <p>Checkout base: <code>{baseline.baseRef} @ {baseline.baseOid}</code></p>
    <p>{baseline.confirmedAt ? `Confirmed ${baseline.confirmedAt} (UTC).` : "Original confirmation time unavailable."}</p>
    {baseline.historyRewritten === true && <p>The previous tip of this same remote branch was replaced or rolled back.</p>}
    {baseline.remote && <p>Remote snapshot: <code>{baseline.remote.baseRef} @ {baseline.remote.baseOid}</code><br />
      Confirmed {baseline.remote.confirmedAt} (UTC).</p>}
    {baseline.relationship === "diverged" && <p>The recorded base is outside the confirmed remote history. The checkout was preserved.</p>}
    {baseline.relationship === "ancestor" && <p>The recorded base is an ancestor of this remote snapshot.</p>}
    {baseline.relationship === "unknown" && <p>Could not confirm whether the recorded base belongs to the current remote history.</p>}
  </div>;
}

export function MentionContinuationChip({ record, unavailable, launch }: {
  record: SerializedAgentContinuation; unavailable?: boolean;
  /** The successor's launch on a handoff, whose picks the card keeps showing. */
  launch?: SerializedAgentLaunch;
}) {
  const view = continuationView(record, unavailable);
  const label = record.sourceName + record.sourceMention.slice(record.sourceName.length + 1);
  const handoff = record.kind === "handoff";
  const faces = continuationFaces(record);
  const written = handoff ? writtenHandoffSuccessor(record.sourceMention, launch) : {};
  return <InvocationChip label={label} name={record.sourceName}
    variant={handoff ? "handoff" : undefined}
    labelContent={handoff ? <HandoffArrowLabel sourceName={record.sourceName} sourceOrdinal={record.sourceOrdinal}
      sourceFace={faces.source} successorName={record.targetName} successorLabel={written.label} successorFace={faces.successor}
      view={handoffView(record, { auto: false, fresh: false, unavailable })} filled={written.filled} /> : undefined}
    destinationName={record.kind === "handoff" ? record.targetName : undefined}
    face={faces.successor}
    sourceAddress={record.sourceMention} view={view}
    errorCode={record.activity?.errorCode || record.reborn?.errorCode} diagnosticId={record.activity?.diagnosticId}
    subtitle={`${record.kind === "reborn" ? "Restart" : `Handoff to @${record.targetName}`} · ${record.activity?.hostName || "Selected machine"}`}
    details={<>
      <InvocationRuntimeDetails activity={view.terminal ? undefined : record.activity} view={view} unavailable={unavailable} />
      {record.activity?.repositoryBaseline && <RepositoryBaselineDetails baseline={record.activity.repositoryBaseline} />}
      <code>Successor: {record.runId}</code><code>Predecessor: {record.sourceRunId}</code>
    </>} />;
}

export function MentionInvocationChip({ label, labelContent, announcement, launch, shared, unavailable, onRetry, executions = [], notes }: {
  label: string;
  /** The address drawn with its own parts marked up; `label` still carries the plain text. */
  labelContent?: ReactNode;
  /** Parameters Jev filled, spoken with the address. The stored message is unchanged. */
  announcement?: string;
  launch: SerializedAgentLaunch; shared: boolean;
  executions?: readonly SerializedAgentMessageExecution[];
  unavailable?: boolean; onRetry?: (launch: SerializedAgentLaunch) => Promise<void>;
  /** What the Hub said about this summon's Runs, recorded on its message. */
  notes?: readonly CommandNotice[];
}) {
  const decision = parsePresentedRoutingDecision(launch.routingDecision);
  const summon = summonView(launch, executions, unavailable);
  const selection = routingSelectionNote(decision);
  const lead = summon.steps.findIndex(step => step.label === "Environment selected");
  const view = { ...summon, steps: summon.steps.map((step, index) => index === lead && selection ? { ...step, note: selection } : step) };
  const activity = launch.activity;
  const execution = executions.find(record => record.executionId === view.executionId && record.runId === launch.runId);
  const face = launchFace({ ...launch, sourceMention: launch.sourceMention || `@${label}` }, launch.targetName || label);
  return <InvocationChip label={label} labelContent={labelContent} announcement={announcement} name={launch.targetName || label} face={face}
    view={view} sourceAddress={launch.sourceMention || `@${label}`}
    subtitle={launch.activity?.hostName || "Selected machine"}
    invocationId={launch.launchId} errorCode={activity?.errorCode || launch.errorCode}
    diagnosticId={activity?.diagnosticId}
    onRetry={launch.state === "failed" && launch.retryable && onRetry && !unavailable ? () => onRetry(launch) : undefined}
    context={<>
      {shared && <p className="app-invocation-description">This mention shares the first invocation of this agent and lifecycle in this message.</p>}
      {execution && !unavailable && <MentionReplyRecovery key={execution.id} execution={execution} />}
      {notes?.length ? <NoticeLines notices={notes} agent={`@${launch.targetName || label}`} /> : null}
    </>}
    jev={{ channelId: launch.channelId, messageId: launch.sourceMessageId, sourceMention: launch.sourceMention || `@${label}`,
      ...(decision?.parameters ? { parameters: decision.parameters } : {}) }}
    details={<>
      {decision && <RoutingDecisionBoard decision={decision} evidenceOnly />}
      <InvocationRuntimeDetails activity={view.terminal ? undefined : activity} view={view} unavailable={unavailable} />
      {activity?.repositoryBaseline && <RepositoryBaselineDetails baseline={activity.repositoryBaseline} />}
      {launch.attempt > 0 && <p className="app-invocation-description">Command delivery retries: {launch.attempt}</p>}
    </>} />;
}

export function MentionInvocationRejectionChip({ rejection, unavailable, labelContent, announcement }: {
  rejection: SerializedAgentInvocationRejection; unavailable?: boolean; labelContent?: ReactNode; announcement?: string;
}) {
  const decision = parsePresentedRoutingDecision(rejection.routingDecision);
  const ordinal = rejection.invocationId.split(":").at(-1);
  const decisionInvocationId = rejection.code === "routing_parameter_selection_failed" && ordinal !== undefined
    ? `auto:${rejection.sourceMessageId}:${ordinal}` : undefined;
  // English keeps the Hub's own sentence, which names machines and versions; another language words the code.
  const locale = useReaderLocale();
  const cause = locale === "en" ? rejectionCause(rejection.message)
    : launchRejectionCause(rejection.code, locale) ?? rejectionCause(rejection.message);
  return <InvocationChip label={rejection.sourceMention.replace(/^[@＠]/u, "")} name={rejection.targetRef}
    labelContent={labelContent} announcement={announcement} sourceAddress={rejection.sourceMention}
    face={addressedAgentFace({ name: rejection.targetRef, address: rejection.sourceMention,
      routingDecision: rejection.routingDecision })}
    subtitle={rejection.code === "registration_daemon_offline" ? "This machine is offline"
      : rejection.code.startsWith("routing_") ? "Rejected before launch allocation" : "No new process was started"}
    invocationId={rejection.invocationId} errorCode={rejection.code}
    jev={{ channelId: rejection.channelId, messageId: rejection.sourceMessageId, sourceMention: rejection.sourceMention,
      invocationId: decisionInvocationId, rejectedAt: rejection.rejectedAt }}
    context={<>
      {decision && <RoutingDecisionBoard decision={decision} compact />}
    </>}
    // The subtitle already says nothing was started, so the detail is the cause alone.
    view={{ ...invocationChipStatus("Failed", unavailable
      ? `${cause} Status could not be refreshed; this is the last confirmed outcome.` : cause),
      terminal: true, steps: [] }} />;
}

/** Shared activation and group selection for invocation and prose-detail cards. */
function useInvocationPopover() {
  const group = useContext(InvocationPopoverContext);
  const popoverId = useId();
  const portal = useAppPortalContainer();
  const pressed = useRef(false);
  const onOpenChange = useCallback((open: boolean, details: Popover.Root.ChangeEventDetails) => {
    // A leave timer may already be queued when a keyboard press pins the card.
    // Cancel that stale close, as a newly scheduled hover close would be ignored.
    if (!open && details.reason === "trigger-hover" && pressed.current) {
      details.cancel();
      return;
    }
    pressed.current = open && details.reason === "trigger-press";
    group?.setOpenId((current) => open ? popoverId : current === popoverId ? null : current);
  }, [group, popoverId]);
  const open = group?.openId === popoverId;
  return { portal, open, rootProps: { ...(group ? { open } : {}), onOpenChange } };
}

function MentionProseCard({ card, sourceMention, labelContent, title, ariaLabel, className, launching, children }: {
  card: ReturnType<typeof useInvocationPopover>;
  sourceMention: string; labelContent?: ReactNode; title: string; ariaLabel: string; className: string;
  launching?: boolean; children: ReactNode;
}) {
  const { rootProps, portal } = card;
  return <Popover.Root {...rootProps}>
    <Popover.Trigger ref={portal.triggerRef} openOnHover delay={250} closeDelay={180} nativeButton={false} render={<span />}
      className={className}
      data-launching={launching ? "true" : undefined}
      aria-label={ariaLabel}
      onPointerDown={(event) => event.stopPropagation()} onClick={(event) => event.stopPropagation()}>
      {labelContent ?? sourceMention}
    </Popover.Trigger>
    <Popover.Portal container={portal.container}>
      <Popover.Positioner side="bottom" align="start" sideOffset={8} collisionPadding={12} className="app-invocation-positioner">
        <Popover.Popup render={<LiquidGlassCard />} className="app-invocation-popup app-intent-popup" data-tone="neutral" onClick={(event) => event.stopPropagation()}>
          <div className="app-invocation-heading"><div>
            <Popover.Title className="app-invocation-title">{title}</Popover.Title>
            <p className="app-invocation-machine">{sourceMention}</p>
          </div><Popover.Close className="app-invocation-close" aria-label="Close"><X size={16} /></Popover.Close></div>
          {children}
        </Popover.Popup>
      </Popover.Positioner>
    </Popover.Portal>
  </Popover.Root>;
}

/**
 * A summon its send did not ask to start, such as an Agent's report naming
 * another Agent. It settles back into the author's prose — no avatar, no
 * status pill — with a dotted underline that opens why nothing started, and
 * the author can start it from there.
 */
export function MentionOnlyChip({ rejection, labelContent, onStart }: {
  rejection: SerializedAgentInvocationRejection; labelContent?: ReactNode;
  onStart?: () => Promise<void>;
}) {
  const card = useInvocationPopover();
  const [starting, setStarting] = useState<"idle" | "starting" | "sent" | "failed">("idle");
  const start = async () => {
    if (!onStart || starting === "starting" || starting === "sent") return;
    setStarting("starting");
    try { await onStart(); setStarting("sent"); }
    catch { setStarting("failed"); }
  };
  return <MentionProseCard card={card} sourceMention={rejection.sourceMention} labelContent={labelContent} title="Mentioned"
    className="app-mention-intent-declined"
    launching={starting === "starting" || starting === "sent"}
    ariaLabel={`${rejection.sourceMention}: mentioned, not started. Show details`}>
    <Popover.Description className="app-intent-reading">
      This message names the Agent without asking it to start, so none was started.
    </Popover.Description>
    {onStart && <button type="button" className="app-intent-launch" data-state={starting}
      disabled={starting === "starting" || starting === "sent"} onClick={() => void start()}>
      <AnimatedIcon icon={Zap} aria-hidden="true" size={14} />
      {starting === "starting" ? "Starting…" : starting === "sent" ? "Start requested" : "Start"}
    </button>}
    {starting === "failed" && <p role="alert" className="app-invocation-action-error">The start was not accepted. Refresh the message and try again.</p>}
    <p className="app-invocation-description">An Agent starts one with <code>⟦say launch⟧</code>.</p>
  </MentionProseCard>;
}

/** True until `until`, then re-renders once and stays false: a receipt still due. */
function useBefore(until: number | undefined): boolean {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (until === undefined || now >= until) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.max(0, until - Date.now()) + 20);
    return () => clearTimeout(timer);
  }, [now, until]);
  return until !== undefined && now < until;
}

/** A stop command. Its phase sits on the command the way a launch's phase sits
 * on the summon: requested, then confirmed by the Machine. */
export function MentionStopChip({ invocation, receipts, sentAt, pending, unavailable, notices }: {
  invocation: AgentStopInvocation; receipts: readonly SerializedAgentStop[];
  sentAt?: string; pending?: boolean; unavailable?: boolean;
  /** What the Hub said about this stop beyond the receipts: queued, resting, nothing matched. */
  notices?: readonly CommandNotice[];
}) {
  const fresh = useBefore(sentAt && receipts.length === 0 && !unavailable ? Date.parse(sentAt) + STOP_RECEIPT_PENDING_MS : undefined);
  const view = stopView(receipts, {
    fresh: Boolean(pending) || fresh, unavailable: Boolean(unavailable),
    notices,
  });
  // A notice that settled the chip is already its detail; the rest add to it.
  const extra = (notices ?? []).filter(notice => notice.body !== view.detail);
  const agentName = invocation.all ? "all" : invocation.target.replace(/:[1-9]\d*$/u, "");
  const ordinal = receipts.length === 1 ? receipts[0]?.instanceOrdinal : invocation.target.match(/:([1-9]\d*)$/u)?.[1];
  const machines = [...new Set(receipts.map(stop => stop.machineName).filter((name): name is string => Boolean(name)))];
  const named = receipts.find(stop => stop.targetName)?.targetName || agentName;
  return <InvocationChip label={invocation.text.replace(/^[@＠]/u, "")} labelContent={invocation.text}
    name={named} instanceOrdinal={ordinal}
    face={addressedAgentFace({ name: named, harness: receipts.find(stop => stop.targetHarness)?.targetHarness,
      address: `@${agentName}` })}
    sourceAddress={invocation.text}
    subtitle={machines.length === 1 ? machines[0]! : machines.length > 1 ? `${machines.length} machines` : "Selected machine"}
    view={view} context={extra.length ? <NoticeLines notices={extra} /> : undefined} />;
}

/** Hub receipts as the popover reads them: the receipt's own words, once each. */
/** What the Hub said, in its words; a failed start that recorded its code is
 * worded from it in the reader's language, with the machine's own error as the
 * cause (the paragraphs after the Hub's title line). */
function NoticeLines({ notices, agent }: { notices: readonly CommandNotice[]; agent?: string }) {
  const locale = useReaderLocale();
  return <>{notices.map(notice => {
    if (!agent || !notice.code || !Object.hasOwn(STARTUP_FAILURES, notice.code)) {
      return <p key={notice.messageId} className="app-invocation-description">{notice.body}</p>;
    }
    const words = startupFailureWords(notice.code, locale, { agent });
    const cause = notice.body.split(/\n\s*\n/u).slice(1).join("\n").trim();
    return <Fragment key={notice.messageId}>
      <p className="app-invocation-description"><strong>{words.title}</strong></p>
      <p className="app-invocation-description">{words.explanation}</p>
      {cause && <p className="app-invocation-code">{cause}</p>}
      {words.steps.map((step, index) => <p key={step} className="app-invocation-description">{words.steps.length > 1 ? `${index + 1}. ` : ""}{step}</p>)}
    </Fragment>;
  })}</>;
}

function inlineReceiptTrailing(
  text: string | undefined,
  tone: InvocationView["tone"],
  testId: string,
  extraAttr?: Record<string, string | undefined>,
) {
  if (!text) return undefined;
  return {
    content: <span data-testid={testId} data-receipt-tone={tone} {...extraAttr}>{text}</span>,
    className: cn(
      "ml-2 inline-flex max-w-full items-center text-[12px] leading-snug align-baseline cursor-pointer",
      tone === "error"
        ? statusInkClass("alert")
        : tone === "waiting"
          ? statusInkClass("attention")
          : "text-muted-foreground",
    ),
    ariaLabel: text,
  };
}

/** A non-destructive turn interrupt command (`@agent:1:interrupt`). Its receipt
 * hangs directly on the command block, never killing the Instance. */
export function MentionTurnInterruptChip({ invocation, sentAt, notices }: {
  invocation: AgentInterruptInvocation;
  sentAt?: string;
  notices?: readonly CommandNotice[];
}) {
  const hasReceipt = Boolean(notices?.some((notice) => notice.turnInterruptOutcomes?.length || notice.body));
  const fresh = useBefore(sentAt && !hasReceipt ? Date.parse(sentAt) + TURN_INTERRUPT_RECEIPT_PENDING_MS : undefined);
  const view = turnInterruptView(notices, { fresh });
  const agentName = invocation.all ? "all" : invocation.target.replace(/:[1-9]\d*$/u, "");
  const ordinal = invocation.target.match(/:([1-9]\d*)$/u)?.[1];
  const inlineText = hasReceipt ? view.detail : undefined;
  return <InvocationChip label={invocation.text.replace(/^[@＠]/u, "")} labelContent={invocation.text}
    name={agentName} instanceOrdinal={ordinal}
    face={addressedAgentFace({ name: agentName, address: `@${agentName}` })}
    sourceAddress={invocation.text}
    subtitle="Interrupt turn"
    view={view}
    trailing={inlineReceiptTrailing(inlineText, view.tone, "turn-interrupt-receipt")} />;
}

/** A `/model` or `/effort` statement, highlighted whole like the `@` it starts
 * with, its value marked where it sits, and the Instance's answer beside it:
 * the switch receipt is drawn here instead of as a message of its own. */
export function MentionControlChip({ invocation, outcome, notice, sentAt, onRunCommand, notes }: {
  invocation: AgentControlInvocation; outcome?: AgentControlOutcomeRecord; notice?: CommandNotice; sentAt?: string;
  /** What the Hub said about this command after its answer, such as a wake that could not use the chosen model. */
  notes?: readonly CommandNotice[];
  /** Present only for the statement's author: sends the refused switch's next step. */
  onRunCommand?: (body: string) => Promise<void>;
}) {
  const next = onRunCommand ? controlNextStep(invocation, outcome) : undefined;
  const fresh = useBefore(sentAt && !notice ? Date.parse(sentAt) + CONTROL_RECEIPT_PENDING_MS : undefined);
  const view = controlView(invocation, outcome, notice, { fresh });
  const agentName = invocation.target.replace(/:[1-9]\d*$/u, "");
  const ordinal = invocation.target.match(/:([1-9]\d*)$/u)?.[1];
  const value = invocation.value;
  const valueAt = value && invocation.text.endsWith(value) ? invocation.text.length - value.length : -1;
  const labelContent = valueAt > 0
    ? <>{invocation.text.slice(0, valueAt)}<span className="app-summon-condition">{value}</span></>
    : invocation.text;
  const options = outcome?.status === "catalog" ? outcome.options : [];
  const usedUp = outcome?.status === "catalog" ? outcome.usedUp ?? [] : [];
  const inlineSummary = outcome && ("summary" in outcome && outcome.summary
    ? outcome.summary
    : outcome.status === "switched" && outcome.nextTurn
      ? `下一轮起用 ${outcome.selected}`
      : undefined);
  const settlementState = outcome?.status === "switched" && outcome.nextTurn
    ? "queued"
    : outcome && "settlement" in outcome ? outcome.settlement : undefined;
  return <InvocationChip label={invocation.text.replace(/^[@＠]/u, "")} labelContent={labelContent}
    name={agentName} instanceOrdinal={ordinal}
    face={addressedAgentFace({ name: agentName, address: `@${agentName}` })}
    sourceAddress={invocation.text}
    subtitle={invocation.kind === "model" ? "Model" : "Effort"}
    view={view}
    trailing={inlineReceiptTrailing(inlineSummary, view.tone, "control-switch-receipt", {
      "data-control-settlement": settlementState,
    })}
    action={next && { label: next.label, busyLabel: "Sending…", explanation: next.explanation,
      failure: "That was not sent. Try again.", run: () => onRunCommand!(next.body) }}
    lead={notes?.length ? <NoticeLines notices={notes} /> : undefined}
    context={options.length ? <>
      <p className="app-invocation-description">
        {options.map((option, index) => <Fragment key={option}>{index > 0 && " "}
          <code data-current={option === (outcome as { current?: string }).current || undefined}>{option}</code></Fragment>)}
      </p>
      {/* A model the provider refuses is still listed: it says until when. */}
      {usedUp.map(({ option, resetsAt }) => <p key={option} className="app-invocation-description">
        <code>{option}</code> provider quota used up until {formatZonedDateTime(resetsAt)}.</p>)}
    </> : undefined} />;
}

/** A reborn or handoff the Hub refused before any Run existed. The refusal
 * is drawn on the address that asked for it instead of as a message, worded
 * from its code in the reader's language (problem-catalog.ts): what happened,
 * what it left behind, and what to write next. The code and the Hub's own
 * text stay in Details; a note with no code keeps its text as the answer. */
export function MentionRefusedLifecycleChip({ kind, text, agentName, ordinal, successor, notices }: {
  kind: LifecycleKind; text: string; agentName: string; ordinal: number; successor?: string;
  notices: readonly CommandNotice[];
}) {
  const locale = useReaderLocale();
  const chrome = PROBLEM_COPY[locale].lifecycle;
  const code = lifecycleRefusalCode(notices[0]);
  let view = lifecycleRefusalView(notices, kind);
  let lead: ReactNode;
  let details: ReactNode;
  if (code) {
    const words = lifecycleRefusalWords(kind, code, locale, { source: `@${agentName}:${ordinal}`, successor });
    view = { ...view, detail: words.title };
    lead = <>
      {words.explanation && <p className="app-invocation-description">{words.explanation}</p>}
      {words.steps.length > 0 && <>
        <p className="app-invocation-description"><strong>{chrome.stepsLabel}</strong></p>
        {words.steps.map((step, index) => <p key={step} className="app-invocation-description">{words.steps.length > 1 ? `${index + 1}. ` : ""}{step}</p>)}
      </>}
    </>;
    details = <><p className="app-invocation-description">{chrome.rawLabel}</p>
      {notices.map(notice => <p key={notice.messageId} className="app-invocation-code">{notice.body}</p>)}</>;
  }
  return <InvocationChip label={text.replace(/^[@＠]/u, "")} labelContent={text}
    name={agentName} instanceOrdinal={String(ordinal)}
    face={addressedAgentFace({ name: agentName, address: `@${agentName}` })}
    sourceAddress={text} subtitle={kind === "reborn" ? "Reborn" : "Handoff"}
    view={view} lead={lead} details={details} errorCode={code} />;
}

const LAUNCH_HINT_TITLES: Record<string, string> = {
  registration_machine_not_auto_assigned: "Name a machine",
  registration_machine_ambiguous: "Which machine",
};

/**
 * A launch the Hub understood and is telling the author how to write. It
 * settles into the prose the same way a declined reading does: the card holds
 * the prompt, and the Hub's notice tells the Channel too. A launch that failed
 * keeps its Failed chip.
 */
export function MentionLaunchHintChip({ rejection, labelContent }: {
  rejection: SerializedAgentInvocationRejection; labelContent?: ReactNode;
}) {
  const card = useInvocationPopover();
  const title = LAUNCH_HINT_TITLES[rejection.code] ?? "How to start";
  const detail = launchRejectionCause(rejection.code, useReaderLocale()) ?? rejection.message;
  return <MentionProseCard card={card} sourceMention={rejection.sourceMention} labelContent={labelContent} title={title}
    className="app-mention-intent-declined app-mention-launch-hint"
    ariaLabel={`${rejection.sourceMention}: ${title}. Show details`}>
    <Popover.Description className="app-intent-reading">{detail}</Popover.Description>
  </MentionProseCard>;
}

/** A written summon the Hub has not answered yet. Right after sending it is
 *  starting: xMatrix is choosing where it runs. The shimmer stops at the
 *  starting window even with no answer. `fillKey` remembers that moment, so
 *  parameters that arrive afterwards highlight once inside the same mention. */
export function MentionSummonPending({ labelContent, starting, fillKey }: { labelContent: ReactNode; starting: boolean; fillKey?: string }) {
  useEffect(() => { if (starting && fillKey) noteJevReading(fillKey); }, [starting, fillKey]);
  return <span className="app-mention-chip app-mention-invocation app-mention-summon-written" data-reading={starting ? "true" : undefined}>
    <span className="app-mention-chip-label">{labelContent}</span>
    {starting && <span className="app-mention-invocation-status" role="status">
      <span aria-hidden="true">·</span><span className="app-intent-reading-label">Starting</span>
    </span>}
  </span>;
}

/** A summon written outside a message (a page's `@`) whose message holds no launch yet: on its way, or never sent. */
export function MentionSummonSent({ name, failure }: { name: string; failure: string | null }) {
  const view: InvocationView = failure
    ? { ...invocationChipStatus("Failed", failure), terminal: true, steps: [] }
    : { ...invocationChipStatus("Starting", "Asking xMatrix to start the Agent.", true), terminal: false,
      steps: [{ label: "Request sent", status: "Dispatching", state: "current" }] };
  return <InvocationChip label={name} name={name} face={{ kind: "agent", name, harness: name }} sourceAddress={`@${name}`}
    subtitle={failure ? "No new process was started" : "Selected machine"} view={view} />;
}

/**
 * An `@` that called a live Instance by name, in its own conversation: nothing starts, so the chip follows what the
 * Instance does with the message (instanceCallView), and names the conversation it was called in, which opens from it.
 */
export function MentionInstanceCallChip({ name, harness, conversation, busy, sent, execution, failure, onOpenConversation }: {
  name: string; harness: string; conversation: string | null; busy: boolean; sent: boolean;
  execution?: SerializedAgentMessageExecution; failure: string | null; onOpenConversation?: () => void;
}) {
  const working = execution?.state === "accepted" || execution?.state === "running";
  const now = useNow(working ? 1_000 : 60_000);
  const view = instanceCallView({ name, busy, sent, execution, failure, now });
  const open = onOpenConversation && conversation !== null
    ? <button type="button" className="app-invocation-open" onClick={onOpenConversation}>
      {execution?.finalReply ? "Open the reply" : `Open # ${conversation}`}</button>
    : undefined;
  return <InvocationChip label={name} name={name} face={{ kind: "agent", name, harness }} sourceAddress={`@${name}`}
    labelContent={<>@{name}{conversation !== null && <span className="app-mention-chip-conversation"># {conversation}</span>}</>}
    subtitle={conversation !== null ? `Live Instance in # ${conversation}` : "Live Instance"} view={view} context={open} />;
}

export function InvocationChip({ label, labelContent, announcement, name, instanceOrdinal, destinationName, face, sourceAddress, subtitle, invocationId, errorCode,
  diagnosticId, view, lead, context, details, onRetry, action: offered, variant, jev, trailing }: {
  /** A handoff draws both Agents in its label, so it has no leading avatar. */
  variant?: "handoff";
  label: string; labelContent?: ReactNode; announcement?: string; name: string; instanceOrdinal?: string; destinationName?: string;
  /** Whose face leads the chip (protocol faces.ts). */
  face: FaceOf; sourceAddress: string; subtitle: string;
  invocationId?: string; errorCode?: string; diagnosticId?: string; view: InvocationView;
  lead?: ReactNode; context?: ReactNode;
  /** Evidence behind the answer, folded away with the address and diagnostic IDs. */
  details?: ReactNode; onRetry?: () => Promise<void>;
  /** The one thing to do about what the chip reports, said as what it does. */
  action?: InvocationAction;
  /** The message whose retained Jev decisions lead the timeline. */
  jev?: JevSource;
  /** Drawn after the chip as a second way to open the same card, such as a connector result's preview. */
  trailing?: { content: ReactNode; className: string; ariaLabel: string };
}) {
  const { rootProps, portal } = useInvocationPopover();
  const action: InvocationAction | undefined = offered ?? (onRetry && { label: "Retry startup", busyLabel: "Requesting retry…",
    failure: "The retry was not confirmed. Refresh status before trying again.", run: onRetry });
  const [retrying, setRetrying] = useState(false);
  const [done, setDone] = useState(false);
  const [actionError, setActionError] = useState<string>();
  const Icon = view.tone === "error" ? TriangleAlert : view.tone === "success" ? Check
    : view.animate ? LoaderCircle : view.tone === "waiting" ? Clock3 : CircleHelp;
  // A settled success already says everything; restating its last step is noise.
  const focusStep = view.steps.find((step) => step.state === "current" || step.state === "failed")
    ?? (view.tone === "success" ? undefined : [...view.steps].reverse().find((step) => step.state === "done"));
  // One inline status. Startup names the stage in progress with its -ing word;
  // "Starting" beside it would say the same thing twice. A settled chip keeps Started, Failed, or Stopped.
  const liveStage = !view.terminal && focusStep?.state === "current" ? focusStep : undefined;
  const statusText = liveStage?.status ?? view.label;
  const retry = async () => {
    if (!action || retrying) return;
    setActionError(undefined);
    setRetrying(true);
    // A sent step answers in its own message; offering it again would send it twice.
    try { await action.run(); setDone(offered !== undefined); }
    catch { setActionError(action.failure); }
    finally { setRetrying(false); }
  };
  return <Popover.Root {...rootProps}>
    {/* A span, not a button: a button is always an atomic inline-block, which
        kept a summon with conditions from wrapping and stretched its line. */}
    <Popover.Trigger ref={portal.triggerRef} openOnHover delay={250} closeDelay={180} nativeButton={false} render={<span />}
      className={variant === "handoff" ? "app-mention-handoff" : "app-mention-chip app-mention-invocation"} data-tone={view.tone}
      aria-label={`@${label}: ${statusText}. ${announcement ? `${announcement}. ` : ""}Show invocation details`}
      onPointerDown={(event) => event.stopPropagation()} onClick={(event) => event.stopPropagation()}>
      {variant !== "handoff" && <span className="app-mention-chip-avatar" aria-hidden="true">
        <span className="app-mention-chip-avatar-face"><MentionChipFace of={face} /></span>
      </span>}
      {/* The chip shows the whole `@` expression as written; the name and
          instance ordinal alone would omit the lifecycle and workspace the
          author typed. A handoff names its destination inside that expression
          already, so the `→ @target` summary lives only in the popover title. */}
      {variant === "handoff" ? labelContent : <span className="app-mention-chip-label">{labelContent ?? <>@{label}</>}</span>}
      {variant !== "handoff" && <span className="app-mention-invocation-status" contentEditable={false}>
        <span aria-hidden="true">·</span><AnimatedIcon icon={Icon} aria-hidden="true" className={view.animate ? "size-[.9em] app-invocation-spinner" : "size-[.9em]"} />
        {liveStage
          ? <span className="app-mention-invocation-step" data-state={liveStage.state}>{statusText}</span>
          : <span>{view.label}</span>}
      </span>}
    </Popover.Trigger>
    {trailing && <Popover.Trigger openOnHover delay={250} closeDelay={180} nativeButton={false} render={<span />}
      className={trailing.className} aria-label={trailing.ariaLabel}
      onPointerDown={(event) => event.stopPropagation()} onClick={(event) => event.stopPropagation()}>
      {trailing.content}
    </Popover.Trigger>}
    <Popover.Portal container={portal.container}>
      <Popover.Positioner side="bottom" align="start" sideOffset={8} collisionPadding={12} className="app-invocation-positioner">
        <Popover.Popup render={<LiquidGlassCard />} className="app-invocation-popup" data-tone={view.tone} onClick={(event) => event.stopPropagation()} onWheel={(event) => event.stopPropagation()}>
          <div className="app-invocation-heading"><div>
            <Popover.Title className="app-invocation-title">@{name}{instanceOrdinal && <>:{instanceOrdinal}</>}{destinationName && <> → @{destinationName}</>}</Popover.Title>
            <p className="app-invocation-machine">{subtitle}</p>
          </div><Popover.Close className="app-invocation-close" aria-label="Close invocation details"><X size={16} /></Popover.Close></div>
          <div className="app-invocation-current"><Icon size={16} aria-hidden="true" /><strong>{view.label}</strong></div>
          {view.detail && <Popover.Description className="app-invocation-description">{view.detail}</Popover.Description>}
          {action && !done && <button type="button" className="app-invocation-retry" disabled={retrying} onClick={() => void retry()}>{retrying ? action.busyLabel : action.label}</button>}
          {action?.explanation && !done && <p className="app-invocation-description">{action.explanation}</p>}
          {done && <p role="status" className="app-invocation-description">Sent.</p>}
          {actionError && <p role="alert" className="app-invocation-action-error">{actionError}</p>}
          <InvocationPanelBody jev={jev} view={view} lead={lead} context={context} details={details}
            sourceAddress={sourceAddress} errorCode={errorCode} diagnosticId={diagnosticId} invocationId={invocationId} />
        </Popover.Popup>
      </Popover.Positioner>
    </Popover.Portal>
  </Popover.Root>;
}

type InvocationAction = { label: string; busyLabel: string; explanation?: string; failure: string; run: () => Promise<void> };

type JevSource = { channelId: string; messageId: string; sourceMention?: string; invocationId?: string; rejectedAt?: string;
  /** The launch's recorded choice of Agent and machine, drawn as one routing row. */
  parameters?: LaunchParameterEvidence };

/** Mounted only while the panel is open, so Jev's records are read on demand.
 *  The timeline runs in the order things happened: what Jev read and each
 *  answer it gave, then the machine and the process. */
function InvocationPanelBody({ jev, view, lead, context, details, sourceAddress, errorCode, diagnosticId, invocationId }: {
  jev?: JevSource; view: InvocationView; lead?: ReactNode; context?: ReactNode; details?: ReactNode;
  sourceAddress: string; errorCode?: string; diagnosticId?: string; invocationId?: string;
}) {
  const state = useJevDecisions({ channelId: jev?.channelId ?? "", messageId: jev?.messageId ?? "",
    sourceMention: jev?.sourceMention, invocationId: jev?.invocationId, rejectedAt: jev?.rejectedAt, enabled: !!jev });
  const decided = state.decisions.length > 0;
  // Jev's own rows above say how the request was read and what was chosen; the
  // startup then begins with what was measured, not judged: the machine.
  // The Agent row already names the machine routing chose, so that step is not repeated.
  const placed = !!jev?.parameters?.placement;
  const steps = decided ? view.steps.filter(step => step.label !== "Read as a request" && !(placed && step.label === "Environment selected"))
    .map(step => step.label === "Environment selected" ? { ...step, label: "Machine selected" } : step) : view.steps;
  return <>
    {jev?.invocationId && (state.cause ? <p role="status" className="app-invocation-description">Cause: {state.cause}</p>
      : !state.loaded && state.busy ? <p className="app-invocation-description">Checking failure reason…</p>
        : state.loaded && !state.cursor ? <p className="app-invocation-description">Detailed failure reason was not retained.</p> : null)}
    {lead}
    {decided && <JevDecisionSection decisions={state.decisions} parameters={jev?.parameters} />}
    {steps.length > 0 && <InvocationSteps steps={steps} label="Invocation progress" />}
    {context}
    <details className="app-invocation-request"><summary>Details</summary>
      {details}
      {jev && <JevDecisionFiles state={state} />}
      <p className="app-invocation-description">Invocation address</p><code>{sourceAddress}</code>
      {errorCode && <p className="app-invocation-code">{errorCode}</p>}
      {diagnosticId && <p className="app-invocation-code">{diagnosticId}</p>}
      {invocationId && <p className="app-invocation-code">Invocation {invocationId.slice(-12)}</p>}
    </details>
  </>;
}

function InvocationSteps({ steps, label }: { steps: InvocationStep[]; label: string }) {
  return <ol className="app-invocation-steps" aria-label={label}>
    {steps.map((step) => {
      // The step in progress says what is happening now, in the chip's word.
      const live = step.state === "current" && step.status;
      return <li key={step.label} data-state={step.state}>
        <span className="app-invocation-step-mark" aria-hidden="true">{step.state === "done" ? <Check size={12} /> : step.state === "failed" ? <X size={12} /> : step.state === "current" ? <span /> : null}</span>
        <span>{live || step.label}{step.note && <span className="app-invocation-step-note"> · {step.note}</span>}</span>
        <span className="app-invocation-step-time">{step.at
          ? <time dateTime={step.at}>{new Date(step.at).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</time>
          : step.state === "current" ? (live ? "" : "Waiting") : step.state === "failed" ? "Reported" : ""}</span>
      </li>;
    })}
  </ol>;
}
