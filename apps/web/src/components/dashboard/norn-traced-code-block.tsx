"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Check, ChevronDown, ChevronRight, Lock, Repeat2, X } from "lucide-react";
import type { PageProgramLineTrace, PageProgramStatus } from "@xmatrix/protocol";
import {
  buildTracedLineRows,
  extractOwnedCardCandidates,
  formatInlineTraceSummary,
  matchOwnedCardForRequest,
  type InlineTraceSummary,
  type TracedLineRow,
} from "@/lib/norn-trace-lines";
import { Face } from "./face";
import { NornRequestCard } from "./norn-request-card";
import { faceForProgramRequest } from "./program-evaluation-panel";
import { ValueInspector } from "./value-inspector";
import type { TimelineItem } from "./workspace-shell-message-model";

const EMPTY_TRACE: readonly PageProgramLineTrace[] = [];
const EMPTY_CARDS: readonly TimelineItem[] = [];

function GutterMark({ entry }: { entry: PageProgramLineTrace | undefined }) {
  if (!entry) {
    return <span className="inline-block w-3.5 shrink-0" aria-hidden="true" />;
  }
  if (entry.status === "waiting" || entry.status === "active") {
    return (
      <span
        className="inline-flex w-3.5 shrink-0 items-center justify-center"
        title={entry.status === "waiting" ? "Waiting at this step" : "Active step"}
        data-testid="norn-trace-gutter"
        data-trace-status={entry.status}
      >
        <span className="size-[7px] rounded-full bg-primary ring-[3px] ring-primary/20 animate-pulse motion-reduce:animate-none" />
      </span>
    );
  }
  if (entry.status === "failed") {
    return (
      <span
        className="inline-flex w-3.5 shrink-0 items-center justify-center text-destructive"
        title={entry.note ? `Failed: ${entry.note}` : "Failed at this step"}
        data-testid="norn-trace-gutter"
        data-trace-status="failed"
      >
        <X className="size-3" strokeWidth={2.5} aria-hidden="true" />
      </span>
    );
  }
  if (entry.kind === "return" && entry.status === "done") {
    return (
      <span
        className="inline-flex w-3.5 shrink-0 items-center justify-center font-mono text-[11px] font-bold text-primary"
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
        className="inline-flex w-3.5 shrink-0 items-center justify-center text-[oklch(0.45_0.1_145)] dark:text-[oklch(0.68_0.12_145)]"
        title="Executed"
        data-testid="norn-trace-gutter"
        data-trace-status="done"
      >
        <Check className="size-3" strokeWidth={2.3} aria-hidden="true" />
      </span>
    );
  }
  if (entry.status === "skipped") {
    return (
      <span
        className="inline-flex w-3.5 shrink-0 items-center justify-center font-mono text-[10px] text-muted-foreground/45"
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
      className="inline-flex w-3.5 shrink-0 items-center justify-center font-mono text-[10px] text-muted-foreground/45"
      title="Not reached yet"
      data-testid="norn-trace-gutter"
      data-trace-status="unreached"
    >
      ·
    </span>
  );
}

function MarginaliaSlip({
  entry,
  summary,
  expanded,
  hasEmbeddedCard,
  onToggle,
}: {
  entry: PageProgramLineTrace;
  summary: InlineTraceSummary;
  expanded: boolean;
  hasEmbeddedCard: boolean;
  onToggle: () => void;
}) {
  const isWaiting = entry.status === "waiting" || entry.status === "active";
  const isFailed = entry.status === "failed";
  const isReturn = entry.kind === "return";
  const canToggle = summary.inspectable || hasEmbeddedCard;

  const toneClass = isFailed
    ? "border-destructive/28 bg-[color-mix(in_oklch,var(--destructive)_8%,var(--app-panel-paper,var(--background)))] text-destructive"
    : isWaiting
      ? "border-primary/28 bg-[color-mix(in_oklch,var(--primary)_9%,var(--app-panel-paper,var(--background)))] text-primary"
      : isReturn
        ? "border-primary/20 bg-[color-mix(in_oklch,var(--app-wood-panel-base,oklch(0.83_0.07_76))_24%,var(--app-panel-paper,var(--background)))] text-foreground/95"
        : "border-foreground/[0.085] bg-[color-mix(in_oklch,var(--app-wood-panel-base,oklch(0.83_0.07_76))_16%,var(--app-panel-paper,var(--background)))] text-muted-foreground";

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
        <span className="opacity-45" aria-hidden="true">=</span>
      )}
      <span className={`max-w-[260px] truncate tabular-nums ${isFailed || isWaiting ? "font-medium" : "font-medium text-foreground/88"}`}>
        {summary.primary}
      </span>
      {summary.shape && (
        <span className="rounded-[4px] bg-foreground/[0.06] px-1.5 py-[0.5px] text-[10px] text-muted-foreground">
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
        <span className="tabular-nums opacity-65">{summary.duration}</span>
      )}
      {summary.hits && (
        <span className="rounded-[4px] bg-foreground/[0.06] px-1 text-[10px] tabular-nums opacity-80">
          ×{summary.hits}
        </span>
      )}
      {summary.note && (
        <span className={`max-w-[180px] truncate ${isWaiting ? "font-medium text-primary" : isFailed ? "font-medium text-destructive" : "opacity-80"}`}>
          · {summary.note}
        </span>
      )}
      {canToggle && (
        expanded
          ? <ChevronDown className="size-3 shrink-0 opacity-65" aria-hidden="true" />
          : <ChevronRight className="size-3 shrink-0 opacity-65" aria-hidden="true" />
      )}
    </>
  );

  const sharedClass = `inline-flex shrink-0 items-center gap-1.5 rounded-[6px] border px-2 py-[1px] font-mono text-[10.5px] leading-[1.45] shadow-[0_1px_0_oklch(0.3_0.04_60/0.06)] select-none transition ${toneClass}`;

  if (canToggle) {
    return (
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        data-testid="norn-trace-pill"
        data-trace-line={entry.anchorLine}
        className={`${sharedClass} cursor-pointer hover:border-foreground/22 hover:text-foreground`}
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
      className="flex border-y border-foreground/[0.06] bg-[color-mix(in_oklch,var(--app-wood-panel-base,oklch(0.83_0.07_76))_10%,var(--app-panel-paper,var(--background)))] font-sans whitespace-normal select-text"
      data-testid="norn-trace-drawer"
      data-trace-line={entry.anchorLine}
    >
      <div className="w-[54px] shrink-0 border-r border-foreground/[0.07] bg-foreground/[0.016]" aria-hidden="true" />
      <div className="min-w-0 flex-1 py-2 pr-3.5 pl-3.5">
        <div className="rounded-[8px] border border-foreground/[0.09] border-l-2 border-l-primary/50 bg-[var(--app-panel-paper,var(--background))] px-3.5 py-2.5 text-[12px] leading-[1.5] shadow-[0_3px_12px_-6px_oklch(0.3_0.04_60/0.22)]">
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
            <div className={req ? "mt-2 border-t border-foreground/[0.07] pt-2" : ""}>
              <ValueInspector evaluated={entry.preview} compact />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function rowHighlightClass(row: TracedLineRow): string {
  if (row.spanStatus === "waiting" || row.spanStatus === "active") {
    return "bg-[color-mix(in_oklch,var(--primary)_6.5%,transparent)] shadow-[inset_2.5px_0_0_0_var(--primary)]";
  }
  if (row.spanStatus === "failed") {
    return "bg-[color-mix(in_oklch,var(--destructive)_7%,transparent)] shadow-[inset_2.5px_0_0_0_var(--destructive)]";
  }
  if (row.spanStatus === "skipped" || row.spanStatus === "unreached") {
    return "opacity-45";
  }
  return "hover:bg-[color-mix(in_oklch,var(--app-wood-panel-base,oklch(0.83_0.07_76))_10%,transparent)]";
}

/**
 * Warm-paper editorial Norn manuscript surface rendered inside `MarkdownCodeBlock`:
 * - Hairline left gutter with tabular line numbers + execution status glyphs
 * - Dotted manuscript leader bridging each executed line to its right-aligned paper marginalia slip
 * - Embedded live `<NornRequestCard />` directly beneath the exact active waiting line (and expandable on settled lines)
 * - Clean code-only selection (`user-select: none` on gutters, leaders, and marginalia slips)
 */
export function NornTracedCodeBlock({
  text,
  highlighted,
  program,
  channelId,
  token,
  userId,
  ownedNornCards,
  renderProgramText,
  onProgramMutated,
}: {
  readonly text: string;
  readonly highlighted: string | null;
  readonly program: PageProgramStatus;
  readonly channelId?: string;
  readonly token?: string;
  readonly userId?: string;
  readonly ownedNornCards?: readonly TimelineItem[];
  readonly renderProgramText?: (text: string) => ReactNode;
  readonly onProgramMutated?: () => void;
}) {
  const [toggledLines, setToggledLines] = useState<ReadonlySet<number>>(() => new Set());
  const trace = program.trace ?? EMPTY_TRACE;
  const rawOwnedCards = ownedNornCards ?? EMPTY_CARDS;
  const rows = useMemo(() => buildTracedLineRows(text, highlighted, trace), [text, highlighted, trace]);

  const cardCandidates = useMemo(() => extractOwnedCardCandidates(rawOwnedCards), [rawOwnedCards]);

  const toggleLine = (lineNumber: number) => {
    setToggledLines((prev) => {
      const next = new Set(prev);
      if (next.has(lineNumber)) next.delete(lineNumber);
      else next.add(lineNumber);
      return next;
    });
  };

  return (
    <code
      className="block min-w-full border-0! rounded-none! bg-transparent! p-0! shadow-none! font-mono text-[12px] leading-[1.7]"
      data-testid="norn-traced-code"
      data-program-state={program.state}
    >
      {rows.map((row) => {
        const summary = row.entry ? formatInlineTraceSummary(row.entry, program.requests) : null;
        const linkedRequest = row.entry?.requestIndex !== undefined ? program.requests[row.entry.requestIndex] : undefined;
        const matchedCard = row.entry && linkedRequest
          ? matchOwnedCardForRequest(linkedRequest, row.entry.status, cardCandidates)
          : undefined;
        const isOpenInlineCard = Boolean(
          matchedCard
          && !matchedCard.settled
          && (row.entry?.status === "waiting" || row.entry?.status === "active")
          && channelId
          && userId,
        );
        const userToggled = toggledLines.has(row.lineNumber);
        const expanded = isOpenInlineCard ? !userToggled : userToggled;
        const isLast = row.lineNumber === rows.length;

        return (
          <span
            key={row.lineNumber}
            className={`group/line block ${rowHighlightClass(row)}`}
            data-trace-line-row={row.lineNumber}
            data-trace-span-status={row.spanStatus ?? undefined}
          >
            <span className="flex min-w-max items-baseline pr-3.5">
              <span className="flex w-[54px] shrink-0 items-center justify-between gap-1 self-stretch border-r border-foreground/[0.07] bg-foreground/[0.016] px-2 select-none">
                <span className="min-w-[1.5ch] text-right text-[10px] tabular-nums text-muted-foreground/40">
                  {row.lineNumber}
                </span>
                <GutterMark entry={row.entry} />
              </span>
              {row.highlightedHtml !== null ? (
                <span
                  className="shrink-0 pl-3.5 whitespace-pre"
                  dangerouslySetInnerHTML={{ __html: row.highlightedHtml || " " }}
                />
              ) : (
                <span className="shrink-0 pl-3.5 whitespace-pre">{row.rawText || " "}</span>
              )}
              {!isLast && <span className="sr-only">{"\n"}</span>}
              {row.entry && summary && (
                <>
                  <span
                    className="mx-3 mb-[4px] min-w-[20px] flex-1 border-b border-dotted border-foreground/[0.11] transition-colors group-hover/line:border-foreground/[0.26] select-none"
                    aria-hidden="true"
                  />
                  <MarginaliaSlip
                    entry={row.entry}
                    summary={summary}
                    expanded={expanded}
                    hasEmbeddedCard={Boolean(matchedCard && channelId && userId)}
                    onToggle={() => toggleLine(row.lineNumber)}
                  />
                </>
              )}
            </span>
            {row.entry && expanded && matchedCard && channelId && userId ? (
              <div
                className="flex border-y border-foreground/[0.06] bg-[color-mix(in_oklch,var(--app-wood-panel-base,oklch(0.83_0.07_76))_10%,var(--app-panel-paper,var(--background)))] font-sans whitespace-normal select-text"
                data-testid="norn-trace-inline-card"
                data-trace-line={row.entry.anchorLine}
              >
                <div className="w-[54px] shrink-0 border-r border-foreground/[0.07] bg-foreground/[0.016]" aria-hidden="true" />
                <div className="min-w-0 flex-1 py-2.5 pr-3.5 pl-3.5">
                  <NornRequestCard
                    request={matchedCard.card}
                    channelId={channelId}
                    token={token}
                    userId={userId}
                    render={renderProgramText}
                    outcome={matchedCard.item.commandNotices?.[0]?.body}
                    resolution={matchedCard.item.commandNotices?.[0]?.nornResolution}
                    onSettled={onProgramMutated}
                  />
                </div>
              </div>
            ) : row.entry && summary && expanded ? (
              <InlineExpandedDrawer entry={row.entry} summary={summary} />
            ) : null}
          </span>
        );
      })}
    </code>
  );
}
