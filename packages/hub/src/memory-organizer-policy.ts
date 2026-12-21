import {
  memoryOrganizerActionGate,
  memoryOrganizerCreateGuard,
  memoryOrganizerRunEligibility,
  memoryOrganizerWriteGuard,
  type MemoryOrganizerActionGate,
  type MemoryOrganizerCreateGuard,
  type MemoryOrganizerRunEligibility,
  type MemoryOrganizerWriteGuard,
} from "@xmatrix/core-mbt";
import {
  pageBlocks,
  pageOutline,
  pageSection,
  replacePageSection,
  utf8ByteLength,
} from "@xmatrix/protocol";
import { evaluateSpaceFeatureFlag } from "./block-revision-flag";
import type { Env } from "./types";

/** A Flow must stay quiet (no new messages or in-place edits) for at least this long before organizing. */
export const MEMORY_ORGANIZER_QUIET_THRESHOLD_MS = 10 * 60_000;
/** Minimum cooldown after a completed Memory Organizer run on a Flow before organizing it again. */
export const MEMORY_ORGANIZER_COOLDOWN_MS = 30 * 60_000;
/** Deferral interval when an Agent is actively running/working inside the Flow. */
export const MEMORY_ORGANIZER_ACTIVE_AGENT_DEFER_MS = 120_000;
/** Deferral interval when an earlier Memory Organizer task for this Flow is still in flight. */
export const MEMORY_ORGANIZER_IN_FLIGHT_DEFER_MS = 60_000;
/** Minimum total characters for a single-message Flow to qualify for Layer-2 Memory organization. */
export const MEMORY_ORGANIZER_MIN_SINGLE_MESSAGE_CHARS = 200;

const MAX_RECONCILE_UPDATES = 8;
const MAX_TREE_PAGES = 300;
const TREE_SUMMARY_MAX_CHARS = 72;
const LINKED_SIMILARITY_DUPLICATE_THRESHOLD = 0.6;
const RECENT_FLOW_PAGE_GRACE_MS = 60_000;

const EXCLUDED_CHANNEL_CREATORS = new Set(["space-dream", "page-import"]);

type MemoryOrganizerFlagEnv = Pick<Env, "MEMORY_ORGANIZER_ENABLED" | "MEMORY_ORGANIZER_SPACE_IDS">;

export function isMemoryOrganizerEnabled(env: MemoryOrganizerFlagEnv, spaceId?: string): boolean {
  return evaluateSpaceFeatureFlag(env.MEMORY_ORGANIZER_ENABLED, env.MEMORY_ORGANIZER_SPACE_IDS, spaceId);
}

/**
 * Excludes Space-maintenance meta-Flows (Memory Dream, Page Import) whose own job
 * is curating Memory, preventing recursive meta-pages from polluting the Memory tree.
 */
export function isMemoryOrganizerExcludedChannel(
  metadata: Record<string, unknown> | undefined,
): boolean {
  if (!metadata) return false;
  if (typeof metadata.createdBy === "string" && EXCLUDED_CHANNEL_CREATORS.has(metadata.createdBy)) {
    return true;
  }
  if (typeof metadata.spaceDreamScope === "string" && metadata.spaceDreamScope.trim().length > 0) {
    return true;
  }
  return false;
}

const TRIAGE_REQUEST_PATTERN =
  /^memory-organizer:([^:]{1,100}):([^:]{1,100}):(\d{1,12}):r(\d{1,12}):([0-9a-f-]{8,36})(:retry)?$/u;
const RECONCILE_REQUEST_PATTERN =
  /^memory-organizer:([^:]{1,100}):([^:]{1,100}):(\d{1,12}):r(\d{1,12}):p:([^:]{1,64}):([0-9a-f-]{8,36})(:retry)?$/u;

export interface ParsedMemoryOrganizerRequest {
  readonly channelId: string;
  readonly spaceId: string;
  readonly throughSequence: number;
  readonly throughContentRevision: number;
  readonly phase: "triage" | "reconcile";
  readonly targetPageId?: string;
  readonly nonce: string;
  readonly retried?: true;
}

export function buildMemoryOrganizerRequestId(input: {
  readonly channelId: string;
  readonly spaceId: string;
  readonly throughSequence: number;
  readonly throughContentRevision: number;
  readonly targetPageId?: string;
  readonly nonce?: string;
  readonly retry?: boolean;
}): string {
  const seq = Math.max(0, Math.trunc(input.throughSequence));
  const rev = Math.max(0, Math.trunc(input.throughContentRevision));
  const suffix = input.retry ? ":retry" : "";
  if (input.targetPageId) {
    const rawNonce = (input.nonce ?? crypto.randomUUID()).replace(/[^0-9a-f]/giu, "").toLowerCase();
    const nonce = rawNonce.length >= 8 ? rawNonce.slice(0, 12) : crypto.randomUUID().replace(/-/gu, "").slice(0, 12);
    return `memory-organizer:${input.channelId}:${input.spaceId}:${seq}:r${rev}:p:${input.targetPageId}:${nonce}${suffix}`;
  }
  const nonce = input.nonce ?? crypto.randomUUID();
  return `memory-organizer:${input.channelId}:${input.spaceId}:${seq}:r${rev}:${nonce}${suffix}`;
}

export function memoryOrganizerRequest(requestId: string): ParsedMemoryOrganizerRequest | null {
  const reconcile = RECONCILE_REQUEST_PATTERN.exec(requestId);
  if (reconcile) {
    return {
      channelId: reconcile[1]!,
      spaceId: reconcile[2]!,
      throughSequence: Number(reconcile[3]),
      throughContentRevision: Number(reconcile[4]),
      phase: "reconcile",
      targetPageId: reconcile[5]!,
      nonce: reconcile[6]!,
      ...(reconcile[7] ? { retried: true as const } : {}),
    };
  }
  const triage = TRIAGE_REQUEST_PATTERN.exec(requestId);
  if (!triage) return null;
  return {
    channelId: triage[1]!,
    spaceId: triage[2]!,
    throughSequence: Number(triage[3]),
    throughContentRevision: Number(triage[4]),
    phase: "triage",
    nonce: triage[5]!,
    ...(triage[6] ? { retried: true as const } : {}),
  };
}

export type MemoryOrganizerDecision =
  | { readonly action: "skip"; readonly reason?: string }
  | { readonly action: "update_page"; readonly pageId: string; readonly reason?: string }
  | { readonly action: "create_page"; readonly parentPageId: string | null; readonly title: string; readonly body: string; readonly summary?: string };

export type MemoryOrganizerSectionUpdate =
  | { readonly sectionId: string; readonly remove: true }
  | { readonly sectionId: string; readonly remove?: false; readonly body: string };

export type MemoryOrganizerReconcileDecision =
  | { readonly action: "skip"; readonly reason?: string }
  | { readonly action: "apply_sections"; readonly updates: readonly MemoryOrganizerSectionUpdate[]; readonly summary?: string };

export function extractJsonObject(raw: string): Record<string, unknown> | null {
  const trimmed = raw.trim();
  let candidate = trimmed;
  if (trimmed.length >= 6 && trimmed.startsWith("```") && trimmed.endsWith("```")) {
    const afterFence = trimmed.slice(3, -3);
    candidate = (/^json/iu.test(afterFence) ? afterFence.slice(4) : afterFence).trim();
  }
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const parsed = JSON.parse(candidate.slice(start, end + 1));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function nonEmptyString(value: unknown, maxLen: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > maxLen) return null;
  return trimmed;
}

function cleanPageRef(value: unknown): string | null {
  const raw = nonEmptyString(value, 140);
  if (!raw) return null;
  const cleaned = raw.replace(/^page:/iu, "").trim();
  if (!cleaned || cleaned.toLowerCase() === "root" || cleaned.toLowerCase() === "null") return null;
  return cleaned.length <= 128 ? cleaned : null;
}

function evaluateParsedAction(input: {
  readonly action: "skip" | "update_page" | "create_page" | "apply_sections";
  readonly hasTargetPage?: boolean;
  readonly hasSectionUpdates?: boolean;
  readonly hasTitle?: boolean;
  readonly hasNonEmptyBody?: boolean;
  readonly reason?: string;
}):
  | { readonly status: "invalid" }
  | { readonly status: "skip"; readonly result: { readonly gate: MemoryOrganizerActionGate; readonly decision: { readonly action: "skip"; readonly reason?: string } } }
  | { readonly status: "allow"; readonly gate: MemoryOrganizerActionGate } {
  const gate = memoryOrganizerActionGate({
    action: input.action,
    hasTargetPage: Boolean(input.hasTargetPage),
    hasSectionUpdates: Boolean(input.hasSectionUpdates),
    hasTitle: Boolean(input.hasTitle),
    hasNonEmptyBody: Boolean(input.hasNonEmptyBody),
  });
  if (gate === "reject_invalid") return { status: "invalid" };
  if (gate === "noop_skip") {
    return { status: "skip", result: { gate, decision: { action: "skip", ...(input.reason ? { reason: input.reason } : {}) } } };
  }
  return { status: "allow", gate };
}

/**
 * Parses and validates Phase-1 triage JSON decisions emitted by the Layer-2 Memory Organizer
 * through the Z3-proved `memoryOrganizerActionGate`. Both `update_page` and legacy
 * `update_section` route into Phase-2 read-before-write reconciliation so the organizer
 * never blindly writes to an unread page.
 */
export function parseMemoryOrganizerAnswer(raw: string): {
  readonly decision: MemoryOrganizerDecision;
  readonly gate: MemoryOrganizerActionGate;
} | null {
  const obj = extractJsonObject(raw);
  if (!obj) return null;
  const rawAction = obj.action;
  const action = rawAction === "update_section" ? "update_page" : rawAction;
  if (action !== "skip" && action !== "update_page" && action !== "create_page") return null;

  const pageId = cleanPageRef(obj.pageId);
  const title = nonEmptyString(obj.title, 160);
  const body = nonEmptyString(obj.body, 32_000);
  const summary = nonEmptyString(obj.summary, 240) ?? undefined;
  const reason = nonEmptyString(obj.reason, 240) ?? undefined;
  const parentPageId = cleanPageRef(obj.parentPageId);

  const gated = evaluateParsedAction({
    action,
    hasTargetPage: Boolean(pageId),
    hasTitle: Boolean(title),
    hasNonEmptyBody: Boolean(body),
    reason,
  });
  if (gated.status === "invalid") return null;
  if (gated.status === "skip") return gated.result;
  const { gate } = gated;
  if (gate === "reconcile_page") {
    return {
      gate,
      decision: {
        action: "update_page",
        pageId: pageId!,
        ...(reason ? { reason } : summary ? { reason: summary } : {}),
      },
    };
  }
  return {
    gate,
    decision: {
      action: "create_page",
      parentPageId: parentPageId ?? null,
      title: title!,
      body: body!,
      ...(summary ? { summary } : {}),
    },
  };
}

/**
 * Parses and validates Phase-2 read-before-write page reconciliation decisions
 * through the Z3-proved `memoryOrganizerActionGate`.
 */
export function parseMemoryOrganizerReconcileAnswer(raw: string): {
  readonly decision: MemoryOrganizerReconcileDecision;
  readonly gate: MemoryOrganizerActionGate;
} | null {
  const obj = extractJsonObject(raw);
  if (!obj) return null;
  const rawAction = obj.action;
  if (rawAction !== "skip" && rawAction !== "apply_sections" && rawAction !== "update_section") return null;

  const reason = nonEmptyString(obj.reason, 240) ?? undefined;
  const summary = nonEmptyString(obj.summary, 240) ?? undefined;
  const updates: MemoryOrganizerSectionUpdate[] = [];
  const seenSections = new Set<string>();

  const pushUpdate = (item: Record<string, unknown>) => {
    if (updates.length >= MAX_RECONCILE_UPDATES) return;
    const sectionId = nonEmptyString(item.sectionId, 128);
    if (!sectionId) return;
    const dedupKey = sectionId.toLowerCase();
    if (dedupKey !== "new" && seenSections.has(dedupKey)) return;
    if (item.remove === true) {
      if (dedupKey === "new") return;
      seenSections.add(dedupKey);
      updates.push({ sectionId, remove: true });
      return;
    }
    const body = nonEmptyString(item.body, 24_000);
    if (!body) return;
    if (dedupKey !== "new") seenSections.add(dedupKey);
    updates.push({ sectionId, body });
  };

  if (rawAction === "apply_sections" && Array.isArray(obj.updates)) {
    for (const entry of obj.updates) {
      if (entry && typeof entry === "object" && !Array.isArray(entry)) {
        pushUpdate(entry as Record<string, unknown>);
      }
    }
  } else if (rawAction === "update_section") {
    pushUpdate(obj);
  }

  const gated = evaluateParsedAction({
    action: rawAction === "skip" ? "skip" : "apply_sections",
    hasSectionUpdates: updates.length > 0,
    hasNonEmptyBody: updates.length > 0,
    reason,
  });
  if (gated.status === "invalid") return null;
  if (gated.status === "skip") return gated.result;
  return {
    gate: gated.gate,
    decision: {
      action: "apply_sections",
      updates,
      ...(summary ? { summary } : {}),
    },
  };
}

/**
 * Evaluates whether a Flow is eligible for Layer-2 Memory Organization using the Z3-proved
 * `memoryOrganizerRunEligibility` state machine (watermark, in-flight, active agent,
 * quiet window, and post-run cooldown).
 */
export function evaluateMemoryOrganizerEligibility(input: {
  readonly currentSequence: number;
  readonly currentContentRevision: number;
  readonly lastOrganizedSequence: number;
  readonly lastOrganizedContentRevision: number;
  readonly quietElapsedMs: number;
  readonly hasInFlight: boolean;
  readonly hasActiveAgent?: boolean;
  readonly cooldownElapsedMs?: number;
  readonly quietThresholdMs?: number;
  readonly cooldownMs?: number;
}): MemoryOrganizerRunEligibility {
  const watermarkCurrent =
    input.currentSequence <= input.lastOrganizedSequence
    && input.currentContentRevision <= input.lastOrganizedContentRevision;
  const cooldownMs = input.cooldownMs ?? MEMORY_ORGANIZER_COOLDOWN_MS;
  return memoryOrganizerRunEligibility({
    hasNewMessages: input.currentSequence > 0,
    quietElapsedMs: input.quietElapsedMs,
    quietThresholdMs: input.quietThresholdMs ?? MEMORY_ORGANIZER_QUIET_THRESHOLD_MS,
    cooldownElapsedMs: input.cooldownElapsedMs ?? cooldownMs,
    cooldownMs,
    hasInFlight: input.hasInFlight,
    hasActiveAgent: input.hasActiveAgent === true,
    watermarkCurrent,
  });
}

/**
 * Evaluates the Z3-proved privacy & governance write guardrail before writing to Memory.
 * Also returns the privacy-preserving `accessMode` for newly created Memory pages
 * (a closed Flow always creates `restricted` Memory so visibility can never widen silently).
 */
export function evaluateMemoryOrganizerWrite(input: {
  readonly flowMode: string | undefined;
  readonly targetAccessMode: "open" | "restricted";
  readonly targetIsGovernance: boolean;
  readonly targetAgentSuggestOnly: boolean;
  readonly targetCanEdit: boolean;
}): {
  readonly guard: MemoryOrganizerWriteGuard;
  readonly newPageAccessMode: "open" | "restricted";
} {
  const flowIsClosed = input.flowMode === "closed";
  const guard = memoryOrganizerWriteGuard({
    flowIsClosed,
    targetIsOpen: input.targetAccessMode === "open",
    targetIsGovernance: input.targetIsGovernance,
    targetAgentSuggestOnly: input.targetAgentSuggestOnly,
    targetCanEdit: input.targetCanEdit,
  });
  return {
    guard,
    newPageAccessMode: flowIsClosed ? "restricted" : "open",
  };
}

export function normalizeMemoryOrganizerTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[\s\-_—–:：|｜/／()（）【】[\]「」『』.,，。!?！？#]+/gu, "")
    .trim();
}

function titleBigramSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const charsA = [...a];
  const charsB = [...b];
  if (charsA.length < 2 || charsB.length < 2) return 0;
  const setA = new Set<string>();
  const setB = new Set<string>();
  for (let i = 0; i < charsA.length - 1; i += 1) setA.add(`${charsA[i]}${charsA[i + 1]}`);
  for (let i = 0; i < charsB.length - 1; i += 1) setB.add(`${charsB[i]}${charsB[i + 1]}`);
  let overlap = 0;
  for (const gram of setA) {
    if (setB.has(gram)) overlap += 1;
  }
  const union = setA.size + setB.size - overlap;
  return union > 0 ? overlap / union : 0;
}

export interface MemoryOrganizerTreePage {
  readonly pageId: string;
  readonly parentPageId: string | null;
  readonly title: string;
  readonly accessMode: string;
  readonly canEdit?: boolean;
  readonly summary?: string | null;
}

export interface MemoryOrganizerLinkedPage {
  readonly pageId: string;
  readonly parentPageId: string | null;
  readonly title: string;
  readonly accessMode: string;
  readonly headRevision?: number;
  readonly updatedAt?: string;
  readonly body?: string;
  readonly readOnly?: boolean;
}

/**
 * Evaluates the Z3-proved `memory_organizer_create_guard` before creating a new Memory page:
 * blocks invalid/incompatible parents, root drift in hierarchical Spaces, Space-wide exact
 * title duplicates, and repeat page creation from the same Flow.
 */
export function evaluateMemoryOrganizerCreate(input: {
  readonly flowMode: string | undefined;
  readonly parentPageId: string | null;
  readonly title: string;
  readonly treePages: readonly MemoryOrganizerTreePage[];
  readonly linkedPages: readonly MemoryOrganizerLinkedPage[];
  readonly flowFirstActivityMs?: number;
}): {
  readonly guard: MemoryOrganizerCreateGuard;
  readonly duplicatePageId: string | null;
} {
  const spaceHasHierarchy = input.treePages.some((page) => page.parentPageId !== null);
  const hasParentId = input.parentPageId !== null;
  const parentPage = input.parentPageId
    ? input.treePages.find((page) => page.pageId === input.parentPageId)
    : undefined;
  const flowIsClosed = input.flowMode === "closed";
  const parentValidAndCompatible = Boolean(
    parentPage
    && parentPage.canEdit !== false
    && (flowIsClosed || parentPage.accessMode !== "restricted"),
  );

  const normalizedNew = normalizeMemoryOrganizerTitle(input.title);
  let duplicatePageId: string | null = null;

  if (normalizedNew.length >= 2) {
    const exactSpaceMatch = input.treePages.find(
      (page) => normalizeMemoryOrganizerTitle(page.title) === normalizedNew,
    );
    if (exactSpaceMatch) {
      duplicatePageId = exactSpaceMatch.pageId;
    }
  }

  if (!duplicatePageId) {
    for (const linked of input.linkedPages) {
      if (linked.readOnly) continue;
      const normalizedLinked = normalizeMemoryOrganizerTitle(linked.title);
      if (normalizedNew.length >= 2 && normalizedLinked.length >= 2) {
        const minLen = Math.min(normalizedNew.length, normalizedLinked.length);
        const contained = minLen >= 6
          && (normalizedNew.includes(normalizedLinked) || normalizedLinked.includes(normalizedNew));
        if (contained || titleBigramSimilarity(normalizedNew, normalizedLinked) >= LINKED_SIMILARITY_DUPLICATE_THRESHOLD) {
          duplicatePageId = linked.pageId;
          break;
        }
      }
      if (input.flowFirstActivityMs !== undefined && linked.updatedAt && linked.headRevision === 1) {
        const updatedMs = Date.parse(linked.updatedAt);
        if (Number.isFinite(updatedMs) && updatedMs >= input.flowFirstActivityMs - RECENT_FLOW_PAGE_GRACE_MS) {
          duplicatePageId = linked.pageId;
          break;
        }
      }
    }
  }

  const guard = memoryOrganizerCreateGuard({
    hasParentId,
    parentValidAndCompatible,
    spaceHasHierarchy,
    hasDuplicatePage: duplicatePageId !== null,
  });

  return { guard, duplicatePageId };
}

function clipSummary(text: string | null | undefined): string {
  if (!text) return "";
  const compact = text.replace(/\s+/gu, " ").trim();
  if (!compact) return "";
  const chars = [...compact];
  return chars.length > TREE_SUMMARY_MAX_CHARS
    ? `${chars.slice(0, TREE_SUMMARY_MAX_CHARS).join("")}…`
    : compact;
}

/**
 * Formats the Space's Memory tree as an indented parent->child hierarchy within `maxBytes`,
 * avoiding the legacy 60-page flat truncation that blinded the organizer to subtrees and
 * domain parent folders. Automatically falls back from summary-annotated DFS to title-only
 * DFS and finally depth-first-prioritized BFS on extreme tree sizes.
 */
export function formatMemoryOrganizerTree(
  pages: readonly MemoryOrganizerTreePage[],
  options: { readonly maxBytes: number; readonly maxPages?: number } = { maxBytes: 20_000 },
): string {
  if (pages.length === 0) return "(no existing Memory pages)";
  const maxPages = Math.min(options.maxPages ?? MAX_TREE_PAGES, pages.length);
  const byId = new Map(pages.map((page) => [page.pageId, page]));
  const childrenByParent = new Map<string | null, MemoryOrganizerTreePage[]>();
  for (const page of pages) {
    const parentKey = page.parentPageId && byId.has(page.parentPageId) && page.parentPageId !== page.pageId
      ? page.parentPageId
      : null;
    const list = childrenByParent.get(parentKey) ?? [];
    list.push(page);
    childrenByParent.set(parentKey, list);
  }

  const ordered: Array<{ page: MemoryOrganizerTreePage; depth: number }> = [];
  const visited = new Set<string>();
  const walk = (parentId: string | null, depth: number) => {
    for (const child of childrenByParent.get(parentId) ?? []) {
      if (visited.has(child.pageId)) continue;
      visited.add(child.pageId);
      ordered.push({ page: child, depth });
      if (ordered.length >= maxPages) return;
      if (depth < 8) walk(child.pageId, depth + 1);
      if (ordered.length >= maxPages) return;
    }
  };
  walk(null, 0);
  // Include any pages in disconnected parent cycles so nothing accessible disappears.
  for (const page of pages) {
    if (ordered.length >= maxPages) break;
    if (!visited.has(page.pageId)) {
      visited.add(page.pageId);
      ordered.push({ page, depth: 0 });
    }
  }

  const renderLines = (withSummaries: boolean) =>
    ordered.map(({ page, depth }) => {
      const indent = "  ".repeat(depth);
      const summary = withSummaries ? clipSummary(page.summary) : "";
      return `${indent}- ${page.pageId} | ${page.accessMode} | ${page.title}${summary ? ` — ${summary}` : ""}`;
    });

  const withSummaries = renderLines(true).join("\n");
  if (utf8ByteLength(withSummaries) <= options.maxBytes) {
    return withSummaries;
  }

  const titleOnly = renderLines(false).join("\n");
  if (utf8ByteLength(titleOnly) <= options.maxBytes) {
    return titleOnly;
  }

  // Fallback when even title-only exceeds maxBytes: breadth-first order so top-level & domain folders survive.
  const bfs = [...ordered].sort((a, b) => a.depth - b.depth);
  const kept: string[] = [];
  let bytes = 0;
  for (const { page, depth } of bfs) {
    const line = `${"  ".repeat(depth)}- ${page.pageId} | ${page.accessMode} | ${page.title}`;
    const size = utf8ByteLength(line) + 1;
    if (bytes + size > options.maxBytes && kept.length > 0) break;
    kept.push(line);
    bytes += size;
  }
  return kept.join("\n");
}

/**
 * Formats a target page's section outline and content for Phase-2 read-before-write reconciliation.
 * Small/medium pages are included verbatim; oversized pages include the full section outline plus
 * bounded per-section slices so contradictions in lower sections are still visible.
 */
export function formatPageForReconcile(
  page: { readonly pageId: string; readonly title: string; readonly accessMode: string; readonly body: string },
  maxBytes: number,
): string {
  const outline = pageOutline(page.body);
  const outlineLines = outline.map(
    (entry) => `- id="${entry.id || "(preamble)"}" | depth=${entry.depth} | "${entry.title || "(preamble)"}" (${entry.chars} chars)`,
  );
  const header = [
    `Target Memory page: ${page.pageId} | ${page.accessMode} | ${page.title}`,
    "Section outline (use exact sectionId when updating or removing):",
    ...(outlineLines.length > 0 ? outlineLines : ["- (no headings yet)"]),
    "",
  ].join("\n");

  const fullDoc = `${header}Current page markdown (complete):\n${page.body}`;
  if (utf8ByteLength(fullDoc) <= maxBytes) {
    return fullDoc;
  }

  const blocks = pageBlocks(page.body);
  const budget = Math.max(2_000, maxBytes - utf8ByteLength(header) - 200);
  const perSectionChars = Math.max(240, Math.floor(budget / Math.max(1, blocks.length) / 2));
  const excerpts: string[] = [];
  let usedBytes = 0;
  for (const block of blocks) {
    const raw = page.body.slice(block.start, block.end).trim();
    const chars = [...raw];
    const clipped = chars.length > perSectionChars
      ? `${chars.slice(0, perSectionChars).join("")}\n… (truncated ${chars.length - perSectionChars} chars)`
      : raw;
    const section = block.id ? pageSection(page.body, block.id) : null;
    const childIds = section
      ? blocks
        .filter((other) => other.id && other.id !== block.id && other.start >= section.start && other.end <= section.end)
        .map((other) => other.id)
      : [];
    const childNote = childIds.length > 0
      ? ` (subtree includes subsections: ${childIds.join(", ")})`
      : "";
    const entry = `[sectionId="${block.id || "(preamble)"}"${childNote}]\n${clipped}`;
    const size = utf8ByteLength(entry) + 2;
    if (usedBytes + size > budget && excerpts.length > 0) break;
    excerpts.push(entry);
    usedBytes += size;
  }
  return `${header}Current page sections (bounded preview across all sections):\n${excerpts.join("\n\n")}`;
}

function removePageSection(markdown: string, id: string): string | null {
  const section = pageSection(markdown, id);
  if (!section || section.depth <= 1) return null;
  const before = markdown.slice(0, section.start).trimEnd();
  const after = markdown.slice(section.end).trimStart();
  if (!before && !after) return null;
  const joined = before && after ? `${before}\n\n${after}\n` : `${before || after}\n`;
  return joined !== markdown ? joined : null;
}

function firstHeadingTitle(sectionBody: string): string | null {
  const firstLine = sectionBody.trimStart().split(/\r?\n/u, 1)[0] ?? "";
  const match = /^#{2,6}\s+(.+?)\s*#*$/u.exec(firstLine);
  return match ? match[1]!.trim() : null;
}

function findMatchingSectionBlock(
  markdown: string,
  sectionId: string,
  sectionBody?: string,
): { readonly id: string; readonly depth: number } | null {
  const blocks = pageBlocks(markdown);
  const direct = blocks.find((block) => block.id === sectionId);
  if (direct) return direct;

  const normalizedQuery = sectionId.trim().toLowerCase();
  const byTitle = blocks.find((block) =>
    block.id.toLowerCase() === normalizedQuery || block.title.trim().toLowerCase() === normalizedQuery,
  );
  if (byTitle) return byTitle;

  if (sectionBody) {
    const heading = firstHeadingTitle(sectionBody);
    if (heading) {
      const normalizedHeading = normalizeMemoryOrganizerTitle(heading);
      if (normalizedHeading.length >= 2) {
        const byBodyHeading = blocks.find(
          (block) => block.depth >= 2 && normalizeMemoryOrganizerTitle(block.title) === normalizedHeading,
        );
        if (byBodyHeading) return byBodyHeading;
      }
    }
  }
  return null;
}

/**
 * Applies one or more atomic section updates and obsolete-section removals to a target page.
 * Guarantees:
 * - Never removes the page title (H1 / depth <= 1) or empties the page.
 * - Matches existing sections by exact id, case-insensitive title, or normalized heading title
 *   before ever appending a new `## ` section, preventing duplicate contradictory sections.
 */
export function applyMemoryOrganizerPageUpdates(
  targetBody: string,
  updates: readonly MemoryOrganizerSectionUpdate[],
): { readonly updatedBody: string; readonly resolvedSectionIds: readonly string[] } | null {
  let current = targetBody;
  const resolvedSectionIds: string[] = [];
  const originalH1 = pageBlocks(targetBody).find((block) => block.depth === 1)?.title ?? null;

  for (const update of updates) {
    if (update.remove) {
      const matched = findMatchingSectionBlock(current, update.sectionId);
      if (!matched || matched.depth <= 1) continue;
      const removed = removePageSection(current, matched.id);
      if (removed) {
        current = removed;
        resolvedSectionIds.push(matched.id);
      }
      continue;
    }

    const matched = findMatchingSectionBlock(current, update.sectionId, update.body);
    if (matched) {
      if (matched.depth <= 1 && !/^#\s+\S/u.test(update.body.trimStart())) continue;
      const replaced = replacePageSection(current, matched.id, update.body);
      if (replaced && replaced !== current) {
        current = replaced;
        resolvedSectionIds.push(matched.id);
      }
      continue;
    }

    const trimmedSection = update.body.trim();
    if (/^##\s+\S/u.test(trimmedSection)) {
      const base = current.trimEnd();
      const appended = base ? `${base}\n\n${trimmedSection}\n` : `${trimmedSection}\n`;
      if (appended !== current) {
        current = appended;
        const createdBlocks = pageBlocks(appended);
        const lastHeading = createdBlocks[createdBlocks.length - 1];
        resolvedSectionIds.push(lastHeading?.id ?? update.sectionId);
      }
    }
  }

  if (resolvedSectionIds.length === 0 || current === targetBody || !current.trim()) {
    return null;
  }
  if (originalH1 && !pageBlocks(current).some((block) => block.depth === 1)) {
    return null;
  }
  return { updatedBody: current, resolvedSectionIds };
}

/**
 * Computes the Flow's first and last activity timestamps across messages, counting both
 * `sentAt` and in-place live-document edits (`editedAt`) so an actively edited block never
 * looks quiet just because it was originally created minutes earlier.
 */
export function flowActivityWindow(
  messages: ReadonlyArray<{ readonly sentAt?: unknown; readonly editedAt?: unknown }>,
): { readonly firstActivityAtMs: number; readonly lastActivityAtMs: number } {
  let firstActivityAtMs = 0;
  let lastActivityAtMs = 0;
  for (const msg of messages) {
    const sentMs = typeof msg.sentAt === "string" ? Date.parse(msg.sentAt) : Number.NaN;
    const editedMs = typeof msg.editedAt === "string" ? Date.parse(msg.editedAt) : Number.NaN;
    const validSent = Number.isFinite(sentMs) && sentMs > 0 ? sentMs : 0;
    const validEdited = Number.isFinite(editedMs) && editedMs > 0 ? editedMs : 0;
    const activityMs = Math.max(validSent, validEdited);
    if (validSent > 0 && (firstActivityAtMs === 0 || validSent < firstActivityAtMs)) {
      firstActivityAtMs = validSent;
    }
    if (activityMs > lastActivityAtMs) {
      lastActivityAtMs = activityMs;
    }
  }
  return { firstActivityAtMs, lastActivityAtMs };
}
