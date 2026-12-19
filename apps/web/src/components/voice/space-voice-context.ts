import { isChannelActivity, voiceHandoffOf, type ChannelMessage } from "@xmatrix/protocol";

/**
 * Pure Space-level context builder, live diff engine, and target resolver for
 * xMatrix Live Voice.
 *
 * Kept DOM/React/provider-free so it stays reusable across Codex Realtime v3
 * and future official Realtime API transports, and unit-testable under Node.
 */

export interface VoiceSpacePageSummary {
  pageId: string;
  parentPageId?: string | null;
  title: string;
  position?: string;
  accessMode?: "open" | "restricted";
}

export interface VoiceSpaceChannelSummary {
  id: string;
  name: string;
  topic?: string | null;
  summary?: string | null;
  mode?: "open" | "closed";
}

export interface VoiceChannelMessageEntry {
  id: string;
  sequence?: number;
  author: string;
  authorUserId?: string;
  agentName?: string;
  instanceId?: string;
  kind?: string;
  body: string;
  editedAt?: string | null;
  isActivity?: boolean;
  isNornCard?: boolean;
}

export type VoiceActiveSurface =
  | { kind: "channel"; id: string; title: string; isRestricted?: boolean }
  | { kind: "page"; id: string; title: string; isRestricted?: boolean }
  | { kind: "space"; id: string; title: string; isRestricted?: boolean };

/**
 * Shared fail-closed P0#2 audience predicates for open Voice sessions.
 * Used for on-demand directory reads and live `SpaceVoiceWatcher` monitoring so closed
 * Channels and restricted Pages never leak into an open-channel Voice session.
 */
export function isOpenVoicePage(page: Pick<VoiceSpacePageSummary, "accessMode"> | undefined): boolean {
  return page?.accessMode === "open";
}

export function isOpenVoiceChannel(channel: Pick<VoiceSpaceChannelSummary, "mode"> | undefined): boolean {
  return channel?.mode === "open";
}

export function isOpenChannelIdForVoice(
  channelId: string,
  channels: readonly VoiceSpaceChannelSummary[],
): boolean {
  return isOpenVoiceChannel(channels.find((c) => c.id === channelId));
}

const MAX_READ_ITEM_CHARS = 3_400;
const MAX_DIRECTORY_PAGES = 100;
const MAX_DIRECTORY_CHANNELS = 40;
const MAX_LIVE_DIFF_CHARS = 3_600;
const MAX_TOOL_RESULT_CHARS = 6_400;

function compactSingleLine(raw: string | null | undefined, maxChars: number): string {
  const normalized = (raw ?? "").replace(/\s+/gu, " ").trim();
  if (normalized.length <= maxChars) return normalized;
  return `${normalized.slice(0, Math.max(1, maxChars - 1))}…`;
}

/**
 * Conservative token estimator aligned with Codex v3's 8,192-token startup cap:
 * non-ASCII (including CJK) counts heavier so multi-byte Chinese channels never
 * overflow the backend startup budget.
 */
export function estimateRealtimeTokens(text: string): number {
  let tokens = 0;
  for (const ch of text) {
    tokens += ch.codePointAt(0)! > 0x7f ? 1.5 : 0.35;
  }
  return Math.ceil(tokens);
}

export function normalizeChannelMessagesForVoice(
  messages: readonly ChannelMessage[],
): VoiceChannelMessageEntry[] {
  const entries: VoiceChannelMessageEntry[] = [];
  for (const msg of messages) {
    if (msg.recalledAt || msg.deletedAt || voiceHandoffOf(msg.metadata)) continue;
    const body = (msg.body ?? "").trim();
    if (!body) continue;
    const author = (msg.from?.label || msg.from?.agentName || msg.from?.kind || "member").trim();
    const authorUserId =
      msg.from?.kind === "user"
        ? msg.from.userId ||
          (msg.from.identityId?.startsWith("user:") ? msg.from.identityId.slice("user:".length) : undefined)
        : undefined;
    entries.push({
      id: msg.messageId,
      ...(typeof msg.sequence === "number" ? { sequence: msg.sequence } : {}),
      author,
      ...(authorUserId ? { authorUserId } : {}),
      ...(msg.from?.agentName ? { agentName: msg.from.agentName } : {}),
      ...(msg.from?.instanceId ? { instanceId: msg.from.instanceId } : {}),
      kind: msg.from?.kind,
      body,
      editedAt: msg.editedAt ?? null,
      ...(isChannelActivity(msg.metadata) ? { isActivity: true } : {}),
      ...(msg.messageId.startsWith("norn:") ? { isNornCard: true } : {}),
    });
  }
  return entries;
}

function splitIntoBoundedBlocks(header: string, text: string, maxChars: number): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  const limit = Math.max(400, maxChars - header.length - 4);
  if (trimmed.length <= limit) return [`${header}\n${trimmed}`];

  const chunks: string[] = [];
  let remaining = trimmed;
  let part = 1;
  while (remaining.length > 0) {
    let cut = remaining.length <= limit ? remaining.length : remaining.lastIndexOf("\n", limit);
    if (cut < Math.floor(limit * 0.45)) cut = limit;
    const slice = remaining.slice(0, cut).trim();
    remaining = remaining.slice(cut).trim();
    if (slice) {
      const suffix = remaining.length > 0 || part > 1 ? ` (part ${part})` : "";
      chunks.push(`${header}${suffix}\n${slice}`);
      part += 1;
    }
  }
  return chunks;
}

/**
 * Formats the Space's visible Page hierarchy and Channel index so the voice
 * companion always knows every Page and Channel it can read or open.
 */
export function formatSpaceDirectory(input: {
  spaceName: string;
  pages: readonly VoiceSpacePageSummary[];
  channels: readonly VoiceSpaceChannelSummary[];
  activeSurface?: VoiceActiveSurface;
}): string {
  const lines: string[] = [`[xMatrix Space Directory] Space: "${input.spaceName || "Workspace"}"`];
  if (input.activeSurface) {
    const surfaceKind =
      input.activeSurface.kind === "channel"
        ? "Channel"
        : input.activeSurface.kind === "page"
          ? "Page"
          : "Space overview";
    lines.push(`Current view: ${surfaceKind} "${input.activeSurface.title}" (id: ${input.activeSurface.id})`);
  }

  if (input.pages.length > 0) {
    lines.push(`Pages (${input.pages.length}):`);
    const knownIds = new Set(input.pages.map((p) => p.pageId));
    const childrenByParent = new Map<string | null, VoiceSpacePageSummary[]>();
    for (const page of input.pages) {
      const parent = page.parentPageId && knownIds.has(page.parentPageId) ? page.parentPageId : null;
      const list = childrenByParent.get(parent) ?? [];
      list.push(page);
      childrenByParent.set(parent, list);
    }
    for (const list of childrenByParent.values()) {
      list.sort((a, b) => (a.position ?? "").localeCompare(b.position ?? "") || a.title.localeCompare(b.title));
    }
    let emitted = 0;
    const visit = (parentId: string | null, depth: number) => {
      for (const page of childrenByParent.get(parentId) ?? []) {
        if (emitted >= MAX_DIRECTORY_PAGES) return;
        const indent = "  ".repeat(Math.min(depth + 1, 5));
        lines.push(`${indent}- ${compactSingleLine(page.title || "Untitled", 80)} [page:${page.pageId}]`);
        emitted += 1;
        visit(page.pageId, depth + 1);
      }
    };
    visit(null, 0);
    if (input.pages.length > emitted) {
      lines.push(`  … (+${input.pages.length - emitted} more pages)`);
    }
  } else {
    lines.push("Pages: (none loaded yet; call [[list_space]] to refresh)");
  }

  if (input.channels.length > 0) {
    lines.push(`Channels (${input.channels.length}):`);
    for (const channel of input.channels.slice(0, MAX_DIRECTORY_CHANNELS)) {
      const note = compactSingleLine(channel.topic || channel.summary || "", 72);
      const suffix = note ? ` — ${note}` : "";
      lines.push(`  - #${compactSingleLine(channel.name || channel.id, 64)} [channel:${channel.id}]${suffix}`);
    }
    if (input.channels.length > MAX_DIRECTORY_CHANNELS) {
      lines.push(`  … (+${input.channels.length - MAX_DIRECTORY_CHANNELS} more channels)`);
    }
  }

  return lines.join("\n").slice(0, MAX_READ_ITEM_CHARS);
}

function formatMessageEntry(entry: VoiceChannelMessageEntry, index: number, maxBodyChars: number): string {
  const seqLabel = entry.sequence !== undefined ? `#${entry.sequence}` : `#${index + 1}`;
  const editedTag = entry.editedAt ? " (edited)" : "";
  const body = entry.body.length <= maxBodyChars
    ? entry.body
    : `${entry.body.slice(0, maxBodyChars - 1)}…`;
  return `${seqLabel} [${entry.author}]${editedTag}:\n${body}`;
}

/**
 * Packs a Channel's full message history into token-budgeted developer items.
 * Preserves verbatim bodies for as many recent messages as fit, and prepends a
 * compact outline for older messages when a channel is very long.
 */
export function formatChannelContentForVoice(input: {
  channelId: string;
  channelTitle: string;
  messages: readonly VoiceChannelMessageEntry[];
  tokenBudget: number;
  maxItemChars?: number;
}): string[] {
  const maxItemChars = input.maxItemChars ?? MAX_READ_ITEM_CHARS;
  if (input.messages.length === 0) return [];

  const header = `[xMatrix Channel Content] "${input.channelTitle}" (channel:${input.channelId}, ${input.messages.length} messages)`;
  const fullBlocks: string[] = [];
  let usedTokens = estimateRealtimeTokens(header);
  let oldestIncluded = input.messages.length;

  for (let i = input.messages.length - 1; i >= 0; i -= 1) {
    const formatted = formatMessageEntry(input.messages[i]!, i, 2_200);
    const cost = estimateRealtimeTokens(formatted) + 6;
    if (fullBlocks.length > 0 && usedTokens + cost > input.tokenBudget) {
      break;
    }
    fullBlocks.push(formatted);
    usedTokens += cost;
    oldestIncluded = i;
  }
  fullBlocks.reverse();

  const sections: string[] = [];
  if (oldestIncluded > 0) {
    const outlineLines = [`Earlier messages overview (1..${oldestIncluded} of ${input.messages.length}):`];
    const remainingBudget = Math.max(250, input.tokenBudget - usedTokens);
    let outlineTokens = estimateRealtimeTokens(outlineLines[0]!);
    for (let i = 0; i < oldestIncluded; i += 1) {
      const m = input.messages[i]!;
      const seqLabel = m.sequence !== undefined ? `#${m.sequence}` : `#${i + 1}`;
      const line = `  ${seqLabel} [${m.author}]: ${compactSingleLine(m.body, 110)}`;
      const lineCost = estimateRealtimeTokens(line) + 2;
      if (outlineTokens + lineCost > remainingBudget) {
        outlineLines.push(`  … (${oldestIncluded - i} more earlier messages; call [[read_channel:${input.channelId}]] if needed)`);
        break;
      }
      outlineLines.push(line);
      outlineTokens += lineCost;
    }
    sections.push(outlineLines.join("\n"));
  }
  sections.push(fullBlocks.join("\n\n"));

  return splitIntoBoundedBlocks(header, sections.join("\n\n"), maxItemChars);
}

/** Formats a Page's full markdown body into bounded developer context blocks. */
export function formatPageContentForVoice(input: {
  pageId: string;
  pageTitle: string;
  markdown: string;
  tokenBudget: number;
  maxItemChars?: number;
}): string[] {
  const maxItemChars = input.maxItemChars ?? MAX_READ_ITEM_CHARS;
  const trimmed = input.markdown.trim();
  if (!trimmed) return [];

  const header = `[xMatrix Page Content] "${input.pageTitle}" (page:${input.pageId})`;
  let bounded = trimmed;
  if (estimateRealtimeTokens(bounded) > input.tokenBudget) {
    const ratio = input.tokenBudget / Math.max(1, estimateRealtimeTokens(bounded));
    const approxChars = Math.max(400, Math.floor(bounded.length * ratio * 0.92));
    bounded = `${bounded.slice(0, approxChars).trim()}\n\n… (page truncated to fit live voice budget)`;
  }
  return splitIntoBoundedBlocks(header, bounded, maxItemChars);
}

/**
 * Computes a concise line-level diff when the active Page document changes live.
 */
export function diffPageDocument(
  previousText: string | null,
  nextText: string,
  pageTitle: string,
): string | null {
  const nextClean = nextText.trim();
  if (!nextClean || previousText === null) return null;
  const prevClean = previousText.trim();
  if (prevClean === nextClean) return null;

  const prevLines = new Set(prevClean.split(/\r?\n/u).map((l) => l.trim()).filter(Boolean));
  const addedLines = nextClean
    .split(/\r?\n/u)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !prevLines.has(l));

  if (addedLines.length === 0) {
    return `[Live Page Update] "${pageTitle}": content was shortened or removed (now ${nextClean.length} chars).`;
  }
  const snippet = addedLines.slice(0, 16).join("\n");
  return `[Live Page Update] "${pageTitle}" updated lines:\n${snippet}`.slice(0, MAX_LIVE_DIFF_CHARS);
}

function normalizeLookup(raw: string): string {
  return raw
    .trim()
    .replace(/^["'「『《#(]+|["'」』》)]+$/gu, "")
    .replace(/^(?:page|channel)\s*:\s*/iu, "")
    .replace(/\s+/gu, " ")
    .toLowerCase();
}

export function resolveVoicePageTarget(
  query: string,
  pages: readonly VoiceSpacePageSummary[],
): VoiceSpacePageSummary | null {
  const needle = normalizeLookup(query);
  if (!needle) return null;

  return (
    pages.find((p) => p.pageId.toLowerCase() === needle) ??
    pages.find((p) => normalizeLookup(p.title) === needle) ??
    pages.find((p) => normalizeLookup(p.title).includes(needle)) ??
    pages.find((p) => {
      const title = normalizeLookup(p.title);
      return title.length >= 2 && needle.includes(title);
    }) ??
    null
  );
}

export function resolveVoiceChannelTarget(
  query: string,
  channels: readonly VoiceSpaceChannelSummary[],
): VoiceSpaceChannelSummary | null {
  const needle = normalizeLookup(query).replace(/^#/u, "");
  if (!needle) return null;

  return (
    channels.find((c) => c.id.toLowerCase() === needle) ??
    channels.find((c) => normalizeLookup(c.name) === needle) ??
    channels.find((c) => normalizeLookup(c.name).includes(needle)) ??
    channels.find((c) => {
      const name = normalizeLookup(c.name);
      return name.length >= 2 && needle.includes(name);
    }) ??
    null
  );
}

export function formatToolReadResult(label: string, blocks: readonly string[]): string {
  if (blocks.length === 0) return `${label}: (empty)`;
  return `${label}\n${blocks.join("\n\n")}`.slice(0, MAX_TOOL_RESULT_CHARS);
}
