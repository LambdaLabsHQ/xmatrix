import {
  claimDueMessageSummonDispatches,
  ControlError,
  countMessageSummonDispatches,
  lostBeforeCommit,
  readMessageSummonDispatch,
  rescheduleMessageSummonDispatch,
  settleMessageSummonDispatch,
  type AuthorityDatabase,
  type MessageSummonDispatchRecord,
} from "@xmatrix/db";

import { wakeAgentLaunchCoordinator } from "./agent-launch-coordinator-wake";
import { dispatchProductAgentSystemNotice } from "./product-agent-mention-authority-adapter";
import { publishLaunchRejectionNotices, unconfirmedLaunchNoticeBody } from "./product-message-post-commit";
import {
  dispatchRegistrationLaunchForSummon,
  isStaleSourceLaunchCode,
  readLatestCommittedMessage,
  type MessageLaunchRejection,
} from "./registration-launch-dispatch";
import { runtimePlacement } from "./runtime";
import { captureServerErrorDiagnostic } from "./server-error-diagnostic";
import type { Env } from "./types";

export const MAX_SUMMON_FAST_STALE_RETRIES = 2;
export const MAX_SUMMON_DISPATCH_ATTEMPTS = 8;
export const SUMMON_TRANSIENT_BACKOFF_MS = [1_000, 2_000, 5_000, 10_000, 30_000] as const;
const STALE_RESCHEDULE_DELAY_MS = 500;

export interface ReconcileMessageSummonPorts {
  readonly claimDue: typeof claimDueMessageSummonDispatches;
  readonly readOne: typeof readMessageSummonDispatch;
  readonly settle: typeof settleMessageSummonDispatch;
  readonly reschedule: typeof rescheduleMessageSummonDispatch;
  readonly countForMessage: typeof countMessageSummonDispatches;
  readonly readLatestMessage: typeof readLatestCommittedMessage;
  readonly dispatchSummon: typeof dispatchRegistrationLaunchForSummon;
  readonly publishRejections: typeof publishLaunchRejectionNotices;
  readonly publishNotice: typeof dispatchProductAgentSystemNotice;
  readonly wakeCoordinator: typeof wakeAgentLaunchCoordinator;
}

const DEFAULT_PORTS: ReconcileMessageSummonPorts = {
  claimDue: claimDueMessageSummonDispatches,
  readOne: readMessageSummonDispatch,
  settle: settleMessageSummonDispatch,
  reschedule: rescheduleMessageSummonDispatch,
  countForMessage: countMessageSummonDispatches,
  readLatestMessage: readLatestCommittedMessage,
  dispatchSummon: dispatchRegistrationLaunchForSummon,
  publishRejections: publishLaunchRejectionNotices,
  publishNotice: dispatchProductAgentSystemNotice,
  wakeCoordinator: wakeAgentLaunchCoordinator,
};

export interface ReconcileMessageSummonOptions {
  readonly messageId?: string;
  readonly senderKind?: "user" | "agent" | "system";
  readonly publishRejections?: boolean;
  readonly scheduleBackground?: (task: Promise<unknown>) => void;
  readonly maxFastStaleRetries?: number;
  readonly armLeaseBackup?: boolean;
}

export interface ReconcileMessageSummonResult {
  readonly claimedCount: number;
  readonly settledCount: number;
  readonly rejected: MessageLaunchRejection[];
  readonly pendingRemain: boolean;
}

function isRetryableStaleError(error: unknown): error is ControlError {
  return error instanceof ControlError && (
    isStaleSourceLaunchCode(error.code)
    || error.code === "registration_launch_aborted"
    || error.code === "registration_launch_changed"
  );
}

function errorCodeOf(error: unknown): string {
  if (error instanceof ControlError && error.code) return error.code.slice(0, 200);
  if (error && typeof error === "object" && "code" in error && typeof (error as { code?: unknown }).code === "string") {
    return String((error as { code: string }).code).slice(0, 200);
  }
  return (error instanceof Error ? error.name : "unknown_error").slice(0, 200);
}

async function processClaimedSummon(
  env: Env,
  database: AuthorityDatabase,
  initialRow: MessageSummonDispatchRecord,
  options: ReconcileMessageSummonOptions,
  ports: ReconcileMessageSummonPorts,
): Promise<{ readonly settled: boolean; readonly rejected: MessageLaunchRejection[]; readonly rescheduled: boolean }> {
  const maxStaleRetries = options.maxFastStaleRetries ?? MAX_SUMMON_FAST_STALE_RETRIES;
  const senderKind = options.senderKind ?? "user";
  let row = initialRow;
  let staleRetries = 0;

  for (;;) {
    let latest: { body: string; entityVersion: number } | null;
    try {
      latest = await ports.readLatestMessage(env, {
        channelId: row.channelId,
        messageId: row.messageId,
        actorUserId: row.actorUserId,
      });
    } catch (error) {
      return handleSummonFailure(env, database, row, undefined, error, ports);
    }

    if (latest === null) {
      const fresh = await ports.readOne(database, row.summonId);
      if (!fresh || fresh.state !== "pending") return { settled: false, rejected: [], rescheduled: false };
      await ports.settle(database, {
        summonId: row.summonId,
        state: "aborted",
        outcome: "message_tombstoned",
        lastErrorCode: "message_unavailable",
      });
      return { settled: true, rejected: [], rescheduled: false };
    }

    if (latest.entityVersion > row.sourceRevision) {
      const fresh = await ports.readOne(database, row.summonId);
      if (!fresh || fresh.state !== "pending") return { settled: false, rejected: [], rescheduled: false };
      row = fresh;
    }

    let staleCode: string | undefined;
    try {
      const result = await ports.dispatchSummon({
        env,
        channelId: row.channelId,
        messageId: row.messageId,
        body: latest.body,
        actorUserId: row.actorUserId,
        summonId: row.summonId,
        selectionIndex: row.selectionIndex,
        sourceRevision: row.sourceRevision,
        ...(options.scheduleBackground ? { scheduleBackground: options.scheduleBackground } : {}),
      });

      const staleRejections: MessageLaunchRejection[] = [];
      const reportableRejections: MessageLaunchRejection[] = [];
      for (const item of result.rejected) {
        if (isStaleSourceLaunchCode(item.code)) staleRejections.push(item);
        else reportableRejections.push(item);
      }

      if (result.prepared.length > 0) {
        await ports.settle(database, { summonId: row.summonId, state: "settled", outcome: "prepared" });
        return { settled: true, rejected: reportableRejections, rescheduled: false };
      }
      if (result.reused.length > 0) {
        await ports.settle(database, { summonId: row.summonId, state: "settled", outcome: "reused" });
        return { settled: true, rejected: reportableRejections, rescheduled: false };
      }
      if (reportableRejections.length > 0) {
        if (options.publishRejections !== false) {
          await ports.publishRejections(
            {
              env,
              channelId: row.channelId,
              messageId: row.messageId,
              body: latest.body,
              actorUserId: row.actorUserId,
              senderKind,
            },
            reportableRejections,
          );
        }
        await ports.settle(database, {
          summonId: row.summonId,
          state: "settled",
          outcome: "rejected",
          lastErrorCode: reportableRejections[0]!.code.slice(0, 200),
        });
        return { settled: true, rejected: reportableRejections, rescheduled: false };
      }
      if (staleRejections.length > 0) {
        staleCode = staleRejections[0]!.code;
      } else {
        // Neither prepared, reused, nor rejected: check if the summon moved to a newer revision or vanished.
        const fresh = await ports.readOne(database, row.summonId);
        if (!fresh || fresh.state !== "pending") return { settled: false, rejected: [], rescheduled: false };
        if (fresh.sourceRevision > row.sourceRevision && staleRetries < maxStaleRetries) {
          row = fresh;
          staleRetries += 1;
          continue;
        }
        await ports.settle(database, {
          summonId: row.summonId,
          state: "aborted",
          outcome: "removed",
          lastErrorCode: "selection_missing",
        });
        return { settled: true, rejected: [], rescheduled: false };
      }
    } catch (error) {
      if (isRetryableStaleError(error)) {
        staleCode = error.code;
      } else if (error instanceof ControlError && error.code === "invocation_source_unavailable") {
        await ports.settle(database, {
          summonId: row.summonId,
          state: "aborted",
          outcome: "message_tombstoned",
          lastErrorCode: error.code,
        });
        return { settled: true, rejected: [], rescheduled: false };
      } else {
        return handleSummonFailure(env, database, row, latest.body, error, ports);
      }
    }

    if (staleCode !== undefined) {
      const retry = await handleStaleSummon(database, row, staleRetries, maxStaleRetries, staleCode, ports);
      if (retry.action === "retry") {
        row = retry.row;
        staleRetries += 1;
        continue;
      }
      return { settled: false, rejected: [], rescheduled: retry.action === "rescheduled" };
    }
  }
}

async function handleStaleSummon(
  database: AuthorityDatabase,
  row: MessageSummonDispatchRecord,
  staleRetries: number,
  maxStaleRetries: number,
  code: string,
  ports: ReconcileMessageSummonPorts,
): Promise<{ readonly action: "retry"; readonly row: MessageSummonDispatchRecord } | { readonly action: "stopped" | "rescheduled" }> {
  const fresh = await ports.readOne(database, row.summonId);
  if (!fresh || fresh.state !== "pending") return { action: "stopped" };
  if (staleRetries < maxStaleRetries) return { action: "retry", row: fresh };
  await ports.reschedule(database, {
    summonId: row.summonId,
    delayMs: STALE_RESCHEDULE_DELAY_MS,
    lastErrorCode: code.slice(0, 200),
  });
  return { action: "rescheduled" };
}

async function handleSummonFailure(
  env: Env,
  database: AuthorityDatabase,
  row: MessageSummonDispatchRecord,
  body: string | undefined,
  error: unknown,
  ports: ReconcileMessageSummonPorts,
): Promise<{ readonly settled: boolean; readonly rejected: MessageLaunchRejection[]; readonly rescheduled: boolean }> {
  const code = errorCodeOf(error);
  if (row.attempt >= MAX_SUMMON_DISPATCH_ATTEMPTS) {
    const diagnostic = captureServerErrorDiagnostic("launch.dispatch.message_summon", error, {
      channelId: row.channelId,
      messageId: row.messageId,
      summonId: row.summonId,
    });
    const databaseFailure = lostBeforeCommit(error) ? { attempts: row.attempt, definite: true } : undefined;
    await ports.publishNotice({
      env,
      channelId: row.channelId,
      sourceMessageId: row.messageId,
      body: unconfirmedLaunchNoticeBody(error, diagnostic.diagnosticId, databaseFailure),
      actorUserId: row.actorUserId,
    }).catch((noticeError: unknown) => {
      captureServerErrorDiagnostic("launch.dispatch.message_summon_notice", noticeError, {
        channelId: row.channelId,
        messageId: row.messageId,
        summonId: row.summonId,
      });
    });
    await ports.settle(database, {
      summonId: row.summonId,
      state: "settled",
      outcome: "rejected",
      lastErrorCode: code,
    });
    return { settled: true, rejected: [], rescheduled: false };
  }

  const delayMs = SUMMON_TRANSIENT_BACKOFF_MS[Math.min(Math.max(0, row.attempt - 1), SUMMON_TRANSIENT_BACKOFF_MS.length - 1)]!;
  console.warn("Durable message summon dispatch failed transiently; rescheduling", {
    channelId: row.channelId,
    messageId: row.messageId,
    summonId: row.summonId,
    attempt: row.attempt,
    delayMs,
    errorCode: code,
    hasBody: body !== undefined,
  });
  await ports.reschedule(database, {
    summonId: row.summonId,
    delayMs,
    lastErrorCode: code,
  });
  return { settled: false, rejected: [], rescheduled: true };
}

/**
 * Reconcile due durable summon dispatches for a Channel (or a single message on the
 * append/edit fast path). Every claimed summon executes against its exact aligned
 * `selection_index` and latest committed message body; stale live-typing edits retry
 * cleanly in place, removed summons abort silently, and transient failures back off
 * to the Channel Launch Coordinator.
 */
export async function reconcileMessageSummonDispatches(
  env: Env,
  database: AuthorityDatabase,
  channelId: string,
  options: ReconcileMessageSummonOptions = {},
  ports: ReconcileMessageSummonPorts = DEFAULT_PORTS,
): Promise<ReconcileMessageSummonResult> {
  const claimed = await ports.claimDue(database, {
    channelId,
    ...(options.messageId ? { messageId: options.messageId } : {}),
  });
  if (!claimed.length) {
    return { claimedCount: 0, settledCount: 0, rejected: [], pendingRemain: false };
  }

  // Arm a coordinator backup while the fast-path lease is held so even an isolate
  // eviction mid-Jev recovers automatically once the 30s lease expires.
  if (options.messageId && options.armLeaseBackup !== false && options.scheduleBackground) {
    try {
      options.scheduleBackground(
        ports.wakeCoordinator(env, channelId, ["messageSummon"]).catch(() => undefined),
      );
    } catch {
      // Best-effort backup; final pendingRemain check below wakes synchronously if needed.
    }
  }

  let settledCount = 0;
  let anyRescheduled = false;
  const rejected: MessageLaunchRejection[] = [];

  for (const row of claimed) {
    const outcome = await processClaimedSummon(env, database, row, options, ports);
    if (outcome.settled) settledCount += 1;
    if (outcome.rescheduled) anyRescheduled = true;
    if (outcome.rejected.length > 0) rejected.push(...outcome.rejected);
  }

  let pendingRemain = anyRescheduled;
  if (!pendingRemain && options.messageId) {
    const counts = await ports.countForMessage(database, { channelId, messageId: options.messageId }).catch(() => undefined);
    if (counts && counts.pending > 0) pendingRemain = true;
  }

  if (pendingRemain && options.messageId) {
    await ports.wakeCoordinator(env, channelId, ["messageSummon"]).catch((error: unknown) => {
      console.warn("Message summon coordinator handover wake failed", {
        channelId,
        messageId: options.messageId,
        error: error instanceof Error ? error.message : String(error),
      });
    });
  }

  return { claimedCount: claimed.length, settledCount, rejected, pendingRemain };
}

/**
 * Fast-path entrypoint after a message append commits.
 * Returns `null` when no durable summon rows exist for the message (pre-migration or
 * mocked DB), allowing callers to fall back cleanly to legacy dispatch.
 */
export async function reconcileMessageSummonsAfterAppend(
  env: Env,
  input: {
    readonly channelId: string;
    readonly messageId: string;
    readonly senderKind: "user" | "agent" | "system";
    readonly scheduleBackground?: (task: Promise<unknown>) => void;
    readonly database?: AuthorityDatabase;
  },
  ports: ReconcileMessageSummonPorts = DEFAULT_PORTS,
): Promise<{ readonly selectionCount: number; readonly rejected: MessageLaunchRejection[] } | null> {
  const database = input.database ?? runtimePlacement(env).database;
  const counts = await ports.countForMessage(database, { channelId: input.channelId, messageId: input.messageId });
  if (counts.total === 0) return null;
  if (counts.pending === 0) return { selectionCount: counts.active, rejected: [] };
  const result = await reconcileMessageSummonDispatches(env, database, input.channelId, {
    messageId: input.messageId,
    senderKind: input.senderKind,
    publishRejections: false,
    ...(input.scheduleBackground ? { scheduleBackground: input.scheduleBackground } : {}),
  }, ports);
  return {
    selectionCount: Math.max(counts.active, result.claimedCount),
    rejected: result.rejected,
  };
}

/**
 * Fast-path entrypoint after a message edit commits (single-block or document patch).
 * Reconciles BOTH newly added summons and surviving pending summons whose initial
 * append dispatch hit a live-typing edit race.
 * Returns `null` when no durable rows exist (pre-migration message) so the caller can
 * fall back to legacy `dispatchEditAddedSummons`.
 */
export async function reconcileMessageSummonsAfterEdit(
  env: Env,
  input: {
    readonly channelId: string;
    readonly messageId: string;
    readonly database?: AuthorityDatabase;
  },
  ports: ReconcileMessageSummonPorts = DEFAULT_PORTS,
): Promise<MessageLaunchRejection[] | null> {
  const database = input.database ?? runtimePlacement(env).database;
  const counts = await ports.countForMessage(database, { channelId: input.channelId, messageId: input.messageId });
  if (counts.total === 0) return null;
  if (counts.pending === 0) return [];
  const result = await reconcileMessageSummonDispatches(env, database, input.channelId, {
    messageId: input.messageId,
    senderKind: "user",
    publishRejections: false,
  }, ports);
  return result.rejected;
}
