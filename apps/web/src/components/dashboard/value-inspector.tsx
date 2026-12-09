"use client";

import { useMemo, useState } from "react";
import { Check, ChevronDown, ChevronRight, Code2, Copy, Table2 } from "lucide-react";
import type { EvaluatedValue } from "@xmatrix/protocol";
import {
  formatScalarPreview,
  isCompactFlatRecord,
  tabularModelOf,
} from "@/lib/evaluated-value";
import { copyTextToClipboard } from "./workspace-shell-formatters";

const DEFAULT_TABLE_ROWS = 6;
const SAFE_HTTP_URL = /^https?:\/\/[^\s<>]+$/u;

function renderScalarNode(value: unknown) {
  if (value === null || value === undefined) {
    return <span className="font-mono text-muted-foreground/80">null</span>;
  }
  if (typeof value === "boolean") {
    return <span className="font-mono font-medium text-[var(--primary)]">{String(value)}</span>;
  }
  if (typeof value === "number") {
    return <span className="font-mono font-medium tabular-nums text-foreground">{String(value)}</span>;
  }
  if (typeof value === "string") {
    if (SAFE_HTTP_URL.test(value)) {
      return (
        <a
          href={value}
          target="_blank"
          rel="noopener noreferrer"
          className="font-mono text-primary underline decoration-primary/40 underline-offset-2 hover:decoration-primary [overflow-wrap:anywhere]"
        >
          {value}
        </a>
      );
    }
    return <span className="text-foreground [overflow-wrap:anywhere]">{value}</span>;
  }
  return <span className="font-mono text-muted-foreground">{formatScalarPreview(value)}</span>;
}

function JsonTreeRow({ label, value, depth }: { label?: string; value: unknown; depth: number }) {
  const isArray = Array.isArray(value);
  const isObject = Boolean(value) && typeof value === "object" && !isArray;
  const isContainer = isArray || isObject;
  const [open, setOpen] = useState(depth < 1);

  if (!isContainer) {
    return (
      <div className="flex items-baseline gap-1.5 py-[1px] text-[12px] leading-[1.45]">
        {label !== undefined && (
          <span className="shrink-0 font-mono text-muted-foreground">{label}:</span>
        )}
        <span className="min-w-0">{renderScalarNode(value)}</span>
      </div>
    );
  }

  const entries: Array<[string, unknown]> = isArray
    ? value.map((item, idx) => [String(idx), item])
    : Object.entries(value as Record<string, unknown>);
  const summary = isArray ? `[${entries.length}]` : `{${entries.length}}`;

  return (
    <div className="text-[12px] leading-[1.45]">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex cursor-pointer items-center gap-1 rounded py-[1px] text-left font-mono text-muted-foreground hover:text-foreground"
      >
        {open ? <ChevronDown className="size-3 shrink-0" aria-hidden="true" /> : <ChevronRight className="size-3 shrink-0" aria-hidden="true" />}
        {label !== undefined && <span className="text-foreground/85">{label}:</span>}
        <span className="text-muted-foreground/85">{summary}</span>
      </button>
      {open && entries.length > 0 && (
        <div className="ml-3 border-l border-border/60 pl-2.5">
          {entries.map(([k, child]) => (
            <JsonTreeRow key={k} label={k} value={child} depth={depth + 1} />
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Shared warm-paper Value Inspector for both Norn `EvaluatedValue` outputs and structured
 * connector gateway JSON results. Automatically renders homogeneous arrays as compact tables,
 * small flat records as crisp REPL key-value rows, and nested structures as collapsible trees.
 */
export function ValueInspector({
  evaluated,
  compact = false,
  className = "",
}: {
  evaluated: EvaluatedValue;
  compact?: boolean;
  className?: string;
}) {
  const table = useMemo(() => tabularModelOf(evaluated.value), [evaluated.value]);
  const [viewMode, setViewMode] = useState<"table" | "json">("table");
  const [showAllRows, setShowAllRows] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const text = typeof evaluated.value === "string"
      ? evaluated.value
      : JSON.stringify(evaluated.value, null, 2);
    await copyTextToClipboard(text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1_500);
  };

  const copyBtn = (
    <button
      type="button"
      onClick={() => void handleCopy()}
      title={copied ? "Copied" : "Copy value"}
      aria-label={copied ? "Copied" : "Copy value"}
      className="inline-flex size-5 cursor-pointer items-center justify-center rounded text-muted-foreground/75 transition hover:bg-foreground/[0.06] hover:text-foreground"
    >
      {copied ? <Check className="size-3 text-primary" /> : <Copy className="size-3" />}
    </button>
  );

  // 1. Homogeneous array of records -> compact warm-paper data table.
  if (table) {
    const visibleRows = showAllRows ? table.rows : table.rows.slice(0, DEFAULT_TABLE_ROWS);
    const total = evaluated.totalItems ?? table.rows.length;
    const hiddenCount = table.rows.length - visibleRows.length;
    return (
      <div className={`min-w-0 ${className}`} data-testid="value-inspector" data-value-view={viewMode}>
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
          <span className="font-mono tabular-nums">
            {total} {total === 1 ? "row" : "rows"}
            {evaluated.truncated ? " (truncated)" : ""}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setViewMode((m) => (m === "table" ? "json" : "table"))}
              className="inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground"
            >
              {viewMode === "table" ? <Code2 className="size-3" /> : <Table2 className="size-3" />}
              {viewMode === "table" ? "JSON" : "Table"}
            </button>
            {copyBtn}
          </div>
        </div>
        {viewMode === "table" ? (
          <div className="max-w-full overflow-x-auto rounded-[7px] border border-foreground/[0.07] bg-background/45">
            <table className="w-full border-collapse text-left text-[12px] leading-[1.35]">
              <thead>
                <tr className="border-b border-foreground/[0.07] bg-foreground/[0.025]">
                  {table.columns.map((col) => (
                    <th key={col} className="whitespace-nowrap px-2.5 py-1 font-mono text-[11px] font-semibold text-muted-foreground">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visibleRows.map((row, idx) => (
                  <tr key={idx} className="border-b border-foreground/[0.05] last:border-b-0">
                    {table.columns.map((col) => (
                      <td key={col} className="max-w-[20rem] px-2.5 py-1 align-top">
                        {renderScalarNode(row[col])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {hiddenCount > 0 && (
              <button
                type="button"
                onClick={() => setShowAllRows(true)}
                className="block w-full cursor-pointer border-t border-foreground/[0.06] bg-foreground/[0.02] px-2.5 py-1 text-left text-[11.5px] font-medium text-muted-foreground hover:bg-foreground/[0.05] hover:text-foreground"
              >
                Show {hiddenCount} more {hiddenCount === 1 ? "row" : "rows"}
              </button>
            )}
          </div>
        ) : (
          <div className="max-h-72 overflow-auto rounded-[7px] border border-foreground/[0.07] bg-background/45 px-2.5 py-1.5">
            <JsonTreeRow value={evaluated.value} depth={0} />
          </div>
        )}
      </div>
    );
  }

  // 2. Small flat record -> clean inline REPL key-value pairs (`total: 20 · siteOwner: 19`).
  if (isCompactFlatRecord(evaluated.value)) {
    const entries = Object.entries(evaluated.value);
    return (
      <div className={`flex min-w-0 flex-wrap items-baseline justify-between gap-2 ${className}`} data-testid="value-inspector" data-value-view="flat-record">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-3.5 gap-y-1 text-[12.5px] leading-[1.45]">
          {entries.map(([key, val]) => (
            <span key={key} className="inline-flex items-baseline gap-1.5">
              <span className="font-mono text-[11.5px] text-muted-foreground">{key}:</span>
              {renderScalarNode(val)}
            </span>
          ))}
        </div>
        {!compact && copyBtn}
      </div>
    );
  }

  // 3. Nested object / non-tabular list -> collapsible JSON tree.
  if (evaluated.value !== null && typeof evaluated.value === "object") {
    return (
      <div className={`min-w-0 ${className}`} data-testid="value-inspector" data-value-view="tree">
        <div className="flex items-start justify-between gap-2">
          <div className="max-h-72 min-w-0 flex-1 overflow-auto">
            <JsonTreeRow value={evaluated.value} depth={0} />
          </div>
          {!compact && copyBtn}
        </div>
      </div>
    );
  }

  // 4. Scalar / string / unit / bool / number / variant.
  const isMultilineString = typeof evaluated.value === "string" && evaluated.value.includes("\n");
  return (
    <div className={`flex min-w-0 items-start justify-between gap-2 ${className}`} data-testid="value-inspector" data-value-view="scalar">
      <div className={`min-w-0 flex-1 text-[12.5px] leading-[1.45] ${isMultilineString ? "whitespace-pre-wrap font-mono text-[12px]" : ""}`}>
        {evaluated.kind === "unit" ? (
          <span className="font-mono text-muted-foreground">()</span>
        ) : (
          renderScalarNode(evaluated.value)
        )}
      </div>
      {!compact && evaluated.kind !== "unit" && copyBtn}
    </div>
  );
}
