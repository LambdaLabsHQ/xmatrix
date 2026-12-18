"use client";

/**
 * Search in a Space, reached by ⌘F or a search control. Every result shows in
 * the panel that drops from that control: places by name, conversations,
 * people, pages and messages, with older messages read on request. Pressed
 * inside a conversation, ⌘F starts with `in:` that conversation; Backspace
 * takes it off.
 */
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useAuth } from "@/lib/auth-context";
import { cn } from "@/lib/utils";
import type { RealtimeCollection } from "./realtime-collection";
import { ArrowRight, AtSign, Clock, FileText, Hash, MessageSquare, Plus, X } from "lucide-react";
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
import { useCatalogSearch } from "./workspace-shell-chrome";
import { SearchPanel, SearchResultRow } from "./workspace-search-panel";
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
import {
  matchingSearchDestinations,
  readRecentSearches,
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
  return text.slice(0, start).replace(/\s+$/u, "");
}

function ActiveFilterChip({
  kind,
  label,
  title,
  selected,
  onEdit,
  onRemove,
}: {
  kind: FilterKind;
  label: string;
  title: string;
  selected: boolean;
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
        "inline-flex min-w-0 items-center overflow-hidden rounded-md bg-[color-mix(in_oklch,var(--app-wood-panel-base,oklch(0.83_0.07_76))_34%,transparent)] text-xs font-semibold text-[oklch(0.32_0.06_58)] transition-colors",
        kind === "in" ? "max-w-[14rem] md:max-w-[20rem]" : "max-w-[12rem] md:max-w-[16rem]",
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

export const WorkspaceSearchDialog = memo(function WorkspaceSearchDialog({
  open,
  initialFilters,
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
  keepMounted = false,
  onExited,
}: {
  open: boolean;
  /** Keep last displayed rows frozen while the closing transition runs. */
  keepMounted?: boolean;
  /** Called once the closing transition completes and the drawer unmounts. */
  onExited?: () => void;
  /** Where ⌘F was pressed: the conversation it is scoped to. */
  initialFilters: SearchFilters;
  /** Currently open conversation, offered as a quick scope tab even when search opened unscoped. */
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
  onCancel: () => void;
  onWarmChannels?: (channels: ChannelSnapshot[]) => void;
}) {
  const { user } = useAuth();
  const userId = user?.id;
  // Subscribe only the open picker; Agent discovery must not require a shell
  // render or an obsolete agent_list roster on the Hub.
  const subscribeAgents = useCallback((notify: () => void) =>
    open && realtimeAgents ? realtimeAgents.subscribe(notify) : () => {}, [open, realtimeAgents]);
  const agents = useSyncExternalStore(subscribeAgents,
    open && realtimeAgents ? realtimeAgents.getSnapshot : () => catalogAgents, () => catalogAgents);
  const [text, setText] = useState("");
  const [filters, setFilters] = useState<SearchFilters>(initialFilters);
  const [activeIndex, setActiveIndex] = useState(0);
  const [selectedChipIndex, setSelectedChipIndex] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const rowRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const initialKey = searchRequestKey({ text: "", ...initialFilters });

  useEffect(() => {
    if (!open) return;
    setText("");
    const scope = searchRequestFromParams(new URLSearchParams(initialKey));
    setFilters({ channel: scope.channel, from: scope.from });
    setActiveIndex(0);
    setSelectedChipIndex(null);
    window.requestAnimationFrame(() => inputRef.current?.focus());
  }, [initialKey, open]);
  useEffect(() => {
    setActiveIndex(0);
    setSelectedChipIndex(null);
  }, [text, filters]);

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
  }, [focusInputAtEnd]);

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
    const base = text.replace(/\s+$/u, "");
    const next = base ? `${base} ${kind}:` : `${kind}:`;
    setText(next);
    focusInputAtEnd(next.length);
  }, [focusInputAtEnd, pending, text]);

  const handleEscape = useCallback(() => {
    if (pending) {
      const base = stripPendingFilter(text, pending.start);
      setText(base);
      focusInputAtEnd(base.length);
      return;
    }
    onCancel();
  }, [focusInputAtEnd, onCancel, pending, text]);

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
  const messages = useMessageSearch(searchMessages, request, open && !pending, keepMounted);
  const pageHits = usePageSearch(searchPages, searchText, open && !pending && !scoped, keepMounted);
  useCatalogSearch(open && !scoped, searchText, catalogPaging);
  const space = spaces.find((item) => item.id === spaceId);
  const channelById = useMemo(() => new Map(channels.map((channel) => [channel.id, channel])), [channels]);

  const directory = useMemo(() => (open || keepMounted) && !scoped && searchText
    ? buildWorkspaceSearchResults({
        query: searchText, channels: channels.filter((channel) => !spaceId || channel.spaceId === spaceId),
        spaces: space ? [space] : [], agents, projects, machineDaemons, events: [] as ObservabilityEvent[],
        messages: [], pages,
      }).filter((result) => result.kind !== "message" && result.kind !== "event" && result.kind !== "space")
    : [], [agents, channels, keepMounted, machineDaemons, open, pages, projects, scoped, searchText, space, spaceId]);

  // One list ranked by match and recency (`workspace-search-rank.ts`); the
  // icon on each row says what kind of thing it is. On Pro, Jev then reorders
  // the first of them once the reader pauses.
  const rankedRows = useMemo(() => {
    if (pending || !searchIsRunnable(request)) return [];
    const pageUpdatedAt = new Map(pages.map((page) => [page.pageId, page.updatedAt]));
    return rankSearchResults<RankedRow>([
      ...matchingSearchDestinations(searchText).map((destination) => ({
        row: { key: `view:${destination.view}`, kind: "destination" as const, view: destination.view,
          label: destination.label },
        rank: { tier: searchMatchTier(searchText, destination.label), activityMs: 0 } })),
      ...directory.map((item) => ({ row: { key: item.id, kind: "directory" as const, result: item },
        rank: item.rank })),
      ...messages.hits.map((hit) => ({ row: { key: `message:${hit.entityId}`, kind: "message" as const, hit },
        rank: { tier: 3 as const, activityMs: searchActivityMs(hit.sentAt) } })),
      ...pageHits.filter((hit) => hit.field === "body").map((hit) => ({
        row: { key: `page:${hit.pageId}:${hit.blockId}`, kind: "page" as const, hit },
        rank: { tier: 3 as const, activityMs: searchActivityMs(pageUpdatedAt.get(hit.pageId)) } })),
    ], (item) => item.rank);
    // `request` is rebuilt every render; its parts are the dependencies.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [directory, filters, messages.hits, pageHits, pages, pending, searchText]);
  const rerankCandidates = useMemo(() => rankedRows.slice(0, RERANK_CANDIDATE_LIMIT)
    .map((item) => rerankCandidate(item.row, channelById)), [channelById, rankedRows]);
  const rerankReading = useSearchRerank(searchRerank, searchText, rerankCandidates, open && !pending && !scoped);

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
      const recent = readRecentSearches({ userId, spaceId });
      return recent.length ? [{ title: "Recent", rows: recent.map((item) => ({
        key: `recent:${searchRequestKey(item)}`, kind: "recent" as const, request: item })) }] : [];
    }
    const ranked = applySearchRerank(rankedRows, (item) => item.row.key, (item) => item.rank.tier, rerankReading);
    const rows: DialogRow[] = ranked.map((item) => item.row);
    if (messages.more) rows.push({ key: "more", kind: "more" });
    return rows.length ? [{ rows }] : [];
    // `request` is rebuilt every render; its parts are the dependencies.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agents, channels, currentChannel, filters, messages.more, pending, rankedRows, rerankReading, searchText, space, spaceId, userId]);

  const rows = sections.flatMap((section) => section.rows);
  useEffect(() => {
    if (!open || !onWarmChannels || rows.length === 0) return;
    const seen = new Set<string>();
    const targets: ChannelSnapshot[] = [];
    for (const row of rows) {
      let channel: ChannelSnapshot | undefined;
      if (row.kind === "directory" && row.result.kind === "channel" && row.result.channelId) {
        channel = channelById.get(row.result.channelId);
      } else if (row.kind === "message") {
        channel = channelById.get(row.hit.channelId);
      }
      if (channel && !seen.has(channel.id)) {
        seen.add(channel.id);
        targets.push(channel);
        if (targets.length >= 16) break;
      }
    }
    if (targets.length > 0) onWarmChannels(targets);
  }, [channelById, onWarmChannels, open, rows]);
  useLayoutEffect(() => {
    scrollActiveCommandResultIntoView(rowRefs.current[activeIndex]);
  }, [activeIndex, rows.length]);

  const choose = (row: DialogRow) => {
    if (row.kind === "more") return messages.loadMore();
    if (row.kind === "recent") {
      setFilters({ channel: row.request.channel, from: row.request.from });
      setText(row.request.text);
      inputRef.current?.focus();
      return;
    }
    if (row.kind === "filter-in" || row.kind === "filter-from") {
      setFilters((current) => row.kind === "filter-in"
        ? { ...current, channel: { id: row.channel.id, label: channelTitle(row.channel) } }
        : { ...current, from: row.author });
      setText(pending ? text.slice(0, pending.start) : text);
      inputRef.current?.focus();
      return;
    }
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
  };

  const runnable = !pending && searchIsRunnable(request);
  const status = runnable
    ? messages.status === "loading" ? "Searching messages…"
      : messages.status === "unavailable" ? "Message search is unavailable right now."
        : undefined
    : undefined;

  const quickChannel = !filters.channel ? (initialFilters.channel ?? currentChannel ?? null) : null;
  const addChipClass = (picking: boolean) => cn(
    "inline-flex min-w-0 max-w-[14rem] items-center gap-1 rounded-md px-2 py-1 text-xs transition-colors md:max-w-[18rem]",
    picking
      ? "bg-[color-mix(in_oklch,var(--app-wood-panel-base,oklch(0.83_0.07_76))_22%,transparent)] font-semibold text-[oklch(0.32_0.06_58)]"
      : "bg-[oklch(0.42_0.012_238/0.06)] font-medium text-muted-foreground hover:bg-[oklch(0.42_0.012_238/0.11)] hover:text-foreground",
  );
  const scopeBar = (
    <div role="group" aria-label="Search filters" className="flex min-w-0 flex-wrap items-center gap-1.5">
      {activeChips.map((chip, chipIndex) => (
        <ActiveFilterChip
          key={chip.kind}
          kind={chip.kind}
          label={chip.label}
          title={chip.title}
          selected={chipIndex === selectedChipIndex}
          onEdit={() => toggleFilterPicker(chip.kind)}
          onRemove={() => removeFilter(chip.kind)}
        />
      ))}
      {quickChannel && (
        <button
          type="button"
          title={`Search in #${quickChannel.label}`}
          aria-label={`Add in #${quickChannel.label}`}
          onClick={() => {
            setFilters((current) => ({ ...current, channel: quickChannel }));
            if (pending?.kind === "in") setText(stripPendingFilter(text, pending.start));
            focusInputAtEnd();
          }}
          className={addChipClass(false)}
        >
          <Plus className="size-3 shrink-0 opacity-70" />
          <span className="truncate">#{quickChannel.label}</span>
        </button>
      )}
      {!filters.channel && (
        <button
          type="button"
          aria-label="Filter by channel"
          aria-pressed={pending?.kind === "in"}
          onClick={() => toggleFilterPicker("in")}
          className={addChipClass(pending?.kind === "in")}
        >
          <Hash className="size-3 shrink-0 opacity-70" />
          <span>In</span>
        </button>
      )}
      {!filters.from && (
        <button
          type="button"
          aria-label="Filter by sender"
          aria-pressed={pending?.kind === "from"}
          onClick={() => toggleFilterPicker("from")}
          className={addChipClass(pending?.kind === "from")}
        >
          <AtSign className="size-3 shrink-0 opacity-70" />
          <span>From</span>
        </button>
      )}
    </div>
  );

  let index = -1;
  return (
    <SearchPanel
      open={open}
      title="Search workspace"
      query={text}
      inputRef={inputRef}
      placeholder={filters.channel ? `Search #${filters.channel.label}` : scoped ? "Search here" : `Search ${space?.name ?? "this Space"}`}
      emptyLabel={pending
        ? pending.kind === "in" ? "No conversation by that name" : "Nobody by that name"
        : runnable ? status ?? "No results"
          : "Search messages, pages, conversations and people. Type in: or from: to narrow it."}
      activeIndex={activeIndex}
      resultCount={rows.length}
      scopeBar={scopeBar}
      onInputKeyDown={handleScopeKeyDown}
      onInputMouseDown={() => setSelectedChipIndex(null)}
      onEscape={handleEscape}
      onQueryChange={setText}
      onActiveIndexChange={setActiveIndex}
      onCancel={onCancel}
      onExited={onExited}
      onSubmit={() => {
        const row = rows[activeIndex] ?? rows[0];
        if (row) choose(row);
      }}
    >
      {sections.map((section, sectionIndex) => (
        <div key={section.title ?? `section-${sectionIndex}`} role="group" aria-label={section.title}>
          {section.title && (
            <div className="app-search-panel-section px-[calc(var(--mobile-content-inset,20px)-0.5rem)] pb-1 pt-2.5 text-[11px] font-semibold text-muted-foreground md:px-2.5">
              {section.title}
            </div>
          )}
          {section.rows.map((row) => {
            index += 1;
            const rowIndex = index;
            const common = {
              refCallback: (node: HTMLButtonElement | null) => { rowRefs.current[rowIndex] = node; },
              active: rowIndex === activeIndex,
              onMouseEnter: () => setActiveIndex(rowIndex),
              onSelect: () => choose(row),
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
      {status && rows.length > 0 && (
        <div className="app-search-panel-status px-[calc(var(--mobile-content-inset,20px)-0.5rem)] py-2 text-xs text-muted-foreground md:px-2.5" role="status">{status}</div>
      )}
    </SearchPanel>
  );
});
