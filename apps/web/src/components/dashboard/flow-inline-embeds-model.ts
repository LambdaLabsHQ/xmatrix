import {
  fieBuildSlotKey,
  fieCollapsePlainText,
  fieExtractTextEmbedRefs,
  fieNormalizeEmbedUrl,
  fieParseConnectorEmbedCode,
  fieParseConnectorEmbedHref,
  fieParseGitHubPullRequestUrlKey,
  fieParseGitHubRunMessageId,
  fieParseGitHubWorkflowRunUrlKey,
  fiePlanParagraphEmbeds,
  type MbtParagraphEmbedInput,
} from "#mbt/cache_history_models";
import type { Node as PmNode } from "prosemirror-model";
import {
  githubWorkflowRunFactOf,
  markdownToPageJson,
  messageReferenceSpans,
  normalizeCursorAnchorExcerpt,
  parseConnectorInvocation,
  parseLegacyGitHubWorkflowRunBody,
  type GitHubWorkflowRunFact,
  type PageDocumentJsonNode,
  type PageMessageEdit,
} from "@xmatrix/protocol";
import { summarizeConnectorCalls } from "./connector-calls-fold";
import { memoryEmbedTargetKey, type InlineMemoryEmbedTarget } from "./message-memory-embeds-model";
import type { GitHubSlipEntry, TimelineItem } from "./workspace-shell-message-model";

/** Explicit link scheme allowing Agents to place a provider's connector call group inline in prose. */
export const CONNECTOR_EMBED_SCHEME = "xmatrix:connector/";

/** Shared inline pill styling for `[label](xmatrix:connector/<provider>)` across Read and Edit modes. */
export const CONNECTOR_EMBED_LINK_CLASS =
  "inline-flex items-center rounded-[5px] bg-foreground/[0.055] px-1.5 py-[0.5px] text-[0.92em] font-medium text-foreground/85! no-underline! cursor-pointer transition-colors duration-120 motion-reduce:transition-none hover:bg-foreground/[0.09] focus-visible:bg-foreground/[0.09] focus-visible:outline-none";

export function parseConnectorEmbedHref(href: string): string | null {
  return fieParseConnectorEmbedHref(href) ?? null;
}

export function parseConnectorEmbedCode(text: string): string | null {
  return fieParseConnectorEmbedCode(text) ?? null;
}

export function normalizeEmbedUrl(raw: string): string | null {
  return fieNormalizeEmbedUrl(raw) ?? null;
}

export function parseGitHubPullRequestUrlKey(url: string): string | null {
  return fieParseGitHubPullRequestUrlKey(url) ?? null;
}

export function parseGitHubWorkflowRunUrlKey(url: string): string | null {
  return fieParseGitHubWorkflowRunUrlKey(url) ?? null;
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
  const idKey = entry.item.messageId ? fieParseGitHubRunMessageId(entry.item.messageId) : undefined;
  if (idKey) keys.add(idKey);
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
      for (const url of fieExtractTextEmbedRefs(receipt.body, false).urls) {
        urls.add(url);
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

/** Fast scanner extracting GitHub PR/run keys, explicit connector embeds, and external URLs from Markdown. */
export function extractMessageInlineEmbedRefs(body: string): MessageInlineEmbedRefs {
  const extracted = fieExtractTextEmbedRefs(body, true);
  return {
    githubKeys: new Set(extracted.githubKeys),
    connectorProviders: new Set(extracted.connectorProviders),
    urls: new Set(extracted.urls),
  };
}

export interface ParagraphInlineEmbedSlot {
  readonly slotKey: string;
  readonly memoryEmbeds: readonly InlineMemoryEmbedTarget[];
  readonly pageEdits: readonly PageMessageEdit[];
  readonly githubSlips: readonly GitHubSlipEntry[];
  readonly connectorGroups: readonly TimelineItem[];
}

export interface MessageInlineEmbedLayout {
  readonly byParagraphOffset: ReadonlyMap<number, ParagraphInlineEmbedSlot>;
  readonly byParagraphIndex: ReadonlyMap<number, ParagraphInlineEmbedSlot>;
  readonly orderedSlots: readonly ParagraphInlineEmbedSlot[];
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

interface ExtractedParagraphNode {
  readonly input: MbtParagraphEmbedInput;
  readonly paraEndPos?: number;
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
  const extracted = fieExtractTextEmbedRefs(text, false);
  for (const key of extracted.githubKeys) sets.githubKeys.add(key);
  for (const url of extracted.urls) sets.urls.add(url);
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

function collectParagraphInlineRefs(
  node: PageDocumentJsonNode,
  paraIndex: number,
  textCursor: { value: number },
): ExtractedParagraphNode | null {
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
      if (marks.some((mark) => mark.type === "code")) {
        const provider = parseConnectorEmbedCode(child.text);
        if (provider) connectorProviders.add(provider);
      }
      inspectInlineTextRefs(child.text, { memoryKeys, pageIds, githubKeys, urls });
    } else if (child.type === "hard_break") {
      plainParts.push(" ");
    }
  }

  const plainText = fieCollapsePlainText(plainParts.join(""));
  const textStart = textCursor.value;
  const textEnd = textStart + plainText.length;
  textCursor.value = textEnd + 2;

  return {
    input: {
      offset,
      hasSourceEnd: sourceEnd !== undefined,
      sourceEnd: sourceEnd ?? offset,
      paraIndex,
      textStart,
      textEnd,
      plainText,
      memoryKeys: [...memoryKeys],
      pageIds: [...pageIds],
      githubKeys: [...githubKeys],
      connectorProviders: [...connectorProviders],
      urls: [...urls],
    },
  };
}

function collectDocumentParagraphs(doc: PageDocumentJsonNode): ExtractedParagraphNode[] {
  const out: ExtractedParagraphNode[] = [];
  let paraIndex = 0;
  const textCursor = { value: 0 };
  const visit = (node: PageDocumentJsonNode) => {
    if (node.type === "paragraph") {
      const extracted = collectParagraphInlineRefs(node, paraIndex++, textCursor);
      if (extracted) out.push(extracted);
      return;
    }
    for (const child of node.content ?? []) visit(child);
  };
  visit(doc);
  return out;
}

function collectProseMirrorParagraphs(doc: PmNode): ExtractedParagraphNode[] {
  const out: ExtractedParagraphNode[] = [];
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
        if (child.marks.some((mark) => mark.type.name === "code")) {
          const provider = parseConnectorEmbedCode(child.text);
          if (provider) connectorProviders.add(provider);
        }
        inspectInlineTextRefs(child.text, { memoryKeys, pageIds, githubKeys, urls });
      } else if (child.type.name === "hard_break") {
        plainParts.push(" ");
      }
    });
    const plainText = fieCollapsePlainText(plainParts.join(""));
    const textStart = textCursor;
    const textEnd = textStart + plainText.length;
    textCursor = textEnd + 2;
    out.push({
      paraEndPos: pos + node.nodeSize,
      input: {
        offset: pos,
        hasSourceEnd: false,
        sourceEnd: pos,
        paraIndex: paraIndex++,
        textStart,
        textEnd,
        plainText,
        memoryKeys: [...memoryKeys],
        pageIds: [...pageIds],
        githubKeys: [...githubKeys],
        connectorProviders: [...connectorProviders],
        urls: [...urls],
      },
    });
    return false;
  });
  return out;
}

function planParagraphEmbedsFromRefs(
  paragraphs: readonly ExtractedParagraphNode[],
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

  const githubKeysByItem = ownedGitHubSlips.map((entry) => githubSlipEntryMatchKeys(entry));
  const connectorMetaByItem = ownedConnectorGroups.map((group) => {
    const calls = group.connectorCalls ?? [group];
    return {
      providers: connectorGroupProviderIds(calls),
      urls: connectorGroupReceiptUrls(calls),
    };
  });

  const plan = fiePlanParagraphEmbeds(
    paragraphs.map((p) => p.input),
    memoryEmbeds.map((m) => memoryEmbedTargetKey(m.pageId, m.blockId)),
    pageEdits.map((e) => e.pageId.toLowerCase()),
    pageEdits.map((e) => e.messageId ?? ""),
    pageEdits.map((e) => Boolean(e.cursorAnchor)),
    pageEdits.map((e) => e.cursorAnchor?.blockId ?? ""),
    pageEdits.map((e) => normalizeCursorAnchorExcerpt(e.cursorAnchor?.paragraphExcerpt) ?? ""),
    pageEdits.map((e) => typeof e.cursorAnchor?.charOffset === "number" && Number.isFinite(e.cursorAnchor.charOffset)),
    pageEdits.map((e) => e.cursorAnchor?.charOffset ?? 0),
    githubKeysByItem.map((keys) => [...keys]),
    connectorMetaByItem.map((m) => [...m.providers]),
    connectorMetaByItem.map((m) => [...m.urls]),
  );

  const byParagraphOffset = new Map<number, ParagraphInlineEmbedSlot>();
  const byParagraphIndex = new Map<number, ParagraphInlineEmbedSlot>();
  const orderedSlots: ParagraphInlineEmbedSlot[] = [];
  const placements: ProseMirrorParagraphEmbedPlacement[] = [];

  for (const s of plan.slots) {
    const paraNode = paragraphs[s.paraIndex]!;
    const slotEdits = s.editIndices.map((idx) => pageEdits[idx]!);
    const slotMemory = s.memoryIndices.map((idx) => memoryEmbeds[idx]!);
    const slotGitHub = s.githubIndices.map((idx) => ownedGitHubSlips[idx]!);
    const slotConnectors = s.connectorIndices.map((idx) => ownedConnectorGroups[idx]!);
    const slot: ParagraphInlineEmbedSlot = {
      slotKey: fieBuildSlotKey(
        slotEdits.map((e) => e.pageId),
        slotMemory.map((m) => m.key),
        s.githubIndices.map((idx) => githubKeysByItem[idx]?.[0] ?? ""),
        slotConnectors.map((g) => g.id),
      ),
      memoryEmbeds: slotMemory,
      pageEdits: slotEdits,
      githubSlips: slotGitHub,
      connectorGroups: slotConnectors,
    };
    byParagraphOffset.set(paraNode.input.offset, slot);
    byParagraphIndex.set(paraNode.input.paraIndex, slot);
    orderedSlots.push(slot);
    if (typeof paraNode.paraEndPos === "number") {
      placements.push({ paraEndPos: paraNode.paraEndPos, slot });
    }
  }

  return {
    layout: {
      byParagraphOffset,
      byParagraphIndex,
      orderedSlots,
      unplacedMemoryEmbeds: plan.unplacedMemoryIndices.map((i) => memoryEmbeds[i]!),
      unplacedPageEdits: plan.unplacedEditIndices.map((i) => pageEdits[i]!),
      unplacedGitHubSlips: plan.unplacedGitHubIndices.map((i) => ownedGitHubSlips[i]!),
      unplacedConnectorGroups: plan.unplacedConnectorIndices.map((i) => ownedConnectorGroups[i]!),
    },
    placements,
  };
}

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

export function planProseMirrorParagraphEmbeds(
  doc: PmNode,
  input: MessageInlineEmbedItems,
): readonly ProseMirrorParagraphEmbedPlacement[] {
  return planParagraphEmbedsFromRefs(collectProseMirrorParagraphs(doc), input).placements;
}
