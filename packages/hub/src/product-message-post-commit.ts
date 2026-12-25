import * as mbt from "#mbt/connectors_and_product_core";
import { connectorEditShouldReplay, hasNornRunLine } from "@xmatrix/core-mbt";
import { ControlError, firstMessageSummonId, lostBeforeCommit, PostgresPageRepository } from "@xmatrix/db";
import {
  AGENT_QUOTA_RETRY_NOTICE_KIND, createInstanceMentions, extractCollaboratorDeclarationBlocks,
  filterOperationalMentions, hasBirthplaceDeclarationCandidates, hasRetiredAgentLaunchMention,
  isAutoLaunchSummonText, isAutoSummonCandidateBody, isMentionOnlyRejection, isXDurableAction,
  LAUNCH_REJECTION_NOTICE_KIND, MACHINE_OFFLINE_NOTICE_KIND, pageReferencesIn, pageShortIdReferencesIn,
  parseAutoLaunchMentions, parseConnectorActionCommand, parseHarnessCapabilityMentions, parseMessageInteraction,
  PREPARATION_REJECTION_MESSAGES, preparationRejectionMessage, REGISTRATION_PREPARATION_REJECTION_CODES,
  RETIRED_AGENT_CONTROL_NOTICE, RETIRED_AGENT_LAUNCH_NOTICE, summonMentions, type ChannelAttachment,
} from "@xmatrix/protocol";
import { issueAgentInstruction } from "./agent-inbox";
import { AgentLaunchHandoverUnavailable } from "./agent-launch-coordinator-wake";
import { nameDiscussionByFirstMessage } from "./channel-about";
import type { ChannelAboutTriggerEvent } from "./channel-about-policy";
import { scheduleChannelAbout } from "./channel-about-schedule";
import {
  createChannelCollaboratorReconcilePort, reconcileBirthplaceBlockDeleted,
  reconcileBirthplaceSummonEditDelta, reconcileInlineCollaboratorBlockDelta,
} from "./channel-collaborators-reconcile";
import { publishChannelInvocationsChanged } from "./channel-live-judgment";
import { recordCommandResult } from "./command-result";
import { REQUESTER_INSTANCE_KEY } from "./connector-message-delivery";
import { connectorForCommand } from "./connectors/registry";
import { shareLinkOrigins } from "./deployment-origins";
import { guideAgentlessMessage, isOwnWelcomeConversation } from "./index-routes-welcome";
import { shieldJson, shieldText, unshieldValue } from "./mbt-json";
import { startNornProgram, syncChannelMessageNornPrograms } from "./norn-programs";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import { recordAgentLaunchStage } from "./postgres-observability";
import {
  dispatchProductAgentSystemNotice, dispatchProductNewConversationStart,
  type ProductAgentMentionAuthorityEnv,
} from "./product-agent-mention-authority-adapter";
import { dispatchProductBlockRevisionCommand } from "./product-block-revision-command";
import { relayCrossChannelReply, type CrossChannelReplyOrigin } from "./product-cross-channel-reply";
import { dispatchProductMessageAppend } from "./product-message-append";
import { attachConversationToPage } from "./product-page-attachment";
import {
  dispatchRegistrationLaunchesAfterMessage, markFirstMessageSummoned, messageAskAction,
  wakeRestingInstances, type MessageLaunchRejection,
} from "./registration-launch-dispatch";
import { reconcileMessageSummonsAfterAppend } from "./message-summon-reconcile";
import { recordAgentLaunchFirstReply } from "./runtime-repository";
import { captureServerErrorDiagnostic } from "./server-error-diagnostic";
import type { Env } from "./types";

export const LAUNCH_DATABASE_RETRY_DELAYS_MS = [1_000, 3_000] as const;
export type ProductMessagePostCommitEnv = ProductAgentMentionAuthorityEnv & Env;
export interface LaunchDatabaseFailure { attempts: number; definite: boolean }
export interface ProductMessagePostCommitResult { refusals: string[] }
export interface ProductMessagePostCommitInput {
  env: ProductMessagePostCommitEnv; channelId: string; messageId: string; body: string; messageKind?: string;
  actorUserId: string; senderKind: "user" | "agent" | "system"; senderId: string; senderRunId?: string;
  senderInstanceId?: string; committedAt?: string; inputVersion?: number; attachments?: ChannelAttachment[];
  sequence?: number; skipFirstMessageAutoStart?: boolean; hasInvocationSelections?: boolean;
  scheduleBackground?: (task: Promise<unknown>) => void; replyOrigin?: CrossChannelReplyOrigin;
  workTarget?: { mode: "all_live" | "live" | "resting" | "none"; targetInstanceId: string | null };
  voiceHandoff?: boolean; isFinalReply?: boolean;
}
export interface ProductMessageEditPostCommitInput {
  env: ProductMessagePostCommitEnv; channelId: string; messageId: string; previousBody: string; body: string;
  entityVersion?: number; actorUserId: string; editedAt?: string;
  launchRejections?: readonly MessageLaunchRejection[]; wokenInstanceCount?: number;
}
export interface ProductMessageTombstonePostCommitInput {
  readonly env: ProductAgentMentionAuthorityEnv; readonly channelId: string;
  readonly messageId: string; readonly actorUserId: string; readonly committedAt?: string;
}

const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
const logFail = (op: string, input: { channelId: string; messageId: string }, error: unknown) =>
  captureServerErrorDiagnostic(op, error, { channelId: input.channelId, messageId: input.messageId });
const pageRefRepo = (env: ProductMessagePostCommitEnv) => new PostgresPageRepository(createPostgresAuthorityDatabase(env, {
  applicationName: "xmatrix-page-references", statementTimeoutMs: 5_000, transactionTimeoutMs: 10_000, lockTimeoutMs: 2_000,
}));

export function productMessageControlFinishesBeforeResponse(body: string): boolean {
  const plan = parseMessageInteraction(body);
  return mbt.postCommitControlFinishesBeforeResponse(
    plan.refused ?? "", Boolean(plan.stop), Boolean(plan.interrupt), Boolean(plan.blockRevision),
    plan.controls.length, plan.collaborators.blocks.length, plan.launches.length,
    plan.reborn.length, plan.handoff.length, isXDurableAction("x", parseConnectorActionCommand("x", body)?.actionId ?? ""),
  );
}

export function channelAboutEventForMessage(sequence: number | undefined, isFinalReply?: boolean): ChannelAboutTriggerEvent | undefined {
  const kind = mbt.postCommitChannelAboutEvent(sequence !== undefined, sequence ?? 0, isFinalReply === true);
  return kind ? { kind: kind as ChannelAboutTriggerEvent["kind"] } : undefined;
}

export function productMessageWakesRestingInstances(body: string): boolean {
  const plan = parseMessageInteraction(body);
  return mbt.postCommitWakesRestingInstances(
    Boolean(plan.refused), Boolean(plan.stop), Boolean(plan.interrupt), Boolean(plan.blockRevision),
    plan.controls.length, Boolean(plan.collaborators.wholeMessage), plan.launches.length, plan.reborn.length, plan.handoff.length,
  );
}

export async function dispatchRestingInstanceWake(input: ProductMessagePostCommitInput & { targetInstanceId?: string }, wake = wakeRestingInstances): Promise<void> {
  await wake(input.env, {
    commandId: `resting-wake:${input.messageId}`.slice(0, 200), channelId: input.channelId,
    sourceMessageId: input.messageId, prompt: input.body, actorUserId: input.actorUserId,
    ...(input.targetInstanceId ? { targetInstanceId: input.targetInstanceId } : {}),
  });
}

export function unconfirmedLaunchNoticeBody(error: unknown, diagnosticId: string, database?: LaunchDatabaseFailure): string {
  const rawCode = error && typeof error === "object" && typeof (error as { code?: unknown }).code === "string" ? (error as { code: string }).code : "";
  const code = mbt.postCommitPublicErrorCode(rawCode);
  const refusal = error instanceof ControlError && error.status < 500 && code && REGISTRATION_PREPARATION_REJECTION_CODES.includes(code)
    ? PREPARATION_REJECTION_MESSAGES[code] : undefined;
  return mbt.postCommitUnconfirmedLaunchNotice(diagnosticId, Boolean(database), database?.attempts ?? 0, Boolean(database?.definite), Boolean(refusal), refusal ?? "", rawCode);
}

async function recordNornStartRefusal(input: ProductMessagePostCommitInput, refusal: string): Promise<void> {
  await recordCommandResult(input.env as Env, { channelId: input.channelId, messageId: input.messageId, key: "norn-start", entry: { note: { text: refusal, code: "norn_start_refused" } } });
  const plan = JSON.parse(mbt.postCommitBuildNornRefusalWakeJson(input.messageId, input.committedAt ?? "", input.senderKind, input.senderInstanceId ?? "", REQUESTER_INSTANCE_KEY)) as { wake: boolean; key?: string; metadata?: Record<string, unknown> };
  if (plan.wake) await issueAgentInstruction(input.env as Env, { actorUserId: input.actorUserId, channelId: input.channelId, key: plan.key!, sourceBlockId: input.messageId, body: refusal, metadata: plan.metadata! });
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
    await summonFirstMessageHarness({ env: input.env, channelId: input.channelId, messageId: input.messageId, actorUserId: input.actorUserId, harness, ...(declaration ? { declaration } : {}), ...(input.scheduleBackground ? { scheduleBackground: input.scheduleBackground } : {}) });
  } else if (refused === "registration_not_found" && input.senderKind === "user") await guide(input.env, input);
}

export async function summonFirstMessageHarness(
  input: { env: ProductMessagePostCommitEnv; channelId: string; messageId: string; actorUserId: string; harness: string; declaration?: string; scheduleBackground?: (task: Promise<unknown>) => void },
  dependencies: { append: typeof dispatchProductMessageAppend; postCommit: typeof dispatchProductMessagePostCommit; summoned: typeof markFirstMessageSummoned } =
    { append: dispatchProductMessageAppend, postCommit: dispatchProductMessagePostCommit, summoned: markFirstMessageSummoned },
): Promise<void> {
  const messageId = firstMessageSummonId(input.messageId), sDecl = shieldText(input.declaration ?? "");
  const built = unshieldValue(JSON.parse(mbt.postCommitBuildFirstSummonCmdJson(input.channelId, input.messageId, messageId, input.actorUserId, input.harness, sDecl.text)) as { body: string; command: Record<string, unknown> }, sDecl.shielded);
  const response = input.scheduleBackground ? await dependencies.append(input.env, input.channelId, built.command, { scheduleBackground: input.scheduleBackground }) : await dependencies.append(input.env, input.channelId, built.command);
  if (!response.ok) throw new Error(`First message summon append failed (${response.status})`);
  await dependencies.postCommit({ env: input.env, channelId: input.channelId, messageId, body: built.body, actorUserId: input.actorUserId, senderKind: "user", senderId: input.actorUserId, committedAt: new Date().toISOString(), ...(input.scheduleBackground ? { scheduleBackground: input.scheduleBackground } : {}) });
  await dependencies.summoned(input.env, { channelId: input.channelId, messageId: input.messageId });
}

export async function publishLaunchRejectionNotices(
  input: Pick<ProductMessagePostCommitInput, "env" | "channelId" | "messageId" | "body" | "actorUserId" | "senderKind">,
  rejected: readonly MessageLaunchRejection[] | undefined,
  agentlessGuide: typeof guideAgentlessMessage = guideAgentlessMessage, notice = dispatchProductAgentSystemNotice,
): Promise<void> {
  if (!rejected?.length) return;
  const agentless = input.senderKind === "user" && rejected.some(i => i.code === "registration_not_found") &&
    await agentlessGuide(input.env, { channelId: input.channelId, messageId: input.messageId, body: input.body, actorUserId: input.actorUserId, summon: true });
  const normalized = rejected.map(item => {
    const known = REGISTRATION_PREPARATION_REJECTION_CODES.includes(item.code), code = known ? item.code : "registration_launch_rejected";
    const offline = code === "registration_daemon_offline" && item.offline?.length ? item.offline : undefined;
    const detail = offline ?? (code === "registration_machine_unavailable" ? item.machineAgents : undefined) ?? (code === "registration_quota_exhausted" ? item.quotaExhausted : undefined) ?? item.tooOld;
    const reason = known ? (preparationRejectionMessage(code, detail) ?? PREPARATION_REJECTION_MESSAGES[code]) : PREPARATION_REJECTION_MESSAGES.registration_launch_rejected;
    return { mentionOnly: isMentionOnlyRejection(item.code), origCode: item.code, resolvedCode: code, reason: reason ?? "", sourceMention: item.sourceMention ?? "", quotaRetryId: item.quotaRetryId ?? "", selectionIndex: item.selectionIndex ?? 0, ...(offline ? { offline } : {}) };
  });
  const sNorm = shieldJson(normalized);
  const planned = unshieldValue(JSON.parse(mbt.postCommitPlanRejectionNoticesJson(
    sNorm.json, Boolean(agentless), input.senderKind, input.messageId, AGENT_QUOTA_RETRY_NOTICE_KIND, MACHINE_OFFLINE_NOTICE_KIND, LAUNCH_REJECTION_NOTICE_KIND,
  )) as Array<{ sourceMessageId: string; body: string; receiptTarget?: string; replyToMessageId?: string; metadata?: Record<string, unknown> }>, sNorm.shielded);
  for (const item of planned) {
    await notice({ ...input, ...item }).catch(error => { logFail("post_commit.launch_rejection_notice", input, error); throw new AgentLaunchHandoverUnavailable(); });
  }
}

export async function dispatchProductMessageLaunches(
  input: ProductMessagePostCommitInput,
  dispatch: { registration: typeof dispatchRegistrationLaunchesAfterMessage; newConversation?: (input: ProductMessagePostCommitInput) => Promise<unknown>; agentless?: typeof guideAgentlessMessage; welcome?: typeof isOwnWelcomeConversation; sleep?: (ms: number) => Promise<void> } = { registration: dispatchRegistrationLaunchesAfterMessage },
  notice = dispatchProductAgentSystemNotice,
): Promise<boolean> {
  const interaction = parseMessageInteraction(input.body), lifecycleRanges = [...interaction.reborn, ...interaction.handoff];
  const remainingInstanceMentions = filterOperationalMentions(input.body, createInstanceMentions(input.body)).filter(m => !lifecycleRanges.some(r => m.start >= r.start && m.start < r.end));
  const directMention = filterOperationalMentions(input.body, parseHarnessCapabilityMentions(input.body)).length > 0 ||
    parseAutoLaunchMentions(input.body).some(m => isAutoLaunchSummonText(m.text)) || filterOperationalMentions(input.body, createInstanceMentions(input.body)).length > 0;
  const gate = JSON.parse(mbt.postCommitPlanLaunchGateJson(JSON.stringify({
    refused: interaction.refused ?? "", hasStop: Boolean(interaction.stop), hasInterrupt: Boolean(interaction.interrupt),
    hasBlockRevision: Boolean(interaction.blockRevision), controlsLen: interaction.controls.length, collabWholeMessage: Boolean(interaction.collaborators.wholeMessage),
    lifecycleCount: lifecycleRanges.length, launchesLen: interaction.launches.length, remainingInstanceMentions: remainingInstanceMentions.length,
    hasRetiredLaunch: hasRetiredAgentLaunchMention(input.body), directMention, senderKind: input.senderKind, sequence: input.sequence ?? -1, hasInvocationSelections: input.hasInvocationSelections !== false,
  }))) as { action: "skip" | "retired_notice" | "proceed"; recordCommitStage?: boolean; runRegistration?: boolean };
  if (gate.action === "skip") return false;
  if (gate.action === "retired_notice") { await notice({ ...input, sourceMessageId: input.messageId, body: RETIRED_AGENT_LAUNCH_NOTICE }); return true; }
  const committedMs = Date.parse(input.committedAt || "");
  if (gate.recordCommitStage && Number.isFinite(committedMs)) recordAgentLaunchStage({ env: input.env, stage: "message_commit_to_interpret", outcome: "ok", durationMs: Math.max(0, Date.now() - committedMs) });
  let attempts = 0, allLostBeforeCommit = true;
  try {
    let selectionCount = 0, rejected: readonly MessageLaunchRejection[] | undefined;
    if (gate.runRegistration) {
      const useDurableSummons = dispatch.registration === dispatchRegistrationLaunchesAfterMessage;
      for (;;) {
        attempts++;
        try {
          const durable = useDurableSummons
            ? await reconcileMessageSummonsAfterAppend(input.env, {
                channelId: input.channelId,
                messageId: input.messageId,
                senderKind: input.senderKind,
                ...(input.scheduleBackground ? { scheduleBackground: input.scheduleBackground } : {}),
              })
            : null;
          if (durable !== null) {
            selectionCount = durable.selectionCount;
            rejected = durable.rejected;
          } else {
            ({ selectionCount, rejected } = await dispatch.registration(input));
          }
          break;
        } catch (error) {
          const lost = lostBeforeCommit(error), delay = LAUNCH_DATABASE_RETRY_DELAYS_MS[attempts - 1];
          allLostBeforeCommit &&= lost;
          if (!lost || delay === undefined) throw error;
          console.warn("Registration launch dispatch lost its database connection; retrying", { attempt: attempts, delayMs: delay, errorClass: error instanceof Error ? error.name : typeof error });
          await (dispatch.sleep ?? sleep)(delay);
        }
      }
      await publishLaunchRejectionNotices(input, rejected, dispatch.agentless ?? guideAgentlessMessage, notice);
    }
    const fb = JSON.parse(mbt.postCommitPlanPostLaunchFallbackJson(JSON.stringify({
      selectionCount, directMention, voiceHandoff: Boolean(input.voiceHandoff), hasSequence: input.sequence !== undefined, sequence: input.sequence ?? 0,
      senderKind: input.senderKind, hasConnector: Boolean(connectorForCommand(input.body)), skipFirstMessageAutoStart: Boolean(input.skipFirstMessageAutoStart),
      workTargetMode: input.workTarget?.mode ?? "none", isAutoSummonCandidate: isAutoSummonCandidateBody(input.body),
    }))) as { earlyReturn: boolean; returnValue?: boolean; checkWelcome?: boolean; autoSummon?: boolean; askAction?: boolean };
    if (fb.earlyReturn) return Boolean(fb.returnValue);
    if (fb.checkWelcome && await (dispatch.welcome ?? isOwnWelcomeConversation)(input.channelId, input.actorUserId)) {
      await (dispatch.agentless ?? guideAgentlessMessage)(input.env, { channelId: input.channelId, messageId: input.messageId, body: input.body, actorUserId: input.actorUserId });
    } else if (fb.autoSummon) await (dispatch.newConversation ?? startNewConversation)(input);
    if (fb.askAction) await messageAskAction(input);
    return false;
  } catch (error) {
    if (error instanceof AgentLaunchHandoverUnavailable) throw error;
    if (error instanceof ControlError && (error.code === "invocation_selection_stale" || error.code === "invocation_source_unavailable")) {
      console.warn("Registration launch dispatch skipped because invocation source changed", { channelId: input.channelId, messageId: input.messageId, code: error.code });
      return false;
    }
    if (!directMention) { logFail("post_commit.launch_dispatch", input, error); return false; }
    const diagnostic = captureServerErrorDiagnostic("launch.dispatch.registration", error, { channelId: input.channelId, messageId: input.messageId });
    const database = allLostBeforeCommit && lostBeforeCommit(error) ? { attempts, definite: interaction.launches.length <= 1 && remainingInstanceMentions.length === 0 } : undefined;
    await notice({ ...input, sourceMessageId: input.messageId, body: unconfirmedLaunchNoticeBody(error, diagnostic.diagnosticId, database) }).catch(f => logFail("post_commit.launch_failure_notice", input, f));
    return true;
  }
}

function scheduleRestingWake(tasks: Promise<unknown>[], input: ProductMessagePostCommitInput) {
  const plan = JSON.parse(mbt.postCommitPlanRestingWakeJson(
    productMessageWakesRestingInstances(input.body), Boolean(input.workTarget), input.workTarget?.mode ?? "", input.workTarget?.targetInstanceId ?? "", input.messageId,
  )) as { wake: boolean; targetInstanceId?: string };
  if (plan.wake) tasks.push(dispatchRestingInstanceWake({ ...input, ...(plan.targetInstanceId ? { targetInstanceId: plan.targetInstanceId } : {}) }).catch(e => logFail("post_commit.resting_wake", input, e)));
}

export async function dispatchProductMessagePostCommit(input: ProductMessagePostCommitInput): Promise<ProductMessagePostCommitResult> {
  const refusals: string[] = [], tasks: Promise<unknown>[] = [], sideTasks: Promise<unknown>[] = [];
  const interaction = parseMessageInteraction(input.body);
  const pageRefs = pageReferencesIn(input.body), shortPageRefs = pageShortIdReferencesIn(input.body, { allowedOrigins: shareLinkOrigins(input.env) });
  const connector = input.senderKind === "system" || interaction.blockRevision ? undefined : connectorForCommand(input.body);
  const plan = JSON.parse(mbt.postCommitPlanMessageDispatchJson(JSON.stringify({
    voiceHandoff: Boolean(input.voiceHandoff), messageKind: input.messageKind ?? "", senderKind: input.senderKind, senderRunId: input.senderRunId ?? "",
    hasSequence: input.sequence !== undefined, sequence: input.sequence ?? 0, isFinalReply: Boolean(input.isFinalReply),
    pageRefsLen: pageRefs.length + shortPageRefs.length, hasReplyOrigin: Boolean(input.replyOrigin),
    hasBlockRevision: Boolean(interaction.blockRevision), hasConnectorCommands: Boolean(connector?.commands),
    hasNornRun: hasNornRunLine(input.body), refused: interaction.refused ?? "", actorUserId: input.actorUserId,
    collabBlocksLen: extractCollaboratorDeclarationBlocks(input.body).length,
  }))) as { mode: string; firstReply?: boolean; linkPageRefs?: boolean; attachPage?: boolean; crossChannelReply?: boolean; runConnector?: boolean; blockRevision?: boolean; nornRun?: boolean; aboutKind?: string; nameDiscussion?: boolean; retiredControl?: boolean; retiredControlReply?: boolean; inlineCollab?: boolean };
  if (plan.mode === "skip") return { refusals };
  if (plan.mode === "voice") { scheduleRestingWake(tasks, input); await dispatchProductMessageLaunches(input); await Promise.all(tasks); return { refusals }; }
  if (plan.firstReply) {
    const started = performance.now();
    sideTasks.push(recordAgentLaunchFirstReply(input.env, { requestId: crypto.randomUUID(), channelId: input.channelId, runId: input.senderRunId!, actorUserId: input.actorUserId, at: new Date().toISOString() })
      .then(async r => { if (r.recorded === true) recordAgentLaunchStage({ env: input.env, stage: "first_reply_append", outcome: "ok", durationMs: Number(r.launchAgeMs ?? performance.now() - started) }); await publishChannelInvocationsChanged(input.env, input.channelId); })
      .catch(e => { recordAgentLaunchStage({ env: input.env, stage: "first_reply_append", outcome: "error", durationMs: performance.now() - started }); logFail("post_commit.first_reply", input, e); }));
  }
  if (plan.linkPageRefs) sideTasks.push(pageRefRepo(input.env).linkReferences({ requestId: crypto.randomUUID(), conversationId: input.channelId, principal: { kind: "user", id: input.actorUserId }, pageIds: pageRefs, shortPageIds: shortPageRefs }).catch(e => logFail("post_commit.page_references", input, e)));
  else if (plan.attachPage) sideTasks.push(attachConversationToPage({ env: input.env, conversationId: input.channelId, body: input.body, actorUserId: input.actorUserId }).catch(e => logFail("post_commit.page_attachment", input, e)));
  if (plan.crossChannelReply) tasks.push(relayCrossChannelReply({ env: input.env, origin: input.replyOrigin!, channelId: input.channelId, messageId: input.messageId, body: input.body }).catch(e => logFail("post_commit.cross_channel_reply", input, e)));
  if (plan.runConnector && connector?.commands) tasks.push(connector.commands.run({ ...input, senderKind: input.senderKind === "agent" ? "agent" : "user", senderId: input.senderKind === "agent" ? input.senderInstanceId : input.senderId }).catch(e => logFail(`post_commit.connector.${connector.id}`, input, e)));
  if (plan.blockRevision) tasks.push(dispatchProductBlockRevisionCommand({ env: input.env, channelId: input.channelId, messageId: input.messageId, actorUserId: input.actorUserId, senderKind: input.senderKind, senderId: input.senderId, ...(input.senderInstanceId ? { senderInstanceId: input.senderInstanceId } : {}), command: interaction.blockRevision! }).catch(e => logFail("post_commit.block_revision_command", input, e)));
  if (plan.nornRun) tasks.push(startNornProgram(input).catch((e): { refusal: string } => { logFail("post_commit.norn_start", input, e); return { refusal: "The program could not be started. Send it again." }; }).then(async s => { if (s?.refusal) await recordNornStartRefusal(input, s.refusal); }).catch(e => logFail("post_commit.norn_refusal_notice", input, e)));
  if (plan.aboutKind) {
    const named = plan.nameDiscussion ? nameDiscussionByFirstMessage(input.env, input).catch(e => logFail("post_commit.discussion_name", input, e)) : Promise.resolve();
    sideTasks.push(named.then(() => scheduleChannelAbout(input.env, { channelId: input.channelId, event: { kind: plan.aboutKind as ChannelAboutTriggerEvent["kind"] } })).catch(e => logFail("post_commit.channel_about_schedule", input, e)));
  }
  if (plan.retiredControl) {
    refusals.push(RETIRED_AGENT_CONTROL_NOTICE);
    tasks.push(dispatchProductAgentSystemNotice({ ...input, sourceMessageId: input.messageId, body: RETIRED_AGENT_CONTROL_NOTICE, ...(plan.retiredControlReply ? { replyToMessageId: input.messageId } : {}) }).catch(e => logFail("post_commit.retired_control_notice", input, e)));
  }
  scheduleRestingWake(tasks, input);
  if (plan.inlineCollab) tasks.push(reconcileInlineCollaboratorBlockDelta({ previousBody: "", body: input.body, port: createChannelCollaboratorReconcilePort({ env: input.env as Env, channelId: input.channelId, actorUserId: input.actorUserId, requestId: `msg:${input.messageId}` }) }).catch(e => logFail("post_commit.inline_collaborators", input, e)));
  await dispatchProductMessageLaunches(input);
  if (input.scheduleBackground) { try { input.scheduleBackground(Promise.all(sideTasks)); } catch { tasks.push(...sideTasks); } } else tasks.push(...sideTasks);
  await Promise.all(tasks);
  return { refusals };
}

export async function dispatchProductMessageEditPostCommit(input: ProductMessageEditPostCommitInput): Promise<void> {
  const prevI = parseMessageInteraction(input.previousBody), nextI = parseMessageInteraction(input.body);
  const baseInput: ProductMessagePostCommitInput = { env: input.env, channelId: input.channelId, messageId: input.messageId, body: input.body, actorUserId: input.actorUserId, senderKind: "user", senderId: input.actorUserId, ...(input.editedAt ? { committedAt: input.editedAt } : {}) };
  const plan = JSON.parse(mbt.postCommitPlanEditDispatchJson(JSON.stringify({
    messageId: input.messageId, editedAt: input.editedAt ?? "", hasLaunchRejections: Boolean(input.launchRejections?.length),
    prevCollabLen: extractCollaboratorDeclarationBlocks(input.previousBody).length, nextCollabLen: extractCollaboratorDeclarationBlocks(input.body).length,
    hasBirthplace: hasBirthplaceDeclarationCandidates(input.previousBody), nextNorn: hasNornRunLine(input.body), prevNorn: hasNornRunLine(input.previousBody),
    nextRefused: nextI.refused ?? "", prevRefused: prevI.refused ?? "", wokenCount: input.wokenInstanceCount ?? 0,
    summonMentionsLen: summonMentions(input.body).length, isAutoSummonCandidate: isAutoSummonCandidateBody(input.body),
  }))) as { launchRejections: boolean; inlineCollab: boolean; editRequestId: string; birthplace: boolean; birthplaceRequestId: string; nornSync: boolean; retiredControl: boolean; autoSummon: boolean };
  const tasks: Promise<unknown>[] = [];
  if (plan.launchRejections) tasks.push(publishLaunchRejectionNotices(baseInput, input.launchRejections).catch(e => logFail("edit_post_commit.launch_rejection_notice", baseInput, e)));
  const nextConn = nextI.blockRevision ? undefined : connectorForCommand(input.body), prevConn = prevI.blockRevision ? undefined : connectorForCommand(input.previousBody);
  if (connectorEditShouldReplay(Boolean(prevConn), Boolean(nextConn?.commands)) && nextConn?.commands) tasks.push(nextConn.commands.run({ ...baseInput, senderKind: "user", senderId: input.actorUserId }).catch(e => logFail(`edit_post_commit.connector.${nextConn.id}`, baseInput, e)));
  if (plan.inlineCollab) tasks.push(reconcileInlineCollaboratorBlockDelta({ previousBody: input.previousBody, body: input.body, port: createChannelCollaboratorReconcilePort({ env: input.env as Env, channelId: input.channelId, actorUserId: input.actorUserId, requestId: plan.editRequestId }) }).catch(e => logFail("edit_post_commit.inline_collaborators", baseInput, e)));
  if (plan.birthplace) tasks.push(reconcileBirthplaceSummonEditDelta({ sourceMessageId: input.messageId, previousBody: input.previousBody, body: input.body, port: createChannelCollaboratorReconcilePort({ env: input.env as Env, channelId: input.channelId, actorUserId: input.actorUserId, requestId: plan.birthplaceRequestId }) }).catch(e => logFail("edit_post_commit.birthplace_summon", baseInput, e)));
  const origins = shareLinkOrigins(input.env);
  const addedRefs = JSON.parse(mbt.postCommitDiffStringArraysJson(JSON.stringify(pageReferencesIn(input.previousBody)), JSON.stringify(pageReferencesIn(input.body)))) as string[];
  const addedShort = JSON.parse(mbt.postCommitDiffStringArraysJson(JSON.stringify(pageShortIdReferencesIn(input.previousBody, { allowedOrigins: origins })), JSON.stringify(pageShortIdReferencesIn(input.body, { allowedOrigins: origins })))) as string[];
  if (addedRefs.length > 0 || addedShort.length > 0) tasks.push(pageRefRepo(input.env).linkReferences({ requestId: crypto.randomUUID(), conversationId: input.channelId, principal: { kind: "user", id: input.actorUserId }, pageIds: addedRefs, shortPageIds: addedShort }).catch(e => logFail("edit_post_commit.page_references", baseInput, e)));
  if (plan.nornSync) {
    tasks.push(syncChannelMessageNornPrograms({ ...baseInput, previousBody: input.previousBody }).catch((e): { refusal: string } => { logFail("edit_post_commit.norn_sync", baseInput, e); return { refusal: "The program could not be updated. Save the edit again." }; }).then(async synced => {
      if (synced?.refusal) await recordNornStartRefusal(baseInput, synced.refusal);
      else if (synced !== undefined) await recordCommandResult(baseInput.env as Env, { channelId: baseInput.channelId, messageId: baseInput.messageId, key: "norn-start", entry: { note: { text: "", code: "norn_start_refused", cleared: true } } });
    }).catch(e => logFail("edit_post_commit.norn_refusal_notice", baseInput, e)));
  }
  if (plan.retiredControl) tasks.push(dispatchProductAgentSystemNotice({ ...baseInput, sourceMessageId: input.messageId, body: RETIRED_AGENT_CONTROL_NOTICE, replyToMessageId: input.messageId }).catch(e => logFail("edit_post_commit.retired_control_notice", baseInput, e)));
  if (plan.autoSummon) tasks.push(startNewConversation({ inputVersion: input.entityVersion, env: input.env, channelId: input.channelId, messageId: input.messageId, body: input.body, actorUserId: input.actorUserId, senderKind: "user" }).catch(e => logFail("edit_post_commit.auto_summon", baseInput, e)));
  if (tasks.length > 0) await Promise.all(tasks);
}

export async function dispatchProductMessageTombstonePostCommit(input: ProductMessageTombstonePostCommitInput): Promise<void> {
  if (!input.actorUserId || !input.messageId) return;
  await reconcileBirthplaceBlockDeleted({
    sourceMessageId: input.messageId, isHumanAuthor: true,
    port: createChannelCollaboratorReconcilePort({ env: input.env as Env, channelId: input.channelId, actorUserId: input.actorUserId, requestId: `birthplace-delete:${input.messageId}:${input.committedAt || ""}` }),
  }).catch(e => captureServerErrorDiagnostic("tombstone_post_commit.birthplace_stop", e, { channelId: input.channelId, messageId: input.messageId, actorUserId: input.actorUserId }));
}

export async function scheduleBestEffortPostCommit(ctx: { readonly executionCtx?: { waitUntil?: (promise: Promise<unknown>) => void } }, task: Promise<unknown>): Promise<void> {
  const safeTask = task.catch(() => { /* best-effort post-commit reconciliation */ });
  let scheduled = false;
  try { if (typeof ctx.executionCtx?.waitUntil === "function") { ctx.executionCtx.waitUntil(safeTask); scheduled = true; } } catch { /* unavailable in unit tests */ }
  if (!scheduled) await safeTask;
}
