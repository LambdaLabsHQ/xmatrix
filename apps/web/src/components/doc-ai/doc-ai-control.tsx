"use client";

import { memo, useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowUp, Check, Loader2, Sparkles, Square, X } from "lucide-react";
import type {
  DocAiCreditTier,
  DocAiStatusResponse,
  DocAiTurnHistoryMessage,
} from "@xmatrix/protocol";
import { useAuthToken } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { PaperPopover } from "@/components/ui/material-surfaces";
import { cn } from "@/lib/utils";
import { DocAiClientError, readDocAiStatus, streamDocAiTurn } from "./doc-ai-client";

export interface DocAiControlProps {
  readonly spaceId: string;
  readonly containerKind: "page" | "channel";
  readonly containerId: string;
  readonly containerTitle?: string;
  readonly compact?: boolean;
}

interface ToolChip {
  readonly callId: string;
  readonly name: string;
  readonly status: "running" | "ok" | "error";
  readonly summary?: string;
}

interface TranscriptMessage {
  readonly id: string;
  readonly role: "user" | "assistant";
  readonly text: string;
  readonly tools?: readonly ToolChip[];
  readonly creditsUsed?: number;
}

const QUICK_PROMPTS: Readonly<Record<"page" | "channel", readonly string[]>> = {
  page: [
    "Summarize this page",
    "Tighten structure and highlight open questions",
  ],
  channel: [
    "Summarize this Flow",
    "Extract decisions and next steps",
  ],
};

function billingUpgradeUrl(spaceId: string): string {
  return `/billing?space=${encodeURIComponent(spaceId)}`;
}

function upgradeHeadline(code: string): string {
  if (code === "ai_business_required") return "Select models require the Business plan.";
  if (code === "ai_trial_exhausted") return "Your complimentary Built-in AI trial credits are used up.";
  return "This Space has reached its Built-in AI credit allowance.";
}

/**
 * Zero-install Built-in Document AI trigger + floating assistant panel.
 * Renders nothing when the deployment has not configured `XMATRIX_AI_GATEWAY_URL`.
 */
export const DocAiControl = memo(function DocAiControl({
  spaceId,
  containerKind,
  containerId,
  containerTitle,
  compact = false,
}: DocAiControlProps) {
  const token = useAuthToken();
  const [status, setStatus] = useState<DocAiStatusResponse | null>(null);
  const [open, setOpen] = useState(false);
  const [tier, setTier] = useState<DocAiCreditTier>("auto");
  const [modelId, setModelId] = useState<string>("");
  const [prompt, setPrompt] = useState("");
  const [running, setRunning] = useState(false);
  const [messages, setMessages] = useState<TranscriptMessage[]>([]);
  const [errorBanner, setErrorBanner] = useState<{ code: string; message: string; upgrade: boolean } | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!spaceId || !token) {
      setStatus(null);
      return;
    }
    const controller = new AbortController();
    readDocAiStatus(spaceId, token, controller.signal)
      .then((next) => {
        if (!controller.signal.aborted) {
          setStatus(next);
          if (next.selectModels.length > 0) {
            setModelId((prev) => prev || next.selectModels[0]!.id);
          }
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus(null);
      });
    return () => controller.abort();
  }, [spaceId, token]);

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, errorBanner]);

  const stopTurn = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setRunning(false);
  }, []);

  const submitPrompt = useCallback(async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || running || !token || !status?.enabled) return;

    const history: DocAiTurnHistoryMessage[] = messages
      .filter((msg) => msg.text.trim().length > 0)
      .slice(-12)
      .map((msg) => ({ role: msg.role, content: msg.text }));

    const userId = `u-${Date.now()}`;
    const assistantId = `a-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      { id: userId, role: "user", text: trimmed },
      { id: assistantId, role: "assistant", text: "", tools: [] },
    ]);
    setPrompt("");
    setErrorBanner(null);
    setRunning(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await streamDocAiTurn({
        spaceId,
        token,
        signal: controller.signal,
        request: {
          prompt: trimmed,
          tier,
          ...(tier === "select" && modelId ? { modelId } : {}),
          taskKind: containerKind === "channel" ? "channel_summary" : "doc_chat",
          containerKind,
          ...(containerKind === "page" ? { pageId: containerId } : { channelId: containerId }),
          history,
        },
        onEvent: (event) => {
          if (event.type === "delta") {
            setMessages((prev) => prev.map((m) => (m.id === assistantId ? { ...m, text: m.text + event.text } : m)));
          } else if (event.type === "tool_start") {
            setMessages((prev) => prev.map((m) => (
              m.id === assistantId
                ? { ...m, tools: [...(m.tools ?? []), { callId: event.callId, name: event.name, status: "running" }] }
                : m
            )));
          } else if (event.type === "tool_result") {
            setMessages((prev) => prev.map((m) => (
              m.id === assistantId
                ? {
                  ...m,
                  tools: (m.tools ?? []).map((t) => (
                    t.callId === event.callId
                      ? { ...t, status: event.ok ? "ok" : "error", summary: event.summary }
                      : t
                  )),
                }
                : m
            )));
          } else if (event.type === "done") {
            setMessages((prev) => prev.map((m) => (
              m.id === assistantId ? { ...m, creditsUsed: event.settledCredits } : m
            )));
          } else if (event.type === "error") {
            setErrorBanner({
              code: event.code,
              message: event.message,
              upgrade: event.code === "ai_trial_exhausted"
                || event.code === "ai_business_required"
                || event.code === "ai_credits_exhausted",
            });
          }
        },
      });
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error instanceof DocAiClientError) {
        setErrorBanner({
          code: error.code,
          message: error.requiresBusinessUpgrade ? upgradeHeadline(error.code) : error.message,
          upgrade: error.requiresBusinessUpgrade,
        });
      } else {
        setErrorBanner({
          code: "doc_ai_error",
          message: "Built-in Document AI could not complete this request.",
          upgrade: false,
        });
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setRunning(false);
    }
  }, [containerId, containerKind, messages, modelId, running, spaceId, status?.enabled, tier, token]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void submitPrompt(prompt);
  };

  if (!status?.enabled) return null;

  const canSelect = status.tiers.includes("select");

  return (
    <div className="relative">
      <Button
        variant="ghost"
        size="sm"
        type="button"
        data-testid="doc-ai-toggle"
        aria-label="Ask Document AI"
        aria-expanded={open}
        title="Built-in Document AI (no local machine required)"
        onClick={() => setOpen((prev) => !prev)}
        className={cn(open && "bg-foreground/[0.07] text-foreground")}
      >
        <Sparkles className="size-3.5" aria-hidden="true" />
        {!compact && <span className="hidden @2xl/page-header:inline">Ask AI</span>}
      </Button>

      {open && (
        <PaperPopover
          role="dialog"
          aria-label="Built-in Document AI"
          data-testid="doc-ai-panel"
          className="absolute right-0 top-full z-40 mt-1.5 flex w-[min(24rem,calc(100vw-2rem))] flex-col overflow-hidden text-sm shadow-lg"
        >
          <div className="flex items-center justify-between gap-2 border-b border-border/60 px-3 py-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <Sparkles className="size-3.5 text-muted-foreground" aria-hidden="true" />
                <span>Document AI</span>
              </div>
              {containerTitle && (
                <p className="truncate text-[11px] text-muted-foreground">{containerTitle}</p>
              )}
            </div>
            <div className="flex items-center gap-1">
              <div className="inline-flex rounded-md border border-border/70 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setTier("auto")}
                  className={cn(
                    "rounded px-1.5 py-0.5 font-medium transition-colors",
                    tier === "auto" ? "bg-foreground/10 text-foreground" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  Auto
                </button>
                {canSelect && (
                  <button
                    type="button"
                    onClick={() => setTier("select")}
                    className={cn(
                      "rounded px-1.5 py-0.5 font-medium transition-colors",
                      tier === "select" ? "bg-foreground/10 text-foreground" : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    Select
                  </button>
                )}
              </div>
              <button
                type="button"
                aria-label="Close Document AI"
                onClick={() => setOpen(false)}
                className="rounded p-1 text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {tier === "select" && status.selectModels.length > 0 && (
            <div className="border-b border-border/50 px-3 py-1.5">
              <select
                aria-label="Select AI model"
                value={modelId}
                onChange={(e) => setModelId(e.target.value)}
                className="w-full rounded border border-border/70 bg-transparent px-2 py-1 text-xs text-foreground"
              >
                {status.selectModels.map((model) => (
                  <option key={model.id} value={model.id}>
                    {model.label}{model.creditHint ? ` (${model.creditHint})` : ""}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div ref={scrollRef} className="max-h-72 space-y-2.5 overflow-y-auto px-3 py-2.5 text-xs">
            {messages.length === 0 && (
              <div className="space-y-2">
                <p className="text-muted-foreground">
                  Read, summarize, or update this {containerKind === "page" ? "page" : "Flow"} directly — no local machine needed.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_PROMPTS[containerKind].map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onClick={() => void submitPrompt(suggestion)}
                      className="rounded-full border border-border/70 px-2.5 py-1 text-[11px] text-foreground transition-colors hover:bg-foreground/[0.06]"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((msg) => (
              <div
                key={msg.id}
                className={cn(
                  "rounded-lg px-2.5 py-2",
                  msg.role === "user"
                    ? "ml-6 bg-foreground/[0.06] text-foreground"
                    : "mr-2 border border-border/50 bg-background/70 text-foreground",
                )}
              >
                {msg.tools && msg.tools.length > 0 && (
                  <div className="mb-1.5 flex flex-wrap gap-1">
                    {msg.tools.map((tool) => (
                      <span
                        key={tool.callId}
                        title={tool.summary ?? tool.name}
                        className="inline-flex items-center gap-1 rounded bg-foreground/[0.05] px-1.5 py-0.5 text-[10px] text-muted-foreground"
                      >
                        {tool.status === "running"
                          ? <Loader2 className="size-2.5 animate-spin" aria-hidden="true" />
                          : <Check className="size-2.5" aria-hidden="true" />}
                        <span>{tool.summary ?? tool.name}</span>
                      </span>
                    ))}
                  </div>
                )}
                <div className="whitespace-pre-wrap break-words leading-relaxed">
                  {msg.text || (running ? "Thinking…" : "")}
                </div>
                {typeof msg.creditsUsed === "number" && (
                  <p className="mt-1 text-[10px] text-muted-foreground tabular-nums">
                    {msg.creditsUsed} credit{msg.creditsUsed === 1 ? "" : "s"}
                  </p>
                )}
              </div>
            ))}

            {errorBanner && (
              <div
                data-testid="doc-ai-error"
                className="rounded-lg border border-destructive/30 bg-destructive/[0.06] px-2.5 py-2 text-xs text-destructive"
              >
                <p>{errorBanner.message}</p>
                {errorBanner.upgrade && (
                  <a
                    href={billingUpgradeUrl(spaceId)}
                    className="mt-1.5 inline-block font-semibold underline underline-offset-2"
                  >
                    Upgrade to Business in Settings → Billing
                  </a>
                )}
              </div>
            )}
          </div>

          <form onSubmit={handleSubmit} className="flex items-center gap-1.5 border-t border-border/60 p-2">
            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={`Ask AI about this ${containerKind === "page" ? "page" : "Flow"}…`}
              disabled={running}
              className="min-w-0 flex-1 rounded-md border border-border/70 bg-transparent px-2.5 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none"
            />
            {running ? (
              <Button type="button" size="sm" variant="ghost" aria-label="Stop" onClick={stopTurn}>
                <Square className="size-3.5" aria-hidden="true" />
              </Button>
            ) : (
              <Button type="submit" size="sm" variant="ghost" aria-label="Send" disabled={!prompt.trim()}>
                <ArrowUp className="size-3.5" aria-hidden="true" />
              </Button>
            )}
          </form>
        </PaperPopover>
      )}
    </div>
  );
});
