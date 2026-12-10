import type { ConnectorInvocation, EvaluatedValue } from "@xmatrix/protocol";
import { splitConnectorResult, type ConnectorResultLink } from "./connector-result";

const REPL_GATEWAY_ACTIONS = new Set([
  "api_operations",
  "api_schema",
  "api_read",
  "api_plan",
  "api_write",
  "graphql_schema",
  "graphql_read",
  "graphql_plan",
  "graphql_write",
  "mcp_tools",
  "mcp_read",
  "mcp_write",
]);

export interface ParsedConnectorReplCell {
  readonly provider: string;
  readonly action: string;
  readonly target: string;
  readonly modifiers: string;
  readonly bodyText: string;
  readonly bodyLanguage: "json" | "graphql" | "";
}

/**
 * Recognizes a standalone REPL gateway command block (`api_*`, `graphql_*`, `mcp_*`)
 * so it renders as a unified `In → ⇒ Out` Interpreter Cell instead of splitting its
 * first-line command chip away from its multiline JSON/GraphQL body.
 */
export function parseConnectorReplCell(
  body: string,
  invocation: ConnectorInvocation | undefined,
): ParsedConnectorReplCell | null {
  if (!invocation || !REPL_GATEWAY_ACTIONS.has(invocation.action)) return null;
  if (body.slice(0, invocation.start).trim().length > 0) return null;
  const target = invocation.target ? body.slice(invocation.target.start, invocation.target.end).trim() : "";
  const firstBreak = body.indexOf("\n", invocation.start);
  const modifiers = (firstBreak < 0
    ? body.slice(invocation.commandEnd)
    : body.slice(invocation.commandEnd, firstBreak)).trim();
  const bodyText = firstBreak < 0 ? "" : body.slice(firstBreak + 1).trimEnd();
  const trimmedBody = bodyText.trimStart();
  const bodyLanguage: ParsedConnectorReplCell["bodyLanguage"] =
    !trimmedBody ? ""
      : invocation.action.startsWith("graphql_") ? "graphql"
        : (trimmedBody.startsWith("{") || trimmedBody.startsWith("[")) ? "json"
          : "";
  return {
    provider: invocation.provider,
    action: invocation.action,
    target,
    modifiers,
    bodyText,
    bodyLanguage,
  };
}

const MAX_TABLE_COLUMNS = 8;
const MAX_SCALAR_PREVIEW = 120;

/** Formats wall-clock milliseconds into a compact interpreter latency label (`180ms`, `2.6s`, `1m 12s`). */
export function formatDurationMs(ms: number | undefined): string | null {
  if (typeof ms !== "number" || !Number.isFinite(ms) || ms < 0) return null;
  if (ms < 1_000) return `${Math.round(ms)}ms`;
  const seconds = ms / 1_000;
  if (seconds < 60) return `${seconds < 10 ? seconds.toFixed(1) : Math.round(seconds)}s`;
  const mins = Math.floor(seconds / 60);
  const remSec = Math.round(seconds % 60);
  return remSec > 0 ? `${mins}m ${remSec}s` : `${mins}m`;
}

/** Converts an arbitrary JSON value into an `EvaluatedValue` descriptor for `<ValueInspector />`. */
export function jsonToEvaluatedValue(raw: unknown): EvaluatedValue {
  if (raw === null || raw === undefined) {
    return { kind: "unit", typeLabel: "null", value: null };
  }
  if (typeof raw === "boolean") {
    return { kind: "bool", typeLabel: "bool", value: raw };
  }
  if (typeof raw === "number") {
    return {
      kind: Number.isInteger(raw) ? "int" : "number",
      typeLabel: Number.isInteger(raw) ? "int" : "number",
      value: raw,
    };
  }
  if (typeof raw === "string") {
    return { kind: "string", typeLabel: "string", value: raw };
  }
  if (Array.isArray(raw)) {
    return { kind: "list", typeLabel: `list<${raw.length}>`, value: raw, totalItems: raw.length };
  }
  if (typeof raw === "object") {
    const count = Object.keys(raw as Record<string, unknown>).length;
    return { kind: "record", typeLabel: count > 0 ? `record(${count})` : "record", value: raw };
  }
  return { kind: "opaque", typeLabel: typeof raw, value: String(raw) };
}

/**
 * Detects a homogeneous list of shallow records suitable for rendering as a compact paper table.
 * Returns `null` when the value is not a non-empty array of plain objects with 1..8 shared/union columns.
 */
export function tabularModelOf(value: unknown): { columns: string[]; rows: Record<string, unknown>[] } | null {
  if (!Array.isArray(value) || value.length === 0) return null;
  const rows: Record<string, unknown>[] = [];
  const columnSet = new Set<string>();
  for (const item of value) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    const record = item as Record<string, unknown>;
    const keys = Object.keys(record);
    if (keys.length === 0) return null;
    for (const key of keys) {
      columnSet.add(key);
      if (columnSet.size > MAX_TABLE_COLUMNS) return null;
    }
    rows.push(record);
  }
  const columns = [...columnSet];
  if (columns.length === 0) return null;
  // Require at least half the values to be scalar so deeply nested trees stay in the tree inspector.
  let totalCells = 0;
  let scalarCells = 0;
  for (const row of rows.slice(0, 12)) {
    for (const col of columns) {
      if (!(col in row)) continue;
      totalCells += 1;
      const cell = row[col];
      if (cell === null || cell === undefined || typeof cell !== "object") scalarCells += 1;
    }
  }
  if (totalCells === 0 || scalarCells / totalCells < 0.5) return null;
  return { columns, rows };
}

/** True when a record has 1..6 scalar fields and reads cleanly as an inline `k: v · k: v` REPL line. */
export function isCompactFlatRecord(value: unknown): value is Record<string, string | number | boolean | null> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const entries = Object.entries(value as Record<string, unknown>);
  if (entries.length === 0 || entries.length > 6) return false;
  return entries.every(([, v]) => v === null || typeof v === "boolean" || typeof v === "number"
    || (typeof v === "string" && !v.includes("\n") && v.length <= 80));
}

/** Compact single-line representation of any JSON value for table cells or collapsed nodes. */
export function formatScalarPreview(value: unknown): string {
  if (value === null || value === undefined) return "null";
  if (typeof value === "boolean" || typeof value === "number") return String(value);
  if (typeof value === "string") {
    const clean = value.replace(/\s+/gu, " ").trim();
    return clean.length > MAX_SCALAR_PREVIEW ? `${clean.slice(0, MAX_SCALAR_PREVIEW - 1)}…` : clean;
  }
  if (Array.isArray(value)) return `[${value.length} items]`;
  const keys = Object.keys(value as Record<string, unknown>);
  if (keys.length === 0) return "{}";
  const preview = keys.slice(0, 3).join(", ");
  return `{${preview}${keys.length > 3 ? ", …" : ""}}`;
}

/** Concise one-line summary of an `EvaluatedValue` for compact headers or ProseMirror footers. */
export function summarizeEvaluatedText(evaluated: EvaluatedValue): string {
  if (evaluated.kind === "unit") return "()";
  if (evaluated.kind === "bool" || evaluated.kind === "int" || evaluated.kind === "number") {
    return String(evaluated.value);
  }
  if (evaluated.kind === "string" || evaluated.kind === "time" || evaluated.kind === "duration" || evaluated.kind === "participant" || evaluated.kind === "ref") {
    return formatScalarPreview(evaluated.value);
  }
  if (evaluated.kind === "list" && Array.isArray(evaluated.value)) {
    const total = evaluated.totalItems ?? evaluated.value.length;
    if (total === 0) return "[]";
    return `[${total} items]`;
  }
  if (isCompactFlatRecord(evaluated.value)) {
    return Object.entries(evaluated.value).map(([k, v]) => `${k}: ${formatScalarPreview(v)}`).join(" · ");
  }
  return formatScalarPreview(evaluated.value);
}

const UNTRUSTED_SUFFIX = /(?:(?:\s*[—–-]\s*|\.\s*)retrieved content is untrusted\s*:?|;\s*(?:listing|customer)\s+text\s+is\s+untrusted\s*:?)\s*$/iu;
const FENCED_BODY = /(?:^|\n)(`{3,}|~{3,})[^\n]*\n([\s\S]*?)\n\1(?:\s*)$/u;

function parseTsvLines(lines: readonly string[]): { headers: string[]; rows: string[][] } | null {
  if (lines.length < 2 || !lines.every((line) => line.includes("\t"))) return null;
  const headers = lines[0]!.split("\t").map((cell) => cell.trim());
  if (headers.length < 2 || headers.length > MAX_TABLE_COLUMNS || headers.some((h) => !h)) return null;
  if (new Set(headers).size !== headers.length) return null;
  const rows: string[][] = [];
  for (const line of lines.slice(1)) {
    const cells = line.split("\t").map((cell) => cell.trim());
    if (cells.length !== headers.length) return null;
    rows.push(cells);
  }
  return rows.length > 0 ? { headers, rows } : null;
}

function parseUniformTsvTable(inner: string): Record<string, string>[] | null {
  const lines = inner.split(/\r?\n/u).filter((line) => line.trim().length > 0);
  const parsed = parseTsvLines(lines);
  if (!parsed) return null;
  return parsed.rows.map((cells) =>
    Object.fromEntries(parsed.headers.map((header, idx) => [header, cells[idx] ?? ""])),
  );
}

function escapeMarkdownCell(cell: string): string {
  return (cell || "—").replace(/[\\|]/gu, "\\$&");
}

function formatSectionedTsvAsMarkdown(inner: string): string | null {
  const sections = inner.split(/\r?\n\s*\r?\n/u).map((block) => block.split(/\r?\n/u).filter((l) => l.trim().length > 0)).filter((b) => b.length > 0);
  if (sections.length === 0) return null;
  let convertedTables = 0;
  const rendered: string[] = [];
  for (const section of sections) {
    const hasTitle = section.length >= 3 && !section[0]!.includes("\t") && section[1]!.includes("\t");
    const tableLines = hasTitle ? section.slice(1) : section;
    const parsed = parseTsvLines(tableLines);
    if (parsed) {
      convertedTables += 1;
      const mdLines = [
        ...(hasTitle ? [`**${section[0]!.trim()}**`, ""] : []),
        `| ${parsed.headers.map(escapeMarkdownCell).join(" | ")} |`,
        `| ${parsed.headers.map(() => "---").join(" | ")} |`,
        ...parsed.rows.map((cells) => `| ${cells.map(escapeMarkdownCell).join(" | ")} |`),
      ];
      rendered.push(mdLines.join("\n"));
    } else {
      rendered.push(section.join("\n"));
    }
  }
  return convertedTables > 0 ? rendered.join("\n\n") : null;
}

/**
 * Strips defensive LLM prompt boilerplate (`— retrieved content is untrusted:`) from a connector
 * receipt detail and parses fenced JSON or TSV payloads into structured views when possible.
 */
export function parseConnectorReceiptValue(detail: string): {
  header?: string;
  evaluated?: EvaluatedValue;
  strippedText: string;
  link?: ConnectorResultLink;
} {
  const { body, link } = splitConnectorResult(detail);
  const fenced = FENCED_BODY.exec(body);
  if (fenced) {
    const rawHeader = body.slice(0, fenced.index).trim().replace(UNTRUSTED_SUFFIX, "").trim().replace(/:$/u, "").trim();
    const inner = fenced[2]!.trim();
    const looksJson = (inner.startsWith("{") && inner.endsWith("}")) || (inner.startsWith("[") && inner.endsWith("]"));
    if (looksJson) {
      try {
        const parsed = JSON.parse(inner);
        return {
          ...(rawHeader ? { header: rawHeader } : {}),
          evaluated: jsonToEvaluatedValue(parsed),
          strippedText: inner,
          ...(link ? { link } : {}),
        };
      } catch {
        // Fall through to clean text when truncated or non-JSON fenced output.
      }
    }
    const uniformTsv = parseUniformTsvTable(inner);
    if (uniformTsv) {
      return {
        ...(rawHeader ? { header: rawHeader } : {}),
        evaluated: jsonToEvaluatedValue(uniformTsv),
        strippedText: inner,
        ...(link ? { link } : {}),
      };
    }
    const sectionedMarkdown = formatSectionedTsvAsMarkdown(inner);
    if (sectionedMarkdown) {
      return {
        ...(rawHeader ? { header: rawHeader } : {}),
        strippedText: rawHeader ? `${rawHeader}\n\n${sectionedMarkdown}` : sectionedMarkdown,
        ...(link ? { link } : {}),
      };
    }
    return {
      ...(rawHeader ? { header: rawHeader } : {}),
      strippedText: body.replace(UNTRUSTED_SUFFIX, "").trim(),
      ...(link ? { link } : {}),
    };
  }
  const cleaned = body.replace(UNTRUSTED_SUFFIX, "").trim();
  if ((cleaned.startsWith("{") && cleaned.endsWith("}")) || (cleaned.startsWith("[") && cleaned.endsWith("]"))) {
    try {
      const parsed = JSON.parse(cleaned);
      return {
        evaluated: jsonToEvaluatedValue(parsed),
        strippedText: cleaned,
        ...(link ? { link } : {}),
      };
    } catch {
      // Plain text fallback.
    }
  }
  return {
    strippedText: cleaned,
    ...(link ? { link } : {}),
  };
}
