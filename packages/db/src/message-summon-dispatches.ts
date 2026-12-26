import {
  ACTIVE_RUN_STATUS_SQL,
  agentInvocationSelectionWireOk,
  diffBirthplaceSummonDelta,
  hasBirthplaceDeclarationCandidates,
  operationalMentionContext,
  selectionLaunchConditions,
  summonMentions,
  type AgentInvocationSelections,
  type BirthplaceLiveInstance,
} from "@xmatrix/protocol";
import type { AuthorityDatabase, DatabaseTransaction } from "./contracts.js";
import { retryTransactionBeforeCommit } from "./transaction-recovery.js";
import { storedIso as iso } from "./stored-values.js";

const MAX_MESSAGE_SUMMONS = 32;
const DEFAULT_CLAIM_LIMIT = 32;
const DEFAULT_LEASE_SECONDS = 30;

export type MessageSummonDispatchState = "pending" | "settled" | "aborted";
export type MessageSummonDispatchOutcome =
  | "prepared"
  | "reused"
  | "rejected"
  | "removed"
  | "message_tombstoned";

export interface OrderedSummonSpan {
  readonly selectionIndex: number;
  readonly start: number;
  readonly end: number;
  readonly summonText: string;
  readonly normalizedSummon: string;
}

export interface ExistingMessageSummonRow {
  readonly summonId: string;
  readonly selectionIndex: number;
  readonly summonText: string;
  readonly normalizedSummon: string;
  readonly state: MessageSummonDispatchState;
}

export interface MessageSummonDispatchRecord {
  readonly summonId: string;
  readonly spaceId: string;
  readonly channelId: string;
  readonly messageId: string;
  readonly selectionIndex: number;
  readonly summonText: string;
  readonly normalizedSummon: string;
  readonly actorUserId: string;
  readonly sourceRevision: number;
  readonly sourceBodyHash: string;
  readonly state: MessageSummonDispatchState;
  readonly outcome?: MessageSummonDispatchOutcome;
  readonly attempt: number;
  readonly nextAttemptAt: string;
  readonly leaseUntil?: string;
  readonly lastErrorCode?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly settledAt?: string;
}

export interface MessageSummonAlignmentPlan {
  readonly keep: ReadonlyArray<{
    readonly summonId: string;
    readonly selectionIndex: number;
    readonly summonText: string;
    readonly normalizedSummon: string;
  }>;
  readonly abort: readonly string[];
  readonly insert: ReadonlyArray<{
    readonly selectionIndex: number;
    readonly summonText: string;
    readonly normalizedSummon: string;
  }>;
}

export const MESSAGE_SUMMON_PENDING_SQL = `summon.state='pending'`;
export const MESSAGE_SUMMON_DUE_AT_SQL = `GREATEST(summon.next_attempt_at, COALESCE(summon.lease_until, summon.next_attempt_at))`;

export function normalizeSummonKey(text: string): string {
  return text.trim().toLowerCase();
}

function headSpanOfSummon(mention: { start: number; end: number; text: string }): { start: number; end: number; text: string } {
  const space = mention.text.search(/\s/u);
  if (space < 0) return mention;
  const end = mention.start + space;
  return { start: mention.start, end, text: mention.text.slice(0, space) };
}

/**
 * Extract ordered operational summon spans matching `readMessageInvocationSelections`
 * ordering: explicit picker selections (if any) merged with non-overlapping text summons
 * sorted by UTF-16 `start` offset and capped at 32 entries.
 */
export function extractOrderedSummonSpans(
  body: string,
  invocationSelections?: AgentInvocationSelections,
): OrderedSummonSpan[] {
  if (!body) return [];
  const context = operationalMentionContext(body);
  const explicit = (invocationSelections?.selections ?? []).filter((sel) =>
    agentInvocationSelectionWireOk(body, sel, undefined, context),
  );
  const derivedRaw = summonMentions(body).filter((mention) => {
    const head = headSpanOfSummon(mention);
    const wireCandidate = agentInvocationSelectionWireOk(body, head, undefined, context)
      ? head
      : { start: mention.start, end: mention.end, text: mention.text };
    return agentInvocationSelectionWireOk(body, wireCandidate, undefined, context)
      && explicit.every((sel) => mention.end <= sel.start || mention.start >= sel.end);
  });
  const combined = [
    ...explicit.map((sel) => ({ start: sel.start, end: sel.end, text: sel.text })),
    ...derivedRaw.map((mention) => ({ start: mention.start, end: mention.end, text: mention.text })),
  ]
    .sort((left, right) => left.start - right.start)
    .slice(0, MAX_MESSAGE_SUMMONS);

  const out: OrderedSummonSpan[] = [];
  for (const item of combined) {
    const end = selectionLaunchConditions(body, item).end;
    const summonText = body.slice(item.start, end);
    const normalizedSummon = normalizeSummonKey(summonText);
    if (!normalizedSummon) continue;
    out.push({
      selectionIndex: out.length,
      start: item.start,
      end,
      summonText,
      normalizedSummon,
    });
  }
  return out;
}

/**
 * Deterministic order-preserving LCS alignment between existing active summons
 * and the edited message's summon list.
 *
 * Ties break in favor of keeping `'settled'` rows bound to their summon text
 * (preventing duplicate launches) and preserving earlier indices.
 */
export function alignMessageSummonDispatches(
  existing: readonly ExistingMessageSummonRow[],
  incoming: readonly OrderedSummonSpan[],
  options: { readonly allowNewLaunches: boolean },
): MessageSummonAlignmentPlan {
  const active = existing.filter((row) => row.state !== "aborted");
  const n = active.length;
  const m = incoming.length;

  // Score = (matchCount * 1024) + settledMatchCount so maximum LCS length wins
  // first, and among equal-length LCS alignments keeping settled launches wins.
  const dp: number[][] = Array.from({ length: n + 1 }, () => Array.from({ length: m + 1 }, () => 0));
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      let best = Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);
      if (active[i]!.normalizedSummon === incoming[j]!.normalizedSummon) {
        const gain = 1024 + (active[i]!.state === "settled" ? 1 : 0);
        best = Math.max(best, dp[i + 1]![j + 1]! + gain);
      }
      dp[i]![j] = best;
    }
  }

  const keep: Array<{
    readonly summonId: string;
    readonly selectionIndex: number;
    readonly summonText: string;
    readonly normalizedSummon: string;
  }> = [];
  const matchedOld = new Set<number>();
  const matchedNew = new Set<number>();

  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (active[i]!.normalizedSummon === incoming[j]!.normalizedSummon) {
      const gain = 1024 + (active[i]!.state === "settled" ? 1 : 0);
      if (dp[i]![j]! === dp[i + 1]![j + 1]! + gain) {
        matchedOld.add(i);
        matchedNew.add(j);
        keep.push({
          summonId: active[i]!.summonId,
          selectionIndex: incoming[j]!.selectionIndex,
          summonText: incoming[j]!.summonText,
          normalizedSummon: incoming[j]!.normalizedSummon,
        });
        i += 1;
        j += 1;
        continue;
      }
    }
    if (dp[i + 1]![j]! >= dp[i]![j + 1]!) i += 1;
    else j += 1;
  }

  const abort: string[] = [];
  for (let idx = 0; idx < n; idx += 1) {
    if (!matchedOld.has(idx) && active[idx]!.state === "pending") {
      abort.push(active[idx]!.summonId);
    }
  }

  const insert: Array<{
    readonly selectionIndex: number;
    readonly summonText: string;
    readonly normalizedSummon: string;
  }> = [];
  if (options.allowNewLaunches) {
    for (let idx = 0; idx < m; idx += 1) {
      if (!matchedNew.has(idx)) {
        insert.push({
          selectionIndex: incoming[idx]!.selectionIndex,
          summonText: incoming[idx]!.summonText,
          normalizedSummon: incoming[idx]!.normalizedSummon,
        });
      }
    }
  }

  return { keep, abort, insert };
}

function parseDispatchRow(row: Record<string, unknown>): MessageSummonDispatchRecord {
  const outcome = typeof row.outcome === "string" ? row.outcome as MessageSummonDispatchOutcome : undefined;
  const leaseUntil = row.lease_until ? iso(row.lease_until as string | Date) : undefined;
  const lastErrorCode = typeof row.last_error_code === "string" ? row.last_error_code : undefined;
  const settledAt = row.settled_at ? iso(row.settled_at as string | Date) : undefined;
  return {
    summonId: String(row.summon_id),
    spaceId: String(row.space_id),
    channelId: String(row.channel_id),
    messageId: String(row.message_id),
    selectionIndex: Number(row.selection_index),
    summonText: String(row.summon_text),
    normalizedSummon: String(row.normalized_summon),
    actorUserId: String(row.actor_user_id),
    sourceRevision: Number(row.source_revision),
    sourceBodyHash: String(row.source_body_hash),
    state: String(row.state) as MessageSummonDispatchState,
    ...(outcome ? { outcome } : {}),
    attempt: Number(row.attempt),
    nextAttemptAt: iso(row.next_attempt_at as string | Date),
    ...(leaseUntil ? { leaseUntil } : {}),
    ...(lastErrorCode ? { lastErrorCode } : {}),
    createdAt: iso(row.created_at as string | Date),
    updatedAt: iso(row.updated_at as string | Date),
    ...(settledAt ? { settledAt } : {}),
  };
}

function extractSelectionsFromTargetsJson(raw: unknown): AgentInvocationSelections | undefined {
  let obj: unknown = raw;
  if (typeof raw === "string") {
    try { obj = JSON.parse(raw); } catch { return undefined; }
  }
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return undefined;
  const selections = (obj as { selections?: unknown }).selections;
  if (!selections || typeof selections !== "object" || Array.isArray(selections)) return undefined;
  return selections as AgentInvocationSelections;
}

function targetsJsonHasLaunchOrSelections(raw: unknown): boolean {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return false;
  const record = raw as { launch?: unknown; selections?: unknown };
  return record.launch === true || record.selections !== undefined;
}

async function suppressBirthplaceModifiedInsertsInTx(
  tx: DatabaseTransaction,
  input: {
    readonly channelId: string;
    readonly messageId: string;
    readonly previousBody: string;
    readonly nextBody: string;
    readonly inserts: MessageSummonAlignmentPlan["insert"];
  },
): Promise<MessageSummonAlignmentPlan["insert"]> {
  if (!input.inserts.length || !hasBirthplaceDeclarationCandidates(input.previousBody)) {
    return input.inserts;
  }
  const rows = await tx.query({
    name: "message_summon_birthplace_live_v1",
    text: `SELECT DISTINCT ON (intent.instance_id)
        intent.instance_id, i.channel_instance_id, intent.selection_index,
        COALESCE(NULLIF(intent.display_name, ''), NULLIF(r.metadata_json->>'agentName', ''), 'agent') AS agent_name
      FROM data.registration_launch_intents intent
      JOIN data.instances i ON i.instance_id = intent.instance_id AND i.channel_id = $1
      JOIN data.runs r ON r.run_id = i.run_id
      WHERE intent.channel_id = $1
        AND intent.source_message_id = $2
        AND intent.state <> 'aborted'
        AND r.status IN (${ACTIVE_RUN_STATUS_SQL})
      ORDER BY intent.instance_id, intent.selection_index ASC NULLS LAST
      LIMIT 32`,
    values: [input.channelId, input.messageId],
    maxRows: 32,
  });
  if (!rows.length) return input.inserts;
  const liveBorn: BirthplaceLiveInstance[] = [];
  for (const row of rows) {
    const ordinal = Number(row.channel_instance_id);
    if (!Number.isSafeInteger(ordinal) || ordinal < 1) continue;
    const selectionIndex = row.selection_index === null || row.selection_index === undefined
      ? undefined
      : Number(row.selection_index);
    liveBorn.push({
      instanceId: String(row.instance_id),
      agent: String(row.agent_name || "agent"),
      ordinal,
      ...(selectionIndex !== undefined && Number.isSafeInteger(selectionIndex) ? { selectionIndex } : {}),
    });
  }
  if (!liveBorn.length) return input.inserts;
  const { modifiedSummonTexts } = diffBirthplaceSummonDelta(input.previousBody, input.nextBody, liveBorn);
  if (!modifiedSummonTexts.length) return input.inserts;
  const suppressedCounts = new Map<string, number>();
  for (const text of modifiedSummonTexts) {
    const key = normalizeSummonKey(text);
    suppressedCounts.set(key, (suppressedCounts.get(key) ?? 0) + 1);
  }
  return input.inserts.filter((entry) => {
    const remaining = suppressedCounts.get(entry.normalizedSummon) ?? 0;
    if (remaining > 0) {
      suppressedCounts.set(entry.normalizedSummon, remaining - 1);
      return false;
    }
    return true;
  });
}

/** Insert durable pending summon rows atomically inside the message append transaction. */
export async function insertMessageSummonDispatchesInTx(
  tx: DatabaseTransaction,
  input: {
    readonly spaceId: string;
    readonly channelId: string;
    readonly messageId: string;
    readonly actorUserId: string;
    readonly body: string;
    readonly bodyHash: string;
    readonly now: string;
    readonly invocationSelections?: AgentInvocationSelections;
  },
): Promise<number> {
  const spans = extractOrderedSummonSpans(input.body, input.invocationSelections);
  if (!spans.length) return 0;
  const summonIds = spans.map(() => `summon:${crypto.randomUUID()}`);
  await tx.query({
    name: "message_summon_dispatches_insert_batch_v1",
    text: `INSERT INTO data.message_summon_dispatches
      (summon_id, space_id, channel_id, message_id, selection_index, summon_text,
       normalized_summon, actor_user_id, source_revision, source_body_hash, state,
       outcome, attempt, next_attempt_at, lease_until, last_error_code,
       created_at, updated_at, settled_at)
      SELECT t.summon_id, $1, $2, $3, t.selection_index, t.summon_text,
        t.normalized_summon, $4, 1, $5, 'pending', NULL, 0, $6::timestamptz,
        NULL, NULL, $6::timestamptz, $6::timestamptz, NULL
      FROM unnest($7::text[], $8::integer[], $9::text[], $10::text[])
        AS t(summon_id, selection_index, summon_text, normalized_summon)`,
    values: [
      input.spaceId,
      input.channelId,
      input.messageId,
      input.actorUserId,
      input.bodyHash,
      input.now,
      summonIds,
      spans.map((s) => s.selectionIndex),
      spans.map((s) => s.summonText),
      spans.map((s) => s.normalizedSummon),
    ],
    maxRows: 0,
  });
  return spans.length;
}

/**
 * Align durable summon rows inside the message edit transaction.
 * Preserves existing `summon_id`s (updating their `selection_index`, `source_revision`,
 * and `source_body_hash`), aborts removed pending summons, suppresses in-place
 * birthplace configuration edits on live born instances, and inserts newly added
 * summons when `allowNewLaunches` is true.
 *
 * For pre-migration messages with zero stored rows and pre-existing summons in
 * `previousBody`, treats `previousBody` summons as already settled so historical
 * messages are never re-launched when edited.
 */
export async function syncMessageSummonDispatchesOnEditInTx(
  tx: DatabaseTransaction,
  input: {
    readonly spaceId: string;
    readonly channelId: string;
    readonly messageId: string;
    readonly actorUserId?: string;
    readonly entityVersion: number;
    readonly bodyHash: string;
    readonly previousBody: string;
    readonly nextBody: string;
    readonly allowNewLaunches: boolean;
    readonly now: string;
    readonly previousInvocationSelections?: AgentInvocationSelections;
    readonly nextInvocationSelections?: AgentInvocationSelections;
  },
): Promise<{ readonly pendingCount: number }> {
  const prevSpans = extractOrderedSummonSpans(input.previousBody, input.previousInvocationSelections);
  const nextSpans = extractOrderedSummonSpans(input.nextBody, input.nextInvocationSelections);
  const existingRows = await tx.query({
    name: "message_summon_dispatches_lock_for_edit_v1",
    text: `SELECT summon_id, selection_index, summon_text, normalized_summon, state
      FROM data.message_summon_dispatches
      WHERE channel_id = $1 AND message_id = $2 AND state <> 'aborted'
      ORDER BY selection_index ASC, created_at ASC
      LIMIT 64 FOR UPDATE`,
    values: [input.channelId, input.messageId],
    maxRows: 64,
  });

  if (existingRows.length === 0 && nextSpans.length === 0) {
    return { pendingCount: 0 };
  }

  let plan: MessageSummonAlignmentPlan;
  if (existingRows.length === 0 && prevSpans.length > 0) {
    // Pre-migration message with already-dispatched summons: align against
    // synthetic settled rows so only genuinely added summons are inserted.
    const syntheticSettled: ExistingMessageSummonRow[] = prevSpans.map((span, idx) => ({
      summonId: `legacy:${idx}`,
      selectionIndex: span.selectionIndex,
      summonText: span.summonText,
      normalizedSummon: span.normalizedSummon,
      state: "settled",
    }));
    const rawPlan = alignMessageSummonDispatches(syntheticSettled, nextSpans, {
      allowNewLaunches: input.allowNewLaunches && Boolean(input.actorUserId),
    });
    plan = { keep: [], abort: [], insert: rawPlan.insert };
  } else {
    const existing: ExistingMessageSummonRow[] = existingRows.map((row) => ({
      summonId: String(row.summon_id),
      selectionIndex: Number(row.selection_index),
      summonText: String(row.summon_text),
      normalizedSummon: String(row.normalized_summon),
      state: String(row.state) as MessageSummonDispatchState,
    }));
    plan = alignMessageSummonDispatches(existing, nextSpans, {
      allowNewLaunches: input.allowNewLaunches && Boolean(input.actorUserId),
    });
  }

  const insertsToWrite = await suppressBirthplaceModifiedInsertsInTx(tx, {
    channelId: input.channelId,
    messageId: input.messageId,
    previousBody: input.previousBody,
    nextBody: input.nextBody,
    inserts: plan.insert,
  });

  if (plan.keep.length > 0) {
    await tx.query({
      name: "message_summon_dispatches_align_keep_v1",
      text: `UPDATE data.message_summon_dispatches d
        SET selection_index = u.selection_index,
            summon_text = u.summon_text,
            normalized_summon = u.normalized_summon,
            source_revision = $1,
            source_body_hash = $2,
            updated_at = GREATEST(d.updated_at, $3::timestamptz)
        FROM unnest($4::text[], $5::integer[], $6::text[], $7::text[])
          AS u(summon_id, selection_index, summon_text, normalized_summon)
        WHERE d.summon_id = u.summon_id`,
      values: [
        input.entityVersion,
        input.bodyHash,
        input.now,
        plan.keep.map((k) => k.summonId),
        plan.keep.map((k) => k.selectionIndex),
        plan.keep.map((k) => k.summonText),
        plan.keep.map((k) => k.normalizedSummon),
      ],
      maxRows: 0,
    });
  }

  if (plan.abort.length > 0) {
    await tx.query({
      name: "message_summon_dispatches_abort_removed_v1",
      text: `UPDATE data.message_summon_dispatches
        SET state = 'aborted',
            outcome = 'removed',
            lease_until = NULL,
            settled_at = GREATEST(created_at, $2::timestamptz),
            updated_at = GREATEST(updated_at, $2::timestamptz)
        WHERE summon_id = ANY($1::text[]) AND state = 'pending'`,
      values: [plan.abort, input.now],
      maxRows: 0,
    });
  }

  if (insertsToWrite.length > 0 && input.actorUserId) {
    const newIds = insertsToWrite.map(() => `summon:${crypto.randomUUID()}`);
    await tx.query({
      name: "message_summon_dispatches_insert_edit_v1",
      text: `INSERT INTO data.message_summon_dispatches
        (summon_id, space_id, channel_id, message_id, selection_index, summon_text,
         normalized_summon, actor_user_id, source_revision, source_body_hash, state,
         outcome, attempt, next_attempt_at, lease_until, last_error_code,
         created_at, updated_at, settled_at)
        SELECT t.summon_id, $1, $2, $3, t.selection_index, t.summon_text,
          t.normalized_summon, $4, $5, $6, 'pending', NULL, 0, $7::timestamptz,
          NULL, NULL, $7::timestamptz, $7::timestamptz, NULL
        FROM unnest($8::text[], $9::integer[], $10::text[], $11::text[])
          AS t(summon_id, selection_index, summon_text, normalized_summon)`,
      values: [
        input.spaceId,
        input.channelId,
        input.messageId,
        input.actorUserId,
        input.entityVersion,
        input.bodyHash,
        input.now,
        newIds,
        insertsToWrite.map((ins) => ins.selectionIndex),
        insertsToWrite.map((ins) => ins.summonText),
        insertsToWrite.map((ins) => ins.normalizedSummon),
      ],
      maxRows: 0,
    });
  }

  const keptPending = existingRows.filter(
    (row) => row.state === "pending" && plan.keep.some((k) => k.summonId === String(row.summon_id)),
  ).length;
  return { pendingCount: keptPending + insertsToWrite.length };
}

/** Shared guard for single-block edits and document-patch batch edits to avoid extra DB queries on plain prose edits. */
export async function maybeSyncMessageSummonDispatchesOnEditInTx(
  tx: DatabaseTransaction,
  input: {
    readonly spaceId: string;
    readonly channelId: string;
    readonly messageId: string;
    readonly principal: { readonly kind: "user" | "agent"; readonly id: string };
    readonly entityVersion: number;
    readonly bodyHash: string;
    readonly previousBody?: string | null;
    readonly nextBody?: string | null;
    readonly launch?: boolean;
    readonly existingTargetsJson?: unknown;
    readonly nextTargetsJson?: string;
    readonly now: string;
  },
): Promise<void> {
  if (typeof input.previousBody !== "string" || typeof input.nextBody !== "string" || input.previousBody === input.nextBody) {
    return;
  }
  const previousSelections = extractSelectionsFromTargetsJson(input.existingTargetsJson);
  const nextSelections = extractSelectionsFromTargetsJson(input.nextTargetsJson) ?? previousSelections;
  const touchesSummons = targetsJsonHasLaunchOrSelections(input.existingTargetsJson)
    || input.nextTargetsJson !== undefined
    || summonMentions(input.previousBody).length > 0
    || summonMentions(input.nextBody).length > 0;
  if (!touchesSummons) return;
  await syncMessageSummonDispatchesOnEditInTx(tx, {
    spaceId: input.spaceId,
    channelId: input.channelId,
    messageId: input.messageId,
    ...(input.principal.kind === "user" ? { actorUserId: input.principal.id } : {}),
    entityVersion: input.entityVersion,
    bodyHash: input.bodyHash,
    previousBody: input.previousBody,
    nextBody: input.nextBody,
    allowNewLaunches: input.principal.kind === "user" && input.launch === true,
    now: input.now,
    ...(previousSelections ? { previousInvocationSelections: previousSelections } : {}),
    ...(nextSelections ? { nextInvocationSelections: nextSelections } : {}),
  });
}

/** Abort any pending summons for a recalled or deleted message atomically inside the tombstone transaction. */
export async function abortPendingMessageSummonDispatchesInTx(
  tx: DatabaseTransaction,
  input: {
    readonly channelId: string;
    readonly messageId: string;
    readonly outcome: "message_tombstoned" | "removed";
    readonly now: string;
  },
): Promise<void> {
  await tx.query({
    name: "message_summon_dispatches_abort_message_v1",
    text: `UPDATE data.message_summon_dispatches
      SET state = 'aborted',
          outcome = $3,
          lease_until = NULL,
          settled_at = GREATEST(created_at, $4::timestamptz),
          updated_at = GREATEST(updated_at, $4::timestamptz)
      WHERE channel_id = $1 AND message_id = $2 AND state = 'pending'`,
    values: [input.channelId, input.messageId, input.outcome, input.now],
    maxRows: 0,
  });
}

/** Shared guard for tombstone/recall paths to avoid extra queries when the message had no summons. */
export async function maybeAbortMessageSummonDispatchesOnTombstoneInTx(
  tx: DatabaseTransaction,
  input: {
    readonly channelId: string;
    readonly messageId: string;
    readonly existingTargetsJson?: unknown;
    readonly previousBody?: string | null;
    readonly now: string;
  },
): Promise<void> {
  const hadSummons = targetsJsonHasLaunchOrSelections(input.existingTargetsJson)
    || (typeof input.previousBody === "string" && summonMentions(input.previousBody).length > 0);
  if (!hadSummons) return;
  await abortPendingMessageSummonDispatchesInTx(tx, {
    channelId: input.channelId,
    messageId: input.messageId,
    outcome: "message_tombstoned",
    now: input.now,
  });
}

/** Claim due pending summon dispatches for a channel (or one message) with a short lease. */
export async function claimDueMessageSummonDispatches(
  database: AuthorityDatabase,
  input: {
    readonly channelId: string;
    readonly messageId?: string;
    readonly limit?: number;
    readonly leaseSeconds?: number;
  },
): Promise<MessageSummonDispatchRecord[]> {
  const limit = Math.min(Math.max(1, Math.trunc(input.limit ?? DEFAULT_CLAIM_LIMIT)), 64);
  const leaseSeconds = Math.min(Math.max(5, Math.trunc(input.leaseSeconds ?? DEFAULT_LEASE_SECONDS)), 120);
  const rows = await retryTransactionBeforeCommit(
    database,
    { requestId: `message-summon-claim:${input.channelId}`.slice(0, 200), operation: "message-summon.claim" },
    (tx) => tx.query({
      name: "message_summon_dispatches_claim_due_v1",
      text: `WITH due AS (
          SELECT d.summon_id FROM data.message_summon_dispatches d
          WHERE d.channel_id = $1
            AND ($2::text IS NULL OR d.message_id = $2)
            AND d.state = 'pending'
            AND d.next_attempt_at <= clock_timestamp()
            AND (d.lease_until IS NULL OR d.lease_until < clock_timestamp())
          ORDER BY d.next_attempt_at ASC, d.selection_index ASC, d.summon_id ASC
          LIMIT $3
          FOR UPDATE SKIP LOCKED
        )
        UPDATE data.message_summon_dispatches d
        SET lease_until = clock_timestamp() + make_interval(secs => $4),
            attempt = d.attempt + 1,
            updated_at = GREATEST(d.updated_at, clock_timestamp())
        FROM due
        WHERE d.summon_id = due.summon_id
        RETURNING d.*`,
      values: [input.channelId, input.messageId ?? null, limit, leaseSeconds],
      maxRows: limit,
    }),
  );
  return rows.map((row) => parseDispatchRow(row as Record<string, unknown>));
}

/** Read a single durable summon dispatch row to check its current aligned position and state. */
export async function readMessageSummonDispatch(
  database: AuthorityDatabase,
  summonId: string,
): Promise<MessageSummonDispatchRecord | null> {
  const rows = await database.transaction(
    { requestId: `message-summon-read:${summonId}`.slice(0, 200), operation: "message-summon.read", statement: "single_read" },
    (tx) => tx.query({
      name: "message_summon_dispatches_read_one_v1",
      text: `SELECT * FROM data.message_summon_dispatches WHERE summon_id = $1 LIMIT 1`,
      values: [summonId],
      maxRows: 1,
    }),
  );
  return rows[0] ? parseDispatchRow(rows[0] as Record<string, unknown>) : null;
}

/** Transition a pending summon dispatch row to settled or aborted and clear its lease. */
export async function settleMessageSummonDispatch(
  database: AuthorityDatabase,
  input: {
    readonly summonId: string;
    readonly state: "settled" | "aborted";
    readonly outcome: MessageSummonDispatchOutcome;
    readonly lastErrorCode?: string;
  },
): Promise<void> {
  await retryTransactionBeforeCommit(
    database,
    { requestId: `message-summon-settle:${input.summonId}`.slice(0, 200), operation: "message-summon.settle" },
    (tx) => tx.query({
      name: "message_summon_dispatches_settle_v1",
      text: `UPDATE data.message_summon_dispatches
        SET state = $2,
            outcome = $3,
            lease_until = NULL,
            last_error_code = COALESCE($4, last_error_code),
            settled_at = GREATEST(created_at, clock_timestamp()),
            updated_at = GREATEST(updated_at, clock_timestamp())
        WHERE summon_id = $1 AND state = 'pending'`,
      values: [input.summonId, input.state, input.outcome, input.lastErrorCode ?? null],
      maxRows: 0,
    }),
  );
}

/** Release the lease and schedule a bounded retry for a still-pending summon dispatch. */
export async function rescheduleMessageSummonDispatch(
  database: AuthorityDatabase,
  input: {
    readonly summonId: string;
    readonly delayMs: number;
    readonly lastErrorCode?: string;
  },
): Promise<void> {
  const delaySec = Math.max(0, input.delayMs) / 1000;
  await retryTransactionBeforeCommit(
    database,
    { requestId: `message-summon-reschedule:${input.summonId}`.slice(0, 200), operation: "message-summon.reschedule" },
    (tx) => tx.query({
      name: "message_summon_dispatches_reschedule_v1",
      text: `UPDATE data.message_summon_dispatches
        SET lease_until = NULL,
            next_attempt_at = clock_timestamp() + make_interval(secs => $2::double precision),
            last_error_code = COALESCE($3, last_error_code),
            updated_at = GREATEST(updated_at, clock_timestamp())
        WHERE summon_id = $1 AND state = 'pending'`,
      values: [input.summonId, delaySec, input.lastErrorCode ?? null],
      maxRows: 0,
    }),
  );
}

/** Count durable summon dispatch rows (active + pending) for a single message. */
export async function countMessageSummonDispatches(
  database: AuthorityDatabase,
  input: { readonly channelId: string; readonly messageId: string },
): Promise<{ readonly total: number; readonly active: number; readonly pending: number }> {
  const rows = await database.transaction(
    { requestId: `message-summon-count:${input.messageId}`.slice(0, 200), operation: "message-summon.count", statement: "single_read" },
    (tx) => tx.query({
      name: "message_summon_dispatches_count_v1",
      text: `SELECT
          COUNT(*)::integer AS total,
          COUNT(*) FILTER (WHERE state <> 'aborted')::integer AS active,
          COUNT(*) FILTER (WHERE state = 'pending')::integer AS pending
        FROM data.message_summon_dispatches
        WHERE channel_id = $1 AND message_id = $2`,
      values: [input.channelId, input.messageId],
      maxRows: 1,
    }),
  );
  const row = rows[0];
  return {
    total: Number(row?.total ?? 0),
    active: Number(row?.active ?? 0),
    pending: Number(row?.pending ?? 0),
  };
}

export interface MessageSummonDispatchSummary {
  readonly total: number;
  readonly pending: number;
  readonly launchedCount: number;
  readonly rejected: ReadonlyArray<{ readonly code: string; readonly sourceMention: string }>;
}

/**
 * Summarize durable summon dispatch outcomes for a single message directly from
 * `data.message_summon_dispatches`, distinguishing real launches (`prepared` /
 * `reused`) from settled rejections (`outcome = 'rejected'`) across retries.
 */
export async function summarizeMessageSummonDispatches(
  database: AuthorityDatabase,
  input: { readonly channelId: string; readonly messageId: string },
): Promise<MessageSummonDispatchSummary> {
  const rows = await database.transaction(
    { requestId: `message-summon-summary:${input.messageId}`.slice(0, 200), operation: "message-summon.summary", statement: "single_read" },
    (tx) => tx.query({
      name: "message_summon_dispatches_summary_v1",
      text: `SELECT state, outcome, summon_text, last_error_code
        FROM data.message_summon_dispatches
        WHERE channel_id = $1 AND message_id = $2
        ORDER BY selection_index ASC`,
      values: [input.channelId, input.messageId],
      maxRows: MAX_MESSAGE_SUMMONS,
    }),
  );
  let pending = 0;
  let launchedCount = 0;
  const rejected: Array<{ readonly code: string; readonly sourceMention: string }> = [];
  for (const row of rows) {
    const state = String(row.state ?? "");
    const outcome = typeof row.outcome === "string" ? row.outcome : "";
    if (state === "pending") {
      pending += 1;
    } else if (state === "settled" && (outcome === "prepared" || outcome === "reused")) {
      launchedCount += 1;
    } else if (outcome === "rejected") {
      rejected.push({
        code: typeof row.last_error_code === "string" && row.last_error_code ? row.last_error_code : "launch_rejected",
        sourceMention: String(row.summon_text ?? ""),
      });
    }
  }
  return { total: rows.length, pending, launchedCount, rejected };
}
