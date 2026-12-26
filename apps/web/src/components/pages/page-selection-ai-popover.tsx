"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy, CornerDownLeft, Loader2, Sparkles, Square, X } from "lucide-react";
import type { DocAiSelectionAction } from "@xmatrix/protocol";
import { selectionBarVerticalPlacement } from "@xmatrix/core-mbt";
import { PaperPopover } from "@/components/ui/material-surfaces";
import { DocAiClientError, streamDocAiTurn } from "@/lib/doc-ai/doc-ai-client";
import { useReaderLocale } from "@/lib/onboarding-locale";
import {
  buildPageSelectionAiTurnRequest,
  PAGE_SELECTION_AI_PRESETS,
  type PageSelectionAiApplyMode,
  type PageSelectionAiDraft,
} from "./page-selection-ai-model";

interface PageSelectionAiPopoverProps {
  readonly draft: PageSelectionAiDraft;
  readonly containerWidth?: number;
  readonly spaceId: string;
  readonly pageId: string | null;
  readonly token: string;
  readonly onApply: (resultMarkdown: string, mode: PageSelectionAiApplyMode) => "ok" | "selection_changed" | "empty_result";
  readonly onClose: () => void;
}

export function PageSelectionAiPopover({
  draft,
  containerWidth = 0,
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
  const [running, setRunning] = useState(false);
  const [output, setOutput] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [requiresUpgrade, setRequiresUpgrade] = useState(false);
  const [selectionChanged, setSelectionChanged] = useState(false);
  const [copied, setCopied] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stopStream = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setRunning(false);
  }, []);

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
    setRunning(true);
    setOutput("");
    setErrorMessage(null);
    setRequiresUpgrade(false);
    setSelectionChanged(false);

    let streamed = "";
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
          } else if (event.type === "error") {
            setErrorMessage(event.message || (zh ? "AI 处理失败，请稍后重试。" : "AI edit failed. Please try again."));
          }
        },
      });
      if (!controller.signal.aborted && !streamed.trim()) {
        setErrorMessage(zh ? "未生成可替换内容，请重试或换一种描述。" : "No replacement text was generated. Try again.");
      }
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error instanceof DocAiClientError) {
        setRequiresUpgrade(error.requiresBusinessUpgrade);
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
      } else {
        setErrorMessage(zh ? "网络或服务暂不可用，请稍后重试。" : "Built-in AI is temporarily unavailable.");
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setRunning(false);
      }
    }
  }, [customPrompt, draft.selectedText, locale, pageId, spaceId, token, zh]);

  const handleApply = useCallback((mode: PageSelectionAiApplyMode) => {
    const trimmed = output.trim();
    if (!trimmed || running) return;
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
  }, [onApply, onClose, output, running, zh]);

  const handleCopy = useCallback(() => {
    const trimmed = output.trim();
    if (!trimmed || typeof navigator === "undefined" || !navigator.clipboard) return;
    void navigator.clipboard.writeText(trimmed).then(() => {
      setCopied(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 1_500);
    }, () => undefined);
  }, [output]);

  const vertical = selectionBarVerticalPlacement({
    selectionTopViewport: draft.anchor.viewportTop,
    selectionTopLocal: draft.anchor.top,
    selectionBottomLocal: draft.anchor.bottom,
    clearancePx: 220,
    gapPx: 8,
  });

  const trimmedOutput = output.trim();
  const maxLeft = containerWidth > 0 ? Math.max(0, containerWidth - 448) : Number.POSITIVE_INFINITY;
  const clampedLeft = Math.max(0, Math.min(draft.anchor.left - 8, maxLeft));

  return (
    <div
      className={vertical.placeBelow ? "absolute z-30" : "absolute z-30 -translate-y-full"}
      style={{ left: clampedLeft, top: vertical.topPx }}
      data-testid="page-selection-ai-popover"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          stopStream();
          onClose();
        }
      }}
    >
      <PaperPopover className="flex w-[min(28rem,calc(100vw-2rem))] flex-col gap-2.5 p-3 text-sm text-foreground">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <Sparkles aria-hidden="true" className="size-3.5" />
            <span>{zh ? "AI 划词编辑" : "Edit selection with AI"}</span>
          </div>
          <button
            type="button"
            aria-label={zh ? "关闭 AI 编辑" : "Close AI edit"}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              stopStream();
              onClose();
            }}
            className="flex size-6 cursor-pointer items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground"
          >
            <X aria-hidden="true" className="size-3.5" />
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5" role="group" aria-label={zh ? "快捷动作" : "Quick actions"}>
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
          className="flex items-center gap-1.5 rounded-md border border-border/70 bg-background/70 px-2.5 py-1.5"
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
              onClick={stopStream}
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
            className="max-h-56 overflow-y-auto rounded-md border border-border/60 bg-muted/30 px-2.5 py-2 text-xs leading-relaxed whitespace-pre-wrap text-foreground"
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
            className="rounded-md border border-destructive/30 bg-destructive/5 px-2.5 py-2 text-xs text-destructive"
          >
            {errorMessage}
          </div>
        )}

        {!running && trimmedOutput && (!errorMessage || selectionChanged) && (
          <div className="flex flex-wrap items-center justify-end gap-1.5 pt-0.5">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-border/70 px-2.5 text-xs font-medium text-muted-foreground hover:bg-muted/70 hover:text-foreground"
            >
              {copied ? <Check aria-hidden="true" className="size-3.5" /> : <Copy aria-hidden="true" className="size-3.5" />}
              <span>{copied ? (zh ? "已复制" : "Copied") : (zh ? "复制" : "Copy")}</span>
            </button>
            <button
              type="button"
              data-action="page-selection-ai-insert-below"
              disabled={selectionChanged}
              onClick={() => handleApply("insert_below")}
              className="inline-flex h-7 cursor-pointer items-center rounded-md border border-border/70 px-2.5 text-xs font-medium text-foreground hover:bg-muted/70 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {zh ? "下方插入" : "Insert below"}
            </button>
            <button
              type="button"
              data-action="page-selection-ai-replace"
              disabled={selectionChanged}
              onClick={() => handleApply("replace")}
              className="inline-flex h-7 cursor-pointer items-center rounded-md bg-foreground px-2.5 text-xs font-medium text-background transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {zh ? "替换选区" : "Replace"}
            </button>
          </div>
        )}
      </PaperPopover>
    </div>
  );
}
