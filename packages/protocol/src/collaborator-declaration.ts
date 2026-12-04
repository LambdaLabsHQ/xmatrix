import {
  collaboratorBirthplaceEditDispatch,
  collaboratorChatControlPolicy,
  collaboratorFenceStep,
  collaboratorSlotTransition,
  findTrailingConditionSummonField,
  hasTrailingHandoffIncomplete,
  markdownParseFenceLine,
  parseStoppedCollaboratorComment,
  scanTrailingFieldPrefixWord,
  trimHorizontalWhitespaceEnd,
  trimHorizontalWhitespaceStart,
  type RetiredChatControlKind,
} from "@xmatrix/core-mbt";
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
  type AutoLaunchTags,
} from "./agent-auto-mention.js";
import { parseHandoffInstanceMentions } from "./agent-lifecycle-command.js";
import { isHarnessParameterId } from "./harness-parameters.js";
import { selectionLaunchConditions, summonMentions } from "./agent-invocation-selection.js";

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
  options: { readonly allowCommas?: boolean } = {},
): {
  attrs: Partial<Record<CollaboratorDeclarationField, string>>;
  parameters?: Record<string, string>;
  error?: CollaboratorDeclarationParseError;
} {
  const attrs: Partial<Record<CollaboratorDeclarationField, string>> = {};
  const parameters: Record<string, string> = {};
  let index = 0;
  const len = rest.length;
  const isSep = (ch: string) => /\s/u.test(ch) || (options.allowCommas === true && ch === ",");

  while (index < len) {
    while (index < len && isSep(rest[index]!)) index += 1;
    if (index >= len) break;

    const isTilde = rest[index] === "~";
    if (isTilde) index += 1;
    const keyStart = index;
    while (index < len && /[A-Za-z0-9_.-]/u.test(rest[index]!)) index += 1;
    const sep = rest[index];
    if (index === keyStart || (sep !== ":" && !(isTilde && sep === "="))) {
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
    if (collaboratorChatControlPolicy({ controlKind: retiredKind }) === "refuse_retired_syntax") {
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

    const parenIdx = trimmed.indexOf("(");
    const spaceIdx = trimmed.search(/\s/u);
    const usesParen = parenIdx !== -1 && (spaceIdx === -1 || parenIdx < spaceIdx);
    let headToken: string;
    let attrSegment: string;
    if (usesParen) {
      if (!trimmed.endsWith(")")) {
        errors.push({
          line: lineNumber,
          text: rawLine,
          message: "Unclosed parenthesized collaborator declaration",
        });
        continue;
      }
      headToken = trimmed.slice(0, parenIdx);
      attrSegment = trimmed.slice(parenIdx + 1, -1);
    } else {
      headToken = spaceIdx === -1 ? trimmed : trimmed.slice(0, spaceIdx);
      attrSegment = spaceIdx === -1 ? "" : trimmed.slice(spaceIdx + 1);
    }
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

    const { attrs, parameters, error } = tokenizeAttributes(attrSegment, lineNumber, rawLine, { allowCommas: usesParen });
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

interface CollaboratorFenceSpan {
  readonly startLine: number;
  readonly endLine: number;
}

function scanCollaboratorFencesWithState(lines: readonly string[]): {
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
      lineIsCollabInfo: openKindCode === 0 && parsed.kindCode > 0 && COLLABORATOR_FENCE_INFO_RE.test(parsed.info),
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

/** Concise one-phrase summary of one reconcile action for live diff previews. */
export function describeCollaboratorAction(action: CollaboratorReconcileAction): string {
  switch (action.kind) {
    case "spawn": {
      const attrs = [
        action.spec.machine ? `machine:${action.spec.machine}` : "",
        action.spec.model ? `model:${action.spec.model}` : "",
      ].filter(Boolean);
      return `+ @${action.spec.agent}${attrs.length ? ` ${attrs.join(" ")}` : ""}`;
    }
    case "stop":
      return `× @${action.target}`;
    case "handoff": {
      const target = action.to.machine ? `machine:${action.to.machine}` : `@${action.to.agent}`;
      return `⇄ @${action.target} → ${target}`;
    }
    case "reconfigure": {
      const parts: string[] = [];
      if (action.model !== undefined) parts.push(action.model === null ? "clear model" : `model→${action.model}`);
      if (action.effort !== undefined) parts.push(action.effort === null ? "clear effort" : `effort→${action.effort}`);
      if (action.goal !== undefined) parts.push(action.goal === null ? "clear goal" : `goal→"${action.goal}"`);
      return `↻ @${action.target} ${parts.join(", ")}`;
    }
  }
}

export type BirthplaceRewriteMode =
  | {
      readonly kind: "update";
      readonly agent?: string;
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
  /** Assigned Channel-local ordinal (`:N`), used when matching inside fenced ` ```collaborators ` blocks. */
  readonly ordinal?: number;
  readonly mode: BirthplaceRewriteMode;
}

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
  readonly parsed: ReturnType<typeof selectionLaunchConditions>;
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

function locateBirthplaceSummon(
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
  if (query.agentName) {
    const exactHarnessMatches = spans.filter(
      (span) =>
        (span.harness && sameCaseInsensitive(span.harness, query.agentName)) ||
        (span.parsed.tags.harness && sameCaseInsensitive(span.parsed.tags.harness, query.agentName)),
    );
    if (exactHarnessMatches.length === 1) return exactHarnessMatches[0]!;
    if (spans.length === 1 && summonMatchesAgent(spans[0]!, query.agentName)) return spans[0]!;
    return undefined;
  }
  return spans.length === 1 ? spans[0]! : undefined;
}

function rewriteInlineCollaboratorFence(body: string, input: BirthplaceRewriteInput): string | null {
  if (!body || (!body.includes("```") && !body.includes("~~~"))) return null;
  const eol = body.includes("\r\n") ? "\r\n" : "\n";
  const lines = body.split(/\r?\n/u);
  const spans = scanCollaboratorFences(lines);
  if (spans.length === 0) return null;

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
  if (!target) return null;

  const nextLines = [...lines];
  if (input.mode.kind === "remove") {
    nextLines.splice(target.lineIndex, 1);
    const { startLine, endLine } = target.span;
    const remainingInner = nextLines.slice(startLine + 1, endLine - 1);
    const hasRemainingDeclarations = remainingInner.some((l) => {
      const trimmed = l.trim();
      return trimmed.length > 0 && !trimmed.startsWith("#");
    });
    if (!hasRemainingDeclarations) {
      const hasProseOutside = nextLines.some((l, idx) => (idx < startLine || idx > endLine - 1) && l.trim().length > 0);
      if (hasProseOutside) {
        nextLines.splice(startLine, endLine - startLine);
      } else {
        const label = target.fact.ordinal !== undefined
          ? `@${target.fact.agent}:${target.fact.ordinal}`
          : `@${target.fact.agent}`;
        nextLines.splice(target.lineIndex, 0, `# stopped ${label}`);
      }
    }
  } else {
    const mode = input.mode;
    const prev = target.fact;
    const pick = (nextVal: string | null | undefined, prevVal: string | undefined): string | undefined =>
      nextVal === null ? undefined : (nextVal?.trim() || prevVal);
    const machine = pick(mode.machine, prev.machine);
    const model = pick(mode.model, prev.model);
    const effort = pick(mode.effort, prev.effort);
    const repo = pick(mode.repo, prev.repo);
    const pwd = pick(mode.pwd, prev.pwd);
    const goal = pick(mode.goal, prev.goal);
    const nextFact: CollaboratorFact = {
      agent: mode.agent?.trim() || prev.agent,
      ...(prev.ordinal !== undefined ? { ordinal: prev.ordinal } : {}),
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
    nextLines[target.lineIndex] = `${leadingWhitespace}${formattedLine}`;
  }

  const nextBody = nextLines.join(eol);
  return nextBody === body ? null : nextBody;
}

function rewriteParenthesizedBirthplace(
  body: string,
  target: ParsedSummonSpan,
  mode: Extract<BirthplaceRewriteMode, { kind: "update" }>,
): string | null {
  const openParen = body.indexOf("(", target.headEnd);
  if (openParen !== target.headEnd || !target.text.endsWith(")")) return null;
  const closeParen = target.end - 1;
  const atChar = target.headText.startsWith("＠") ? "＠" : "@";
  const nextHead = mode.agent?.trim() && (target.harness || target.isAuto) && !sameCaseInsensitive(target.harness, mode.agent)
    ? `${atChar}${mode.agent.trim()}`
    : target.headText;

  const existingEntries: Array<{ field: string; text: string }> = [];
  for (const cond of target.parsed.conditions) {
    if (cond.start < openParen) continue;
    existingEntries.push({ field: cond.field, text: body.slice(cond.start, cond.end) });
  }
  const updates = new Map<string, string | null>();
  if (mode.agent?.trim() && target.isCondition) {
    updates.set("harness", mode.agent.trim());
  }
  for (const field of BIRTHPLACE_CONDITION_FIELDS) {
    const val = mode[field];
    if (val === undefined) continue;
    updates.set(field, val === null ? null : val.trim() || null);
  }
  const appliedFields = new Set<string>();
  const nextEntries: string[] = [];
  for (const entry of existingEntries) {
    if (!updates.has(entry.field)) {
      nextEntries.push(entry.text);
      continue;
    }
    appliedFields.add(entry.field);
    const nextVal = updates.get(entry.field);
    if (nextVal !== null && nextVal !== undefined) {
      nextEntries.push(`${entry.field}:${formatLaunchConditionValue(nextVal)}`);
    }
  }
  for (const [field, nextVal] of updates.entries()) {
    if (appliedFields.has(field) || nextVal === null) continue;
    nextEntries.push(`${field}:${formatLaunchConditionValue(nextVal)}`);
  }
  const replacement = nextEntries.length > 0 ? `${nextHead}(${nextEntries.join(", ")})` : nextHead;
  const nextBody = `${body.slice(0, target.start)}${replacement}${body.slice(closeParen + 1)}`;
  return nextBody === body ? null : nextBody;
}

/**
 * Rewrites an Agent Instance's summon/declaration expression IN PLACE at its
 * birthplace block (`Runtime -> Doc` birthplace projection).
 *
 * Supports inline fenced ` ```collaborators ` blocks, compact parenthesized
 * expressions `@antigravity(model:opus, effort:high)`, and prose shorthand
 * summons (`@antigravity model:... effort:...`, `@auto ...`, `@machine:...`).
 * Returns `null` when the birthplace expression cannot be safely located or
 * already reflects the requested state.
 */
export function rewriteBirthplaceSummonExpression(
  body: string,
  input: BirthplaceRewriteInput,
): string | null {
  if (!body) return null;

  const fenceRewritten = rewriteInlineCollaboratorFence(body, input);
  if (fenceRewritten !== null) return fenceRewritten;

  if (input.mode.kind === "restore") {
    const struckBacktick = body.replace(/`~~([@＠][^`]+)~~`/u, "$1");
    if (struckBacktick !== body) return struckBacktick;
    const struckPlain = body.replace(/~~([@＠][^~\n]+)~~/u, "$1");
    return struckPlain !== body ? struckPlain : null;
  }

  const spans = summonMentions(body).map((summon) => parseSummonSpan(body, summon));
  const target = locateBirthplaceSummon(spans, input);
  if (!target || target.parsed.error) return null;

  if (input.mode.kind === "remove") {
    const before = body.slice(0, target.start);
    const after = body.slice(target.end);
    const beforeTrimmedEnd = trimHorizontalWhitespaceEnd(before);
    const afterTrimmedStart = trimHorizontalWhitespaceStart(after);
    let candidate: string;
    if (beforeTrimmedEnd.length < before.length && afterTrimmedStart.length < after.length) {
      candidate = `${before}${afterTrimmedStart}`;
    } else if (before.length === 0 || before.endsWith("\n")) {
      candidate = `${before}${afterTrimmedStart}`;
    } else {
      candidate = `${beforeTrimmedEnd}${after}`;
    }
    if (!candidate.trim()) {
      const struck = `${body.slice(0, target.start)}\`~~${target.text}~~\`${body.slice(target.end)}`;
      return struck === body ? null : struck;
    }
    return candidate === body ? null : candidate;
  }

  const mode = input.mode;
  if (body[target.headEnd] === "(" && target.text.endsWith(")")) {
    return rewriteParenthesizedBirthplace(body, target, mode);
  }

  const edits: Array<{ start: number; end: number; text: string }> = [];
  const appendParts: string[] = [];

  if (mode.agent?.trim() && (target.harness || target.isAuto) && !sameCaseInsensitive(target.harness, mode.agent)) {
    const atChar = target.headText.startsWith("＠") ? "＠" : "@";
    edits.push({
      start: target.start,
      end: target.headEnd,
      text: `${atChar}${mode.agent.trim()}`,
    });
  } else if (mode.agent?.trim() && target.isCondition) {
    const existingHarness = target.parsed.conditions.find((cond) => cond.field === "harness");
    const replacement = `harness:${formatLaunchConditionValue(mode.agent.trim())}`;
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
 * - Editing prose around a summon produces zero actions.
 * - Changing `model:` or `effort:` on a born instance's summon emits `reconfigure`.
 * - Changing `@harness`, `machine:`, `repo:`, or `pwd:` emits `handoff`.
 * - Deleting the summon emits `stop`.
 * - Reports `modifiedSummonTexts` so edit-launch dispatch does not spawn a
 *   duplicate Run for an in-place edited birthplace summon.
 */
export function diffBirthplaceSummonDelta(
  previousBody: string,
  nextBody: string,
  bornInstances: readonly BirthplaceLiveInstance[],
): BirthplaceSummonDeltaResult {
  if (!bornInstances.length || previousBody === nextBody) {
    return { actions: [], modifiedSummonTexts: [] };
  }

  const prevSpans = summonMentions(previousBody).map((summon) => parseSummonSpan(previousBody, summon));
  if (prevSpans.length === 0) {
    return { actions: [], modifiedSummonTexts: [] };
  }
  const nextSpans = summonMentions(nextBody).map((summon) => parseSummonSpan(nextBody, summon));

  const stops: CollaboratorReconcileAction[] = [];
  const handoffs: CollaboratorReconcileAction[] = [];
  const reconfigures: CollaboratorReconcileAction[] = [];
  const modifiedSummonTexts: string[] = [];

  for (const inst of bornInstances) {
    const prevSpan = locateBirthplaceSummon(prevSpans, {
      selectionIndex: inst.selectionIndex,
      agentName: inst.agent,
    });
    if (!prevSpan) continue;

    // Match the corresponding summon in `nextBody` by selectionIndex (even if the
    // user changed `@antigravity` -> `@codex` for handoff!) or unique agent match.
    let nextSpan: ParsedSummonSpan | undefined;
    if (
      inst.selectionIndex !== undefined &&
      inst.selectionIndex >= 0 &&
      inst.selectionIndex < nextSpans.length
    ) {
      nextSpan = nextSpans[inst.selectionIndex];
    } else {
      nextSpan = locateBirthplaceSummon(nextSpans, { agentName: inst.agent });
    }

    const target = `${inst.agent}:${inst.ordinal}`;
    if (!nextSpan) {
      const decision = collaboratorBirthplaceEditDispatch({
        isHumanAuthor: true,
        isLiveBornInstance: true,
        summonRemoved: true,
        identityChanged: false,
        configChanged: false,
        isNewlyAddedSummon: false,
      });
      if (decision.reconcileAction === "stop") {
        stops.push({
          kind: "stop",
          target,
          ordinal: inst.ordinal,
          instanceId: inst.instanceId,
        });
      }
      continue;
    }

    if (nextSpan.parsed.error) {
      modifiedSummonTexts.push(nextSpan.text.trim());
      continue;
    }

    const prevTags: AutoLaunchTags = prevSpan.parsed.tags;
    const nextTags: AutoLaunchTags = nextSpan.parsed.tags;
    const prevHarness = prevSpan.harness ?? prevTags.harness;
    const nextHarness = nextSpan.harness ?? nextTags.harness;

    const harnessChanged =
      Boolean(nextHarness) &&
      !sameCaseInsensitive(prevHarness, nextHarness) &&
      !sameCaseInsensitive(inst.agent, nextHarness);
    const machineChanged =
      Boolean(nextTags.machine) &&
      !sameCaseInsensitive(prevTags.machine, nextTags.machine) &&
      !sameCaseInsensitive(inst.machine, nextTags.machine);
    const repoChanged =
      Boolean(nextTags.repo) &&
      !sameExact(prevTags.repo, nextTags.repo) &&
      !sameExact(inst.repo, nextTags.repo);
    const pwdChanged =
      Boolean(nextTags.pwd) &&
      !sameExact(prevTags.pwd, nextTags.pwd) &&
      !sameExact(inst.pwd, nextTags.pwd);

    const modelCleared = Boolean(prevTags.model && !nextTags.model);
    const effortCleared = Boolean(prevTags.effort && !nextTags.effort);
    const goalCleared = Boolean(prevTags.goal && !nextTags.goal);
    const modelChanged =
      modelCleared ||
      (Boolean(nextTags.model) &&
        !sameCaseInsensitive(prevTags.model, nextTags.model) &&
        !sameCaseInsensitive(inst.model, nextTags.model));
    const effortChanged =
      effortCleared ||
      (Boolean(nextTags.effort) &&
        !sameCaseInsensitive(prevTags.effort, nextTags.effort) &&
        !sameCaseInsensitive(inst.effort, nextTags.effort));
    const goalChanged =
      goalCleared ||
      (Boolean(nextTags.goal) &&
        !sameExact(prevTags.goal, nextTags.goal) &&
        !sameExact(inst.goal, nextTags.goal));

    const decision = collaboratorBirthplaceEditDispatch({
      isHumanAuthor: true,
      isLiveBornInstance: true,
      summonRemoved: false,
      identityChanged: harnessChanged || machineChanged || repoChanged || pwdChanged,
      configChanged: modelChanged || effortChanged || goalChanged,
      isNewlyAddedSummon: false,
    });

    if (!decision.allowNewLaunch && prevSpan.text.trim().toLowerCase() !== nextSpan.text.trim().toLowerCase()) {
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
]);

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
  return spans.some(
    (span) => parseCollaboratorDeclaration(lines.slice(span.startLine + 1, span.endLine).join("\n")).errors.length > 0,
  );
}

/**
 * Pure predicate identifying half-typed or malformed agent collaboration
 * declarations (`@antigravity machine:srv model:`, `@antigravity machine:srv m`,
 * `@model:`, `@codex:1:handoff:@`, unclosed/invalid ` ```collaborators ` blocks)
 * that must never be auto-committed on pause or idle timers.
 */
export function hasIncompleteAgentDeclaration(markdown: string): boolean {
  if (!markdown || !markdown.trim()) return false;
  if (hasUnclosedOrMalformedCollaboratorFence(markdown)) return true;

  const trimmedEnd = markdown.trimEnd();
  const conditionField = findTrailingConditionSummonField(trimmedEnd);
  if (conditionField !== null && isConditionSummonPrefixField(conditionField)) return true;
  if (hasTrailingHandoffIncomplete(trimmedEnd)) {
    const handoffs = parseHandoffInstanceMentions(trimmedEnd);
    const completeAtEnd = handoffs.some((item) => item.end === trimmedEnd.length && !item.error);
    if (!completeAtEnd) return true;
  }

  const autoMentions = parseAutoLaunchMentions(markdown);
  for (const mention of autoMentions) {
    if (mention.error || hasTrailingIncompleteFieldWord(markdown, mention.end)) return true;
  }

  const handoffMentions = parseHandoffInstanceMentions(markdown);
  for (const handoff of handoffMentions) {
    if (handoff.error || hasTrailingIncompleteFieldWord(markdown, handoff.end)) return true;
  }

  return false;
}

function collaborationDeclarationSignature(markdown: string): {
  readonly hasAny: boolean;
  readonly key: string;
} {
  const autoTexts = parseAutoLaunchMentions(markdown).map((item) => item.text.trim().toLowerCase());
  const handoffTexts = parseHandoffInstanceMentions(markdown).map((item) =>
    markdown.slice(item.start, item.end).trim().toLowerCase(),
  );
  const fenceBlocks = extractCollaboratorDeclarationBlocks(markdown).map((block) => block.trim());
  const hasAny = autoTexts.length > 0 || handoffTexts.length > 0 || fenceBlocks.length > 0;
  return {
    hasAny,
    key: JSON.stringify([autoTexts, handoffTexts, fenceBlocks]),
  };
}

/**
 * Pure single-source-of-truth buffering rule shared by Web (`LiveBlockEditor`)
 * and Hub (`ChannelBlockDoHost` / `ChannelBlockSession`):
 *
 * Returns `true` when an in-place edit modifies an agent collaboration
 * declaration (birthplace summon, handoff, or inline ` ```collaborators ` block)
 * or holds an incomplete/malformed declaration, so pause/idle auto-commit
 * buffers the draft until explicit commit (`blur` / `⌘↵` / `Apply`).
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
