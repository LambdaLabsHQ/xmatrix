import { issueAgentInstruction } from "./agent-inbox";
import { connectorEditShouldReplay, hasNornRunLine } from "@xmatrix/core-mbt";
import { publishChannelInvocationsChanged } from "./channel-live-judgment";
import { captureServerErrorDiagnostic } from "./server-error-diagnostic";
import {
  AGENT_QUOTA_RETRY_NOTICE_KIND,
  createInstanceMentions,
  extractCollaboratorDeclarationBlocks,
  filterOperationalMentions,
  hasBirthplaceDeclarationCandidates,
  hasRetiredAgentLaunchMention,
  isAutoLaunchSummonText,
  isAutoSummonCandidateBody,
  isMentionOnlyRejection,
  isXDurableAction,
  LAUNCH_REJECTION_NOTICE_KIND,
  MACHINE_OFFLINE_NOTICE_KIND,
  pageReferencesIn,
  pageShortIdReferencesIn,
  parseAutoLaunchMentions,
  parseConnectorActionCommand,
  parseHarnessCapabilityMentions,
  parseMessageInteraction,
  PREPARATION_REJECTION_MESSAGES,
  preparationRejectionMessage,
  REGISTRATION_PREPARATION_REJECTION_CODES,
  RETIRED_AGENT_CONTROL_NOTICE,
  RETIRED_AGENT_LAUNCH_NOTICE,
  summonMentions,
  type ChannelAttachment,
} from "@xmatrix/protocol";
import { recordCommandResult } from "./command-result";
import { REQUESTER_INSTANCE_KEY } from "./connector-message-delivery";
import { nameDiscussionByFirstMessage } from "./channel-about";
import { scheduleChannelAbout } from "./channel-about-schedule";
import type { ChannelAboutTriggerEvent } from "./channel-about-policy";
import {
  dispatchProductAgentSystemNotice,
  dispatchProductNewConversationStart,
  type ProductAgentMentionAuthorityEnv,
} from "./product-agent-mention-authority-adapter";
import { startNornProgram, syncChannelMessageNornPrograms } from "./norn-programs";
import { dispatchProductMessageAppend } from "./product-message-append";
import { dispatchProductBlockRevisionCommand } from "./product-block-revision-command";
import { connectorForCommand } from "./connectors/registry";
import {
  createChannelCollaboratorReconcilePort,
  reconcileBirthplaceBlockDeleted,
  reconcileBirthplaceSummonEditDelta,
  reconcileInlineCollaboratorBlockDelta,
} from "./channel-collaborators-reconcile";
import type { Env } from "./types";
import { relayCrossChannelReply, type CrossChannelReplyOrigin } from "./product-cross-channel-reply";
import { recordAgentLaunchStage } from "./postgres-observability";
import {
  dispatchRegistrationLaunchesAfterMessage,
  markFirstMessageSummoned,
  messageAskAction,
  wakeRestingInstances,
  type MessageLaunchRejection,
} from "./registration-launch-dispatch";
import { recordAgentLaunchFirstReply } from "./runtime-repository";
import { ControlError, firstMessageSummonId, lostBeforeCommit, PostgresPageRepository } from "@xmatrix/db";
import { AgentLaunchHandoverUnavailable } from "./agent-launch-coordinator-wake";
import { shareLinkOrigins } from "./deployment-origins";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import { guideAgentlessMessage, isOwnWelcomeConversation } from "./index-routes-welcome";
import { attachConversationToPage } from "./product-page-attachment";

export function productMessageControlFinishesBeforeResponse(body: string): boolean {
  const plan = parseMessageInteraction(body);
  return plan.refused === "retired_control_syntax" || plan.refused === "retired_launch_syntax"
    || !!plan.stop || !!plan.interrupt || !!plan.blockRevision
    || plan.controls.length > 0 || plan.collaborators.blocks.length > 0 || plan.launches.length > 0
    || plan.reborn.length > 0 || plan.handoff.length > 0
    || isXDurableAction("x", parseConnectorActionCommand("x", body)?.actionId ?? "");
}

export type ProductMessagePostCommitEnv = ProductAgentMentionAuthorityEnv & Env;

export interface ProductMessagePostCommitInput {
  env: ProductMessagePostCommitEnv;
  channelId: string;
  messageId: string;
  body: string;
  messageKind?: string;
  actorUserId: string;
  senderKind: "user" | "agent" | "system";
  senderId: string;
  senderRunId?: string;
  senderInstanceId?: string;
  committedAt?: string;
  inputVersion?: number;
  attachments?: ChannelAttachment[];
  sequence?: number;
  skipFirstMessageAutoStart?: boolean;
  hasInvocationSelections?: boolean;
  scheduleBackground?: (task: Promise<unknown>) => void;
  replyOrigin?: CrossChannelReplyOrigin;
  workTarget?: { mode: "all_live" | "live" | "resting" | "none"; targetInstanceId: string | null };
  voiceHandoff?: boolean;
  isFinalReply?: boolean;
}

export interface LaunchDatabaseFailure { attempts: number; definite: boolean }
export interface ProductMessagePostCommitResult { refusals: string[] }

export interface ProductMessageEditPostCommitInput {
  env: ProductMessagePostCommitEnv;
  channelId: string;
  messageId: string;
  previousBody: string;
  body: string;
  entityVersion?: number;
  actorUserId: string;
  editedAt?: string;
  launchRejections?: readonly MessageLaunchRejection[];
  wokenInstanceCount?: number;
}

export interface ProductMessageTombstonePostCommitInput {
  readonly env: ProductAgentMentionAuthorityEnv;
  readonly channelId: string;
  readonly messageId: string;
  readonly actorUserId: string;
  readonly committedAt?: string;
}

export const LAUNCH_DATABASE_RETRY_DELAYS_MS = [1_000, 3_000] as const;

export function channelAboutEventForMessage(sequence: number | undefined, isFinalReply?: boolean): ChannelAboutTriggerEvent | undefined {
  if (!Number.isInteger(sequence) || sequence! < 1) return undefined;
  return sequence === 1 ? { kind: "first_message" } : isFinalReply === true ? { kind: "final_turn" } : { kind: "new_message" };
}

export function productMessageWakesRestingInstances(body: string): boolean {
  const plan = parseMessageInteraction(body);
  return !plan.refused && !plan.stop && !plan.interrupt && !plan.blockRevision
    && plan.controls.length === 0 && !plan.collaborators.wholeMessage && plan.launches.length === 0
    && plan.reborn.length === 0 && plan.handoff.length === 0;
}

export async function dispatchRestingInstanceWake(
  input: ProductMessagePostCommitInput & { targetInstanceId?: string },
  wake = wakeRestingInstances,
): Promise<void> {
  await wake(input.env, {
    commandId: `resting-wake:${input.messageId}`.slice(0, 200),
    channelId: input.channelId, sourceMessageId: input.messageId, prompt: input.body, actorUserId: input.actorUserId,
    ...(input.targetInstanceId ? { targetInstanceId: input.targetInstanceId } : {}),
  });
}

function logPostCommitFailure(operation: string, input: Pick<ProductMessagePostCommitInput, "channelId" | "messageId">, error: unknown) {
  captureServerErrorDiagnostic(operation, error, { channelId: input.channelId, messageId: input.messageId });
}

function pushLoggedTask(
  tasks: Promise<unknown>[],
  operation: string,
  input: Pick<ProductMessagePostCommitInput, "channelId" | "messageId">,
  task: Promise<unknown>,
): void {
  tasks.push(task.catch((error) => { logPostCommitFailure(operation, input, error); }));
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function publicErrorCode(error: unknown): string | undefined {
  const code = error && typeof error === "object" ? (error as { code?: unknown }).code : undefined;
  return typeof code === "string" && /^[a-z][a-z0-9_.-]{0,79}$/u.test(code) ? code : undefined;
}

export function unconfirmedLaunchNoticeBody(error: unknown, diagnosticId: string, database?: LaunchDatabaseFailure): string {
  if (database) {
    const tried = `xMatrix tried ${database.attempts} times`;
    return database.definite
      ? `Agent launch failed: the xMatrix database did not respond in time (database_unavailable); ${tried}. `
        + `No Agent was started. Send the summon again. Diagnostic reference: ${diagnosticId}`
      : `Agent launch could not finish: the xMatrix database did not respond in time (database_unavailable); ${tried}. `
        + `Check which summons in this message started before sending it again. Diagnostic reference: ${diagnosticId}`;
  }
  const code = publicErrorCode(error);
  const refusal = error instanceof ControlError && error.status < 500 && code
    && REGISTRATION_PREPARATION_REJECTION_CODES.includes(code) ? PREPARATION_REJECTION_MESSAGES[code] : undefined;
  if (refusal) return `${refusal} (${code}) Diagnostic reference: ${diagnosticId}`;
  return `The launch request could not be confirmed${code ? ` (${code})` : ""}. An Agent may already have been allocated. `
    + `Check this message's launch status before submitting the message again. Diagnostic reference: ${diagnosticId}`;
}

async function recordNornStartRefusal(input: ProductMessagePostCommitInput, refusal: string): Promise<void> {
  await recordCommandResult(input.env as Env, {
    channelId: input.channelId, messageId: input.messageId, key: "norn-start",
    entry: { note: { text: refusal, code: "norn_start_refused" } },
  });
  if (input.senderKind !== "agent" || !input.senderInstanceId) return;
  const wakeId = `norn-start-refused:${input.messageId}${input.committedAt ? `:${input.committedAt}` : ""}`.slice(0, 200);
  await issueAgentInstruction(input.env as Env, {
    actorUserId: input.actorUserId, channelId: input.channelId, key: wakeId, sourceBlockId: input.messageId, body: refusal,
    metadata: {
      xmatrixProvenance: "system_fact", xmatrixSystemNotice: true, [REQUESTER_INSTANCE_KEY]: input.senderInstanceId,
      xmatrixNornEndWake: { version: 1, sourceMessageId: input.messageId, kind: "start_refused" },
    },
  });
}

function linkPageReferences(
  env: ProductMessagePostCommitEnv, channelId: string, actorUserId: string, pageIds: string[], shortPageIds: string[],
): Promise<unknown> {
  return new PostgresPageRepository(createPostgresAuthorityDatabase(env, {
    applicationName: "xmatrix-page-references", statementTimeoutMs: 5_000, transactionTimeoutMs: 10_000, lockTimeoutMs: 2_000,
  })).linkReferences({
    requestId: crypto.randomUUID(), conversationId: channelId, principal: { kind: "user", id: actorUserId }, pageIds, shortPageIds,
  });
}

function collaboratorReconcilePort(env: ProductAgentMentionAuthorityEnv, channelId: string, actorUserId: string, requestId: string) {
  return createChannelCollaboratorReconcilePort({ env: env as Env, channelId, actorUserId, requestId });
}

export async function startNewConversation(
  input: Pick<ProductMessagePostCommitInput, "env" | "channelId" | "messageId" | "body" | "actorUserId" | "senderKind" | "scheduleBackground" | "inputVersion">,
  guide: typeof guideAgentlessMessage = guideAgentlessMessage,
): Promise<void> {
  const { harness, declaration, refused } = await dispatchProductNewConversationStart({
    env: input.env, channelId: input.channelId, messageId: input.messageId, body: input.body,
    actorUserId: input.actorUserId, authorKind: input.senderKind === "agent" ? "agent" : "user", inputVersion: input.inputVersion ?? 1,
  });
  if (harness) {
    await summonFirstMessageHarness({
      env: input.env, channelId: input.channelId, messageId: input.messageId, actorUserId: input.actorUserId,
      harness, ...(declaration ? { declaration } : {}), ...(input.scheduleBackground ? { scheduleBackground: input.scheduleBackground } : {}),
    });
  } else if (refused === "registration_not_found" && input.senderKind === "user") {
    await guide(input.env, input);
  }
}

export async function summonFirstMessageHarness(
  input: {
    env: ProductMessagePostCommitEnv; channelId: string; messageId: string; actorUserId: string;
    harness: string; declaration?: string; scheduleBackground?: (task: Promise<unknown>) => void;
  },
  dependencies: {
    append: typeof dispatchProductMessageAppend; postCommit: typeof dispatchProductMessagePostCommit; summoned: typeof markFirstMessageSummoned;
  } = { append: dispatchProductMessageAppend, postCommit: dispatchProductMessagePostCommit, summoned: markFirstMessageSummoned },
): Promise<void> {
  const body = input.declaration?.trim() || `@${input.harness}`;
  const messageId = firstMessageSummonId(input.messageId);
  const appendCommand: Record<string, unknown> = {
    commandId: `first-message-summon:${input.messageId}`.slice(0, 200),
    messageId, channelId: input.channelId, body, principal: { kind: "user", id: input.actorUserId },
    launch: true, afterMessageId: input.messageId,
  };
  const response = input.scheduleBackground
    ? await dependencies.append(input.env, input.channelId, appendCommand, { scheduleBackground: input.scheduleBackground })
    : await dependencies.append(input.env, input.channelId, appendCommand);
  if (!response.ok) throw new Error(`First message summon append failed (${response.status})`);
  await dependencies.postCommit({
    env: input.env, channelId: input.channelId, messageId, body, actorUserId: input.actorUserId,
    senderKind: "user", senderId: input.actorUserId, committedAt: new Date().toISOString(),
    ...(input.scheduleBackground ? { scheduleBackground: input.scheduleBackground } : {}),
  });
  await dependencies.summoned(input.env, { channelId: input.channelId, messageId: input.messageId });
}

export async function publishLaunchRejectionNotices(
  input: Pick<ProductMessagePostCommitInput, "env" | "channelId" | "messageId" | "body" | "actorUserId" | "senderKind">,
  rejected: readonly MessageLaunchRejection[] | undefined,
  agentlessGuide: typeof guideAgentlessMessage = guideAgentlessMessage,
  notice = dispatchProductAgentSystemNotice,
): Promise<void> {
  if (!rejected?.length) return;
  const agentless = input.senderKind === "user" && rejected.some((item) => item.code === "registration_not_found")
    && await agentlessGuide(input.env, {
      channelId: input.channelId, messageId: input.messageId, body: input.body, actorUserId: input.actorUserId, summon: true,
    });
  const notices = new Map<string, { body: string; metadata?: Record<string, unknown> }>();
  for (const item of rejected) {
    if (isMentionOnlyRejection(item.code) || (agentless && item.code === "registration_not_found")) continue;
    const known = REGISTRATION_PREPARATION_REJECTION_CODES.includes(item.code);
    const code = known ? item.code : "registration_launch_rejected";
    const offline = code === "registration_daemon_offline" && item.offline?.length ? item.offline : undefined;
    const detail = offline ?? (code === "registration_machine_unavailable" ? item.machineAgents : undefined)
      ?? (code === "registration_quota_exhausted" ? item.quotaExhausted : undefined) ?? item.tooOld;
    const reason = known ? preparationRejectionMessage(code, detail) ?? PREPARATION_REJECTION_MESSAGES[code]
      : PREPARATION_REJECTION_MESSAGES.registration_launch_rejected;
    const body = `Agent launch failed: ${reason} (${code})`;
    const noticeBody = item.quotaRetryId ? `${body}\n\n${item.sourceMention}\nRequest ${(item.selectionIndex ?? 0) + 1}` : body;
    const key = JSON.stringify([noticeBody, item.sourceMention]);
    const target = item.sourceMention ? { sourceMention: item.sourceMention } : {};
    const metadata = item.quotaRetryId
      ? { kind: AGENT_QUOTA_RETRY_NOTICE_KIND, xmatrixQuotaRetryId: item.quotaRetryId, ...target }
      : offline ? { kind: MACHINE_OFFLINE_NOTICE_KIND, offline, ...target }
      : code === "registration_daemon_offline" || code === "registration_quota_exhausted" ? undefined
      : { kind: LAUNCH_REJECTION_NOTICE_KIND, code, ...target };
    if (!notices.has(key)) notices.set(key, { body: noticeBody, metadata });
  }
  const issued = new Set<string>();
  for (const { body, metadata } of notices.values()) {
    const disambiguate = issued.has(body) ? metadata?.sourceMention : undefined;
    issued.add(body);
    await notice({
      ...input, sourceMessageId: input.messageId, body,
      ...(typeof disambiguate === "string" ? { receiptTarget: disambiguate } : {}),
      ...(input.senderKind !== "system" ? { replyToMessageId: input.messageId } : {}),
      ...(metadata ? { metadata } : {}),
    }).catch((error) => {
      logPostCommitFailure("post_commit.launch_rejection_notice", input, error);
      throw new AgentLaunchHandoverUnavailable();
    });
  }
}

export async function dispatchProductMessageLaunches(
  input: ProductMessagePostCommitInput,
  dispatch: {
    registration: typeof dispatchRegistrationLaunchesAfterMessage;
    newConversation?: (input: ProductMessagePostCommitInput) => Promise<unknown>;
    agentless?: typeof guideAgentlessMessage;
    welcome?: typeof isOwnWelcomeConversation;
    sleep?: (ms: number) => Promise<void>;
  } = { registration: dispatchRegistrationLaunchesAfterMessage },
  notice = dispatchProductAgentSystemNotice,
): Promise<boolean> {
  const interaction = parseMessageInteraction(input.body);
  if (interaction.stop || interaction.interrupt || interaction.blockRevision || interaction.controls.length
    || interaction.collaborators.wholeMessage || interaction.refused === "message_too_long"
    || interaction.refused === "retired_control_syntax") return false;
  const lifecycleRanges = [...interaction.reborn, ...interaction.handoff];
  const remainingInstanceMentions = filterOperationalMentions(input.body, createInstanceMentions(input.body))
    .filter((m) => !lifecycleRanges.some((r) => m.start >= r.start && m.start < r.end));
  if (lifecycleRanges.length && !interaction.launches.length && !remainingInstanceMentions.length) return false;
  if (hasRetiredAgentLaunchMention(input.body)) {
    await notice({ ...input, sourceMessageId: input.messageId, body: RETIRED_AGENT_LAUNCH_NOTICE });
    return true;
  }
  const directMention = filterOperationalMentions(input.body, parseHarnessCapabilityMentions(input.body)).length > 0
    || parseAutoLaunchMentions(input.body).some((m) => isAutoLaunchSummonText(m.text))
    || filterOperationalMentions(input.body, createInstanceMentions(input.body)).length > 0;
  if (!directMention && input.senderKind !== "user" && input.sequence !== 1) return false;

  const committedMs = Date.parse(input.committedAt || "");
  if (!lifecycleRanges.length && Number.isFinite(committedMs)) {
    recordAgentLaunchStage({ env: input.env, stage: "message_commit_to_interpret", outcome: "ok", durationMs: Math.max(0, Date.now() - committedMs) });
  }
  let attempts = 0;
  let allLostBeforeCommit = true;
  const registration = async (): Promise<Awaited<ReturnType<typeof dispatch.registration>>> => {
    for (;;) {
      attempts++;
      try {
        return await dispatch.registration(input);
      } catch (error) {
        const lost = lostBeforeCommit(error);
        allLostBeforeCommit &&= lost;
        const delay = LAUNCH_DATABASE_RETRY_DELAYS_MS[attempts - 1];
        if (!lost || delay === undefined) throw error;
        console.warn("Registration launch dispatch lost its database connection; retrying", {
          attempt: attempts, delayMs: delay, errorClass: error instanceof Error ? error.name : typeof error,
        });
        await (dispatch.sleep ?? sleep)(delay);
      }
    }
  };
  try {
    let selectionCount = 0;
    let rejected: readonly MessageLaunchRejection[] | undefined;
    if (directMention || input.hasInvocationSelections !== false) {
      ({ selectionCount, rejected } = await registration());
      await publishLaunchRejectionNotices(input, rejected, dispatch.agentless ?? guideAgentlessMessage, notice);
    }
    if (selectionCount > 0 || directMention || input.voiceHandoff) return selectionCount > 0;
    const isWelcome = input.sequence !== 1 && input.senderKind === "user" && !connectorForCommand(input.body)
      && await (dispatch.welcome ?? isOwnWelcomeConversation)(input.channelId, input.actorUserId);
    if (isWelcome) {
      await (dispatch.agentless ?? guideAgentlessMessage)(input.env, {
        channelId: input.channelId, messageId: input.messageId, body: input.body, actorUserId: input.actorUserId,
      });
    } else if (!input.skipFirstMessageAutoStart && (input.sequence === undefined || input.sequence <= 5)
      && (!input.workTarget || input.workTarget.mode === "none") && isAutoSummonCandidateBody(input.body)) {
      await (dispatch.newConversation ?? startNewConversation)(input);
    }
    if (input.senderKind === "user" && !connectorForCommand(input.body)) await messageAskAction(input);
    return false;
  } catch (error) {
    if (error instanceof AgentLaunchHandoverUnavailable) throw error;
    if (error instanceof ControlError && (error.code === "invocation_selection_stale" || error.code === "invocation_source_unavailable")) {
      console.warn("Registration launch dispatch skipped because invocation source changed", {
        channelId: input.channelId, messageId: input.messageId, code: error.code,
      });
      return false;
    }
    if (!directMention) {
      logPostCommitFailure("post_commit.launch_dispatch", input, error);
      return false;
    }
    const diagnostic = captureServerErrorDiagnostic("launch.dispatch.registration", error, { channelId: input.channelId, messageId: input.messageId });
    const database = allLostBeforeCommit && lostBeforeCommit(error)
      ? { attempts, definite: interaction.launches.length <= 1 && remainingInstanceMentions.length === 0 } : undefined;
    await notice({ ...input, sourceMessageId: input.messageId, body: unconfirmedLaunchNoticeBody(error, diagnostic.diagnosticId, database) })
      .catch((failure) => logPostCommitFailure("post_commit.launch_failure_notice", input, failure));
    return true;
  }
}

function scheduleRestingWake(tasks: Promise<unknown>[], input: ProductMessagePostCommitInput) {
  if (!productMessageWakesRestingInstances(input.body)) return;
  if (!input.workTarget || input.workTarget.mode === "all_live") {
    pushLoggedTask(tasks, "post_commit.resting_wake", input, dispatchRestingInstanceWake(input));
  } else if (input.workTarget.mode === "resting" && input.workTarget.targetInstanceId) {
    pushLoggedTask(tasks, "post_commit.resting_wake", input, dispatchRestingInstanceWake({ ...input, targetInstanceId: input.workTarget.targetInstanceId }));
  }
}

export async function dispatchProductMessagePostCommit(input: ProductMessagePostCommitInput): Promise<ProductMessagePostCommitResult> {
  const refusals: string[] = [];
  const tasks: Promise<unknown>[] = [];
  if (input.voiceHandoff) {
    scheduleRestingWake(tasks, input);
    await dispatchProductMessageLaunches(input);
    await Promise.all(tasks);
    return { refusals };
  }
  if (input.messageKind && input.messageKind !== "xmatrix.message.text") return { refusals };

  const sideTasks: Promise<unknown>[] = [];
  const interaction = parseMessageInteraction(input.body);
  if (input.senderKind === "agent" && input.senderRunId) {
    const started = performance.now();
    sideTasks.push(recordAgentLaunchFirstReply(input.env, {
      requestId: crypto.randomUUID(), channelId: input.channelId, runId: input.senderRunId, actorUserId: input.actorUserId, at: new Date().toISOString(),
    }).then(async (result) => {
      if (result.recorded === true) {
        recordAgentLaunchStage({
          env: input.env, stage: "first_reply_append", outcome: "ok",
          durationMs: Number(result.launchAgeMs ?? performance.now() - started),
        });
      }
      await publishChannelInvocationsChanged(input.env, input.channelId);
    }).catch((error) => {
      recordAgentLaunchStage({ env: input.env, stage: "first_reply_append", outcome: "error", durationMs: performance.now() - started });
      logPostCommitFailure("post_commit.first_reply", input, error);
    }));
  }

  const allowedShareOrigins = shareLinkOrigins(input.env);
  const pageReferences = pageReferencesIn(input.body);
  const shortPageReferences = pageShortIdReferencesIn(input.body, { allowedOrigins: allowedShareOrigins });
  if (pageReferences.length > 0 || shortPageReferences.length > 0) {
    pushLoggedTask(
      sideTasks, "post_commit.page_references", input,
      linkPageReferences(input.env, input.channelId, input.actorUserId, pageReferences, shortPageReferences),
    );
  } else if (input.senderKind === "user" && input.sequence !== undefined && input.sequence <= 3) {
    pushLoggedTask(sideTasks, "post_commit.page_attachment", input, attachConversationToPage({
      env: input.env, conversationId: input.channelId, body: input.body, actorUserId: input.actorUserId,
    }));
  }
  if (input.replyOrigin) {
    pushLoggedTask(tasks, "post_commit.cross_channel_reply", input, relayCrossChannelReply({
      env: input.env, origin: input.replyOrigin, channelId: input.channelId, messageId: input.messageId, body: input.body,
    }));
  }
  const connector = input.senderKind === "system" || interaction.blockRevision ? undefined : connectorForCommand(input.body);
  if (connector?.commands) {
    pushLoggedTask(tasks, `post_commit.connector.${connector.id}`, input, connector.commands.run({
      ...input, senderKind: input.senderKind === "agent" ? "agent" : "user",
      senderId: input.senderKind === "agent" ? input.senderInstanceId : input.senderId,
    }));
  }
  if (interaction.blockRevision) {
    pushLoggedTask(tasks, "post_commit.block_revision_command", input, dispatchProductBlockRevisionCommand({
      env: input.env, channelId: input.channelId, messageId: input.messageId, actorUserId: input.actorUserId,
      senderKind: input.senderKind, senderId: input.senderId,
      ...(input.senderInstanceId ? { senderInstanceId: input.senderInstanceId } : {}), command: interaction.blockRevision,
    }));
  }
  if (hasNornRunLine(input.body)) {
    pushLoggedTask(tasks, "post_commit.norn_refusal_notice", input, startNornProgram(input).catch((error): { refusal: string } => {
      logPostCommitFailure("post_commit.norn_start", input, error);
      return { refusal: "The program could not be started. Send it again." };
    }).then((started) => started?.refusal ? recordNornStartRefusal(input, started.refusal) : undefined));
  }
  const aboutEvent = channelAboutEventForMessage(input.sequence, input.isFinalReply);
  if (aboutEvent) {
    const named = input.sequence === 1
      ? nameDiscussionByFirstMessage(input.env, input).catch((error) => logPostCommitFailure("post_commit.discussion_name", input, error))
      : Promise.resolve();
    pushLoggedTask(sideTasks, "post_commit.channel_about_schedule", input,
      named.then(() => scheduleChannelAbout(input.env, { channelId: input.channelId, event: aboutEvent })));
  }
  if (interaction.refused === "retired_control_syntax") {
    refusals.push(RETIRED_AGENT_CONTROL_NOTICE);
    pushLoggedTask(tasks, "post_commit.retired_control_notice", input, dispatchProductAgentSystemNotice({
      ...input, sourceMessageId: input.messageId, body: RETIRED_AGENT_CONTROL_NOTICE,
      ...(input.senderKind !== "system" ? { replyToMessageId: input.messageId } : {}),
    }));
  }
  scheduleRestingWake(tasks, input);
  if (input.senderKind === "user" && input.actorUserId && extractCollaboratorDeclarationBlocks(input.body).length > 0) {
    pushLoggedTask(tasks, "post_commit.inline_collaborators", input, reconcileInlineCollaboratorBlockDelta({
      previousBody: "", body: input.body, port: collaboratorReconcilePort(input.env, input.channelId, input.actorUserId, `msg:${input.messageId}`),
    }));
  }
  await dispatchProductMessageLaunches(input);
  if (input.scheduleBackground) {
    try { input.scheduleBackground(Promise.all(sideTasks)); } catch { tasks.push(...sideTasks); }
  } else {
    tasks.push(...sideTasks);
  }
  await Promise.all(tasks);
  return { refusals };
}

export async function dispatchProductMessageEditPostCommit(input: ProductMessageEditPostCommitInput): Promise<void> {
  const prevInteraction = parseMessageInteraction(input.previousBody);
  const nextInteraction = parseMessageInteraction(input.body);
  const baseInput: ProductMessagePostCommitInput = {
    env: input.env, channelId: input.channelId, messageId: input.messageId, body: input.body,
    actorUserId: input.actorUserId, senderKind: "user", senderId: input.actorUserId,
    ...(input.editedAt ? { committedAt: input.editedAt } : {}),
  };
  const tasks: Promise<unknown>[] = [];
  if (input.launchRejections?.length) {
    pushLoggedTask(tasks, "edit_post_commit.launch_rejection_notice", baseInput, publishLaunchRejectionNotices(baseInput, input.launchRejections));
  }
  const nextConnector = nextInteraction.blockRevision ? undefined : connectorForCommand(input.body);
  const prevConnector = prevInteraction.blockRevision ? undefined : connectorForCommand(input.previousBody);
  if (connectorEditShouldReplay(Boolean(prevConnector), Boolean(nextConnector?.commands)) && nextConnector?.commands) {
    pushLoggedTask(tasks, `edit_post_commit.connector.${nextConnector.id}`, baseInput,
      nextConnector.commands.run({ ...baseInput, senderKind: "user", senderId: input.actorUserId }));
  }
  if (extractCollaboratorDeclarationBlocks(input.previousBody).length > 0 || extractCollaboratorDeclarationBlocks(input.body).length > 0) {
    pushLoggedTask(tasks, "edit_post_commit.inline_collaborators", baseInput, reconcileInlineCollaboratorBlockDelta({
      previousBody: input.previousBody, body: input.body,
      port: collaboratorReconcilePort(input.env, input.channelId, input.actorUserId, `edit:${input.messageId}:${input.editedAt || ""}`),
    }));
  }
  if (hasBirthplaceDeclarationCandidates(input.previousBody)) {
    pushLoggedTask(tasks, "edit_post_commit.birthplace_summon", baseInput, reconcileBirthplaceSummonEditDelta({
      sourceMessageId: input.messageId, previousBody: input.previousBody, body: input.body,
      port: collaboratorReconcilePort(input.env, input.channelId, input.actorUserId, `birthplace-edit:${input.messageId}:${input.editedAt || ""}`),
    }));
  }
  const allowedShareOrigins = shareLinkOrigins(input.env);
  const prevPageRefs = new Set(pageReferencesIn(input.previousBody));
  const addedPageRefs = pageReferencesIn(input.body).filter((id) => !prevPageRefs.has(id));
  const prevShortRefs = new Set(pageShortIdReferencesIn(input.previousBody, { allowedOrigins: allowedShareOrigins }));
  const addedShortRefs = pageShortIdReferencesIn(input.body, { allowedOrigins: allowedShareOrigins }).filter((id) => !prevShortRefs.has(id));
  if (addedPageRefs.length > 0 || addedShortRefs.length > 0) {
    pushLoggedTask(tasks, "edit_post_commit.page_references", baseInput,
      linkPageReferences(input.env, input.channelId, input.actorUserId, addedPageRefs, addedShortRefs));
  }
  if (hasNornRunLine(input.body) || hasNornRunLine(input.previousBody)) {
    pushLoggedTask(tasks, "edit_post_commit.norn_refusal_notice", baseInput,
      syncChannelMessageNornPrograms({ ...baseInput, previousBody: input.previousBody }).catch((error): { refusal: string } => {
        logPostCommitFailure("edit_post_commit.norn_sync", baseInput, error);
        return { refusal: "The program could not be updated. Save the edit again." };
      }).then((synced) => {
        if (synced?.refusal) return recordNornStartRefusal(baseInput, synced.refusal);
        if (synced !== undefined) {
          return recordCommandResult(baseInput.env as Env, {
            channelId: baseInput.channelId, messageId: baseInput.messageId, key: "norn-start",
            entry: { note: { text: "", code: "norn_start_refused", cleared: true } },
          });
        }
      }));
  }
  if (nextInteraction.refused === "retired_control_syntax" && prevInteraction.refused !== "retired_control_syntax") {
    pushLoggedTask(tasks, "edit_post_commit.retired_control_notice", baseInput, dispatchProductAgentSystemNotice({
      ...baseInput, sourceMessageId: input.messageId, body: RETIRED_AGENT_CONTROL_NOTICE, replyToMessageId: input.messageId,
    }));
  }
  if (!input.launchRejections?.length && (input.wokenInstanceCount ?? 0) === 0
    && summonMentions(input.body).length === 0 && isAutoSummonCandidateBody(input.body)) {
    pushLoggedTask(tasks, "edit_post_commit.auto_summon", baseInput, startNewConversation({
      inputVersion: input.entityVersion, env: input.env, channelId: input.channelId,
      messageId: input.messageId, body: input.body, actorUserId: input.actorUserId, senderKind: "user",
    }));
  }
  if (tasks.length > 0) await Promise.all(tasks);
}

export async function dispatchProductMessageTombstonePostCommit(input: ProductMessageTombstonePostCommitInput): Promise<void> {
  if (!input.actorUserId || !input.messageId) return;
  await reconcileBirthplaceBlockDeleted({
    sourceMessageId: input.messageId,
    port: collaboratorReconcilePort(input.env, input.channelId, input.actorUserId, `birthplace-delete:${input.messageId}:${input.committedAt || ""}`),
    isHumanAuthor: true,
  }).catch((error) => {
    captureServerErrorDiagnostic("tombstone_post_commit.birthplace_stop", error, {
      channelId: input.channelId, messageId: input.messageId, actorUserId: input.actorUserId,
    });
  });
}

export async function scheduleBestEffortPostCommit(
  ctx: { readonly executionCtx?: { waitUntil?: (promise: Promise<unknown>) => void } },
  task: Promise<unknown>,
): Promise<void> {
  const safeTask = task.catch(() => undefined);
  let scheduled = false;
  try {
    if (typeof ctx.executionCtx?.waitUntil === "function") {
      ctx.executionCtx.waitUntil(safeTask);
      scheduled = true;
    }
  } catch { /* executionCtx unavailable in unit tests */ }
  if (!scheduled) await safeTask;
}
