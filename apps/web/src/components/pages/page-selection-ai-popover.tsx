"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { Check, Copy, CornerDownLeft, Loader2, Sparkles, Square, X } from "lucide-react";
import type { DocAiSelectionAction } from "@xmatrix/protocol";
import { subscribeViewportReposition } from "@/components/dashboard/live-block-completion-position";
import { PaperPopover } from "@/components/ui/material-surfaces";
import { DocAiClientError, streamDocAiTurn } from "@/lib/doc-ai/doc-ai-client";
import { useReaderLocale } from "@/lib/onboarding-locale";
import {
  buildPageSelectionAiTurnRequest,
  completionStateForDoneStopReason,
  computeSelectionAiPopoverPlacement,
  isSelectionAiWritable,
  PAGE_SELECTION_AI_PRESETS,
  type PageSelectionAiApplyMode,
  type PageSelectionAiCompletionState,
  type PageSelectionAiDraft,
  type SelectionAiPopoverPlacement,
  type SelectionAiViewportRect,
} from "./page-selection-ai-model";

interface PageSelectionAiPopoverProps {
  readonly draft: PageSelectionAiDraft;
  readonly editorFrameRef: RefObject<HTMLDivElement | null>;
  readonly readSelectionViewportRect: () => SelectionAiViewportRect | null;
  readonly spaceId: string;
  readonly pageId: string | null;
  readonly token: string;
  readonly onApply: (resultMarkdown: string, mode: PageSelectionAiApplyMode) => "ok" | "selection_changed" | "empty_result";
  readonly onClose: () => void;
}

const DEFAULT_POPOVER_WIDTH = 448;
const DEFAULT_POPOVER_HEIGHT = 200;

function readSafeTopClearance(frameEl: HTMLElement | null): number {
  if (typeof window === "undefined") return 72;
  const vvTop = window.visualViewport?.offsetTop ?? 0;
  let safeTop = vvTop + 64;
  if (frameEl) {
    // Respect any visible sticky top header / recent-changes bar above the editor surface.
    let node: HTMLElement | null = frameEl.parentElement;
    while (node && node !== document.body) {
      const style = window.getComputedStyle(node);
      if (style.overflowY === "auto" || style.overflowY === "scroll") {
        const scrollTopEdge = node.getBoundingClientRect().top;
        if (scrollTopEdge > 0 && scrollTopEdge < window.innerHeight * 0.45) {
          safeTop = Math.max(safeTop, scrollTopEdge + 8);
        }
        break;
      }
      node = node.parentElement;
    }
  }
  const header = document.querySelector<HTMLElement>('[data-testid="page-header"], header');
  if (header) {
    const rect = header.getBoundingClientRect();
    if (rect.height > 0 && rect.bottom > 0 && rect.bottom < window.innerHeight * 0.45) {
      safeTop = Math.max(safeTop, rect.bottom + 8);
    }
  }
  return Math.round(safeTop);
}

export function PageSelectionAiPopover({
  draft,
  editorFrameRef,
  readSelectionViewportRect,
  spaceId,
  pageId,
  token,
  onApply,
  onClose,
}: PageSelectionAiPopoverProps) {
  const locale = useReaderLocale() === "zh" ? "zh" : "en";
  const zh = locale === "zh";
  const [customPrompt, setCustomPrompt] = useState("");
  const [activeAction, setActiveAction] = useState<DocAiSelectionAction | null>(null);
  const [completion, setCompletion] = useState<PageSelectionAiCompletionState>("idle");
  const [output, setOutput] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [requiresUpgrade, setRequiresUpgrade] = useState(false);
  const [selectionChanged, setSelectionChanged] = useState(false);
  const [copied, setCopied] = useState(false);
  const [placement, setPlacement] = useState<SelectionAiPopoverPlacement>(() => ({
    left: 16,
    top: 80,
    maxHeight: 480,
    placement: "below",
  }));
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const readSelectionRef = useRef(readSelectionViewportRect);
  readSelectionRef.current = readSelectionViewportRect;

  const running = completion === "streaming";

  const recomputePlacement = useCallback(() => {
    if (typeof window === "undefined") return;
    const vv = window.visualViewport;
    const viewportWidth = vv ? Math.round(vv.width) : window.innerWidth;
    const viewportHeight = vv ? Math.round(vv.height) : window.innerHeight;
    const vvTop = vv ? Math.round(vv.offsetTop) : 0;
    const safeTop = readSafeTopClearance(editorFrameRef.current);
    const safeBottom = vvTop + viewportHeight - 12;

    const liveRect = readSelectionRef.current();
    const frameRect = editorFrameRef.current?.getBoundingClientRect();
    const fallbackRect: SelectionAiViewportRect = frameRect
      ? {
          left: frameRect.left + draft.anchor.left,
          top: frameRect.top + draft.anchor.top,
          bottom: frameRect.top + draft.anchor.bottom,
        }
      : {
          left: draft.anchor.left,
          top: draft.anchor.viewportTop,
          bottom: draft.anchor.viewportTop + Math.max(20, draft.anchor.bottom - draft.anchor.top),
        };
    const selection = liveRect ?? fallbackRect;
    const el = popoverRef.current;
    const measuredRect = el?.getBoundingClientRect();
    const popoverWidth = measuredRect && measuredRect.width > 0
      ? Math.round(measuredRect.width)
      : Math.min(DEFAULT_POPOVER_WIDTH, Math.max(240, viewportWidth - 16));
    const popoverHeight = el
      ? Math.max(Math.round(el.scrollHeight), Math.round(measuredRect?.height ?? DEFAULT_POPOVER_HEIGHT))
      : DEFAULT_POPOVER_HEIGHT;

    const next = computeSelectionAiPopoverPlacement({
      selection,
      popoverWidth,
      popoverHeight,
      viewportWidth,
      viewportHeight: vvTop + viewportHeight,
      safeTop,
      safeBottom,
      margin: 8,
      gap: 8,
    });
    setPlacement((prev) =>
      prev.left === next.left && prev.top === next.top && prev.maxHeight === next.maxHeight && prev.placement === next.placement
        ? prev
        : next,
    );
  }, [draft.anchor, editorFrameRef]);

  useLayoutEffect(() => {
    recomputePlacement();
  }, [recomputePlacement, output, errorMessage, completion, selectionChanged]);

  useEffect(() => {
    const unsubscribeViewport = subscribeViewportReposition(recomputePlacement);
    const el = popoverRef.current;
    const observer = typeof ResizeObserver !== "undefined" && el
      ? new ResizeObserver(() => recomputePlacement())
      : null;
    if (observer && el) observer.observe(el);
    return () => {
      unsubscribeViewport();
      observer?.disconnect();
    };
  }, [recomputePlacement]);

  const stopStream = useCallback((userStopped = true) => {
    const wasRunning = abortRef.current !== null;
    abortRef.current?.abort();
    abortRef.current = null;
    if (wasRunning && userStopped) {
      setCompletion("stopped");
      setErrorMessage(
        zh
          ? "已停止生成。未完成的预览已禁止直接写入文档，可重新生成或关闭。"
          : "Generation stopped. Incomplete previews cannot be written to the page; regenerate or close.",
      );
    }
  }, [zh]);

  useEffect(() => () => {
    abortRef.current?.abort();
    abortRef.current = null;
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
  }, []);

  const runAction = useCallback(async (action: DocAiSelectionAction, promptOverride?: string) => {
    const trimmedCustom = (promptOverride ?? customPrompt).trim();
    if (action === "custom" && !trimmedCustom) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setActiveAction(action);
    setCompletion("streaming");
    setOutput("");
    setErrorMessage(null);
    setRequiresUpgrade(false);
    setSelectionChanged(false);

    let streamed = "";
    let terminalState: PageSelectionAiCompletionState | null = null;
    let streamError: string | null = null;
    try {
      await streamDocAiTurn({
        spaceId,
        token,
        signal: controller.signal,
        request: buildPageSelectionAiTurnRequest({
          pageId,
          action,
          selectedText: draft.selectedText,
          customPrompt: trimmedCustom,
          locale,
        }),
        onEvent: (event) => {
          if (controller.signal.aborted) return;
          if (event.type === "delta") {
            streamed += event.text;
            setOutput(streamed);
          } else if (event.type === "done") {
            terminalState = completionStateForDoneStopReason(event.stopReason);
          } else if (event.type === "error") {
            terminalState = "error";
            streamError = event.message || (zh ? "AI 处理失败，请稍后重试。" : "AI edit failed. Please try again.");
          }
        },
      });
      if (controller.signal.aborted) return;
      if (terminalState === "error") {
        setCompletion("error");
        setErrorMessage(streamError);
      } else if (terminalState === "truncated_max_tokens") {
        setCompletion("truncated_max_tokens");
        setErrorMessage(
          zh
            ? "生成结果达到长度上限被截断，已禁止直接替换或插入，避免写入半截内容。"
            : "Output hit the length limit and was truncated. Direct write is disabled to avoid partial edits.",
        );
      } else if (terminalState === "truncated_budget_cap") {
        setCompletion("truncated_budget_cap");
        setErrorMessage(
          zh
            ? "本次任务额度达到上限被截断，已禁止直接替换或插入，避免写入半截内容。"
            : "Output hit the task credit budget cap and was truncated. Direct write is disabled to avoid partial edits.",
        );
      } else if (terminalState !== "completed") {
        setCompletion("incomplete_stream");
        setErrorMessage(
          zh
            ? "生成中途断流，未收到完成确认，已禁止替换或插入。请重试。"
            : "Stream ended before completion. Direct write is disabled; please retry.",
        );
      } else if (!streamed.trim()) {
        setCompletion("error");
        setErrorMessage(zh ? "未生成可替换内容，请重试或换一种描述。" : "No replacement text was generated. Try again.");
      } else {
        setCompletion("completed");
      }
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error instanceof DocAiClientError) {
        setRequiresUpgrade(error.requiresBusinessUpgrade);
        if (error.code === "stream_incomplete") {
          setCompletion("incomplete_stream");
          setErrorMessage(
            zh
              ? "生成中途断流，未收到完成确认，已禁止替换或插入。请重试。"
              : "Stream ended before completion. Direct write is disabled; please retry.",
          );
        } else {
          setCompletion("error");
          if (error.requiresBusinessUpgrade) {
            setErrorMessage(
              zh
                ? "当前 Space 的内置 AI 额度不足。请升级方案或补充 AI Credits 后重试。"
                : "Not enough AI Credits in this Space. Upgrade or add AI Credits to continue.",
            );
          } else if (error.status === 429) {
            setErrorMessage(zh ? "请求过于频繁，请稍后再试。" : "Too many AI requests right now. Please wait a moment.");
          } else {
            setErrorMessage(error.message);
          }
        }
      } else {
        setCompletion("error");
        setErrorMessage(zh ? "网络或服务暂不可用，请稍后重试。" : "Built-in AI is temporarily unavailable.");
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
    }
  }, [customPrompt, draft.selectedText, locale, pageId, spaceId, token, zh]);

  const canWrite = isSelectionAiWritable({ completion, output, selectionChanged });

  const handleApply = useCallback((mode: PageSelectionAiApplyMode) => {
    if (!canWrite) return;
    const trimmed = output.trim();
    const outcome = onApply(trimmed, mode);
    if (outcome === "ok") {
      onClose();
    } else if (outcome === "selection_changed") {
      setSelectionChanged(true);
      setErrorMessage(
        zh
          ? "生成期间原选区已变更或无法唯一锚定，为避免改错段落已停止写入。请复制结果或重新划选。"
          : "The original selection changed while generating and can no longer be anchored safely. Copy the result or re-select.",
      );
    }
  }, [canWrite, onApply, onClose, output, zh]);

  const handleCopy = useCallback(() => {
    const trimmed = output.trim();
    if (!trimmed || typeof navigator === "undefined" || !navigator.clipboard) return;
    void navigator.clipboard.writeText(trimmed).then(() => {
      setCopied(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 1_500);
    }, () => undefined);
  }, [output]);

  const trimmedOutput = output.trim();

  const content = (
    <div
      ref={popoverRef}
      style={{
        position: "fixed",
        left: placement.left,
        top: placement.top,
      }}
      className="xmatrix-app z-50 bg-transparent! p-0!"
      data-testid="page-selection-ai-popover"
      data-completion-state={completion}
      data-placement={placement.placement}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          stopStream(false);
          onClose();
        }
      }}
    >
      <PaperPopover
        style={{ maxHeight: placement.maxHeight }}
        className="flex w-[min(28rem,calc(100vw-1rem))] flex-col gap-2.5 overflow-hidden p-3 text-sm text-foreground"
      >
        <div className="flex shrink-0 items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <Sparkles aria-hidden="true" className="size-3.5" />
            <span>{zh ? "AI 划词编辑" : "Edit selection with AI"}</span>
          </div>
          <button
            type="button"
            aria-label={zh ? "关闭 AI 编辑" : "Close AI edit"}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              stopStream(false);
              onClose();
            }}
            className="flex size-6 cursor-pointer items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground"
          >
            <X aria-hidden="true" className="size-3.5" />
          </button>
        </div>

        <div className="flex shrink-0 flex-wrap gap-1.5" role="group" aria-label={zh ? "快捷动作" : "Quick actions"}>
          {PAGE_SELECTION_AI_PRESETS.map((preset) => {
            const label = zh ? preset.labelZh : preset.labelEn;
            const active = activeAction === preset.action;
            return (
              <button
                key={preset.action}
                type="button"
                data-ai-action={preset.action}
                disabled={running}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => void runAction(preset.action)}
                className={`cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-50 ${
                  active
                    ? "border-foreground/30 bg-muted text-foreground"
                    : "border-border/70 bg-background/60 text-foreground/85 hover:bg-muted/70"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        <form
          className="flex shrink-0 items-center gap-1.5 rounded-md border border-border/70 bg-background/70 px-2.5 py-1.5"
          onSubmit={(event) => {
            event.preventDefault();
            void runAction("custom");
          }}
        >
          <input
            autoFocus
            value={customPrompt}
            disabled={running}
            onChange={(event) => setCustomPrompt(event.target.value)}
            placeholder={zh ? "或输入修改要求…" : "Or describe how to edit…"}
            aria-label={zh ? "自定义 AI 修改要求" : "Custom AI edit instruction"}
            className="min-w-0 flex-1 bg-transparent text-xs text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          {running ? (
            <button
              type="button"
              onClick={() => stopStream(true)}
              aria-label={zh ? "停止生成" : "Stop generating"}
              className="inline-flex h-6 cursor-pointer items-center gap-1 rounded px-2 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <Square aria-hidden="true" className="size-3" />
              <span>{zh ? "停止" : "Stop"}</span>
            </button>
          ) : (
            <button
              type="submit"
              disabled={!customPrompt.trim()}
              aria-label={zh ? "发送修改要求" : "Run AI edit"}
              className="inline-flex h-6 cursor-pointer items-center gap-1 rounded bg-foreground px-2 text-xs font-medium text-background transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <CornerDownLeft aria-hidden="true" className="size-3" />
            </button>
          )}
        </form>

        {(running || trimmedOutput) && (
          <div
            data-testid="page-selection-ai-preview"
            className="min-h-0 flex-1 overflow-y-auto rounded-md border border-border/60 bg-muted/30 px-2.5 py-2 text-xs leading-relaxed whitespace-pre-wrap text-foreground"
          >
            {trimmedOutput || (
              <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                <Loader2 aria-hidden="true" className="size-3.5 animate-spin" />
                <span>{zh ? "正在生成预览…" : "Generating preview…"}</span>
              </span>
            )}
          </div>
        )}

        {errorMessage && (
          <div
            data-testid="page-selection-ai-error"
            data-upgrade-required={requiresUpgrade ? "true" : undefined}
            className="shrink-0 rounded-md border border-destructive/30 bg-destructive/5 px-2.5 py-2 text-xs text-destructive"
          >
            {errorMessage}
          </div>
        )}

        {!running && trimmedOutput && (
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5 pt-0.5">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-border/70 px-2.5 text-xs font-medium text-muted-foreground hover:bg-muted/70 hover:text-foreground"
            >
              {copied ? <Check aria-hidden="true" className="size-3.5" /> : <Copy aria-hidden="true" className="size-3.5" />}
              <span>{copied ? (zh ? "已复制" : "Copied") : (zh ? "复制" : "Copy")}</span>
            </button>
            {canWrite && (
              <>
                <button
                  type="button"
                  data-action="page-selection-ai-insert-below"
                  onClick={() => handleApply("insert_below")}
                  className="inline-flex h-7 cursor-pointer items-center rounded-md border border-border/70 px-2.5 text-xs font-medium text-foreground hover:bg-muted/70"
                >
                  {zh ? "下方插入" : "Insert below"}
                </button>
                <button
                  type="button"
                  data-action="page-selection-ai-replace"
                  onClick={() => handleApply("replace")}
                  className="inline-flex h-7 cursor-pointer items-center rounded-md bg-foreground px-2.5 text-xs font-medium text-background transition-opacity hover:opacity-90"
                >
                  {zh ? "替换选区" : "Replace"}
                </button>
              </>
            )}
          </div>
        )}
      </PaperPopover>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(content, document.body) : content;
}
