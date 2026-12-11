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
  Check,
  ExternalLink,
  FilePlus2,
  FileText,
  Link2,
  Loader2,
  Lock,
  MoonStar,
  ScrollText,
  X,
} from "lucide-react";

import { channelHasActiveWorkingAgent } from "@/components/dashboard/flow-sidebar-model";
import { useRealtimeChannelValue } from "@/components/dashboard/realtime-channels";
import { listenForOverlayDismissal } from "@/components/dashboard/use-overlay-dismiss";
import { PaperPopover } from "@/components/ui/material-surfaces";
import { statusInkClass } from "@/components/ui/status-tone";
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
            : "text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground",
        )}
      >
        {running ? (
          <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden="true" />
        ) : (
          <MoonStar className="size-4 shrink-0" aria-hidden="true" />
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
        "relative inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border-0 px-2 text-xs font-medium whitespace-nowrap [box-shadow:none] [backdrop-filter:none] transition-colors",
        running
          ? "bg-[color-mix(in_oklch,var(--app-wood-panel-base,oklch(0.83_0.07_76))_24%,var(--app-panel-paper,oklch(0.976_0.005_85)))] text-foreground disabled:pointer-events-none"
          : "bg-transparent text-muted-foreground hover:bg-muted hover:text-foreground",
      )}
    >
      {running ? (
        <Loader2 className="size-3.5 shrink-0 animate-spin" aria-hidden="true" />
      ) : (
        <MoonStar className="size-4 shrink-0" aria-hidden="true" />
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
          "app-mobile-dream-button relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full transition-colors md:hidden",
          open
            ? "[--mobile-bar-btn-bg:color-mix(in_oklch,var(--foreground)_10%,transparent)] bg-foreground/10 text-foreground"
            : "text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground",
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
        "relative inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border-0 px-2 text-xs font-medium whitespace-nowrap [box-shadow:none] [backdrop-filter:none] transition-colors",
        open
          ? "bg-muted text-foreground"
          : "bg-transparent text-muted-foreground hover:bg-muted hover:text-foreground",
      )}
    >
      <ScrollText className="size-4 shrink-0" aria-hidden="true" />
      <span>Rules</span>
    </button>
  );
}

const DREAM_RULES_PANEL_WIDTH = 400;
const DREAM_RULES_PANEL_EDGE = 12;

const DREAM_PAPER_PRIMARY_BUTTON =
  "inline-flex h-7 shrink-0 items-center justify-center gap-1.5 rounded-[7px] border-0! [box-shadow:none]! backdrop-blur-none! before:content-none! after:content-none! bg-[var(--app-panel-ink,var(--foreground))]! px-2.5 text-[12px] font-semibold text-[var(--app-panel-paper,var(--background))]! transition-opacity hover:opacity-85 disabled:pointer-events-none disabled:opacity-45";

const DREAM_PAPER_SECONDARY_BUTTON =
  "inline-flex h-7 shrink-0 items-center justify-center gap-1.5 rounded-[7px] border-0! [box-shadow:none]! backdrop-blur-none! before:content-none! after:content-none! bg-foreground/[0.07]! px-2.5 text-[12px] font-semibold text-foreground! transition-colors hover:bg-foreground/[0.12]! disabled:pointer-events-none disabled:opacity-45";

const DREAM_PAPER_QUIET_ICON =
  "inline-flex size-7 shrink-0 items-center justify-center rounded-[7px] border-0! [box-shadow:none]! backdrop-blur-none! before:content-none! after:content-none! bg-transparent! text-muted-foreground transition-colors hover:bg-foreground/[0.07]! hover:text-foreground disabled:pointer-events-none disabled:opacity-45";

function DreamPaperRow({
  icon: Icon,
  title,
  detail,
  children,
}: {
  icon: typeof Lock;
  title: string;
  detail: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-2.5 py-2">
      <span
        aria-hidden="true"
        className="flex size-7 shrink-0 items-center justify-center rounded-full bg-foreground/[0.06] text-foreground/80"
      >
        <Icon className="size-3.5" />
      </span>
      <span className="min-w-0 flex-1 leading-tight">
        <span className="block truncate text-[13px] font-semibold text-foreground">{title}</span>
        <span className="mt-0.5 block text-[11.5px] leading-snug text-muted-foreground">{detail}</span>
      </span>
      {children}
    </div>
  );
}

function dreamRulesPanelPlace(anchor: HTMLElement | null): CSSProperties | null {
  if (!anchor) return null;
  const box = anchor.getBoundingClientRect();
  const width = Math.min(DREAM_RULES_PANEL_WIDTH, window.innerWidth - 2 * DREAM_RULES_PANEL_EDGE);
  const left = Math.max(
    DREAM_RULES_PANEL_EDGE,
    Math.min(box.right - width, window.innerWidth - width - DREAM_RULES_PANEL_EDGE),
  );
  return { top: box.bottom + 8, left, width, background: "transparent" };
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
 * Anchored flat paper popover (`PaperPopover`) for the `Memory Dream` Flow
 * header: zero Liquid Glass, zero backdrop blur, zero drop shadows, zero nested
 * cards, and an in-flow flat page picker (no native `<select>`).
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
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState("");

  const openPages = useMemo(
    () => pages.filter((page) => page.accessMode === "open"),
    [pages],
  );

  const filteredPages = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    if (!q) return openPages;
    return openPages.filter((page) => (page.title || "Untitled").toLowerCase().includes(q));
  }, [openPages, pickerQuery]);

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
    if (!open) {
      setPickerOpen(false);
      setPickerQuery("");
      return;
    }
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
  const canPickExisting = canManage && (rulesPageId ? openPages.length > 1 : openPages.length > 0);

  async function bindRulesPage(nextPageId: string | null) {
    setSaving(true);
    setError(null);
    try {
      const updated = await pageApi.setDreamRulesPage(spaceId, token, nextPageId);
      setDream(updated);
      setPickerOpen(false);
      setPickerQuery("");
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
      <PaperPopover
        role="dialog"
        aria-labelledby="dream-rules-title"
        data-testid="dream-rules-popover"
        className="max-h-[calc(100dvh-6rem)] overflow-y-auto px-4 py-3.5 text-foreground"
      >
        <h2 id="dream-rules-title" className="sr-only">
          {isZh ? "Memory Dream 提示词与规则" : "Memory Dream prompt & rules"}
        </h2>

        {/* Layer 1: Read-only Official Baseline */}
        <div data-testid="dream-baseline-section">
          <p className="pb-0.5 text-[11px] font-semibold text-muted-foreground">
            {isZh ? "基础提示词" : "Baseline prompt"}
          </p>
          <DreamPaperRow
            icon={Lock}
            title={isZh ? "官方基础提示词" : "Official baseline"}
            detail={isZh
              ? "xMatrix 维护，只读，含隐私与治理硬边界。"
              : "Managed by xMatrix. Read-only privacy & governance guardrails."}
          >
            {baselinePrompt ? (
              <button
                type="button"
                data-testid="dream-baseline-toggle"
                aria-expanded={baselineOpen}
                className={DREAM_PAPER_SECONDARY_BUTTON}
                onClick={() => setBaselineOpen((current) => !current)}
              >
                {baselineOpen ? (isZh ? "收起" : "Hide") : (isZh ? "查看" : "View")}
              </button>
            ) : loading ? (
              <span className="shrink-0 text-[11.5px] text-muted-foreground">
                {isZh ? "加载中…" : "Loading…"}
              </span>
            ) : null}
          </DreamPaperRow>
          {baselineOpen && baselinePrompt && (
            <div className="mb-1 pl-[38px]">
              <pre
                data-testid="dream-baseline-preview"
                className="max-h-56 overflow-auto whitespace-pre-wrap rounded-[8px] bg-foreground/[0.045] p-2.5 font-mono text-[11px] leading-relaxed text-foreground/85 select-text"
              >
                {baselinePrompt}
              </pre>
            </div>
          )}
        </div>

        <div className="my-2 h-px bg-foreground/[0.08]" role="separator" />

        {/* Layer 2: Additive Space Custom Rules */}
        <div data-testid="dream-custom-rules-section">
          <p className="pb-0.5 text-[11px] font-semibold text-muted-foreground">
            {isZh ? "Space 自定义规则" : "Space custom rules"}
          </p>

          {loading && !dream ? (
            <DreamPaperRow
              icon={FileText}
              title={isZh ? "自定义规则页" : "Custom rules page"}
              detail={isZh ? "加载中…" : "Loading…"}
            />
          ) : rulesPageId ? (
            <DreamPaperRow
              icon={FileText}
              title={rulesPageTitle || (isZh ? "已关联规则页" : "Linked rules page")}
              detail={isZh
                ? "叠加在基础提示词之上生效。"
                : "Layers on top of the official baseline."}
            >
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  data-testid="dream-rules-open-page"
                  className={DREAM_PAPER_SECONDARY_BUTTON}
                  onClick={() => {
                    onClose();
                    onOpenPage(rulesPageId);
                  }}
                >
                  <ExternalLink className="size-3 shrink-0" aria-hidden="true" />
                  <span>{isZh ? "打开" : "Open"}</span>
                </button>
                {canManage && (
                  <button
                    type="button"
                    data-testid="dream-rules-unlink"
                    disabled={saving}
                    onClick={() => void bindRulesPage(null)}
                    title={isZh ? "取消关联规则页" : "Unlink rules page"}
                    aria-label={isZh ? "取消关联规则页" : "Unlink rules page"}
                    className={DREAM_PAPER_QUIET_ICON}
                  >
                    <X className="size-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </DreamPaperRow>
          ) : (
            <DreamPaperRow
              icon={FileText}
              title={isZh ? "尚未关联规则页" : "No custom rules page"}
              detail={canManage
                ? (isZh
                  ? "叠加在基础提示词之上，仅限开放页。"
                  : "Add Space rules via an open page.")
                : (isZh
                  ? "仅管理员可绑定，也可在对话中说明偏好。"
                  : "Only Space admins can link one; share preferences here.")}
            >
              {canManage && (
                <button
                  type="button"
                  disabled={saving}
                  data-testid="dream-rules-create-page"
                  className={DREAM_PAPER_PRIMARY_BUTTON}
                  onClick={() => void createAndBindRulesPage()}
                >
                  <FilePlus2 className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>{saving ? (isZh ? "创建中…" : "Creating…") : (isZh ? "创建" : "Create")}</span>
                </button>
              )}
            </DreamPaperRow>
          )}

          {canPickExisting && (
            <div className="flex flex-col gap-1.5 pl-[38px]">
              {!pickerOpen ? (
                <button
                  type="button"
                  data-testid="dream-rules-pick-page-toggle"
                  disabled={saving}
                  onClick={() => {
                    setPickerQuery("");
                    setPickerOpen(true);
                  }}
                  className="flex h-7 items-center gap-1.5 border-0! [box-shadow:none]! bg-transparent! text-[12.5px] font-medium text-muted-foreground transition-colors hover:text-foreground disabled:opacity-45"
                >
                  <Link2 className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {rulesPageId
                      ? (isZh ? "切换关联页面" : "Switch linked page")
                      : (isZh ? "关联已有开放页面" : "Link an existing open page")}
                  </span>
                </button>
              ) : (
                <div data-testid="dream-rules-page-picker" className="flex flex-col gap-1">
                  <div className="flex items-center gap-1">
                    {openPages.length > 5 ? (
                      <input
                        type="text"
                        autoFocus
                        value={pickerQuery}
                        onChange={(event) => setPickerQuery(event.target.value)}
                        placeholder={isZh ? "筛选开放页面…" : "Filter open pages…"}
                        aria-label={isZh ? "筛选开放页面" : "Filter open pages"}
                        className="h-7 min-w-0 flex-1 rounded-[7px] border-0! [box-shadow:none]! backdrop-blur-none! bg-foreground/[0.06]! px-2.5 text-[12.5px] text-foreground placeholder:text-muted-foreground outline-none focus:bg-foreground/[0.09]!"
                      />
                    ) : (
                      <span className="min-w-0 flex-1 text-[11.5px] font-medium text-muted-foreground">
                        {isZh ? "选择一篇开放页面" : "Choose an open page"}
                      </span>
                    )}
                    <button
                      type="button"
                      aria-label={isZh ? "取消选择" : "Cancel"}
                      onClick={() => {
                        setPickerOpen(false);
                        setPickerQuery("");
                      }}
                      className={DREAM_PAPER_QUIET_ICON}
                    >
                      <X className="size-3.5" aria-hidden="true" />
                    </button>
                  </div>
                  <div
                    role="listbox"
                    aria-label={isZh ? "选择开放页面" : "Choose an open page"}
                    className="flex max-h-44 flex-col overflow-y-auto"
                  >
                    {filteredPages.length > 0 ? filteredPages.map((page) => {
                      const isSelected = page.pageId === rulesPageId;
                      return (
                        <button
                          key={page.pageId}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          disabled={saving}
                          data-testid={`dream-rules-page-option-${page.pageId}`}
                          onClick={() => {
                            if (isSelected) {
                              setPickerOpen(false);
                              return;
                            }
                            void bindRulesPage(page.pageId);
                          }}
                          className={cn(
                            "-mx-2 flex h-7.5 shrink-0 items-center gap-2 rounded-[6px] border-0! [box-shadow:none]! bg-transparent! px-2 text-left text-[12.5px] transition-colors hover:bg-foreground/[0.06]! disabled:opacity-45",
                            isSelected && "font-semibold text-foreground",
                          )}
                        >
                          <span className="min-w-0 flex-1 truncate">{page.title || "Untitled"}</span>
                          {isSelected && <Check className="size-3.5 shrink-0 text-foreground" aria-hidden="true" />}
                        </button>
                      );
                    }) : (
                      <p className="py-1 text-[11.5px] text-muted-foreground">
                        {isZh ? "没有匹配的开放页面" : "No matching open pages"}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {error && (
          <p role="alert" className={cn("mt-1.5 pl-[38px] text-[11.5px] leading-snug", statusInkClass("alert"))}>
            {error}
          </p>
        )}
      </PaperPopover>
    </div>,
    document.body,
  );
}
