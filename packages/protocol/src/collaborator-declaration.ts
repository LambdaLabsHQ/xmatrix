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
  collabBirthplaceDeltaFields,
  collabCommandsSignatureEqual,
  collabComputeTypedCommandEnd,
  collabDiffBlockCommandsCore,
  collabExtractFenceBlocks,
  collabFormatDeclaration,
  collabIsCollaboratorFenceInfo,
  collabIsConditionSummonPrefixField,
  collabIsLaunchFieldPrefixWord,
  collabIsNornFenceInfo,
  collabLineStartOffsets,
  collabLocateUnboundBirthplaceSpan,
  collabNormalizeAgentName,
  collabParseDeclaration,
  collabParsePositiveOrdinal,
  collabParseSelfReconcile,
  collabPendingBlockCommands,
  collabResolveBlockFlushDecision,
  collabScanImmediateIncompleteFieldLength,
  collabScanIncompleteConditionCandidates,
  collabScanTrailingErrorFields,
  collabSlotDeltaFields,
  collabSortCommandsByStart,
  collabSpawnSignature,
  collabStripFenceSpans,
} from "#mbt/collab_routing";
import {
  isChannelResidentInstance,
  type SerializedAgentInstance,
} from "./authority-foundation.js";
import type { ChannelMemberPresence } from "./authority-runtime.js";
import type { AgentInstancePresence } from "./channel-presence.js";
import {
  AUTO_LAUNCH_FIELDS,
  isConditionSummonText,
  launchHarnessParameters,
  machineMentionValue,
  parseAutoLaunchMentions,
  parseConditionSummon,
  parseLaunchConditions,
  type AutoLaunchTags,
} from "./agent-auto-mention.js";
import { CHANNEL_CONTROL_CONTRACT } from "./channel-control-contract.js";
import { parseHandoffInstanceMentions } from "./agent-lifecycle-command.js";
import { hasIncompleteConnectorCommand, incompleteConnectorHead, parseConnectorInvocation } from "./connector-command.js";
import { selectionLaunchConditions, summonMentions } from "./agent-invocation-selection.js";
import { BOUND_DECLARATION_HEAD_RE } from "./launch-condition-syntax.js";
import { isMentionCloseBoundary, isMentionOpenBoundary } from "./mention-boundary.js";
import {
  filterOperationalMentions,
  isOperationalMentionStart,
  nonOperationalMentionRanges,
  type NonOperationalMentionRange,
} from "./operational-mention-context.js";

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
}

export interface CollaboratorReconcileResponse {
  readonly ok: boolean;
  readonly applied: readonly CollaboratorReconcileActionResult[];
  readonly errors?: readonly CollaboratorDeclarationParseError[];
}

function toMbtFact(fact: CollaboratorFact) {
  return {
    agent: fact.agent,
    hasOrdinal: fact.ordinal !== undefined,
    ordinal: fact.ordinal ?? 0,
    instanceId: fact.instanceId,
    machine: fact.machine,
    model: fact.model,
    effort: fact.effort,
    repo: fact.repo,
    pwd: fact.pwd,
    goal: fact.goal,
    parameters: fact.parameters
      ? Object.entries(fact.parameters).map(([key, value]) => ({ key, value }))
      : [],
    hasSourceLine: fact.sourceLine !== undefined,
    sourceLine: fact.sourceLine ?? 0,
  };
}

function fromMbtFact(raw: ReturnType<typeof collabParseDeclaration>["facts"][number]): CollaboratorFact {
  const params = raw.parameters.length > 0
    ? Object.fromEntries(raw.parameters.map((p) => [p.key, p.value]))
    : undefined;
  return {
    agent: raw.agent,
    ...(raw.hasOrdinal ? { ordinal: raw.ordinal } : {}),
    ...(raw.machine !== undefined ? { machine: raw.machine } : {}),
    ...(raw.model !== undefined ? { model: raw.model } : {}),
    ...(raw.effort !== undefined ? { effort: raw.effort } : {}),
    ...(raw.repo !== undefined ? { repo: raw.repo } : {}),
    ...(raw.pwd !== undefined ? { pwd: raw.pwd } : {}),
    ...(raw.goal !== undefined ? { goal: raw.goal } : {}),
    ...(params ? { parameters: params } : {}),
    ...(raw.hasSourceLine ? { sourceLine: raw.sourceLine } : {}),
  };
}

export function parseCollaboratorDeclaration(text: string): CollaboratorDeclarationParseResult {
  const parsed = collabParseDeclaration(text);
  return {
    facts: parsed.facts.map(fromMbtFact),
    errors: parsed.errors.map((e) => ({ line: e.line, text: e.text, message: e.message })),
  };
}

export function parseCollaboratorReconcileDeclaration(text: string):
  | ({ readonly scope: "channel" } & CollaboratorDeclarationParseResult)
  | {
      readonly scope: "self";
      readonly settings: Partial<Record<CollaboratorDeclarationField, string>>;
      readonly errors: readonly CollaboratorDeclarationParseError[];
    } {
  const { scope, fields } = CHANNEL_CONTROL_CONTRACT.collaboratorReconcile.selfSettings;
  const selfRes = collabParseSelfReconcile(text, scope, fields);
  if (!selfRes.isSelf) {
    return { scope: "channel" as const, ...parseCollaboratorDeclaration(text) };
  }
  const settings: Partial<Record<CollaboratorDeclarationField, string>> = {
    ...(selfRes.machine !== undefined ? { machine: selfRes.machine } : {}),
    ...(selfRes.model !== undefined ? { model: selfRes.model } : {}),
    ...(selfRes.effort !== undefined ? { effort: selfRes.effort } : {}),
    ...(selfRes.repo !== undefined ? { repo: selfRes.repo } : {}),
    ...(selfRes.pwd !== undefined ? { pwd: selfRes.pwd } : {}),
    ...(selfRes.goal !== undefined ? { goal: selfRes.goal } : {}),
  };
  return {
    scope: "self" as const,
    settings,
    errors: selfRes.errors.map((e) => ({ line: e.line, text: e.text, message: e.message })),
  };
}

export function formatCollaboratorDeclaration(facts: readonly CollaboratorFact[]): string {
  return collabFormatDeclaration(facts.map(toMbtFact));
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

function indexFactsByOrdinal(facts: readonly CollaboratorFact[]): Map<number, CollaboratorFact> {
  const byOrdinal = new Map<number, CollaboratorFact>();
  for (const fact of facts) {
    if (fact.ordinal !== undefined) byOrdinal.set(fact.ordinal, fact);
  }
  return byOrdinal;
}

function reconcileScopedFacts(input: {
  baselineByOrdinal: ReadonlyMap<number, CollaboratorFact>;
  prevDeclaredByOrdinal?: ReadonlyMap<number, CollaboratorFact>;
  removableOrdinals: Iterable<number>;
  nextFacts: readonly CollaboratorFact[];
  prevSpawnCounts?: Map<string, number>;
}): CollaboratorDeclarationDiffResult {
  const errors: CollaboratorDeclarationParseError[] = [];
  const nextOrdinals = new Set<number>();
  const stops: CollaboratorReconcileAction[] = [];
  const handoffs: CollaboratorReconcileAction[] = [];
  const reconfigures: CollaboratorReconcileAction[] = [];
  const spawns: CollaboratorReconcileAction[] = [];

  for (const nextFact of input.nextFacts) {
    const hasOrdinal = nextFact.ordinal !== undefined;
    const baseFact = hasOrdinal ? input.baselineByOrdinal.get(nextFact.ordinal!) : undefined;
    const prevDeclared = hasOrdinal ? input.prevDeclaredByOrdinal?.get(nextFact.ordinal!) : undefined;
    const delta = baseFact
      ? collabSlotDeltaFields(
          baseFact.agent, baseFact.machine, baseFact.model, baseFact.effort, baseFact.repo, baseFact.pwd, baseFact.goal,
          nextFact.agent, nextFact.machine, nextFact.model, nextFact.effort, nextFact.repo, nextFact.pwd, nextFact.goal,
          prevDeclared?.model, prevDeclared?.effort,
        )
      : null;
    const transition = collaboratorSlotTransition({
      inPrevScope: Boolean(baseFact),
      inNextScope: true,
      hasOrdinal,
      identityChanged: delta?.identityChanged ?? false,
      configChanged: delta?.configChanged ?? false,
    });

    if (transition === "spawn") {
      if (input.prevSpawnCounts) {
        const sig = collabSpawnSignature(toMbtFact(nextFact));
        const alreadyDeclared = input.prevSpawnCounts.get(sig) ?? 0;
        if (alreadyDeclared > 0) {
          input.prevSpawnCounts.set(sig, alreadyDeclared - 1);
          continue;
        }
      }
      spawns.push({ kind: "spawn", spec: nextFact });
      continue;
    }

    if (transition === "error_unknown_slot") {
      errors.push({
        line: nextFact.sourceLine ?? 0,
        text: formatCollaboratorDeclaration([nextFact]),
        message: `Unknown instance slot @${nextFact.agent}:${nextFact.ordinal}; omit :${nextFact.ordinal} to spawn a new collaborator`,
      });
      continue;
    }

    if (!baseFact || !delta || nextFact.ordinal === undefined) continue;
    nextOrdinals.add(nextFact.ordinal);
    const ordinal = nextFact.ordinal;
    const target = `${baseFact.agent}:${ordinal}`;
    if (transition === "handoff") {
      handoffs.push({
        kind: "handoff",
        target,
        ordinal,
        ...(baseFact.instanceId ? { instanceId: baseFact.instanceId } : {}),
        to: nextFact,
      });
    } else if (transition === "reconfigure") {
      reconfigures.push({
        kind: "reconfigure",
        target,
        ordinal,
        ...(baseFact.instanceId ? { instanceId: baseFact.instanceId } : {}),
        ...(delta.modelChanged ? { model: delta.modelCleared ? null : nextFact.model } : {}),
        ...(delta.effortChanged ? { effort: delta.effortCleared ? null : nextFact.effort } : {}),
        ...(delta.goalChanged ? { goal: nextFact.goal ? nextFact.goal : null } : {}),
      });
    }
  }

  for (const ordinal of input.removableOrdinals) {
    const transition = collaboratorSlotTransition({
      inPrevScope: true,
      inNextScope: nextOrdinals.has(ordinal),
      hasOrdinal: true,
      identityChanged: false,
      configChanged: false,
    });
    if (transition !== "stop") continue;
    const baseFact = input.baselineByOrdinal.get(ordinal);
    if (!baseFact) continue;
    stops.push({
      kind: "stop",
      target: `${baseFact.agent}:${ordinal}`,
      ordinal,
      ...(baseFact.instanceId ? { instanceId: baseFact.instanceId } : {}),
    });
  }

  if (errors.length > 0) return { actions: [], errors };
  return { actions: [...stops, ...handoffs, ...reconfigures, ...spawns], errors: [] };
}

export function diffCollaboratorDeclarations(
  prev: readonly CollaboratorFact[],
  next: readonly CollaboratorFact[],
): CollaboratorDeclarationDiffResult {
  const prevByOrdinal = indexFactsByOrdinal(prev);
  return reconcileScopedFacts({
    baselineByOrdinal: prevByOrdinal,
    removableOrdinals: prevByOrdinal.keys(),
    nextFacts: next,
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
  const prevSpawnCounts = new Map<string, number>();
  const prevOrdinals = new Set<number>();
  for (const prevFact of prevParsed.facts) {
    if (prevFact.ordinal !== undefined) {
      prevOrdinals.add(prevFact.ordinal);
    } else {
      const sig = collabSpawnSignature(toMbtFact(prevFact));
      prevSpawnCounts.set(sig, (prevSpawnCounts.get(sig) ?? 0) + 1);
    }
  }

  return reconcileScopedFacts({
    baselineByOrdinal: indexFactsByOrdinal(liveFacts),
    prevDeclaredByOrdinal: indexFactsByOrdinal(prevParsed.facts),
    removableOrdinals: prevOrdinals,
    nextFacts: nextParsed.facts,
    prevSpawnCounts,
  });
}

export interface CollaboratorMachineInfo {
  readonly id?: string;
  readonly machineId?: string;
  readonly name?: string;
  readonly displayName?: string;
}

function buildMachineNameMap(machines?: readonly CollaboratorMachineInfo[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const machine of machines ?? []) {
    const id = (machine.id || machine.machineId || "").trim();
    const name = (machine.displayName || machine.name || "").trim();
    if (id && name) map.set(id, name);
  }
  return map;
}

export function collaboratorFactsFromPresence(
  memberPresence: Readonly<Record<string, ChannelMemberPresence>> | undefined,
  machines?: readonly CollaboratorMachineInfo[],
): CollaboratorFact[] {
  if (!memberPresence) return [];
  const machineNames = buildMachineNameMap(machines);
  const facts: CollaboratorFact[] = [];
  for (const member of Object.values(memberPresence)) {
    if (member.kind !== "agent") continue;
    for (const instance of member.instances ?? []) {
      if (!isChannelResidentInstance(instance)) continue;
      const ordinal = collabParsePositiveOrdinal(instance.channelInstanceId);
      if (ordinal <= 0) continue;
      facts.push(factFromInstance(member.label || instance.label || "agent", instance, ordinal, machineNames));
    }
  }
  return facts.sort((left, right) => (left.ordinal ?? 0) - (right.ordinal ?? 0));
}

export function collaboratorFactsFromInstances(
  instances: readonly AgentInstancePresence[] | undefined,
  machines?: readonly CollaboratorMachineInfo[],
): CollaboratorFact[] {
  if (!instances?.length) return [];
  const machineNames = buildMachineNameMap(machines);
  const facts: CollaboratorFact[] = [];
  for (const instance of instances) {
    if (!isChannelResidentInstance(instance)) continue;
    const ordinal = collabParsePositiveOrdinal(instance.channelInstanceId);
    if (ordinal <= 0) continue;
    facts.push(factFromInstance(instance.agentName || instance.label || "agent", instance, ordinal, machineNames));
  }
  return facts.sort((left, right) => (left.ordinal ?? 0) - (right.ordinal ?? 0));
}

function factFromInstance(
  rawAgentName: string,
  instance: Pick<
    SerializedAgentInstance,
    | "id" | "machineId" | "hostname" | "model" | "pendingModel" | "effort" | "pendingEffort"
    | "goal" | "repository" | "cwd" | "managedWorkspace" | "status" | "rest" | "runtimeState"
  >,
  ordinal: number,
  machineNames: ReadonlyMap<string, string>,
): CollaboratorFact {
  const agentName = collabNormalizeAgentName(rawAgentName);
  const machineRaw = instance.machineId
    ? machineMentionValue(instance.machineId, machineNames.get(instance.machineId) ?? instance.hostname ?? "")
    : instance.hostname?.trim() || undefined;
  const effectiveModel = instance.pendingModel?.trim() || instance.model?.trim() || undefined;
  const effectiveEffort = instance.pendingEffort?.trim() || instance.effort?.trim() || undefined;
  const effectiveGoal = instance.goal?.active && instance.goal.objective?.trim()
    ? instance.goal.objective.trim() : undefined;
  const effectiveRepo = instance.repository?.trim() || undefined;
  const effectivePwd = !instance.managedWorkspace && instance.cwd?.trim() ? instance.cwd.trim() : undefined;
  const working = instance.status === "busy" || instance.runtimeState?.status === "running";

  return {
    agent: agentName,
    ordinal,
    instanceId: instance.id,
    ...(machineRaw ? { machine: machineRaw } : {}),
    ...(effectiveModel ? { model: effectiveModel } : {}),
    ...(effectiveEffort ? { effort: effectiveEffort } : {}),
    ...(effectiveRepo ? { repo: effectiveRepo } : {}),
    ...(effectivePwd ? { pwd: effectivePwd } : {}),
    ...(effectiveGoal ? { goal: effectiveGoal } : {}),
    status: instance.status,
    ...(instance.rest ? { rest: instance.rest } : {}),
    working,
  };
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
  for (let i = 0; i < body.length; i += 1) {
    const ch = body.charCodeAt(i);
    if (ch !== 0x40 && ch !== 0xff20) continue;
    if (!isMentionOpenBoundary(body, i)) continue;
    const match = BOUND_DECLARATION_HEAD_RE.exec(body.slice(i));
    if (!match) continue;
    const agent = match[1]!;
    const ordinal = Number(match[2]!);
    if (!Number.isSafeInteger(ordinal) || ordinal < 1) continue;
    const headEnd = i + match[0].length;
    if (!isMentionCloseBoundary(body, headEnd)) continue;
    const parsed = parseLaunchConditions(body, headEnd, i);
    if (!isMentionCloseBoundary(body, parsed.end)) continue;
    found.push({
      start: i,
      end: parsed.end,
      text: body.slice(i, parsed.end),
      headEnd,
      headText: match[0],
      agent,
      ordinal,
      parsed,
    });
    i = Math.max(headEnd, parsed.end) - 1;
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
  const headBreak = summon.text.search(/[\s(]/u);
  const fallbackHeadEnd = summon.start + (headBreak === -1 ? summon.text.length : headBreak);
  const headEnd = isCondition
    ? (parseConditionSummon(body, summon.start)?.conditions[0]?.end ?? fallbackHeadEnd)
    : fallbackHeadEnd;
  const headText = body.slice(summon.start, headEnd);
  const isAuto = /^[@＠]auto\??$/iu.test(headText);
  const harness = !isCondition && !isAuto ? headText.slice(1).replace(/\?$/u, "") : undefined;
  const parsed = selectionLaunchConditions(body, { start: summon.start, end: headEnd, text: headText });
  return {
    start: summon.start,
    end: parsed.end,
    text: body.slice(summon.start, parsed.end),
    headEnd,
    headText,
    isCondition,
    isAuto,
    ...(harness ? { harness } : {}),
    parsed,
  };
}

function toUnboundCandidate(span: ParsedSummonSpan) {
  return {
    harness: span.harness,
    tagHarness: span.parsed.tags.harness,
    isAuto: span.isAuto,
    isCondition: span.isCondition,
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

  const prevBoundByOrdinal = new Map<number, ParsedSummonSpan>();
  for (const decl of parseBoundCollaboratorDeclarations(previousBody)) {
    prevBoundByOrdinal.set(decl.ordinal, boundDeclarationToSpan(decl));
  }
  const nextBoundByOrdinal = new Map<number, ParsedSummonSpan>();
  for (const decl of parseBoundCollaboratorDeclarations(nextBody)) {
    nextBoundByOrdinal.set(decl.ordinal, boundDeclarationToSpan(decl));
  }

  const prevUnboundSpans = summonMentions(previousBody).map((summon) => parseSummonSpan(previousBody, summon));
  const nextUnboundSpans = summonMentions(nextBody).map((summon) => parseSummonSpan(nextBody, summon));

  if (prevBoundByOrdinal.size === 0 && prevUnboundSpans.length === 0) {
    return { actions: [], modifiedSummonTexts: [] };
  }

  const prevCandidates = prevUnboundSpans.map(toUnboundCandidate);
  const nextCandidates = nextUnboundSpans.map(toUnboundCandidate);
  const stops: CollaboratorReconcileAction[] = [];
  const handoffs: CollaboratorReconcileAction[] = [];
  const reconfigures: CollaboratorReconcileAction[] = [];
  const modifiedSummonTexts: string[] = [];

  for (const inst of bornInstances) {
    const prevBound = prevBoundByOrdinal.get(inst.ordinal);
    let prevSpan: ParsedSummonSpan | undefined;
    let nextSpan: ParsedSummonSpan | undefined;
    let isBoundMatch = false;

    if (prevBound) {
      prevSpan = prevBound;
      nextSpan = nextBoundByOrdinal.get(inst.ordinal);
      isBoundMatch = true;
    } else {
      const prevIdx = collabLocateUnboundBirthplaceSpan(
        prevCandidates,
        inst.selectionIndex !== undefined && Number.isInteger(inst.selectionIndex),
        inst.selectionIndex ?? -1,
        inst.agent,
      );
      if (prevIdx < 0) continue;
      prevSpan = prevUnboundSpans[prevIdx];
      nextSpan = nextBoundByOrdinal.get(inst.ordinal);
      if (!nextSpan) {
        if (
          inst.selectionIndex !== undefined &&
          inst.selectionIndex >= 0 &&
          inst.selectionIndex < nextUnboundSpans.length &&
          nextUnboundSpans.length === prevUnboundSpans.length
        ) {
          nextSpan = nextUnboundSpans[inst.selectionIndex];
        } else {
          const nextIdx = collabLocateUnboundBirthplaceSpan(
            nextCandidates,
            inst.selectionIndex !== undefined && Number.isInteger(inst.selectionIndex),
            inst.selectionIndex ?? -1,
            inst.agent,
          );
          nextSpan = nextIdx >= 0 ? nextUnboundSpans[nextIdx] : undefined;
        }
      }
    }

    const target = `${inst.agent}:${inst.ordinal}`;
    const summonRemoved = !nextSpan;
    if (nextSpan?.parsed.error) {
      if (!isBoundMatch) modifiedSummonTexts.push(nextSpan.text.trim());
      continue;
    }

    const prevTags: AutoLaunchTags = prevSpan!.parsed.tags;
    const nextTags: AutoLaunchTags = nextSpan?.parsed.tags ?? {};
    const prevHarness = prevSpan!.harness ?? prevTags.harness;
    const nextHarness = nextSpan ? (nextSpan.harness ?? nextTags.harness) : undefined;

    const delta = collabBirthplaceDeltaFields(
      summonRemoved,
      inst.agent, inst.machine, inst.model, inst.effort, inst.repo, inst.pwd, inst.goal,
      prevHarness, prevTags.machine, prevTags.model, prevTags.effort, prevTags.repo, prevTags.pwd, prevTags.goal,
      nextHarness, nextTags.machine, nextTags.model, nextTags.effort, nextTags.repo, nextTags.pwd, nextTags.goal,
    );

    const decision = collaboratorBirthplaceEditDispatch({
      isHumanAuthor: true,
      isLiveBornInstance: true,
      summonRemoved,
      identityChanged: delta.identityChanged,
      configChanged: delta.configChanged,
      isNewlyAddedSummon: false,
    });

    if (decision.reconcileAction === "stop") {
      stops.push({ kind: "stop", target, ordinal: inst.ordinal, instanceId: inst.instanceId });
      continue;
    }

    if (!nextSpan) continue;

    if (!isBoundMatch && !decision.allowNewLaunch && prevSpan!.text.trim().toLowerCase() !== nextSpan.text.trim().toLowerCase()) {
      modifiedSummonTexts.push(nextSpan.text.trim());
    }

    if (decision.reconcileAction === "handoff") {
      const nextParams = nextTags.parameters ? launchHarnessParameters(nextTags) : undefined;
      handoffs.push({
        kind: "handoff",
        target,
        ordinal: inst.ordinal,
        instanceId: inst.instanceId,
        to: {
          agent: nextHarness || inst.agent,
          ordinal: inst.ordinal,
          ...(nextTags.machine ?? inst.machine ? { machine: nextTags.machine ?? inst.machine } : {}),
          ...(nextTags.model ?? inst.model ? { model: nextTags.model ?? inst.model } : {}),
          ...(nextTags.effort ?? inst.effort ? { effort: nextTags.effort ?? inst.effort } : {}),
          ...(nextTags.repo ?? inst.repo ? { repo: nextTags.repo ?? inst.repo } : {}),
          ...(nextTags.pwd ?? inst.pwd ? { pwd: nextTags.pwd ?? inst.pwd } : {}),
          ...(nextTags.goal ?? inst.goal ? { goal: nextTags.goal ?? inst.goal } : {}),
          ...(nextParams && Object.keys(nextParams).length > 0 ? { parameters: nextParams } : {}),
        },
      });
    } else if (decision.reconcileAction === "reconfigure") {
      reconfigures.push({
        kind: "reconfigure",
        target,
        ordinal: inst.ordinal,
        instanceId: inst.instanceId,
        ...(delta.modelChanged ? { model: delta.modelCleared ? null : nextTags.model } : {}),
        ...(delta.effortChanged ? { effort: delta.effortCleared ? null : nextTags.effort } : {}),
        ...(delta.goalChanged ? { goal: delta.goalCleared ? null : nextTags.goal } : {}),
      });
    }
  }

  return { actions: [...stops, ...handoffs, ...reconfigures], modifiedSummonTexts };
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
  const commands: WrittenBlockCommand[] = [];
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
    const end = typedEnd(item.end, Boolean(item.error));
    commands.push({
      kind: "handoff",
      start: item.start,
      end,
      key: `handoff:${markdown.slice(item.start, end).trim().toLowerCase()}`,
    });
  }
  for (const item of parseAutoLaunchMentions(markdown, excluded)) {
    if (handoffs.some((handoff) => item.start >= handoff.start && item.start < handoff.end)) continue;
    const end = typedEnd(item.end, Boolean(item.error));
    commands.push({ kind: "summon", start: item.start, end, key: `summon:${markdown.slice(item.start, end).trim().toLowerCase()}` });
  }
  for (const decl of parseBoundCollaboratorDeclarations(markdown, excluded)) {
    if (commands.some((existing) => decl.start >= existing.start && decl.start < existing.end)) continue;
    const end = typedEnd(decl.end, Boolean(decl.parsed.error));
    if (decl.parsed.conditions.length === 0 && !decl.parsed.error && end <= decl.end) continue;
    commands.push({
      kind: "summon",
      start: decl.start,
      end,
      key: `bound-summon:${markdown.slice(decl.start, end).trim().toLowerCase()}`,
    });
  }
  for (const span of scanIncompleteConditionSummons(markdown, excluded)) {
    if (commands.some((existing) => span.start >= existing.start && span.start < existing.end)) continue;
    commands.push({
      kind: "summon",
      start: span.start,
      end: span.end,
      key: `summon:${markdown.slice(span.start, span.end).trim().toLowerCase()}`,
    });
  }
  const connector = parseConnectorInvocation(markdown);
  if (connector) {
    commands.push({
      kind: "connector",
      start: connector.start,
      end: connector.commandEnd,
      key: `connector:${markdown.slice(connector.start, connector.commandEnd).trim().toLowerCase()}`,
    });
  } else {
    const head = incompleteConnectorHead(markdown);
    if (head) {
      commands.push({
        kind: "connector",
        start: head.start,
        end: head.end,
        key: `connector:${markdown.slice(head.start, head.end).trim().toLowerCase()}`,
      });
    }
  }
  if (markdown.includes("```") || markdown.includes("~~~")) {
    const lines = markdown.split(/\r?\n/u);
    const offsets = collabLineStartOffsets(markdown, lines);
    const fence = (kind: "collaborators" | "norn", span: CollaboratorFenceSpan, key: string) => {
      const start = offsets[span.startLine] ?? 0;
      const end = (offsets[span.endLine] ?? 0) + (lines[span.endLine]?.length ?? 0);
      commands.push({ kind, start, end, key: `${kind}:${key}` });
    };
    for (const span of scanCollaboratorFences(lines)) {
      fence("collaborators", span, lines.slice(span.startLine + 1, span.endLine).join("\n").trim());
    }
    for (const span of scanFencesWithState(lines, collabIsNornFenceInfo).spans) {
      fence("norn", span, lines.slice(span.startLine, span.endLine + 1).join("\n").trim());
    }
  }
  return collabSortCommandsByStart(commands).map(toWrittenBlockCommand);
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
