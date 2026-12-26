import {
  nornProgramBuildCardNoteJson, nornProgramBuildReopenPlanJson, nornProgramBuildSayPayloadJson,
  nornProgramDelegateTargetRefusal, nornProgramEventRetryDelayMs, nornProgramExtractHarnessAnswerJson,
  nornProgramFormatStartProblems, nornProgramPlanSyncDiffJson, nornProgramReplyToId,
  nornProgramValidateDelegateSyntaxJson,
} from "#mbt/runtime_and_do_core";
import { issueAgentInstruction } from "./agent-inbox";
import { nornMultiBlockPartition } from "@xmatrix/core-mbt";
import { ControlError, PostgresNornProgramRepository, XMATRIX_SYSTEM_AUTHOR_ID } from "@xmatrix/db";
import { wakeAgentLaunchCoordinator } from "./agent-launch-coordinator-wake";
import {
  canonicalMentionToken, harnessProgramId, NORN_ASK_MESSAGE_PREFIX, NORN_DELEGATED_NOTE, NORN_HARNESS_PREFIX,
  nornMessageProgramId, parseNornCardPresentation, parseNornFormAnswers, parseNornMessageProgramId,
  type NornRequestFormQuestion, type NornRequestResolution,
} from "@xmatrix/protocol";
import { publishChannelInvocationsChanged } from "./channel-live-judgment";
import { markCardAnswered } from "./channel-messages";
import { recordCommandResult } from "./command-result";
import { answerQuestionnaireCard } from "./questionnaire-answer-inbox";
import { REQUESTER_INSTANCE_KEY } from "./connector-message-delivery";
import { installProgramActionOutcome, type ProgramActionOutcome } from "./connectors/connector-commands";
import { deliverNornAppRequest, withdrawNornAppRequests } from "./norn-actions";
import { ensureAndWakeNornBranches } from "./norn-branches";
import {
  agentHolder, appRequest, checkNornProgram, formatNornReplyValue, instanceHolder, nornActionAnswer, nornAsking,
  nornDelivery, nornEndBody, nornEndDelivery, nornHarnessQuestionPrompt, nornHarnessQuestionSource, nornOutcomeText,
  nornPageEnd, nornPersonBody, nornPreparedReply, nornProgramsIn, nornQuestionSource, nornRequestCard,
  nornRequestResolution, nornStartLedger, nornStep, personHolder, referencedLibraryNames, selectReferencedLibraries,
  type NornMessageBlock, type NornPassResult, type NornQuestion, type NornRequestCard,
} from "./norn-host";
import { loadSpaceLibraryCatalog } from "./norn-page-programs";
import { nornEventDeliveryAllowed, parseNornEventDeliveryPayload } from "./norn-events";
import { createProductAgentInterventionAuthorityPort } from "./product-agent-intervention-authority-adapter";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import { evictCachedMessageRoute, postgresCachedMessageRoute, postgresMessageRoute, staleChannelRoute } from "./postgres-message-authority";
import { dispatchProductMessageAppend } from "./product-message-append";
import { boundedMessageCommandId, wakeRestingInstances } from "./registration-launch-dispatch";
import { runtimeRepository } from "./runtime-repository";
import { committedSequence } from "./settings-card";
import { shieldJson, unshieldValue } from "./mbt-json";
import type { ProductMessagePostCommitInput } from "./product-message-post-commit";
import type { Env } from "./types";
import type { Delegation, Ledger, LedgerRequest, Reply } from "./vendor/norn/runtime/ledger";

type PostCommit = (input: ProductMessagePostCommitInput) => Promise<unknown>;
export type NornDelegator = { kind: "person"; userId: string } | { kind: "run"; runId: string; instanceId: string; ownerUserId: string };

const replyTo = (program: { programId: string; onPage: boolean }): { replyTo?: string } => {
  const skip = program.onPage || program.programId.startsWith(NORN_ASK_MESSAGE_PREFIX) || program.programId.startsWith(NORN_HARNESS_PREFIX);
  const id = nornProgramReplyToId(program.programId, program.onPage, NORN_ASK_MESSAGE_PREFIX, NORN_HARNESS_PREFIX, skip ? "" : parseNornMessageProgramId(program.programId).messageId);
  return id ? { replyTo: id } : {};
};

const peopleNamed = (programs: PostgresNornProgramRepository, scope: { requestId: string; channelId: string }, holder: string): Promise<string[]> => {
  const named = canonicalMentionToken(holder.slice(1));
  return programs.people({ ...scope, matches: name => canonicalMentionToken(name) === named });
};

const nornDb = (env: Env) => createPostgresAuthorityDatabase(env, { applicationName: "xmatrix-norn-programs", statementTimeoutMs: 5_000, transactionTimeoutMs: 15_000, lockTimeoutMs: 2_000 });

async function repository(env: Env, channelId: string, requestId: string): Promise<PostgresNornProgramRepository> {
  const database = nornDb(env);
  return new PostgresNornProgramRepository(database, await postgresMessageRoute(env, channelId, requestId, { database }));
}

async function cachedRepository(env: Env, channelId: string, requestId: string): Promise<{ programs: PostgresNornProgramRepository; fromCache: boolean }> {
  const { placement, fromCache } = await postgresCachedMessageRoute(env, channelId, requestId);
  return { programs: new PostgresNornProgramRepository(nornDb(env), placement), fromCache };
}

async function say(env: Env, postCommit: PostCommit, input: {
  channelId: string; messageId: string; body: string; authorityUserId: string; replyTo?: string; onlyInstanceId?: string;
  quiet?: boolean; card?: NornRequestCard; agentCard?: NornRequestCard; waitsOn?: string[]; answerFrom?: number;
}): Promise<{ sequence?: number; wakeRefusedPermanent?: boolean } | void> {
  const { json, shielded } = shieldJson(input);
  const response = await dispatchProductMessageAppend(env, input.channelId, unshieldValue(JSON.parse(nornProgramBuildSayPayloadJson(json)) as Record<string, unknown>, shielded));
  if (!response.ok && input.replyTo && response.status === 400) {
    const failed = await response.clone().json().catch(() => undefined) as { code?: unknown } | undefined;
    if (failed?.code === "invalid_reply_target") return say(env, postCommit, { ...input, replyTo: undefined });
  }
  if (!response.ok && input.waitsOn?.length && !input.card) return say(env, postCommit, { ...input, waitsOn: [] });
  if (!response.ok) throw new Error(`Norn message append failed (${response.status})`);
  const committed = await response.json().catch(() => ({})) as { sequence?: unknown; message?: { sequence?: unknown } };
  const sequence = committedSequence(committed.sequence ?? committed.message?.sequence);
  if (input.quiet) return sequence !== undefined ? { sequence } : undefined;
  if (input.onlyInstanceId) {
    const wake = await wakeRestingInstances(env, { commandId: `norn-wake:${input.messageId}`.slice(0, 200), channelId: input.channelId, sourceMessageId: input.messageId, targetInstanceId: input.onlyInstanceId, prompt: input.body, actorUserId: input.authorityUserId });
    return { ...(sequence !== undefined ? { sequence } : {}), wakeRefusedPermanent: wake.refused.some(e => e.permanent) };
  }
  await postCommit({ env, channelId: input.channelId, messageId: input.messageId, body: input.body, actorUserId: input.authorityUserId, senderKind: "system", senderId: XMATRIX_SYSTEM_AUTHOR_ID, committedAt: new Date().toISOString() });
  return sequence !== undefined ? { sequence } : undefined;
}

function formatStartProblems(total: number, startedCount: number, problems: ReadonlyArray<{ block: NornMessageBlock; text: string; isCheckError: boolean }>): string {
  const partition = nornMultiBlockPartition(total, Math.max(problems.length, total - startedCount));
  const { json, shielded } = shieldJson(problems.map(({ block, text, isCheckError }) => ({ index: block.index, name: block.name, text, isCheckError })));
  return unshieldValue(nornProgramFormatStartProblems(total, partition.outcome, partition.started, json), shielded);
}

async function loadMessageNornLibraries(env: Env, spaceId: string, actorUserId: string, blocks: readonly NornMessageBlock[]) {
  if (!blocks.some(b => !b.problem && referencedLibraryNames(b.source).size > 0)) return {};
  const catalog = await loadSpaceLibraryCatalog(env, { spaceId, principal: { kind: "user", id: actorUserId } });
  const spaceLibs = Object.keys(catalog.libraries).length ? catalog.libraries : undefined;
  const libraryProblems = Object.keys(catalog.problems).length ? catalog.problems : undefined;
  return { ...(spaceLibs ? { spaceLibs } : {}), ...(spaceLibs || libraryProblems ? { checkOpts: { ...(spaceLibs ? { libraries: spaceLibs } : {}), ...(libraryProblems ? { libraryProblems } : {}) } } : {}) };
}

async function startBlockNornProgram(repo: PostgresNornProgramRepository, input: ProductMessagePostCommitInput, block: NornMessageBlock, requestId: string, step: ReturnType<typeof nornStep>): Promise<boolean> {
  const authorKind: "user" | "agent" = input.senderKind === "agent" ? "agent" : "user";
  return Boolean(await repo.start({
    requestId, channelId: input.channelId, programId: nornMessageProgramId(input.messageId, block.index),
    sourceMessageId: input.messageId, authorKind, authorityUserId: input.actorUserId,
    authorId: authorKind === "agent" ? input.senderInstanceId ?? input.senderId : input.senderId,
    source: block.source, ledger: nornStartLedger,
  }, step));
}

async function wakeChannelNornCoordinator(env: Env, channelId: string, messageId: string, context: string): Promise<void> {
  await wakeAgentLaunchCoordinator(env, channelId, ["norn"]).catch((e: unknown) => console.warn(`${context} could not wake its Channel`, { channelId, messageId, error: e instanceof Error ? e.message : String(e) }));
}

function prepareMessageNornBlock(
  block: NornMessageBlock, spaceLibs: Record<string, string> | undefined,
  checkOpts: { libraries?: Record<string, string>; libraryProblems?: Record<string, string> } | undefined, replacePinnedLibraries: boolean,
): { problem: { block: NornMessageBlock; text: string; isCheckError: boolean } } | { step: ReturnType<typeof nornStep> } {
  if (block.problem) return { problem: { block, text: block.problem, isCheckError: false } };
  const checked = checkNornProgram(block.source, checkOpts);
  if ("refusal" in checked) return { problem: { block, text: checked.refusal, isCheckError: true } };
  const pinnedLibs = spaceLibs ? selectReferencedLibraries(block.source, spaceLibs) : undefined;
  const opts = pinnedLibs && Object.keys(pinnedLibs).length
    ? { libraries: pinnedLibs, ...(replacePinnedLibraries ? { replacePinnedLibraries: true } : {}) }
    : (replacePinnedLibraries ? { replacePinnedLibraries: true } : undefined);
  return { step: nornStep(undefined, undefined, opts) };
}

export async function startNornProgram(input: ProductMessagePostCommitInput): Promise<{ refusal?: string } | undefined> {
  if (input.senderKind === "system") return undefined;
  const found = nornProgramsIn(input.body);
  if (!found || "refusal" in found) return found;
  if (found.every(b => Boolean(b.problem))) return { refusal: formatStartProblems(found.length, 0, found.map(block => ({ block, text: block.problem!, isCheckError: false }))) };
  const env = input.env as Env, baseRequestId = await boundedMessageCommandId("norn-start", input.messageId);
  const repo = await repository(env, input.channelId, baseRequestId);
  const { spaceLibs, checkOpts } = await loadMessageNornLibraries(env, repo.spaceId, input.actorUserId, found);
  let startedCount = 0;
  const problems: { block: NornMessageBlock; text: string; isCheckError: boolean }[] = [];
  for (const block of found) {
    const prepared = prepareMessageNornBlock(block, spaceLibs, checkOpts, false);
    if ("problem" in prepared) { problems.push(prepared.problem); continue; }
    const programId = nornMessageProgramId(input.messageId, block.index);
    const requestId = block.index === 0 ? baseRequestId : await boundedMessageCommandId("norn-start", programId);
    if (await startBlockNornProgram(repo, input, block, requestId, prepared.step)) startedCount++;
  }
  if (startedCount > 0) await wakeChannelNornCoordinator(env, input.channelId, input.messageId, "Norn program start");
  return problems.length ? { refusal: formatStartProblems(found.length, startedCount, problems) } : {};
}

export async function syncChannelMessageNornPrograms(input: ProductMessagePostCommitInput & { readonly previousBody: string }): Promise<{ refusal?: string } | undefined> {
  if (input.senderKind === "system") return undefined;
  const prevFound = nornProgramsIn(input.previousBody), nextFound = nornProgramsIn(input.body);
  if (nextFound && "refusal" in nextFound) return nextFound;
  const prevBlocks = Array.isArray(prevFound) ? prevFound : [], nextBlocks = Array.isArray(nextFound) ? nextFound : [];
  if (prevBlocks.length === 0 && nextBlocks.length === 0) return undefined;
  if (prevBlocks.length === 0) return startNornProgram(input);
  const env = input.env as Env, baseRequestId = await boundedMessageCommandId("norn-sync", `${input.messageId}:${input.committedAt || ""}`);
  const repo = await repository(env, input.channelId, baseRequestId);
  const { spaceLibs, checkOpts } = await loadMessageNornLibraries(env, repo.spaceId, input.actorUserId, nextBlocks);
  const diff = JSON.parse(nornProgramPlanSyncDiffJson(shieldJson(prevBlocks).json, shieldJson(nextBlocks).json)) as { removeIndices: number[]; changedIndices: number[] };
  let mutatedCount = 0;
  for (const idx of diff.removeIndices) {
    const programId = nornMessageProgramId(input.messageId, idx);
    await repo.remove({ requestId: await boundedMessageCommandId("norn-remove", `${programId}:${input.committedAt || ""}`), channelId: input.channelId, programId });
    mutatedCount++;
  }
  const nextByIdx = new Map(nextBlocks.map(b => [b.index, b] as const));
  const problems: { block: NornMessageBlock; text: string; isCheckError: boolean }[] = [];
  for (const idx of diff.changedIndices) {
    const block = nextByIdx.get(idx);
    if (!block) continue;
    const prepared = prepareMessageNornBlock(block, spaceLibs, checkOpts, true);
    if ("problem" in prepared) { problems.push(prepared.problem); continue; }
    const programId = nornMessageProgramId(input.messageId, block.index);
    const revised = await repo.revise({ requestId: await boundedMessageCommandId("norn-revise", `${programId}:${input.committedAt || ""}`), channelId: input.channelId, programId, source: block.source, authorityUserId: input.actorUserId }, prepared.step);
    if (revised !== undefined) { mutatedCount++; continue; }
    if (await startBlockNornProgram(repo, input, block, await boundedMessageCommandId("norn-start", programId), prepared.step)) mutatedCount++;
  }
  if (mutatedCount > 0) await wakeChannelNornCoordinator(env, input.channelId, input.messageId, "Norn program edit sync");
  return problems.length ? { refusal: formatStartProblems(nextBlocks.length, mutatedCount, problems) } : {};
}

async function syncStepBranches(
  env: Env, spaceId: string, meta: { pageId?: string | null; pageName?: string | null; programChannelId?: string; authorityUserId: string },
  result: NornPassResult | undefined, extraWakeChannels: readonly string[] = [],
): Promise<void> {
  const wakeChannels = [...new Set([...extraWakeChannels, ...(result?.wakeChannels ?? [])])];
  if (!result?.branches?.length && !wakeChannels.length) return;
  await ensureAndWakeNornBranches(env, { spaceId, pageId: meta.pageId, pageName: meta.pageName, programChannelId: meta.programChannelId, authorityUserId: meta.authorityUserId, branches: result?.branches, wakeChannels });
}

const recordNote = (env: Env, channelId: string, spaceId: string | undefined, messageId: string, note: { text: string; nornResolution?: NornRequestResolution }) =>
  recordCommandResult(env, { channelId, ...(spaceId ? { spaceId } : {}), messageId, key: "norn-request", entry: { note } });

const closeCard = (env: Env, card: { channelId: string; spaceId?: string; messageId: string; userId: string; text: string; nornResolution?: NornRequestResolution }): Promise<unknown> =>
  Promise.all([
    recordNote(env, card.channelId, card.spaceId, card.messageId, { text: card.text, ...(card.nornResolution ? { nornResolution: card.nornResolution } : {}) }),
    markCardAnswered(env, card.channelId, card.messageId, card.userId, card.spaceId ? { spaceId: card.spaceId } : undefined),
  ]);

export async function reconcileNornPrograms(env: Env, channelId: string, postCommit: PostCommit): Promise<void> {
  const requestId = `norn-reconcile:${channelId}`, programs = await repository(env, channelId, requestId);
  const initialWork = await programs.channelWork({ requestId, channelId });
  let moreEventDeliveries = initialWork.eventDeliveries.length >= 50;
  for (const owed of initialWork.eventDeliveries) {
    const scope = { requestId: `norn-event:${owed.eventId}:${owed.programId}`, channelId, programId: owed.programId, eventId: owed.eventId };
    const payload = parseNornEventDeliveryPayload(owed.payload);
    if (!owed.running || !owed.authorityAllowed || !payload) { await programs.settleEventDelivery(scope); continue; }
    try {
      if (!(await nornEventDeliveryAllowed(env, { spaceId: owed.spaceId, authorityUserId: owed.authorityUserId, grant: payload.grant }))) { await programs.settleEventDelivery(scope); continue; }
      const stepResult = await programs.deliverEvent(scope, nornStep(undefined, { id: owed.eventId, streams: payload.streams, what: payload.what, ...(payload.cloudEvent ? { cloudEvent: payload.cloudEvent } : {}) }));
      await syncStepBranches(env, programs.spaceId, { pageId: owed.pageId, pageName: owed.pageName, programChannelId: channelId, authorityUserId: owed.authorityUserId }, stepResult);
    } catch (error) {
      await programs.rescheduleEventDelivery({ ...scope, delayMs: nornProgramEventRetryDelayMs(owed.attempts) }).catch(() => undefined);
      console.warn("Norn owed outside-event delivery failed; rescheduled", { channelId, programId: owed.programId, attempts: owed.attempts + 1, error: error instanceof Error ? error.message : String(error) });
    }
  }
  for (const meta of initialWork.passMeta) await syncStepBranches(env, programs.spaceId, meta, await programs.advance({ requestId, channelId, programId: meta.programId }, nornStep()));
  const work = (initialWork.eventDeliveries.length > 0 || initialWork.passMeta.length > 0) ? await programs.channelWork({ requestId, channelId }) : initialWork;
  if (work.eventDeliveries.length > 0) moreEventDeliveries = true;
  let undeliverable = false;
  for (const delivery of work.deliveries) {
    const asked = delivery.request as LedgerRequest, scope = { requestId, channelId, programId: delivery.programId };
    if (appRequest(asked)) {
      const preparedRef = asked.action.prepared === null ? undefined : await programs.requestRef({ ...scope, ledgerRequestId: asked.action.prepared });
      const outcome = await deliverNornAppRequest(env, { spaceId: programs.spaceId, channelId, authorityUserId: delivery.authorityUserId, request: asked, requestRef: delivery.requestRef, deliveryMessageId: delivery.deliveryMessageId, ...(preparedRef ? { preparedRef } : {}) });
      if (outcome.say) await say(env, postCommit, { channelId, messageId: delivery.deliveryMessageId, ...replyTo(delivery), authorityUserId: delivery.authorityUserId, quiet: true, body: outcome.say });
      if ("held" in outcome) await programs.delivered({ ...scope, ledgerRequestId: delivery.requestId, epoch: delivery.epoch, hostDueInMs: outcome.held.dueInMs });
      else { await syncStepBranches(env, programs.spaceId, delivery, await programs.advance(scope, nornStep({ requestId: delivery.requestId, epoch: delivery.epoch, reply: outcome.reply }))); undeliverable = true; }
      continue;
    }
    if (personHolder(delivery.holder)) {
      const people = await peopleNamed(programs, { requestId, channelId }, delivery.holder);
      if (people.length !== 1) {
        const reason = people.length ? `More than one person here is named ${delivery.holder}` : `Nobody named ${delivery.holder} can read this conversation`;
        await syncStepBranches(env, programs.spaceId, delivery, await programs.advance(scope, nornStep({ requestId: delivery.requestId, epoch: delivery.epoch, reply: { tag: "Broke", reason } })));
        undeliverable = true;
        continue;
      }
      const asking = nornAsking({ ...delivery, askedWithCommand: delivery.programId.startsWith(NORN_ASK_MESSAGE_PREFIX) });
      await say(env, postCommit, { channelId, messageId: delivery.deliveryMessageId, ...replyTo(delivery), authorityUserId: delivery.authorityUserId, quiet: true, body: nornPersonBody(asked, asking, delivery.delegation as Delegation | null), card: nornRequestCard(asked, delivery.requestRef, people[0]!, asking) });
      await programs.delivered({ ...scope, ledgerRequestId: delivery.requestId, epoch: delivery.epoch, holderUserId: people[0]! });
      continue;
    }
    if (instanceHolder(delivery.holder) && !delivery.addressed) {
      await syncStepBranches(env, programs.spaceId, delivery, await programs.advance(scope, nornStep({ requestId: delivery.requestId, epoch: delivery.epoch, reply: { tag: "Broke", reason: `${delivery.holder} no longer accepts requests in this conversation` } })));
      undeliverable = true;
      continue;
    }
    const there = delivery.addressed ?? delivery.there;
    const agentAsking = nornAsking({ ...delivery, askedWithCommand: delivery.programId.startsWith(NORN_ASK_MESSAGE_PREFIX) });
    const deliveredSay = await say(env, postCommit, {
      channelId, messageId: delivery.deliveryMessageId, ...replyTo(delivery), authorityUserId: delivery.authorityUserId,
      ...(there ? { onlyInstanceId: there.instanceId } : {}),
      agentCard: nornRequestCard(asked, delivery.requestRef, { kind: "agent", instanceId: there?.instanceId ?? null }, agentAsking),
      ...nornDelivery(asked, delivery.requestRef, { ...(there ? { there: there.mention } : {}), kept: delivery.onPage, atWork: Boolean(delivery.addressed), handedOn: delivery.handedOn, withPerson: delivery.withPerson, delegation: delivery.delegation as Delegation | null }),
    });
    await programs.delivered({ ...scope, ledgerRequestId: delivery.requestId, epoch: delivery.epoch, ...(there ? { instanceId: there.instanceId } : {}) });
    if (deliveredSay?.wakeRefusedPermanent) undeliverable = true;
  }
  if (undeliverable || moreEventDeliveries) await wakeAgentLaunchCoordinator(env, channelId, ["norn"]);
  for (const c of work.closings) {
    if (c.reply) {
      const otherwise = nornAsking({ authorMention: null, source: c.source, askedWithCommand: c.programId.startsWith(NORN_ASK_MESSAGE_PREFIX) }).otherwise, reply = c.reply as Reply;
      await closeCard(env, { channelId, spaceId: programs.spaceId, messageId: c.deliveryMessageId, userId: c.holderUserId, text: nornOutcomeText(c.holder, reply, otherwise), nornResolution: nornRequestResolution({ holder: c.holder, actorKind: "person", actorId: c.holderUserId, reply, otherwise, source: c.source }) });
    } else await markCardAnswered(env, channelId, c.deliveryMessageId, c.holderUserId, { spaceId: programs.spaceId });
    await programs.released({ requestId, channelId, programId: c.programId, ledgerRequestId: c.requestId });
  }
  for (const notice of work.notices) {
    await say(env, postCommit, { channelId, messageId: `norn-say:${notice.noticeId}`, authorityUserId: notice.authorityUserId, body: `${notice.recipient} ${notice.body}`.trim(), quiet: true, ...replyTo(notice) });
    await programs.noticed({ requestId, channelId, programId: notice.programId, noticeId: notice.noticeId });
  }
  for (const report of work.reports) {
    const ended = report.ended as Ledger["ended"];
    if (report.programId.startsWith(NORN_HARNESS_PREFIX)) {
      const { json, shielded } = shieldJson(ended);
      const ans = unshieldValue(JSON.parse(nornProgramExtractHarnessAnswerJson(json)) as { ok: boolean; answerText?: string }, shielded);
      if (report.harnessSource && ans.ok) await bridgeHarnessAnswerIfNeeded(env, { channelId, programId: report.programId, source: report.harnessSource, answerText: ans.answerText!, explicitAnswers: report.harnessAnswers });
      await programs.reported({ requestId, channelId, programId: report.programId });
      continue;
    }
    const page = report.onPage ? nornPageEnd({ ended, requests: report.requests as Record<string, LedgerRequest> | null, people: report.people, authority: { userId: report.authorityUserId, name: report.authorityName } }) : undefined;
    const delivery = nornEndDelivery(report, page);
    if (report.onPage) await say(env, postCommit, { channelId, messageId: `norn-end:${report.programId}`.slice(0, 300), ...delivery, authorityUserId: report.authorityUserId, body: page?.body ?? nornEndBody(ended, true) });
    else {
      await publishChannelInvocationsChanged(env, channelId);
      if (delivery.onlyInstanceId) {
        await issueAgentInstruction(env, {
          actorUserId: report.authorityUserId, channelId, key: `norn-end:${report.programId}`, sourceBlockId: replyTo(report).replyTo,
          body: `${report.authorMention ? `${report.authorMention} ` : ""}${nornEndBody(ended)}`,
          metadata: { xmatrixProvenance: "system_fact", xmatrixSystemNotice: true, [REQUESTER_INSTANCE_KEY]: delivery.onlyInstanceId, xmatrixNornEndWake: { version: 1, programId: report.programId } },
        });
      }
    }
    if (report.appRefs.length) await withdrawNornAppRequests(env, { spaceId: programs.spaceId, prepareRefs: report.appRefs, ended: true });
    await programs.reported({ requestId, channelId, programId: report.programId });
  }
  for (const release of work.releases) {
    if (release.holder?.startsWith("app:")) {
      if (release.requestRef) await withdrawNornAppRequests(env, { spaceId: programs.spaceId, prepareRefs: [release.requestRef] });
    } else {
      if (release.deliveryMessageId && release.reply && (release.reply as Reply).tag !== "Answered") {
        const reply = release.reply as Reply;
        const otherwise = release.source ? nornAsking({ authorMention: null, source: release.source, askedWithCommand: release.programId.startsWith(NORN_ASK_MESSAGE_PREFIX) }).otherwise : null;
        const holderLabel = release.mention ? `@${release.mention}` : (release.holder ?? "Agent");
        await recordNote(env, channelId, programs.spaceId, release.deliveryMessageId, { text: nornOutcomeText(holderLabel, reply, otherwise), nornResolution: nornRequestResolution({ holder: holderLabel, actorKind: "agent", reply, otherwise, source: release.source }) }).catch(() => undefined);
      }
      await letGo(env, channelId, release, "Its request has ended");
    }
    await programs.released({ requestId, channelId, programId: release.programId, ledgerRequestId: release.requestId });
  }
  for (const release of work.delegatedAway) {
    await letGo(env, channelId, release, "Its request went on to another Instance");
    await programs.letGoDelegatedAway({ requestId, channelId, programId: release.programId, ledgerRequestId: release.requestId });
  }
}

export async function settleNornAppRequest(env: Env, input: { channelId: string; requestRef: string; outcome: { admitted: true } | { declined: string } | ProgramActionOutcome }): Promise<void> {
  const requestId = `norn-app:${input.requestRef}:${crypto.randomUUID()}`, programs = await repository(env, input.channelId, requestId);
  const held = await programs.appRequest({ requestId, requestRef: input.requestRef });
  if (!held || held.channelId !== input.channelId) return;
  const { outcome } = input;
  const reply: Reply = "admitted" in outcome ? nornPreparedReply({ id: held.ledgerRequestId } as LedgerRequest)
    : "done" in outcome ? nornActionAnswer(outcome.done) : "declined" in outcome ? { tag: "Refused", reason: outcome.declined }
    : "blocked" in outcome ? { tag: "Revoked" } : { tag: "Broke", reason: outcome.failed };
  await syncStepBranches(env, programs.spaceId, held, await programs.advance({ requestId, channelId: input.channelId, programId: held.programId }, nornStep({ requestId: held.ledgerRequestId, epoch: held.epoch, reply })), [input.channelId]);
}

installProgramActionOutcome(settleNornAppRequest);

async function letGo(env: Env, channelId: string, release: { programId: string; requestId: string; authorityUserId: string; runId: string | null; mention: string | null }, why: string): Promise<void> {
  const port = createProductAgentInterventionAuthorityPort({ env, actorUserId: release.authorityUserId, sourceMessageId: `norn-release:${release.programId}:${release.requestId}`.slice(0, 200) });
  const target = release.runId ? (await port.listKillTargets(channelId)).find(c => c.runId === release.runId) : undefined;
  if (target) await port.issueStop(target, `norn-release:${release.runId}`.slice(0, 200), why, channelId);
  else if (release.mention) await port.stopResting?.(channelId, { mention: release.mention, exclude: [] });
}

export async function answerNornRequest(env: Env, input: { channelId: string; runId: string; instanceId: string; ownerUserId: string; requestRef: string; agentName: string; outcome: "answered" | "refused" | "broke"; text: string }): Promise<NornPassResult> {
  const requestId = `norn-answer:${input.requestRef}:${crypto.randomUUID()}`, programs = await repository(env, input.channelId, requestId);
  const held = await programs.heldRequest({ requestId, channelId: input.channelId, requestRef: input.requestRef, runId: input.runId, instanceId: input.instanceId }).catch(async (error: unknown) => {
    if (error instanceof ControlError && error.code === "norn_request_ended") await wakeAgentLaunchCoordinator(env, input.channelId, ["norn"]);
    throw error;
  });
  const reply: Reply | { typed: string } = input.outcome === "answered" ? { typed: input.text } : { tag: input.outcome === "refused" ? "Refused" : "Broke", reason: input.text };
  const result = await programs.advance({ requestId, channelId: input.channelId, programId: held.programId }, nornStep({ requestId: held.requestId, epoch: held.epoch, reply }));
  if (!result) return { status: "failed", refusal: "The request has already ended" };
  if (!result.refusal) {
    await runtimeRepository(env).recordAgentLaunchFirstReply({ requestId: crypto.randomUUID(), channelId: input.channelId, runId: input.runId, actorUserId: input.ownerUserId, at: new Date().toISOString() })
      .catch((e: unknown) => console.warn("Norn answer could not be recorded as the Run's first reply", { channelId: input.channelId, runId: input.runId, error: e instanceof Error ? e.message : String(e) }));
    if (held.deliveryMessageId) {
      const actorLabel = held.holder.startsWith("@") ? held.holder : `@${input.agentName}`;
      const replyForCard: Reply = result.settledReply ?? (input.outcome === "answered" ? { tag: "Answered", value: { type: "string", value: input.text } } : { tag: input.outcome === "refused" ? "Refused" : "Broke", reason: input.text });
      const note = result.returnedTo
        ? JSON.parse(nornProgramBuildCardNoteJson("given_back", "agent", actorLabel, input.instanceId, input.text, result.returnedTo, "")) as { text: string; nornResolution: NornRequestResolution }
        : { text: nornOutcomeText(actorLabel, replyForCard), nornResolution: nornRequestResolution({ holder: actorLabel, actorKind: "agent", actorId: input.instanceId, reply: replyForCard, source: held.source }) };
      await recordNote(env, input.channelId, programs.spaceId, held.deliveryMessageId, note)
        .catch((e: unknown) => console.warn("Norn agent card resolution could not be recorded", { channelId: input.channelId, requestRef: input.requestRef, error: e instanceof Error ? e.message : String(e) }));
    }
    if (input.outcome === "answered" && !result.returnedTo) {
      await bridgeHarnessAnswerIfNeeded(env, { channelId: input.channelId, programId: held.programId, source: held.source, answerText: input.text })
        .catch(() => console.warn("Harness card edit deferred to program report", { programId: held.programId }));
    }
    await syncStepBranches(env, programs.spaceId, held, result, [input.channelId]);
  }
  const { settledReply: _settledReply, ...publicResult } = result;
  return publicResult;
}

export async function answerNornRequestAsPerson(env: Env, input: {
  channelId: string; userId: string; requestRef: string; outcome: "answered" | "refused"; text: string;
  answers?: Record<string, string[]>; waitUntil?: (task: Promise<unknown>) => void;
}): Promise<NornPassResult | undefined> {
  const requestId = `norn-answer:${input.requestRef}:${crypto.randomUUID()}`;
  const replyInput = input.outcome === "answered" ? { typed: input.text } : { tag: "Refused" as const, reason: input.text };
  const runAdvance = (programs: PostgresNornProgramRepository) => programs.advancePersonRequest(
    { requestId, channelId: input.channelId, requestRef: input.requestRef, userId: input.userId },
    (held) => nornStep({ requestId: held.ledgerRequestId, epoch: held.epoch, reply: replyInput, formAnswers: input.answers }),
  );
  let { programs, fromCache } = await cachedRepository(env, input.channelId, requestId);
  let advanced: Awaited<ReturnType<typeof runAdvance>>;
  try { advanced = await runAdvance(programs); } catch (error) {
    if (!fromCache || !staleChannelRoute(error)) throw error;
    evictCachedMessageRoute(env, input.channelId);
    programs = await repository(env, input.channelId, requestId);
    advanced = await runAdvance(programs);
    fromCache = false;
  }
  if (!advanced && fromCache) {
    evictCachedMessageRoute(env, input.channelId);
    const fresh = await repository(env, input.channelId, requestId);
    if (fresh.spaceId !== programs.spaceId) { programs = fresh; advanced = await runAdvance(programs); }
  }
  if (!advanced) return undefined;
  const { held, result } = advanced, { settledReply, ...publicResult } = result;
  if (result.refusal) return publicResult;
  if (result.returnedTo) {
    const note = JSON.parse(nornProgramBuildCardNoteJson("given_back", "person", "You", input.userId, input.text, result.returnedTo, "")) as { text: string; nornResolution: NornRequestResolution };
    await Promise.all([closeCard(env, { channelId: input.channelId, spaceId: programs.spaceId, messageId: held.deliveryMessageId, userId: input.userId, ...note }), syncStepBranches(env, programs.spaceId, held, result, [input.channelId])]);
    return publicResult;
  }
  const otherwise = nornAsking({ authorMention: null, source: held.source, askedWithCommand: held.programId.startsWith(NORN_ASK_MESSAGE_PREFIX) }).otherwise;
  const canonicalReply: Reply = settledReply ?? (input.outcome === "answered" ? { tag: "Answered", value: { type: "string", value: input.text } } : { tag: "Refused", reason: input.text });
  const closeTask = closeCard(env, {
    channelId: input.channelId, spaceId: programs.spaceId, messageId: held.deliveryMessageId, userId: input.userId,
    text: nornOutcomeText(held.holder, canonicalReply, otherwise),
    nornResolution: nornRequestResolution({ holder: held.holder, actorKind: "person", actorId: input.userId, reply: canonicalReply, otherwise, source: held.source, ...(input.answers ? { formAnswers: input.answers } : {}) }),
  }).then(() => true, (e: unknown) => { console.warn("Norn person card immediate settlement failed; coordinator will retry", { channelId: input.channelId, requestRef: input.requestRef, error: e instanceof Error ? e.message : String(e) }); return false; });
  const bridgeTask = input.outcome === "answered"
    ? bridgeHarnessAnswerIfNeeded(env, { channelId: input.channelId, programId: held.programId, source: held.source, answerText: input.text, explicitAnswers: input.answers }).catch(() => console.warn("Harness card edit deferred to program report", { programId: held.programId }))
    : Promise.resolve();
  const [closed] = await Promise.all([closeTask, bridgeTask, syncStepBranches(env, programs.spaceId, held, result, [input.channelId])]);
  if (closed) {
    const releaseTask = programs.released({ requestId, channelId: input.channelId, programId: held.programId, ledgerRequestId: held.ledgerRequestId }).catch(() => undefined);
    if (input.waitUntil) input.waitUntil(releaseTask); else await releaseTask;
  }
  return publicResult;
}

async function bridgeHarnessAnswerIfNeeded(env: Env, input: { channelId: string; programId: string; source: string; answerText: string; explicitAnswers?: Record<string, string[]> }): Promise<void> {
  if (!input.programId.startsWith(NORN_HARNESS_PREFIX)) return;
  const presentation = parseNornCardPresentation(input.source), cardId = presentation?.harnessBridge?.cardMessageId;
  if (!cardId || input.programId !== harnessProgramId(cardId)) return;
  await answerQuestionnaireCard(env, { channelId: input.channelId, messageId: cardId, answers: parseNornFormAnswers(input.answerText, presentation?.questions ?? [], input.explicitAnswers), harnessProgramId: input.programId });
}

export async function registerHarnessQuestionInNorn(env: Env, input: {
  channelId: string; cardMessageId: string; ownerUserId: string; instanceId: string; agentName: string;
  harness?: string; source?: string; requestKey: string; questions: readonly NornRequestFormQuestion[];
}): Promise<NornRequestCard | undefined> {
  if (input.questions.length === 0) return undefined;
  const requestId = `norn-harness-start:${input.cardMessageId}`.slice(0, 200), programs = await repository(env, input.channelId, requestId);
  const who = await programs.personMention({ requestId: `${requestId}:who`, userId: input.ownerUserId });
  if (!who) return undefined;
  const built = nornHarnessQuestionSource({ who, questions: input.questions, harnessBridge: { requestKey: input.requestKey, ...(input.harness ? { harness: input.harness } : {}), ...(input.source ? { source: input.source } : {}), cardMessageId: input.cardMessageId, instanceId: input.instanceId } });
  if ("refusal" in built) return undefined;
  const started = await programs.startHarnessQuestion({ requestId, channelId: input.channelId, programId: harnessProgramId(input.cardMessageId), authorId: input.instanceId, authorityUserId: input.ownerUserId, holderUserId: input.ownerUserId, cardMessageId: input.cardMessageId, source: built.source, ledger: nornStartLedger }, nornStep());
  if (!started) return undefined;
  return nornRequestCard({ verb: "ask", holder: who, text: nornHarnessQuestionPrompt(input.questions), about: null, context: null, options: null, by: null, delegatedBy: null }, started.requestRef, { kind: "person", userId: input.ownerUserId }, nornAsking({ authorMention: `@${input.agentName}`, source: built.source, askedWithCommand: true }));
}

export async function withdrawHarnessQuestionInNorn(env: Env, input: { channelId: string; cardMessageId: string; instanceId: string }): Promise<void> {
  const programId = harnessProgramId(input.cardMessageId), requestId = `norn-harness-stop:${input.cardMessageId}`.slice(0, 200);
  const programs = await repository(env, input.channelId, requestId);
  if (!(await programs.callOffHarnessQuestion({ requestId, channelId: input.channelId, programId, instanceId: input.instanceId }))) return;
  await programs.advance({ requestId: `${requestId}:step`, channelId: input.channelId, programId }, nornStep());
  await wakeAgentLaunchCoordinator(env, input.channelId, ["norn"]).catch(() => undefined);
}

export async function reopenNornRequest(env: Env, input: {
  channelId: string; requestRef: string; userId: string; answer: string; selectedValues?: string[]; formAnswers?: Record<string, string[]>; reason?: string;
}): Promise<{ revised: true; resolution: NornRequestResolution } | undefined> {
  const requestId = `norn-reopen:${input.requestRef}:${crypto.randomUUID()}`, programs = await repository(env, input.channelId, requestId);
  const settled = await programs.settledRequestForReopen({ requestId, channelId: input.channelId, requestRef: input.requestRef, userId: input.userId });
  if (!settled) return undefined;
  const previousReply = settled.reply as Reply | null | undefined;
  const previousText = previousReply?.tag === "Answered" ? formatNornReplyValue(previousReply.value) : undefined;
  const actorLabel = (await programs.personMention({ requestId: `${requestId}:actor`, userId: input.userId })) ?? settled.holder;
  const revisedReply: Reply = { tag: "Answered", value: { type: "string", value: input.answer } };
  const baseRes = nornRequestResolution({ holder: actorLabel, actorKind: "person", actorId: input.userId, reply: revisedReply, source: settled.source, formAnswers: input.formAnswers });
  const sBase = shieldJson(baseRes), sSel = shieldJson(input.selectedValues ?? []);
  const plan = unshieldValue(JSON.parse(nornProgramBuildReopenPlanJson(
    settled.authorMention ?? "", input.requestRef, actorLabel, previousText !== undefined, previousText ?? "",
    input.answer, input.reason !== undefined, input.reason ?? "", sBase.json, sSel.json,
  )) as { resolution: NornRequestResolution; noteText: string; reviseBody?: string }, sBase.shielded || sSel.shielded);
  await programs.recordSettledRequestRevision({ requestId: `${requestId}:ledger`, channelId: input.channelId, programId: settled.programId, ledgerRequestId: settled.ledgerRequestId, reply: revisedReply, revisedByUserId: input.userId, revisedAt: new Date().toISOString() });
  await recordNote(env, input.channelId, programs.spaceId, settled.deliveryMessageId, { text: plan.noteText, nornResolution: plan.resolution });
  if (plan.reviseBody) await say(env, async () => undefined, { channelId: input.channelId, messageId: `norn-revise:${input.requestRef}:${Date.now()}`.slice(0, 200), authorityUserId: input.userId, body: plan.reviseBody }).catch(() => undefined);
  return { revised: true, resolution: plan.resolution };
}

export async function delegateNornRequest(env: Env, input: { channelId: string; requestRef: string; to: string; reason?: string; delegator: NornDelegator }): Promise<NornPassResult | undefined> {
  const requestId = `norn-delegate:${input.requestRef}:${crypto.randomUUID()}`, programs = await repository(env, input.channelId, requestId);
  const held = input.delegator.kind === "person"
    ? await programs.personRequest({ requestId, requestRef: input.requestRef, userId: input.delegator.userId }).then(row =>
        row && row.channelId === input.channelId ? { programId: row.programId, requestId: row.ledgerRequestId, epoch: row.epoch, cardMessageId: row.deliveryMessageId, programChannelId: row.programChannelId, pageId: row.pageId, pageName: row.pageName, authorityUserId: row.authorityUserId } : undefined)
    : await programs.heldRequest({ requestId, channelId: input.channelId, requestRef: input.requestRef, runId: input.delegator.runId, instanceId: input.delegator.instanceId });
  if (!held) return undefined;
  const scope = { requestId, channelId: input.channelId, programId: held.programId };
  const delegatorUserId = input.delegator.kind === "person" ? input.delegator.userId : input.delegator.ownerUserId;
  const syntax = JSON.parse(nornProgramValidateDelegateSyntaxJson(input.to)) as { ok: boolean; to: string; refusal?: string };
  if (!syntax.ok) return { status: "running", refusal: syntax.refusal };
  const to = syntax.to, isPerson = personHolder(to), isInstance = !isPerson && instanceHolder(to);
  const people = isPerson ? await peopleNamed(programs, { requestId, channelId: input.channelId }, to) : [];
  const hasInst = isInstance ? Boolean(await programs.instanceAt({ ...scope, address: to, delegatorUserId })) : false;
  const refusal = nornProgramDelegateTargetRefusal(to, isPerson, people.length, people[0] ?? "", input.delegator.kind === "person", delegatorUserId, isInstance, hasInst, agentHolder(to));
  if (refusal) return { status: "running", refusal };
  const delegatedAwayInstanceId = input.delegator.kind === "run" && "startedFor" in held && held.startedFor ? input.delegator.instanceId : undefined;
  const result = await programs.delegate({ ...scope, ledgerRequestId: held.requestId, delegatorUserId, ...(delegatedAwayInstanceId ? { delegatedAwayInstanceId } : {}) }, nornStep({ requestId: held.requestId, epoch: held.epoch, delegateTo: to, ...(input.reason ? { reason: input.reason } : {}) }));
  if (!result || result.refusal) return result;
  if (input.delegator.kind === "person" && "cardMessageId" in held) {
    const note = JSON.parse(nornProgramBuildCardNoteJson("delegated", "person", "Delegated", input.delegator.userId, input.reason ?? "", to, NORN_DELEGATED_NOTE)) as { text: string; nornResolution: NornRequestResolution };
    await closeCard(env, { channelId: input.channelId, spaceId: programs.spaceId, messageId: held.cardMessageId, userId: input.delegator.userId, ...note });
  }
  await syncStepBranches(env, programs.spaceId, held, result, [input.channelId]);
  return result;
}

export async function reclaimNornRequest(env: Env, input: { channelId: string; requestRef: string; userId: string }): Promise<NornPassResult | undefined> {
  const requestId = `norn-reclaim:${input.requestRef}:${crypto.randomUUID()}`, programs = await repository(env, input.channelId, requestId);
  const delegated = await programs.delegatedRequest({ requestId, requestRef: input.requestRef, userId: input.userId });
  if (!delegated || delegated.channelId !== input.channelId) return undefined;
  const result = await programs.advance({ requestId, channelId: input.channelId, programId: delegated.programId }, nornStep({ requestId: delegated.ledgerRequestId, reclaim: true }));
  if (!result || result.refusal) return result;
  if (delegated.delegate) {
    const note = JSON.parse(nornProgramBuildCardNoteJson("reclaimed", "person", "Delegator", input.userId, "", "", "")) as { text: string; nornResolution: NornRequestResolution };
    await closeCard(env, { channelId: input.channelId, spaceId: programs.spaceId, messageId: delegated.delegate.cardMessageId, userId: delegated.delegate.userId, ...note });
  }
  await syncStepBranches(env, programs.spaceId, delegated, result, [input.channelId]);
  return result;
}

export async function askNornQuestion(env: Env, run: { channelId: string; instanceId: string; ownerUserId: string; agentName: string }, question: NornQuestion): Promise<{ refusal?: string; messageId?: string; sequence?: number }> {
  const built = nornQuestionSource(question);
  if ("refusal" in built) return built;
  const messageId = `${NORN_ASK_MESSAGE_PREFIX}${crypto.randomUUID()}`, requestId = `norn-start:${messageId}`;
  const result = await (await repository(env, run.channelId, requestId)).startAgentQuestion({ requestId, channelId: run.channelId, programId: messageId, authorId: run.instanceId, authorityUserId: run.ownerUserId, source: built.source, ledger: nornStartLedger }, nornStep());
  if (!result) return { refusal: "Question could not be started" };
  await wakeAgentLaunchCoordinator(env, run.channelId, ["norn"]);
  return { messageId };
}

export async function callOffNornQuestion(env: Env, input: { channelId: string; requestRef: string; instanceId: string }): Promise<NornPassResult | undefined> {
  const requestId = `norn-call-off:${input.requestRef}:${crypto.randomUUID()}`, programs = await repository(env, input.channelId, requestId);
  const programId = await programs.callOffQuestion({ requestId, channelId: input.channelId, requestRef: input.requestRef, instanceId: input.instanceId });
  if (!programId) return undefined;
  const result = await programs.advance({ requestId, channelId: input.channelId, programId }, nornStep());
  await wakeAgentLaunchCoordinator(env, input.channelId, ["norn"]);
  return result ?? { status: "failed" };
}

export async function openNornRequests(env: Env, input: { channelId: string; runId: string; instanceId: string }) {
  const requestId = `norn-requests:${input.runId}`;
  return (await repository(env, input.channelId, requestId)).openRequests({ requestId, ...input });
}
