import {
  buildTracedLineRows as mbtBuildTracedLineRows,
  formatInlineTraceSummary as mbtFormatInlineTraceSummary,
  lineRangeOffsets as mbtLineRangeOffsets,
  matchOwnedCardIndexForRequest,
  splitHighlightedHtmlLines as mbtSplitHighlightedHtmlLines,
  summarizeTraceHeader as mbtSummarizeTraceHeader,
} from "#mbt/lib_core";
import {
  parseNornRequestCardMetadata,
  type NornRequestCardMetadata,
  type PageProgramLineTrace,
  type PageProgramRequest,
  type PageProgramStatus,
  type PageProgramTraceStatus,
} from "@xmatrix/protocol";

export interface TracedLineRow {
  /** 1-based line number in the Norn code block. */
  readonly lineNumber: number;
  /** Raw unhighlighted source text for this line. */
  readonly rawText: string;
  /** Highlighted HTML fragment for this line (valid balanced tags), or null when unhighlighted. */
  readonly highlightedHtml: string | null;
  /** Trace entry anchored on this line (gutter mark + inline right-side pill). */
  readonly entry?: PageProgramLineTrace;
  /** Enclosing span status covering this line (for multi-line highlight/dimming). */
  readonly spanStatus?: PageProgramTraceStatus;
}

export interface InlineTraceSummary {
  /** Primary short text shown in the inline pill (e.g. `GET /sites`, `19`, `list<20>`). */
  readonly primary: string;
  /** Optional secondary compact meta chips (e.g. shape `list<20>`, duration `1.0s`, `×3`). */
  readonly shape?: string;
  readonly duration?: string;
  readonly hits?: number;
  readonly private?: boolean;
  readonly note?: string;
  readonly request?: PageProgramRequest;
  readonly inspectable: boolean;
}

/**
 * Splits highlight.js HTML across `\n` boundaries while keeping every line's
 * `<span ...>...</span>` tags balanced (so multi-line strings/comments render cleanly
 * inside per-line DOM rows without broken markup).
 */
/** @testonly */
export function splitHighlightedHtmlLines(html: string): string[] {
  return [...mbtSplitHighlightedHtmlLines(html)];
}

/**
 * Projects raw Norn source lines, optional highlighted HTML, and Hub `PageProgramLineTrace[]`
 * into ordered per-line rows ready for Flow React rendering.
 */
export function buildTracedLineRows(
  source: string,
  highlightedHtml: string | null,
  trace: readonly PageProgramLineTrace[],
): TracedLineRow[] {
  const rows = mbtBuildTracedLineRows(
    source,
    highlightedHtml ?? undefined,
    trace.map((entry) => ({
      startLine: entry.startLine,
      endLine: entry.endLine,
      anchorLine: entry.anchorLine,
      status: entry.status,
    })),
  );
  return rows.map((row) => ({
    lineNumber: row.lineNumber,
    rawText: row.rawText,
    highlightedHtml: row.highlightedHtml ?? null,
    ...(row.hasEntry && row.entryIndex >= 0 ? { entry: trace[row.entryIndex] } : {}),
    ...(row.spanStatus ? { spanStatus: row.spanStatus as PageProgramTraceStatus } : {}),
  }));
}

/**
 * Computes the 0-based UTF-16 `[from, to)` offset range of 1-based line range `[startLine, endLine]`
 * within a code block's text content (used by ProseMirror inline decorations).
 */
export function lineRangeOffsets(
  source: string,
  startLine: number,
  endLine: number,
): { from: number; to: number; anchorEnd: number } | null {
  const offsets = mbtLineRangeOffsets(source, startLine, endLine);
  return offsets ? { from: offsets.from, to: offsets.to, anchorEnd: offsets.anchorEnd } : null;
}

/**
 * Shared pure formatter for both Flow React pills and Page ProseMirror inline trace widgets.
 * Returns null for silent rows (e.g. `let readSites = Actions.action(...)` with only a gutter mark).
 */
export function formatInlineTraceSummary(
  entry: PageProgramLineTrace,
  requests: readonly PageProgramRequest[],
): InlineTraceSummary | null {
  const req = entry.requestIndex !== undefined ? requests[entry.requestIndex] : undefined;
  const summary = mbtFormatInlineTraceSummary(
    {
      kind: entry.kind,
      status: entry.status,
      hasRequest: Boolean(req),
      hasHits: typeof entry.hits === "number",
      hits: entry.hits ?? 0,
      shape: entry.shape ?? "",
      note: entry.note ?? "",
      isPrivate: Boolean(entry.private),
      hasInlineText: entry.inlineText !== undefined,
      inlineText: entry.inlineText ?? "",
      hasPreview: Boolean(entry.preview),
      previewKind: entry.preview?.kind ?? "",
    },
    req
      ? {
          holder: req.holder,
          reply: req.reply ?? "",
          outcome: req.outcome ?? "",
          hasDurationMs: typeof req.durationMs === "number",
          durationMs: req.durationMs ?? 0,
          hasEffect: Boolean(req.effect),
          effectMethod: req.effect?.method ?? "",
          effectTarget: req.effect?.target ?? "",
          effectAction: req.effect?.action ?? "",
          effectShape: req.effect?.shape ?? "",
          effectPrivate: Boolean(req.effect?.private),
          effectAppName: req.effect?.appName ?? "",
        }
      : undefined,
  );
  if (!summary) return null;
  return {
    primary: summary.primary,
    ...(summary.shape ? { shape: summary.shape } : {}),
    ...(summary.duration ? { duration: summary.duration } : {}),
    ...(summary.hasHits ? { hits: summary.hits } : {}),
    ...(summary.isPrivate ? { private: true } : {}),
    ...(summary.note ? { note: summary.note } : {}),
    ...(summary.attachRequest && req ? { request: req } : {}),
    inspectable: summary.inspectable,
  };
}

export interface TraceHeaderStamp {
  readonly tone: "done" | "waiting" | "failed";
  readonly label: string;
}

/** Concise editorial header stamp for a traced Norn manuscript sheet. */
export function summarizeTraceHeader(program: PageProgramStatus): TraceHeaderStamp | null {
  const trace = program.trace;
  if (!trace || trace.length === 0) return null;
  const stamp = mbtSummarizeTraceHeader(
    program.state,
    typeof program.durationMs === "number",
    program.durationMs ?? 0,
    trace.map((t) => ({
      anchorLine: t.anchorLine,
      status: t.status,
      hasRequestIndex: t.requestIndex !== undefined,
      requestIndex: t.requestIndex ?? -1,
    })),
    program.requests.map((r) => ({
      hasEffect: Boolean(r.effect),
      effectAppName: r.effect?.appName ?? "",
      holder: r.holder,
    })),
  );
  if (!stamp) return null;
  return {
    tone: stamp.tone === "failed" ? "failed" : stamp.tone === "waiting" ? "waiting" : "done",
    label: stamp.label,
  };
}

export interface OwnedCardCandidate<T> {
  readonly item: T;
  readonly card: NornRequestCardMetadata;
  readonly settled: boolean;
}

/** Parses absorbed timeline items into typed `OwnedCardCandidate`s with settled state. */
export function extractOwnedCardCandidates<
  T extends { metadata?: Record<string, unknown>; commandNotices?: readonly { body?: string; nornResolution?: unknown }[] },
>(items: readonly T[]): OwnedCardCandidate<T>[] {
  const out: OwnedCardCandidate<T>[] = [];
  for (const item of items) {
    const card = parseNornRequestCardMetadata(item.metadata);
    if (!card) continue;
    const notice = item.commandNotices?.[0];
    const settled = Boolean(notice?.body || notice?.nornResolution);
    out.push({ item, card, settled });
  }
  return out;
}

/**
 * Matches one `PageProgramRequest` from `program.requests` to its absorbed same-channel
 * `norn:<ref>:0` card message, preferring open cards for waiting lines and settled cards
 * for completed lines, using exact `(holder, text)` parity.
 */
export function matchOwnedCardForRequest<T>(
  request: PageProgramRequest | undefined,
  status: PageProgramTraceStatus,
  candidates: readonly OwnedCardCandidate<T>[],
): OwnedCardCandidate<T> | undefined {
  if (!request || candidates.length === 0) return undefined;
  const idx = matchOwnedCardIndexForRequest(
    request.text,
    request.holder,
    status,
    candidates.map((c) => ({ text: c.card.text, holder: c.card.holder, settled: c.settled })),
  );
  return idx >= 0 ? candidates[idx] : undefined;
}
