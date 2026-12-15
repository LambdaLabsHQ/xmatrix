import { utf8ByteLength } from "./hex.js";
import { canonicalRegistrationHarness, parseSpaceAgentRegistrationKey,
  type SpaceAgentRegistrationKey } from "./agent-registration.js";
import { filterOperationalMentions, isOperationalMentionSpan, operationalMentionContext,
  type NonOperationalMentionRange, type OperationalMentionContext } from "./operational-mention-context.js";
import { createInstanceMentionScanner } from "./agent-mention.js";
import { hasReuseSugarSuffix, isAutoLaunchSummonText, isConditionSummonText, parseAutoLaunchMentions, parseConditionSummon,
  parseLaunchConditions } from "./agent-auto-mention.js";

function summonHeadEnd(mention: { start: number; end: number; text: string; conditions: readonly { end: number }[] }): number {
  if (isConditionSummonText(mention.text)) return mention.conditions[0]?.end ?? mention.end;
  const match = /^[@＠][a-zA-Z](?:[a-zA-Z0-9_-]{0,78}[a-zA-Z0-9-])?\??/u.exec(mention.text);
  return match ? mention.start + match[0].length : mention.end;
}

/** A capability invocation and an explicitly selected location are different
 * intents. Neither a display name nor possession of a key grants access. */
export type AgentInvocationTarget =
  | { kind: "capability"; harness: string }
  | { kind: "registration"; key: SpaceAgentRegistrationKey }
  /** `@auto`: any registration, narrowed only by its launch conditions. Only
      derived from text in a composite Space; a composer never sends it. */
  | { kind: "auto" };

export interface AgentInvocationSelection {
  /** UTF-16 offsets into the original, unmodified message body. */
  start: number;
  end: number;
  text: string;
  target: AgentInvocationTarget;
}

export interface AgentInvocationSelections {
  schemaVersion: 1;
  sourceRevision: number;
  sourceBodyHash: string;
  selections: AgentInvocationSelection[];
}

function record(value: unknown, fields: readonly string[]): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value) ||
      Object.keys(value).some(key => !fields.includes(key))) throw new Error("Invalid invocation selection fields");
  return value as Record<string, unknown>;
}

function target(value: unknown, spaceId: string): AgentInvocationTarget {
  const row = record(value, ["kind", "harness", "key"]);
  if (row.kind === "capability" && row.key === undefined) {
    return { kind: "capability", harness: canonicalRegistrationHarness(row.harness) };
  }
  if (row.kind === "auto" && row.harness === undefined && row.key === undefined) return { kind: "auto" };
  if (row.kind === "registration" && row.harness === undefined) {
    const key = parseSpaceAgentRegistrationKey(row.key);
    if (key.spaceId !== spaceId) throw new Error("Invocation selection belongs to another Space");
    return { kind: "registration", key };
  }
  throw new Error("Invalid invocation target intent");
}

function selectionText(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 4_000) return false;
  if (/^[@＠][^\s@＠]+$/u.test(value)) return true;
  // Condition-first summons with quoted values (`@machine:"My Mac"`, `@pwd:"/my work"`)
  // may contain spaces. Validate via the shared condition-summon grammar.
  if (isConditionSummonText(value)) {
    const parsed = parseConditionSummon(value, 0);
    if (parsed && parsed.conditions.length === 1 && parsed.end === value.length) return true;
  }
  // Quoted registered directories may contain spaces. Use the shared grammar
  // instead of independently reinterpreting escaping or workspace delimiters.
  const matches = [...value.matchAll(createInstanceMentionScanner())];
  return matches.length === 1 && matches[0]!.index === 0 &&
    matches[0]![0] === value && matches[0]![1] === value.slice(1);
}

/** The context of a selected token can change even when its text does not.
 * Shared by draft tracking and strict envelope validation; this grants no target authority. */
export function isOperationalInvocationSpan(body: string, start: number, end: number,
  ranges?: readonly NonOperationalMentionRange[],
  context?: OperationalMentionContext): boolean {
  if (context) return isOperationalMentionSpan(body, start, end, context);
  if (ranges) return filterOperationalMentions(body, [{ start, end }], ranges).length === 1;
  return isOperationalMentionSpan(body, start, end);
}

/**
 * Whether one selection's offsets and mention text are wire-ready for `body`.
 * Composer send and envelope building use this before hashing so a retired or
 * mistyped pick never reaches fail-closed parse as a client defect.
 */
export function agentInvocationSelectionWireOk(body: string, selection: {
  start: number; end: number; text: string;
}, ranges?: readonly NonOperationalMentionRange[],
context?: OperationalMentionContext): boolean {
  return Number.isSafeInteger(selection.start) && Number.isSafeInteger(selection.end) &&
    selection.start >= 0 && selection.end > selection.start && selection.end <= body.length &&
    selectionText(selection.text) && body.slice(selection.start, selection.end) === selection.text &&
    isOperationalInvocationSpan(body, selection.start, selection.end, ranges, context);
}

/** The server supplies the authoritative body hash/revision, not values copied
 * from this envelope. Authorization and concrete invocation syntax are checked
 * by the message/launch authority after parsing. Stale selections never fall
 * back to resolving their visible label. */
export function parseAgentInvocationSelections(value: unknown, source: {
  spaceId: string; body: string; bodyHash: string; revision: number;
}): AgentInvocationSelections {
  const row = record(value, ["schemaVersion", "sourceRevision", "sourceBodyHash", "selections"]);
  if (row.schemaVersion !== 1 || !Number.isSafeInteger(source.revision) || source.revision < 1 ||
      row.sourceRevision !== source.revision || !/^[a-f0-9]{64}$/u.test(source.bodyHash) ||
      row.sourceBodyHash !== source.bodyHash || !Array.isArray(row.selections) ||
      row.selections.length > 32 || utf8ByteLength(source.body) > 64 * 1024) {
    throw new Error("Invalid or stale invocation selections");
  }
  const context = operationalMentionContext(source.body);
  let previousEnd = 0;
  const selections = row.selections.map(value => {
    const item = record(value, ["start", "end", "text", "target"]);
    const start = item.start;
    const end = item.end;
    const text = item.text;
    if (typeof start !== "number" || typeof end !== "number" || typeof text !== "string" ||
        start < previousEnd ||
        !agentInvocationSelectionWireOk(source.body, { start, end, text }, undefined, context)) {
      throw new Error("Invalid invocation selection span");
    }
    previousEnd = end;
    return { start, end, text, target: target(item.target, source.spaceId) };
  });
  return { schemaVersion: 1, sourceRevision: source.revision, sourceBodyHash: source.bodyHash, selections };
}

/**
 * Selections for a message that carries none, derived from its committed body:
 * every operational harness shout (`@codex`) becomes a capability selection and
 * every `@auto` an auto selection. Used only in a Space whose Agents are composite
 * registrations, so text from the CLI, Agents and automations reaches the same
 * launch path as a composer selection. Deterministic, so recomputing it from
 * the stored body is the same evidence the composer would have sent.
 */
export function deriveHarnessInvocationSelections(source: {
  spaceId: string; body: string; bodyHash: string; revision: number;
}, createTargets: ReadonlyMap<string, AgentInvocationTarget> = new Map()): AgentInvocationSelections {
  // The body is parsed as Markdown only when some mention needs its context.
  let context: OperationalMentionContext | undefined;
  const envelope = (selections: unknown[]) => ({ schemaVersion: 1, sourceRevision: source.revision,
    sourceBodyHash: source.bodyHash, selections });
  // Derive both harness shouts and `@auto` / condition-first summons from the
  // full condition-consuming parse so `@name` tokens inside quoted condition
  // values (e.g. `@auto goal:"先请 @codex 看看"`, `@machine:"请 @claude 查看"`)
  // are never emitted as separate or overlapping invocation selections.
  const parsedLaunches = parseAutoLaunchMentions(source.body);
  const launchSelections = parsedLaunches.flatMap(mention => {
    const headEnd = summonHeadEnd(mention);
    if (isAutoLaunchSummonText(mention.text)) {
      return [{ start: mention.start, end: headEnd, target: { kind: "auto" } as AgentInvocationTarget }];
    }
    if (mention.tags.harness) {
      return [{ start: mention.start, end: headEnd, target: { kind: "capability", harness: mention.tags.harness } as AgentInvocationTarget }];
    }
    return [];
  });
  // `@name:new` / `@name:once`: the caller resolved each name in this Space;
  // an unresolved name stays text. Exclude spans inside already-consumed launch conditions.
  const creates = createInstanceMentions(source.body).flatMap(mention => {
    if (parsedLaunches.some(launch => mention.start >= launch.start && mention.start < launch.end)) return [];
    const target = createTargets.get(mention.name.toLowerCase());
    return target ? [{ start: mention.start, end: mention.end, target }] : [];
  });
  const selections = [...launchSelections, ...creates]
    .filter(mention => isOperationalMentionSpan(source.body, mention.start, mention.end, context ??= operationalMentionContext(source.body)))
    .sort((left, right) => left.start - right.start)
    .map(mention => ({ start: mention.start, end: mention.end, text: source.body.slice(mention.start, mention.end),
      target: mention.target }))
    // A shout the composer could not have bound (odd delimiters) stays text.
    .filter(selection => {
      try { parseAgentInvocationSelections(envelope([selection]), source); return true; }
      catch { return false; }
    })
    .slice(0, 32);
  return parseAgentInvocationSelections(envelope(selections), source);
}

/** The summons a message writes, each through its last condition: harness shouts,
 * `@auto` and condition summons. Each starts an Agent only when its send asks to
 * launch (`xmatrix send --launch`, the web composer). */
export function summonMentions(body: string): Array<{ start: number; end: number; text: string }> {
  return parseAutoLaunchMentions(body).map(mention => ({
    start: mention.start,
    end: mention.end,
    text: mention.text,
  }));
}

/** Create-instance mentions (`@name:new[:workspace]`, `@name:once`) with the
 * addressed name, for a caller that resolves names in its Space. */
export function createInstanceMentions(body: string): Array<{ start: number; end: number; name: string }> {
  return [...body.matchAll(createInstanceMentionScanner())].flatMap(match => {
    const text = match[1]!;
    const start = (match.index ?? 0) + match[0].length - text.length - 1;
    const name = /^([^:]+):/u.exec(text)?.[1];
    return name ? [{ start, end: start + text.length + 1, name }] : [];
  });
}

/**
 * The launch conditions a selection carries: tags written after it. Retired
 * `:new` / `:once` create-instance suffixes fail closed here the same way
 * `hasRetiredAgentLaunchMention` refuses them before dispatch — never as a
 * silent workspace carrier. A contradiction is an error, never a silent choice.
 */
export function selectionLaunchConditions(body: string, selection: { start: number; end: number; text: string }):
  ReturnType<typeof parseLaunchConditions> {
  // `@machine:Laptop`'s selection is its first condition; the rest follow it.
  const options = (isConditionSummonText(selection.text) ? parseConditionSummon(body, selection.start) : undefined) ??
    parseLaunchConditions(body, selection.end);
  const withSugar = (() => {
    if (!hasReuseSugarSuffix(selection.text)) return options;
    if (options.tags.reuse !== undefined) {
      return { ...options, tags: { ...options.tags }, error: options.error ?? "Each launch parameter can appear only once." };
    }
    return { ...options, tags: { ...options.tags, reuse: "idle" } };
  })();
  const create = /^[@＠][^:\s]+:(new|once)!?(?::([\s\S]+))?$/iu.exec(selection.text);
  if (!create || withSugar.error) return withSugar;
  return { ...withSugar, tags: { ...withSugar.tags },
    error: "This launch suffix was retired. Address the Agent without a lifecycle option." };
}
