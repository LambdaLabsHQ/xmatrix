import {
  COLLABORATOR_DECLARATION_FIELDS,
  machineMentionValue,
  routingModelWrittenName,
  type AgentInstancePresence,
  type AgentRegistrationSummary,
  type CollaboratorMachineInfo,
} from "@xmatrix/protocol";
import { instanceEffortOptions } from "./mention-complete";

export interface CollaboratorCompletionCandidate {
  readonly id: string;
  readonly label: string;
  readonly insertText: string;
  /** Optional relative offset from the end of `insertText` (e.g. `-1` to land inside `goal:""`). */
  readonly cursorOffset?: number;
  readonly description?: string;
}

export interface CollaboratorCompletionResult {
  readonly kind: "agent" | "field" | "machine" | "model" | "effort";
  readonly replaceStart: number;
  readonly replaceEnd: number;
  readonly candidates: readonly CollaboratorCompletionCandidate[];
}

export interface CollaboratorCompletionContext {
  readonly registrations?: readonly AgentRegistrationSummary[];
  readonly machines?: readonly CollaboratorMachineInfo[];
  readonly liveInstances?: readonly AgentInstancePresence[];
}

const FIELD_DESCRIPTIONS: Readonly<Record<(typeof COLLABORATOR_DECLARATION_FIELDS)[number], string>> = {
  machine: "Target machine (handoff on change)",
  model: "Model selector",
  effort: "Reasoning effort",
  repo: "Repository (owner/repo)",
  pwd: "Working directory",
  goal: "Persistent channel goal",
};

const DEFAULT_EFFORT_OPTIONS: readonly { readonly value: string; readonly description: string }[] = [
  { value: "low", description: "Lower latency" },
  { value: "medium", description: "Balanced reasoning" },
  { value: "high", description: "Higher quality" },
  { value: "max", description: "Maximum reasoning depth" },
];

interface LineToken {
  readonly raw: string;
  readonly start: number;
  readonly end: number;
}

function tokenizeLinePrefix(linePrefix: string): {
  readonly tokens: readonly LineToken[];
  readonly inQuote: boolean;
} {
  const tokens: LineToken[] = [];
  let i = 0;
  const len = linePrefix.length;
  let inQuote = false;
  while (i < len) {
    while (i < len && /\s/u.test(linePrefix[i]!)) i += 1;
    if (i >= len) break;
    const start = i;
    inQuote = false;
    while (i < len) {
      const ch = linePrefix[i]!;
      if (inQuote) {
        if (ch === "\\" && i + 1 < len) {
          i += 2;
          continue;
        }
        if (ch === "\"") inQuote = false;
        i += 1;
        continue;
      }
      if (/\s/u.test(ch)) break;
      if (ch === "\"") inQuote = true;
      i += 1;
    }
    tokens.push({ raw: linePrefix.slice(start, i), start, end: i });
  }
  return { tokens, inQuote };
}

function formatCompletionValue(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (/[\s"]/u.test(trimmed)) {
    return `"${trimmed.replaceAll("\\", "\\\\").replaceAll("\"", "\\\"")}"`;
  }
  return trimmed;
}

function parseSlotToken(raw: string): { readonly agent: string; readonly ordinal?: number } | null {
  if (!raw.startsWith("@")) return null;
  const body = raw.slice(1);
  const colon = body.lastIndexOf(":");
  if (colon > 0) {
    const ordinalText = body.slice(colon + 1);
    if (/^\d+$/u.test(ordinalText)) {
      return { agent: body.slice(0, colon), ordinal: Number(ordinalText) };
    }
  }
  return body ? { agent: body } : null;
}

function matchesPrefix(candidate: string, query: string): boolean {
  if (!query) return true;
  const lower = candidate.toLowerCase();
  return lower.startsWith(query) || lower.includes(query);
}

function rankMatch(candidate: string, query: string): number {
  if (!query) return 0;
  return candidate.toLowerCase().startsWith(query) ? 0 : 1;
}

function agentCandidates(
  query: string,
  context: CollaboratorCompletionContext,
): CollaboratorCompletionCandidate[] {
  const harnessStats = new Map<string, { machines: Set<string>; ready: boolean }>();
  for (const reg of context.registrations ?? []) {
    if (reg.state !== "enabled") continue;
    const harness = (reg.key?.harness || reg.displayName || "").trim();
    if (!harness) continue;
    const key = harness.toLowerCase();
    const entry = harnessStats.get(key) ?? { machines: new Set<string>(), ready: false };
    if (reg.machineName?.trim()) entry.machines.add(reg.machineName.trim());
    if (reg.routingReady) entry.ready = true;
    harnessStats.set(key, entry);
  }
  for (const inst of context.liveInstances ?? []) {
    const harness = (inst.agentName || inst.label || "").trim();
    if (!harness) continue;
    const key = harness.toLowerCase();
    if (!harnessStats.has(key)) {
      harnessStats.set(key, { machines: new Set<string>(), ready: true });
    }
  }

  const out: CollaboratorCompletionCandidate[] = [];
  if (matchesPrefix("auto", query)) {
    out.push({
      id: "agent:auto",
      label: "@auto",
      insertText: "@auto ",
      description: "Auto-route best available harness",
    });
  }

  const entries = [...harnessStats.entries()]
    .filter(([harness]) => matchesPrefix(harness, query))
    .sort(([a, sa], [b, sb]) => {
      const rankDelta = rankMatch(a, query) - rankMatch(b, query);
      if (rankDelta !== 0) return rankDelta;
      if (sa.ready !== sb.ready) return sa.ready ? -1 : 1;
      return a.localeCompare(b);
    });

  for (const [harness, stat] of entries) {
    const machineList = [...stat.machines];
    const description =
      machineList.length === 1
        ? machineList[0]
        : machineList.length > 1
          ? `${machineList.length} machines`
          : stat.ready
            ? "Available"
            : "Unavailable";
    out.push({
      id: `agent:${harness}`,
      label: `@${harness}`,
      insertText: `@${harness} `,
      description,
    });
  }
  return out;
}

function machineCandidates(
  query: string,
  targetAgent: string | undefined,
  context: CollaboratorCompletionContext,
): CollaboratorCompletionCandidate[] {
  const seen = new Map<string, { display: string; value: string; description?: string }>();
  const normalizedTarget = targetAgent && targetAgent.toLowerCase() !== "auto"
    ? targetAgent.toLowerCase()
    : undefined;

  const addMachine = (rawId: string | undefined, rawName: string | undefined, description?: string) => {
    const id = rawId?.trim() || "";
    const name = rawName?.trim() || "";
    if (!id && !name) return;
    const mentionVal = machineMentionValue(id, name) || name || id;
    const display = name || mentionVal;
    const key = mentionVal.toLowerCase();
    if (seen.has(key)) return;
    seen.set(key, {
      display,
      value: formatCompletionValue(mentionVal),
      ...(description ? { description } : {}),
    });
  };

  for (const reg of context.registrations ?? []) {
    if (reg.state !== "enabled") continue;
    const regHarness = (reg.key?.harness || reg.displayName || "").trim().toLowerCase();
    if (normalizedTarget && regHarness !== normalizedTarget) continue;
    addMachine(reg.key?.machineId, reg.machineName, reg.routingReady ? "Ready" : "Offline");
  }
  if (seen.size === 0) {
    for (const machine of context.machines ?? []) {
      addMachine(machine.id || machine.machineId, machine.displayName || machine.name);
    }
    for (const reg of context.registrations ?? []) {
      if (reg.state === "enabled") addMachine(reg.key?.machineId, reg.machineName);
    }
  }

  return [...seen.values()]
    .filter((entry) => matchesPrefix(entry.display, query) || matchesPrefix(entry.value, query))
    .sort((a, b) => rankMatch(a.display, query) - rankMatch(b.display, query) || a.display.localeCompare(b.display))
    .map((entry) => ({
      id: `machine:${entry.value.toLowerCase()}`,
      label: entry.display,
      insertText: `machine:${entry.value} `,
      ...(entry.description ? { description: entry.description } : {}),
    }));
}

function findLiveInstanceByOrdinal(
  target: { readonly agent: string; readonly ordinal?: number } | null,
  liveInstances: readonly AgentInstancePresence[] | undefined,
): AgentInstancePresence | undefined {
  if (target?.ordinal === undefined) return undefined;
  const ordinalStr = String(target.ordinal);
  return (liveInstances ?? []).find((inst) => inst.channelInstanceId?.trim() === ordinalStr);
}

function modelCandidates(
  query: string,
  target: { readonly agent: string; readonly ordinal?: number } | null,
  lineMachine: string | undefined,
  context: CollaboratorCompletionContext,
): CollaboratorCompletionCandidate[] {
  const seen = new Map<string, { value: string; description?: string }>();
  const addModel = (rawValue: string | undefined, description?: string) => {
    const value = rawValue?.trim();
    if (!value) return;
    const key = value.toLowerCase();
    if (seen.has(key)) return;
    seen.set(key, {
      value,
      ...(description && description.trim() && description.trim() !== value
        ? { description: description.trim() }
        : {}),
    });
  };

  const matchedLive = findLiveInstanceByOrdinal(target, context.liveInstances);
  for (const model of matchedLive?.models ?? []) {
    if (!model.hidden) addModel(model.model, model.displayName || model.description);
  }

  if (seen.size === 0) {
    const targetHarness = target && target.agent.toLowerCase() !== "auto"
      ? target.agent.toLowerCase()
      : undefined;
    const targetMachine = lineMachine?.trim().toLowerCase();
    for (const reg of context.registrations ?? []) {
      if (reg.state !== "enabled") continue;
      const regHarness = (reg.key?.harness || reg.displayName || "").trim().toLowerCase();
      if (targetHarness && regHarness !== targetHarness) continue;
      if (targetMachine) {
        const regMachine = machineMentionValue(reg.key?.machineId || "", reg.machineName || "").toLowerCase();
        if (regMachine !== targetMachine && reg.machineName.toLowerCase() !== targetMachine) continue;
      }
      const allowed = reg.models ?? [];
      const native = !allowed.length && reg.nativeModels === true;
      const observed = (reg.modelCatalog ?? []).filter((item) =>
        item.model && (allowed.length ? allowed.includes(item.model) : native || item.model === reg.parameterModel),
      );
      if (observed.length > 0 && (allowed.length || native)) {
        for (const item of observed) {
          const written = native ? routingModelWrittenName(item, observed) : item.model;
          const desc = item.description || item.names?.find((name) => name.trim() && name.trim() !== written);
          addModel(written, desc);
        }
      } else {
        for (const item of reg.modelCatalog ?? []) {
          if (!allowed.length || allowed.includes(item.model)) {
            addModel(item.model, item.description);
          }
        }
        for (const item of allowed) {
          addModel(item);
        }
      }
    }
  }

  return [...seen.values()]
    .filter((entry) => matchesPrefix(entry.value, query) || (entry.description ? matchesPrefix(entry.description, query) : false))
    .sort((a, b) => rankMatch(a.value, query) - rankMatch(b.value, query) || a.value.localeCompare(b.value))
    .slice(0, 12)
    .map((entry) => ({
      id: `model:${entry.value.toLowerCase()}`,
      label: entry.value,
      insertText: `model:${formatCompletionValue(entry.value)} `,
      ...(entry.description ? { description: entry.description } : {}),
    }));
}

function effortCandidates(
  query: string,
  target: { readonly agent: string; readonly ordinal?: number } | null,
  context: CollaboratorCompletionContext,
): CollaboratorCompletionCandidate[] {
  let options: readonly { readonly value: string; readonly description?: string }[] = DEFAULT_EFFORT_OPTIONS;
  const matchedLive = findLiveInstanceByOrdinal(target, context.liveInstances);
  if (matchedLive) {
    const liveOptions = instanceEffortOptions(matchedLive);
    if (liveOptions.length > 0) {
      options = liveOptions.map((opt) => ({ value: opt.effort, description: opt.description }));
    }
  }
  return options
    .filter((entry) => matchesPrefix(entry.value, query))
    .map((entry) => ({
      id: `effort:${entry.value}`,
      label: entry.value,
      insertText: `effort:${entry.value} `,
      ...(entry.description ? { description: entry.description } : {}),
    }));
}

/**
 * Pure cursor-aware autocomplete resolver for Collaborator Declaration lines.
 * Triggers only when the user is actively typing a `@harness`, `machine:`,
 * `model:`, `effort:`, or unused field key prefix so ordinary line breaks and
 * `⌘↵` commits are never hijacked.
 */
export function resolveCollaboratorCompletion(
  text: string,
  cursor: number,
  context: CollaboratorCompletionContext,
): CollaboratorCompletionResult | null {
  const safeCursor = Math.max(0, Math.min(cursor, text.length));
  const lineStart = text.lastIndexOf("\n", Math.max(0, safeCursor - 1)) + 1;
  const lineEndIdx = text.indexOf("\n", safeCursor);
  const fullLine = text.slice(lineStart, lineEndIdx === -1 ? text.length : lineEndIdx);
  const cursorInLine = safeCursor - lineStart;
  const linePrefix = fullLine.slice(0, cursorInLine);
  if (linePrefix.trimStart().startsWith("#")) return null;
  if (/\s$/u.test(linePrefix)) return null;

  const { tokens: prefixTokens, inQuote } = tokenizeLinePrefix(linePrefix);
  if (prefixTokens.length === 0 || inQuote) return null;

  const active = prefixTokens[prefixTokens.length - 1]!;
  const { tokens: fullTokens } = tokenizeLinePrefix(fullLine);
  const fullActive = fullTokens[prefixTokens.length - 1];
  const replaceStart = lineStart + active.start;
  const replaceEnd = fullActive && fullActive.start === active.start
    ? Math.max(safeCursor, lineStart + fullActive.end)
    : safeCursor;

  if (prefixTokens.length === 1) {
    if (!active.raw.startsWith("@")) return null;
    if (active.raw.includes(":")) return null;
    const candidates = agentCandidates(active.raw.slice(1).toLowerCase(), context);
    return candidates.length > 0
      ? { kind: "agent", replaceStart, replaceEnd, candidates }
      : null;
  }

  const lineTarget = parseSlotToken(prefixTokens[0]!.raw);
  if (!lineTarget) return null;

  const usedFields = new Set<string>();
  let lineMachine: string | undefined;
  const activeIdx = prefixTokens.length - 1;
  for (let i = 1; i < fullTokens.length; i += 1) {
    if (i === activeIdx) continue;
    const raw = fullTokens[i]!.raw;
    const colon = raw.indexOf(":");
    if (colon <= 0) continue;
    const key = raw.slice(0, colon).toLowerCase();
    usedFields.add(key);
    if (key === "machine") {
      lineMachine = raw.slice(colon + 1).replace(/^"|"$/gu, "");
    }
  }

  const colonIdx = active.raw.indexOf(":");
  if (colonIdx > 0) {
    const field = active.raw.slice(0, colonIdx).toLowerCase();
    const query = active.raw.slice(colonIdx + 1).replace(/^"/u, "").toLowerCase();
    if (field === "machine") {
      const candidates = machineCandidates(query, lineTarget.agent, context);
      return candidates.length > 0
        ? { kind: "machine", replaceStart, replaceEnd, candidates }
        : null;
    }
    if (field === "model") {
      const candidates = modelCandidates(query, lineTarget, lineMachine, context);
      return candidates.length > 0
        ? { kind: "model", replaceStart, replaceEnd, candidates }
        : null;
    }
    if (field === "effort") {
      const candidates = effortCandidates(query, lineTarget, context);
      return candidates.length > 0
        ? { kind: "effort", replaceStart, replaceEnd, candidates }
        : null;
    }
    return null;
  }

  const fieldQuery = active.raw.toLowerCase();
  if (!/^[a-z]+$/u.test(fieldQuery)) return null;
  const candidates: CollaboratorCompletionCandidate[] = COLLABORATOR_DECLARATION_FIELDS
    .filter((field) => !usedFields.has(field) && field.startsWith(fieldQuery))
    .map((field) =>
      field === "goal"
        ? {
            id: "field:goal",
            label: "goal:\"\"",
            insertText: "goal:\"\"",
            cursorOffset: -1,
            description: FIELD_DESCRIPTIONS.goal,
          }
        : {
            id: `field:${field}`,
            label: `${field}:`,
            insertText: `${field}:`,
            description: FIELD_DESCRIPTIONS[field],
          },
    );
  return candidates.length > 0
    ? { kind: "field", replaceStart, replaceEnd, candidates }
    : null;
}

/** Applies a chosen candidate into `text` and returns the next text + caret position. */
export function applyCollaboratorCompletion(
  text: string,
  completion: CollaboratorCompletionResult,
  candidate: CollaboratorCompletionCandidate,
): { readonly value: string; readonly cursor: number } {
  const before = text.slice(0, completion.replaceStart);
  const after = text.slice(completion.replaceEnd);
  const insertText =
    after.startsWith(" ") && candidate.insertText.endsWith(" ")
      ? candidate.insertText.slice(0, -1)
      : candidate.insertText;
  const value = `${before}${insertText}${after}`;
  const cursor = before.length + insertText.length + (candidate.cursorOffset ?? 0);
  return { value, cursor: Math.max(0, Math.min(cursor, value.length)) };
}
