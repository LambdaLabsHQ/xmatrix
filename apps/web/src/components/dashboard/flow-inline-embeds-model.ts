import type { Node as PmNode } from "prosemirror-model";
import { trimTrailingChar } from "@xmatrix/core-mbt";
import {
  githubWorkflowRunFactOf,
  markdownToPageJson,
  messageReferenceSpans,
  normalizeCursorAnchorExcerpt,
  parseConnectorInvocation,
  parseLegacyGitHubWorkflowRunBody,
  trimEnd,
  type GitHubWorkflowRunFact,
  type PageDocumentJsonNode,
  type PageEditCursorAnchor,
  type PageMessageEdit,
} from "@xmatrix/protocol";
import { summarizeConnectorCalls } from "./connector-calls-fold";
import { memoryEmbedTargetKey, type InlineMemoryEmbedTarget } from "./message-memory-embeds-model";
import type { GitHubSlipEntry, TimelineItem } from "./workspace-shell-message-model";

/** Explicit link scheme allowing Agents to place a provider's connector call group inline in prose. */
export const CONNECTOR_EMBED_SCHEME = "xmatrix:connector/";

/** Shared inline pill styling for `[label](xmatrix:connector/<provider>)` across Read and Edit modes. */
export const CONNECTOR_EMBED_LINK_CLASS =
  "inline-flex items-center rounded-[5px] bg-foreground/[0.055] px-1.5 py-[0.5px] text-[0.92em] font-medium text-foreground/85! no-underline!";

const CONNECTOR_PROVIDER_ID_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/iu;
const CONNECTOR_CODE_REF_RE = /^connector:([a-z0-9][a-z0-9_-]{0,63})$/iu;
const GITHUB_PR_URL_RE = /https?:\/\/github\.com\/([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)\/pull\/([1-9][0-9]*)(?:[/?#][^\s)\]>]*)?/giu;
const GITHUB_RUN_URL_RE = /https?:\/\/github\.com\/([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)\/actions\/runs\/([1-9][0-9]*)(?:[/?#][^\s)\]>]*)?/giu;
const GITHUB_RUN_MESSAGE_ID_RE = /^app:github:run:([1-9][0-9]*):/iu;
const CONNECTOR_LINK_SCHEME_RE = /xmatrix:connector\/([a-z0-9][a-z0-9_-]{0,63})(?![a-z0-9_-])/giu;
const CONNECTOR_INLINE_CODE_RE = /`connector:([a-z0-9][a-z0-9_-]{0,63})`/giu;
const EXTERNAL_URL_RE = /https?:\/\/[^\s<>()[\]"'`]+/giu;

export function parseConnectorEmbedHref(href: string): string | null {
  if (!href.startsWith(CONNECTOR_EMBED_SCHEME)) return null;
  const provider = href.slice(CONNECTOR_EMBED_SCHEME.length).trim();
  return CONNECTOR_PROVIDER_ID_RE.test(provider) ? provider.toLowerCase() : null;
}

export function parseConnectorEmbedCode(text: string): string | null {
  const match = CONNECTOR_CODE_REF_RE.exec(text.trim());
  return match ? match[1]!.toLowerCase() : null;
}

export function normalizeEmbedUrl(raw: string): string | null {
  const trimmed = trimEnd(raw.trim(), ".,;:!?。，；：！？）】』》");
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    const pathname = trimTrailingChar(parsed.pathname, "/") || "/";
    return `${parsed.protocol}//${parsed.host.toLowerCase()}${pathname}${parsed.search}`;
  } catch {
    return null;
  }
}

export function parseGitHubPullRequestUrlKey(url: string): string | null {
  const match = /^https?:\/\/github\.com\/([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)\/pull\/([1-9][0-9]*)(?:[/?#]|$)/iu.exec(url.trim());
  return match ? `pr:${match[1]!.toLowerCase()}#${match[2]!}` : null;
}

export function parseGitHubWorkflowRunUrlKey(url: string): string | null {
  const match = /^https?:\/\/github\.com\/([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)\/actions\/runs\/([1-9][0-9]*)(?:[/?#]|$)/iu.exec(url.trim());
  return match ? `run:${match[2]!}` : null;
}

/** Parses typed or legacy workflow-run fact metadata from a timeline item. */
export function resolveWorkflowRunFact(item: TimelineItem): GitHubWorkflowRunFact | undefined {
  if (item.senderKind !== "app" || item.recalledAt || item.sendStatus || item.isEvent) return undefined;
  const fact = githubWorkflowRunFactOf(item.metadata);
  if (fact) return fact;
  if (!item.messageId?.startsWith("app:github:run:")) return undefined;
  return parseLegacyGitHubWorkflowRunBody(item.body);
}

/** Canonical match keys (`pr:owner/repo#N` or `run:<id>`) for a `GitHubSlipEntry`. */
export function githubSlipEntryMatchKeys(entry: GitHubSlipEntry): readonly string[] {
  if (entry.kind === "pull_request") {
    return [`pr:${entry.ref.repository.toLowerCase()}#${entry.ref.number}`];
  }
  const keys = new Set<string>();
  const addRunUrl = (url: string | undefined) => {
    if (!url) return;
    const key = parseGitHubWorkflowRunUrlKey(url);
    if (key) keys.add(key);
  };
  const idMatch = entry.item.messageId ? GITHUB_RUN_MESSAGE_ID_RE.exec(entry.item.messageId) : null;
  if (idMatch) keys.add(`run:${idMatch[1]!}`);
  const fact = resolveWorkflowRunFact(entry.item);
  if (fact) {
    if (fact.kind === "group") {
      for (const run of fact.runs) addRunUrl(run.url);
    } else if (fact.kind === "completed") {
      addRunUrl(fact.run.url);
    } else {
      addRunUrl(fact.run.url);
      addRunUrl(fact.replacedBy.url);
    }
  }
  return [...keys];
}

/** Canonical provider IDs (e.g. `appstoreconnect`) present in a connector call group. */
export function connectorGroupProviderIds(calls: readonly TimelineItem[]): readonly string[] {
  const providers = new Set<string>();
  for (const call of calls) {
    const parsed = parseConnectorInvocation(call.body);
    if (parsed?.provider) providers.add(parsed.provider.toLowerCase());
  }
  if (providers.size === 0) {
    const summary = summarizeConnectorCalls(calls);
    for (const provider of summary.providers) {
      if (provider.id) providers.add(provider.id.toLowerCase());
    }
  }
  return [...providers];
}

/** Normalized receipt URLs emitted by any call in a connector call group. */
export function connectorGroupReceiptUrls(calls: readonly TimelineItem[]): readonly string[] {
  const urls = new Set<string>();
  for (const call of calls) {
    for (const receipt of call.connectorResults ?? []) {
      for (const match of receipt.body.matchAll(EXTERNAL_URL_RE)) {
        const normalized = normalizeEmbedUrl(match[0]!);
        if (normalized) urls.add(normalized);
      }
    }
  }
  return [...urls];
}

export interface MessageInlineEmbedRefs {
  readonly githubKeys: ReadonlySet<string>;
  readonly connectorProviders: ReadonlySet<string>;
  readonly urls: ReadonlySet<string>;
}

/** Fast regex extraction of GitHub PR/run keys, explicit connector embeds, and external URLs from Markdown. */
export function extractMessageInlineEmbedRefs(body: string): MessageInlineEmbedRefs {
  const githubKeys = new Set<string>();
  const connectorProviders = new Set<string>();
  const urls = new Set<string>();
  if (!body) return { githubKeys, connectorProviders, urls };

  for (const match of body.matchAll(GITHUB_PR_URL_RE)) {
    githubKeys.add(`pr:${match[1]!.toLowerCase()}#${match[2]!}`);
  }
  for (const match of body.matchAll(GITHUB_RUN_URL_RE)) {
    githubKeys.add(`run:${match[2]!}`);
  }
  for (const match of body.matchAll(CONNECTOR_LINK_SCHEME_RE)) {
    connectorProviders.add(match[1]!.toLowerCase());
  }
  for (const match of body.matchAll(CONNECTOR_INLINE_CODE_RE)) {
    connectorProviders.add(match[1]!.toLowerCase());
  }
  for (const match of body.matchAll(EXTERNAL_URL_RE)) {
    const normalized = normalizeEmbedUrl(match[0]!);
    if (normalized) urls.add(normalized);
  }
  return { githubKeys, connectorProviders, urls };
}

export interface ParagraphInlineEmbedSlot {
  /** Stable semantic key derived from the slot's placed items so portals survive Read <-> Edit swaps without remounting. */
  readonly slotKey: string;
  readonly memoryEmbeds: readonly InlineMemoryEmbedTarget[];
  readonly pageEdits: readonly PageMessageEdit[];
  readonly githubSlips: readonly GitHubSlipEntry[];
  readonly connectorGroups: readonly TimelineItem[];
}

export interface MessageInlineEmbedLayout {
  /** Paragraph-level embeds keyed by each `<p>` node's UTF-16 `sourceSpan.start` offset in `body`. */
  readonly byParagraphOffset: ReadonlyMap<number, ParagraphInlineEmbedSlot>;
  /** Paragraph-level embeds keyed by 0-based paragraph order in the `pageSchema` AST. */
  readonly byParagraphIndex: ReadonlyMap<number, ParagraphInlineEmbedSlot>;
  /** All placed paragraph slots in document order. */
  readonly orderedSlots: readonly ParagraphInlineEmbedSlot[];
  /** Items not matched to any `<p>` (e.g., referenced in headings/tables or unreferenced edits) rendered in footer fallback. */
  readonly unplacedMemoryEmbeds: readonly InlineMemoryEmbedTarget[];
  readonly unplacedPageEdits: readonly PageMessageEdit[];
  readonly unplacedGitHubSlips: readonly GitHubSlipEntry[];
  readonly unplacedConnectorGroups: readonly TimelineItem[];
}

export interface MessageInlineEmbedItems {
  readonly memoryEmbeds?: readonly InlineMemoryEmbedTarget[];
  readonly pageEdits?: readonly PageMessageEdit[];
  readonly ownedGitHubSlips?: readonly GitHubSlipEntry[];
  readonly ownedConnectorGroups?: readonly TimelineItem[];
}

export interface ProseMirrorParagraphEmbedPlacement {
  readonly paraEndPos: number;
  readonly slot: ParagraphInlineEmbedSlot;
}

const EMPTY_LAYOUT: MessageInlineEmbedLayout = {
  byParagraphOffset: new Map(),
  byParagraphIndex: new Map(),
  orderedSlots: [],
  unplacedMemoryEmbeds: [],
  unplacedPageEdits: [],
  unplacedGitHubSlips: [],
  unplacedConnectorGroups: [],
};

interface ExtractedParagraphRefs {
  readonly offset: number;
  readonly sourceEnd?: number;
  readonly paraIndex: number;
  readonly paraEndPos?: number;
  readonly plainText: string;
  readonly textStart: number;
  readonly textEnd: number;
  readonly memoryKeys: ReadonlySet<string>;
  readonly pageIds: ReadonlySet<string>;
  readonly githubKeys: ReadonlySet<string>;
  readonly connectorProviders: ReadonlySet<string>;
  readonly urls: ReadonlySet<string>;
}

function collectPageReferenceIds(
  text: string,
  sets: { readonly memoryKeys: Set<string>; readonly pageIds: Set<string> },
): void {
  for (const span of messageReferenceSpans(text)) {
    if (span.kind !== "page") continue;
    sets.pageIds.add(span.pageId.toLowerCase());
    const blockId = span.blockId?.trim();
    if (blockId) sets.memoryKeys.add(memoryEmbedTargetKey(span.pageId, blockId));
  }
}

function inspectInlineTextRefs(
  text: string,
  sets: {
    readonly memoryKeys: Set<string>;
    readonly pageIds: Set<string>;
    readonly githubKeys: Set<string>;
    readonly urls: Set<string>;
  },
): void {
  if (!text) return;
  collectPageReferenceIds(text, sets);
  for (const match of text.matchAll(GITHUB_PR_URL_RE)) {
    sets.githubKeys.add(`pr:${match[1]!.toLowerCase()}#${match[2]!}`);
  }
  for (const match of text.matchAll(GITHUB_RUN_URL_RE)) {
    sets.githubKeys.add(`run:${match[2]!}`);
  }
  for (const match of text.matchAll(EXTERNAL_URL_RE)) {
    const normalized = normalizeEmbedUrl(match[0]!);
    if (normalized) sets.urls.add(normalized);
  }
}

function inspectLinkHrefRefs(
  href: string,
  sets: {
    readonly memoryKeys: Set<string>;
    readonly pageIds: Set<string>;
    readonly githubKeys: Set<string>;
    readonly connectorProviders: Set<string>;
    readonly urls: Set<string>;
  },
): void {
  if (!href) return;
  const connectorProvider = parseConnectorEmbedHref(href);
  if (connectorProvider) {
    sets.connectorProviders.add(connectorProvider);
    return;
  }
  collectPageReferenceIds(href, sets);
  const prKey = parseGitHubPullRequestUrlKey(href);
  if (prKey) sets.githubKeys.add(prKey);
  const runKey = parseGitHubWorkflowRunUrlKey(href);
  if (runKey) sets.githubKeys.add(runKey);
  const normalized = normalizeEmbedUrl(href);
  if (normalized) sets.urls.add(normalized);
}

function buildSlotKey(slot: {
  readonly pageEdits: readonly PageMessageEdit[];
  readonly memoryEmbeds: readonly InlineMemoryEmbedTarget[];
  readonly githubSlips: readonly GitHubSlipEntry[];
  readonly connectorGroups: readonly TimelineItem[];
}): string {
  const parts: string[] = [];
  for (const edit of slot.pageEdits) parts.push(`edit:${edit.pageId}`);
  for (const mem of slot.memoryEmbeds) parts.push(`mem:${mem.key}`);
  for (const gh of slot.githubSlips) parts.push(`gh:${githubSlipEntryMatchKeys(gh)[0] ?? "slip"}`);
  for (const group of slot.connectorGroups) parts.push(`conn:${group.id}`);
  return parts.join("|");
}

function collectParagraphInlineRefs(
  node: PageDocumentJsonNode,
  paraIndex: number,
  textCursor: { value: number },
): ExtractedParagraphRefs | null {
  const offset = node.sourceSpan?.start;
  if (typeof offset !== "number") return null;
  const sourceEnd = typeof node.sourceSpan?.end === "number" ? node.sourceSpan.end : undefined;
  const memoryKeys = new Set<string>();
  const pageIds = new Set<string>();
  const githubKeys = new Set<string>();
  const connectorProviders = new Set<string>();
  const urls = new Set<string>();
  const plainParts: string[] = [];

  for (const child of node.content ?? []) {
    const marks = child.marks ?? [];
    for (const mark of marks) {
      if (mark.type !== "link") continue;
      const href = typeof mark.attrs?.href === "string" ? mark.attrs.href : "";
      inspectLinkHrefRefs(href, { memoryKeys, pageIds, githubKeys, connectorProviders, urls });
    }
    if (child.type === "text" && child.text) {
      plainParts.push(child.text);
      const hasCode = marks.some((mark) => mark.type === "code");
      if (hasCode) {
        const provider = parseConnectorEmbedCode(child.text);
        if (provider) connectorProviders.add(provider);
      }
      inspectInlineTextRefs(child.text, { memoryKeys, pageIds, githubKeys, urls });
    } else if (child.type === "hard_break") {
      plainParts.push(" ");
    }
  }

  const plainText = plainParts.join("").replace(/\s+/gu, " ").trim();
  const textStart = textCursor.value;
  const textEnd = textStart + plainText.length;
  textCursor.value = textEnd + 2;

  return {
    offset,
    ...(sourceEnd !== undefined ? { sourceEnd } : {}),
    paraIndex,
    plainText,
    textStart,
    textEnd,
    memoryKeys,
    pageIds,
    githubKeys,
    connectorProviders,
    urls,
  };
}

function collectDocumentParagraphs(doc: PageDocumentJsonNode): ExtractedParagraphRefs[] {
  const out: ExtractedParagraphRefs[] = [];
  let paraIndex = 0;
  const textCursor = { value: 0 };
  const visit = (node: PageDocumentJsonNode) => {
    if (node.type === "paragraph") {
      const extracted = collectParagraphInlineRefs(node, paraIndex++, textCursor);
      if (extracted) out.push(extracted);
      return;
    }
    for (const child of node.content ?? []) {
      visit(child);
    }
  };
  visit(doc);
  return out;
}

function collectProseMirrorParagraphs(doc: PmNode): ExtractedParagraphRefs[] {
  const out: ExtractedParagraphRefs[] = [];
  let paraIndex = 0;
  let textCursor = 0;
  doc.descendants((node, pos) => {
    if (node.type.name !== "paragraph") return true;
    const memoryKeys = new Set<string>();
    const pageIds = new Set<string>();
    const githubKeys = new Set<string>();
    const connectorProviders = new Set<string>();
    const urls = new Set<string>();
    const plainParts: string[] = [];
    node.forEach((child) => {
      for (const mark of child.marks) {
        if (mark.type.name !== "link") continue;
        const href = typeof mark.attrs?.href === "string" ? mark.attrs.href : "";
        inspectLinkHrefRefs(href, { memoryKeys, pageIds, githubKeys, connectorProviders, urls });
      }
      if (child.isText && child.text) {
        plainParts.push(child.text);
        const hasCode = child.marks.some((mark) => mark.type.name === "code");
        if (hasCode) {
          const provider = parseConnectorEmbedCode(child.text);
          if (provider) connectorProviders.add(provider);
        }
        inspectInlineTextRefs(child.text, { memoryKeys, pageIds, githubKeys, urls });
      } else if (child.type.name === "hard_break") {
        plainParts.push(" ");
      }
    });
    const plainText = plainParts.join("").replace(/\s+/gu, " ").trim();
    const textStart = textCursor;
    const textEnd = textStart + plainText.length;
    textCursor = textEnd + 2;
    out.push({
      offset: pos,
      paraIndex: paraIndex++,
      paraEndPos: pos + node.nodeSize,
      plainText,
      textStart,
      textEnd,
      memoryKeys,
      pageIds,
      githubKeys,
      connectorProviders,
      urls,
    });
    return false;
  });
  return out;
}

function resolveCursorAnchorParagraphIndex(
  paragraphs: readonly ExtractedParagraphRefs[],
  anchor: PageEditCursorAnchor,
): number | null {
  if (paragraphs.length === 0) return null;
  const excerpt = normalizeCursorAnchorExcerpt(anchor.paragraphExcerpt);
  const charOffset = typeof anchor.charOffset === "number" && Number.isFinite(anchor.charOffset)
    ? Math.max(0, anchor.charOffset)
    : undefined;
  const measurePos = (para: ExtractedParagraphRefs) =>
    para.sourceEnd !== undefined ? para.offset : para.textStart;

  if (excerpt) {
    const matches: number[] = [];
    for (let i = 0; i < paragraphs.length; i += 1) {
      const text = paragraphs[i]!.plainText;
      if (!text) continue;
      if (text.includes(excerpt) || (text.length >= 16 && excerpt.includes(text))) {
        matches.push(i);
      }
    }
    if (matches.length === 1) return matches[0]!;
    if (matches.length > 1) {
      if (charOffset === undefined) return matches[0]!;
      let best = matches[0]!;
      let bestDist = Math.abs(measurePos(paragraphs[best]!) - charOffset);
      for (let i = 1; i < matches.length; i += 1) {
        const idx = matches[i]!;
        const dist = Math.abs(measurePos(paragraphs[idx]!) - charOffset);
        if (dist < bestDist) {
          best = idx;
          bestDist = dist;
        }
      }
      return best;
    }
  }

  if (charOffset === undefined) return null;

  const hasMarkdownSpans = paragraphs[0]!.sourceEnd !== undefined;
  if (hasMarkdownSpans) {
    for (let i = 0; i < paragraphs.length; i += 1) {
      const para = paragraphs[i]!;
      if (charOffset >= para.offset && charOffset <= (para.sourceEnd ?? para.offset)) {
        return i;
      }
    }
    let preceding = 0;
    for (let i = 0; i < paragraphs.length; i += 1) {
      if (paragraphs[i]!.offset <= charOffset) preceding = i;
      else break;
    }
    return preceding;
  }

  for (let i = 0; i < paragraphs.length; i += 1) {
    const para = paragraphs[i]!;
    if (charOffset >= para.textStart && charOffset <= para.textEnd) {
      return i;
    }
  }
  let preceding = 0;
  for (let i = 0; i < paragraphs.length; i += 1) {
    if (paragraphs[i]!.textStart <= charOffset) preceding = i;
    else break;
  }
  return preceding;
}

function planParagraphEmbedsFromRefs(
  paragraphs: readonly ExtractedParagraphRefs[],
  input: MessageInlineEmbedItems,
): {
  readonly layout: MessageInlineEmbedLayout;
  readonly placements: readonly ProseMirrorParagraphEmbedPlacement[];
} {
  const memoryEmbeds = input.memoryEmbeds ?? [];
  const pageEdits = input.pageEdits ?? [];
  const ownedGitHubSlips = input.ownedGitHubSlips ?? [];
  const ownedConnectorGroups = input.ownedConnectorGroups ?? [];

  if (
    memoryEmbeds.length === 0
    && pageEdits.length === 0
    && ownedGitHubSlips.length === 0
    && ownedConnectorGroups.length === 0
  ) {
    return { layout: EMPTY_LAYOUT, placements: [] };
  }
  if (paragraphs.length === 0) {
    return {
      layout: {
        byParagraphOffset: new Map(),
        byParagraphIndex: new Map(),
        orderedSlots: [],
        unplacedMemoryEmbeds: memoryEmbeds,
        unplacedPageEdits: pageEdits,
        unplacedGitHubSlips: ownedGitHubSlips,
        unplacedConnectorGroups: ownedConnectorGroups,
      },
      placements: [],
    };
  }

  const placedMemory = new Set<number>();
  const placedEdits = new Set<number>();
  const placedGitHub = new Set<number>();
  const placedConnectors = new Set<number>();
  const byParagraphOffset = new Map<number, ParagraphInlineEmbedSlot>();
  const byParagraphIndex = new Map<number, ParagraphInlineEmbedSlot>();
  const orderedSlots: ParagraphInlineEmbedSlot[] = [];
  const placements: ProseMirrorParagraphEmbedPlacement[] = [];

  const githubKeysByIndex = ownedGitHubSlips.map((entry) => githubSlipEntryMatchKeys(entry));
  const connectorMetaByIndex = ownedConnectorGroups.map((group) => {
    const calls = group.connectorCalls ?? [group];
    return {
      providers: connectorGroupProviderIds(calls),
      urls: connectorGroupReceiptUrls(calls),
    };
  });

  const slotBuckets = new Map<
    number,
    {
      memoryEmbeds: InlineMemoryEmbedTarget[];
      pageEdits: PageMessageEdit[];
      githubSlips: GitHubSlipEntry[];
      connectorGroups: TimelineItem[];
    }
  >();
  const ensureBucket = (idx: number) => {
    let bucket = slotBuckets.get(idx);
    if (!bucket) {
      bucket = { memoryEmbeds: [], pageEdits: [], githubSlips: [], connectorGroups: [] };
      slotBuckets.set(idx, bucket);
    }
    return bucket;
  };

  for (let paraIdx = 0; paraIdx < paragraphs.length; paraIdx += 1) {
    const para = paragraphs[paraIdx]!;

    if (para.memoryKeys.size > 0) {
      for (let i = 0; i < memoryEmbeds.length; i += 1) {
        if (placedMemory.has(i)) continue;
        const target = memoryEmbeds[i]!;
        if (para.memoryKeys.has(memoryEmbedTargetKey(target.pageId, target.blockId))) {
          placedMemory.add(i);
          ensureBucket(paraIdx).memoryEmbeds.push(target);
        }
      }
    }

    if (para.pageIds.size > 0) {
      for (let i = 0; i < pageEdits.length; i += 1) {
        if (placedEdits.has(i)) continue;
        const edit = pageEdits[i]!;
        if (para.pageIds.has(edit.pageId.toLowerCase())) {
          placedEdits.add(i);
          ensureBucket(paraIdx).pageEdits.push(edit);
        }
      }
    }

    if (para.githubKeys.size > 0) {
      for (let i = 0; i < ownedGitHubSlips.length; i += 1) {
        if (placedGitHub.has(i)) continue;
        const entryKeys = githubKeysByIndex[i]!;
        if (entryKeys.some((key) => para.githubKeys.has(key))) {
          placedGitHub.add(i);
          ensureBucket(paraIdx).githubSlips.push(ownedGitHubSlips[i]!);
        }
      }
    }

    if (para.connectorProviders.size > 0 || para.urls.size > 0) {
      for (let i = 0; i < ownedConnectorGroups.length; i += 1) {
        if (placedConnectors.has(i)) continue;
        const meta = connectorMetaByIndex[i]!;
        const matchesProvider = meta.providers.some((provider) => para.connectorProviders.has(provider));
        const matchesUrl = !matchesProvider && meta.urls.some((url) => para.urls.has(url));
        if (matchesProvider || matchesUrl) {
          placedConnectors.add(i);
          ensureBucket(paraIdx).connectorGroups.push(ownedConnectorGroups[i]!);
        }
      }
    }
  }

  // Pass 2: Place unreferenced PageEdits beneath the paragraph where the Agent's
  // cursor rested at commit time (strictly scoped to anchors targeting this message).
  for (let i = 0; i < pageEdits.length; i += 1) {
    if (placedEdits.has(i)) continue;
    const edit = pageEdits[i]!;
    const anchor = edit.cursorAnchor;
    if (!anchor) continue;
    if (edit.messageId && anchor.blockId !== edit.messageId) continue;
    const targetParaIdx = resolveCursorAnchorParagraphIndex(paragraphs, anchor);
    if (targetParaIdx === null) continue;
    placedEdits.add(i);
    ensureBucket(targetParaIdx).pageEdits.push(edit);
  }

  for (let paraIdx = 0; paraIdx < paragraphs.length; paraIdx += 1) {
    const bucket = slotBuckets.get(paraIdx);
    if (!bucket) continue;
    const para = paragraphs[paraIdx]!;
    const slot: ParagraphInlineEmbedSlot = {
      slotKey: buildSlotKey(bucket),
      memoryEmbeds: bucket.memoryEmbeds,
      pageEdits: bucket.pageEdits,
      githubSlips: bucket.githubSlips,
      connectorGroups: bucket.connectorGroups,
    };
    byParagraphOffset.set(para.offset, slot);
    byParagraphIndex.set(para.paraIndex, slot);
    orderedSlots.push(slot);
    if (typeof para.paraEndPos === "number") {
      placements.push({ paraEndPos: para.paraEndPos, slot });
    }
  }

  return {
    layout: {
      byParagraphOffset,
      byParagraphIndex,
      orderedSlots,
      unplacedMemoryEmbeds: memoryEmbeds.filter((_, i) => !placedMemory.has(i)),
      unplacedPageEdits: pageEdits.filter((_, i) => !placedEdits.has(i)),
      unplacedGitHubSlips: ownedGitHubSlips.filter((_, i) => !placedGitHub.has(i)),
      unplacedConnectorGroups: ownedConnectorGroups.filter((_, i) => !placedConnectors.has(i)),
    },
    placements,
  };
}

/**
 * Pure deterministic layout planner assigning each Memory embed, PageEdit, absorbed GitHub slip,
 * and absorbed Connector call group to the exact first `<p>` (including bullet items) in `body`
 * that references it. Every input item is placed AT MOST ONCE — either in one paragraph slot or
 * in the corresponding `unplaced*` fallback list, never duplicated and never dropped.
 */
export function planMessageParagraphEmbeds(
  input: { readonly body: string } & MessageInlineEmbedItems,
): MessageInlineEmbedLayout {
  const memoryEmbeds = input.memoryEmbeds ?? [];
  const pageEdits = input.pageEdits ?? [];
  const ownedGitHubSlips = input.ownedGitHubSlips ?? [];
  const ownedConnectorGroups = input.ownedConnectorGroups ?? [];
  if (
    memoryEmbeds.length === 0
    && pageEdits.length === 0
    && ownedGitHubSlips.length === 0
    && ownedConnectorGroups.length === 0
  ) {
    return EMPTY_LAYOUT;
  }
  if (!input.body.trim()) {
    return {
      byParagraphOffset: new Map(),
      byParagraphIndex: new Map(),
      orderedSlots: [],
      unplacedMemoryEmbeds: memoryEmbeds,
      unplacedPageEdits: pageEdits,
      unplacedGitHubSlips: ownedGitHubSlips,
      unplacedConnectorGroups: ownedConnectorGroups,
    };
  }
  const doc = markdownToPageJson(input.body, { includeSourceSpans: true });
  return planParagraphEmbedsFromRefs(collectDocumentParagraphs(doc), input).layout;
}

/**
 * Runs the EXACT SAME pure paragraph-embed matching planner over a live ProseMirror `DocNode`
 * so `LiveBlockEditor` places every inline Memory, PageEdit, GitHub, and Connector card
 * beneath the exact same paragraph as Read mode with zero duplication and zero drift.
 */
export function planProseMirrorParagraphEmbeds(
  doc: PmNode,
  input: MessageInlineEmbedItems,
): readonly ProseMirrorParagraphEmbedPlacement[] {
  return planParagraphEmbedsFromRefs(collectProseMirrorParagraphs(doc), input).placements;
}
