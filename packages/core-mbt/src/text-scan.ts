import {
  collaborator_fence_step,
  find_trailing_condition_summon_field,
  has_trailing_handoff_incomplete,
  markdown_parse_fence_line,
  norn_split_next_token,
  norn_strip_trailing_recommended_end,
  scan_trailing_field_prefix_word,
} from "#mbt";
import { int, nat, toUtf16Codes } from "./primitives.js";

// --- Formally verified O(n) single-pass text scanners (Z3-proved termination & bounds) ---

export type MarkdownFenceKind = "none" | "backtick" | "tilde";

const FENCE_KINDS = ["none", "backtick", "tilde"] as const;

export function markdownParseFenceLine(line: string): {
  readonly kind: MarkdownFenceKind;
  readonly kindCode: number;
  readonly markerLen: number;
  readonly info: string;
  readonly isCloseOnly: boolean;
} {
  const raw = markdown_parse_fence_line(toUtf16Codes(line)) as {
    kind: number;
    marker_len: number;
    info_start: number;
    info_end: number;
    is_close_only: boolean;
  };
  return {
    kind: FENCE_KINDS[raw.kind] ?? "none",
    kindCode: raw.kind,
    markerLen: raw.marker_len,
    info: raw.kind > 0 && raw.info_start < raw.info_end ? line.slice(raw.info_start, raw.info_end) : "",
    isCloseOnly: raw.is_close_only,
  };
}

export function collaboratorFenceStep(i: {
  readonly openKindCode: number;
  readonly openLen: number;
  readonly activeStart: number;
  readonly lineIndex: number;
  readonly lineKindCode: number;
  readonly lineMarkerLen: number;
  readonly lineIsCloseOnly: boolean;
  readonly lineIsCollabInfo: boolean;
}): {
  readonly nextOpenKindCode: number;
  readonly nextOpenLen: number;
  readonly nextActiveStart: number;
  readonly emittedSpan: boolean;
  readonly spanStart: number;
  readonly spanEnd: number;
} {
  const raw = collaborator_fence_step(
    int(i.openKindCode),
    nat(i.openLen),
    int(i.activeStart),
    nat(i.lineIndex),
    int(i.lineKindCode),
    nat(i.lineMarkerLen),
    i.lineIsCloseOnly,
    i.lineIsCollabInfo,
  ) as {
    next_open_kind: number;
    next_open_len: number;
    next_active_start: number;
    emitted_span: boolean;
    span_start: number;
    span_end: number;
  };
  return {
    nextOpenKindCode: raw.next_open_kind,
    nextOpenLen: raw.next_open_len,
    nextActiveStart: raw.next_active_start,
    emittedSpan: raw.emitted_span,
    spanStart: raw.span_start,
    spanEnd: raw.span_end,
  };
}

export function nornStripTrailingRecommended(text: string): {
  readonly matched: boolean;
  readonly text: string;
} {
  if (!text) return { matched: false, text };
  const res = norn_strip_trailing_recommended_end(toUtf16Codes(text)) as {
    matched: boolean;
    trimmed_end: number;
  };
  return res.matched
    ? { matched: true, text: text.slice(0, res.trimmed_end) }
    : { matched: false, text };
}

export function nornSplitAnswerTokens(
  text: string,
  options: { readonly allowNewline: boolean; readonly allowIdeographicComma: boolean },
): string[] {
  if (!text) return [];
  const codes = toUtf16Codes(text);
  const tokens: string[] = [];
  let cursor = 0;
  while (cursor < codes.length) {
    const step = norn_split_next_token(
      codes,
      cursor,
      options.allowNewline,
      options.allowIdeographicComma,
    ) as {
      found: boolean;
      token_start: number;
      token_end: number;
      next_index: number;
    };
    if (!step.found) break;
    tokens.push(text.slice(step.token_start, step.token_end));
    cursor = step.next_index;
  }
  return tokens;
}

function sliceScanBounds(
  text: string,
  scan: (codes: number[]) => unknown,
): string | null {
  const bounds = scan(toUtf16Codes(text)) as { span_start: number; span_end: number };
  return bounds.span_end > bounds.span_start ? text.slice(bounds.span_start, bounds.span_end) : null;
}

export const scanTrailingFieldPrefixWord = (text: string): string | null =>
  text ? sliceScanBounds(text, scan_trailing_field_prefix_word) : null;

export const hasTrailingHandoffIncomplete = (text: string): boolean =>
  Boolean(text && text.includes(":handoff:") && has_trailing_handoff_incomplete(toUtf16Codes(text)));

export const findTrailingConditionSummonField = (text: string): string | null =>
  text && text.includes(":") ? sliceScanBounds(text, find_trailing_condition_summon_field) : null;
