"use client";

import { AnimatedIcon } from "@/components/ui/animated-icon";

import {
  createContext,
  Fragment,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type SetStateAction,
} from "react";
import { Popover } from "@base-ui/react/popover";
import { LiquidGlassCard } from "@/components/ui/material-surfaces";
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
  SUMMON_CONDITION_CLASS,
} from "./mention-chip-face";
import { formatZonedDateTime } from "./time-display";
import { MentionReplyRecovery } from "./mention-reply-recovery";
import { parsePresentedRoutingDecision, routingSelectionNote } from "./routing-decision-board";
import { HandoffArrowLabel, writtenHandoffSuccessor } from "./handoff-arrow";
import { useAppPortalContainer } from "./app-portal-container";
import { useNow } from "./agent-work-intent";
import { useReaderLocale } from "@/lib/onboarding-locale";
import { PROBLEM_COPY } from "@/lib/problem-copy";
import {
  useInvocationInspector,
  useIsInvocationInspected,
  useLiveBlockChipActions,
  type InvocationAction,
  type InvocationInspectorEntry,
  type InvocationJevSource,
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

const InvocationPopoverContext = createContext<{
  openId: string | null;
  setOpenId: Dispatch<SetStateAction<string | null>>;
} | null>(null);

export function InvocationPopoverGroup({ children }: { children: ReactNode }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const value = useMemo(() => ({ openId, setOpenId }), [openId]);
  return <InvocationPopoverContext.Provider value={value}>{children}</InvocationPopoverContext.Provider>;
}

function InvocationRuntimeDetails({
  activity,
  view,
  unavailable,
}: {
  activity?: AgentLaunchActivity;
  view: InvocationView;
  unavailable?: boolean;
}) {
  return (
    <>
      {activity?.operationFailure?.originStage && activity.operationFailure.originStage !== activity.operationFailure.stage && (
        <p className={INVOCATION_DESC_CLASS}>Origin: {operationFailureStageLabel(activity.operationFailure.originStage)}.</p>
      )}
      {activity?.connectionRetry && (
        <p className={INVOCATION_DESC_CLASS}>
          {activity.connectionRetry.kind === "channel_join"
            ? "Channel join retries"
            : activity.connectionRetry.kind === "credential_refresh"
              ? "Credential refresh retries"
              : "Connection retries"}
          : {activity.connectionRetry.attempt}.
          {activity.connectionRetry.nextAttemptAt && !view.terminal && !unavailable && !activity.evidenceStale && (
            <> Next attempt scheduled for {formatZonedDateTime(activity.connectionRetry.nextAttemptAt)}.</>
          )}
        </p>
      )}
      {activity?.observedAt && (
        <p className={INVOCATION_DESC_CLASS}>Machine evidence updated {formatZonedDateTime(activity.observedAt)}.</p>
      )}
    </>
  );
}

function RepositoryBaselineDetails({
  baseline,
}: {
  baseline: NonNullable<AgentLaunchActivity["repositoryBaseline"]>;
}) {
  return (
    <div className={INVOCATION_DESC_CLASS}>
      <p>
        Checkout base: <code>{baseline.baseRef} @ {baseline.baseOid}</code>
      </p>
      <p>{baseline.confirmedAt ? `Confirmed ${baseline.confirmedAt} (UTC).` : "Original confirmation time unavailable."}</p>
      {baseline.historyRewritten === true && (
        <p>The previous tip of this same remote branch was replaced or rolled back.</p>
      )}
      {baseline.remote && (
        <p>
          Remote snapshot: <code>{baseline.remote.baseRef} @ {baseline.remote.baseOid}</code>
          <br />
          Confirmed {baseline.remote.confirmedAt} (UTC).
        </p>
      )}
      {baseline.relationship === "diverged" && (
        <p>The recorded base is outside the confirmed remote history. The checkout was preserved.</p>
      )}
      {baseline.relationship === "ancestor" && (
        <p>The recorded base is an ancestor of this remote snapshot.</p>
      )}
      {baseline.relationship === "unknown" && (
        <p>Could not confirm whether the recorded base belongs to the current remote history.</p>
      )}
    </div>
  );
}

/**
 * Builds the canonical `InvocationInspectorEntry` for any `SerializedAgentLaunch`,
 * shared by both inline `@` summon chips and the right-rail Collaborators rows.
 */
export function buildLaunchInspectorEntry({
  launch,
  executions = [],
  unavailable,
  onRetry,
  notes,
  boundOrdinal,
  shared = false,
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
  const lead = summon.steps.findIndex((step) => step.label === "Environment selected");
  const view = {
    ...summon,
    steps: summon.steps.map((step, index) => (index === lead && selection ? { ...step, note: selection } : step)),
  };
  const activity = launch.activity;
  const execution = executions.find((record) => record.executionId === view.executionId && record.runId === launch.runId);
  const name = launch.targetName || launch.sourceMention?.replace(/^[@＠]/u, "") || "agent";
  const ordinal = boundOrdinal !== undefined ? String(boundOrdinal) : undefined;
  const face = launchFace({ ...launch, sourceMention: launch.sourceMention || `@${name}` }, name);
  const plainTitle = `@${name}${ordinal ? `:${ordinal}` : ""}`;
  const retryAction: InvocationAction | undefined =
    launch.state === "failed" && launch.retryable && onRetry && !unavailable
      ? {
          label: "Retry startup",
          busyLabel: "Requesting retry…",
          failure: "The retry was not confirmed. Refresh status before trying again.",
          run: () => onRetry(launch),
        }
      : undefined;

  return {
    id: `launch:${launch.launchId}`,
    title: plainTitle,
    plainTitle,
    subtitle: launch.activity?.hostName || "Selected machine",
    face,
    view,
    sourceAddress: launch.sourceMention || `@${name}`,
    jev: {
      channelId: launch.channelId,
      messageId: launch.sourceMessageId,
      sourceMention: launch.sourceMention || `@${name}`,
      ...(decision?.parameters ? { parameters: decision.parameters } : {}),
    },
    decision,
    invocationId: launch.launchId,
    errorCode: activity?.errorCode || launch.errorCode,
    diagnosticId: activity?.diagnosticId,
    action: retryAction,
    sourceMessageId: launch.sourceMessageId,
    instanceId: launch.instanceId,
    channelId: launch.channelId,
    context: (
      <>
        {shared && (
          <p className={INVOCATION_DESC_CLASS}>
            This mention shares the first invocation of this agent and lifecycle in this message.
          </p>
        )}
        {execution && !unavailable && <MentionReplyRecovery key={execution.id} execution={execution} />}
        {notes?.length ? <NoticeLines notices={notes} agent={`@${name}`} /> : null}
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

export function MentionContinuationChip({
  declaration,
  record,
  unavailable,
  launch,
}: {
  declaration?: { label: string; content: ReactNode };
  record: SerializedAgentContinuation;
  unavailable?: boolean;
  /** The successor's launch on a handoff, whose picks the card keeps showing. */
  launch?: SerializedAgentLaunch;
}) {
  const locale = useReaderLocale();
  const view = continuationView(record, unavailable, locale);
  const label = record.sourceName + record.sourceMention.slice(record.sourceName.length + 1);
  const handoff = record.kind === "handoff";
  const faces = continuationFaces(record);
  const written = handoff ? writtenHandoffSuccessor(record.sourceMention, launch) : {};
  const decision = launch ? parsePresentedRoutingDecision(launch.routingDecision) : undefined;
  return (
    <InvocationChip
      presentation="inspector"
      inspectorId={`continuation:${record.kind}:${record.runId}:${record.sourceMessageId}`}
      sourceMessageId={record.sourceMessageId}
      instanceId={record.targetInstanceId || record.sourceInstanceId}
      channelId={record.channelId}
      label={declaration?.label ?? label}
      name={declaration ? record.targetName : record.sourceName}
      variant={handoff ? "handoff" : undefined}
      labelContent={
        handoff ? (
          <HandoffArrowLabel
            sourceName={record.sourceName}
            sourceOrdinal={record.sourceOrdinal}
            sourceFace={faces.source}
            successorName={record.targetName}
            successorLabel={written.label}
            successorFace={faces.successor}
            view={handoffView(record, { auto: false, fresh: false, unavailable })}
            filled={written.filled}
          />
        ) : declaration?.content
      }
      destinationName={record.kind === "handoff" ? record.targetName : undefined}
      face={faces.successor}
      sourceAddress={record.sourceMention}
      view={view}
      decision={decision}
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
          {record.activity?.repositoryBaseline && (
            <RepositoryBaselineDetails baseline={record.activity.repositoryBaseline} />
          )}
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
  /** The address drawn with its own parts marked up; `label` still carries the plain text. */
  labelContent?: ReactNode;
  /** True when `labelContent` already glues the leading avatar to its opening token so narrow lines never orphan the icon. */
  avatarInLabel?: boolean;
  /** Parameters Jev filled, spoken with the address. The stored message is unchanged. */
  announcement?: string;
  launch: SerializedAgentLaunch;
  shared: boolean;
  executions?: readonly SerializedAgentMessageExecution[];
  unavailable?: boolean;
  onRetry?: (launch: SerializedAgentLaunch) => Promise<void>;
  /** What the Hub said about this summon's Runs, recorded on its message. */
  notes?: readonly CommandNotice[];
  /** Bound `:N` ordinal written into the document declaration once the instance connected. */
  boundOrdinal?: number;
}) {
  const entry = buildLaunchInspectorEntry({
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
      inspectorId={entry.id}
      sourceMessageId={launch.sourceMessageId}
      instanceId={launch.instanceId}
      channelId={launch.channelId}
      label={label}
      labelContent={labelContent}
      avatarInLabel={avatarInLabel}
      announcement={announcement}
      name={launch.targetName || label}
      instanceOrdinal={boundOrdinal !== undefined ? String(boundOrdinal) : undefined}
      face={entry.face!}
      view={entry.view}
      decision={entry.decision}
      hideSettledStatus={boundOrdinal !== undefined && entry.view.label === "Started"}
      sourceAddress={entry.sourceAddress}
      subtitle={entry.subtitle}
      invocationId={entry.invocationId}
      errorCode={entry.errorCode}
      diagnosticId={entry.diagnosticId}
      action={entry.action}
      context={entry.context}
      jev={entry.jev}
      details={entry.details}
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
  const decisionInvocationId =
    errorCodeEquals(rejection.code, "routing_parameter_selection_failed") && ordinal !== undefined
      ? `auto:${rejection.sourceMessageId}:${ordinal}`
      : undefined;
  // English keeps the Hub's own sentence, which names machines and versions; another language words the code.
  const locale = useReaderLocale();
  const rawCause = rejectionCause(rejection.message);
  const cause =
    locale === "en"
      ? failureReasonCopy(rawCause, locale).primary
      : launchRejectionCause(rejection.code, locale) ?? launchFailureCopy(rejection.code, locale);
  return (
    <InvocationChip
      presentation="inspector"
      inspectorId={`rejection:${rejection.invocationId}`}
      sourceMessageId={rejection.sourceMessageId}
      channelId={rejection.channelId}
      label={rejection.sourceMention.replace(/^[@＠]/u, "")}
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
      subtitle={
        errorCodeEquals(rejection.code, "registration_daemon_offline")
          ? "This machine is offline"
          : errorCodeStartsWith(rejection.code, "routing_")
            ? "Rejected before launch allocation"
            : "No new process was started"
      }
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
      // The subtitle already says nothing was started, so the detail is the cause alone.
      view={{
        ...invocationChipStatus(
          "Failed",
          unavailable ? `${cause} Status could not be refreshed; this is the last confirmed outcome.` : cause,
        ),
        terminal: true,
        steps: [],
      }}
    />
  );
}

/** Shared activation and group selection for invocation and prose-detail cards. */
function useInvocationPopover() {
  const group = useContext(InvocationPopoverContext);
  const popoverId = useId();
  const portal = useAppPortalContainer();
  const pressed = useRef(false);
  const onOpenChange = useCallback(
    (open: boolean, details: Popover.Root.ChangeEventDetails) => {
      // A leave timer may already be queued when a keyboard press pins the card.
      // Cancel that stale close, as a newly scheduled hover close would be ignored.
      if (!open && details.reason === "trigger-hover" && pressed.current) {
        details.cancel();
        return;
      }
      pressed.current = open && details.reason === "trigger-press";
      group?.setOpenId((current) => (open ? popoverId : current === popoverId ? null : current));
    },
    [group, popoverId],
  );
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
  onWheel?: (event: React.WheelEvent) => void;
  children: ReactNode;
}) {
  return (
    <Popover.Portal container={container}>
      <Popover.Positioner side="bottom" align="start" sideOffset={8} collisionPadding={12} className="app-invocation-positioner z-[80]">
        <Popover.Popup
          render={<LiquidGlassCard />}
          className={className}
          data-tone={tone}
          onClick={(event) => event.stopPropagation()}
          onWheel={onWheel}
        >
          <div className={INVOCATION_HEADING_CLASS}>
            <div>
              <Popover.Title className={INVOCATION_TITLE_CLASS}>{title}</Popover.Title>
              <p className={INVOCATION_MACHINE_CLASS}>{subtitle}</p>
            </div>
            <Popover.Close className={INVOCATION_CLOSE_CLASS} aria-label={closeLabel}>
              <X size={16} />
            </Popover.Close>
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
  card: ReturnType<typeof useInvocationPopover>;
  sourceMention: string;
  labelContent?: ReactNode;
  title: string;
  ariaLabel: string;
  className: string;
  launching?: boolean;
  children: ReactNode;
}) {
  const { rootProps, portal } = card;
  return (
    <Popover.Root {...rootProps}>
      <Popover.Trigger
        ref={portal.triggerRef}
        openOnHover
        delay={250}
        closeDelay={180}
        nativeButton={false}
        render={<span />}
        className={className}
        data-launching={launching ? "true" : undefined}
        aria-label={ariaLabel}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => event.stopPropagation()}
      >
        {labelContent ?? sourceMention}
      </Popover.Trigger>
      <InvocationPopoverFrame
        container={portal.container}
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

/**
 * A summon its send did not ask to start, such as an Agent's report naming
 * another Agent. It settles back into the author's prose — no avatar, no
 * status pill — with a dotted underline that opens why nothing started, and
 * the author can start it from there.
 */
export function MentionOnlyChip({
  rejection,
  labelContent,
  onStart,
}: {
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
    } catch {
      setStarting("failed");
    }
  };
  return (
    <MentionProseCard
      card={card}
      sourceMention={rejection.sourceMention}
      labelContent={labelContent}
      title="Mentioned"
      className={INTENT_DECLINED_CLASS}
      launching={starting === "starting" || starting === "sent"}
      ariaLabel={`${rejection.sourceMention}: mentioned, not started. Show details`}
    >
      <Popover.Description className={INTENT_READING_CLASS}>
        This message names the Agent without asking it to start, so none was started.
      </Popover.Description>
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
      {starting === "failed" && (
        <p role="alert" className="app-invocation-action-error text-destructive">
          The start was not accepted. Refresh the message and try again.
        </p>
      )}
      <p className={INVOCATION_DESC_CLASS}>
        An Agent starts one with <code>⟦say launch⟧</code>.
      </p>
    </MentionProseCard>
  );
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
export function MentionStopChip({
  invocation,
  receipts,
  sentAt,
  pending,
  unavailable,
  notices,
}: {
  invocation: AgentStopInvocation;
  receipts: readonly SerializedAgentStop[];
  sentAt?: string;
  pending?: boolean;
  unavailable?: boolean;
  /** What the Hub said about this stop beyond the receipts: queued, resting, nothing matched. */
  notices?: readonly CommandNotice[];
}) {
  const fresh = useBefore(
    sentAt && receipts.length === 0 && !unavailable ? Date.parse(sentAt) + STOP_RECEIPT_PENDING_MS : undefined,
  );
  const view = stopView(receipts, {
    fresh: Boolean(pending) || fresh,
    unavailable: Boolean(unavailable),
    notices,
  });
  // A notice that settled the chip is already its detail; the rest add to it.
  const extra = (notices ?? []).filter((notice) => notice.body !== view.detail);
  const agentName = invocation.all ? "all" : invocation.target.replace(/:[1-9]\d*$/u, "");
  const ordinal = receipts.length === 1 ? receipts[0]?.instanceOrdinal : invocation.target.match(/:([1-9]\d*)$/u)?.[1];
  const machines = [...new Set(receipts.map((stop) => stop.machineName).filter((name): name is string => Boolean(name)))];
  const named = receipts.find((stop) => stop.targetName)?.targetName || agentName;
  return (
    <InvocationChip
      label={invocation.text.replace(/^[@＠]/u, "")}
      labelContent={invocation.text}
      name={named}
      instanceOrdinal={ordinal}
      face={addressedAgentFace({
        name: named,
        harness: receipts.find((stop) => stop.targetHarness)?.targetHarness,
        address: `@${agentName}`,
      })}
      sourceAddress={invocation.text}
      subtitle={machines.length === 1 ? machines[0]! : machines.length > 1 ? `${machines.length} machines` : "Selected machine"}
      view={view}
      context={extra.length ? <NoticeLines notices={extra} /> : undefined}
    />
  );
}

/** Hub receipts as the popover reads them: the receipt's own words, once each. */
function cleanNoticeBody(body: string, locale: ReturnType<typeof useReaderLocale>): string {
  const withoutTrailingCode = body
    .replace(/\s*\[[a-z][a-z0-9_.-]{1,79}\]\s*$/u, "")
    .replace(/\s*\([a-z][a-z0-9_.-]{1,79}\)\s*$/u, "")
    .replace(/^Reborn failed \[[a-z][a-z0-9_.-]{1,79}\]\.\s*/u, "")
    .trim();
  return failureReasonCopy(withoutTrailingCode || body, locale).primary;
}

function NumberedStepLines({ steps }: { readonly steps: readonly string[] }) {
  return (
    <>
      {steps.map((step, index) => (
        <p key={step} className={INVOCATION_DESC_CLASS}>
          {steps.length > 1 ? `${index + 1}. ` : ""}
          {step}
        </p>
      ))}
    </>
  );
}

function NoticeLines({ notices, agent }: { notices: readonly CommandNotice[]; agent?: string }) {
  const locale = useReaderLocale();
  return (
    <>
      {notices.map((notice) => {
        if (!agent || !notice.code || !Object.hasOwn(STARTUP_FAILURES, notice.code)) {
          return (
            <p key={notice.messageId} className={INVOCATION_DESC_CLASS}>
              {cleanNoticeBody(notice.body, locale)}
            </p>
          );
        }
        const words = startupFailureWords(notice.code, locale, { agent });
        const cause = notice.body.split(/\n\s*\n/u).slice(1).join("\n").trim();
        return (
          <Fragment key={notice.messageId}>
            <p className={INVOCATION_DESC_CLASS}>
              <strong>{words.title}</strong>
            </p>
            <p className={INVOCATION_DESC_CLASS}>{words.explanation}</p>
            {cause && <p className={INVOCATION_CODE_CLASS}>{cause}</p>}
            <NumberedStepLines steps={words.steps} />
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
    content: (
      <span data-testid={testId} data-receipt-tone={tone} {...extraAttr}>
        {text}
      </span>
    ),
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
export function MentionTurnInterruptChip({
  invocation,
  sentAt,
  notices,
}: {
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
  return (
    <InvocationChip
      label={invocation.text.replace(/^[@＠]/u, "")}
      labelContent={invocation.text}
      name={agentName}
      instanceOrdinal={ordinal}
      face={addressedAgentFace({ name: agentName, address: `@${agentName}` })}
      sourceAddress={invocation.text}
      subtitle="Interrupt turn"
      view={view}
      trailing={inlineReceiptTrailing(inlineText, view.tone, "turn-interrupt-receipt")}
    />
  );
}

/** A `/model` or `/effort` statement, highlighted whole like the `@` it starts
 * with, its value marked where it sits, and the Instance's answer beside it:
 * the switch receipt is drawn here instead of as a message of its own. */
export function MentionControlChip({
  invocation,
  outcome,
  notice,
  sentAt,
  onRunCommand,
  notes,
}: {
  invocation: AgentControlInvocation;
  outcome?: AgentControlOutcomeRecord;
  notice?: CommandNotice;
  sentAt?: string;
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
  const labelContent =
    valueAt > 0 ? (
      <>
        {invocation.text.slice(0, valueAt)}
        <span className={SUMMON_CONDITION_CLASS}>{value}</span>
      </>
    ) : (
      invocation.text
    );
  const options = outcome?.status === "catalog" ? outcome.options : [];
  const usedUp = outcome?.status === "catalog" ? outcome.usedUp ?? [] : [];
  const inlineSummary =
    outcome
    && ("summary" in outcome && outcome.summary
      ? outcome.summary
      : outcome.status === "switched" && outcome.nextTurn
        ? `下一轮起用 ${outcome.selected}`
        : undefined);
  const settlementState =
    outcome?.status === "switched" && outcome.nextTurn
      ? "queued"
      : outcome && "settlement" in outcome
        ? outcome.settlement
        : undefined;
  return (
    <InvocationChip
      label={invocation.text.replace(/^[@＠]/u, "")}
      labelContent={labelContent}
      name={agentName}
      instanceOrdinal={ordinal}
      face={addressedAgentFace({ name: agentName, address: `@${agentName}` })}
      sourceAddress={invocation.text}
      subtitle={invocation.kind === "model" ? "Model" : "Effort"}
      view={view}
      trailing={inlineReceiptTrailing(inlineSummary, view.tone, "control-switch-receipt", {
        "data-control-settlement": settlementState,
      })}
      action={
        next && {
          label: next.label,
          busyLabel: "Sending…",
          explanation: next.explanation,
          failure: "That was not sent. Try again.",
          run: () => onRunCommand!(next.body),
        }
      }
      lead={notes?.length ? <NoticeLines notices={notes} /> : undefined}
      context={
        options.length ? (
          <>
            <p className={INVOCATION_DESC_CLASS}>
              {options.map((option, index) => (
                <Fragment key={option}>
                  {index > 0 && " "}
                  <code data-current={option === (outcome as { current?: string }).current || undefined}>{option}</code>
                </Fragment>
              ))}
            </p>
            {/* A model the provider refuses is still listed: it says until when. */}
            {usedUp.map(({ option, resetsAt }) => (
              <p key={option} className={INVOCATION_DESC_CLASS}>
                <code>{option}</code> provider quota used up until {formatZonedDateTime(resetsAt)}.
              </p>
            ))}
          </>
        ) : undefined
      }
    />
  );
}

/** A reborn or handoff the Hub refused before any Run existed. */
export function MentionRefusedLifecycleChip({
  kind,
  text,
  agentName,
  ordinal,
  successor,
  notices,
}: {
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
            <p className={INVOCATION_DESC_CLASS}>
              <strong>{chrome.stepsLabel}</strong>
            </p>
            <NumberedStepLines steps={words.steps} />
          </>
        )}
      </>
    );
    details = (
      <>
        <p className={INVOCATION_DESC_CLASS}>{chrome.rawLabel}</p>
        {notices.map((notice) => (
          <p key={notice.messageId} className={INVOCATION_CODE_CLASS}>
            {notice.body}
          </p>
        ))}
      </>
    );
  }
  return (
    <InvocationChip
      presentation="inspector"
      inspectorId={`refused:${kind}:${agentName}:${ordinal}:${notices[0]?.messageId ?? text}`}
      label={text.replace(/^[@＠]/u, "")}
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
export function MentionLaunchHintChip({
  rejection,
  labelContent,
}: {
  rejection: SerializedAgentInvocationRejection;
  labelContent?: ReactNode;
}) {
  const card = useInvocationPopover();
  const locale = useReaderLocale();
  const title = errorCodeEquals(rejection.code, "registration_machine_not_auto_assigned")
    ? LAUNCH_HINT_TITLES.registration_machine_not_auto_assigned
    : errorCodeEquals(rejection.code, "registration_machine_ambiguous")
      ? LAUNCH_HINT_TITLES.registration_machine_ambiguous
      : "How to start";
  const detail = launchFailureCopy(rejection.code, locale);
  return (
    <MentionProseCard
      card={card}
      sourceMention={rejection.sourceMention}
      labelContent={labelContent}
      title={title}
      className={`${INTENT_DECLINED_CLASS} app-mention-launch-hint`}
      ariaLabel={`${rejection.sourceMention}: ${title}. Show details`}
    >
      <Popover.Description className={INTENT_READING_CLASS}>{detail}</Popover.Description>
    </MentionProseCard>
  );
}

/** A written summon the Hub has not answered yet. Right after sending it is
 *  starting: xMatrix is choosing where it runs. The shimmer stops at the
 *  starting window even with no answer. `fillKey` remembers that moment, so
 *  parameters that arrive afterwards highlight once inside the same mention. */
export function MentionSummonPending({
  labelContent,
  avatarInLabel,
  face,
  starting,
  fillKey,
}: {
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
      className={`${MENTION_INVOCATION_CLASS} app-mention-summon-written cursor-default! hover:bg-[color-mix(in_oklab,var(--invocation-color)_12%,transparent)]! data-[reading=true]:[--invocation-color:oklch(0.62_0.16_285)]! data-[reading=true]:[--invocation-ink:oklch(0.45_0.14_285)]!`}
      data-reading={starting ? "true" : undefined}
    >
      {face && !avatarInLabel && <MentionChipAvatar of={face} />}
      <span className={MENTION_CHIP_LABEL_CLASS}>{labelContent}</span>
      {starting && (
        <span className={MENTION_INVOCATION_STATUS_CLASS} role="status">
          <span aria-hidden="true" className="opacity-40">·</span>
          <span className="app-intent-reading-label text-[var(--invocation-ink,var(--invocation-color))]">Starting</span>
        </span>
      )}
    </span>
  );
}

/** A summon written outside a message (a page's `@`) whose message holds no launch yet: on its way, or never sent. */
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
      presentation="inspector"
      inspectorId={`summon-sent:${name}:${failure ?? "pending"}`}
      label={name}
      name={name}
      face={{ kind: "agent", name, harness: name }}
      sourceAddress={`@${name}`}
      subtitle={failure ? "No new process was started" : "Selected machine"}
      view={view}
    />
  );
}

/**
 * An `@` that called a live Instance by name, in its own conversation: nothing starts, so the chip follows what the
 * Instance does with the message (instanceCallView), and names the conversation it was called in, which opens from it.
 */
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
  const open =
    onOpenConversation && conversation !== null ? (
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
      labelContent={
        <>
          @{name}
          {conversation !== null && <span className="app-mention-chip-conversation"># {conversation}</span>}
        </>
      }
      subtitle={conversation !== null ? `Live Instance in # ${conversation}` : "Live Instance"}
      view={view}
      context={open}
    />
  );
}

/**
 * Inline declarative action buttons layered gently onto a landed `@` chip inside
 * an editable `LiveBlockEditor`. Preserves the chip's existing highlight language
 * and only extends it with hover `Edit` / `×` controls and two-step delete
 * confirmation (triggered by clicking `×` or pressing Backspace/Delete at edge).
 */
function InlineDeclarationControls() {
  const actions = useLiveBlockChipActions();
  const locale = useReaderLocale();
  if (!actions) return null;

  if (actions.armed) {
    const promptText =
      locale === "zh"
        ? actions.stopsInstance
          ? actions.armedByKeyboard
            ? `再按删除移除并停止 ${actions.targetLabel}`
            : `移除并停止 ${actions.targetLabel}？`
          : actions.armedByKeyboard
            ? "再按删除移除声明"
            : "移除此声明？"
        : actions.stopsInstance
          ? actions.armedByKeyboard
            ? `Press delete again to remove & stop ${actions.targetLabel}`
            : `Remove & stop ${actions.targetLabel}?`
          : actions.armedByKeyboard
            ? "Press delete again to remove"
            : "Remove declaration?";
    return (
      <span
        contentEditable={false}
        data-testid="live-block-chip-delete-confirm"
        className="app-mention-delete-confirm absolute left-0 top-full z-30 pt-1.5 select-none"
        onMouseDown={(event) => event.preventDefault()}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => event.stopPropagation()}
      >
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[8px] bg-[color-mix(in_oklch,var(--destructive)_10%,var(--app-panel-paper,var(--background)))] px-2.5 py-1 text-[11.5px] font-medium leading-tight text-destructive shadow-[0_2px_10px_color-mix(in_oklab,var(--foreground)_10%,transparent)]">
          <span>{promptText}</span>
          <button
            type="button"
            data-testid="live-block-chip-delete-confirm-btn"
            onClick={actions.onConfirmDelete}
            className="cursor-pointer rounded-[5px] bg-destructive px-2 py-0.5 text-[11px] font-semibold text-destructive-foreground transition-opacity hover:opacity-90"
          >
            {locale === "zh" ? "确认" : "Confirm"}
          </button>
          <button
            type="button"
            data-testid="live-block-chip-delete-cancel-btn"
            onClick={actions.onCancelDelete}
            className="cursor-pointer rounded-[5px] px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-foreground/[0.08] hover:text-foreground"
          >
            {locale === "zh" ? "取消" : "Cancel"}
          </button>
        </span>
      </span>
    );
  }

  return (
    <span
      contentEditable={false}
      className="app-mention-inline-actions pointer-events-none absolute right-0 bottom-full z-30 pb-[4px] opacity-0 transition-opacity duration-150 group-hover/inv:pointer-events-auto group-hover/inv:opacity-100 group-focus-within/inv:pointer-events-auto group-focus-within/inv:opacity-100 select-none"
      onMouseDown={(event) => event.preventDefault()}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
    >
      <span className="inline-flex items-center gap-0.5 rounded-[7px] bg-[var(--app-panel-paper,var(--background))] px-1 py-0.5 shadow-[0_2px_8px_color-mix(in_oklab,var(--foreground)_10%,transparent),inset_0_0_0_1px_color-mix(in_oklab,var(--foreground)_8%,transparent)]">
        <button
          type="button"
          data-testid="live-block-chip-edit"
          title={locale === "zh" ? "编辑声明" : "Edit declaration"}
          aria-label={locale === "zh" ? `编辑 ${actions.targetLabel}` : `Edit ${actions.targetLabel}`}
          onClick={actions.onEdit}
          className="inline-flex size-5 cursor-pointer items-center justify-center rounded-[5px] text-muted-foreground transition-colors hover:bg-foreground/[0.08] hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          <Pencil className="size-3" aria-hidden="true" />
        </button>
        <button
          type="button"
          data-testid="live-block-chip-delete"
          title={
            locale === "zh"
              ? actions.stopsInstance
                ? `移除并停止 ${actions.targetLabel}`
                : "移除声明"
              : actions.stopsInstance
                ? `Remove & stop ${actions.targetLabel}`
                : "Remove declaration"
          }
          aria-label={
            locale === "zh"
              ? actions.stopsInstance
                ? `移除并停止 ${actions.targetLabel}`
                : `移除 ${actions.targetLabel}`
              : actions.stopsInstance
                ? `Remove & stop ${actions.targetLabel}`
                : `Remove ${actions.targetLabel}`
          }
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
  /** A handoff draws both Agents in its label, so it has no leading avatar. */
  variant?: "handoff";
  /** `"inspector"` opens in the right-hand Details rail (zero hover popover); `"popover"` keeps compact inline popover for receipts/controls. */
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
  /** Whose face leads the chip (protocol faces.ts). */
  face: FaceOf;
  sourceAddress: string;
  subtitle: string;
  invocationId?: string;
  errorCode?: OpaqueErrorCode | DetailsErrorCode | string;
  diagnosticId?: string;
  view: InvocationView;
  decision?: PresentedRoutingDecision;
  /** When `:N` is bound into the declaration text itself, omit the redundant inline `· Started` suffix while keeping click provenance. */
  hideSettledStatus?: boolean;
  lead?: ReactNode;
  context?: ReactNode;
  /** Evidence behind the answer, folded away with the address and diagnostic IDs. */
  details?: ReactNode;
  onRetry?: () => Promise<void>;
  /** The one thing to do about what the chip reports, said as what it does. */
  action?: InvocationAction;
  /** The message whose retained Jev decisions lead the timeline. */
  jev?: InvocationJevSource;
  /** Drawn after the chip as a second way to open the same card, such as a connector result's preview. */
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
    () =>
      offered
      ?? (onRetry
        ? {
            label: "Retry startup",
            busyLabel: "Requesting retry…",
            failure: "The retry was not confirmed. Refresh status before trying again.",
            run: onRetry,
          }
        : undefined),
    [offered, onRetry],
  );
  const Icon = invocationStatusIcon(view);
  // A settled success already says everything; restating its last step is noise.
  const focusStep =
    view.steps.find((step) => step.state === "current" || step.state === "failed")
    ?? (view.tone === "success" ? undefined : [...view.steps].reverse().find((step) => step.state === "done"));
  const liveStage = !view.terminal && focusStep?.state === "current" ? focusStep : undefined;
  const statusText = liveStage?.status ?? view.label;

  const titleNode = (
    <>
      @{name}
      {instanceOrdinal && <>:{instanceOrdinal}</>}
      {destinationName && <> → @{destinationName}</>}
    </>
  );
  const plainTitle = `@${name}${instanceOrdinal ? `:${instanceOrdinal}` : ""}${destinationName ? ` → @${destinationName}` : ""}`;

  const inspectorEntry = useMemo<InvocationInspectorEntry>(
    () => ({
      id: resolvedInspectorId,
      title: titleNode,
      plainTitle,
      subtitle,
      face,
      view,
      sourceAddress,
      jev,
      decision,
      lead,
      context,
      details,
      errorCode,
      diagnosticId,
      invocationId,
      action,
      sourceMessageId: sourceMessageId ?? jev?.messageId,
      instanceId,
      channelId: channelId ?? jev?.channelId,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      resolvedInspectorId,
      plainTitle,
      subtitle,
      face,
      view,
      sourceAddress,
      jev,
      decision,
      lead,
      context,
      details,
      errorCode,
      diagnosticId,
      invocationId,
      action,
      sourceMessageId,
      instanceId,
      channelId,
    ],
  );

  useEffect(() => {
    if (useRightRail && isInspected && inspector) {
      inspector.syncActive(inspectorEntry);
    }
  }, [useRightRail, isInspected, inspector, inspectorEntry]);

  const gluedPlainLabel = !labelContent
    ? (() => {
        const full = `@${label}`;
        const split = full.match(/^(\S+)([\s\S]*)$/u);
        return split ? (
          <>
            <span className="whitespace-nowrap"><MentionChipAvatar of={face} />{split[1]}</span>
            {split[2]}
          </>
        ) : (
          <span className="whitespace-nowrap"><MentionChipAvatar of={face} />{full}</span>
        );
      })()
    : typeof labelContent === "string"
      ? (() => {
          const split = labelContent.match(/^(\S+)([\s\S]*)$/u);
          return split ? (
            <>
              <span className="whitespace-nowrap"><MentionChipAvatar of={face} />{split[1]}</span>
              {split[2]}
            </>
          ) : (
            <span className="whitespace-nowrap"><MentionChipAvatar of={face} />{labelContent}</span>
          );
        })()
      : null;

  const chipBody = (
    <>
      {variant === "handoff" ? (
        labelContent
      ) : avatarInLabel ? (
        <span className={MENTION_CHIP_LABEL_CLASS}>{labelContent}</span>
      ) : gluedPlainLabel ? (
        <span className={MENTION_CHIP_LABEL_CLASS}>{gluedPlainLabel}</span>
      ) : (
        <>
          <MentionChipAvatar of={face} />
          <span className={MENTION_CHIP_LABEL_CLASS}>{labelContent}</span>
        </>
      )}
      {variant !== "handoff" && !hideSettledStatus && (
        <span className={MENTION_INVOCATION_STATUS_CLASS} contentEditable={false}>
          <span aria-hidden="true" className="opacity-40">·</span>
          <AnimatedIcon
            icon={Icon}
            aria-hidden="true"
            className={
              view.animate
                ? "size-[0.86em] app-invocation-spinner animate-[invocation-spin_1.4s_linear_infinite] motion-reduce:animate-none"
                : "size-[0.86em]"
            }
          />
          {liveStage ? (
            <span className={MENTION_INVOCATION_STEP_CLASS} data-state={liveStage.state}>
              {statusText}
            </span>
          ) : (
            <span>{view.label}</span>
          )}
        </span>
      )}
    </>
  );

  const chipBaseClass =
    variant === "handoff"
      ? "app-mention-handoff inline-flex flex-wrap items-center gap-x-[0.1em] gap-y-[0.2em] max-w-full align-baseline cursor-pointer has-[.app-summon-condition]:inline [&:has(.app-summon-condition)_.app-handoff-arrow]:align-middle"
      : MENTION_INVOCATION_CLASS;
  const armedClass = inlineActions?.armed
    ? "outline outline-1 outline-dashed -outline-offset-1 outline-destructive/75"
    : "";
  const effectiveTone = inlineActions?.armed ? "error" : view.tone;
  const ariaLabel = `@${label}: ${statusText}. ${announcement ? `${announcement}. ` : ""}Show invocation details`;

  if (useRightRail && inspector) {
    const activate = () => {
      if (inlineActions?.armed) return;
      inspector.toggle(inspectorEntry);
    };
    const onKeyDown = (event: ReactKeyboardEvent<HTMLSpanElement>) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        event.stopPropagation();
        activate();
      }
    };
    const trigger = (
      <span
        role="button"
        tabIndex={0}
        className={cn(chipBaseClass, inlineActions && "group/inv relative", armedClass)}
        data-tone={effectiveTone}
        data-popup-open={isInspected ? "" : undefined}
        data-inspector-open={isInspected ? "true" : undefined}
        data-armed-delete={inlineActions?.armed ? "true" : undefined}
        aria-label={ariaLabel}
        aria-expanded={isInspected}
        aria-controls={isInspected ? "invocation-inspector-panel" : undefined}
        title={subtitle && subtitle !== "Selected machine" ? `${plainTitle} · ${statusText} · ${subtitle}` : `${plainTitle} · ${statusText}`}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.stopPropagation();
          activate();
        }}
        onDoubleClick={
          inlineActions
            ? (event) => {
                event.preventDefault();
                event.stopPropagation();
                inlineActions.onEdit();
              }
            : undefined
        }
        onKeyDown={onKeyDown}
      >
        {chipBody}
        {inlineActions && <InlineDeclarationControls />}
      </span>
    );
    return trigger;
  }

  // Fallback compact popover (for connector receipts, stop/control chips, or
  // companion side-panel without a right rail). Inspector-mode chips never open on hover.
  const allowHover = presentation === "popover";
  return (
    <Popover.Root {...rootProps}>
      <Popover.Trigger
        ref={portal.triggerRef}
        openOnHover={allowHover}
        delay={250}
        closeDelay={180}
        nativeButton={false}
        render={<span />}
        className={cn(chipBaseClass, inlineActions && "group/inv relative", armedClass)}
        data-tone={effectiveTone}
        data-armed-delete={inlineActions?.armed ? "true" : undefined}
        aria-label={ariaLabel}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => event.stopPropagation()}
        onDoubleClick={
          inlineActions
            ? (event) => {
                event.preventDefault();
                event.stopPropagation();
                inlineActions.onEdit();
              }
            : undefined
        }
      >
        {chipBody}
        {inlineActions && <InlineDeclarationControls />}
      </Popover.Trigger>
      {trailing && (
        <Popover.Trigger
          openOnHover={allowHover}
          delay={250}
          closeDelay={180}
          nativeButton={false}
          render={<span />}
          className={trailing.className}
          aria-label={trailing.ariaLabel}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => event.stopPropagation()}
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
        onWheel={(event) => event.stopPropagation()}
      >
        <div className="mt-3">
          <InvocationDetailBody
            view={view}
            jev={jev}
            decision={decision}
            lead={lead}
            context={context}
            details={details}
            sourceAddress={sourceAddress}
            errorCode={errorCode}
            diagnosticId={diagnosticId}
            invocationId={invocationId}
            action={action}
            descriptionSlot={(detail) => (
              <Popover.Description className={INVOCATION_DESC_CLASS}>{detail}</Popover.Description>
            )}
          />
        </div>
      </InvocationPopoverFrame>
    </Popover.Root>
  );
}
