import {
  dueSpaceDreamCandidates, PageControlError, PostgresPageRepository, readDeletedConversations,
  RegistrationAccessError, renamedPageBody, SPACE_DREAM_OPEN_SCOPE, SpaceControlError,
  XMATRIX_SYSTEM_AUTHOR_ID, type PagePrincipal, type SpaceDreamSnapshotPage,
} from "@xmatrix/db";
import {
  sliceCodeUnitsSafe, SPACE_DREAM_CHANNEL_CREATED_BY, SPACE_DREAM_CHANNEL_TITLE,
  type ChannelMemberPresence, type SpaceDreamFlowLink, type SpaceDreamProposal,
  type SpaceDreamProposalResolution, type SpaceDreamRead, type SpaceDreamRecord,
  type SpaceDreamReport, type TextTaskResult,
} from "@xmatrix/protocol";
import {
  buildDreamFlowLinkJson, buildDreamProposalResolutionJson, buildDreamReuseEntryJson,
  buildRunningDreamReadJson, buildSpaceDreamInputJson, computeDreamScheduleInputsMbt,
  findDreamProposalJson, mapDreamProposalGuardErrorMbt, normalizeDreamRulesPageIdMbt,
  parseDreamAppendHeaderJson, planApplyDreamProposalPrecheckJson, planDreamApplyMutationJson,
  planReadSpaceDreamJson, selectFirstUndeletedChannelIdMbt, validateDreamRulesPageOpenMbt,
} from "#mbt/runtime_transport_tail";
import type { AuthUser } from "./auth";
import { deliverTargetedAgentWorkMessage } from "./channel-messages";
import { targetedLiveAttemptFromDelivery, withTargetedDeliveryFallback } from "./document-work-dispatch";
import { recordCommandResult } from "./command-result";
import { shieldJson, unshieldValue } from "./mbt-json";
import { productMessageSenderPresentation } from "./message-sender-presentation";
import { pageDatabaseOptions, sessionCall, sessionPrincipal } from "./page-session-client";
import { runningPageNornPrograms } from "./norn-page-programs";
import { pageRepositoryOptions } from "./page-blocks-flag";
import { createPostgresAuthorityDatabase, createPostgresAuthorityFleet } from "./postgres-authority-fleet";
import { XMATRIX_MESSAGE_SENDER_SNAPSHOT } from "./postgres-message-authority";
import { dispatchProductMessageAppend } from "./product-message-append";
import { findReusableChannelInstance, precheckRegistrationInput, wakeRestingInstances } from "./registration-launch-dispatch";
import { runPrincipalOf } from "./run-principal";
import { captureServerErrorDiagnostic } from "./server-error-diagnostic";
import {
  analyzeSpaceDreamEntropy, buildSpaceDreamFlowPrompt, canManageSpaceDreamRules, countActiveDreamAgents,
  evaluateSpaceDreamProposalGuard, evaluateSpaceDreamSchedule, formatDreamRunMessage,
  isExpectedDreamRegistrationRefusal, isTrulyEmptyPageBody, mapDreamRegistrationError,
  mergeDeterministicDreamProposals, parseSpaceDreamAnswer, resolveSpaceDreamRulesPage,
  SPACE_DREAM_BASELINE_PROMPT, SPACE_DREAM_MIN_INTERVAL_MS, SPACE_DREAM_RETRY_BACKOFF_MS,
  SPACE_DREAM_STALE_RUNNING_MS, spaceDreamChannelId, spaceDreamRequest, spaceDreamTreeHash,
  withSpaceDreamRulesPageId, type SpaceDreamEntropyAnalysis,
} from "./space-dream-policy";
import { spaceLanguage } from "./space-language";
import { getChannel, getSpace, updateSpace } from "./spaces";
import { launchConversationAgent, openConversation } from "./system-conversation";
import { textTaskMachines } from "./text-task-machines";
import type { Env } from "./types";

const DUE_DREAM_SPACES_PER_PASS = 5;
const DREAM_CHANNEL_MAX_EPOCHS = 10;
type DreamSpaceSnapshot = { readonly ownerId?: unknown; readonly metadata?: unknown; readonly members?: ReadonlyArray<{ readonly userId?: unknown; readonly role?: unknown }> };

function dreamPages(env: Env): PostgresPageRepository {
  return new PostgresPageRepository(createPostgresAuthorityDatabase(env, pageDatabaseOptions), pageRepositoryOptions(env));
}

export async function resolveFirstUndeletedChannelId(env: Env, spaceId: string, candidates: readonly string[]): Promise<string> {
  const deleted = await readDeletedConversations(createPostgresAuthorityDatabase(env, pageDatabaseOptions), {
    requestId: crypto.randomUUID(), spaceId, channelIds: [...candidates],
  }).catch(() => new Set<string>());
  return selectFirstUndeletedChannelIdMbt(candidates, [...deleted]);
}

async function resolveActiveSpaceDreamChannelId(env: Env, spaceId: string): Promise<string> {
  const candidates = await Promise.all(Array.from({ length: DREAM_CHANNEL_MAX_EPOCHS }, (_, epoch) => spaceDreamChannelId(spaceId, epoch)));
  return resolveFirstUndeletedChannelId(env, spaceId, candidates);
}

async function readDreamChannelState(env: Env, spaceId: string, channelId: string, userId: string): Promise<{ readonly exists: boolean; readonly activeAgentCount: number }> {
  try {
    const found = await getChannel(env, { channelId, spaceId, principal: { kind: "user", id: userId }, includeQuota: false });
    const channel = found.channel as { memberPresence?: Record<string, ChannelMemberPresence> } | undefined;
    return { exists: true, activeAgentCount: countActiveDreamAgents(channel?.memberPresence) };
  } catch {
    return { exists: false, activeAgentCount: 0 };
  }
}

export function buildSpaceDreamInput(pages: readonly SpaceDreamSnapshotPage[], entropy: SpaceDreamEntropyAnalysis, nowIso: string): string {
  const pagesEnc = shieldJson(pages);
  const entropyEnc = shieldJson({
    emptyOrphanPageIds: entropy.emptyOrphanPageIds, untitledPageIds: entropy.untitledPageIds,
    bloatedPageIds: entropy.bloatedPageIds, duplicateClusters: entropy.duplicateClusters,
    stalePageIds: entropy.stalePageIds, spentOneShotEntries: [...entropy.spentOneShotByPage.entries()], metrics: entropy.metrics,
  });
  return unshieldValue(buildSpaceDreamInputJson(pagesEnc.json, entropyEnc.json, nowIso), pagesEnc.shielded || entropyEnc.shielded);
}

async function loadDreamFlowContext(env: Env, repo: PostgresPageRepository, spaceId: string, userId: string, nowMs: number) {
  const channelId = await resolveActiveSpaceDreamChannelId(env, spaceId);
  const principal: PagePrincipal = { kind: "user", id: userId };
  const [{ pages }, stored, channelState, space] = await Promise.all([
    repo.dreamSnapshot({ requestId: crypto.randomUUID(), spaceId, principal }),
    repo.latestDream({ requestId: crypto.randomUUID(), spaceId, scope: SPACE_DREAM_OPEN_SCOPE, retryWindowMs: SPACE_DREAM_RETRY_BACKOFF_MS }),
    readDreamChannelState(env, spaceId, channelId, userId),
    getSpace(env, { spaceId, principal }).catch(() => undefined) as Promise<DreamSpaceSnapshot | undefined>,
  ]);
  const readablePageIds = pages.map((p) => p.pageId);
  const currentHash = await spaceDreamTreeHash(pages);
  const entropy = analyzeSpaceDreamEntropy(pages, nowMs);
  return {
    pages, stored, readablePageIds, currentHash, entropy, channelId, channelState, space,
    rulesPage: resolveSpaceDreamRulesPage(space?.metadata, pages),
    canManageRules: canManageSpaceDreamRules(space, userId),
  };
}

function dreamFlowLink(channelId: string, channelExists: boolean, activeAgentCount: number, rulesPage: { pageId: string; title: string } | null, canManageRules: boolean): SpaceDreamFlowLink {
  return JSON.parse(buildDreamFlowLinkJson(
    channelId, channelExists, activeAgentCount, SPACE_DREAM_BASELINE_PROMPT, rulesPage?.pageId ?? "", rulesPage?.title ?? "", canManageRules,
  )) as SpaceDreamFlowLink;
}

export async function readSpaceDream(env: Env, input: { readonly spaceId: string; readonly userId: string }): Promise<SpaceDreamRead> {
  const nowMs = Date.now();
  const ctx = await loadDreamFlowContext(env, dreamPages(env), input.spaceId, input.userId, nowMs);
  const enc = shieldJson({
    flowLink: dreamFlowLink(ctx.channelId, ctx.channelState.exists, ctx.channelState.activeAgentCount, ctx.rulesPage, ctx.canManageRules),
    metrics: ctx.entropy.metrics, readablePageIds: ctx.readablePageIds, activeAgentCount: ctx.channelState.activeAgentCount,
    currentHash: ctx.currentHash, nowMs, staleRunningMs: SPACE_DREAM_STALE_RUNNING_MS,
    latestStartedAtMs: ctx.stored.latest ? Date.parse(ctx.stored.latest.startedAt) : 0,
    latest: ctx.stored.latest ?? null, earlierDone: ctx.stored.earlierDone ?? null,
  });
  return unshieldValue(JSON.parse(planReadSpaceDreamJson(enc.json)) as SpaceDreamRead, enc.shielded);
}

export async function triggerSpaceDream(
  env: Env,
  input: { readonly spaceId: string; readonly userId: string; readonly triggerKind: "scheduled" | "manual"; readonly nowMs?: number },
): Promise<{ readonly started: boolean; readonly read: SpaceDreamRead }> {
  const repo = dreamPages(env);
  const nowMs = input.nowMs ?? Date.now();
  const ctx = await loadDreamFlowContext(env, repo, input.spaceId, input.userId, nowMs);
  const lastCompleted = ctx.stored.latest?.state === "done" ? ctx.stored.latest : ctx.stored.earlierDone;
  const schedInputs = computeDreamScheduleInputsMbt(
    Boolean(lastCompleted), lastCompleted ? Date.parse(lastCompleted.startedAt) : 0, lastCompleted?.treeHash ?? "",
    ctx.currentHash, ctx.stored.latest?.state ?? "",
    ctx.stored.latest ? Date.parse(ctx.stored.latest.startedAt) : 0,
    ctx.stored.latest ? Date.parse(ctx.stored.latest.updatedAt) : 0,
    ctx.channelState.activeAgentCount, nowMs, SPACE_DREAM_MIN_INTERVAL_MS, SPACE_DREAM_STALE_RUNNING_MS, SPACE_DREAM_RETRY_BACKOFF_MS,
  );
  if (evaluateSpaceDreamSchedule({
    pageCount: ctx.pages.length, ...schedInputs, manualTrigger: input.triggerKind === "manual", failedAttempts: ctx.stored.recentFailures,
  }) !== "run_dream") {
    return { started: false, read: await readSpaceDream(env, { spaceId: input.spaceId, userId: input.userId }) };
  }
  if (input.triggerKind === "scheduled" && !ctx.channelState.exists) {
    let hasOnlineMachine = false;
    for await (const _candidate of textTaskMachines(env, input.spaceId, "space-dream")) { hasOnlineMachine = true; break; }
    if (!hasOnlineMachine) return { started: false, read: await readSpaceDream(env, { spaceId: input.spaceId, userId: input.userId }) };
  }
  await openConversation(env, {
    spaceId: input.spaceId, channelId: ctx.channelId, name: SPACE_DREAM_CHANNEL_TITLE, mode: "open",
    metadata: { createdBy: SPACE_DREAM_CHANNEL_CREATED_BY, spaceDreamScope: SPACE_DREAM_OPEN_SCOPE }, userId: input.userId,
  });

  const language = spaceLanguage(ctx.space?.metadata);
  const nowIso = new Date(nowMs).toISOString();
  const dreamId = crypto.randomUUID();
  const dreamMessageId = `space-dream:${dreamId}`;
  const commandId = `space-dream:${dreamId}`;
  const flowPrompt = buildSpaceDreamFlowPrompt({
    dreamMessageId, triggerKind: input.triggerKind, language,
    snapshotInput: buildSpaceDreamInput(ctx.pages, ctx.entropy, nowIso), rulesPage: ctx.rulesPage,
  });

  const reusable = await findReusableChannelInstance(env, {
    commandId: `space-dream-reuse:${dreamId}`.slice(0, 200), channelId: ctx.channelId, actorUserId: input.userId, policy: "idle",
  }).catch((error: unknown) => {
    captureServerErrorDiagnostic("space_dream.find_reusable_instance", error, { spaceId: input.spaceId, channelId: ctx.channelId, dreamId });
    return undefined;
  });

  const handleRegistrationError = async (error: unknown) => {
    if (error instanceof RegistrationAccessError) {
      if (input.triggerKind === "manual") throw mapDreamRegistrationError(error);
      if (isExpectedDreamRegistrationRefusal(error)) {
        return { started: false as const, read: await readSpaceDream(env, { spaceId: input.spaceId, userId: input.userId }) };
      }
    }
    throw error;
  };
  if (!reusable) {
    try { await precheckRegistrationInput(env, { commandId, actorUserId: input.userId, channelId: ctx.channelId, body: flowPrompt }); }
    catch (error) { return handleRegistrationError(error); }
  }

  const started = await repo.startDream({
    requestId: crypto.randomUUID(), spaceId: input.spaceId, dreamId, scope: SPACE_DREAM_OPEN_SCOPE,
    triggerKind: input.triggerKind, requestedByUserId: input.userId, treeHash: ctx.currentHash,
    pageCount: ctx.pages.length, metrics: ctx.entropy.metrics, staleAfterMs: SPACE_DREAM_STALE_RUNNING_MS,
  });
  const runningRead = (dream: SpaceDreamRecord, activeAgentCount: number): SpaceDreamRead => {
    const enc = shieldJson({
      readablePageIds: ctx.readablePageIds, dream, earlierDone: ctx.stored.earlierDone ?? null,
      flowLink: dreamFlowLink(ctx.channelId, true, activeAgentCount, ctx.rulesPage, ctx.canManageRules),
    });
    return unshieldValue(JSON.parse(buildRunningDreamReadJson(enc.json)) as SpaceDreamRead, enc.shielded);
  };
  if (!started.started || !started.dream) {
    return {
      started: false,
      read: started.dream ? runningRead(started.dream, ctx.channelState.activeAgentCount) : await readSpaceDream(env, { spaceId: input.spaceId, userId: input.userId }),
    };
  }

  try {
    const launchFresh = async () => {
      await launchConversationAgent(env, input.userId, {
        channelId: ctx.channelId, commandId, body: flowPrompt, initialMessageId: dreamMessageId, presentationMessageId: dreamMessageId,
        runMetadata: { sourceMention: "@auto?", routedAs: "space_dream", dreamId, triggerKind: input.triggerKind, treeHash: ctx.currentHash },
      });
    };
    const appendDreamHeader = async (): Promise<{ sequence: number; committedAt: string }> => {
      const appendResp = await dispatchProductMessageAppend(env, ctx.channelId, {
        commandId: `space-dream-msg:${dreamId}`.slice(0, 200), messageId: dreamMessageId, channelId: ctx.channelId,
        principal: { kind: "user", id: input.userId }, xmatrixAuthor: true,
        body: formatDreamRunMessage({ nowIso, triggerKind: input.triggerKind, metrics: ctx.entropy.metrics, language, rulesPage: ctx.rulesPage }),
        residual: { appMetadata: { xmatrixProvenance: "system_fact" } },
      });
      if (!appendResp.ok) throw new PageControlError("dream_flow_append_failed", appendResp.status, "Could not append Memory Dream run block.");
      return parseDreamAppendHeaderJson(JSON.stringify((await appendResp.json().catch(() => ({}))) ?? {}), nowIso);
    };
    const recordDreamReuse = (target: NonNullable<typeof reusable>) => recordCommandResult(env, {
      channelId: ctx.channelId, messageId: dreamMessageId, key: "reuse",
      entry: JSON.parse(buildDreamReuseEntryJson(
        target.instanceId, target.agentName, target.harness ?? "", String(target.channelInstanceId), target.mode,
      )) as Parameters<typeof recordCommandResult>[1]["entry"],
    }).catch(() => undefined);

    if (reusable?.mode === "resting") {
      const wake = await wakeRestingInstances(env, {
        commandId: `space-dream-wake:${dreamId}`.slice(0, 200), channelId: ctx.channelId,
        sourceMessageId: dreamMessageId, targetInstanceId: reusable.instanceId, prompt: flowPrompt, actorUserId: input.userId,
      });
      if (wake.woken.length > 0) { await appendDreamHeader(); await recordDreamReuse(reusable); }
      else { await launchFresh(); await appendDreamHeader(); }
    } else if (reusable?.mode === "live") {
      const deliverLiveDream = withTargetedDeliveryFallback<typeof reusable>({
        allowFreshFallback: true,
        deliverLive: async (target) => {
          const { sequence, committedAt } = await appendDreamHeader();
          const delivery = await deliverTargetedAgentWorkMessage(env, {
            channelId: ctx.channelId, messageId: dreamMessageId, sequence, body: flowPrompt,
            from: productMessageSenderPresentation(XMATRIX_MESSAGE_SENDER_SNAPSHOT, "system", XMATRIX_SYSTEM_AUTHOR_ID),
            sentAt: committedAt, instanceId: target.instanceId, ownerUserId: target.ownerUserId,
          });
          return targetedLiveAttemptFromDelivery(target.instanceId, delivery);
        },
        wakeResting: async () => [],
        onFreshFallback: async () => { await launchFresh(); },
      });
      if ((await deliverLiveDream(reusable)).status === "delivered_live") await recordDreamReuse(reusable);
    } else {
      await launchFresh();
      await appendDreamHeader();
    }
    await repo.recordDream({ requestId: crypto.randomUUID(), spaceId: input.spaceId, dreamId, report: { lead: null, findings: [], proposals: [] } });
  } catch (error) {
    await repo.recordDream({
      requestId: crypto.randomUUID(), spaceId: input.spaceId, dreamId, report: null,
      errorText: error instanceof Error ? sliceCodeUnitsSafe(error.message, 400) : "dream_dispatch_failed",
    }).catch(() => undefined);
    return handleRegistrationError(error);
  }
  return { started: true, read: runningRead(started.dream, Math.max(1, ctx.channelState.activeAgentCount)) };
}

export async function setSpaceDreamRulesPage(
  env: Env,
  input: { readonly spaceId: string; readonly userId: string; readonly pageId: string | null },
): Promise<SpaceDreamRead> {
  const repo = dreamPages(env);
  const principal: PagePrincipal = { kind: "user", id: input.userId };
  const normalizedPageId = (typeof input.pageId === "string" ? normalizeDreamRulesPageIdMbt(input.pageId) : "") || null;
  if (normalizedPageId) {
    const { page } = await repo.read({ requestId: crypto.randomUUID(), spaceId: input.spaceId, pageId: normalizedPageId, principal });
    if (!validateDreamRulesPageOpenMbt(page.accessMode, page.effectivelyRestricted === true)) {
      throw new PageControlError("dream_rules_must_be_open", 403, "Memory Dream custom rules must be an open Memory page.");
    }
  }
  try {
    const space = await getSpace(env, { spaceId: input.spaceId, principal }) as DreamSpaceSnapshot;
    await updateSpace(env, {
      commandId: `space-dream-rules:${crypto.randomUUID()}`, actorUserId: input.userId,
      at: new Date().toISOString(), spaceId: input.spaceId, metadata: withSpaceDreamRulesPageId(space.metadata, normalizedPageId),
    });
  } catch (error) {
    if (error instanceof SpaceControlError) throw new PageControlError(error.code, error.status, error.message);
    throw error;
  }
  if (normalizedPageId) {
    const channelId = await resolveActiveSpaceDreamChannelId(env, input.spaceId);
    if ((await readDreamChannelState(env, input.spaceId, channelId, input.userId)).exists) {
      await repo.link({
        requestId: crypto.randomUUID(), spaceId: input.spaceId, principal, conversationId: channelId, pageId: normalizedPageId, source: "manual",
      }).catch(() => undefined);
    }
  }
  return readSpaceDream(env, { spaceId: input.spaceId, userId: input.userId });
}

export async function spaceDreamAnswered(
  env: Env,
  task: { readonly requestId: string; readonly result: TextTaskResult; readonly ownerUserId: string },
): Promise<void> {
  const parsedRequest = spaceDreamRequest(task.requestId);
  if (!parsedRequest) return;
  const repo = dreamPages(env);
  if (task.result.status !== "completed" || !task.result.text) {
    await repo.recordDream({
      requestId: crypto.randomUUID(), spaceId: parsedRequest.spaceId, dreamId: parsedRequest.dreamId,
      report: null, errorText: `text_task_${task.result.status}`,
    });
    return;
  }
  const owner: PagePrincipal = { kind: "user", id: task.ownerUserId };
  const [{ pages }, space] = await Promise.all([
    repo.dreamSnapshot({ requestId: crypto.randomUUID(), spaceId: parsedRequest.spaceId, principal: owner }),
    getSpace(env, { spaceId: parsedRequest.spaceId, principal: owner }).catch(() => undefined) as Promise<{ metadata?: unknown } | undefined>,
  ]);
  const parsedReport = parseSpaceDreamAnswer(task.result.text, new Set(pages.map((p) => p.pageId)));
  if (!parsedReport) {
    await repo.recordDream({
      requestId: crypto.randomUUID(), spaceId: parsedRequest.spaceId, dreamId: parsedRequest.dreamId,
      report: null, errorText: "dream_answer_unparseable",
    });
    return;
  }
  const report: SpaceDreamReport = mergeDeterministicDreamProposals(
    parsedReport, pages, analyzeSpaceDreamEntropy(pages, Date.now()), spaceLanguage(space?.metadata) === "zh" ? "zh" : "en",
  );
  await repo.recordDream({ requestId: crypto.randomUUID(), spaceId: parsedRequest.spaceId, dreamId: parsedRequest.dreamId, report });
}

async function loadDoneDreamProposal(repo: PostgresPageRepository, spaceId: string, dreamId: string, proposalId: string) {
  const dream = await repo.readDreamById({ requestId: crypto.randomUUID(), spaceId, dreamId });
  const enc = shieldJson(dream ?? null);
  const found = unshieldValue(
    JSON.parse(findDreamProposalJson(enc.json, proposalId)) as { ok: true; proposal: SpaceDreamProposal } | { ok: false; code: string; status: number },
    enc.shielded,
  );
  if (!found.ok) throw new PageControlError(found.code, found.status);
  if (!dream) throw new PageControlError("dream_not_found", 404);
  return { dream, proposal: found.proposal };
}

async function saveDreamProposalResolution(
  repo: PostgresPageRepository, spaceId: string, dreamId: string, proposalId: string, resolution: SpaceDreamProposalResolution,
): Promise<{ readonly dream: SpaceDreamRecord }> {
  const updated = await repo.setDreamProposalState({ requestId: crypto.randomUUID(), spaceId, dreamId, proposalId, resolution });
  if (!updated) throw new PageControlError("dream_not_found", 404);
  return { dream: updated };
}

export async function applySpaceDreamProposal(
  env: Env,
  input: { readonly spaceId: string; readonly dreamId: string; readonly proposalId: string; readonly authUser: AuthUser },
): Promise<{ readonly dream: SpaceDreamRecord }> {
  const caller = runPrincipalOf(input.authUser);
  if (caller.kind !== "user") throw new PageControlError("page_overview_human_only", 403);
  const repo = dreamPages(env);
  const { dream, proposal } = await loadDoneDreamProposal(repo, input.spaceId, input.dreamId, input.proposalId);
  const [{ page: target }, { pages: treePages }] = await Promise.all([
    repo.read({ requestId: crypto.randomUUID(), spaceId: input.spaceId, pageId: proposal.targetPageId, principal: caller }),
    repo.tree({ requestId: crypto.randomUUID(), spaceId: input.spaceId, principal: caller }),
  ]);
  const targetHasRunningPrograms = (await runningPageNornPrograms(env, { spaceId: input.spaceId, pageId: target.pageId })).length > 0;
  const precheck = JSON.parse(planApplyDreamProposalPrecheckJson(JSON.stringify({
    target: { pageId: target.pageId, accessMode: target.accessMode, governance: target.governance },
    proposal: { kind: proposal.kind, suggestedParentPageId: proposal.suggestedParentPageId },
    treePages: treePages.map((p) => ({ pageId: p.pageId, parentPageId: p.parentPageId, accessMode: p.accessMode })),
    dreamScope: dream.scope,
  }))) as { ok: false; code: string; status: number; message: string } | {
    ok: true; targetHasChildren: boolean; targetIsRestricted: boolean; dreamScopeIsOpen: boolean; parentAccessWidens: boolean; targetIsGovernance: boolean;
  };
  if (!precheck.ok) throw new PageControlError(precheck.code, precheck.status, precheck.message);

  const guardErr = mapDreamProposalGuardErrorMbt(evaluateSpaceDreamProposalGuard({
    kind: proposal.kind, targetCanEdit: target.canEdit, targetIsGovernance: precheck.targetIsGovernance,
    targetAgentSuggestOnly: target.agentSuggestOnly, targetIsRestricted: precheck.targetIsRestricted,
    dreamScopeIsOpen: precheck.dreamScopeIsOpen, targetHasChildren: precheck.targetHasChildren,
    targetHasRunningPrograms, targetIsTrulyEmpty: isTrulyEmptyPageBody(target.body, target.body.length),
    parentAccessWidens: precheck.parentAccessWidens,
  }));
  if (guardErr.blocked) throw new PageControlError(guardErr.code, guardErr.status, guardErr.message);

  const titleEnc = shieldJson(proposal.suggestedTitle ?? "");
  const mut = unshieldValue(
    JSON.parse(planDreamApplyMutationJson(
      proposal.kind, JSON.parse(titleEnc.json) as string, Boolean(proposal.suggestedParentPageId), proposal.suggestedParentPageId ?? "",
    )) as { ok: false; code: string; status: number; message: string } | { ok: true; action: string; title?: string; parentPageId?: string | null; note: string },
    titleEnc.shielded,
  );
  if (!mut.ok) throw new PageControlError(mut.code, mut.status, mut.message);

  const sessPrincipal = sessionPrincipal(input.authUser);
  if (mut.action === "remove") {
    const resp = await sessionCall(env, input.spaceId, target.pageId, "/internal/remove", { principal: sessPrincipal });
    if (!resp.ok) throw new PageControlError("dream_apply_failed", resp.status, "Could not delete the empty page.");
  } else if (mut.action === "edit") {
    const resp = await sessionCall(env, input.spaceId, target.pageId, "/internal/edit", {
      principal: sessPrincipal, baseRevision: target.headRevision, body: renamedPageBody(target.body, mut.title!),
    });
    if (!resp.ok) throw new PageControlError("dream_apply_failed", resp.status, "Could not rename the page.");
  } else if (mut.action === "reparent") {
    await repo.update({
      requestId: crypto.randomUUID(), spaceId: input.spaceId, pageId: target.pageId, principal: caller, parentPageId: mut.parentPageId ?? null,
    });
  }
  const noteEnc = shieldJson(mut.note);
  const resolution = unshieldValue(
    JSON.parse(buildDreamProposalResolutionJson("applied", new Date().toISOString(), caller.id, "", JSON.parse(noteEnc.json) as string)) as SpaceDreamProposalResolution,
    noteEnc.shielded,
  );
  return saveDreamProposalResolution(repo, input.spaceId, input.dreamId, input.proposalId, resolution);
}

export async function markSpaceDreamProposal(
  env: Env,
  input: {
    readonly spaceId: string; readonly dreamId: string; readonly proposalId: string;
    readonly userId: string; readonly status: "delegated" | "dismissed"; readonly conversationId?: string; readonly note?: string;
  },
): Promise<{ readonly dream: SpaceDreamRecord }> {
  const repo = dreamPages(env);
  await repo.tree({ requestId: crypto.randomUUID(), spaceId: input.spaceId, principal: { kind: "user", id: input.userId } });
  await loadDoneDreamProposal(repo, input.spaceId, input.dreamId, input.proposalId);
  const enc = shieldJson({ conversationId: input.conversationId ?? "", note: input.note ?? "" });
  const vals = JSON.parse(enc.json) as { conversationId: string; note: string };
  const resolution = unshieldValue(
    JSON.parse(buildDreamProposalResolutionJson(input.status, new Date().toISOString(), input.userId, vals.conversationId, vals.note)) as SpaceDreamProposalResolution,
    enc.shielded,
  );
  return saveDreamProposalResolution(repo, input.spaceId, input.dreamId, input.proposalId, resolution);
}

export async function runDueSpaceDreams(
  env: Env,
  ports: {
    readonly shards?: ReturnType<typeof createPostgresAuthorityFleet>["physicalShards"];
    readonly listDue?: typeof dueSpaceDreamCandidates;
    readonly trigger?: typeof triggerSpaceDream;
  } = {},
): Promise<void> {
  const errors: unknown[] = [];
  const shards = ports.shards ?? createPostgresAuthorityFleet(env, {
    applicationName: "xmatrix-space-dream", statementTimeoutMs: 5_000, transactionTimeoutMs: 10_000, lockTimeoutMs: 2_000,
  }).physicalShards;
  const listDue = ports.listDue ?? dueSpaceDreamCandidates;
  const trigger = ports.trigger ?? triggerSpaceDream;
  for (const shard of shards) {
    try {
      const due = await listDue(shard.database, {
        requestId: crypto.randomUUID(), shardId: shard.shardId, limit: DUE_DREAM_SPACES_PER_PASS, minIntervalMs: SPACE_DREAM_MIN_INTERVAL_MS,
      });
      for (const candidate of due) {
        try { await trigger(env, { spaceId: candidate.spaceId, userId: candidate.readerUserId, triggerKind: "scheduled" }); }
        catch (error) { if (!(error instanceof PageControlError || isExpectedDreamRegistrationRefusal(error))) errors.push(error); }
      }
    } catch (error) { errors.push(error); }
  }
  if (errors.length > 0) throw new AggregateError(errors, "Due Space Dreams did not all dispatch");
}
