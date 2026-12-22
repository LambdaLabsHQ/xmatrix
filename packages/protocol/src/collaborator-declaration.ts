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

type RetiredChatControlKind =
  | "none"
  | "stop"
  | "kill"
  | "reborn"
  | "handoff"
  | "interrupt"
  | "model"
  | "effort"
  | "reasoning"
  | "goal";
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
import { isHarnessParameterId } from "./harness-parameters.js";
import { selectionLaunchConditions, summonMentions } from "./agent-invocation-selection.js";
import { BOUND_DECLARATION_HEAD_RE } from "./launch-condition-syntax.js";
import { isMentionCloseBoundary, isMentionOpenBoundary } from "./mention-boundary.js";
import {
  filterOperationalMentions,
  isOperationalMentionStart,
  nonOperationalMentionRanges,
  type NonOperationalMentionRange,
} from "./operational-mention-context.js";

/**
 * Pure functional collaborator declaration algebra (`Runtime = f(Doc)`).
 *
 * A Channel's single Collaborator Declaration Block is a plain-text sequence
 * of instance slot declarations — one line per resident Agent Instance:
 *
 * ```text
 * @antigravity:5  machine:Mac         model:opus
 * @antigravity:6  machine:linux-box  model:opus  goal:"修 IME flush"
 * ```
 *
 * - Adding a line (`@antigravity ...`) spawns a new instance slot (`:N` backfilled once live).
 * - Editing attributes (`model:`, `effort:`, `goal:`) reconfigures that slot in place (omitting clears).
 * - Editing `machine:`, `@harness`, `repo:`, or `pwd:` hands that slot off with context.
 * - Deleting a line stops that instance slot.
 */

export const COLLABORATOR_DECLARATION_FIELDS = [
  "machine",
  "model",
  "effort",
  "repo",
  "pwd",
  "goal",
] as const;

export type CollaboratorDeclarationField = (typeof COLLABORATOR_DECLARATION_FIELDS)[number];

const ALLOWED_FIELD_SET: ReadonlySet<string> = new Set(COLLABORATOR_DECLARATION_FIELDS);
const AGENT_NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/u;

export interface CollaboratorFact {
  /** Harness or Agent display name without leading `@`, e.g. `antigravity`, `codex`, `auto`. */
  readonly agent: string;
  /** Assigned Channel-local ordinal (`:N`); omitted for newly declared slots awaiting spawn. */
  readonly ordinal?: number;
  /** Authoritative runtime instanceId when projected from live Runtime. */
  readonly instanceId?: string;
  /** Machine name or machineId (`machine:...`). */
  readonly machine?: string;
  /** Model selector (`model:...`). */
  readonly model?: string;
  /** Reasoning effort (`effort:...`). */
  readonly effort?: string;
  /** Repository (`repo:owner/repo`). */
  readonly repo?: string;
  /** Working directory (`pwd:/path/to/dir`). */
  readonly pwd?: string;
  /** Persistent goal objective (`goal:"..."`). */
  readonly goal?: string;
  /** Harness parameters (`fast:on`, `param.<id>:...`). */
  readonly parameters?: Readonly<Record<string, string>>;
  /** Live projection metadata (ignored by parser/formatter/diff). */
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

export type CollaboratorReconcileAction =
  | { readonly kind: "spawn"; readonly spec: CollaboratorFact }
  | {
      readonly kind: "reconfigure";
      readonly target: string;
      readonly ordinal: number;
      readonly instanceId?: string;
      /** String sets model; `null` clears override back to runtime default. */
      readonly model?: string | null;
      /** String sets effort; `null` clears override back to model default. */
      readonly effort?: string | null;
      /** String sets/replaces goal; `null` clears an active goal. */
      readonly goal?: string | null;
    }
  | {
      readonly kind: "handoff";
      readonly target: string;
      readonly ordinal: number;
      readonly instanceId?: string;
      readonly to: CollaboratorFact;
    }
  | {
      readonly kind: "stop";
      readonly target: string;
      readonly ordinal: number;
      readonly instanceId?: string;
    };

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

function tokenizeAttributes(
  rest: string,
  lineNumber: number,
  rawLine: string,
): {
  attrs: Partial<Record<CollaboratorDeclarationField, string>>;
  parameters?: Record<string, string>;
  error?: CollaboratorDeclarationParseError;
} {
  const attrs: Partial<Record<CollaboratorDeclarationField, string>> = {};
  const parameters: Record<string, string> = {};
  const fail = (message: string) => ({ attrs, error: { line: lineNumber, text: rawLine, message } });
  let index = 0;
  const len = rest.length;
  const isSep = (ch: string) => /\s/u.test(ch);

  while (index < len) {
    while (index < len && isSep(rest[index]!)) index += 1;
    if (index >= len) break;

    const keyStart = index;
    while (index < len && /[A-Za-z0-9_.-]/u.test(rest[index]!)) index += 1;
    if (index === keyStart || rest[index] !== ":") {
      return fail(`Expected key:value attribute near "${rest.slice(keyStart, Math.min(len, keyStart + 24))}"`);
    }
    const rawKey = rest.slice(keyStart, index);
    const key = rawKey.toLowerCase();
    const paramId = key === "fast" ? "fast" : key.startsWith("param.") ? rawKey.slice(6) : undefined;
    if (paramId !== undefined) {
      if (!isHarnessParameterId(paramId)) return fail(`Invalid collaborator parameter "${rawKey}"`);
      if (Object.hasOwn(parameters, paramId)) return fail(`Duplicate attribute "${rawKey}" on line ${lineNumber}`);
    } else if (!ALLOWED_FIELD_SET.has(key)) {
      return fail(`Unknown collaborator attribute "${key}" (allowed: ${COLLABORATOR_DECLARATION_FIELDS.join(", ")}, fast, param.<id>)`);
    } else if (attrs[key as CollaboratorDeclarationField] !== undefined) {
      return fail(`Duplicate attribute "${key}" on line ${lineNumber}`);
    }
    index += 1;
    if (index >= len || isSep(rest[index]!)) return fail(`Missing value for "${rawKey}:"`);

    let value = "";
    const quote = rest[index];
    if (quote === "\"" || quote === "'") {
      index += 1;
      let closed = false;
      while (index < len) {
        const ch = rest[index]!;
        if (ch === "\\" && index + 1 < len && (rest[index + 1] === quote || rest[index + 1] === "\\")) {
          value += rest[index + 1]!;
          index += 2;
        } else if (quote === "\"" && ch === "\"" && rest[index + 1] === "\"") {
          value += "\"";
          index += 2;
        } else if (ch === quote) {
          index += 1;
          closed = true;
          break;
        } else {
          value += ch;
          index += 1;
        }
      }
      if (!closed) return fail(`Unclosed quote in "${rawKey}:"`);
      if (index < len && !isSep(rest[index]!)) return fail(`Expected whitespace after closing quote for "${rawKey}:"`);
    } else {
      const valStart = index;
      while (index < len && !isSep(rest[index]!)) index += 1;
      value = rest.slice(valStart, index);
    }

    const trimmedValue = value.trim();
    if (!trimmedValue) return fail(`Empty value for "${rawKey}:"`);
    if (paramId !== undefined) parameters[paramId] = trimmedValue;
    else attrs[key as CollaboratorDeclarationField] = trimmedValue;
  }

  return { attrs, ...(Object.keys(parameters).length > 0 ? { parameters } : {}) };
}

const RETIRED_CHAT_CONTROL_PATTERNS: readonly (readonly [RetiredChatControlKind, RegExp])[] = [
  ["stop", /^\/stop\b|(?:^|\s)[@＠][^\s:]+:[1-9]\d*:stop\b/iu],
  ["kill", /^\/kill\b/iu],
  ["reborn", /(?:^|\s)[@＠][^\s:]+:[1-9]\d*:reborn\b/iu],
  ["handoff", /(?:^|\s)[@＠][^\s:]+:[1-9]\d*:handoff:/iu],
  ["interrupt", /^\/interrupt\b|(?:^|\s)[@＠][^\s:]+:[1-9]\d*:interrupt\b/iu],
  ["model", /(?:^|\s)\/model\b/iu],
  ["effort", /(?:^|\s)\/effort\b/iu],
  ["reasoning", /(?:^|\s)\/reasoning\b/iu],
  ["goal", /(?:^|\s)\/goal\b/iu],
];

function detectRetiredChatControlKind(line: string): RetiredChatControlKind {
  const trimmed = line.trim();
  for (const [kind, pattern] of RETIRED_CHAT_CONTROL_PATTERNS) {
    if (pattern.test(trimmed)) return kind;
  }
  return "none";
}

/**
 * Parses a Collaborator Declaration Block into normalized `CollaboratorFact`
 * entries. Blank lines and `#` comment lines are ignored. Any malformed line
 * or duplicate `:N` slot produces a structured error so callers fail closed.
 */
export function parseCollaboratorDeclaration(text: string): CollaboratorDeclarationParseResult {
  const facts: CollaboratorFact[] = [];
  const errors: CollaboratorDeclarationParseError[] = [];
  const seenOrdinals = new Set<number>();

  const lines = text.split(/\r?\n/u);
  for (let i = 0; i < lines.length; i += 1) {
    const lineNumber = i + 1;
    const rawLine = lines[i]!;
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const retiredKind = detectRetiredChatControlKind(trimmed);
    if (retiredKind !== "none") {
      errors.push({
        line: lineNumber,
        text: rawLine,
        message: `Imperative control "${retiredKind}" is retired in declarative collaborator blocks; edit slot attributes directly`,
      });
      continue;
    }

    if (!trimmed.startsWith("@") && !trimmed.startsWith("＠")) {
      errors.push({
        line: lineNumber,
        text: rawLine,
        message: "Each collaborator slot must start with @agent or @agent:N",
      });
      continue;
    }

    const spaceIdx = trimmed.search(/\s/u);
    const headToken = spaceIdx === -1 ? trimmed : trimmed.slice(0, spaceIdx);
    const attrSegment = spaceIdx === -1 ? "" : trimmed.slice(spaceIdx + 1);
    const withoutAt = headToken.slice(1);
    const colonIdx = withoutAt.indexOf(":");
    const agentRaw = colonIdx === -1 ? withoutAt : withoutAt.slice(0, colonIdx);
    const ordinalRaw = colonIdx === -1 ? undefined : withoutAt.slice(colonIdx + 1);

    if (!AGENT_NAME_PATTERN.test(agentRaw)) {
      errors.push({
        line: lineNumber,
        text: rawLine,
        message: `Invalid collaborator name "${headToken}"`,
      });
      continue;
    }

    let ordinal: number | undefined;
    if (ordinalRaw !== undefined) {
      if (!/^[1-9]\d{0,8}$/u.test(ordinalRaw)) {
        errors.push({
          line: lineNumber,
          text: rawLine,
          message: `Invalid instance ordinal ":${ordinalRaw}" (expected positive integer)`,
        });
        continue;
      }
      ordinal = Number(ordinalRaw);
      if (seenOrdinals.has(ordinal)) {
        errors.push({
          line: lineNumber,
          text: rawLine,
          message: `Duplicate instance slot :${ordinal} in declaration`,
        });
        continue;
      }
      seenOrdinals.add(ordinal);
    }

    const { attrs, parameters, error } = tokenizeAttributes(attrSegment, lineNumber, rawLine);
    if (error) {
      errors.push(error);
      continue;
    }

    facts.push({
      agent: agentRaw,
      ...(ordinal !== undefined ? { ordinal } : {}),
      ...(attrs.machine !== undefined ? { machine: attrs.machine } : {}),
      ...(attrs.model !== undefined ? { model: attrs.model } : {}),
      ...(attrs.effort !== undefined ? { effort: attrs.effort } : {}),
      ...(attrs.repo !== undefined ? { repo: attrs.repo } : {}),
      ...(attrs.pwd !== undefined ? { pwd: attrs.pwd } : {}),
      ...(attrs.goal !== undefined ? { goal: attrs.goal } : {}),
      ...(parameters ? { parameters } : {}),
      sourceLine: lineNumber,
    });
  }

  return { facts, errors };
}

/** A self declaration is a patch to one active Run, never a roster.
 * Keep this form out of inline document blocks and the full roster parser. */
export function parseCollaboratorReconcileDeclaration(text: string) {
  const { scope, fields } = CHANNEL_CONTROL_CONTRACT.collaboratorReconcile.selfSettings;
  const line = text.trim();
  if (line.split(/\s/u, 1)[0] !== scope) {
    return { scope: "channel" as const, ...parseCollaboratorDeclaration(text) };
  }
  const { attrs, parameters, error } = tokenizeAttributes(line.slice(scope.length), 1, line);
  const keys = Object.keys(attrs);
  const invalid = /[\r\n]/u.test(line) || parameters || !keys.length || keys.some(key => !fields.includes(key));
  const errors = error ? [error] : invalid
    ? [{ line: 1, text: line, message: `Use one ${scope} line with only ${fields.join(" or ")} settings` }]
    : [];
  return { scope: "self" as const, settings: attrs, errors };
}

function formatAttrValue(value: string): string {
  if (/[\s"']/u.test(value)) {
    return `"${value.replace(/\\/gu, "\\\\").replace(/"/gu, "\\\"")}"`;
  }
  return value;
}

/**
 * Formats collaborator facts into the canonical plain-text declaration block
 * (`Runtime -> Doc` projection). Guarantees parse-after-format round-trip.
 */
export function formatCollaboratorDeclaration(facts: readonly CollaboratorFact[]): string {
  const ordered = [...facts].sort((left, right) => {
    const leftOrd = left.ordinal ?? Number.MAX_SAFE_INTEGER;
    const rightOrd = right.ordinal ?? Number.MAX_SAFE_INTEGER;
    if (leftOrd !== rightOrd) return leftOrd - rightOrd;
    return left.agent.localeCompare(right.agent);
  });

  return ordered
    .map((fact) => {
      const head = fact.ordinal !== undefined ? `@${fact.agent}:${fact.ordinal}` : `@${fact.agent}`;
      const parts: string[] = [head];
      for (const field of COLLABORATOR_DECLARATION_FIELDS) {
        const value = fact[field];
        if (typeof value === "string" && value.trim()) {
          parts.push(`${field}:${formatAttrValue(value.trim())}`);
        }
      }
      if (fact.parameters) {
        for (const [paramId, paramVal] of Object.entries(fact.parameters)) {
          if (typeof paramVal === "string" && paramVal.trim()) {
            const key = paramId === "fast" ? "fast" : `param.${paramId}`;
            parts.push(`${key}:${formatAttrValue(paramVal.trim())}`);
          }
        }
      }
      return parts.join("  ");
    })
    .join("\n");
}

function sameCaseInsensitive(a?: string, b?: string): boolean {
  return (a?.trim().toLowerCase() ?? "") === (b?.trim().toLowerCase() ?? "");
}

function sameExact(a?: string, b?: string): boolean {
  return (a?.trim() ?? "") === (b?.trim() ?? "");
}

const COLLABORATOR_FENCE_INFO_RE = /^(?:collaborators|norn(?:\s+1)?\s+facts\s+collaborators)$/iu;
const NORN_FENCE_INFO_RE = /^norn(?:\s|$)/iu;

interface CollaboratorFenceSpan {
  readonly startLine: number;
  readonly endLine: number;
}

function scanFencesWithState(lines: readonly string[], infoPattern: RegExp): {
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
      lineIsCollabInfo: openKindCode === 0 && parsed.kindCode > 0 && infoPattern.test(parsed.info),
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

function scanCollaboratorFencesWithState(lines: readonly string[]): {
  readonly spans: readonly CollaboratorFenceSpan[];
  readonly hasUnclosed: boolean;
} {
  return scanFencesWithState(lines, COLLABORATOR_FENCE_INFO_RE);
}

function scanCollaboratorFences(lines: readonly string[]): readonly CollaboratorFenceSpan[] {
  return scanCollaboratorFencesWithState(lines).spans;
}

/**
 * Extracts all inline Collaborator Declaration fenced blocks (` ```collaborators `
 * or ` ```norn [1] facts Collaborators `) from a Markdown document body.
 */
export function extractCollaboratorDeclarationBlocks(markdown: string): string[] {
  if (!markdown || (!markdown.includes("```") && !markdown.includes("~~~"))) return [];
  const lines = markdown.split(/\r?\n/u);
  return scanCollaboratorFences(lines).map((span) => lines.slice(span.startLine + 1, span.endLine).join("\n"));
}

/**
 * Removes all inline Collaborator Declaration fenced blocks from `markdown`,
 * returning the remaining prose. Used to tell whether a message is purely a
 * collaborator declaration block (`wholeMessage`) without waking peers as prose.
 */
export function stripCollaboratorDeclarationBlocks(markdown: string): string {
  if (!markdown || (!markdown.includes("```") && !markdown.includes("~~~"))) return markdown;
  const lines = markdown.split(/\r?\n/u);
  const spans = scanCollaboratorFences(lines);
  if (spans.length === 0) return markdown;
  const kept: string[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    if (spans.some((span) => i >= span.startLine && i <= span.endLine)) continue;
    kept.push(lines[i]!);
  }
  return kept.join("\n");
}

function slotDeltaFields(
  prevFact: CollaboratorFact,
  nextFact: CollaboratorFact,
  prevDeclared?: CollaboratorFact,
) {
  const identityChanged =
    !sameCaseInsensitive(prevFact.agent, nextFact.agent) ||
    (Boolean(nextFact.machine) && !sameCaseInsensitive(prevFact.machine, nextFact.machine)) ||
    (Boolean(nextFact.repo) && !sameExact(prevFact.repo, nextFact.repo)) ||
    (Boolean(nextFact.pwd) && !sameExact(prevFact.pwd, nextFact.pwd));
  const modelCleared = Boolean(prevDeclared?.model && !nextFact.model);
  const effortCleared = Boolean(prevDeclared?.effort && !nextFact.effort);
  const modelChanged = modelCleared || (Boolean(nextFact.model) && !sameCaseInsensitive(prevFact.model, nextFact.model));
  const effortChanged = effortCleared || (Boolean(nextFact.effort) && !sameCaseInsensitive(prevFact.effort, nextFact.effort));
  const goalChanged = !sameExact(prevFact.goal, nextFact.goal);
  return {
    identityChanged,
    configChanged: modelChanged || effortChanged || goalChanged,
    modelChanged,
    modelCleared,
    effortChanged,
    effortCleared,
    goalChanged,
  };
}

function indexFactsByOrdinal(facts: readonly CollaboratorFact[]): Map<number, CollaboratorFact> {
  const byOrdinal = new Map<number, CollaboratorFact>();
  for (const fact of facts) {
    if (fact.ordinal !== undefined) {
      byOrdinal.set(fact.ordinal, fact);
    }
  }
  return byOrdinal;
}

function spawnSignature(fact: CollaboratorFact): string {
  return formatCollaboratorDeclaration([{ ...fact, ordinal: undefined }]).toLowerCase();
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
    const delta = baseFact ? slotDeltaFields(baseFact, nextFact, prevDeclared) : null;
    const transition = collaboratorSlotTransition({
      inPrevScope: Boolean(baseFact),
      inNextScope: true,
      hasOrdinal,
      identityChanged: delta?.identityChanged ?? false,
      configChanged: delta?.configChanged ?? false,
    });

    if (transition === "spawn") {
      if (input.prevSpawnCounts) {
        const sig = spawnSignature(nextFact);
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

  if (errors.length > 0) {
    return { actions: [], errors };
  }

  return {
    actions: [...stops, ...handoffs, ...reconfigures, ...spawns],
    errors: [],
  };
}

/**
 * Pure functional diff `diff(prevFacts, nextFacts) -> CollaboratorReconcileAction[]`.
 *
 * Matches existing slots strictly by `:N` ordinal:
 * - Missing ordinal in `next` -> `stop`
 * - Changed `@agent` / `machine` / `repo` / `pwd` on existing `:N` -> `handoff`
 * - Changed `model` / `effort` / `goal` (including cleared `goal`) on existing `:N` -> `reconfigure`
 * - Row without `:N` in `next` -> `spawn`
 * - Row with an unknown `:N` not in `prev` -> fail-closed error
 */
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

/**
 * Option B pure functional scoped diff for inline ` ```collaborators ` blocks
 * anywhere inside a document block.
 *
 * - Editing prose outside collaborator fences is always a zero-side-effect no-op.
 * - Deleting a slot (or whole fence) stops ONLY slots declared in `previousMarkdown`
 *   that are still live — never touches instances declared in other document blocks.
 * - Adding a line without `:N` spawns once (deduplicated against `previousMarkdown`
 *   so editing another line in the same block never double-spawns).
 * - Syntax errors or unknown `:N` fail closed with zero actions.
 */
export function diffInlineCollaboratorBlocks(
  previousMarkdown: string,
  nextMarkdown: string,
  liveFacts: readonly CollaboratorFact[],
): CollaboratorDeclarationDiffResult {
  const prevJoined = extractCollaboratorDeclarationBlocks(previousMarkdown).join("\n").trim();
  const nextJoined = extractCollaboratorDeclarationBlocks(nextMarkdown).join("\n").trim();
  if (prevJoined === nextJoined) {
    return { actions: [], errors: [] };
  }

  const nextParsed = parseCollaboratorDeclaration(nextJoined);
  if (nextParsed.errors.length > 0) {
    return { actions: [], errors: nextParsed.errors };
  }

  const prevParsed = parseCollaboratorDeclaration(prevJoined);
  const prevSpawnCounts = new Map<string, number>();
  const prevOrdinals = new Set<number>();
  for (const prevFact of prevParsed.facts) {
    if (prevFact.ordinal !== undefined) {
      prevOrdinals.add(prevFact.ordinal);
    } else {
      const sig = spawnSignature(prevFact);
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

function projectResidentFacts(
  entries: Iterable<{ readonly label: string; readonly instance: SerializedAgentInstance }>,
  machines?: readonly CollaboratorMachineInfo[],
): CollaboratorFact[] {
  const machineNames = buildMachineNameMap(machines);
  const facts: CollaboratorFact[] = [];
  for (const { label, instance } of entries) {
    if (!isChannelResidentInstance(instance)) continue;
    const ordinal = parsePositiveOrdinal(instance.channelInstanceId);
    if (ordinal !== undefined) facts.push(factFromInstance(label, instance, ordinal, machineNames));
  }
  return facts.sort((left, right) => (left.ordinal ?? 0) - (right.ordinal ?? 0));
}

/** Projects live/resting Channel Agent Instances from wire `memberPresence` map (Hub). */
export function collaboratorFactsFromPresence(
  memberPresence: Readonly<Record<string, ChannelMemberPresence>> | undefined,
  machines?: readonly CollaboratorMachineInfo[],
): CollaboratorFact[] {
  if (!memberPresence) return [];
  return projectResidentFacts(
    Object.values(memberPresence).flatMap((m) =>
      m.kind === "agent" ? (m.instances ?? []).map((instance) => ({ label: m.label || instance.label || "agent", instance })) : []),
    machines,
  );
}

/** Projects live/resting Channel Agent Instances from Web `AgentInstancePresence[]`. */
export function collaboratorFactsFromInstances(
  instances: readonly AgentInstancePresence[] | undefined,
  machines?: readonly CollaboratorMachineInfo[],
): CollaboratorFact[] {
  if (!instances?.length) return [];
  return projectResidentFacts(
    instances.map((instance) => ({ label: instance.agentName || instance.label || "agent", instance })),
    machines,
  );
}

function parsePositiveOrdinal(raw: string | undefined): number | undefined {
  if (!raw || !/^[1-9]\d{0,8}$/u.test(raw.trim())) return undefined;
  return Number(raw.trim());
}

function factFromInstance(
  rawAgentName: string,
  instance: Pick<
    SerializedAgentInstance,
    | "id"
    | "machineId"
    | "hostname"
    | "model"
    | "pendingModel"
    | "effort"
    | "pendingEffort"
    | "goal"
    | "repository"
    | "cwd"
    | "managedWorkspace"
    | "status"
    | "rest"
    | "runtimeState"
  >,
  ordinal: number,
  machineNames: ReadonlyMap<string, string>,
): CollaboratorFact {
  const agentName = rawAgentName.trim().replace(/:[1-9]\d*$/u, "") || "agent";
  const machineRaw = instance.machineId
    ? machineMentionValue(instance.machineId, machineNames.get(instance.machineId) ?? instance.hostname ?? "")
    : instance.hostname?.trim() || undefined;
  const effectiveModel = instance.pendingModel?.trim() || instance.model?.trim() || undefined;
  const effectiveEffort = instance.pendingEffort?.trim() || instance.effort?.trim() || undefined;
  const effectiveGoal = instance.goal?.active && instance.goal.objective?.trim()
    ? instance.goal.objective.trim()
    : undefined;
  const effectiveRepo = instance.repository?.trim() || undefined;
  const effectivePwd = !instance.managedWorkspace && instance.cwd?.trim()
    ? instance.cwd.trim()
    : undefined;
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
      /** Strips `:N` when handing off to a successor that has not connected yet. */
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
  /**
   * Updated summon texts in `nextBody` that correspond to an existing born
   * instance edited in place, so edit-launch dispatch never spawns a duplicate
   * Run for a summon whose attributes were mutated in place.
   */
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

/**
 * A bound collaborator declaration (`@agent:N [key:value ...]`) inside a document block.
 * Outside the instance's birthplace block, `@agent:N` is only an ordinary mention.
 */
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

/**
 * Parses operational bound collaborator declarations (`@agent:N [k:v ...]`)
 * in `body`, skipping code fences, inline code, links, and retired lifecycle
 * suffixes (`:stop`, `:reborn`, `:handoff:`, `:interrupt`).
 */
export function parseBoundCollaboratorDeclarations(
  body: string,
  excludedRanges?: readonly NonOperationalMentionRange[],
): BoundCollaboratorDeclaration[] {
  if (!body || (!body.includes("@") && !body.includes("＠"))) return [];
  const found: BoundCollaboratorDeclaration[] = [];
  for (let i = 0; i < body.length; i += 1) {
    const ch = body.charCodeAt(i);
    if (ch !== 0x40 && ch !== 0xff20) continue; // '@' or '＠'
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

/** True when `body` holds any unbound summon or bound `:N` collaborator declaration. */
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

function summonMatchesAgent(span: ParsedSummonSpan, agentName?: string): boolean {
  if (!agentName) return true;
  if (span.harness) return sameCaseInsensitive(span.harness, agentName);
  if (span.parsed.tags.harness) return sameCaseInsensitive(span.parsed.tags.harness, agentName);
  return span.isAuto || span.isCondition;
}

function findUniqueUnboundAgentSpan(
  spans: readonly ParsedSummonSpan[],
  agentName?: string,
): ParsedSummonSpan | undefined {
  if (!agentName) return spans.length === 1 ? spans[0] : undefined;
  const exactHarnessMatches = spans.filter(
    (span) =>
      (span.harness && sameCaseInsensitive(span.harness, agentName)) ||
      (span.parsed.tags.harness && sameCaseInsensitive(span.parsed.tags.harness, agentName)),
  );
  if (exactHarnessMatches.length === 1) return exactHarnessMatches[0];
  if (spans.length === 1 && summonMatchesAgent(spans[0]!, agentName)) return spans[0];
  return undefined;
}

function locateUnboundBirthplaceSummon(
  spans: readonly ParsedSummonSpan[],
  query: { readonly selectionIndex?: number; readonly agentName?: string },
): ParsedSummonSpan | undefined {
  if (
    query.selectionIndex !== undefined &&
    Number.isInteger(query.selectionIndex) &&
    query.selectionIndex >= 0 &&
    query.selectionIndex < spans.length
  ) {
    const atIndex = spans[query.selectionIndex]!;
    if (summonMatchesAgent(atIndex, query.agentName)) return atIndex;
  }
  return findUniqueUnboundAgentSpan(spans, query.agentName);
}

/**
 * Computes declarative runtime reconcile actions when a Human directly edits
 * an instance's birthplace block in the document (`Doc -> Runtime` direction).
 *
 * Matches bound declarations strictly by `:N` ordinal (immune to sibling
 * insertion/deletion/reordering), falling back to unbound summons only for
 * pre-bind/legacy blocks.
 */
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
      prevSpan = locateUnboundBirthplaceSummon(prevUnboundSpans, {
        selectionIndex: inst.selectionIndex,
        agentName: inst.agent,
      });
      if (!prevSpan) continue;
      // If user manually added `:N` or instance bound concurrently, honor exact `:N` first.
      nextSpan = nextBoundByOrdinal.get(inst.ordinal);
      if (!nextSpan) {
        // Legacy positional fallback: only trust `selectionIndex` when span count
        // did not shrink or the agent still matches at that index, preventing
        // deleting summon #0 from mis-attributing summon #1 as a handoff.
        if (
          inst.selectionIndex !== undefined &&
          inst.selectionIndex >= 0 &&
          inst.selectionIndex < nextUnboundSpans.length &&
          (nextUnboundSpans.length === prevUnboundSpans.length ||
            summonMatchesAgent(nextUnboundSpans[inst.selectionIndex]!, inst.agent))
        ) {
          nextSpan = nextUnboundSpans[inst.selectionIndex];
        } else {
          nextSpan = locateUnboundBirthplaceSummon(nextUnboundSpans, { agentName: inst.agent });
        }
      }
    }

    const target = `${inst.agent}:${inst.ordinal}`;
    const summonRemoved = !nextSpan;
    if (nextSpan?.parsed.error) {
      if (!isBoundMatch) modifiedSummonTexts.push(nextSpan.text.trim());
      continue;
    }

    const prevTags: AutoLaunchTags = prevSpan.parsed.tags;
    const nextTags: AutoLaunchTags = nextSpan?.parsed.tags ?? {};
    const prevHarness = prevSpan.harness ?? prevTags.harness;
    const nextHarness = nextSpan ? (nextSpan.harness ?? nextTags.harness) : undefined;
    const changedCI = (prev: string | undefined, next: string | undefined, live: string | undefined) =>
      !summonRemoved && Boolean(next) && !sameCaseInsensitive(prev, next) && !sameCaseInsensitive(live, next);
    const changedExact = (prev: string | undefined, next: string | undefined, live: string | undefined) =>
      !summonRemoved && Boolean(next) && !sameExact(prev, next) && !sameExact(live, next);

    const identityChanged =
      changedCI(prevHarness, nextHarness, inst.agent)
      || changedCI(prevTags.machine, nextTags.machine, inst.machine)
      || changedExact(prevTags.repo, nextTags.repo, inst.repo)
      || changedExact(prevTags.pwd, nextTags.pwd, inst.pwd);
    const modelCleared = !summonRemoved && Boolean(prevTags.model && !nextTags.model);
    const effortCleared = !summonRemoved && Boolean(prevTags.effort && !nextTags.effort);
    const goalCleared = !summonRemoved && Boolean(prevTags.goal && !nextTags.goal);
    const modelChanged = modelCleared || changedCI(prevTags.model, nextTags.model, inst.model);
    const effortChanged = effortCleared || changedCI(prevTags.effort, nextTags.effort, inst.effort);
    const goalChanged = goalCleared || changedExact(prevTags.goal, nextTags.goal, inst.goal);

    const decision = collaboratorBirthplaceEditDispatch({
      isHumanAuthor: true,
      isLiveBornInstance: true,
      summonRemoved,
      identityChanged,
      configChanged: modelChanged || effortChanged || goalChanged,
      isNewlyAddedSummon: false,
    });

    if (decision.reconcileAction === "stop") {
      stops.push({ kind: "stop", target, ordinal: inst.ordinal, instanceId: inst.instanceId });
      continue;
    }
    if (!nextSpan) continue;
    if (!isBoundMatch && !decision.allowNewLaunch && prevSpan.text.trim().toLowerCase() !== nextSpan.text.trim().toLowerCase()) {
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
        ...(modelChanged ? { model: modelCleared ? null : nextTags.model } : {}),
        ...(effortChanged ? { effort: effortCleared ? null : nextTags.effort } : {}),
        ...(goalChanged ? { goal: goalCleared ? null : nextTags.goal } : {}),
      });
    }
  }

  return { actions: [...stops, ...handoffs, ...reconfigures], modifiedSummonTexts };
}

const CONDITION_SUMMON_PREFIX_FIELDS: ReadonlySet<string> = new Set([
  "repo", "pwd", "machine", "model", "effort", "harness", "fast", "param", "goal", "reuse",
]);
const PARAM_FIELD_RE = /^param\.[A-Za-z0-9_-]*$/u;
const isAsciiLetter = (c: number) => (c >= 0x41 && c <= 0x5a) || (c >= 0x61 && c <= 0x7a);
const isFieldNameChar = (c: number) => isAsciiLetter(c) || (c >= 0x30 && c <= 0x39) || c === 0x5f || c === 0x2d || c === 0x2e;
const isHspace = (c: number) => c === 0x20 || c === 0x09;
const isWsOrEol = (c: number) => c === 0x20 || c === 0x09 || c === 0x0a || c === 0x0d || c === 0x3000;
const isConditionSummonPrefixField = (field: string) => CONDITION_SUMMON_PREFIX_FIELDS.has(field) || PARAM_FIELD_RE.test(field);
const isLaunchFieldPrefixWord = (word: string) => {
  const lower = word.toLowerCase();
  return lower.startsWith("param.") || "param".startsWith(lower) || "fast".startsWith(lower)
    || AUTO_LAUNCH_FIELDS.some((key) => key !== "parameters" && key.startsWith(lower));
};

function scanIncompleteFieldTokenEnd(markdown: string, fieldStart: number): number {
  const len = markdown.length;
  if (fieldStart >= len || !isAsciiLetter(markdown.charCodeAt(fieldStart))) return -1;
  let i = fieldStart + 1;
  while (i < len && isFieldNameChar(markdown.charCodeAt(i))) i += 1;
  if (i >= len || markdown.charCodeAt(i) !== 0x3a || !isConditionSummonPrefixField(markdown.slice(fieldStart, i).toLowerCase())) {
    return -1;
  }
  const afterColon = i + 1;
  if (afterColon >= len || isWsOrEol(markdown.charCodeAt(afterColon))) return afterColon;
  if (markdown.charCodeAt(afterColon) === 0x22) {
    for (let q = afterColon + 1; q < len; q += 1) {
      const ch = markdown.charCodeAt(q);
      if (ch === 0x0a || ch === 0x0d) return q;
      if (ch === 0x22) {
        if (q + 1 < len && markdown.charCodeAt(q + 1) === 0x22) q += 1;
        else return -1;
      }
    }
    return len;
  }
  return -1;
}

function scanImmediateIncompleteFieldLength(markdown: string, afterOffset: number): number {
  let i = afterOffset;
  while (i < markdown.length && isHspace(markdown.charCodeAt(i))) i += 1;
  if (i === afterOffset || i >= markdown.length) return 0;
  const end = scanIncompleteFieldTokenEnd(markdown, i);
  return end > i ? end - afterOffset : 0;
}

function scanIncompleteConditionSummons(
  markdown: string,
  excludedRanges?: readonly NonOperationalMentionRange[],
): Array<{ readonly start: number; readonly end: number }> {
  if (!markdown.includes("@") && !markdown.includes("＠")) return [];
  const excluded = excludedRanges ?? nonOperationalMentionRanges(markdown);
  const found: Array<{ readonly start: number; readonly end: number }> = [];
  for (let i = 0; i < markdown.length; i += 1) {
    const ch = markdown.charCodeAt(i);
    if ((ch !== 0x40 && ch !== 0xff20) || !isMentionOpenBoundary(markdown, i) || !isOperationalMentionStart(i, excluded)) continue;
    const end = scanIncompleteFieldTokenEnd(markdown, i + 1);
    if (end > i + 1) {
      found.push({ start: i, end });
      i = end - 1;
    }
  }
  return found;
}

function hasTrailingIncompleteFieldWord(markdown: string, mentionEnd: number): boolean {
  if (mentionEnd >= markdown.length) return false;
  const word = scanTrailingFieldPrefixWord(markdown.slice(mentionEnd));
  return word !== null && isLaunchFieldPrefixWord(word);
}

function hasUnclosedOrMalformedCollaboratorFence(markdown: string): boolean {
  if (!markdown || (!markdown.includes("```") && !markdown.includes("~~~"))) return false;
  const lines = markdown.split(/\r?\n/u);
  const { spans, hasUnclosed } = scanCollaboratorFencesWithState(lines);
  if (hasUnclosed) return true;
  if (spans.some((span) => parseCollaboratorDeclaration(lines.slice(span.startLine + 1, span.endLine).join("\n")).errors.length > 0)) {
    return true;
  }
  return scanFencesWithState(lines, NORN_FENCE_INFO_RE).hasUnclosed;
}

export function hasIncompleteAgentDeclaration(
  markdown: string,
  excludedRanges?: readonly NonOperationalMentionRange[],
): boolean {
  if (!markdown || !markdown.trim()) return false;
  if (hasUnclosedOrMalformedCollaboratorFence(markdown)) return true;

  const trimmedEnd = markdown.trimEnd();
  const conditionField = findTrailingConditionSummonField(trimmedEnd);
  if (conditionField !== null && isConditionSummonPrefixField(conditionField)) return true;
  const hasAt = markdown.includes("@") || markdown.includes("＠");
  const excluded = hasAt ? (excludedRanges ?? nonOperationalMentionRanges(markdown)) : undefined;
  if (scanIncompleteConditionSummons(markdown, excluded).length > 0) return true;
  if (hasTrailingHandoffIncomplete(trimmedEnd)) {
    const handoffs = parseHandoffInstanceMentions(trimmedEnd, trimmedEnd.length === markdown.length ? excluded : undefined);
    if (!handoffs.some((item) => item.end === trimmedEnd.length && !item.error)) return true;
  }

  const hasBrokenMention = (mentions: readonly { readonly end: number; readonly error?: unknown }[]) =>
    mentions.some((m) =>
      Boolean(m.error) || scanImmediateIncompleteFieldLength(markdown, m.end) > 0 || hasTrailingIncompleteFieldWord(markdown, m.end));

  if (
    hasBrokenMention(parseAutoLaunchMentions(markdown, excluded))
    || hasBrokenMention(parseBoundCollaboratorDeclarations(markdown, excluded).map((d) => ({ end: d.end, error: d.parsed.error })))
    || hasBrokenMention(parseHandoffInstanceMentions(markdown, excluded))
  ) {
    return true;
  }
  return hasIncompleteConnectorCommand(markdown);
}

/**
 * One command written in a block: an `@agent k:v` summon, a handoff, the
 * `@provider:action[:target]` head of a connector command, or a whole
 * ` ```norn ` / ` ```collaborators ` fence. `start`/`end` are offsets into the
 * markdown; `key` is the normalized text the buffering rule compares. Prose
 * written after a command is never part of it, so it stays live.
 */
export interface WrittenBlockCommand {
  readonly kind: "summon" | "handoff" | "connector" | "collaborators" | "norn";
  readonly start: number;
  readonly end: number;
  readonly key: string;
}

function lineStartOffsets(markdown: string, lines: readonly string[]): number[] {
  const offsets: number[] = [];
  let offset = 0;
  for (const line of lines) {
    offsets.push(offset);
    offset += line.length;
    if (markdown.charCodeAt(offset) === 0x0d) offset += 1;
    if (markdown.charCodeAt(offset) === 0x0a) offset += 1;
  }
  return offsets;
}

/** Every command written in `markdown`, in document order. */
export function writtenBlockCommands(
  markdown: string,
  excludedRanges?: readonly NonOperationalMentionRange[],
): WrittenBlockCommand[] {
  if (!markdown) return [];
  const hasAt = markdown.includes("@") || markdown.includes("＠");
  const excluded = hasAt ? (excludedRanges ?? nonOperationalMentionRanges(markdown)) : undefined;
  const commands: WrittenBlockCommand[] = [];
  const handoffs = parseHandoffInstanceMentions(markdown, excluded);
  // A field still being typed right after the command (`model:`, `pwd:"/wo`
  // anywhere on the line, or a trailing field prefix word like `m` at block end)
  // belongs to its command, never to the prose. When a command already carries
  // a parse error (e.g. a duplicate condition like `@auto effort:high effort:low`),
  // also consume any immediately following `field:value` launch tokens on the
  // same line so pause auto-commit never leaks the rejected condition as prose.
  const scanTrailingErrorFields = (afterOffset: number): number => {
    let cursor = afterOffset;
    const len = markdown.length;
    while (cursor < len) {
      let i = cursor;
      while (i < len && isHspace(markdown.charCodeAt(i))) i += 1;
      if (i === cursor || i >= len) break;
      let keyEnd = i;
      while (keyEnd < len && isFieldNameChar(markdown.charCodeAt(keyEnd))) keyEnd += 1;
      if (keyEnd === i || keyEnd >= len || markdown.charCodeAt(keyEnd) !== 0x3a) break;
      if (!isLaunchFieldPrefixWord(markdown.slice(i, keyEnd).toLowerCase())) break;
      let valEnd = keyEnd + 1;
      if (valEnd < len && markdown.charCodeAt(valEnd) === 0x22) {
        valEnd += 1;
        while (valEnd < len && markdown.charCodeAt(valEnd) !== 0x0a && markdown.charCodeAt(valEnd) !== 0x0d) {
          if (markdown.charCodeAt(valEnd) === 0x22) {
            if (valEnd + 1 < len && markdown.charCodeAt(valEnd + 1) === 0x22) valEnd += 2;
            else { valEnd += 1; break; }
          } else {
            valEnd += 1;
          }
        }
      } else {
        while (valEnd < len && !isHspace(markdown.charCodeAt(valEnd)) && markdown.charCodeAt(valEnd) !== 0x0a && markdown.charCodeAt(valEnd) !== 0x0d) {
          valEnd += 1;
        }
      }
      cursor = valEnd;
    }
    return cursor;
  };
  const typedEnd = (end: number, hasError = false) => {
    const baseEnd = hasError ? scanTrailingErrorFields(end) : end;
    const immediateLen = scanImmediateIncompleteFieldLength(markdown, baseEnd);
    if (immediateLen > 0) return baseEnd + immediateLen;
    const tail = markdown.slice(baseEnd).trimEnd();
    if (!tail) return baseEnd;
    if (hasTrailingIncompleteFieldWord(markdown, baseEnd)) return baseEnd + tail.length;
    const field = /^[ \t]+([A-Za-z][A-Za-z0-9_.-]*):(?:"[^"]*)?$/u.exec(tail);
    return field && isLaunchFieldPrefixWord(field[1]!) ? baseEnd + tail.length : baseEnd;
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
  const autoMentions = parseAutoLaunchMentions(markdown, excluded);
  for (const item of autoMentions) {
    if (handoffs.some((handoff) => item.start >= handoff.start && item.start < handoff.end)) continue;
    const end = typedEnd(item.end, Boolean(item.error));
    commands.push({ kind: "summon", start: item.start, end, key: `summon:${markdown.slice(item.start, end).trim().toLowerCase()}` });
  }
  for (const decl of parseBoundCollaboratorDeclarations(markdown, excluded)) {
    if (commands.some((existing) => decl.start >= existing.start && decl.start < existing.end)) continue;
    const end = typedEnd(decl.end, Boolean(decl.parsed.error));
    const hasConditionsOrTyping = decl.parsed.conditions.length > 0 || Boolean(decl.parsed.error) || end > decl.end;
    if (!hasConditionsOrTyping) continue;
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
    const offsets = lineStartOffsets(markdown, lines);
    const fence = (kind: "collaborators" | "norn", span: CollaboratorFenceSpan, key: string) => {
      const start = offsets[span.startLine] ?? 0;
      const end = (offsets[span.endLine] ?? 0) + (lines[span.endLine]?.length ?? 0);
      commands.push({ kind, start, end, key: `${kind}:${key}` });
    };
    for (const span of scanCollaboratorFences(lines)) {
      fence("collaborators", span, lines.slice(span.startLine + 1, span.endLine).join("\n").trim());
    }
    for (const span of scanFencesWithState(lines, NORN_FENCE_INFO_RE).spans) {
      fence("norn", span, lines.slice(span.startLine, span.endLine + 1).join("\n").trim());
    }
  }
  return commands.sort((left, right) => left.start - right.start);
}

function unmatchedCommands(
  source: readonly WrittenBlockCommand[],
  baseline: readonly WrittenBlockCommand[],
): WrittenBlockCommand[] {
  const counts = new Map<string, number>();
  for (const command of baseline) counts.set(command.key, (counts.get(command.key) ?? 0) + 1);
  return source.filter((command) => {
    const remaining = counts.get(command.key) ?? 0;
    if (remaining === 0) return true;
    counts.set(command.key, remaining - 1);
    return false;
  });
}

export function pendingBlockCommands(
  baselineMarkdown: string,
  currentMarkdown: string,
): WrittenBlockCommand[] {
  const current = writtenBlockCommands(currentMarkdown);
  return current.length === 0 ? current : unmatchedCommands(current, writtenBlockCommands(baselineMarkdown));
}

/**
 * Why a live block is being persisted. ONLY explicit `"shortcut"` (`↵` on a
 * command's line or `⌘↵`) may land declarative command edits; every other
 * reason persists prose live while holding unlanded commands in draft.
 */
export type BlockFlushReason =
  | "pause"
  | "keepup"
  | "blur"
  | "navigate"
  | "split"
  | "shortcut"
  | "disconnect"
  | "idle";

/**
 * Single authoritative command diff between `landedMarkdown` and
 * `currentMarkdown`. Shared by Web (`LiveBlockEditor` draft highlights, `↵`/`⌘↵`
 * hints, Enter landing) and Hub (`ChannelBlockSession` CRDT flush) so draft UI
 * and persistence gating can never drift apart.
 */
export interface BlockCommandDiff {
  readonly pending: readonly WrittenBlockCommand[];
  readonly deleted: readonly WrittenBlockCommand[];
  readonly hasIncomplete: boolean;
  readonly hasDraftCommandChanges: boolean;
  /** Safe body for any non-shortcut flush (prose live, commands held), or `null` when blocked. */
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

/**
 * Computes the single authoritative command diff and non-shortcut prose
 * projection between `landedMarkdown` and `currentMarkdown`.
 */
export function diffBlockCommands(
  landedMarkdown: string,
  currentMarkdown: string,
): BlockCommandDiff {
  const currentHasAt = Boolean(currentMarkdown && (currentMarkdown.includes("@") || currentMarkdown.includes("＠")));
  const currentExcluded = currentHasAt ? nonOperationalMentionRanges(currentMarkdown) : undefined;
  const current = writtenBlockCommands(currentMarkdown, currentExcluded);
  const landed = writtenBlockCommands(landedMarkdown);
  const hasIncomplete = hasIncompleteAgentDeclaration(currentMarkdown, currentExcluded);

  const replaced = unmatchedCommands(landed, current);
  const pending = unmatchedCommands(current, landed);

  const remainingReplaced = [...replaced];
  let out = "";
  let cursor = 0;
  for (const command of pending) {
    if (command.start < cursor) continue;
    const pairIndex = remainingReplaced.findIndex((item) => item.kind === command.kind);
    const pair = pairIndex >= 0 ? remainingReplaced.splice(pairIndex, 1)[0]! : null;
    out += currentMarkdown.slice(cursor, command.start);
    cursor = command.end;
    if (pair) {
      out += landedMarkdown.slice(pair.start, pair.end);
      continue;
    }
    // A left-out command takes the one space that separated it from what follows,
    // and a left-out line takes its line break, so no blank paragraph is left.
    const before = command.start === 0 ? "\n" : currentMarkdown[command.start - 1]!;
    if (/\s/u.test(before) && /[ \t]/u.test(currentMarkdown[cursor] ?? "")) cursor += 1;
    if (out === "" || out.endsWith("\n\n")) {
      while (currentMarkdown[cursor] === "\n") cursor += 1;
    } else if (out.endsWith("\n") && currentMarkdown[cursor] === "\n") {
      cursor += 1;
    }
  }

  const deleted = remainingReplaced;
  let nonShortcutBody: string | null;
  if (deleted.length > 0) {
    nonShortcutBody = null;
  } else if (pending.length === 0) {
    nonShortcutBody = hasIncomplete ? null : currentMarkdown;
  } else {
    out += currentMarkdown.slice(cursor);
    const projected = /\s$/u.test(currentMarkdown) ? out : trimJsWhitespaceEnd(out);
    nonShortcutBody = hasIncompleteAgentDeclaration(projected) ? null : projected;
  }

  return {
    pending,
    deleted,
    hasIncomplete,
    hasDraftCommandChanges: pending.length > 0 || deleted.length > 0 || hasIncomplete,
    nonShortcutBody,
  };
}

/**
 * Single unbypassable persistence decision for both Web (`LiveBlockEditor`) and
 * Hub (`ChannelBlockSession`). Only `reason === "shortcut"` may land draft
 * declarative commands; every other reason (`pause`, `keepup`, `blur`,
 * `navigate`, `disconnect`, `idle`) holds commands in draft via
 * `diffBlockCommands` and suppresses zero-agent auto-summon whenever draft
 * commands are held.
 */
export function resolveBlockFlushPlan(
  reason: BlockFlushReason,
  landedMarkdown: string,
  currentMarkdown: string,
): BlockFlushPlan {
  const diff = diffBlockCommands(landedMarkdown, currentMarkdown);
  if (reason === "shortcut") {
    if (diff.hasIncomplete) {
      return { action: "reject_incomplete", diff };
    }
    return {
      action: "commit",
      body: currentMarkdown,
      holdsCommands: false,
      // Explicit `Enter` / `⌘↵` lands commands intentionally — never suppress launch or notify.
      allowAutoSummon: true,
      diff,
    };
  }
  if (diff.nonShortcutBody === null) {
    return { action: "hold", diff };
  }
  const holdsCommands = diff.nonShortcutBody !== currentMarkdown;
  if (holdsCommands && diff.nonShortcutBody.trim().length === 0) {
    return { action: "hold", diff };
  }
  return {
    action: "commit",
    body: diff.nonShortcutBody,
    holdsCommands,
    allowAutoSummon: !holdsCommands && !diff.hasDraftCommandChanges,
    diff,
  };
}

/**
 * What of `currentMarkdown` may land on a pause: the block as written, except
 * that every command that has not landed is held back. An edited command
 * keeps its landed text (paired with the landed command of its kind it
 * replaced, in order); a newly written one is left out. Prose around and
 * after commands is never held, so it lands live while a command is edited in
 * place. Returns `null` when a landed command was deleted outright: the
 * deletion is itself a command edit (it stops an Agent) and has no place to
 * hold it, so the block waits for an explicit landing as a whole.
 */
export function landedCommandProjection(landedMarkdown: string, currentMarkdown: string): string | null {
  return diffBlockCommands(landedMarkdown, currentMarkdown).nonShortcutBody;
}

function collaborationDeclarationSignature(markdown: string): {
  readonly hasAny: boolean;
  readonly key: string;
} {
  const keys = writtenBlockCommands(markdown).map((command) => command.key).sort();
  return {
    hasAny: keys.length > 0,
    key: JSON.stringify(keys),
  };
}

/**
 * Pure single-source-of-truth buffering rule shared by Web (`LiveBlockEditor`)
 * and Hub (`ChannelBlockDoHost` / `ChannelBlockSession`):
 *
 * Returns `true` when an in-place edit writes or modifies a command (birthplace
 * summon, handoff, connector `@provider:action`, inline ` ```collaborators ` or
 * ` ```norn ` block) or holds an incomplete/malformed one, so pause/idle
 * auto-commit holds the draft until the command lands (`↵` on its line
 * or `⌘↵`).
 *
 * Editing ordinary prose around an unchanged declaration stays live (returns `false`).
 */
export function shouldBufferCollaborationDeclarationEdit(
  baselineMarkdown: string,
  currentMarkdown: string,
): boolean {
  if (hasIncompleteAgentDeclaration(currentMarkdown)) return true;
  if (baselineMarkdown === currentMarkdown) return false;
  const prev = collaborationDeclarationSignature(baselineMarkdown);
  const next = collaborationDeclarationSignature(currentMarkdown);
  if (!prev.hasAny && !next.hasAny) return false;
  return prev.key !== next.key;
}
