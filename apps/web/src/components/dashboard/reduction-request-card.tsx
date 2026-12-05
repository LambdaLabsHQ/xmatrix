"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  CornerDownRight,
  MessageSquarePlus,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";
import { noticeClass, statusChipClass, statusInkClass } from "@/components/ui/status-tone";
import {
  formatReductionRequestBlock,
  markReductionRequestResolved,
  reopenReductionRequest,
  resolveReductionRequestToProse,
  type ParsedReductionRequest,
} from "./reduction-request";

/**
 * Inline annotation composer shown directly below a selected paragraph when the
 * reader clicks "批注" on a text selection. Uses the app's brass `attention`
 * slip surface so it reads unmistakably as an unreduced Open Issue / Reduction
 * Request rather than settled white-paper prose.
 */
export function ReductionRequestComposerCard({
  targetMessageId,
  quote,
  onSubmit,
  onCancel,
}: {
  readonly targetMessageId: string;
  readonly quote: string;
  readonly onSubmit: (formattedBody: string) => Promise<void>;
  readonly onCancel: () => void;
}) {
  const [text, setText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    cardRef.current?.scrollIntoView({ block: "nearest" });
    inputRef.current?.focus();
  }, []);

  const handleSubmit = async () => {
    const trimmed = text.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const formatted = formatReductionRequestBlock({
        targetMessageId,
        quote,
        content: trimmed,
      });
      await onSubmit(formatted);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "提交批注失败，请重试。");
      setSubmitting(false);
    }
  };

  return (
    <div
      ref={cardRef}
      data-reduction-request-card="composer"
      data-testid="reduction-request-composer"
      className={noticeClass(
        "attention",
        "my-1.5 rounded-r-[10px] rounded-l-none border-l-[3px] border-l-[var(--m-ink-attention,var(--accent))] px-3.5 py-2.5",
      )}
    >
      <div className="mb-1.5 flex items-center justify-between gap-2 text-[12px]">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className={statusChipClass("attention", "inline-flex shrink-0 items-center gap-1")}>
            <MessageSquarePlus aria-hidden="true" className="size-3" />
            <span>批注 · 待归约</span>
          </span>
          {quote && (
            <span className="truncate text-muted-foreground" title={quote}>
              “{quote}”
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onCancel}
          aria-label="取消批注"
          className="inline-flex size-5 shrink-0 cursor-pointer items-center justify-center rounded text-muted-foreground transition hover:bg-foreground/10 hover:text-foreground"
        >
          <X aria-hidden="true" className="size-3.5" />
        </button>
      </div>

      <textarea
        ref={inputRef}
        rows={2}
        value={text}
        disabled={submitting}
        onChange={(event) => {
          setText(event.target.value);
          event.currentTarget.style.height = "auto";
          event.currentTarget.style.height = `${Math.min(event.currentTarget.scrollHeight, 240)}px`;
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            onCancel();
            return;
          }
          if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault();
            void handleSubmit();
          }
        }}
        placeholder="写下疑问、异议或修改要求…（Enter 提交，推送给当前频道原位讨论并归约）"
        className="w-full resize-none bg-transparent text-[16px] leading-[1.6] text-foreground placeholder:text-muted-foreground/75 focus:outline-none md:text-[14px]"
      />

      {error && (
        <p role="alert" className={statusInkClass("alert", "mt-1 text-[12px]")}>
          {error}
        </p>
      )}

      <div className="mt-2 flex items-center justify-end gap-2 text-[12px]">
        <button
          type="button"
          disabled={submitting}
          onClick={onCancel}
          className="cursor-pointer rounded px-2.5 py-1.5 text-muted-foreground transition hover:bg-foreground/8 hover:text-foreground md:px-2 md:py-1"
        >
          取消
        </button>
        <button
          type="button"
          data-action="submit-reduction-request"
          disabled={submitting || !text.trim()}
          onClick={() => void handleSubmit()}
          className="inline-flex cursor-pointer items-center gap-1 rounded bg-[var(--m-ink-attention,var(--accent))] px-3 py-1.5 font-medium text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45 md:px-2.5 md:py-1"
        >
          <span>{submitting ? "提交中…" : "发起批注"}</span>
        </button>
      </div>
    </div>
  );
}

/**
 * Visually distinct document-embedded Annotation / Reduction Request card.
 * - Open state: brass `attention` paper slip with 3px left rail, anchored
 *   excerpt chip (click to jump back to target passage; flags "原文已变" if
 *   the passage changed), live rich Markdown body, reply trigger, and two
 *   reduction exits:
 *   1) "归约为正文" — converts this block in place into settled white-paper prose.
 *   2) "已写回原段" — marks `status: resolved` and collapses to a quiet provenance bar.
 * - Resolved state: collapses by default to a single quiet provenance strip.
 */
export function ReductionRequestCard({
  parsed,
  rawBody,
  author,
  quoteChanged,
  canEdit,
  presentedContent,
  onJumpToTarget,
  onSaveEdit,
  onReplyHere,
}: {
  readonly parsed: ParsedReductionRequest;
  readonly rawBody: string;
  readonly author: string;
  readonly quoteChanged: boolean;
  readonly canEdit: boolean;
  readonly presentedContent: ReactNode;
  readonly onJumpToTarget?: (targetMessageId: string) => void;
  readonly onSaveEdit?: (nextBody: string) => Promise<void>;
  readonly onReplyHere?: () => void;
}) {
  const isResolved = parsed.status === "resolved";
  const [expanded, setExpanded] = useState(!isResolved);
  const [resolvingMode, setResolvingMode] = useState(false);
  const [conclusionDraft, setConclusionDraft] = useState(parsed.content);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setExpanded(!isResolved);
    if (isResolved) setResolvingMode(false);
  }, [isResolved]);

  const handleConvertToProse = async () => {
    if (!onSaveEdit || saving) return;
    const prose = resolveReductionRequestToProse(conclusionDraft);
    if (!prose) {
      setError("请填写要写入正文的结论。");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSaveEdit(prose);
      setResolvingMode(false);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "保存结论失败，请重试。");
    } finally {
      setSaving(false);
    }
  };

  const handleMarkResolved = async () => {
    if (!onSaveEdit || saving) return;
    setSaving(true);
    setError(null);
    try {
      await onSaveEdit(markReductionRequestResolved(rawBody));
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "标记已解决失败，请重试。");
    } finally {
      setSaving(false);
    }
  };

  const handleReopen = async () => {
    if (!onSaveEdit || saving) return;
    setSaving(true);
    setError(null);
    try {
      await onSaveEdit(reopenReductionRequest(rawBody));
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "重新打开失败，请重试。");
    } finally {
      setSaving(false);
    }
  };

  if (isResolved && !expanded) {
    return (
      <div
        data-reduction-request-card="resolved"
        className={noticeClass("secondary", "my-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 px-2.5 py-1 text-[12px]")}
      >
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="inline-flex cursor-pointer items-center gap-1 font-medium text-muted-foreground transition hover:text-foreground"
        >
          <ChevronRight aria-hidden="true" className="size-3.5 shrink-0" />
          <Check aria-hidden="true" className="size-3 shrink-0" />
          <span>已归约</span>
        </button>
        {parsed.quote && (
          <button
            type="button"
            onClick={() => onJumpToTarget?.(parsed.targetMessageId)}
            className="max-w-[26rem] cursor-pointer truncate text-left underline-offset-2 hover:text-foreground hover:underline"
            title={parsed.quote}
          >
            “{parsed.quote}”
          </button>
        )}
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="ml-auto cursor-pointer text-[11px] hover:text-foreground hover:underline"
        >
          展开来历
        </button>
      </div>
    );
  }

  return (
    <div
      data-reduction-request-card={isResolved ? "resolved" : "open"}
      className={noticeClass(
        isResolved ? "settled" : "attention",
        isResolved
          ? "my-1 px-3.5 py-2.5"
          : "my-1 rounded-r-[10px] rounded-l-none border-l-[3px] border-l-[var(--m-ink-attention,var(--accent))] px-3.5 py-2.5",
      )}
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px]">
        <button
          type="button"
          onClick={() => setExpanded((open) => !open)}
          aria-expanded={expanded}
          className={statusChipClass(
            isResolved ? "secondary" : "attention",
            "inline-flex cursor-pointer items-center gap-1",
          )}
        >
          {expanded
            ? <ChevronDown aria-hidden="true" className="size-3" />
            : <ChevronRight aria-hidden="true" className="size-3" />}
          <span>{isResolved ? "已归约 · 来历" : "批注 · 待归约"}</span>
        </button>

        <span className="text-muted-foreground">{author}</span>

        {parsed.quote && (
          <button
            type="button"
            data-action="jump-reduction-anchor"
            onClick={() => onJumpToTarget?.(parsed.targetMessageId)}
            className="inline-flex max-w-[24rem] cursor-pointer items-center gap-1 truncate rounded bg-background/65 px-1.5 py-0.5 text-[11.5px] text-muted-foreground transition hover:text-foreground"
            title={parsed.quote}
          >
            <CornerDownRight aria-hidden="true" className="size-3 shrink-0 opacity-70" />
            <span className="truncate">“{parsed.quote}”</span>
          </button>
        )}

        {quoteChanged && !isResolved && (
          <span
            data-testid="reduction-quote-changed"
            className={statusChipClass("attention", "text-[11px]")}
          >
            原文已变
          </span>
        )}

        {canEdit && onSaveEdit && (
          <div className="ml-auto flex items-center gap-1.5">
            {isResolved ? (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleReopen()}
                className="inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-[11.5px] text-muted-foreground transition hover:bg-foreground/8 hover:text-foreground"
              >
                <RotateCcw aria-hidden="true" className="size-3" />
                <span>重新打开</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  data-action="open-resolve-to-prose"
                  disabled={saving}
                  onClick={() => {
                    setConclusionDraft(parsed.content);
                    setError(null);
                    setResolvingMode((mode) => !mode);
                    setExpanded(true);
                  }}
                  className="inline-flex cursor-pointer items-center gap-1 rounded bg-[var(--m-ink-attention,var(--accent))] px-2 py-0.5 text-[11.5px] font-medium text-white transition hover:opacity-90 disabled:opacity-50"
                >
                  <Sparkles aria-hidden="true" className="size-3" />
                  <span>归约为正文</span>
                </button>
                <button
                  type="button"
                  data-action="mark-reduction-resolved"
                  disabled={saving}
                  onClick={() => void handleMarkResolved()}
                  className="inline-flex cursor-pointer items-center gap-1 rounded border border-border/80 bg-background/60 px-2 py-0.5 text-[11.5px] font-medium text-foreground transition hover:bg-background disabled:opacity-50"
                >
                  <Check aria-hidden="true" className="size-3" />
                  <span>已写回原段</span>
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {expanded && (
        <div className="mt-2">
          <div className="text-[14.5px] leading-[1.65] text-foreground">{presentedContent}</div>

          {resolvingMode && !isResolved && (
            <div
              data-testid="reduction-resolve-editor"
              className="mt-2.5 rounded-md border border-border/75 bg-background/90 p-2.5"
            >
              <p className={statusInkClass("attention", "mb-1.5 text-[11.5px] font-medium")}>
                写下归约后的正式正文结论（保存成功后此卡片将原位转为普通正文，讨论保留在块历史中）：
              </p>
              <textarea
                rows={3}
                value={conclusionDraft}
                disabled={saving}
                onChange={(event) => setConclusionDraft(event.target.value)}
                className="w-full resize-y rounded border border-border/60 bg-background px-2.5 py-1.5 text-[16px] leading-[1.6] text-foreground focus:border-[var(--m-ink-attention,var(--accent))] focus:outline-none md:text-[14px]"
              />
              <div className="mt-2 flex items-center justify-end gap-2 text-[12px]">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setResolvingMode(false)}
                  className="cursor-pointer rounded px-2 py-1 text-muted-foreground hover:text-foreground"
                >
                  取消
                </button>
                <button
                  type="button"
                  data-action="confirm-resolve-to-prose"
                  disabled={saving || !conclusionDraft.trim()}
                  onClick={() => void handleConvertToProse()}
                  className="inline-flex cursor-pointer items-center gap-1 rounded bg-foreground px-2.5 py-1 font-medium text-background transition hover:opacity-90 disabled:opacity-50"
                >
                  <Check aria-hidden="true" className="size-3.5" />
                  <span>{saving ? "保存中…" : "保存为正文"}</span>
                </button>
              </div>
            </div>
          )}

          {error && (
            <p role="alert" className={statusInkClass("alert", "mt-1.5 text-[12px]")}>
              {error}
            </p>
          )}

          {!isResolved && !resolvingMode && onReplyHere && (
            <div className="mt-2 flex items-center gap-2 border-t border-border/40 pt-1.5 text-[12px]">
              <button
                type="button"
                data-action="reply-reduction-request"
                onClick={onReplyHere}
                className={statusInkClass("attention", "cursor-pointer font-medium hover:underline")}
              >
                继续讨论 / 补充
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
