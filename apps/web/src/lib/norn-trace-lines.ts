import {
  parseNornRequestCardMetadata,
  type NornRequestCardMetadata,
  type PageProgramLineTrace,
  type PageProgramRequest,
  type PageProgramStatus,
  type PageProgramTraceStatus,
} from "@xmatrix/protocol";
import { formatDurationMs } from "./evaluated-value";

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

const SPAN_PRIORITY: Record<PageProgramTraceStatus, number> = {
  failed: 6,
  waiting: 5,
  active: 4,
  skipped: 3,
  unreached: 2,
  done: 1,
};

/**
 * Splits highlight.js HTML across `\n` boundaries while keeping every line's
 * `<span ...>...</span>` tags balanced (so multi-line strings/comments render cleanly
 * inside per-line DOM rows without broken markup).
 */
export function splitHighlightedHtmlLines(html: string): string[] {
  const lines: string[] = [];
  const openTags: string[] = [];
  let current = "";
  let i = 0;

  while (i < html.length) {
    const ch = html[i]!;
    if (ch === "<") {
      const closeIdx = html.indexOf(">", i);
      if (closeIdx < 0) {
        current += html.slice(i);
        break;
      }
      const tag = html.slice(i, closeIdx + 1);
      if (tag.startsWith("</")) {
        openTags.pop();
      } else if (!tag.endsWith("/>") && !tag.startsWith("<!")) {
        openTags.push(tag);
      }
      current += tag;
      i = closeIdx + 1;
      continue;
    }
    if (ch === "\n") {
      for (let k = openTags.length - 1; k >= 0; k--) current += "</span>";
      lines.push(current);
      current = openTags.join("");
      i += 1;
      continue;
    }
    current += ch;
    i += 1;
  }
  lines.push(current);
  return lines;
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
  const normalized = source.replace(/\r\n/gu, "\n");
  const rawLines = normalized.split("\n");
  const htmlLines = highlightedHtml !== null
    ? splitHighlightedHtmlLines(highlightedHtml.replace(/\r\n/gu, "\n"))
    : null;

  const anchorMap = new Map<number, PageProgramLineTrace>();
  const spanMap = new Map<number, PageProgramTraceStatus>();
  for (const entry of trace) {
    anchorMap.set(entry.anchorLine, entry);
    for (let line = entry.startLine; line <= entry.endLine; line++) {
      const prev = spanMap.get(line);
      if (!prev || SPAN_PRIORITY[entry.status] > SPAN_PRIORITY[prev]) {
        spanMap.set(line, entry.status);
      }
    }
  }

  return rawLines.map((rawText, idx) => {
    const lineNumber = idx + 1;
    const entry = anchorMap.get(lineNumber);
    const spanStatus = spanMap.get(lineNumber);
    return {
      lineNumber,
      rawText,
      highlightedHtml: htmlLines ? (htmlLines[idx] ?? "") : null,
      ...(entry ? { entry } : {}),
      ...(spanStatus ? { spanStatus } : {}),
    };
  });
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
  if (startLine < 1 || endLine < startLine) return null;
  const lines = source.split("\n");
  if (startLine > lines.length) return null;
  const clampedEnd = Math.min(endLine, lines.length);
  let from = 0;
  for (let i = 0; i < startLine - 1; i++) from += lines[i]!.length + 1;
  const anchorEnd = from + lines[startLine - 1]!.length;
  let to = from;
  for (let i = startLine - 1; i < clampedEnd; i++) {
    to += lines[i]!.length + (i < clampedEnd - 1 ? 1 : 0);
  }
  return { from, to, anchorEnd };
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
  const hits = entry.hits && entry.hits > 1 ? entry.hits : undefined;

  if (entry.kind === "loop") {
    const rounds = entry.hits ?? 0;
    const label = rounds > 0 ? `${rounds} ${rounds === 1 ? "round" : "rounds"}` : "loop";
    const statusWord = entry.status === "active" ? "active" : "waiting";
    return {
      primary: `${label} · ${statusWord}`,
      ...(req ? { request: req } : {}),
      inspectable: Boolean(req),
    };
  }

  if (req) {
    const duration = formatDurationMs(req.durationMs);
    if (req.effect) {
      const targetText = `${req.effect.method ? `${req.effect.method} ` : ""}${req.effect.target ?? req.effect.action}`;
      const shape = entry.shape ?? req.effect.shape;
      const note = entry.status === "waiting"
        ? "running…"
        : entry.status === "failed"
          ? (entry.note ?? req.reply ?? req.outcome ?? "failed")
          : undefined;
      return {
        primary: targetText,
        ...(shape ? { shape } : {}),
        ...(duration ? { duration } : {}),
        ...(hits ? { hits } : {}),
        ...(entry.private || req.effect.private ? { private: true } : {}),
        ...(note ? { note } : {}),
        request: req,
        inspectable: true,
      };
    }
    const holder = req.holder.replace(/^@/u, "");
    const note = entry.status === "waiting"
      ? "waiting"
      : entry.status === "failed"
        ? (entry.note ?? req.reply ?? req.outcome ?? "failed")
        : req.reply
          ? req.reply.replace(/\s+/gu, " ").trim().slice(0, 60)
          : "answered";
    return {
      primary: `@${holder}`,
      ...(duration ? { duration } : {}),
      ...(hits ? { hits } : {}),
      note,
      request: req,
      inspectable: true,
    };
  }

  if (entry.status === "failed" && entry.note) {
    return {
      primary: entry.note,
      inspectable: false,
    };
  }

  if (entry.status === "waiting") {
    return {
      primary: entry.note ?? "waiting…",
      inspectable: false,
    };
  }

  if (entry.kind === "return") {
    const primary = entry.inlineText ?? entry.shape ?? "done";
    return {
      primary,
      ...(entry.inlineText && entry.shape ? { shape: entry.shape } : {}),
      inspectable: Boolean(entry.preview),
    };
  }

  if (entry.private && entry.shape) {
    return {
      primary: entry.shape,
      private: true,
      ...(hits ? { hits } : {}),
      inspectable: false,
    };
  }

  if (entry.inlineText !== undefined) {
    return {
      primary: entry.inlineText,
      ...(entry.shape ? { shape: entry.shape } : {}),
      ...(hits ? { hits } : {}),
      inspectable: Boolean(entry.preview && (entry.preview.kind === "record" || entry.preview.kind === "list" || entry.preview.kind === "variant")),
    };
  }

  if (entry.shape) {
    return {
      primary: entry.shape,
      ...(hits ? { hits } : {}),
      inspectable: Boolean(entry.preview),
    };
  }

  return null;
}

export interface TraceHeaderStamp {
  readonly tone: "done" | "waiting" | "failed";
  readonly label: string;
}

/** Concise editorial header stamp for a traced Norn manuscript sheet. */
export function summarizeTraceHeader(program: PageProgramStatus): TraceHeaderStamp | null {
  const trace = program.trace;
  if (!trace || trace.length === 0) return null;
  const duration = formatDurationMs(program.durationMs);
  const failed = trace.find((t) => t.status === "failed");
  if (failed || program.state === "failed") {
    return {
      tone: "failed",
      label: failed ? `Failed · L${failed.anchorLine}` : "Failed",
    };
  }
  const waiting = trace.find((t) => t.status === "waiting" || t.status === "active");
  if (waiting || program.state === "running" || program.state === "draining") {
    const req = waiting?.requestIndex !== undefined ? program.requests[waiting.requestIndex] : undefined;
    const who = req?.effect
      ? req.effect.appName
      : req
        ? req.holder
        : waiting
          ? `L${waiting.anchorLine}`
          : undefined;
    return {
      tone: "waiting",
      label: who ? `Waiting · ${who}` : "Running…",
    };
  }
  const executedCount = trace.filter((t) => t.status === "done").length;
  const parts: string[] = [];
  if (executedCount > 0) parts.push(`${executedCount} ${executedCount === 1 ? "step" : "steps"}`);
  if (duration) parts.push(duration);
  return {
    tone: "done",
    label: parts.join(" · ") || "Done",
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
  const wantText = request.text.trim();
  const wantHolder = request.holder.trim().toLowerCase();
  const matching = candidates.filter((candidate) => (
    candidate.card.text.trim() === wantText
    && candidate.card.holder.trim().toLowerCase() === wantHolder
  ));
  if (matching.length === 0) return undefined;
  if (matching.length === 1) return matching[0];
  const wantSettled = status !== "waiting" && status !== "active";
  return matching.find((c) => c.settled === wantSettled) ?? matching[matching.length - 1];
}
