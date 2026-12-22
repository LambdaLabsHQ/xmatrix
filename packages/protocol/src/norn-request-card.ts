import {
  nornSplitAnswerTokens,
  nornStripTrailingRecommended,
} from "@xmatrix/core-mbt";
import {
  nornFormAnswersPlanMbt,
  nornInferSelectedSingleMbt,
  nornMatchSelectedPartsMbt,
  nornOptionFinalizeMbt,
  nornOptionSplitPartsMbt,
  nornOptionStripLeadingMbt,
  normalizeNornCardPresentationJsonMbt,
  parseNornCardPresentationMbt,
  parseNornRequestCardMetadataJsonMbt,
  parseNornRequestResolutionJsonMbt,
  serializeNornCardPresentationJsonMbt,
} from "#mbt/page_diff_cards";
import type { NornRequestResolution } from "./norn-request-resolution.js";
import { encodeMbtSentinelJson, shieldLoneSurrogatesInString, unshieldLoneSurrogatesInValue } from "./plain-record.js";

/**
 * Canonical schema and pure parsers for Norn live-document Redex Cards
 * (`nornRequest` metadata + `nornResolution` settled attribution).
 * Backed by `#mbt/page_diff_cards`.
 */

export interface NornRequestOption {
  /** Program/ledger canonical value (e.g. "Approve" or natural label). */
  value: string;
  /** Human-readable display headline (any language). */
  label: string;
  /** Concise tradeoff / consequence explanation shown under the headline. */
  description?: string;
  /** Optional Markdown / code / diagram preview shown when inspecting this option. */
  preview?: string;
  /** Highlights this option as the asker's recommended choice. */
  recommended?: boolean;
  /** Whether picking this option opens a follow-up text input (e.g. `High(say why)`). */
  takesWords?: boolean;
}

export type NornRequestSelectionMode = "single" | "multiple";

/** One structured question inside a multi-question Norn form / harness questionnaire card. */
export interface NornRequestFormQuestion {
  id: string;
  label: string;
  header?: string;
  selectionMode: NornRequestSelectionMode;
  allowOther: boolean;
  options: NornRequestOption[];
}

/** Links a Norn request ledger entry back to a parked harness tool call (Claude/Codex/ACP). */
export interface NornRequestHarnessBridge {
  requestKey: string;
  harness?: string;
  source?: string;
  cardMessageId?: string;
  /** The Agent Instance whose parked harness waits on the card answer. */
  instanceId?: string;
}

export interface NornRequestCardPresentation {
  /** Short category badge (like Claude Code's `header`, e.g. "方向确认"). */
  header?: string;
  /** Single-choice (radio) or multi-choice (checkbox). */
  selectionMode?: NornRequestSelectionMode;
  /** Whether a freeform "Other / Type something else…" escape hatch is offered. */
  allowOther?: boolean;
  /** Rich option specs for `choose` / `confirm`. */
  richOptions?: NornRequestOption[];
  /** Multi-question form items (unified with Claude AskUserQuestion / Codex request_user_input / ACP). */
  questions?: NornRequestFormQuestion[];
  /** Harness callback bridge metadata when this card originated from a harness tool call. */
  harnessBridge?: NornRequestHarnessBridge;
  /** Quick-pick suggestion chips for open `ask` questions. */
  suggestions?: string[];
}

export type NornRequestHolderKind = "person" | "agent";

export interface NornRequestCardMetadata {
  ref: string;
  verb: string;
  holder: string;
  holderKind: NornRequestHolderKind;
  /** Present when `holderKind === "person"`; null for Agent-held cards. */
  holderUserId: string | null;
  /** Present when delivered to a concrete Agent Instance (`channel:ordinal`). */
  holderInstanceId?: string | null;
  text: string;
  about: string | null;
  context: string | null;
  options: string[];
  by: string | null;
  /** The Agent Instance whose program asks (`claude:2`); null when a person wrote the program. */
  asker: string | null;
  /** The answer taken when it closes unanswered, where the asker said so. */
  otherwise: string | null;
  /** Who delegated the request to this holder (`@Daniel`); declining gives it back to them. */
  delegatedBy: string | null;
  /** Rich live-document card presentation fields. */
  header?: string | null;
  selectionMode?: NornRequestSelectionMode;
  allowOther?: boolean;
  richOptions?: NornRequestOption[];
  questions?: NornRequestFormQuestion[];
  harnessBridge?: NornRequestHarnessBridge;
  suggestions?: string[];
}

/**
 * Parses an option shorthand string written by an Agent in a marker attribute or
 * bullet list.
 */
export function parseNornRequestOptionShorthand(raw: string): NornRequestOption | null {
  const leading = nornOptionStripLeadingMbt(raw);
  if (!leading) return null;
  const trailingRec = nornStripTrailingRecommended(leading.rest);
  const split = nornOptionSplitPartsMbt(
    trailingRec.matched ? trailingRec.text : leading.rest,
    leading.recommended || trailingRec.matched,
  );
  const labelRec = nornStripTrailingRecommended(split.label);
  const finalized = nornOptionFinalizeMbt(
    split.value,
    split.label,
    split.has_eq,
    split.description,
    split.recommended,
    labelRec.matched,
    labelRec.text,
  );
  if (!finalized) return null;
  return {
    value: finalized.value,
    label: finalized.label,
    ...(finalized.description !== undefined ? { description: finalized.description } : {}),
    ...(finalized.recommended ? { recommended: true } : {}),
    ...(finalized.takes_words ? { takesWords: true } : {}),
  };
}

export function normalizeNornCardPresentation(raw: unknown): NornRequestCardPresentation | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const json = normalizeNornCardPresentationJsonMbt(encodeMbtSentinelJson(raw));
  if (json === undefined) return undefined;
  return unshieldLoneSurrogatesInValue(JSON.parse(json) as NornRequestCardPresentation);
}

/** Encodes presentation metadata as a single-line Norn comment header. */
export function serializeNornCardPresentation(presentation: NornRequestCardPresentation | undefined): string | null {
  if (!presentation || typeof presentation !== "object" || Array.isArray(presentation)) return null;
  const res = serializeNornCardPresentationJsonMbt(encodeMbtSentinelJson(presentation));
  if (res === undefined) return null;
  return unshieldLoneSurrogatesInValue(res);
}

/** Extracts `// @xmatrix-card {...}` presentation metadata from Norn source. */
export function parseNornCardPresentation(source: string): NornRequestCardPresentation | undefined {
  const shielded = shieldLoneSurrogatesInString(source);
  const json = parseNornCardPresentationMbt(shielded.text);
  if (json === undefined) return undefined;
  const parsed = JSON.parse(json) as NornRequestCardPresentation;
  return shielded.shielded ? unshieldLoneSurrogatesInValue(parsed) : parsed;
}

export function parseNornRequestResolution(raw: unknown): NornRequestResolution | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const json = parseNornRequestResolutionJsonMbt(encodeMbtSentinelJson(raw));
  if (json === undefined) return undefined;
  return unshieldLoneSurrogatesInValue(JSON.parse(json) as NornRequestResolution);
}

export function parseNornRequestCardMetadata(metadata: Record<string, unknown> | undefined): NornRequestCardMetadata | null {
  if (!metadata || typeof metadata !== "object") return null;
  const json = parseNornRequestCardMetadataJsonMbt(encodeMbtSentinelJson(metadata));
  if (json === undefined) return null;
  return unshieldLoneSurrogatesInValue(JSON.parse(json) as NornRequestCardMetadata);
}

/**
 * Decodes a submitted answer (structured formAnswers, JSON map, or readable lines)
 * into per-question `Record<string, string[]>` for bridging back to a parked harness.
 */
export function parseNornFormAnswers(
  answerText: string,
  questions: readonly NornRequestFormQuestion[],
  explicitAnswers?: Record<string, string[]>,
): Record<string, string[]> {
  const qKeys = questions.map((q) => ({
    id: q.id,
    label: q.label,
    header: q.header ?? "",
    is_multiple: q.selectionMode === "multiple",
  }));
  const expEntries = explicitAnswers ? Object.entries(explicitAnswers) : [];
  const expKeys = expEntries.map(([k]) => k);
  const expVals = expEntries.map(([, v]) => (Array.isArray(v) ? v : []));
  const plan = nornFormAnswersPlanMbt(answerText, qKeys, expKeys, expVals);
  const result: Record<string, string[]> = {};
  for (const entry of plan) {
    if (entry.needs_multi_split) {
      const parts = nornSplitAnswerTokens(entry.raw_value, {
        allowNewline: entry.allow_newline,
        allowIdeographicComma: false,
      });
      if (parts.length > 0 || questions.length > 1) {
        result[entry.question_id] = parts;
      }
    } else {
      result[entry.question_id] = entry.values;
    }
  }
  return result;
}

/**
 * Matches a submitted answer string back to known option `value`s so settled
 * cards reliably highlight the chosen option(s) even for legacy text answers.
 */
export function inferSelectedValuesFromAnswer(
  answerText: string,
  options: readonly NornRequestOption[],
  selectionMode: NornRequestSelectionMode = "single",
): string[] {
  const trimmed = answerText.trim();
  if (!trimmed || options.length === 0) return [];
  const values = options.map((o) => o.value);
  const labels = options.map((o) => o.label);
  const single = nornInferSelectedSingleMbt(trimmed, values, labels);
  if (single !== undefined) return [single];
  if (selectionMode === "multiple") {
    const parts = nornSplitAnswerTokens(trimmed, { allowNewline: true, allowIdeographicComma: true });
    return nornMatchSelectedPartsMbt(parts, values, labels);
  }
  return [];
}
