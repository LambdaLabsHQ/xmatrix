"use client";

/**
 * Search in a Space:
 * - Mobile (< 768px): in-flow push-down shelf with wood-sign morph (`SearchPanel`).
 * - Desktop (>= 768px):
 *   Stage 1: centered warm-paper Spotlight sheet (`DesktopSearchModal`), zero layout shift.
 *   Stage 2: left-sidebar deep search (`DesktopSearchSidebar`), full-height results paired
 *   side-by-side with the live Flow / Memory document on the right.
 */
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useAuth } from "@/lib/auth-context";
import { cn } from "@/lib/utils";
import type { RealtimeCollection } from "./realtime-collection";
import {
  ArrowLeft, ArrowRight, AtSign, Clock, FileText, Hash, Layers, MessageSquare, PanelLeft, Waves, X,
} from "lucide-react";
import type {
  MessageSearchHit,
  ObservabilityEvent,
  PageSearchHit,
  PageSummary,
  SerializedAgent,
  ChannelSnapshot,
  SerializedMachineDaemon,
  SerializedSpace,
  SerializedWorkspace,
} from "@xmatrix/protocol";
import { channelTitle } from "@/components/dashboard/channel-links";
import { SearchGlyph } from "@/components/ui/search-glyph";
import { isImeKeyDown } from "@/lib/ime-keydown";
import { useCatalogSearch } from "./workspace-shell-chrome";
import { DesktopSearchModal, SearchPanel, SearchResultRow } from "./workspace-search-panel";
import {
  buildWorkspaceSearchResults, scrollActiveCommandResultIntoView, searchResultIcon,
} from "./workspace-shell-helpers-extra";
import {
  applySearchRerank, rankSearchResults, searchActivityMs, searchMatchTier, type SearchRank,
  type SearchRerankCandidate,
} from "./workspace-search-rank";
import { useSearchRerank, type WorkspaceSearchRerank } from "./use-search-rerank";
import type { WorkspaceMessageSearch } from "./workspace-shell-helpers";
import type { SpaceChannelCatalog } from "./use-channel-catalog-paging";
import type { AppView } from "./workspace-shell-navigation";
import { relativeTime } from "./workspace-shell-presence";
import type { DesktopDeepSearchState } from "./use-shell-dialogs";
import {
  desktopExpandSearchShortcutLabel,
  matchingSearchDestinations,
  readRecentSearches,
  readRecentSearchVisits,
  rememberRecentSearch,
  searchAuthorParam,
  searchHasFilters,
  searchHighlightParts,
  searchIsRunnable,
  searchRequestFromParams,
  searchRequestKey,
  searchRequestLabel,
  type SearchAuthor,
  type SearchFilters,
  type SearchRequest,
  type SearchResultScope,
} from "./workspace-search-model";

type MessageSearchState = {
  hits: MessageSearchHit[];
  status: "idle" | "loading" | "ready" | "unavailable";
  /** Older messages remain to be read; `loadMore` reads them. */
  more: boolean;
  loadingMore: boolean;
  loadMore: () => void;
};

/**
 * The Hub's message search for one request. The first page is read at once;
 * `loadMore` continues from where the Hub stopped. A failure is shown as one,
 * never as an empty result.
 */
export function useMessageSearch(reader: WorkspaceMessageSearch | undefined, request: SearchRequest,
  enabled: boolean, keepResults = false): MessageSearchState {
  const key = searchRequestKey(request);
  const [state, setState] = useState<{ key: string; hits: MessageSearchHit[]; resumeToken?: string;
    status: MessageSearchState["status"]; loadingMore: boolean }>({ key: "", hits: [], status: "idle", loadingMore: false });
  const requestRef = useRef(request);
  requestRef.current = request;

  const filters = (current: SearchRequest) => ({
    ...(current.channel ? { channelId: current.channel.id } : {}),
    ...(current.from ? { from: searchAuthorParam(current.from) } : {}),
  });

  useEffect(() => {
    const current = requestRef.current;
    if (!enabled || !reader || !searchIsRunnable(current)) {
      if (!keepResults) setState({ key, hits: [], status: "idle", loadingMore: false });
      return undefined;
    }
    let cancelled = false;
    setState({ key, hits: [], status: "loading", loadingMore: false });
    const timer = window.setTimeout(() => {
      reader(current.text.trim(), undefined, filters(current)).then((page) => {
        if (cancelled) return;
        setState({ key, hits: page.results, status: "ready", loadingMore: false,
          ...(page.execution !== "proven" && page.resumeToken ? { resumeToken: page.resumeToken } : {}) });
      }, () => {
        if (!cancelled) setState({ key, hits: [], status: "unavailable", loadingMore: false });
      });
    }, 120);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [enabled, keepResults, key, reader]);

  const current = state.key === key ? state : { key, hits: [], status: "loading" as const, loadingMore: false };
  return {
    hits: current.hits,
    status: current.status,
    more: Boolean(state.key === key && state.resumeToken),
    loadingMore: current.loadingMore,
    loadMore: () => {
      if (!reader || state.key !== key || !state.resumeToken || state.loadingMore) return;
      const resumeToken = state.resumeToken;
      setState((previous) => ({ ...previous, loadingMore: true }));
      reader(requestRef.current.text.trim(), resumeToken, filters(requestRef.current)).then((page) => {
        setState((previous) => previous.key !== key ? previous : {
          key, status: "ready", loadingMore: false, hits: [...previous.hits, ...page.results],
          ...(page.execution !== "proven" && page.resumeToken && page.resumeToken !== resumeToken
            ? { resumeToken: page.resumeToken } : {}),
        });
      }, () => {
        setState((previous) => previous.key !== key ? previous : { ...previous, loadingMore: false, status: "unavailable" });
      });
    },
  };
}

function usePageSearch(searchPages: ((query: string) => Promise<{ results: PageSearchHit[] }>) | undefined,
  text: string, enabled: boolean, keepResults = false): PageSearchHit[] {
  const [state, setState] = useState<{ text: string; hits: PageSearchHit[] }>({ text: "", hits: [] });
  const trimmed = text.trim();
  useEffect(() => {
    if (!enabled || !searchPages || !trimmed) return undefined;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      searchPages(trimmed).then((page) => {
        if (!cancelled) setState({ text: trimmed, hits: page.results });
      }, () => {
        if (!cancelled) setState({ text: trimmed, hits: [] });
      });
    }, 120);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [enabled, searchPages, trimmed]);
  return (enabled || keepResults) && state.text === trimmed ? state.hits : [];
}

export function Highlighted({ text, needle }: { text: string; needle: string }) {
  return (
    <>
      {searchHighlightParts(text, needle).map((part, index) => part.match
        ? <mark key={index} className="app-search-match">{part.text}</mark>
        : <span key={index}>{part.text}</span>)}
    </>
  );
}

function hitChannelLabel(hit: MessageSearchHit, channelById: Map<string, ChannelSnapshot>): string {
  const channel = channelById.get(hit.channelId);
  return channel ? `#${channelTitle(channel)}` : "a conversation";
}

type FilterKind = "in" | "from";
type ActiveChip = { kind: FilterKind; label: string; title: string };

/** Remove a trailing pending `in:` / `from:` token without disturbing the rest of the query. */
function stripPendingFilter(text: string, start: number): string {
  return text.slice(0, start).trimEnd();
}

function ActiveFilterChip({
  kind,
  label,
  title,
  selected,
  compact = false,
  onEdit,
  onRemove,
}: {
  kind: FilterKind;
  label: string;
  title: string;
  selected: boolean;
  compact?: boolean;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const Icon = kind === "in" ? Hash : AtSign;
  return (
    <span
      title={title}
      data-search-filter-chip={kind}
      data-selected={selected ? "true" : undefined}
      className={cn(
        "app-search-chip inline-flex min-w-0 shrink items-center overflow-hidden rounded-md bg-[color-mix(in_oklch,var(--app-wood-panel-base,oklch(0.83_0.07_76))_34%,transparent)] text-xs font-semibold text-[oklch(0.32_0.06_58)] transition-colors",
        compact
          ? "max-w-[9.5rem]"
          : kind === "in"
            ? "max-w-[11rem] sm:max-w-[13rem] md:max-w-[15rem]"
            : "max-w-[9.5rem] sm:max-w-[11rem] md:max-w-[12rem]",
        selected && "ring-1 ring-[oklch(0.32_0.06_58/0.45)]",
      )}
    >
      <button
        type="button"
        aria-label={kind === "in" ? `Change channel filter: ${label}` : `Change sender filter: ${label}`}
        onClick={onEdit}
        className="inline-flex min-w-0 items-center gap-1 py-1 pl-2 pr-1 text-left transition-colors hover:bg-[color-mix(in_oklch,var(--app-wood-panel-base,oklch(0.83_0.07_76))_28%,transparent)]"
      >
        <Icon className="size-3 shrink-0 opacity-70" />
        <span className="truncate">{label}</span>
      </button>
      <button
        type="button"
        aria-label={`Remove ${title}`}
        onClick={onRemove}
        onKeyDown={(event) => {
          if (event.key === "Backspace" || event.key === "Delete") {
            event.preventDefault();
            onRemove();
          }
        }}
        className="mr-0.5 flex size-5 shrink-0 items-center justify-center rounded-sm opacity-70 transition-colors hover:bg-[oklch(0.32_0.06_58/0.1)] hover:opacity-100"
      >
        <X className="size-3" />
      </button>
    </span>
  );
}

/** A trailing `in:` or `from:` being typed, to complete into a filter. */
function pendingFilter(text: string): { kind: FilterKind; needle: string; start: number } | null {
  const match = /(^|\s)(in|from):(\S*)$/u.exec(text);
  if (!match) return null;
  return { kind: match[2] as FilterKind, needle: match[3].replace(/^[#@]/u, "").toLowerCase(),
    start: match.index + match[1].length };
}

type DialogRow =
  | { key: string; kind: "recent"; request: SearchRequest }
  | { key: string; kind: "recent-channel"; channel: ChannelSnapshot }
  | { key: string; kind: "recent-page"; page: PageSummary }
  | { key: string; kind: "filter-in"; channel: ChannelSnapshot }
  | { key: string; kind: "filter-from"; author: SearchAuthor; detail: string }
  | { key: string; kind: "destination"; view: AppView; label: string }
  | { key: string; kind: "directory"; result: ReturnType<typeof buildWorkspaceSearchResults>[number] }
  | { key: string; kind: "message"; hit: MessageSearchHit }
  | { key: string; kind: "page"; hit: PageSearchHit }
  | { key: string; kind: "more" };

type DialogSection = { title?: string; rows: DialogRow[] };

/** How many of the ranked rows Jev reads; the rest keep their place after them. */
const RERANK_CANDIDATE_LIMIT = 20;

type RankedRow = { row: DialogRow; rank: SearchRank };

/** A row as Jev reads it: what it is, the title shown and one line about it. */
function rerankCandidate(row: DialogRow, channelById: Map<string, ChannelSnapshot>): SearchRerankCandidate {
  const clip = (text: string, limit: number) => text.trim().slice(0, limit);
  if (row.kind === "destination") return { key: row.key, kind: "place in the app", title: row.label };
  if (row.kind === "directory") {
    return { key: row.key, kind: row.result.kind === "channel" ? "conversation" : row.result.kind,
      title: clip(row.result.title, 300) || row.result.kind, detail: clip(row.result.subtitle, 400) };
  }
  if (row.kind === "message") {
    return { key: row.key, kind: "message", title: clip(row.hit.snippet, 300) || "Message",
      detail: clip(`${row.hit.senderLabel} in ${hitChannelLabel(row.hit, channelById)}`, 400) };
  }
  if (row.kind === "page") {
    return { key: row.key, kind: "page section", title: clip(row.hit.blockTitle || row.hit.title, 300) || "Page",
      detail: clip(row.hit.snippet, 400) };
  }
  return { key: row.key, kind: row.kind, title: row.key };
}

/** Authors `from:` can name: the Space's people and its Agents. */
function searchAuthors(space: SerializedSpace | undefined, agents: readonly SerializedAgent[]):
  Array<{ author: SearchAuthor; detail: string; searchable: string }> {
  const people = (space?.members ?? []).map((member) => {
    const label = member.name?.trim() || member.handle?.trim() || member.email?.trim() || member.userId;
    return {
      author: { kind: "user" as const, userId: member.userId, label },
      detail: member.handle ? `@${member.handle}` : member.email ?? "",
      searchable: [member.name, member.handle, member.email].filter(Boolean).join(" ").toLowerCase(),
    };
  });
  const seenAgents = new Set<string>();
  const agentAuthors = agents.flatMap((agent) => {
    if (seenAgents.has(agent.name)) return [];
    seenAgents.add(agent.name);
    return [{ author: { kind: "agent" as const, name: agent.name, label: agent.name }, detail: "Agent",
      searchable: agent.name.toLowerCase() }];
  });
  return [...people, ...agentAuthors];
}

export type SharedWorkspaceSearchProps = {
  currentChannel?: { id: string; label: string } | null;
  spaceId: string | null;
  channels: ChannelSnapshot[];
  spaces: SerializedSpace[];
  agents: SerializedAgent[];
  realtimeAgents?: RealtimeCollection<SerializedAgent>;
  projects: SerializedWorkspace[];
  machineDaemons: SerializedMachineDaemon[];
  pages?: readonly PageSummary[];
  searchMessages?: WorkspaceMessageSearch;
  searchPages?: (query: string) => Promise<{ results: PageSearchHit[] }>;
  /** Jev's reordering of the first results; Pro Spaces only. */
  searchRerank?: WorkspaceSearchRerank;
  catalogPaging: SpaceChannelCatalog;
  onSelectChannel: (channelId: string) => void;
  onSelectMessage: (channelId: string, messageId: string) => void;
  onSelectPage: (pageId: string, blockId?: string) => void;
  onSelectMember: (userId: string, spaceId?: string) => void;
  onChangeView: (view: AppView) => void;
  onWarmChannels?: (channels: ChannelSnapshot[]) => void;
};

type SearchEngineParams = SharedWorkspaceSearchProps & {
  active: boolean;
  keepMounted: boolean;
  text: string;
  setText: React.Dispatch<React.SetStateAction<string>>;
  filters: SearchFilters;
  setFilters: React.Dispatch<React.SetStateAction<SearchFilters>>;
  scope: SearchResultScope;
  setScope: React.Dispatch<React.SetStateAction<SearchResultScope>>;
  showRecentVisits: boolean;
  onCancel: () => void;
  onRowActivated?: (row: DialogRow) => void;
};

function useWorkspaceSearchEngine({
  active,
  keepMounted,
  text,
  setText,
  filters,
  setFilters,
  scope,
  setScope,
  showRecentVisits,
  currentChannel = null,
  spaceId,
  channels,
  spaces,
  agents: catalogAgents,
  realtimeAgents,
  projects,
  machineDaemons,
  pages = [],
  searchMessages,
  searchPages,
  searchRerank,
  catalogPaging,
  onSelectChannel,
  onSelectMessage,
  onSelectPage,
  onSelectMember,
  onChangeView,
  onCancel,
  onWarmChannels,
  onRowActivated,
}: SearchEngineParams) {
  const { user } = useAuth();
  const userId = user?.id;
  const subscribeAgents = useCallback((notify: () => void) =>
    active && realtimeAgents ? realtimeAgents.subscribe(notify) : () => {}, [active, realtimeAgents]);
  const agents = useSyncExternalStore(subscribeAgents,
    active && realtimeAgents ? realtimeAgents.getSnapshot : () => catalogAgents, () => catalogAgents);

  const [activeIndex, setActiveIndex] = useState(0);
  const [selectedChipIndex, setSelectedChipIndex] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const rowRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    setActiveIndex(0);
    setSelectedChipIndex(null);
  }, [text, filters, scope]);

  const activeChips = useMemo<ActiveChip[]>(() => {
    const chips: ActiveChip[] = [];
    if (filters.channel) chips.push({ kind: "in", label: filters.channel.label, title: `in #${filters.channel.label}` });
    if (filters.from) chips.push({ kind: "from", label: filters.from.label, title: `from ${filters.from.label}` });
    return chips;
  }, [filters.channel, filters.from]);

  const focusInputAtEnd = useCallback((length?: number) => {
    window.requestAnimationFrame(() => {
      const node = inputRef.current;
      if (!node) return;
      node.focus();
      if (typeof length === "number") node.setSelectionRange(length, length);
    });
  }, []);

  const removeFilter = useCallback((kind: FilterKind) => {
    setFilters((current) => kind === "in"
      ? { ...current, channel: undefined }
      : { ...current, from: undefined });
    setSelectedChipIndex(null);
    focusInputAtEnd();
  }, [focusInputAtEnd, setFilters]);

  const pending = pendingFilter(text);

  const toggleFilterPicker = useCallback((kind: FilterKind) => {
    setSelectedChipIndex(null);
    if (pending) {
      const base = stripPendingFilter(text, pending.start);
      if (pending.kind === kind) {
        setText(base);
        focusInputAtEnd(base.length);
        return;
      }
      const next = base ? `${base} ${kind}:` : `${kind}:`;
      setText(next);
      focusInputAtEnd(next.length);
      return;
    }
    const base = text.trimEnd();
    const next = base ? `${base} ${kind}:` : `${kind}:`;
    setText(next);
    focusInputAtEnd(next.length);
  }, [focusInputAtEnd, pending, setText, text]);

  const applyQuickCurrentChannel = useCallback(() => {
    if (!currentChannel) return;
    setSelectedChipIndex(null);
    setFilters((current) => ({ ...current, channel: currentChannel }));
    setScope((current) => current === "memory" ? "flow" : current);
    focusInputAtEnd();
  }, [currentChannel, focusInputAtEnd, setFilters, setScope]);

  const changeScope = useCallback((nextScope: SearchResultScope) => {
    setScope(nextScope);
    if (nextScope === "memory") {
      setFilters({});
    }
    focusInputAtEnd();
  }, [focusInputAtEnd, setFilters, setScope]);

  const handleEscape = useCallback(() => {
    if (pending) {
      const base = stripPendingFilter(text, pending.start);
      setText(base);
      focusInputAtEnd(base.length);
      return;
    }
    onCancel();
  }, [focusInputAtEnd, onCancel, pending, setText, text]);

  const handleScopeKeyDown = useCallback((event: React.KeyboardEvent<HTMLInputElement>): boolean => {
    if (event.key === "Escape" && pending) {
      event.preventDefault();
      event.nativeEvent.stopImmediatePropagation();
      handleEscape();
      return true;
    }
    const atStart = event.currentTarget.selectionStart === 0 && event.currentTarget.selectionEnd === 0;
    if (event.key === "Backspace" && !event.repeat && atStart && activeChips.length > 0) {
      event.preventDefault();
      const target = selectedChipIndex !== null && activeChips[selectedChipIndex]
        ? activeChips[selectedChipIndex]
        : activeChips[activeChips.length - 1];
      removeFilter(target.kind);
      return true;
    }
    if (event.key === "Delete" && selectedChipIndex !== null && activeChips[selectedChipIndex]) {
      event.preventDefault();
      removeFilter(activeChips[selectedChipIndex].kind);
      return true;
    }
    if (event.key === "ArrowLeft" && atStart && activeChips.length > 0) {
      event.preventDefault();
      setSelectedChipIndex((current) => current === null ? activeChips.length - 1 : Math.max(0, current - 1));
      return true;
    }
    if (event.key === "ArrowRight" && selectedChipIndex !== null) {
      event.preventDefault();
      setSelectedChipIndex((current) => current === null || current >= activeChips.length - 1 ? null : current + 1);
      return true;
    }
    return false;
  }, [activeChips, handleEscape, pending, removeFilter, selectedChipIndex]);

  const searchText = pending ? text.slice(0, pending.start).trim() : text.trim();
  const request: SearchRequest = { text: searchText, ...filters };
  const scoped = searchHasFilters(filters);
  const wantMessages = scope !== "memory";
  const wantPages = scope !== "flow" && !scoped;
  const messages = useMessageSearch(searchMessages, request, active && !pending && wantMessages, keepMounted);
  const pageHits = usePageSearch(searchPages, searchText, active && !pending && wantPages, keepMounted);
  useCatalogSearch(active && !scoped && scope !== "memory", searchText, catalogPaging);

  const space = spaces.find((item) => item.id === spaceId);
  const channelById = useMemo(() => new Map(channels.map((channel) => [channel.id, channel])), [channels]);
  const pageById = useMemo(() => new Map(pages.map((page) => [page.pageId, page])), [pages]);

  const directory = useMemo(() => (active || keepMounted) && !scoped && searchText
    ? buildWorkspaceSearchResults({
        query: searchText, channels: channels.filter((channel) => !spaceId || channel.spaceId === spaceId),
        spaces: space ? [space] : [], agents, projects, machineDaemons, events: [] as ObservabilityEvent[],
        messages: [], pages,
      }).filter((result) => {
        if (result.kind === "message" || result.kind === "event" || result.kind === "space") return false;
        if (scope === "flow") return result.kind === "channel";
        if (scope === "memory") return result.kind === "page";
        return true;
      })
    : [], [active, agents, channels, keepMounted, machineDaemons, pages, projects, scope, scoped, searchText, space, spaceId]);

  const rankedRows = useMemo(() => {
    if (pending || !searchIsRunnable(request)) return [];
    const pageUpdatedAt = new Map(pages.map((page) => [page.pageId, page.updatedAt]));
    const destinations = scope === "all" && !scoped
      ? matchingSearchDestinations(searchText).map((destination) => ({
          row: { key: `view:${destination.view}`, kind: "destination" as const, view: destination.view,
            label: destination.label },
          rank: { tier: searchMatchTier(searchText, destination.label), activityMs: 0 },
        }))
      : [];
    return rankSearchResults<RankedRow>([
      ...destinations,
      ...directory.map((item) => ({ row: { key: item.id, kind: "directory" as const, result: item },
        rank: item.rank })),
      ...(wantMessages ? messages.hits.map((hit) => ({ row: { key: `message:${hit.entityId}`, kind: "message" as const, hit },
        rank: { tier: 3 as const, activityMs: searchActivityMs(hit.sentAt) } })) : []),
      ...(wantPages ? pageHits.filter((hit) => hit.field === "body").map((hit) => ({
        row: { key: `page:${hit.pageId}:${hit.blockId}`, kind: "page" as const, hit },
        rank: { tier: 3 as const, activityMs: searchActivityMs(pageUpdatedAt.get(hit.pageId)) } })) : []),
    ], (item) => item.rank);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [directory, filters, messages.hits, pageHits, pages, pending, scope, scoped, searchText, wantMessages, wantPages]);

  const rerankCandidates = useMemo(() => rankedRows.slice(0, RERANK_CANDIDATE_LIMIT)
    .map((item) => rerankCandidate(item.row, channelById)), [channelById, rankedRows]);
  const rerankReading = useSearchRerank(searchRerank, searchText, rerankCandidates, active && !pending && !scoped && scope === "all");

  const sections = useMemo<DialogSection[]>(() => {
    if (pending) {
      if (pending.kind === "in") {
        const matching = channels.filter((channel) => (!spaceId || channel.spaceId === spaceId)
          && channelTitle(channel).toLowerCase().includes(pending.needle));
        if (currentChannel && !pending.needle) {
          matching.sort((a, b) => (a.id === currentChannel.id ? -1 : b.id === currentChannel.id ? 1 : 0));
        }
        return [{ title: "Search in", rows: matching
          .slice(0, 8)
          .map((channel) => ({ key: `in:${channel.id}`, kind: "filter-in" as const, channel })) }];
      }
      return [{ title: "From", rows: searchAuthors(space, agents)
        .filter((item) => item.searchable.includes(pending.needle))
        .slice(0, 8)
        .map((item) => ({ key: `from:${searchAuthorParam(item.author)}`, kind: "filter-from" as const,
          author: item.author, detail: item.detail })) }];
    }
    if (!searchIsRunnable(request)) {
      const resultSections: DialogSection[] = [];
      if (showRecentVisits) {
        const visited = readRecentSearchVisits({ userId, spaceId });
        const visitRows: DialogRow[] = [];
        const seenChannelIds = new Set<string>();
        const seenPageIds = new Set<string>();
        for (const item of visited) {
          if (item.kind === "channel" && scope !== "memory") {
            const channel = channelById.get(item.id);
            if (channel && (!spaceId || channel.spaceId === spaceId)) {
              seenChannelIds.add(channel.id);
              visitRows.push({ key: `recent-channel:${channel.id}`, kind: "recent-channel", channel });
            }
          } else if (item.kind === "page" && scope !== "flow") {
            const page = pageById.get(item.id);
            if (page) {
              seenPageIds.add(page.pageId);
              visitRows.push({ key: `recent-page:${page.pageId}`, kind: "recent-page", page });
            }
          }
          if (visitRows.length >= 5) break;
        }
        // When no visits are stored yet, surface the Space's most recently active Flows/Memories for instant jump.
        if (visitRows.length === 0) {
          if (scope !== "memory") {
            const recentChannels = channels
              .filter((channel) => (!spaceId || channel.spaceId === spaceId) && !seenChannelIds.has(channel.id))
              .slice(0, scope === "flow" ? 5 : 3);
            for (const channel of recentChannels) {
              visitRows.push({ key: `recent-channel:${channel.id}`, kind: "recent-channel", channel });
            }
          }
          if (scope !== "flow") {
            const recentPages = pages
              .filter((page) => !seenPageIds.has(page.pageId))
              .slice(0, scope === "memory" ? 5 : 2);
            for (const page of recentPages) {
              visitRows.push({ key: `recent-page:${page.pageId}`, kind: "recent-page", page });
            }
          }
        }
        if (visitRows.length > 0) {
          resultSections.push({ title: "Jump to", rows: visitRows });
        }
      }
      const recent = readRecentSearches({ userId, spaceId });
      if (recent.length > 0) {
        resultSections.push({
          title: showRecentVisits ? "Recent searches" : "Recent",
          rows: recent.slice(0, showRecentVisits ? 3 : 6).map((item) => ({
            key: `recent:${searchRequestKey(item)}`, kind: "recent" as const, request: item,
          })),
        });
      }
      return resultSections;
    }
    const ranked = applySearchRerank(rankedRows, (item) => item.row.key, (item) => item.rank.tier, rerankReading);
    const rows: DialogRow[] = ranked.map((item) => item.row);
    if (wantMessages && messages.more) rows.push({ key: "more", kind: "more" });
    return rows.length ? [{ rows }] : [];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agents, channelById, channels, currentChannel, filters, messages.more, pageById, pages, pending, rankedRows, rerankReading, scope, searchText, showRecentVisits, space, spaceId, userId, wantMessages]);

  const rows = sections.flatMap((section) => section.rows);
  useEffect(() => {
    if (!active || !onWarmChannels || rows.length === 0) return;
    const seen = new Set<string>();
    const targets: ChannelSnapshot[] = [];
    for (const row of rows) {
      let channel: ChannelSnapshot | undefined;
      if (row.kind === "directory" && row.result.kind === "channel" && row.result.channelId) {
        channel = channelById.get(row.result.channelId);
      } else if (row.kind === "message") {
        channel = channelById.get(row.hit.channelId);
      } else if (row.kind === "recent-channel") {
        channel = row.channel;
      }
      if (channel && !seen.has(channel.id)) {
        seen.add(channel.id);
        targets.push(channel);
        if (targets.length >= 16) break;
      }
    }
    if (targets.length > 0) onWarmChannels(targets);
  }, [active, channelById, onWarmChannels, rows]);

  useLayoutEffect(() => {
    scrollActiveCommandResultIntoView(rowRefs.current[activeIndex]);
  }, [activeIndex, rows.length]);

  const choose = useCallback((row: DialogRow) => {
    if (row.kind === "more") return messages.loadMore();
    if (row.kind === "recent") {
      setFilters({ channel: row.request.channel, from: row.request.from });
      setText(row.request.text);
      if (row.request.channel || row.request.from) {
        setScope((current) => current === "memory" ? "all" : current);
      }
      inputRef.current?.focus();
      return;
    }
    if (row.kind === "filter-in" || row.kind === "filter-from") {
      setFilters((current) => row.kind === "filter-in"
        ? { ...current, channel: { id: row.channel.id, label: channelTitle(row.channel) } }
        : { ...current, from: row.author });
      setScope((current) => current === "memory" ? "flow" : current);
      setText(pending ? text.slice(0, pending.start) : text);
      inputRef.current?.focus();
      return;
    }
    onRowActivated?.(row);
    if (row.kind === "recent-channel") return onSelectChannel(row.channel.id);
    if (row.kind === "recent-page") return onSelectPage(row.page.pageId);
    rememberRecentSearch({ userId, spaceId }, request);
    if (row.kind === "destination") return onChangeView(row.view);
    if (row.kind === "message") return onSelectMessage(row.hit.channelId, row.hit.messageId);
    if (row.kind === "page") return onSelectPage(row.hit.pageId, row.hit.blockId || undefined);
    const item = row.result;
    if (item.kind === "page" && item.pageId) return onSelectPage(item.pageId, item.blockId);
    if (item.kind === "member" && item.userId) return onSelectMember(item.userId, item.spaceId);
    if (item.kind === "agent") return onChangeView("agents");
    if (item.kind === "machine") return onChangeView("machines");
    if (item.channelId) onSelectChannel(item.channelId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages, onChangeView, onRowActivated, onSelectChannel, onSelectMember, onSelectMessage, onSelectPage, pending, setFilters, setScope, setText, spaceId, text, userId, filters]);

  const runnable = !pending && searchIsRunnable(request);
  const status = runnable && wantMessages
    ? messages.status === "loading" ? "Searching messages…"
      : messages.status === "unavailable" ? "Message search is unavailable right now."
        : undefined
    : undefined;

  return {
    space,
    channelById,
    inputRef,
    rowRefs,
    activeIndex,
    setActiveIndex,
    selectedChipIndex,
    setSelectedChipIndex,
    activeChips,
    pending,
    searchText,
    request,
    scoped,
    runnable,
    status,
    sections,
    rows,
    messages,
    removeFilter,
    toggleFilterPicker,
    applyQuickCurrentChannel,
    changeScope,
    handleEscape,
    handleScopeKeyDown,
    choose,
  };
}

function scopePillClass(active: boolean) {
  return cn(
    "inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs transition-colors",
    active
      ? "bg-[color-mix(in_oklch,var(--app-wood-panel-base,oklch(0.83_0.07_76))_34%,transparent)] font-semibold text-[oklch(0.32_0.06_58)]"
      : "bg-transparent font-medium text-muted-foreground hover:bg-[oklch(0.42_0.012_238/0.07)] hover:text-foreground",
  );
}

function addChipClass(picking: boolean) {
  return cn(
    "inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs transition-colors",
    picking
      ? "bg-[color-mix(in_oklch,var(--app-wood-panel-base,oklch(0.83_0.07_76))_22%,transparent)] font-semibold text-[oklch(0.32_0.06_58)]"
      : "bg-[oklch(0.42_0.012_238/0.06)] font-medium text-muted-foreground hover:bg-[oklch(0.42_0.012_238/0.11)] hover:text-foreground",
  );
}

function SearchResultSections({
  sections,
  activeIndex,
  selectedKey,
  rowRefs,
  searchText,
  request,
  messages,
  channelById,
  status,
  compact = false,
  onActiveIndexChange,
  onChoose,
}: {
  sections: DialogSection[];
  activeIndex: number;
  selectedKey?: string | null;
  rowRefs: React.MutableRefObject<Array<HTMLButtonElement | null>>;
  searchText: string;
  request: SearchRequest;
  messages: MessageSearchState;
  channelById: Map<string, ChannelSnapshot>;
  status?: string;
  compact?: boolean;
  onActiveIndexChange: (index: number) => void;
  onChoose: (row: DialogRow) => void;
}) {
  let index = -1;
  return (
    <>
      {sections.map((section, sectionIndex) => (
        <div key={section.title ?? `section-${sectionIndex}`} role="group" aria-label={section.title}>
          {section.title && (
            <div className={cn(
              "app-search-panel-section pb-1 pt-2.5 text-[11px] font-semibold text-muted-foreground",
              compact ? "px-2" : "px-[calc(var(--mobile-content-inset,20px)-0.5rem)] md:px-2.5",
            )}>
              {section.title}
            </div>
          )}
          {section.rows.map((row) => {
            index += 1;
            const rowIndex = index;
            const isActive = selectedKey ? row.key === selectedKey || rowIndex === activeIndex : rowIndex === activeIndex;
            const common = {
              refCallback: (node: HTMLButtonElement | null) => { rowRefs.current[rowIndex] = node; },
              active: isActive,
              onMouseEnter: () => onActiveIndexChange(rowIndex),
              onSelect: () => onChoose(row),
            };
            if (row.kind === "more") {
              return <SearchResultRow key={row.key} {...common} icon={Clock}
                title={messages.loadingMore ? "Reading older messages…" : "Search older messages"}
                subtitle={searchRequestLabel(request)} />;
            }
            if (row.kind === "recent") {
              return <SearchResultRow key={row.key} {...common} icon={Clock}
                title={searchRequestLabel(row.request)} subtitle="Recent search" />;
            }
            if (row.kind === "recent-channel") {
              return <SearchResultRow key={row.key} {...common} icon={Waves}
                title={`#${channelTitle(row.channel)}`}
                subtitle={row.channel.updatedAt ? `Flow · ${relativeTime(row.channel.updatedAt)}` : "Flow"} />;
            }
            if (row.kind === "recent-page") {
              return <SearchResultRow key={row.key} {...common} icon={Layers}
                title={row.page.title}
                subtitle={row.page.updatedAt ? `Memory · ${relativeTime(row.page.updatedAt)}` : "Memory"} />;
            }
            if (row.kind === "filter-in") {
              return <SearchResultRow key={row.key} {...common} icon={Hash}
                title={`#${channelTitle(row.channel)}`} subtitle="Search only this conversation" />;
            }
            if (row.kind === "filter-from") {
              return <SearchResultRow key={row.key} {...common} icon={AtSign}
                title={row.author.label} subtitle={row.detail || "Only their messages"} />;
            }
            if (row.kind === "destination") {
              return <SearchResultRow key={row.key} {...common} icon={ArrowRight}
                title={row.label} subtitle="Open" />;
            }
            if (row.kind === "message") {
              return <SearchResultRow key={row.key} {...common} icon={MessageSquare}
                title={<Highlighted text={row.hit.snippet.trim() || "Attachment"} needle={searchText} />}
                subtitle={[row.hit.senderLabel, hitChannelLabel(row.hit, channelById), row.hit.sentAt ? relativeTime(row.hit.sentAt) : ""]
                  .filter(Boolean).join(" · ")} />;
            }
            if (row.kind === "page") {
              return <SearchResultRow key={row.key} {...common} icon={FileText}
                title={<Highlighted text={row.hit.snippet.trim() || row.hit.title} needle={searchText} />}
                subtitle={row.hit.blockTitle ? `${row.hit.title} · ${row.hit.blockTitle}` : row.hit.title} />;
            }
            return <SearchResultRow key={row.key} {...common} icon={searchResultIcon(row.result.kind)}
              title={<Highlighted text={row.result.title} needle={searchText} />} subtitle={row.result.subtitle} />;
          })}
        </div>
      ))}
      {status && sections.some((section) => section.rows.length > 0) && (
        <div
          className={cn(
            "app-search-panel-status py-2 text-xs text-muted-foreground",
            compact ? "px-2" : "px-[calc(var(--mobile-content-inset,20px)-0.5rem)] md:px-2.5",
          )}
          role="status"
        >
          {status}
        </div>
      )}
    </>
  );
}

export const WorkspaceSearchDialog = memo(function WorkspaceSearchDialog(props: SharedWorkspaceSearchProps & {
  open: boolean;
  isMobileViewport?: boolean;
  /** Keep last displayed rows frozen while the closing transition runs. */
  keepMounted?: boolean;
  /** Called once the closing transition completes and the drawer unmounts. */
  onExited?: () => void;
  /** Initial filters when search opens (e.g. mobile ⌘F scoped to current conversation). */
  initialFilters: SearchFilters;
  initialText?: string;
  onCancel: () => void;
  /** Desktop Stage 2: expand the current query and filters into the left sidebar. */
  onExpandToSidebar?: (state: DesktopDeepSearchState) => void;
}) {
  const {
    open,
    isMobileViewport = false,
    keepMounted = false,
    onExited,
    initialFilters,
    initialText = "",
    currentChannel = null,
    onCancel,
    onExpandToSidebar,
  } = props;

  const [text, setText] = useState(initialText);
  const [filters, setFilters] = useState<SearchFilters>(initialFilters);
  const [scope, setScope] = useState<SearchResultScope>("all");
  const initialKey = searchRequestKey({ text: initialText, ...initialFilters });

  const engine = useWorkspaceSearchEngine({
    ...props,
    active: open,
    keepMounted,
    text,
    setText,
    filters,
    setFilters,
    scope,
    setScope,
    showRecentVisits: !isMobileViewport,
    onCancel,
  });

  useEffect(() => {
    if (!open) return;
    const restored = searchRequestFromParams(new URLSearchParams(initialKey));
    setText(restored.text);
    setFilters({ channel: restored.channel, from: restored.from });
    setScope("all");
    engine.setActiveIndex(0);
    engine.setSelectedChipIndex(null);
    window.requestAnimationFrame(() => engine.inputRef.current?.focus());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialKey, open]);

  const inlineChips = engine.activeChips.length > 0 ? (
    <>
      {engine.activeChips.map((chip, chipIndex) => (
        <ActiveFilterChip
          key={chip.kind}
          kind={chip.kind}
          label={chip.label}
          title={chip.title}
          selected={chipIndex === engine.selectedChipIndex}
          onEdit={() => engine.toggleFilterPicker(chip.kind)}
          onRemove={() => engine.removeFilter(chip.kind)}
        />
      ))}
    </>
  ) : null;

  const renderAddButtons = () => (
    <>
      {!filters.channel && (
        <button
          type="button"
          aria-label="Filter by channel"
          aria-pressed={engine.pending?.kind === "in"}
          onClick={() => engine.toggleFilterPicker("in")}
          className={addChipClass(engine.pending?.kind === "in")}
        >
          <Hash className="size-3 shrink-0 opacity-70" />
          <span>In</span>
        </button>
      )}
      {!filters.from && (
        <button
          type="button"
          aria-label="Filter by sender"
          aria-pressed={engine.pending?.kind === "from"}
          onClick={() => engine.toggleFilterPicker("from")}
          className={addChipClass(engine.pending?.kind === "from")}
        >
          <AtSign className="size-3 shrink-0 opacity-70" />
          <span>From</span>
        </button>
      )}
    </>
  );

  const emptyLabel = engine.pending
    ? engine.pending.kind === "in" ? "No conversation by that name" : "Nobody by that name"
    : engine.runnable ? engine.status ?? "No results"
      : "Search messages, pages, conversations and people. Type in: or from: to narrow it.";

  const handleSubmit = () => {
    const row = engine.rows[engine.activeIndex] ?? engine.rows[0];
    if (row) engine.choose(row);
  };

  const handleExpandToSidebar = useCallback(() => {
    if (!onExpandToSidebar || !engine.runnable) return;
    onExpandToSidebar({ text: engine.searchText, filters, scope });
  }, [engine.runnable, engine.searchText, filters, onExpandToSidebar, scope]);

  const resultContent = (
    <SearchResultSections
      sections={engine.sections}
      activeIndex={engine.activeIndex}
      rowRefs={engine.rowRefs}
      searchText={engine.searchText}
      request={engine.request}
      messages={engine.messages}
      channelById={engine.channelById}
      status={engine.status}
      onActiveIndexChange={engine.setActiveIndex}
      onChoose={engine.choose}
    />
  );

  // Mobile (< 768px): keep the existing wood-sign morph + push-down SearchPanel intact.
  if (isMobileViewport) {
    const hasAddButtons = !filters.channel || !filters.from;
    const mobileScopeBar = hasAddButtons ? (
      <div role="group" aria-label="Add search filter" className="flex min-w-0 flex-wrap items-center gap-1.5">
        {renderAddButtons()}
      </div>
    ) : null;
    return (
      <SearchPanel
        open={open}
        title="Search workspace"
        query={text}
        inputRef={engine.inputRef}
        placeholder={engine.scoped ? "Search here" : `Search ${engine.space?.name ?? "this Space"}`}
        emptyLabel={emptyLabel}
        activeIndex={engine.activeIndex}
        resultCount={engine.rows.length}
        chips={inlineChips}
        scopeBar={mobileScopeBar}
        onInputKeyDown={engine.handleScopeKeyDown}
        onInputMouseDown={() => engine.setSelectedChipIndex(null)}
        onEscape={engine.handleEscape}
        onQueryChange={setText}
        onActiveIndexChange={engine.setActiveIndex}
        onCancel={onCancel}
        onExited={onExited}
        onSubmit={handleSubmit}
      >
        {resultContent}
      </SearchPanel>
    );
  }

  // Desktop (>= 768px): centered 640px Spotlight warm-paper sheet with compact filter bar & Stage 2 expansion.
  const desktopFilterBar = (
    <>
      <div role="group" aria-label="Filter by type" className="flex items-center gap-1">
        {([
          { id: "all", label: "All" },
          { id: "flow", label: "Flow" },
          { id: "memory", label: "Memory" },
        ] as const).map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={scope === item.id}
            data-search-scope={item.id}
            onClick={() => engine.changeScope(item.id)}
            className={scopePillClass(scope === item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div role="group" aria-label="Add search filter" className="flex items-center gap-1.5">
        {currentChannel && !filters.channel && (
          <button
            type="button"
            aria-label={`Search in #${currentChannel.label}`}
            title={`Scope to #${currentChannel.label}`}
            onClick={engine.applyQuickCurrentChannel}
            className="inline-flex max-w-[11rem] shrink items-center gap-1 rounded-md bg-[oklch(0.42_0.012_238/0.06)] px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-[oklch(0.42_0.012_238/0.11)] hover:text-foreground"
          >
            <Hash className="size-3 shrink-0 opacity-70" />
            <span className="truncate">{currentChannel.label}</span>
          </button>
        )}
        {renderAddButtons()}
      </div>
    </>
  );

  const expandShortcut = desktopExpandSearchShortcutLabel();
  const desktopFooter = (
    <>
      <span className="flex items-center gap-2.5">
        <span>↑↓ Navigate</span>
        <span>↵ Open</span>
        <span>Esc Close</span>
      </span>
      {onExpandToSidebar && engine.runnable && (
        <button
          type="button"
          data-testid="search-open-sidebar"
          onClick={handleExpandToSidebar}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-semibold text-foreground transition-colors hover:bg-[oklch(0.42_0.012_238/0.08)]"
        >
          <PanelLeft className="size-3.5 opacity-75" />
          <span>View all in sidebar</span>
          <kbd className="font-[inherit] text-[10px] font-normal text-muted-foreground">{expandShortcut}</kbd>
        </button>
      )}
    </>
  );

  return (
    <DesktopSearchModal
      open={open}
      title="Search workspace"
      query={text}
      inputRef={engine.inputRef}
      placeholder={engine.scoped ? "Search here" : `Search ${engine.space?.name ?? "this Space"}`}
      emptyLabel={emptyLabel}
      activeIndex={engine.activeIndex}
      resultCount={engine.rows.length}
      chips={inlineChips}
      filterBar={desktopFilterBar}
      footer={desktopFooter}
      onInputKeyDown={engine.handleScopeKeyDown}
      onInputMouseDown={() => engine.setSelectedChipIndex(null)}
      onEscape={engine.handleEscape}
      onExpandToSidebar={engine.runnable ? handleExpandToSidebar : undefined}
      onQueryChange={setText}
      onActiveIndexChange={engine.setActiveIndex}
      onCancel={onCancel}
      onExited={onExited}
      onSubmit={handleSubmit}
    >
      {resultContent}
    </DesktopSearchModal>
  );
});

/**
 * Desktop Stage 2: Left-sidebar deep search panel.
 * Replaces the normal sidebar list temporarily so the user can browse full-height
 * results and inspect each Flow / Memory hit live in the right-hand main column
 * without losing their search state.
 */
export const DesktopSearchSidebar = memo(function DesktopSearchSidebar(props: SharedWorkspaceSearchProps & {
  initialState: DesktopDeepSearchState;
  onSyncState?: (state: DesktopDeepSearchState) => void;
  onClose: () => void;
}) {
  const { initialState, currentChannel = null, onSyncState, onClose } = props;
  const [text, setText] = useState(initialState.text);
  const [filters, setFilters] = useState<SearchFilters>(initialState.filters);
  const [scope, setScope] = useState<SearchResultScope>(initialState.scope);
  const [selectedRowKey, setSelectedRowKey] = useState<string | null>(null);

  const incomingKey = `${initialState.scope}:${searchRequestKey({ text: initialState.text, ...initialState.filters })}`;
  const lastIncomingKeyRef = useRef(incomingKey);
  useEffect(() => {
    if (incomingKey === lastIncomingKeyRef.current) return;
    lastIncomingKeyRef.current = incomingKey;
    setText(initialState.text);
    setFilters(initialState.filters);
    setScope(initialState.scope);
    setSelectedRowKey(null);
  }, [incomingKey, initialState.filters, initialState.scope, initialState.text]);

  useEffect(() => {
    onSyncState?.({ text, filters, scope });
  }, [filters, onSyncState, scope, text]);

  const engine = useWorkspaceSearchEngine({
    ...props,
    active: true,
    keepMounted: true,
    text,
    setText,
    filters,
    setFilters,
    scope,
    setScope,
    showRecentVisits: false,
    onCancel: onClose,
    onRowActivated: (row) => setSelectedRowKey(row.key),
  });

  useEffect(() => {
    window.requestAnimationFrame(() => engine.inputRef.current?.focus());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const resultCount = engine.rows.filter((row) => row.kind !== "more").length;

  return (
    <div
      data-testid="desktop-search-sidebar"
      aria-label="Search results"
      className="app-search-panel flex min-h-0 flex-1 flex-col bg-transparent text-sidebar-foreground"
    >
      {/* 52px top band aligned with the workspace horizon */}
      <div className="flex h-[var(--app-band,52px)] shrink-0 items-center gap-1.5 px-3">
        <button
          type="button"
          onClick={onClose}
          aria-label="Exit search"
          title="Back to sidebar (Esc)"
          data-testid="desktop-search-sidebar-close"
          className="flex size-7 shrink-0 items-center justify-center rounded-md border-0! bg-transparent! text-muted-foreground shadow-none! backdrop-blur-none! transition-colors hover:bg-[var(--app-panel-paper)]! hover:text-foreground!"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
        </button>
        <span className="[font-family:var(--font-heading-family)] text-[14px] font-semibold tracking-[-0.01em] text-foreground">
          Search
        </span>
        {engine.runnable && !engine.pending && (
          <span className="ml-auto text-[11px] tabular-nums text-muted-foreground">
            {resultCount}{engine.messages.more ? "+" : ""}
          </span>
        )}
      </div>

      {/* Inline input + removable filter chips */}
      <div className="shrink-0 px-3 pb-2">
        <div className="flex min-h-9 flex-wrap items-center gap-1.5 rounded-lg bg-[var(--app-panel-paper)] px-2.5 py-1">
          <SearchGlyph className="size-3.5 shrink-0 text-muted-foreground" />
          {engine.activeChips.map((chip, chipIndex) => (
            <ActiveFilterChip
              key={chip.kind}
              kind={chip.kind}
              label={chip.label}
              title={chip.title}
              compact
              selected={chipIndex === engine.selectedChipIndex}
              onEdit={() => engine.toggleFilterPicker(chip.kind)}
              onRemove={() => engine.removeFilter(chip.kind)}
            />
          ))}
          <input
            ref={engine.inputRef}
            type="text"
            value={text}
            data-desktop-sidebar-search-input=""
            placeholder={engine.scoped ? "Search here" : `Search ${engine.space?.name ?? "Space"}`}
            aria-label="Search workspace"
            onMouseDown={() => engine.setSelectedChipIndex(null)}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (isImeKeyDown(event.nativeEvent)) return;
              if (engine.handleScopeKeyDown(event)) return;
              if (event.key === "ArrowDown" && engine.rows.length > 0) {
                event.preventDefault();
                engine.setActiveIndex((engine.activeIndex + 1) % engine.rows.length);
              } else if (event.key === "ArrowUp" && engine.rows.length > 0) {
                event.preventDefault();
                engine.setActiveIndex(engine.activeIndex === 0 ? engine.rows.length - 1 : engine.activeIndex - 1);
              } else if (event.key === "Enter") {
                event.preventDefault();
                const row = engine.rows[engine.activeIndex] ?? engine.rows[0];
                if (row) engine.choose(row);
              } else if (event.key === "Escape") {
                event.preventDefault();
                engine.handleEscape();
              }
            }}
            className="app-search-panel-input min-w-[4rem] flex-1 !h-7 !text-[13px] placeholder:text-muted-foreground"
          />
          {(text || engine.activeChips.length > 0) && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setText("");
                setFilters({});
                setSelectedRowKey(null);
                engine.inputRef.current?.focus();
              }}
              className="flex size-5 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-[oklch(0.42_0.012_238/0.08)] hover:text-foreground"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>

        {/* Scope tabs + add filter chips */}
        <div className="mt-2 flex flex-wrap items-center gap-1">
          {([
            { id: "all", label: "All" },
            { id: "flow", label: "Flow" },
            { id: "memory", label: "Memory" },
          ] as const).map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={scope === item.id}
              data-sidebar-search-scope={item.id}
              onClick={() => engine.changeScope(item.id)}
              className={scopePillClass(scope === item.id)}
            >
              {item.label}
            </button>
          ))}
          {!filters.channel && (
            <button
              type="button"
              aria-label="Filter by channel"
              aria-pressed={engine.pending?.kind === "in"}
              onClick={() => engine.toggleFilterPicker("in")}
              className={addChipClass(engine.pending?.kind === "in")}
            >
              <Hash className="size-3 shrink-0 opacity-70" />
              <span>In</span>
            </button>
          )}
          {!filters.from && (
            <button
              type="button"
              aria-label="Filter by sender"
              aria-pressed={engine.pending?.kind === "from"}
              onClick={() => engine.toggleFilterPicker("from")}
              className={addChipClass(engine.pending?.kind === "from")}
            >
              <AtSign className="size-3 shrink-0 opacity-70" />
              <span>From</span>
            </button>
          )}
          {currentChannel && !filters.channel && (
            <button
              type="button"
              aria-label={`Search in #${currentChannel.label}`}
              title={`Scope to #${currentChannel.label}`}
              onClick={engine.applyQuickCurrentChannel}
              className="inline-flex max-w-[9rem] shrink items-center gap-1 rounded-md bg-[oklch(0.42_0.012_238/0.06)] px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-[oklch(0.42_0.012_238/0.11)] hover:text-foreground"
            >
              <Hash className="size-3 shrink-0 opacity-70" />
              <span className="truncate">{currentChannel.label}</span>
            </button>
          )}
        </div>
      </div>

      {/* Full-height scrollable results list */}
      <div className="app-search-panel-results min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-4">
        {engine.rows.length === 0 ? (
          <div className="px-2.5 py-6 text-center text-[13px] leading-5 text-muted-foreground">
            {engine.pending
              ? engine.pending.kind === "in" ? "No conversation by that name" : "Nobody by that name"
              : engine.runnable ? engine.status ?? "No results"
                : "Type to search across this Space"}
          </div>
        ) : (
          <SearchResultSections
            sections={engine.sections}
            activeIndex={engine.activeIndex}
            selectedKey={selectedRowKey}
            rowRefs={engine.rowRefs}
            searchText={engine.searchText}
            request={engine.request}
            messages={engine.messages}
            channelById={engine.channelById}
            status={engine.status}
            compact
            onActiveIndexChange={engine.setActiveIndex}
            onChoose={engine.choose}
          />
        )}
      </div>
    </div>
  );
});
