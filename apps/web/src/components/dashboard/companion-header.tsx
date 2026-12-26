"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Globe, History as HistoryIcon, Lock, LockOpen, Plus, SquareArrowOutUpRight, X } from "lucide-react";
import type { ChannelSnapshot, SerializedSpace } from "@xmatrix/protocol";
import { PaperPopover } from "@/components/ui/material-surfaces";
import { CodexVoiceControl } from "@/components/voice/codex-voice-control";
import {
  announceEmbedAttachCurrentTab,
  announceEmbedDetachTab,
  openWebPageLink,
  showEmbedWebPage,
  type EmbedBoundTab,
} from "@/lib/extension-embed";
import { cn } from "@/lib/utils";
import { channelTitle } from "./channel-links";
import { useEmbedBrowserPageContext } from "./use-extension-companion";
import { listenForOverlayDismissal } from "./use-overlay-dismiss";
import { SpaceAvatar, type CompanionBar } from "./workspace-shell-chrome";

const ICON_BUTTON =
  "flex size-7 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground";

function recentHost(href: string): string {
  try {
    return new URL(href).host;
  } catch {
    return href;
  }
}

export function CompanionDraftHeader({ mode, modeLabel, disabled, onToggleMode }: {
  mode: "open" | "closed";
  modeLabel: string;
  disabled: boolean;
  onToggleMode: () => void;
}) {
  const ModeIcon = mode === "closed" ? Lock : LockOpen;
  return (
    <div className="shrink-0 px-5 pt-2 pb-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[15px] font-semibold tracking-[-0.01em] text-foreground">
          Ask about this page
        </p>
        <button
          type="button"
          title={modeLabel}
          aria-label={modeLabel}
          disabled={disabled}
          onMouseDown={(event) => event.preventDefault()}
          onClick={onToggleMode}
          className="flex size-7 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40"
        >
          <ModeIcon className="size-3.5" />
        </button>
      </div>
      <p className="mt-1 text-[13px] leading-[1.55] text-muted-foreground">
        Your Agents read the page as you see it. Select text on it to ask about that part.
      </p>
    </div>
  );
}

/**
 * The Chrome side panel's single quiet bar: sits directly below Chrome's own
 * white title bar with no border or dividing rule, so the extension feels like
 * one continuous surface rather than a second framed header.
 */
export function CompanionHeader({
  channel,
  composing,
  loadingChannel = false,
  spaces,
  currentSpaceId,
  onSelectSpace,
  companion,
  boundTabs = [],
}: {
  channel: ChannelSnapshot | null;
  composing: boolean;
  loadingChannel?: boolean;
  spaces: SerializedSpace[];
  currentSpaceId: string | null;
  onSelectSpace: (spaceId: string) => void;
  companion: CompanionBar;
  boundTabs?: readonly EmbedBoundTab[];
}) {
  const [openMenu, setOpenMenu] = useState<"space" | "recent" | "tabs" | null>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const pageContext = useEmbedBrowserPageContext();

  useEffect(() => {
    if (!openMenu) return;
    return listenForOverlayDismissal((event) => {
      if (event.target instanceof Node && headerRef.current?.contains(event.target)) return;
      setOpenMenu(null);
    }, () => setOpenMenu(null));
  }, [openMenu]);

  const currentSpace = currentSpaceId
    ? spaces.find((space) => space.id === currentSpaceId) ?? null
    : null;
  const spaceName = currentSpace?.name || "Workspace";
  const showConversationTitle = Boolean(channel && !composing);
  const title = channel ? channelTitle(channel) : "New conversation";
  const currentTabBound = boundTabs.some((tab) => tab.current);
  const showTabsMenu = Boolean(showConversationTitle && channel && boundTabs.length > 1);
  const showAttachCurrentTab = Boolean(
    showConversationTitle && channel && pageContext.page && !currentTabBound && boundTabs.length <= 1,
  );
  const showContextStrip = Boolean(pageContext.page || showTabsMenu || showAttachCurrentTab);
  const pageHost = pageContext.page ? recentHost(pageContext.page.href) : "";
  const pageLabel = pageContext.page?.title?.trim() || pageHost;

  return (
    <div ref={headerRef} className="relative z-20 shrink-0 bg-transparent text-foreground">
    <header
      data-testid="companion-header"
      className="relative flex h-10 items-center justify-between gap-2 px-5"
    >
      <div className="relative flex min-w-0 flex-1 items-center gap-1.5">
        {showConversationTitle ? (
          <span
            className="min-w-0 truncate text-[13.5px] font-semibold tracking-[-0.01em] text-foreground"
            title={title}
          >
            {title}
          </span>
        ) : loadingChannel ? (
          <span className="min-w-0 truncate text-[13.5px] font-medium text-muted-foreground">
            Loading…
          </span>
        ) : (
          <>
            <span className="shrink-0 text-[13.5px] font-semibold tracking-[-0.01em] text-foreground">
              New conversation
            </span>
            {spaces.length > 1 ? (
              <>
                <button
                  type="button"
                  title="Switch workspace"
                  aria-label="Switch workspace"
                  aria-haspopup="listbox"
                  aria-expanded={openMenu === "space"}
                  onClick={() => setOpenMenu((current) => (current === "space" ? null : "space"))}
                  className={cn(
                    "inline-flex min-w-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[12.5px] font-medium text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground",
                    openMenu === "space" && "bg-muted/70 text-foreground",
                  )}
                >
                  <span className="truncate">in {spaceName}</span>
                  <ChevronDown className="size-3 shrink-0" aria-hidden="true" />
                </button>
                {openMenu === "space" && (
                  <PaperPopover
                    role="listbox"
                    aria-label="Workspaces"
                    className="absolute left-0 top-full z-30 mt-1.5 w-60 max-w-[calc(100vw-2rem)]"
                  >
                    {spaces.map((space) => {
                      const selected = space.id === currentSpaceId;
                      return (
                        <button
                          key={space.id}
                          type="button"
                          role="option"
                          aria-selected={selected}
                          onClick={() => {
                            setOpenMenu(null);
                            if (!selected) onSelectSpace(space.id);
                          }}
                          className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[13px] transition-colors"
                        >
                          <SpaceAvatar space={space} />
                          <span className="min-w-0 flex-1 truncate font-medium text-foreground">
                            {space.name}
                          </span>
                          {selected && <Check className="size-3.5 shrink-0 text-foreground" aria-hidden="true" />}
                        </button>
                      );
                    })}
                  </PaperPopover>
                )}
              </>
            ) : currentSpace ? (
              <span className="min-w-0 truncate text-[12.5px] text-muted-foreground">
                in {spaceName}
              </span>
            ) : null}
          </>
        )}
      </div>

      <div className="relative flex shrink-0 items-center gap-0.5">
        {showConversationTitle && channel && (
          <CodexVoiceControl
            variant="compact"
            spaceId={channel.spaceId}
            containerKind="channel"
            containerId={channel.id}
            containerTitle={title}
          />
        )}
        {companion.recent.length > 0 && (
          <button
            type="button"
            title="Recent"
            aria-label="Recent"
            aria-haspopup="listbox"
            aria-expanded={openMenu === "recent"}
            onClick={() => setOpenMenu((current) => (current === "recent" ? null : "recent"))}
            className={cn(ICON_BUTTON, openMenu === "recent" && "bg-muted/70 text-foreground")}
          >
            <HistoryIcon className="size-[15px]" strokeWidth={1.8} />
          </button>
        )}
        {showConversationTitle && companion.onAskPage && (
          <button
            type="button"
            title="Ask about this page"
            aria-label="Ask about this page"
            onClick={() => {
              setOpenMenu(null);
              companion.onAskPage?.();
            }}
            className={ICON_BUTTON}
          >
            <Plus className="size-[15px]" strokeWidth={1.9} />
          </button>
        )}
        <button
          type="button"
          title="Open in xMatrix"
          aria-label="Open in xMatrix"
          onClick={() => {
            setOpenMenu(null);
            companion.onOpenInApp();
          }}
          className={ICON_BUTTON}
        >
          <SquareArrowOutUpRight className="size-[14px]" strokeWidth={1.8} />
        </button>

        {openMenu === "recent" && companion.recent.length > 0 && (
          <PaperPopover
            role="listbox"
            aria-label="Recent conversations"
            className="absolute right-0 top-full z-30 mt-1.5 w-64 max-w-[calc(100vw-2rem)]"
          >
            {companion.recent.map((item) => (
              <button
                key={item.path}
                type="button"
                role="option"
                aria-selected={false}
                onClick={() => {
                  setOpenMenu(null);
                  companion.onOpenRecent(item.path);
                }}
                className="flex w-full flex-col px-3 py-2 text-left transition-colors"
              >
                <span className="block w-full truncate text-[13px] font-semibold leading-5 text-foreground">
                  {item.title}
                </span>
                <span className="block w-full truncate text-[11px] leading-4 text-muted-foreground">
                  {recentHost(item.href)}
                </span>
              </button>
            ))}
          </PaperPopover>
        )}
      </div>
    </header>
    {showContextStrip && (
      <div
        data-testid="companion-page-context-strip"
        className="relative flex h-7 items-center justify-between gap-2 px-5 pb-1 text-[11.5px] text-muted-foreground"
      >
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          {pageContext.page ? (
            pageContext.attached ? (
              <>
                <a
                  href={pageContext.page.href}
                  onClick={(event) => openWebPageLink(event, pageContext.page!.href)}
                  title={`Included with what you write · ${pageContext.page.href}`}
                  className="inline-flex min-w-0 items-center gap-1.5 rounded-md py-0.5 text-muted-foreground transition-colors hover:text-foreground"
                >
                  <Globe className="size-3 shrink-0 opacity-70" aria-hidden="true" />
                  <span className="min-w-0 truncate font-medium text-foreground/75">{pageLabel}</span>
                  {pageHost && pageLabel !== pageHost && (
                    <span className="hidden shrink-0 text-[11px] text-muted-foreground/75 sm:inline">{pageHost}</span>
                  )}
                </a>
                <button
                  type="button"
                  title="Don't include this page with what you write"
                  aria-label="Omit current page from new blocks"
                  onClick={pageContext.omit}
                  className="inline-flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground/70 transition-colors hover:bg-muted/70 hover:text-foreground"
                >
                  <X className="size-3" strokeWidth={2} aria-hidden="true" />
                </button>
              </>
            ) : (
              <span className="inline-flex min-w-0 items-center gap-1.5 text-muted-foreground/75">
                <Globe className="size-3 shrink-0 opacity-50" aria-hidden="true" />
                <span className="truncate">Page omitted</span>
                <button
                  type="button"
                  onClick={pageContext.restore}
                  className="shrink-0 cursor-pointer rounded px-1 py-0.5 font-medium text-foreground/75 transition-colors hover:bg-muted/70 hover:text-foreground"
                >
                  Include
                </button>
              </span>
            )
          ) : null}
        </div>

        {showTabsMenu && channel && (
          <div className="relative shrink-0">
            <button
              type="button"
              aria-haspopup="listbox"
              aria-expanded={openMenu === "tabs"}
              onClick={() => setOpenMenu((current) => (current === "tabs" ? null : "tabs"))}
              className={cn(
                "inline-flex h-5 cursor-pointer items-center gap-1 rounded-md px-1.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground",
                openMenu === "tabs" && "bg-muted/70 text-foreground",
              )}
            >
              <span>{boundTabs.length} tabs</span>
              <ChevronDown className="size-3 shrink-0" aria-hidden="true" />
            </button>
            {openMenu === "tabs" && (
              <PaperPopover
                role="listbox"
                aria-label="Tabs in this Flow"
                className="absolute right-0 top-full z-30 mt-1 w-64 max-w-[calc(100vw-2rem)]"
              >
                <div className="px-3 pt-2 pb-1 text-[10.5px] font-medium text-muted-foreground/80">
                  Tabs in this Flow · readable by Agents
                </div>
                {boundTabs.map((tab) => (
                  <div
                    key={tab.tabId}
                    className="flex items-center gap-1.5 px-2 py-1 transition-colors hover:bg-muted/50"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenu(null);
                        showEmbedWebPage(tab.href);
                      }}
                      className="flex min-w-0 flex-1 cursor-pointer items-start gap-2 rounded px-1 py-1 text-left"
                    >
                      <Globe className="mt-0.5 size-3.5 shrink-0 text-muted-foreground/75" aria-hidden="true" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[12.5px] font-medium leading-4 text-foreground">
                          {tab.title || recentHost(tab.href)}
                        </span>
                        <span className="block truncate text-[11px] leading-4 text-muted-foreground">
                          {recentHost(tab.href)}
                          {tab.current ? " · this tab" : ""}
                        </span>
                      </span>
                    </button>
                    <button
                      type="button"
                      title="Remove tab from this Flow"
                      aria-label={`Remove ${tab.title || recentHost(tab.href)} from this Flow`}
                      onClick={() => announceEmbedDetachTab(tab.tabId)}
                      className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground/70 transition-colors hover:bg-muted hover:text-foreground"
                    >
                      <X className="size-3" strokeWidth={2} aria-hidden="true" />
                    </button>
                  </div>
                ))}
                {pageContext.page && !currentTabBound && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      announceEmbedAttachCurrentTab({
                        spaceId: channel.spaceId,
                        channelId: channel.id,
                        title,
                      });
                    }}
                    className="flex w-full cursor-pointer items-center gap-1.5 px-3 py-2 text-left text-[12px] font-medium text-foreground/80 transition-colors hover:bg-muted/50 hover:text-foreground"
                  >
                    <Plus className="size-3.5 shrink-0" aria-hidden="true" />
                    <span>Include this tab</span>
                  </button>
                )}
              </PaperPopover>
            )}
          </div>
        )}

        {showAttachCurrentTab && channel && (
          <button
            type="button"
            onClick={() => announceEmbedAttachCurrentTab({
              spaceId: channel.spaceId,
              channelId: channel.id,
              title,
            })}
            className="inline-flex h-5 shrink-0 cursor-pointer items-center gap-1 rounded-md px-1.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground"
          >
            <Plus className="size-3 shrink-0" aria-hidden="true" />
            <span>Include tab</span>
          </button>
        )}
      </div>
    )}
    </div>
  );
}
