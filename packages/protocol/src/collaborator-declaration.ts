import { collaboratorSlotTransition } from "@xmatrix/core-mbt";
import {
  isChannelResidentInstance,
  type SerializedAgentInstance,
} from "./authority-foundation.js";
import type { ChannelMemberPresence } from "./authority-runtime.js";
import type { AgentInstancePresence } from "./channel-presence.js";
import { machineMentionValue } from "./agent-auto-mention.js";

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
      readonly model?: string;
      readonly effort?: string;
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
): { attrs: Partial<Record<CollaboratorDeclarationField, string>>; error?: CollaboratorDeclarationParseError } {
  const attrs: Partial<Record<CollaboratorDeclarationField, string>> = {};
  let index = 0;
  const len = rest.length;

  while (index < len) {
    while (index < len && /\s/u.test(rest[index]!)) index += 1;
    if (index >= len) break;

    const keyStart = index;
    while (index < len && /[A-Za-z0-9_-]/u.test(rest[index]!)) index += 1;
    if (index === keyStart || rest[index] !== ":") {
      return {
        attrs,
        error: {
          line: lineNumber,
          text: rawLine,
          message: `Expected key:value attribute near "${rest.slice(keyStart, Math.min(len, keyStart + 24))}"`,
        },
      };
    }
    const key = rest.slice(keyStart, index).toLowerCase();
    if (!ALLOWED_FIELD_SET.has(key)) {
      return {
        attrs,
        error: {
          line: lineNumber,
          text: rawLine,
          message: `Unknown collaborator attribute "${key}" (allowed: ${COLLABORATOR_DECLARATION_FIELDS.join(", ")})`,
        },
      };
    }
    const field = key as CollaboratorDeclarationField;
    if (attrs[field] !== undefined) {
      return {
        attrs,
        error: {
          line: lineNumber,
          text: rawLine,
          message: `Duplicate attribute "${field}" on line ${lineNumber}`,
        },
      };
    }
    index += 1; // skip ':'

    if (index >= len || /\s/u.test(rest[index]!)) {
      return {
        attrs,
        error: {
          line: lineNumber,
          text: rawLine,
          message: `Missing value for "${field}:"`,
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
        if (ch === "\\" && index + 1 < len) {
          value += rest[index + 1]!;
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
            message: `Unclosed quote in "${field}:"`,
          },
        };
      }
      if (index < len && !/\s/u.test(rest[index]!)) {
        return {
          attrs,
          error: {
            line: lineNumber,
            text: rawLine,
            message: `Expected whitespace after closing quote for "${field}:"`,
          },
        };
      }
    } else {
      const valStart = index;
      while (index < len && !/\s/u.test(rest[index]!)) index += 1;
      value = rest.slice(valStart, index);
    }

    const trimmedValue = value.trim();
    if (!trimmedValue) {
      return {
        attrs,
        error: {
          line: lineNumber,
          text: rawLine,
          message: `Empty value for "${field}:"`,
        },
      };
    }
    attrs[field] = trimmedValue;
  }

  return { attrs };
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

    const { attrs, error } = tokenizeAttributes(attrSegment, lineNumber, rawLine);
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

/**
 * Extracts all inline Collaborator Declaration fenced blocks (` ```collaborators `
 * or ` ```norn [1] facts Collaborators `) from a Markdown document body.
 */
export function extractCollaboratorDeclarationBlocks(markdown: string): string[] {
  if (!markdown || (!markdown.includes("```") && !markdown.includes("~~~"))) return [];
  const lines = markdown.split(/\r?\n/u);
  const blocks: string[] = [];
  let fenceChar: "`" | "~" | null = null;
  let fenceLen = 0;
  let activeLines: string[] | null = null;

  for (const line of lines) {
    if (fenceChar === null) {
      const open = /^\s{0,3}(`{3,}|~{3,})\s*(.*?)\s*$/u.exec(line);
      if (!open) continue;
      const marker = open[1]!;
      const info = open[2]!;
      if (marker[0] === "`" && info.includes("`")) continue;
      fenceChar = marker[0] as "`" | "~";
      fenceLen = marker.length;
      activeLines = COLLABORATOR_FENCE_INFO_RE.test(info) ? [] : null;
      continue;
    }

    const closePattern = fenceChar === "`"
      ? new RegExp(`^\\s{0,3}\`{${fenceLen},}\\s*$`, "u")
      : new RegExp(`^\\s{0,3}~{${fenceLen},}\\s*$`, "u");
    if (closePattern.test(line)) {
      if (activeLines !== null) {
        blocks.push(activeLines.join("\n"));
      }
      fenceChar = null;
      fenceLen = 0;
      activeLines = null;
      continue;
    }

    if (activeLines !== null) {
      activeLines.push(line);
    }
  }

  return blocks;
}

function slotDeltaFields(prevFact: CollaboratorFact, nextFact: CollaboratorFact) {
  const identityChanged =
    !sameCaseInsensitive(prevFact.agent, nextFact.agent) ||
    (Boolean(nextFact.machine) && !sameCaseInsensitive(prevFact.machine, nextFact.machine)) ||
    (Boolean(nextFact.repo) && !sameExact(prevFact.repo, nextFact.repo)) ||
    (Boolean(nextFact.pwd) && !sameExact(prevFact.pwd, nextFact.pwd));
  const modelChanged = Boolean(nextFact.model) && !sameCaseInsensitive(prevFact.model, nextFact.model);
  const effortChanged = Boolean(nextFact.effort) && !sameCaseInsensitive(prevFact.effort, nextFact.effort);
  const goalChanged = !sameExact(prevFact.goal, nextFact.goal);
  return {
    identityChanged,
    configChanged: modelChanged || effortChanged || goalChanged,
    modelChanged,
    effortChanged,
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
    const delta = baseFact ? slotDeltaFields(baseFact, nextFact) : null;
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
        ...(delta.modelChanged ? { model: nextFact.model } : {}),
        ...(delta.effortChanged ? { effort: nextFact.effort } : {}),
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
      if (action.model) parts.push(`model→${action.model}`);
      if (action.effort) parts.push(`effort→${action.effort}`);
      if (action.goal !== undefined) parts.push(action.goal === null ? "clear goal" : `goal→"${action.goal}"`);
      return `↻ @${action.target} ${parts.join(", ")}`;
    }
  }
}
