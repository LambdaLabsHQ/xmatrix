import {
  collaboratorBirthplaceEditDispatch,
  collaboratorFenceStep,
  collaboratorSlotTransition,
  findTrailingConditionSummonField,
  hasTrailingHandoffIncomplete,
  markdownParseFenceLine,
  scanTrailingFieldPrefixWord,
  trimJsWhitespaceEnd,
} from "@xmatrix/core-mbt";
import {
  collabCommandsSignatureEqual,
  collabComputeTypedCommandEnd,
  collabDiffBlockCommandsCore,
  collabExtractFenceBlocks,
  collabIsCollaboratorFenceInfo,
  collabIsConditionSummonPrefixField,
  collabIsLaunchFieldPrefixWord,
  collabIsNornFenceInfo,
  collabParseDeclaration,
  collabPendingBlockCommands,
  collabResolveBlockFlushDecision,
  collabScanImmediateIncompleteFieldLength,
  collabScanIncompleteConditionCandidates,
  collabScanTrailingErrorFields,
  collabStripFenceSpans,
} from "#mbt/collab_routing";
import {
  tailCollabAssembleWrittenCommands,
  tailCollabClassifySummonHead,
  tailCollabFactsFromInstancesJson,
  tailCollabFactsFromPresenceJson,
  tailCollabFinalizeBirthplaceDeltaJson,
  tailCollabFinalizeReconcileJson,
  tailCollabFormatDeclarationJson,
  tailCollabParseDeclarationJson,
  tailCollabParseReconcileDeclarationJson,
  tailCollabPrepareBirthplaceDelta,
  tailCollabPrepareReconcileTransitions,
  tailCollabScanBoundDeclarationHeads,
} from "#mbt/protocol_tail";
import type { ChannelMemberPresence } from "./authority-runtime.js";
import type { AgentInstancePresence } from "./channel-presence.js";
import {
  AUTO_LAUNCH_FIELDS,
  isConditionSummonText,
  launchHarnessParameters,
  parseAutoLaunchMentions,
  parseConditionSummon,
  parseLaunchConditions,
} from "./agent-auto-mention.js";
import { CHANNEL_CONTROL_CONTRACT } from "./channel-control-contract.js";
import { parseHandoffInstanceMentions } from "./agent-lifecycle-command.js";
import { hasIncompleteConnectorCommand, incompleteConnectorHead, parseConnectorInvocation } from "./connector-command.js";
import { selectionLaunchConditions, summonMentions } from "./agent-invocation-selection.js";
import { isMentionCloseBoundary, isMentionOpenBoundary } from "./mention-boundary.js";
import {
  filterOperationalMentions,
  isOperationalMentionStart,
  nonOperationalMentionRanges,
  type NonOperationalMentionRange,
} from "./operational-mention-context.js";
import { encodeMbtSentinelJson, unshieldLoneSurrogatesInValue } from "./plain-record.js";

export const COLLABORATOR_DECLARATION_FIELDS = [
  "machine",
  "model",
  "effort",
  "repo",
  "pwd",
  "goal",
] as const;

export type CollaboratorDeclarationField = (typeof COLLABORATOR_DECLARATION_FIELDS)[number];

export interface CollaboratorFact {
  readonly agent: string;
  readonly ordinal?: number;
  readonly instanceId?: string;
  readonly machine?: string;
  readonly model?: string;
  readonly effort?: string;
  readonly repo?: string;
  readonly pwd?: string;
  readonly goal?: string;
  readonly parameters?: Readonly<Record<string, string>>;
  readonly status?: string;
  readonly rest?: string;
  readonly working?: boolean;
  readonly sourceLine?: number;
}

export interface CollaboratorDeclarationParseError {
  readonly line: number;
  readonly text: string;
  readonly message: string;
}

export interface CollaboratorDeclarationParseResult {
  readonly facts: readonly CollaboratorFact[];
  readonly errors: readonly CollaboratorDeclarationParseError[];
}

interface CollaboratorSlotTarget {
  readonly target: string;
  readonly ordinal: number;
  readonly instanceId?: string;
}

export type CollaboratorReconcileAction =
  | { readonly kind: "spawn"; readonly spec: CollaboratorFact }
  | (CollaboratorSlotTarget & {
      readonly kind: "reconfigure";
      readonly model?: string | null;
      readonly effort?: string | null;
      readonly goal?: string | null;
    })
  | (CollaboratorSlotTarget & { readonly kind: "handoff"; readonly to: CollaboratorFact })
  | (CollaboratorSlotTarget & { readonly kind: "stop" });

export interface CollaboratorDeclarationDiffResult {
  readonly actions: readonly CollaboratorReconcileAction[];
  readonly errors: readonly CollaboratorDeclarationParseError[];
}

export interface CollaboratorReconcileActionResult {
  readonly kind: CollaboratorReconcileAction["kind"];
  readonly target: string;
  readonly status: "applied" | "queued" | "skipped" | "error";
  readonly detail?: string;
  readonly code?: string;
  readonly instanceId?: string;
  readonly successorInstanceId?: string;
  readonly successorHarness?: string;
  readonly successorMachine?: string;
}

export interface CollaboratorReconcileResponse {
  readonly ok: boolean;
  readonly applied: readonly CollaboratorReconcileActionResult[];
  readonly errors?: readonly CollaboratorDeclarationParseError[];
}

export function parseCollaboratorDeclaration(text: string): CollaboratorDeclarationParseResult {
  return JSON.parse(tailCollabParseDeclarationJson(text)) as CollaboratorDeclarationParseResult;
}

export function parseCollaboratorReconcileDeclaration(text: string):
  | ({ readonly scope: "channel" } & CollaboratorDeclarationParseResult)
  | {
      readonly scope: "self";
      readonly settings: Partial<Record<CollaboratorDeclarationField, string>>;
      readonly errors: readonly CollaboratorDeclarationParseError[];
    } {
  const { scope, fields } = CHANNEL_CONTROL_CONTRACT.collaboratorReconcile.selfSettings;
  return JSON.parse(tailCollabParseReconcileDeclarationJson(text, scope, fields)) as
    | ({ readonly scope: "channel" } & CollaboratorDeclarationParseResult)
    | {
        readonly scope: "self";
        readonly settings: Partial<Record<CollaboratorDeclarationField, string>>;
        readonly errors: readonly CollaboratorDeclarationParseError[];
      };
}

export function formatCollaboratorDeclaration(facts: readonly CollaboratorFact[]): string {
  return unshieldLoneSurrogatesInValue(tailCollabFormatDeclarationJson(encodeMbtSentinelJson(facts)));
}

interface CollaboratorFenceSpan {
  readonly startLine: number;
  readonly endLine: number;
}

function scanFencesWithState(lines: readonly string[], isTargetInfo: (info: string) => boolean): {
  readonly spans: readonly CollaboratorFenceSpan[];
  readonly hasUnclosed: boolean;
} {
  const spans: CollaboratorFenceSpan[] = [];
  let openKindCode = 0;
  let openLen = 0;
  let activeStart = -1;

  for (let i = 0; i < lines.length; i += 1) {
    const parsed = markdownParseFenceLine(lines[i]!);
    const step = collaboratorFenceStep({
      openKindCode,
      openLen,
      activeStart,
      lineIndex: i,
      lineKindCode: parsed.kindCode,
      lineMarkerLen: parsed.markerLen,
      lineIsCloseOnly: parsed.isCloseOnly,
      lineIsCollabInfo: openKindCode === 0 && parsed.kindCode > 0 && isTargetInfo(parsed.info),
    });
    if (step.emittedSpan) {
      spans.push({ startLine: step.spanStart, endLine: step.spanEnd });
    }
    openKindCode = step.nextOpenKindCode;
    openLen = step.nextOpenLen;
    activeStart = step.nextActiveStart;
  }

  return { spans, hasUnclosed: activeStart !== -1 };
}

function scanCollaboratorFencesWithState(lines: readonly string[]) {
  return scanFencesWithState(lines, collabIsCollaboratorFenceInfo);
}

function scanCollaboratorFences(lines: readonly string[]): readonly CollaboratorFenceSpan[] {
  return scanCollaboratorFencesWithState(lines).spans;
}

export function extractCollaboratorDeclarationBlocks(markdown: string): string[] {
  if (!markdown || (!markdown.includes("```") && !markdown.includes("~~~"))) return [];
  const lines = markdown.split(/\r?\n/u);
  return collabExtractFenceBlocks(lines, scanCollaboratorFences(lines));
}

export function stripCollaboratorDeclarationBlocks(markdown: string): string {
  if (!markdown || (!markdown.includes("```") && !markdown.includes("~~~"))) return markdown;
  const lines = markdown.split(/\r?\n/u);
  const spans = scanCollaboratorFences(lines);
  if (spans.length === 0) return markdown;
  return collabStripFenceSpans(lines, spans);
}

function reconcileScopedFacts(input: {
  baselineFacts: readonly CollaboratorFact[];
  prevDeclaredFacts?: readonly CollaboratorFact[];
  removableOrdinals: readonly number[];
  nextFacts: readonly CollaboratorFact[];
  dedupPrevSpawns: boolean;
}): CollaboratorDeclarationDiffResult {
  const baselineJson = encodeMbtSentinelJson(input.baselineFacts);
  const prevDeclaredJson = input.prevDeclaredFacts ? encodeMbtSentinelJson(input.prevDeclaredFacts) : undefined;
  const nextJson = encodeMbtSentinelJson(input.nextFacts);
  const preps = tailCollabPrepareReconcileTransitions(baselineJson, prevDeclaredJson, nextJson);
  const nextOrdinals = new Set<number>();
  const nextTransitions = preps.map((prep, idx) => {
    const tr = collaboratorSlotTransition({
      inPrevScope: prep.in_prev_scope,
      inNextScope: true,
      hasOrdinal: prep.has_ordinal,
      identityChanged: prep.identity_changed,
      configChanged: prep.config_changed,
    });
    const ord = input.nextFacts[idx]?.ordinal;
    if (prep.in_prev_scope && ord !== undefined) nextOrdinals.add(ord);
    return tr;
  });
  const stopTransitions = input.removableOrdinals.map((ordinal) =>
    collaboratorSlotTransition({
      inPrevScope: true,
      inNextScope: nextOrdinals.has(ordinal),
      hasOrdinal: true,
      identityChanged: false,
      configChanged: false,
    }),
  );
  return unshieldLoneSurrogatesInValue(
    JSON.parse(
      tailCollabFinalizeReconcileJson(
        baselineJson,
        prevDeclaredJson,
        input.removableOrdinals,
        stopTransitions,
        nextJson,
        nextTransitions,
        preps,
        input.dedupPrevSpawns,
      ),
    ) as CollaboratorDeclarationDiffResult,
  );
}

export function diffCollaboratorDeclarations(
  prev: readonly CollaboratorFact[],
  next: readonly CollaboratorFact[],
): CollaboratorDeclarationDiffResult {
  const seen = new Set<number>();
  for (const f of prev) if (f.ordinal !== undefined) seen.add(f.ordinal);
  return reconcileScopedFacts({
    baselineFacts: prev,
    removableOrdinals: [...seen],
    nextFacts: next,
    dedupPrevSpawns: false,
  });
}

export function diffInlineCollaboratorBlocks(
  previousMarkdown: string,
  nextMarkdown: string,
  liveFacts: readonly CollaboratorFact[],
): CollaboratorDeclarationDiffResult {
  const prevJoined = extractCollaboratorDeclarationBlocks(previousMarkdown).join("\n").trim();
  const nextJoined = extractCollaboratorDeclarationBlocks(nextMarkdown).join("\n").trim();
  if (prevJoined === nextJoined) return { actions: [], errors: [] };

  const nextParsed = parseCollaboratorDeclaration(nextJoined);
  if (nextParsed.errors.length > 0) return { actions: [], errors: nextParsed.errors };

  const prevParsed = parseCollaboratorDeclaration(prevJoined);
  const prevOrdinals = new Set<number>();
  for (const prevFact of prevParsed.facts) {
    if (prevFact.ordinal !== undefined) prevOrdinals.add(prevFact.ordinal);
  }
  return reconcileScopedFacts({
    baselineFacts: liveFacts,
    prevDeclaredFacts: prevParsed.facts,
    removableOrdinals: [...prevOrdinals],
    nextFacts: nextParsed.facts,
    dedupPrevSpawns: true,
  });
}

export interface CollaboratorMachineInfo {
  readonly id?: string;
  readonly machineId?: string;
  readonly name?: string;
  readonly displayName?: string;
}

export function collaboratorFactsFromPresence(
  memberPresence: Readonly<Record<string, ChannelMemberPresence>> | undefined,
  machines?: readonly CollaboratorMachineInfo[],
): CollaboratorFact[] {
  if (!memberPresence) return [];
  return unshieldLoneSurrogatesInValue(
    JSON.parse(
      tailCollabFactsFromPresenceJson(encodeMbtSentinelJson(memberPresence), encodeMbtSentinelJson(machines ?? [])),
    ) as CollaboratorFact[],
  );
}

export function collaboratorFactsFromInstances(
  instances: readonly AgentInstancePresence[] | undefined,
  machines?: readonly CollaboratorMachineInfo[],
): CollaboratorFact[] {
  if (!instances?.length) return [];
  return unshieldLoneSurrogatesInValue(
    JSON.parse(
      tailCollabFactsFromInstancesJson(encodeMbtSentinelJson(instances), encodeMbtSentinelJson(machines ?? [])),
    ) as CollaboratorFact[],
  );
}

export type BirthplaceRewriteMode =
  | {
      readonly kind: "bind";
      readonly agent?: string;
      readonly ordinal: number;
      readonly machine?: string;
      readonly model?: string;
      readonly effort?: string;
      readonly repo?: string;
      readonly pwd?: string;
    }
  | {
      readonly kind: "update";
      readonly agent?: string;
      readonly clearOrdinal?: boolean;
      readonly model?: string | null;
      readonly effort?: string | null;
      readonly machine?: string | null;
      readonly repo?: string | null;
      readonly pwd?: string | null;
      readonly goal?: string | null;
    }
  | { readonly kind: "remove" }
  | { readonly kind: "restore" };

export interface BirthplaceLiveInstance {
  readonly instanceId: string;
  readonly selectionIndex?: number;
  readonly agent: string;
  readonly ordinal: number;
  readonly machine?: string;
  readonly model?: string;
  readonly effort?: string;
  readonly repo?: string;
  readonly pwd?: string;
  readonly goal?: string;
}

export interface BirthplaceSummonDeltaResult {
  readonly actions: readonly CollaboratorReconcileAction[];
  readonly modifiedSummonTexts: readonly string[];
}

interface ParsedSummonSpan {
  readonly start: number;
  readonly end: number;
  readonly text: string;
  readonly headEnd: number;
  readonly headText: string;
  readonly isCondition: boolean;
  readonly isAuto: boolean;
  readonly harness?: string;
  readonly ordinal?: number;
  readonly parsed: ReturnType<typeof selectionLaunchConditions>;
}

export interface BoundCollaboratorDeclaration {
  readonly start: number;
  readonly end: number;
  readonly text: string;
  readonly headEnd: number;
  readonly headText: string;
  readonly agent: string;
  readonly ordinal: number;
  readonly parsed: ReturnType<typeof parseLaunchConditions>;
}

export function parseBoundCollaboratorDeclarations(
  body: string,
  excludedRanges?: readonly NonOperationalMentionRange[],
): BoundCollaboratorDeclaration[] {
  if (!body || (!body.includes("@") && !body.includes("＠"))) return [];
  const found: BoundCollaboratorDeclaration[] = [];
  let minNextStart = 0;
  for (const head of tailCollabScanBoundDeclarationHeads(body)) {
    if (head.start < minNextStart) continue;
    if (!isMentionOpenBoundary(body, head.start) || !isMentionCloseBoundary(body, head.head_end)) continue;
    const parsed = parseLaunchConditions(body, head.head_end, head.start);
    if (!isMentionCloseBoundary(body, parsed.end)) continue;
    found.push({
      start: head.start,
      end: parsed.end,
      text: body.slice(head.start, parsed.end),
      headEnd: head.head_end,
      headText: head.head_text,
      agent: head.agent,
      ordinal: head.ordinal,
      parsed,
    });
    minNextStart = Math.max(head.head_end, parsed.end);
  }
  return filterOperationalMentions(body, found, excludedRanges);
}

export function hasBirthplaceDeclarationCandidates(body: string): boolean {
  return summonMentions(body).length > 0 || parseBoundCollaboratorDeclarations(body).length > 0;
}

function boundDeclarationToSpan(decl: BoundCollaboratorDeclaration): ParsedSummonSpan {
  return {
    start: decl.start,
    end: decl.end,
    text: decl.text,
    headEnd: decl.headEnd,
    headText: decl.headText,
    isCondition: false,
    isAuto: false,
    harness: decl.agent,
    ordinal: decl.ordinal,
    parsed: decl.parsed,
  };
}

function parseSummonSpan(
  body: string,
  summon: { readonly start: number; readonly end: number; readonly text: string },
): ParsedSummonSpan {
  const isCondition = isConditionSummonText(summon.text);
  const condEnd = isCondition ? parseConditionSummon(body, summon.start)?.conditions[0]?.end : undefined;
  const info = tailCollabClassifySummonHead(
    body,
    summon.start,
    summon.text,
    isCondition,
    condEnd !== undefined,
    condEnd ?? 0,
  );
  const parsed = selectionLaunchConditions(body, { start: summon.start, end: info.head_end, text: info.head_text });
  return {
    start: summon.start,
    end: parsed.end,
    text: body.slice(summon.start, parsed.end),
    headEnd: info.head_end,
    headText: info.head_text,
    isCondition,
    isAuto: info.is_auto,
    ...(info.harness ? { harness: info.harness } : {}),
    parsed,
  };
}

function serializeBirthplaceSpan(span: ParsedSummonSpan) {
  const nextParams = span.parsed.tags.parameters ? launchHarnessParameters(span.parsed.tags) : undefined;
  return {
    text: span.text,
    isCondition: span.isCondition,
    isAuto: span.isAuto,
    ...(span.harness ? { harness: span.harness } : {}),
    ...(span.ordinal !== undefined ? { ordinal: span.ordinal } : {}),
    tags: span.parsed.tags,
    hasError: Boolean(span.parsed.error),
    ...(nextParams && Object.keys(nextParams).length > 0 ? { resolvedParameters: nextParams } : {}),
  };
}

export function diffBirthplaceSummonDelta(
  previousBody: string,
  nextBody: string,
  bornInstances: readonly BirthplaceLiveInstance[],
): BirthplaceSummonDeltaResult {
  if (!bornInstances.length || previousBody === nextBody) {
    return { actions: [], modifiedSummonTexts: [] };
  }
  const bornJson = encodeMbtSentinelJson(bornInstances);
  const prevBound = parseBoundCollaboratorDeclarations(previousBody).map((d) => serializeBirthplaceSpan(boundDeclarationToSpan(d)));
  const nextBound = parseBoundCollaboratorDeclarations(nextBody).map((d) => serializeBirthplaceSpan(boundDeclarationToSpan(d)));
  const prevUnbound = summonMentions(previousBody).map((s) => serializeBirthplaceSpan(parseSummonSpan(previousBody, s)));
  const nextUnbound = summonMentions(nextBody).map((s) => serializeBirthplaceSpan(parseSummonSpan(nextBody, s)));
  const preps = tailCollabPrepareBirthplaceDelta(
    bornJson,
    encodeMbtSentinelJson(prevBound),
    encodeMbtSentinelJson(nextBound),
    encodeMbtSentinelJson(prevUnbound),
    encodeMbtSentinelJson(nextUnbound),
  );
  const reconcileActions: string[] = [];
  const allowNewLaunches: boolean[] = [];
  for (const prep of preps) {
    if (prep.skip || prep.next_has_error) {
      reconcileActions.push("none");
      allowNewLaunches.push(false);
      continue;
    }
    const decision = collaboratorBirthplaceEditDispatch({
      isHumanAuthor: true,
      isLiveBornInstance: true,
      summonRemoved: prep.summon_removed,
      identityChanged: prep.identity_changed,
      configChanged: prep.config_changed,
      isNewlyAddedSummon: false,
    });
    reconcileActions.push(decision.reconcileAction);
    allowNewLaunches.push(decision.allowNewLaunch);
  }
  return unshieldLoneSurrogatesInValue(
    JSON.parse(
      tailCollabFinalizeBirthplaceDeltaJson(bornJson, preps, reconcileActions, allowNewLaunches),
    ) as BirthplaceSummonDeltaResult,
  );
}

function scanIncompleteConditionSummons(
  markdown: string,
  excludedRanges?: readonly NonOperationalMentionRange[],
): Array<{ readonly start: number; readonly end: number }> {
  if (!markdown.includes("@") && !markdown.includes("＠")) return [];
  const excluded = excludedRanges ?? nonOperationalMentionRanges(markdown);
  return collabScanIncompleteConditionCandidates(markdown)
    .filter((span) => isMentionOpenBoundary(markdown, span.start) && isOperationalMentionStart(span.start, excluded))
    .map((span) => ({ start: span.start, end: span.end }));
}

function hasTrailingIncompleteFieldWord(markdown: string, mentionEnd: number): boolean {
  if (mentionEnd >= markdown.length) return false;
  const word = scanTrailingFieldPrefixWord(markdown.slice(mentionEnd));
  return word !== null && collabIsLaunchFieldPrefixWord(word, AUTO_LAUNCH_FIELDS);
}

function hasUnclosedOrMalformedCollaboratorFence(markdown: string): boolean {
  if (!markdown || (!markdown.includes("```") && !markdown.includes("~~~"))) return false;
  const lines = markdown.split(/\r?\n/u);
  const { spans, hasUnclosed } = scanCollaboratorFencesWithState(lines);
  if (hasUnclosed) return true;
  if (spans.some((span) => collabParseDeclaration(lines.slice(span.startLine + 1, span.endLine).join("\n")).errors.length > 0)) {
    return true;
  }
  return scanFencesWithState(lines, collabIsNornFenceInfo).hasUnclosed;
}

export function hasIncompleteAgentDeclaration(
  markdown: string,
  excludedRanges?: readonly NonOperationalMentionRange[],
): boolean {
  if (!markdown || !markdown.trim()) return false;
  if (hasUnclosedOrMalformedCollaboratorFence(markdown)) return true;

  const trimmedEnd = markdown.trimEnd();
  const conditionField = findTrailingConditionSummonField(trimmedEnd);
  if (conditionField !== null && collabIsConditionSummonPrefixField(conditionField)) return true;
  const hasAt = markdown.includes("@") || markdown.includes("＠");
  const excluded = hasAt ? (excludedRanges ?? nonOperationalMentionRanges(markdown)) : undefined;
  if (scanIncompleteConditionSummons(markdown, excluded).length > 0) return true;
  if (hasTrailingHandoffIncomplete(trimmedEnd)) {
    const handoffs = parseHandoffInstanceMentions(
      trimmedEnd,
      trimmedEnd.length === markdown.length ? excluded : undefined,
    );
    const completeAtEnd = handoffs.some((item) => item.end === trimmedEnd.length && !item.error);
    if (!completeAtEnd) return true;
  }

  const autoMentions = parseAutoLaunchMentions(markdown, excluded);
  for (const mention of autoMentions) {
    if (
      mention.error
      || collabScanImmediateIncompleteFieldLength(markdown, mention.end) > 0
      || hasTrailingIncompleteFieldWord(markdown, mention.end)
    ) return true;
  }

  const boundDeclarations = parseBoundCollaboratorDeclarations(markdown, excluded);
  for (const decl of boundDeclarations) {
    if (
      decl.parsed.error
      || collabScanImmediateIncompleteFieldLength(markdown, decl.end) > 0
      || hasTrailingIncompleteFieldWord(markdown, decl.end)
    ) return true;
  }

  const handoffMentions = parseHandoffInstanceMentions(markdown, excluded);
  for (const handoff of handoffMentions) {
    if (
      handoff.error
      || collabScanImmediateIncompleteFieldLength(markdown, handoff.end) > 0
      || hasTrailingIncompleteFieldWord(markdown, handoff.end)
    ) return true;
  }

  return hasIncompleteConnectorCommand(markdown);
}

export interface WrittenBlockCommand {
  readonly kind: "summon" | "handoff" | "connector" | "collaborators" | "norn";
  readonly start: number;
  readonly end: number;
  readonly key: string;
}

export function writtenBlockCommands(
  markdown: string,
  excludedRanges?: readonly NonOperationalMentionRange[],
): WrittenBlockCommand[] {
  if (!markdown) return [];
  const hasAt = markdown.includes("@") || markdown.includes("＠");
  const excluded = hasAt ? (excludedRanges ?? nonOperationalMentionRanges(markdown)) : undefined;
  const rawKinds: string[] = [];
  const rawKeyPrefixes: string[] = [];
  const rawStarts: number[] = [];
  const rawEnds: number[] = [];
  const rawDedup: boolean[] = [];
  const pushRaw = (kind: string, prefix: string, start: number, end: number, dedup: boolean) => {
    rawKinds.push(kind);
    rawKeyPrefixes.push(prefix);
    rawStarts.push(start);
    rawEnds.push(end);
    rawDedup.push(dedup);
  };
  const handoffs = parseHandoffInstanceMentions(markdown, excluded);
  const typedEnd = (end: number, hasError = false) => {
    const baseEnd = hasError ? collabScanTrailingErrorFields(markdown, end, AUTO_LAUNCH_FIELDS) : end;
    return collabComputeTypedCommandEnd(
      markdown,
      baseEnd,
      false,
      hasTrailingIncompleteFieldWord(markdown, baseEnd),
      AUTO_LAUNCH_FIELDS,
    );
  };
  for (const item of handoffs) {
    pushRaw("handoff", "handoff", item.start, typedEnd(item.end, Boolean(item.error)), false);
  }
  for (const item of parseAutoLaunchMentions(markdown, excluded)) {
    if (handoffs.some((handoff) => item.start >= handoff.start && item.start < handoff.end)) continue;
    pushRaw("summon", "summon", item.start, typedEnd(item.end, Boolean(item.error)), false);
  }
  for (const decl of parseBoundCollaboratorDeclarations(markdown, excluded)) {
    const end = typedEnd(decl.end, Boolean(decl.parsed.error));
    if (decl.parsed.conditions.length === 0 && !decl.parsed.error && end <= decl.end) continue;
    pushRaw("summon", "bound-summon", decl.start, end, true);
  }
  for (const span of scanIncompleteConditionSummons(markdown, excluded)) {
    pushRaw("summon", "summon", span.start, span.end, true);
  }
  const connector = parseConnectorInvocation(markdown);
  if (connector) {
    pushRaw("connector", "connector", connector.start, connector.commandEnd, false);
  } else {
    const head = incompleteConnectorHead(markdown);
    if (head) pushRaw("connector", "connector", head.start, head.end, false);
  }
  const hasFence = markdown.includes("```") || markdown.includes("~~~");
  const lines = hasFence ? markdown.split(/\r?\n/u) : [];
  const collabSpans = hasFence ? scanCollaboratorFences(lines) : [];
  const nornSpans = hasFence ? scanFencesWithState(lines, collabIsNornFenceInfo).spans : [];
  return tailCollabAssembleWrittenCommands(
    markdown,
    rawKinds,
    rawKeyPrefixes,
    rawStarts,
    rawEnds,
    rawDedup,
    lines,
    collabSpans,
    nornSpans,
  ).map(toWrittenBlockCommand);
}

const toWrittenBlockCommand = (c: {
  readonly kind: string;
  readonly start: number;
  readonly end: number;
  readonly key: string;
}): WrittenBlockCommand => ({
  kind: c.kind as WrittenBlockCommand["kind"],
  start: c.start,
  end: c.end,
  key: c.key,
});

export function pendingBlockCommands(
  baselineMarkdown: string,
  currentMarkdown: string,
): WrittenBlockCommand[] {
  const current = writtenBlockCommands(currentMarkdown);
  if (current.length === 0) return current;
  return collabPendingBlockCommands(writtenBlockCommands(baselineMarkdown), current).map(toWrittenBlockCommand);
}

export type BlockFlushReason =
  | "pause"
  | "keepup"
  | "blur"
  | "navigate"
  | "split"
  | "shortcut"
  | "disconnect"
  | "idle";

export interface BlockCommandDiff {
  readonly pending: readonly WrittenBlockCommand[];
  readonly deleted: readonly WrittenBlockCommand[];
  readonly hasIncomplete: boolean;
  readonly hasDraftCommandChanges: boolean;
  readonly nonShortcutBody: string | null;
}

export type BlockFlushPlan =
  | { readonly action: "reject_incomplete"; readonly diff: BlockCommandDiff }
  | { readonly action: "hold"; readonly diff: BlockCommandDiff }
  | {
      readonly action: "commit";
      readonly body: string;
      readonly holdsCommands: boolean;
      readonly allowAutoSummon: boolean;
      readonly diff: BlockCommandDiff;
    };

export function diffBlockCommands(
  landedMarkdown: string,
  currentMarkdown: string,
): BlockCommandDiff {
  const currentHasAt = Boolean(currentMarkdown && (currentMarkdown.includes("@") || currentMarkdown.includes("＠")));
  const currentExcluded = currentHasAt ? nonOperationalMentionRanges(currentMarkdown) : undefined;
  const current = writtenBlockCommands(currentMarkdown, currentExcluded);
  const landed = writtenBlockCommands(landedMarkdown);
  const hasIncomplete = hasIncompleteAgentDeclaration(currentMarkdown, currentExcluded);
  const core = collabDiffBlockCommandsCore(landedMarkdown, currentMarkdown, landed, current);

  let nonShortcutBody: string | null;
  if (core.hasDeleted) {
    nonShortcutBody = null;
  } else if (!core.hasPending) {
    nonShortcutBody = hasIncomplete ? null : currentMarkdown;
  } else {
    const projected = core.needsTrimEnd ? trimJsWhitespaceEnd(core.projectedRaw) : core.projectedRaw;
    nonShortcutBody = hasIncompleteAgentDeclaration(projected) ? null : projected;
  }

  return {
    pending: core.pending.map((c) => ({
      kind: c.kind as WrittenBlockCommand["kind"],
      start: c.start,
      end: c.end,
      key: c.key,
    })),
    deleted: core.deleted.map((c) => ({
      kind: c.kind as WrittenBlockCommand["kind"],
      start: c.start,
      end: c.end,
      key: c.key,
    })),
    hasIncomplete,
    hasDraftCommandChanges: core.hasPending || core.hasDeleted || hasIncomplete,
    nonShortcutBody,
  };
}

export function resolveBlockFlushPlan(
  reason: BlockFlushReason,
  landedMarkdown: string,
  currentMarkdown: string,
): BlockFlushPlan {
  const diff = diffBlockCommands(landedMarkdown, currentMarkdown);
  const decision = collabResolveBlockFlushDecision(
    reason,
    currentMarkdown,
    diff.hasIncomplete,
    diff.hasDraftCommandChanges,
    diff.nonShortcutBody !== null,
    diff.nonShortcutBody ?? "",
  );
  if (decision.action === "reject_incomplete") {
    return { action: "reject_incomplete", diff };
  }
  if (decision.action === "hold") {
    return { action: "hold", diff };
  }
  return {
    action: "commit",
    body: decision.useCurrentBody ? currentMarkdown : diff.nonShortcutBody!,
    holdsCommands: decision.holdsCommands,
    allowAutoSummon: decision.allowAutoSummon,
    diff,
  };
}

export function landedCommandProjection(landedMarkdown: string, currentMarkdown: string): string | null {
  return diffBlockCommands(landedMarkdown, currentMarkdown).nonShortcutBody;
}

export function shouldBufferCollaborationDeclarationEdit(
  baselineMarkdown: string,
  currentMarkdown: string,
): boolean {
  if (hasIncompleteAgentDeclaration(currentMarkdown)) return true;
  if (baselineMarkdown === currentMarkdown) return false;
  const prevKeys = writtenBlockCommands(baselineMarkdown).map((command) => command.key);
  const nextKeys = writtenBlockCommands(currentMarkdown).map((command) => command.key);
  if (prevKeys.length === 0 && nextKeys.length === 0) return false;
  return !collabCommandsSignatureEqual(prevKeys, nextKeys);
}
