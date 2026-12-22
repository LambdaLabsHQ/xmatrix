import {
  PostgresMachineControlRepository,
  PostgresPageRepository,
  type PagePrincipal,
} from "@xmatrix/db";
import {
  pageBlocks,
  postgresJsonText,
  utf8ByteLength,
  type ChannelMemberPresence,
  type TextTaskResult,
} from "@xmatrix/protocol";
import { channelMessageHistory } from "./channel-messages";
import { pageDatabaseOptions, sessionCall } from "./page-session-client";
import { machineDatabase } from "./machines";
import {
  applyMemoryOrganizerPageUpdates,
  buildMemoryOrganizerRequestId,
  evaluateMemoryOrganizerCreate,
  evaluateMemoryOrganizerEligibility,
  evaluateMemoryOrganizerWrite,
  flowActivityWindow,
  formatMemoryOrganizerTree,
  formatPageForReconcile,
  isMemoryOrganizerEnabled,
  isMemoryOrganizerExcludedChannel,
  MEMORY_ORGANIZER_ACTIVE_AGENT_DEFER_MS,
  MEMORY_ORGANIZER_COOLDOWN_MS,
  MEMORY_ORGANIZER_IN_FLIGHT_DEFER_MS,
  MEMORY_ORGANIZER_MIN_SINGLE_MESSAGE_CHARS,
  MEMORY_ORGANIZER_QUIET_THRESHOLD_MS,
  memoryOrganizerRequest,
  parseMemoryOrganizerAnswer,
  parseMemoryOrganizerReconcileAnswer,
  type MemoryOrganizerLinkedPage,
  type MemoryOrganizerTreePage,
} from "./memory-organizer-policy";
import { pageRepositoryOptions } from "./page-blocks-flag";
import type { PageSessionPrincipal } from "./page-session";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import { countActiveDreamAgents } from "./space-dream-policy";
import { spaceLanguage, type SpaceLanguage } from "./space-language";
import { channelSpaceId, getChannel, getSpace } from "./space-reads";
import { issueTextTask, textTaskMachines, type TextTaskMachine } from "./text-task-machines";
import type { Env } from "./types";

const INPUT_MAX_BYTES = 64 * 1024;
const TREE_MAX_BYTES = 22 * 1024;
const RECONCILE_PAGE_MAX_BYTES = 34 * 1024;
const MESSAGE_MAX_CHARS = 1_500;
const HISTORY_LIMIT = 60;
const MAX_CANDIDATE_MACHINES = 32;

function pageRepository(env: Env): PostgresPageRepository {
  return new PostgresPageRepository(
    createPostgresAuthorityDatabase(env, pageDatabaseOptions),
    pageRepositoryOptions(env),
  );
}

function triageInstruction(language: SpaceLanguage, spaceHasHierarchy: boolean): string {
  return [
    "You are the Space's Layer-2 Memory Organizer (Phase 1: Triage). You inspect one quiet, settled Flow and the Space's Memory hierarchy.",
    "Memory is a curated long-term knowledge base of durable specs, architecture, decisions, runbooks, and evergreen facts — NOT a work log, release feed, or task tracker.",
    "Default to `skip` whenever you are unsure.",
    "Rules:",
    "1. ALWAYS `skip` transient or intermediate work: bugs still being investigated, unmerged/draft/pending PRs, pending approvals/scans/confirmations, single-wave release/hotfix/version-number/build-number snapshots, App Store/Google Play review status churn, CI run IDs, commit SHAs, greetings, or facts already recorded in Memory.",
    "2. Prefer `update_page` on an existing Memory page over creating a new page. Check `Pages ALREADY linked to this Flow` FIRST — if a linked page covers this topic, target it with `update_page` (the Hub will read its full body in Phase 2 before editing). Never create a duplicate page for the same topic or Flow.",
    "3. Only use `create_page` for a genuinely new, durable topic (settled architecture/spec/decision/runbook that will still matter weeks later) that does not fit any existing page.",
    spaceHasHierarchy
      ? "4. Because this Space already has a Memory hierarchy, `create_page` MUST set `parentPageId` to the exact `pageId` of the most specific existing parent page in the tree (NEVER `null`). If no parent fits, choose `skip`."
      : "4. For `create_page`, place the page under the most specific existing `parentPageId` from the tree when one matches (`null` only when starting a top-level root).",
    "5. If the Flow is `closed` (private), NEVER target an `open` Memory page — either `skip`, `update_page` on a `restricted` page, or `create_page` (Hub creates it as `restricted`).",
    language === "zh"
      ? "6. Write Memory content in Simplified Chinese unless code/identifiers require English."
      : "6. Write Memory content in English.",
    "Respond with ONE JSON object and nothing else matching one of:",
    '- {"action":"skip","reason":"..."}',
    '- {"action":"update_page","pageId":"<existing-pageId>","reason":"..."}',
    `- {"action":"create_page","parentPageId":${spaceHasHierarchy ? '"<existing-parent-pageId>"' : 'null'},"title":"...","body":"# Title\\n\\n...","summary":"..."}`,
  ].join("\n");
}

function reconcileInstruction(language: SpaceLanguage): string {
  return [
    "You are the Space's Layer-2 Memory Organizer (Phase 2: Read-Before-Write Reconcile).",
    "You are given the target Memory page's section outline and current content, plus a settled Flow.",
    "Decide whether the Flow contains durable, settled facts that require updating this page — or should be skipped.",
    "Rules:",
    "1. ALWAYS `skip` if the Flow only contains transient WIP, in-progress investigations, unmerged PRs, pending scans/approvals, single-wave release/version/build churn, or facts already accurately reflected on this page.",
    "2. Read EVERY section of the target page before proposing edits. Never blindly append a duplicate section when an existing section already covers that topic.",
    "3. INTRA-PAGE CONSISTENCY IS MANDATORY: when updating a section to reflect newly settled truth (for example a merged phase, confirmed decision, resolved blocker, or new live state), you MUST ALSO update or remove (`\"remove\":true`) EVERY OTHER section on this SAME page that still states the old, pending, unconfirmed, or contradictory status. Never leave self-contradictory sections on the same page.",
    "4. Each update in `updates` either rewrites an existing section (`{\"sectionId\":\"<exact-id>\",\"body\":\"## Heading\\n\\n...\"}`), removes an obsolete `##`/`###` section (`{\"sectionId\":\"<exact-id>\",\"remove\":true}`), or adds a genuinely distinct new `## ` section (`{\"sectionId\":\"new\",\"body\":\"## Heading\\n\\n...\"}`). Never remove or rewrite the `#` page title. When rewriting a section, `body` MUST contain the complete rewritten current-truth section — never append dated inspection chronologies, closed alerts, successive PR/release intermediate states, SHAs, run ids, or test-count churn.",
    language === "zh"
      ? "5. Write Memory content in Simplified Chinese unless code/identifiers require English."
      : "5. Write Memory content in English.",
    "Respond with ONE JSON object and nothing else matching one of:",
    '- {"action":"skip","reason":"..."}',
    '- {"action":"apply_sections","updates":[{"sectionId":"<exact-id>","body":"## Heading\\n\\n..."},{"sectionId":"<obsolete-id>","remove":true}],"summary":"..."}',
  ].join("\n");
}

type HistoryMessage = {
  sequence?: unknown;
  sentAt?: unknown;
  editedAt?: unknown;
  body?: unknown;
  from?: { label?: unknown; kind?: unknown };
};

function formatFlowMessages(messages: readonly HistoryMessage[]): {
  readonly lines: string[];
  readonly throughSequence: number;
  readonly firstActivityAtMs: number;
  readonly lastActivityAtMs: number;
  readonly messageCount: number;
  readonly totalBodyChars: number;
} | null {
  const lines: string[] = [];
  const activeMessages: HistoryMessage[] = [];
  let throughSequence = 0;
  let totalBodyChars = 0;
  for (const msg of messages) {
    const body = typeof msg.body === "string" ? postgresJsonText(msg.body).trim() : "";
    if (!body) continue;
    activeMessages.push(msg);
    totalBodyChars += body.length;
    const seq = Number(msg.sequence);
    if (Number.isSafeInteger(seq) && seq > throughSequence) throughSequence = seq;
    const who = typeof msg.from?.label === "string" ? postgresJsonText(msg.from.label).trim() : "Someone";
    const clipped = body.length > MESSAGE_MAX_CHARS ? `${body.slice(0, MESSAGE_MAX_CHARS)} …` : body;
    lines.push(`[#${Number.isSafeInteger(seq) ? seq : "?"}] ${who}: ${clipped}`);
  }
  if (lines.length === 0 || throughSequence === 0) return null;
  const { firstActivityAtMs, lastActivityAtMs } = flowActivityWindow(activeMessages);
  return {
    lines,
    throughSequence,
    firstActivityAtMs,
    lastActivityAtMs,
    messageCount: lines.length,
    totalBodyChars,
  };
}

function fitRecentLines(header: string, lines: readonly string[], maxBytes: number): string {
  const kept: string[] = [];
  let bytes = utf8ByteLength(header) + 2;
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const entry = lines[i]!;
    const size = utf8ByteLength(entry) + 1;
    if (bytes + size > maxBytes && kept.length > 0) break;
    kept.unshift(entry);
    bytes += size;
  }
  return `${header}\n${kept.join("\n")}`;
}

function formatLinkedPagesSection(linkedPages: readonly MemoryOrganizerLinkedPage[]): string[] {
  if (linkedPages.length === 0) return [];
  const lines = [
    "Pages ALREADY linked to this Flow (update one of these in place via `update_page` rather than creating a duplicate page):",
  ];
  for (const page of linkedPages.slice(0, 12)) {
    const headings = page.body
      ? pageBlocks(page.body)
        .filter((block) => block.depth === 2)
        .slice(0, 12)
        .map((block) => `${block.title} (#${block.id})`)
      : [];
    const roleTag = page.readOnly ? "read-only-ref" : "linked";
    lines.push(
      `- ${page.pageId} | ${page.accessMode} | ${roleTag} | parent:${page.parentPageId ?? "root"} | ${page.title}`,
    );
    if (headings.length > 0) {
      lines.push(`  Sections: ${headings.join(", ")}`);
    }
  }
  lines.push("");
  return lines;
}

function buildOrganizerInput(input: {
  readonly channelName: string;
  readonly channelMode: string;
  readonly messages: readonly HistoryMessage[];
  readonly pages: readonly MemoryOrganizerTreePage[];
  readonly linkedPages: readonly MemoryOrganizerLinkedPage[];
}): {
  readonly text: string;
  readonly throughSequence: number;
  readonly firstActivityAtMs: number;
  readonly lastActivityAtMs: number;
  readonly messageCount: number;
  readonly totalBodyChars: number;
} | null {
  const formatted = formatFlowMessages(input.messages);
  if (!formatted) return null;

  const treeHeader = [
    `Flow: #${input.channelName} (mode: ${input.channelMode})`,
    ...formatLinkedPagesSection(input.linkedPages),
    "Space Memory hierarchy (indented parent -> child; pageId | accessMode | title — summary):",
    formatMemoryOrganizerTree(input.pages, { maxBytes: TREE_MAX_BYTES }),
    "",
    "Flow messages (oldest first):",
  ].join("\n");

  return {
    text: fitRecentLines(treeHeader, formatted.lines, INPUT_MAX_BYTES),
    throughSequence: formatted.throughSequence,
    firstActivityAtMs: formatted.firstActivityAtMs,
    lastActivityAtMs: formatted.lastActivityAtMs,
    messageCount: formatted.messageCount,
    totalBodyChars: formatted.totalBodyChars,
  };
}

export type MemoryOrganizerStart =
  | { readonly started: true; readonly requestId: string }
  | { readonly started: false; readonly reason: "defer_active_churn" | "defer_cooldown" | "defer_in_flight"; readonly retryAfterMs: number }
  | { readonly started: false; readonly reason: "disabled" | "empty" | "not_eligible" | "no_machine" };

function channelMetadataRecord(channel: Record<string, unknown>): Record<string, unknown> | undefined {
  const raw = channel.metadata;
  return raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : undefined;
}

async function readOrganizerSnapshot(
  env: Env,
  spaceId: string,
  channelId: string,
  owner: PagePrincipal,
): Promise<{
  channel: Record<string, unknown>;
  channelMetadata: Record<string, unknown> | undefined;
  activeAgentCount: number;
  messages: HistoryMessage[];
  contentRevision: number;
  pages: MemoryOrganizerTreePage[];
  linkedPages: MemoryOrganizerLinkedPage[];
} | null> {
  try {
    const repo = pageRepository(env);
    const [channelResp, history, tree, convPages] = await Promise.all([
      getChannel(env, { channelId, spaceId, principal: owner, includeQuota: false }),
      channelMessageHistory(env, { channelId, limit: HISTORY_LIMIT, principal: owner }),
      repo.tree({ requestId: crypto.randomUUID(), spaceId, principal: owner }),
      repo.conversationPages({ requestId: crypto.randomUUID(), conversationId: channelId, principal: owner })
        .catch(() => ({ spaceId, pages: [], readOnlyPageIds: [] })),
    ]);
    const channel = channelResp.channel as Record<string, unknown>;
    const flowMode = typeof channel.mode === "string" ? channel.mode : "open";
    const authority = (history as { contentAuthority?: { contentRevision?: unknown } }).contentAuthority;
    const rev = Number(authority?.contentRevision ?? 0);
    const readOnlySet = new Set(convPages.readOnlyPageIds);
    const presence = channel.memberPresence as Record<string, ChannelMemberPresence> | undefined;
    const effectiveMode = (page: { accessMode: "open" | "restricted"; effectivelyRestricted?: boolean }) =>
      (page.effectivelyRestricted ?? page.accessMode === "restricted") ? "restricted" as const : "open" as const;
    const visibleTreePages = flowMode === "open"
      ? tree.pages.filter((page) => effectiveMode(page) === "open")
      : tree.pages;
    const visibleLinkedPages = flowMode === "open"
      ? convPages.pages.filter((page) => effectiveMode(page) === "open")
      : convPages.pages;
    return {
      channel,
      channelMetadata: channelMetadataRecord(channel),
      activeAgentCount: countActiveDreamAgents(presence),
      messages: Array.isArray(history.messages) ? (history.messages as HistoryMessage[]) : [],
      contentRevision: Number.isSafeInteger(rev) && rev >= 0 ? rev : 0,
      pages: visibleTreePages.map((page) => ({
        pageId: page.pageId,
        parentPageId: page.parentPageId,
        title: page.title,
        accessMode: effectiveMode(page),
        canEdit: page.canEdit,
        summary: page.summary?.text ?? null,
      })),
      linkedPages: visibleLinkedPages.map((page) => ({
        pageId: page.pageId,
        parentPageId: page.parentPageId,
        title: page.title,
        accessMode: effectiveMode(page),
        headRevision: page.headRevision,
        updatedAt: page.updatedAt,
        body: page.body,
        readOnly: readOnlySet.has(page.pageId),
      })),
    };
  } catch {
    return null;
  }
}

async function collectCandidateMachines(
  env: Env,
  spaceId: string,
  purpose: string,
): Promise<TextTaskMachine[]> {
  const machines: TextTaskMachine[] = [];
  for await (const machine of textTaskMachines(env, spaceId, purpose)) {
    machines.push(machine);
    if (machines.length >= MAX_CANDIDATE_MACHINES) break;
  }
  return machines;
}

/**
 * Layer-2 async Memory Organizer entry point: inspects a quiet settled Flow and dispatches
 * Phase-1 triage on an eligible Space Machine (reading strictly as that Machine's owner),
 * guarded by cross-machine watermarks, active-agent deferral, quiet window, and cooldown.
 */
export async function startMemoryOrganizer(
  env: Env,
  input: {
    readonly channelId: string;
    readonly spaceId?: string;
    readonly nowMs?: number;
    readonly lastOrganizedSequence?: number;
    readonly lastOrganizedContentRevision?: number;
    readonly quietThresholdMs?: number;
    readonly cooldownMs?: number;
  },
): Promise<MemoryOrganizerStart> {
  const spaceId = input.spaceId ?? await channelSpaceId(env, input.channelId);
  if (!isMemoryOrganizerEnabled(env, spaceId)) {
    return { started: false, reason: "disabled" };
  }

  const nowMs = input.nowMs ?? Date.now();
  const candidates = await collectCandidateMachines(env, spaceId, "memory-organizer");
  if (candidates.length === 0) {
    return { started: false, reason: "no_machine" };
  }

  const watermarkTargets = candidates.map((m) => ({ ownerUserId: m.ownerUserId, machineId: m.machineId }));
  const machineControl = new PostgresMachineControlRepository(machineDatabase(env));
  const commandIdPrefix = `memory-organizer:${input.channelId}:`;

  for (const machine of candidates) {
    const owner: PagePrincipal = { kind: "user", id: machine.ownerUserId };
    const snapshot = await readOrganizerSnapshot(env, spaceId, input.channelId, owner);
    if (!snapshot) continue;

    if (isMemoryOrganizerExcludedChannel(snapshot.channelMetadata)) {
      return { started: false, reason: "not_eligible" };
    }

    const { channel, messages, contentRevision, pages, linkedPages, activeAgentCount } = snapshot;
    const prepared = buildOrganizerInput({
      channelName: String(channel.name ?? input.channelId),
      channelMode: typeof channel.mode === "string" ? channel.mode : "open",
      messages,
      pages,
      linkedPages,
    });
    if (!prepared) return { started: false, reason: "empty" };
    if (prepared.messageCount < 2 && prepared.totalBodyChars < MEMORY_ORGANIZER_MIN_SINGLE_MESSAGE_CHARS) {
      return { started: false, reason: "empty" };
    }

    const watermark = await machineControl.textTaskWatermark({
      requestId: crypto.randomUUID(),
      targets: watermarkTargets,
      commandIdPrefix,
    }).catch(() => ({ hasInFlight: false, latestCompleted: null }));

    const latestCompleted = watermark.latestCompleted
      ? memoryOrganizerRequest(watermark.latestCompleted.commandId)
      : null;
    const quietThresholdMs = input.quietThresholdMs ?? MEMORY_ORGANIZER_QUIET_THRESHOLD_MS;
    const cooldownMs = input.cooldownMs ?? MEMORY_ORGANIZER_COOLDOWN_MS;
    const quietElapsedMs = prepared.lastActivityAtMs > 0 ? Math.max(0, nowMs - prepared.lastActivityAtMs) : 0;
    const cooldownElapsedMs = watermark.latestCompleted && watermark.latestCompleted.completedAtMs > 0
      ? Math.max(0, nowMs - watermark.latestCompleted.completedAtMs)
      : cooldownMs;
    const hasActiveAgent = activeAgentCount > 0;

    const eligibility = evaluateMemoryOrganizerEligibility({
      currentSequence: prepared.throughSequence,
      currentContentRevision: contentRevision,
      lastOrganizedSequence: input.lastOrganizedSequence ?? latestCompleted?.throughSequence ?? 0,
      lastOrganizedContentRevision: input.lastOrganizedContentRevision ?? latestCompleted?.throughContentRevision ?? 0,
      quietElapsedMs,
      cooldownElapsedMs,
      hasInFlight: watermark.hasInFlight,
      hasActiveAgent,
      quietThresholdMs,
      cooldownMs,
    });

    if (eligibility === "defer_in_flight") {
      return {
        started: false,
        reason: "defer_in_flight",
        retryAfterMs: MEMORY_ORGANIZER_IN_FLIGHT_DEFER_MS,
      };
    }
    if (eligibility === "defer_active_churn") {
      const remainingQuietMs = Math.max(1_000, quietThresholdMs - quietElapsedMs);
      return {
        started: false,
        reason: "defer_active_churn",
        retryAfterMs: hasActiveAgent
          ? Math.max(MEMORY_ORGANIZER_ACTIVE_AGENT_DEFER_MS, remainingQuietMs)
          : remainingQuietMs,
      };
    }
    if (eligibility === "defer_cooldown") {
      return {
        started: false,
        reason: "defer_cooldown",
        retryAfterMs: Math.max(1_000, cooldownMs - cooldownElapsedMs),
      };
    }
    if (eligibility !== "run_organizer") {
      return { started: false, reason: "not_eligible" };
    }

    const space = await getSpace(env, { spaceId, principal: owner }) as { metadata?: unknown } | undefined;
    const requestId = buildMemoryOrganizerRequestId({
      channelId: input.channelId,
      spaceId,
      throughSequence: prepared.throughSequence,
      throughContentRevision: contentRevision,
    });
    const spaceHasHierarchy = pages.some((page) => page.parentPageId !== null);
    await issueTextTask(env, machine, {
      requestId,
      instruction: triageInstruction(spaceLanguage(space?.metadata), spaceHasHierarchy),
      input: prepared.text,
    });
    return { started: true, requestId };
  }

  return { started: false, reason: "no_machine" };
}

function allowedWriteGuardForTarget(
  flowMode: string,
  target: {
    readonly accessMode: string;
    readonly effectivelyRestricted?: boolean;
    readonly governance?: unknown;
    readonly agentSuggestOnly: boolean;
    readonly canEdit: boolean;
  },
): "allow_direct" | "suggest_only" | null {
  const { guard } = evaluateMemoryOrganizerWrite({
    flowMode,
    targetAccessMode: (target.effectivelyRestricted ?? target.accessMode === "restricted") ? "restricted" : "open",
    targetIsGovernance: Boolean(target.governance),
    targetAgentSuggestOnly: target.agentSuggestOnly,
    targetCanEdit: target.canEdit,
  });
  return guard === "allow_direct" || guard === "suggest_only" ? guard : null;
}

/**
 * Dispatches Phase-2 read-before-write page reconciliation on an eligible Machine whose owner
 * can read both the Flow and the target page, using a deterministic requestId derived from
 * Phase-1 so replayed callbacks remain strictly idempotent.
 */
async function dispatchReconcileTask(
  env: Env,
  input: {
    readonly spaceId: string;
    readonly channelId: string;
    readonly throughSequence: number;
    readonly throughContentRevision: number;
    readonly targetPageId: string;
    readonly nonce: string;
    readonly preferredOwnerUserId: string;
    readonly preferredMachineId?: string;
  },
): Promise<boolean> {
  const candidates = await collectCandidateMachines(env, input.spaceId, "memory-organizer-reconcile");
  if (candidates.length === 0) return false;

  const ordered = [
    ...candidates.filter(
      (m) => m.ownerUserId === input.preferredOwnerUserId
        && (!input.preferredMachineId || m.machineId === input.preferredMachineId),
    ),
    ...candidates.filter(
      (m) => !(m.ownerUserId === input.preferredOwnerUserId
        && (!input.preferredMachineId || m.machineId === input.preferredMachineId)),
    ),
  ];

  const repo = pageRepository(env);
  for (const machine of ordered) {
    const owner: PagePrincipal = { kind: "user", id: machine.ownerUserId };
    const [channelResp, history, pageRead] = await Promise.all([
      getChannel(env, { channelId: input.channelId, spaceId: input.spaceId, principal: owner, includeQuota: false }).catch(() => null),
      channelMessageHistory(env, { channelId: input.channelId, limit: HISTORY_LIMIT, principal: owner }).catch(() => null),
      repo.read({ requestId: crypto.randomUUID(), spaceId: input.spaceId, pageId: input.targetPageId, principal: owner }).catch(() => null),
    ]);
    if (!channelResp || !history || !pageRead) continue;

    const channel = channelResp.channel as Record<string, unknown>;
    if (isMemoryOrganizerExcludedChannel(channelMetadataRecord(channel))) return false;
    const flowMode = typeof channel.mode === "string" ? channel.mode : "open";
    const target = pageRead.page;
    if (!allowedWriteGuardForTarget(flowMode, target)) {
      return false;
    }

    const messages = Array.isArray(history.messages) ? (history.messages as HistoryMessage[]) : [];
    const formatted = formatFlowMessages(messages);
    if (!formatted) return false;

    const pageContext = formatPageForReconcile(
      { pageId: target.pageId, title: target.title, accessMode: target.accessMode, body: target.body },
      RECONCILE_PAGE_MAX_BYTES,
    );
    const header = [
      `Flow: #${String(channel.name ?? input.channelId)} (mode: ${flowMode})`,
      "",
      pageContext,
      "",
      "Flow messages (oldest first):",
    ].join("\n");

    const space = await getSpace(env, { spaceId: input.spaceId, principal: owner }) as { metadata?: unknown } | undefined;
    const requestId = buildMemoryOrganizerRequestId({
      channelId: input.channelId,
      spaceId: input.spaceId,
      throughSequence: input.throughSequence,
      throughContentRevision: input.throughContentRevision,
      targetPageId: target.pageId,
      nonce: input.nonce,
    });
    await issueTextTask(env, machine, {
      requestId,
      instruction: reconcileInstruction(spaceLanguage(space?.metadata)),
      input: fitRecentLines(header, formatted.lines, INPUT_MAX_BYTES),
    });
    return true;
  }

  return false;
}

/**
 * Applies a completed Layer-2 Memory Organizer text-task answer (Phase-1 triage or Phase-2
 * read-before-write reconcile) under Z3-proved privacy, governance, root-drift, duplicate,
 * and action-validity guardrails.
 */
export async function memoryOrganizerAnswered(
  env: Env,
  task: {
    readonly requestId: string;
    readonly result: TextTaskResult;
    readonly ownerUserId: string;
    readonly machineId?: string;
  },
): Promise<void> {
  const request = memoryOrganizerRequest(task.requestId);
  if (!request || task.result.status !== "completed" || !task.result.text) return;
  if (!isMemoryOrganizerEnabled(env, request.spaceId)) return;

  const owner: PagePrincipal = { kind: "user", id: task.ownerUserId };
  const channelResp = await getChannel(env, {
    channelId: request.channelId,
    spaceId: request.spaceId,
    principal: owner,
    includeQuota: false,
  }).catch(() => null);
  if (!channelResp) return;
  const channel = channelResp.channel as Record<string, unknown>;
  if (isMemoryOrganizerExcludedChannel(channelMetadataRecord(channel))) return;
  const flowMode = typeof channel.mode === "string" ? channel.mode : "open";
  const repo = pageRepository(env);

  // Phase 2: Read-Before-Write Reconcile completion -> atomic multi-section page edit.
  if (request.phase === "reconcile" && request.targetPageId) {
    const parsed = parseMemoryOrganizerReconcileAnswer(task.result.text);
    if (!parsed || parsed.decision.action === "skip") return;

    const read = await repo.read({
      requestId: crypto.randomUUID(),
      spaceId: request.spaceId,
      pageId: request.targetPageId,
      principal: owner,
    }).catch(() => null);
    if (!read) return;

    const target = read.page;
    const guard = allowedWriteGuardForTarget(flowMode, target);
    if (!guard) return;

    const applied = applyMemoryOrganizerPageUpdates(target.body, parsed.decision.updates);
    if (!applied) return;
    const { updatedBody, resolvedSectionIds } = applied;

    const presetId = task.result.presetId;
    const principal: PageSessionPrincipal = {
      kind: "agent",
      id: `memory-organizer:${presetId}`,
      label: `Memory Organizer (${presetId})`,
      harness: presetId,
      ownerUserId: task.ownerUserId,
    };

    const editResp = await sessionCall(env, request.spaceId, target.pageId, "/internal/edit", {
      principal,
      baseRevision: target.headRevision,
      body: updatedBody,
      conversationIds: [request.channelId],
    });
    if (editResp.ok) {
      const updatedBlocks = pageBlocks(updatedBody);
      const primaryBlock = resolvedSectionIds
        .map((id) => updatedBlocks.find((block) => block.id === id))
        .find((block): block is NonNullable<typeof block> => Boolean(block));
      await repo.link({
        requestId: crypto.randomUUID(),
        spaceId: request.spaceId,
        principal: owner,
        conversationId: request.channelId,
        pageId: target.pageId,
        ...(primaryBlock ? { blockId: primaryBlock.id } : {}),
        source: "reference",
      }).catch(() => undefined);
    }
    return;
  }

  // Phase 1: Triage completion -> skip, dispatch Phase-2 reconcile, or guarded create_page.
  const parsed = parseMemoryOrganizerAnswer(task.result.text);
  if (!parsed || parsed.decision.action === "skip") return;
  const decision = parsed.decision;

  if (decision.action === "update_page") {
    await dispatchReconcileTask(env, {
      spaceId: request.spaceId,
      channelId: request.channelId,
      throughSequence: request.throughSequence,
      throughContentRevision: request.throughContentRevision,
      targetPageId: decision.pageId,
      nonce: request.nonce,
      preferredOwnerUserId: task.ownerUserId,
      ...(task.machineId ? { preferredMachineId: task.machineId } : {}),
    });
    return;
  }

  // `create_page`: enforce Z3-proved parent, anti-root-drift, and duplicate-page guardrails.
  const [tree, convPages, history] = await Promise.all([
    repo.tree({ requestId: crypto.randomUUID(), spaceId: request.spaceId, principal: owner }).catch(() => null),
    repo.conversationPages({ requestId: crypto.randomUUID(), conversationId: request.channelId, principal: owner })
      .catch(() => ({ spaceId: request.spaceId, pages: [], readOnlyPageIds: [] })),
    channelMessageHistory(env, { channelId: request.channelId, limit: HISTORY_LIMIT, principal: owner }).catch(() => null),
  ]);
  if (!tree) return;

  const readOnlySet = new Set(convPages.readOnlyPageIds);
  const effectiveMode = (page: { accessMode: "open" | "restricted"; effectivelyRestricted?: boolean }) =>
    (page.effectivelyRestricted ?? page.accessMode === "restricted") ? "restricted" as const : "open" as const;
  const treePages: MemoryOrganizerTreePage[] = (flowMode === "open"
    ? tree.pages.filter((page) => effectiveMode(page) === "open")
    : tree.pages
  ).map((page) => ({
    pageId: page.pageId,
    parentPageId: page.parentPageId,
    title: page.title,
    accessMode: effectiveMode(page),
    canEdit: page.canEdit,
    summary: page.summary?.text ?? null,
  }));
  const linkedPages: MemoryOrganizerLinkedPage[] = (flowMode === "open"
    ? convPages.pages.filter((page) => effectiveMode(page) === "open")
    : convPages.pages
  ).map((page) => ({
    pageId: page.pageId,
    parentPageId: page.parentPageId,
    title: page.title,
    accessMode: effectiveMode(page),
    headRevision: page.headRevision,
    updatedAt: page.updatedAt,
    readOnly: readOnlySet.has(page.pageId),
  }));
  const messages = Array.isArray(history?.messages) ? (history.messages as HistoryMessage[]) : [];
  const formatted = formatFlowMessages(messages);

  const createCheck = evaluateMemoryOrganizerCreate({
    flowMode,
    parentPageId: decision.parentPageId,
    title: decision.title,
    treePages,
    linkedPages,
    ...(formatted?.firstActivityAtMs ? { flowFirstActivityMs: formatted.firstActivityAtMs } : {}),
  });

  if (createCheck.guard !== "allow_create") {
    if (createCheck.guard === "block_duplicate_page" && createCheck.duplicatePageId) {
      await dispatchReconcileTask(env, {
        spaceId: request.spaceId,
        channelId: request.channelId,
        throughSequence: request.throughSequence,
        throughContentRevision: request.throughContentRevision,
        targetPageId: createCheck.duplicatePageId,
        nonce: request.nonce,
        preferredOwnerUserId: task.ownerUserId,
        ...(task.machineId ? { preferredMachineId: task.machineId } : {}),
      });
    }
    return;
  }

  // Privacy-preserving accessMode (`closed` Flow -> `restricted` Memory page).
  const { newPageAccessMode } = evaluateMemoryOrganizerWrite({
    flowMode,
    targetAccessMode: flowMode === "closed" ? "restricted" : "open",
    targetIsGovernance: false,
    targetAgentSuggestOnly: false,
    targetCanEdit: true,
  });

  const presetId = task.result.presetId;
  const organizerPrincipal: PagePrincipal = {
    kind: "agent",
    id: `memory-organizer:${presetId}`,
    label: `Memory Organizer (${presetId})`,
    harness: presetId,
    ownerUserId: task.ownerUserId,
  };
  const visibleIds = newPageAccessMode === "restricted" && Array.isArray(channel.visibleHumanMemberIds)
    ? channel.visibleHumanMemberIds
      .filter((entry): entry is string => typeof entry === "string" && entry.startsWith("user:"))
      .map((entry) => entry.slice("user:".length))
      .filter(Boolean)
    : [];
  const initialAccess = newPageAccessMode === "restricted"
    ? [...new Set([task.ownerUserId, ...visibleIds])].map((userId) => ({ userId, access: "edit" as const }))
    : undefined;
  const created = await repo.create({
    requestId: crypto.randomUUID(),
    spaceId: request.spaceId,
    principal: organizerPrincipal,
    title: decision.title,
    body: decision.body,
    accessMode: newPageAccessMode,
    ...(initialAccess?.length ? { initialAccess } : {}),
    ...(decision.parentPageId ? { parentPageId: decision.parentPageId } : {}),
  }).catch(() => null);
  if (created?.page?.pageId) {
    await repo.link({
      requestId: crypto.randomUUID(),
      spaceId: request.spaceId,
      principal: owner,
      conversationId: request.channelId,
      pageId: created.page.pageId,
      source: "reference",
    }).catch(() => undefined);
  }
}
