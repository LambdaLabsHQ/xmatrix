import {
  assignConditionFieldJson,
  autoLaunchSummonPrefixLen,
  checkTrailingConditionError,
  formatAutoLaunchMentionJson,
  formatHandoffMentionJson,
  hasReuseSugarSuffix as mbtHasReuseSugarSuffix,
  isConditionSummonText as mbtIsConditionSummonText,
  launchReusePolicy as mbtLaunchReusePolicy,
  machineLaunchTagValue as mbtMachineLaunchTagValue,
  machineMentionValue as mbtMachineMentionValue,
  machineTagSelects as mbtMachineTagSelects,
  parseAutoLaunchTagsJson,
  validateAutoLaunchTagsJson,
} from "#mbt/authority_mentions";
import { INTERACTION_LAUNCH_FIELDS } from "./message-interaction-grammar.js";
import { parseHarnessParameterValues } from "./harness-parameters.js";
import { agentPresetForLauncher } from "./agent-presets.js";
import { createInstanceMentionScanner } from "./agent-mention.js";
import { launchConditionWords, launchHeads } from "./launch-condition-syntax.js";
import { isMentionCloseBoundary } from "./mention-boundary.js";
import { filterOperationalMentions, type NonOperationalMentionRange } from "./operational-mention-context.js";
import { APP_CONNECTOR_PROVIDER_ID_SET } from "./app-connector-provider-ids.js";
import { encodeMbtSentinelJson, shieldLoneSurrogatesInString, unshieldLoneSurrogatesInValue } from "./plain-record.js";

export type AutoLaunchField = "repo" | "pwd" | "machine" | "model" | "effort" | "harness" | "launch" | "parameters" | "goal" | "reuse";
export type LaunchReusePolicy = "idle" | "any";
export const LAUNCH_REUSE_POLICIES = ["idle", "any"] as const;
export const AUTO_LAUNCH_FIELDS = INTERACTION_LAUNCH_FIELDS as readonly AutoLaunchField[];
export type AutoLaunchTags = Partial<Record<AutoLaunchField, string>>;
export const RETIRED_AGENT_LAUNCH_NOTICE = "The :new and :once launch suffixes are retired. Address the Agent with @auto repo:owner/repo.";

/** True when a mention token ends with the ASCII `?` reuse syntactic sugar (`@auto?`, `@claude?`). */
export function hasReuseSugarSuffix(text: string): boolean {
  return mbtHasReuseSugarSuffix(text);
}

/** Canonical reuse policy (`idle` or `any`) from parsed launch tags, if requested. */
export function launchReusePolicy(tags: AutoLaunchTags | undefined): LaunchReusePolicy | undefined {
  return tags?.reuse !== undefined
    ? (mbtLaunchReusePolicy(tags.reuse) as LaunchReusePolicy | undefined)
    : undefined;
}

/** The field already says `machine:`; keep a UUID identity fully scoped. */
export function machineLaunchTagValue(machineId: string): string {
  return mbtMachineLaunchTagValue(machineId);
}

/** What a person writes after `machine:`. The owner's Machine name replaces the UUID. */
export function machineMentionValue(machineId: string, machineName: string): string {
  return mbtMachineMentionValue(machineId, machineName);
}

/** A written machine tag selects that machine by its id or by its owner's name for it, never a hostname. */
export function machineTagSelects(tag: string, machineId: string, machineName?: string): boolean {
  return mbtMachineTagSelects(tag, machineId, machineName !== undefined, machineName ?? "");
}

/**
 * Detection only: legacy launch text must never become an executable fallback.
 * An app connector command whose target is `new` (`@google:create_doc:new <title>`)
 * is not an Agent launch.
 */
export function hasRetiredAgentLaunchMention(body: string): boolean {
  if (!body || (!body.includes("@") && !body.includes("\uff20")) || !body.includes(":")) return false;
  const mentions = [...body.matchAll(createInstanceMentionScanner())]
    .filter(match => !APP_CONNECTOR_PROVIDER_ID_SET.has(match[1]!.split(":")[0]!.toLowerCase())).map(match => {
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

function encodeStringRecord(tags: AutoLaunchTags): string {
  const clean: Record<string, string> = {};
  for (const [key, val] of Object.entries(tags)) {
    if (val !== undefined) clean[key] = shieldLoneSurrogatesInString(val).text;
  }
  return JSON.stringify(clean);
}

/**
 * The portable text of an invocation, in the grammar the rest of `@` uses.
 *
 * Conditions are `key:value` words after the mention, because a colon is
 * already this grammar's separator (`:once`, `:1:reborn`). A value carrying
 * whitespace or a delimiter is quoted the way a workspace tail is — doubled quotes, not
 * backslash escapes — so one convention covers both.
 */
export function formatAutoLaunchMention(tags: AutoLaunchTags, directHarness = false): string {
  if (tags.parameters) launchHarnessParameters(tags);
  const harness = directHarness && tags.harness ? agentPresetForLauncher(tags.harness)?.id : undefined;
  return unshieldLoneSurrogatesInValue(formatAutoLaunchMentionJson(encodeStringRecord(tags), harness ?? ""));
}

/**
 * The portable text of a handoff: `@<source>:<n>:handoff:@<successor> [conditions]`.
 * With `conditionFirst` and no explicit harness, writes `@<source>:<n>:handoff:@<field>:<value>`
 * instead of `@auto <field>:<value>`.
 */
export function formatHandoffMention(sourceAddress: string, tags: AutoLaunchTags, conditionFirst = false): string {
  if (tags.parameters) launchHarnessParameters(tags);
  const harness = tags.harness ? agentPresetForLauncher(tags.harness)?.id : undefined;
  return unshieldLoneSurrogatesInValue(
    formatHandoffMentionJson(
      shieldLoneSurrogatesInString(sourceAddress).text,
      encodeStringRecord(tags),
      harness ?? "",
      Boolean(tags.harness),
      conditionFirst,
    ),
  );
}

/** Validate untrusted JSON launch tags using the same rules as message mentions. */
export function parseAutoLaunchTags(value: unknown): AutoLaunchTags {
  if (value === undefined) return {};
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Launch tags must be an object.");
  }
  const rawHarness = (value as Record<string, unknown>).harness;
  const preset = typeof rawHarness === "string" && rawHarness ? agentPresetForLauncher(rawHarness) : undefined;
  const result = parseAutoLaunchTagsJson(encodeMbtSentinelJson(value), preset !== undefined, preset?.id ?? "");
  if (!result.ok) throw new Error(result.error);
  return unshieldLoneSurrogatesInValue(JSON.parse(result.normalizedJson) as AutoLaunchTags);
}

/**
 * Read the `key:value` words that follow a mention (`@claude repo:o/r model:opus`).
 *
 * Conditions stop at the first word that is not a condition, so an unknown key
 * is ordinary prose rather than an error. A repeated or conflicting field is
 * still refused: those are a launch the author did not unambiguously ask for.
 */
export function parseLaunchConditions(
  body: string,
  from: number,
  mentionStart?: number,
): Omit<AutoLaunchMention, "start" | "text"> {
  let tagsJson = "{}";
  const conditions: AutoLaunchCondition[] = [];
  let end = from;
  for (const { key, rawValue, start, itemEnd } of launchConditionWords(body, from, mentionStart)) {
    const assigned = assignConditionFieldJson(
      shieldLoneSurrogatesInString(key).text,
      shieldLoneSurrogatesInString(rawValue).text,
      tagsJson,
    );
    if (!assigned.ok) {
      return {
        end,
        tags: unshieldLoneSurrogatesInValue(JSON.parse(tagsJson) as AutoLaunchTags),
        conditions,
        error: assigned.error,
      };
    }
    tagsJson = assigned.tagsJson;
    conditions.push({
      field: assigned.field as AutoLaunchField,
      start,
      end: itemEnd,
      valueStart: start + key.length + 1,
    });
    end = itemEnd;
  }
  const trailingError = checkTrailingConditionError(body.slice(end));
  if (trailingError !== undefined) {
    return {
      end,
      tags: unshieldLoneSurrogatesInValue(JSON.parse(tagsJson) as AutoLaunchTags),
      conditions,
      error: trailingError,
    };
  }
  const parsedTags = unshieldLoneSurrogatesInValue(JSON.parse(tagsJson) as AutoLaunchTags);
  const preset = parsedTags.harness ? agentPresetForLauncher(parsedTags.harness) : undefined;
  const validated = validateAutoLaunchTagsJson(tagsJson, preset !== undefined, preset?.id ?? "");
  if (!validated.ok) {
    return { end, tags: parsedTags, conditions, error: validated.error };
  }
  return {
    end,
    tags: unshieldLoneSurrogatesInValue(JSON.parse(validated.normalizedJson) as AutoLaunchTags),
    conditions,
  };
}

/** Whether a summon's text starts with a condition rather than an address. */
export function isConditionSummonText(text: string): boolean {
  return mbtIsConditionSummonText(text);
}

/** Whether a summon lets Jev choose the harness: `@auto …`, `@auto? …` or `@machine:…`. */
export function isAutoLaunchSummonText(text: string): boolean {
  const prefixLen = autoLaunchSummonPrefixLen(text);
  if (prefixLen > 0 && isMentionCloseBoundary(text, prefixLen)) return true;
  return isConditionSummonText(text);
}

/**
 * The conditions of a summon that opens with one, `@machine:Laptop repo:a/b`:
 * an Auto summon whose `@` is also its first condition's start. Read as if the
 * `@` were the space before a condition, so offsets stay the body's own.
 */
export function parseConditionSummon(body: string, at: number): Omit<AutoLaunchMention, "start" | "text"> | undefined {
  if (!isConditionSummonText(body.slice(at))) return undefined;
  const parsed = parseLaunchConditions(body, at, at);
  return parsed.conditions.length ? parsed : undefined;
}

/** Shared Auto/direct-runtime grammar. The exported name remains compatible
 * with existing consumers; malformed conditions never relax a launch. */
export function parseAutoLaunchMentions(
  body: string,
  excludedRanges?: readonly NonOperationalMentionRange[],
): AutoLaunchMention[] {
  if (!body || (!body.includes("@") && !body.includes("\uff20"))) return [];
  const mentions: AutoLaunchMention[] = [];
  /* `@auto[…]` was the shipped spelling and is no longer a mention at all: the
     close-boundary check refuses `[`, so such a body reads as the prose it looks
     like and starts nothing. */
  let consumedUntil = 0;
  for (const { start, end, name, reuseSugar } of launchHeads(body)) {
    if (start < consumedUntil) continue;
    let parsed: Omit<AutoLaunchMention, "start" | "text"> | undefined;
    if (name === undefined) parsed = parseConditionSummon(body, start);
    else {
      const harness = name.toLowerCase() === "auto" ? undefined : agentPresetForLauncher(name)?.id;
      if (name.toLowerCase() !== "auto" && !harness) continue;
      parsed = parseLaunchConditions(body, end, start);
      if (reuseSugar) {
        if (parsed.tags.reuse !== undefined) {
          parsed.error ??= "Each launch parameter can appear only once.";
        } else {
          parsed.tags.reuse = "idle";
        }
      }
      if (harness) {
        if (parsed.tags.harness && parsed.tags.harness !== harness) {
          parsed.error = "The harness condition conflicts with the addressed Agent.";
        }
        parsed.tags.harness = harness;
      }
    }
    if (!parsed) continue;
    // A declined outer mention still owns its quoted values.
    consumedUntil = parsed.end;
    if (!isMentionCloseBoundary(body, parsed.end)) continue;
    mentions.push({ start, text: body.slice(start, parsed.end), ...parsed });
  }
  return filterOperationalMentions(body, mentions, excludedRanges);
}

/** Parsed configuration choices, transported separately from task prompt text. */
export function launchHarnessParameters(tags: AutoLaunchTags): Record<string, string> {
  return tags.parameters ? parseHarnessParameterValues(JSON.parse(tags.parameters)) : {};
}
