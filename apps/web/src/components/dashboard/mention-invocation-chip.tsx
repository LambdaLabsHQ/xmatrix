"use client";

import { AnimatedIcon } from "@/components/ui/animated-icon";
import {
  createContext, Fragment, useCallback, useContext, useEffect, useId, useMemo, useRef, useState,
  type Dispatch, type KeyboardEvent as ReactKeyboardEvent, type ReactNode, type SetStateAction,
} from "react";
import { Popover } from "@base-ui/react/popover";
import { PaperPopover } from "@/components/ui/material-surfaces";
import { statusInkClass } from "@/components/ui/status-tone";
import { cn } from "@/lib/utils";
import { Pencil, X, Zap } from "lucide-react";
import {
  errorCodeEquals,
  errorCodeStartsWith,
  failureReasonCopy,
  launchFailureCopy,
  launchRejectionCause,
  lifecycleRefusalCode,
  lifecycleRefusalWords,
  rejectionCause,
  STARTUP_FAILURES,
  startupFailureWords,
  type AgentControlInvocation,
  type AgentControlOutcomeRecord,
  type AgentInterruptInvocation,
  type AgentLaunchActivity,
  type AgentStopInvocation,
  type DetailsErrorCode,
  type FaceOf,
  type LifecycleKind,
  type OpaqueErrorCode,
  type PresentedRoutingDecision,
  type SerializedAgentContinuation,
  type SerializedAgentInvocationRejection,
  type SerializedAgentLaunch,
  type SerializedAgentMessageExecution,
  type SerializedAgentStop,
} from "@xmatrix/protocol";
import { noteJevReading } from "./jev-filled-tags";
import {
  addressedAgentFace,
  continuationFaces,
  continuationView,
  controlNextStep,
  controlView,
  CONTROL_RECEIPT_PENDING_MS,
  handoffView,
  instanceCallView,
  invocationChipStatus,
  launchFace,
  lifecycleRefusalView,
  operationFailureStageLabel,
  stopView,
  STOP_RECEIPT_PENDING_MS,
  summonView,
  turnInterruptView,
  TURN_INTERRUPT_RECEIPT_PENDING_MS,
  type InvocationView,
} from "./mention-invocation-state";
import type { CommandNotice } from "./command-notices";
import {
  MENTION_CHIP_LABEL_CLASS,
  MENTION_INVOCATION_CLASS,
  MENTION_INVOCATION_STATUS_CLASS,
  MENTION_INVOCATION_STEP_CLASS,
  MentionChipAvatar,
  SUMMON_ADDRESS_CLASS,
  SUMMON_CONDITION_CLASS,
  WrittenSummon,
  type WrittenSummonText,
} from "./mention-chip-face";
import { formatZonedDateTime } from "./time-display";
import { MentionReplyRecovery } from "./mention-reply-recovery";
import { parsePresentedRoutingDecision, routingSelectionNote } from "./routing-decision-board";
import { HandoffArrowLabel, writtenHandoffSuccessor } from "./handoff-arrow";
import { useAppPortalContainer } from "./app-portal-container";
import { useNow } from "./agent-work-intent";
import { useAuthToken, useOptionalAuthUserId } from "@/lib/auth-context";
import { useReaderLocale } from "@/lib/onboarding-locale";
import { HarnessInstallButton } from "./harness-install-button";
import { PROBLEM_COPY } from "@/lib/problem-copy";
import {
  useInvocationInspector, useIsInvocationInspected, useLiveBlockChipActions,
  type InvocationAction, type InvocationInspectorEntry, type InvocationJevSource,
} from "./invocation-inspector-context";
import {
  INVOCATION_CODE_CLASS,
  INVOCATION_DESC_CLASS,
  InvocationDetailBody,
  invocationStatusIcon,
} from "./invocation-inspector-panel";

const INVOCATION_POPUP_CLASS =
  "app-invocation-popup [--invocation-color:var(--primary)] data-[tone=waiting]:[--invocation-color:oklch(0.66_0.13_78)] data-[tone=error]:[--invocation-color:var(--destructive)] data-[tone=success]:[--invocation-color:oklch(0.6_0.12_155)] data-[tone=neutral]:[--invocation-color:var(--muted-foreground)] w-[min(360px,calc(100vw-24px))] has-[.app-connector-receipt]:w-[min(520px,calc(100vw-24px))] max-h-[var(--available-height)] overflow-y-auto overscroll-contain p-[18px] text-foreground text-[13px] leading-[1.5]";
const INVOCATION_HEADING_CLASS = "app-invocation-heading flex items-start justify-between gap-3 [&>div]:min-w-0";
const INVOCATION_TITLE_CLASS = "app-invocation-title m-0 text-[14px] font-[650] [overflow-wrap:anywhere]";
const INVOCATION_MACHINE_CLASS = "app-invocation-machine mt-[3px] mb-0 text-[12px] text-muted-foreground [overflow-wrap:anywhere]";
const INVOCATION_CLOSE_CLASS = "app-invocation-close flex flex-none items-center justify-center size-8 border-0 rounded-lg bg-transparent text-inherit cursor-pointer hover:bg-accent pointer-coarse:size-[44px]";
const INTENT_DECLINED_CLASS =
  "app-mention-intent-declined inline p-0 m-0 border-0 bg-none [font:inherit] text-inherit cursor-help underline decoration-dotted decoration-[color-mix(in_oklab,var(--muted-foreground)_70%,transparent)] [text-decoration-thickness:1.5px] underline-offset-[.22em] animate-[intent-settle_320ms_ease-out_both] transition-[color,text-decoration-color] duration-200 hover:text-foreground hover:decoration-foreground data-[popup-open]:text-foreground data-[popup-open]:decoration-foreground data-[launching=true]:decoration-solid data-[launching=true]:decoration-[oklch(0.72_0.16_70)] data-[launching=true]:bg-[color-mix(in_oklab,oklch(0.72_0.16_70)_18%,transparent)] data-[launching=true]:rounded-[6px] data-[launching=true]:animate-[intent-relight_900ms_ease-in-out_infinite_alternate] focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 focus-visible:rounded-[4px] motion-reduce:animate-none motion-reduce:data-[launching=true]:animate-none";
const INTENT_READING_CLASS = "app-intent-reading mt-[14px] mb-[10px] text-[13.5px] leading-[1.55] [&_strong]:font-[650]";

const RETRY_LABELS: Record<string, string> = {
  channel_join: "Channel join retries",
  credential_refresh: "Credential refresh retries",
};
const BASELINE_RELATIONSHIP_COPY: Record<string, string> = {
  diverged: "The recorded base is outside the confirmed remote history. The checkout was preserved.",
  ancestor: "The recorded base is an ancestor of this remote snapshot.",
  unknown: "Could not confirm whether the recorded base belongs to the current remote history.",
};
const LAUNCH_HINT_TITLES: ReadonlyArray<readonly [string, string]> = [
  ["registration_machine_not_auto_assigned", "Name a machine"],
  ["registration_machine_ambiguous", "Which machine"],
];
const INLINE_DECL_COPY = {
  zh: {
    confirm: "确认", cancel: "取消", editTitle: "编辑声明", editAria: (t: string) => `编辑 ${t}`,
    removeTitle: (s: boolean, t: string) => (s ? `移除并停止 ${t}` : "移除声明"),
    removeAria: (s: boolean, t: string) => (s ? `移除并停止 ${t}` : `移除 ${t}`),
    armedPrompt: (s: boolean, kb: boolean, t: string) =>
      s ? (kb ? `再按删除移除并停止 ${t}` : `移除并停止 ${t}？`) : (kb ? "再按删除移除声明" : "移除此声明？"),
  },
  en: {
    confirm: "Confirm", cancel: "Cancel", editTitle: "Edit declaration", editAria: (t: string) => `Edit ${t}`,
    removeTitle: (s: boolean, t: string) => (s ? `Remove & stop ${t}` : "Remove declaration"),
    removeAria: (s: boolean, t: string) => (s ? `Remove & stop ${t}` : `Remove ${t}`),
    armedPrompt: (s: boolean, kb: boolean, t: string) =>
      s ? (kb ? `Press delete again to remove & stop ${t}` : `Remove & stop ${t}?`) : (kb ? "Press delete again to remove" : "Remove declaration?"),
  },
} as const;

const stripAt = (text: string) => text.replace(/^[@＠]/u, "");
const parseTargetAddress = (target: string, all = false) => ({
  agentName: all ? "all" : target.replace(/:[1-9]\d*$/u, ""),
  ordinal: target.match(/:([1-9]\d*)$/u)?.[1],
});
const hoverTriggerProps = (openOnHover: boolean) => ({
  openOnHover, delay: 250, closeDelay: 180, nativeButton: false as const, render: <span />,
  onPointerDown: (e: React.PointerEvent) => e.stopPropagation(),
  onClick: (e: React.MouseEvent) => e.stopPropagation(),
});

const InvocationPopoverContext = createContext<{
  openId: string | null;
  setOpenId: Dispatch<SetStateAction<string | null>>
} | null>(null);

export function InvocationPopoverGroup({ children }: { children: ReactNode }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const value = useMemo(() => ({ openId, setOpenId }), [openId]);
  return <InvocationPopoverContext.Provider value={value}>{children}</InvocationPopoverContext.Provider>;
}

function InvocationRuntimeDetails({ activity, view, unavailable }: {
  activity?: AgentLaunchActivity;
  view: InvocationView;
  unavailable?: boolean
}) {
  return (
    <>
      {activity?.operationFailure?.originStage && activity.operationFailure.originStage !== activity.operationFailure.stage && (
        <p className={INVOCATION_DESC_CLASS}>Origin: {operationFailureStageLabel(activity.operationFailure.originStage)}.</p>
      )}
      {activity?.connectionRetry && (
        <p className={INVOCATION_DESC_CLASS}>
          {RETRY_LABELS[activity.connectionRetry.kind ?? ""] ?? "Connection retries"}: {activity.connectionRetry.attempt}.
          {activity.connectionRetry.nextAttemptAt && !view.terminal && !unavailable && !activity.evidenceStale && (
            <> Next attempt scheduled for {formatZonedDateTime(activity.connectionRetry.nextAttemptAt)}.</>
          )}
        </p>
      )}
      {activity?.observedAt && <p className={INVOCATION_DESC_CLASS}>Machine evidence updated {formatZonedDateTime(activity.observedAt)}.</p>}
    </>
  );
}

function RepositoryBaselineDetails({ baseline }: { baseline: NonNullable<AgentLaunchActivity["repositoryBaseline"]> }) {
  const relationshipNote = baseline.relationship ? BASELINE_RELATIONSHIP_COPY[baseline.relationship] : undefined;
  return (
    <div className={INVOCATION_DESC_CLASS}>
      <p>Checkout base: <code>{baseline.baseRef} @ {baseline.baseOid}</code></p>
      <p>{baseline.confirmedAt ? `Confirmed ${baseline.confirmedAt} (UTC).` : "Original confirmation time unavailable."}</p>
      {baseline.historyRewritten === true && <p>The previous tip of this same remote branch was replaced or rolled back.</p>}
      {baseline.remote && (
        <p>Remote snapshot: <code>{baseline.remote.baseRef} @ {baseline.remote.baseOid}</code><br />Confirmed {baseline.remote.confirmedAt} (UTC).</p>
      )}
      {relationshipNote && <p>{relationshipNote}</p>}
    </div>
  );
}

export function buildLaunchInspectorEntry({
  launch, executions = [], unavailable, onRetry, notes, boundOrdinal, shared = false,
}: {
  launch: SerializedAgentLaunch;
  executions?: readonly SerializedAgentMessageExecution[];
  unavailable?: boolean;
  onRetry?: (launch: SerializedAgentLaunch) => Promise<void>;
  notes?: readonly CommandNotice[];
  boundOrdinal?: number | string;
  shared?: boolean;
}): InvocationInspectorEntry {
  const decision = parsePresentedRoutingDecision(launch.routingDecision);
  const summon = summonView(launch, executions, unavailable);
  const selection = routingSelectionNote(decision);
  const lead = summon.steps.findIndex((s) => s.label === "Environment selected");
  const view = {
    ...summon,
    steps: summon.steps.map((s, i) => (i === lead && selection ? { ...s, note: selection } : s)),
  };
  const activity = launch.activity;
  const execution = executions.find((r) => r.executionId === view.executionId && r.runId === launch.runId);
  const name = launch.targetName || stripAt(launch.sourceMention ?? "") || "agent";
  const ordinal = boundOrdinal !== undefined ? String(boundOrdinal) : undefined;
  const face = launchFace({ ...launch, sourceMention: launch.sourceMention || `@${name}` }, name);
  const plainTitle = `@${name}${ordinal ? `:${ordinal}` : ""}`;
  const selectedRow = decision?.rows.find((row) => row.selected);
  const installMachineId = selectedRow?.machineId;
  const installHarness = launch.targetHarness || selectedRow?.harness;
  return {
    id: `launch:${launch.launchId}`,
    title: plainTitle, plainTitle,
    subtitle: activity?.hostName || "Selected machine",
    face, view,
    sourceAddress: launch.sourceMention || `@${name}`,
    jev: {
      channelId: launch.channelId, messageId: launch.sourceMessageId,
      sourceMention: launch.sourceMention || `@${name}`,
      ...(decision?.parameters ? { parameters: decision.parameters } : {}),
    },
    decision, invocationId: launch.launchId,
    errorCode: activity?.errorCode || launch.errorCode, diagnosticId: activity?.diagnosticId,
    action: launch.state === "failed" && launch.retryable && onRetry && !unavailable
      ? {
        label: "Retry startup",
        busyLabel: "Requesting retry…",
        failure: "The retry was not confirmed. Refresh status before trying again.",
        run: () => onRetry(launch),
      }
      : undefined,
    sourceMessageId: launch.sourceMessageId, instanceId: launch.instanceId, channelId: launch.channelId,
    context: (
      <>
        {shared && <p className={INVOCATION_DESC_CLASS}>This mention shares the first invocation of this agent and lifecycle in this message.</p>}
        {execution && !unavailable && <MentionReplyRecovery key={execution.id} execution={execution} />}
        {notes?.length ? (
          <NoticeLines
            notices={notes}
            agent={`@${name}`}
            machineId={installMachineId}
            harness={installHarness}
            onRetry={launch.state === "failed" && launch.retryable && onRetry && !unavailable ? () => onRetry(launch) : undefined}
          />
        ) : null}
      </>
    ),
    details: (
      <>
        <InvocationRuntimeDetails activity={view.terminal ? undefined : activity} view={view} unavailable={unavailable} />
        {activity?.repositoryBaseline && <RepositoryBaselineDetails baseline={activity.repositoryBaseline} />}
        {launch.attempt > 0 && <p className={INVOCATION_DESC_CLASS}>Command delivery retries: {launch.attempt}</p>}
      </>
    ),
  };
}

export function MentionContinuationChip({ declaration, record, unavailable, launch }: {
  declaration?: WrittenSummonText;
  record: SerializedAgentContinuation;
  unavailable?: boolean;
  launch?: SerializedAgentLaunch;
}) {
  const locale = useReaderLocale();
  const view = continuationView(record, unavailable, locale);
  const label = record.sourceName + record.sourceMention.slice(record.sourceName.length + 1);
  const handoff = record.kind === "handoff";
  const faces = continuationFaces(record);
  const written = handoff ? writtenHandoffSuccessor(record.sourceMention, launch) : {};
  return (
    <InvocationChip
      presentation="inspector"
      inspectorId={`continuation:${record.kind}:${record.runId}:${record.sourceMessageId}`}
      sourceMessageId={record.sourceMessageId}
      instanceId={record.targetInstanceId || record.sourceInstanceId}
      channelId={record.channelId}
      label={declaration?.text.slice(1) ?? label}
      avatarInLabel={Boolean(declaration)}
      name={declaration ? record.targetName : record.sourceName}
      variant={handoff ? "handoff" : undefined}
      labelContent={
        handoff ? (
          <HandoffArrowLabel
            sourceName={record.sourceName} sourceOrdinal={record.sourceOrdinal} sourceFace={faces.source}
            successorName={record.targetName} successorLabel={written.label} successorFace={faces.successor}
            view={handoffView(record, { auto: false, fresh: false, unavailable })} filled={written.filled}
          />
        ) : declaration && <WrittenSummon mention={declaration} avatar={<MentionChipAvatar of={faces.successor} />} />
      }
      destinationName={handoff ? record.targetName : undefined}
      face={faces.successor}
      sourceAddress={record.sourceMention}
      view={view}
      decision={launch ? parsePresentedRoutingDecision(launch.routingDecision) : undefined}
      errorCode={record.activity?.errorCode || record.reborn?.errorCode}
      diagnosticId={record.activity?.diagnosticId}
      subtitle={`${record.kind === "reborn" ? "Restart" : `Handoff to @${record.targetName}`} · ${record.activity?.hostName || "Selected machine"}`}
      details={
        <>
          <InvocationRuntimeDetails
            activity={view.terminal ? undefined : record.activity}
            view={view}
            unavailable={unavailable}
          />
          {record.activity?.repositoryBaseline && <RepositoryBaselineDetails baseline={record.activity.repositoryBaseline} />}
          <code>Successor: {record.runId}</code>
          <code>Predecessor: {record.sourceRunId}</code>
        </>
      }
    />
  );
}

export function MentionInvocationChip({
  label,
  labelContent,
  avatarInLabel,
  announcement,
  launch,
  shared,
  unavailable,
  onRetry,
  executions = [],
  notes,
  boundOrdinal,
}: {
  label: string;
  labelContent?: ReactNode;
  avatarInLabel?: boolean;
  announcement?: string;
  launch: SerializedAgentLaunch;
  shared: boolean;
  executions?: readonly SerializedAgentMessageExecution[];
  unavailable?: boolean;
  onRetry?: (launch: SerializedAgentLaunch) => Promise<void>;
  notes?: readonly CommandNotice[];
  boundOrdinal?: number;
}) {
  const {
    id,
    face,
    title: _t,
    plainTitle: _pt,
    ...entry
  } = buildLaunchInspectorEntry({
    launch,
    executions,
    unavailable,
    onRetry,
    notes,
    boundOrdinal,
    shared,
  });
  return (
    <InvocationChip
      presentation="inspector"
      inspectorId={id}
      label={label}
      labelContent={labelContent}
      avatarInLabel={avatarInLabel}
      announcement={announcement}
      name={launch.targetName || label}
      instanceOrdinal={boundOrdinal !== undefined ? String(boundOrdinal) : undefined}
      face={face!}
      hideSettledStatus={boundOrdinal !== undefined && entry.view.label === "Started"}
      {...entry}
    />
  );
}

export function MentionInvocationRejectionChip({
  rejection,
  unavailable,
  labelContent,
  avatarInLabel,
  announcement,
}: {
  rejection: SerializedAgentInvocationRejection;
  unavailable?: boolean;
  labelContent?: ReactNode;
  avatarInLabel?: boolean;
  announcement?: string;
}) {
  const decision = parsePresentedRoutingDecision(rejection.routingDecision);
  const ordinal = rejection.invocationId.split(":").at(-1);
  const decisionInvocationId = errorCodeEquals(rejection.code, "routing_parameter_selection_failed") && ordinal !== undefined
    ? `auto:${rejection.sourceMessageId}:${ordinal}` : undefined;
  const locale = useReaderLocale();
  const cause = locale === "en"
    ? failureReasonCopy(rejectionCause(rejection.message), locale).primary
    : launchRejectionCause(rejection.code, locale) ?? launchFailureCopy(rejection.code, locale);
  const subtitle = errorCodeEquals(rejection.code, "registration_daemon_offline") ? "This machine is offline"
    : errorCodeStartsWith(rejection.code, "routing_") ? "Rejected before launch allocation" : "No new process was started";
  return (
    <InvocationChip
      presentation="inspector"
      inspectorId={`rejection:${rejection.invocationId}`}
      sourceMessageId={rejection.sourceMessageId}
      channelId={rejection.channelId}
      label={stripAt(rejection.sourceMention)}
      name={rejection.targetRef}
      labelContent={labelContent}
      avatarInLabel={avatarInLabel}
      announcement={announcement}
      sourceAddress={rejection.sourceMention}
      face={addressedAgentFace({
        name: rejection.targetRef,
        address: rejection.sourceMention,
        routingDecision: rejection.routingDecision,
      })}
      subtitle={subtitle}
      invocationId={rejection.invocationId}
      errorCode={rejection.code}
      decision={decision}
      jev={{
        channelId: rejection.channelId,
        messageId: rejection.sourceMessageId,
        sourceMention: rejection.sourceMention,
        invocationId: decisionInvocationId,
        rejectedAt: rejection.rejectedAt,
      }}
      view={{
        ...invocationChipStatus("Failed", unavailable ? `${cause} Status could not be refreshed; this is the last confirmed outcome.` : cause),
        terminal: true,
        steps: [],
      }}
    />
  );
}

function useInvocationPopover() {
  const group = useContext(InvocationPopoverContext);
  const popoverId = useId();
  const portal = useAppPortalContainer();
  const pressed = useRef(false);
  const onOpenChange = useCallback((open: boolean, details: Popover.Root.ChangeEventDetails) => {
    if (!open && details.reason === "trigger-hover" && pressed.current) {
      details.cancel();
      return;
    }
    pressed.current = open && details.reason === "trigger-press";
    group?.setOpenId((current) => (open ? popoverId : current === popoverId ? null : current));
  }, [group, popoverId]);
  const open = group?.openId === popoverId;
  return { portal, open, rootProps: { ...(group ? { open } : {}), onOpenChange } };
}

function InvocationPopoverFrame({
  container,
  className,
  tone,
  title,
  subtitle,
  closeLabel,
  onWheel,
  children,
}: {
  container: ReturnType<typeof useAppPortalContainer>["container"];
  className: string;
  tone: string;
  title: ReactNode;
  subtitle: ReactNode;
  closeLabel: string;
  onWheel?: (e: React.WheelEvent) => void;
  children: ReactNode;
}) {
  return (
    <Popover.Portal container={container}>
      <Popover.Positioner side="bottom" align="start" sideOffset={8} collisionPadding={12} className="app-invocation-positioner z-[80]">
        <Popover.Popup
          render={<PaperPopover />}
          className={className}
          data-tone={tone}
          onClick={(e) => e.stopPropagation()}
          onWheel={onWheel}
        >
          <div className={INVOCATION_HEADING_CLASS}>
            <div>
              <Popover.Title className={INVOCATION_TITLE_CLASS}>{title}</Popover.Title>
              <p className={INVOCATION_MACHINE_CLASS}>{subtitle}</p>
            </div>
            <Popover.Close
              className={INVOCATION_CLOSE_CLASS}
              aria-label={closeLabel}
            ><X size={16} /></Popover.Close>
          </div>
          {children}
        </Popover.Popup>
      </Popover.Positioner>
    </Popover.Portal>
  );
}

function MentionProseCard({
  card,
  sourceMention,
  labelContent,
  title,
  ariaLabel,
  className,
  launching,
  children,
}: {
  card: ReturnType<typeof useInvocationPopover>; sourceMention: string; labelContent?: ReactNode;
  title: string; ariaLabel: string; className: string; launching?: boolean; children: ReactNode;
}) {
  return (
    <Popover.Root {...card.rootProps}>
      <Popover.Trigger
        ref={card.portal.triggerRef}
        {...hoverTriggerProps(true)}
        className={className}
        data-launching={launching ? "true" : undefined}
        aria-label={ariaLabel}
      >
        {labelContent ?? sourceMention}
      </Popover.Trigger>
      <InvocationPopoverFrame
        container={card.portal.container}
        className={`${INVOCATION_POPUP_CLASS} app-intent-popup`}
        tone="neutral"
        title={title}
        subtitle={sourceMention}
        closeLabel="Close"
      >
        {children}
      </InvocationPopoverFrame>
    </Popover.Root>
  );
}

export function MentionOnlyChip({ rejection, labelContent, onStart }: {
  rejection: SerializedAgentInvocationRejection;
  labelContent?: ReactNode;
  onStart?: () => Promise<void>;
}) {
  const card = useInvocationPopover();
  const [starting, setStarting] = useState<"idle" | "starting" | "sent" | "failed">("idle");
  const start = async () => {
    if (!onStart || starting === "starting" || starting === "sent") return;
    setStarting("starting");
    try {
      await onStart();
      setStarting("sent");
    } catch { setStarting("failed"); }
  };
  return (
    <MentionProseCard
      card={card} sourceMention={rejection.sourceMention} labelContent={labelContent} title="Mentioned"
      className={INTENT_DECLINED_CLASS} launching={starting === "starting" || starting === "sent"}
      ariaLabel={`${rejection.sourceMention}: mentioned, not started. Show details`}
    >
      <Popover.Description className={INTENT_READING_CLASS}>This message names the Agent without asking it to start, so none was started.</Popover.Description>
      {onStart && (
        <button
          type="button"
          className="app-intent-launch inline-flex items-center gap-1.5 mb-[10px] px-3 py-[7px] border border-[color-mix(in_oklab,oklch(0.72_0.16_70)_45%,var(--border))] rounded-[10px] bg-[color-mix(in_oklab,oklch(0.72_0.16_70)_12%,transparent)] text-foreground font-semibold cursor-pointer transition-[background-color,transform] duration-160 hover:enabled:bg-[color-mix(in_oklab,oklch(0.72_0.16_70)_22%,transparent)] active:enabled:scale-[.97] disabled:cursor-default disabled:opacity-80 [&_svg]:text-[oklch(0.68_0.16_70)] data-[state=launching]:[&_[data-slot=animated-icon]]:animate-[intent-zap_700ms_ease-in-out_infinite_alternate] motion-reduce:data-[state=launching]:[&_[data-slot=animated-icon]]:animate-none"
          data-state={starting}
          disabled={starting === "starting" || starting === "sent"}
          onClick={() => void start()}
        >
          <AnimatedIcon icon={Zap} aria-hidden="true" size={14} />
          {starting === "starting" ? "Starting…" : starting === "sent" ? "Start requested" : "Start"}
        </button>
      )}
      {starting === "failed" && <p
        role="alert"
        className="app-invocation-action-error text-destructive"
      >The start was not accepted. Refresh the message and try again.</p>}
      <p className={INVOCATION_DESC_CLASS}>An Agent starts one with <code>⟦say launch⟧</code>.</p>
    </MentionProseCard>
  );
}

function useBefore(until: number | undefined): boolean {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (until === undefined || now >= until) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.max(0, until - Date.now()) + 20);
    return () => clearTimeout(timer);
  }, [now, until]);
  return until !== undefined && now < until;
}

export function MentionStopChip({ invocation, receipts, sentAt, pending, unavailable, notices }: {
  invocation: AgentStopInvocation; receipts: readonly SerializedAgentStop[]; sentAt?: string;
  pending?: boolean; unavailable?: boolean; notices?: readonly CommandNotice[];
}) {
  const fresh = useBefore(sentAt && receipts.length === 0 && !unavailable ? Date.parse(sentAt) + STOP_RECEIPT_PENDING_MS : undefined);
  const view = stopView(receipts, {
    fresh: Boolean(pending) || fresh,
    unavailable: Boolean(unavailable),
    notices,
  });
  const extra = (notices ?? []).filter((n) => n.body !== view.detail);
  const { agentName, ordinal: parsedOrdinal } = parseTargetAddress(invocation.target, invocation.all);
  const ordinal = receipts.length === 1 ? receipts[0]?.instanceOrdinal : parsedOrdinal;
  const machines = [...new Set(receipts.map((s) => s.machineName).filter((n): n is string => Boolean(n)))];
  const named = receipts.find((s) => s.targetName)?.targetName || agentName;
  return (
    <InvocationChip
      label={stripAt(invocation.text)} labelContent={invocation.text} name={named} instanceOrdinal={ordinal}
      face={addressedAgentFace({
        name: named,
        harness: receipts.find((s) => s.targetHarness)?.targetHarness,
        address: `@${agentName}`,
      })}
      sourceAddress={invocation.text}
      subtitle={machines.length === 1 ? machines[0]! : machines.length > 1 ? `${machines.length} machines` : "Selected machine"}
      view={view} context={extra.length ? <NoticeLines notices={extra} /> : undefined}
    />
  );
}

function cleanNoticeBody(body: string, locale: ReturnType<typeof useReaderLocale>): string {
  const cleaned = body
    .replace(/\s*\[[a-z][a-z0-9_.-]{1,79}\]\s*$/u, "")
    .replace(/\s*\([a-z][a-z0-9_.-]{1,79}\)\s*$/u, "")
    .replace(/^Reborn failed \[[a-z][a-z0-9_.-]{1,79}\]\.\s*/u, "")
    .trim();
  return failureReasonCopy(cleaned || body, locale).primary;
}

function NumberedStepLines({ steps }: { readonly steps: readonly string[] }) {
  return (
    <>
      {steps.map((step, i) => (
        <p key={step} className={INVOCATION_DESC_CLASS}>{steps.length > 1 ? `${i + 1}. ` : ""}{step}</p>
      ))}
    </>
  );
}

function NoticeLines({
  notices,
  agent,
  machineId,
  harness,
  onRetry,
}: {
  notices: readonly CommandNotice[];
  agent?: string;
  machineId?: string;
  harness?: string;
  onRetry?: () => Promise<void>;
}) {
  const locale = useReaderLocale();
  const token = useAuthToken();
  const userId = useOptionalAuthUserId() ?? undefined;
  return (
    <>
      {notices.map((notice) => {
        if (!agent || !notice.code || !Object.hasOwn(STARTUP_FAILURES, notice.code)) {
          return <p
            key={notice.messageId}
            className={INVOCATION_DESC_CLASS}
          >{cleanNoticeBody(notice.body, locale)}</p>;
        }
        const words = startupFailureWords(notice.code, locale, { agent });
        const cause = notice.body.split(/\n\s*\n/u).slice(1).join("\n").trim();
        return (
          <Fragment key={notice.messageId}>
            <p className={INVOCATION_DESC_CLASS}><strong>{words.title}</strong></p>
            <p className={INVOCATION_DESC_CLASS}>{words.explanation}</p>
            {cause && <p className={INVOCATION_CODE_CLASS}>{cause}</p>}
            <NumberedStepLines steps={words.steps} />
            {notice.code === "harness_missing" && token && userId && machineId && harness && (
              <div className="mt-2">
                <HarnessInstallButton
                  token={token}
                  userId={userId}
                  machineId={machineId}
                  harness={harness}
                  onInstalled={onRetry}
                />
              </div>
            )}
          </Fragment>
        );
      })}
    </>
  );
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
      tone === "error" ? statusInkClass("alert") : tone === "waiting" ? statusInkClass("attention") : "text-muted-foreground",
    ),
    ariaLabel: text,
  };
}

export function MentionTurnInterruptChip({ invocation, sentAt, notices }: {
  invocation: AgentInterruptInvocation; sentAt?: string; notices?: readonly CommandNotice[];
}) {
  const hasReceipt = Boolean(notices?.some((n) => n.turnInterruptOutcomes?.length || n.body));
  const fresh = useBefore(sentAt && !hasReceipt ? Date.parse(sentAt) + TURN_INTERRUPT_RECEIPT_PENDING_MS : undefined);
  const view = turnInterruptView(notices, { fresh });
  const { agentName, ordinal } = parseTargetAddress(invocation.target, invocation.all);
  return (
    <InvocationChip
      label={stripAt(invocation.text)}
      labelContent={invocation.text}
      name={agentName}
      instanceOrdinal={ordinal}
      face={addressedAgentFace({ name: agentName, address: `@${agentName}` })}
      sourceAddress={invocation.text}
      subtitle="Interrupt turn"
      view={view}
      trailing={inlineReceiptTrailing(hasReceipt ? view.detail : undefined, view.tone, "turn-interrupt-receipt")}
    />
  );
}

export function MentionControlChip({ invocation, outcome, notice, sentAt, onRunCommand, notes }: {
  invocation: AgentControlInvocation; outcome?: AgentControlOutcomeRecord; notice?: CommandNotice;
  sentAt?: string; notes?: readonly CommandNotice[]; onRunCommand?: (body: string) => Promise<void>;
}) {
  const locale = useReaderLocale();
  const next = onRunCommand ? controlNextStep(invocation, outcome) : undefined;
  const fresh = useBefore(sentAt && !notice ? Date.parse(sentAt) + CONTROL_RECEIPT_PENDING_MS : undefined);
  const view = controlView(invocation, outcome, notice, { fresh });
  const { agentName, ordinal } = parseTargetAddress(invocation.target);
  const face = addressedAgentFace({ name: agentName, address: `@${agentName}` });
  const value = invocation.value;
  const valueAt = value && invocation.text.endsWith(value) ? invocation.text.length - value.length : -1;
  const labelContent = valueAt > 0 ? (
    <>
      <WrittenSummon
        mention={{ text: invocation.text.slice(0, valueAt), conditions: [] }}
        avatar={<MentionChipAvatar of={face} />}
      />
      <span className={SUMMON_CONDITION_CLASS}>{value}</span>
    </>
  ) : invocation.text;
  const options = outcome?.status === "catalog" ? outcome.options : [];
  const usedUp = outcome?.status === "catalog" ? outcome.usedUp ?? [] : [];
  const inlineSummary = outcome && (
    "summary" in outcome && outcome.summary ? outcome.summary
      : outcome.status === "switched" && outcome.nextTurn
        ? (locale === "zh" ? `下一轮起用 ${outcome.selected}` : `Next turn: ${outcome.selected}`)
        : undefined
  );
  const settlementState = outcome?.status === "switched" && outcome.nextTurn
    ? "queued" : outcome && "settlement" in outcome ? outcome.settlement : undefined;
  return (
    <InvocationChip
      label={stripAt(invocation.text)} labelContent={labelContent} avatarInLabel={valueAt > 0}
      name={agentName} instanceOrdinal={ordinal} face={face} sourceAddress={invocation.text}
      subtitle={invocation.kind === "model" ? "Model" : "Effort"} view={view}
      trailing={inlineReceiptTrailing(inlineSummary, view.tone, "control-switch-receipt", { "data-control-settlement": settlementState })}
      action={next && {
        label: next.label,
        busyLabel: "Sending…",
        explanation: next.explanation,
        failure: "That was not sent. Try again.",
        run: () => onRunCommand!(next.body),
      }}
      lead={notes?.length ? <NoticeLines notices={notes} /> : undefined}
      context={
        options.length ? (
          <>
            <p className={INVOCATION_DESC_CLASS}>
              {options.map((option, i) => (
                <Fragment key={option}>
                  {i > 0 && " "}
                  <code data-current={option === (outcome as { current?: string }).current || undefined}>{option}</code>
                </Fragment>
              ))}
            </p>
            {usedUp.map(({ option, resetsAt }) => (
              <p
                key={option}
                className={INVOCATION_DESC_CLASS}
              ><code>{option}</code> provider quota used up until {formatZonedDateTime(resetsAt)}.</p>
            ))}
          </>
        ) : undefined
      }
    />
  );
}

export function MentionRefusedLifecycleChip({ kind, text, agentName, ordinal, successor, notices }: {
  kind: LifecycleKind;
  text: string;
  agentName: string;
  ordinal: number;
  successor?: string;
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
    lead = (
      <>
        {words.explanation && <p className={INVOCATION_DESC_CLASS}>{words.explanation}</p>}
        {words.steps.length > 0 && (
          <>
            <p className={INVOCATION_DESC_CLASS}><strong>{chrome.stepsLabel}</strong></p>
            <NumberedStepLines steps={words.steps} />
          </>
        )}
      </>
    );
    details = (
      <>
        <p className={INVOCATION_DESC_CLASS}>{chrome.rawLabel}</p>
        {notices.map((n) => <p key={n.messageId} className={INVOCATION_CODE_CLASS}>{n.body}</p>)}
      </>
    );
  }
  return (
    <InvocationChip
      presentation="inspector"
      inspectorId={`refused:${kind}:${agentName}:${ordinal}:${notices[0]?.messageId ?? text}`}
      label={stripAt(text)}
      labelContent={text}
      name={agentName}
      instanceOrdinal={String(ordinal)}
      face={addressedAgentFace({ name: agentName, address: `@${agentName}` })}
      sourceAddress={text}
      subtitle={kind === "reborn" ? "Reborn" : "Handoff"}
      view={view}
      lead={lead}
      details={details}
      errorCode={code}
    />
  );
}

export function MentionLaunchHintChip({ rejection, labelContent }: {
  rejection: SerializedAgentInvocationRejection;
  labelContent?: ReactNode
}) {
  const card = useInvocationPopover();
  const locale = useReaderLocale();
  const title = LAUNCH_HINT_TITLES.find(([code]) => errorCodeEquals(rejection.code, code))?.[1] ?? "How to start";
  return (
    <MentionProseCard
      card={card}
      sourceMention={rejection.sourceMention}
      labelContent={labelContent}
      title={title}
      className={`${INTENT_DECLINED_CLASS} app-mention-launch-hint`}
      ariaLabel={`${rejection.sourceMention}: ${title}. Show details`}
    >
      <Popover.Description className={INTENT_READING_CLASS}>{launchFailureCopy(rejection.code, locale)}</Popover.Description>
    </MentionProseCard>
  );
}

export function MentionSummonPending({ labelContent, avatarInLabel, face, starting, fillKey }: {
  labelContent: ReactNode;
  avatarInLabel?: boolean;
  face?: FaceOf;
  starting: boolean;
  fillKey?: string;
}) {
  useEffect(() => {
    if (starting && fillKey) noteJevReading(fillKey);
  }, [starting, fillKey]);
  return (
    <span
      className={`${MENTION_INVOCATION_CLASS} app-mention-summon-written cursor-default!`}
      data-reading={starting ? "true" : undefined}
    >
      {face && !avatarInLabel && <MentionChipAvatar of={face} />}
      <span className={MENTION_CHIP_LABEL_CLASS}>{labelContent}</span>
      {starting && (
        <span className={MENTION_INVOCATION_STATUS_CLASS} role="status">
          <span className="app-intent-reading-label font-semibold">Starting</span>
        </span>
      )}
    </span>
  );
}

export function MentionSummonSent({ name, failure }: { name: string; failure: string | null }) {
  const view: InvocationView = failure
    ? { ...invocationChipStatus("Failed", failure), terminal: true, steps: [] }
    : {
      ...invocationChipStatus("Starting", "Asking xMatrix to start the Agent.", true),
      terminal: false,
      steps: [{ label: "Request sent", status: "Dispatching", state: "current" }],
    };
  return (
    <InvocationChip
      presentation="inspector" inspectorId={`summon-sent:${name}:${failure ?? "pending"}`}
      label={name} name={name} face={{ kind: "agent", name, harness: name }} sourceAddress={`@${name}`}
      subtitle={failure ? "No new process was started" : "Selected machine"} view={view}
    />
  );
}

export function MentionInstanceCallChip({
  name,
  harness,
  conversation,
  busy,
  sent,
  execution,
  failure,
  onOpenConversation,
}: {
  name: string;
  harness: string;
  conversation: string | null;
  busy: boolean;
  sent: boolean;
  execution?: SerializedAgentMessageExecution;
  failure: string | null;
  onOpenConversation?: () => void;
}) {
  const working = execution?.state === "accepted" || execution?.state === "running";
  const now = useNow(1_000, working);
  const view = instanceCallView({ name, busy, sent, execution, failure, now });
  const open = onOpenConversation && conversation !== null ? (
    <button
      type="button"
      className="app-invocation-open mt-3 block border-0 bg-none p-0 font-semibold text-primary cursor-pointer hover:underline"
      onClick={onOpenConversation}
    >
      {execution?.finalReply ? "Open the reply" : `Open # ${conversation}`}
    </button>
  ) : undefined;
  return (
    <InvocationChip
      presentation="inspector"
      inspectorId={`instance-call:${name}:${conversation ?? ""}:${execution?.executionId ?? ""}`}
      label={name}
      name={name}
      face={{ kind: "agent", name, harness }}
      sourceAddress={`@${name}`}
      labelContent={<>@{name}{conversation !== null && <span className="app-mention-chip-conversation"># {conversation}</span>}</>}
      subtitle={conversation !== null ? `Live Instance in # ${conversation}` : "Live Instance"}
      view={view}
      context={open}
    />
  );
}

function InlineDeclarationControls() {
  const actions = useLiveBlockChipActions();
  const locale = useReaderLocale();
  if (!actions) return null;
  const copy = INLINE_DECL_COPY[locale === "zh" ? "zh" : "en"];
  const stopBubble = {
    onMouseDown: (e: React.MouseEvent) => e.preventDefault(),
    onPointerDown: (e: React.PointerEvent) => e.stopPropagation(),
    onClick: (e: React.MouseEvent) => e.stopPropagation(),
  };
  if (actions.armed) {
    return (
      <span
        contentEditable={false}
        data-testid="live-block-chip-delete-confirm"
        className="app-mention-delete-confirm absolute left-0 top-full z-30 pt-1.5 select-none"
        {...stopBubble}
      >
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[8px] bg-[color-mix(in_oklch,var(--destructive)_10%,var(--app-panel-paper,var(--background)))] px-2.5 py-1 text-[11.5px] font-medium leading-tight text-destructive shadow-[0_2px_10px_color-mix(in_oklab,var(--foreground)_10%,transparent)]">
          <span>{copy.armedPrompt(actions.stopsInstance, actions.armedByKeyboard, actions.targetLabel)}</span>
          <button
            type="button"
            data-testid="live-block-chip-delete-confirm-btn"
            onClick={actions.onConfirmDelete}
            className="cursor-pointer rounded-[5px] bg-destructive px-2 py-0.5 text-[11px] font-semibold text-destructive-foreground transition-opacity hover:opacity-90"
          >
            {copy.confirm}
          </button>
          <button
            type="button"
            data-testid="live-block-chip-delete-cancel-btn"
            onClick={actions.onCancelDelete}
            className="cursor-pointer rounded-[5px] px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-foreground/[0.08] hover:text-foreground"
          >
            {copy.cancel}
          </button>
        </span>
      </span>
    );
  }
  return (
    <span
      contentEditable={false}
      className="app-mention-inline-actions pointer-events-none absolute right-0 bottom-full z-30 pb-[4px] opacity-0 transition-opacity duration-150 group-hover/inv:pointer-events-auto group-hover/inv:opacity-100 group-focus-within/inv:pointer-events-auto group-focus-within/inv:opacity-100 select-none"
      {...stopBubble}
    >
      <span className="inline-flex items-center gap-0.5 rounded-[7px] bg-[var(--app-panel-paper,var(--background))] px-1 py-0.5 shadow-[0_2px_8px_color-mix(in_oklab,var(--foreground)_10%,transparent),inset_0_0_0_1px_color-mix(in_oklab,var(--foreground)_8%,transparent)]">
        <button
          type="button"
          data-testid="live-block-chip-edit"
          title={copy.editTitle}
          aria-label={copy.editAria(actions.targetLabel)}
          onClick={actions.onEdit}
          className="inline-flex size-5 cursor-pointer items-center justify-center rounded-[5px] text-muted-foreground transition-colors hover:bg-foreground/[0.08] hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          <Pencil className="size-3" aria-hidden="true" />
        </button>
        <button
          type="button"
          data-testid="live-block-chip-delete"
          title={copy.removeTitle(actions.stopsInstance, actions.targetLabel)}
          aria-label={copy.removeAria(actions.stopsInstance, actions.targetLabel)}
          onClick={actions.onArmDelete}
          className="inline-flex size-5 cursor-pointer items-center justify-center rounded-[5px] text-muted-foreground transition-colors hover:bg-destructive/15 hover:text-destructive focus-visible:outline-2 focus-visible:outline-ring"
        >
          <X className="size-3.5" aria-hidden="true" />
        </button>
      </span>
    </span>
  );
}

export function InvocationChip({
  label,
  labelContent,
  avatarInLabel,
  announcement,
  name,
  instanceOrdinal,
  destinationName,
  face,
  sourceAddress,
  subtitle,
  invocationId,
  errorCode,
  diagnosticId,
  view,
  decision,
  hideSettledStatus,
  lead,
  context,
  details,
  onRetry,
  action: offered,
  variant,
  jev,
  trailing,
  presentation = "popover",
  inspectorId,
  sourceMessageId,
  instanceId,
  channelId,
}: {
  variant?: "handoff";
  presentation?: "popover" | "inspector";
  inspectorId?: string;
  sourceMessageId?: string;
  instanceId?: string;
  channelId?: string;
  label: string;
  labelContent?: ReactNode;
  avatarInLabel?: boolean;
  announcement?: string;
  name: string;
  instanceOrdinal?: string;
  destinationName?: string;
  face: FaceOf;
  sourceAddress: string;
  subtitle: string;
  invocationId?: string;
  errorCode?: OpaqueErrorCode | DetailsErrorCode | string;
  diagnosticId?: string;
  view: InvocationView;
  decision?: PresentedRoutingDecision;
  hideSettledStatus?: boolean;
  lead?: ReactNode;
  context?: ReactNode;
  details?: ReactNode;
  onRetry?: () => Promise<void>;
  action?: InvocationAction;
  jev?: InvocationJevSource;
  trailing?: { content: ReactNode; className: string; ariaLabel: string };
}) {
  const inspector = useInvocationInspector();
  const fallbackId = useId();
  const resolvedInspectorId = inspectorId ?? `${sourceAddress}:${fallbackId}`;
  const useRightRail = presentation === "inspector" && Boolean(inspector?.available);
  const isInspected = useIsInvocationInspected(useRightRail ? resolvedInspectorId : undefined);
  const inlineActions = useLiveBlockChipActions();
  const { rootProps, portal } = useInvocationPopover();

  const action = useMemo<InvocationAction | undefined>(
    () => offered ?? (onRetry ? {
      label: "Retry startup",
      busyLabel: "Requesting retry…",
      failure: "The retry was not confirmed. Refresh status before trying again.",
      run: onRetry,
    } : undefined),
    [offered, onRetry],
  );
  const Icon = invocationStatusIcon(view);
  const focusStep = view.steps.find((s) => s.state === "current" || s.state === "failed")
    ?? (view.tone === "success" ? undefined : [...view.steps].reverse().find((s) => s.state === "done"));
  const liveStage = !view.terminal && focusStep?.state === "current" ? focusStep : undefined;
  const statusText = liveStage?.status ?? view.label;
  const titleNode = <>@{name}{instanceOrdinal && <>:{instanceOrdinal}</>}{destinationName && <> → @{destinationName}</>}</>;
  const plainTitle = `@${name}${instanceOrdinal ? `:${instanceOrdinal}` : ""}${destinationName ? ` → @${destinationName}` : ""}`;
  const detailProps: Pick<
    InvocationInspectorEntry,
    "view" | "jev" | "decision" | "lead" | "context" | "details" | "sourceAddress" | "errorCode" | "diagnosticId" | "invocationId" | "action"
  > = {
    view,
    jev,
    decision,
    lead,
    context,
    details,
    sourceAddress,
    errorCode,
    diagnosticId,
    invocationId,
    action,
  };

  const inspectorEntry = useMemo<InvocationInspectorEntry>(
    () => ({
      id: resolvedInspectorId, title: titleNode, plainTitle, subtitle, face, ...detailProps,
      sourceMessageId: sourceMessageId ?? jev?.messageId, instanceId, channelId: channelId ?? jev?.channelId,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [resolvedInspectorId, plainTitle, subtitle, face, view, sourceAddress, jev, decision, lead, context, details, errorCode, diagnosticId, invocationId, action, sourceMessageId, instanceId, channelId],
  );

  useEffect(() => {
    if (useRightRail && isInspected && inspector) inspector.syncActive(inspectorEntry);
  }, [useRightRail, isInspected, inspector, inspectorEntry]);

  const plainLabel = !labelContent ? `@${label}` : typeof labelContent === "string" ? labelContent : null;
  const chipBody = (
    <>
      {variant === "handoff" ? labelContent : (
        <span className={MENTION_CHIP_LABEL_CLASS}>
          {avatarInLabel ? labelContent : plainLabel !== null
            ? <WrittenSummon
              mention={{ text: plainLabel, conditions: [] }}
              avatar={<MentionChipAvatar of={face} />}
            />
            : <span className={SUMMON_ADDRESS_CLASS}><MentionChipAvatar of={face} />{labelContent}</span>}
        </span>
      )}
      {variant !== "handoff" && !hideSettledStatus && (
        <span className={MENTION_INVOCATION_STATUS_CLASS} contentEditable={false}>
          <AnimatedIcon
            icon={Icon} aria-hidden="true"
            className={view.animate ? "size-[0.9em] app-invocation-spinner animate-[invocation-spin_1.4s_linear_infinite] motion-reduce:animate-none" : "size-[0.9em]"}
          />
          {liveStage ? <span
            className={MENTION_INVOCATION_STEP_CLASS}
            data-state={liveStage.state}
          >{statusText}</span> : <span>{view.label}</span>}
        </span>
      )}
    </>
  );

  const chipClass = cn(
    variant === "handoff"
      ? "app-mention-handoff inline-flex flex-wrap items-center gap-x-[0.1em] gap-y-[0.2em] max-w-full align-baseline cursor-pointer has-[.app-summon-condition]:inline [&:has(.app-summon-condition)_.app-handoff-arrow]:align-middle"
      : MENTION_INVOCATION_CLASS,
    inlineActions && "group/inv relative",
    inlineActions?.armed && "outline outline-1 outline-dashed -outline-offset-1 outline-destructive/75",
  );
  const sharedChipAttrs = {
    className: chipClass,
    "data-tone": inlineActions?.armed ? "error" : view.tone,
    "data-armed-delete": inlineActions?.armed ? "true" : undefined,
    "aria-label": `@${label}: ${statusText}. ${announcement ? `${announcement}. ` : ""}Show invocation details`,
    onDoubleClick: inlineActions
      ? (e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        inlineActions.onEdit();
      }
      : undefined,
  };

  if (useRightRail && inspector) {
    const activate = () => { if (!inlineActions?.armed) inspector.toggle(inspectorEntry); };
    return (
      <span
        role="button"
        tabIndex={0}
        {...sharedChipAttrs}
        data-popup-open={isInspected ? "" : undefined}
        data-inspector-open={isInspected ? "true" : undefined}
        aria-expanded={isInspected}
        aria-controls={isInspected ? "invocation-inspector-panel" : undefined}
        title={subtitle && subtitle !== "Selected machine" ? `${plainTitle} · ${statusText} · ${subtitle}` : `${plainTitle} · ${statusText}`}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          activate();
        }}
        onKeyDown={(e: ReactKeyboardEvent<HTMLSpanElement>) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            e.stopPropagation();
            activate();
          }
        }}
      >
        {chipBody}
        {inlineActions && <InlineDeclarationControls />}
      </span>
    );
  }

  const allowHover = presentation === "popover";
  return (
    <Popover.Root {...rootProps}>
      <Popover.Trigger ref={portal.triggerRef} {...hoverTriggerProps(allowHover)} {...sharedChipAttrs}>
        {chipBody}
        {inlineActions && <InlineDeclarationControls />}
      </Popover.Trigger>
      {trailing && (
        <Popover.Trigger
          {...hoverTriggerProps(allowHover)}
          className={trailing.className}
          aria-label={trailing.ariaLabel}
        >
          {trailing.content}
        </Popover.Trigger>
      )}
      <InvocationPopoverFrame
        container={portal.container}
        className={INVOCATION_POPUP_CLASS}
        tone={view.tone}
        title={titleNode}
        subtitle={subtitle}
        closeLabel="Close invocation details"
        onWheel={(e) => e.stopPropagation()}
      >
        <div className="mt-3">
          <InvocationDetailBody
            {...detailProps}
            descriptionSlot={(detail) => <Popover.Description className={INVOCATION_DESC_CLASS}>{detail}</Popover.Description>}
          />
        </div>
      </InvocationPopoverFrame>
    </Popover.Root>
  );
}
