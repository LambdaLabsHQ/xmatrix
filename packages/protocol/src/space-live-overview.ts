import type { PageBriefingTone } from "./pages.js";
import { isQuietMessage } from "./block-fold.js";
import { unwrapMarkdownLinks } from "./conversation-name.js";
import { isSpaceLiveSourceMetadata } from "./space-flow-subscription.js";

/** Marker in `channel.metadata.createdBy` for a Space's managed Live Overview Flow. */
export const LIVE_OVERVIEW_CHANNEL_CREATED_BY = "xmatrix-live-overview" as const;
export const LIVE_OVERVIEW_CHANNEL_TITLE = "Live Overview" as const;
export const LIVE_OVERVIEW_CHANNEL_ID_METADATA_KEY = "liveOverviewChannelId" as const;

/** True when a channel is a Space's managed or bound Live Overview Flow. */
export function isLiveOverviewChannel(
  channel: { readonly id?: string | null; readonly metadata?: Record<string, unknown> | null } | null | undefined,
  spaceMetadata?: Record<string, unknown> | null,
): boolean {
  if (!channel) return false;
  if (channel.metadata?.createdBy === LIVE_OVERVIEW_CHANNEL_CREATED_BY) return true;
  const boundId = typeof spaceMetadata?.[LIVE_OVERVIEW_CHANNEL_ID_METADATA_KEY] === "string"
    ? spaceMetadata[LIVE_OVERVIEW_CHANNEL_ID_METADATA_KEY].trim()
    : "";
  return Boolean(channel.id && boundId && channel.id === boundId);
}

/**
 * True when a Flow timeline belongs to a Live Overview channel (managed, Space-bound,
 * or carrying persisted Space live-source blocks such as `space:flows` / `space:pages`).
 */
export function isLiveOverviewTimeline(
  channel: { readonly id?: string | null; readonly metadata?: Record<string, unknown> | null } | null | undefined,
  spaceMetadata: Record<string, unknown> | null | undefined,
  messages: ReadonlyArray<{ readonly metadata?: Record<string, unknown> | null }>,
): boolean {
  if (isLiveOverviewChannel(channel, spaceMetadata)) return true;
  return messages.some((message) => isSpaceLiveSourceMetadata(message.metadata));
}

export interface LiveOverviewDigestItem {
  readonly topic: string;
  readonly tone: PageBriefingTone;
  readonly figures: readonly string[];
  readonly body: string;
  readonly channelIds: readonly string[];
  readonly pageIds: readonly string[];
}

export interface LiveOverviewDigestCall {
  readonly title: string;
  readonly text: string;
  readonly channelId?: string;
}

export interface LiveOverviewDigest {
  readonly lead: string | null;
  readonly items: readonly LiveOverviewDigestItem[];
  readonly topCall: LiveOverviewDigestCall | null;
  readonly updatedAt: string;
}

export interface PersonalRestrictedOverviewFlow {
  readonly channelId: string;
  readonly name: string;
  readonly summary: string | null;
  readonly updatedAt: string;
}

export interface PersonalRestrictedOverviewPage {
  readonly pageId: string;
  readonly title: string;
  readonly summary: string | null;
  readonly updatedAt: string;
  readonly headRevision: number;
}

export interface LiveOverviewDocumentBlock {
  readonly messageId: string;
  readonly body: string;
  readonly updatedAt: string;
}

export interface SpaceLiveOverviewRead {
  readonly enabled: boolean;
  readonly channelId: string | null;
  readonly channelName: string | null;
  readonly channelExists: boolean;
  readonly activeAgentCount: number;
  readonly rulesPageId: string | null;
  readonly rulesPageTitle: string | null;
  readonly baselinePrompt: string;
  readonly canManage: boolean;
  readonly digest: LiveOverviewDigest | null;
  readonly blocks: readonly LiveOverviewDocumentBlock[];
  readonly personalRestricted: {
    readonly flows: readonly PersonalRestrictedOverviewFlow[];
    readonly pages: readonly PersonalRestrictedOverviewPage[];
  };
}

export interface LiveOverviewSourceBlock {
  readonly messageId?: string;
  readonly body: string;
  readonly metadata?: Record<string, unknown> | null;
  readonly sentAt?: string;
  readonly editedAt?: string;
  readonly recalledAt?: string | null;
  readonly parentMessageId?: string | null;
  readonly senderKind?: string;
}

const CHANNEL_REF_RE = /\bchannel:([a-z0-9-]{8,64})\b/giu;
const PAGE_REF_RE = /\bpage:([a-z0-9-]{8,64})(?:#[^\s)）]*)?/giu;
const FIGURE_RE = /(?:~?\$[\d,.]+(?:[kKmM]|\/[a-z]+)?|\bv?\d+\.\d+\.\d+(?:-[a-z0-9.]+)?\b|\b\d+(?:\.\d+)?%|\b\d+\/\d+\b|\b\d{1,2}-\d{2}\b)/gu;

const RISK_RE = /(?:需要你决定|需要你确认|待决定|待确认|待处理|待决策|待拍板|拍板|安全核实|截止|尽快|阻塞|告警|故障|异常|误拦|到期|风险|停续|耗尽|不可用|decision|needs?\s+your\s+(?:decision|call|input)|blocker|risk|alert|outage|failed|critical)/iu;
const WIN_RE = /(?:已落地|已上线|已发布|已通过|已修复|已验|已就绪|闭环|全量上线|shipped|launched|merged|fixed|resolved|verified)/iu;
const SHIFT_RE = /(?:推进中|近期进展|进行中|待验|待审|待定|选型|排期|跟进|in progress|recent progress|pending|review|planning)/iu;

const BOLD_TOPIC_SEPARATORS = new Set(["：", ":", "—", "–", "-"]);

function isJsWhitespace(ch: string): boolean {
  return /\s/u.test(ch);
}

function extractHeadingText(trimmed: string): string | null {
  let hashes = 0;
  while (hashes < 3 && hashes < trimmed.length && trimmed[hashes] === "#") hashes += 1;
  if (hashes > 0 && hashes < trimmed.length && isJsWhitespace(trimmed[hashes]!)) {
    let start = hashes + 1;
    while (start < trimmed.length && isJsWhitespace(trimmed[start]!)) start += 1;
    return start < trimmed.length ? trimmed.slice(start) : null;
  }
  if (trimmed.startsWith("**") && trimmed.endsWith("**") && trimmed.length > 4 && trimmed.length <= 64) {
    const inner = trimmed.slice(2, -2).trim();
    if (inner.length > 0 && !inner.includes("*")) return inner;
  }
  return null;
}

function extractLeadLine(trimmed: string): string | null {
  if (trimmed.startsWith(">")) {
    const rest = trimmed.replace(/^>+\s*/u, "").trim();
    return rest.length > 0 ? stripMarkdownNoise(rest) : null;
  }
  if (trimmed.startsWith("#") || trimmed.startsWith("```") || trimmed === "---" || trimmed === "***") {
    return null;
  }
  const plain = stripMarkdownNoise(trimmed);
  return plain.length >= 8 ? plain : null;
}

function extractBulletText(trimmed: string): string | null {
  if (trimmed.length < 2 || (trimmed[0] !== "-" && trimmed[0] !== "*") || !isJsWhitespace(trimmed[1]!)) return null;
  const rest = trimmed.slice(2).trim();
  return rest.length > 0 ? rest : null;
}

function extractBoldTopic(rawBullet: string): { readonly topic: string; readonly body: string } | null {
  if (!rawBullet.startsWith("**")) return null;
  const close = rawBullet.indexOf("**", 2);
  if (close <= 2 || close - 2 > 80) return null;
  const topic = rawBullet.slice(2, close);
  if (topic.includes("*")) return null;
  let idx = close + 2;
  const afterClose = idx;
  while (idx < rawBullet.length && isJsWhitespace(rawBullet[idx]!)) idx += 1;
  if (idx < rawBullet.length && BOLD_TOPIC_SEPARATORS.has(rawBullet[idx]!)) {
    idx += 1;
    while (idx < rawBullet.length && isJsWhitespace(rawBullet[idx]!)) idx += 1;
    return { topic, body: rawBullet.slice(idx) };
  }
  return idx > afterClose ? { topic, body: rawBullet.slice(idx) } : null;
}

function extractColonTopic(plainBullet: string): { readonly topic: string; readonly body: string } | null {
  let colon = -1;
  const limit = Math.min(plainBullet.length, 49);
  for (let i = 0; i < limit; i += 1) {
    const ch = plainBullet[i]!;
    if (ch === "：" || ch === ":") {
      colon = i;
      break;
    }
  }
  if (colon < 2 || colon > 48) return null;
  const body = plainBullet.slice(colon + 1).trim();
  return body ? { topic: plainBullet.slice(0, colon).trim(), body } : null;
}

function stripMarkdownNoise(text: string): string {
  return unwrapMarkdownLinks(text)
    .replace(/`([^`]+)`/gu, "$1")
    .replace(/\*\*([^*]+)\*\*/gu, "$1")
    .replace(/__([^_]+)__/gu, "$1")
    .replace(CHANNEL_REF_RE, "")
    .replace(PAGE_REF_RE, "")
    .replace(/[（(][\s·,，、;；-]*[)）]/gu, "")
    .replace(/\s+/gu, " ")
    .trim();
}

function extractMatches(re: RegExp, text: string, limit: number): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const match of text.matchAll(re)) {
    const val = (match[1] ?? match[0] ?? "").trim();
    if (!val || seen.has(val)) continue;
    seen.add(val);
    out.push(val);
    if (out.length >= limit) break;
  }
  return out;
}

function inferTone(sectionHeading: string, lineText: string): PageBriefingTone {
  const combined = `${sectionHeading} ${lineText}`;
  if (RISK_RE.test(combined)) return "risk";
  if (WIN_RE.test(combined)) return "win";
  if (SHIFT_RE.test(combined)) return "shift";
  return "note";
}

function isDecisionHeading(heading: string): boolean {
  return /(?:需要你决定|需要你确认|待决定|待确认|待处理|待决策|待拍板|拍板|decisions?|needs?\s+(?:your\s+)?(?:decision|call|input)|action\s+(?:items?|needed))/iu.test(heading);
}

function truncateChars(text: string, max: number): string {
  const chars = [...text];
  return chars.length <= max ? text : `${chars.slice(0, max - 1).join("")}…`;
}

const MAX_LIVE_OVERVIEW_DOCUMENT_BLOCKS = 12;

function isLiveOverviewContentBlock(block: LiveOverviewSourceBlock): boolean {
  if (!block.body || !block.body.trim()) return false;
  if (block.recalledAt) return false;
  if (block.parentMessageId) return false;
  if (block.senderKind === "system") return false;
  if (block.metadata && isQuietMessage(block.metadata)) return false;
  if (block.body.trimStart().startsWith("```comment")) return false;
  return true;
}

/** Projects top-level non-quiet Live Overview document blocks for direct rendering in Hybrid Overview. */
export function extractLiveOverviewDocumentBlocks(
  blocks: readonly LiveOverviewSourceBlock[],
  fallbackUpdatedAt?: string,
): LiveOverviewDocumentBlock[] {
  return blocks
    .filter(isLiveOverviewContentBlock)
    .slice(0, MAX_LIVE_OVERVIEW_DOCUMENT_BLOCKS)
    .map((block, index) => ({
      messageId: block.messageId?.trim() || `block-${index + 1}`,
      body: block.body,
      updatedAt: block.editedAt ?? block.sentAt ?? fallbackUpdatedAt ?? "",
    }));
}

/**
 * Pure deterministic extractor that projects a Live Overview Flow's top-level
 * live document blocks into a compact `LiveOverviewDigest` for mobile headers
 * (`PhoneOverviewEntry`) and compact previews without any extra LLM call.
 */
export function extractLiveOverviewDigest(
  blocks: readonly LiveOverviewSourceBlock[],
  fallbackUpdatedAt?: string,
): LiveOverviewDigest | null {
  const contentBlocks = blocks.filter(isLiveOverviewContentBlock);
  if (contentBlocks.length === 0) return null;

  let latestMs = 0;
  let updatedAt = fallbackUpdatedAt ?? "";
  let explicitLead: string | null = null;
  const items: LiveOverviewDigestItem[] = [];
  let topCall: LiveOverviewDigestCall | null = null;
  const sectionTitles: string[] = [];

  for (const block of contentBlocks) {
    const candidateAt = block.editedAt ?? block.sentAt;
    if (candidateAt) {
      const parsed = Date.parse(candidateAt);
      if (Number.isFinite(parsed) && parsed >= latestMs) {
        latestMs = parsed;
        updatedAt = candidateAt;
      }
    }

    let currentHeading = "";
    for (const rawLine of block.body.split(/\r?\n/u)) {
      const trimmed = rawLine.trim();
      if (!trimmed) continue;
      const headingText = extractHeadingText(trimmed);
      if (headingText !== null) {
        currentHeading = stripMarkdownNoise(headingText);
        if (currentHeading && sectionTitles.length < 4 && !sectionTitles.includes(currentHeading)) {
          sectionTitles.push(currentHeading);
        }
        continue;
      }
      const rawBullet = extractBulletText(trimmed);
      if (rawBullet === null) {
        if (!explicitLead && items.length === 0 && !topCall) {
          const candidateLead = extractLeadLine(trimmed);
          if (candidateLead) explicitLead = truncateChars(candidateLead, 180);
        }
        continue;
      }
      const channelIds = extractMatches(CHANNEL_REF_RE, rawBullet, 3);
      const pageIds = extractMatches(PAGE_REF_RE, rawBullet, 3);
      const figures = extractMatches(FIGURE_RE, rawBullet, 2);

      const boldTopic = extractBoldTopic(rawBullet);
      const plainBullet = boldTopic ? null : stripMarkdownNoise(rawBullet);
      const colonTopic = plainBullet ? extractColonTopic(plainBullet) : null;
      const rawTopic = boldTopic ? stripMarkdownNoise(boldTopic.topic)
        : colonTopic ? colonTopic.topic
        : currentHeading || "Update";
      const rawBody = boldTopic ? stripMarkdownNoise(boldTopic.body)
        : colonTopic ? colonTopic.body
        : plainBullet ?? "";
      const topic = truncateChars(rawTopic, 48);
      const body = truncateChars(rawBody, 220);
      if (!topic && !body) continue;

      if (!topCall && isDecisionHeading(currentHeading)) {
        topCall = {
          title: topic || truncateChars(body, 48),
          text: body || topic,
          ...(channelIds[0] ? { channelId: channelIds[0] } : {}),
        };
      }
      if (items.length < 4) {
        items.push({
          topic: topic || "Update",
          tone: inferTone(currentHeading, rawBullet),
          figures,
          body: body || topic,
          channelIds,
          pageIds,
        });
      }
    }
  }

  if (items.length === 0 && !topCall) {
    const firstPlain = stripMarkdownNoise(contentBlocks[0]!.body);
    if (!firstPlain) return null;
    return {
      lead: truncateChars(firstPlain, 180),
      items: [],
      topCall: null,
      updatedAt: updatedAt || new Date().toISOString(),
    };
  }

  const leadParts = items.slice(0, 2).map((item) =>
    item.figures.length > 0 ? `${item.topic}（${item.figures[0]}）` : item.topic,
  );
  const lead = explicitLead
    ?? (leadParts.length > 0
      ? truncateChars(
          topCall
            ? `${topCall.title}：${topCall.text}`
            : `${leadParts.join(" · ")} — ${items[0]!.body}`,
          180,
        )
      : null);

  return {
    lead,
    items: items.slice(0, 3),
    topCall,
    updatedAt: updatedAt || new Date().toISOString(),
  };
}
