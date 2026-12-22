import {
  agentControlHandoffStatement,
  agentPresetForLauncher,
  cleanRuntimeOperationFailure,
  encodeMbtSentinelJson,
  errorCodeStartsWith,
  MENTION_BROADCAST_NAMES,
  mentionAddressTokens,
  parseAutoLaunchMentions,
  parseBoundCollaboratorDeclarations,
  parseHandoffInstanceMentions,
  parseHandoffInstanceTarget,
  parseRebornInstanceMentions,
  rebornFailureCopy,
  scanMentionAddresses,
  summarizeStopReceipts,
  unshieldLoneSurrogatesInValue,
  type AgentControlInvocation,
  type AgentControlOutcomeRecord,
  type AgentInterruptInvocation,
  type AgentLaunchActivity,
  type AgentStopInvocation,
  type AutoLaunchCondition,
  type AutoLaunchMention,
  type AutoLaunchTags,
  type CommandResultInterrupt,
  type CommandResultReusedInstance,
  type FaceOf,
  type ProblemLocale,
  type SerializedAgentContinuation,
  type SerializedAgentInvocationRejection,
  type SerializedAgentLaunch,
  type SerializedAgentMessageExecution,
  type SerializedAgentStop,
} from "@xmatrix/protocol";
import {
  invocationChipStatusJson,
  invocationContinuationViewJson,
  invocationControlNextStepJson,
  invocationControlViewJson,
  invocationFailureDescription,
  invocationFailureStageLabel,
  invocationHandoffSuccessorLaunchIndex,
  invocationHandoffViewJson,
  invocationInstanceCallViewJson,
  invocationLaunchInstanceOrdinal,
  invocationLifecycleRefusalViewJson,
  invocationMatchMessageLaunchesJson,
  invocationStartupDuration as mbtInvocationStartupDuration,
  invocationStopViewJson,
  invocationSummonViewJson,
  invocationTurnInterruptViewJson,
} from "#mbt/ui_models";
import { declarationInvocations, successorMention } from "./declaration-invocations";
import { noticesNaming, type CommandNotice } from "./command-notices";

/**
 * Startup & invocation state projections backed by `#mbt/ui_models`.
 *
 * Recognized runtime startup & reasoning phases (mirrored in `mention_invocation_state.mbt`):
 * "turn_running", "turn_retrying", "turn_completed", "turn_failed", "turn_interrupted",
 * "turn_unknown", "run_delivery_failed", "wrapper_startup_failed", "channel_joined",
 * "relay_registered", "runtime_ready".
 */

export type InvocationTone = "active" | "waiting" | "error" | "success" | "neutral";
export type InvocationChip =
  | "Starting" | "Started" | "Sent" | "Queued" | "Working" | "Replied" | "Done" | "Failed"
  | "Stopped" | "Stopping" | "Unconfirmed" | "Switching" | "Switched" | "Cancelled" | "Options"
  | "Not found" | "Not stopped" | "Blocked" | "Denied" | "Ignored" | "Interrupting"
  | "Interrupted" | "Idle" | "Unsupported";
export type InvocationStep = {
  label: string;
  at?: string;
  state: "done" | "current" | "unknown" | "failed";
  note?: string;
  status?: string;
};
export type InvocationView = {
  label: InvocationChip;
  tone: InvocationTone;
  detail: string;
  animate: boolean;
  steps: InvocationStep[];
  terminal: boolean;
  executionId?: string;
};

export function invocationChipStatus(label: InvocationChip, detail: string, animate = false) {
  return unshieldLoneSurrogatesInValue(
    JSON.parse(invocationChipStatusJson(label, detail, animate)) as {
      label: InvocationChip;
      tone: InvocationTone;
      detail: string;
      animate: boolean;
    },
  );
}

export function instanceCallView(input: {
  name: string;
  busy: boolean;
  sent: boolean;
  failure: string | null;
  now: number;
  execution?: SerializedAgentMessageExecution;
}): InvocationView {
  const payload = {
    name: input.name,
    busy: input.busy,
    sent: input.sent,
    failure: input.failure,
    now: input.now,
    ...(input.execution
      ? { execution: { ...input.execution, startedAtMs: Date.parse(input.execution.startedAt) } }
      : {}),
  };
  return unshieldLoneSurrogatesInValue(
    JSON.parse(invocationInstanceCallViewJson(encodeMbtSentinelJson(payload))) as InvocationView,
  );
}

function activityFailureDetail(activity: AgentLaunchActivity | undefined): string | undefined {
  const failure = cleanRuntimeOperationFailure(activity?.operationFailure);
  if (!failure) return undefined;
  return `${operationFailureStageLabel(failure.stage)}: ${operationFailureDescription(failure)}`;
}

export function summonView(
  launch: SerializedAgentLaunch,
  records: readonly SerializedAgentMessageExecution[] = [],
  unavailable = false,
): InvocationView {
  const enrichedRecords = records.map((r) => ({ ...r, startedAtMs: Date.parse(r.startedAt) }));
  return unshieldLoneSurrogatesInValue(
    JSON.parse(
      invocationSummonViewJson(
        encodeMbtSentinelJson(launch),
        encodeMbtSentinelJson(enrichedRecords),
        unavailable,
        activityFailureDetail(launch.activity),
      ),
    ) as InvocationView,
  );
}

function launchInstanceOrdinal(launch: Pick<SerializedAgentLaunch, "instanceId">): number | undefined {
  const ord = invocationLaunchInstanceOrdinal(launch.instanceId);
  return ord > 0 ? ord : undefined;
}

export function continuationView(
  record: SerializedAgentContinuation,
  unavailable = false,
  locale: ProblemLocale = "en",
): InvocationView {
  const failureMessage =
    record.reborn?.state === "failed" ? rebornFailureCopy(record.reborn.errorCode, locale) : undefined;
  return unshieldLoneSurrogatesInValue(
    JSON.parse(
      invocationContinuationViewJson(
        encodeMbtSentinelJson(record),
        unavailable,
        activityFailureDetail(record.activity),
        failureMessage,
      ),
    ) as InvocationView,
  );
}

export function handoffSuccessorLaunch(
  launches: readonly SerializedAgentLaunch[] | undefined,
  mentionText: string,
  headText?: string,
): SerializedAgentLaunch | undefined {
  if (!launches?.length) return undefined;
  const idx = invocationHandoffSuccessorLaunchIndex(
    launches.map((l) => l.sourceMention ?? ""),
    launches.map((l) => l.createdAt),
    mentionText,
    headText,
  );
  return idx >= 0 ? launches[idx] : undefined;
}

export interface HandoffSide {
  label: string;
  tone: InvocationTone;
}
export interface HandoffView {
  source: HandoffSide;
  successor: HandoffSide;
  flowing: boolean;
}

export const HANDOFF_UNRECORDED_FLIGHT_MS = 3 * 60_000;

export function handoffView(
  record: SerializedAgentContinuation | undefined,
  input: { auto: boolean; fresh: boolean; unavailable?: boolean },
): HandoffView {
  const failureMessage =
    record?.reborn?.state === "failed" ? rebornFailureCopy(record.reborn.errorCode, "en") : undefined;
  return unshieldLoneSurrogatesInValue(
    JSON.parse(
      invocationHandoffViewJson(
        record ? encodeMbtSentinelJson(record) : undefined,
        input.auto,
        input.fresh,
        Boolean(input.unavailable),
        record ? activityFailureDetail(record.activity) : undefined,
        failureMessage,
      ),
    ) as HandoffView,
  );
}

export function splitMentionContinuations(
  text: string,
  records: readonly SerializedAgentContinuation[],
  allowed?: (start: number) => boolean,
) {
  const tokens = mentionAddressTokens(records.map((record) => record.sourceName));
  return splitRecordedMentions(
    text,
    tokens,
    (written) => {
      const candidates = records.filter((record) => record.sourceMention === written);
      return candidates.length === 1
        ? { kind: "continuation" as const, text: written, record: candidates[0] }
        : undefined;
    },
    allowed,
  );
}

export function splitHandoffMentions(text: string, allowed?: (start: number) => boolean) {
  const segments: Array<
    { kind: "text"; text: string } | ({ kind: "handoff"; text: string } & WrittenHandoff)
  > = [];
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
      conditions: mention.conditions.map((condition) => ({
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
  text: string,
  tokens: ReturnType<typeof mentionAddressTokens>,
  resolve: (written: string) => T | undefined,
  allowed?: (start: number) => boolean,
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

export const STOP_RECEIPT_PENDING_MS = 15_000;

export function stopView(
  receipts: readonly SerializedAgentStop[],
  input: { fresh: boolean; unavailable: boolean; notices?: readonly CommandNotice[] },
): InvocationView {
  const summary = summarizeStopReceipts(receipts);
  return unshieldLoneSurrogatesInValue(
    JSON.parse(
      invocationStopViewJson(
        encodeMbtSentinelJson(receipts),
        summary.phase,
        summary.accepted,
        input.fresh,
        input.unavailable,
        input.notices ? encodeMbtSentinelJson(input.notices) : undefined,
      ),
    ) as InvocationView,
  );
}

export const TURN_INTERRUPT_RECEIPT_PENDING_MS = 15_000;

export function turnInterruptView(
  notices: readonly CommandNotice[] | undefined,
  input: { fresh: boolean },
): InvocationView {
  return unshieldLoneSurrogatesInValue(
    JSON.parse(
      invocationTurnInterruptViewJson(
        notices ? encodeMbtSentinelJson(notices) : undefined,
        input.fresh,
      ),
    ) as InvocationView,
  );
}

export const CONTROL_RECEIPT_PENDING_MS = 15_000;

export function controlView(
  invocation: AgentControlInvocation,
  outcome: AgentControlOutcomeRecord | undefined,
  notice: CommandNotice | undefined,
  input: { fresh: boolean },
): InvocationView {
  return unshieldLoneSurrogatesInValue(
    JSON.parse(
      invocationControlViewJson(
        encodeMbtSentinelJson(invocation),
        outcome ? encodeMbtSentinelJson(outcome) : undefined,
        notice ? encodeMbtSentinelJson(notice) : undefined,
        input.fresh,
      ),
    ) as InvocationView,
  );
}

export type ControlNextStep = { label: string; explanation?: string; body: string };

export function controlNextStep(
  invocation: AgentControlInvocation,
  outcome: AgentControlOutcomeRecord | undefined,
): ControlNextStep | undefined {
  if (outcome?.status !== "error") return undefined;
  const machine = outcome.quotaExhausted?.elsewhere?.[0];
  const handoffBody =
    outcome.quotaExhausted && machine
      ? agentControlHandoffStatement(
          invocation.target,
          machine.harness,
          machine.machineName,
          outcome.quotaExhausted.model,
        )
      : undefined;
  const raw = invocationControlNextStepJson(
    invocation.target,
    invocation.text,
    encodeMbtSentinelJson(outcome),
    handoffBody,
  );
  return raw !== undefined ? unshieldLoneSurrogatesInValue(JSON.parse(raw) as ControlNextStep) : undefined;
}

export function lifecycleRefusalView(
  notices: readonly CommandNotice[],
  kind: "reborn" | "handoff",
): InvocationView {
  return unshieldLoneSurrogatesInValue(
    JSON.parse(
      invocationLifecycleRefusalViewJson(
        notices.map((n) => n.body),
        notices[0]?.sentAt,
        kind,
      ),
    ) as InvocationView,
  );
}

export function splitMentionRejections(
  text: string,
  rejections: readonly SerializedAgentInvocationRejection[],
  allowed?: (start: number) => boolean,
) {
  const tokens = mentionAddressTokens(rejections.map((rejection) => rejection.targetRef));
  return splitRecordedMentions(
    text,
    tokens,
    (written) => {
      const rejection = rejections.find((item) => item.sourceMention === written);
      return rejection ? { kind: "rejection" as const, text: written, rejection } : undefined;
    },
    allowed,
  );
}

export function operationFailureStageLabel(stage: string): string {
  return invocationFailureStageLabel(stage);
}

export function operationFailureDescription(value: unknown): string | undefined {
  const failure = cleanRuntimeOperationFailure(value);
  if (!failure) return undefined;
  return invocationFailureDescription(failure.code);
}

export function invocationVendorHarness(input: {
  sourceMention?: string;
  routingDecision?: { rows?: ReadonlyArray<{ harness?: string; selected?: boolean }> };
}): string | undefined {
  return (
    knownHarness(input.routingDecision?.rows?.find((row) => row.selected)?.harness)
    ?? knownHarness(writtenHarness(input.sourceMention))
  );
}

function knownHarness(token: string | undefined): string | undefined {
  const value = token?.trim();
  return value && agentPresetForLauncher(value) ? value : undefined;
}

export function addressedAgentFace(input: {
  name: string;
  harness?: string;
  address?: string;
  instanceId?: string;
  routingDecision?: { rows?: ReadonlyArray<{ harness?: string; selected?: boolean }> };
}): FaceOf {
  return {
    kind: "agent",
    name: input.name,
    harness:
      input.harness
      ?? invocationVendorHarness({ sourceMention: input.address, routingDecision: input.routingDecision })
      ?? null,
    id: input.instanceId ?? null,
  };
}

export function launchFace(
  launch: SerializedAgentLaunch,
  name = launch.targetName || "Agent",
): FaceOf {
  return addressedAgentFace({
    name,
    harness: launch.targetHarness,
    address: launch.sourceMention,
    instanceId: launch.instanceId,
    routingDecision: launch.routingDecision,
  });
}

export function continuationFaces(
  record: SerializedAgentContinuation,
): { source: FaceOf; successor: FaceOf } {
  const source = addressedAgentFace({
    name: record.sourceName,
    instanceId: record.sourceInstanceId,
    ...(record.kind === "reborn" && record.targetHarness ? { harness: record.targetHarness } : {}),
  });
  if (record.kind === "reborn") return { source, successor: source };
  const written = parseHandoffInstanceTarget(record.sourceMention.replace(/^[@＠]/u, ""))?.successorName;
  return {
    source,
    successor: addressedAgentFace({
      name: record.targetName,
      harness: record.targetHarness,
      address: written ? `@${written}` : undefined,
      instanceId: record.targetInstanceId,
    }),
  };
}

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

export type InteractionSegment<Target = unknown> =
  | { presentationRef: null; text: string }
  | { presentationRef: "handoff.v1" | "reborn.v1"; text: string; record: SerializedAgentContinuation; mention?: AutoLaunchMention }
  | { presentationRef: "handoff.v1"; text: string; written: WrittenHandoff }
  | {
      presentationRef: "launch.v1";
      text: string;
      mention?: AutoLaunchMention;
      launch?: SerializedAgentLaunch;
      rejection?: SerializedAgentInvocationRejection;
      reused?: CommandResultReusedInstance;
      boundOrdinal?: number;
    }
  | { presentationRef: "stop.v1"; text: string; invocation: AgentStopInvocation; receipts: readonly SerializedAgentStop[] }
  | { presentationRef: "turn-interrupt.v1"; text: string; invocation: AgentInterruptInvocation }
  | {
      presentationRef: "runtime-control.v1";
      text: string;
      invocation: AgentControlInvocation;
      outcome?: AgentControlOutcomeRecord;
      notice?: CommandNotice;
    }
  | {
      presentationRef: "handoff.v1" | "reborn.v1";
      text: string;
      refused: readonly CommandNotice[];
      agentName: string;
      ordinal: number;
      successor?: string;
    }
  | { presentationRef: "norn-instance.v1"; text: string }
  | { presentationRef: "mention.v1"; text: string; target: Target; token?: string }
  | { presentationRef: "interrupt.v1"; text: string; interrupts: readonly CommandResultInterrupt[] };

interface MessageLaunchMatches {
  readonly launchByStart: ReadonlyMap<number, SerializedAgentLaunch>;
  readonly rejectionByStart: ReadonlyMap<number, SerializedAgentInvocationRejection>;
  readonly boundLaunchIds: ReadonlySet<string>;
}

function matchMessageLaunches(
  sourceBody: string,
  launches: readonly SerializedAgentLaunch[],
  rejections: readonly SerializedAgentInvocationRejection[],
  allowed: (start: number) => boolean = () => true,
): MessageLaunchMatches {
  if (!sourceBody || (!launches.length && !rejections.length)) {
    return { launchByStart: new Map(), rejectionByStart: new Map(), boundLaunchIds: new Set() };
  }
  const claimedSpans = [
    ...parseHandoffInstanceMentions(sourceBody).filter((m) => allowed(m.start)),
    ...parseRebornInstanceMentions(sourceBody).filter((m) => allowed(m.start)),
  ].map((m) => ({ start: m.start, end: m.end }));
  const boundDecls = parseBoundCollaboratorDeclarations(sourceBody)
    .filter((d) => allowed(d.start))
    .map((d) => ({ start: d.start, end: d.end, ordinal: d.ordinal }));
  const autoMentions = parseAutoLaunchMentions(sourceBody)
    .filter((m) => allowed(m.start))
    .map((m) => ({ start: m.start, end: m.end, text: m.text, harness: m.tags.harness ?? "" }));
  const res = JSON.parse(
    invocationMatchMessageLaunchesJson(
      encodeMbtSentinelJson({
        claimedSpans,
        boundDecls,
        autoMentions,
        launches: launches.map((l) => ({
          launchId: l.launchId,
          instanceId: l.instanceId,
          sourceMention: l.sourceMention ?? "",
          targetHarness: l.targetHarness ?? "",
          createdAt: l.createdAt,
        })),
        rejections: rejections.map((r) => ({ sourceMention: r.sourceMention })),
      }),
    ),
  ) as {
    launchByStart: Record<string, number>;
    rejectionByStart: Record<string, number>;
    boundLaunchIds: string[];
  };
  const launchByStart = new Map<number, SerializedAgentLaunch>();
  for (const [k, idx] of Object.entries(res.launchByStart)) launchByStart.set(Number(k), launches[idx]!);
  const rejectionByStart = new Map<number, SerializedAgentInvocationRejection>();
  for (const [k, idx] of Object.entries(res.rejectionByStart)) {
    rejectionByStart.set(Number(k), rejections[idx]!);
  }
  return { launchByStart, rejectionByStart, boundLaunchIds: new Set(res.boundLaunchIds) };
}

export interface InteractionRecords<Target> {
  continuations?: readonly SerializedAgentContinuation[];
  rejections?: readonly SerializedAgentInvocationRejection[];
  launches?: readonly SerializedAgentLaunch[];
  stop?: { invocation: AgentStopInvocation; receipts: readonly SerializedAgentStop[] };
  turnInterrupt?: AgentInterruptInvocation;
  controls?: readonly AgentControlInvocation[];
  notices?: readonly CommandNotice[];
  interrupts?: readonly CommandResultInterrupt[];
  reusedInstances?: readonly CommandResultReusedInstance[];
  launchStatusUnavailable?: boolean;
  nornInstanceAddress?: string;
  mentions?: (text: string) => ReadonlyArray<{ kind: "text"; text: string } | InteractionMention<Target>>;
}

export function segmentMessageInteraction<Target>(
  text: string,
  records: InteractionRecords<Target>,
  allowed: (start: number) => boolean = () => true,
): InteractionSegment<Target>[] {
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
    const receipt = notices?.find((notice) => notice.controlOutcomes) ?? notices?.[0];
    controls.forEach((invocation, index) =>
      claim(invocation.text, {
        presentationRef: "runtime-control.v1",
        text: invocation.text,
        invocation,
        ...(receipt?.controlOutcomes?.[index] ? { outcome: receipt.controlOutcomes[index] } : {}),
        ...(receipt ? { notice: receipt } : {}),
      }),
    );
  }
  if (stop) {
    claim(stop.invocation.text, {
      presentationRef: "stop.v1",
      text: stop.invocation.text,
      invocation: stop.invocation,
      receipts: stop.receipts,
    });
  }
  if (turnInterrupt) {
    claim(turnInterrupt.text, {
      presentationRef: "turn-interrupt.v1",
      text: turnInterrupt.text,
      invocation: turnInterrupt,
    });
  }
  const declarations = declarationInvocations(records.launches ?? [], records.continuations ?? []);
  segments = refine(segments, (run, offset) =>
    splitMentionContinuations(run, declarations.written, (start) => allowed(start + offset)).map((part) =>
      part.kind === "continuation"
        ? {
            presentationRef: part.record.kind === "reborn" ? "reborn.v1" : "handoff.v1",
            text: part.text,
            record: part.record,
          }
        : plain(part.text),
    ),
  );
  if (notices?.length) {
    segments = refine(segments, (run, offset) => {
      const refused = [
        ...parseHandoffInstanceMentions(run).map((m) => ({
          ...m,
          kind: "handoff.v1" as const,
          agentName: m.sourceAgentName,
          successor: m.conditionFirst ? run.slice(m.successorStart, m.end) : `@${m.successorName}`,
        })),
        ...parseRebornInstanceMentions(run).map((m) => ({ ...m, kind: "reborn.v1" as const })),
      ]
        .filter((m) => allowed(m.start + offset))
        .sort((a, b) => a.start - b.start)
        .map((m) => ({ ...m, notices: noticesNaming(notices, m.agentName, m.channelInstanceId) }))
        .filter((m) => m.notices.length > 0);
      const out: Segment[] = [];
      let cursor = 0;
      for (const m of refused) {
        if (m.start < cursor) continue;
        if (m.start > cursor) out.push(plain(run.slice(cursor, m.start)));
        out.push({
          presentationRef: m.kind,
          text: run.slice(m.start, m.end),
          refused: m.notices,
          agentName: m.agentName,
          ordinal: m.channelInstanceId,
          ...("successor" in m ? { successor: m.successor } : {}),
        });
        cursor = m.end;
      }
      if (cursor < run.length) out.push(plain(run.slice(cursor)));
      return out;
    });
  }
  if (!records.launchStatusUnavailable) {
    segments = refine(segments, (run, offset) =>
      splitHandoffMentions(run, (start) => allowed(start + offset)).map((part) =>
        part.kind === "handoff"
          ? {
              presentationRef: "handoff.v1",
              text: part.text,
              written: {
                sourceName: part.sourceName,
                sourceOrdinal: part.sourceOrdinal,
                successorName: part.successorName,
                successorText: part.successorText,
                headText: part.headText,
                conditionFirst: part.conditionFirst,
                tags: part.tags,
                conditions: part.conditions,
              },
            }
          : plain(part.text),
      ),
    );
  }
  if (records.nornInstanceAddress) {
    claim(records.nornInstanceAddress, {
      presentationRef: "norn-instance.v1",
      text: records.nornInstanceAddress,
    });
  }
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
      if (!launch && (decl.parsed.conditions.length === 0 || Boolean(decl.parsed.error))) return undefined;
      if (launch) claimedBoundIds.add(launch.launchId);
      const mention: AutoLaunchMention = {
        start: decl.start,
        end: decl.end,
        text: decl.text,
        tags: { ...decl.parsed.tags, ...(decl.parsed.tags.harness ? {} : { harness: decl.agent }) },
        conditions: decl.parsed.conditions,
        ...(decl.parsed.error ? { error: decl.parsed.error } : {}),
      };
      return (
        replacement(mention, launch) ?? {
          presentationRef: "launch.v1",
          text: run.slice(decl.start, decl.end),
          mention,
          ...(launch ? { launch } : {}),
          boundOrdinal: decl.ordinal,
        }
      );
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
      return (
        replacement(mention, launch) ?? {
          presentationRef: "launch.v1",
          text: run.slice(mention.start, mention.end),
          mention,
          ...(launch ? { launch } : rejection ? { rejection } : reused ? { reused } : {}),
        }
      );
    }),
  );
  segments = refine(segments, (run, offset) =>
    splitMentionRejections(
      run,
      rejections.filter((item) => !errorCodeStartsWith(item.code, "routing_")),
      (start) => allowed(start + offset),
    ).map((part) =>
      part.kind === "rejection"
        ? { presentationRef: "launch.v1", text: part.text, rejection: part.rejection }
        : plain(part.text),
    ),
  );
  const mentions = records.mentions;
  if (mentions) {
    segments = refine(segments, (run, offset) => {
      let cursor = offset;
      return mentions(run).map((part) => {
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
        out.push({
          presentationRef: "interrupt.v1",
          text: run.slice(match.start, match.end),
          interrupts: records.interrupts!,
        });
        cursor = match.end;
      }
      if (cursor < run.length) out.push(plain(run.slice(cursor)));
      return out;
    });
  }
  return segments.reduce<Segment[]>((out, segment) => {
    const last = out[out.length - 1];
    if (segment.presentationRef === null && last?.presentationRef === null) {
      out[out.length - 1] = plain(last.text + segment.text);
    } else out.push(segment);
    return out;
  }, []);
}

export function invocationStartupDuration(steps: readonly InvocationStep[]): string | null {
  const times = steps.map((step) => (step.at ? Date.parse(step.at) : Number.NaN));
  return mbtInvocationStartupDuration(times) ?? null;
}
