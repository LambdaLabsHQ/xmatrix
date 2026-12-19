import { connectorEditShouldReplay, hasNornRunLine } from "@xmatrix/core-mbt";
import { publishChannelInvocationsChanged } from "./channel-live-judgment";
import { captureServerErrorDiagnostic } from "./server-error-diagnostic";
import type { ChannelAttachment } from "@xmatrix/protocol";
import { isXDurableAction, isAutoSummonCandidateBody, parseMessageInteraction, parseConnectorActionCommand, createInstanceMentions, filterOperationalMentions, hasRetiredAgentLaunchMention, isAutoLaunchSummonText, parseAutoLaunchMentions,
  isMentionOnlyRejection, NORN_END_WAKE_MESSAGE_KIND, parseHarnessCapabilityMentions, PREPARATION_REJECTION_MESSAGES, RETIRED_AGENT_CONTROL_NOTICE, RETIRED_AGENT_LAUNCH_NOTICE,
  REGISTRATION_PREPARATION_REJECTION_CODES, MACHINE_OFFLINE_NOTICE_KIND, LAUNCH_REJECTION_NOTICE_KIND,
  preparationRejectionMessage, AGENT_QUOTA_RETRY_NOTICE_KIND } from "@xmatrix/protocol";
import { recordCommandResult } from "./command-result";
import { REQUESTER_INSTANCE_KEY } from "./connector-message-delivery";
import { nameDiscussionByFirstMessage } from "./channel-about";
import { scheduleChannelAbout } from "./channel-about-schedule";
import type { ChannelAboutTriggerEvent } from "./channel-about-policy";
import {
  dispatchProductNewConversationStart,
  dispatchProductAgentSystemNotice,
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
import { dispatchRegistrationLaunchesAfterMessage, markFirstMessageSummoned, messageAskAction, wakeRestingInstances, type MessageLaunchRejection } from "./registration-launch-dispatch";
import { recordAgentLaunchFirstReply } from "./runtime";
import { ControlError, lostBeforeCommit } from "@xmatrix/db";
import { AgentLaunchHandoverUnavailable } from "./agent-launch-coordinator-wake";
import { extractCollaboratorDeclarationBlocks, hasBirthplaceDeclarationCandidates, pageReferencesIn, pageShortIdReferencesIn, summonMentions } from "@xmatrix/protocol";
import { firstMessageSummonId, PostgresPageRepository } from "@xmatrix/db";
import { shareLinkOrigins } from "./deployment-origins";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import { guideAgentlessMessage, isOwnWelcomeConversation } from "./index-routes-welcome";
import { attachConversationToPage } from "./product-page-attachment";

/** Product control and durable video admission finish before the HTTP response.
 * The upload itself runs independently in its durable executor. */
export function productMessageControlFinishesBeforeResponse(body: string): boolean {
  const plan = parseMessageInteraction(body);
  return plan.refused === "retired_control_syntax" || plan.refused === "retired_launch_syntax" ||
    !!plan.stop || !!plan.interrupt || !!plan.blockRevision ||
    plan.controls.length > 0 || plan.collaborators.blocks.length > 0 || plan.launches.length > 0 ||
    plan.reborn.length > 0 || plan.handoff.length > 0 ||
    isXDurableAction("x", parseConnectorActionCommand("x", body)?.actionId ?? "");
}

export type ProductMessagePostCommitEnv = ProductAgentMentionAuthorityEnv & Env;

export interface ProductMessagePostCommitInput {
  env: ProductMessagePostCommitEnv;
  channelId: string;
  messageId: string;
  body: string;
  /** Absent for ordinary text; activity entries are never interpreted. */
  messageKind?: string;
  actorUserId: string;
  /** `system`: xMatrix's own summon (`summonFirstMessageHarness`). */
  senderKind: "user" | "agent" | "system";
  senderId: string;
  senderRunId?: string;
  /** Exact authenticated Instance; senderId is the stable Agent identity. */
  senderInstanceId?: string;
  committedAt?: string;
  inputVersion?: number;
  attachments?: ChannelAttachment[];
  sequence?: number;
  /** Explicit `launch: false` from the author: skip first-message auto-start
   * and record the author's "none" decision so no 3-second countdown opens. */
  skipFirstMessageAutoStart?: boolean;
  /** False only when append committed cleanly with no picker `invocationSelections`,
   * allowing unmentioned turns to skip empty launch dispatch. */
  hasInvocationSelections?: boolean;
  /** Keeps the quota probe running after this decision returns. */
  scheduleBackground?: (task: Promise<unknown>) => void;
  /** Set by the append when this message replies to a cross-Channel link. */
  replyOrigin?: CrossChannelReplyOrigin;
  /** Authoritative single-Agent work target decided at append for unaddressed messages. */
  workTarget?: { mode: "all_live" | "live" | "resting" | "none"; targetInstanceId: string | null };
  /** Runtime-only spoken request, with no page links, commands, or document side effects. */
  voiceHandoff?: boolean;
  /** True when this Agent message carries `finalReplyExecutionId` (completes a turn). */
  isFinalReply?: boolean;
}

/**
 * Semantic Channel About scheduling trigger for a newly committed message:
 * `#1` uses a short debounce so quick follow-up edits settle before first AI naming;
 * an Agent's final reply uses a short turn-completion debounce; ordinary messages
 * (`#2+`) coalesce onto a trailing debounce instead of waiting for multiples of 5.
 */
export function channelAboutEventForMessage(
  sequence: number | undefined,
  isFinalReply?: boolean,
): ChannelAboutTriggerEvent | undefined {
  if (!Number.isInteger(sequence) || sequence! < 1) return undefined;
  if (sequence === 1) return { kind: "first_message" };
  if (isFinalReply === true) return { kind: "final_turn" };
  return { kind: "new_message" };
}

/**
 * Whether this message wakes the Channel's resting Instances. Any message a
 * live Instance would receive does (docs/instance-sleep.md §3), except the
 * lifecycle controls that own their targets: a stop, `/kill all`, a reborn or
 * a handoff. An Auto/harness summon also owns its selected Run: waking sleeping peers
 * with that same first prompt would bypass the live context-only delivery.
 */
export function productMessageWakesRestingInstances(body: string): boolean {
  const plan = parseMessageInteraction(body);
  return !plan.refused && !plan.stop && !plan.interrupt && !plan.blockRevision &&
    plan.controls.length === 0 && !plan.collaborators.wholeMessage && plan.launches.length === 0 &&
    plan.reborn.length === 0 && plan.handoff.length === 0;
}

/** Prepare the wake of resting Instance(s) in the message's Channel (scoped to one target when decided at append). */
export async function dispatchRestingInstanceWake(
  input: ProductMessagePostCommitInput & { targetInstanceId?: string },
  wake = wakeRestingInstances,
): Promise<void> {
  await wake(input.env, { commandId: `resting-wake:${input.messageId}`.slice(0, 200), channelId: input.channelId,
    sourceMessageId: input.messageId, prompt: input.body, actorUserId: input.actorUserId,
    ...(input.targetInstanceId ? { targetInstanceId: input.targetInstanceId } : {}) });
}

function logPostCommitFailure(operation: string, input: ProductMessagePostCommitInput, error: unknown) {
  captureServerErrorDiagnostic(operation, error, {
    channelId: input.channelId,
    messageId: input.messageId,
  });
}

const sleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

/** A thrown error's stable classification, never its message text. */
function publicErrorCode(error: unknown): string | undefined {
  const code = error && typeof error === "object" ? (error as { code?: unknown }).code : undefined;
  return typeof code === "string" && /^[a-z][a-z0-9_.-]{0,79}$/u.test(code) ? code : undefined;
}

/** Attempts of one message's launch dispatch while the database drops it before commit. */
export const LAUNCH_DATABASE_RETRY_DELAYS_MS = [1_000, 3_000] as const;

/** The launch never reached a commit: every attempt lost its database
 * connection before COMMIT, and the message had one summon, so no attempt can
 * have started an Agent from it (`definite`). */
export interface LaunchDatabaseFailure { attempts: number; definite: boolean }

export function unconfirmedLaunchNoticeBody(error: unknown, diagnosticId: string,
  database?: LaunchDatabaseFailure): string {
  if (database) {
    const tried = `xMatrix tried ${database.attempts} times`;
    return database.definite
      ? `Agent launch failed: the xMatrix database did not respond in time (database_unavailable); ${tried}. ` +
        `No Agent was started. Send the summon again. Diagnostic reference: ${diagnosticId}`
      : `Agent launch could not finish: the xMatrix database did not respond in time (database_unavailable); ${tried}. ` +
        `Check which summons in this message started before sending it again. Diagnostic reference: ${diagnosticId}`;
  }
  const code = publicErrorCode(error);
  // The authority refused the whole dispatch below 500 only before any summon
  // was prepared (each summon's own refusal is a recorded rejection), so the
  // registration cause is certain. A 5xx with the same code is not.
  const refusal = error instanceof ControlError && error.status < 500 && code &&
    REGISTRATION_PREPARATION_REJECTION_CODES.includes(code) ? PREPARATION_REJECTION_MESSAGES[code] : undefined;
  if (refusal) return `${refusal} (${code}) Diagnostic reference: ${diagnosticId}`;
  return "The launch request could not be confirmed" + (code ? ` (${code})` : "") +
    ". An Agent may already have been allocated. Check this message's launch status before " +
    `submitting the message again. Diagnostic reference: ${diagnosticId}`;
}

/** Authenticated Agent publications use the same Channel launch authority as
 * lifecycle mentions. actorUserId is resolved from the publishing Run's owner
 * upstream; it is never supplied by the message body. PostgreSQL checks both
 * current Channel permission and the unchanged owner-bound source publication. */
/** A new conversation's first message that summons nobody, from a Human or an Agent.
 * Its Channel's coordinator runs it again for a decision no request finished.
 * A Human's message that found no agent at all is answered with how to bring one in. */
/**
 * Records a Norn compile/start refusal directly on the invocation message that wrote
 * the `norn run` block (`commandResult.notes` with `code: "norn_start_refused"`).
 * When an Agent Instance authored the block, also appends an invisible durable Agent
 * wake (`NORN_END_WAKE_MESSAGE_KIND`) so the Instance learns why its program did not start.
 */
async function recordNornStartRefusal(input: ProductMessagePostCommitInput, refusal: string): Promise<void> {
  await recordCommandResult(input.env as Env, {
    channelId: input.channelId,
    messageId: input.messageId,
    key: "norn-start",
    entry: { note: { text: refusal, code: "norn_start_refused" } },
  });
  if (input.senderKind !== "agent" || !input.senderInstanceId) return;
  const suffix = input.committedAt ? `:${input.committedAt}` : "";
  const wakeId = `norn-start-refused:${input.messageId}${suffix}`.slice(0, 200);
  await dispatchProductMessageAppend(input.env as Env, input.channelId, {
    commandId: `norn-message:${wakeId}`.slice(0, 200),
    messageId: wakeId,
    channelId: input.channelId,
    body: refusal,
    messageKind: NORN_END_WAKE_MESSAGE_KIND,
    principal: { kind: "user", id: input.actorUserId },
    xmatrixAuthor: true,
    residual: {
      replyToMessageId: input.messageId,
      appMetadata: {
        xmatrixProvenance: "system_fact",
        xmatrixSystemNotice: true,
        [REQUESTER_INSTANCE_KEY]: input.senderInstanceId,
        xmatrixNornEndWake: { version: 1, sourceMessageId: input.messageId, kind: "start_refused" },
      },
    },
  });
}

export async function startNewConversation(input: Pick<ProductMessagePostCommitInput,
  "env" | "channelId" | "messageId" | "body" | "actorUserId" | "senderKind" | "scheduleBackground" | "inputVersion">,
  guide: typeof guideAgentlessMessage = guideAgentlessMessage): Promise<void> {
  const { harness, declaration, refused } = await dispatchProductNewConversationStart({ env: input.env, channelId: input.channelId,
    messageId: input.messageId, body: input.body, actorUserId: input.actorUserId,
    authorKind: input.senderKind === "agent" ? "agent" : "user", inputVersion: input.inputVersion ?? 1 });
  if (harness) await summonFirstMessageHarness({ env: input.env, channelId: input.channelId,
    messageId: input.messageId, actorUserId: input.actorUserId, harness, ...(declaration ? { declaration } : {}),
    ...(input.scheduleBackground ? { scheduleBackground: input.scheduleBackground } : {}) });
  else if (refused === "registration_not_found" && input.senderKind === "user") await guide(input.env, input);
}

/**
 * Unified declarative auto-summon: inserts a normal collaborative summon block
 * directly below the user's input (`afterMessageId: input.messageId`) using the
 * canonical declaration syntax (`@<harness> machine:… model:… effort:… repo:…`),
 * authored as the user so any collaborator can edit parameters or remove the
 * line in place via `Runtime = f(Doc)`.
 */
export async function summonFirstMessageHarness(input: { env: ProductMessagePostCommitEnv; channelId: string;
  messageId: string; actorUserId: string; harness: string; declaration?: string;
  scheduleBackground?: (task: Promise<unknown>) => void },
  dependencies: { append: typeof dispatchProductMessageAppend; postCommit: typeof dispatchProductMessagePostCommit;
    summoned: typeof markFirstMessageSummoned } =
    { append: dispatchProductMessageAppend, postCommit: dispatchProductMessagePostCommit, summoned: markFirstMessageSummoned },
): Promise<void> {
  const body = input.declaration?.trim() || `@${input.harness}`;
  const messageId = firstMessageSummonId(input.messageId);
  const appendCommand: Record<string, unknown> = {
    commandId: `first-message-summon:${input.messageId}`.slice(0, 200),
    messageId,
    channelId: input.channelId,
    body,
    principal: { kind: "user", id: input.actorUserId },
    launch: true,
    afterMessageId: input.messageId,
  };
  const response = input.scheduleBackground
    ? await dependencies.append(input.env, input.channelId, appendCommand, { scheduleBackground: input.scheduleBackground })
    : await dependencies.append(input.env, input.channelId, appendCommand);
  if (!response.ok) throw new Error(`First message summon append failed (${response.status})`);
  await dependencies.postCommit({ env: input.env, channelId: input.channelId, messageId, body,
    actorUserId: input.actorUserId, senderKind: "user", senderId: input.actorUserId,
    committedAt: new Date().toISOString(),
    ...(input.scheduleBackground ? { scheduleBackground: input.scheduleBackground } : {}) });
  await dependencies.summoned(input.env, { channelId: input.channelId, messageId: input.messageId });
}

export async function publishLaunchRejectionNotices(
  input: Pick<ProductMessagePostCommitInput, "env" | "channelId" | "messageId" | "body" | "actorUserId" | "senderKind">,
  rejected: readonly MessageLaunchRejection[] | undefined,
  agentlessGuide: typeof guideAgentlessMessage = guideAgentlessMessage,
  notice = dispatchProductAgentSystemNotice,
): Promise<void> {
  if (!rejected?.length) return;
  const agentless = input.senderKind === "user" &&
    rejected.some(item => item.code === "registration_not_found") &&
    await agentlessGuide(input.env, { channelId: input.channelId,
      messageId: input.messageId, body: input.body, actorUserId: input.actorUserId, summon: true });
  const notices = new Map<string, { body: string; metadata?: Record<string, unknown> }>();
  for (const item of rejected) {
    if (isMentionOnlyRejection(item.code)) continue;
    if (agentless && item.code === "registration_not_found") continue;
    const known = REGISTRATION_PREPARATION_REJECTION_CODES.includes(item.code);
    const code = known ? item.code : "registration_launch_rejected";
    const offline = code === "registration_daemon_offline" && item.offline?.length ? item.offline : undefined;
    const machineAgents = code === "registration_machine_unavailable" ? item.machineAgents : undefined;
    const quotaExhausted = code === "registration_quota_exhausted" ? item.quotaExhausted : undefined;
    // What is too old or offline, what a named machine runs, or until when a
    // named model is used up, is named; any other code is its own sentence.
    const reason = known ? preparationRejectionMessage(code, offline ?? machineAgents ?? quotaExhausted ?? item.tooOld)
      ?? PREPARATION_REJECTION_MESSAGES[code]
      : PREPARATION_REJECTION_MESSAGES.registration_launch_rejected;
    const body = `Agent launch failed: ${reason} (${code})`;
    const noticeBody = item.quotaRetryId ? `${body}\n\n${item.sourceMention}\nRequest ${(item.selectionIndex ?? 0) + 1}` : body;
    const specializedNoticeCode = code === "registration_daemon_offline" || code === "registration_quota_exhausted";
    const key = JSON.stringify([noticeBody, item.sourceMention]);
    const target = item.sourceMention ? { sourceMention: item.sourceMention } : {};
    const metadata = item.quotaRetryId
      ? { kind: AGENT_QUOTA_RETRY_NOTICE_KIND, xmatrixQuotaRetryId: item.quotaRetryId, ...target }
      : offline ? { kind: MACHINE_OFFLINE_NOTICE_KIND, offline, ...target }
      : specializedNoticeCode ? undefined
      : { kind: LAUNCH_REJECTION_NOTICE_KIND, code, ...target };
    if (!notices.has(key)) notices.set(key, { body: noticeBody, metadata });
  }
  const issued = new Set<string>();
  for (const { body, metadata } of notices.values()) {
    // Preserve historical receipt ids for the first target. A second target
    // with the same rejection needs an independent resend binding.
    const disambiguate = issued.has(body) ? metadata?.sourceMention : undefined;
    issued.add(body);
    // xMatrix's first-message summon is a system message, which is not a
    // Human/Agent reply target. Keep it as the idempotent receipt's source.
    await notice({ ...input, sourceMessageId: input.messageId, body,
      ...(typeof disambiguate === "string" ? { receiptTarget: disambiguate } : {}),
      ...(input.senderKind !== "system" ? { replyToMessageId: input.messageId } : {}),
      ...(metadata ? { metadata } : {}),
    }).catch(error => {
      logPostCommitFailure("post_commit.launch_rejection_notice", { ...input, senderId: input.actorUserId }, error);
      throw new AgentLaunchHandoverUnavailable();
    });
  }
}

export async function dispatchProductMessageLaunches(input: ProductMessagePostCommitInput,
  dispatch: { registration: typeof dispatchRegistrationLaunchesAfterMessage;
    newConversation?: (input: ProductMessagePostCommitInput) => Promise<unknown>;
    agentless?: typeof guideAgentlessMessage;
    welcome?: typeof isOwnWelcomeConversation;
    sleep?: (ms: number) => Promise<void> } =
    { registration: dispatchRegistrationLaunchesAfterMessage },
  notice = dispatchProductAgentSystemNotice): Promise<boolean> {
  const interaction = parseMessageInteraction(input.body);
  if (
    interaction.stop ||
    interaction.interrupt ||
    interaction.blockRevision ||
    interaction.controls.length ||
    interaction.collaborators.wholeMessage ||
    interaction.refused === "message_too_long" ||
    interaction.refused === "retired_control_syntax"
  ) return false;
  const lifecycleRanges = [...interaction.reborn, ...interaction.handoff];
  const remainingInstanceMentions = filterOperationalMentions(input.body, createInstanceMentions(input.body))
    .filter(mention => !lifecycleRanges.some(range => mention.start >= range.start && mention.start < range.end));
  if (lifecycleRanges.length && !interaction.launches.length && !remainingInstanceMentions.length) return false;
  // Retired public syntax is refused before any address resolves, so
  // `@name:new` never launches the registration that shares the name.
  if (hasRetiredAgentLaunchMention(input.body)) {
    await notice({ ...input, sourceMessageId: input.messageId, body: RETIRED_AGENT_LAUNCH_NOTICE });
    return true;
  }
  // `@auto`, a harness shout or an Instance address from any author (Human
  // or Agent), or a Human's picker selections: every launch is the
  // registration dispatch, which records a refusal where the message shows it.
  const directMention = filterOperationalMentions(input.body, parseHarnessCapabilityMentions(input.body)).length > 0 ||
    parseAutoLaunchMentions(input.body).some(mention => isAutoLaunchSummonText(mention.text)) ||
    filterOperationalMentions(input.body, createInstanceMentions(input.body)).length > 0;
  // A conversation's first message is read the same whoever wrote it.
  if (!directMention && input.senderKind !== "user" && input.sequence !== 1) return false;
  // How long the summon waited between its commit and its dispatch. A reborn
  // or handoff records it where its own interpretation starts.
  const committedMs = Date.parse(input.committedAt || "");
  if (!lifecycleRanges.length && Number.isFinite(committedMs)) {
    recordAgentLaunchStage({ env: input.env, stage: "message_commit_to_interpret", outcome: "ok",
      durationMs: Math.max(0, Date.now() - committedMs) });
  }
  // The dispatch is idempotent per message (its command id), and a connection
  // lost before COMMIT committed nothing: run it again a bounded number of times
  // instead of leaving the summon prepared with nobody to finish it.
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
          attempt: attempts,
          delayMs: delay,
          errorClass: error instanceof Error ? error.name : typeof error,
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
      // Unidirectional document integrity: Hub never rewrites user-authored message
      // bodies with inferred launch metadata; runtime records project presentation.
      // A successful dispatch can contain terminal preparation refusals without
      // allocating any Run. Persisted diagnose evidence alone is not a receipt.
      // The system notice is source-bound and idempotent across message retries.
      // A mention its send did not ask to start lives on its card alone. Every
      // summon that asked to start and did not, including one that must name its
      // machine, tells the Channel: an Agent or CLI sender never sees the card.
      // A too-old program is named, and an offline machine's notice carries the summon to send again.
      // A person with no agent at all cannot act on "no registered environment":
      // xMatrix answers their summon with the step that brings one in instead.
      await publishLaunchRejectionNotices(input, rejected, dispatch.agentless ?? guideAgentlessMessage, notice);
    }
    if (selectionCount > 0 || directMention || input.voiceHandoff) return selectionCount > 0;
    // The welcome conversation opens with xMatrix's own step, so a person's
    // first words there are never its first message. Nobody else reads it:
    // with no agent of theirs, they are answered with how to bring one in.
    const isWelcome = input.sequence !== 1 && input.senderKind === "user" && !connectorForCommand(input.body) &&
      await (dispatch.welcome ?? isOwnWelcomeConversation)(input.channelId, input.actorUserId);
    if (isWelcome) {
      await (dispatch.agentless ?? guideAgentlessMessage)(input.env, { channelId: input.channelId,
        messageId: input.messageId, body: input.body, actorUserId: input.actorUserId });
    } else if (
      !input.skipFirstMessageAutoStart &&
      (input.sequence === undefined || input.sequence <= 5) &&
      (!input.workTarget || input.workTarget.mode === "none") &&
      isAutoSummonCandidateBody(input.body)
    ) {
      // Nobody was summoned yet in this Channel: if an early block carries settled prose
      // (not a half-finished draft or explicit `launch: false` mid-typing save) and
      // no Agent is present (`workTarget.mode === "none"`), evaluate automatic
      // declarative summon and insert the summon block directly below this block.
      await (dispatch.newConversation ?? startNewConversation)(input);
    }
    // The append already certified recipient absence, in its commit transaction.
    // Successful interpretation only pushes its current projection; it never
    // creates evidence from a recipient that exited after publication.
    if (input.senderKind === "user" && !connectorForCommand(input.body)) {
      await messageAskAction(input);
    }
    return false;
  } catch (error) {
    // Committed launch work its Channel was not told about: fail the message
    // request instead, so its idempotent retry prepares nothing new and tells it.
    if (error instanceof AgentLaunchHandoverUnavailable) throw error;
    // XMATRIX-HUB-FY: readMessageInvocationSelections checks the message body hash
    // before any launch is prepared. A concurrent edit or recall makes this older
    // post-commit dispatch stale; the newer edit's own dispatch owns any summons.
    if (error instanceof ControlError &&
      (error.code === "invocation_selection_stale" || error.code === "invocation_source_unavailable")) {
      console.warn("Registration launch dispatch skipped because invocation source changed", {
        channelId: input.channelId,
        messageId: input.messageId,
        code: error.code,
      });
      return false;
    }
    if (!directMention) {
      logPostCommitFailure("post_commit.launch_dispatch", input, error);
      return false;
    }
    // An exception can occur after allocation commits or a wake is delivered.
    // Do not claim no Agent started, or copy the exception into the channel:
    // the full cause goes to the Worker log under a diagnostic reference, and
    // the Channel gets that reference plus the error's stable code, if it has one.
    const diagnostic = captureServerErrorDiagnostic("launch.dispatch.registration", error,
      { channelId: input.channelId, messageId: input.messageId });
    const database = allLostBeforeCommit && lostBeforeCommit(error) ? { attempts,
      definite: interaction.launches.length <= 1 && remainingInstanceMentions.length === 0 } : undefined;
    await notice({ ...input, sourceMessageId: input.messageId,
      body: unconfirmedLaunchNoticeBody(error, diagnostic.diagnosticId, database),
    }).catch(failure => logPostCommitFailure("post_commit.launch_failure_notice", input, failure));
    return true;
  }
}

/**
 * Run bounded, idempotent product interpretation after one canonical message
 * commit. HTTP Human/Agent message routes, Relay authority scheduled delivery, and
 * Agent Runtime WebSocket appends (via Authority appendMessage waitUntil) must use
 * this same entry point so syntax never acquires source-specific behavior.
 */
export interface ProductMessagePostCommitResult {
  /** Each lifecycle command (stop, reborn, handoff) that did nothing, as its
   * result on the message says, so the send can tell its sender. */
  refusals: string[];
}

function scheduleRestingWake(tasks: Promise<unknown>[], input: ProductMessagePostCommitInput) {
  if (productMessageWakesRestingInstances(input.body)) {
    if (!input.workTarget || input.workTarget.mode === "all_live") {
      tasks.push(dispatchRestingInstanceWake(input).catch((error) => {
        logPostCommitFailure("post_commit.resting_wake", input, error);
      }));
    } else if (input.workTarget.mode === "resting" && input.workTarget.targetInstanceId) {
      tasks.push(dispatchRestingInstanceWake({
        ...input,
        targetInstanceId: input.workTarget.targetInstanceId,
      }).catch((error) => {
        logPostCommitFailure("post_commit.resting_wake", input, error);
      }));
    }
  }
}

export async function dispatchProductMessagePostCommit(
  input: ProductMessagePostCommitInput,
): Promise<ProductMessagePostCommitResult> {
  const refusals: string[] = [];
  // Ordinary text speech has no messageKind or `xmatrix.message.text`.
  // Activity entries and Hub system notices (`xmatrix.system.*`, withdrawn
  // cards, etc.) are facts xMatrix recorded, never someone's speech: nothing
  // in their body is a mention, command, page link, wake or launch
  // (XMATRIX-HUB-F6).
  const tasks: Promise<unknown>[] = [];
  if (input.voiceHandoff) {
    scheduleRestingWake(tasks, input);
    await dispatchProductMessageLaunches(input);
    await Promise.all(tasks);
    return { refusals };
  }
  if (input.messageKind && input.messageKind !== "xmatrix.message.text") return { refusals };
  // Interpretation nobody waits on (page links, the About) never
  // holds a launch's HTTP response: given a background scheduler, it runs there.
  const sideTasks: Promise<unknown>[] = [];
  const interaction = parseMessageInteraction(input.body);
  if (input.senderKind === "agent" && input.senderRunId) {
    const started = performance.now();
    sideTasks.push(recordAgentLaunchFirstReply(input.env, { requestId: crypto.randomUUID(),
      channelId: input.channelId, runId: input.senderRunId, actorUserId: input.actorUserId,
      at: new Date().toISOString() }).then(async (result) => {
      if (result.recorded === true) recordAgentLaunchStage({ env: input.env, stage: "first_reply_append",
        outcome: "ok", durationMs: Number(result.launchAgeMs ?? performance.now() - started) });
      // A Run's reply starts its summon or answers its execution: their chips read it now.
      await publishChannelInvocationsChanged(input.env, input.channelId);
    }).catch((error) => {
      recordAgentLaunchStage({ env: input.env, stage: "first_reply_append", outcome: "error",
        durationMs: performance.now() - started });
      logPostCommitFailure("post_commit.first_reply", input, error);
    }));
  }
  const allowedShareOrigins = shareLinkOrigins(input.env);
  const pageReferences = pageReferencesIn(input.body);
  const shortPageReferences = pageShortIdReferencesIn(input.body, { allowedOrigins: allowedShareOrigins });
  if (pageReferences.length > 0 || shortPageReferences.length > 0) {
    // A message that refers to a page links it to this conversation, as its author.
    sideTasks.push(new PostgresPageRepository(createPostgresAuthorityDatabase(input.env, {
      applicationName: "xmatrix-page-references", statementTimeoutMs: 5_000,
      transactionTimeoutMs: 10_000, lockTimeoutMs: 2_000,
    })).linkReferences({ requestId: crypto.randomUUID(), conversationId: input.channelId,
      principal: { kind: "user", id: input.actorUserId },
      pageIds: pageReferences,
      shortPageIds: shortPageReferences,
    }).catch((error) => {
      logPostCommitFailure("post_commit.page_references", input, error);
    }));
  }
  // Jev attaches a new conversation to the page it is about, from its first human messages.
  if (input.senderKind === "user" && input.sequence !== undefined && input.sequence <= 3 &&
      pageReferences.length === 0 && shortPageReferences.length === 0) {
    sideTasks.push(attachConversationToPage({ env: input.env, conversationId: input.channelId,
      body: input.body, actorUserId: input.actorUserId,
    }).catch((error) => {
      logPostCommitFailure("post_commit.page_attachment", input, error);
    }));
  }
  if (input.replyOrigin) {
    tasks.push(relayCrossChannelReply({
      env: input.env,
      origin: input.replyOrigin,
      channelId: input.channelId,
      messageId: input.messageId,
      body: input.body,
    }).catch((error) => {
      logPostCommitFailure("post_commit.cross_channel_reply", input, error);
    }));
  }
  const connector = input.senderKind === "system" || interaction.blockRevision ? undefined : connectorForCommand(input.body);
  if (connector?.commands) {
    tasks.push(
      connector.commands.run({ ...input, senderKind: input.senderKind === "agent" ? "agent" : "user",
        senderId: input.senderKind === "agent" ? input.senderInstanceId : input.senderId }).catch((error) => {
        logPostCommitFailure(`post_commit.connector.${connector.id}`, input, error);
      }),
    );
  }
  if (interaction.blockRevision) {
    tasks.push(
      dispatchProductBlockRevisionCommand({
        env: input.env,
        channelId: input.channelId,
        messageId: input.messageId,
        actorUserId: input.actorUserId,
        senderKind: input.senderKind,
        senderId: input.senderId,
        ...(input.senderInstanceId ? { senderInstanceId: input.senderInstanceId } : {}),
        command: interaction.blockRevision,
      }).catch((error) => {
        logPostCommitFailure("post_commit.block_revision_command", input, error);
      }),
    );
  }
  // A message that carries `norn run` (or `norn 1 run`) blocks starts each program; compile/start
  // refusals belong to the invocation message itself via `recordCommandResult` (never an orphan row).
  if (hasNornRunLine(input.body)) tasks.push(startNornProgram(input).catch((error): { refusal: string } => {
    logPostCommitFailure("post_commit.norn_start", input, error);
    return { refusal: "The program could not be started. Send it again." };
  }).then(async (started) => {
    if (!started?.refusal) return;
    await recordNornStartRefusal(input, started.refusal);
  }).catch((error) => {
    logPostCommitFailure("post_commit.norn_refusal_notice", input, error);
  }));
  const aboutEvent = channelAboutEventForMessage(input.sequence, input.isFinalReply);
  if (aboutEvent) {
    // A discussion's first message names it before the About reads it.
    const named = input.sequence === 1 ? nameDiscussionByFirstMessage(input.env, input).catch((error) => {
      logPostCommitFailure("post_commit.discussion_name", input, error);
    }) : Promise.resolve();
    sideTasks.push(
      named.then(() => scheduleChannelAbout(input.env, { channelId: input.channelId, event: aboutEvent }))
        .catch((error) => {
          logPostCommitFailure("post_commit.channel_about_schedule", input, error);
        }),
    );
  }
  if (interaction.refused === "retired_control_syntax") {
    refusals.push(RETIRED_AGENT_CONTROL_NOTICE);
    tasks.push(
      dispatchProductAgentSystemNotice({
        ...input,
        sourceMessageId: input.messageId,
        body: RETIRED_AGENT_CONTROL_NOTICE,
        ...(input.senderKind !== "system" ? { replyToMessageId: input.messageId } : {}),
      }).catch((error) => {
        logPostCommitFailure("post_commit.retired_control_notice", input, error);
      }),
    );
  }
  scheduleRestingWake(tasks, input);
  if (input.senderKind === "user" && input.actorUserId && extractCollaboratorDeclarationBlocks(input.body).length > 0) {
    tasks.push(
      reconcileInlineCollaboratorBlockDelta({
        previousBody: "",
        body: input.body,
        port: createChannelCollaboratorReconcilePort({
          env: input.env as Env,
          channelId: input.channelId,
          actorUserId: input.actorUserId,
          requestId: `msg:${input.messageId}`,
        }),
      }).catch((error) => {
        logPostCommitFailure("post_commit.inline_collaborators", input, error);
      }),
    );
  }
  await dispatchProductMessageLaunches(input);
  if (input.scheduleBackground) {
    try { input.scheduleBackground(Promise.all(sideTasks)); }
    catch { tasks.push(...sideTasks); }
  } else tasks.push(...sideTasks);
  await Promise.all(tasks);
  return { refusals };
}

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

/**
 * Reuses the `send-message` post-commit side-effect pipeline for newly added
 * directives in a Human's committed edit:
 * launch refusal notices, connector commands, `norn run`, `/stop`, `/interrupt`,
 * control commands (`/model`, `/effort`, `/kill`), and `/reborn`/`/handoff`.
 * Only fires when the directive was introduced by this edit (delta against
 * `previousBody`) so editing prose beside an existing directive never replays it.
 */
export async function dispatchProductMessageEditPostCommit(
  input: ProductMessageEditPostCommitInput,
): Promise<void> {
  const prevInteraction = parseMessageInteraction(input.previousBody);
  const nextInteraction = parseMessageInteraction(input.body);
  const baseInput: ProductMessagePostCommitInput = {
    env: input.env,
    channelId: input.channelId,
    messageId: input.messageId,
    body: input.body,
    actorUserId: input.actorUserId,
    senderKind: "user",
    senderId: input.actorUserId,
    ...(input.editedAt ? { committedAt: input.editedAt } : {}),
  };
  const tasks: Promise<unknown>[] = [];
  if (input.launchRejections?.length) {
    tasks.push(
      publishLaunchRejectionNotices(baseInput, input.launchRejections).catch((error) => {
        logPostCommitFailure("edit_post_commit.launch_rejection_notice", baseInput, error);
      }),
    );
  }
  const nextConnector = nextInteraction.blockRevision ? undefined : connectorForCommand(input.body);
  const prevConnector = prevInteraction.blockRevision ? undefined : connectorForCommand(input.previousBody);
  // Historical connector calls are immutable execution traces; editing a block
  // that already held a connector invocation must never replay it.
  if (connectorEditShouldReplay(Boolean(prevConnector), Boolean(nextConnector?.commands)) && nextConnector?.commands) {
    tasks.push(
      nextConnector.commands.run({ ...baseInput, senderKind: "user", senderId: input.actorUserId }).catch((error) => {
        logPostCommitFailure(`edit_post_commit.connector.${nextConnector.id}`, baseInput, error);
      }),
    );
  }
  if (
    extractCollaboratorDeclarationBlocks(input.previousBody).length > 0 ||
    extractCollaboratorDeclarationBlocks(input.body).length > 0
  ) {
    tasks.push(
      reconcileInlineCollaboratorBlockDelta({
        previousBody: input.previousBody,
        body: input.body,
        port: createChannelCollaboratorReconcilePort({
          env: input.env as Env,
          channelId: input.channelId,
          actorUserId: input.actorUserId,
          requestId: `edit:${input.messageId}:${input.editedAt || ""}`,
        }),
      }).catch((error) => {
        logPostCommitFailure("edit_post_commit.inline_collaborators", baseInput, error);
      }),
    );
  }
  if (hasBirthplaceDeclarationCandidates(input.previousBody)) {
    tasks.push(
      reconcileBirthplaceSummonEditDelta({
        sourceMessageId: input.messageId,
        previousBody: input.previousBody,
        body: input.body,
        port: createChannelCollaboratorReconcilePort({
          env: input.env as Env,
          channelId: input.channelId,
          actorUserId: input.actorUserId,
          requestId: `birthplace-edit:${input.messageId}:${input.editedAt || ""}`,
        }),
      }).catch((error) => {
        logPostCommitFailure("edit_post_commit.birthplace_summon", baseInput, error);
      }),
    );
  }
  const allowedShareOrigins = shareLinkOrigins(input.env);
  const prevPageReferences = new Set(pageReferencesIn(input.previousBody));
  const addedPageReferences = pageReferencesIn(input.body).filter((pageId) => !prevPageReferences.has(pageId));
  const prevShortPageReferences = new Set(pageShortIdReferencesIn(input.previousBody, { allowedOrigins: allowedShareOrigins }));
  const addedShortPageReferences = pageShortIdReferencesIn(input.body, { allowedOrigins: allowedShareOrigins })
    .filter((publicId) => !prevShortPageReferences.has(publicId));
  if (addedPageReferences.length > 0 || addedShortPageReferences.length > 0) {
    tasks.push(
      new PostgresPageRepository(createPostgresAuthorityDatabase(input.env, {
        applicationName: "xmatrix-page-references", statementTimeoutMs: 5_000,
        transactionTimeoutMs: 10_000, lockTimeoutMs: 2_000,
      })).linkReferences({
        requestId: crypto.randomUUID(),
        conversationId: input.channelId,
        principal: { kind: "user", id: input.actorUserId },
        pageIds: addedPageReferences,
        shortPageIds: addedShortPageReferences,
      }).catch((error) => {
        logPostCommitFailure("edit_post_commit.page_references", baseInput, error);
      }),
    );
  }
  if (hasNornRunLine(input.body) || hasNornRunLine(input.previousBody)) {
    tasks.push(
      syncChannelMessageNornPrograms({ ...baseInput, previousBody: input.previousBody }).catch((error): { refusal: string } => {
        logPostCommitFailure("edit_post_commit.norn_sync", baseInput, error);
        return { refusal: "The program could not be updated. Save the edit again." };
      }).then(async (synced) => {
        if (synced?.refusal) {
          await recordNornStartRefusal(baseInput, synced.refusal);
        } else if (synced !== undefined) {
          await recordCommandResult(baseInput.env as Env, {
            channelId: baseInput.channelId,
            messageId: baseInput.messageId,
            key: "norn-start",
            entry: { note: { text: "", code: "norn_start_refused", cleared: true } },
          });
        }
      }).catch((error) => {
        logPostCommitFailure("edit_post_commit.norn_refusal_notice", baseInput, error);
      }),
    );
  }
  if (nextInteraction.refused === "retired_control_syntax" && prevInteraction.refused !== "retired_control_syntax") {
    tasks.push(
      dispatchProductAgentSystemNotice({
        ...baseInput,
        sourceMessageId: input.messageId,
        body: RETIRED_AGENT_CONTROL_NOTICE,
        replyToMessageId: input.messageId,
      }).catch((error) => {
        logPostCommitFailure("edit_post_commit.retired_control_notice", baseInput, error);
      }),
    );
  }
  if (
    !input.launchRejections?.length &&
    (input.wokenInstanceCount ?? 0) === 0 &&
    summonMentions(input.body).length === 0 &&
    isAutoSummonCandidateBody(input.body)
  ) {
    tasks.push(
      startNewConversation({
        inputVersion: input.entityVersion,
        env: input.env,
        channelId: input.channelId,
        messageId: input.messageId,
        body: input.body,
        actorUserId: input.actorUserId,
        senderKind: "user",
      }).catch((error) => {
        logPostCommitFailure("edit_post_commit.auto_summon", baseInput, error);
      }),
    );
  }
  if (tasks.length > 0) {
    await Promise.all(tasks);
  }
}

export interface ProductMessageTombstonePostCommitInput {
  readonly env: ProductAgentMentionAuthorityEnv;
  readonly channelId: string;
  readonly messageId: string;
  readonly actorUserId: string;
  readonly committedAt?: string;
}

/**
 * Post-commit hook when a Human deletes or recalls a Channel block:
 * stops any live Agent Instances whose birthplace was that block (`Doc -> Runtime` symmetry).
 */
export async function dispatchProductMessageTombstonePostCommit(
  input: ProductMessageTombstonePostCommitInput,
): Promise<void> {
  if (!input.actorUserId || !input.messageId) return;
  await reconcileBirthplaceBlockDeleted({
    sourceMessageId: input.messageId,
    port: createChannelCollaboratorReconcilePort({
      env: input.env as Env,
      channelId: input.channelId,
      actorUserId: input.actorUserId,
      requestId: `birthplace-delete:${input.messageId}:${input.committedAt || ""}`,
    }),
    isHumanAuthor: true,
  }).catch((error) => {
    captureServerErrorDiagnostic("tombstone_post_commit.birthplace_stop", error, {
      channelId: input.channelId,
      messageId: input.messageId,
      actorUserId: input.actorUserId,
    });
  });
}

/** Schedules a best-effort post-commit task on Cloudflare `executionCtx.waitUntil`, or awaits it in tests. */
export async function scheduleBestEffortPostCommit(
  ctx: { readonly executionCtx?: { waitUntil?: (promise: Promise<unknown>) => void } },
  task: Promise<unknown>,
): Promise<void> {
  const safeTask = task.catch(() => {
    /* best-effort post-commit reconciliation */
  });
  let scheduled = false;
  try {
    if (typeof ctx.executionCtx?.waitUntil === "function") {
      ctx.executionCtx.waitUntil(safeTask);
      scheduled = true;
    }
  } catch {
    /* Hono throws when executionCtx is unavailable in unit tests */
  }
  if (!scheduled) await safeTask;
}
