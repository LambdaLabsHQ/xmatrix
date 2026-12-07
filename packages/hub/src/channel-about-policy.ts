import { routingModelOptionNamed, type HarnessParameter, type RoutingModelOption } from "@xmatrix/protocol";

/** Debounce after message `#1` so quick follow-up edits settle before first AI naming. */
export const FIRST_MESSAGE_DEBOUNCE_MS = 6_000;
/** Short debounce after editing `#1` so truncated openers (e.g. a few stray words) re-title promptly. */
export const FIRST_MESSAGE_EDIT_DEBOUNCE_MS = 8_000;
/** Short trailing debounce after an Agent finishes a turn (`final` / `completed`) to coalesce parallel finishes. */
export const FINAL_TURN_DEBOUNCE_MS = 6_000;
/** Trailing debounce after substantive in-place edits (Notion AI Autofill pattern). */
export const EDIT_DEBOUNCE_MS = 18_000;
/** Trailing debounce after ordinary new messages (`#2+`) instead of waiting for multiples of 5. */
export const NEW_MESSAGE_DEBOUNCE_MS = 25_000;
/** Max wait cap during continuous rapid editing so active threads still refresh periodically. */
export const ACTIVE_EDIT_MAX_WAIT_MS = 180_000;
/** Deferral when a scheduled refresh wakes while an earlier About task is already in flight. */
export const IN_FLIGHT_DEFER_MS = 15_000;
/** Minimum character delta for a non-`#1` edit to count as substantive without trivial formatting churn. */
export const SUBSTANTIVE_EDIT_MIN_DELTA = 20;

export type ChannelAboutTriggerEvent =
  | { kind: "first_message" }
  | { kind: "first_message_edit" }
  | { kind: "final_turn" }
  | { kind: "edit" }
  | { kind: "new_message" };

/** Debounce delay for each semantic Channel About trigger event. */
export function channelAboutTriggerDelayMs(event: ChannelAboutTriggerEvent): number {
  switch (event.kind) {
    case "first_message":
      return FIRST_MESSAGE_DEBOUNCE_MS;
    case "first_message_edit":
      return FIRST_MESSAGE_EDIT_DEBOUNCE_MS;
    case "final_turn":
      return FINAL_TURN_DEBOUNCE_MS;
    case "edit":
      return EDIT_DEBOUNCE_MS;
    case "new_message":
      return NEW_MESSAGE_DEBOUNCE_MS;
  }
}

function normalizeBody(text: string): string {
  return text.replace(/\s+/gu, " ").trim();
}

/**
 * Whether an in-place edit changed the block enough to warrant scheduling an About refresh.
 * Any non-whitespace change on `#1` qualifies so incomplete openers re-title immediately;
 * later blocks require a substantive text change rather than whitespace/typo churn.
 */
export function isSubstantiveChannelEdit(input: {
  previousBody: string;
  nextBody: string;
  sequence?: number;
}): boolean {
  const prev = normalizeBody(input.previousBody);
  const next = normalizeBody(input.nextBody);
  if (!next || prev === next) return false;
  if (input.sequence === 1) return true;
  if (Math.abs([...next].length - [...prev].length) >= SUBSTANTIVE_EDIT_MIN_DELTA) return true;
  // Detect meaningful replacements of similar length by comparing common prefix/suffix.
  const prevChars = [...prev];
  const nextChars = [...next];
  let prefix = 0;
  const minLen = Math.min(prevChars.length, nextChars.length);
  while (prefix < minLen && prevChars[prefix] === nextChars[prefix]) prefix += 1;
  let suffix = 0;
  while (
    suffix < minLen - prefix &&
    prevChars[prevChars.length - 1 - suffix] === nextChars[nextChars.length - 1 - suffix]
  ) {
    suffix += 1;
  }
  const changedSpan = Math.max(prevChars.length, nextChars.length) - prefix - suffix;
  return changedSpan >= SUBSTANTIVE_EDIT_MIN_DELTA;
}

/**
 * Decouples title naming from ongoing summary refreshes:
 * - Human-named channels (`autoName !== true`) are never renamed automatically.
 * - On `#1` (and edits to `#1`), xMatrix names the channel without locking it yet so the first
 *   Agent response can calibrate the title once.
 * - Once a reading reaches `throughSequence >= 2`, the calibrated name settles (`autoNameSettled: true`)
 *   so subsequent summary updates never cause sidebar title drift.
 * - Manual refresh (`forceName: true`) may still refresh an auto-named channel's title.
 */
export function shouldGenerateChannelName(
  metadata: Record<string, unknown> | undefined,
  options: { forceName?: boolean; throughSequence: number },
): { generateName: boolean; settleAfterWrite: boolean } {
  if (metadata?.autoName !== true) return { generateName: false, settleAfterWrite: false };
  const settleAfterWrite = options.throughSequence >= 2;
  if (options.forceName === true) return { generateName: true, settleAfterWrite };
  if (metadata.autoNameSettled === true) return { generateName: false, settleAfterWrite: false };
  return { generateName: true, settleAfterWrite };
}

export interface TextTaskModelCandidate {
  models: readonly string[];
  modelCatalog?: readonly RoutingModelOption[];
  parameters?: readonly HarnessParameter[];
  parameterModel?: string;
}

const SAFE_OPTION = /^[A-Za-z0-9][A-Za-z0-9._:@/-]*$/u;
const LIGHTWEIGHT_NAME_TOKEN = /\b(haiku|mini|nano|flash|lite|spark)\b|-(haiku|mini|nano|flash|lite|spark)\b/iu;
const LIGHTWEIGHT_DESCRIPTION_HINT = /\b(fast|lightweight|quick|compact|fastest)\b/iu;
const HEAVY_DESCRIPTION_HINT = /\b(most capable|flagship|deepest|heavy|frontier)\b/iu;
const LOW_EFFORT_PREFERENCE = ["minimal", "none", "low"] as const;

function safeOption(value: string | undefined, maxLength: number): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed || trimmed.length > maxLength || !SAFE_OPTION.test(trimmed)) return undefined;
  return trimmed;
}

function lightweightModelScore(option: RoutingModelOption): number {
  const names = [option.model, ...(option.names ?? [])].join(" ");
  if (LIGHTWEIGHT_NAME_TOKEN.test(names)) return 2;
  const description = option.description ?? "";
  if (LIGHTWEIGHT_DESCRIPTION_HINT.test(description) && !HEAVY_DESCRIPTION_HINT.test(description)) return 1;
  return 0;
}

function pickLowestObservedEffort(options: readonly string[]): string | undefined {
  for (const preferred of LOW_EFFORT_PREFERENCE) {
    const matched = options.find((value) => value.trim().toLowerCase() === preferred);
    const safe = safeOption(matched, 40);
    if (safe) return safe;
  }
  return undefined;
}

/**
 * Selects a lightweight model and lowest reasoning effort strictly from the
 * candidate's authoritatively observed runtime catalog and parameters (never
 * inventing model IDs or effort levels). Omits either field when unavailable.
 */
export function selectLightweightTextTaskOptions(
  candidate: TextTaskModelCandidate,
): { model?: string; effort?: string } {
  const catalog = candidate.modelCatalog ?? [];
  const allowedCatalog = candidate.models.length > 0
    ? catalog.filter((option) => candidate.models.some((allowed) => routingModelOptionNamed(option, allowed)))
    : catalog;

  let chosenRow: RoutingModelOption | undefined;
  let bestScore = 0;
  for (const option of allowedCatalog) {
    const score = lightweightModelScore(option);
    if (score > bestScore && safeOption(option.model, 120)) {
      bestScore = score;
      chosenRow = option;
    }
  }

  const model = chosenRow ? safeOption(chosenRow.model, 120) : undefined;
  const effortRow = chosenRow
    ?? (candidate.parameterModel ? catalog.find((option) => option.model === candidate.parameterModel) : undefined)
    ?? catalog.find((option) => option.isDefault === true);

  let effort: string | undefined;
  if (effortRow && effortRow.efforts.length > 0) {
    effort = pickLowestObservedEffort(effortRow.efforts.map((entry) => entry.value));
  } else if (candidate.parameters) {
    const effortParam = candidate.parameters.find(
      (parameter) => parameter.id.toLowerCase() === "effort" || parameter.category === "thought_level",
    );
    if (effortParam) {
      effort = pickLowestObservedEffort(effortParam.options);
    }
  }

  return { ...(model ? { model } : {}), ...(effort ? { effort } : {}) };
}
