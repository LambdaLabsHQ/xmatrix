import { isChannelActivity, voiceHandoffOf, type ChannelMessage } from "@xmatrix/protocol";
import { compactText } from "./voice-utils";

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

export function isOpenVoicePage(
  page: Pick<VoiceSpacePageSummary, "accessMode"> | undefined,
): boolean {
  return page?.accessMode === "open";
}

export function isOpenVoiceChannel(
  channel: Pick<VoiceSpaceChannelSummary, "mode"> | undefined,
): boolean {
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

export function estimateRealtimeTokens(text: string): number {
  let tokens = 0;
  for (const ch of text) {
    tokens += ch.codePointAt(0)! > 0x7f ? 1.5 : 0.35;
  }
  return Math.ceil(tokens);
}

export function toVoiceChannelMessageEntry(
  msg: ChannelMessage,
  includeAuthorUserId = true,
): VoiceChannelMessageEntry | null {
  const body = (msg.body ?? "").trim();
  if (!body) return null;
  const author = (msg.from?.label || msg.from?.agentName || msg.from?.kind || "member").trim();
  const authorUserId =
    includeAuthorUserId && msg.from?.kind === "user"
      ? msg.from.userId ||
        (msg.from.identityId?.startsWith("user:") ? msg.from.identityId.slice(5) : undefined)
      : undefined;
  return {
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
  };
}

export function normalizeChannelMessagesForVoice(
  messages: readonly ChannelMessage[],
): VoiceChannelMessageEntry[] {
  const entries: VoiceChannelMessageEntry[] = [];
  for (const msg of messages) {
    if (msg.recalledAt || msg.deletedAt || voiceHandoffOf(msg.metadata)) continue;
    const entry = toVoiceChannelMessageEntry(msg, true);
    if (entry) entries.push(entry);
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

export function formatSpaceDirectory(input: {
  spaceName: string;
  pages: readonly VoiceSpacePageSummary[];
  channels: readonly VoiceSpaceChannelSummary[];
  activeSurface?: VoiceActiveSurface;
}): string {
  const lines: string[] = [`[xMatrix Space Directory] Space: "${input.spaceName || "Workspace"}"`];
  if (input.activeSurface) {
    const kind =
      input.activeSurface.kind === "channel"
        ? "Channel"
        : input.activeSurface.kind === "page"
          ? "Page"
          : "Space overview";
    lines.push(
      `Current view: ${kind} "${input.activeSurface.title}" (id: ${input.activeSurface.id})`,
    );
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
      list.sort(
        (a, b) => (a.position ?? "").localeCompare(b.position ?? "") || a.title.localeCompare(b.title),
      );
    }
    let emitted = 0;
    const visit = (parentId: string | null, depth: number) => {
      for (const page of childrenByParent.get(parentId) ?? []) {
        if (emitted >= MAX_DIRECTORY_PAGES) return;
        const indent = "  ".repeat(Math.min(depth + 1, 5));
        lines.push(`${indent}- ${compactText(page.title || "Untitled", 80)} [page:${page.pageId}]`);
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
    for (const ch of input.channels.slice(0, MAX_DIRECTORY_CHANNELS)) {
      const note = compactText(ch.topic || ch.summary || "", 72);
      lines.push(
        `  - #${compactText(ch.name || ch.id, 64)} [channel:${ch.id}]${note ? ` — ${note}` : ""}`,
      );
    }
    if (input.channels.length > MAX_DIRECTORY_CHANNELS) {
      lines.push(`  … (+${input.channels.length - MAX_DIRECTORY_CHANNELS} more channels)`);
    }
  }
  return lines.join("\n").slice(0, MAX_READ_ITEM_CHARS);
}

export function formatChannelContentForVoice(input: {
  channelId: string;
  channelTitle: string;
  messages: readonly VoiceChannelMessageEntry[];
  tokenBudget: number;
  maxItemChars?: number;
}): string[] {
  if (input.messages.length === 0) return [];
  const header = `[xMatrix Channel Content] "${input.channelTitle}" (channel:${input.channelId}, ${input.messages.length} messages)`;
  const fullBlocks: string[] = [];
  let usedTokens = estimateRealtimeTokens(header);
  let oldestIncluded = input.messages.length;

  for (let i = input.messages.length - 1; i >= 0; i -= 1) {
    const entry = input.messages[i]!;
    const body = entry.body.length <= 2_200 ? entry.body : `${entry.body.slice(0, 2_199)}…`;
    const formatted = `#${entry.sequence ?? i + 1} [${entry.author}]${entry.editedAt ? " (edited)" : ""}:\n${body}`;
    const cost = estimateRealtimeTokens(formatted) + 6;
    if (fullBlocks.length > 0 && usedTokens + cost > input.tokenBudget) break;
    fullBlocks.push(formatted);
    usedTokens += cost;
    oldestIncluded = i;
  }
  fullBlocks.reverse();

  const sections: string[] = [];
  if (oldestIncluded > 0) {
    const outlineLines = [
      `Earlier messages overview (1..${oldestIncluded} of ${input.messages.length}):`,
    ];
    const remainingBudget = Math.max(250, input.tokenBudget - usedTokens);
    let outlineTokens = estimateRealtimeTokens(outlineLines[0]!);
    for (let i = 0; i < oldestIncluded; i += 1) {
      const m = input.messages[i]!;
      const line = `  #${m.sequence ?? i + 1} [${m.author}]: ${compactText(m.body, 110)}`;
      const lineCost = estimateRealtimeTokens(line) + 2;
      if (outlineTokens + lineCost > remainingBudget) {
        outlineLines.push(
          `  … (${oldestIncluded - i} more earlier messages; call [[read_channel:${input.channelId}]] if needed)`,
        );
        break;
      }
      outlineLines.push(line);
      outlineTokens += lineCost;
    }
    sections.push(outlineLines.join("\n"));
  }
  sections.push(fullBlocks.join("\n\n"));
  return splitIntoBoundedBlocks(header, sections.join("\n\n"), input.maxItemChars ?? MAX_READ_ITEM_CHARS);
}

export function formatPageContentForVoice(input: {
  pageId: string;
  pageTitle: string;
  markdown: string;
  tokenBudget: number;
  maxItemChars?: number;
}): string[] {
  const trimmed = input.markdown.trim();
  if (!trimmed) return [];
  const header = `[xMatrix Page Content] "${input.pageTitle}" (page:${input.pageId})`;
  let bounded = trimmed;
  const est = estimateRealtimeTokens(bounded);
  if (est > input.tokenBudget) {
    const approxChars = Math.max(
      400,
      Math.floor(bounded.length * (input.tokenBudget / Math.max(1, est)) * 0.92),
    );
    bounded = `${bounded.slice(0, approxChars).trim()}\n\n… (page truncated to fit live voice budget)`;
  }
  return splitIntoBoundedBlocks(header, bounded, input.maxItemChars ?? MAX_READ_ITEM_CHARS);
}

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
  return `[Live Page Update] "${pageTitle}" updated lines:\n${addedLines.slice(0, 16).join("\n")}`.slice(
    0,
    MAX_LIVE_DIFF_CHARS,
  );
}

function normalizeLookup(raw: string): string {
  return raw
    .trim()
    .replace(/^["'「『《#(]+|["'」』》)]+$/gu, "")
    .replace(/^(?:page|channel)\s*:\s*/iu, "")
    .replace(/\s+/gu, " ")
    .toLowerCase();
}

function resolveVoiceTarget<T>(
  query: string,
  items: readonly T[],
  getId: (item: T) => string,
  getName: (item: T) => string,
  stripHash = false,
): T | null {
  const rawNeedle = normalizeLookup(query);
  const needle = stripHash ? rawNeedle.replace(/^#/u, "") : rawNeedle;
  if (!needle) return null;
  return (
    items.find((x) => getId(x).toLowerCase() === needle) ??
    items.find((x) => normalizeLookup(getName(x)) === needle) ??
    items.find((x) => normalizeLookup(getName(x)).includes(needle)) ??
    items.find((x) => {
      const name = normalizeLookup(getName(x));
      return name.length >= 2 && needle.includes(name);
    }) ??
    null
  );
}

export function resolveVoicePageTarget(
  query: string,
  pages: readonly VoiceSpacePageSummary[],
): VoiceSpacePageSummary | null {
  return resolveVoiceTarget(query, pages, (p) => p.pageId, (p) => p.title);
}

export function resolveVoiceChannelTarget(
  query: string,
  channels: readonly VoiceSpaceChannelSummary[],
): VoiceSpaceChannelSummary | null {
  return resolveVoiceTarget(query, channels, (c) => c.id, (c) => c.name, true);
}

export function formatToolReadResult(label: string, blocks: readonly string[]): string {
  if (blocks.length === 0) return `${label}: (empty)`;
  return `${label}\n${blocks.join("\n\n")}`.slice(0, MAX_TOOL_RESULT_CHARS);
}
