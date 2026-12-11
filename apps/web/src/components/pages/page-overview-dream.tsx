"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import {
  SPACE_DREAM_CHANNEL_CREATED_BY,
  type ChannelSnapshot,
  type LiveChannel,
  type PageSummary,
  type SpaceDreamRead,
} from "@xmatrix/protocol";
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FilePlus2,
  FileText,
  Loader2,
  Lock,
  MoonStar,
  ScrollText,
  Sparkles,
  Unlink2,
} from "lucide-react";

import { channelHasActiveWorkingAgent } from "@/components/dashboard/flow-sidebar-model";
import { useRealtimeChannelValue } from "@/components/dashboard/realtime-channels";
import { listenForOverlayDismissal } from "@/components/dashboard/use-overlay-dismiss";
import { actionClass } from "@/components/ui/action-tone";
import { LiquidGlassCard } from "@/components/ui/material-surfaces";
import { pageApi } from "@/lib/pages/page-client";
import { userErrorMessage } from "@/lib/user-facing-error";
import { cn } from "@/lib/utils";

/** True when a Flow channel is a Space's reusable Memory Dream Flow. */
export function isSpaceDreamChannel(
  channel: { readonly metadata?: Record<string, unknown> | null } | null | undefined,
): boolean {
  return channel?.metadata?.createdBy === SPACE_DREAM_CHANNEL_CREATED_BY;
}

/** Finds the Space's reusable Memory Dream Flow from the currently loaded channel list. */
export function findSpaceDreamChannel(
  channels: readonly ChannelSnapshot[] | undefined,
  spaceId: string | null,
): ChannelSnapshot | null {
  if (!channels || !spaceId) return null;
  return channels.find((channel) => channel.spaceId === spaceId && isSpaceDreamChannel(channel)) ?? null;
}

function selectDreamChannelWorking(channel: LiveChannel | null): boolean {
  return Boolean(channel && channelHasActiveWorkingAgent(channel));
}

/**
 * Memory header entry button for Space-level Memory Dream: sits directly inside
 * the Memory section header (desktop sidebar & mobile Memory tab) and opens the
 * Space's reusable Memory Dream Flow directly without any cold-start polling.
 */
export function MemoryDreamHeaderButton({
  spaceId,
  channels,
  selectedChannelId,
  opening = false,
  compact = false,
  onOpen,
}: {
  spaceId: string | null;
  channels: readonly ChannelSnapshot[];
  selectedChannelId?: string | null;
  opening?: boolean;
  compact?: boolean;
  onOpen: () => void;
}) {
  const dreamChannel = findSpaceDreamChannel(channels, spaceId);
  const working = useRealtimeChannelValue(dreamChannel, selectDreamChannelWorking);
  const active = Boolean(dreamChannel && selectedChannelId && selectedChannelId === dreamChannel.id);
  const running = opening || working;
  const label = running ? "Memory Dream running" : "Memory Dream";

  return (
    <button
      type="button"
      data-testid="memory-dream-entry"
      data-active={active ? "true" : "false"}
      aria-pressed={active}
      aria-label={label}
      title={label}
      disabled={opening || !spaceId}
      onClick={onOpen}
      className={cn(
        "inline-flex shrink-0 items-center gap-1 border-0! [box-shadow:none]! backdrop-blur-none! transition-colors before:content-none! after:content-none! disabled:opacity-60",
        compact
          ? "h-[22px] rounded-[5px] px-1.5 text-[11.5px] font-semibold"
          : "h-7 -my-1 rounded-[6px] px-2 text-[12.5px] font-semibold",
        active
          ? "bg-foreground/[0.11]! text-[var(--app-panel-ink,var(--foreground))]!"
          : "bg-transparent! text-[var(--app-panel-ink-muted,var(--muted-foreground))]! hover:bg-foreground/[0.06]! hover:text-[var(--app-panel-ink,var(--foreground))]!",
      )}
    >
      {running ? (
        <Loader2 className={cn(compact ? "size-3" : "size-3.5", "shrink-0 animate-spin")} aria-hidden="true" />
      ) : (
        <MoonStar className={cn(compact ? "size-3" : "size-3.5", "shrink-0")} aria-hidden="true" />
      )}
      <span>{running ? "Dreaming" : "Dream"}</span>
    </button>
  );
}

/**
 * In-Flow trigger button rendered in the header of a Space's reusable
 * Memory Dream Flow so people can kick off a new Dream pass in place.
 */
export function DreamFlowRunButton({
  channel,
  triggering = false,
  variant = "header",
  onRun,
}: {
  channel: ChannelSnapshot;
  triggering?: boolean;
  variant?: "header" | "mobile-topbar";
  onRun: () => void;
}) {
  const working = useRealtimeChannelValue(channel, selectDreamChannelWorking);
  const running = triggering || working;
  const label = running ? "Memory Dream running" : "Run Memory Dream now";

  if (variant === "mobile-topbar") {
    return (
      <button
        type="button"
        data-testid="dream-flow-run-button"
        data-running={running ? "true" : "false"}
        disabled={running}
        title={label}
        aria-label={label}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          onRun();
        }}
        className={cn(
          "app-mobile-dream-button relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full transition-colors disabled:pointer-events-none md:hidden",
          running
            ? "[--mobile-bar-btn-bg:color-mix(in_oklch,var(--app-wood-panel-base,oklch(0.83_0.07_76))_34%,var(--app-panel-paper,oklch(0.976_0.005_85)))] bg-[color-mix(in_oklch,var(--app-wood-panel-base,oklch(0.83_0.07_76))_34%,var(--app-panel-paper,oklch(0.976_0.005_85)))] text-foreground"
            : "text-muted-foreground hover:bg-card/10 hover:text-foreground",
        )}
      >
        {running ? (
          <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden="true" />
        ) : (
          <Sparkles className="size-4 shrink-0" aria-hidden="true" />
        )}
      </button>
    );
  }

  return (
    <button
      type="button"
      data-testid="dream-flow-run-button"
      data-running={running ? "true" : "false"}
      disabled={running}
      title={label}
      aria-label={label}
      onClick={onRun}
      className={cn(
        actionClass({ variant: "primary", size: "sm" }),
        "h-7.5 shrink-0 gap-1.5 px-2.5 text-[12.5px]",
      )}
    >
      {running ? (
        <Loader2 className="size-3.5 shrink-0 animate-spin" aria-hidden="true" />
      ) : (
        <Sparkles className="size-3.5 shrink-0" aria-hidden="true" />
      )}
      <span>{running ? "Dreaming…" : "Dream now"}</span>
    </button>
  );
}

/**
 * Header button rendered next to `Dream now` inside a Space's reusable
 * Memory Dream Flow to inspect the read-only official baseline prompt and
 * manage the Space's additive custom Dream rules page.
 */
export function DreamFlowRulesButton({
  open = false,
  variant = "header",
  onToggle,
}: {
  open?: boolean;
  variant?: "header" | "mobile-topbar";
  onToggle: (anchor: HTMLElement) => void;
}) {
  const label = "Memory Dream rules";

  if (variant === "mobile-topbar") {
    return (
      <button
        type="button"
        data-testid="dream-flow-rules-button"
        aria-expanded={open}
        title={label}
        aria-label={label}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          onToggle(event.currentTarget);
        }}
        className={cn(
          "relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full transition-colors md:hidden",
          open ? "bg-foreground/10 text-foreground" : "text-muted-foreground hover:bg-card/10 hover:text-foreground",
        )}
      >
        <ScrollText className="size-4 shrink-0" aria-hidden="true" />
      </button>
    );
  }

  return (
    <button
      type="button"
      data-testid="dream-flow-rules-button"
      aria-expanded={open}
      title={label}
      aria-label={label}
      onClick={(event) => onToggle(event.currentTarget)}
      className={cn(
        "inline-flex h-7.5 shrink-0 items-center gap-1.5 rounded-lg border border-border/60 px-2.5 text-[12.5px] font-medium transition-colors",
        open
          ? "bg-muted text-foreground"
          : "bg-transparent text-muted-foreground hover:bg-muted hover:text-foreground",
      )}
    >
      <ScrollText className="size-3.5 shrink-0" aria-hidden="true" />
      <span>Rules</span>
    </button>
  );
}

const DREAM_RULES_PANEL_WIDTH = 440;
const DREAM_RULES_PANEL_EDGE = 12;

function dreamRulesPanelPlace(anchor: HTMLElement | null): CSSProperties | null {
  if (!anchor) return null;
  const box = anchor.getBoundingClientRect();
  const width = Math.min(DREAM_RULES_PANEL_WIDTH, window.innerWidth - 2 * DREAM_RULES_PANEL_EDGE);
  const left = Math.max(
    DREAM_RULES_PANEL_EDGE,
    Math.min(box.right - width, window.innerWidth - width - DREAM_RULES_PANEL_EDGE),
  );
  return { top: box.bottom + 8, left, width };
}

function defaultDreamRulesTemplate(language: "zh" | "en"): { readonly title: string; readonly body: string } {
  if (language === "zh") {
    return {
      title: "Memory Dream 规则",
      body: [
        "# Memory Dream 规则",
        "",
        "> 本页为本 Space 的自定义 Dream 规则，**叠加在 xMatrix 官方基础提示词之上**生效。官方基础提示词（含隐私、`restricted` 隔离与治理页保护等硬边界）由 xMatrix 统一维护更新，不可修改，也不可被本页覆盖。",
        "",
        "## 状态保留原则",
        "",
        "- 保留已确认且对后续工作仍有参考价值的结论、规范与当前真相；清理已被后续进展取代的发布中间状态和重复快照。",
        "",
        "## 发现冲突后的处理方式",
        "",
        "- 发现跨页或页内状态冲突时，按问题开设独立 Flow 核实或修复，并将核实后的长期结论写回对应 Memory 页面。",
      ].join("\n"),
    };
  }
  return {
    title: "Memory Dream Rules",
    body: [
      "# Memory Dream Rules",
      "",
      "> This page holds custom Memory Dream rules for this Space, **layered additively on top of xMatrix's official baseline prompt**. The official baseline prompt (including privacy, `restricted` page isolation, and governance guardrails) is managed and updated by xMatrix and cannot be edited or overridden here.",
      "",
      "## Retention Preferences",
      "",
      "- Keep durable decisions, specs, architecture facts, and current truth; prune superseded intermediate release states and duplicate snapshots.",
      "",
      "## Follow-up Preferences",
      "",
      "- When Dream detects a factual contradiction across pages, open a focused Flow to verify or fix it, then update the authoritative Memory page with the confirmed result.",
    ].join("\n"),
  };
}

/**
 * Anchored popover for the `Memory Dream` Flow header showing:
 * 1. The immutable, xMatrix-managed official baseline prompt (with read-only preview).
 * 2. The Space's additive custom Dream rules page (open, bind, create, or unlink).
 */
export function DreamRulesDialog({
  open,
  anchor,
  onClose,
  spaceId,
  token,
  language = "en",
  pages,
  onOpenPage,
  onPagesChanged,
}: {
  open: boolean;
  anchor: HTMLElement | null;
  onClose: () => void;
  spaceId: string;
  token: string;
  language?: "zh" | "en";
  pages: readonly PageSummary[];
  onOpenPage: (pageId: string) => void;
  onPagesChanged?: () => void;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<CSSProperties | null>(null);
  const [dream, setDream] = useState<SpaceDreamRead | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [baselineOpen, setBaselineOpen] = useState(false);

  const openPages = useMemo(
    () => pages.filter((page) => page.accessMode === "open"),
    [pages],
  );

  useLayoutEffect(() => {
    if (!open) return;
    const measure = () => setPlace(dreamRulesPanelPlace(anchor));
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [anchor, open]);

  useEffect(() => (open ? listenForOverlayDismissal((event) => {
    const where = event.target instanceof Node ? event.target : null;
    if (where && (panel.current?.contains(where) || anchor?.contains(where))) return;
    onClose();
  }, onClose) : undefined), [anchor, onClose, open]);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    void pageApi.dream(spaceId, token, controller.signal)
      .then((next) => {
        if (!controller.signal.aborted) setDream(next);
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(userErrorMessage(err, "That didn't work"));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [open, spaceId, token]);

  if (!open || typeof document === "undefined") return null;

  const isZh = language === "zh";
  const rulesPageId = dream?.rulesPageId ?? null;
  const rulesPageTitle = dream?.rulesPageTitle
    ?? openPages.find((page) => page.pageId === rulesPageId)?.title
    ?? null;
  const canManage = Boolean(dream?.canManageRules);
  const baselinePrompt = dream?.baselinePrompt ?? "";

  async function bindRulesPage(nextPageId: string | null) {
    setSaving(true);
    setError(null);
    try {
      const updated = await pageApi.setDreamRulesPage(spaceId, token, nextPageId);
      setDream(updated);
    } catch (err) {
      setError(userErrorMessage(err, "That didn't work"));
    } finally {
      setSaving(false);
    }
  }

  async function createAndBindRulesPage() {
    setSaving(true);
    setError(null);
    try {
      const template = defaultDreamRulesTemplate(language);
      const { page } = await pageApi.create(spaceId, token, {
        title: template.title,
        body: template.body,
        accessMode: "open",
      });
      const updated = await pageApi.setDreamRulesPage(spaceId, token, page.pageId);
      setDream(updated);
      onPagesChanged?.();
      onClose();
      onOpenPage(page.pageId);
    } catch (err) {
      setError(userErrorMessage(err, "That didn't work"));
    } finally {
      setSaving(false);
    }
  }

  return createPortal(
    <div
      ref={panel}
      className={cn("xmatrix-app fixed z-[var(--z-popover)]", !place && "invisible")}
      style={place ?? undefined}
    >
      <LiquidGlassCard
        role="dialog"
        aria-labelledby="dream-rules-title"
        data-testid="dream-rules-popover"
        className="app-dialog-panel origin-top-right animate-[app-search-panel-in_260ms_cubic-bezier(0.32,0.72,0,1)_both] motion-reduce:animate-none max-h-[calc(100dvh-6rem)] overflow-y-auto px-5 pb-4 pt-4 text-foreground"
      >
        <div className="flex items-center justify-between gap-2 pb-2">
          <h2 id="dream-rules-title" className="text-[14px] font-semibold">
            {isZh ? "Memory Dream 提示词与规则" : "Memory Dream prompt & rules"}
          </h2>
          {loading && <Loader2 className="size-3.5 animate-spin text-muted-foreground" aria-hidden="true" />}
        </div>

        {/* Layer 1: Read-only Official Baseline */}
        <section
          data-testid="dream-baseline-section"
          className="rounded-xl border border-border/60 bg-background/60 p-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[13px] font-semibold">
              <Lock className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span>{isZh ? "官方基础提示词" : "Official baseline prompt"}</span>
            </div>
            <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
              {isZh ? "不可修改 · 只读" : "Read-only"}
            </span>
          </div>
          <p className="mt-1.5 text-[12px] leading-relaxed text-muted-foreground">
            {isZh
              ? "由 xMatrix 统一维护并持续更新，包含安全、隐私（不触碰 restricted 页）与治理页保护边界，用户不可修改或关闭。"
              : "Managed and updated by xMatrix. This baseline prompt and its privacy, restricted-page isolation, and governance guardrails cannot be edited or disabled."}
          </p>
          {baselinePrompt && (
            <div className="mt-2">
              <button
                type="button"
                data-testid="dream-baseline-toggle"
                onClick={() => setBaselineOpen((current) => !current)}
                className="inline-flex items-center gap-1 text-[12px] font-medium text-foreground/80 hover:text-foreground"
              >
                {baselineOpen ? (
                  <ChevronUp className="size-3.5" aria-hidden="true" />
                ) : (
                  <ChevronDown className="size-3.5" aria-hidden="true" />
                )}
                <span>
                  {baselineOpen
                    ? (isZh ? "收起官方基础提示词" : "Hide official baseline")
                    : (isZh ? "查看官方基础提示词（只读）" : "View official baseline (read-only)")}
                </span>
              </button>
              {baselineOpen && (
                <pre
                  data-testid="dream-baseline-preview"
                  className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap rounded-lg border border-border/50 bg-muted/50 p-2.5 font-mono text-[11px] leading-relaxed text-foreground/85 select-text"
                >
                  {baselinePrompt}
                </pre>
              )}
            </div>
          )}
        </section>

        {/* Layer 2: Additive Space Custom Rules */}
        <section
          data-testid="dream-custom-rules-section"
          className="mt-3 rounded-xl border border-border/60 bg-background/60 p-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[13px] font-semibold">
              <FileText className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span>{isZh ? "Space 自定义规则" : "Space custom rules"}</span>
            </div>
            <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
              {isZh ? "追加生效" : "Layers on top"}
            </span>
          </div>
          <p className="mt-1.5 text-[12px] leading-relaxed text-muted-foreground">
            {isZh
              ? "通过绑定一篇开放（open）Memory 页面追加本 Space 的自定义规则；自定义规则叠加在官方基础提示词之上，但不可覆盖隐私与治理硬边界。"
              : "Add Space-specific preferences via an open Memory page. Custom rules layer on top of the official baseline and cannot override privacy or governance boundaries."}
          </p>

          {rulesPageId ? (
            <div className="mt-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2 rounded-lg border border-border/50 bg-muted/40 px-2.5 py-2">
                <span className="min-w-0 truncate text-[12.5px] font-medium">
                  {rulesPageTitle || (isZh ? "已关联规则页" : "Linked rules page")}
                </span>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    data-testid="dream-rules-open-page"
                    onClick={() => {
                      onClose();
                      onOpenPage(rulesPageId);
                    }}
                    className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[12px] font-medium text-foreground hover:bg-muted"
                  >
                    <ExternalLink className="size-3" aria-hidden="true" />
                    <span>{isZh ? "打开编辑" : "Open"}</span>
                  </button>
                  {canManage && (
                    <button
                      type="button"
                      data-testid="dream-rules-unlink"
                      disabled={saving}
                      onClick={() => void bindRulesPage(null)}
                      title={isZh ? "取消关联规则页" : "Unlink rules page"}
                      aria-label={isZh ? "取消关联规则页" : "Unlink rules page"}
                      className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
                    >
                      <Unlink2 className="size-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
              {canManage && openPages.length > 1 && (
                <label className="block">
                  <span className="sr-only">{isZh ? "切换关联的开放页面" : "Switch linked open page"}</span>
                  <select
                    aria-label={isZh ? "切换关联的开放页面" : "Switch linked open page"}
                    disabled={saving}
                    value={rulesPageId}
                    onChange={(event) => {
                      const nextId = event.target.value;
                      if (nextId && nextId !== rulesPageId) void bindRulesPage(nextId);
                    }}
                    className="h-8 w-full rounded-lg border border-border/60 bg-background px-2 text-[12px] text-foreground disabled:opacity-50"
                  >
                    {openPages.map((page) => (
                      <option key={page.pageId} value={page.pageId}>
                        {page.title || "Untitled"}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          ) : (
            <div className="mt-2.5 space-y-2">
              {canManage ? (
                <>
                  <button
                    type="button"
                    data-testid="dream-rules-create-page"
                    disabled={saving}
                    onClick={() => void createAndBindRulesPage()}
                    className={cn(
                      actionClass({ variant: "primary", size: "sm" }),
                      "h-8 w-full justify-center gap-1.5 text-[12.5px]",
                    )}
                  >
                    {saving ? (
                      <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <FilePlus2 className="size-3.5" aria-hidden="true" />
                    )}
                    <span>{isZh ? "创建并关联 Dream 规则页" : "Create & link Dream rules page"}</span>
                  </button>
                  {openPages.length > 0 && (
                    <label className="block">
                      <span className="sr-only">{isZh ? "或关联已有开放页面" : "Or link an existing open page"}</span>
                      <select
                        aria-label={isZh ? "或关联已有开放页面" : "Or link an existing open page"}
                        disabled={saving}
                        defaultValue=""
                        onChange={(event) => {
                          const nextId = event.target.value;
                          if (nextId) void bindRulesPage(nextId);
                        }}
                        className="h-8 w-full rounded-lg border border-border/60 bg-background px-2 text-[12px] text-foreground disabled:opacity-50"
                      >
                        <option value="">
                          {isZh ? "或关联一篇已有开放页面…" : "Or link an existing open page…"}
                        </option>
                        {openPages.map((page) => (
                          <option key={page.pageId} value={page.pageId}>
                            {page.title || "Untitled"}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </>
              ) : (
                <p className="text-[12px] text-muted-foreground">
                  {isZh
                    ? "仅 Space 管理员可绑定规则页；你也可以直接在本 Flow 对话中说明整理偏好。"
                    : "Only Space owners and admins can bind a custom rules page. You can still share preferences directly in this Flow."}
                </p>
              )}
            </div>
          )}
        </section>

        {error && (
          <p role="alert" className="mt-2.5 rounded-lg bg-destructive/10 px-2.5 py-1.5 text-[12px] text-destructive">
            {error}
          </p>
        )}
      </LiquidGlassCard>
    </div>,
    document.body,
  );
}
