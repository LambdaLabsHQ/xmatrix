import { problemReasonIsCodeShaped, problemSurfaceDecide } from "@xmatrix/core-mbt";
import {
  problemGenericCause,
  problemHandoffRefusals,
  problemLaunchRejectionCausesZh,
  problemLaunchRejectionCauseZh,
  problemLaunchRejectionWords,
  problemLifecycleRefusalCode,
  problemLifecycleRefusalRowKey,
  problemLifecycleRefusalWords,
  problemParseStoredFailureReason,
  problemPermanentWakeRefusalCodes,
  problemRebornCauseZh,
  problemRebornFailureCausesZh,
  problemRebornRefusals,
  problemRoutingCause,
  problemRoutingFailureCauses,
  problemStartupCause,
  problemStartupFailures,
  problemStartupFailureWords,
  problemWakeExtraCause,
  problemWakeExtraCauses,
} from "#mbt/collab_routing";
import { isKnownRebornFailureCode, rebornFailureReason, type RebornFailureCode } from "./agent-continuation.js";
import { isKnownRoutingFailureCode, type RoutingFailureCode } from "./agent-routing.js";
import { preparationFailureSummary } from "./invocation-failure.js";
import type { OnboardingLocale } from "./onboarding-message.js";
import {
  rawErrorCodeForTransport,
  rawFailureReasonForTransport,
  toDetailsErrorCode,
  type DetailsErrorCode,
  type OpaqueErrorCode,
  type OpaqueFailureReason,
} from "./opaque-error-code.js";

export type ProblemLocale = OnboardingLocale;

/** What happened, what it left behind, and what to do next. */
export interface ProblemWords { title: string; explanation: string; steps: readonly string[] }
export type ProblemRow = Readonly<Record<ProblemLocale, ProblemWords>>;

function toProblemWords(words: { readonly title: string; readonly explanation: string; readonly steps: readonly string[] }): ProblemWords {
  return { title: words.title, explanation: words.explanation, steps: [...words.steps] };
}

function buildRowMap(
  entries: ReadonlyArray<{ readonly code: string; readonly en: ProblemWords; readonly zh: ProblemWords }>,
): Readonly<Record<string, ProblemRow>> {
  const out: Record<string, ProblemRow> = {};
  for (const entry of entries) {
    out[entry.code] = { en: toProblemWords(entry.en), zh: toProblemWords(entry.zh) };
  }
  return out;
}

function buildLocaleMap(
  entries: ReadonlyArray<{ readonly code: string; readonly text: string }>,
): Readonly<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const entry of entries) out[entry.code] = entry.text;
  return out;
}

function buildBilingualMap(
  entries: ReadonlyArray<{ readonly code: string; readonly en: string; readonly zh: string }>,
): Readonly<Record<string, Readonly<Record<ProblemLocale, string>>>> {
  const out: Record<string, Record<ProblemLocale, string>> = {};
  for (const entry of entries) out[entry.code] = { en: entry.en, zh: entry.zh };
  return out;
}

export const HANDOFF_REFUSALS: Readonly<Record<string, ProblemRow>> = buildRowMap(problemHandoffRefusals());
export const REBORN_REFUSALS: Readonly<Record<string, ProblemRow>> = buildRowMap(problemRebornRefusals());

export type LifecycleKind = "handoff" | "reborn";

/** The row a refusal code reads from: an exact row, or its family's. */
/** @testonly */
export function lifecycleRefusalRow(kind: LifecycleKind, code: string): ProblemRow {
  const key = problemLifecycleRefusalRowKey(kind, code);
  const rows = kind === "handoff" ? HANDOFF_REFUSALS : REBORN_REFUSALS;
  return rows[key]!;
}

export function lifecycleRefusalWords(
  kind: LifecycleKind,
  code: string,
  locale: ProblemLocale,
  values: { source: string; successor?: string },
): ProblemWords {
  return toProblemWords(problemLifecycleRefusalWords(kind, code, locale, values.source, values.successor));
}

/** A refusal note's code: recorded beside it, or the one its older fixed sentence carried. */
export function lifecycleRefusalCode(note: { code?: string; body: string } | undefined): string | undefined {
  return problemLifecycleRefusalCode(note?.code, note?.body ?? "");
}

export const STARTUP_FAILURES: Readonly<Record<string, ProblemRow>> = buildRowMap(problemStartupFailures());

/** A startup failure's words; an unknown code reads as startup_failed. */
export function startupFailureWords(
  code: string,
  locale: ProblemLocale,
  values: { agent: string; machine?: string },
): ProblemWords {
  return toProblemWords(problemStartupFailureWords(code, locale, values.agent, values.machine));
}

/** @testonly */
export const LAUNCH_REJECTION_CAUSES_ZH: Readonly<Record<string, string>> = buildLocaleMap(problemLaunchRejectionCausesZh());

/** A launch rejection's cause in the reader's language. */
export function launchRejectionCause(code: OpaqueErrorCode | string, locale: ProblemLocale, detail?: unknown): string | undefined {
  const raw = rawErrorCodeForTransport(code);
  if (locale === "zh") {
    const zh = problemLaunchRejectionCauseZh(raw);
    if (zh !== undefined) return zh;
  }
  return preparationFailureSummary(raw, detail);
}

/** A launch rejection's problem-card words: a dedicated row when the Hub
 * sentence is opaque, otherwise the cause as title plus shared next steps. */
export function launchRejectionWords(code: OpaqueErrorCode | string, locale: ProblemLocale, detail?: unknown): ProblemWords {
  const raw = rawErrorCodeForTransport(code);
  const cause = launchRejectionCause(raw, locale, detail);
  return toProblemWords(problemLaunchRejectionWords(raw, locale, cause));
}

/** Permanent wake refusals that are not launch-preparation codes. */
/** @testonly */
export const WAKE_EXTRA_CAUSES: Readonly<Record<string, Readonly<Record<ProblemLocale, string>>>> =
  buildBilingualMap(problemWakeExtraCauses());

/** Single source of truth for permanent wake refusals (shared by DB and catalog tests). */
export const PERMANENT_WAKE_REFUSAL_CODES: readonly string[] = [...problemPermanentWakeRefusalCodes()];

/** Compile-time exhaustive Chinese causes for every `RebornFailureCode` plus fallback. */
/** @testonly */
export const REBORN_FAILURE_CAUSES_ZH: Readonly<Record<RebornFailureCode | "reborn_failed", string>> =
  buildLocaleMap(problemRebornFailureCausesZh()) as Readonly<Record<RebornFailureCode | "reborn_failed", string>>;

/** Compile-time exhaustive bilingual causes for every `RoutingFailureCode`. */
/** @testonly */
export const ROUTING_FAILURE_CAUSES: Readonly<Record<RoutingFailureCode, Readonly<Record<ProblemLocale, string>>>> =
  buildBilingualMap(problemRoutingFailureCauses()) as Readonly<Record<RoutingFailureCode, Readonly<Record<ProblemLocale, string>>>>;

const GENERIC_WAKE_CAUSE: Record<ProblemLocale, string> = {
  en: problemGenericCause("wake", "en"),
  zh: problemGenericCause("wake", "zh"),
};
const GENERIC_LAUNCH_CAUSE: Record<ProblemLocale, string> = {
  en: problemGenericCause("launch", "en"),
  zh: problemGenericCause("launch", "zh"),
};
const GENERIC_REBORN_CAUSE: Record<ProblemLocale, string> = {
  en: problemGenericCause("reborn", "en"),
  zh: problemGenericCause("reborn", "zh"),
};
const GENERIC_ROUTING_CAUSE: Record<ProblemLocale, string> = {
  en: problemGenericCause("routing", "en"),
  zh: problemGenericCause("routing", "zh"),
};

/** Split a stored reason into its leading token and optional detail after `:`. */
/** @testonly */
export function parseStoredFailureReason(reason: OpaqueFailureReason | OpaqueErrorCode | string): {
  code: string;
  detail?: string;
  hasColonDetail: boolean;
} {
  const parsed = problemParseStoredFailureReason(rawFailureReasonForTransport(reason as OpaqueFailureReason | string));
  return {
    code: parsed.code,
    ...(parsed.detail !== undefined ? { detail: parsed.detail } : {}),
    hasColonDetail: parsed.hasColonDetail,
  };
}

function rebornCause(code: string, locale: ProblemLocale): string | undefined {
  if (!isKnownRebornFailureCode(code) && code !== "reborn_failed") return undefined;
  if (locale === "zh") {
    const zh = problemRebornCauseZh(code);
    if (zh !== undefined) return zh;
  }
  return rebornFailureReason(code).reason;
}

/**
 * Words a person reads for a stored failure reason.
 * MoonBit proves that any code-shaped reason never selects `prose` and always
 * puts its `DetailsErrorCode` in `code`.
 */
export function failureReasonCopy(
  reason: OpaqueFailureReason | OpaqueErrorCode | string,
  locale: ProblemLocale,
  generic: Record<ProblemLocale, string> = GENERIC_WAKE_CAUSE,
): {
  primary: string;
  code?: DetailsErrorCode;
  detail?: string;
} {
  const raw = rawFailureReasonForTransport(reason as OpaqueFailureReason | string).trim();
  const parsed = problemParseStoredFailureReason(raw);
  const { code, detail, hasColonDetail } = parsed;
  const launchWords = code ? (launchRejectionCause(code, locale) ?? problemWakeExtraCause(code, locale)) : undefined;
  const startupWords = code && !launchWords ? problemStartupCause(code, locale) : undefined;
  const rebornWords = code && !launchWords && !startupWords ? rebornCause(code, locale) : undefined;
  const routingWords = code && !launchWords && !startupWords && !rebornWords && isKnownRoutingFailureCode(code)
    ? problemRoutingCause(code, locale)
    : undefined;
  const isKnownCode = Boolean(launchWords || startupWords || rebornWords || routingWords);
  const codeShaped = problemReasonIsCodeShaped({
    len: code.length,
    allTokenChars: parsed.allTokenChars,
    hasSeparator: parsed.hasSeparator,
    isUpperCode: parsed.isUpperCode,
    isLowerWord: parsed.isLowerWord,
    hasColonDetail,
    isKnownCode,
  });
  const surface = problemSurfaceDecide({
    hasLaunchWords: Boolean(launchWords),
    hasStartupWords: Boolean(startupWords),
    hasRebornWords: Boolean(rebornWords),
    hasRoutingWords: Boolean(routingWords),
    reasonIsCodeShaped: codeShaped,
    hasProse: raw.length > 0,
  });
  let primary: string;
  switch (surface.primaryKind) {
    case "launch": primary = launchWords!; break;
    case "startup": primary = startupWords!; break;
    case "reborn": primary = rebornWords!; break;
    case "routing": primary = routingWords!; break;
    case "prose": primary = raw; break;
    case "generic": primary = generic[locale]; break;
  }
  return {
    primary,
    ...(surface.detailsHoldCode && code ? { code: toDetailsErrorCode(code) } : {}),
    ...(surface.detailsHoldCode && detail ? { detail } : {}),
  };
}

/** Launch preview / Jev failure line: catalog words, or a generic sentence — never the code. */
export function launchFailureCopy(code: OpaqueErrorCode | OpaqueFailureReason | string, locale: ProblemLocale): string {
  return failureReasonCopy(code, locale, GENERIC_LAUNCH_CAUSE).primary;
}

/** Reborn chip failure line: localized catalog sentence, never a bare code. */
export function rebornFailureCopy(code: OpaqueErrorCode | string | undefined, locale: ProblemLocale): string {
  if (!code) return GENERIC_REBORN_CAUSE[locale];
  return failureReasonCopy(code, locale, GENERIC_REBORN_CAUSE).primary;
}

/** Routing decision failure line: localized catalog sentence, never a bare code. */
export function routingFailureCopy(code: OpaqueErrorCode | string | undefined, locale: ProblemLocale): string {
  if (!code) return problemGenericCause("routing_unrecorded", locale);
  return failureReasonCopy(code, locale, GENERIC_ROUTING_CAUSE).primary;
}
