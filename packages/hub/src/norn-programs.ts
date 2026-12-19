import { nornMultiBlockPartition } from "@xmatrix/core-mbt";
import { ControlError, PostgresNornProgramRepository, retryBeforeCommit, XMATRIX_SYSTEM_AUTHOR_ID } from "@xmatrix/db";
import { wakeAgentLaunchCoordinator } from "./agent-launch-coordinator-wake";
import { canonicalMentionToken, NORN_ASK_MESSAGE_PREFIX, NORN_DELEGATED_NOTE, NORN_END_WAKE_MESSAGE_KIND, nornMessageProgramId, parseNornMessageProgramId } from "@xmatrix/protocol";
import { publishChannelInvocationsChanged } from "./channel-live-judgment";
import { markCardAnswered } from "./channel-messages";
import { recordCommandResult, settleQuestionnaireInPlace } from "./command-result";
import { QUESTIONNAIRE_ANSWER_KIND } from "./questionnaire-answer";
import { REQUESTER_INSTANCE_KEY } from "./connector-message-delivery";
import { installProgramActionOutcome, type ProgramActionOutcome } from "./connectors/connector-commands";
import { deliverNornAppRequest, withdrawNornAppRequests } from "./norn-actions";
import { ensureAndWakeNornBranches } from "./norn-branches";
import { agentHolder, appRequest, checkNornProgram, instanceHolder, nornActionAnswer, nornAnswerBody, nornAsking, nornDelivery, nornEndBody, nornEndDelivery, nornHarnessQuestionPrompt, nornHarnessQuestionSource, nornOutcomeText, nornPageEnd, nornPersonBody,
  nornPreparedReply, nornProgramsIn, nornQuestionSource, nornRequestCard, nornRequestResolution, nornStartLedger, nornStep, personHolder, referencedLibraryNames, selectReferencedLibraries, type NornMessageBlock, type NornPassResult, type NornQuestion,
  type NornRequestCard } from "./norn-host";
import { parseNornCardPresentation, parseNornFormAnswers, type NornRequestFormQuestion, type NornRequestResolution } from "@xmatrix/protocol";
import { loadSpaceLibraryCatalog } from "./norn-page-programs";
import { nornEventDeliveryAllowed, parseNornEventDeliveryPayload } from "./norn-events";
import { createProductAgentInterventionAuthorityPort } from "./product-agent-intervention-authority-adapter";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import { evictCachedMessageRoute, postgresCachedMessageRoute, postgresMessageRoute, staleChannelRoute } from "./postgres-message-authority";
import { dispatchProductMessageAppend } from "./product-message-append";
import { boundedMessageCommandId, wakeRestingInstances } from "./registration-launch-dispatch";
import { runtimeRepository } from "./runtime";
import { committedSequence } from "./settings-card";
import type { ProductMessagePostCommitInput } from "./product-message-post-commit";
import type { Env } from "./types";
import type { Delegation, Ledger, LedgerRequest, Reply } from "./vendor/norn/runtime/ledger";

/** A program xMatrix wrote for an Agent Run's question: its message is xMatrix's own, which takes no reply. */
const NORN_ASK_PREFIX = NORN_ASK_MESSAGE_PREFIX;
/** A Norn program backing a harness questionnaire (`AskUserQuestion`, `request_user_input`, ACP `elicitation`). */
const NORN_HARNESS_PREFIX = "norn-harness:";
/** What xMatrix says for a program is a reply to the program's message, where a person or an Agent wrote that message. */
const replyTo = (program: { programId: string; onPage: boolean }): { replyTo?: string } =>
  program.onPage || program.programId.startsWith(NORN_ASK_PREFIX) || program.programId.startsWith(NORN_HARNESS_PREFIX)
    ? {}
    : { replyTo: parseNornMessageProgramId(program.programId).messageId };
/** The message that carries a request of a person as a card. */
const NORN_REQUEST_MESSAGE_KIND = "xmatrix.system.norn-request";

/** A person is found by name among those who can read the conversation, as a mention finds them. */
function peopleNamed(programs: PostgresNornProgramRepository, scope: { requestId: string; channelId: string }, holder: string): Promise<string[]> {
  const named = canonicalMentionToken(holder.slice(1));
  return programs.people({ ...scope, matches: name => canonicalMentionToken(name) === named });
}

/** After a message xMatrix wrote for a program is committed: its summon starts, its mention wakes. */
type PostCommit = (input: ProductMessagePostCommitInput) => Promise<unknown>;

async function repository(env: Env, channelId: string, requestId: string): Promise<PostgresNornProgramRepository> {
  const database = createPostgresAuthorityDatabase(env, { applicationName: "xmatrix-norn-programs",
    statementTimeoutMs: 5_000, transactionTimeoutMs: 15_000, lockTimeoutMs: 2_000 });
  return new PostgresNornProgramRepository(database, await postgresMessageRoute(env, channelId, requestId, { database }));
}

async function cachedRepository(
  env: Env,
  channelId: string,
  requestId: string,
): Promise<{ programs: PostgresNornProgramRepository; fromCache: boolean }> {
  const database = createPostgresAuthorityDatabase(env, { applicationName: "xmatrix-norn-programs",
    statementTimeoutMs: 5_000, transactionTimeoutMs: 15_000, lockTimeoutMs: 2_000 });
  const { placement, fromCache } = await postgresCachedMessageRoute(env, channelId, requestId);
  return { programs: new PostgresNornProgramRepository(database, placement), fromCache };
}

/**
 * xMatrix says something for a program, under the program's authority: a
 * delivery, or how the program ended. The message id is the fact's own, so a
 * repeat appends nothing and only interprets the message again.
 */
async function say(env: Env, postCommit: PostCommit, input: { channelId: string; messageId: string; body: string;
  authorityUserId: string;
  /** The program's message, when a person or an Agent wrote it: what xMatrix says is a reply to it. */
  replyTo?: string;
  /** The one Instance the message is for. It alone is woken if it rests; nobody else in the conversation is. */
  onlyInstanceId?: string;
  /** Said for whoever reads the conversation: it summons and wakes nobody. */
  quiet?: boolean;
  /** A request of a person: the card the message carries, and the one it waits on. */
  card?: NornRequestCard;
  /** A request of an Agent: symmetric live-doc card metadata attached alongside `nornAnswerFrom`. */
  agentCard?: NornRequestCard;
  /** The people what is said waits on: it shows where what needs them shows, until they respond. */
  waitsOn?: string[];
  /** A request of an Agent: where in the body the holder's own part begins. A person reads only what comes before it. */
  answerFrom?: number;
  /** Durable Agent-only terminal wake (`NORN_END_WAKE_MESSAGE_KIND`); invisible in the Channel document for people. */
  nornEndWake?: { programId: string } }): Promise<{ sequence?: number; wakeRefusedPermanent?: boolean } | void> {
  const response = await dispatchProductMessageAppend(env, input.channelId, {
    commandId: `norn-message:${input.messageId}`.slice(0, 200), messageId: input.messageId, channelId: input.channelId,
    body: input.body, principal: { kind: "user", id: input.authorityUserId }, xmatrixAuthor: true,
    ...(input.onlyInstanceId || input.quiet || input.nornEndWake ? {} : { launch: true }),
    ...(input.nornEndWake ? { messageKind: NORN_END_WAKE_MESSAGE_KIND }
      : input.card && input.card.holderUserId ? { messageKind: NORN_REQUEST_MESSAGE_KIND, waitsOnUserIds: [input.card.holderUserId] }
      : input.waitsOn?.length ? { waitsOnUserIds: input.waitsOn } : {}),
    ...(input.replyTo || input.card || input.answerFrom || input.nornEndWake ? { residual: {
      ...(input.replyTo ? { replyToMessageId: input.replyTo } : {}),
      ...(input.nornEndWake ? { appMetadata: {
        xmatrixProvenance: "system_fact",
        xmatrixSystemNotice: true,
        ...(input.onlyInstanceId ? { [REQUESTER_INSTANCE_KEY]: input.onlyInstanceId } : {}),
        xmatrixNornEndWake: { version: 1, programId: input.nornEndWake.programId },
      } }
        : input.card ? { appMetadata: { xmatrixProvenance: "system_fact", xmatrixSystemNotice: true, nornRequest: input.card } }
        // Not a system fact: that would make the request context to the Instance it is work for.
        : input.answerFrom ? { appMetadata: { nornAnswerFrom: input.answerFrom, ...(input.agentCard ? { nornRequest: input.agentCard } : {}) } } : {}) } } : {}),
  });
  // The source block may have been deleted since the program started: deliver without replyTo instead of failing reconciliation.
  if (!response.ok && input.replyTo && response.status === 400) {
    const failed = await response.clone().json().catch(() => undefined) as { code?: unknown } | undefined;
    if (failed?.code === "invalid_reply_target") {
      return say(env, postCommit, { ...input, replyTo: undefined });
    }
  }
  // Someone to be waited on can no longer read the conversation: what is said is said all the same, to whoever can.
  if (!response.ok && input.waitsOn?.length && !input.card) return say(env, postCommit, { ...input, waitsOn: [] });
  if (!response.ok) throw new Error(`Norn message append failed (${response.status})`);
  const committed = await response.json().catch(() => ({})) as { sequence?: unknown; message?: { sequence?: unknown } };
  const sequence = committedSequence(committed.sequence ?? committed.message?.sequence);
  if (input.quiet || input.nornEndWake) return sequence !== undefined ? { sequence } : undefined;
  if (input.onlyInstanceId) {
    // Live, it has the message already. Interpreting the message as any other would wake every resting Instance here.
    const wake = await wakeRestingInstances(env, { commandId: `norn-wake:${input.messageId}`.slice(0, 200), channelId: input.channelId,
      sourceMessageId: input.messageId, targetInstanceId: input.onlyInstanceId, prompt: input.body,
      actorUserId: input.authorityUserId });
    return { ...(sequence !== undefined ? { sequence } : {}), wakeRefusedPermanent: wake.refused.some(entry => entry.permanent) };
  }
  await postCommit({ env, channelId: input.channelId, messageId: input.messageId, body: input.body,
    actorUserId: input.authorityUserId, senderKind: "system", senderId: XMATRIX_SYSTEM_AUTHOR_ID,
    committedAt: new Date().toISOString() });
  return sequence !== undefined ? { sequence } : undefined;
}

function formatStartProblems(
  total: number,
  startedCount: number,
  problems: ReadonlyArray<{ block: NornMessageBlock; text: string; isCheckError: boolean }>,
): string {
  if (total === 1) {
    const only = problems[0]!;
    return only.isCheckError ? `The program was not started:\n\n\`\`\`text\n${only.text}\n\`\`\`` : `The program was not started: ${only.text}`;
  }
  const details = problems.map(({ block, text, isCheckError }) =>
    isCheckError
      ? `- Block ${block.index + 1} (\`${block.name}\`):\n\n\`\`\`text\n${text}\n\`\`\``
      : `- Block ${block.index + 1} (\`${block.name}\`): ${text}`,
  ).join("\n\n");
  const partition = nornMultiBlockPartition(total, Math.max(problems.length, total - startedCount));
  const header = partition.outcome === "partial_started"
    ? `Started ${partition.started} of ${total} programs; ${problems.length} ${problems.length === 1 ? "was" : "were"} not started:`
    : `None of the ${total} programs were started:`;
  return `${header}\n\n${details}`;
}

async function loadMessageNornLibraries(
  env: Env,
  spaceId: string,
  actorUserId: string,
  blocks: readonly NornMessageBlock[],
): Promise<{
  spaceLibs?: Record<string, string>;
  checkOpts?: { libraries?: Record<string, string>; libraryProblems?: Record<string, string> };
}> {
  if (!blocks.some(block => !block.problem && referencedLibraryNames(block.source).size > 0)) return {};
  const catalog = await loadSpaceLibraryCatalog(env, {
    spaceId,
    principal: { kind: "user", id: actorUserId },
  });
  const spaceLibs = Object.keys(catalog.libraries).length ? catalog.libraries : undefined;
  const libraryProblems = Object.keys(catalog.problems).length ? catalog.problems : undefined;
  return {
    ...(spaceLibs ? { spaceLibs } : {}),
    ...(spaceLibs || libraryProblems ? { checkOpts: { ...(spaceLibs ? { libraries: spaceLibs } : {}), ...(libraryProblems ? { libraryProblems } : {}) } } : {}),
  };
}

async function startBlockNornProgram(
  repo: Awaited<ReturnType<typeof repository>>,
  input: ProductMessagePostCommitInput,
  block: NornMessageBlock,
  requestId: string,
  step: ReturnType<typeof nornStep>,
): Promise<boolean> {
  const authorKind: "user" | "agent" = input.senderKind === "agent" ? "agent" : "user";
  const started = await repo.start({
    requestId,
    channelId: input.channelId,
    programId: nornMessageProgramId(input.messageId, block.index),
    sourceMessageId: input.messageId,
    authorKind,
    authorityUserId: input.actorUserId,
    authorId: authorKind === "agent" ? input.senderInstanceId ?? input.senderId : input.senderId,
    source: block.source,
    ledger: nornStartLedger,
  }, step);
  return Boolean(started);
}

async function wakeChannelNornCoordinator(env: Env, channelId: string, messageId: string, context: string): Promise<void> {
  await wakeAgentLaunchCoordinator(env, channelId, ["norn"]).catch((error: unknown) => {
    console.warn(`${context} could not wake its Channel`, {
      channelId,
      messageId,
      error: error instanceof Error ? error.message : String(error),
    });
  });
}

function prepareMessageNornBlock(
  block: NornMessageBlock,
  spaceLibs: Record<string, string> | undefined,
  checkOpts: { libraries?: Record<string, string>; libraryProblems?: Record<string, string> } | undefined,
  replacePinnedLibraries: boolean,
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

/**
 * A committed message that carries one or more `norn run` blocks starts each
 * valid program, with its author's authority. `(messageId, blockIndex)` is each
 * program's identity: seen again, it starts nothing. Returns what to tell the
 * author when one or more blocks could not start.
 */
export async function startNornProgram(input: ProductMessagePostCommitInput): Promise<{ refusal?: string } | undefined> {
  if (input.senderKind === "system") return undefined;
  const found = nornProgramsIn(input.body);
  if (!found) return undefined;
  if ("refusal" in found) return found;
  if (found.every(block => Boolean(block.problem))) {
    return {
      refusal: formatStartProblems(found.length, 0, found.map(block => ({ block, text: block.problem!, isCheckError: false }))),
    };
  }
  const env = input.env as Env;
  const baseRequestId = await boundedMessageCommandId("norn-start", input.messageId);
  const repo = await repository(env, input.channelId, baseRequestId);
  const { spaceLibs, checkOpts } = await loadMessageNornLibraries(env, repo.spaceId, input.actorUserId, found);
  let startedCount = 0;
  const problems: { block: NornMessageBlock; text: string; isCheckError: boolean }[] = [];
  for (const block of found) {
    const prepared = prepareMessageNornBlock(block, spaceLibs, checkOpts, false);
    if ("problem" in prepared) {
      problems.push(prepared.problem);
      continue;
    }
    const programId = nornMessageProgramId(input.messageId, block.index);
    const requestId = block.index === 0 ? baseRequestId : await boundedMessageCommandId("norn-start", programId);
    if (await startBlockNornProgram(repo, input, block, requestId, prepared.step)) startedCount++;
  }
  // Their first requests wait in the ledger; the Channel's coordinator delivers them. A wake that fails loses
  // nothing: they stay due, and the coordinator's next pass for this conversation delivers them.
  if (startedCount > 0) await wakeChannelNornCoordinator(env, input.channelId, input.messageId, "Norn program start");
  return problems.length ? { refusal: formatStartProblems(found.length, startedCount, problems) } : {};
}

/**
 * Reconciles `norn run` blocks in a Channel message edited in place (`Doc -> Runtime`):
 * removed blocks stop their running program, edited blocks revise the live program
 * against its ledger, and newly added blocks start fresh.
 */
export async function syncChannelMessageNornPrograms(
  input: ProductMessagePostCommitInput & { readonly previousBody: string },
): Promise<{ refusal?: string } | undefined> {
  if (input.senderKind === "system") return undefined;
  const prevFound = nornProgramsIn(input.previousBody);
  const nextFound = nornProgramsIn(input.body);
  if (nextFound && "refusal" in nextFound) return nextFound;
  const prevBlocks = Array.isArray(prevFound) ? prevFound : [];
  const nextBlocks = Array.isArray(nextFound) ? nextFound : [];
  if (prevBlocks.length === 0 && nextBlocks.length === 0) return undefined;
  if (prevBlocks.length === 0) return startNornProgram(input);

  const env = input.env as Env;
  const baseRequestId = await boundedMessageCommandId("norn-sync", `${input.messageId}:${input.committedAt || ""}`);
  const repo = await repository(env, input.channelId, baseRequestId);
  const { spaceLibs, checkOpts } = await loadMessageNornLibraries(env, repo.spaceId, input.actorUserId, nextBlocks);
  const prevByIndex = new Map(prevBlocks.map(block => [block.index, block] as const));
  const nextIndices = new Set(nextBlocks.map(block => block.index));
  let mutatedCount = 0;

  for (const prev of prevBlocks) {
    if (nextIndices.has(prev.index)) continue;
    const programId = nornMessageProgramId(input.messageId, prev.index);
    const requestId = await boundedMessageCommandId("norn-remove", `${programId}:${input.committedAt || ""}`);
    await repo.remove({ requestId, channelId: input.channelId, programId });
    mutatedCount++;
  }

  const problems: { block: NornMessageBlock; text: string; isCheckError: boolean }[] = [];
  for (const block of nextBlocks) {
    const prior = prevByIndex.get(block.index);
    if (prior && !prior.problem && !block.problem && prior.source === block.source) continue;
    const prepared = prepareMessageNornBlock(block, spaceLibs, checkOpts, true);
    if ("problem" in prepared) {
      problems.push(prepared.problem);
      continue;
    }
    const programId = nornMessageProgramId(input.messageId, block.index);
    const reviseRequestId = await boundedMessageCommandId("norn-revise", `${programId}:${input.committedAt || ""}`);
    const revised = await repo.revise(
      { requestId: reviseRequestId, channelId: input.channelId, programId, source: block.source, authorityUserId: input.actorUserId },
      prepared.step,
    );
    if (revised !== undefined) {
      mutatedCount++;
      continue;
    }
    const startRequestId = await boundedMessageCommandId("norn-start", programId);
    if (await startBlockNornProgram(repo, input, block, startRequestId, prepared.step)) mutatedCount++;
  }

  if (mutatedCount > 0) await wakeChannelNornCoordinator(env, input.channelId, input.messageId, "Norn program edit sync");
  return problems.length ? { refusal: formatStartProblems(nextBlocks.length, mutatedCount, problems) } : {};
}

/** Ensures any newly opened branch conversations exist and wakes all affected coordinators. */
async function syncStepBranches(
  env: Env,
  spaceId: string,
  meta: { pageId?: string | null; pageName?: string | null; programChannelId?: string; authorityUserId: string },
  result: NornPassResult | undefined,
  extraWakeChannels: readonly string[] = [],
): Promise<void> {
  const wakeChannels = [...new Set([...extraWakeChannels, ...(result?.wakeChannels ?? [])])];
  if (!result?.branches?.length && !wakeChannels.length) return;
  await ensureAndWakeNornBranches(env, {
    spaceId,
    pageId: meta.pageId,
    pageName: meta.pageName,
    programChannelId: meta.programChannelId,
    authorityUserId: meta.authorityUserId,
    branches: result?.branches,
    wakeChannels,
  });
}

/**
 * The Channel's programs, brought up to date: a pass for each one that was
 * stopped, has a deadline due or a request nobody works on any more; then
 * each undelivered request, and each ended program not yet told. Every step
 * is recorded when done, so a pass cut short repeats only what is left.
 */
export async function reconcileNornPrograms(env: Env, channelId: string, postCommit: PostCommit): Promise<void> {
  const requestId = `norn-reconcile:${channelId}`;
  const programs = await repository(env, channelId, requestId);
  const initialWork = await programs.channelWork({ requestId, channelId });
  let moreEventDeliveries = initialWork.eventDeliveries.length >= 50;
  for (const owed of initialWork.eventDeliveries) {
    const scope = { requestId: `norn-event:${owed.eventId}:${owed.programId}`, channelId, programId: owed.programId, eventId: owed.eventId };
    const payload = parseNornEventDeliveryPayload(owed.payload);
    if (!owed.running || !owed.authorityAllowed || !payload ||
        !(await nornEventDeliveryAllowed(env, { spaceId: owed.spaceId, authorityUserId: owed.authorityUserId, grant: payload.grant }))) {
      await programs.settleEventDelivery(scope);
      continue;
    }
    try {
      const stepResult = await programs.deliverEvent(scope, nornStep(undefined, {
        id: owed.eventId, streams: payload.streams, what: payload.what,
        ...(payload.cloudEvent ? { cloudEvent: payload.cloudEvent } : {}),
      }));
      await syncStepBranches(env, programs.spaceId, {
        pageId: owed.pageId, pageName: owed.pageName, programChannelId: channelId, authorityUserId: owed.authorityUserId,
      }, stepResult);
    } catch (error) {
      const delayMs = Math.min(60_000, 1_000 * (2 ** Math.min(owed.attempts, 6)));
      await programs.rescheduleEventDelivery({ ...scope, delayMs }).catch(() => undefined);
      console.warn("Norn owed outside-event delivery failed; rescheduled", {
        channelId, programId: owed.programId, attempts: owed.attempts + 1,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
  for (const meta of initialWork.passMeta) {
    const stepResult = await programs.advance({ requestId, channelId, programId: meta.programId }, nornStep());
    await syncStepBranches(env, programs.spaceId, meta, stepResult);
  }
  const work = (initialWork.eventDeliveries.length > 0 || initialWork.passMeta.length > 0)
    ? await programs.channelWork({ requestId, channelId })
    : initialWork;
  if (work.eventDeliveries.length > 0) moreEventDeliveries = true;
  let undeliverable = false;
  for (const delivery of work.deliveries) {
    // A request of a connected app is the host's own: it is staged or run here, and no Agent or person is delivered it.
    const asked = delivery.request as LedgerRequest;
    if (appRequest(asked)) {
      const scope = { requestId, channelId, programId: delivery.programId };
      const preparedRef = asked.action.prepared === null ? undefined
        : await programs.requestRef({ ...scope, ledgerRequestId: asked.action.prepared });
      const outcome = await deliverNornAppRequest(env, { spaceId: programs.spaceId, channelId, authorityUserId: delivery.authorityUserId,
        request: asked, requestRef: delivery.requestRef, deliveryMessageId: delivery.deliveryMessageId, ...(preparedRef ? { preparedRef } : {}) });
      if (outcome.say) await say(env, postCommit, { channelId, messageId: delivery.deliveryMessageId, ...replyTo(delivery),
        authorityUserId: delivery.authorityUserId, quiet: true, body: outcome.say });
      if ("held" in outcome) {
        await programs.delivered({ ...scope, ledgerRequestId: delivery.requestId, epoch: delivery.epoch, hostDueInMs: outcome.held.dueInMs });
      } else {
        // It ended where it was staged: the program reads how in its next pass, which may open what follows.
        const stepResult = await programs.advance(scope, nornStep({ requestId: delivery.requestId, epoch: delivery.epoch, reply: outcome.reply }));
        await syncStepBranches(env, programs.spaceId, delivery, stepResult);
        undeliverable = true;
      }
      continue;
    }
    if (personHolder(delivery.holder)) {
      const people = await peopleNamed(programs, { requestId, channelId }, delivery.holder);
      const scope = { requestId, channelId, programId: delivery.programId };
      if (people.length !== 1) {
        const stepResult = await programs.advance(scope, nornStep({ requestId: delivery.requestId, epoch: delivery.epoch, reply: { tag: "Broke",
          reason: people.length ? `More than one person here is named ${delivery.holder}` : `Nobody named ${delivery.holder} can read this conversation` } }));
        await syncStepBranches(env, programs.spaceId, delivery, stepResult);
        undeliverable = true;
        continue;
      }
      // The card names the Agent that asks; a question asked with a command has no other message a person reads.
      const asking = nornAsking({ ...delivery, askedWithCommand: delivery.programId.startsWith(NORN_ASK_PREFIX) });
      await say(env, postCommit, { channelId, messageId: delivery.deliveryMessageId, ...replyTo(delivery),
        authorityUserId: delivery.authorityUserId, quiet: true,
        body: nornPersonBody(delivery.request as LedgerRequest, asking, delivery.delegation as Delegation | null),
        card: nornRequestCard(delivery.request as LedgerRequest, delivery.requestRef, people[0]!, asking) });
      await programs.delivered({ ...scope, ledgerRequestId: delivery.requestId, epoch: delivery.epoch, holderUserId: people[0]! });
      continue;
    }
    // A request delegated to an Instance by its address goes to that Instance, if it is still here to take it;
    // without it, the delegation fails, and the request goes back to whoever delegated it.
    if (instanceHolder(delivery.holder) && !delivery.addressed) {
      const stepResult = await programs.advance({ requestId, channelId, programId: delivery.programId }, nornStep({ requestId: delivery.requestId,
        epoch: delivery.epoch, reply: { tag: "Broke", reason: `${delivery.holder} no longer takes messages in this conversation` } }));
      await syncStepBranches(env, programs.spaceId, delivery, stepResult);
      undeliverable = true;
      continue;
    }
    const there = delivery.addressed ?? delivery.there;
    const agentAsking = nornAsking({ ...delivery, askedWithCommand: delivery.programId.startsWith(NORN_ASK_PREFIX) });
    const agentCard = nornRequestCard(asked, delivery.requestRef,
      { kind: "agent", instanceId: there?.instanceId ?? null }, agentAsking);
    // A page's program has its conversation to itself, and its own message there is xMatrix's, which takes no reply.
    const deliveredSay = await say(env, postCommit, { channelId, messageId: delivery.deliveryMessageId, ...replyTo(delivery),
      authorityUserId: delivery.authorityUserId, ...(there ? { onlyInstanceId: there.instanceId } : {}),
      agentCard,
      ...nornDelivery(delivery.request as LedgerRequest, delivery.requestRef,
        { ...(there ? { there: there.mention } : {}), kept: delivery.onPage, atWork: Boolean(delivery.addressed), handedOn: delivery.handedOn,
          withPerson: delivery.withPerson, delegation: delivery.delegation as Delegation | null }) });
    await programs.delivered({ requestId, channelId, programId: delivery.programId, ledgerRequestId: delivery.requestId, epoch: delivery.epoch,
      ...(there ? { instanceId: there.instanceId } : {}) });
    if (deliveredSay?.wakeRefusedPermanent) undeliverable = true;
  }
  // A request nobody could be found for ended in this pass, or more owed outside events remain: run the next page.
  if (undeliverable || moreEventDeliveries) await wakeAgentLaunchCoordinator(env, channelId, ["norn"]);
  // A person's request that ended says how under its card, and no longer waits on them.
  for (const closing of work.closings) {
    if (closing.reply) {
      const otherwise = nornAsking({ authorMention: null, source: closing.source,
        askedWithCommand: closing.programId.startsWith(NORN_ASK_PREFIX) }).otherwise;
      const reply = closing.reply as Reply;
      await Promise.all([
        recordCommandResult(env, { channelId, spaceId: programs.spaceId, messageId: closing.deliveryMessageId, key: "norn-request",
          entry: { note: {
            text: nornOutcomeText(closing.holder, reply, otherwise),
            nornResolution: nornRequestResolution({
              holder: closing.holder, actorKind: "person", actorId: closing.holderUserId,
              reply, otherwise, source: closing.source,
            }),
          } } }),
        markCardAnswered(env, channelId, closing.deliveryMessageId, closing.holderUserId, { spaceId: programs.spaceId }),
      ]);
    } else {
      await markCardAnswered(env, channelId, closing.deliveryMessageId, closing.holderUserId, { spaceId: programs.spaceId });
    }
    await programs.released({ requestId, channelId, programId: closing.programId, ledgerRequestId: closing.requestId });
  }
  // What a program says goes to its conversation as xMatrix, naming whom it is for; it starts and wakes nobody.
  for (const notice of work.notices) {
    await say(env, postCommit, { channelId, messageId: `norn-say:${notice.noticeId}`, authorityUserId: notice.authorityUserId,
      body: `${notice.recipient} ${notice.body}`.trim(), quiet: true, ...replyTo(notice) });
    await programs.noticed({ requestId, channelId, programId: notice.programId, noticeId: notice.noticeId });
  }
  for (const report of work.reports) {
    // Harness-bridged questions resume their parked harness via `xmatrix.questionnaire_answer.v1`, not a `norn-end:` message.
    if (report.programId.startsWith(NORN_HARNESS_PREFIX)) {
      await programs.reported({ requestId, channelId, programId: report.programId });
      continue;
    }
    const ended = report.ended as Ledger["ended"];
    // A page's program ends in its own conversation. It wakes nobody there: one that failed by itself waits on
    // the people it worked for, and the Agent that stayed takes what they say next.
    const page = report.onPage ? nornPageEnd({ ended, requests: report.requests as Record<string, LedgerRequest> | null,
      people: report.people, authority: { userId: report.authorityUserId, name: report.authorityName } }) : undefined;
    const delivery = nornEndDelivery(report, page);
    if (report.onPage) {
      await say(env, postCommit, { channelId, messageId: `norn-end:${report.programId}`.slice(0, 300),
        ...delivery,
        authorityUserId: report.authorityUserId,
        body: page?.body ?? nornEndBody(ended, true) });
    } else {
      // Channel `norn run` blocks own their terminal evaluation state via `PageProgramStatus`;
      // push an invocation refresh for Web clients, and only append an invisible durable Agent
      // wake (`NORN_END_WAKE_MESSAGE_KIND`) when an Agent Instance authored the program.
      await publishChannelInvocationsChanged(env, channelId);
      if (delivery.onlyInstanceId) {
        await say(env, postCommit, { channelId, messageId: `norn-end:${report.programId}`.slice(0, 300),
          ...delivery,
          ...replyTo(report),
          authorityUserId: report.authorityUserId,
          nornEndWake: { programId: report.programId },
          body: `${report.authorMention ? `${report.authorMention} ` : ""}${nornEndBody(ended)}` });
      }
    }
    // An approval the program asked for and never used is void with it.
    if (report.appRefs.length) await withdrawNornAppRequests(env, { spaceId: programs.spaceId, prepareRefs: report.appRefs, ended: true });
    await programs.reported({ requestId, channelId, programId: report.programId });
  }
  // An Instance started for a request has nothing left to do in the conversation once the request has ended,
  // once its Agent delegated the request to someone else, or once the request was handed on past it.
  for (const release of work.releases) {
    // A connected app's request started no Instance. One that ended unanswered leaves Pending approvals.
    if (release.holder?.startsWith("app:")) {
      if (release.requestRef) await withdrawNornAppRequests(env, { spaceId: programs.spaceId, prepareRefs: [release.requestRef] });
    } else {
      if (release.deliveryMessageId && release.reply) {
        const reply = release.reply as Reply;
        if (reply.tag !== "Answered") {
          const otherwise = release.source ? nornAsking({ authorMention: null, source: release.source,
            askedWithCommand: release.programId.startsWith(NORN_ASK_PREFIX) }).otherwise : null;
          const holderLabel = release.mention ? `@${release.mention}` : (release.holder ?? "Agent");
          await recordCommandResult(env, { channelId, spaceId: programs.spaceId, messageId: release.deliveryMessageId, key: "norn-request",
            entry: { note: {
              text: nornOutcomeText(holderLabel, reply, otherwise),
              nornResolution: nornRequestResolution({
                holder: holderLabel, actorKind: "agent", reply, otherwise, source: release.source,
              }),
            } } }).catch(() => undefined);
        }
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

/**
 * How a request a connected app holds ended, told by whoever learned it: the
 * approval route when a Space admin answered, the durable executor when the
 * action ran. The program reads it in the same step. A request that has ended
 * already takes nothing, so a repeat is safe.
 */
export async function settleNornAppRequest(env: Env, input: { channelId: string; requestRef: string;
  outcome: { admitted: true } | { declined: string } | ProgramActionOutcome }): Promise<void> {
  const requestId = `norn-app:${input.requestRef}:${crypto.randomUUID()}`;
  const programs = await repository(env, input.channelId, requestId);
  const held = await programs.appRequest({ requestId, requestRef: input.requestRef });
  if (!held || held.channelId !== input.channelId) return;
  const { outcome } = input;
  // Only the request's own token admits it, so the reply is made from the ledger request the index names.
  const reply: Reply = "admitted" in outcome ? nornPreparedReply({ id: held.ledgerRequestId } as LedgerRequest)
    : "done" in outcome ? nornActionAnswer(outcome.done)
    : "declined" in outcome ? { tag: "Refused", reason: outcome.declined }
    : "blocked" in outcome ? { tag: "Revoked" } : { tag: "Broke", reason: outcome.failed };
  const stepResult = await programs.advance({ requestId, channelId: input.channelId, programId: held.programId },
    nornStep({ requestId: held.ledgerRequestId, epoch: held.epoch, reply }));
  // What the answer opened, or the program's end, is the coordinator's to deliver.
  await syncStepBranches(env, programs.spaceId, held, stepResult, [input.channelId]);
}

// The durable executor tells a program how the action it performed ended. The connector's files do not import the
// Norn host, which imports them, so the host installs its part here, once both are loaded.
installProgramActionOutcome(settleNornAppRequest);

/** Stops the Run of an Instance a request started, if still live, or retires the Instance if it rests. */
async function letGo(env: Env, channelId: string, release: { programId: string; requestId: string; authorityUserId: string;
  runId: string | null; mention: string | null }, why: string): Promise<void> {
  const port = createProductAgentInterventionAuthorityPort({ env, actorUserId: release.authorityUserId,
    sourceMessageId: `norn-release:${release.programId}:${release.requestId}`.slice(0, 200) });
  const target = release.runId ? (await port.listKillTargets(channelId)).find(candidate => candidate.runId === release.runId) : undefined;
  if (target) await port.issueStop(target, `norn-release:${release.runId}`.slice(0, 200), why, channelId);
  // At rest it has no Run to stop, and the next message in the conversation would wake it.
  else if (release.mention) await port.stopResting?.(channelId, { mention: release.mention, exclude: [] });
}

/** The Run that holds a request answers it; the program reads the answer in the same step. */
export async function answerNornRequest(env: Env, input: { channelId: string; runId: string; instanceId: string; ownerUserId: string; requestRef: string;
  /** The Run as it authors a message: xMatrix posts its answer in the conversation under its name. */
  agent: { agentId: string; agentName: string; executionKey: string };
  outcome: "answered" | "refused" | "broke"; text: string }): Promise<NornPassResult> {
  const requestId = `norn-answer:${input.requestRef}:${crypto.randomUUID()}`;
  const programs = await repository(env, input.channelId, requestId);
  const held = await programs.heldRequest({ requestId, channelId: input.channelId, requestRef: input.requestRef, runId: input.runId, instanceId: input.instanceId })
    .catch(async (error: unknown) => {
      // The answer may have been recorded by a call whose wake failed: its repeat wakes the Channel again.
      if (error instanceof ControlError && error.code === "norn_request_ended") await wakeAgentLaunchCoordinator(env, input.channelId, ["norn"]);
      throw error;
    });
  const reply: Reply | { typed: string } = input.outcome === "answered" ? { typed: input.text }
    : { tag: input.outcome === "refused" ? "Refused" : "Broke", reason: input.text };
  const result = await programs.advance({ requestId, channelId: input.channelId, programId: held.programId },
    nornStep({ requestId: held.requestId, epoch: held.epoch, reply }));
  if (!result) return { status: "failed", refusal: "The request has already ended" };
  if (!result.refusal) {
    // An answer to the request that started the Run is the Run's reply, as a message in the conversation is:
    // its launch is measured and judged by it. Best effort; the answer is already in the ledger.
    await runtimeRepository(env).recordAgentLaunchFirstReply({ requestId: crypto.randomUUID(), channelId: input.channelId,
      runId: input.runId, actorUserId: input.ownerUserId, at: new Date().toISOString() }).catch((error: unknown) => {
      console.warn("Norn answer could not be recorded as the Run's first reply", { channelId: input.channelId, runId: input.runId,
        error: error instanceof Error ? error.message : String(error) });
    });
    // The answer stands in the conversation as the holder's own message, where whoever follows the work reads it.
    // It is appended and not interpreted: nothing in it summons, commands or wakes. Best effort, as above.
    const messageId = `norn-answer:${input.requestRef}:${held.epoch}`;
    await dispatchProductMessageAppend(env, input.channelId, { commandId: `norn-message:${messageId}`.slice(0, 200), messageId,
      channelId: input.channelId, body: nornAnswerBody(input.outcome, input.text, result.returnedTo), principal: { kind: "agent", id: input.agent.agentId },
      senderSnapshot: { identityId: input.agent.agentId, kind: "agent", agentId: input.agent.agentId, label: input.agent.agentName,
        name: input.agent.agentName, agentName: input.agent.agentName, email: "", userId: input.ownerUserId, instanceId: input.instanceId },
      agentRunProof: { runId: input.runId, executionKey: input.agent.executionKey, instanceId: input.instanceId },
    }).then(response => { if (!response.ok) throw new Error(`append failed (${response.status})`); }).catch((error: unknown) => {
      console.warn("Norn answer could not be posted to its conversation", { channelId: input.channelId, requestRef: input.requestRef,
        error: error instanceof Error ? error.message : String(error) });
    });
    // Settle the Agent's live-document request card in place with structured AI attribution.
    if (held.deliveryMessageId) {
      const actorLabel = held.holder.startsWith("@") ? held.holder : `@${input.agent.agentName}`;
      const replyForCard: Reply = input.outcome === "answered"
        ? { tag: "Answered", value: { type: "string", value: input.text } }
        : { tag: input.outcome === "refused" ? "Refused" : "Broke", reason: input.text };
      const resolution: NornRequestResolution = result.returnedTo
        ? { status: "given_back", actorKind: "agent", actorLabel, actorId: input.instanceId, text: input.text,
            delegatedBy: result.returnedTo, answerMessageId: messageId }
        : nornRequestResolution({
            holder: actorLabel, actorKind: "agent", actorId: input.instanceId,
            reply: replyForCard, answerMessageId: messageId, source: held.source,
          });
      await recordCommandResult(env, {
        channelId: input.channelId,
        spaceId: programs.spaceId,
        messageId: held.deliveryMessageId,
        key: "norn-request",
        entry: { note: {
          text: result.returnedTo
            ? `Given back to ${result.returnedTo.slice(1)}: ${input.text}`
            : nornOutcomeText(actorLabel, replyForCard),
          nornResolution: resolution,
        } },
      }).catch((error: unknown) => {
        console.warn("Norn agent card resolution could not be recorded", { channelId: input.channelId, requestRef: input.requestRef,
          error: error instanceof Error ? error.message : String(error) });
      });
    }
    // If this request originated from a parked harness questionnaire (and was delegated to this AI Agent!),
    // bridge the structured answer right back into the parked Claude/Codex/ACP runtime.
    if (input.outcome === "answered" && !result.returnedTo) {
      await bridgeHarnessAnswerIfNeeded(env, {
        channelId: input.channelId,
        requestRef: input.requestRef,
        source: held.source,
        answerText: input.text,
        principal: { kind: "user", id: input.ownerUserId },
      });
    }
    // What the answer opened, or the program's end, is the coordinator's to deliver.
    await syncStepBranches(env, programs.spaceId, held, result, [input.channelId]);
  }
  const { settledReply: _settledReply, ...publicResult } = result;
  return publicResult;
}

/**
 * The person a request was delivered to answers it or declines. Only that
 * person holds it: the request is found by their id, never by a name. Returns
 * undefined when they hold no such open request.
 */
export async function answerNornRequestAsPerson(env: Env, input: { channelId: string; userId: string; requestRef: string;
  outcome: "answered" | "refused"; text: string; answers?: Record<string, string[]>;
  waitUntil?: (task: Promise<unknown>) => void }): Promise<NornPassResult | undefined> {
  const requestId = `norn-answer:${input.requestRef}:${crypto.randomUUID()}`;
  const replyInput = input.outcome === "answered" ? { typed: input.text } : { tag: "Refused" as const, reason: input.text };
  const runAdvance = (programs: PostgresNornProgramRepository) =>
    retryBeforeCommit(() => programs.advancePersonRequest(
      { requestId, channelId: input.channelId, requestRef: input.requestRef, userId: input.userId },
      (held) => nornStep({ requestId: held.ledgerRequestId, epoch: held.epoch, reply: replyInput }),
    ), { lockTimeout: true });
  let { programs, fromCache } = await cachedRepository(env, input.channelId, requestId);
  let advanced: Awaited<ReturnType<typeof runAdvance>>;
  try {
    advanced = await runAdvance(programs);
  } catch (error) {
    if (!fromCache || !staleChannelRoute(error)) throw error;
    evictCachedMessageRoute(env, input.channelId);
    programs = await repository(env, input.channelId, requestId);
    advanced = await runAdvance(programs);
    fromCache = false;
  }
  if (!advanced && fromCache) {
    evictCachedMessageRoute(env, input.channelId);
    const fresh = await repository(env, input.channelId, requestId);
    if (fresh.spaceId !== programs.spaceId) {
      programs = fresh;
      advanced = await runAdvance(programs);
    }
  }
  if (!advanced) return undefined;
  const { held, result } = advanced;
  const { settledReply, ...publicResult } = result;
  if (result.refusal) return publicResult;
  // A person who was delegated the request and declines gives it back: their card is closed here, since the
  // request now has a new holding, and the one who delegated it is delivered it again.
  if (result.returnedTo) {
    await Promise.all([
      closeCard(env, { channelId: input.channelId, spaceId: programs.spaceId, messageId: held.deliveryMessageId, userId: input.userId,
        text: `Given back to ${result.returnedTo.slice(1)}: ${input.text}`,
        nornResolution: { status: "given_back", actorKind: "person", actorLabel: "You", actorId: input.userId,
          delegatedBy: result.returnedTo, text: input.text } }),
      syncStepBranches(env, programs.spaceId, held, result, [input.channelId]),
    ]);
    return publicResult;
  }
  // Settle the card annotation + clear Needs You immediately in parallel with waking the coordinator (and bridging
  // any parked harness questionnaire), instead of making the viewer wait for a second async coordinator pass.
  const otherwise = nornAsking({
    authorMention: null,
    source: held.source,
    askedWithCommand: held.programId.startsWith(NORN_ASK_PREFIX),
  }).otherwise;
  const canonicalReply: Reply = settledReply
    ?? (input.outcome === "answered"
      ? { tag: "Answered", value: { type: "string", value: input.text } }
      : { tag: "Refused", reason: input.text });
  const closeTask = closeCard(env, {
    channelId: input.channelId,
    spaceId: programs.spaceId,
    messageId: held.deliveryMessageId,
    userId: input.userId,
    text: nornOutcomeText(held.holder, canonicalReply, otherwise),
    nornResolution: nornRequestResolution({
      holder: held.holder,
      actorKind: "person",
      actorId: input.userId,
      reply: canonicalReply,
      otherwise,
      source: held.source,
      ...(input.answers ? { formAnswers: input.answers } : {}),
    }),
  }).then(() => true, (error: unknown) => {
    console.warn("Norn person card immediate settlement failed; coordinator will retry", {
      channelId: input.channelId, requestRef: input.requestRef,
      error: error instanceof Error ? error.message : String(error),
    });
    return false;
  });
  const bridgeTask = input.outcome === "answered"
    ? bridgeHarnessAnswerIfNeeded(env, {
        channelId: input.channelId,
        requestRef: input.requestRef,
        source: held.source,
        answerText: input.text,
        explicitAnswers: input.answers,
        principal: { kind: "user", id: input.userId },
      })
    : Promise.resolve();
  const [closed] = await Promise.all([
    closeTask,
    bridgeTask,
    syncStepBranches(env, programs.spaceId, held, result, [input.channelId]),
  ]);
  if (closed) {
    const releaseTask = programs.released({
      requestId, channelId: input.channelId, programId: held.programId, ledgerRequestId: held.ledgerRequestId,
    }).catch(() => undefined);
    if (input.waitUntil) input.waitUntil(releaseTask);
    else await releaseTask;
  }
  return publicResult;
}

/**
 * Bridges a settled Norn request answer back to a parked harness tool call
 * (`AskUserQuestion`, `request_user_input`, ACP `elicitation/create`) by
 * settling the questionnaire annotation and appending the structured answer
 * message the runtime listens for.
 */
async function bridgeHarnessAnswerIfNeeded(env: Env, input: {
  channelId: string;
  requestRef: string;
  source: string;
  answerText: string;
  explicitAnswers?: Record<string, string[]>;
  principal: { kind: "user"; id: string };
}): Promise<void> {
  const presentation = parseNornCardPresentation(input.source);
  const bridge = presentation?.harnessBridge;
  if (!bridge?.requestKey || !bridge.cardMessageId) return;
  const answers = parseNornFormAnswers(input.answerText, presentation?.questions ?? [], input.explicitAnswers);
  await settleQuestionnaireInPlace(env, {
    channelId: input.channelId,
    messageId: bridge.cardMessageId,
    settlement: { state: "answered", answers },
  }).catch(() => undefined);
  const answerMessageId = `norn-harness-answer:${input.requestRef}`.slice(0, 200);
  await dispatchProductMessageAppend(env, input.channelId, {
    commandId: `norn-harness-answer:${input.requestRef}`.slice(0, 200),
    messageId: answerMessageId,
    channelId: input.channelId,
    body: input.answerText,
    principal: input.principal,
    residual: {
      replyToMessageId: bridge.cardMessageId,
      appMetadata: {
        kind: QUESTIONNAIRE_ANSWER_KIND,
        questionnaireMessageId: bridge.cardMessageId,
        ...(bridge.instanceId ? { xmatrixQuestionnaireInstanceId: bridge.instanceId } : {}),
        requestKey: bridge.requestKey,
        answers,
      },
    },
  }).catch((error: unknown) => {
    console.warn("Failed to bridge Norn answer back to harness questionnaire", {
      channelId: input.channelId, requestRef: input.requestRef,
      error: error instanceof Error ? error.message : String(error),
    });
  });
}

/**
 * Registers a harness-originated questionnaire (`xmatrix.questionnaire.v1`) in
 * the unified Norn request ledger so it participates in Needs you, delegation
 * (to people or AI Agents), live AI cursors, and unified Redex card rendering.
 */
export async function registerHarnessQuestionInNorn(env: Env, input: {
  channelId: string;
  cardMessageId: string;
  ownerUserId: string;
  instanceId: string;
  agentName: string;
  harness?: string;
  source?: string;
  requestKey: string;
  questions: readonly NornRequestFormQuestion[];
}): Promise<NornRequestCard | undefined> {
  if (input.questions.length === 0) return undefined;
  const requestId = `norn-harness-start:${input.cardMessageId}`.slice(0, 200);
  const programs = await repository(env, input.channelId, requestId);
  const who = await programs.personMention({ requestId: `${requestId}:who`, userId: input.ownerUserId });
  if (!who) return undefined;
  const harnessBridge = {
    requestKey: input.requestKey,
    ...(input.harness ? { harness: input.harness } : {}),
    ...(input.source ? { source: input.source } : {}),
    cardMessageId: input.cardMessageId,
    instanceId: input.instanceId,
  };
  const built = nornHarnessQuestionSource({ who, questions: input.questions, harnessBridge });
  if ("refusal" in built) return undefined;
  const programId = `${NORN_HARNESS_PREFIX}${input.cardMessageId}`.slice(0, 240);
  const started = await programs.startHarnessQuestion({
    requestId,
    channelId: input.channelId,
    programId,
    authorId: input.instanceId,
    authorityUserId: input.ownerUserId,
    holderUserId: input.ownerUserId,
    cardMessageId: input.cardMessageId,
    source: built.source,
    ledger: nornStartLedger,
  }, nornStep());
  if (!started) return undefined;
  const asking = nornAsking({ authorMention: `@${input.agentName}`, source: built.source, askedWithCommand: true });
  const prompt = nornHarnessQuestionPrompt(input.questions);
  return nornRequestCard({
    verb: "ask",
    holder: who,
    text: prompt,
    about: null,
    context: null,
    options: null,
    by: null,
    delegatedBy: null,
  }, started.requestRef, { kind: "person", userId: input.ownerUserId }, asking);
}

/** Stops a harness-bridged Norn program when its runtime withdraws the question. */
export async function withdrawHarnessQuestionInNorn(env: Env, input: {
  channelId: string;
  cardMessageId: string;
  instanceId: string;
}): Promise<void> {
  const programId = `${NORN_HARNESS_PREFIX}${input.cardMessageId}`.slice(0, 240);
  const requestId = `norn-harness-stop:${input.cardMessageId}`.slice(0, 200);
  const programs = await repository(env, input.channelId, requestId);
  const calledOff = await programs.callOffHarnessQuestion({
    requestId,
    channelId: input.channelId,
    programId,
    instanceId: input.instanceId,
  });
  if (!calledOff) return;
  await programs.advance({ requestId: `${requestId}:step`, channelId: input.channelId, programId }, nornStep());
  await wakeAgentLaunchCoordinator(env, input.channelId, ["norn"]).catch(() => undefined);
}

/**
 * Revises an already-settled Norn question card in place (Phase 3B): updates
 * the card's resolution annotation with `revised: true` + `previousText` for
 * audit provenance, and wakes the original asking Agent so downstream work
 * re-converges to the updated specification.
 */
export async function reopenNornRequest(env: Env, input: {
  channelId: string;
  requestRef: string;
  userId: string;
  answer: string;
  selectedValues?: string[];
  formAnswers?: Record<string, string[]>;
  reason?: string;
}): Promise<{ revised: true; resolution: NornRequestResolution } | undefined> {
  const requestId = `norn-reopen:${input.requestRef}:${crypto.randomUUID()}`;
  const programs = await repository(env, input.channelId, requestId);
  const settled = await programs.settledRequestForReopen({
    requestId,
    channelId: input.channelId,
    requestRef: input.requestRef,
    userId: input.userId,
  });
  if (!settled) return undefined;
  const previousReply = settled.reply as Reply | null | undefined;
  const previousText = previousReply?.tag === "Answered"
    ? (previousReply.value.type === "string" ? previousReply.value.value : nornOutcomeText(settled.holder, previousReply))
    : undefined;
  const actorLabel = (await programs.personMention({ requestId: `${requestId}:actor`, userId: input.userId })) ?? settled.holder;
  const baseResolution = nornRequestResolution({
    holder: actorLabel,
    actorKind: "person",
    actorId: input.userId,
    reply: { tag: "Answered", value: { type: "string", value: input.answer } },
    source: settled.source,
    formAnswers: input.formAnswers,
  });
  const resolution: NornRequestResolution = {
    ...baseResolution,
    ...(input.selectedValues?.length ? { selectedValues: input.selectedValues } : {}),
    revised: true,
    ...(previousText ? { previousText } : {}),
  };
  await recordCommandResult(env, {
    channelId: input.channelId,
    spaceId: programs.spaceId,
    messageId: settled.deliveryMessageId,
    key: "norn-request",
    entry: {
      note: {
        text: `${actorLabel} revised: ${input.answer}`,
        nornResolution: resolution,
      },
    },
  });
  if (settled.authorMention) {
    const revBody = [
      `${settled.authorMention} [xMatrix spec revised] Request \`request:${input.requestRef}\` was revised in place by ${actorLabel}.`,
      ...(previousText ? [`Previous: ${previousText}`] : []),
      `Updated: ${input.answer}`,
      ...(input.reason ? [`Reason: ${input.reason}`] : []),
      "Reconcile downstream work to match the updated decision.",
    ].join("\n");
    await say(env, async () => undefined, {
      channelId: input.channelId,
      messageId: `norn-revise:${input.requestRef}:${Date.now()}`.slice(0, 200),
      authorityUserId: input.userId,
      body: revBody,
    }).catch(() => undefined);
  }
  return { revised: true, resolution };
}

/** A person's card that no longer waits on them, with a line saying why. */
async function closeCard(env: Env, card: { channelId: string; spaceId?: string; messageId: string; userId: string; text: string;
  nornResolution?: NornRequestResolution }): Promise<void> {
  await Promise.all([
    recordCommandResult(env, { channelId: card.channelId, ...(card.spaceId ? { spaceId: card.spaceId } : {}),
      messageId: card.messageId, key: "norn-request",
      entry: { note: { text: card.text, ...(card.nornResolution ? { nornResolution: card.nornResolution } : {}) } } }),
    markCardAnswered(env, card.channelId, card.messageId, card.userId, card.spaceId ? { spaceId: card.spaceId } : undefined),
  ]);
}

/** Who delegates a request: the person it was delivered to, or the Agent Run that holds it, with its owner. */
export type NornDelegator = { kind: "person"; userId: string } | { kind: "run"; runId: string; instanceId: string; ownerUserId: string };

/**
 * The holder of a request delegates it to one participant, who answers it for
 * them (Norn spec §7): a person who can read the conversation, an Agent by its
 * name, whose new Run takes it, or an Instance here by its address. The
 * program does not see it. Returns why it cannot be, or undefined when the
 * caller holds no such open request.
 */
export async function delegateNornRequest(env: Env, input: { channelId: string; requestRef: string; to: string; reason?: string;
  delegator: NornDelegator }): Promise<NornPassResult | undefined> {
  const requestId = `norn-delegate:${input.requestRef}:${crypto.randomUUID()}`;
  const programs = await repository(env, input.channelId, requestId);
  const held = input.delegator.kind === "person"
    ? await programs.personRequest({ requestId, requestRef: input.requestRef, userId: input.delegator.userId })
      .then(row => row && row.channelId === input.channelId ? { programId: row.programId, requestId: row.ledgerRequestId, epoch: row.epoch,
        cardMessageId: row.deliveryMessageId, programChannelId: row.programChannelId, pageId: row.pageId, pageName: row.pageName,
        authorityUserId: row.authorityUserId } : undefined)
    : await programs.heldRequest({ requestId, channelId: input.channelId, requestRef: input.requestRef, runId: input.delegator.runId,
      instanceId: input.delegator.instanceId });
  if (!held) return undefined;
  const scope = { requestId, channelId: input.channelId, programId: held.programId };
  const delegatorUserId = input.delegator.kind === "person" ? input.delegator.userId : input.delegator.ownerUserId;
  const to = input.to.trim();
  let refusal: string | undefined;
  if (!/^@[^\s@:()]{1,80}(?::[1-9]\d{0,8})?$/u.test(to)) refusal = "Name one participant: a person here, an Agent such as @claude, or an Instance here such as @claude:2";
  else if (personHolder(to)) {
    const people = await peopleNamed(programs, { requestId, channelId: input.channelId }, to);
    refusal = people.length !== 1 ? (people.length ? `More than one person here is named ${to}` : `Nobody named ${to} can read this conversation`)
      : input.delegator.kind === "person" && people[0] === input.delegator.userId ? "The request is yours already" : undefined;
  } else if (instanceHolder(to) && !await programs.instanceAt({ ...scope, address: to, delegatorUserId })) {
    refusal = `${to} is not an Instance of yours, or of the program's authority, that takes messages in this conversation`;
  } else if (!instanceHolder(to) && !agentHolder(to)) refusal = `This host cannot deliver a request to ${to}`;
  if (refusal) return { status: "running", refusal };
  // An Agent whose delivery started its Run for this request has nothing left to do here once it delegated it.
  const delegatedAwayInstanceId = input.delegator.kind === "run" && "startedFor" in held && held.startedFor ? input.delegator.instanceId : undefined;
  const result = await programs.delegate({ ...scope, ledgerRequestId: held.requestId, delegatorUserId,
    ...(delegatedAwayInstanceId ? { delegatedAwayInstanceId } : {}) },
    nornStep({ requestId: held.requestId, epoch: held.epoch, delegateTo: to, ...(input.reason ? { reason: input.reason } : {}) }));
  if (!result || result.refusal) return result;
  // The delegator's card no longer waits on them: it says to whom the request went. The delegate is delivered
  // the request as a new holding by the coordinator.
  if (input.delegator.kind === "person" && "cardMessageId" in held) await closeCard(env, { channelId: input.channelId,
    spaceId: programs.spaceId, messageId: held.cardMessageId, userId: input.delegator.userId,
    text: `${NORN_DELEGATED_NOTE}${to.slice(1)}${input.reason ? `: ${input.reason}` : ""}`,
    nornResolution: { status: "delegated", actorKind: "person", actorLabel: "Delegated", actorId: input.delegator.userId,
      delegatedTo: to, ...(input.reason ? { text: input.reason } : {}) } });
  await syncStepBranches(env, programs.spaceId, held, result, [input.channelId]);
  return result;
}

/**
 * The person who delegated a request takes it back while it is open: it is
 * delivered to them again, and what the delegate answers afterwards is not
 * taken. A person who held it for them sees their card closed. Returns
 * undefined when they delegated no such open request.
 */
export async function reclaimNornRequest(env: Env, input: { channelId: string; requestRef: string; userId: string }): Promise<NornPassResult | undefined> {
  const requestId = `norn-reclaim:${input.requestRef}:${crypto.randomUUID()}`;
  const programs = await repository(env, input.channelId, requestId);
  const delegated = await programs.delegatedRequest({ requestId, requestRef: input.requestRef, userId: input.userId });
  if (!delegated || delegated.channelId !== input.channelId) return undefined;
  const result = await programs.advance({ requestId, channelId: input.channelId, programId: delegated.programId },
    nornStep({ requestId: delegated.ledgerRequestId, reclaim: true }));
  if (!result || result.refusal) return result;
  if (delegated.delegate) await closeCard(env, { channelId: input.channelId, spaceId: programs.spaceId,
    messageId: delegated.delegate.cardMessageId,
    userId: delegated.delegate.userId, text: "Taken back by the one who delegated it to you." });
  await syncStepBranches(env, programs.spaceId, delegated, result, [input.channelId]);
  return result;
}

/**
 * An Agent Run asks one question without writing its program. xMatrix writes
 * the program into the Run's conversation and the Run's Instance is its
 * author: the answer comes back to it as the program's result. A person reads
 * the question once, on the card that names the asker and says how it was
 * answered; the program and its end are the asker's to read
 * (`isNornAskProgramMessage`). Returns why the question cannot be asked.
 */
export async function askNornQuestion(env: Env, run: { channelId: string; instanceId: string; ownerUserId: string; agentName: string },
  question: NornQuestion): Promise<{ refusal?: string; messageId?: string; sequence?: number }> {
  const built = nornQuestionSource(question);
  if ("refusal" in built) return built;
  const messageId = `${NORN_ASK_PREFIX}${crypto.randomUUID()}`, requestId = `norn-start:${messageId}`;
  // The name is written without its @: the request's own message tells whoever is asked, once.
  const posted = await say(env, async () => undefined, { channelId: run.channelId, messageId, authorityUserId: run.ownerUserId, quiet: true,
    body: `${run.agentName} asks ${question.who.slice(1)}:\n\n\`\`\`norn run\n${built.source}\n\`\`\`` });
  await (await repository(env, run.channelId, requestId)).start({ requestId, channelId: run.channelId, programId: messageId,
    authorKind: "agent", authorId: run.instanceId, authorityUserId: run.ownerUserId, source: built.source, ledger: nornStartLedger }, nornStep());
  await wakeAgentLaunchCoordinator(env, run.channelId, ["norn"]);
  return { messageId, ...(posted?.sequence !== undefined ? { sequence: posted.sequence } : {}) };
}

/**
 * The Agent Run whose Instance asked a question with a command calls it off.
 * The program written for it stops in this call: the request ends
 * `Cancelled`, whoever holds it is told (a person's card says it is no longer
 * asked), and the asker reads the program's end. Returns undefined when its
 * Instance asked no such open question.
 */
export async function callOffNornQuestion(env: Env, input: { channelId: string; requestRef: string; instanceId: string }): Promise<NornPassResult | undefined> {
  const requestId = `norn-call-off:${input.requestRef}:${crypto.randomUUID()}`;
  const programs = await repository(env, input.channelId, requestId);
  const programId = await programs.callOffQuestion({ requestId, channelId: input.channelId, requestRef: input.requestRef, instanceId: input.instanceId });
  if (!programId) return undefined;
  const result = await programs.advance({ requestId, channelId: input.channelId, programId }, nornStep());
  // The card is closed, the Agent that held the request let go and the end told by the coordinator.
  await wakeAgentLaunchCoordinator(env, input.channelId, ["norn"]);
  return result ?? { status: "failed" };
}

/** The open requests a Run holds and those its Instance's programs wait on. */
export async function openNornRequests(env: Env, input: { channelId: string; runId: string; instanceId: string }) {
  const requestId = `norn-requests:${input.runId}`;
  return (await repository(env, input.channelId, requestId)).openRequests({ requestId, ...input });
}
