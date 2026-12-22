import * as mbt from "#mbt/connectors_and_product_core";
import { PostgresMachineControlRepository, PostgresPageRepository, type PagePrincipal } from "@xmatrix/db";
import { pageBlocks, postgresJsonText, type ChannelMemberPresence, type TextTaskResult } from "@xmatrix/protocol";
import { channelMessageHistory } from "./channel-messages";
import { machineDatabase } from "./machines";
import { shieldJson, shieldText, unshieldValue } from "./mbt-json";
import {
  applyMemoryOrganizerPageUpdates, buildMemoryOrganizerRequestId, evaluateMemoryOrganizerCreate,
  evaluateMemoryOrganizerEligibility, evaluateMemoryOrganizerWrite, flowActivityWindow,
  formatMemoryOrganizerTree, formatPageForReconcile, isMemoryOrganizerEnabled, isMemoryOrganizerExcludedChannel,
  MEMORY_ORGANIZER_ACTIVE_AGENT_DEFER_MS, MEMORY_ORGANIZER_COOLDOWN_MS, MEMORY_ORGANIZER_IN_FLIGHT_DEFER_MS,
  MEMORY_ORGANIZER_MIN_SINGLE_MESSAGE_CHARS, MEMORY_ORGANIZER_QUIET_THRESHOLD_MS, memoryOrganizerRequest,
  parseMemoryOrganizerAnswer, parseMemoryOrganizerReconcileAnswer,
  type MemoryOrganizerLinkedPage, type MemoryOrganizerTreePage,
} from "./memory-organizer-policy";
import { pageRepositoryOptions } from "./page-blocks-flag";
import { pageDatabaseOptions, sessionCall } from "./page-session-client";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import { countActiveDreamAgents } from "./space-dream-policy";
import { spaceLanguage } from "./space-language";
import { channelSpaceId, getChannel, getSpace } from "./space-reads";
import { issueTextTask, textTaskMachines, type TextTaskMachine } from "./text-task-machines";
import type { Env } from "./types";

const INPUT_MAX_BYTES = 64 * 1024, TREE_MAX_BYTES = 22 * 1024, RECONCILE_PAGE_MAX_BYTES = 34 * 1024;
const MESSAGE_MAX_CHARS = 1_500, HISTORY_LIMIT = 60, MAX_CANDIDATE_MACHINES = 32;
type HistoryMessage = { sequence?: unknown; sentAt?: unknown; editedAt?: unknown; body?: unknown; from?: { label?: unknown; kind?: unknown } };
export type MemoryOrganizerStart =
  | { readonly started: true; readonly requestId: string }
  | { readonly started: false; readonly reason: "defer_active_churn" | "defer_cooldown" | "defer_in_flight"; readonly retryAfterMs: number }
  | { readonly started: false; readonly reason: "disabled" | "empty" | "not_eligible" | "no_machine" };

const pageRepository = (env: Env) => new PostgresPageRepository(createPostgresAuthorityDatabase(env, pageDatabaseOptions), pageRepositoryOptions(env));
const chMeta = (ch: Record<string, unknown>) => (ch.metadata && typeof ch.metadata === "object" && !Array.isArray(ch.metadata) ? (ch.metadata as Record<string, unknown>) : undefined);

function formatFlowMessages(messages: readonly HistoryMessage[]) {
  const s = shieldJson(messages.map(m => ({ body: typeof m.body === "string" ? postgresJsonText(m.body) : "", sequence: Number(m.sequence), who: typeof m.from?.label === "string" ? postgresJsonText(m.from.label) : "" })));
  const res = unshieldValue(JSON.parse(mbt.memoryOrgFormatFlowMessagesJson(s.json, MESSAGE_MAX_CHARS)) as { ok: boolean; lines?: string[]; activeIndices?: number[]; throughSequence?: number; messageCount?: number; totalBodyChars?: number }, s.shielded);
  if (!res.ok) return null;
  return { lines: res.lines!, throughSequence: res.throughSequence!, ...flowActivityWindow(res.activeIndices!.map(i => messages[i]!)), messageCount: res.messageCount!, totalBodyChars: res.totalBodyChars! };
}

const fitRecentLines = (header: string, lines: readonly string[]) => {
  const sH = shieldText(header), sL = shieldJson(lines);
  return unshieldValue(mbt.memoryOrgFitRecentLines(sH.text, sL.json, INPUT_MAX_BYTES), sH.shielded || sL.shielded);
};

const filterVisiblePages = <T>(flowMode: string, pages: readonly unknown[], readOnlyIds: readonly string[], isLinked: boolean): T[] => {
  const sP = shieldJson(pages);
  return unshieldValue(JSON.parse(mbt.memoryOrgFilterVisiblePagesJson(flowMode, sP.json, JSON.stringify(readOnlyIds), isLinked)) as T[], sP.shielded);
};

async function collectCandidateMachines(env: Env, spaceId: string, purpose: string): Promise<TextTaskMachine[]> {
  const machines: TextTaskMachine[] = [];
  for await (const m of textTaskMachines(env, spaceId, purpose)) { machines.push(m); if (machines.length >= MAX_CANDIDATE_MACHINES) break; }
  return machines;
}

export async function startMemoryOrganizer(env: Env, input: {
  readonly channelId: string; readonly spaceId?: string; readonly nowMs?: number;
  readonly lastOrganizedSequence?: number; readonly lastOrganizedContentRevision?: number; readonly quietThresholdMs?: number; readonly cooldownMs?: number;
}): Promise<MemoryOrganizerStart> {
  const spaceId = input.spaceId ?? await channelSpaceId(env, input.channelId);
  if (!isMemoryOrganizerEnabled(env, spaceId)) return { started: false, reason: "disabled" };
  const nowMs = input.nowMs ?? Date.now(), candidates = await collectCandidateMachines(env, spaceId, "memory-organizer");
  if (!candidates.length) return { started: false, reason: "no_machine" };
  const watermarkTargets = candidates.map(m => ({ ownerUserId: m.ownerUserId, machineId: m.machineId })), machineControl = new PostgresMachineControlRepository(machineDatabase(env)), repo = pageRepository(env);
  for (const machine of candidates) {
    const owner: PagePrincipal = { kind: "user", id: machine.ownerUserId };
    let channel: Record<string, unknown>, history: Awaited<ReturnType<typeof channelMessageHistory>>, tree: Awaited<ReturnType<typeof repo.tree>>, convPages: { pages: unknown[]; readOnlyPageIds: string[] };
    try {
      const [chResp, h, t, cp] = await Promise.all([
        getChannel(env, { channelId: input.channelId, spaceId, principal: owner, includeQuota: false }),
        channelMessageHistory(env, { channelId: input.channelId, limit: HISTORY_LIMIT, principal: owner }),
        repo.tree({ requestId: crypto.randomUUID(), spaceId, principal: owner }),
        repo.conversationPages({ requestId: crypto.randomUUID(), conversationId: input.channelId, principal: owner }).catch(() => ({ spaceId, pages: [], readOnlyPageIds: [] })),
      ]);
      channel = chResp.channel as Record<string, unknown>; history = h; tree = t; convPages = cp;
    } catch { continue; }
    if (isMemoryOrganizerExcludedChannel(chMeta(channel))) return { started: false, reason: "not_eligible" };
    const flowMode = typeof channel.mode === "string" ? channel.mode : "open";
    const revRaw = Number((history as { contentAuthority?: { contentRevision?: unknown } }).contentAuthority?.contentRevision ?? 0);
    const contentRevision = Number.isSafeInteger(revRaw) && revRaw >= 0 ? revRaw : 0;
    const pages = filterVisiblePages<MemoryOrganizerTreePage>(flowMode, tree.pages, [], false);
    const linkedPages = filterVisiblePages<MemoryOrganizerLinkedPage>(flowMode, convPages.pages, convPages.readOnlyPageIds, true);
    const formatted = formatFlowMessages(Array.isArray(history.messages) ? (history.messages as HistoryMessage[]) : []);
    if (!formatted || (formatted.messageCount < 2 && formatted.totalBodyChars < MEMORY_ORGANIZER_MIN_SINGLE_MESSAGE_CHARS)) return { started: false, reason: "empty" };
    const watermark = await machineControl.textTaskWatermark({ requestId: crypto.randomUUID(), targets: watermarkTargets, commandIdPrefix: `memory-organizer:${input.channelId}:` }).catch(() => ({ hasInFlight: false, latestCompleted: null }));
    const latestCompleted = watermark.latestCompleted ? memoryOrganizerRequest(watermark.latestCompleted.commandId) : null;
    const quietThresholdMs = input.quietThresholdMs ?? MEMORY_ORGANIZER_QUIET_THRESHOLD_MS, cooldownMs = input.cooldownMs ?? MEMORY_ORGANIZER_COOLDOWN_MS;
    const quietElapsedMs = formatted.lastActivityAtMs > 0 ? Math.max(0, nowMs - formatted.lastActivityAtMs) : 0;
    const cooldownElapsedMs = watermark.latestCompleted && watermark.latestCompleted.completedAtMs > 0 ? Math.max(0, nowMs - watermark.latestCompleted.completedAtMs) : cooldownMs;
    const hasActiveAgent = countActiveDreamAgents(channel.memberPresence as Record<string, ChannelMemberPresence> | undefined) > 0;
    const eligibility = evaluateMemoryOrganizerEligibility({
      currentSequence: formatted.throughSequence, currentContentRevision: contentRevision,
      lastOrganizedSequence: input.lastOrganizedSequence ?? latestCompleted?.throughSequence ?? 0,
      lastOrganizedContentRevision: input.lastOrganizedContentRevision ?? latestCompleted?.throughContentRevision ?? 0,
      quietElapsedMs, cooldownElapsedMs, hasInFlight: watermark.hasInFlight, hasActiveAgent, quietThresholdMs, cooldownMs,
    });
    const plan = JSON.parse(mbt.memoryOrgPlanEligibilityOutcomeJson(eligibility, quietThresholdMs, quietElapsedMs, cooldownMs, cooldownElapsedMs, hasActiveAgent, MEMORY_ORGANIZER_IN_FLIGHT_DEFER_MS, MEMORY_ORGANIZER_ACTIVE_AGENT_DEFER_MS)) as { run: boolean; reason?: string; retryAfterMs?: number };
    if (!plan.run) return plan.retryAfterMs !== undefined ? { started: false, reason: plan.reason as "defer_active_churn" | "defer_cooldown" | "defer_in_flight", retryAfterMs: plan.retryAfterMs } : { started: false, reason: "not_eligible" };
    const linkedSummary = linkedPages.slice(0, 12).map(p => ({ pageId: p.pageId, parentPageId: p.parentPageId, title: p.title, accessMode: p.accessMode, readOnly: p.readOnly, headings: p.body ? pageBlocks(p.body).filter(b => b.depth === 2).slice(0, 12).map(b => `${b.title} (#${b.id})`) : [] }));
    const sN = shieldText(String(channel.name ?? input.channelId)), sL = shieldJson(linkedSummary), sT = shieldText(formatMemoryOrganizerTree(pages, { maxBytes: TREE_MAX_BYTES }));
    const header = unshieldValue(mbt.memoryOrgBuildTriageHeaderJson(sN.text, flowMode, sL.json, sT.text), sN.shielded || sL.shielded || sT.shielded);
    const space = await getSpace(env, { spaceId, principal: owner }) as { metadata?: unknown } | undefined;
    const requestId = buildMemoryOrganizerRequestId({ channelId: input.channelId, spaceId, throughSequence: formatted.throughSequence, throughContentRevision: contentRevision });
    await issueTextTask(env, machine, { requestId, instruction: mbt.memoryOrgTriageInstruction(spaceLanguage(space?.metadata), pages.some(p => p.parentPageId !== null)), input: fitRecentLines(header, formatted.lines) });
    return { started: true, requestId };
  }
  return { started: false, reason: "no_machine" };
}

const canWriteTarget = (flowMode: string, target: { readonly accessMode: string; readonly effectivelyRestricted?: boolean; readonly governance?: unknown; readonly agentSuggestOnly: boolean; readonly canEdit: boolean }) => {
  const { guard } = evaluateMemoryOrganizerWrite({ flowMode, targetAccessMode: (target.effectivelyRestricted ?? target.accessMode === "restricted") ? "restricted" : "open", targetIsGovernance: Boolean(target.governance), targetAgentSuggestOnly: target.agentSuggestOnly, targetCanEdit: target.canEdit });
  return guard === "allow_direct" || guard === "suggest_only";
};

async function dispatchReconcileTask(env: Env, input: {
  readonly spaceId: string; readonly channelId: string; readonly throughSequence: number; readonly throughContentRevision: number;
  readonly targetPageId: string; readonly nonce: string; readonly preferredOwnerUserId: string; readonly preferredMachineId?: string;
}): Promise<boolean> {
  const candidates = await collectCandidateMachines(env, input.spaceId, "memory-organizer-reconcile");
  if (!candidates.length) return false;
  const order = JSON.parse(mbt.memoryOrgOrderMachineIndicesJson(JSON.stringify(candidates.map(m => ({ ownerUserId: m.ownerUserId, machineId: m.machineId }))), input.preferredOwnerUserId, input.preferredMachineId ?? "")) as number[];
  const repo = pageRepository(env);
  for (const idx of order) {
    const machine = candidates[idx]!, owner: PagePrincipal = { kind: "user", id: machine.ownerUserId };
    const [chResp, history, pageRead] = await Promise.all([
      getChannel(env, { channelId: input.channelId, spaceId: input.spaceId, principal: owner, includeQuota: false }).catch(() => null),
      channelMessageHistory(env, { channelId: input.channelId, limit: HISTORY_LIMIT, principal: owner }).catch(() => null),
      repo.read({ requestId: crypto.randomUUID(), spaceId: input.spaceId, pageId: input.targetPageId, principal: owner }).catch(() => null),
    ]);
    if (!chResp || !history || !pageRead) continue;
    const channel = chResp.channel as Record<string, unknown>, flowMode = typeof channel.mode === "string" ? channel.mode : "open", target = pageRead.page;
    if (isMemoryOrganizerExcludedChannel(chMeta(channel)) || !canWriteTarget(flowMode, target)) return false;
    const formatted = formatFlowMessages(Array.isArray(history.messages) ? (history.messages as HistoryMessage[]) : []);
    if (!formatted) return false;
    const header = [`Flow: #${String(channel.name ?? input.channelId)} (mode: ${flowMode})`, "", formatPageForReconcile({ pageId: target.pageId, title: target.title, accessMode: target.accessMode, body: target.body }, RECONCILE_PAGE_MAX_BYTES), "", "Flow messages (oldest first):"].join("\n");
    const space = await getSpace(env, { spaceId: input.spaceId, principal: owner }) as { metadata?: unknown } | undefined;
    const requestId = buildMemoryOrganizerRequestId({ channelId: input.channelId, spaceId: input.spaceId, throughSequence: input.throughSequence, throughContentRevision: input.throughContentRevision, targetPageId: target.pageId, nonce: input.nonce });
    await issueTextTask(env, machine, { requestId, instruction: mbt.memoryOrgReconcileInstruction(spaceLanguage(space?.metadata)), input: fitRecentLines(header, formatted.lines) });
    return true;
  }
  return false;
}

export async function memoryOrganizerAnswered(env: Env, task: { readonly requestId: string; readonly result: TextTaskResult; readonly ownerUserId: string; readonly machineId?: string }): Promise<void> {
  const req = memoryOrganizerRequest(task.requestId);
  if (!req || task.result.status !== "completed" || !task.result.text || !isMemoryOrganizerEnabled(env, req.spaceId)) return;
  const owner: PagePrincipal = { kind: "user", id: task.ownerUserId };
  const chResp = await getChannel(env, { channelId: req.channelId, spaceId: req.spaceId, principal: owner, includeQuota: false }).catch(() => null);
  if (!chResp) return;
  const channel = chResp.channel as Record<string, unknown>, flowMode = typeof channel.mode === "string" ? channel.mode : "open", repo = pageRepository(env);
  if (isMemoryOrganizerExcludedChannel(chMeta(channel))) return;
  const presetId = task.result.presetId, agentPrincipal = { kind: "agent" as const, id: `memory-organizer:${presetId}`, label: `Memory Organizer (${presetId})`, harness: presetId, ownerUserId: task.ownerUserId };
  if (req.phase === "reconcile" && req.targetPageId) {
    const parsed = parseMemoryOrganizerReconcileAnswer(task.result.text);
    if (!parsed || parsed.decision.action === "skip") return;
    const read = await repo.read({ requestId: crypto.randomUUID(), spaceId: req.spaceId, pageId: req.targetPageId, principal: owner }).catch(() => null);
    if (!read || !canWriteTarget(flowMode, read.page)) return;
    const applied = applyMemoryOrganizerPageUpdates(read.page.body, parsed.decision.updates);
    if (!applied) return;
    const editResp = await sessionCall(env, req.spaceId, read.page.pageId, "/internal/edit", { principal: agentPrincipal, baseRevision: read.page.headRevision, body: applied.updatedBody, conversationIds: [req.channelId] });
    if (editResp.ok) {
      const blocks = pageBlocks(applied.updatedBody), primary = applied.resolvedSectionIds.map(id => blocks.find(b => b.id === id)).find((b): b is NonNullable<typeof b> => Boolean(b));
      await repo.link({ requestId: crypto.randomUUID(), spaceId: req.spaceId, principal: owner, conversationId: req.channelId, pageId: read.page.pageId, ...(primary ? { blockId: primary.id } : {}), source: "reference" }).catch(() => undefined);
    }
    return;
  }
  const parsed = parseMemoryOrganizerAnswer(task.result.text);
  if (!parsed || parsed.decision.action === "skip") return;
  const decision = parsed.decision;
  const reconcileTarget = (targetPageId: string) => dispatchReconcileTask(env, { spaceId: req.spaceId, channelId: req.channelId, throughSequence: req.throughSequence, throughContentRevision: req.throughContentRevision, targetPageId, nonce: req.nonce, preferredOwnerUserId: task.ownerUserId, ...(task.machineId ? { preferredMachineId: task.machineId } : {}) });
  if (decision.action === "update_page") { await reconcileTarget(decision.pageId); return; }
  const [tree, convPages, history] = await Promise.all([
    repo.tree({ requestId: crypto.randomUUID(), spaceId: req.spaceId, principal: owner }).catch(() => null),
    repo.conversationPages({ requestId: crypto.randomUUID(), conversationId: req.channelId, principal: owner }).catch(() => ({ spaceId: req.spaceId, pages: [], readOnlyPageIds: [] })),
    channelMessageHistory(env, { channelId: req.channelId, limit: HISTORY_LIMIT, principal: owner }).catch(() => null),
  ]);
  if (!tree) return;
  const formatted = formatFlowMessages(Array.isArray(history?.messages) ? (history.messages as HistoryMessage[]) : []);
  const createCheck = evaluateMemoryOrganizerCreate({
    flowMode, parentPageId: decision.parentPageId, title: decision.title,
    treePages: filterVisiblePages<MemoryOrganizerTreePage>(flowMode, tree.pages, [], false),
    linkedPages: filterVisiblePages<MemoryOrganizerLinkedPage>(flowMode, convPages.pages, convPages.readOnlyPageIds, true),
    ...(formatted?.firstActivityAtMs ? { flowFirstActivityMs: formatted.firstActivityAtMs } : {}),
  });
  if (createCheck.guard !== "allow_create") { if (createCheck.guard === "block_duplicate_page" && createCheck.duplicatePageId) await reconcileTarget(createCheck.duplicatePageId); return; }
  const { newPageAccessMode } = evaluateMemoryOrganizerWrite({ flowMode, targetAccessMode: flowMode === "closed" ? "restricted" : "open", targetIsGovernance: false, targetAgentSuggestOnly: false, targetCanEdit: true });
  const initialAccess = JSON.parse(mbt.memoryOrgBuildInitialAccessJson(newPageAccessMode, task.ownerUserId, JSON.stringify(Array.isArray(channel.visibleHumanMemberIds) ? channel.visibleHumanMemberIds : []))) as Array<{ userId: string; access: "edit" }>;
  const created = await repo.create({ requestId: crypto.randomUUID(), spaceId: req.spaceId, principal: agentPrincipal, title: decision.title, body: decision.body, accessMode: newPageAccessMode, ...(initialAccess.length ? { initialAccess } : {}), ...(decision.parentPageId ? { parentPageId: decision.parentPageId } : {}) }).catch(() => null);
  if (created?.page?.pageId) await repo.link({ requestId: crypto.randomUUID(), spaceId: req.spaceId, principal: owner, conversationId: req.channelId, pageId: created.page.pageId, source: "reference" }).catch(() => undefined);
}
