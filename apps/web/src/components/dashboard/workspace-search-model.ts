/**
 * Search in one Space: what is being looked for (text plus the `in:` and
 * `from:` filters), how that is written as a query string, and
 * the searches a reader ran recently. Pure; no React.
 */
import type { AppView } from "./workspace-shell-navigation";
import { userSpaceLocalState, type UserSpaceLocalScope } from "@/lib/user-space-local-state";

/** Who wrote it: a person by user id, an Agent by name (its Instances share no author id). */
export type SearchAuthor =
  | { kind: "user"; userId: string; label: string }
  | { kind: "agent"; name: string; label: string };

export type SearchResultScope = "all" | "flow" | "memory";

export type SearchFilters = {
  /** Only this conversation and its threads. */
  channel?: { id: string; label: string };
  from?: SearchAuthor;
};

export type SearchRequest = SearchFilters & { text: string };

export type RecentSearchVisit =
  | { kind: "channel"; id: string }
  | { kind: "page"; id: string };

export function searchHasFilters(filters: SearchFilters): boolean {
  return Boolean(filters.channel || filters.from);
}

/** A search the Hub can run: some text, or a filter on its own. */
export function searchIsRunnable(request: SearchRequest): boolean {
  return Boolean(request.text.trim()) || searchHasFilters(request);
}

/** The Hub's `from=` value. */
export function searchAuthorParam(author: SearchAuthor): string {
  return author.kind === "user" ? `user:${author.userId}` : `agent:${author.name}`;
}

/** A search as a query string (`q`, `in`, `from`): its key, and how recent searches are stored. */
export function searchRequestParams(request: SearchRequest): URLSearchParams {
  const params = new URLSearchParams();
  const text = request.text.trim();
  if (text) params.set("q", text);
  if (request.channel) {
    params.set("in", request.channel.id);
    params.set("inLabel", request.channel.label);
  }
  if (request.from) {
    params.set("from", searchAuthorParam(request.from));
    params.set("fromLabel", request.from.label);
  }
  return params;
}

/** The reverse of `searchRequestParams`. */
export function searchRequestFromParams(params: URLSearchParams): SearchRequest {
  const request: SearchRequest = { text: params.get("q")?.trim() ?? "" };
  const channelId = params.get("in")?.trim();
  if (channelId) request.channel = { id: channelId, label: params.get("inLabel")?.trim() || channelId };
  const from = params.get("from")?.trim() ?? "";
  const at = from.indexOf(":");
  const id = from.slice(at + 1).trim();
  const label = params.get("fromLabel")?.trim() || id;
  if (at > 0 && id) {
    const kind = from.slice(0, at);
    if (kind === "user") request.from = { kind, userId: id, label };
    if (kind === "agent") request.from = { kind, name: id, label };
  }
  return request;
}

export function searchRequestKey(request: SearchRequest): string {
  return searchRequestParams(request).toString();
}

/** How a search reads in one line: `deploy in #general from Yiming`. */
export function searchRequestLabel(request: SearchRequest): string {
  return [
    request.text.trim() ? `“${request.text.trim()}”` : "",
    request.channel ? `in #${request.channel.label}` : "",
    request.from ? `from ${request.from.label}` : "",
  ].filter(Boolean).join(" ");
}

const RECENT_SEARCHES_LIMIT = 6;
const recentSearches = userSpaceLocalState<string[]>("recent-searches", (stored) =>
  Array.isArray(stored) ? stored.filter((item): item is string => typeof item === "string")
    .slice(0, RECENT_SEARCHES_LIMIT) : undefined);

/** The reader's recent searches in this Space, newest first. Kept on this device only. */
export function readRecentSearches(scope: UserSpaceLocalScope): SearchRequest[] {
  return (recentSearches.read(scope) ?? [])
    .map((item) => searchRequestFromParams(new URLSearchParams(item))).filter(searchIsRunnable);
}

export function rememberRecentSearch(scope: UserSpaceLocalScope, request: SearchRequest): void {
  if (!searchIsRunnable(request)) return;
  const key = searchRequestKey(request);
  const next = [key, ...readRecentSearches(scope).map(searchRequestKey).filter((item) => item !== key)]
    .slice(0, RECENT_SEARCHES_LIMIT);
  recentSearches.write(scope, next);
}

const RECENT_VISITS_LIMIT = 6;
const recentSearchVisits = userSpaceLocalState<string[]>("recent-search-visits", (stored) =>
  Array.isArray(stored) ? stored.filter((item): item is string => typeof item === "string")
    .slice(0, RECENT_VISITS_LIMIT) : undefined);

function parseRecentVisit(raw: string): RecentSearchVisit | null {
  const colon = raw.indexOf(":");
  if (colon <= 0) return null;
  const kind = raw.slice(0, colon);
  const id = raw.slice(colon + 1).trim();
  if (!id) return null;
  if (kind === "channel") return { kind, id };
  if (kind === "page") return { kind, id };
  return null;
}

function serializeRecentVisit(visit: RecentSearchVisit): string {
  return `${visit.kind}:${visit.id}`;
}

/** Recently opened Flows and Memories in this Space, newest first. Kept per user on this device. */
export function readRecentSearchVisits(scope: UserSpaceLocalScope): RecentSearchVisit[] {
  return (recentSearchVisits.read(scope) ?? [])
    .map(parseRecentVisit)
    .filter((item): item is RecentSearchVisit => item !== null);
}

export function rememberRecentSearchVisit(scope: UserSpaceLocalScope, visit: RecentSearchVisit): void {
  if (!visit.id.trim()) return;
  const key = serializeRecentVisit(visit);
  const next = [key, ...readRecentSearchVisits(scope).map(serializeRecentVisit).filter((item) => item !== key)]
    .slice(0, RECENT_VISITS_LIMIT);
  recentSearchVisits.write(scope, next);
}

export function isMacLikePlatform(): boolean {
  return typeof navigator !== "undefined" && /Mac|iP(hone|ad)/u.test(navigator.platform);
}

export function desktopSearchShortcutLabel(): string {
  return isMacLikePlatform() ? "⌘⇧F" : "Ctrl+Shift+F";
}

export function desktopFindShortcutLabel(): string {
  return isMacLikePlatform() ? "⌘F" : "Ctrl+F";
}

export function desktopExpandSearchShortcutLabel(): string {
  return isMacLikePlatform() ? "⌘↵" : "Ctrl+↵";
}

/** True when the reader currently has non-empty selected text (so ⌘K / Ctrl+K never steals editor link-insert). */
export function hasActiveTextSelection(): boolean {
  if (typeof document === "undefined" || typeof window === "undefined") return false;
  const active = document.activeElement;
  if (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement) {
    if (typeof active.selectionStart === "number" && typeof active.selectionEnd === "number") {
      return active.selectionStart !== active.selectionEnd;
    }
  }
  const selection = window.getSelection();
  return Boolean(selection && !selection.isCollapsed && selection.toString().length > 0);
}

/**
 * Places in the app search can open by name, so no destination needs to be
 * found on the rail first.
 */
export const SEARCH_DESTINATIONS: ReadonlyArray<{ view: AppView; label: string; keywords: string }> = [
  { view: "pages", label: "Memory", keywords: "memory pages docs documents" },
  { view: "messages", label: "Flow", keywords: "flow channels conversations messages" },
  { view: "status", label: "Agents", keywords: "agents machines status overview harness runtime computers daemons" },
  { view: "apps", label: "Apps", keywords: "apps connectors integrations github" },
  { view: "import", label: "Import", keywords: "import migrate notion obsidian evernote slack raft multica t3 orca docs markdown" },
  { view: "team", label: "Team", keywords: "team members people invite roles" },
  { view: "activity", label: "Activity", keywords: "activity events" },
  { view: "settings", label: "Settings", keywords: "settings preferences secrets appearance" },
];

export function matchingSearchDestinations(text: string): typeof SEARCH_DESTINATIONS {
  const needle = text.trim().toLowerCase();
  if (!needle) return [];
  return SEARCH_DESTINATIONS.filter((destination) =>
    destination.label.toLowerCase().startsWith(needle) ||
    destination.keywords.split(" ").some((word) => word.startsWith(needle)));
}

/** Splits text around every case-insensitive occurrence of `needle`, for highlighting. */
export function searchHighlightParts(text: string, needle: string): Array<{ text: string; match: boolean }> {
  const wanted = needle.trim().toLocaleLowerCase();
  if (!wanted) return [{ text, match: false }];
  const lower = text.toLocaleLowerCase();
  const parts: Array<{ text: string; match: boolean }> = [];
  let from = 0;
  for (let at = lower.indexOf(wanted); at >= 0; at = lower.indexOf(wanted, from)) {
    if (at > from) parts.push({ text: text.slice(from, at), match: false });
    parts.push({ text: text.slice(at, at + wanted.length), match: true });
    from = at + wanted.length;
  }
  if (from < text.length) parts.push({ text: text.slice(from), match: false });
  return parts;
}
