import { INTERACTION_CONDITION_FIELDS_SOURCE, INTERACTION_LAUNCH_FIELDS, MESSAGE_INTERACTION_LIMITS, matchInteractionGrammar } from "./message-interaction-grammar.js";
import { isHarnessParameterId, parseHarnessParameterValues } from "./harness-parameters.js";
import { agentPresetForLauncher } from "./agent-presets.js";
import { createInstanceMentionScanner, isAbsoluteLocalPath, repoSummonReference } from "./agent-mention.js";
import { filterOperationalMentions } from "./operational-mention-context.js";
import { hasControlCharacter } from "./field-validation.js";
import { APP_CONNECTOR_PROVIDER_MANIFESTS } from "./app-connector-manifests.js";

export type AutoLaunchField = "repo" | "pwd" | "machine" | "model" | "effort" | "harness" | "launch" | "parameters" | "goal";
export const AUTO_LAUNCH_FIELDS = INTERACTION_LAUNCH_FIELDS as readonly AutoLaunchField[];
export type AutoLaunchTags = Partial<Record<AutoLaunchField, string>>;
export const RETIRED_AGENT_LAUNCH_NOTICE = "The :new and :once launch suffixes are retired. Address the Agent with @auto repo:owner/repo.";

const MACHINE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
const UNNAMED_MACHINE = "Registered machine";

/** The field already says `machine:`; keep a UUID identity fully scoped. */
export function machineLaunchTagValue(machineId: string): string {
  const value = machineId.startsWith("machine:") ? machineId.slice("machine:".length) : "";
  return MACHINE_UUID.test(value) ? value : machineId;
}

/** What a person writes after `machine:`. The owner's Machine name replaces the UUID. */
export function machineMentionValue(machineId: string, machineName: string): string {
  const name = machineName.trim();
  if (!name || name === UNNAMED_MACHINE || name.length > 160 || MACHINE_UUID.test(name) ||
      hasControlCharacter(name)) return machineId;
  return name;
}

/** A written machine tag selects that machine by its id or by its owner's name for it, never a hostname. */
export function machineTagSelects(tag: string, machineId: string, machineName?: string): boolean {
  if (tag === machineId) return true;
  const name = machineName?.trim();
  return !!name && name !== UNNAMED_MACHINE && tag === name;
}

const CONNECTOR_IDS: ReadonlySet<string> = new Set(APP_CONNECTOR_PROVIDER_MANIFESTS.map(manifest => manifest.id));

/**
 * Detection only: legacy launch text must never become an executable fallback.
 * An app connector command whose target is `new` (`@google:create_doc:new <title>`)
 * is not an Agent launch.
 */
export function hasRetiredAgentLaunchMention(body: string): boolean {
  const mentions = [...body.matchAll(createInstanceMentionScanner())]
    .filter(match => !CONNECTOR_IDS.has(match[1]!.split(":")[0]!.toLowerCase())).map(match => {
    const text = `@${match[1]}`;
    const start = match.index! + match[0].length - text.length;
    return { start, end: start + text.length };
  });
  return filterOperationalMentions(body, mentions).length > 0;
}
/** Where one condition sits in the body, so a reader can highlight the author's own text. */
export interface AutoLaunchCondition {
  field: AutoLaunchField;
  start: number;
  end: number;
  /** Offset of the character after the field's colon; the value runs to `end`. */
  valueStart: number;
}
export interface AutoLaunchMention {
  start: number;
  end: number;
  text: string;
  tags: AutoLaunchTags;
  conditions: AutoLaunchCondition[];
  error?: string;
}

/**
 * The portable text of an invocation, in the grammar the rest of `@` uses.
 *
 * Conditions are `key:value` words after the mention, because a colon is
 * already this grammar's separator (`:once`, `:1:reborn`). A value carrying
 * whitespace is quoted the way a workspace tail is — doubled quotes, not
 * backslash escapes — so one convention covers both.
 */
export function formatAutoLaunchMention(tags: AutoLaunchTags, directHarness = false): string {
  const harness = directHarness && tags.harness ? agentPresetForLauncher(tags.harness)?.id : undefined;
  return AUTO_LAUNCH_FIELDS.reduce((text, key) => {
    if (key === "harness" && harness) return text;
    if (key === "parameters" && tags.parameters) {
      return Object.entries(launchHarnessParameters(tags)).reduce((result, [id, value]) =>
        `${result} param.${id}:${/[\s"]/u.test(value) ? `"${value.replaceAll('"', '""')}"` : value}`, text);
    }
    const value = key === "machine" && tags.machine !== undefined
      ? machineLaunchTagValue(tags.machine) : tags[key];
    return value === undefined ? text
      : `${text} ${key}:${/[\s"]/u.test(value) ? `"${value.replaceAll('"', '""')}"` : value}`;
  }, harness ? `@${harness}` : "@auto");
}

/**
 * The portable text of a handoff: `@<source>:<n>:handoff:@<successor> [conditions]`.
 * With `conditionFirst` and no explicit harness, writes `@<source>:<n>:handoff:@<field>:<value>`
 * instead of `@auto <field>:<value>`.
 */
export function formatHandoffMention(sourceAddress: string, tags: AutoLaunchTags, conditionFirst = false): string {
  const source = sourceAddress.trim().replace(/^[@＠]/u, "");
  const successor = formatAutoLaunchMention(tags, true);
  const target = conditionFirst && !tags.harness && successor.startsWith("@auto ")
    ? `@${successor.slice("@auto ".length)}`
    : successor;
  return `@${source}:handoff:${target}`;
}

function conditionValue(source: string): string {
  if (source.startsWith('"')) {
    return source.slice(1, -1).replaceAll('""', '"').replaceAll('\\"', '"');
  }
  if (source.startsWith("'")) {
    return source.slice(1, -1).replaceAll("\\'", "'");
  }
  return source;
}

/** Cross-field rules stay here so both the current and the legacy grammar fail closed alike. */
function validateTags(tags: AutoLaunchTags): void {
  for (const [key, value] of Object.entries(tags) as [AutoLaunchField, string][]) {
    if (!value.trim() || value.length > (key === "pwd" || key === "repo" || key === "parameters" || key === "goal" ? 4000 : 160) ||
        hasControlCharacter(value)) throw new Error("Invalid launch parameter value.");
  }
  if (tags.parameters) launchHarnessParameters(tags);
  if (tags.repo && tags.pwd) throw new Error("Choose either a repository or a directory.");
  if (tags.repo) {
    const repo = repoSummonReference(tags.repo);
    if (!repo || repo !== tags.repo) throw new Error("Use a canonical repository reference without credentials.");
  }
  if (tags.pwd && !isAbsoluteLocalPath(tags.pwd)) throw new Error("Choose a registered absolute directory.");
  if (tags.machine && MACHINE_UUID.test(tags.machine)) {
    tags.machine = `machine:${tags.machine.toLowerCase()}`;
  }
  if (tags.harness) {
    const preset = agentPresetForLauncher(tags.harness);
    if (!preset) throw new Error("Unknown harness.");
    tags.harness = preset.id;
  }
  if (tags.launch && tags.launch !== "force") throw new Error("Launch must be force.");
}

const PREVIEW_LAUNCH_FIELDS: ReadonlySet<string> = new Set([
  "repo", "pwd", "machine", "model", "effort", "harness", "parameters", "goal",
]);

/** Validate untrusted JSON launch tags using the same rules as message mentions. */
export function parseAutoLaunchTags(value: unknown): AutoLaunchTags {
  if (value === undefined) return {};
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Launch tags must be an object.");
  }
  const tags: AutoLaunchTags = {};
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (raw === undefined) continue;
    if (!PREVIEW_LAUNCH_FIELDS.has(key) || typeof raw !== "string") {
      throw new Error("Invalid launch parameter value.");
    }
    tags[key as AutoLaunchField] = raw;
  }
  validateTags(tags);
  return tags;
}

/**
 * The break between conditions. One class, shared by every check below.
 *
 * A second, narrower space list is how a field stops being a condition: the
 * parser ends the mention, and the reader then draws that field as prose.
 * Horizontal spaces count, including the ones an IME inserts that still look
 * like a space. A newline does not: message prose may start on the next line.
 */
const CONDITION_BREAK = "[\\t\\p{Zs}]";
const CONDITION_FIELDS = INTERACTION_CONDITION_FIELDS_SOURCE;
const QUOTED_DOUBLE = '"(?:[^"\\\\]|""|\\\\"|\\\\)*"';
const QUOTED_SINGLE = "'(?:[^'\\\\]|\\\\'|\\\\)*'";
const CONDITION = new RegExp(
  `^${CONDITION_BREAK}+(${CONDITION_FIELDS}):(${QUOTED_DOUBLE}|${QUOTED_SINGLE}|[^\\s"'()]+)(?=[\\s()]|$)`, "u");
const BROKEN_CONDITION = new RegExp(`^${CONDITION_BREAK}+(?:${CONDITION_FIELDS}|param\\.[^\\s:]*):`, "u");
const RETIRED_MODE = new RegExp(`^${CONDITION_BREAK}+(?:mode|oneshot):`, "u");
const PAREN_FIRST_FIELD = new RegExp(
  `^\\(\\s*(?:~?(?:${CONDITION_FIELDS}|param\\.[^\\s:=,)]*)\\s*[:=]|(?:mode|oneshot)\\s*:)`, "u");
const PAREN_KNOWN_FIELD = new RegExp(`^(?:${CONDITION_FIELDS})$`, "u");

function assignConditionField(
  rawKey: string,
  rawValue: string,
  start: number,
  end: number,
  valueStart: number,
  tags: AutoLaunchTags,
  conditions: AutoLaunchCondition[],
): string | undefined {
  if (rawKey === "mode" || rawKey === "oneshot") {
    return "This lifecycle option was removed. A launched Agent stays available for follow-up messages.";
  }
  if (!PAREN_KNOWN_FIELD.test(rawKey)) {
    return rawKey.startsWith("param.") ? "Invalid harness parameter." : "Invalid launch parameter value.";
  }
  const parameter = rawKey.startsWith("param.") ? rawKey.slice(6) : rawKey === "fast" ? "fast" : undefined;
  const field = parameter ? "parameters" : rawKey as AutoLaunchField;
  let selectedParameters: Record<string, string>;
  try { selectedParameters = tags.parameters ? launchHarnessParameters(tags) : {}; }
  catch { return "Invalid harness parameters."; }
  if (parameter && !isHarnessParameterId(parameter)) return "Invalid harness parameter.";
  if (parameter ? Object.hasOwn(selectedParameters, parameter) : Object.hasOwn(tags, field)) {
    return "Each launch parameter can appear only once.";
  }
  const decoded = conditionValue(rawValue);
  if (parameter) tags.parameters = JSON.stringify({ ...selectedParameters, [parameter]: decoded });
  else tags[field] = decoded;
  conditions.push({ field, start, end, valueStart });
  return undefined;
}

/**
 * Parses compact unified parenthesized attributes right after a mention:
 * `@claude(repo:owner/repo, model:opus, effort:high, goal:"fix bug")`
 * (also accepts legacy Norn `~repo="owner/repo"` inside parentheses).
 * Returns `undefined` when `(` does not begin a recognized attribute list
 * so natural parentheticals like `@claude(看这里)` remain ordinary prose.
 */
function parseParenthesizedConditions(
  body: string,
  from: number,
  tags: AutoLaunchTags,
  conditions: AutoLaunchCondition[],
): { end: number; error?: string } | undefined {
  if (body[from] !== "(" || !PAREN_FIRST_FIELD.test(body.slice(from))) return undefined;
  const len = body.length;
  let index = from + 1;
  while (index < len) {
    while (index < len && /[\s,]/u.test(body[index]!)) index += 1;
    if (index >= len) {
      return { end: len, error: "Unclosed parenthesized launch attributes." };
    }
    if (body[index] === ")") {
      return { end: index + 1 };
    }
    const entryStart = index;
    const isTilde = body[index] === "~";
    if (isTilde) index += 1;
    const keyStart = index;
    while (index < len && /[A-Za-z0-9_.-]/u.test(body[index]!)) index += 1;
    const rawKey = body.slice(keyStart, index);
    if (!rawKey) {
      return { end: index, error: "Invalid launch parameter value." };
    }
    const sep = body[index];
    if (sep !== ":" && !(isTilde && sep === "=")) {
      return { end: index, error: "Invalid launch parameter value." };
    }
    index += 1;
    while (index < len && /[\t\p{Zs}]/u.test(body[index]!)) index += 1;
    const valueStart = index;
    if (index >= len || body[index] === ")" || body[index] === ",") {
      return { end: index, error: "Invalid launch parameter value." };
    }
    let rawValue = "";
    const quote = body[index];
    if (quote === '"' || quote === "'") {
      index += 1;
      let closed = false;
      while (index < len) {
        const ch = body[index]!;
        if (ch === "\\" && index + 1 < len && (body[index + 1] === quote || body[index + 1] === "\\")) {
          index += 2;
          continue;
        }
        if (quote === '"' && ch === '"' && body[index + 1] === '"') {
          index += 2;
          continue;
        }
        if (ch === quote) {
          index += 1;
          closed = true;
          break;
        }
        index += 1;
      }
      if (!closed) {
        return { end: index, error: "Invalid launch parameter value." };
      }
      rawValue = body.slice(valueStart, index);
    } else {
      while (index < len && !/[\s,)"']/u.test(body[index]!)) index += 1;
      rawValue = body.slice(valueStart, index);
    }
    const entryEnd = index;
    if (!rawValue) {
      return { end: entryEnd, error: "Invalid launch parameter value." };
    }
    const assignError = assignConditionField(rawKey, rawValue, entryStart, entryEnd, valueStart, tags, conditions);
    if (assignError) return { end: entryEnd, error: assignError };
    while (index < len && /\s/u.test(body[index]!)) index += 1;
    if (index < len && body[index] === ",") {
      index += 1;
    } else if (index < len && body[index] !== ")") {
      // Allow whitespace-separated attributes inside parens too, e.g. `@claude(model:opus effort:high)`.
      if (!/(?:~?[A-Za-z])/u.test(body[index]!)) {
        return { end: index, error: "Invalid launch parameter value." };
      }
    }
  }
  return { end: len, error: "Unclosed parenthesized launch attributes." };
}

/**
 * Read the `key:value` words (or unified parenthesized `(key:value, ...)`)
 * that follow a mention.
 *
 * Conditions stop at the first word that is not a condition, so an unknown key
 * is ordinary prose rather than an error. A repeated or conflicting field is
 * still refused: those are a launch the author did not unambiguously ask for.
 */
export function parseLaunchConditions(body: string, from: number): Omit<AutoLaunchMention, "start" | "text"> {
  const tags: AutoLaunchTags = {};
  const conditions: AutoLaunchCondition[] = [];
  let end = from;
  const paren = parseParenthesizedConditions(body, end, tags, conditions);
  if (paren) {
    end = paren.end;
    if (paren.error) return { end, tags, conditions, error: paren.error };
  }
  for (let match = CONDITION.exec(body.slice(end)); match; match = CONDITION.exec(body.slice(end))) {
    const start = end + match[0].length - match[1]!.length - match[2]!.length - 1;
    const itemEnd = end + match[0].length;
    const err = assignConditionField(
      match[1]!,
      match[2]!,
      start,
      itemEnd,
      start + match[1]!.length + 1,
      tags,
      conditions,
    );
    if (err) return { end, tags, conditions, error: err };
    end = itemEnd;
  }
  if (BROKEN_CONDITION.test(body.slice(end))) {
    return { end, tags, conditions, error: "Invalid launch parameter value." };
  }
  if (RETIRED_MODE.test(body.slice(end))) {
    return { end, tags, conditions, error: "This lifecycle option was removed. A launched Agent stays available for follow-up messages." };
  }
  try { validateTags(tags); }
  catch (failure) { return { end, tags, conditions, error: (failure as Error).message }; }
  return { end, tags, conditions };
}

/** `@machine:Laptop`: a condition written as the summon's first word. */
const CONDITION_SUMMON = new RegExp(`(?:^|[\\s([{])[@＠](?=(?:${CONDITION_FIELDS}):)`, "gu");
const CONDITION_SUMMON_TEXT = new RegExp(`^[@＠](?:${CONDITION_FIELDS}):`, "u");

/** Whether a summon's text starts with a condition rather than an address. */
export function isConditionSummonText(text: string): boolean {
  return CONDITION_SUMMON_TEXT.test(text);
}

/** Whether a summon lets Jev choose the harness: `@auto …` or `@machine:…`. */
export function isAutoLaunchSummonText(text: string): boolean {
  return /^[@＠]auto(?![a-zA-Z0-9_-])/iu.test(text) || isConditionSummonText(text);
}

/**
 * The conditions of a summon that opens with one, `@machine:Laptop repo:a/b`:
 * an Auto summon whose `@` is also its first condition's start. Read as if the
 * `@` were the space before a condition, so offsets stay the body's own.
 */
export function parseConditionSummon(body: string, at: number): Omit<AutoLaunchMention, "start" | "text"> | undefined {
  if (!isConditionSummonText(body.slice(at))) return undefined;
  const synthetic = `${body.slice(0, at)} ${body.slice(at + 1)}`;
  const firstMatch = CONDITION.exec(synthetic.slice(at));
  if (!firstMatch) return undefined;
  const firstEnd = at + firstMatch[0].length;
  const tags: AutoLaunchTags = {};
  const conditions: AutoLaunchCondition[] = [];
  const start = at + firstMatch[0].length - firstMatch[1]!.length - firstMatch[2]!.length - 1;
  const firstErr = assignConditionField(
    firstMatch[1]!,
    firstMatch[2]!,
    start,
    firstEnd,
    start + firstMatch[1]!.length + 1,
    tags,
    conditions,
  );
  if (firstErr) return { end: firstEnd, tags, conditions, error: firstErr };
  // Support `@machine:Laptop(model:opus, effort:high)` as well as `@machine:Laptop model:opus`.
  const rest = parseLaunchConditions(body, firstEnd);
  const mergedTags: AutoLaunchTags = { ...tags };
  const mergedConditions = [...conditions];
  let mergedError = rest.error;
  for (const cond of rest.conditions) {
    if (cond.field === "parameters") {
      const prevParams = mergedTags.parameters ? launchHarnessParameters(mergedTags) : {};
      const nextParams = rest.tags.parameters ? launchHarnessParameters(rest.tags) : {};
      for (const key of Object.keys(nextParams)) {
        if (Object.hasOwn(prevParams, key)) {
          mergedError ??= "Each launch parameter can appear only once.";
        }
      }
      mergedTags.parameters = JSON.stringify({ ...prevParams, ...nextParams });
    } else if (Object.hasOwn(mergedTags, cond.field)) {
      mergedError ??= "Each launch parameter can appear only once.";
    } else {
      mergedTags[cond.field] = rest.tags[cond.field];
    }
    mergedConditions.push(cond);
  }
  if (!mergedError) {
    try { validateTags(mergedTags); }
    catch (failure) { mergedError = (failure as Error).message; }
  }
  return {
    end: rest.end,
    tags: mergedTags,
    conditions: mergedConditions,
    ...(mergedError ? { error: mergedError } : {}),
  };
}

/** Shared Auto/direct-runtime grammar. The exported name remains compatible
 * with existing consumers; malformed conditions never relax a launch. */
export function parseAutoLaunchMentions(body: string): AutoLaunchMention[] {
  const mentions: AutoLaunchMention[] = [];
  /* `@auto[…]` was the shipped spelling and is no longer a mention at all: the
     lookahead refuses the bracket, so such a body reads as the prose it looks
     like and starts nothing. */
  const starts = [
    ...matchInteractionGrammar("launch.address.v1", body).map(match => ({ start: match.start, name: match.arguments.name! })),
    ...(body.length > MESSAGE_INTERACTION_LIMITS.bodyLength ? [] : [...body.matchAll(CONDITION_SUMMON)]
      .map(match => ({ start: match.index! + match[0].length - 1, name: undefined }))),
  ].sort((left, right) => left.start - right.start);
  let consumedUntil = 0;
  for (const { start, name } of starts) {
    if (start < consumedUntil) continue;
    let parsed: Omit<AutoLaunchMention, "start" | "text"> | undefined;
    if (name === undefined) parsed = parseConditionSummon(body, start);
    else {
      const harness = name.toLowerCase() === "auto" ? undefined : agentPresetForLauncher(name)?.id;
      if (name.toLowerCase() !== "auto" && !harness) continue;
      parsed = parseLaunchConditions(body, start + name.length + 1);
      if (harness) {
        if (parsed.tags.harness && parsed.tags.harness !== harness) {
          parsed.error = "The harness condition conflicts with the addressed Agent.";
        }
        parsed.tags.harness = harness;
      }
    }
    if (!parsed) continue;
    mentions.push({ start, text: body.slice(start, parsed.end), ...parsed });
    consumedUntil = parsed.end;
  }
  return filterOperationalMentions(body, mentions);
}

/** Parsed configuration choices, transported separately from task prompt text. */
export function launchHarnessParameters(tags: AutoLaunchTags): Record<string, string> {
  return tags.parameters ? parseHarnessParameterValues(JSON.parse(tags.parameters)) : {};
}
