import {
  appendH2MemorySection,
  buildMemoryOrganizerRequestId as mbtBuildMemoryOrganizerRequestId,
  extractJsonObjectString,
  findMatchingMemorySectionBlock,
  flowActivityWindow as mbtFlowActivityWindow,
  formatMemoryOrganizerTree as mbtFormatMemoryOrganizerTree,
  formatPageForReconcile as mbtFormatPageForReconcile,
  isH1MarkdownBody,
  isMemoryOrganizerExcludedChannel as mbtIsMemoryOrganizerExcludedChannel,
  memoryOrganizerRequest as mbtMemoryOrganizerRequest,
  prepareMemoryOrganizerAnswer,
  prepareMemoryOrganizerCreate,
  prepareMemoryOrganizerReconcileAnswer,
  removePageSectionSlice,
} from "#mbt/domain_policies";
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

import { shieldText, unshieldText } from "./mbt-json";

const MAX_TREE_PAGES = 300;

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
  return mbtIsMemoryOrganizerExcludedChannel(
    typeof metadata.createdBy === "string" ? metadata.createdBy : undefined,
    typeof metadata.spaceDreamScope === "string" ? metadata.spaceDreamScope : undefined,
  );
}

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
  return mbtBuildMemoryOrganizerRequestId(
    input.channelId,
    input.spaceId,
    input.throughSequence,
    input.throughContentRevision,
    input.targetPageId,
    input.nonce,
    crypto.randomUUID(),
    input.retry === true,
  );
}

export function memoryOrganizerRequest(requestId: string): ParsedMemoryOrganizerRequest | null {
  const res = mbtMemoryOrganizerRequest(requestId);
  if (!res) return null;
  return {
    channelId: res.channelId,
    spaceId: res.spaceId,
    throughSequence: res.throughSequence,
    throughContentRevision: res.throughContentRevision,
    phase: res.phase as "triage" | "reconcile",
    ...(res.targetPageId !== undefined ? { targetPageId: res.targetPageId } : {}),
    nonce: res.nonce,
    ...(res.retried ? { retried: true as const } : {}),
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
  const { text, shielded } = shieldText(raw);
  const slice = extractJsonObjectString(text);
  if (slice === undefined) return null;
  try {
    const parsed = JSON.parse(unshieldText(slice, shielded));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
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
function unshieldOpt(v: string | undefined, shielded: boolean): string | undefined {
  return v !== undefined ? unshieldText(v, shielded) : undefined;
}

function toMbtTreePages(pages: readonly MemoryOrganizerTreePage[]) {
  return pages.map((p) => ({
    pageId: p.pageId,
    parentPageId: p.parentPageId ?? undefined,
    title: p.title,
    accessMode: p.accessMode,
    canEdit: p.canEdit !== false,
    summary: p.summary ?? undefined,
  }));
}

export function parseMemoryOrganizerAnswer(raw: string): {
  readonly decision: MemoryOrganizerDecision;
  readonly gate: MemoryOrganizerActionGate;
} | null {
  const { text, shielded } = shieldText(raw);
  const prep = prepareMemoryOrganizerAnswer(text);
  if (!prep) return null;
  const reason = unshieldOpt(prep.reason, shielded);
  const summary = unshieldOpt(prep.summary, shielded);

  const gated = evaluateParsedAction({
    action: prep.action as "skip" | "update_page" | "create_page",
    hasTargetPage: prep.hasTargetPage,
    hasTitle: prep.hasTitle,
    hasNonEmptyBody: prep.hasNonEmptyBody,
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
        pageId: unshieldOpt(prep.pageId, shielded)!,
        ...(reason ? { reason } : summary ? { reason: summary } : {}),
      },
    };
  }
  return {
    gate,
    decision: {
      action: "create_page",
      parentPageId: unshieldOpt(prep.parentPageId, shielded) ?? null,
      title: unshieldOpt(prep.title, shielded)!,
      body: unshieldOpt(prep.body, shielded)!,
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
  const { text, shielded } = shieldText(raw);
  const prep = prepareMemoryOrganizerReconcileAnswer(text);
  if (!prep) return null;
  const reason = unshieldOpt(prep.reason, shielded);
  const summary = unshieldOpt(prep.summary, shielded);
  const updates: MemoryOrganizerSectionUpdate[] = prep.updates.map((u) =>
    u.remove
      ? { sectionId: unshieldText(u.sectionId, shielded), remove: true as const }
      : { sectionId: unshieldText(u.sectionId, shielded), body: unshieldText(u.body, shielded) },
  );

  const gated = evaluateParsedAction({
    action: prep.action as "skip" | "apply_sections",
    hasSectionUpdates: prep.hasSectionUpdates,
    hasNonEmptyBody: prep.hasNonEmptyBody,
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
  const prep = prepareMemoryOrganizerCreate(
    input.flowMode,
    input.parentPageId ?? undefined,
    input.title,
    toMbtTreePages(input.treePages),
    input.linkedPages.map((l) => ({
      pageId: l.pageId,
      title: l.title,
      hasHeadRevision: l.headRevision !== undefined,
      headRevision: l.headRevision ?? 0,
      updatedAt: l.updatedAt,
      readOnly: l.readOnly === true,
    })),
    input.flowFirstActivityMs !== undefined,
    input.flowFirstActivityMs ?? 0,
  );
  const guard = memoryOrganizerCreateGuard({
    hasParentId: prep.hasParentId,
    parentValidAndCompatible: prep.parentValidAndCompatible,
    spaceHasHierarchy: prep.spaceHasHierarchy,
    hasDuplicatePage: prep.hasDuplicatePage,
  });
  return { guard, duplicatePageId: prep.duplicatePageId ?? null };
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
  return mbtFormatMemoryOrganizerTree(
    toMbtTreePages(pages),
    options.maxBytes,
    options.maxPages ?? MAX_TREE_PAGES,
  );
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
  const outline = pageOutline(page.body).map((entry) => ({
    id: entry.id,
    depth: entry.depth,
    title: entry.title,
    chars: entry.chars,
  }));
  const rawBlocks = pageBlocks(page.body);
  const blocks = rawBlocks.map((block) => {
    const section = block.id ? pageSection(page.body, block.id) : null;
    const childIds = section
      ? rawBlocks
        .filter((other) => other.id && other.id !== block.id && other.start >= section.start && other.end <= section.end)
        .map((other) => other.id)
      : [];
    return {
      id: block.id,
      depth: block.depth,
      title: block.title,
      start: block.start,
      end: block.end,
      childIds,
    };
  });
  return mbtFormatPageForReconcile(
    page.pageId,
    page.title,
    page.accessMode,
    page.body,
    outline,
    blocks,
    maxBytes,
  );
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
    const curBlocks = pageBlocks(current);
    const blockIds = curBlocks.map((b) => b.id);
    const blockDepths = curBlocks.map((b) => b.depth);
    const blockTitles = curBlocks.map((b) => b.title);

    if (update.remove) {
      const matched = findMatchingMemorySectionBlock(blockIds, blockDepths, blockTitles, update.sectionId, undefined);
      if (!matched || matched.depth <= 1) continue;
      const section = pageSection(current, matched.id);
      if (!section) continue;
      const removed = removePageSectionSlice(current, section.start, section.end, section.depth);
      if (removed !== undefined) {
        current = removed;
        resolvedSectionIds.push(matched.id);
      }
      continue;
    }

    const matched = findMatchingMemorySectionBlock(blockIds, blockDepths, blockTitles, update.sectionId, update.body);
    if (matched) {
      if (matched.depth <= 1 && !isH1MarkdownBody(update.body)) continue;
      const replaced = replacePageSection(current, matched.id, update.body);
      if (replaced && replaced !== current) {
        current = replaced;
        resolvedSectionIds.push(matched.id);
      }
      continue;
    }

    const appended = appendH2MemorySection(current, update.body);
    if (appended !== undefined) {
      current = appended;
      const createdBlocks = pageBlocks(appended);
      const lastHeading = createdBlocks[createdBlocks.length - 1];
      resolvedSectionIds.push(lastHeading?.id ?? update.sectionId);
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
  const sentAts = messages.map((m) => (typeof m.sentAt === "string" ? m.sentAt : ""));
  const editedAts = messages.map((m) => (typeof m.editedAt === "string" ? m.editedAt : ""));
  const res = mbtFlowActivityWindow(sentAts, editedAts);
  return {
    firstActivityAtMs: res.firstActivityAtMs,
    lastActivityAtMs: res.lastActivityAtMs,
  };
}
