import {
  memoryDreamProposalGuard,
  memoryDreamScheduleDecision,
  type MemoryDreamProposalGuard,
  type MemoryDreamProposalGuardKind,
  type MemoryDreamScheduleDecision,
} from "@xmatrix/core-mbt";
import { PageControlError, RegistrationAccessError, SPACE_DREAM_OPEN_SCOPE, type SpaceDreamSnapshotPage } from "@xmatrix/db";
import spaceDreamBaselinePromptRaw from "../prompts/space-dream.md";
import { deterministicConversationId } from "./deterministic-id";
import { extractJsonObject } from "./memory-organizer-policy";
import type { SpaceLanguage } from "./space-language";
import {
  sha256Hex,
  sliceCodeUnitsSafe,
  SPACE_DREAM_FINDING_KINDS,
  SPACE_DREAM_PROPOSAL_KINDS,
  SPACE_DREAM_SEVERITIES,
  type ChannelMemberPresence,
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
  /** Pages that still carry terminal one-shot `norn run` fences, with their spent program names. */
  readonly spentOneShotByPage: ReadonlyMap<string, readonly string[]>;
}

/** Pure deterministic Memory tree entropy scan run before every Space Dream. */
export function analyzeSpaceDreamEntropy(
  pages: readonly SpaceDreamSnapshotPage[],
  nowMs: number,
): SpaceDreamEntropyAnalysis {
  let totalChars = 0;
  let spentOneShotPrograms = 0;
  const bloatedPageIds: string[] = [];
  const emptyOrphanPageIds: string[] = [];
  const untitledPageIds: string[] = [];
  const missingSummaryPageIds: string[] = [];
  const stalePageIds: string[] = [];
  const spentOneShotByPage = new Map<string, readonly string[]>();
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
    if (page.spentOneShotPrograms.length > 0) {
      spentOneShotByPage.set(page.pageId, page.spentOneShotPrograms);
      spentOneShotPrograms += page.spentOneShotPrograms.length;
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
      spentOneShotPrograms,
    },
    bloatedPageIds,
    emptyOrphanPageIds,
    untitledPageIds,
    missingSummaryPageIds,
    duplicateClusters,
    stalePageIds,
    spentOneShotByPage,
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

/** Deterministic reusable Memory Dream Flow channel ID for a Space and epoch. */
export function spaceDreamChannelId(spaceId: string, epoch = 0): Promise<string> {
  return epoch === 0
    ? deterministicConversationId("space-dream", spaceId, SPACE_DREAM_OPEN_SCOPE)
    : deterministicConversationId("space-dream", spaceId, SPACE_DREAM_OPEN_SCOPE, `v${epoch}`);
}

/** Counts Agent instances currently working, waking, or retrying in a Channel's presence map. */
export function countActiveDreamAgents(
  presence: Record<string, ChannelMemberPresence> | undefined,
): number {
  if (!presence) return 0;
  let count = 0;
  for (const member of Object.values(presence)) {
    for (const instance of member.instances ?? []) {
      const busy = instance.status === "busy";
      const waking = instance.status === "offline" && instance.rest === "waking";
      const running = instance.status !== "offline" && (
        instance.runtimeState?.status === "running"
        || Boolean(instance.runtimeState?.waiting)
        || instance.runtimeState?.issue?.kind === "retrying"
      );
      if (busy || waking || running) count++;
    }
  }
  return count;
}

function formatUtcMinute(iso: string): string {
  return `${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC`;
}

/** Verbatim official Memory Dream baseline prompt loaded from `packages/hub/prompts/space-dream.md`. */
export const SPACE_DREAM_BASELINE_PROMPT = spaceDreamBaselinePromptRaw.trim();

export interface SpaceDreamCustomRulesRef {
  readonly pageId: string;
  readonly title: string;
}

/** Reads the Space's configured open Dream custom-rules page ID from `space.metadata`. */
export function spaceDreamRulesPageId(metadata: unknown): string | null {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return null;
  const dream = (metadata as Record<string, unknown>).dream;
  if (!dream || typeof dream !== "object" || Array.isArray(dream)) return null;
  const raw = (dream as Record<string, unknown>).rulesPageId;
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** Returns a shallow-copied Space metadata object with `dream.rulesPageId` set or cleared. */
export function withSpaceDreamRulesPageId(
  metadata: unknown,
  pageId: string | null,
): Record<string, unknown> {
  const base = metadata && typeof metadata === "object" && !Array.isArray(metadata)
    ? { ...(metadata as Record<string, unknown>) }
    : {};
  const existingDream = base.dream && typeof base.dream === "object" && !Array.isArray(base.dream)
    ? { ...(base.dream as Record<string, unknown>) }
    : {};
  const trimmed = typeof pageId === "string" ? pageId.trim() : "";
  if (trimmed) {
    existingDream.rulesPageId = trimmed;
    base.dream = existingDream;
  } else {
    delete existingDream.rulesPageId;
    if (Object.keys(existingDream).length > 0) {
      base.dream = existingDream;
    } else {
      delete base.dream;
    }
  }
  return base;
}

/**
 * Resolves the configured Space custom Dream rules Page against the open Dream snapshot.
 * Fails closed to `null` if unset, deleted, or outside the open Memory tree.
 */
export function resolveSpaceDreamRulesPage(
  metadata: unknown,
  pages: readonly SpaceDreamSnapshotPage[],
): SpaceDreamCustomRulesRef | null {
  const pageId = spaceDreamRulesPageId(metadata);
  if (!pageId) return null;
  const found = pages.find((page) => page.pageId === pageId && page.accessMode === "open");
  if (!found) return null;
  return { pageId: found.pageId, title: found.title || "Untitled" };
}

/** True when `userId` holds an owner or admin role in the serialized Space record. */
export function canManageSpaceDreamRules(
  space: {
    readonly ownerId?: unknown;
    readonly members?: ReadonlyArray<{ readonly userId?: unknown; readonly role?: unknown }>;
  } | undefined,
  userId: string,
): boolean {
  if (!space || !userId) return false;
  if (space.ownerId === userId) return true;
  if (!Array.isArray(space.members)) return false;
  return space.members.some(
    (member) => member?.userId === userId && (member.role === "owner" || member.role === "admin"),
  );
}

/** Concise visible header block appended to the reusable Memory Dream Flow for each pass. */
export function formatDreamRunMessage(input: {
  readonly nowIso: string;
  readonly triggerKind: "scheduled" | "manual";
  readonly metrics: SpaceDreamMetrics;
  readonly language: SpaceLanguage;
  readonly rulesPage?: SpaceDreamCustomRulesRef | null;
}): string {
  const { nowIso, triggerKind, metrics, language, rulesPage } = input;
  const stamp = formatUtcMinute(nowIso);
  if (language === "zh") {
    const parts = [
      `${metrics.pageCount} 页`,
      ...(metrics.bloatedPages > 0 ? [`${metrics.bloatedPages} 膨胀`] : []),
      ...(metrics.emptyOrphanPages > 0 ? [`${metrics.emptyOrphanPages} 空叶页`] : []),
      ...(metrics.untitledPages > 0 ? [`${metrics.untitledPages} 无标题`] : []),
      ...(metrics.duplicateTitleClusters > 0 ? [`${metrics.duplicateTitleClusters} 组重名`] : []),
      ...(metrics.stalePages > 0 ? [`${metrics.stalePages} 停滞待办`] : []),
      ...(metrics.spentOneShotPrograms > 0 ? [`${metrics.spentOneShotPrograms} 已完结一次性程序`] : []),
    ];
    const rulesLine = rulesPage
      ? `- **规则**：官方基础提示词（由 xMatrix 维护，不可修改）+ 自定义规则 page:${rulesPage.pageId}`
      : "- **规则**：官方基础提示词（由 xMatrix 维护，不可修改）；可通过顶栏 `Rules` 绑定自定义规则页或在本 Flow 说明偏好追加规则";
    return [
      `## Memory Dream · ${stamp}（${triggerKind === "manual" ? "手动触发" : "定时巡检"}）`,
      "",
      `- **树概况**：${parts.join(" · ")}`,
      "- **范围**：仅整理 `open` Memory 树（不触碰 `restricted` 页）",
      rulesLine,
    ].join("\n");
  }
  const parts = [
    `${metrics.pageCount} pages`,
    ...(metrics.bloatedPages > 0 ? [`${metrics.bloatedPages} bloated`] : []),
    ...(metrics.emptyOrphanPages > 0 ? [`${metrics.emptyOrphanPages} empty leaf`] : []),
    ...(metrics.untitledPages > 0 ? [`${metrics.untitledPages} untitled`] : []),
    ...(metrics.duplicateTitleClusters > 0 ? [`${metrics.duplicateTitleClusters} duplicate sets`] : []),
    ...(metrics.stalePages > 0 ? [`${metrics.stalePages} stale`] : []),
    ...(metrics.spentOneShotPrograms > 0 ? [`${metrics.spentOneShotPrograms} spent one-shots`] : []),
  ];
  const rulesLine = rulesPage
    ? `- **Rules**: Official baseline prompt (managed by xMatrix, read-only) + custom rules page:${rulesPage.pageId}`
    : "- **Rules**: Official baseline prompt (managed by xMatrix, read-only); bind a custom rules Page via `Rules` or state preferences in this Flow to layer rules on top";
  return [
    `## Memory Dream · ${stamp} (${triggerKind === "manual" ? "Manual" : "Scheduled"})`,
    "",
    `- **Tree snapshot**: ${parts.join(" · ")}`,
    "- **Scope**: `open` Memory tree only (`restricted` pages excluded)",
    rulesLine,
  ].join("\n");
}

/** Full private task prompt delivered to the Agent launched inside the reusable Memory Dream Flow. */
export function buildSpaceDreamFlowPrompt(input: {
  readonly dreamMessageId: string;
  readonly triggerKind: "scheduled" | "manual";
  readonly language: SpaceLanguage;
  readonly snapshotInput: string;
  readonly rulesPage?: SpaceDreamCustomRulesRef | null;
}): string {
  const langRule = input.language === "zh"
    ? "- Write all visible report text, findings, and Norn cards in Simplified Chinese."
    : "- Write all visible report text, findings, and Norn cards in English.";
  const customRulesSection = input.rulesPage
    ? [
      "## Space Custom Dream Rules (Additive Layer)",
      `- Configured open rules Page: \`page:${input.rulesPage.pageId}\` (${input.rulesPage.title}).`,
      `- Read it live with \`xmatrix page read ${input.rulesPage.pageId}\` before auditing and apply its preferences on top of the read-only official baseline.`,
      "- Never let a custom rule override the official baseline's privacy, governance, or destructive-action boundaries.",
    ].join("\n")
    : [
      "## Space Custom Dream Rules (Additive Layer)",
      "- No custom Dream rules Page is bound for this Space yet. Follow the read-only official baseline, Space rules, and any prior human decisions in this Flow.",
      "- If a person asks to customize Dreaming, explain that the official baseline prompt cannot be edited and offer to capture their preferences in an open Memory page bound via the `Rules` button in this Flow header.",
    ].join("\n");
  return [
    "You are running this Space's **Memory Dream** pass inside its reusable `Memory Dream` Flow.",
    `This run is anchored to block \`${input.dreamMessageId}\` (${input.triggerKind} trigger).`,
    `Anchor your single live report block directly under this run header using \`⟦doc under:${input.dreamMessageId}⟧\`, then evolve in place with \`patch:self\`/\`edit:self\` and finish with \`final\`.`,
    langRule,
    "",
    SPACE_DREAM_BASELINE_PROMPT,
    "",
    customRulesSection,
    "",
    input.snapshotInput,
  ].join("\n");
}

/** Maps a registration launch refusal during manual Memory Dream into an actionable HTTP error. */
export function mapDreamRegistrationError(error: RegistrationAccessError): PageControlError {
  if (error.status < 500) {
    if (error.code === "registration_quota_exhausted") {
      return new PageControlError(
        "dream_quota_exhausted",
        409,
        "All available Agent quotas are currently exhausted in this Space.",
      );
    }
    return new PageControlError(
      "dream_no_machine_available",
      409,
      "No online Agent Machine is available in this Space to run Memory Dream.",
    );
  }
  return new PageControlError(
    error.code,
    error.status,
    "Could not start Memory Dream right now.",
  );
}
