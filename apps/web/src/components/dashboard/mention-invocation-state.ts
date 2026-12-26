import { misSegmentMessageInteraction } from "#mbt/component_engines";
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
 * Startup & invocation state projections backed by `#mbt/ui_models` and `#mbt/component_engines`.
 *
 * Recognized runtime startup & reasoning phases (mirrored in `mention_invocation_state.mbt`):
 * "turn_running", "turn_retrying", "turn_completed", "turn_failed", "turn_interrupted",
 * "turn_unknown", "run_delivery_failed", "wrapper_startup_failed", "channel_joined",
 * "relay_registered", "runtime_ready".
 */

export type InvocationTone = "active" | "waiting" | "error" | "success" | "neutral";
export type InvocationChip =
  | "Starting" | "Started" | "Saved" | "Queued" | "Working" | "Replied" | "Done" | "Failed"
  | "Stopped" | "Stopping" | "Unconfirmed" | "Switching" | "Switched" | "Cancelled" | "Options"
  | "Not found" | "Not stopped" | "Blocked" | "Denied" | "Ignored" | "Interrupting"
  | "Interrupted" | "Idle" | "Unsupported";
export type InvocationStep = { label: string; at?: string; state: "done" | "current" | "unknown" | "failed"; note?: string; status?: string };
export type InvocationView = { label: InvocationChip; tone: InvocationTone; detail: string; animate: boolean; steps: InvocationStep[]; terminal: boolean; executionId?: string };
export interface HandoffSide { label: string; tone: InvocationTone }
export interface HandoffView { source: HandoffSide; successor: HandoffSide; flowing: boolean }
export type ControlNextStep = { label: string; explanation?: string; body: string };
export type WrittenHandoff = {
  sourceName: string; sourceOrdinal: number; successorName: string; successorText: string;
  headText: string; conditionFirst: boolean; tags: AutoLaunchTags; conditions: AutoLaunchCondition[];
};
type InteractionMention<Target> = { kind: "mention"; text: string; target: Target; token?: string };

export type InteractionSegment<Target = unknown> =
  | { presentationRef: null; text: string }
  | { presentationRef: "handoff.v1" | "reborn.v1"; text: string; record: SerializedAgentContinuation; mention?: AutoLaunchMention }
  | { presentationRef: "handoff.v1"; text: string; written: WrittenHandoff }
  | { presentationRef: "launch.v1"; text: string; mention?: AutoLaunchMention; launch?: SerializedAgentLaunch; rejection?: SerializedAgentInvocationRejection; reused?: CommandResultReusedInstance; boundOrdinal?: number }
  | { presentationRef: "stop.v1"; text: string; invocation: AgentStopInvocation; receipts: readonly SerializedAgentStop[] }
  | { presentationRef: "turn-interrupt.v1"; text: string; invocation: AgentInterruptInvocation }
  | { presentationRef: "runtime-control.v1"; text: string; invocation: AgentControlInvocation; outcome?: AgentControlOutcomeRecord; notice?: CommandNotice }
  | { presentationRef: "handoff.v1" | "reborn.v1"; text: string; refused: readonly CommandNotice[]; agentName: string; ordinal: number; successor?: string }
  | { presentationRef: "norn-instance.v1"; text: string }
  | { presentationRef: "mention.v1"; text: string; target: Target; token?: string }
  | { presentationRef: "interrupt.v1"; text: string; interrupts: readonly CommandResultInterrupt[] };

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

export const HANDOFF_UNRECORDED_FLIGHT_MS = 3 * 60_000;
export const STOP_RECEIPT_PENDING_MS = 15_000;
export const TURN_INTERRUPT_RECEIPT_PENDING_MS = 15_000;
export const CONTROL_RECEIPT_PENDING_MS = 15_000;

const parseUnshield = <T>(raw: string): T => unshieldLoneSurrogatesInValue(JSON.parse(raw) as T);
const activityFailureDetail = (activity: AgentLaunchActivity | undefined) => {
  const f = cleanRuntimeOperationFailure(activity?.operationFailure);
  return f ? `${operationFailureStageLabel(f.stage)}: ${operationFailureDescription(f)}` : undefined;
};
const launchInstanceOrdinal = (launch: Pick<SerializedAgentLaunch, "instanceId">) => {
  const ord = invocationLaunchInstanceOrdinal(launch.instanceId);
  return ord > 0 ? ord : undefined;
};

export function invocationChipStatus(label: InvocationChip, detail: string, animate = false) {
  return parseUnshield<{ label: InvocationChip; tone: InvocationTone; detail: string; animate: boolean }>(invocationChipStatusJson(label, detail, animate));
}

export function instanceCallView(input: { name: string; busy: boolean; sent: boolean; failure: string | null; now: number; execution?: SerializedAgentMessageExecution }): InvocationView {
  return parseUnshield<InvocationView>(invocationInstanceCallViewJson(encodeMbtSentinelJson({
    ...input, ...(input.execution ? { execution: { ...input.execution, startedAtMs: Date.parse(input.execution.startedAt) } } : {}),
  })));
}

export function summonView(launch: SerializedAgentLaunch, records: readonly SerializedAgentMessageExecution[] = [], unavailable = false): InvocationView {
  return parseUnshield<InvocationView>(invocationSummonViewJson(
    encodeMbtSentinelJson(launch), encodeMbtSentinelJson(records.map((r) => ({ ...r, startedAtMs: Date.parse(r.startedAt) }))),
    unavailable, activityFailureDetail(launch.activity),
  ));
}

export function continuationView(record: SerializedAgentContinuation, unavailable = false, locale: ProblemLocale = "en"): InvocationView {
  const failureMessage = record.reborn?.state === "failed" ? rebornFailureCopy(record.reborn.errorCode, locale) : undefined;
  return parseUnshield<InvocationView>(invocationContinuationViewJson(encodeMbtSentinelJson(record), unavailable, activityFailureDetail(record.activity), failureMessage));
}

export function handoffSuccessorLaunch(launches: readonly SerializedAgentLaunch[] | undefined, mentionText: string, headText?: string): SerializedAgentLaunch | undefined {
  if (!launches?.length) return undefined;
  const idx = invocationHandoffSuccessorLaunchIndex(launches.map((l) => l.sourceMention ?? ""), launches.map((l) => l.createdAt), mentionText, headText);
  return idx >= 0 ? launches[idx] : undefined;
}

export function handoffView(record: SerializedAgentContinuation | undefined, input: { auto: boolean; fresh: boolean; unavailable?: boolean }): HandoffView {
  const failureMessage = record?.reborn?.state === "failed" ? rebornFailureCopy(record.reborn.errorCode, "en") : undefined;
  return parseUnshield<HandoffView>(invocationHandoffViewJson(
    record ? encodeMbtSentinelJson(record) : undefined, input.auto, input.fresh, Boolean(input.unavailable),
    record ? activityFailureDetail(record.activity) : undefined, failureMessage,
  ));
}

export function stopView(receipts: readonly SerializedAgentStop[], input: { fresh: boolean; unavailable: boolean; notices?: readonly CommandNotice[] }): InvocationView {
  const s = summarizeStopReceipts(receipts);
  return parseUnshield<InvocationView>(invocationStopViewJson(
    encodeMbtSentinelJson(receipts), s.phase, s.accepted, input.fresh, input.unavailable, input.notices ? encodeMbtSentinelJson(input.notices) : undefined,
  ));
}

export function turnInterruptView(notices: readonly CommandNotice[] | undefined, input: { fresh: boolean }): InvocationView {
  return parseUnshield<InvocationView>(invocationTurnInterruptViewJson(notices ? encodeMbtSentinelJson(notices) : undefined, input.fresh));
}

export function controlView(invocation: AgentControlInvocation, outcome: AgentControlOutcomeRecord | undefined, notice: CommandNotice | undefined, input: { fresh: boolean }): InvocationView {
  return parseUnshield<InvocationView>(invocationControlViewJson(
    encodeMbtSentinelJson(invocation), outcome ? encodeMbtSentinelJson(outcome) : undefined, notice ? encodeMbtSentinelJson(notice) : undefined, input.fresh,
  ));
}

export function controlNextStep(invocation: AgentControlInvocation, outcome: AgentControlOutcomeRecord | undefined): ControlNextStep | undefined {
  if (outcome?.status !== "error") return undefined;
  const machine = outcome.quotaExhausted?.elsewhere?.[0];
  const handoffBody = outcome.quotaExhausted && machine
    ? agentControlHandoffStatement(invocation.target, machine.harness, machine.machineName, outcome.quotaExhausted.model)
    : undefined;
  const raw = invocationControlNextStepJson(invocation.target, invocation.text, encodeMbtSentinelJson(outcome), handoffBody);
  return raw !== undefined ? parseUnshield<ControlNextStep>(raw) : undefined;
}

export function lifecycleRefusalView(notices: readonly CommandNotice[], kind: "reborn" | "handoff"): InvocationView {
  return parseUnshield<InvocationView>(invocationLifecycleRefusalViewJson(notices.map((n) => n.body), notices[0]?.sentAt, kind));
}

export function operationFailureStageLabel(stage: string): string { return invocationFailureStageLabel(stage); }
export function operationFailureDescription(value: unknown): string | undefined {
  const f = cleanRuntimeOperationFailure(value);
  return f ? invocationFailureDescription(f.code) : undefined;
}

const knownHarness = (token: string | undefined) => { const v = token?.trim(); return v && agentPresetForLauncher(v) ? v : undefined; };

export function invocationVendorHarness(input: { sourceMention?: string; routingDecision?: { rows?: ReadonlyArray<{ harness?: string; selected?: boolean }> } }): string | undefined {
  return knownHarness(input.routingDecision?.rows?.find((row) => row.selected)?.harness)
    ?? knownHarness(input.sourceMention ? parseAutoLaunchMentions(input.sourceMention)[0]?.tags.harness : undefined);
}

export function addressedAgentFace(input: { name: string; harness?: string; address?: string; instanceId?: string; routingDecision?: { rows?: ReadonlyArray<{ harness?: string; selected?: boolean }> } }): FaceOf {
  return {
    kind: "agent", name: input.name,
    harness: input.harness ?? invocationVendorHarness({ sourceMention: input.address, routingDecision: input.routingDecision }) ?? null,
    id: input.instanceId ?? null,
  };
}

export function launchFace(launch: SerializedAgentLaunch, name = launch.targetName || "Agent"): FaceOf {
  return addressedAgentFace({ name, harness: launch.targetHarness, address: launch.sourceMention, instanceId: launch.instanceId, routingDecision: launch.routingDecision });
}

export function continuationFaces(record: SerializedAgentContinuation): { source: FaceOf; successor: FaceOf } {
  const source = addressedAgentFace({
    name: record.sourceName, instanceId: record.sourceInstanceId,
    ...(record.kind === "reborn" && record.targetHarness ? { harness: record.targetHarness } : {}),
  });
  if (record.kind === "reborn") return { source, successor: source };
  const written = parseHandoffInstanceTarget(record.sourceMention.replace(/^[@＠]/u, ""))?.successorName;
  return { source, successor: addressedAgentFace({ name: record.targetName, harness: record.targetHarness, address: written ? `@${written}` : undefined, instanceId: record.targetInstanceId }) };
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

export function splitMentionContinuations(text: string, records: readonly SerializedAgentContinuation[], allowed?: (start: number) => boolean) {
  return splitRecordedMentions(text, mentionAddressTokens(records.map((r) => r.sourceName)), (written) => {
    const c = records.filter((r) => r.sourceMention === written);
    return c.length === 1 ? { kind: "continuation" as const, text: written, record: c[0]! } : undefined;
  }, allowed);
}

export function splitMentionRejections(text: string, rejections: readonly SerializedAgentInvocationRejection[], allowed?: (start: number) => boolean) {
  return splitRecordedMentions(text, mentionAddressTokens(rejections.map((r) => r.targetRef)), (written) => {
    const rej = rejections.find((item) => item.sourceMention === written);
    return rej ? { kind: "rejection" as const, text: written, rejection: rej } : undefined;
  }, allowed);
}

export function splitHandoffMentions(text: string, allowed?: (start: number) => boolean) {
  const segments: Array<{ kind: "text"; text: string } | ({ kind: "handoff"; text: string } & WrittenHandoff)> = [];
  let start = 0;
  for (const m of parseHandoffInstanceMentions(text)) {
    if (allowed && !allowed(m.start)) continue;
    if (m.start > start) segments.push({ kind: "text", text: text.slice(start, m.start) });
    segments.push({
      kind: "handoff", text: text.slice(m.start, m.end), sourceName: m.sourceAgentName, sourceOrdinal: m.channelInstanceId,
      successorName: m.successorName, successorText: text.slice(m.successorStart, m.end), headText: text.slice(m.start, m.headEnd),
      conditionFirst: m.conditionFirst, tags: m.tags,
      conditions: m.conditions.map((c) => ({ field: c.field, start: c.start - m.successorStart, end: c.end - m.successorStart, valueStart: c.valueStart - m.successorStart })),
    });
    start = m.end;
  }
  if (start < text.length) segments.push({ kind: "text", text: text.slice(start) });
  return segments;
}

function allowedCommandStarts(text: string, command: string, allowed: (start: number) => boolean): number[] {
  const out: number[] = [];
  if (!command) return out;
  for (let pos = text.indexOf(command); pos >= 0; pos = text.indexOf(command, pos + 1)) {
    if (allowed(pos)) out.push(pos);
  }
  return out;
}

export function segmentMessageInteraction<Target>(
  text: string,
  records: InteractionRecords<Target>,
  allowed: (start: number) => boolean = () => true,
): InteractionSegment<Target>[] {
  if (!text) return [];
  const { stop, turnInterrupt, controls, notices } = records;
  const declarations = declarationInvocations(records.launches ?? [], records.continuations ?? []);
  const rejections = records.rejections ?? [];
  const continuations: Array<{ start: number; end: number; recordIndex: number; presentationRef: string }> = [];
  {
    let pos = 0;
    for (const part of splitMentionContinuations(text, declarations.written, allowed)) {
      if (part.kind === "continuation") {
        const recordIndex = declarations.written.indexOf(part.record);
        continuations.push({ start: pos, end: pos + part.text.length, recordIndex, presentationRef: part.record.kind === "reborn" ? "reborn.v1" : "handoff.v1" });
      }
      pos += part.text.length;
    }
  }
  const handoffParsed = parseHandoffInstanceMentions(text).filter((m) => allowed(m.start));
  const writtenHandoffs: Array<{ start: number; end: number; written: WrittenHandoff }> = [];
  {
    let pos = 0;
    for (const part of splitHandoffMentions(text, allowed)) {
      if (part.kind === "handoff") {
        const { kind: _k, text: _t, ...written } = part;
        writtenHandoffs.push({ start: pos, end: pos + part.text.length, written });
      }
      pos += part.text.length;
    }
  }
  const rebornParsed = parseRebornInstanceMentions(text).filter((m) => allowed(m.start));
  const refusedList = notices?.length ? [
    ...handoffParsed.map((m) => ({ start: m.start, end: m.end, kind: "handoff.v1" as const, agentName: m.sourceAgentName, ordinal: m.channelInstanceId, successor: m.conditionFirst ? text.slice(m.successorStart, m.end) : `@${m.successorName}` })),
    ...rebornParsed.map((m) => ({ start: m.start, end: m.end, kind: "reborn.v1" as const, agentName: m.agentName, ordinal: m.channelInstanceId })),
  ].sort((a, b) => a.start - b.start).map((m) => ({ ...m, notices: noticesNaming(notices, m.agentName, m.ordinal) })).filter((m) => m.notices.length > 0) : [];
  const boundDecls = parseBoundCollaboratorDeclarations(text).filter((d) => allowed(d.start));
  const autoMentions = parseAutoLaunchMentions(text).filter((m) => allowed(m.start));
  const matchRes = declarations.roots.length || rejections.length ? JSON.parse(invocationMatchMessageLaunchesJson(encodeMbtSentinelJson({
    claimedSpans: [...handoffParsed, ...rebornParsed].map((m) => ({ start: m.start, end: m.end })),
    boundDecls: boundDecls.map((d) => ({ start: d.start, end: d.end, ordinal: d.ordinal })),
    autoMentions: autoMentions.map((m) => ({ start: m.start, end: m.end, text: m.text, harness: m.tags.harness ?? "" })),
    launches: declarations.roots.map((l) => ({ launchId: l.launchId, instanceId: l.instanceId, sourceMention: l.sourceMention ?? "", targetHarness: l.targetHarness ?? "", createdAt: l.createdAt })),
    rejections: rejections.map((r) => ({ sourceMention: r.sourceMention })),
  }))) as { launchByStart: Record<string, number>; rejectionByStart: Record<string, number> } : { launchByStart: {}, rejectionByStart: {} };
  const nonRoutingRejs = rejections.filter((r) => !errorCodeStartsWith(r.code, "routing_"));
  const nonRoutingRejMatches: Array<{ start: number; end: number; rejectionIndex: number }> = [];
  {
    let pos = 0;
    for (const part of splitMentionRejections(text, nonRoutingRejs, allowed)) {
      if (part.kind === "rejection") nonRoutingRejMatches.push({ start: pos, end: pos + part.text.length, rejectionIndex: nonRoutingRejs.indexOf(part.rejection) });
      pos += part.text.length;
    }
  }
  const customMentions: Array<{ start: number; end: number; target: Target; token?: string }> = [];
  if (records.mentions) {
    let cursor = 0;
    for (const part of records.mentions(text)) {
      if (part.kind === "mention" && allowed(cursor)) customMentions.push({ start: cursor, end: cursor + part.text.length, target: part.target, token: part.token });
      cursor += part.text.length;
    }
  }
  const interruptMatches = records.interrupts?.length ? scanMentionAddresses(text, mentionAddressTokens(MENTION_BROADCAST_NAMES)).filter((m) => allowed(m.start)) : [];

  const plan = JSON.parse(misSegmentMessageInteraction(JSON.stringify({
    text,
    controls: (controls ?? []).map((c) => ({ text: c.text, allowedStarts: allowedCommandStarts(text, c.text, allowed) })),
    stop: stop ? { text: stop.invocation.text, allowedStarts: allowedCommandStarts(text, stop.invocation.text, allowed) } : {},
    turnInterrupt: turnInterrupt ? { text: turnInterrupt.text, allowedStarts: allowedCommandStarts(text, turnInterrupt.text, allowed) } : {},
    continuations,
    refused: refusedList.map((r, refIndex) => ({ start: r.start, end: r.end, presentationRef: r.kind, refIndex })),
    launchStatusUnavailable: Boolean(records.launchStatusUnavailable),
    handoffs: writtenHandoffs.map((h, refIndex) => ({ start: h.start, end: h.end, refIndex })),
    nornInstance: records.nornInstanceAddress ? { text: records.nornInstanceAddress, allowedStarts: allowedCommandStarts(text, records.nornInstanceAddress, allowed) } : {},
    rootLaunches: declarations.roots.map((l) => ({ launchId: l.launchId, ordinal: launchInstanceOrdinal(l) ?? 0, createdAt: l.createdAt })),
    boundDecls: boundDecls.map((d) => ({ start: d.start, end: d.end, ordinal: d.ordinal, hasConditions: d.parsed.conditions.length > 0, hasError: Boolean(d.parsed.error) })),
    reusedSourceMentions: (records.reusedInstances ?? []).map((r) => r.sourceMention ?? ""),
    autoMentions: autoMentions.map((m) => ({
      start: m.start, end: m.end, text: m.text, hasError: Boolean(m.error),
      launchIndex: matchRes.launchByStart[String(m.start)] ?? -1, rejectionIndex: matchRes.rejectionByStart[String(m.start)] ?? -1,
    })),
    nonRoutingRejections: nonRoutingRejMatches,
    mentions: customMentions.map((m, refIndex) => ({ start: m.start, end: m.end, refIndex })),
    interrupts: interruptMatches.map((m) => ({ start: m.start, end: m.end })),
  }))) as Array<{ kind: string; start: number; end: number; refIdx?: number; launchIdx?: number; rejectionIdx?: number; reusedIdx?: number; boundOrdinal?: number }>;

  const receipt = notices?.find((n) => n.controlOutcomes) ?? notices?.[0];
  const replaceSeg = (original: AutoLaunchMention, root?: SerializedAgentLaunch): InteractionSegment<Target> | undefined => {
    const cur = root && !original.error && declarations.current.get(root.launchId);
    if (!cur) return undefined;
    const mention = successorMention(original, cur.launch, cur.record);
    return cur.record
      ? { presentationRef: "reborn.v1", text: original.text, record: cur.record, mention }
      : { presentationRef: "launch.v1", text: original.text, launch: cur.launch, mention, boundOrdinal: launchInstanceOrdinal(cur.launch) };
  };

  return plan.map((s): InteractionSegment<Target> => {
    const slice = text.slice(s.start, s.end);
    if (s.kind === "plain") return { presentationRef: null, text: slice };
    if (s.kind === "runtime-control.v1") {
      const i = s.refIdx!;
      return { presentationRef: "runtime-control.v1", text: slice, invocation: controls![i]!, ...(receipt?.controlOutcomes?.[i] ? { outcome: receipt.controlOutcomes[i] } : {}), ...(receipt ? { notice: receipt } : {}) };
    }
    if (s.kind === "stop.v1") return { presentationRef: "stop.v1", text: slice, invocation: stop!.invocation, receipts: stop!.receipts };
    if (s.kind === "turn-interrupt.v1") return { presentationRef: "turn-interrupt.v1", text: slice, invocation: turnInterrupt! };
    if (s.kind === "reborn.v1" || s.kind === "handoff.v1") return { presentationRef: s.kind, text: slice, record: declarations.written[s.refIdx!]! };
    if (s.kind === "handoff.v1:refused" || s.kind === "reborn.v1:refused") {
      const r = refusedList[s.refIdx!]!;
      return { presentationRef: r.kind, text: slice, refused: r.notices, agentName: r.agentName, ordinal: r.ordinal, ...("successor" in r ? { successor: r.successor } : {}) };
    }
    if (s.kind === "handoff.v1:written") return { presentationRef: "handoff.v1", text: slice, written: writtenHandoffs[s.refIdx!]!.written };
    if (s.kind === "norn-instance.v1") return { presentationRef: "norn-instance.v1", text: slice };
    if (s.kind === "bound.v1") {
      const d = boundDecls[s.refIdx!]!;
      const launch = s.launchIdx !== undefined ? declarations.roots[s.launchIdx] : undefined;
      const mention: AutoLaunchMention = {
        start: d.start, end: d.end, text: d.text, tags: { ...d.parsed.tags, ...(d.parsed.tags.harness ? {} : { harness: d.agent }) },
        conditions: d.parsed.conditions, ...(d.parsed.error ? { error: d.parsed.error } : {}),
      };
      return replaceSeg(mention, launch) ?? { presentationRef: "launch.v1", text: slice, mention, ...(launch ? { launch } : {}), boundOrdinal: s.boundOrdinal };
    }
    if (s.kind === "auto.v1") {
      const mention = autoMentions[s.refIdx!]!;
      const launch = s.launchIdx !== undefined ? declarations.roots[s.launchIdx] : undefined;
      const rejection = s.rejectionIdx !== undefined ? rejections[s.rejectionIdx] : undefined;
      const reused = s.reusedIdx !== undefined ? records.reusedInstances?.[s.reusedIdx] : undefined;
      return replaceSeg(mention, launch) ?? { presentationRef: "launch.v1", text: slice, mention, ...(launch ? { launch } : rejection ? { rejection } : reused ? { reused } : {}) };
    }
    if (s.kind === "rejection.v1") return { presentationRef: "launch.v1", text: slice, rejection: nonRoutingRejs[s.rejectionIdx!]! };
    if (s.kind === "mention.v1") { const m = customMentions[s.refIdx!]!; return { presentationRef: "mention.v1", text: slice, target: m.target, token: m.token }; }
    return { presentationRef: "interrupt.v1", text: slice, interrupts: records.interrupts! };
  });
}

export function invocationStartupDuration(steps: readonly InvocationStep[]): string | null {
  return mbtInvocationStartupDuration(steps.map((step) => (step.at ? Date.parse(step.at) : Number.NaN))) ?? null;
}
