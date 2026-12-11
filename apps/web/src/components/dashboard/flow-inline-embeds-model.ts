import { trimTrailingChar } from "@xmatrix/core-mbt";
import {
  githubWorkflowRunFactOf,
  markdownToPageJson,
  messageReferenceSpans,
  parseConnectorInvocation,
  parseLegacyGitHubWorkflowRunBody,
  trimEnd,
  type GitHubWorkflowRunFact,
  type PageDocumentJsonNode,
  type PageMessageEdit,
} from "@xmatrix/protocol";
import { summarizeConnectorCalls } from "./connector-calls-fold";
import { memoryEmbedTargetKey, type InlineMemoryEmbedTarget } from "./message-memory-embeds-model";
import type { GitHubSlipEntry, TimelineItem } from "./workspace-shell-message-model";

/** Explicit link scheme allowing Agents to place a provider's connector call group inline in prose. */
export const CONNECTOR_EMBED_SCHEME = "xmatrix:connector/";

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
  readonly memoryEmbeds: readonly InlineMemoryEmbedTarget[];
  readonly pageEdits: readonly PageMessageEdit[];
  readonly githubSlips: readonly GitHubSlipEntry[];
  readonly connectorGroups: readonly TimelineItem[];
}

export interface MessageInlineEmbedLayout {
  /** Paragraph-level embeds keyed by each `<p>` node's UTF-16 `sourceSpan.start` offset in `body`. */
  readonly byParagraphOffset: ReadonlyMap<number, ParagraphInlineEmbedSlot>;
  /** Items not matched to any `<p>` (e.g., referenced in headings/tables or unreferenced edits) rendered in footer fallback. */
  readonly unplacedMemoryEmbeds: readonly InlineMemoryEmbedTarget[];
  readonly unplacedPageEdits: readonly PageMessageEdit[];
  readonly unplacedGitHubSlips: readonly GitHubSlipEntry[];
  readonly unplacedConnectorGroups: readonly TimelineItem[];
}

const EMPTY_LAYOUT: MessageInlineEmbedLayout = {
  byParagraphOffset: new Map(),
  unplacedMemoryEmbeds: [],
  unplacedPageEdits: [],
  unplacedGitHubSlips: [],
  unplacedConnectorGroups: [],
};

interface ExtractedParagraphRefs {
  readonly offset: number;
  readonly memoryKeys: ReadonlySet<string>;
  readonly pageIds: ReadonlySet<string>;
  readonly githubKeys: ReadonlySet<string>;
  readonly connectorProviders: ReadonlySet<string>;
  readonly urls: ReadonlySet<string>;
}

function collectParagraphInlineRefs(node: PageDocumentJsonNode): ExtractedParagraphRefs | null {
  const offset = node.sourceSpan?.start;
  if (typeof offset !== "number") return null;
  const memoryKeys = new Set<string>();
  const pageIds = new Set<string>();
  const githubKeys = new Set<string>();
  const connectorProviders = new Set<string>();
  const urls = new Set<string>();

  const inspectText = (text: string) => {
    if (!text) return;
    for (const span of messageReferenceSpans(text)) {
      if (span.kind !== "page") continue;
      pageIds.add(span.pageId.toLowerCase());
      const blockId = span.blockId?.trim();
      if (blockId) memoryKeys.add(memoryEmbedTargetKey(span.pageId, blockId));
    }
    for (const match of text.matchAll(GITHUB_PR_URL_RE)) {
      githubKeys.add(`pr:${match[1]!.toLowerCase()}#${match[2]!}`);
    }
    for (const match of text.matchAll(GITHUB_RUN_URL_RE)) {
      githubKeys.add(`run:${match[2]!}`);
    }
    for (const match of text.matchAll(EXTERNAL_URL_RE)) {
      const normalized = normalizeEmbedUrl(match[0]!);
      if (normalized) urls.add(normalized);
    }
  };

  for (const child of node.content ?? []) {
    const marks = child.marks ?? [];
    for (const mark of marks) {
      if (mark.type !== "link") continue;
      const href = typeof mark.attrs?.href === "string" ? mark.attrs.href : "";
      if (!href) continue;
      const connectorProvider = parseConnectorEmbedHref(href);
      if (connectorProvider) {
        connectorProviders.add(connectorProvider);
        continue;
      }
      const prKey = parseGitHubPullRequestUrlKey(href);
      if (prKey) githubKeys.add(prKey);
      const runKey = parseGitHubWorkflowRunUrlKey(href);
      if (runKey) githubKeys.add(runKey);
      const normalized = normalizeEmbedUrl(href);
      if (normalized) urls.add(normalized);
    }
    if (child.type === "text" && child.text) {
      const hasCode = marks.some((mark) => mark.type === "code");
      if (hasCode) {
        const provider = parseConnectorEmbedCode(child.text);
        if (provider) connectorProviders.add(provider);
      }
      inspectText(child.text);
    }
  }

  return { offset, memoryKeys, pageIds, githubKeys, connectorProviders, urls };
}

function collectDocumentParagraphs(doc: PageDocumentJsonNode): ExtractedParagraphRefs[] {
  const out: ExtractedParagraphRefs[] = [];
  const visit = (node: PageDocumentJsonNode) => {
    if (node.type === "paragraph") {
      const extracted = collectParagraphInlineRefs(node);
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

/**
 * Pure deterministic layout planner assigning each Memory embed, PageEdit, absorbed GitHub slip,
 * and absorbed Connector call group to the exact first `<p>` (including bullet items) in `body`
 * that references it. Every input item is placed AT MOST ONCE — either in one paragraph slot or
 * in the corresponding `unplaced*` fallback list, never duplicated and never dropped.
 */
export function planMessageParagraphEmbeds(input: {
  readonly body: string;
  readonly memoryEmbeds?: readonly InlineMemoryEmbedTarget[];
  readonly pageEdits?: readonly PageMessageEdit[];
  readonly ownedGitHubSlips?: readonly GitHubSlipEntry[];
  readonly ownedConnectorGroups?: readonly TimelineItem[];
}): MessageInlineEmbedLayout {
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
      unplacedMemoryEmbeds: memoryEmbeds,
      unplacedPageEdits: pageEdits,
      unplacedGitHubSlips: ownedGitHubSlips,
      unplacedConnectorGroups: ownedConnectorGroups,
    };
  }

  const doc = markdownToPageJson(input.body, { includeSourceSpans: true });
  const paragraphs = collectDocumentParagraphs(doc);
  if (paragraphs.length === 0) {
    return {
      byParagraphOffset: new Map(),
      unplacedMemoryEmbeds: memoryEmbeds,
      unplacedPageEdits: pageEdits,
      unplacedGitHubSlips: ownedGitHubSlips,
      unplacedConnectorGroups: ownedConnectorGroups,
    };
  }

  const placedMemory = new Set<number>();
  const placedEdits = new Set<number>();
  const placedGitHub = new Set<number>();
  const placedConnectors = new Set<number>();
  const byParagraphOffset = new Map<number, ParagraphInlineEmbedSlot>();

  const githubKeysByIndex = ownedGitHubSlips.map((entry) => githubSlipEntryMatchKeys(entry));
  const connectorMetaByIndex = ownedConnectorGroups.map((group) => {
    const calls = group.connectorCalls ?? [group];
    return {
      providers: connectorGroupProviderIds(calls),
      urls: connectorGroupReceiptUrls(calls),
    };
  });

  for (const para of paragraphs) {
    const slotMemory: InlineMemoryEmbedTarget[] = [];
    const slotEdits: PageMessageEdit[] = [];
    const slotGitHub: GitHubSlipEntry[] = [];
    const slotConnectors: TimelineItem[] = [];

    if (para.memoryKeys.size > 0) {
      for (let i = 0; i < memoryEmbeds.length; i += 1) {
        if (placedMemory.has(i)) continue;
        const target = memoryEmbeds[i]!;
        if (para.memoryKeys.has(memoryEmbedTargetKey(target.pageId, target.blockId))) {
          placedMemory.add(i);
          slotMemory.push(target);
        }
      }
    }

    if (para.pageIds.size > 0) {
      for (let i = 0; i < pageEdits.length; i += 1) {
        if (placedEdits.has(i)) continue;
        const edit = pageEdits[i]!;
        if (para.pageIds.has(edit.pageId.toLowerCase())) {
          placedEdits.add(i);
          slotEdits.push(edit);
        }
      }
    }

    if (para.githubKeys.size > 0) {
      for (let i = 0; i < ownedGitHubSlips.length; i += 1) {
        if (placedGitHub.has(i)) continue;
        const entryKeys = githubKeysByIndex[i]!;
        if (entryKeys.some((key) => para.githubKeys.has(key))) {
          placedGitHub.add(i);
          slotGitHub.push(ownedGitHubSlips[i]!);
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
          slotConnectors.push(ownedConnectorGroups[i]!);
        }
      }
    }

    if (slotMemory.length > 0 || slotEdits.length > 0 || slotGitHub.length > 0 || slotConnectors.length > 0) {
      byParagraphOffset.set(para.offset, {
        memoryEmbeds: slotMemory,
        pageEdits: slotEdits,
        githubSlips: slotGitHub,
        connectorGroups: slotConnectors,
      });
    }
  }

  return {
    byParagraphOffset,
    unplacedMemoryEmbeds: memoryEmbeds.filter((_, i) => !placedMemory.has(i)),
    unplacedPageEdits: pageEdits.filter((_, i) => !placedEdits.has(i)),
    unplacedGitHubSlips: ownedGitHubSlips.filter((_, i) => !placedGitHub.has(i)),
    unplacedConnectorGroups: ownedConnectorGroups.filter((_, i) => !placedConnectors.has(i)),
  };
}
