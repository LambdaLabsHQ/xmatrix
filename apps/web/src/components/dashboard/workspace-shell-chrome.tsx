"use client";
import {
  faceInitials,
  type ChannelMemberPresence,
  type ChannelSnapshot,
  type HumanProfile,
  type LiveChannel,
  type ObservabilityEvent,
  type SerializedAgentInstance,
  type SerializedSpace,
} from "@xmatrix/protocol";
import {
  ArrowUp,
  BookText,
  Building,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleArrowUp,
  CircleHelp,
  Download,
  FileText,
  Hash,
  History as HistoryIcon,
  Layers,
  Loader2,
  Lock,
  LogOut,
  MessageSquareText,
  MoreHorizontal,
  PlugZap,
  Plus,
  Settings,
  Share,
  Shield,
  SquareArrowOutUpRight,
  Star,
  Trash2,
  Users,
  Waves,
} from "lucide-react";
import {
  memo,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import {
  CenteredDialogShell,
  DialogButton,
  DialogInset,
  DialogPanelFooter,
  DialogPanelHeader,
} from "@/components/dashboard/centered-dialog-shell";
import { absoluteChannelUrl, channelTitle } from "@/components/dashboard/channel-links";
import { Face } from "@/components/dashboard/face";
import { DocumentHeaderFrame, DocumentInlineTitle } from "@/components/document/document-header";
import {
  DreamFlowRulesButton,
  DreamFlowRunButton,
  isSpaceDreamChannel,
} from "@/components/pages/page-overview-dream";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import { useDecorationAnimationGroup } from "@/components/ui/decoration-animation";
import type { LiquidGlassMaterial } from "@/components/ui/liquid-glass-material";
import { LiquidGlassCard, LiquidGlassPill, PaperPopover, WoodPanel } from "@/components/ui/material-surfaces";
import { SearchGlyph } from "@/components/ui/search-glyph";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { statusInkClass } from "@/components/ui/status-tone";
import { CodexVoiceControl } from "@/components/voice/codex-voice-control";
import { DocAiControl } from "@/components/doc-ai/doc-ai-control";
import type { DesktopUpdateStatus } from "@/lib/desktop/bridge";
import { cn } from "@/lib/utils";
import { channelAgentAttentionCount } from "./agent-work-view";
import { buildMobileCollaboratorSummary } from "./channel-collaborators-model";
import { useGlobalSearchClearance } from "./global-search-clearance";
import type { CreateAction } from "./list-create";
import { useRealtimeChannel, useRealtimeChannelValue } from "./realtime-channels";
import { CHANNEL_HEADER_BAR_CLASS_NAME } from "./row-frames";
import { StarAsk, openRepositoryToStar, useStarPrompt } from "./star-prompt";
import { BetaTag } from "./status-tag";
import type { SpaceChannelCatalog } from "./use-channel-catalog-paging";
import { useMobileSearchGlassReveal } from "./use-mobile-search-glass";
import { listenForOverlayDismissal } from "./use-overlay-dismiss";
import { useSystemBackDismiss } from "./use-system-back";
import { agentInstanceDisplayName, agentInstanceDisplayStatus } from "./workspace-composer-dialogs";
import { WorkspaceHistoryNav } from "./workspace-nav-controls";
import {
  COUNT_CHIP_MATERIAL_CLASS,
  MOBILE_SPACE_OPTION_CLASS,
  MOBILE_SPACE_SHEET_CLASS,
  MOBILE_SPACE_SHEET_GRABBER_CLASS,
  MOBILE_SPACE_SHEET_HEADER_CLASS,
} from "./workspace-shell-constants";
import {
  type ChannelCreateMode,
  copyTextToClipboard,
  useIsMobileViewport,
} from "./workspace-shell-helpers";
import type { ChannelAgentAvatarItem } from "./workspace-shell-message-model";
import {
  DOCK_TAB_VIEWS,
  MORE_TAB_VIEWS,
  isFleetView,
  mobileBackState,
  viewLabels,
  type AppView,
} from "./workspace-shell-navigation";
import {
  channelOnlineAgentAvatarItems,
  formatMember,
  memberPresence,
  spaceRoleFor,
} from "./workspace-shell-recovered";
import { normalizeChannelSearchText } from "./workspace-shell-search-model";

export type { WorkspaceSearchResult } from "./workspace-shell-search-model";
export type { ChannelAgentAvatarItem } from "./workspace-shell-message-model";

const SEARCH_COLLAPSE_COLS_CLASS = (searching: boolean) => cn(
  "grid min-w-0 transition-[grid-template-columns,opacity] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
  searching ? "grid-cols-[0fr] opacity-0 duration-[360ms]" : "grid-cols-[1fr] opacity-100 duration-[320ms]",
);

const MOBILE_TOPBAR_ACTION_BTN =
  "relative z-10 flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-card/10 hover:text-foreground";
const CHANNEL_HEADER_ACTION_BTN =
  "relative flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground";

export const WorkspaceRail = memo(function WorkspaceRail({
  activeView,
  profile,
  platformAdmin,
  onChangeView,
  onOpenProfile,
  onLogout,
  onReportIssue,
  pendingJoinRequestCount,
  statusLive,
  updateControl,
}: {
  activeView: AppView;
  profile: HumanProfile;
  platformAdmin?: boolean;
  onChangeView: (view: AppView) => void;
  onOpenProfile: () => void;
  onLogout: () => void;
  onReportIssue?: () => void;
  pendingJoinRequestCount?: number;
  statusLive?: boolean;
  updateControl?: ReactNode;
}) {
  const inWorkspace = activeView === "messages" || activeView === "pages";
  const lastWorkspaceViewRef = useRef<"messages" | "pages">(activeView === "pages" ? "pages" : "messages");
  useEffect(() => {
    if (activeView === "messages" || activeView === "pages") lastWorkspaceViewRef.current = activeView;
  }, [activeView]);

  const navItems: Array<{
    key: string;
    active: boolean;
    icon: React.ComponentType<{ className?: string }>;
    label: string;
    badge?: number;
    onClick: () => void;
  }> = [
    {
      key: "workspace",
      active: inWorkspace,
      icon: FileText,
      label: "Workspace",
      onClick: () => onChangeView(inWorkspace ? activeView : lastWorkspaceViewRef.current),
    },
    {
      key: "status",
      active: isFleetView(activeView),
      icon: statusLive ? StatusPulseIconLive : StatusPulseIcon,
      label: "Agents",
      onClick: () => onChangeView("status"),
    },
    {
      key: "apps",
      active: activeView === "apps",
      icon: PlugZap,
      label: "App",
      onClick: () => onChangeView("apps"),
    },
    {
      key: "import",
      active: activeView === "import",
      icon: Download,
      label: "Import",
      onClick: () => onChangeView("import"),
    },
    {
      key: "team",
      active: activeView === "team",
      icon: Users,
      label: "Team",
      badge: pendingJoinRequestCount,
      onClick: () => onChangeView("team"),
    },
    {
      key: "settings",
      active: activeView === "settings",
      icon: Settings,
      label: "Settings",
      onClick: () => onChangeView("settings"),
    },
    ...(platformAdmin ? [{
      key: "admin",
      active: activeView === "admin",
      icon: Shield,
      label: "Platform admin",
      onClick: () => onChangeView("admin"),
    }] : []),
  ];

  return (
    <aside className="app-rail relative isolate hidden w-16 shrink-0 flex-col items-center bg-sidebar py-3 text-foreground md:flex">
      <button
        type="button"
        title="Your profile"
        aria-label="Your profile"
        aria-current={activeView === "profile" ? "page" : undefined}
        onClick={onOpenProfile}
        className="flex size-11 items-center justify-center rounded-full"
      >
        <Face
          of={{ kind: "user", id: profile.userId, name: profile.displayName }}
          size="md"
          showKindBadge={false}
          glass
          className="app-rail-user-avatar"
        />
      </button>
      <BetaTag className="mt-2" />
      <div className="mt-5 flex flex-1 flex-col items-center gap-2">
        {navItems.map(({ key, ...item }) => <RailButton key={key} {...item} />)}
      </div>
      <div className="flex flex-col items-center gap-2">
        {updateControl}
        <HelpRailMenu onReportIssue={onReportIssue} />
        <RailButton icon={LogOut} label="Sign out" onClick={onLogout} />
      </div>
    </aside>
  );
});

type StarAskPlace = { left: number; bottom: number; width: number };
const STAR_ASK_WIDTH = 288;
const STAR_ASK_GLASS: LiquidGlassMaterial = { veil: "oklch(0.985 0.004 85 / 0.6)" };

function listColumn(): DOMRect | null {
  for (const node of document.querySelectorAll(".app-sidebar, .app-tool-list")) {
    const rect = node.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) return rect;
  }
  return null;
}

function starAskPlace(anchor: DOMRect): StarAskPlace {
  const list = listColumn();
  if (!list) return { left: anchor.right + 8, bottom: Math.max(12, window.innerHeight - anchor.bottom), width: STAR_ASK_WIDTH };
  const width = Math.min(STAR_ASK_WIDTH, list.width - 24);
  return { left: Math.round(list.left + (list.width - width) / 2), bottom: 16, width };
}

function HelpRailMenu({ onReportIssue }: { onReportIssue?: () => void }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; bottom: number } | null>(null);
  const anchorRef = useRef<HTMLSpanElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const starPrompt = useStarPrompt();
  const isMobile = useIsMobileViewport();
  const [askPlace, setAskPlace] = useState<StarAskPlace | null>(null);
  const star = () => {
    starPrompt.settle();
    openRepositoryToStar();
  };

  useLayoutEffect(() => {
    if (!open) return;
    const rect = anchorRef.current?.getBoundingClientRect();
    if (rect) setPos({ left: rect.right + 8, bottom: Math.max(12, window.innerHeight - rect.bottom) });
  }, [open]);

  useLayoutEffect(() => {
    if (!starPrompt.asking || isMobile) return;
    const place = () => {
      const anchor = anchorRef.current?.getBoundingClientRect();
      if (anchor) setAskPlace(starAskPlace(anchor));
    };
    const observer = new ResizeObserver(place);
    const watchLists = () => {
      for (const list of document.querySelectorAll(".app-sidebar, .app-tool-list")) observer.observe(list);
    };
    place();
    watchLists();
    observer.observe(document.documentElement);
    const panel = document.querySelector(".app-main");
    const swapped = new MutationObserver(() => {
      watchLists();
      place();
    });
    if (panel) swapped.observe(panel, { childList: true });
    return () => {
      observer.disconnect();
      swapped.disconnect();
    };
  }, [starPrompt.asking, isMobile]);

  useEffect(() => {
    if (!open) return;
    return listenForOverlayDismissal((event) => {
      const target = event.target instanceof Node ? event.target : null;
      if (target && (anchorRef.current?.contains(target) || menuRef.current?.contains(target))) return;
      setOpen(false);
    }, () => setOpen(false));
  }, [open]);

  const menuItems = [
    { key: "docs", icon: BookText, label: "Documentation", action: () => window.open("/docs", "_blank") },
    ...(onReportIssue ? [{
      key: "issue",
      icon: MessageSquareText,
      label: "Report an issue",
      action: onReportIssue,
    }] : []),
    { key: "star", icon: Star, label: "Star on GitHub", action: star },
  ];
  const itemClassName = "flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm font-medium text-popover-foreground hover:bg-muted";

  return (
    <span ref={anchorRef} className="flex">
      <RailButton active={open} icon={CircleHelp} label="Help" onClick={() => setOpen((next) => !next)} />
      {open && pos && typeof document !== "undefined" && createPortal(
        <div
          ref={menuRef}
          className="xmatrix-app fixed z-[var(--z-popover)] bg-transparent! p-0!"
          style={{ left: pos.left, bottom: pos.bottom }}
        >
          <PaperPopover
            role="menu"
            aria-label="Help"
            className="app-rail-help-menu w-52 p-1.5!"
          >
            {menuItems.map(({ key, icon: Icon, label, action }) => (
              <button
                key={key}
                type="button"
                role="menuitem"
                className={itemClassName}
                onClick={() => {
                  setOpen(false);
                  action();
                }}
              >
                <Icon className="size-4 shrink-0 text-muted-foreground" />
                <span>{label}</span>
              </button>
            ))}
          </PaperPopover>
        </div>,
        document.body,
      )}
      {starPrompt.asking && !isMobile && !open && askPlace && typeof document !== "undefined" && createPortal(
        <div className="xmatrix-app fixed z-[var(--z-popover)]" style={{ ...askPlace, background: "transparent" }}>
          <LiquidGlassCard
            as="aside"
            aria-labelledby="star-ask-title"
            material={STAR_ASK_GLASS}
            className="px-4 pt-3.5 pb-3.5 text-foreground"
          >
            <StarAsk onStar={star} onLater={starPrompt.putOff} />
          </LiquidGlassCard>
        </div>,
        document.body,
      )}
    </span>
  );
}

/** The phone's +, a wood plank just above the web or native tab bar, on a dock tab's own screen only. */
export const CreateFab = memo(function CreateFab({ action }: { action: CreateAction | null }) {
  if (!action) return null;
  return (
    <WoodPanel
      as="button"
      type="button"
      title={action.label}
      aria-label={action.label}
      disabled={action.disabled}
      onClick={action.onCreate}
      className="app-mobile-create-fab inline-flex items-center justify-center disabled:opacity-40 md:hidden"
    >
      <Plus className="size-6" />
    </WoodPanel>
  );
});

export const MobileTabDock = memo(function MobileTabDock({
  activeView,
  hidden,
  disabled,
  statusLive,
  onChangeView,
}: {
  activeView: AppView;
  hidden?: boolean;
  disabled?: boolean;
  statusLive?: boolean;
  onChangeView: (view: AppView) => void;
}) {
  if (hidden) return null;
  const items: Array<{ view: AppView; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { view: "messages", label: "Flow", icon: Waves },
    { view: "pages", label: "Memory", icon: Layers },
    { view: "status", label: "Agents", icon: statusLive ? StatusPulseIconLive : StatusPulseIcon },
    { view: "more", label: "More", icon: MoreHorizontal },
  ];

  return (
    <LiquidGlassPill
      as="nav"
      fill
      className="app-mobile-tab-dock app-material-liquid-pill inline-flex md:hidden"
      style={{ "--app-mobile-tab-count": items.length } as CSSProperties}
      aria-label="Primary"
    >
      {items.map(({ view, label, icon: Icon }) => {
        const active = view === "more"
          ? MORE_TAB_VIEWS.includes(activeView)
          : view === "status"
            ? isFleetView(activeView)
            : activeView === view;
        return (
          <button
            key={view}
            type="button"
            aria-label={label}
            disabled={disabled}
            aria-current={active ? "page" : undefined}
            className={cn("app-mobile-tab-button", active && "app-channel-row app-channel-row-active app-mobile-tab-button-active")}
            onClick={() => onChangeView(view)}
          >
            <Icon className="size-5" />
            <span>{label}</span>
          </button>
        );
      })}
    </LiquidGlassPill>
  );
});

/** Global top-right control cluster for destinations without a conversation header. */
export function GlobalSearchBar({
  searching,
  onOpenSearch,
  spaceId,
  showVoice = false,
}: {
  searching: boolean;
  onOpenSearch: () => void;
  spaceId?: string | null;
  showVoice?: boolean;
}) {
  const shortcut = typeof navigator !== "undefined" && /Mac|iP(hone|ad)/.test(navigator.platform) ? "⌘F" : "Ctrl+F";
  const barRef = useRef<HTMLDivElement | null>(null);
  useGlobalSearchClearance(barRef);
  return (
    <div ref={barRef} className="app-global-bar hidden items-center gap-1 md:flex">
      {showVoice && spaceId && !searching && (
        <div className="pointer-events-auto [-webkit-app-region:no-drag]">
          <CodexVoiceControl spaceId={spaceId} />
        </div>
      )}
      <button
        type="button"
        title={`Search (${shortcut})`}
        aria-label="Search"
        onClick={onOpenSearch}
        data-search-anchor=""
        className={cn(
          "app-global-search flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground",
          searching && "invisible",
        )}
      >
        <SearchGlyph className="size-4" />
      </button>
    </div>
  );
}

const STATUS_PULSE_PATH = "M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2";
const STATUS_PULSE_MASK = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="${STATUS_PULSE_PATH}" fill="none" stroke="black" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`)}")`;

function createStatusPulseEffects(element: HTMLElement): readonly KeyframeEffect[] {
  const sweep = element.querySelector<HTMLElement>(".app-status-pulse-sweep");
  return sweep
    ? [new KeyframeEffect(sweep, [{ transform: "translateX(0)" }, { transform: "translateX(58.333333%)" }], {
      duration: 2000,
      iterations: Infinity,
      easing: "linear",
    })]
    : [];
}

/** Status: a pulse line; sweeps while an Agent in the Space is working. */
export function StatusPulseIcon({ className, live = false }: { className?: string; live?: boolean }) {
  const animationRef = useDecorationAnimationGroup(createStatusPulseEffects, live);
  return (
    <span
      ref={animationRef}
      className={cn(
        "app-status-pulse group/pulse relative inline-block flex-none align-middle [mask-size:100%_100%] [mask-repeat:no-repeat] [-webkit-mask-size:100%_100%] [-webkit-mask-repeat:no-repeat] before:content-[''] before:absolute before:inset-0 before:bg-current data-[live]:before:hidden motion-reduce:data-[live]:before:block",
        className,
      )}
      data-live={live || undefined}
      style={{ maskImage: STATUS_PULSE_MASK, WebkitMaskImage: STATUS_PULSE_MASK }}
      aria-hidden="true"
    >
      <span className="app-status-pulse-sweep hidden group-data-[live]/pulse:block group-data-[live]/pulse:absolute group-data-[live]/pulse:inset-y-0 group-data-[live]/pulse:left-[-140%] group-data-[live]/pulse:w-[240%] group-data-[live]/pulse:[background:linear-gradient(to_right,currentColor_0%_46.666667%,transparent_46.666667%_53.333333%,currentColor_53.333333%_100%)] group-data-[live]/pulse:translate-x-0 motion-reduce:group-data-[live]/pulse:hidden motion-reduce:group-data-[live]/pulse:animate-none" />
    </span>
  );
}

function StatusPulseIconLive({ className }: { className?: string }) {
  return <StatusPulseIcon className={className} live />;
}

export function RailButton({
  active,
  icon: Icon,
  label,
  badge,
  disabled,
  className,
  onClick,
}: {
  active?: boolean;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  badge?: number;
  disabled?: boolean;
  className?: string;
  onClick?: () => void;
}) {
  return (
    <span className="relative flex size-10 shrink-0 self-center">
      <LiquidGlassPill
        as="button"
        enabled={active === true}
        title={badge ? `${label} (${badge})` : label}
        aria-label={label}
        disabled={disabled}
        onClick={onClick}
        className={cn(
          "relative flex size-10 items-center justify-center rounded-full text-muted-foreground transition hover:bg-white/[0.16] hover:text-foreground disabled:cursor-default",
          active && "text-foreground hover:text-foreground",
          className,
        )}
      >
        <Icon className="size-5" />
      </LiquidGlassPill>
      {badge ? (
        <span className="pointer-events-none absolute -right-0.5 -top-0.5 flex min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-black leading-4 text-destructive-foreground">
          {badge > 99 ? "99+" : badge}
        </span>
      ) : null}
    </span>
  );
}

export function TopWorkspaceBar({
  page = null,
  onClosePage,
  composing = false,
  onCloseComposing,
  draftTitle,
  draftMode = "open",
  draftModeDisabled = false,
  onToggleDraftMode,
  channel,
  hasConversationHead = false,
  spaces,
  currentSpaceId,
  currentUserId,
  view,
  onBack,
  onOpenMore,
  onOpenSearch,
  onShareChannel,
  onOpenChannelCollaborators,
  onOpenChannelDetails,
  onSelectSpace,
  onClosePageConversation,
  showVoice = false,
  onRunSpaceDream,
  dreamTriggering = false,
  dreamRulesOpen = false,
  onToggleDreamRules,
  searching = false,
  ghost,
  companion,
  forceMobile = false,
}: {
  companion?: CompanionBar;
  ghost?: "app-list-transition-target" | "app-dock-tab-slide-outgoing";
  page?: { id?: string; title: string; back?: string } | null;
  onClosePage?: () => void;
  onClosePageConversation?: () => void;
  showVoice?: boolean;
  onRunSpaceDream?: () => void;
  dreamTriggering?: boolean;
  dreamRulesOpen?: boolean;
  onToggleDreamRules?: (anchor: HTMLElement) => void;
  composing?: boolean;
  onCloseComposing?: () => void;
  draftTitle?: string;
  draftMode?: "open" | "closed";
  draftModeDisabled?: boolean;
  onToggleDraftMode?: () => void;
  channel: ChannelSnapshot | null;
  hasConversationHead?: boolean;
  spaces: SerializedSpace[];
  currentSpaceId: string | null;
  currentUserId?: string;
  view: AppView;
  onBack: () => void;
  onOpenMore: () => void;
  onOpenSearch?: () => void;
  onShareChannel?: () => void | Promise<void>;
  onOpenChannelCollaborators?: () => void;
  onOpenChannelDetails?: () => void;
  onSelectSpace: (spaceId: string) => void;
  searching?: boolean;
  forceMobile?: boolean;
}) {
  const [spaceMenuOpen, setSpaceMenuOpen] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [mobileToast, setMobileToast] = useState<string | null>(null);
  const mobileToastTimerRef = useRef<number | null>(null);
  const headerRef = useRef<HTMLElement | null>(null);

  const showMobileToast = (text: string) => {
    setMobileToast(text);
    if (mobileToastTimerRef.current !== null) window.clearTimeout(mobileToastTimerRef.current);
    mobileToastTimerRef.current = window.setTimeout(() => {
      mobileToastTimerRef.current = null;
      setMobileToast(null);
    }, 1600);
  };
  useEffect(() => () => {
    if (mobileToastTimerRef.current !== null) window.clearTimeout(mobileToastTimerRef.current);
  }, []);

  const draftModeLabel = draftMode === "closed"
    ? "Closed: only people you add can see it"
    : "Open: everyone in the Space can see it";
  const { conversationOverPage, pageOpen, composingOpen, conversationOpen, showBack } = mobileBackState(view, {
    channel: Boolean(channel),
    page: Boolean(page),
    composing,
    conversationOverPage: Boolean(onClosePageConversation),
  });
  const showMoreBack = view !== "messages" && view !== "more" && MORE_TAB_VIEWS.includes(view);
  const mobileAgentAttention = useRealtimeChannelValue(channel, channelAgentAttentionCount);
  const liveMobileChannel = useRealtimeChannel(
    channel,
    channel?.id ?? "",
    undefined,
    Boolean(conversationOpen && channel && onOpenChannelCollaborators && !companion),
  );
  const currentSpace = currentSpaceId ? spaces.find((space) => space.id === currentSpaceId) || null : null;
  const mobileCollaborators = useMemo(
    () => buildMobileCollaboratorSummary(liveMobileChannel, currentSpace, currentUserId),
    [currentSpace, currentUserId, liveMobileChannel],
  );
  const spaceName = currentSpace?.name || "Workspace";
  const tabRoot = !showBack && (DOCK_TAB_VIEWS.includes(view) || isFleetView(view));
  useMobileSearchGlassReveal(
    headerRef,
    Boolean(tabRoot && onOpenSearch && !showBack && !companion && !ghost && !searching),
    `${view}:${currentSpaceId ?? ""}`,
  );
  const mobileTitle = companion && composingOpen
    ? "Ask about this page"
    : conversationOpen && channel
      ? channelTitle(channel)
      : composingOpen
        ? (draftTitle?.trim() || "New flow")
        : pageOpen && page
          ? page.title
          : tabRoot
            ? spaceName
            : viewLabels[view];
  const mobileSubtitle = companion ? spaceName : showBack || tabRoot ? null : spaceName;
  const pageBack = page?.back ?? (conversationOverPage ? "Back to page" : "Back to pages");
  const backLabel = conversationOverPage || pageOpen ? pageBack : showBack ? "Back to channels" : "Back to More";
  const backButton = (showBack || showMoreBack) && !companion ? (
    <button
      title={backLabel}
      aria-label={backLabel}
      className={cn("app-mobile-topbar-back flex size-11 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-card/10", !forceMobile && "md:hidden")}
      onClick={composingOpen ? onCloseComposing : conversationOverPage ? onClosePageConversation : pageOpen ? onClosePage : showBack ? onBack : onOpenMore}
    >
      <ChevronLeft className="size-5" />
    </button>
  ) : null;

  const isDreamChannel = Boolean(!ghost && !companion && conversationOpen && channel && isSpaceDreamChannel(channel));
  const voiceControl = !ghost && showVoice && !companion
    ? conversationOpen && channel
      ? <CodexVoiceControl
        variant="mobile-topbar"
        spaceId={channel.spaceId}
        containerKind="channel"
        containerId={channel.id}
        containerTitle={channelTitle(channel)}
      />
      : !conversationOpen && pageOpen && page?.id && currentSpaceId
        ? <CodexVoiceControl
          variant="mobile-topbar"
          spaceId={currentSpaceId}
          containerKind="page"
          containerId={page.id}
          containerTitle={page.title}
        />
        : !conversationOpen && !pageOpen && !composingOpen && currentSpaceId
          ? <CodexVoiceControl variant="mobile-topbar" spaceId={currentSpaceId} onlyWhenEngaged />
          : null
    : null;
  const mobileOnlyClass = !forceMobile && "md:hidden";

  return (
    <header
      ref={headerRef}
      data-searching={searching ? "true" : undefined}
      className={cn(
        "app-topbar flex h-12 shrink-0 items-center gap-2 bg-background px-3 text-foreground sm:grid sm:grid-cols-[minmax(0,1fr)_minmax(0,36rem)_minmax(0,1fr)]",
        showBack && "app-mobile-channel-detail-bar",
        conversationOpen && hasConversationHead && "app-mobile-channel-head-bar",
        tabRoot && "app-mobile-tab-root-bar",
        ghost,
      )}
      aria-hidden={ghost ? true : undefined}
      inert={Boolean(ghost)}
    >
      <div
        className={cn("relative min-w-0 flex-1", mobileOnlyClass)}
        style={companion ? { gridColumn: "1 / 3" } : undefined}
      >
        <SignWithBack back={backButton}>
          {spaces.length > 1 && (!showBack || companion) ? (
            <>
              <button
                type="button"
                title="Switch workspace"
                aria-label="Switch workspace"
                aria-haspopup="dialog"
                aria-expanded={spaceMenuOpen}
                onClick={() => setSpaceMenuOpen(true)}
                className="app-mobile-space-trigger pointer-events-auto flex h-11 w-full min-w-0 items-center gap-2.5 rounded-xl px-1 text-left active:bg-card/10"
              >
                {!currentSpace ? (
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-md border border-border text-muted-foreground">
                    <Building className="app-mobile-space-trigger-caret size-4" />
                  </span>
                ) : tabRoot && <Building className="app-mobile-space-glyph shrink-0" aria-hidden="true" />}
                <span className={SEARCH_COLLAPSE_COLS_CLASS(searching)}>
                  <span className="min-w-0 overflow-hidden whitespace-nowrap">
                    <span className="flex min-w-0 items-center gap-1">
                      <span className="app-mobile-bar-title min-w-0 truncate text-sm font-black leading-tight">{mobileTitle}</span>
                      {!mobileSubtitle && <ChevronDown className="app-mobile-space-trigger-caret size-3 shrink-0 text-muted-foreground" />}
                    </span>
                    {mobileSubtitle && (
                      <span className="mt-0.5 flex min-w-0 items-center gap-1 text-[11px] font-semibold leading-tight text-muted-foreground">
                        <span className="truncate">{mobileSubtitle}</span>
                        <ChevronDown className="app-mobile-space-trigger-caret size-3 shrink-0" />
                      </span>
                    )}
                  </span>
                </span>
              </button>
              <MobileSpaceSheet
                open={spaceMenuOpen}
                onOpenChange={setSpaceMenuOpen}
                spaces={spaces}
                currentSpaceId={currentSpaceId}
                onSelectSpace={onSelectSpace}
              />
            </>
          ) : showBack ? (
            <div className={SEARCH_COLLAPSE_COLS_CLASS(searching)}>
              <div className="min-w-0 overflow-hidden whitespace-nowrap">
                <div className="app-mobile-title app-mobile-channel-heading pointer-events-auto min-w-0">
                  <p
                    className="flex min-w-0 items-center gap-1.5 truncate text-sm font-black"
                    title={mobileTitle}
                  >
                    <span className="app-mobile-bar-title min-w-0 truncate">{mobileTitle}</span>
                  </p>
                  {mobileSubtitle && <p className="truncate text-[11px] text-muted-foreground">{mobileSubtitle}</p>}
                </div>
              </div>
            </div>
          ) : (
            <div className="app-mobile-title pointer-events-auto min-w-0">
              <p
                className={cn(
                  "flex min-w-0 items-center text-sm font-black transition-[gap] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
                  searching ? "gap-0 duration-[360ms]" : "gap-1.5 duration-[320ms]",
                )}
                title={mobileTitle}
              >
                {tabRoot && <Building className="app-mobile-space-glyph shrink-0" aria-hidden="true" />}
                <span className={SEARCH_COLLAPSE_COLS_CLASS(searching)}>
                  <span className="app-mobile-bar-title min-w-0 overflow-hidden whitespace-nowrap truncate">{mobileTitle}</span>
                </span>
              </p>
              {mobileSubtitle && (
                <div
                  className={cn(
                    "grid min-w-0 transition-[grid-template-rows,opacity] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
                    searching ? "grid-rows-[0fr] opacity-0 duration-[360ms]" : "grid-rows-[1fr] opacity-100 duration-[320ms]",
                  )}
                >
                  <p className="min-w-0 overflow-hidden truncate text-[11px] text-muted-foreground">{mobileSubtitle}</p>
                </div>
              )}
            </div>
          )}
        </SignWithBack>
      </div>
      {onOpenSearch && !showBack && !companion && (
        <button
          type="button"
          title="Search workspace"
          aria-label="Search workspace"
          onClick={onOpenSearch}
          data-search-anchor=""
          data-tab-root-search={tabRoot ? "" : undefined}
          className={cn(
            "app-mobile-search-icon relative flex size-11 items-center justify-center text-muted-foreground sm:hidden",
            tabRoot && "size-[3.25rem] overflow-visible rounded-full [margin-inline-end:calc((var(--plank-glyph,1.5rem)-3.25rem)/2)]",
          )}
        >
          {tabRoot && !ghost && (
            <span
              aria-hidden="true"
              className={cn(
                "app-mobile-search-glass pointer-events-none absolute inset-0 rounded-full",
                "[--app-liquid-shared-surface-bg:oklch(0.985_0.004_85/0.68)]",
                "[[data-desktop-platform=ios]_&]:[--app-liquid-shared-surface-bg:oklch(0.99_0.008_90/0.94)]",
              )}
            >
              <LiquidGlassPill
                className={cn(
                  "size-full opacity-[var(--mobile-search-glass-reveal,0)]",
                  "[--app-glass-edge:inset_0_1px_0_oklch(1_0_0/0.78),inset_0_0_0_1px_oklch(1_0_0/0.42),var(--app-liquid-shadow-small)]",
                  "[--app-liquid-material:blur(10px)] [--app-liquid-vibrancy:saturate(1.6)]",
                  "[[data-desktop-platform=ios]_&]:[--app-liquid-material:none]",
                  "[header:not([data-search-glass=true])_&]:[--app-liquid-backdrop-filter:none]",
                )}
              >
                {null}
              </LiquidGlassPill>
            </span>
          )}
          <SearchGlyph className="relative z-10 size-5" />
        </button>
      )}
      <div
        aria-hidden={searching || undefined}
        inert={Boolean(searching)}
        className={cn(
          "flex items-center gap-0.5 transition-[opacity,visibility] duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none empty:hidden sm:col-start-3 sm:justify-self-end",
          searching ? "invisible pointer-events-none opacity-0" : "visible opacity-100",
        )}
      >
        {companion && <CompanionActions companion={companion} />}
        {isDreamChannel && onToggleDreamRules && (
          <DreamFlowRulesButton
            open={dreamRulesOpen}
            variant="mobile-topbar"
            onToggle={onToggleDreamRules}
          />
        )}
        {isDreamChannel && channel && onRunSpaceDream && (
          <DreamFlowRunButton
            channel={channel}
            triggering={dreamTriggering}
            variant="mobile-topbar"
            onRun={onRunSpaceDream}
          />
        )}
        {voiceControl}
        {composingOpen && !companion && onToggleDraftMode && (
          <button
            type="button"
            title={draftModeLabel}
            aria-label={draftModeLabel}
            aria-pressed={draftMode === "closed"}
            disabled={draftModeDisabled}
            data-testid="mobile-new-conversation-visibility"
            onMouseDown={(event) => event.preventDefault()}
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              const nextClosed = draftMode !== "closed";
              onToggleDraftMode();
              showMobileToast(nextClosed ? "Private · only people you add" : "Open · everyone in Space");
            }}
            className={cn(
              "app-mobile-draft-visibility-button relative z-10 flex size-8 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-card/10 hover:text-foreground disabled:pointer-events-none disabled:opacity-45 md:hidden",
              draftMode === "closed" ? "text-foreground" : "text-muted-foreground",
            )}
          >
            {draftMode === "closed" ? <Lock className="size-4" aria-hidden="true" /> : <Hash className="size-4" aria-hidden="true" />}
          </button>
        )}
        {conversationOpen && channel && onShareChannel && !companion && (
          <button
            type="button"
            title={shareCopied ? "Link copied" : "Share"}
            aria-label={shareCopied ? "Link copied" : "Share"}
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              void (async () => {
                try {
                  await onShareChannel();
                  setShareCopied(true);
                  showMobileToast("Link copied");
                  window.setTimeout(() => setShareCopied(false), 1600);
                } catch {
                  /* clipboard unavailable */
                }
              })();
            }}
            className={cn("app-mobile-share-button", MOBILE_TOPBAR_ACTION_BTN, mobileOnlyClass)}
          >
            {shareCopied ? <Check className="size-4 text-primary" /> : <Share className="size-4" />}
          </button>
        )}
        {conversationOpen && channel && onOpenChannelCollaborators && !companion && (
          <button
            type="button"
            title={mobileCollaborators.total > 0 ? `Collaborators (${mobileCollaborators.total})` : "Collaborators"}
            aria-label={mobileCollaborators.total > 0 ? `Collaborators (${mobileCollaborators.total})` : "Collaborators"}
            data-testid="mobile-collaborators-button"
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              onOpenChannelCollaborators();
            }}
            className={cn(
              "app-mobile-collaborators-button pointer-events-auto relative z-10 inline-flex h-10 min-w-10 shrink-0 items-center justify-center gap-1 rounded-full border-0 bg-transparent px-1.5 text-muted-foreground shadow-none touch-manipulation hover:bg-card/10 hover:text-foreground",
              mobileOnlyClass,
            )}
          >
            {mobileCollaborators.faces.length > 0 ? (
              <>
                <span className="flex items-center -space-x-1.5">
                  {mobileCollaborators.faces.map((item) => (
                    <Face
                      key={item.key}
                      of={item.face}
                      size="xs"
                      shape="circle"
                      showKindBadge={false}
                      glass={false}
                      className="ring-1 ring-background/80"
                    />
                  ))}
                </span>
                {mobileCollaborators.total > mobileCollaborators.faces.length && (
                  <span className="text-[11px] font-medium tabular-nums text-muted-foreground">
                    +{mobileCollaborators.total - mobileCollaborators.faces.length}
                  </span>
                )}
              </>
            ) : (
              <Users className="size-4" aria-hidden="true" />
            )}
          </button>
        )}
        {conversationOpen && channel && onOpenChannelDetails && !companion && (
          <button
            type="button"
            title={mobileAgentAttention > 0 ? `More (${mobileAgentAttention} agent needs attention)` : "More"}
            aria-label="More"
            data-agent-attention={mobileAgentAttention > 0 ? mobileAgentAttention : undefined}
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              onOpenChannelDetails();
            }}
            className={cn("app-mobile-channel-more-button", MOBILE_TOPBAR_ACTION_BTN)}
          >
            <MoreHorizontal className="size-5" />
            {mobileAgentAttention > 0 && (
              <span
                aria-hidden="true"
                className={statusInkClass("attention", "pointer-events-none absolute top-1.5 right-1.5 size-2 rounded-full bg-current")}
              />
            )}
          </button>
        )}
      </div>
      {mobileToast && typeof document !== "undefined" &&
        createPortal(
          <div className="xmatrix-app pointer-events-none fixed bottom-5 left-1/2 z-[var(--z-toast)] -translate-x-1/2 bg-transparent! p-0! md:hidden">
            <PaperPopover aria-live="polite" className="px-3 py-2 text-sm font-medium">
              {mobileToast}
            </PaperPopover>
          </div>,
          document.body,
        )}
    </header>
  );
}

export function MobileChannelSummaryPlaque({ summary, onOpen }: {
  summary?: string;
  onOpen: () => void
}) {
  const text = summary?.trim();
  if (!text) return null;
  return (
    <div className="app-mobile-channel-about-slot relative z-10 shrink-0 md:hidden">
      <div className="app-mobile-channel-about border-0">
        <button
          type="button"
          aria-label="Open channel Summary"
          onClick={onOpen}
          className="app-mobile-channel-about-summary flex w-full items-start gap-2 px-[var(--mobile-content-inset,1rem)] pt-[var(--app-mobile-head-room,1.5rem)] pb-[18px] text-left active:opacity-80"
        >
          <span className="min-w-0 flex-1 line-clamp-2 text-sm font-semibold leading-5 text-foreground">{text}</span>
          <ChevronRight className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

/** What the side panel's bar offers (TopWorkspaceBar `companion`). */
export type CompanionBar = {
  recent: readonly { path: string; title: string; href: string }[];
  onOpenRecent: (path: string) => void;
  onAskPage?: () => void;
  onOpenInApp: () => void;
};

function MobileOptionBottomSheet({
  open,
  onOpenChange,
  title,
  listLabel,
  contentClassName,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  listLabel: string;
  contentClassName?: string;
  children: ReactNode;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        showCloseButton={false}
        className={cn(MOBILE_SPACE_SHEET_CLASS, contentClassName)}
      >
        <div className={MOBILE_SPACE_SHEET_GRABBER_CLASS} aria-hidden="true" />
        <header className={MOBILE_SPACE_SHEET_HEADER_CLASS}>
          <h2>{title}</h2>
        </header>
        <div className="app-mobile-space-sheet-list" role="listbox" aria-label={listLabel}>
          {children}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function CompanionActions({ companion }: { companion: CompanionBar }) {
  const [recentOpen, setRecentOpen] = useState(false);
  return (
    <>
      {companion.recent.length > 0 && (
        <button
          type="button"
          title="Recent"
          aria-label="Recent"
          aria-haspopup="dialog"
          aria-expanded={recentOpen}
          onClick={() => setRecentOpen(true)}
          className={MOBILE_TOPBAR_ACTION_BTN}
        >
          <HistoryIcon className="size-4" />
        </button>
      )}
      {companion.onAskPage && (
        <button type="button" title="Ask about this page" aria-label="Ask about this page"
          onClick={companion.onAskPage} className={MOBILE_TOPBAR_ACTION_BTN}>
          <Plus className="size-5" />
        </button>
      )}
      <button type="button" title="Open in xMatrix" aria-label="Open in xMatrix"
        onClick={companion.onOpenInApp} className={MOBILE_TOPBAR_ACTION_BTN}>
        <SquareArrowOutUpRight className="size-4" />
      </button>
      <MobileOptionBottomSheet
        open={recentOpen}
        onOpenChange={setRecentOpen}
        title="Recent"
        listLabel="Recent conversations"
      >
        {companion.recent.map((item) => (
          <button
            key={item.path}
            type="button"
            role="option"
            aria-selected={false}
            className={MOBILE_SPACE_OPTION_CLASS}
            onClick={() => {
              setRecentOpen(false);
              companion.onOpenRecent(item.path);
            }}
          >
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-black leading-5">{item.title}</span>
              <span className="mt-0.5 block truncate text-[11px] font-semibold leading-4 text-muted-foreground">
                {new URL(item.href).host}
              </span>
            </span>
          </button>
        ))}
      </MobileOptionBottomSheet>
    </>
  );
}

export function MobileSpaceSheet({
  open,
  onOpenChange,
  spaces,
  currentSpaceId,
  onSelectSpace,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  spaces: SerializedSpace[];
  currentSpaceId: string | null;
  onSelectSpace: (spaceId: string) => void;
}) {
  useSystemBackDismiss(open, () => onOpenChange(false));
  return (
    <MobileOptionBottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Switch workspace"
      listLabel="Workspaces"
      contentClassName="md:hidden"
    >
      {spaces.map((space) => {
        const selected = space.id === currentSpaceId;
        return (
          <button
            key={space.id}
            type="button"
            role="option"
            aria-selected={selected}
            className={cn(MOBILE_SPACE_OPTION_CLASS, selected && "app-mobile-space-option-active max-md:bg-muted")}
            onClick={() => {
              onOpenChange(false);
              if (!selected) onSelectSpace(space.id);
            }}
          >
            <SpaceAvatar space={space} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-black leading-5">{space.name}</span>
              <span className="mt-0.5 block truncate text-[11px] font-semibold leading-4 text-muted-foreground">
                {`${space.members.length} member${space.members.length === 1 ? "" : "s"}`}
              </span>
            </span>
            {selected && <Check className="size-4 shrink-0" />}
          </button>
        );
      })}
    </MobileOptionBottomSheet>
  );
}

function SpinningLoader({ className }: { className?: string }) {
  return <AnimatedIcon icon={Loader2} className={cn(className, "animate-spin")} />;
}

function createUpdateArrowEffects(element: HTMLElement): readonly KeyframeEffect[] {
  const arrow = element.querySelector(".app-rail-update-arrow");
  return arrow ? [new KeyframeEffect(arrow, [
    { offset: 0, transform: "translateY(0)", opacity: 1, easing: "cubic-bezier(0.5, 0, 0.9, 0.4)" },
    { offset: 0.1, transform: "translateY(-26px)", opacity: 0 },
    { offset: 0.1001, transform: "translateY(26px)", opacity: 0, easing: "cubic-bezier(0.2, 0.8, 0.3, 1)" },
    { offset: 0.26, transform: "translateY(0)", opacity: 1 },
    { offset: 1, transform: "translateY(0)", opacity: 1 },
  ], { duration: 4200, delay: 1000, iterations: Infinity })] : [];
}

const UPDATE_GLASS: LiquidGlassMaterial = { veil: "oklch(1 0 0 / 0.72)" };

export function DesktopUpdateRailButton({ status, onInstall }: {
  status: DesktopUpdateStatus | null;
  onInstall: () => void
}) {
  const state = status?.state;
  const arrowRef = useDecorationAnimationGroup(createUpdateArrowEffects, state === "downloaded" || state === "available");
  if (state !== "downloaded" && state !== "available" && state !== "installing") return null;
  const version = status?.version ? ` ${status.version}` : "";
  const label = state === "installing"
    ? "Restarting to update"
    : state === "available"
      ? `Download xMatrix${version}`
      : `Restart to update to xMatrix${version}`;
  return (
    <LiquidGlassPill
      as="button"
      title={label}
      aria-label={label}
      disabled={state === "installing"}
      onClick={onInstall}
      material={UPDATE_GLASS}
      className="app-rail-update relative! flex! size-9! flex-none! self-center! items-center! justify-center! rounded-full! cursor-pointer! transition-transform! duration-150! ease-in-out! animate-[app-rail-update-in_480ms_cubic-bezier(0.34,1.56,0.64,1)_both]! motion-reduce:animate-none! active:enabled:scale-[0.94]! disabled:cursor-default!"
    >
      {state === "installing" ? (
        <SpinningLoader className="size-[18px]" />
      ) : (
        <span
          ref={arrowRef}
          className="app-rail-update-window absolute inset-0 flex items-center justify-center overflow-hidden rounded-[inherit]"
        >
          <span className="app-rail-update-arrow inline-flex size-[18px]">
            <ArrowUp className="size-full" strokeWidth={2.25} />
          </span>
        </span>
      )}
    </LiquidGlassPill>
  );
}

/** Restarting closes every window, so the rail and Settings ask first. */
export const DesktopUpdateRestartDialog = memo(function DesktopUpdateRestartDialog({
  status,
  open,
  onCancel,
  onConfirm,
}: {
  status: DesktopUpdateStatus | null;
  open: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <CenteredDialogShell
      open={open && status?.state === "downloaded"}
      busy={false}
      labelledBy="desktop-update-restart-title"
      panelClassName="max-w-sm"
      onCancel={onCancel}
    >
      <DialogPanelHeader
        labelledBy="desktop-update-restart-title"
        title="Restart to update?"
        description="xMatrix will close every window, install the update and reopen."
      />
      <div className="px-5 py-4">
        <DialogInset label="Version">
          <p className="mt-1 font-mono text-sm">
            {status?.currentVersion || "Current"} → {status?.version || "new version"}
          </p>
        </DialogInset>
      </div>
      <DialogPanelFooter>
        <DialogButton onClick={onCancel}>Later</DialogButton>
        <DialogButton tone="primary" icon={CircleArrowUp} onClick={onConfirm}>Restart</DialogButton>
      </DialogPanelFooter>
    </CenteredDialogShell>
  );
});

const channelTitleIconClassName =
  "flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-50";

export function ChannelVisibilityGlyph({
  channel,
  canManageVisibility,
  updatingVisibility,
  onVisibilityChange,
}: {
  channel: ChannelSnapshot;
  canManageVisibility: boolean;
  updatingVisibility: boolean;
  onVisibilityChange: (mode: ChannelCreateMode) => void;
}) {
  const [confirmingPrivate, setConfirmingPrivate] = useState(false);
  const title = channelTitle(channel);
  const isPublic = channel.mode === "open";
  const Glyph = isPublic ? Hash : Lock;
  const glyph = updatingVisibility ? <AnimatedIcon
    icon={Loader2}
    className="size-5 animate-spin"
  /> : <Glyph className="size-5" />;

  useEffect(() => {
    if (!confirmingPrivate) return;
    const timer = window.setTimeout(() => setConfirmingPrivate(false), 5000);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setConfirmingPrivate(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [confirmingPrivate]);

  useEffect(() => {
    setConfirmingPrivate(false);
  }, [channel.id, channel.mode]);

  if (!canManageVisibility) {
    return (
      <span
        title={isPublic ? "Public" : "Private"}
        aria-label={`#${title} is ${isPublic ? "public" : "private"}`}
        className="flex shrink-0 items-center text-muted-foreground"
      >
        {glyph}
      </span>
    );
  }
  const label = isPublic ? `Make #${title} private` : `Make #${title} public`;
  return (
    <span className="inline-flex shrink-0 items-center gap-1">
      <button
        type="button"
        title={label}
        aria-label={label}
        disabled={updatingVisibility}
        onClick={() => (isPublic ? setConfirmingPrivate((open) => !open) : onVisibilityChange("open"))}
        className={cn(channelTitleIconClassName, "-ml-1")}
      >
        {glyph}
      </button>
      {isPublic && confirmingPrivate && (
        <span
          role="group"
          aria-label={`Confirm making #${title} private`}
          data-testid="channel-visibility-confirm"
          className="inline-flex items-center gap-1 rounded-md bg-foreground/[0.06] px-1.5 py-0.5 text-[11px] font-medium text-foreground"
        >
          <button
            type="button"
            disabled={updatingVisibility}
            onClick={() => {
              setConfirmingPrivate(false);
              onVisibilityChange("closed");
            }}
            className="rounded bg-foreground px-1.5 py-0.5 text-[11px] font-semibold text-background hover:opacity-90 disabled:opacity-50"
          >
            Confirm private
          </button>
          <button
            type="button"
            onClick={() => setConfirmingPrivate(false)}
            className="rounded px-1 py-0.5 text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            Cancel
          </button>
        </span>
      )}
    </span>
  );
}

export function ChannelTitleActions({
  channel,
  shareUrl,
  showCopyLink = true,
  onDelete,
}: {
  channel: ChannelSnapshot;
  shareUrl: string;
  showCopyLink?: boolean;
  onDelete?: () => void;
}) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timeout = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(timeout);
  }, [copied]);

  if (!showCopyLink && !onDelete) return null;
  const copyLabel = copied ? "Copied link" : "Copy channel link";
  return (
    <>
      {showCopyLink && (
        <button
          type="button"
          title={copyLabel}
          aria-label={copyLabel}
          aria-live="polite"
          onClick={() => void copyTextToClipboard(shareUrl).then(() => setCopied(true)).catch(() => undefined)}
          className={channelTitleIconClassName}
        >
          {copied ? <Check className="size-4 text-primary" /> : <Share className="size-4" />}
        </button>
      )}
      {onDelete && (
        <button
          type="button"
          title="Delete Channel…"
          aria-label={`Delete #${channelTitle(channel)}…`}
          onClick={onDelete}
          className={cn(channelTitleIconClassName, "hover:text-destructive")}
        >
          <Trash2 className="size-4" />
        </button>
      )}
    </>
  );
}

export const ChannelHeader = memo(function ChannelHeader({
  channel,
  spaces,
  currentUserId,
  onRename,
  onVisibilityChange,
  onDelete,
  renaming,
  updatingVisibility,
  onOpenHistory,
  shareOpen = false,
  onToggleShare,
  onOpenSearch,
  showVoice = true,
  showNavHistory = true,
  onRunSpaceDream,
  dreamTriggering = false,
  dreamRulesOpen = false,
  onToggleDreamRules,
  actions,
}: {
  channel: ChannelSnapshot | null;
  spaces: SerializedSpace[];
  currentUserId: string;
  onRename?: (name: string) => void;
  onVisibilityChange?: (mode: ChannelCreateMode) => void;
  onDelete?: () => void;
  renaming: boolean;
  updatingVisibility: boolean;
  onOpenHistory?: () => void;
  shareOpen?: boolean;
  onToggleShare?: (anchor: HTMLElement) => void;
  onOpenSearch: () => void;
  showVoice?: boolean;
  showNavHistory?: boolean;
  onRunSpaceDream?: () => void;
  dreamTriggering?: boolean;
  dreamRulesOpen?: boolean;
  onToggleDreamRules?: (anchor: HTMLElement) => void;
  actions?: ReactNode;
}) {
  const [optimisticName, setOptimisticName] = useState<string | null>(null);
  const channelSpace = channel ? spaces.find((space) => space.id === channel.spaceId) || null : null;
  const channelHeading = channel ? channelTitle(channel) : "channels";
  const displayedHeading = renaming && optimisticName ? optimisticName : channelHeading;
  const currentUserRole = channelSpace ? spaceRoleFor(channelSpace, currentUserId) : "viewer";
  const canRenameChannel = Boolean(channel && onRename && currentUserRole !== "viewer");
  const canManageVisibility = Boolean(
    channel && onVisibilityChange && (channel.createdBy === currentUserId || currentUserRole === "owner" || currentUserRole === "admin"),
  );
  const showTitleCopyLink = !onToggleShare;

  useEffect(() => {
    if (!renaming) setOptimisticName(null);
  }, [renaming, channel?.id]);

  return (
    <DocumentHeaderFrame
      as="div"
      className={CHANNEL_HEADER_BAR_CLASS_NAME}
      style={{ alignItems: "flex-start", height: "auto", minHeight: 0 }}
      actionsClassName="app-channel-header-actions"
      left={
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-1.5">
            {showNavHistory && <WorkspaceHistoryNav />}
            <div className="min-w-0 flex-1">
              <DocumentInlineTitle
                resetKey={channel?.id ?? ""}
                value={channelHeading}
                displayValue={displayedHeading}
                canRename={canRenameChannel}
                renaming={renaming}
                onRename={(nextName) => {
                  if (!onRename) return;
                  setOptimisticName(nextName);
                  onRename(nextName);
                }}
                inputAriaLabel="Channel name"
                saveLabel="Save channel name"
                renameTitle={channel ? `Rename #${channelHeading}` : "Rename channel"}
                renameAriaLabel={channel ? `Rename #${channelHeading}` : "Rename channel"}
                formClassName="flex max-w-full items-center gap-1"
                inputClassName="h-8 min-w-0 max-w-full flex-1 rounded border border-border bg-background px-2 text-[18px] font-black leading-none outline-none focus:border-primary"
                saveButtonClassName="flex size-8 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-50"
                groupClassName="group flex max-w-full items-center gap-1 text-[18px] font-black leading-none md:text-[18px]"
                titleClassName="truncate"
                titleEditableClassName="cursor-text rounded-sm px-0.5 hover:bg-muted/60"
                renameButtonClassName="flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground opacity-100 hover:bg-muted hover:text-foreground focus-visible:opacity-100 disabled:pointer-events-none disabled:opacity-50 md:opacity-0 md:group-hover:opacity-100"
                renameIconClassName="size-4"
                editingLeading={channel?.mode === "closed"
                  ? <Lock className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                  : <Hash className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />}
                leading={channel ? (
                  <ChannelVisibilityGlyph
                    channel={channel}
                    canManageVisibility={canManageVisibility}
                    updatingVisibility={updatingVisibility}
                    onVisibilityChange={onVisibilityChange ?? (() => undefined)}
                  />
                ) : (
                  <Hash className="size-5 shrink-0 text-muted-foreground" />
                )}
                afterTitle={channel && (showTitleCopyLink || onDelete) ? (
                  <div className="ml-2 flex shrink-0 items-center gap-1.5 font-normal">
                    <ChannelTitleActions
                      channel={channel}
                      shareUrl={absoluteChannelUrl(channel, spaces)}
                      showCopyLink={showTitleCopyLink}
                      onDelete={onDelete}
                    />
                  </div>
                ) : null}
              />
            </div>
          </div>
          {channel?.topic && <p className="mt-1 truncate text-[13px] text-muted-foreground">{channel.topic}</p>}
        </div>
      }
      actions={
        <>
          {channel && isSpaceDreamChannel(channel) && onToggleDreamRules && (
            <DreamFlowRulesButton open={dreamRulesOpen} onToggle={onToggleDreamRules} />
          )}
          {channel && isSpaceDreamChannel(channel) && onRunSpaceDream && (
            <DreamFlowRunButton channel={channel} triggering={dreamTriggering} onRun={onRunSpaceDream} />
          )}
          {channel && (
            <DocAiControl
              spaceId={channel.spaceId}
              containerKind="channel"
              containerId={channel.id}
              containerTitle={channelHeading}
              compact
            />
          )}
          {channel && showVoice && (
            <CodexVoiceControl
              spaceId={channel.spaceId}
              containerKind="channel"
              containerId={channel.id}
              containerTitle={channelHeading}
            />
          )}
          {channel && onOpenHistory && (
            <button
              type="button"
              title="Version history"
              aria-label="Version history"
              data-testid="channel-history-button"
              onClick={onOpenHistory}
              className={CHANNEL_HEADER_ACTION_BTN}
            >
              <HistoryIcon className="size-4" aria-hidden="true" />
            </button>
          )}
          {channel && onToggleShare && (
            <button
              type="button"
              title="Share"
              aria-label="Share"
              aria-expanded={shareOpen}
              data-testid="channel-share-button"
              onClick={(event) => onToggleShare(event.currentTarget)}
              className={cn(CHANNEL_HEADER_ACTION_BTN, shareOpen && "text-foreground")}
            >
              <Share className="size-4" aria-hidden="true" />
            </button>
          )}
          {actions}
          {channel && (
            <button
              type="button"
              title="Search (⌘F / Ctrl+F)"
              aria-label="Search"
              onClick={onOpenSearch}
              data-search-anchor=""
              className="app-channel-search hidden size-8 shrink-0 items-center justify-center rounded border-0 bg-transparent text-muted-foreground hover:bg-muted hover:text-foreground md:flex"
            >
              <SearchGlyph className="size-4" />
            </button>
          )}
        </>
      }
    />
  );
});

export function ChannelPresenceAvatars({
  channel,
  events,
  humanMembers,
  avatarItems,
  maxVisible,
}: {
  channel: LiveChannel;
  events: readonly ObservabilityEvent[];
  humanMembers: string[];
  avatarItems: ChannelAgentAvatarItem[];
  maxVisible?: number;
}) {
  const visibleHumans = humanMembers.slice(0, maxVisible ?? 3);
  const remainingSlots = maxVisible === undefined ? avatarItems.length : Math.max(0, maxVisible - visibleHumans.length);
  const visibleAvatarItems = avatarItems.slice(0, remainingSlots);
  const hiddenCount = maxVisible === undefined
    ? Math.max(0, humanMembers.length - visibleHumans.length)
    : Math.max(0, humanMembers.length + avatarItems.length - visibleHumans.length - visibleAvatarItems.length);

  return (
    <div
      className="app-channel-agent-avatars app-channel-presence-avatars flex max-w-[6.75rem] shrink-0 items-center -space-x-1.5 overflow-visible px-0.5"
      onClick={(event) => event.stopPropagation()}
    >
      {visibleHumans.map((member) => {
        const label = formatMember(channel, member);
        return (
          <Face
            key={member}
            of={member.startsWith("user:") ? { kind: "user", id: member.slice(5), name: label } : { kind: "external", name: label }}
            status="online"
            size="sm"
            showKindBadge={false}
            glass={false}
            className="app-channel-human-avatar rounded-full"
          />
        );
      })}
      {visibleAvatarItems.map((item) => {
        const presence = memberPresence(channel, item.member);
        if (presence.kind !== "agent") return null;
        return (
          <Face
            key={item.key}
            of={{
              kind: "agent",
              name: agentInstanceDisplayName(item.instance),
              harness: presence.registration?.harness ?? null,
              id: item.instance.id,
            }}
            status={channelAgentAvatarStatus(channel, item.member, presence, events, item.instance)}
            size="sm"
            showKindBadge={false}
            glass={false}
            className="app-channel-agent-avatar rounded-full"
          />
        );
      })}
      {hiddenCount > 0 && (
        <span className={cn("app-channel-presence-overflow app-overflow-count flex size-8 items-center justify-center text-[10px] font-bold", COUNT_CHIP_MATERIAL_CLASS)}>
          +{hiddenCount}
        </span>
      )}
    </div>
  );
}

export function channelAgentAvatarStatus(
  channel: ChannelSnapshot,
  member: string,
  presence: ChannelMemberPresence,
  events: readonly ObservabilityEvent[],
  instance?: SerializedAgentInstance,
): string {
  return agentInstanceDisplayStatus({
    agentId: member,
    channelId: channel.id,
    events,
    instance,
    name: presence.label || formatMember(channel, member),
    activity: instance?.activity,
  });
}

/** The conversation's Instances with work in hand, as its row's avatars show: busy, or waiting on something. */
export function channelWorkInHand(channel: LiveChannel, events: readonly ObservabilityEvent[]) {
  return channelOnlineAgentAvatarItems(channel).flatMap((item) => {
    const presence = memberPresence(channel, item.member);
    if (presence.kind !== "agent" || !item.instance) return [];
    const status = channelAgentAvatarStatus(channel, item.member, presence, events, item.instance);
    return status === "busy" || status === "waiting" ? [{
      member: item.member,
      instance: item.instance,
      presence,
      status,
    }] : [];
  });
}

export function channelWorkInHandInstanceIds(channel: LiveChannel, events: readonly ObservabilityEvent[]): string[] {
  return channelWorkInHand(channel, events).map((item) => item.instance.id);
}

export function channelHasWorkInHand(channel: LiveChannel, events: readonly ObservabilityEvent[]): boolean {
  return channelWorkInHandInstanceIds(channel, events).length > 0;
}

function SignWithBack({ back, children }: { back: ReactNode; children: ReactNode }) {
  return back ? <div className="app-mobile-back-sign pointer-events-auto">{back}{children}</div> : <>{children}</>;
}

export function SpaceAvatar({ space }: { space: SerializedSpace }) {
  return (
    <span
      className="app-space-avatar flex size-7 shrink-0 items-center justify-center rounded-[7px] text-[11px] font-black"
      style={spaceAvatarStyle(space)}
      aria-hidden="true"
    >
      {faceInitials(space.name)}
    </span>
  );
}

export function spaceAvatarStyle(space: SerializedSpace): CSSProperties {
  const hue = Array.from(space.id || space.name).reduce<number>((total, char) => total + char.charCodeAt(0), 0) % 360;
  return {
    backgroundColor: `hsl(${hue} 70% 42% / 0.16)`,
    boxShadow: `inset 0 0 0 1px hsl(${hue} 70% 42% / 0.3)`,
    color: `hsl(${hue} 70% 28%)`,
  };
}

export function spaceDisambiguatorId(id: string): string {
  return id.length <= 6 ? `#${id}` : `#${id.slice(-4)}`;
}

export function useCatalogSearch(open: boolean, query: string, catalogPaging: SpaceChannelCatalog) {
  useEffect(() => {
    const normalized = normalizeChannelSearchText(query);
    if (!open || !normalized) return;
    const timer = window.setTimeout(() => { void catalogPaging.load({ view: "search", query: normalized }); }, 150);
    return () => window.clearTimeout(timer);
  }, [catalogPaging, open, query]);
}
