import {
  nornSplitAnswerTokens,
  nornStripTrailingRecommended,
} from "@xmatrix/core-mbt";

/**
 * Canonical schema and pure parsers for Norn live-document Redex Cards
 * (`nornRequest` metadata + `nornResolution` settled attribution).
 *
 * Keeps Hub and Web aligned on a single source of truth for rich options
 * (natural-language labels, descriptions, previews, recommendations,
 * multi-select, freeform "Other"), symmetric Human/Agent holders, and
 * structured resolution attribution.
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

export type NornRequestResolutionStatus =
  | "answered"
  | "refused"
  | "broke"
  | "no_reply"
  | "cancelled"
  | "revoked"
  | "delegated"
  | "given_back";

export interface NornRequestResolution {
  status: NornRequestResolutionStatus;
  /** Clearly distinguishes Human vs AI vs System timeout/program settlement. */
  actorKind: "person" | "agent" | "system";
  actorLabel: string;
  actorId?: string;
  /** Canonical option values selected (single or multi-select). */
  selectedValues?: string[];
  /** Freeform text, custom "Other" text, or rationale summary. */
  text?: string;
  /** Who originally delegated this request before it was answered. */
  delegatedBy?: string;
  /** When status === "delegated", who now holds the request. */
  delegatedTo?: string;
  /** For Agent answers, the channel messageId carrying the full reply (proof term). */
  answerMessageId?: string;
  /** Timeout default applied when status === "no_reply". */
  otherwise?: string;
  /** True when a person revised an already-settled decision in place. */
  revised?: boolean;
  /** Previous answer text recorded when `revised === true`. */
  previousText?: string;
  /** Structured per-question answers for multi-question forms. */
  formAnswers?: Record<string, string[]>;
  at?: string;
}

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

export const NORN_CARD_PRESENTATION_PREFIX = "// @xmatrix-card ";

const MAX_OPTIONS = 24;
const MAX_SUGGESTIONS = 12;
const MAX_HEADER_LEN = 48;
const MAX_LABEL_LEN = 200;
const MAX_DESC_LEN = 600;
const MAX_PREVIEW_LEN = 4000;
const MAX_PRESENTATION_JSON_BYTES = 16 * 1024;

const VALID_RESOLUTION_STATUSES: ReadonlySet<string> = new Set<NornRequestResolutionStatus>([
  "answered", "refused", "broke", "no_reply", "cancelled", "revoked", "delegated", "given_back",
]);

function trimBounded(value: unknown, maxLen: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return trimmed.length > maxLen ? trimmed.slice(0, maxLen) : trimmed;
}

function normalizeRichOption(raw: unknown): NornRequestOption | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const rec = raw as Record<string, unknown>;
  const label = trimBounded(rec.label, MAX_LABEL_LEN) ?? trimBounded(rec.value, MAX_LABEL_LEN);
  const value = trimBounded(rec.value, MAX_LABEL_LEN) ?? label;
  if (!label || !value) return null;
  const description = trimBounded(rec.description, MAX_DESC_LEN);
  const preview = typeof rec.preview === "string" && rec.preview.trim()
    ? rec.preview.trim().slice(0, MAX_PREVIEW_LEN)
    : undefined;
  const recommended = rec.recommended === true ? true : undefined;
  const takesWords = rec.takesWords === true || value.includes("(") ? true : undefined;
  return {
    value,
    label,
    ...(description ? { description } : {}),
    ...(preview ? { preview } : {}),
    ...(recommended ? { recommended } : {}),
    ...(takesWords ? { takesWords } : {}),
  };
}

/**
 * Parses an option shorthand string written by an Agent in a marker attribute or
 * bullet list:
 * - `Approve` -> `{ value: "Approve", label: "Approve" }`
 * - `[推荐] 保留未选项淡化对比 :: 3项以内直接展开` -> recommended + label + description
 * - `KeepOpen=保留未选项 :: 3项以内直接展开` -> explicit value + label + description
 * - `Option A | Tradeoff summary` -> label + description
 */
export function parseNornRequestOptionShorthand(raw: string): NornRequestOption | null {
  let rest = raw.trim();
  if (!rest) return null;
  let recommended = false;
  const leadingRec = /^(?:\[(?:推荐|recommended)\]|(?:推荐|recommended)[:：])\s*/iu.exec(rest);
  if (leadingRec) {
    recommended = true;
    rest = rest.slice(leadingRec[0].length).trim();
  }
  const trailingRec = nornStripTrailingRecommended(rest);
  if (trailingRec.matched) {
    recommended = true;
    rest = trailingRec.text.trim();
  }
  let description: string | undefined;
  const splitSep = rest.includes("::") ? "::" : rest.includes(" | ") ? " | " : null;
  if (splitSep) {
    const idx = rest.indexOf(splitSep);
    description = trimBounded(rest.slice(idx + splitSep.length), MAX_DESC_LEN);
    rest = rest.slice(0, idx).trim();
  }
  let value = rest;
  let label = rest;
  const eqMatch = /^([A-Z][A-Za-z0-9]{0,40})=(.+)$/u.exec(rest);
  if (eqMatch) {
    value = eqMatch[1]!.trim();
    label = eqMatch[2]!.trim();
  }
  // Check trailing (Recommended) / (推荐) on the label part as well.
  const labelRec = nornStripTrailingRecommended(label);
  if (labelRec.matched) {
    recommended = true;
    label = labelRec.text.trim();
    if (!eqMatch) value = label;
  }
  const boundedLabel = trimBounded(label, MAX_LABEL_LEN);
  const boundedValue = trimBounded(value, MAX_LABEL_LEN);
  if (!boundedLabel || !boundedValue) return null;
  const takesWords = boundedValue.includes("(") ? true : undefined;
  return {
    value: boundedValue,
    label: boundedLabel,
    ...(description ? { description } : {}),
    ...(recommended ? { recommended: true } : {}),
    ...(takesWords ? { takesWords } : {}),
  };
}

function normalizeFormQuestion(raw: unknown, index: number): NornRequestFormQuestion | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const rec = raw as Record<string, unknown>;
  const label = trimBounded(rec.label, MAX_DESC_LEN);
  if (!label) return null;
  const id = trimBounded(rec.id, 80) ?? `q${index + 1}`;
  const header = trimBounded(rec.header, MAX_HEADER_LEN);
  const selectionMode: NornRequestSelectionMode = rec.selectionMode === "multiple" ? "multiple" : "single";
  const options = Array.isArray(rec.options)
    ? rec.options.slice(0, MAX_OPTIONS).map(normalizeRichOption).filter((item): item is NornRequestOption => item !== null)
    : [];
  const allowOther = rec.allowOther === true || options.length === 0;
  return { id, label, ...(header ? { header } : {}), selectionMode, allowOther, options };
}

function normalizeHarnessBridge(raw: unknown): NornRequestHarnessBridge | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const rec = raw as Record<string, unknown>;
  const requestKey = trimBounded(rec.requestKey, 200);
  if (!requestKey) return undefined;
  const harness = trimBounded(rec.harness, 80);
  const source = trimBounded(rec.source, 80);
  const cardMessageId = trimBounded(rec.cardMessageId, 240);
  const instanceId = trimBounded(rec.instanceId, 300);
  return {
    requestKey,
    ...(harness ? { harness } : {}),
    ...(source ? { source } : {}),
    ...(cardMessageId ? { cardMessageId } : {}),
    ...(instanceId ? { instanceId } : {}),
  };
}

export function normalizeNornCardPresentation(raw: unknown): NornRequestCardPresentation | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const rec = raw as Record<string, unknown>;
  const header = trimBounded(rec.header, MAX_HEADER_LEN);
  const selectionMode: NornRequestSelectionMode | undefined =
    rec.selectionMode === "multiple" ? "multiple" : rec.selectionMode === "single" ? "single" : undefined;
  const allowOther = typeof rec.allowOther === "boolean" ? rec.allowOther : undefined;
  const richOptions = Array.isArray(rec.richOptions)
    ? rec.richOptions.slice(0, MAX_OPTIONS).map(normalizeRichOption).filter((item): item is NornRequestOption => item !== null)
    : undefined;
  const questions = Array.isArray(rec.questions)
    ? rec.questions.slice(0, 8).map(normalizeFormQuestion).filter((item): item is NornRequestFormQuestion => item !== null)
    : undefined;
  const harnessBridge = normalizeHarnessBridge(rec.harnessBridge);
  const suggestions = Array.isArray(rec.suggestions)
    ? rec.suggestions.slice(0, MAX_SUGGESTIONS)
        .map((item) => trimBounded(item, MAX_LABEL_LEN))
        .filter((item): item is string => Boolean(item))
    : undefined;
  const hasAny = Boolean(
    header || selectionMode || allowOther !== undefined || richOptions?.length || questions?.length || harnessBridge || suggestions?.length,
  );
  if (!hasAny) return undefined;
  return {
    ...(header ? { header } : {}),
    ...(selectionMode ? { selectionMode } : {}),
    ...(allowOther !== undefined ? { allowOther } : {}),
    ...(richOptions?.length ? { richOptions } : {}),
    ...(questions?.length ? { questions } : {}),
    ...(harnessBridge ? { harnessBridge } : {}),
    ...(suggestions?.length ? { suggestions } : {}),
  };
}

/** Encodes presentation metadata as a single-line Norn comment header. */
export function serializeNornCardPresentation(presentation: NornRequestCardPresentation | undefined): string | null {
  const normalized = normalizeNornCardPresentation(presentation);
  if (!normalized) return null;
  const json = JSON.stringify(normalized);
  if (json.length > MAX_PRESENTATION_JSON_BYTES) return null;
  return `${NORN_CARD_PRESENTATION_PREFIX}${json}`;
}

/** Extracts `// @xmatrix-card {...}` presentation metadata from Norn source. */
export function parseNornCardPresentation(source: string): NornRequestCardPresentation | undefined {
  for (const line of source.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith(NORN_CARD_PRESENTATION_PREFIX)) {
      const payload = trimmed.slice(NORN_CARD_PRESENTATION_PREFIX.length).trim();
      if (!payload || payload.length > MAX_PRESENTATION_JSON_BYTES) return undefined;
      try {
        return normalizeNornCardPresentation(JSON.parse(payload));
      } catch {
        return undefined;
      }
    }
    if (!trimmed.startsWith("//")) break;
  }
  return undefined;
}

export function parseNornRequestResolution(raw: unknown): NornRequestResolution | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const rec = raw as Record<string, unknown>;
  if (typeof rec.status !== "string" || !VALID_RESOLUTION_STATUSES.has(rec.status)) return undefined;
  const actorKind = rec.actorKind === "person" || rec.actorKind === "agent" || rec.actorKind === "system"
    ? rec.actorKind
    : undefined;
  const actorLabel = trimBounded(rec.actorLabel, 160);
  if (!actorKind || !actorLabel) return undefined;
  const actorId = trimBounded(rec.actorId, 200);
  const selectedValues = Array.isArray(rec.selectedValues)
    ? rec.selectedValues
        .slice(0, MAX_OPTIONS)
        .map((v) => trimBounded(v, MAX_LABEL_LEN))
        .filter((v): v is string => Boolean(v))
    : undefined;
  const text = trimBounded(rec.text, 4000);
  const delegatedBy = trimBounded(rec.delegatedBy, 160);
  const delegatedTo = trimBounded(rec.delegatedTo, 160);
  const answerMessageId = trimBounded(rec.answerMessageId, 240);
  const otherwise = trimBounded(rec.otherwise, MAX_LABEL_LEN);
  const revised = rec.revised === true ? true : undefined;
  const previousText = trimBounded(rec.previousText, 4000);
  const formAnswers = rec.formAnswers && typeof rec.formAnswers === "object" && !Array.isArray(rec.formAnswers)
    ? Object.fromEntries(
        Object.entries(rec.formAnswers as Record<string, unknown>)
          .slice(0, 12)
          .map(([k, v]) => [
            k,
            Array.isArray(v)
              ? v.slice(0, MAX_OPTIONS).map((item) => trimBounded(item, MAX_LABEL_LEN)).filter((item): item is string => Boolean(item))
              : [],
          ])
          .filter(([, values]) => values.length > 0),
      )
    : undefined;
  const at = trimBounded(rec.at, 64);
  return {
    status: rec.status as NornRequestResolutionStatus,
    actorKind,
    actorLabel,
    ...(actorId ? { actorId } : {}),
    ...(selectedValues?.length ? { selectedValues } : {}),
    ...(text ? { text } : {}),
    ...(delegatedBy ? { delegatedBy } : {}),
    ...(delegatedTo ? { delegatedTo } : {}),
    ...(answerMessageId ? { answerMessageId } : {}),
    ...(otherwise ? { otherwise } : {}),
    ...(revised ? { revised: true } : {}),
    ...(previousText ? { previousText } : {}),
    ...(formAnswers && Object.keys(formAnswers).length > 0 ? { formAnswers } : {}),
    ...(at ? { at } : {}),
  };
}

export function parseNornRequestCardMetadata(metadata: Record<string, unknown> | undefined): NornRequestCardMetadata | null {
  const value = metadata?.nornRequest;
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const text = (field: unknown) => (typeof field === "string" && field.trim() ? field : undefined);
  const ref = text(record.ref);
  const verb = text(record.verb);
  const holder = text(record.holder);
  const asked = text(record.text);
  const holderUserId = text(record.holderUserId) ?? null;
  const holderInstanceId = text(record.holderInstanceId) ?? null;
  const holderKind: NornRequestHolderKind = record.holderKind === "agent"
    ? "agent"
    : record.holderKind === "person"
      ? "person"
      : holderUserId
        ? "person"
        : "agent";
  if (!ref || !verb || !holder || !asked) return null;
  if (holderKind === "person" && !holderUserId) return null;
  const presentation = normalizeNornCardPresentation(record);
  return {
    ref,
    verb,
    holder,
    holderKind,
    holderUserId,
    ...(holderInstanceId ? { holderInstanceId } : {}),
    text: asked,
    about: text(record.about) ?? null,
    context: text(record.context) ?? null,
    options: Array.isArray(record.options)
      ? record.options.filter((option): option is string => typeof option === "string")
      : [],
    by: text(record.by) ?? null,
    asker: text(record.asker) ?? null,
    otherwise: text(record.otherwise) ?? null,
    delegatedBy: text(record.delegatedBy) ?? null,
    ...(presentation?.header ? { header: presentation.header } : {}),
    ...(presentation?.selectionMode ? { selectionMode: presentation.selectionMode } : {}),
    ...(presentation?.allowOther !== undefined ? { allowOther: presentation.allowOther } : {}),
    ...(presentation?.richOptions?.length ? { richOptions: presentation.richOptions } : {}),
    ...(presentation?.questions?.length ? { questions: presentation.questions } : {}),
    ...(presentation?.harnessBridge ? { harnessBridge: presentation.harnessBridge } : {}),
    ...(presentation?.suggestions?.length ? { suggestions: presentation.suggestions } : {}),
  };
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
  if (explicitAnswers && Object.keys(explicitAnswers).length > 0) {
    const normalized: Record<string, string[]> = {};
    for (const q of questions) {
      const vals = explicitAnswers[q.id]?.map((v) => v.trim()).filter(Boolean) ?? [];
      if (vals.length > 0) normalized[q.id] = vals;
    }
    if (Object.keys(normalized).length > 0) return normalized;
  }
  const trimmed = answerText.trim();
  if (!trimmed || questions.length === 0) return {};
  if (questions.length === 1) {
    const only = questions[0]!;
    if (only.selectionMode === "multiple") {
      const parts = nornSplitAnswerTokens(trimmed, { allowNewline: true, allowIdeographicComma: false });
      return parts.length ? { [only.id]: parts } : {};
    }
    return { [only.id]: [trimmed] };
  }
  const result: Record<string, string[]> = {};
  const lines = trimmed.split("\n").map((l) => l.trim()).filter(Boolean);
  for (const line of lines) {
    const sep = line.indexOf(":");
    if (sep <= 0) continue;
    const key = line.slice(0, sep).trim();
    const val = line.slice(sep + 1).trim();
    if (!val) continue;
    const q = questions.find((cand) => cand.id === key || cand.label === key || cand.header === key);
    if (!q) continue;
    result[q.id] = q.selectionMode === "multiple"
      ? nornSplitAnswerTokens(val, { allowNewline: false, allowIdeographicComma: false })
      : [val];
  }
  if (Object.keys(result).length === 0) {
    result[questions[0]!.id] = [trimmed];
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
  const exact = options.find((opt) => opt.value === trimmed || opt.label === trimmed);
  if (exact) return [exact.value];
  // Parameterized Norn constructor answer such as `High("reason")` -> matches `High(say why)`
  const ctorMatch = /^([A-Z][A-Za-z0-9]*)\(/u.exec(trimmed);
  if (ctorMatch) {
    const byCtor = options.find((opt) => opt.value.startsWith(`${ctorMatch[1]}(`));
    if (byCtor) return [byCtor.value];
  }
  if (selectionMode === "multiple") {
    const parts = nornSplitAnswerTokens(trimmed, { allowNewline: true, allowIdeographicComma: true });
    const matched: string[] = [];
    for (const part of parts) {
      const opt = options.find((candidate) => candidate.value === part || candidate.label === part);
      if (opt && !matched.includes(opt.value)) matched.push(opt.value);
    }
    return matched;
  }
  return [];
}
