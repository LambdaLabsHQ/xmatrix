import {
  collaboratorBirthplaceEditDispatch,
  collaboratorBirthplaceStopOutcome,
  collaboratorBirthplaceTargetMatch,
  collaboratorFenceStep,
  collaboratorSlotTransition,
  findTrailingConditionSummonField,
  hasTrailingHandoffIncomplete,
  markdownParseFenceLine,
  parseStoppedCollaboratorComment,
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
  parseLaunchConditions,
  type AutoLaunchTags,
} from "./agent-auto-mention.js";
import { parseHandoffInstanceMentions } from "./agent-lifecycle-command.js";
import { hasIncompleteConnectorCommand, incompleteConnectorHead, parseConnectorInvocation } from "./connector-command.js";
import { isHarnessParameterId } from "./harness-parameters.js";
import { selectionLaunchConditions, summonMentions } from "./agent-invocation-selection.js";
import { isOperationalMentionStart, nonOperationalMentionRanges } from "./operational-mention-context.js";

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
  let index = 0;
  const len = rest.length;
  const isSep = (ch: string) => /\s/u.test(ch);

  while (index < len) {
    while (index < len && isSep(rest[index]!)) index += 1;
    if (index >= len) break;

    const keyStart = index;
    while (index < len && /[A-Za-z0-9_.-]/u.test(rest[index]!)) index += 1;
    const sep = rest[index];
    if (index === keyStart || sep !== ":") {
      return {
        attrs,
        error: {
          line: lineNumber,
          text: rawLine,
          message: `Expected key:value attribute near "${rest.slice(keyStart, Math.min(len, keyStart + 24))}"`,
        },
      };
    }
    const rawKey = rest.slice(keyStart, index);
    const key = rawKey.toLowerCase();
    const paramId = key === "fast" ? "fast" : key.startsWith("param.") ? rawKey.slice(6) : undefined;
    if (paramId !== undefined) {
      if (!isHarnessParameterId(paramId)) {
        return {
          attrs,
          error: {
            line: lineNumber,
            text: rawLine,
            message: `Invalid collaborator parameter "${rawKey}"`,
          },
        };
      }
      if (Object.hasOwn(parameters, paramId)) {
        return {
          attrs,
          error: {
            line: lineNumber,
            text: rawLine,
            message: `Duplicate attribute "${rawKey}" on line ${lineNumber}`,
          },
        };
      }
    } else if (!ALLOWED_FIELD_SET.has(key)) {
      return {
        attrs,
        error: {
          line: lineNumber,
          text: rawLine,
          message: `Unknown collaborator attribute "${key}" (allowed: ${COLLABORATOR_DECLARATION_FIELDS.join(", ")}, fast, param.<id>)`,
        },
      };
    } else if (attrs[key as CollaboratorDeclarationField] !== undefined) {
      return {
        attrs,
        error: {
          line: lineNumber,
          text: rawLine,
          message: `Duplicate attribute "${key}" on line ${lineNumber}`,
        },
      };
    }
    index += 1; // skip ':' or '='

    if (index >= len || isSep(rest[index]!)) {
      return {
        attrs,
        error: {
          line: lineNumber,
          text: rawLine,
          message: `Missing value for "${rawKey}:"`,
        },
      };
    }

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
          continue;
        }
        if (quote === "\"" && ch === "\"" && rest[index + 1] === "\"") {
          value += "\"";
          index += 2;
          continue;
        }
        if (ch === quote) {
          index += 1;
          closed = true;
          break;
        }
        value += ch;
        index += 1;
      }
      if (!closed) {
        return {
          attrs,
          error: {
            line: lineNumber,
            text: rawLine,
            message: `Unclosed quote in "${rawKey}:"`,
          },
        };
      }
      if (index < len && !isSep(rest[index]!)) {
        return {
          attrs,
          error: {
            line: lineNumber,
            text: rawLine,
            message: `Expected whitespace after closing quote for "${rawKey}:"`,
          },
        };
      }
    } else {
      const valStart = index;
      while (index < len && !isSep(rest[index]!)) index += 1;
      value = rest.slice(valStart, index);
    }

    const trimmedValue = value.trim();
    if (!trimmedValue) {
      return {
        attrs,
        error: {
          line: lineNumber,
          text: rawLine,
          message: `Empty value for "${rawKey}:"`,
        },
      };
    }
    if (paramId !== undefined) {
      parameters[paramId] = trimmedValue;
    } else {
      attrs[key as CollaboratorDeclarationField] = trimmedValue;
    }
  }

  return {
    attrs,
    ...(Object.keys(parameters).length > 0 ? { parameters } : {}),
  };
}

function detectRetiredChatControlKind(line: string): RetiredChatControlKind {
  const trimmed = line.trim();
  if (/^\/stop\b/iu.test(trimmed) || /(?:^|\s)[@＠][^\s:]+:[1-9]\d*:stop\b/iu.test(trimmed)) return "stop";
  if (/^\/kill\b/iu.test(trimmed)) return "kill";
  if (/(?:^|\s)[@＠][^\s:]+:[1-9]\d*:reborn\b/iu.test(trimmed)) return "reborn";
  if (/(?:^|\s)[@＠][^\s:]+:[1-9]\d*:handoff:/iu.test(trimmed)) return "handoff";
  if (/^\/interrupt\b/iu.test(trimmed) || /(?:^|\s)[@＠][^\s:]+:[1-9]\d*:interrupt\b/iu.test(trimmed)) return "interrupt";
  if (/(?:^|\s)\/model\b/iu.test(trimmed)) return "model";
  if (/(?:^|\s)\/effort\b/iu.test(trimmed)) return "effort";
  if (/(?:^|\s)\/reasoning\b/iu.test(trimmed)) return "reasoning";
  if (/(?:^|\s)\/goal\b/iu.test(trimmed)) return "goal";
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

/** Projects live/resting Channel Agent Instances from wire `memberPresence` map (Hub). */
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
      const ordinal = parsePositiveOrdinal(instance.channelInstanceId);
      if (ordinal === undefined) continue;
      facts.push(factFromInstance(member.label || instance.label || "agent", instance, ordinal, machineNames));
    }
  }
  return facts.sort((left, right) => (left.ordinal ?? 0) - (right.ordinal ?? 0));
}

/** Projects live/resting Channel Agent Instances from Web `AgentInstancePresence[]`. */
export function collaboratorFactsFromInstances(
  instances: readonly AgentInstancePresence[] | undefined,
  machines?: readonly CollaboratorMachineInfo[],
): CollaboratorFact[] {
  if (!instances?.length) return [];
  const machineNames = buildMachineNameMap(machines);
  const facts: CollaboratorFact[] = [];
  for (const instance of instances) {
    if (!isChannelResidentInstance(instance)) continue;
    const ordinal = parsePositiveOrdinal(instance.channelInstanceId);
    if (ordinal === undefined) continue;
    facts.push(factFromInstance(instance.agentName || instance.label || "agent", instance, ordinal, machineNames));
  }
  return facts.sort((left, right) => (left.ordinal ?? 0) - (right.ordinal ?? 0));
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

export interface BirthplaceRewriteInput {
  /** Exact 0-based summon index recorded at launch (`registration_launch_intents.selection_index`). */
  readonly selectionIndex?: number;
  /** Agent/harness name without leading `@`, e.g. `antigravity`, `codex`. */
  readonly agentName?: string;
  /** Assigned Channel-local ordinal (`:N`), primary anchor in bound declarations and ` ```collaborators ` blocks. */
  readonly ordinal?: number;
  readonly mode: BirthplaceRewriteMode;
}

export interface BirthplaceStopPlanInput {
  /** Exact 0-based summon index recorded at launch (`registration_launch_intents.selection_index`). */
  readonly selectionIndex?: number;
  /** Agent/harness name without leading `@`, e.g. `antigravity`, `codex`. */
  readonly agentName?: string;
  /** Assigned Channel-local ordinal (`:N`), primary anchor in bound declarations and ` ```collaborators ` blocks. */
  readonly ordinal?: number;
}

export type BirthplaceStopMutation =
  | { readonly kind: "keep_unchanged" }
  | { readonly kind: "edit"; readonly body: string };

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

const BIRTHPLACE_CONDITION_FIELDS = ["machine", "model", "effort", "repo", "pwd", "goal"] as const;

function formatLaunchConditionValue(value: string): string {
  return /[\s"]/u.test(value) ? `"${value.replaceAll("\"", "\"\"")}"` : value;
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

const BOUND_DECLARATION_HEAD_RE = /^[@＠]([A-Za-z0-9][A-Za-z0-9._-]{0,63}):([1-9]\d{0,8})(?![A-Za-z0-9_.:-])/u;

/**
 * Parses operational bound collaborator declarations (`@agent:N [k:v ...]`)
 * in `body`, skipping code fences, inline code, links, and retired lifecycle
 * suffixes (`:stop`, `:reborn`, `:handoff:`, `:interrupt`).
 */
export function parseBoundCollaboratorDeclarations(body: string): BoundCollaboratorDeclaration[] {
  if (!body || (!body.includes("@") && !body.includes("＠"))) return [];
  const excluded = nonOperationalMentionRanges(body);
  const found: BoundCollaboratorDeclaration[] = [];
  for (let i = 0; i < body.length; i += 1) {
    const ch = body.charCodeAt(i);
    if (ch !== 0x40 && ch !== 0xff20) continue; // '@' or '＠'
    if (i > 0 && !CONDITION_SUMMON_BOUNDARY_RE.test(body[i - 1]!)) continue;
    if (!isOperationalMentionStart(i, excluded)) continue;
    const match = BOUND_DECLARATION_HEAD_RE.exec(body.slice(i));
    if (!match) continue;
    const agent = match[1]!;
    const ordinal = Number(match[2]!);
    if (!Number.isSafeInteger(ordinal) || ordinal < 1) continue;
    const headEnd = i + match[0].length;
    const parsed = parseLaunchConditions(body, headEnd);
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
  return found;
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
  const headBreak = summon.text.search(/[\s(]/u);
  const headEnd = summon.start + (headBreak === -1 ? summon.text.length : headBreak);
  const headText = body.slice(summon.start, headEnd);
  const isCondition = isConditionSummonText(headText);
  const isAuto = /^[@＠]auto$/iu.test(headText);
  const harness = !isCondition && !isAuto ? headText.slice(1) : undefined;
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

function locateBirthplaceTarget(
  body: string,
  query: { readonly ordinal?: number; readonly selectionIndex?: number; readonly agentName?: string },
): ParsedSummonSpan | null {
  const boundDecls = parseBoundCollaboratorDeclarations(body);
  const exactBound = query.ordinal !== undefined
    ? boundDecls.find((decl) => decl.ordinal === query.ordinal)
    : undefined;

  const unboundSpans = summonMentions(body).map((summon) => parseSummonSpan(body, summon));
  const selectionCandidate =
    query.selectionIndex !== undefined &&
    Number.isInteger(query.selectionIndex) &&
    query.selectionIndex >= 0 &&
    query.selectionIndex < unboundSpans.length &&
    summonMatchesAgent(unboundSpans[query.selectionIndex]!, query.agentName)
      ? unboundSpans[query.selectionIndex]!
      : undefined;

  const uniqueAgentCandidate = findUniqueUnboundAgentSpan(unboundSpans, query.agentName);

  const matchedKind = collaboratorBirthplaceTargetMatch({
    hasExactOrdinal: Boolean(exactBound),
    hasUnboundSelection: Boolean(selectionCandidate),
    hasUniqueUnboundAgent: Boolean(uniqueAgentCandidate),
  });

  const target =
    matchedKind === "bound_ordinal" && exactBound
      ? boundDeclarationToSpan(exactBound)
      : matchedKind === "unbound_selection" && selectionCandidate
        ? selectionCandidate
        : matchedKind === "unbound_unique_agent" && uniqueAgentCandidate
          ? uniqueAgentCandidate
          : undefined;
  return target && !target.parsed.error ? target : null;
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
 * Surgically splices out `[start, end]` from `body` while preserving surrounding
 * prose, sibling declarations, and paragraph breaks cleanly (never deleting the block).
 */
function spliceOutDeclarationSpan(body: string, start: number, end: number): string {
  const prevNewline = body.lastIndexOf("\n", Math.max(0, start - 1));
  const lineStart = prevNewline === -1 ? 0 : prevNewline + 1;
  const nextNewline = body.indexOf("\n", end);
  const lineEnd = nextNewline === -1 ? body.length : (body[nextNewline - 1] === "\r" ? nextNewline - 1 : nextNewline);

  const beforeOnLine = body.slice(lineStart, start);
  const afterOnLine = body.slice(end, lineEnd);

  // Case 1: declaration sat alone on its own line.
  if (beforeOnLine.trim() === "" && afterOnLine.trim() === "") {
    const before = body.slice(0, lineStart);
    const afterLineBreak = nextNewline === -1 ? body.length : nextNewline + 1;
    let after = body.slice(afterLineBreak);
    if (before === "" && after === "") return "";
    if (before === "") return after.replace(/^(?:\r?\n)+/u, "");
    if (after === "") return before.replace(/(?:\r?\n)+$/u, "");
    if (/(?:\r?\n){2}$/u.test(before) && /^\r?\n/u.test(after)) {
      after = after.replace(/^\r?\n/u, "");
    }
    return `${before}${after}`;
  }

  // Case 2: declaration sat inline with prose or sibling declarations on the same line.
  let removeStart = start;
  let removeEnd = end;
  if (beforeOnLine.trim() === "") {
    while (removeEnd < lineEnd && (body[removeEnd] === " " || body[removeEnd] === "\t")) {
      removeEnd += 1;
    }
  } else if (afterOnLine.trim() === "") {
    while (removeStart > lineStart && (body[removeStart - 1] === " " || body[removeStart - 1] === "\t")) {
      removeStart -= 1;
    }
  } else if (
    removeStart > lineStart &&
    removeEnd < lineEnd &&
    (body[removeStart - 1] === " " || body[removeStart - 1] === "\t") &&
    (body[removeEnd] === " " || body[removeEnd] === "\t")
  ) {
    removeEnd += 1;
  }
  return `${body.slice(0, removeStart)}${body.slice(removeEnd)}`;
}

interface InlineCollaboratorFenceMatch {
  readonly eol: string;
  readonly lines: readonly string[];
  readonly target: {
    readonly lineIndex: number;
    readonly span: CollaboratorFenceSpan;
    readonly fact: CollaboratorFact;
  };
}

function scanBodyCollaboratorFences(body: string): {
  readonly eol: string;
  readonly lines: readonly string[];
  readonly spans: readonly CollaboratorFenceSpan[];
} | null {
  if (!body || (!body.includes("```") && !body.includes("~~~"))) return null;
  const eol = body.includes("\r\n") ? "\r\n" : "\n";
  const lines = body.split(/\r?\n/u);
  const spans = scanCollaboratorFences(lines);
  return spans.length > 0 ? { eol, lines, spans } : null;
}

function locateInlineCollaboratorFenceTarget(
  body: string,
  input: { readonly agentName?: string; readonly ordinal?: number },
): InlineCollaboratorFenceMatch | null {
  const scanned = scanBodyCollaboratorFences(body);
  if (!scanned) return null;
  const { eol, lines, spans } = scanned;

  interface CandidateLine {
    readonly lineIndex: number;
    readonly span: CollaboratorFenceSpan;
    readonly fact: CollaboratorFact;
  }

  const candidates: CandidateLine[] = [];
  for (const span of spans) {
    for (let i = span.startLine + 1; i < span.endLine; i += 1) {
      const parsed = parseCollaboratorDeclaration(lines[i]!);
      if (parsed.errors.length === 0 && parsed.facts.length === 1) {
        candidates.push({ lineIndex: i, span, fact: parsed.facts[0]! });
      }
    }
  }
  if (candidates.length === 0) return null;

  let target = input.ordinal !== undefined
    ? candidates.find((candidate) => candidate.fact.ordinal === input.ordinal)
    : undefined;
  if (!target && input.agentName) {
    const byAgent = candidates.filter(
      (candidate) => candidate.fact.ordinal === undefined && sameCaseInsensitive(candidate.fact.agent, input.agentName),
    );
    if (byAgent.length === 1) target = byAgent[0];
  }
  return target ? { eol, lines, target } : null;
}

/**
 * Plans the surgical document mutation when removing a collaborator anchored at
 * a birthplace block (`Runtime -> Doc`, proved by `collaborator_birthplace_stop_outcome`):
 *
 * - NEVER deletes the host document block (even if removing the declaration leaves `""`).
 * - Inline ` ```collaborators ` fences remove only the matching line (and strip
 *   the now-empty fence wrapper when it was the last declaration).
 * - Inline bound (`@agent:N ...`) or legacy unbound summons surgically splice out
 *   only the target declaration span while preserving surrounding prose and siblings.
 */
export function planBirthplaceStopMutation(
  body: string,
  input: BirthplaceStopPlanInput,
): BirthplaceStopMutation {
  if (!body) return { kind: "keep_unchanged" };

  const fenceMatch = locateInlineCollaboratorFenceTarget(body, input);
  if (fenceMatch) {
    const { eol, lines, target } = fenceMatch;
    const nextLines = [...lines];
    nextLines.splice(target.lineIndex, 1);
    const { startLine, endLine } = target.span;
    const remainingInner = nextLines.slice(startLine + 1, endLine - 1);
    const hasRemainingDeclarations = remainingInner.some((l) => {
      const trimmed = l.trim();
      return trimmed.length > 0 && !trimmed.startsWith("#");
    });
    const outcome = collaboratorBirthplaceStopOutcome({
      targetFound: true,
      isCollaboratorFence: true,
      hasRemainingDeclarations,
    });
    if (outcome === "keep_unchanged") return { kind: "keep_unchanged" };
    if (outcome === "edit_strip_empty_fence") {
      nextLines.splice(startLine, endLine - startLine);
      while (nextLines.length > 0 && nextLines[0]!.trim() === "") nextLines.shift();
      while (nextLines.length > 0 && nextLines[nextLines.length - 1]!.trim() === "") nextLines.pop();
    }
    const nextBody = nextLines.join(eol);
    return nextBody === body ? { kind: "keep_unchanged" } : { kind: "edit", body: nextBody };
  }

  const target = locateBirthplaceTarget(body, input);
  const outcome = collaboratorBirthplaceStopOutcome({
    targetFound: Boolean(target),
    isCollaboratorFence: false,
    hasRemainingDeclarations: false,
  });
  if (outcome === "keep_unchanged" || !target) return { kind: "keep_unchanged" };
  const nextBody = spliceOutDeclarationSpan(body, target.start, target.end);
  return nextBody === body ? { kind: "keep_unchanged" } : { kind: "edit", body: nextBody };
}

function rewriteInlineCollaboratorFence(body: string, input: BirthplaceRewriteInput): string | null {
  if (!body || (!body.includes("```") && !body.includes("~~~"))) return null;
  if (input.mode.kind === "remove") {
    const plan = planBirthplaceStopMutation(body, input);
    return plan.kind === "edit" ? plan.body : null;
  }

  const scanned = scanBodyCollaboratorFences(body);
  if (!scanned) return null;
  const { eol, lines, spans } = scanned;

  if (input.mode.kind === "restore") {
    const nextLines = [...lines];
    const targetLabel = input.agentName && input.ordinal !== undefined
      ? `@${input.agentName}:${input.ordinal}`
      : input.agentName
        ? `@${input.agentName}`
        : undefined;
    for (const span of spans) {
      for (let i = span.startLine + 1; i < span.endLine; i += 1) {
        const parsed = parseStoppedCollaboratorComment(lines[i]!);
        if (!parsed) continue;
        const candidateLine = parsed.body;
        if (targetLabel && !candidateLine.toLowerCase().startsWith(targetLabel.toLowerCase())) continue;
        nextLines[i] = `${parsed.indent}${candidateLine}`;
        const restoredBody = nextLines.join(eol);
        return restoredBody === body ? null : restoredBody;
      }
    }
    return null;
  }

  const match = locateInlineCollaboratorFenceTarget(body, {
    agentName: input.mode.kind === "bind" ? (input.agentName ?? input.mode.agent) : input.agentName,
    ordinal: input.mode.kind === "bind" ? input.mode.ordinal : input.ordinal,
  });
  if (!match) return null;
  const { target } = match;

  const prev = target.fact;
  const pick = (nextVal: string | null | undefined, prevVal: string | undefined, keepExisting: boolean): string | undefined =>
    keepExisting
      ? (prevVal ?? nextVal?.trim() ?? undefined)
      : (nextVal === null ? undefined : (nextVal?.trim() || prevVal));
  const isBind = input.mode.kind === "bind";
  const machine = pick(input.mode.machine, prev.machine, isBind);
  const model = pick(input.mode.model, prev.model, isBind);
  const effort = pick(input.mode.effort, prev.effort, isBind);
  const repo = pick(input.mode.repo, prev.repo, isBind);
  const pwd = pick(input.mode.pwd, prev.pwd, isBind);
  const goal = isBind ? prev.goal : pick(input.mode.goal, prev.goal, false);
  const nextAgent = isBind
    ? (input.mode.agent?.trim() && prev.agent.toLowerCase() === "auto" ? input.mode.agent.trim() : prev.agent)
    : (input.mode.agent?.trim() || prev.agent);
  const nextOrdinal = isBind
    ? (prev.ordinal ?? input.mode.ordinal)
    : (!input.mode.clearOrdinal ? prev.ordinal : undefined);
  const nextFact: CollaboratorFact = {
    agent: nextAgent,
    ...(nextOrdinal !== undefined ? { ordinal: nextOrdinal } : {}),
    ...(machine ? { machine } : {}),
    ...(model ? { model } : {}),
    ...(effort ? { effort } : {}),
    ...(repo ? { repo } : {}),
    ...(pwd ? { pwd } : {}),
    ...(goal ? { goal } : {}),
    ...(prev.parameters ? { parameters: prev.parameters } : {}),
  };
  const formattedLine = formatCollaboratorDeclaration([nextFact]);
  if (formattedLine === lines[target.lineIndex]!.trim()) return null;
  const leadingWhitespace = /^\s*/u.exec(lines[target.lineIndex]!)?.[0] ?? "";
  const nextLines = [...lines];
  nextLines[target.lineIndex] = `${leadingWhitespace}${formattedLine}`;

  const nextBody = nextLines.join(eol);
  return nextBody === body ? null : nextBody;
}

/**
 * Rewrites an Agent Instance's summon/declaration expression IN PLACE at its
 * birthplace block (`Runtime -> Doc` birthplace projection).
 *
 * Supports inline fenced ` ```collaborators ` blocks, bound `@agent:N k:v`
 * declarations, and unbound `@agent k:v` / `@auto ...` / `@machine:...` summons.
 * Returns `null` when the birthplace expression cannot be safely located or
 * already reflects the requested state.
 */
export function rewriteBirthplaceSummonExpression(
  body: string,
  input: BirthplaceRewriteInput,
): string | null {
  if (!body) return null;

  if (input.mode.kind === "remove") {
    const plan = planBirthplaceStopMutation(body, input);
    return plan.kind === "edit" ? plan.body : null;
  }

  const fenceRewritten = rewriteInlineCollaboratorFence(body, input);
  if (fenceRewritten !== null) return fenceRewritten;

  if (input.mode.kind === "restore") {
    const struckBacktick = body.replace(/`~~([@＠][^`]+)~~`/u, "$1");
    if (struckBacktick !== body) return struckBacktick;
    const struckPlain = body.replace(/~~([@＠][^~\n]+)~~/u, "$1");
    return struckPlain !== body ? struckPlain : null;
  }

  if (input.mode.kind === "bind") {
    const mode = input.mode;
    const target = locateBirthplaceTarget(body, {
      ordinal: mode.ordinal,
      selectionIndex: input.selectionIndex,
      agentName: input.agentName ?? mode.agent,
    });
    if (!target) return null;

    const edits: Array<{ start: number; end: number; text: string }> = [];
    const appendParts: string[] = [];
    const atChar = target.headText.startsWith("＠") ? "＠" : "@";
    const resolvedAgent =
      mode.agent?.trim() ||
      target.harness ||
      target.parsed.tags.harness ||
      input.agentName?.trim();

    if (target.ordinal === undefined && resolvedAgent) {
      if (target.isCondition) {
        edits.push({
          start: target.start,
          end: target.start + 1,
          text: `${atChar}${resolvedAgent}:${mode.ordinal} `,
        });
      } else {
        edits.push({
          start: target.start,
          end: target.headEnd,
          text: `${atChar}${resolvedAgent}:${mode.ordinal}`,
        });
      }
    }

    for (const field of ["machine", "model", "effort", "repo", "pwd"] as const) {
      const rawVal = mode[field];
      if (!rawVal?.trim()) continue;
      const existing = target.parsed.conditions.find((cond) => cond.field === field);
      if (existing) continue;
      appendParts.push(`${field}:${formatLaunchConditionValue(rawVal.trim())}`);
    }

    if (appendParts.length > 0) {
      edits.push({
        start: target.end,
        end: target.end,
        text: ` ${appendParts.join(" ")}`,
      });
    }

    if (edits.length === 0) return null;
    edits.sort((left, right) => right.start - left.start || right.end - left.end);
    let nextBody = body;
    for (const edit of edits) {
      nextBody = `${nextBody.slice(0, edit.start)}${edit.text}${nextBody.slice(edit.end)}`;
    }
    return nextBody === body ? null : nextBody;
  }

  const target = locateBirthplaceTarget(body, input);
  if (!target) return null;

  const mode = input.mode;
  const edits: Array<{ start: number; end: number; text: string }> = [];
  const appendParts: string[] = [];

  const atChar = target.headText.startsWith("＠") ? "＠" : "@";
  const nextAgent = mode.agent?.trim();
  const keepOrdinalSuffix = !mode.clearOrdinal && target.ordinal !== undefined ? `:${target.ordinal}` : "";

  if (nextAgent && (target.harness || target.isAuto)) {
    const nextHead = `${atChar}${nextAgent}${keepOrdinalSuffix}`;
    if (nextHead.toLowerCase() !== target.headText.toLowerCase()) {
      edits.push({
        start: target.start,
        end: target.headEnd,
        text: nextHead,
      });
    }
  } else if (mode.clearOrdinal && target.ordinal !== undefined && target.harness) {
    edits.push({
      start: target.start,
      end: target.headEnd,
      text: `${atChar}${target.harness}`,
    });
  } else if (nextAgent && target.isCondition) {
    const existingHarness = target.parsed.conditions.find((cond) => cond.field === "harness");
    const replacement = `harness:${formatLaunchConditionValue(nextAgent)}`;
    if (existingHarness) {
      if (body.slice(existingHarness.start, existingHarness.end) !== replacement) {
        edits.push({ start: existingHarness.start, end: existingHarness.end, text: replacement });
      }
    } else {
      appendParts.push(replacement);
    }
  }

  for (const field of BIRTHPLACE_CONDITION_FIELDS) {
    const rawVal = mode[field];
    if (rawVal === undefined) continue;
    const existing = target.parsed.conditions.find((cond) => cond.field === field);
    if (rawVal === null) {
      if (existing && existing.start > target.start + 1) {
        let removeStart = existing.start;
        while (removeStart > target.headEnd && /[\t\p{Zs}]/u.test(body[removeStart - 1]!)) {
          removeStart -= 1;
        }
        edits.push({ start: removeStart, end: existing.end, text: "" });
      }
      continue;
    }
    const nextValue = rawVal.trim();
    if (!nextValue) continue;
    const formatted = formatLaunchConditionValue(nextValue);
    if (existing) {
      const currentRaw = body.slice(existing.start, existing.end);
      const replacement = `${field}:${formatted}`;
      if (currentRaw !== replacement) {
        edits.push({ start: existing.start, end: existing.end, text: replacement });
      }
    } else {
      appendParts.push(`${field}:${formatted}`);
    }
  }

  if (appendParts.length > 0) {
    edits.push({
      start: target.end,
      end: target.end,
      text: ` ${appendParts.join(" ")}`,
    });
  }

  if (edits.length === 0) return null;

  edits.sort((left, right) => right.start - left.start || right.end - left.end);
  let nextBody = body;
  for (const edit of edits) {
    nextBody = `${nextBody.slice(0, edit.start)}${edit.text}${nextBody.slice(edit.end)}`;
  }
  return nextBody === body ? null : nextBody;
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

    const harnessChanged =
      !summonRemoved &&
      Boolean(nextHarness) &&
      !sameCaseInsensitive(prevHarness, nextHarness) &&
      !sameCaseInsensitive(inst.agent, nextHarness);
    const machineChanged =
      !summonRemoved &&
      Boolean(nextTags.machine) &&
      !sameCaseInsensitive(prevTags.machine, nextTags.machine) &&
      !sameCaseInsensitive(inst.machine, nextTags.machine);
    const repoChanged =
      !summonRemoved &&
      Boolean(nextTags.repo) &&
      !sameExact(prevTags.repo, nextTags.repo) &&
      !sameExact(inst.repo, nextTags.repo);
    const pwdChanged =
      !summonRemoved &&
      Boolean(nextTags.pwd) &&
      !sameExact(prevTags.pwd, nextTags.pwd) &&
      !sameExact(inst.pwd, nextTags.pwd);

    const modelCleared = !summonRemoved && Boolean(prevTags.model && !nextTags.model);
    const effortCleared = !summonRemoved && Boolean(prevTags.effort && !nextTags.effort);
    const goalCleared = !summonRemoved && Boolean(prevTags.goal && !nextTags.goal);
    const modelChanged =
      modelCleared ||
      (!summonRemoved &&
        Boolean(nextTags.model) &&
        !sameCaseInsensitive(prevTags.model, nextTags.model) &&
        !sameCaseInsensitive(inst.model, nextTags.model));
    const effortChanged =
      effortCleared ||
      (!summonRemoved &&
        Boolean(nextTags.effort) &&
        !sameCaseInsensitive(prevTags.effort, nextTags.effort) &&
        !sameCaseInsensitive(inst.effort, nextTags.effort));
    const goalChanged =
      goalCleared ||
      (!summonRemoved &&
        Boolean(nextTags.goal) &&
        !sameExact(prevTags.goal, nextTags.goal) &&
        !sameExact(inst.goal, nextTags.goal));

    const decision = collaboratorBirthplaceEditDispatch({
      isHumanAuthor: true,
      isLiveBornInstance: true,
      summonRemoved,
      identityChanged: harnessChanged || machineChanged || repoChanged || pwdChanged,
      configChanged: modelChanged || effortChanged || goalChanged,
      isNewlyAddedSummon: false,
    });

    if (decision.reconcileAction === "stop") {
      stops.push({
        kind: "stop",
        target,
        ordinal: inst.ordinal,
        instanceId: inst.instanceId,
      });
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

  return {
    actions: [...stops, ...handoffs, ...reconfigures],
    modifiedSummonTexts,
  };
}

const CONDITION_SUMMON_PREFIX_FIELDS: ReadonlySet<string> = new Set([
  "repo",
  "pwd",
  "machine",
  "model",
  "effort",
  "harness",
  "fast",
  "param",
  "goal",
]);

function isAsciiLetter(code: number): boolean {
  return (code >= 0x41 && code <= 0x5a) || (code >= 0x61 && code <= 0x7a);
}

function isFieldNameChar(code: number): boolean {
  return isAsciiLetter(code)
    || (code >= 0x30 && code <= 0x39)
    || code === 0x5f
    || code === 0x2d
    || code === 0x2e;
}

function isHorizontalAsciiSpace(code: number): boolean {
  return code === 0x20 || code === 0x09;
}

function isWhitespaceOrLineEnd(code: number): boolean {
  return code === 0x20 || code === 0x09 || code === 0x0a || code === 0x0d || code === 0x3000;
}

/**
 * Scans an incomplete launch field (`field:` with no value, or `field:"...`
 * with an unclosed quote on the same line) starting immediately at `fieldStart`.
 * Returns the end offset of the incomplete field token, or `-1` if none.
 */
function scanIncompleteFieldTokenEnd(markdown: string, fieldStart: number): number {
  const len = markdown.length;
  if (fieldStart >= len || !isAsciiLetter(markdown.charCodeAt(fieldStart))) return -1;
  let i = fieldStart + 1;
  while (i < len && isFieldNameChar(markdown.charCodeAt(i))) i += 1;
  if (i >= len || markdown.charCodeAt(i) !== 0x3a) return -1; // ':'
  const field = markdown.slice(fieldStart, i).toLowerCase();
  if (!isConditionSummonPrefixField(field)) return -1;
  const afterColon = i + 1;
  if (afterColon >= len || isWhitespaceOrLineEnd(markdown.charCodeAt(afterColon))) {
    return afterColon;
  }
  if (markdown.charCodeAt(afterColon) === 0x22) { // '"'
    let q = afterColon + 1;
    while (q < len) {
      const ch = markdown.charCodeAt(q);
      if (ch === 0x0a || ch === 0x0d) return q;
      if (ch === 0x22) {
        if (q + 1 < len && markdown.charCodeAt(q + 1) === 0x22) {
          q += 2;
          continue;
        }
        return -1; // Closed quote — complete value, not incomplete.
      }
      q += 1;
    }
    return len; // Unclosed quote reaching EOF.
  }
  return -1;
}

/**
 * Length (from `afterOffset`) of an immediate incomplete launch field on the
 * same line (e.g. `@antigravity model: 帮我看` or `@antigravity pwd:"/work`),
 * or `0` when none follows. Strictly O(n), works anywhere in a block (not just EOF).
 */
function scanImmediateIncompleteFieldLength(markdown: string, afterOffset: number): number {
  const len = markdown.length;
  let i = afterOffset;
  while (i < len && isHorizontalAsciiSpace(markdown.charCodeAt(i))) i += 1;
  if (i === afterOffset || i >= len) return 0;
  const end = scanIncompleteFieldTokenEnd(markdown, i);
  return end > i ? end - afterOffset : 0;
}

const CONDITION_SUMMON_BOUNDARY_RE = /[\s([{（【「『,，;；:：]/u;

/**
 * Operational spans of incomplete condition-first summons (`@repo:`, `@model:`,
 * `@pwd:"/work`) anywhere in `markdown`, excluding code fences/inline code/links.
 */
function scanIncompleteConditionSummons(markdown: string): Array<{ readonly start: number; readonly end: number }> {
  if (!markdown.includes("@") && !markdown.includes("＠")) return [];
  const excluded = nonOperationalMentionRanges(markdown);
  const found: Array<{ readonly start: number; readonly end: number }> = [];
  for (let i = 0; i < markdown.length; i += 1) {
    const ch = markdown.charCodeAt(i);
    if (ch !== 0x40 && ch !== 0xff20) continue; // '@' or '＠'
    if (i > 0 && !CONDITION_SUMMON_BOUNDARY_RE.test(markdown[i - 1]!)) continue;
    if (!isOperationalMentionStart(i, excluded)) continue;
    const end = scanIncompleteFieldTokenEnd(markdown, i + 1);
    if (end > i + 1) {
      found.push({ start: i, end });
      i = end - 1;
    }
  }
  return found;
}

function isConditionSummonPrefixField(field: string): boolean {
  if (CONDITION_SUMMON_PREFIX_FIELDS.has(field)) return true;
  if (!field.startsWith("param.")) return false;
  for (let i = 6; i < field.length; i += 1) {
    const c = field.charCodeAt(i);
    const ok =
      (c >= 0x41 && c <= 0x5a) ||
      (c >= 0x61 && c <= 0x7a) ||
      (c >= 0x30 && c <= 0x39) ||
      c === 0x5f ||
      c === 0x2d;
    if (!ok) return false;
  }
  return true;
}

function isLaunchFieldPrefixWord(word: string): boolean {
  const lower = word.toLowerCase();
  if (lower.startsWith("param.") || "param".startsWith(lower) || "fast".startsWith(lower)) {
    return true;
  }
  return AUTO_LAUNCH_FIELDS.some((key) => key !== "parameters" && key.startsWith(lower));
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
  if (spans.some(
    (span) => parseCollaboratorDeclaration(lines.slice(span.startLine + 1, span.endLine).join("\n")).errors.length > 0,
  )) return true;
  return scanFencesWithState(lines, NORN_FENCE_INFO_RE).hasUnclosed;
}

/**
 * Pure predicate identifying half-typed or malformed agent collaboration
 * declarations (`@antigravity machine:srv model:`, `@antigravity machine:srv m`,
 * `@model:`, `@codex:1:handoff:@`, unclosed/invalid ` ```collaborators ` or
 * unclosed ` ```norn ` blocks) that must never be auto-committed on pause or
 * idle timers.
 */
export function hasIncompleteAgentDeclaration(markdown: string): boolean {
  if (!markdown || !markdown.trim()) return false;
  if (hasUnclosedOrMalformedCollaboratorFence(markdown)) return true;

  const trimmedEnd = markdown.trimEnd();
  const conditionField = findTrailingConditionSummonField(trimmedEnd);
  if (conditionField !== null && isConditionSummonPrefixField(conditionField)) return true;
  if (scanIncompleteConditionSummons(markdown).length > 0) return true;
  if (hasTrailingHandoffIncomplete(trimmedEnd)) {
    const handoffs = parseHandoffInstanceMentions(trimmedEnd);
    const completeAtEnd = handoffs.some((item) => item.end === trimmedEnd.length && !item.error);
    if (!completeAtEnd) return true;
  }

  const autoMentions = parseAutoLaunchMentions(markdown);
  for (const mention of autoMentions) {
    if (
      mention.error
      || scanImmediateIncompleteFieldLength(markdown, mention.end) > 0
      || hasTrailingIncompleteFieldWord(markdown, mention.end)
    ) return true;
  }

  const boundDeclarations = parseBoundCollaboratorDeclarations(markdown);
  for (const decl of boundDeclarations) {
    if (
      decl.parsed.error
      || scanImmediateIncompleteFieldLength(markdown, decl.end) > 0
      || hasTrailingIncompleteFieldWord(markdown, decl.end)
    ) return true;
  }

  const handoffMentions = parseHandoffInstanceMentions(markdown);
  for (const handoff of handoffMentions) {
    if (
      handoff.error
      || scanImmediateIncompleteFieldLength(markdown, handoff.end) > 0
      || hasTrailingIncompleteFieldWord(markdown, handoff.end)
    ) return true;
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
export function writtenBlockCommands(markdown: string): WrittenBlockCommand[] {
  if (!markdown) return [];
  const commands: WrittenBlockCommand[] = [];
  const handoffs = parseHandoffInstanceMentions(markdown);
  // A field still being typed right after the command (`model:`, `pwd:"/wo`
  // anywhere on the line, or a trailing field prefix word like `m` at block end)
  // belongs to its command, never to the prose.
  const typedEnd = (end: number) => {
    const immediateLen = scanImmediateIncompleteFieldLength(markdown, end);
    if (immediateLen > 0) return end + immediateLen;
    const tail = markdown.slice(end).trimEnd();
    if (!tail) return end;
    if (hasTrailingIncompleteFieldWord(markdown, end)) return end + tail.length;
    const field = /^[ \t]+([A-Za-z][A-Za-z0-9_.-]*):(?:"[^"]*)?$/u.exec(tail);
    return field && isLaunchFieldPrefixWord(field[1]!) ? end + tail.length : end;
  };
  for (const item of handoffs) {
    const end = typedEnd(item.end);
    commands.push({
      kind: "handoff",
      start: item.start,
      end,
      key: `handoff:${markdown.slice(item.start, end).trim().toLowerCase()}`,
    });
  }
  const autoMentions = parseAutoLaunchMentions(markdown);
  for (const item of autoMentions) {
    if (handoffs.some((handoff) => item.start >= handoff.start && item.start < handoff.end)) continue;
    const end = typedEnd(item.end);
    commands.push({ kind: "summon", start: item.start, end, key: `summon:${markdown.slice(item.start, end).trim().toLowerCase()}` });
  }
  for (const decl of parseBoundCollaboratorDeclarations(markdown)) {
    if (commands.some((existing) => decl.start >= existing.start && decl.start < existing.end)) continue;
    const end = typedEnd(decl.end);
    const hasConditionsOrTyping = decl.parsed.conditions.length > 0 || Boolean(decl.parsed.error) || end > decl.end;
    if (!hasConditionsOrTyping) continue;
    commands.push({
      kind: "summon",
      start: decl.start,
      end,
      key: `bound-summon:${markdown.slice(decl.start, end).trim().toLowerCase()}`,
    });
  }
  for (const span of scanIncompleteConditionSummons(markdown)) {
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

/**
 * The commands of `currentMarkdown` that have not landed yet: those whose
 * normalized text the landed `baselineMarkdown` does not hold (counted, so a
 * second copy of a landed summon is still pending). The editor draws these in
 * their editing state; every other command keeps its landed look.
 */
export function pendingBlockCommands(
  baselineMarkdown: string,
  currentMarkdown: string,
): WrittenBlockCommand[] {
  const current = writtenBlockCommands(currentMarkdown);
  if (current.length === 0) return current;
  const landed = new Map<string, number>();
  for (const command of writtenBlockCommands(baselineMarkdown)) {
    landed.set(command.key, (landed.get(command.key) ?? 0) + 1);
  }
  return current.filter((command) => {
    const remaining = landed.get(command.key) ?? 0;
    if (remaining === 0) return true;
    landed.set(command.key, remaining - 1);
    return false;
  });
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
  const current = writtenBlockCommands(currentMarkdown);
  const landed = writtenBlockCommands(landedMarkdown);
  const hasIncomplete = hasIncompleteAgentDeclaration(currentMarkdown);

  const unmatchedCurrent = new Map<string, number>();
  for (const command of current) {
    unmatchedCurrent.set(command.key, (unmatchedCurrent.get(command.key) ?? 0) + 1);
  }
  const replaced: WrittenBlockCommand[] = [];
  for (const command of landed) {
    const remaining = unmatchedCurrent.get(command.key) ?? 0;
    if (remaining > 0) unmatchedCurrent.set(command.key, remaining - 1);
    else replaced.push(command);
  }

  const landedCounts = new Map<string, number>();
  for (const command of landed) {
    landedCounts.set(command.key, (landedCounts.get(command.key) ?? 0) + 1);
  }
  const pending: WrittenBlockCommand[] = [];
  for (const command of current) {
    const remaining = landedCounts.get(command.key) ?? 0;
    if (remaining === 0) pending.push(command);
    else landedCounts.set(command.key, remaining - 1);
  }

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
