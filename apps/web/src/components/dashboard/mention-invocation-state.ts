import { agentPresetForLauncher, cleanRuntimeOperationFailure, errorCodeStartsWith, MENTION_BROADCAST_NAMES, mentionAddressTokens, parseBoundCollaboratorDeclarations, parseHandoffInstanceTarget, parseAutoLaunchMentions, rebornFailureCopy, scanMentionAddresses, summarizeStopReceipts, type CommandResultInterrupt, type CommandResultReusedInstance, type ProblemLocale, type SerializedAgentLaunch, type SerializedAgentStop,
  type SerializedAgentMessageExecution, type SerializedAgentInvocationRejection, type SerializedAgentContinuation, type AgentLaunchActivity, type AgentStopInvocation, type AgentInterruptInvocation,
  type AutoLaunchCondition, type AutoLaunchMention, type AutoLaunchTags, type AgentControlInvocation, type AgentControlOutcomeRecord,
  agentControlHandoffStatement, parseRebornInstanceMentions, parseHandoffInstanceMentions, type FaceOf } from "@xmatrix/protocol";
import { declarationInvocations, successorMention } from "./declaration-invocations";
import { noticesNaming, type CommandNotice } from "./command-notices";

export type InvocationTone = "active" | "waiting" | "error" | "success" | "neutral";
/** The whole chip vocabulary. A launch's words answer the one question it
 *  raises — did it start reasoning — so a new runtime phase maps onto an
 *  existing answer instead of introducing another word; a stop and a model or
 *  effort switch answer theirs the same way. Runtime detail belongs in
 *  `detail` and the steps. A page's `@` calling a live Instance is the one
 *  exception: the page shows no conversation beneath it, so its chip follows
 *  the call to its end — Sent, Queued behind what the Instance is doing,
 *  Working, then Replied or Done. */
export type InvocationChip = "Starting" | "Started" | "Sent" | "Queued" | "Working" | "Replied" | "Done" | "Failed" | "Stopped" | "Stopping" | "Unconfirmed" |
  "Switching" | "Switched" | "Cancelled" | "Options" | "Not found" | "Not stopped" | "Blocked" | "Denied" | "Ignored" |
  "Interrupting" | "Interrupted" | "Idle" | "Unsupported";
export type InvocationStep = { label: string; at?: string; state: "done" | "current" | "unknown" | "failed";
  /** A short fact about how the step resolved, shown beside its label. */
  note?: string;
  /** What the chip says while this step is in progress: one -ing word, two only when one cannot say it. */
  status?: string };
export type InvocationView = {
  label: InvocationChip; tone: InvocationTone; detail: string; animate: boolean;
  steps: InvocationStep[]; terminal: boolean; executionId?: string;
};

const CHIP_TONE: Record<InvocationChip, InvocationTone> = {
  Starting: "active", Started: "success", Sent: "waiting", Queued: "waiting", Working: "active", Replied: "success",
  Done: "success", Failed: "error", Stopped: "neutral",
  Stopping: "active", Unconfirmed: "waiting",
  Switching: "active", Switched: "success", Cancelled: "neutral", Options: "neutral", "Not found": "error", "Not stopped": "neutral",
  Blocked: "error", Denied: "error", Ignored: "neutral",
  Interrupting: "active", Interrupted: "success", Idle: "neutral", Unsupported: "waiting",
};
/** Only a startup, a stop, an interrupt, a switch or a page call's turn still in progress may spin. */
export function invocationChipStatus(label: InvocationChip, detail: string, animate = false) {
  return { label, tone: CHIP_TONE[label], detail,
    animate: animate && (label === "Starting" || label === "Stopping" || label === "Interrupting" || label === "Switching" || label === "Working") };
}

/** How long a turn has run, as a page's Agent says it has been thinking. */
export function workingFor(startedAt: string, now: number): string {
  const seconds = Math.max(0, Math.round((now - Date.parse(startedAt)) / 1000));
  return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)} min`;
}

/**
 * A page's `@` that called a live Instance in its conversation, followed to its end. Nothing starts, so each word is
 * what the Instance is doing with the message: not yet taken (Sent, or Queued while it finishes something else),
 * Working on it, and Replied — or Done when its turn ended without a reply.
 */
export function instanceCallView(input: {
  name: string; busy: boolean; sent: boolean; failure: string | null; now: number;
  execution?: SerializedAgentMessageExecution;
}): InvocationView {
  const { name, busy, sent, failure, now, execution } = input;
  const sentStep: InvocationStep = { label: "Message sent", state: "done" };
  const taken = execution && { label: "Taken by the Instance", state: "done" as const, at: execution.startedAt };
  const failed = failure ?? (execution && (execution.state === "failed" || execution.state === "interrupted")
    ? "Its turn on this did not finish. Its conversation says why." : null);
  if (failed) {
    return { ...invocationChipStatus("Failed", failed), terminal: true,
      steps: [{ label: "Message sent", state: failure ? "failed" : "done" }, ...(taken ? [taken] : [])] };
  }
  if (execution?.finalReply) {
    return { ...invocationChipStatus("Replied", `${name} replied in its conversation.`), terminal: true,
      steps: [sentStep, taken!, { label: "Replied", state: "done", at: execution.finalReply.committedAt }] };
  }
  if (execution && execution.state !== "accepted" && execution.state !== "running") {
    return { ...invocationChipStatus("Done", `${name} finished its turn on this without a reply.`), terminal: true,
      steps: [sentStep, taken!, { label: "Turn ended", state: "done", at: execution.finishedAt ?? execution.updatedAt }] };
  }
  if (execution) {
    const elapsed = workingFor(execution.startedAt, now);
    return { ...invocationChipStatus("Working", `${name} is working on it.`, true), terminal: false,
      steps: [sentStep, taken!, { label: "Reply", status: `Working ${elapsed}`, state: "current" }] };
  }
  if (sent && busy) {
    return { ...invocationChipStatus("Queued", `${name} is finishing something else; it takes this next.`),
      terminal: false, steps: [sentStep, { label: "Taken by the Instance", status: "Queued", state: "current" }] };
  }
  if (sent) {
    return { ...invocationChipStatus("Sent", `Sent to ${name}; it has not taken it yet.`), terminal: false,
      steps: [sentStep, { label: "Taken by the Instance", status: "Sent", state: "current" }] };
  }
  return { ...invocationChipStatus("Starting", `Telling ${name} in its conversation.`, true), terminal: false,
    steps: [{ label: "Message sent", status: "Sending", state: "current" }] };
}

const REASONING_PHASES = new Set(["turn_running", "turn_retrying", "turn_completed", "turn_failed",
  "turn_interrupted", "turn_unknown", "run_delivery_failed"]);
/** `at` completes a sub-step; `began` is evidence from inside it, which proves
 *  the earlier sub-steps without completing this one. */
type StartupStep = { label: string; status: string; at?: string; began?: string; waiting: string };

/** A startup answers one question: did the Agent start reasoning? What the
 *  turn later does — replies, stops, exits — belongs to the Run, never to the
 *  invocation that started it. Every step sits on one list. Each one is
 *  confirmed by its own evidence or by any later one, since a later checkpoint
 *  cannot happen without the earlier ones. */
function startupView(input: {
  lead: InvocationStep; startup: StartupStep[]; activity?: AgentLaunchActivity; reasoningAt?: string; reasoning: boolean;
  failed: boolean; stopped: boolean; failureMessage?: string; queued?: boolean; unavailable: boolean;
}): InvocationView {
  const { activity, reasoning, unavailable } = input;
  const startup: InvocationStep[] = input.startup.map(({ label, status, at }) => ({ label, status, at, state: "unknown" }));
  let later = reasoning;
  for (let index = startup.length - 1; index >= 0; index--) {
    if (startup[index]!.at || later) startup[index]!.state = "done";
    later ||= Boolean(startup[index]!.at || input.startup[index]!.began);
  }
  const pendingIndex = startup.findIndex((step) => step.state !== "done");
  const pending = startup[pendingIndex];
  const failure = cleanRuntimeOperationFailure(activity?.operationFailure);
  const failureDetail = failure ? `${operationFailureStageLabel(failure.stage)}: ${operationFailureDescription(failure)}` : undefined;
  const failed = !reasoning && (input.failed || activity?.phase === "wrapper_startup_failed" ||
    activity?.runStatus === "failed" || activity?.runStatus === "exited");
  const stopped = !reasoning && !failed && (input.stopped || activity?.runStatus === "stopped");
  if (pending) pending.state = failed ? "failed" : stopped ? "unknown" : "current";
  const steps: InvocationStep[] = [input.lead,
    ...startup,
    { label: "Reasoning started", at: input.reasoningAt, state: reasoning ? "done" : "unknown" },
  ];
  const terminal = reasoning || failed || stopped;
  const note = unavailable ? " Status could not be refreshed; this is the last confirmed state."
    : !terminal && activity?.evidenceStale ? " The machine has not reported fresh progress." : "";
  const stale = unavailable || (!terminal && Boolean(activity?.evidenceStale));
  const result = (label: InvocationChip, detail: string, animate = false): InvocationView =>
    ({ ...invocationChipStatus(label, `${detail}${note}`.trim(), animate && !stale), steps, terminal: label !== "Starting" });
  if (reasoning) return result("Started", "");
  if (failed) return result("Failed", failureDetail || input.failureMessage ||
    `Startup stopped at “${pending?.label ?? "Startup"}”. The process exited before reasoning started.`);
  if (stopped) return result("Stopped", "Stopped before reasoning started.");
  const retry = activity?.connectionRetry;
  const retrying = retry ? ` ${retry.kind === "channel_join" ? "Channel join" : retry.kind === "credential_refresh" ? "Credential refresh" : "Connection"} attempt ${retry.attempt}.` : "";
  return result("Starting", `${failureDetail ? `${failureDetail} ` : ""}${input.startup[pendingIndex]?.waiting ?? "Waiting for the first turn."}${retrying}`,
    !input.queued);
}

const startupCheckpoint = (activity: AgentLaunchActivity | undefined, phase: string) =>
  activity?.startupSteps?.find((step) => step.phase === phase)?.at;
const reasoningReported = (activity: AgentLaunchActivity | undefined) =>
  Boolean(activity && (REASONING_PHASES.has(activity.phase ?? "") || activity.runStatus === "completed"));
function channelStartup(activity: AgentLaunchActivity | undefined, connectedAt?: string): StartupStep[] {
  return [
    { label: "Joined channel", status: startupCheckpoint(activity, "relay_registered") ? "Joining" : "Connecting", at: activity?.wrapperReadyAt || startupCheckpoint(activity, "channel_joined"),
      began: startupCheckpoint(activity, "relay_registered") || connectedAt,
      waiting: startupCheckpoint(activity, "relay_registered") ? "Joining this channel."
        : connectedAt ? "Waiting for the client to confirm its connection." : "Connecting to the server." },
    { label: "Runtime ready", status: "Initializing", at: startupCheckpoint(activity, "runtime_ready"), waiting: "Initializing the runtime." },
  ];
}

/** Selecting an environment, starting it, then the first turn. */
export function summonView(launch: SerializedAgentLaunch, records: readonly SerializedAgentMessageExecution[] = [], unavailable = false): InvocationView {
  const activity = launch.activity;
  const execution = launchExecution(launch, records);
  const reasoningAt = startupCheckpoint(activity, "turn_running") || execution?.startedAt || launch.firstReplyAt;
  const decision = launch.routingDecision;
  return { ...startupView({
    lead: { label: "Environment selected", at: decision?.evaluatedAt, state: "done" },
    startup: [
      { label: "Machine accepted", status: launch.machineReconnecting ? "Reconnecting" : launch.daemonOffline ? "Queuing" : "Dispatching",
        at: launch.admittedAt,
        waiting: launch.machineReconnecting ? "Machine reconnecting — starts when it's back."
          : launch.daemonOffline ? "The command is queued until the selected machine reconnects."
          : launch.commandDurableAt ? "Waiting for the machine to accept the command." : "Preparing the machine command." },
      { label: "Process started", status: "Spawning", at: startupCheckpoint(activity, "cwd_ready") || launch.spawnedAt,
        waiting: launch.spawnedAt ? "Preparing the working directory." : "Creating the process." },
      ...channelStartup(activity, launch.connectedAt),
    ],
    activity, reasoningAt, reasoning: Boolean(reasoningAt || execution || reasoningReported(activity)),
    failed: launch.state === "failed", stopped: launch.state === "cancelled", failureMessage: launch.errorMessage,
    // A machine that is only restarting is moments away: its wait keeps moving.
    queued: launch.daemonOffline && !launch.machineReconnecting, unavailable,
  }), executionId: execution?.executionId };
}

/** Positive Channel-local ordinal (`:N`) parsed from a launch's `instanceId` (`<channelId>:<N>`). */
function launchInstanceOrdinal(launch: Pick<SerializedAgentLaunch, "instanceId">): number | undefined {
  const match = /:([1-9]\d{0,8})$/u.exec(launch.instanceId?.trim() ?? "");
  return match ? Number(match[1]) : undefined;
}

function launchExecution(launch: SerializedAgentLaunch, records: readonly SerializedAgentMessageExecution[]) {
  return records.filter(record => record.channelId === launch.channelId && record.sourceMessageId === launch.sourceMessageId &&
    record.runId === launch.runId && record.instanceId === launch.instanceId)
    .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt) || b.executionId.localeCompare(a.executionId))[0];
}

/** A reborn or handoff is a startup too: the predecessor stops, then the
 *  successor Run starts and begins reasoning. A reborn is shown from the
 *  moment it is accepted, so every wait before its successor Run exists —
 *  and every way it can fail there — reads like a summon's. */
export function continuationView(record: SerializedAgentContinuation, unavailable = false, locale: ProblemLocale = "en"): InvocationView {
  const { activity, reborn } = record;
  const reasoningAt = startupCheckpoint(activity, "turn_running");
  const handedOff = record.kind === "handoff" ? record.handoffFencedAt : record.predecessorExitedAt;
  const failureMessage = reborn?.state === "failed" ? rebornFailureCopy(reborn.errorCode, locale) : undefined;
  return startupView({
    lead: { label: record.kind === "handoff" ? "Handoff requested" : "Reborn requested", at: record.createdAt, state: "done" },
    startup: [
      { label: record.kind === "handoff" ? "Handoff recorded" : "Previous process stopped",
        status: record.kind === "handoff" ? "Handing off" : "Stopping", at: handedOff,
        waiting: reborn?.stopRequired === false ? "Preparing to resume the original session."
          : "Stopping the previous process. The machine must confirm it before the session can resume." },
      // A successor without an intent is the Run itself: it exists from the start.
      { label: "Successor Run created", status: "Creating", at: record.runCreatedAt ?? (reborn ? undefined : record.createdAt),
        waiting: "Creating the successor Run." },
      ...(reborn ? [{ label: "Machine accepted", status: "Dispatching", at: reborn.state === "spawned" ? reborn.updatedAt : undefined,
        began: startupCheckpoint(activity, "cwd_ready"),
        waiting: "Waiting for the machine to accept the resume command." }] : []),
      { label: "Process started", status: "Spawning", at: startupCheckpoint(activity, "cwd_ready"), waiting: "Preparing the working directory." },
      ...channelStartup(activity),
    ],
    activity, reasoningAt, reasoning: Boolean(reasoningAt || reasoningReported(activity)),
    failed: Boolean(failureMessage), stopped: false, unavailable,
    ...(failureMessage ? { failureMessage } : {}),
  });
}

/** The registration launch a handoff started, matched by the mention as written
 *  (or its head before conditions for historical records). The newest one wins. */
export function handoffSuccessorLaunch(
  launches: readonly SerializedAgentLaunch[] | undefined,
  mentionText: string,
  headText?: string,
): SerializedAgentLaunch | undefined {
  return launches?.filter(launch => launch.sourceMention === mentionText ||
    (headText !== undefined && launch.sourceMention === headText))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
}

/** One side of a handoff: what that Agent is doing about the work now, in
 *  the same tones every invocation chip uses. */
export interface HandoffSide { label: string; tone: InvocationTone }
export interface HandoffView { source: HandoffSide; successor: HandoffSide; flowing: boolean }

/** How long a written handoff with no successor record still reads as in
 *  flight: picking `@auto`, or starting on another machine. */
export const HANDOFF_UNRECORDED_FLIGHT_MS = 3 * 60_000;

/** Each Agent of a handoff carries its own state, so the card shows the work
 *  leaving one and arriving at the other. Without a successor record the
 *  handoff is in flight only while it is fresh; after that it shows names. */
export function handoffView(record: SerializedAgentContinuation | undefined,
  input: { auto: boolean; fresh: boolean; unavailable?: boolean }): HandoffView {
  if (!record) {
    return input.fresh
      ? { source: { label: "Handing off", tone: "active" },
        successor: { label: input.auto ? "Picking" : "Starting", tone: "active" }, flowing: true }
      : { source: { label: "", tone: "neutral" }, successor: { label: "", tone: "neutral" }, flowing: false };
  }
  const view = continuationView(record, input.unavailable);
  const successor: HandoffSide = view.label === "Started" ? { label: "Took over", tone: view.tone }
    : { label: view.label, tone: view.tone };
  const source: HandoffSide = record.handoffFencedAt ? { label: "Handed off", tone: "neutral" }
    : view.tone === "error" ? { label: "Kept its work", tone: "neutral" }
      : { label: "Handing off", tone: "active" };
  return { source, successor, flowing: view.tone === "active" };
}

export function splitMentionContinuations(text: string, records: readonly SerializedAgentContinuation[], allowed?: (start: number) => boolean) {
  const tokens = mentionAddressTokens(records.map(record => record.sourceName));
  return splitRecordedMentions(text, tokens, written => {
    const candidates = records.filter(record => record.sourceMention === written);
    return candidates.length === 1
      ? { kind: "continuation" as const, text: written, record: candidates[0] }
      : undefined;
  }, allowed);
}

/** Written handoffs (`@source:n:handoff:@successor [conditions]`), parsed with
 *  the shared grammar the Hub executes, so the card draws exactly what runs. */
export function splitHandoffMentions(text: string, allowed?: (start: number) => boolean) {
  const segments: Array<{ kind: "text"; text: string } | ({ kind: "handoff"; text: string } & WrittenHandoff)> = [];
  let start = 0;
  for (const mention of parseHandoffInstanceMentions(text)) {
    if (allowed && !allowed(mention.start)) continue;
    if (mention.start > start) segments.push({ kind: "text", text: text.slice(start, mention.start) });
    segments.push({
      kind: "handoff",
      text: text.slice(mention.start, mention.end),
      sourceName: mention.sourceAgentName,
      sourceOrdinal: mention.channelInstanceId,
      successorName: mention.successorName,
      successorText: text.slice(mention.successorStart, mention.end),
      headText: text.slice(mention.start, mention.headEnd),
      conditionFirst: mention.conditionFirst,
      tags: mention.tags,
      conditions: mention.conditions.map(condition => ({
        field: condition.field,
        start: condition.start - mention.successorStart,
        end: condition.end - mention.successorStart,
        valueStart: condition.valueStart - mention.successorStart,
      })),
    });
    start = mention.end;
  }
  if (start < text.length) segments.push({ kind: "text", text: text.slice(start) });
  return segments;
}

function splitRecordedMentions<T extends { kind: string; text: string }>(
  text: string, tokens: ReturnType<typeof mentionAddressTokens>,
  resolve: (written: string) => T | undefined, allowed?: (start: number) => boolean,
) {
  const segments: Array<{ kind: "text"; text: string } | T> = [];
  let start = 0;
  for (const match of scanMentionAddresses(text, tokens)) {
    if (allowed && !allowed(match.start)) continue;
    const segment = resolve(text.slice(match.start, match.end));
    if (!segment) continue;
    if (match.start > start) segments.push({ kind: "text", text: text.slice(start, match.start) });
    segments.push(segment);
    start = match.end;
  }
  if (start < text.length) segments.push({ kind: "text", text: text.slice(start) });
  return segments;
}

/** How long a just-sent stop shows "Stopping" before an empty receipt is "Unconfirmed". */
export const STOP_RECEIPT_PENDING_MS = 15_000;

/** The stop command's chip. Confirmation is the Machine's receipt, the
 * same place a launch shows that it started — not a second message. */
export function stopView(receipts: readonly SerializedAgentStop[], input: { fresh: boolean; unavailable: boolean;
  notices?: readonly CommandNotice[] }): InvocationView {
  /* No Run was fenced, so the Hub's notice is the whole answer: a resting
     Instance stopped, or nothing matched the name. */
  const settled = receipts.length === 0 ? input.notices?.find(notice => notice.stopOutcome) : undefined;
  if (settled) {
    const stopped = settled.stopOutcome === "stopped";
    const status = invocationChipStatus(stopped ? "Stopped" : "Not stopped", settled.body);
    return { ...status, tone: stopped ? "success" : status.tone, terminal: true,
      steps: [{ label: "Stop requested", state: "done" }, { label: stopped ? "Stopped" : "Nothing to stop", state: stopped ? "done" : "failed" }] };
  }
  const summary = summarizeStopReceipts(receipts);
  const waiting = receipts.length === 0 && input.fresh && !input.unavailable;
  const phase = waiting ? "accepted" as const : summary.phase;
  const count = receipts.length;
  const detail = input.unavailable && count === 0
    ? "Status could not be refreshed; this is the last confirmed state."
    : phase === "accepted"
      ? count > 1
        ? `Stop requested for ${count} agent instances. ${summary.accepted} still waiting for the Machine.`
        : "Stop requested. Waiting for the Machine to confirm the process has terminated."
      : phase === "confirmed"
        ? count > 1
          ? `Stopped ${count} agent instances. The Machine confirmed each process tree is terminated.`
          : "The Machine confirmed the process tree is terminated."
        : phase === "failed"
          ? "The Machine reported the stop failed, so the process may still be running."
          : "The stop was not confirmed.";
  const label: InvocationChip = phase === "accepted" ? "Stopping" : phase === "confirmed" ? "Stopped"
    : phase === "failed" ? "Failed" : "Unconfirmed";
  const requestedAt = receipts.map(stop => stop.requestedAt).sort()[0];
  const confirmedAt = receipts.map(stop => stop.confirmedAt).filter((at): at is string => Boolean(at)).sort().at(-1);
  const steps: InvocationStep[] = [
    { label: "Stop requested", at: requestedAt, state: count > 0 || waiting ? "done" : "unknown" },
    { label: "Machine confirmed", at: phase === "confirmed" ? confirmedAt : undefined,
      state: phase === "confirmed" ? "done" : phase === "failed" ? "failed" : phase === "accepted" ? "current" : "unknown" },
  ];
  const status = invocationChipStatus(label, detail, phase === "accepted");
  // The inline word is the phase. A current ladder step would print
  // "Machine confirmed" while the Machine has not answered yet.
  return { ...status, tone: phase === "confirmed" ? "success" : status.tone, steps, terminal: true };
}

/** How long a just-sent turn interrupt shows "Interrupting" before an empty receipt is "Unconfirmed". */
export const TURN_INTERRUPT_RECEIPT_PENDING_MS = 15_000;

/**
 * A `:interrupt` / `/interrupt` command's answer, keyed strictly on the Hub's
 * structured `outcomes` (falling back to neutral display for legacy notes
 * without `outcomes`) while preserving the receipt text verbatim.
 */
export function turnInterruptView(
  notices: readonly CommandNotice[] | undefined,
  input: { fresh: boolean },
): InvocationView {
  const receipt = notices?.find((notice) => notice.turnInterruptOutcomes?.length)
    ?? notices?.find((notice) => notice.body);
  if (receipt) {
    const outcomes = receipt.turnInterruptOutcomes;
    if (outcomes?.length) {
      const hasInterrupted = outcomes.some((entry) => entry.status === "interrupted");
      const hasIdle = outcomes.some((entry) => entry.status === "idle");
      const hasUnsupported = outcomes.some((entry) => entry.status === "unsupported");
      const hasError = outcomes.some((entry) => entry.status === "error" || entry.status === "no_instance");
      const label: InvocationChip = hasError && !hasInterrupted
        ? "Failed"
        : hasUnsupported && !hasInterrupted
          ? "Unsupported"
          : hasInterrupted
            ? "Interrupted"
            : hasIdle
              ? "Idle"
              : "Failed";
      const stepState: InvocationStep["state"] = label === "Failed" || label === "Unsupported" ? "failed" : "done";
      return {
        ...invocationChipStatus(label, receipt.body),
        terminal: true,
        steps: [
          { label: "Interrupt requested", state: "done" },
          { label: "Instance answered", at: receipt.sentAt, state: stepState },
        ],
      };
    }
    return {
      ...invocationChipStatus("Interrupted", receipt.body),
      tone: "neutral",
      terminal: true,
      steps: [
        { label: "Interrupt requested", state: "done" },
        { label: "Instance answered", at: receipt.sentAt, state: "done" },
      ],
    };
  }
  if (input.fresh) {
    return {
      ...invocationChipStatus("Interrupting", "Interrupting the current turn without stopping the Instance.", true),
      terminal: false,
      steps: [
        { label: "Interrupt requested", state: "done" },
        { label: "Waiting for Instance", status: "Interrupting", state: "current" },
      ],
    };
  }
  return {
    ...invocationChipStatus("Unconfirmed", "The Instance has not answered this interrupt."),
    terminal: true,
    steps: [
      { label: "Interrupt requested", state: "done" },
      { label: "Instance answered", state: "unknown" },
    ],
  };
}

/** How long a model or effort switch reads as in progress before its receipt is overdue. */
export const CONTROL_RECEIPT_PENDING_MS = 15_000;

/**
 * A `/model` or `/effort` statement's answer, drawn on the statement. The
 * Hub's receipt records what each statement came to; structured `nextTurn` and
 * `settlement` fields drive status and tone while `summary` supplies display text.
 */
export function controlView(invocation: AgentControlInvocation, outcome: AgentControlOutcomeRecord | undefined,
  notice: CommandNotice | undefined, input: { fresh: boolean }): InvocationView {
  const noun = invocation.kind;
  // Who answered: a model the Hub's quota reading already shows used up, or
  // an Instance with no connection, was never asked.
  const answeredBy = outcome?.status === "switched" && outcome.onWake ? "Recorded for its next wake"
    : outcome?.status === "switched" && outcome.nextTurn ? "Queued for next turn"
    : outcome?.status !== "error" ? "Instance answered"
    : outcome.starting ? "Instance not connected"
      : outcome.quotaExhausted?.resetsAt ? "Refused by xMatrix on the provider's quota reading" : "Instance answered";
  const result = (
    label: InvocationChip,
    detail: string,
    options: { animate?: boolean; pending?: boolean } = {},
  ): InvocationView => {
    const status = invocationChipStatus(label, detail, options.animate ?? false);
    const pending = Boolean(options.pending);
    const answered = label !== "Switching" && label !== "Unconfirmed" && !pending;
    return { ...status, terminal: answered, steps: [
      { label: invocation.value ? `Switch to ${invocation.value} requested` : `${noun === "model" ? "Models" : "Efforts"} requested`, state: "done" },
      { label: answeredBy, at: answered ? notice?.sentAt : undefined,
        ...(pending ? { status: label } : {}),
        state: label === "Not found" || label === "Failed" ? "failed"
          : answered ? "done"
          : label === "Switching" || pending ? "current" : "unknown" },
    ] };
  };
  if (outcome) {
    switch (outcome.status) {
      case "switched":
        // A resting Instance has nothing to switch: the choice waits for its wake.
        if (outcome.onWake) {
          return result("Queued", `@${outcome.target} is asleep. It starts ${noun === "model" ? "on" : "at effort"} ${outcome.selected} when it wakes.`);
        }
        // A busy Instance queues the switch for its next turn boundary.
        if (outcome.nextTurn) {
          return result("Queued", outcome.summary || `下一轮起用 ${outcome.selected}`, { pending: true });
        }
        return result("Switched", outcome.summary || `Now on ${outcome.selected}. A turn that was running was interrupted and continues on it.`);
      case "catalog":
        return result("Options", outcome.options.length
          ? `${outcome.options.length} ${noun === "model" ? "models" : "effort levels"} available${outcome.current ? `; current: ${outcome.current}` : ""}${outcome.usedUp?.length ? `; ${outcome.usedUp.length} used up` : ""}.`
          : `This Instance has not reported its ${noun === "model" ? "models" : "effort levels"}.`);
      case "no_instance":
        return result("Not found", `No live Instance answers to @${outcome.target}. Address one as @<agent>:<number>.`);
      case "error":
        if (outcome.settlement === "cancelled" || outcome.settlement === "superseded") {
          return result("Cancelled", outcome.summary || outcome.message);
        }
        return result("Failed", outcome.summary || `Could not switch the ${noun}: ${outcome.message}`);
    }
  }
  if (notice) return result(/^(?:Could not|xMatrix could not find)/iu.test(notice.body) ? "Failed" : "Switched", notice.body);
  return input.fresh ? result("Switching", `Waiting for the Instance to answer.`, { animate: true })
    : result("Unconfirmed", "The Instance has not answered this switch.");
}

/** What the author of a refused switch can do about it in place: one step,
 * said as what pressing it does, and the command that does it. */
export type ControlNextStep = { label: string; explanation?: string; body: string };

export function controlNextStep(invocation: AgentControlInvocation,
  outcome: AgentControlOutcomeRecord | undefined): ControlNextStep | undefined {
  if (outcome?.status !== "error") return undefined;
  // An Instance that was still starting takes the same statement once it runs.
  if (outcome.starting) return { label: "Send again", body: invocation.text };
  const quota = outcome.quotaExhausted;
  const machine = quota?.elsewhere?.[0];
  if (!quota || !machine) return undefined;
  // The step says the model it gets: the one that was asked for, on a Machine whose account still has it.
  return { label: `Continue on ${machine.machineName} with ${quota.model}`,
    explanation: `Stops @${invocation.target} and starts a new @${machine.harness} on ${machine.machineName} that continues its work on ${quota.model}. That machine's account still has quota for it.`,
    body: agentControlHandoffStatement(invocation.target, machine.harness, machine.machineName, quota.model) };
}

/** A reborn or handoff the Hub refused before any Run existed: its notice is the answer. */
export function lifecycleRefusalView(notices: readonly CommandNotice[], kind: "reborn" | "handoff"): InvocationView {
  const status = invocationChipStatus("Failed", notices.map(notice => notice.body).join("\n\n"));
  return { ...status, terminal: true, steps: [
    { label: kind === "reborn" ? "Reborn requested" : "Handoff requested", state: "done" },
    { label: "Refused", at: notices[0]?.sentAt, state: "failed" },
  ] };
}

/** Match only the exact, server-recorded address within a normal Markdown text run. */
export function splitMentionRejections(text: string, rejections: readonly SerializedAgentInvocationRejection[], allowed?: (start: number) => boolean) {
  const tokens = mentionAddressTokens(rejections.map((rejection) => rejection.targetRef));
  return splitRecordedMentions(text, tokens, written => {
    const rejection = rejections.find((rejection) => rejection.sourceMention === written);
    return rejection ? { kind: "rejection" as const, text: written, rejection } : undefined;
  }, allowed);
}



const FAILURE_STAGES: Record<string, string> = {
  "relay.await_confirmation": "Waiting for connection confirmation",
  "relay.authenticate": "Checking credentials", "relay.validate_binding": "Checking Run binding",
  "relay.replace_connection": "Replacing the connection", "relay.send_confirmation": "Sending connection confirmation",
  "relay.bind_delivery": "Binding message delivery", "relay.publish_presence": "Publishing connection state",
  "authority.request": "Authority request", "authority.access": "Checking access", "request.validate": "Checking the request",
};
export function operationFailureStageLabel(stage: string): string { return Object.hasOwn(FAILURE_STAGES, stage) ? FAILURE_STAGES[stage]! : "Runtime session"; }

export function operationFailureDescription(value: unknown): string | undefined {
  const failure = cleanRuntimeOperationFailure(value);
  if (!failure) return undefined;
  const reasons: Record<string, string> = {
    "relay.registration_timeout": "Server confirmation did not arrive before the registration deadline. The server may already have accepted the connection.",
    agent_run_not_live: "This Run is no longer active. Its credentials cannot start another execution.",
    agent_instance_not_live: "This instance is no longer active. Check the original invocation before starting another.",
    agent_run_binding_mismatch: "The process credentials do not match the active Run. Check its Run and instance references.",
    agent_connection_superseded: "A newer connection replaced this one. Check the active connection before restarting.",
    postgres_runtime_unavailable: "The runtime service is temporarily unavailable.",
    transaction_conflict: "The runtime service was busy with a conflicting change.",
    runtime_transaction_retry_exhausted: "The runtime service could not acquire its required state after bounded retries.",
    runtime_sql_contract_error: "The runtime service encountered an internal error. Use the diagnostic reference to investigate.",
    agent_run_forbidden: "The operation was refused for this Run. Refresh its state before requesting recovery.",
    forbidden: "The operation was refused. Check current access before retrying.",
    channel_not_found: "The channel context is unavailable to this Run.",
  };
  return Object.hasOwn(reasons, failure.code) ? reasons[failure.code]
    : "The runtime reported a failure at this step. Use its diagnostic reference to investigate.";
}

/** The harness an `@` names, for its face: the route that was selected, else
 *  the harness the address itself names by its syntax (`@grok`, or `harness:`
 *  on `@auto`). A name an Agent goes by is never read as a harness. */
export function invocationVendorHarness(input: {
  sourceMention?: string;
  routingDecision?: { rows?: ReadonlyArray<{ harness?: string; selected?: boolean }> };
}): string | undefined {
  return knownHarness(input.routingDecision?.rows?.find((row) => row.selected)?.harness)
    ?? knownHarness(writtenHarness(input.sourceMention));
}

function knownHarness(token: string | undefined): string | undefined {
  const value = token?.trim();
  return value && agentPresetForLauncher(value) ? value : undefined;
}

/** The face of the Agent an `@` addresses (protocol faces.ts): its harness's
 *  mark when the address names one, else the Instance its record names, which
 *  the face directory reads; letters only when neither is known. */
export function addressedAgentFace(input: {
  name: string;
  /** The harness the Hub recorded for the Agent; the address and routing are read only without it. */
  harness?: string;
  address?: string;
  instanceId?: string;
  routingDecision?: { rows?: ReadonlyArray<{ harness?: string; selected?: boolean }> };
}): FaceOf {
  return { kind: "agent", name: input.name,
    harness: input.harness
      ?? invocationVendorHarness({ sourceMention: input.address, routingDecision: input.routingDecision }) ?? null,
    id: input.instanceId ?? null };
}

/** A summon's face: the Agent its launch started. */
export function launchFace(launch: SerializedAgentLaunch, name = launch.targetName || "Agent"): FaceOf {
  return addressedAgentFace({ name, harness: launch.targetHarness, address: launch.sourceMention,
    instanceId: launch.instanceId, routingDecision: launch.routingDecision });
}

/** A reborn's or a handoff's two faces: the Instance the work left, and the one
 *  it went to, by the harness the handoff names (`:handoff:@codex`), else by its
 *  Instance. A reborn goes back to the Agent it left. */
export function continuationFaces(record: SerializedAgentContinuation): { source: FaceOf; successor: FaceOf } {
  const source = addressedAgentFace({ name: record.sourceName, instanceId: record.sourceInstanceId,
    ...(record.kind === "reborn" && record.targetHarness ? { harness: record.targetHarness } : {}) });
  if (record.kind === "reborn") return { source, successor: source };
  const written = parseHandoffInstanceTarget(record.sourceMention.replace(/^[@＠]/u, ""))?.successorName;
  return { source, successor: addressedAgentFace({ name: record.targetName, harness: record.targetHarness,
    address: written ? `@${written}` : undefined, instanceId: record.targetInstanceId }) };
}

/** The harness the summon's own text names (`@grok`, or `harness:` on
 *  `@auto`), read with the launch grammar itself. `@auto` alone names none. */
function writtenHarness(sourceMention: string | undefined): string | undefined {
  return sourceMention ? parseAutoLaunchMentions(sourceMention)[0]?.tags.harness : undefined;
}

export type WrittenHandoff = {
  sourceName: string;
  sourceOrdinal: number;
  successorName: string;
  successorText: string;
  headText: string;
  conditionFirst: boolean;
  tags: AutoLaunchTags;
  conditions: AutoLaunchCondition[];
};
type InteractionMention<Target> = { kind: "mention"; text: string; target: Target; token?: string };

/** A text run's pieces, each tagged with the presentation contract it renders
 *  through (docs/design/message-interaction-protocol.md); `null` is plain text. */
export type InteractionSegment<Target = unknown> =
  | { presentationRef: null; text: string }
  | { presentationRef: "handoff.v1" | "reborn.v1"; text: string; record: SerializedAgentContinuation; mention?: AutoLaunchMention }
  | { presentationRef: "handoff.v1"; text: string; written: WrittenHandoff }
  | { presentationRef: "launch.v1"; text: string; mention?: AutoLaunchMention;
    launch?: SerializedAgentLaunch; rejection?: SerializedAgentInvocationRejection; reused?: CommandResultReusedInstance; boundOrdinal?: number }
  | { presentationRef: "stop.v1"; text: string; invocation: AgentStopInvocation; receipts: readonly SerializedAgentStop[] }
  | { presentationRef: "turn-interrupt.v1"; text: string; invocation: AgentInterruptInvocation }
  | { presentationRef: "runtime-control.v1"; text: string; invocation: AgentControlInvocation;
    outcome?: AgentControlOutcomeRecord; notice?: CommandNotice }
  | { presentationRef: "handoff.v1" | "reborn.v1"; text: string; refused: readonly CommandNotice[];
    agentName: string; ordinal: number; successor?: string }
  | { presentationRef: "norn-instance.v1"; text: string }
  | { presentationRef: "mention.v1"; text: string; target: Target; token?: string }
  | { presentationRef: "interrupt.v1"; text: string; interrupts: readonly CommandResultInterrupt[] };

interface MessageLaunchMatches {
  /** Launch matched to an unbound summon starting at this exact offset in the source text. */
  readonly launchByStart: ReadonlyMap<number, SerializedAgentLaunch>;
  /** Rejection matched to an unbound summon starting at this exact offset in the source text. */
  readonly rejectionByStart: ReadonlyMap<number, SerializedAgentInvocationRejection>;
  /** Launch IDs claimed by bound `:N` declarations in the source text. */
  readonly boundLaunchIds: ReadonlySet<string>;
}

/**
 * Pure whole-message matcher binding launches and rejections 1-to-1 across all
 * operational bound (`@agent:N`) and unbound (`@agent` / `@auto`) summons in
 * `sourceBody`. Keeps bound `:N` launches from leaking onto unbound mentions in
 * other paragraphs, and prevents a single rejection from painting multiple
 * identical mentions as failed.
 */
function matchMessageLaunches(
  sourceBody: string,
  launches: readonly SerializedAgentLaunch[],
  rejections: readonly SerializedAgentInvocationRejection[],
  allowed: (start: number) => boolean = () => true,
): MessageLaunchMatches {
  const boundLaunchIds = new Set<string>();
  const launchByStart = new Map<number, SerializedAgentLaunch>();
  const rejectionByStart = new Map<number, SerializedAgentInvocationRejection>();
  if (!sourceBody || (!launches.length && !rejections.length)) {
    return { launchByStart, rejectionByStart, boundLaunchIds };
  }
  const claimedSpans: Array<{ start: number; end: number }> = [];
  for (const m of parseHandoffInstanceMentions(sourceBody)) {
    if (allowed(m.start)) claimedSpans.push({ start: m.start, end: m.end });
  }
  for (const m of parseRebornInstanceMentions(sourceBody)) {
    if (allowed(m.start)) claimedSpans.push({ start: m.start, end: m.end });
  }
  if (launches.length) {
    for (const decl of parseBoundCollaboratorDeclarations(sourceBody)) {
      if (!allowed(decl.start)) continue;
      if (claimedSpans.some((span) => decl.start < span.end && decl.end > span.start)) continue;
      const launch = launches
        .filter((item) => launchInstanceOrdinal(item) === decl.ordinal)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
      if (!launch) continue;
      boundLaunchIds.add(launch.launchId);
      claimedSpans.push({ start: decl.start, end: decl.end });
    }
  }
  const unboundMentions = parseAutoLaunchMentions(sourceBody).filter(
    (mention) =>
      allowed(mention.start) &&
      !claimedSpans.some((span) => mention.start < span.end && mention.end > span.start),
  );
  if (unboundMentions.length === 0) {
    return { launchByStart, rejectionByStart, boundLaunchIds };
  }
  const mentionCounts = new Map<string, number>();
  for (const mention of unboundMentions) {
    mentionCounts.set(mention.text, (mentionCounts.get(mention.text) ?? 0) + 1);
  }
  const availableLaunches = launches.filter((item) => !boundLaunchIds.has(item.launchId));
  const usedLaunchIds = new Set<string>();
  const unmatchedByText = new Map<string, AutoLaunchMention[]>();
  for (const mention of unboundMentions) {
    const remaining = availableLaunches.filter((item) => !usedLaunchIds.has(item.launchId));
    const exactLaunches = remaining.filter((item) => item.sourceMention === mention.text);
    const matchedLaunches = exactLaunches.length > 0
      ? exactLaunches
      : remaining.filter((item) =>
          (mention.tags.harness && item.targetHarness?.toLowerCase() === mention.tags.harness.toLowerCase())
          || (unboundMentions.length === 1 && remaining.length === 1),
        );
    const isDuplicateText = (mentionCounts.get(mention.text) ?? 0) > 1;
    const launch = matchedLaunches
      .sort((a, b) => (isDuplicateText
        ? a.createdAt.localeCompare(b.createdAt)
        : b.createdAt.localeCompare(a.createdAt)))[0];
    if (launch) {
      usedLaunchIds.add(launch.launchId);
      launchByStart.set(mention.start, launch);
    } else {
      const bucket = unmatchedByText.get(mention.text) ?? [];
      bucket.push(mention);
      unmatchedByText.set(mention.text, bucket);
    }
  }
  if (rejections.length > 0 && unmatchedByText.size > 0) {
    const rejectionsByText = new Map<string, SerializedAgentInvocationRejection[]>();
    for (const rejection of rejections) {
      const bucket = rejectionsByText.get(rejection.sourceMention) ?? [];
      bucket.push(rejection);
      rejectionsByText.set(rejection.sourceMention, bucket);
    }
    for (const [text, mentions] of unmatchedByText) {
      const matchingRejections = rejectionsByText.get(text);
      if (!matchingRejections?.length) continue;
      // When fewer rejections than remaining identical mentions exist (e.g. an edit
      // added a trailing summon that failed while an earlier one had no launch),
      // bind the trailing occurrences 1-to-1 instead of marking every occurrence failed.
      const startIndex = Math.max(0, mentions.length - matchingRejections.length);
      for (let i = 0; i < matchingRejections.length && startIndex + i < mentions.length; i += 1) {
        rejectionByStart.set(mentions[startIndex + i]!.start, matchingRejections[i]!);
      }
    }
  }
  return { launchByStart, rejectionByStart, boundLaunchIds };
}

export interface InteractionRecords<Target> {
  continuations?: readonly SerializedAgentContinuation[];
  rejections?: readonly SerializedAgentInvocationRejection[];
  launches?: readonly SerializedAgentLaunch[];
  /** The message's own stop command, when this run is that command's text. */
  stop?: { invocation: AgentStopInvocation; receipts: readonly SerializedAgentStop[] };
  /** The message's own non-destructive turn interrupt command (`@target:interrupt`). */
  turnInterrupt?: AgentInterruptInvocation;
  /** The message's own model and effort statements, when it is one. */
  controls?: readonly AgentControlInvocation[];
  /** Hub receipts for this message's command (command-notices.ts). */
  notices?: readonly CommandNotice[];
  /** Live Instances whose running turn this message's `@` interrupted. */
  interrupts?: readonly CommandResultInterrupt[];
  /** Existing Instances reused by a `reuse:` / `@target?` summon in this message. */
  reusedInstances?: readonly CommandResultReusedInstance[];
  /** Without launch status access, a written handoff stays the prose it was written as. */
  launchStatusUnavailable?: boolean;
  /** The leading Instance address of a Hub-authored Norn delivery. */
  nornInstanceAddress?: string;
  /** Read-state mentions in a run of plain text, from the Channel's member index. */
  mentions?: (text: string) => ReadonlyArray<{ kind: "text"; text: string } | InteractionMention<Target>>;
}

/**
 * One pass from a text run to the segments it renders as, each tagged with
 * its presentation contract. Server records claim their spans first — a
 * recorded continuation, then a written handoff, a recorded rejection, a
 * summon with its launch, and last a plain mention — and each later step only
 * reads the text earlier steps left, so one span never renders twice.
 * `allowed` says whether an address starting at that offset is operational.
 */
export function segmentMessageInteraction<Target>(text: string, records: InteractionRecords<Target>,
  allowed: (start: number) => boolean = () => true): InteractionSegment<Target>[] {
  type Segment = InteractionSegment<Target>;
  const refine = (segments: Segment[], split: (text: string, offset: number) => Segment[]): Segment[] => {
    const out: Segment[] = [];
    let offset = 0;
    for (const segment of segments) {
      if (segment.presentationRef === null) out.push(...split(segment.text, offset));
      else out.push(segment);
      offset += segment.text.length;
    }
    return out;
  };
  const plain = (value: string): Segment => ({ presentationRef: null, text: value });
  let segments: Segment[] = text ? [plain(text)] : [];
  // A whole-message command claims its own written span, once.
  const claim = (command: string, segment: Segment) => {
    let claimed = false;
    segments = refine(segments, (run, offset) => {
      const at = claimed ? -1 : run.indexOf(command);
      if (at < 0 || !allowed(at + offset)) return [plain(run)];
      claimed = true;
      const out: Segment[] = [];
      if (at > 0) out.push(plain(run.slice(0, at)));
      out.push(segment);
      if (at + command.length < run.length) out.push(plain(run.slice(at + command.length)));
      return out;
    });
  };
  const { stop, turnInterrupt, controls, notices } = records;
  if (controls?.length) {
    const receipt = notices?.find(notice => notice.controlOutcomes) ?? notices?.[0];
    controls.forEach((invocation, index) => claim(invocation.text, { presentationRef: "runtime-control.v1",
      text: invocation.text, invocation,
      ...(receipt?.controlOutcomes?.[index] ? { outcome: receipt.controlOutcomes[index] } : {}),
      ...(receipt ? { notice: receipt } : {}) }));
  }
  if (stop) claim(stop.invocation.text, { presentationRef: "stop.v1", text: stop.invocation.text,
    invocation: stop.invocation, receipts: stop.receipts });
  if (turnInterrupt) claim(turnInterrupt.text, { presentationRef: "turn-interrupt.v1", text: turnInterrupt.text,
    invocation: turnInterrupt });
  const declarations = declarationInvocations(records.launches ?? [], records.continuations ?? []);
  segments = refine(segments, (run, offset) => splitMentionContinuations(run, declarations.written,
    start => allowed(start + offset)).map(part => part.kind === "continuation"
    ? { presentationRef: part.record.kind === "reborn" ? "reborn.v1" : "handoff.v1", text: part.text, record: part.record }
    : plain(part.text)));
  // A reborn or handoff the Hub refused has no record; its notice names the address.
  if (notices?.length) {
    segments = refine(segments, (run, offset) => {
      const refused = [
        ...parseHandoffInstanceMentions(run).map(m => ({ ...m, kind: "handoff.v1" as const, agentName: m.sourceAgentName,
          successor: m.conditionFirst ? run.slice(m.successorStart, m.end) : `@${m.successorName}` })),
        ...parseRebornInstanceMentions(run).map(m => ({ ...m, kind: "reborn.v1" as const })),
      ].filter(m => allowed(m.start + offset)).sort((a, b) => a.start - b.start)
        .map(m => ({ ...m, notices: noticesNaming(notices, m.agentName, m.channelInstanceId) }))
        .filter(m => m.notices.length > 0);
      const out: Segment[] = [];
      let cursor = 0;
      for (const m of refused) {
        if (m.start < cursor) continue;
        if (m.start > cursor) out.push(plain(run.slice(cursor, m.start)));
        out.push({ presentationRef: m.kind, text: run.slice(m.start, m.end), refused: m.notices,
          agentName: m.agentName, ordinal: m.channelInstanceId, ...("successor" in m ? { successor: m.successor } : {}) });
        cursor = m.end;
      }
      if (cursor < run.length) out.push(plain(run.slice(cursor)));
      return out;
    });
  }
  if (!records.launchStatusUnavailable) {
    segments = refine(segments, (run, offset) => splitHandoffMentions(run, start => allowed(start + offset))
      .map(part => part.kind === "handoff"
        ? { presentationRef: "handoff.v1", text: part.text, written: {
          sourceName: part.sourceName, sourceOrdinal: part.sourceOrdinal, successorName: part.successorName,
          successorText: part.successorText, headText: part.headText, conditionFirst: part.conditionFirst,
          tags: part.tags, conditions: part.conditions,
        } }
        : plain(part.text)));
  }
  if (records.nornInstanceAddress) claim(records.nornInstanceAddress,
    { presentationRef: "norn-instance.v1", text: records.nornInstanceAddress });
  const spliceSpans = <S extends { readonly start: number; readonly end: number }>(
    run: string,
    spans: readonly S[],
    build: (span: S) => Segment | undefined,
  ): Segment[] => {
    const out: Segment[] = [];
    let cursor = 0;
    for (const span of spans) {
      const built = build(span);
      if (!built) continue;
      if (span.start > cursor) out.push(plain(run.slice(cursor, span.start)));
      out.push(built);
      cursor = span.end;
    }
    if (cursor < run.length) out.push(plain(run.slice(cursor)));
    return out;
  };
  const rejections = records.rejections ?? [];
  const launchMatches = matchMessageLaunches(text, declarations.roots, rejections, allowed);
  const replacement = (original: AutoLaunchMention, root?: SerializedAgentLaunch): Segment | undefined => {
    const current = root && !original.error && declarations.current.get(root.launchId);
    if (!current) return undefined;
    const { launch, record } = current;
    const mention = successorMention(original, launch, record);
    return record
      ? { presentationRef: "reborn.v1", text: original.text, record, mention }
      : { presentationRef: "launch.v1", text: original.text, launch, mention, boundOrdinal: launchInstanceOrdinal(launch) };
  };
  const claimedBoundIds = new Set<string>();
  segments = refine(segments, (run, offset) => {
    const boundDecls = parseBoundCollaboratorDeclarations(run);
    if (boundDecls.length === 0) return [plain(run)];
    return spliceSpans(run, boundDecls, (decl) => {
      if (!allowed(decl.start + offset)) return undefined;
      const launch = declarations.roots
        .filter((item) => !claimedBoundIds.has(item.launchId) && launchInstanceOrdinal(item) === decl.ordinal)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
      // Outside a birthplace block (no matching launch), a bare `@agent:N` stays
      // an ordinary mention. When explicit launch conditions (`machine:`, `model:`, …)
      // are attached, keep highlighting the bound declaration as a summon chip even
      // while launch records are refetching or unavailable.
      if (!launch && (decl.parsed.conditions.length === 0 || Boolean(decl.parsed.error))) return undefined;
      if (launch) claimedBoundIds.add(launch.launchId);
      const mention: AutoLaunchMention = {
        start: decl.start,
        end: decl.end,
        text: decl.text,
        tags: {
          ...decl.parsed.tags,
          ...(decl.parsed.tags.harness ? {} : { harness: decl.agent }),
        },
        conditions: decl.parsed.conditions,
        ...(decl.parsed.error ? { error: decl.parsed.error } : {}),
      };
      return replacement(mention, launch) ?? {
        presentationRef: "launch.v1",
        text: run.slice(decl.start, decl.end),
        mention,
        ...(launch ? { launch } : {}),
        boundOrdinal: decl.ordinal,
      };
    });
  });
  const reusedPool = records.reusedInstances ? [...records.reusedInstances] : [];
  const usedReusedIndexes = new Set<number>();
  const takeReusedFor = (mentionText: string): CommandResultReusedInstance | undefined => {
    const exactIdx = reusedPool.findIndex((item, idx) => !usedReusedIndexes.has(idx) && item.sourceMention === mentionText);
    if (exactIdx >= 0) {
      usedReusedIndexes.add(exactIdx);
      return reusedPool[exactIdx];
    }
    if (reusedPool.length === 1 && !usedReusedIndexes.has(0)) {
      usedReusedIndexes.add(0);
      return reusedPool[0];
    }
    return undefined;
  };
  segments = refine(segments, (run, offset) =>
    spliceSpans(run, parseAutoLaunchMentions(run), (mention) => {
      if (!allowed(mention.start + offset)) return undefined;
      const absStart = mention.start + offset;
      const launch = launchMatches.launchByStart.get(absStart);
      const rejection = launchMatches.rejectionByStart.get(absStart);
      const reused = !launch && !rejection ? takeReusedFor(mention.text) : undefined;
      if (mention.error && !rejection) return undefined;
      return replacement(mention, launch) ?? {
        presentationRef: "launch.v1",
        text: run.slice(mention.start, mention.end),
        mention,
        ...(launch ? { launch } : rejection ? { rejection } : reused ? { reused } : {}),
      };
    }),
  );
  segments = refine(segments, (run, offset) => splitMentionRejections(run,
    rejections.filter(item => !errorCodeStartsWith(item.code, "routing_")), start => allowed(start + offset))
    .map(part => part.kind === "rejection" ? { presentationRef: "launch.v1", text: part.text, rejection: part.rejection }
      : plain(part.text)));
  const mentions = records.mentions;
  if (mentions) {
    segments = refine(segments, (run, offset) => {
      let cursor = offset;
      return mentions(run).map(part => {
        const start = cursor;
        cursor += part.text.length;
        return part.kind === "mention" && allowed(start)
          ? { presentationRef: "mention.v1", text: part.text, target: part.target, token: part.token }
          : plain(part.text);
      });
    });
  }
  if (records.interrupts?.length) {
    const broadcastTokens = mentionAddressTokens(MENTION_BROADCAST_NAMES);
    segments = refine(segments, (run, offset) => {
      const out: Segment[] = [];
      let cursor = 0;
      for (const match of scanMentionAddresses(run, broadcastTokens)) {
        if (!allowed(match.start + offset)) continue;
        if (match.start > cursor) out.push(plain(run.slice(cursor, match.start)));
        out.push({ presentationRef: "interrupt.v1", text: run.slice(match.start, match.end), interrupts: records.interrupts! });
        cursor = match.end;
      }
      if (cursor < run.length) out.push(plain(run.slice(cursor)));
      return out;
    });
  }
  // Adjacent text pieces join back, so plain prose renders as one run.
  return segments.reduce<Segment[]>((out, segment) => {
    const last = out[out.length - 1];
    if (segment.presentationRef === null && last?.presentationRef === null) {
      out[out.length - 1] = plain(last.text + segment.text);
    } else out.push(segment);
    return out;
  }, []);
}

/** Elapsed wall-clock time across confirmed startup checkpoints, when meaningful (0.1s–1h). */
export function invocationStartupDuration(steps: readonly InvocationStep[]): string | null {
  const times = steps
    .map((step) => (step.at ? Date.parse(step.at) : Number.NaN))
    .filter((ms) => Number.isFinite(ms));
  if (times.length < 2) return null;
  const elapsedMs = Math.max(...times) - Math.min(...times);
  if (elapsedMs < 100 || elapsedMs > 3_600_000) return null;
  const seconds = elapsedMs / 1000;
  if (seconds < 10) return `${seconds.toFixed(1)}s`;
  if (seconds < 60) return `${Math.round(seconds)}s`;
  const mins = Math.floor(seconds / 60);
  const rem = Math.round(seconds % 60);
  return rem > 0 ? `${mins}m${rem}s` : `${mins}m`;
}
