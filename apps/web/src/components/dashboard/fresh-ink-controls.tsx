"use client";

import { memo, useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowDown, Check, ChevronDown, ChevronRight, Diff, Loader2, Undo2, X } from "lucide-react";
import { HUB_ROUTES, WEB_PROXY_ROUTES, type SupersededBlock } from "@xmatrix/protocol";
import { xmatrixHubRead } from "@/lib/query/hub-read";
import { cn } from "@/lib/utils";
import type { ChannelBlockRevisionsPayload } from "./coedit-inline-trace";
import { MEMORY_DIFF_LINE_CLASS } from "./memory-diff-lines";
import {
  extractFreshInkDiffLines,
  resolveFreshInkRevisionBaselineBody,
  type FreshInkEntry,
  type RippleReceiptSummary,
} from "./fresh-ink-state";

/**
 * Single-column Ripple Receipt pill placed in `[data-timeline-top-slot]` so it
 * stays crisp on 390px mobile without competing with bottom-edge cursor/tail pills.
 */
export const RippleReceiptPill = memo(function RippleReceiptPill({
  receipt,
  activeIndex,
  undoing,
  onStepNext,
  onUndoWave,
  onDismiss,
}: {
  readonly receipt: RippleReceiptSummary;
  readonly activeIndex: number;
  readonly undoing: boolean;
  readonly onStepNext: () => void;
  readonly onUndoWave: () => void;
  readonly onDismiss: () => void;
}) {
  const count = receipt.items.length;
  const shownStep = count > 0 ? (activeIndex % count) + 1 : 1;
  const labelsPreview = receipt.items
    .slice(0, 3)
    .map((item) => item.label)
    .join(" ");

  return (
    <div
      data-testid="ripple-receipt-pill"
      role="status"
      aria-live="polite"
      className={cn(
        "app-ripple-receipt-pill inline-flex min-w-0 max-w-full items-center gap-1 rounded-full border",
        "border-[oklch(0.48_0.14_148/0.26)] bg-[oklch(0.62_0.14_148/0.10)] px-2 py-0.5 text-[11.5px] leading-tight",
        "text-[oklch(0.30_0.11_148)] dark:text-[oklch(0.84_0.09_148)]",
      )}
    >
      <span
        aria-hidden="true"
        className="size-1.5 shrink-0 rounded-full bg-[oklch(0.48_0.14_148)]"
      />
      <button
        type="button"
        data-testid="ripple-receipt-step"
        onClick={onStepNext}
        className="inline-flex min-w-0 items-center gap-1 rounded-full px-1 py-0.5 font-medium transition-colors hover:bg-[oklch(0.62_0.14_148/0.14)]"
        title={`跳转到下一处更新（${receipt.actorLabel}）`}
      >
        <span className="truncate">
          已更新 {count} 处
          <span className="hidden sm:inline"> · {labelsPreview}{count > 3 ? " …" : ""}</span>
        </span>
        <span className="inline-flex shrink-0 items-center gap-0.5 tabular-nums opacity-85">
          <span>{shownStep}/{count}</span>
          <ArrowDown className="size-3" aria-hidden="true" />
        </span>
      </button>
      {receipt.undoableBlockIds.length > 0 && (
        <button
          type="button"
          data-testid="ripple-receipt-undo"
          disabled={undoing}
          onClick={onUndoWave}
          className="inline-flex shrink-0 items-center gap-0.5 rounded-full px-1.5 py-0.5 font-medium transition-colors hover:bg-[oklch(0.62_0.14_148/0.18)] disabled:opacity-50"
          title="撤销本轮自动联动修改"
        >
          {undoing ? (
            <Loader2 className="size-3 animate-spin" aria-hidden="true" />
          ) : (
            <Undo2 className="size-3" aria-hidden="true" />
          )}
          <span>撤销</span>
        </button>
      )}
      <button
        type="button"
        data-testid="ripple-receipt-dismiss"
        onClick={onDismiss}
        aria-label="收起更新回执"
        className="inline-flex size-5 shrink-0 items-center justify-center rounded-full opacity-70 transition-opacity hover:opacity-100"
      >
        <X className="size-3" aria-hidden="true" />
      </button>
    </div>
  );
});

/**
 * Tap-friendly inline bar attached beneath a Fresh Ink block. Works on mobile
 * 390px touchscreens without hover: toggles an editorial before/after diff
 * sharing `MEMORY_DIFF_LINE_CLASS` or marks the change as read.
 */
export const FreshInkDiffBar = memo(function FreshInkDiffBar({
  entry,
  channelId,
  token,
  seenAtIso,
  onMarkSeen,
}: {
  readonly entry: FreshInkEntry;
  readonly channelId?: string | null;
  readonly token?: string | null;
  readonly seenAtIso?: string;
  readonly onMarkSeen: () => void;
}) {
  const [diffOpen, setDiffOpen] = useState(false);
  const [loadedRevision, setLoadedRevision] = useState<{
    readonly key: string;
    readonly body: string | null;
  } | null>(null);
  const [loadingRevision, setLoadingRevision] = useState(false);

  const inlinePrevious = entry.previousBody.trim().length > 0 ? entry.previousBody : null;
  const revisionKey = `${channelId ?? ""}:${entry.blockId}:${entry.entityVersion ?? entry.changeAtIso}`;
  const fetchedPrevious = loadedRevision?.key === revisionKey ? loadedRevision.body : null;
  const effectivePreviousBody = inlinePrevious ?? fetchedPrevious ?? "";

  useEffect(() => {
    if (!diffOpen || inlinePrevious || entry.kind !== "edited" || !channelId || !token) return;
    if (loadedRevision?.key === revisionKey) return;
    let cancelled = false;
    setLoadingRevision(true);
    void xmatrixHubRead<ChannelBlockRevisionsPayload>({
      hubPath: `${HUB_ROUTES.channel_message_revisions(channelId, entry.blockId)}?limit=10`,
      webUrl: `${WEB_PROXY_ROUTES.channel_message_revisions(channelId, entry.blockId)}?limit=10`,
      token,
    })
      .then((payload) => {
        if (cancelled) return;
        const resolved = resolveFreshInkRevisionBaselineBody(payload, entry.currentBody, seenAtIso);
        setLoadedRevision({ key: revisionKey, body: resolved });
      })
      .catch(() => {
        if (cancelled) return;
        setLoadedRevision({ key: revisionKey, body: null });
      })
      .finally(() => {
        if (!cancelled) setLoadingRevision(false);
      });
    return () => {
      cancelled = true;
    };
  }, [channelId, diffOpen, entry.blockId, entry.currentBody, entry.kind, inlinePrevious, loadedRevision?.key, revisionKey, seenAtIso, token]);

  const diffLines = useMemo(
    () => (diffOpen && effectivePreviousBody.trim().length > 0
      ? extractFreshInkDiffLines(effectivePreviousBody, entry.currentBody)
      : []),
    [diffOpen, effectivePreviousBody, entry.currentBody],
  );
  const canToggleDiff = Boolean(inlinePrevious || (entry.kind === "edited" && channelId && token));

  return (
    <div
      data-testid="fresh-ink-bar"
      className="mt-1.5 space-y-1.5"
      onClick={(event) => event.stopPropagation()}
    >
      <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] leading-none text-[oklch(0.32_0.11_148)] dark:text-[oklch(0.82_0.08_148)]">
        <span
          aria-hidden="true"
          className="size-1.5 shrink-0 rounded-full bg-[oklch(0.48_0.14_148)]"
        />
        <span className="font-medium">
          {entry.actorLabel} {entry.kind === "added" ? "刚刚新增" : "刚刚更新"}
        </span>
        {canToggleDiff && (
          <button
            type="button"
            data-testid="fresh-ink-diff-toggle"
            aria-expanded={diffOpen}
            onClick={() => setDiffOpen((open) => !open)}
            className={cn(
              "inline-flex h-6 items-center gap-1 rounded-full border border-[oklch(0.48_0.14_148/0.28)] px-2 font-medium transition-colors",
              diffOpen
                ? "bg-[oklch(0.62_0.14_148/0.16)]"
                : "bg-[oklch(0.62_0.14_148/0.07)] hover:bg-[oklch(0.62_0.14_148/0.14)]",
            )}
          >
            {loadingRevision ? (
              <Loader2 className="size-3 animate-spin" aria-hidden="true" />
            ) : (
              <Diff className="size-3" aria-hidden="true" />
            )}
            <span>{diffOpen ? "收起对比" : "± 对比"}</span>
          </button>
        )}
        <button
          type="button"
          data-testid="fresh-ink-mark-seen"
          onClick={onMarkSeen}
          className="inline-flex h-6 items-center gap-1 rounded-full px-2 text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground"
        >
          <Check className="size-3" aria-hidden="true" />
          <span>已读</span>
        </button>
      </div>
      {diffOpen && diffLines.length > 0 && (
        <div
          data-testid="fresh-ink-diff-panel"
          className="rounded-lg border border-border/70 bg-background/80 px-2.5 py-2"
        >
          {diffLines.map((line, index) => (
            <div
              key={`${line.kind}-${index}`}
              data-kind={line.kind}
              className={cn(
                MEMORY_DIFF_LINE_CLASS,
                line.kind === "removed" && "line-through decoration-[oklch(0.53_0.175_24/0.55)]",
              )}
            >
              {line.text}
            </div>
          ))}
        </div>
      )}
    </div>
  );
});

/**
 * Compact 1-line fold row for blocks marked ` ```superseded ` after an upstream
 * premise edit invalidated their original conclusion.
 */
export const SupersededBlockFold = memo(function SupersededBlockFold({
  parsed,
  children,
}: {
  readonly parsed: SupersededBlock;
  readonly children: ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const label = parsed.by
    ? `已随 ${parsed.by} 变更过时：${parsed.reason}`
    : `已过时：${parsed.reason}`;

  return (
    <div
      data-testid="superseded-block-fold"
      className="my-0.5"
      onClick={(event) => event.stopPropagation()}
    >
      <button
        type="button"
        data-testid="superseded-block-toggle"
        aria-expanded={expanded}
        onClick={() => setExpanded((open) => !open)}
        className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-border/65 bg-muted/35 px-2.5 py-1 text-left text-[12px] leading-snug text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
      >
        {expanded ? (
          <ChevronDown className="size-3.5 shrink-0" aria-hidden="true" />
        ) : (
          <ChevronRight className="size-3.5 shrink-0" aria-hidden="true" />
        )}
        <span className="truncate">{label}</span>
      </button>
      {expanded && (
        <div
          data-testid="superseded-block-original"
          className="mt-1.5 border-l-2 border-border/70 pl-3 opacity-75"
        >
          {children}
        </div>
      )}
    </div>
  );
});
