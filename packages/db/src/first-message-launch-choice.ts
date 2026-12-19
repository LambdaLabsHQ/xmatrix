import { storedIso as iso } from "./stored-values.js";
import { asOpaqueErrorCode, FIRST_MESSAGE_LAUNCH_HOLD_LIMIT_MS, FIRST_MESSAGE_LAUNCH_SEEN_MS, FIRST_MESSAGE_LAUNCH_WINDOW_MS, digestCanonicalCloneCborV1, type SerializedFirstMessageLaunchChoice } from "@xmatrix/protocol";
import type { FirstMessageLaunchChoiceRow } from "./first-message-launch-choice-row.js";
import type { AuthorityDatabase, DatabaseTransaction } from "./contracts.js";
import type { DatabasePlacementContext } from "./context.js";
import { RegistrationAccessError } from "./agent-registration-errors.js";
import { requireChannelCapability } from "./channel-capability-policy.js";
import { messageAuthoredForActor } from "./message-invocation-selections.js";
import { messageChoiceSourceCurrentSql } from "./message-choice-source.js";
import { retryTransactionBeforeCommit } from "./transaction-recovery.js";

/** Who decided a first message's launch: its author within the window, or Jev after it. */
export type FirstMessageLaunchChooser = "author" | "jev";

// A stale choice that never produced a declaration must not suppress a
// different, later block. A published declaration may already have effects.
const START_OWNS_CHANNEL_SQL = `choice.channel_id=$1 AND choice.choice='start'
  AND (choice.summoned_at IS NOT NULL OR ${messageChoiceSourceCurrentSql("choice")}
    OR EXISTS (SELECT 1 FROM data.messages declaration WHERE declaration.space_id=choice.space_id
      AND declaration.channel_id=choice.channel_id AND declaration.message_id='xmatrix-summon:'||choice.message_id))`;

const HARNESS = /^[a-z0-9][a-z0-9._-]{0,63}$/u;
const harness = (value: string) => {
  if (!HARNESS.test(value)) throw new RegistrationAccessError("invalid_launch_choice", 400);
  return value;
};

/**
 * `data.first_message_launch_choices`: the one decision on whether, and which
 * harness, a new conversation's first message starts. The row's `choice` is
 * written once; the author's pick and Jev's reading race for it, so a message
 * never starts two Agents.
 */
export class PostgresFirstMessageLaunchChoiceRepository {
  constructor(private readonly database: AuthorityDatabase, private readonly placement: DatabasePlacementContext) {}

  private transaction<T>(requestId: string, operation: string, callback: (tx: DatabaseTransaction) => Promise<T>) {
    return retryTransactionBeforeCommit(this.database, { requestId, operation, placement: this.placement }, callback);
  }

  /** Jev starts reading. The author's window has not begun: it starts with
   * Jev's reading (`recommend`), and until then only the hold limit applies. */
  async open(input: { requestId: string; channelId: string; messageId: string; authorUserId: string }): Promise<{ deadlineAt: string; chosenBy?: FirstMessageLaunchChooser }> {
    return this.transaction(input.requestId, "first-message-launch.open", async tx => {
      const source = await firstMessage(tx, this.placement.spaceId, input.channelId, input.messageId);
      if (!source) throw new RegistrationAccessError("launch_choice_unavailable", 409);
      if (!await messageAuthoredForActor(tx, { spaceId: this.placement.spaceId, channelId: input.channelId,
        messageId: input.messageId, authorKind: source.author_kind, authorId: source.author_id, actorUserId: input.authorUserId })) {
        throw new RegistrationAccessError("launch_choice_forbidden", 403);
      }
      const row = await insertChoice(tx, this.placement.spaceId, input.channelId, input.messageId, input.authorUserId,
        source.sent_at, source.author_kind === "agent" ? 0 : FIRST_MESSAGE_LAUNCH_HOLD_LIMIT_MS);
      return { deadlineAt: iso(row.deadline_at), ...(row.chosen_by ? { chosenBy: row.chosen_by as FirstMessageLaunchChooser } : {}) };
    });
  }

  /**
   * Jev's reading, written once. The author's window starts here: they see it
   * on their next refresh and then have the whole window. Until now the
   * deadline was the hold limit, which stays the cap.
   */
  async recommend(input: { requestId: string; channelId: string; messageId: string; harness?: string }): Promise<{ deadlineAt: string }> {
    return this.transaction(input.requestId, "first-message-launch.recommend", async tx => {
      const row = (await tx.query<FirstMessageLaunchChoiceRow>({ name: "first_message_launch_recommend_v2", text: `UPDATE data.first_message_launch_choices
        SET recommendation=$3,recommended_harness=$4,
          deadline_at=CASE WHEN choice IS NULL
            THEN LEAST(deadline_at,clock_timestamp()+make_interval(secs => $5::double precision/1000)) ELSE deadline_at END,
          updated_at=GREATEST(clock_timestamp(),created_at)
        WHERE channel_id=$1 AND message_id=$2 AND recommendation IS NULL RETURNING deadline_at`,
      values: [input.channelId, input.messageId, input.harness ? "start" : "none", input.harness ? harness(input.harness) : null,
        FIRST_MESSAGE_LAUNCH_WINDOW_MS + FIRST_MESSAGE_LAUNCH_SEEN_MS], maxRows: 1 }))[0]
        ?? (await tx.query<FirstMessageLaunchChoiceRow>({ name: "first_message_launch_recommend_read_v1", text: `SELECT deadline_at
          FROM data.first_message_launch_choices WHERE channel_id=$1 AND message_id=$2`,
        values: [input.channelId, input.messageId], maxRows: 1 }))[0];
      if (!row) throw new RegistrationAccessError("launch_choice_unavailable", 409);
      return { deadlineAt: iso(row.deadline_at) };
    });
  }

  /**
   * The author now sees Jev's reading: they get the whole window from this
   * moment, but never beyond the hold limit after sending.
   */
  async show(input: { requestId: string; channelId: string; messageId: string; actorUserId: string; body: string }): Promise<{ deadlineAt: string }> {
    const bodyHash = await digestCanonicalCloneCborV1(input.body);
    return this.transaction(input.requestId, "first-message-launch.show", async tx => {
      const source = await authorMessage(tx, this.placement.spaceId, input, bodyHash);
      await insertChoice(tx, this.placement.spaceId, input.channelId, input.messageId, input.actorUserId, source.sent_at);
      const row = (await tx.query<FirstMessageLaunchChoiceRow>({ name: "first_message_launch_show_v1", text: `UPDATE data.first_message_launch_choices
        SET deadline_at=GREATEST(deadline_at,LEAST(clock_timestamp()+make_interval(secs => $3::double precision/1000),
            $4::timestamptz+make_interval(secs => $5::double precision/1000))),
          updated_at=GREATEST(clock_timestamp(),created_at)
        WHERE channel_id=$1 AND message_id=$2 AND choice IS NULL RETURNING deadline_at`,
      values: [input.channelId, input.messageId, FIRST_MESSAGE_LAUNCH_WINDOW_MS, source.sent_at, FIRST_MESSAGE_LAUNCH_HOLD_LIMIT_MS],
      maxRows: 1 }))[0] ?? (await tx.query<FirstMessageLaunchChoiceRow>({ name: "first_message_launch_show_read_v1", text: `SELECT deadline_at
        FROM data.first_message_launch_choices WHERE channel_id=$1 AND message_id=$2`,
      values: [input.channelId, input.messageId], maxRows: 1 }))[0]!;
      return { deadlineAt: iso(row.deadline_at) };
    });
  }

  /**
   * Write the decision unless one is already written. The author may choose
   * only on their own message while nothing is decided; Jev decides only
   * once the window has closed, and a retry of its own decision is a win.
   */
  async claim(input: { requestId: string; channelId: string; messageId: string; by: FirstMessageLaunchChooser;
    actorUserId: string; harness?: string; body?: string }): Promise<{ claimed: boolean }> {
    const chosen = input.harness === undefined ? null : harness(input.harness);
    // The author's pick starts a Run on the body they hold; it must be the one stored.
    const bodyHash = input.by === "author" ? await digestCanonicalCloneCborV1(input.body ?? "") : undefined;
    return this.transaction(input.requestId, "first-message-launch.claim", async tx => {
      if (input.by === "author") {
        const source = await authorMessage(tx, this.placement.spaceId, input, bodyHash!);
        const row = await insertChoice(tx, this.placement.spaceId, input.channelId, input.messageId, input.actorUserId, source.sent_at);
        // A pick inside the window names a harness this Space can route now;
        // if not, nothing is written. A retry of a decision already written,
        // or a pick after the deadline, is answered by the row as it stands.
        if (chosen && row.choice === null && row.open) await requireRoutableHarness(tx, this.placement.spaceId, chosen);
      }
      const rows = await tx.query<FirstMessageLaunchChoiceRow>({ name: "first_message_launch_claim_v2", text: `UPDATE data.first_message_launch_choices
        SET choice=$3,chosen_harness=$4,chosen_by=$5,chosen_at=GREATEST(clock_timestamp(),created_at),
          updated_at=GREATEST(clock_timestamp(),created_at)
        WHERE channel_id=$1 AND message_id=$2 AND choice IS NULL AND author_user_id=$6
          AND (($5='author' AND clock_timestamp()<deadline_at)
            OR ($5='jev' AND deadline_at<=clock_timestamp()))
        RETURNING message_id`,
      values: [input.channelId, input.messageId, chosen ? "start" : "none", chosen, input.by, input.actorUserId], maxRows: 1 });
      if (rows[0]) return { claimed: true };
      const current = (await tx.query<FirstMessageLaunchChoiceRow>({ name: "first_message_launch_claim_read_v2", text: `SELECT
        author_user_id,choice,chosen_harness,chosen_by,deadline_at<=clock_timestamp() AS closed FROM data.first_message_launch_choices
        WHERE channel_id=$1 AND message_id=$2`, values: [input.channelId, input.messageId], maxRows: 1 }))[0];
      if (!current) throw new RegistrationAccessError("launch_choice_unavailable", 409);
      if (current.choice === null && !current.closed) throw new RegistrationAccessError("launch_choice_window_open", 409);
      return { claimed: current.author_user_id === input.actorUserId && current.chosen_by === input.by && current.chosen_harness === chosen };
    });
  }

  /** xMatrix's summon of this decided first message finished dispatching. */
  async summoned(input: { requestId: string; channelId: string; messageId: string }): Promise<void> {
    await this.transaction(input.requestId, "first-message-launch.summoned",
      tx => markFirstMessageSummoned(tx, input.channelId, input.messageId));
  }

  /** Jev could not read the message: nothing will be decided, and the message says why. */
  async fail(input: { requestId: string; channelId: string; messageId: string; failureCode: string }): Promise<void> {
    await this.transaction(input.requestId, "first-message-launch.fail", tx => tx.query({
      name: "first_message_launch_fail_v1", text: `UPDATE data.first_message_launch_choices
        SET failure_code=$3,updated_at=GREATEST(clock_timestamp(),created_at)
        WHERE channel_id=$1 AND message_id=$2 AND choice IS NULL AND failure_code IS NULL`,
      values: [input.channelId, input.messageId, input.failureCode.slice(0, 120)], maxRows: 0 }));
  }

  /**
   * True when this Channel has never launched an Agent instance and has not yet
   * claimed an automatic declarative summon — allowing subsequent edits or
   * follow-up blocks to trigger auto-summon without racing an existing Agent.
   */
  async isChannelEligibleForAutoSummon(input: { requestId: string; channelId: string }): Promise<boolean> {
    return this.database.transaction({ requestId: input.requestId, operation: "first-message-launch.auto-eligible",
      placement: this.placement, statement: "single_read" }, async tx => {
      const existing = await tx.query<{ blocked: number }>({
        name: "channel_auto_summon_eligible_v1",
        text: `SELECT 1 AS blocked FROM data.instances WHERE channel_id=$1
          UNION ALL
          SELECT 1 AS blocked FROM data.first_message_launch_choices choice WHERE ${START_OWNS_CHANNEL_SQL}
          LIMIT 1`,
        values: [input.channelId],
        maxRows: 1,
      });
      return existing.length === 0;
    });
  }

  /**
   * Atomically claims the Channel's single automatic declarative summon under
   * the Channel's `runtime_new_work` row lock. Unlike the legacy first-message
   * countdown flow, this accepts edited or follow-up blocks (`sequence >= 1`)
   * as long as the Channel still has zero Agent instances and no prior `start`
   * claim, guaranteeing at most one auto-summoned Agent per Channel.
   */
  async claimChannelAutoSummon(input: {
    requestId: string;
    channelId: string;
    messageId: string;
    actorUserId: string;
    body: string;
    harness: string;
    inputVersion?: number;
  }): Promise<{ claimed: boolean }> {
    const chosen = harness(input.harness);
    const evaluatedHash = await digestCanonicalCloneCborV1(input.body);
    return this.transaction(input.requestId, "first-message-launch.auto-claim", async tx => {
      await requireChannelCapability(tx, { spaceId: this.placement.spaceId, channelId: input.channelId,
        principal: { kind: "user", id: input.actorUserId }, capability: "runtime_new_work",
        error: failure => new RegistrationAccessError(failure.code, failure.status) });
      const source = (await tx.query<FirstMessageLaunchChoiceRow>({
        name: "channel_auto_summon_source_v3",
        text: `SELECT author_kind,author_id,sent_at,body_hash,
            COALESCE(invocation_input_version,entity_version) AS input_version
          FROM data.messages
          WHERE space_id=$1 AND channel_id=$2 AND message_id=$3
            AND author_kind IN ('user','agent') AND recalled_at IS NULL AND deleted_at IS NULL FOR SHARE`,
        values: [this.placement.spaceId, input.channelId, input.messageId],
        maxRows: 1,
      }))[0];
      // Routing runs outside this transaction. An edit while Jev was
      // choosing must leave the claim available for the newer question.
      const expected = input.inputVersion ?? 1;
      if (!source || source.body_hash !== evaluatedHash || !Number.isSafeInteger(expected) ||
          Number(source.input_version) !== expected) return { claimed: false };
      if (!await messageAuthoredForActor(tx, {
        spaceId: this.placement.spaceId,
        channelId: input.channelId,
        messageId: input.messageId,
        authorKind: source.author_kind,
        authorId: source.author_id,
        actorUserId: input.actorUserId,
      })) {
        throw new RegistrationAccessError("launch_choice_forbidden", 403);
      }
      const existingInstance = await tx.query<{ present: number }>({
        name: "channel_auto_summon_has_instance_v1",
        text: `SELECT 1 AS present FROM data.instances WHERE channel_id=$1 LIMIT 1`,
        values: [input.channelId],
        maxRows: 1,
      });
      if (existingInstance[0]) return { claimed: false };
      // Only the winner publishes the summon. The coordinator handles
      // recovery if that request exits after claiming but before publishing.
      const priorStart = await tx.query<{ present: number }>({
        name: "channel_auto_summon_prior_start_v2",
        text: `SELECT 1 AS present FROM data.first_message_launch_choices choice
          WHERE ${START_OWNS_CHANNEL_SQL} LIMIT 1`,
        values: [input.channelId],
        maxRows: 1,
      });
      if (priorStart[0]) return { claimed: false };
      await requireRoutableHarness(tx, this.placement.spaceId, chosen);
      const inserted = await tx.query<FirstMessageLaunchChoiceRow>({
        name: "channel_auto_summon_claim_v2",
        text: `WITH ts AS (SELECT clock_timestamp() AS now_ts)
          INSERT INTO data.first_message_launch_choices
          (channel_id,message_id,space_id,author_user_id,deadline_at,recommendation,recommended_harness,
            choice,chosen_harness,chosen_by,chosen_at,created_at,updated_at,source_input_version,source_body_hash)
          SELECT $1,$2,$3,$4,ts.now_ts,'start',$5,'start',$5,'jev',ts.now_ts,ts.now_ts,ts.now_ts,$6,$7 FROM ts
          ON CONFLICT (channel_id,message_id) DO UPDATE
            SET recommendation='start',recommended_harness=$5,choice='start',chosen_harness=$5,
                chosen_by='jev',chosen_at=GREATEST(clock_timestamp(),data.first_message_launch_choices.created_at),
                deadline_at=clock_timestamp(),source_input_version=EXCLUDED.source_input_version,source_body_hash=EXCLUDED.source_body_hash,
                updated_at=GREATEST(clock_timestamp(),data.first_message_launch_choices.created_at)
            WHERE data.first_message_launch_choices.choice IS NULL AND data.first_message_launch_choices.failure_code IS NULL
              AND data.first_message_launch_choices.author_user_id=EXCLUDED.author_user_id
              AND data.first_message_launch_choices.source_input_version=EXCLUDED.source_input_version
              AND data.first_message_launch_choices.source_body_hash=EXCLUDED.source_body_hash
          RETURNING message_id`,
        values: [input.channelId, input.messageId, this.placement.spaceId, input.actorUserId, chosen, source.input_version, evaluatedHash],
        maxRows: 1,
      });
      return { claimed: Boolean(inserted[0]) };
    });
  }
}

/** How long after its decision (or, undecided, its deadline) a first message's
 * summon is left to the request that holds it before the Channel's
 * coordinator finishes it. */
const FIRST_MESSAGE_SUMMON_GRACE_SECONDS = 20;
/** A first message still unsummoned this long after it was sent is given up. */
const FIRST_MESSAGE_SUMMON_GIVE_UP_SECONDS = 15 * 60;

/**
 * A first message whose summon no request finished: decided to start and not
 * summoned, or not decided at all once its deadline passed. `choice` is the
 * table's alias. Its due time is `FIRST_MESSAGE_SUMMON_DUE_AT_SQL`.
 */
export const FIRST_MESSAGE_SUMMON_PENDING_SQL = `choice.summoned_at IS NULL AND ${messageChoiceSourceCurrentSql("choice")}
  AND choice.choice IS DISTINCT FROM 'none'
  AND COALESCE(choice.chosen_at,choice.created_at)>clock_timestamp()-make_interval(secs => ${FIRST_MESSAGE_SUMMON_GIVE_UP_SECONDS})`;
export const FIRST_MESSAGE_SUMMON_DUE_AT_SQL = `COALESCE(choice.chosen_at,choice.deadline_at)
  +make_interval(secs => ${FIRST_MESSAGE_SUMMON_GRACE_SECONDS})`;

/** A first message the coordinator finishes; `harness` absent is still undecided. */
export interface PendingFirstMessageSummon { messageId: string; authorUserId: string; harness?: string }

/** The Channel's first messages whose summon is due now. */
export async function readDueFirstMessageSummons(tx: DatabaseTransaction, channelId: string): Promise<PendingFirstMessageSummon[]> {
  const rows = await tx.query<FirstMessageLaunchChoiceRow>({ name: "first_message_summon_due_v1", text: `SELECT
    choice.message_id,choice.author_user_id,choice.chosen_harness FROM data.first_message_launch_choices choice
    WHERE choice.channel_id=$1 AND ${FIRST_MESSAGE_SUMMON_PENDING_SQL} AND ${FIRST_MESSAGE_SUMMON_DUE_AT_SQL}<=clock_timestamp()
    ORDER BY choice.created_at LIMIT 10`, values: [channelId], maxRows: 10 });
  return rows.map(row => ({ messageId: String(row.message_id), authorUserId: String(row.author_user_id),
    ...(row.chosen_harness ? { harness: String(row.chosen_harness) } : {}) }));
}

/** xMatrix's summon of a decided first message finished dispatching. */
async function markFirstMessageSummoned(tx: DatabaseTransaction, channelId: string, messageId: string): Promise<void> {
  await tx.query({ name: "first_message_summoned_v1", text: `UPDATE data.first_message_launch_choices
    SET summoned_at=GREATEST(clock_timestamp(),created_at),updated_at=GREATEST(clock_timestamp(),created_at)
    WHERE channel_id=$1 AND message_id=$2 AND choice='start' AND summoned_at IS NULL`,
  values: [channelId, messageId], maxRows: 0 });
}

/** The Channel's first message, from a Human or Agent, unedited and still shown. */
async function firstMessage(tx: DatabaseTransaction, spaceId: string, channelId: string, messageId: string) {
  return (await tx.query<FirstMessageLaunchChoiceRow>({ name: "first_message_launch_source_v3", text: `SELECT author_kind,author_id,sent_at,body_hash
    FROM data.messages WHERE space_id=$1 AND channel_id=$2 AND message_id=$3 AND timeline_sequence=1
      AND author_kind IN ('user','agent') AND edited_at IS NULL AND recalled_at IS NULL AND deleted_at IS NULL FOR SHARE`,
  values: [spaceId, channelId, messageId], maxRows: 1 }))[0];
}

/** The actor's own first message, holding exactly the body they sent. */
async function authorMessage(tx: DatabaseTransaction, spaceId: string,
  input: { channelId: string; messageId: string; actorUserId: string }, bodyHash: string) {
  const source = await firstMessage(tx, spaceId, input.channelId, input.messageId);
  if (!source || source.author_kind !== "user" || source.author_id !== input.actorUserId) {
    throw new RegistrationAccessError("launch_choice_forbidden", 403);
  }
  if (source.body_hash !== bodyHash) throw new RegistrationAccessError("launch_choice_stale", 409);
  return source;
}

async function insertChoice(tx: DatabaseTransaction, spaceId: string, channelId: string, messageId: string,
  authorUserId: string, sentAt: unknown, holdLimitMs = FIRST_MESSAGE_LAUNCH_HOLD_LIMIT_MS) {
  await tx.query({ name: "first_message_launch_open_v2", text: `INSERT INTO data.first_message_launch_choices
    (channel_id,message_id,space_id,author_user_id,deadline_at,created_at,updated_at,source_input_version,source_body_hash)
    SELECT $1,$2,$3,$4,$5::timestamptz+make_interval(secs => $6::double precision/1000),clock_timestamp(),clock_timestamp(),
      CASE WHEN m.body_hash IS NOT NULL THEN COALESCE(m.invocation_input_version,m.entity_version) END,m.body_hash
    FROM data.messages m WHERE m.space_id=$3 AND m.channel_id=$1 AND m.message_id=$2
    ON CONFLICT (channel_id,message_id) DO NOTHING`,
  values: [channelId, messageId, spaceId, authorUserId, sentAt, holdLimitMs], maxRows: 0 });
  const row = (await tx.query<FirstMessageLaunchChoiceRow>({ name: "first_message_launch_open_read_v2", text: `SELECT deadline_at,choice,chosen_by,author_user_id,clock_timestamp()<deadline_at AS open
    FROM data.first_message_launch_choices WHERE channel_id=$1 AND message_id=$2 FOR UPDATE`,
  values: [channelId, messageId], maxRows: 1 }))[0]!;
  if (row.author_user_id !== authorUserId) throw new RegistrationAccessError("launch_choice_forbidden", 403);
  return row;
}

/** Some registration of this harness in the Space has an active grant, an
 * enabled policy, an owner who is still a member, and routing left on. */
export async function requireRoutableHarness(tx: DatabaseTransaction, spaceId: string, chosen: string) {
  const rows = await tx.query<FirstMessageLaunchChoiceRow>({ name: "first_message_launch_routable_harness_v1", text: `SELECT 1
    FROM data.space_agent_registrations r
    JOIN data.space_members m ON m.space_id=r.space_id AND m.user_id=r.owner_user_id
    JOIN data.space_agent_registration_access a ON a.space_id=r.space_id AND a.owner_user_id=r.owner_user_id
      AND a.machine_id=r.machine_id AND a.harness=r.harness
    WHERE r.space_id=$1 AND r.harness=$2 AND a.grant_state='active' AND a.policy_state='enabled'
      AND COALESCE(r.configuration_json->'routing'->>'enabled','true')<>'false'
    LIMIT 1`, values: [spaceId, chosen], maxRows: 1 });
  if (!rows[0]) throw new RegistrationAccessError("launch_choice_harness_unavailable", 409);
}

export function serializeFirstMessageLaunchChoice(row: Record<string, unknown>): SerializedFirstMessageLaunchChoice {
  return {
    channelId: String(row.channel_id), messageId: String(row.message_id), deadlineAt: iso(row.deadline_at), open: row.open === true,
    ...(row.recommendation === "start" ? { recommendation: { start: true as const, harness: String(row.recommended_harness) } }
      : row.recommendation === "none" ? { recommendation: { start: false as const } } : {}),
    ...(row.choice === "start" ? { choice: { start: true as const, harness: String(row.chosen_harness),
      by: row.chosen_by as FirstMessageLaunchChooser, at: iso(row.chosen_at) } }
      : row.choice === "none" ? { choice: { start: false as const, by: row.chosen_by as FirstMessageLaunchChooser, at: iso(row.chosen_at) } } : {}),
    ...(row.failure_code ? { failureCode: asOpaqueErrorCode(String(row.failure_code)) } : {}),
  };
}

export function firstMessageLaunchChoicesSelectSql(channelParam: string, messageIdsParam: string): string {
  return `SELECT choice.*,
    choice.choice IS NULL AND clock_timestamp()<choice.deadline_at AS open
    FROM data.first_message_launch_choices choice
    WHERE choice.channel_id=${channelParam} AND choice.message_id=ANY(${messageIdsParam}::text[])
    ORDER BY choice.message_id LIMIT 100`;
}

/**
 * @testonly
 * Caller has checked the reader may read this Channel's history.
 */
export async function readFirstMessageLaunchChoices(tx: DatabaseTransaction, channelId: string,
  messageIds: readonly string[]): Promise<SerializedFirstMessageLaunchChoice[]> {
  if (!messageIds.length) return [];
  const rows = await tx.query<FirstMessageLaunchChoiceRow>({
    name: "first_message_launch_read_v3",
    text: firstMessageLaunchChoicesSelectSql("$1", "$2"),
    values: [channelId, [...messageIds]],
    maxRows: 100,
  });
  return rows.map(serializeFirstMessageLaunchChoice);
}
