import {
  memoryDreamProposalGuard,
  memoryDreamScheduleDecision,
  type MemoryDreamProposalGuard,
  type MemoryDreamProposalGuardKind,
  type MemoryDreamScheduleDecision,
} from "@xmatrix/core-mbt";
import type { SpaceDreamSnapshotPage } from "@xmatrix/db";
import { extractJsonObject } from "./memory-organizer-policy";
import {
  sha256Hex,
  sliceCodeUnitsSafe,
  SPACE_DREAM_FINDING_KINDS,
  SPACE_DREAM_PROPOSAL_KINDS,
  SPACE_DREAM_SEVERITIES,
  type SpaceDreamFinding,
  type SpaceDreamFindingKind,
  type SpaceDreamMetrics,
  type SpaceDreamProposal,
  type SpaceDreamProposalKind,
  type SpaceDreamProposalRisk,
  type SpaceDreamReport,
  type SpaceDreamSeverity,
} from "@xmatrix/protocol";

export const SPACE_DREAM_MIN_INTERVAL_MS = 24 * 60 * 60_000;
export const SPACE_DREAM_RETRY_BACKOFF_MS = 30 * 60_000;
export const SPACE_DREAM_MAX_FAILED_ATTEMPTS = 3;
export const SPACE_DREAM_STALE_RUNNING_MS = 20 * 60_000;
export const SPACE_DREAM_BLOAT_CHARS = 25_000;
export const SPACE_DREAM_STALE_DAYS_MS = 14 * 24 * 60 * 60_000;

const REQUEST_PATTERN = /^space-dream:([^:]{1,120}):([^:]{1,120}):[0-9a-f-]{36}$/u;
const STALE_PENDING_RE = /(?:待|进行中|推进中|审核中|未完成|pending|todo|in progress|\bwip\b)/iu;
const IMAGE_OR_LINK_RE = /!\[[^\]]*\]\([^)]+\)|https?:\/\/\S+|```norn\b/iu;

const DREAM_LIMITS = {
  findings: 16,
  proposals: 16,
  pagesPerItem: 8,
  lead: 600,
  title: 160,
  detail: 1_200,
  rationale: 800,
  agentBrief: 1_800,
};

export interface ParsedSpaceDreamRequest {
  readonly spaceId: string;
  readonly dreamId: string;
}

export function buildSpaceDreamRequestId(input: {
  readonly spaceId: string;
  readonly dreamId: string;
}): string {
  return `space-dream:${input.spaceId}:${input.dreamId}:${crypto.randomUUID()}`;
}

export function spaceDreamRequest(requestId: string): ParsedSpaceDreamRequest | null {
  const match = REQUEST_PATTERN.exec(requestId);
  if (!match) return null;
  return { spaceId: match[1]!, dreamId: match[2]! };
}

/**
 * Authoritative emptiness predicate shared by deterministic entropy scanning and
 * the Z3-guarded `delete_empty` apply boundary: a page is truly empty only when
 * its stripped text (ignoring bare heading `#` markers and whitespace) is empty
 * and it carries no media, URL, or Norn block.
 */
export function isTrulyEmptyPageBody(body: string, charLength?: number): boolean {
  if (typeof charLength === "number" && charLength > 64) return false;
  if (IMAGE_OR_LINK_RE.test(body)) return false;
  const stripped = body
    .replace(/^#{1,6}\s*/gmu, "")
    .replace(/\s+/gu, "")
    .trim();
  return stripped.length === 0;
}

export function isUntitledPageTitle(title: string): boolean {
  const trimmed = title.trim();
  if (!trimmed) return true;
  if (/^(?:untitled|unnamed|未命名|无标题)$/iu.test(trimmed)) return true;
  if (trimmed.startsWith("![")) return true;
  return false;
}

function normalizeTitleClusterKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/[\s\-_—–:：|｜/／()（）【】[\]「」『』.,，。!?！？]/gu, "")
    .trim();
}

export interface SpaceDreamEntropyAnalysis {
  readonly metrics: SpaceDreamMetrics;
  readonly bloatedPageIds: string[];
  readonly emptyOrphanPageIds: string[];
  readonly untitledPageIds: string[];
  readonly missingSummaryPageIds: string[];
  readonly duplicateClusters: string[][];
  readonly stalePageIds: string[];
}

/** Pure deterministic Memory tree entropy scan run before every Space Dream. */
export function analyzeSpaceDreamEntropy(
  pages: readonly SpaceDreamSnapshotPage[],
  nowMs: number,
): SpaceDreamEntropyAnalysis {
  let totalChars = 0;
  const bloatedPageIds: string[] = [];
  const emptyOrphanPageIds: string[] = [];
  const untitledPageIds: string[] = [];
  const missingSummaryPageIds: string[] = [];
  const stalePageIds: string[] = [];
  const titleClusters = new Map<string, string[]>();

  for (const page of pages) {
    totalChars += page.charLength;
    const trulyEmpty = isTrulyEmptyPageBody(page.bodyPreview, page.charLength);
    if (page.charLength >= SPACE_DREAM_BLOAT_CHARS) {
      bloatedPageIds.push(page.pageId);
    }
    if (!page.hasChildren && trulyEmpty) {
      emptyOrphanPageIds.push(page.pageId);
    }
    if (isUntitledPageTitle(page.title)) {
      untitledPageIds.push(page.pageId);
    }
    if (!page.summary && !trulyEmpty) {
      missingSummaryPageIds.push(page.pageId);
    }
    const updatedMs = Date.parse(page.updatedAt);
    if (
      Number.isFinite(updatedMs)
      && nowMs - updatedMs >= SPACE_DREAM_STALE_DAYS_MS
      && page.summary
      && STALE_PENDING_RE.test(page.summary)
    ) {
      stalePageIds.push(page.pageId);
    }
    if (!isUntitledPageTitle(page.title)) {
      const key = normalizeTitleClusterKey(page.title);
      if (key.length >= 4) {
        const list = titleClusters.get(key) ?? [];
        list.push(page.pageId);
        titleClusters.set(key, list);
      }
    }
  }

  const duplicateClusters = [...titleClusters.values()].filter((group) => group.length >= 2);

  return {
    metrics: {
      pageCount: pages.length,
      totalChars,
      bloatedPages: bloatedPageIds.length,
      emptyOrphanPages: emptyOrphanPageIds.length,
      untitledPages: untitledPageIds.length,
      missingSummaryPages: missingSummaryPageIds.length,
      duplicateTitleClusters: duplicateClusters.length,
      stalePages: stalePageIds.length,
    },
    bloatedPageIds,
    emptyOrphanPageIds,
    untitledPageIds,
    missingSummaryPageIds,
    duplicateClusters,
    stalePageIds,
  };
}

/** Deterministic SHA-256 watermark across the open Memory tree's structure, revisions, and summaries. */
export async function spaceDreamTreeHash(pages: readonly SpaceDreamSnapshotPage[]): Promise<string> {
  const canonical = [...pages]
    .sort((a, b) => a.pageId.localeCompare(b.pageId))
    .map((p) => `${p.pageId}:${p.parentPageId ?? "root"}:${p.headRevision}:${p.summaryRevision ?? 0}:${p.title}`)
    .join("\n");
  return sha256Hex(`space-dream-v1\n${canonical}`);
}

export function evaluateSpaceDreamSchedule(input: {
  readonly pageCount: number;
  readonly treeChanged: boolean;
  readonly elapsedSinceLastMs: number;
  readonly minIntervalMs?: number;
  readonly hasInFlight: boolean;
  readonly manualTrigger: boolean;
  readonly failedAttempts: number;
  readonly retryBackoffElapsed: boolean;
}): MemoryDreamScheduleDecision {
  return memoryDreamScheduleDecision({
    hasPages: input.pageCount > 0,
    treeChanged: input.treeChanged,
    elapsedSinceLastMs: input.elapsedSinceLastMs,
    minIntervalMs: input.minIntervalMs ?? SPACE_DREAM_MIN_INTERVAL_MS,
    hasInFlight: input.hasInFlight,
    manualTrigger: input.manualTrigger,
    failedAttempts: input.failedAttempts,
    maxAttempts: SPACE_DREAM_MAX_FAILED_ATTEMPTS,
    retryBackoffElapsed: input.retryBackoffElapsed,
  });
}

export function dreamProposalGuardKind(kind: SpaceDreamProposalKind): MemoryDreamProposalGuardKind {
  if (kind === "delete_empty" || kind === "rename_page" || kind === "reparent_page") return kind;
  return "delegate_agent";
}

export type SpaceDreamProposalGuardInput = Omit<
  Parameters<typeof memoryDreamProposalGuard>[0],
  "proposalKind"
> & {
  readonly kind: SpaceDreamProposalKind;
};

export function evaluateSpaceDreamProposalGuard(
  input: SpaceDreamProposalGuardInput,
): MemoryDreamProposalGuard {
  return memoryDreamProposalGuard({
    ...input,
    proposalKind: dreamProposalGuardKind(input.kind),
  });
}

export function proposalRiskForKind(kind: SpaceDreamProposalKind): SpaceDreamProposalRisk {
  if (kind === "rename_page") return "direct";
  if (kind === "delete_empty" || kind === "reparent_page") return "structural";
  return "agent";
}

function cleanLine(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return sliceCodeUnitsSafe(value.replace(/\s+/gu, " ").trim(), max);
}

function cleanPageId(value: unknown, validPageIds: ReadonlySet<string>): string | null {
  if (typeof value !== "string") return null;
  const id = value.trim().replace(/^page:/iu, "");
  return id && validPageIds.has(id) ? id : null;
}

/**
 * Parses a Space Dream LLM response strictly against the snapshot's valid open `pageId` set,
 * stripping hallucinated page references and enforcing bounded schema invariants.
 */
export function parseSpaceDreamAnswer(
  raw: string,
  validPageIds: ReadonlySet<string>,
): SpaceDreamReport | null {
  const obj = extractJsonObject(raw);
  if (!obj) return null;

  const lead = cleanLine(obj.lead, DREAM_LIMITS.lead) || null;
  const rawFindings = Array.isArray(obj.findings) ? obj.findings.slice(0, DREAM_LIMITS.findings) : [];
  const rawProposals = Array.isArray(obj.proposals) ? obj.proposals.slice(0, DREAM_LIMITS.proposals) : [];

  const findings: SpaceDreamFinding[] = [];
  rawFindings.forEach((item, index) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return;
    const rec = item as Record<string, unknown>;
    const kind = SPACE_DREAM_FINDING_KINDS.find((k) => k === rec.kind) as SpaceDreamFindingKind | undefined;
    if (!kind) return;
    const severity = (SPACE_DREAM_SEVERITIES.find((s) => s === rec.severity) ?? "medium") as SpaceDreamSeverity;
    const title = cleanLine(rec.title, DREAM_LIMITS.title);
    const detail = cleanLine(rec.detail, DREAM_LIMITS.detail);
    if (!title || !detail) return;
    const pages = [...new Set(
      (Array.isArray(rec.pages) ? rec.pages.slice(0, DREAM_LIMITS.pagesPerItem) : [])
        .map((id) => cleanPageId(id, validPageIds))
        .filter((id): id is string => Boolean(id)),
    )];
    if (pages.length === 0) return;
    findings.push({
      id: cleanLine(rec.id, 64) || `finding-${index + 1}`,
      kind,
      severity,
      title,
      detail,
      pages,
    });
  });

  const proposals: SpaceDreamProposal[] = [];
  const seenProposalIds = new Set<string>();
  rawProposals.forEach((item, index) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return;
    const rec = item as Record<string, unknown>;
    const kind = SPACE_DREAM_PROPOSAL_KINDS.find((k) => k === rec.kind) as SpaceDreamProposalKind | undefined;
    if (!kind) return;
    const targetPageId = cleanPageId(rec.targetPageId, validPageIds);
    if (!targetPageId) return;
    const title = cleanLine(rec.title, DREAM_LIMITS.title);
    const rationale = cleanLine(rec.rationale, DREAM_LIMITS.rationale);
    if (!title || !rationale) return;

    const sourcePageIds = [...new Set(
      (Array.isArray(rec.sourcePageIds) ? rec.sourcePageIds.slice(0, DREAM_LIMITS.pagesPerItem) : [])
        .map((id) => cleanPageId(id, validPageIds))
        .filter((id): id is string => Boolean(id) && id !== targetPageId),
    )];

    const suggestedTitle = cleanLine(rec.suggestedTitle, 160);
    if (kind === "rename_page" && !suggestedTitle) return;

    let suggestedParentPageId: string | null | undefined;
    if (kind === "reparent_page") {
      if (rec.suggestedParentPageId === null) {
        suggestedParentPageId = null;
      } else {
        const parent = cleanPageId(rec.suggestedParentPageId, validPageIds);
        if (!parent || parent === targetPageId) return;
        suggestedParentPageId = parent;
      }
    }

    const baseId = cleanLine(rec.id, 64) || `proposal-${index + 1}`;
    const id = seenProposalIds.has(baseId) ? `${baseId}-${index + 1}` : baseId;
    seenProposalIds.add(id);

    const agentBrief = cleanLine(rec.agentBrief, DREAM_LIMITS.agentBrief);
    proposals.push({
      id,
      kind,
      risk: proposalRiskForKind(kind),
      title,
      rationale,
      targetPageId,
      sourcePageIds,
      ...(suggestedTitle ? { suggestedTitle } : {}),
      ...(suggestedParentPageId !== undefined ? { suggestedParentPageId } : {}),
      ...(agentBrief ? { agentBrief } : {}),
    });
  });

  if (!lead && findings.length === 0 && proposals.length === 0) return null;
  return { lead, findings, proposals };
}

/**
 * Merges deterministic empty-orphan delete proposals into a Dream report if the LLM
 * missed them, without duplicating proposals already targeting the same page.
 */
export function mergeDeterministicDreamProposals(
  report: SpaceDreamReport,
  pages: readonly SpaceDreamSnapshotPage[],
  entropy: SpaceDreamEntropyAnalysis,
  language: "zh" | "en",
): SpaceDreamReport {
  const byId = new Map(pages.map((p) => [p.pageId, p]));
  const alreadyTargeted = new Set(
    report.proposals.filter((p) => p.kind === "delete_empty").map((p) => p.targetPageId),
  );
  const extra: SpaceDreamProposal[] = [];
  for (const pageId of entropy.emptyOrphanPageIds) {
    if (alreadyTargeted.has(pageId)) continue;
    const page = byId.get(pageId);
    if (!page || page.governance || page.agentSuggestOnly) continue;
    extra.push({
      id: `det-empty-${pageId.slice(0, 8)}`,
      kind: "delete_empty",
      risk: "structural",
      title: language === "zh"
        ? `清理空页「${page.title || "Untitled"}」`
        : `Delete empty page "${page.title || "Untitled"}"`,
      rationale: language === "zh"
        ? "该页正文为空且没有子页面，建议删除以保持记忆树整洁。"
        : "This leaf page has no content or child pages; removing it keeps the Memory tree clean.",
      targetPageId: pageId,
      sourcePageIds: [],
    });
  }
  if (extra.length === 0) return report;
  return {
    ...report,
    proposals: [...report.proposals, ...extra].slice(0, DREAM_LIMITS.proposals),
  };
}
