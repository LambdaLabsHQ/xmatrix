import {
  classifyEvaluatedMeta,
  computeTabularColumns,
  formatCompactFlatRecordSummary,
  formatDurationMs as mbtFormatDurationMs,
  formatScalarPreviewArray,
  formatScalarPreviewObjectKeys,
  formatScalarPreviewString,
  parseConnectorReceiptBody,
  parseConnectorReplCell as mbtParseConnectorReplCell,
} from "#mbt/lib_core";
import {
  shieldLoneSurrogatesInString,
  unshieldLoneSurrogatesInValue,
  type ConnectorInvocation,
  type EvaluatedValue,
} from "@xmatrix/protocol";
import { splitConnectorResult, type ConnectorResultLink } from "./connector-result";

function shieldLoneSurrogates(text: string): { readonly text: string; readonly shielded: boolean } {
  return shieldLoneSurrogatesInString(text);
}

function unshieldLoneSurrogates(text: string): string {
  return unshieldLoneSurrogatesInValue(text);
}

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
  if (!invocation) return null;
  const parsed = mbtParseConnectorReplCell(
    body,
    invocation.provider,
    invocation.action,
    invocation.start,
    invocation.commandEnd,
    Boolean(invocation.target),
    invocation.target?.start ?? 0,
    invocation.target?.end ?? 0,
  );
  if (!parsed) return null;
  const bodyLanguage: ParsedConnectorReplCell["bodyLanguage"] =
    parsed.bodyLanguage === "graphql" ? "graphql" : parsed.bodyLanguage === "json" ? "json" : "";
  return {
    provider: parsed.provider,
    action: parsed.action,
    target: parsed.target,
    modifiers: parsed.modifiers,
    bodyText: parsed.bodyText,
    bodyLanguage,
  };
}

/** Formats wall-clock milliseconds into a compact interpreter latency label (`180ms`, `2.6s`, `1m 12s`). */
export function formatDurationMs(ms: number | undefined): string | null {
  const hasMs = typeof ms === "number";
  return mbtFormatDurationMs(hasMs, hasMs ? ms : 0) ?? null;
}

/** Converts an arbitrary JSON value into an `EvaluatedValue` descriptor for `<ValueInspector />`. */
export function jsonToEvaluatedValue(raw: unknown): EvaluatedValue {
  const isNullOrUndef = raw === null || raw === undefined;
  const isArr = Array.isArray(raw);
  const count = isArr
    ? raw.length
    : !isNullOrUndef && typeof raw === "object"
      ? Object.keys(raw as Record<string, unknown>).length
      : 0;
  const meta = classifyEvaluatedMeta(
    typeof raw,
    isNullOrUndef,
    isArr,
    typeof raw === "number" && Number.isInteger(raw),
    count,
  );
  const value = isNullOrUndef ? null : meta.kind === "opaque" ? String(raw) : raw;
  return {
    kind: meta.kind as EvaluatedValue["kind"],
    typeLabel: meta.typeLabel,
    value,
    ...(meta.hasTotalItems ? { totalItems: meta.totalItems } : {}),
  };
}

/**
 * Detects a homogeneous list of shallow records suitable for rendering as a compact paper table.
 * Returns `null` when the value is not a non-empty array of plain objects with 1..8 shared/union columns.
 */
export function tabularModelOf(value: unknown): { columns: string[]; rows: Record<string, unknown>[] } | null {
  if (!Array.isArray(value) || value.length === 0) return null;
  const rows: Record<string, unknown>[] = [];
  const shapes: { keys: string[]; scalarFlags: boolean[] }[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    const record = item as Record<string, unknown>;
    const keys = Object.keys(record);
    if (keys.length === 0) return null;
    rows.push(record);
    shapes.push({
      keys,
      scalarFlags: keys.map((k) => {
        const cell = record[k];
        return cell === null || cell === undefined || typeof cell !== "object";
      }),
    });
  }
  const columns = computeTabularColumns(shapes);
  return columns ? { columns: [...columns], rows } : null;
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
  if (typeof value === "string") return formatScalarPreviewString(value);
  if (Array.isArray(value)) return formatScalarPreviewArray(value.length);
  return formatScalarPreviewObjectKeys(Object.keys(value as Record<string, unknown>));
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
    return total === 0 ? "[]" : formatScalarPreviewArray(total);
  }
  if (isCompactFlatRecord(evaluated.value)) {
    const entries = Object.entries(evaluated.value);
    return formatCompactFlatRecordSummary(
      entries.map(([k]) => k),
      entries.map(([, v]) => formatScalarPreview(v)),
    );
  }
  return formatScalarPreview(evaluated.value);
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
  const { text: safeBody, shielded } = shieldLoneSurrogates(body);
  const res = parseConnectorReceiptBody(safeBody);
  const restore = (s: string) => (shielded ? unshieldLoneSurrogates(s) : s);
  const header = res.header ? restore(res.header) : undefined;
  const strippedText = restore(res.strippedText);

  if (res.kind === "json") {
    try {
      const parsed = JSON.parse(strippedText);
      return {
        ...(header ? { header } : {}),
        evaluated: jsonToEvaluatedValue(parsed),
        strippedText,
        ...(link ? { link } : {}),
      };
    } catch {
      // Fall through to plain text if JSON.parse disagrees.
    }
  }
  if (res.kind === "tsv_table") {
    const headers = res.tsvHeaders.map(restore);
    const records = res.tsvRows.map((cells) =>
      Object.fromEntries(headers.map((h, idx) => [h, restore(cells[idx] ?? "")])),
    );
    return {
      ...(header ? { header } : {}),
      evaluated: jsonToEvaluatedValue(records),
      strippedText,
      ...(link ? { link } : {}),
    };
  }
  return {
    ...(header ? { header } : {}),
    strippedText,
    ...(link ? { link } : {}),
  };
}
