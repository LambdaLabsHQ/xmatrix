"use client";

import { useMemo, useState } from "react";
import { Check, ChevronDown, ChevronRight, Lock, Repeat2, X } from "lucide-react";
import type { PageProgramLineTrace, PageProgramStatus } from "@xmatrix/protocol";
import { buildTracedLineRows, formatInlineTraceSummary, type InlineTraceSummary, type TracedLineRow } from "@/lib/norn-trace-lines";
import { Face } from "./face";
import { faceForProgramRequest } from "./program-evaluation-panel";
import { ValueInspector } from "./value-inspector";

function GutterMark({ entry }: { entry: PageProgramLineTrace | undefined }) {
  if (!entry) {
    return <span className="inline-block w-4 shrink-0 select-none" aria-hidden="true" />;
  }
  if (entry.status === "waiting" || entry.status === "active") {
    return (
      <span
        className="inline-flex w-4 shrink-0 items-center justify-center select-none"
        title={entry.status === "waiting" ? "Waiting at this step" : "Active step"}
        data-testid="norn-trace-gutter"
        data-trace-status={entry.status}
      >
        <span className="size-[7px] rounded-full bg-primary animate-pulse motion-reduce:animate-none" />
      </span>
    );
  }
  if (entry.status === "failed") {
    return (
      <span
        className="inline-flex w-4 shrink-0 items-center justify-center text-destructive select-none"
        title={entry.note ? `Failed: ${entry.note}` : "Failed at this step"}
        data-testid="norn-trace-gutter"
        data-trace-status="failed"
      >
        <X className="size-3" strokeWidth={2.4} aria-hidden="true" />
      </span>
    );
  }
  if (entry.kind === "return" && entry.status === "done") {
    return (
      <span
        className="inline-flex w-4 shrink-0 items-center justify-center font-mono text-[11px] font-bold text-primary select-none"
        title="Program return value"
        data-testid="norn-trace-gutter"
        data-trace-status="done"
      >
        ⇒
      </span>
    );
  }
  if (entry.status === "done") {
    return (
      <span
        className="inline-flex w-4 shrink-0 items-center justify-center text-[oklch(0.45_0.1_145)] dark:text-[oklch(0.68_0.12_145)] select-none"
        title="Executed"
        data-testid="norn-trace-gutter"
        data-trace-status="done"
      >
        <Check className="size-3" strokeWidth={2.2} aria-hidden="true" />
      </span>
    );
  }
  if (entry.status === "skipped") {
    return (
      <span
        className="inline-flex w-4 shrink-0 items-center justify-center font-mono text-[10px] text-muted-foreground/45 select-none"
        title="Branch not taken"
        data-testid="norn-trace-gutter"
        data-trace-status="skipped"
      >
        –
      </span>
    );
  }
  return (
    <span
      className="inline-flex w-4 shrink-0 items-center justify-center font-mono text-[10px] text-muted-foreground/45 select-none"
      title="Not reached yet"
      data-testid="norn-trace-gutter"
      data-trace-status="unreached"
    >
      ·
    </span>
  );
}

function InlineTracePill({
  entry,
  summary,
  expanded,
  onToggle,
}: {
  entry: PageProgramLineTrace;
  summary: InlineTraceSummary;
  expanded: boolean;
  onToggle: () => void;
}) {
  const isWaiting = entry.status === "waiting" || entry.status === "active";
  const isFailed = entry.status === "failed";
  const isReturn = entry.kind === "return";

  const toneClass = isFailed
    ? "border-destructive/25 bg-destructive/[0.08] text-destructive"
    : isWaiting
      ? "border-primary/25 bg-primary/[0.08] text-primary"
      : isReturn
        ? "border-primary/20 bg-primary/[0.06] text-foreground/90"
        : "border-foreground/[0.08] bg-background/65 text-muted-foreground";

  const content = (
    <>
      {entry.kind === "loop" ? (
        <Repeat2 className="size-3 shrink-0 opacity-80" aria-hidden="true" />
      ) : summary.request ? (
        <span className="inline-flex shrink-0 [&_.identity-avatar-face]:!size-3.5 [&_.identity-avatar-face]:!rounded-[3px]">
          <Face of={faceForProgramRequest(summary.request)} size="xs" shape="rounded" glass={false} className="size-3.5 rounded-[3px]" />
        </span>
      ) : isReturn ? (
        <span className="font-bold text-primary" aria-hidden="true">⇒</span>
      ) : (
        <span className="opacity-55" aria-hidden="true">=</span>
      )}
      <span className={`max-w-[260px] truncate ${isFailed || isWaiting ? "font-medium" : "text-foreground/85"}`}>
        {summary.primary}
      </span>
      {summary.shape && (
        <span className="rounded bg-foreground/[0.06] px-1 py-[0.5px] text-[10px] text-muted-foreground">
          {summary.shape}
        </span>
      )}
      {summary.private && (
        <Lock
          className="size-2.5 shrink-0 opacity-75"
          aria-label="Private read: raw response hidden from public program status"
        />
      )}
      {summary.duration && (
        <span className="tabular-nums opacity-70">{summary.duration}</span>
      )}
      {summary.hits && (
        <span className="rounded bg-foreground/[0.06] px-1 text-[10px] tabular-nums opacity-80">
          ×{summary.hits}
        </span>
      )}
      {summary.note && (
        <span className={`max-w-[180px] truncate ${isWaiting ? "font-medium text-primary" : isFailed ? "font-medium text-destructive" : "opacity-80"}`}>
          · {summary.note}
        </span>
      )}
      {summary.inspectable && (
        expanded
          ? <ChevronDown className="size-3 shrink-0 opacity-65" aria-hidden="true" />
          : <ChevronRight className="size-3 shrink-0 opacity-65" aria-hidden="true" />
      )}
    </>
  );

  const sharedClass = `ml-4 inline-flex shrink-0 items-center gap-1.5 rounded-[5px] border px-1.5 py-[0.5px] font-mono text-[10.5px] leading-[1.45] select-none transition ${toneClass}`;

  if (summary.inspectable) {
    return (
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        data-testid="norn-trace-pill"
        data-trace-line={entry.anchorLine}
        className={`${sharedClass} cursor-pointer hover:border-foreground/20 hover:text-foreground`}
      >
        {content}
      </button>
    );
  }

  return (
    <span
      data-testid="norn-trace-pill"
      data-trace-line={entry.anchorLine}
      className={sharedClass}
    >
      {content}
    </span>
  );
}

function InlineExpandedDrawer({
  entry,
  summary,
}: {
  entry: PageProgramLineTrace;
  summary: InlineTraceSummary;
}) {
  const req = summary.request;
  return (
    <div
      className="my-1 ml-6 mr-2 rounded-[7px] border border-foreground/[0.08] bg-background/75 px-3 py-2 font-sans text-[12px] leading-[1.45] whitespace-normal select-text"
      data-testid="norn-trace-drawer"
      data-trace-line={entry.anchorLine}
    >
      {req?.effect && (
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
            <span className="font-medium text-foreground">{req.effect.appName}</span>
            <span className="font-mono text-muted-foreground">
              {req.effect.method ? `${req.effect.method} ` : ""}
              {req.effect.target ?? req.effect.action}
            </span>
            {req.effect.private && (
              <span className="inline-flex items-center gap-0.5 text-[10.5px] text-muted-foreground">
                <Lock className="size-2.5" aria-hidden="true" />
                private read (raw payload stays in VM)
              </span>
            )}
          </div>
          {req.effect.select && (
            <div className="font-mono text-[11px] text-muted-foreground [overflow-wrap:anywhere]">
              select={req.effect.select}
            </div>
          )}
          {req.effect.intent && (
            <div className="text-[11.5px] text-muted-foreground">
              intent: “{req.effect.intent}”
            </div>
          )}
        </div>
      )}
      {req && !req.effect && (
        <div className="flex flex-col gap-1 text-[11.5px]">
          <div className="font-medium text-foreground">{req.holder}</div>
          <div className="text-muted-foreground [overflow-wrap:anywhere]">{req.text}</div>
          {req.reply && (
            <div className="font-mono text-[11px] text-foreground/90 [overflow-wrap:anywhere]">→ {req.reply}</div>
          )}
        </div>
      )}
      {entry.preview && (
        <div className={req ? "mt-2 border-t border-foreground/[0.06] pt-2" : ""}>
          <ValueInspector evaluated={entry.preview} compact />
        </div>
      )}
    </div>
  );
}

function rowHighlightClass(row: TracedLineRow): string {
  if (row.spanStatus === "waiting" || row.spanStatus === "active") {
    return "bg-primary/[0.075] shadow-[inset_2px_0_0_0_var(--primary)]";
  }
  if (row.spanStatus === "failed") {
    return "bg-destructive/[0.08] shadow-[inset_2px_0_0_0_var(--destructive)]";
  }
  if (row.spanStatus === "skipped" || row.spanStatus === "unreached") {
    return "opacity-50";
  }
  return "";
}

const EMPTY_TRACE: readonly PageProgramLineTrace[] = [];

/**
 * Line-by-line traced Norn code surface rendered inside `MarkdownCodeBlock` when Hub
 * attaches a pure `PageProgramStatus.trace`. Keeps syntax highlighting and clean
 * code-only text selection (`user-select: none` on gutters and inline result pills).
 */
export function NornTracedCodeBlock({
  text,
  highlighted,
  program,
}: {
  readonly text: string;
  readonly highlighted: string | null;
  readonly program: PageProgramStatus;
}) {
  const [expandedLines, setExpandedLines] = useState<ReadonlySet<number>>(() => new Set());
  const trace = program.trace ?? EMPTY_TRACE;
  const rows = useMemo(() => buildTracedLineRows(text, highlighted, trace), [text, highlighted, trace]);

  const toggleLine = (lineNumber: number) => {
    setExpandedLines((prev) => {
      const next = new Set(prev);
      if (next.has(lineNumber)) next.delete(lineNumber);
      else next.add(lineNumber);
      return next;
    });
  };

  return (
    <code
      className="block min-w-max border-0! rounded-none! bg-transparent! p-0! shadow-none! font-mono"
      data-testid="norn-traced-code"
      data-program-state={program.state}
    >
      {rows.map((row) => {
        const summary = row.entry ? formatInlineTraceSummary(row.entry, program.requests) : null;
        const expanded = expandedLines.has(row.lineNumber);
        const isLast = row.lineNumber === rows.length;
        return (
          <span
            key={row.lineNumber}
            className={`block ${rowHighlightClass(row)}`}
            data-trace-line-row={row.lineNumber}
            data-trace-span-status={row.spanStatus ?? undefined}
          >
            <span className="flex items-baseline pr-3.5 pl-2">
              <GutterMark entry={row.entry} />
              {row.highlightedHtml !== null ? (
                <span
                  className="whitespace-pre"
                  dangerouslySetInnerHTML={{ __html: row.highlightedHtml || " " }}
                />
              ) : (
                <span className="whitespace-pre">{row.rawText || " "}</span>
              )}
              {!isLast && <span className="sr-only">{"\n"}</span>}
              {row.entry && summary && (
                <InlineTracePill
                  entry={row.entry}
                  summary={summary}
                  expanded={expanded}
                  onToggle={() => toggleLine(row.lineNumber)}
                />
              )}
            </span>
            {row.entry && summary && expanded && (
              <InlineExpandedDrawer entry={row.entry} summary={summary} />
            )}
          </span>
        );
      })}
    </code>
  );
}
