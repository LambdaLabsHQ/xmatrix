import { authorizeInstruction } from "./agent-inbox.js";
import { MAX_MESSAGE_NORN_PROGRAMS, NORN_ASK_MESSAGE_PREFIX, NORN_HARNESS_PREFIX, encodeMbtSentinelJson, nornMessageProgramId, parseNornMessageProgramId, unshieldLoneSurrogatesInValue } from "@xmatrix/protocol";
import {
  clampNornRescheduleDelayMs, clampNornWaitingLimit, groupNornOpenQuestionCardsJson,
  normalizeNornPersonMention,
  prepareNornEventDeliveriesEnqueueJson, prepareNornPassWriteJson, projectNornChannelWorkJson,
  projectNornHeldRequestJson, projectNornHoldingProgramsJson, projectNornOpenRequestsJson,
  projectNornPageProgramsJson, projectNornPersonRequestsJson, projectNornRequestRowsJson,
  projectNornRetirablePageProgramsJson, projectNornWaitingProgramsJson,
} from "#mbt/content_and_mutations";
import type { QueryResultRow } from "pg";
import type { AuthorityDatabase, DatabaseTransaction } from "./contracts.js";
import type { DatabasePlacementContext } from "./context.js";
import { ControlError } from "./control-error.js";
import { readInActiveSpace } from "./active-space.js";
import { retryTransactionBeforeCommit } from "./transaction-recovery.js";
import { NORN_AUTHORITY_LEFT_SPACE, NORN_REMOVED_FROM_PAGE } from "./norn-program-constants.js";
import { channelCapabilityPredicate } from "./channel-capability-policy.js";
import { execQuery, queryOne, queryRows } from "./space-members.js";

/**
 * Norn programs (docs/architecture/norn-host.md). A program's request ledger
 * is one JSON value in its row and the only authority for what was asked and
 * answered. The evaluator lives in the Hub: every write here runs a `step`
 * the caller supplies, inside the transaction that holds the program's row.
 */

/** A request as its index row holds it. */
export interface NornRequestRow {
  requestId: string; requestRef: string; epoch: number; holder: string;
  deliveryMessageId: string; delivered: boolean; settled: boolean;
  /** Delivered, unanswered, and nothing is working on it any more. */
  abandoned: boolean;
  /**
   * The work on this holding broke off rather than ended: its turn failed, or
   * no turn ever took it. A turn that ended in order, or was interrupted and
   * not taken up again, is not this.
   */
  brokeOff: boolean;
}
/** What a step reads: the program, the authority's clock and the index. */
export interface NornProgramState {
  spaceId: string; channelId: string; programId: string; source: string; ledger: unknown;
  nowMs: number; stopReason: string | null; requests: NornRequestRow[];
  /** When the program lives on a Page, its Page and block name (for deterministic per-branch conversations). */
  pageId?: string | null; pageName?: string | null;
}
/** What a step writes: the whole ledger, and each request the index must hold. */
export interface NornProgramWrite {
  ledger: unknown; state: "running" | "completed" | "failed"; nextDueMs: number | null;
  /** When `state === "running"`, preserves a graceful-drain stop reason in place; cleared otherwise. */
  stopReason?: string | null;
  requests: { requestId: string; requestRef: string; epoch: number; holder: string; settled: boolean;
    /** The ledger says its holder answers it for someone who delegated it (Norn spec §7). */
    delegated: boolean;
    /** Dedicated branch conversation when this request belongs to a branch of a Page program; defaults to the program's conversation. */
    channelId?: string }[];
  /** The outside streams the program now waits on, as the evaluator names them; an event is matched against these. */
  waits: unknown[];
  /** What the program said in this step (`say`), to be posted to its conversation. */
  notices: { noticeId: string; recipient: string; body: string }[];
}
/**
 * A pass that could not be made here and is to be tried again. An incoming
 * occurrence can be recorded before evaluation, without changing the request index.
 */
export interface NornProgramRetry { retryAtMs: number; ledger?: unknown }
/** Evaluate only the supplied state. A pre-commit retry may invoke the step again with a fresh ledger. */
export type NornStep<T> = (state: NornProgramState) => { write: NornProgramWrite | NornProgramRetry | null; result: T };

/** Open person-held Norn request metadata returned alongside a single-tx advance. */
export interface NornHeldPersonRequest {
  channelId: string;
  programId: string;
  ledgerRequestId: string;
  epoch: number;
  deliveryMessageId: string;
  holder: string;
  source: string;
  programChannelId: string;
  pageId: string | null;
  pageName: string | null;
  authorityUserId: string;
}

interface Scope { requestId: string; channelId: string; programId: string }

/**
 * Whether anything still works on a delivered request `r`: an execution of
 * its delivery message under way, a launch for it being prepared, waiting for
 * quota or starting, or a Run it started that has not taken the message yet.
 * With none of these an unanswered request has been abandoned.
 */
/** Maximum retry attempts for a single owed Norn external event delivery before dead-lettering. */
export const NORN_EVENT_MAX_ATTEMPTS = 12;

/**
 * Single authoritative SQL predicate establishing whether Run `runIdParam` /
 * Instance `instanceIdParam` currently holds request `r` (`delivered_at IS NOT NULL`,
 * not person-held, and either explicitly assigned to `instanceIdParam`, already
 * executing the delivery message, or launched by the delivery without failing).
 */
export function nornRunHoldsRequestSql(r: string, runIdParam: string, instanceIdParam: string): string {
  return `(${r}.delivered_at IS NOT NULL AND ${r}.holder_user_id IS NULL AND (${r}.instance_id=${instanceIdParam}
    OR EXISTS (SELECT 1 FROM data.agent_message_executions execution WHERE execution.run_id=${runIdParam}
      AND execution.channel_id=${r}.channel_id AND execution.source_message_id=${r}.delivery_message_id)
    OR (${r}.instance_id IS NULL AND EXISTS (SELECT 1 FROM data.agent_launches launch WHERE launch.run_id=${runIdParam}
      AND launch.channel_id=${r}.channel_id AND launch.trigger_id=${r}.delivery_message_id
      AND launch.state NOT IN ('failed','cancelled')))))`;
}

/** An Instance that takes a message sent to it: live with a live Run, or at rest where the message wakes it. */
const instanceTakesMessages = (instance: string) => `((${instance}.status IN ('online','busy','idle') AND EXISTS (SELECT 1
      FROM data.runs live WHERE live.run_id=${instance}.run_id AND live.status IN ('starting','running')))
    OR ${instance}.rest_state IN ('sleeping','interrupted'))`;
/**
 * The Instance that holds request `r`: the one it was handed to, or the one
 * its delivery started. One delivery may start several Runs, each launch that
 * failed to start making way for the next: the holder is the one whose Run
 * took the delivery, else the latest launched.
 */
const requestInstance = (r: string) => `COALESCE(${r}.instance_id,(SELECT launch.instance_id FROM data.agent_launches launch
    WHERE launch.channel_id=${r}.channel_id AND launch.trigger_id=${r}.delivery_message_id
    ORDER BY EXISTS (SELECT 1 FROM data.agent_message_executions took WHERE took.channel_id=launch.channel_id
        AND took.source_message_id=launch.trigger_id AND took.run_id=launch.run_id) DESC,launch.created_at DESC,launch.launch_id DESC
    LIMIT 1))`;
const INSTANCE_REG_JOIN_SQL = `JOIN data.run_agent_registrations binding ON binding.run_id=instance.run_id
      LEFT JOIN data.space_agent_registrations registration ON registration.space_id=binding.space_id
        AND registration.owner_user_id=binding.owner_user_id AND registration.machine_id=binding.machine_id
        AND registration.harness=binding.harness`;
const INSTANCE_LABEL_EXPR = "COALESCE(registration.display_name,binding.harness)";
const INSTANCE_MENTION_EXPR = `'@'||${INSTANCE_LABEL_EXPR}||':'||instance.channel_instance_id`;
const userReadsChannelSql = (channelAlias: string, principalIdSql: string) =>
  channelCapabilityPredicate({ capability: "message_content_read", channelAlias, principalKindSql: "'user'", principalIdSql });
const jsonbArrayExpr = (expr: string) => `CASE WHEN jsonb_typeof(${expr})='array' THEN ${expr} ELSE '[]'::jsonb END`;
const NORN_REQ_PROG_JOIN_SQL = `FROM data.norn_requests r
  JOIN data.norn_programs p ON p.space_id=r.space_id AND p.program_id=r.program_id`;
const NORN_REQ_PROG_CHAN_JOIN_SQL = `${NORN_REQ_PROG_JOIN_SQL}
  JOIN data.channels c ON c.space_id=r.space_id AND c.channel_id=r.channel_id`;
const NORN_EVENT_DELIVERY_SETTLE_SQL = `UPDATE data.norn_event_deliveries
  SET delivered_at=clock_timestamp()
  WHERE space_id=$1 AND program_id=$2 AND event_id=$3 AND delivered_at IS NULL`;
const nullStr = (value: unknown): string | null => (value === null || value === undefined ? null : String(value));
const strOrNull = (value: unknown): string | null => (typeof value === "string" ? value : null);
const pageMetaFields = (row: QueryResultRow) => ({ pageId: nullStr(row.page_id), pageName: nullStr(row.page_name) });

/**
 * The Instance that request `r` was delegated to by its address (`@claude:2`):
 * one in the request's conversation, under that name and number, whose Run
 * belongs to one of `owners` (the program's authority, or whoever delegated
 * the request), and which takes messages. Only these are asked by address; a
 * program asks a name, and a new Run takes it.
 */
const ADDRESSED_INSTANCE_SQL = (r: string, owners: string) => `(SELECT instance.instance_id,
      ${INSTANCE_MENTION_EXPR} AS mention
    FROM data.instances instance JOIN data.runs owned ON owned.run_id=instance.run_id AND owned.owner_user_id IN (${owners})
      ${INSTANCE_REG_JOIN_SQL}
    WHERE ${r}.holder ~ '^@[^:@]+:[1-9][0-9]*$' AND instance.channel_id=${r}.channel_id
      AND instance.channel_instance_id::text=split_part(${r}.holder,':',2)
      AND lower(${INSTANCE_LABEL_EXPR})=lower(substr(split_part(${r}.holder,':',1),2))
      AND ${instanceTakesMessages("instance")}
    LIMIT 1)`;
/** The person who holds request `r` can still read its conversation. A person's request needs nothing working on it. */
const NORN_REQUEST_HELD_BY_PERSON_SQL = `(r.holder_user_id IS NOT NULL AND EXISTS (SELECT 1 FROM data.channels held_in
      WHERE held_in.space_id=r.space_id AND held_in.channel_id=r.channel_id
        AND ${userReadsChannelSql("held_in", "r.holder_user_id")}))`;
/**
 * Request `r` is asked of a connected app (`app:x`, Norn spec §6.3): the host
 * holds it, and nothing else works on it. It is not left behind until the
 * time the host set itself to look again has passed with no outcome.
 */
const NORN_REQUEST_HELD_BY_HOST_SQL = `(starts_with(r.holder,'app:') AND (r.host_due_at IS NULL OR r.host_due_at>clock_timestamp()))`;
const NORN_REQUEST_WORKED_SQL = `(${NORN_REQUEST_HELD_BY_PERSON_SQL} OR ${NORN_REQUEST_HELD_BY_HOST_SQL} OR EXISTS (SELECT 1 FROM data.agent_message_executions execution
        JOIN data.runs run ON run.run_id=execution.run_id
      WHERE execution.channel_id=r.channel_id AND execution.source_message_id=r.delivery_message_id
        AND execution.state IN ('accepted','running') AND run.status IN ('starting','running'))
    -- A turn that was interrupted (a newer message arrived) has not ended the work: its Instance goes on in its
    -- next turn and may still answer. Only once that Instance has ended a later turn is the request left behind.
    OR EXISTS (SELECT 1 FROM data.agent_message_executions cut JOIN data.instances going ON going.instance_id=cut.instance_id
      WHERE cut.channel_id=r.channel_id AND cut.source_message_id=r.delivery_message_id AND cut.state='interrupted'
        AND ${instanceTakesMessages("going")}
        AND NOT EXISTS (SELECT 1 FROM data.agent_message_executions later WHERE later.instance_id=cut.instance_id
          AND later.started_at_millis>cut.started_at_millis AND later.state IN ('completed','failed','unknown')))
    OR EXISTS (SELECT 1 FROM data.registration_launch_intents intent
      WHERE intent.channel_id=r.channel_id AND intent.source_message_id=r.delivery_message_id AND intent.state='preparing')
    OR EXISTS (SELECT 1 FROM data.agent_quota_retries quota
      WHERE quota.channel_id=r.channel_id AND quota.source_message_id=r.delivery_message_id
        AND quota.state IN ('offered','waiting','dispatching'))
    OR EXISTS (SELECT 1 FROM data.agent_launches launch JOIN data.runs run ON run.run_id=launch.run_id
      WHERE launch.channel_id=r.channel_id AND launch.trigger_id=r.delivery_message_id
        AND (launch.state IN ('prepared','queued','admitted') OR (run.status IN ('starting','running')
          AND (launch.state='spawned' OR NOT EXISTS (SELECT 1 FROM data.agent_message_executions taken
            WHERE taken.run_id=launch.run_id AND taken.source_message_id=r.delivery_message_id)))))
    OR (r.instance_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM data.agent_message_executions taken
        WHERE taken.instance_id=r.instance_id AND taken.source_message_id=r.delivery_message_id)
      AND EXISTS (SELECT 1 FROM data.instances held WHERE held.instance_id=r.instance_id AND ${instanceTakesMessages("held")})))`;
/**
 * Why the ledger's evidence holds a holding that was given up on: the host
 * handed the request to a new Instance because the work on it broke off.
 */
export const NORN_HANDED_ON_REASON = "The work broke off, and the request was handed to a new Instance";
/** Why a question an Agent asked with a command stopped: the Agent called it off. */
const NORN_QUESTION_CALLED_OFF = "Called off by the Agent that asked";
/** Whether program `p`'s authority user is still a member of its Space. */
const NORN_AUTHORITY_PRESENT_SQL = `EXISTS (SELECT 1 FROM data.space_members m WHERE m.space_id=p.space_id AND m.user_id=p.authority_user_id)`;
/** Whether program `p` is gracefully draining in-flight work after its block left its Page. */
const NORN_PROGRAM_DRAINING_SQL = `(p.stop_reason='${NORN_REMOVED_FROM_PAGE}')`;
/**
 * Whether running program `p` needs an immediate stop pass right now: a
 * force-stop reason (channel stop, page deletion, authority left Space, called
 * off), missing authority membership, or a drain with no open requests left.
 */
const NORN_PROGRAM_NEEDS_IMMEDIATE_STOP_SQL = `((p.stop_reason IS NOT NULL AND NOT ${NORN_PROGRAM_DRAINING_SQL})
  OR NOT ${NORN_AUTHORITY_PRESENT_SQL}
  OR (${NORN_PROGRAM_DRAINING_SQL} AND NOT EXISTS (SELECT 1 FROM data.norn_requests open_r
    WHERE open_r.space_id=p.space_id AND open_r.program_id=p.program_id AND open_r.settled_at IS NULL)))`;
/**
 * Whether an undelivered request `r` of program `p` may still be delivered:
 * always when running normally, never when force-stopping, and while draining
 * only for delegation/give-back re-deliveries of an already-in-flight request.
 */
const NORN_REQUEST_DELIVERABLE_WHILE_STOPPING_SQL = `(p.stop_reason IS NULL
  OR (${NORN_PROGRAM_DRAINING_SQL} AND (r.delegator_user_id IS NOT NULL
    OR EXISTS (SELECT 1 FROM jsonb_array_elements(${jsonbArrayExpr("p.ledger_json->'delegations'")}) entry
      WHERE entry->>'request'=r.request_id))))`;
/** How request `q` of program `owner` ended, when its holder ended it: an answer, a refusal, a failure. */
const endedByHolder = (q: string, owner: string) =>
  `(${owner}.ledger_json->'requests'->${q}.request_id->'reply'->>'tag' IN ('Answered','Refused','Broke'))`;
/**
 * Whether `instance`, an Instance a request of conversation `r` started,
 * stays in the conversation. It stays while any request it holds is open, and
 * while a program it started (a question it asked) still runs, so the answer
 * finds it. In a Page program's conversation it also stays as the one a
 * running program asks again by name, and as the one that ended a request
 * last: after the program, a person who writes there reaches the Agent that
 * did the work (except once a removed-from-page program finishes draining, when
 * its Instances are released). Every other Instance a request started is let go
 * once its request has ended, or once its Agent delegated the request.
 */
const instanceStays = (instance: string) => `(
    EXISTS (SELECT 1 FROM data.norn_requests other
        JOIN data.norn_programs theirs ON theirs.space_id=other.space_id AND theirs.program_id=other.program_id
      WHERE other.space_id=r.space_id AND other.channel_id=r.channel_id
        AND other.settled_at IS NULL AND other.delivered_at IS NOT NULL AND other.holder_user_id IS NULL
        AND ${requestInstance("other")}=${instance})
    OR EXISTS (SELECT 1 FROM (
        SELECT other.instance_id, other.channel_id, other.delivery_message_id
        FROM data.norn_requests other
        JOIN data.norn_programs theirs ON theirs.space_id=other.space_id AND theirs.program_id=other.program_id
        WHERE other.space_id=r.space_id AND other.channel_id=r.channel_id
          AND other.delivered_at IS NOT NULL AND other.holder_user_id IS NULL
          AND other.settled_at IS NOT NULL
          AND theirs.page_id IS NOT NULL AND theirs.state='running' AND theirs.stop_reason IS NULL
          AND other.holder<>'@auto'
          AND NOT EXISTS (SELECT 1 FROM data.norn_requests later WHERE later.space_id=other.space_id
            AND later.program_id=other.program_id AND later.channel_id=other.channel_id AND later.holder=other.holder
            AND later.delivered_at IS NOT NULL AND later.settled_at>other.settled_at)
        OFFSET 0
      ) latest_holder WHERE ${requestInstance("latest_holder")}=${instance})
    OR EXISTS (SELECT 1 FROM (
        SELECT other.instance_id, other.channel_id, other.delivery_message_id
        FROM data.norn_requests other
        JOIN data.norn_programs theirs ON theirs.space_id=other.space_id AND theirs.program_id=other.program_id
        WHERE other.space_id=r.space_id AND other.channel_id=r.channel_id
          AND other.delivered_at IS NOT NULL AND other.holder_user_id IS NULL
          AND other.settled_at IS NOT NULL
          AND theirs.page_id IS NOT NULL AND theirs.stop_reason IS NULL
          AND COALESCE(theirs.ledger_json->'ended'->>'error','')<>'${NORN_REMOVED_FROM_PAGE}'
          AND ${endedByHolder("other", "theirs")}
        ORDER BY other.settled_at DESC
        FETCH FIRST 1 ROWS WITH TIES
      ) newest_ended WHERE ${requestInstance("newest_ended")}=${instance})
    OR EXISTS (SELECT 1 FROM data.norn_programs asking WHERE asking.space_id=r.space_id AND asking.channel_id=r.channel_id
      AND asking.state='running' AND asking.author_kind='agent' AND asking.author_id=${instance}))`;
/** Whether the Instance of request `r` stays in the conversation. */
const NORN_INSTANCE_STAYS_SQL = instanceStays(requestInstance("r"));
/**
 * Request `r` was delegated by the Agent that held it, and the Instance its
 * delivery had started for it is to be let go and has not been yet.
 */
const NORN_DELEGATED_AWAY_SQL = `(r.delegated_away_instance_id IS NOT NULL AND NOT ${instanceStays("r.delegated_away_instance_id")})`;
/**
 * A delivered request `r` that has ended, whose Instance is to be let go and
 * has not been yet. An Instance its holder delegated it to by its address was
 * not started for it: it was already at work here, and stays.
 */
const NORN_REQUEST_UNRELEASED_SQL = `(r.settled_at IS NOT NULL AND r.delivered_at IS NOT NULL AND r.released_at IS NULL
    AND r.holder_user_id IS NULL AND NOT (r.delegator_user_id IS NOT NULL AND r.instance_id IS NOT NULL)
    AND NOT ${NORN_INSTANCE_STAYS_SQL})`;
/** A request a person held that has ended: its card still says it waits on them. */
const NORN_REQUEST_UNCLOSED_SQL = "(r.settled_at IS NOT NULL AND r.holder_user_id IS NOT NULL AND r.released_at IS NULL)";
const NORN_REQUEST_ABANDONED_SQL = `(r.delivered_at IS NOT NULL AND r.settled_at IS NULL AND NOT ${NORN_REQUEST_WORKED_SQL})`;
/**
 * No turn on request `r` ended in order, was cut short by a newer message, or
 * was intentionally stopped (`/kill`, `/kill all`, or Stop button): whatever
 * took it failed/crashed unexpectedly, or nothing took it.
 */
const NORN_STOPPED_RUN_SQL = `(stopped_run.metadata_json->'stopRequest' IS NOT NULL
  OR stopped_run.metadata_json->'executionCancellation' IS NOT NULL)`;
const NORN_REQUEST_BROKE_OFF_SQL = `(NOT EXISTS (SELECT 1 FROM data.agent_message_executions ended
    WHERE ended.channel_id=r.channel_id AND ended.source_message_id=r.delivery_message_id
      AND ended.state IN ('completed','interrupted'))
  AND NOT EXISTS (SELECT 1 FROM data.agent_message_executions stopped_exec
      JOIN data.runs stopped_run ON stopped_run.run_id=stopped_exec.run_id
    WHERE stopped_exec.channel_id=r.channel_id AND stopped_exec.source_message_id=r.delivery_message_id
      AND ${NORN_STOPPED_RUN_SQL})
  AND NOT EXISTS (SELECT 1 FROM data.agent_launches stopped_launch
      JOIN data.runs stopped_run ON stopped_run.run_id=stopped_launch.run_id
    WHERE stopped_launch.channel_id=r.channel_id AND stopped_launch.trigger_id=r.delivery_message_id
      AND ${NORN_STOPPED_RUN_SQL}))`;
/**
 * When a Channel's programs next need a pass, a delivery or a report; NULL
 * with none. `$1` is the Channel. Each term is exactly what `nornChannelWork`
 * selects, so a due time always has work behind it.
 */
export const NORN_CHANNEL_DUE_SQL = `LEAST(
    (SELECT MIN(CASE WHEN ${NORN_PROGRAM_NEEDS_IMMEDIATE_STOP_SQL} THEN p.updated_at ELSE p.next_due_at END)
      FROM data.norn_programs p WHERE p.channel_id=$1 AND p.state='running'),
    (SELECT MIN(p.updated_at) FROM data.norn_programs p
      WHERE p.channel_id=$1 AND p.state<>'running' AND p.reported_at IS NULL),
    (SELECT MIN(r.created_at) FROM data.norn_requests r
        JOIN data.norn_programs p ON p.space_id=r.space_id AND p.program_id=r.program_id
      WHERE r.channel_id=$1 AND r.settled_at IS NULL AND r.delivered_at IS NULL
        AND ${NORN_REQUEST_DELIVERABLE_WHILE_STOPPING_SQL}),
    (SELECT MIN(r.delivered_at) FROM data.norn_requests r WHERE r.channel_id=$1 AND ${NORN_REQUEST_ABANDONED_SQL}),
    (SELECT MIN(r.host_due_at) FROM data.norn_requests r
      WHERE r.channel_id=$1 AND r.settled_at IS NULL AND r.delivered_at IS NOT NULL AND r.host_due_at IS NOT NULL),
    (SELECT MIN(r.settled_at) FROM data.norn_requests r WHERE r.channel_id=$1 AND ${NORN_REQUEST_UNRELEASED_SQL}),
    (SELECT MIN(r.created_at) FROM data.norn_requests r WHERE r.channel_id=$1 AND ${NORN_DELEGATED_AWAY_SQL}),
    (SELECT MIN(r.settled_at) FROM data.norn_requests r WHERE r.channel_id=$1 AND ${NORN_REQUEST_UNCLOSED_SQL}),
    (SELECT MIN(n.created_at) FROM data.norn_notices n WHERE n.channel_id=$1 AND n.posted_at IS NULL),
    (SELECT MIN(d.next_attempt_at) FROM data.norn_event_deliveries d WHERE d.channel_id=$1 AND d.delivered_at IS NULL))`;
/** The Channels with any program still running or unreported: `p` is the program. */
export const NORN_PROGRAM_OPEN_SQL = "(p.state='running' OR p.reported_at IS NULL)";

const programBranchMeta = (row: QueryResultRow) => ({
  programChannelId: String(row.program_channel_id),
  ...pageMetaFields(row),
  authorityUserId: String(row.authority_user_id),
});

/** The message that delivers one holding of a request. A handover is a new holding, so a new message. */
export const NORN_DELIVERY_PREFIX = "norn:";

/** The Agent Instance that wrote program `p`, by its address in the conversation (`@claude:2`); null for a person's. */
const AUTHOR_MENTION_SQL = `(SELECT ${INSTANCE_MENTION_EXPR}
            FROM data.instances instance ${INSTANCE_REG_JOIN_SQL}
            WHERE p.author_kind='agent' AND instance.instance_id=p.author_id LIMIT 1)`;

/**
 * Clears any lingering `awaiting_response` waits posted when an earlier Run of
 * a Page's Norn program ended (`norn-end:norn-page:…`). Once the program starts
 * a new Run or its block is removed from the Page, the stale failure notice no
 * longer waits on anyone in Needs you.
 */
async function clearPageProgramEndWaits(tx: DatabaseTransaction, spaceId: string, channelId: string): Promise<void> {
  await execQuery(tx, "norn_page_end_wait_clear_v1", `WITH cleared AS (
        UPDATE data.message_attention SET awaiting_response=FALSE
        WHERE space_id=$1 AND channel_id=$2 AND awaiting_response
          AND message_id LIKE 'norn-end:norn-page:%'
        RETURNING subject_id
      ) INSERT INTO data.message_attention_revisions (space_id,subject_id,channel_id,revision,updated_at)
      SELECT DISTINCT $1,cleared.subject_id,$2,1,clock_timestamp() FROM cleared
      ON CONFLICT (space_id,subject_id,channel_id) DO UPDATE SET
        revision=data.message_attention_revisions.revision+1,updated_at=EXCLUDED.updated_at`, [spaceId, channelId]);
}

const NORN_PROGRAM_PASS_COLUMNS_SQL = `p.program_id,p.channel_id,p.source,p.ledger_json,p.stop_reason,p.page_id,p.page_name,p.authority_user_id`;
const NORN_PRELOAD_REQUESTS_CTE_SQL = `req_rows AS (
        SELECT r.created_at,r.request_id,r.request_ref,r.epoch,r.holder,r.delivery_message_id,r.delivered_at,r.settled_at,
          CASE WHEN r.delivered_at IS NOT NULL AND r.settled_at IS NULL THEN ${NORN_REQUEST_ABANDONED_SQL} ELSE FALSE END AS abandoned,
          CASE WHEN r.holder_user_id IS NULL AND r.delivered_at IS NOT NULL AND r.settled_at IS NULL
            THEN ${NORN_REQUEST_BROKE_OFF_SQL} ELSE FALSE END AS broke_off
        FROM locked_program lp
        JOIN data.norn_requests r ON r.space_id=$1 AND r.program_id=$2
        ORDER BY r.created_at,r.request_id LIMIT 10000
      )`;
const NORN_PRELOAD_SELECT_TAIL_SQL = `(SELECT to_jsonb(lp) FROM locked_program lp) AS program_json,
        COALESCE((SELECT jsonb_agg(jsonb_build_object(
          'request_id',req_rows.request_id,'request_ref',req_rows.request_ref,'epoch',req_rows.epoch,
          'holder',req_rows.holder,'delivery_message_id',req_rows.delivery_message_id,
          'delivered_at',req_rows.delivered_at,'settled_at',req_rows.settled_at,
          'abandoned',req_rows.abandoned,'broke_off',req_rows.broke_off
        ) ORDER BY req_rows.created_at,req_rows.request_id) FROM req_rows),'[]'::jsonb) AS requests_json,
        floor(extract(epoch from clock_timestamp())*1000)::text AS now_millis,
        COALESCE((SELECT EXISTS (SELECT 1 FROM data.space_members m WHERE m.space_id=$1 AND m.user_id=lp.authority_user_id)
          FROM locked_program lp),TRUE) AS authority_present`;

interface PreloadedNornPassContext {
  readonly rows: QueryResultRow[];
  readonly nowMillis: number;
  readonly authorityPresent: boolean;
}

export class PostgresNornProgramRepository {
  constructor(private readonly database: AuthorityDatabase, private readonly placement: DatabasePlacementContext) {}

  /** The Space whose programs this reads and writes. */
  get spaceId(): string { return this.placement.spaceId; }

  /** Each lock-free SELECT keeps READ COMMITTED's statement snapshot and checks the routed placement. */
  private read<T>(requestId: string, operation: string, body: (tx: DatabaseTransaction) => Promise<T>): Promise<T> {
    return readInActiveSpace(this.database, {
      requestId: requestId.slice(0, 200), operation: `norn.${operation}`,
      spaceId: this.placement.spaceId, resolvedPlacement: this.placement,
    }, NornSpaceError, body);
  }

  /** Only ledger evaluation and database work run here. The host handles external effects after commit. */
  private transaction<T>(requestId: string, operation: string, body: (tx: DatabaseTransaction) => Promise<T>): Promise<T> {
    return retryTransactionBeforeCommit(this.database, {
      requestId: requestId.slice(0, 200), operation: `norn.${operation}`, placement: this.placement,
    }, body);
  }

  private async pass<T>(
    tx: DatabaseTransaction,
    program: QueryResultRow,
    step: NornStep<T>,
    options?: { readonly preloaded?: PreloadedNornPassContext; readonly settleEventId?: string },
  ): Promise<T> {
    const scope = [this.placement.spaceId, String(program.program_id)];
    let rawRequestRows: readonly QueryResultRow[];
    let nowMillis: number;
    let authorityPresent: boolean;
    if (options?.preloaded) {
      rawRequestRows = options.preloaded.rows;
      nowMillis = options.preloaded.nowMillis;
      authorityPresent = options.preloaded.authorityPresent;
    } else {
      const rows = await queryRows<QueryResultRow>(tx, "norn_request_index_v4", `SELECT r.request_id,r.request_ref,r.epoch,
          r.holder,r.delivery_message_id,r.delivered_at,r.settled_at,
          CASE WHEN r.delivered_at IS NOT NULL AND r.settled_at IS NULL THEN ${NORN_REQUEST_ABANDONED_SQL} ELSE FALSE END AS abandoned,
          CASE WHEN r.holder_user_id IS NULL AND r.delivered_at IS NOT NULL AND r.settled_at IS NULL
            THEN ${NORN_REQUEST_BROKE_OFF_SQL} ELSE FALSE END AS broke_off,
          floor(extract(epoch from clock_timestamp())*1000)::text AS now_millis,
          EXISTS (SELECT 1 FROM data.space_members m WHERE m.space_id=$1 AND m.user_id=$3) AS authority_present
        FROM (SELECT 1) one LEFT JOIN data.norn_requests r ON r.space_id=$1 AND r.program_id=$2
        ORDER BY r.created_at,r.request_id LIMIT 10000`, [...scope, String(program.authority_user_id)], 10_000);
      rawRequestRows = rows;
      nowMillis = Number(rows[0]!.now_millis);
      authorityPresent = rows[0]?.authority_present !== false;
    }
    const existingRequestRows = rawRequestRows.length > 0
      ? unshieldLoneSurrogatesInValue(
        JSON.parse(projectNornRequestRowsJson(encodeMbtSentinelJson(rawRequestRows))) as NornRequestRow[],
      )
      : [];
    const stopReason = !authorityPresent
      ? NORN_AUTHORITY_LEFT_SPACE
      : nullStr(program.stop_reason);
    const { write, result } = step({ spaceId: this.placement.spaceId, channelId: String(program.channel_id),
      programId: String(program.program_id), source: String(program.source), ledger: program.ledger_json,
      nowMs: nowMillis, stopReason,
      pageId: program.page_id === null || program.page_id === undefined ? null : String(program.page_id),
      pageName: program.page_name === null || program.page_name === undefined ? null : String(program.page_name),
      requests: existingRequestRows });
    const settleEventId = options?.settleEventId ?? null;
    if (!write) {
      if (settleEventId !== null) {
        await execQuery(tx, "norn_event_delivery_settled_v1", NORN_EVENT_DELIVERY_SETTLE_SQL,
          [this.placement.spaceId, String(program.program_id), settleEventId]);
      }
      return result;
    }
    if ("retryAtMs" in write) {
      await queryOne(tx, "norn_program_retry_v3", `WITH upd_program AS (
          UPDATE data.norn_programs
          SET next_due_at=CASE WHEN $4::jsonb IS NULL THEN $3::timestamptz ELSE LEAST(next_due_at,$3::timestamptz) END,
          ledger_json=COALESCE($4::jsonb,ledger_json),updated_at=clock_timestamp()
          WHERE space_id=$1 AND program_id=$2
        ), settle_delivery AS (
          UPDATE data.norn_event_deliveries SET delivered_at=clock_timestamp()
          WHERE $5::text IS NOT NULL AND space_id=$1 AND program_id=$2 AND event_id=$5 AND delivered_at IS NULL
        ) SELECT 1`, [...scope, new Date(write.retryAtMs).toISOString(),
        write.ledger === undefined ? null : JSON.stringify(write.ledger), settleEventId]);
      return result;
    }
    const writePlan = unshieldLoneSurrogatesInValue(JSON.parse(prepareNornPassWriteJson(
      encodeMbtSentinelJson(write), existingRequestRows.map((row) => row.requestId),
    )) as {
      delegatedIds: string[]; requestEntries: unknown[]; noticeEntries: unknown[];
      needsDelegatorCleanup: boolean; waitsJson: string | null; stopReason: string | null;
    });
    // Single-round-trip CTE write: updates the program ledger, upserts every indexed request (including clearing
    // stale delegator_user_id on rows no longer delegated), inserts any new notices, and settles an event delivery in one PostgreSQL hop.
    await queryOne(tx, "norn_program_pass_write_v3", `WITH upd_program AS (
        UPDATE data.norn_programs SET ledger_json=$3::jsonb,state=$4,
          next_due_at=$5,waits_json=$6::jsonb,stop_reason=$11,revision=revision+1,updated_at=clock_timestamp()
        WHERE space_id=$1 AND program_id=$2
      ), upsert_requests AS (
        INSERT INTO data.norn_requests
          (space_id,channel_id,program_id,request_id,request_ref,epoch,holder,delivery_message_id,settled_at)
        SELECT $1,COALESCE(entry.channel_id,$7),$2,entry.request_id,entry.request_ref,entry.epoch,entry.holder,entry.delivery_message_id,
          CASE WHEN entry.settled THEN clock_timestamp() END
        FROM jsonb_to_recordset($8::jsonb) AS entry(request_id text,request_ref text,epoch bigint,holder text,
          delivery_message_id text,settled boolean,channel_id text)
        ON CONFLICT (space_id,program_id,request_id) DO UPDATE SET epoch=EXCLUDED.epoch,holder=EXCLUDED.holder,
          delivery_message_id=CASE WHEN norn_requests.epoch=EXCLUDED.epoch THEN norn_requests.delivery_message_id
            ELSE 'norn:'||norn_requests.request_ref||':'||EXCLUDED.epoch END,
          delivered_at=CASE WHEN norn_requests.epoch=EXCLUDED.epoch THEN norn_requests.delivered_at END,
          instance_id=CASE WHEN norn_requests.epoch=EXCLUDED.epoch THEN norn_requests.instance_id END,
          -- Handed on, the Instance the old delivery started for it is let go like one that delegated it away.
          -- One it was handed to by address was at work here already, and stays.
          delegated_away_instance_id=CASE WHEN norn_requests.epoch<>EXCLUDED.epoch AND norn_requests.instance_id IS NULL
              AND norn_requests.delivered_at IS NOT NULL AND norn_requests.holder_user_id IS NULL
            THEN COALESCE(${requestInstance("norn_requests")},norn_requests.delegated_away_instance_id)
            ELSE norn_requests.delegated_away_instance_id END,
          holder_user_id=CASE WHEN norn_requests.epoch=EXCLUDED.epoch THEN norn_requests.holder_user_id END,
          -- Who delegated a request is known only while the ledger says it is delegated: given back, taken back or
          -- handed over, it is nobody's to take back.
          delegator_user_id=CASE WHEN norn_requests.request_id=ANY($9::text[]) THEN norn_requests.delegator_user_id ELSE NULL END,
          settled_at=COALESCE(norn_requests.settled_at,EXCLUDED.settled_at)
      ), ins_notices AS (
        INSERT INTO data.norn_notices (space_id,channel_id,program_id,notice_id,recipient,body)
        SELECT $1,$7,$2,entry.notice_id,entry.recipient,entry.body
        FROM jsonb_to_recordset($10::jsonb) AS entry(notice_id text,recipient text,body text)
        ON CONFLICT (space_id,program_id,notice_id) DO NOTHING
      ), settle_delivery AS (
        UPDATE data.norn_event_deliveries SET delivered_at=clock_timestamp()
        WHERE $12::text IS NOT NULL AND space_id=$1 AND program_id=$2 AND event_id=$12 AND delivered_at IS NULL
      ) SELECT 1`,
    [...scope, JSON.stringify(write.ledger), write.state,
      write.nextDueMs === null || write.state !== "running" ? null : new Date(write.nextDueMs).toISOString(),
      writePlan.waitsJson, String(program.channel_id), JSON.stringify(writePlan.requestEntries),
      writePlan.delegatedIds, JSON.stringify(writePlan.noticeEntries), writePlan.stopReason, settleEventId]);
    // Safety net only if an existing index row was omitted from write.requests (never happens in normal evaluation).
    if (writePlan.needsDelegatorCleanup) {
      await execQuery(tx, "norn_request_delegator_clear_v1", `UPDATE data.norn_requests SET delegator_user_id=NULL
        WHERE space_id=$1 AND program_id=$2 AND delegator_user_id IS NOT NULL AND NOT (request_id=ANY($3::text[]))`,
      [...scope, writePlan.delegatedIds]);
    }
    return result;
  }

  /**
   * Starts a program a committed message carries, and runs its first pass.
   * `(spaceId, programId)` is the program's identity, so a repeat starts
   * nothing. When a message carries multiple `norn run` blocks, `sourceMessageId`
   * names the committed message while `programId` identifies the block.
   */
  async start<T>(input: Scope & {
    /** Committed Channel message carrying this program; defaults to `programId`. */
    sourceMessageId?: string;
    authorKind: "user" | "agent"; authorId: string; authorityUserId: string; source: string;
    /** The Page block the program lives in, when it does. */
    page?: { pageId: string; name: string };
    ledger: (nowMs: number) => unknown }, step: NornStep<T>): Promise<T | undefined> {
    return this.transaction(input.requestId, "start", async tx => {
      const created = await queryOne<QueryResultRow>(tx, "norn_program_start_v3", `INSERT INTO data.norn_programs
          (space_id,channel_id,program_id,author_kind,author_id,authority_user_id,source,ledger_json,state,page_id,page_name)
        SELECT message.space_id,message.channel_id,$3,$4,$5,$6,$7,'{}'::jsonb,'running',$8,$9
        FROM data.messages message WHERE message.space_id=$1 AND message.channel_id=$2 AND message.message_id=$10
          AND message.deleted_at IS NULL AND message.recalled_at IS NULL
        ON CONFLICT (space_id,program_id) DO NOTHING
        RETURNING *,floor(extract(epoch from clock_timestamp())*1000)::text AS now_millis`,
      [this.placement.spaceId, input.channelId, input.programId, input.authorKind, input.authorId,
        input.authorityUserId, input.source, input.page?.pageId ?? null, input.page?.name ?? null,
        input.sourceMessageId ?? input.programId]);
      if (!created) return undefined;
      if (input.page) await clearPageProgramEndWaits(tx, this.placement.spaceId, input.channelId);
      return this.pass(tx, { ...created, ledger_json: input.ledger(Number(created.now_millis)) }, step);
    });
  }

  /** The program itself consumes the ask in this transaction. Replaying its
   * source to the author would start an extra turn. Only the result is work. */
  async startAgentQuestion<T>(input: Scope & {
    authorId: string; authorityUserId: string; source: string; ledger: (nowMs: number) => unknown;
  }, step: NornStep<T>): Promise<T | undefined> {
    if (!input.programId.startsWith(NORN_ASK_MESSAGE_PREFIX)) throw new ControlError("invalid_program_id", 400, "Invalid question id");
    return this.transaction(input.requestId, "start-agent-question", async tx => {
      await authorizeInstruction(tx, this.spaceId, input.channelId, input.authorityUserId);
      const ask = await queryOne(tx, "agent_inbox_norn_ask_v1", `INSERT INTO data.agent_inbox
          (space_id,channel_id,inbox_id,target_instance_id,wake_kind,body,created_at,acknowledged_at)
          SELECT $1,$2,$3,i.instance_id,'norn-ask',$6,now(),now()
          FROM data.instances i JOIN data.runs r ON r.run_id=i.run_id AND r.channel_id=i.channel_id
          WHERE i.channel_id=$2 AND i.instance_id=$4 AND r.owner_user_id=$5
          ON CONFLICT (space_id,channel_id,inbox_id) DO NOTHING RETURNING inbox_id`,
      [this.spaceId, input.channelId, input.programId, input.authorId, input.authorityUserId, input.source]);
      if (!ask) return undefined;
      const created = await this.createAgentProgram(tx, input);
      if (!created) throw new ControlError("norn_program_conflict", 409, "The program already exists");
      return this.pass(tx, { ...created, ledger_json: input.ledger(Number(created.now_millis)) }, step);
    });
  }

  private createAgentProgram(tx: DatabaseTransaction, input: Scope & {
    authorId: string; authorityUserId: string; source: string;
  }) {
    return queryOne<QueryResultRow>(tx, "norn_agent_program_start_v1", `INSERT INTO data.norn_programs
        (space_id,channel_id,program_id,author_kind,author_id,authority_user_id,source,ledger_json,state)
      SELECT c.space_id,c.channel_id,$3,'agent',$4,$5,$6,'{}'::jsonb,'running'
      FROM data.channels c WHERE c.space_id=$1 AND c.channel_id=$2
      ON CONFLICT (space_id,program_id) DO NOTHING
      RETURNING *,floor(extract(epoch from clock_timestamp())*1000)::text AS now_millis`,
    [this.placement.spaceId, input.channelId, input.programId, input.authorId, input.authorityUserId, input.source]);
  }

  /**
   * Starts a Norn program for a harness question (Claude AskUserQuestion,
   * Codex request_user_input, ACP elicitation) whose card message `cardMessageId`
   * is about to be committed, and marks its single open request as already
   * delivered on that message so the unified Norn ledger tracks it without
   * emitting a duplicate card.
   */
  async startHarnessQuestion<T>(input: Scope & {
    authorId: string; authorityUserId: string; holderUserId: string; cardMessageId: string; source: string;
    ledger: (nowMs: number) => unknown }, step: NornStep<T>): Promise<{ result: T; requestRef: string; ledgerRequestId: string } | undefined> {
    return this.transaction(input.requestId, "start-harness-question", async tx => {
      const created = await this.createAgentProgram(tx, input);
      if (!created) return undefined;
      const result = await this.pass(tx, { ...created, ledger_json: input.ledger(Number(created.now_millis)) }, step);
      const req = await queryOne<QueryResultRow>(tx, "norn_harness_request_deliver_v1", `UPDATE data.norn_requests
        SET delivery_message_id=$4,delivered_at=clock_timestamp(),holder_user_id=$5
        WHERE space_id=$1 AND program_id=$2 AND channel_id=$3 AND settled_at IS NULL
        RETURNING request_id,request_ref`,
      [this.placement.spaceId, input.programId, input.channelId, input.cardMessageId, input.holderUserId]);
      if (!req) return undefined;
      return { result, requestRef: String(req.request_ref), ledgerRequestId: String(req.request_id) };
    });
  }

  /** Marks a harness-bridged Norn question program to stop when its harness withdraws the card. */
  async callOffHarnessQuestion(input: { requestId: string; channelId: string; programId: string; instanceId: string }): Promise<boolean> {
    return this.transaction(input.requestId, "call-off-harness-question", async tx => Boolean(await queryOne(
      tx, "norn_harness_question_call_off_v1",
      `UPDATE data.norn_programs SET stop_reason=$5,updated_at=clock_timestamp()
        WHERE space_id=$1 AND channel_id=$2 AND program_id=$3 AND author_kind='agent' AND author_id=$4
          AND state='running' AND stop_reason IS NULL RETURNING program_id`,
      [this.placement.spaceId, input.channelId, input.programId, input.instanceId, NORN_QUESTION_CALLED_OFF])));
  }

  /** Resolves a member's canonical `@handle` or display name in this Space for addressing a Norn request. */
  async personMention(input: { requestId: string; userId: string }): Promise<string | undefined> {
    return this.read(input.requestId, "person-mention", async tx => {
      const row = await queryOne<QueryResultRow>(tx, "norn_person_mention_v1", `SELECT
          COALESCE(NULLIF(h.handle,''),NULLIF(h.name,''),NULLIF(m.display_name,'')) AS label
        FROM data.space_members m LEFT JOIN control.auth_users h ON h.id=m.user_id
        WHERE m.space_id=$1 AND m.user_id=$2 LIMIT 1`,
        [this.placement.spaceId, input.userId]);
      return normalizeNornPersonMention(typeof row?.label === "string" ? row.label : undefined);
    });
  }

  /**
   * A settled Norn request a reader can revise in place (Phase 3B): returns its
   * delivery card message, prior reply, program source, and asking Agent mention.
   */
  async settledRequestForReopen(input: { requestId: string; channelId: string; requestRef: string; userId: string }) {
    return this.read(input.requestId, "settled-request-reopen", async tx => {
      const row = await queryOne<QueryResultRow>(tx, "norn_request_settled_reopen_v2", `SELECT r.program_id,r.request_id,
          r.holder,r.holder_user_id,r.delivery_message_id,p.source,p.authority_user_id,
          p.ledger_json->'requests'->r.request_id->'reply' AS reply_json,
          ${AUTHOR_MENTION_SQL} AS author_mention
        ${NORN_REQ_PROG_CHAN_JOIN_SQL}
        WHERE r.space_id=$1 AND r.channel_id=$2 AND r.request_ref=$3 AND r.settled_at IS NOT NULL
          AND ${channelCapabilityPredicate({ capability: "message_append", channelAlias: "c", principalKindSql: "'user'",
            principalIdSql: "$4" })}
          AND (r.holder_user_id=$4 OR EXISTS (SELECT 1 FROM data.space_members m
            WHERE m.space_id=r.space_id AND m.user_id=$4 AND m.role IN ('owner','admin')))
        LIMIT 1`, [this.placement.spaceId, input.channelId, input.requestRef, input.userId]);
      return row ? {
        programId: String(row.program_id),
        ledgerRequestId: String(row.request_id),
        holder: String(row.holder),
        holderUserId: strOrNull(row.holder_user_id),
        deliveryMessageId: String(row.delivery_message_id),
        source: String(row.source),
        authorityUserId: String(row.authority_user_id),
        reply: row.reply_json as unknown,
        authorMention: strOrNull(row.author_mention),
      } : undefined;
    });
  }

  /** Records a revised human answer inside `ledger_json->'requests'->requestId` so view/page/card stay aligned. */
  async recordSettledRequestRevision(input: {
    requestId: string;
    channelId: string;
    programId: string;
    ledgerRequestId: string;
    reply: unknown;
    revisedByUserId: string;
    revisedAt: string;
  }): Promise<boolean> {
    return this.transaction(input.requestId, "record-settled-request-revision", async tx => Boolean(await queryOne(
      tx, "norn_request_settled_revision_v1", `UPDATE data.norn_programs
          SET ledger_json = jsonb_set(
            jsonb_set(
              jsonb_set(
                ledger_json,
                ARRAY['requests', $3, 'previousReply'],
                COALESCE(ledger_json->'requests'->$3->'reply', 'null'::jsonb),
                true
              ),
              ARRAY['requests', $3, 'reply'],
              $4::jsonb,
              true
            ),
            ARRAY['requests', $3, 'revisedAt'],
            to_jsonb($5::text),
            true
          ),
          updated_at = clock_timestamp()
          WHERE space_id=$1 AND program_id=$2
            AND ledger_json->'requests' ? $3
          RETURNING program_id`,
      [this.placement.spaceId, input.programId, input.ledgerRequestId, JSON.stringify(input.reply), input.revisedAt])));
  }

  /**
   * The program's text changed where it lives. The same ledger is evaluated
   * against the new text, as whoever changed it: what was already asked in the
   * same words stays asked, and nothing is asked twice.
   */
  async revise<T>(input: Scope & { source: string; authorityUserId: string }, step: NornStep<T>): Promise<T | undefined> {
    return this.transaction(input.requestId, "revise", async tx => {
      const program = await queryOne<QueryResultRow>(tx, "norn_program_revise_v2", `UPDATE data.norn_programs
        SET source=$4,authority_user_id=$5,stop_reason=CASE WHEN stop_reason=$6 THEN NULL ELSE stop_reason END,updated_at=clock_timestamp()
        WHERE space_id=$1 AND channel_id=$2 AND program_id=$3 AND state='running' RETURNING *`,
      [this.placement.spaceId, input.channelId, input.programId, input.source, input.authorityUserId, NORN_REMOVED_FROM_PAGE]);
      return program ? this.pass(tx, program, step) : undefined;
    });
  }

  /**
   * The Agent Instance that asked a question with a command (`xmatrix confirm`,
   * `choose`, `ask`) calls it off while it is open: the program the Hub wrote
   * for it is marked to stop, and its next pass cancels the request. Only the
   * Instance that asked can, and only that program. Returns the program, when
   * there was such a question.
   */
  async callOffQuestion(input: { requestId: string; channelId: string; requestRef: string; instanceId: string }): Promise<string | undefined> {
    return this.transaction(input.requestId, "call-off-question", async tx => {
      const row = await queryOne<QueryResultRow>(tx, "norn_question_call_off_v1", `UPDATE data.norn_programs p
          SET stop_reason=$6,updated_at=clock_timestamp()
        FROM data.norn_requests r WHERE r.space_id=p.space_id AND r.program_id=p.program_id AND r.space_id=$1 AND r.channel_id=$2
          AND r.request_ref=$3 AND r.settled_at IS NULL AND starts_with(p.program_id,$5) AND p.author_kind='agent'
          AND p.author_id=$4 AND p.state='running' AND p.stop_reason IS NULL
        RETURNING p.program_id`,
      [this.placement.spaceId, input.channelId, input.requestRef, input.instanceId, NORN_ASK_MESSAGE_PREFIX, NORN_QUESTION_CALLED_OFF]);
      return row ? String(row.program_id) : undefined;
    });
  }

  /**
   * The program's block left its Page: its next pass drains any in-flight
   * requests (blocking new dispatches) and ends the program once all are
   * settled, or stops immediately when none are in flight.
   */
  async remove(input: Scope): Promise<void> {
    await this.transaction(input.requestId, "remove", async tx => {
      await execQuery(tx, "norn_program_remove_v3", `UPDATE
        data.norn_programs SET stop_reason=$4,next_due_at=clock_timestamp(),updated_at=clock_timestamp()
        WHERE space_id=$1 AND channel_id=$2 AND program_id=$3 AND state='running' AND stop_reason IS NULL`,
      [this.placement.spaceId, input.channelId, input.programId, NORN_REMOVED_FROM_PAGE]);
      await clearPageProgramEndWaits(tx, this.placement.spaceId, input.channelId);
    });
  }

  /** Clears stale `norn-end:norn-page:…` waits when a stopped Page program block is removed from its Page. */
  async clearPageEndWaits(input: { requestId: string; channelId: string }): Promise<void> {
    await this.transaction(input.requestId, "clear-page-end-waits", tx =>
      clearPageProgramEndWaits(tx, this.placement.spaceId, input.channelId));
  }

  /**
   * The block came back before its removal finished draining or ended the
   * program: the removal is called off and the next pass immediately resumes
   * normal evaluation (restoring waits and deadlines). True when there was one
   * to call off.
   */
  async restore(input: Scope): Promise<boolean> {
    return this.transaction(input.requestId, "restore", async tx => Boolean(await queryOne(
      tx, "norn_program_restore_v2",
      `UPDATE data.norn_programs SET stop_reason=NULL,next_due_at=clock_timestamp(),updated_at=clock_timestamp()
        WHERE space_id=$1 AND channel_id=$2 AND program_id=$3 AND state='running' AND stop_reason=$4 RETURNING program_id`,
      [this.placement.spaceId, input.channelId, input.programId, NORN_REMOVED_FROM_PAGE])));
  }

  /** Locks a running program row and loads its request index, clock, and authority check in one PostgreSQL round trip. */
  private async runningWithRequests(tx: DatabaseTransaction, input: Scope): Promise<{
    program: QueryResultRow;
    preloaded: PreloadedNornPassContext;
  } | undefined> {
    const row = await queryOne<QueryResultRow>(tx, "norn_program_lock_with_requests_v1", `WITH locked_program AS MATERIALIZED (
        SELECT ${NORN_PROGRAM_PASS_COLUMNS_SQL} FROM data.norn_programs p
        WHERE p.space_id=$1 AND p.program_id=$2 AND p.state='running' FOR UPDATE
      ), ${NORN_PRELOAD_REQUESTS_CTE_SQL}
      SELECT ${NORN_PRELOAD_SELECT_TAIL_SQL}`, [this.placement.spaceId, input.programId]);
    const program = row?.program_json as QueryResultRow | null | undefined;
    if (!program) return undefined;
    return {
      program,
      preloaded: {
        rows: Array.isArray(row?.requests_json) ? row.requests_json as QueryResultRow[] : [],
        nowMillis: Number(row!.now_millis),
        authorityPresent: row?.authority_present !== false,
      },
    };
  }

  /** One step on a running program, holding its row. `undefined`: no such running program in this Channel. */
  async advance<T>(input: Scope, step: NornStep<T>): Promise<T | undefined> {
    return this.transaction(input.requestId, "advance", async tx => {
      const loaded = await this.runningWithRequests(tx, input);
      return loaded ? this.pass(tx, loaded.program, step, { preloaded: loaded.preloaded }) : undefined;
    });
  }

  /**
   * Verifies that `userId` holds the open person request `requestRef` in
   * `channelId` (while still able to read it), locks its running program row,
   * and advances the program in a single PostgreSQL transaction.
   */
  async advancePersonRequest<T>(
    input: { requestId: string; channelId: string; requestRef: string; userId: string },
    buildStep: (held: NornHeldPersonRequest) => NornStep<T>,
  ): Promise<{ held: NornHeldPersonRequest; result: T } | undefined> {
    return this.transaction(input.requestId, "advance-person-request", async tx => {
      const row = await queryOne<QueryResultRow>(tx, "norn_person_request_lock_v1", `SELECT
          p.program_id,p.channel_id,p.source,p.ledger_json,p.stop_reason,p.page_id,p.page_name,p.authority_user_id,
          r.channel_id AS req_channel_id,r.request_id AS req_id,r.epoch AS req_epoch,
          r.delivery_message_id AS req_delivery_message_id,r.holder AS req_holder
        ${NORN_REQ_PROG_CHAN_JOIN_SQL}
        WHERE r.space_id=$1 AND r.channel_id=$2 AND r.request_ref=$3 AND r.holder_user_id=$4
          AND r.settled_at IS NULL AND r.delivered_at IS NOT NULL AND p.state='running'
          AND ${userReadsChannelSql("c", "$4")}
        LIMIT 1 FOR UPDATE OF p`, [this.placement.spaceId, input.channelId, input.requestRef, input.userId]);
      if (!row) return undefined;
      const held: NornHeldPersonRequest = {
        channelId: String(row.req_channel_id),
        programId: String(row.program_id),
        ledgerRequestId: String(row.req_id),
        epoch: Number(row.req_epoch),
        deliveryMessageId: String(row.req_delivery_message_id),
        holder: String(row.req_holder),
        source: String(row.source),
        programChannelId: String(row.channel_id),
        ...pageMetaFields(row),
        authorityUserId: String(row.authority_user_id),
      };
      const result = await this.pass(tx, row, buildStep(held));
      return { held, result };
    });
  }

  /**
   * Deliver one durable outside-event obligation to its program and mark the
   * obligation settled in the same transaction. If the program is no longer
   * running, the obligation is settled without advancing. Because ledger
   * occurrence recording is idempotent by event id, a lost commit response is
   * safe to retry.
   */
  async deliverEvent<T>(input: Scope & { eventId: string }, step: NornStep<T>): Promise<T | undefined> {
    return this.transaction(input.requestId, "deliver-event", async tx => {
      const row = await queryOne<QueryResultRow>(tx, "norn_deliver_event_read_v1", `WITH delivery AS (
          SELECT delivered_at FROM data.norn_event_deliveries
          WHERE space_id=$1 AND program_id=$2 AND event_id=$3
        ), locked_program AS MATERIALIZED (
          SELECT ${NORN_PROGRAM_PASS_COLUMNS_SQL} FROM data.norn_programs p
          WHERE p.space_id=$1 AND p.program_id=$2 AND p.state='running'
            AND NOT EXISTS (SELECT 1 FROM delivery WHERE delivered_at IS NOT NULL)
          FOR UPDATE
        ), ${NORN_PRELOAD_REQUESTS_CTE_SQL}
        SELECT EXISTS (SELECT 1 FROM delivery WHERE delivered_at IS NOT NULL) AS already_delivered,
          ${NORN_PRELOAD_SELECT_TAIL_SQL}`,
      [this.placement.spaceId, input.programId, input.eventId]);
      if (row?.already_delivered === true) return undefined;
      const program = row?.program_json as QueryResultRow | null | undefined;
      if (!program) {
        await execQuery(tx, "norn_event_delivery_settled_v1", NORN_EVENT_DELIVERY_SETTLE_SQL,
          [this.placement.spaceId, input.programId, input.eventId]);
        return undefined;
      }
      return this.pass(tx, program, step, {
        preloaded: {
          rows: Array.isArray(row?.requests_json) ? row.requests_json as QueryResultRow[] : [],
          nowMillis: Number(row!.now_millis),
          authorityPresent: row?.authority_present !== false,
        },
        settleEventId: input.eventId,
      });
    });
  }

  /** Settle an outside-event delivery obligation without advancing (e.g., revoked access or stopped program). */
  async settleEventDelivery(input: Scope & { eventId: string }): Promise<void> {
    await this.transaction(input.requestId, "settle-event-delivery", tx =>
      execQuery(tx, "norn_event_delivery_settled_v1", NORN_EVENT_DELIVERY_SETTLE_SQL,
        [this.placement.spaceId, input.programId, input.eventId]));
  }

  /** Defer one failed outside-event delivery with bounded backoff so later programs are not starved. */
  async rescheduleEventDelivery(input: Scope & { eventId: string; delayMs: number }): Promise<void> {
    const delayMs = clampNornRescheduleDelayMs(input.delayMs);
    await this.transaction(input.requestId, "reschedule-event-delivery", tx =>
      execQuery(tx, "norn_event_delivery_reschedule_v1", `UPDATE data.norn_event_deliveries
        SET attempts=attempts+1,next_attempt_at=clock_timestamp()+make_interval(secs=>$4::integer/1000.0)
        WHERE space_id=$1 AND program_id=$2 AND event_id=$3 AND delivered_at IS NULL`,
      [this.placement.spaceId, input.programId, input.eventId, delayMs]));
  }

  /**
   * A step in which the holder of a request delegates it (Norn spec §7). When
   * the step took the delegation, the same transaction records the person who
   * delegated it, or whose Agent did, so that they alone can take it back and
   * their own Instances can be delivered it.
   */
  async delegate<T extends { refusal?: string }>(input: Scope & { ledgerRequestId: string; delegatorUserId: string;
    /** The Instance the delivery had started for the delegating Agent, to be let go. */
    delegatedAwayInstanceId?: string },
    step: NornStep<T>): Promise<T | undefined> {
    return this.transaction(input.requestId, "delegate", async tx => {
      const loaded = await this.runningWithRequests(tx, input);
      if (!loaded) return undefined;
      const result = await this.pass(tx, loaded.program, step, { preloaded: loaded.preloaded });
      if (result.refusal === undefined) {
        await execQuery(tx, "norn_request_delegator_v2", `UPDATE data.norn_requests
          SET delegator_user_id=$4,delegated_away_instance_id=COALESCE($5,delegated_away_instance_id)
          WHERE space_id=$1 AND program_id=$2 AND request_id=$3 AND settled_at IS NULL`,
        [this.placement.spaceId, input.programId, input.ledgerRequestId, input.delegatorUserId,
          input.delegatedAwayInstanceId ?? null]);
      }
      return result;
    });
  }

  /** What this Channel's programs need now: passes, deliveries and reports. */
  async channelWork(input: { requestId: string; channelId: string }): Promise<{
    eventDeliveries: Array<{ spaceId: string; programId: string; eventId: string; payload: unknown; attempts: number;
      running: boolean; authorityUserId: string; pageId: string | null; pageName: string | null; authorityAllowed: boolean }>;
    closings: Array<{ programId: string; requestId: string; holder: string; holderUserId: string;
      deliveryMessageId: string; source: string; reply: unknown }>;
    notices: Array<{ programId: string; noticeId: string; recipient: string; body: string;
      authorityUserId: string; onPage: boolean }>;
    releases: Array<{ programId: string; requestId: string; authorityUserId: string; runId: string | null;
      mention: string | null; holder: string | null; requestRef: string | null;
      deliveryMessageId: string | null; source: string | null; reply: unknown }>;
    delegatedAway: Array<{ programId: string; requestId: string; authorityUserId: string; runId: string | null;
      mention: string | null; holder: string | null; requestRef: string | null;
      deliveryMessageId: string | null; source: string | null; reply: unknown }>;
    passes: string[];
    passMeta: Array<{ programId: string; programChannelId: string; pageId: string | null;
      pageName: string | null; authorityUserId: string }>;
    deliveries: Array<{ programId: string; requestId: string; requestRef: string; epoch: number; holder: string;
      deliveryMessageId: string; authorityUserId: string; programChannelId: string; pageId: string | null;
      pageName: string | null; source: string; authorMention: string | null; onPage: boolean; handedOn: boolean;
      withPerson: boolean; there: { instanceId: string; mention: string } | null;
      addressed: { instanceId: string; mention: string } | null; delegation: unknown; request: unknown }>;
    reports: Array<{ programId: string; state: string; harnessSource?: string;
      harnessAnswers?: Record<string, string[]>; authorMention: string | null; onPage: boolean;
      authorInstanceId: string | null; name: string | null; authorityUserId: string; ended: unknown;
      requests: unknown; appRefs: string[]; authorityName: string | null;
      people: Array<{ userId: string; name: string }> }>;
  }> {
    return this.read(input.requestId, "channel-work", async tx => {
      const values = [input.channelId];
      const passes = await queryRows<QueryResultRow>(tx, "norn_channel_passes_v4", `SELECT p.program_id,p.channel_id,
          p.page_id,p.page_name,p.authority_user_id
        FROM data.norn_programs p WHERE p.state='running' AND (
          (p.channel_id=$1 AND (${NORN_PROGRAM_NEEDS_IMMEDIATE_STOP_SQL} OR p.next_due_at<=clock_timestamp()))
          OR EXISTS (SELECT 1 FROM data.norn_requests r
            WHERE r.space_id=p.space_id AND r.program_id=p.program_id AND r.channel_id=$1 AND ${NORN_REQUEST_ABANDONED_SQL})
        )
        ORDER BY p.created_at,p.program_id LIMIT 200`, values, 200);
      const deliveries = await queryRows<QueryResultRow>(tx, "norn_channel_deliveries_v7", `SELECT r.program_id,
          r.request_id,r.request_ref,r.epoch,r.holder,r.delivery_message_id,p.authority_user_id,p.page_id,p.page_name,
          p.channel_id AS program_channel_id,p.source,
          ${AUTHOR_MENTION_SQL} AS author_mention,
          p.ledger_json->'requests'->r.request_id AS request_json,there.instance_id AS there_instance_id,there.mention AS there_mention,
          -- An earlier holding of this request broke off: whoever takes it now reads what that one had done.
          EXISTS (SELECT 1 FROM jsonb_array_elements(${jsonbArrayExpr("p.ledger_json->'evidence'")}) gave_up
            WHERE gave_up->>'request'=r.request_id AND gave_up->>'reason'=$2) AS handed_on,
          -- A person takes part in this program, so what its Agents do is for a person to follow.
          EXISTS (SELECT 1 FROM data.norn_requests person WHERE person.space_id=r.space_id AND person.program_id=r.program_id
            AND (person.holder_user_id IS NOT NULL OR person.delegator_user_id IS NOT NULL)) AS with_person,
          -- How this holding came about when a participant made it: delegated, given back or taken back.
          (SELECT entry FROM jsonb_array_elements(${jsonbArrayExpr("p.ledger_json->'delegations'")}) WITH ORDINALITY AS made(entry,position)
            WHERE entry->>'request'=r.request_id ORDER BY made.position DESC LIMIT 1) AS delegation_json,
          addressed.instance_id AS addressed_instance_id,addressed.mention AS addressed_mention
        ${NORN_REQ_PROG_JOIN_SQL}
          LEFT JOIN LATERAL ${ADDRESSED_INSTANCE_SQL("r", "p.authority_user_id,r.delegator_user_id")} addressed ON TRUE
          -- A Page's program asks the same participant again where it already is: the Instance that last
          -- answered it for this program, if that one still takes messages.
          LEFT JOIN LATERAL (SELECT instance.instance_id, ${INSTANCE_MENTION_EXPR} AS mention
            FROM data.norn_requests earlier JOIN data.instances instance ON instance.instance_id=${requestInstance("earlier")}
              ${INSTANCE_REG_JOIN_SQL}
            WHERE p.page_id IS NOT NULL AND earlier.space_id=r.space_id AND earlier.program_id=r.program_id
              -- Whoever fits is chosen anew each time: only a participant asked for by name is asked again where it is.
              AND r.holder<>'@auto' AND earlier.holder=r.holder AND earlier.settled_at IS NOT NULL AND instance.channel_id=r.channel_id
              AND ${instanceTakesMessages("instance")}
              -- A request handed on goes to an Instance that has not had it.
              AND NOT EXISTS (SELECT 1 FROM data.agent_message_executions had WHERE had.instance_id=instance.instance_id
                AND had.channel_id=r.channel_id AND had.source_message_id LIKE 'norn:'||r.request_ref||':%')
            ORDER BY earlier.settled_at DESC LIMIT 1) there ON TRUE
        WHERE r.channel_id=$1 AND r.settled_at IS NULL AND r.delivered_at IS NULL
          AND ${NORN_REQUEST_DELIVERABLE_WHILE_STOPPING_SQL}
        ORDER BY r.created_at,r.request_id LIMIT 200`, [input.channelId, NORN_HANDED_ON_REASON], 200);
      const reports = await queryRows<QueryResultRow>(tx, "norn_channel_reports_v6", `SELECT p.program_id,p.state,
          p.authority_user_id,p.page_id,p.page_name,p.ledger_json->'ended' AS ended_json,
          CASE WHEN starts_with(p.program_id,$2) THEN p.source END AS harness_source,
          p.ledger_json->'harnessAnswers' AS harness_answers,
          -- What the program asked of connected apps: an approval it never used is void once it has ended.
          (SELECT COALESCE(jsonb_agg(app.request_ref),'[]'::jsonb) FROM data.norn_requests app
            WHERE app.space_id=p.space_id AND app.program_id=p.program_id AND starts_with(app.holder,'app:')) AS app_refs_json,
          -- A Page's program that ends is told to people: what it asked and of whom, and who answered it.
          CASE WHEN p.page_id IS NOT NULL THEN p.ledger_json->'requests' END AS requests_json,
          (SELECT COALESCE(jsonb_agg(DISTINCT jsonb_build_object('userId',person.holder_user_id,'name',person.holder)),'[]'::jsonb)
            FROM data.norn_requests person WHERE person.space_id=p.space_id AND person.program_id=p.program_id
              AND person.holder_user_id IS NOT NULL) AS people_json,
          (SELECT COALESCE(NULLIF(h.handle,''),NULLIF(h.name,''),m.display_name) FROM data.space_members m
              LEFT JOIN control.auth_users h ON h.id=m.user_id
            WHERE m.space_id=p.space_id AND m.user_id=p.authority_user_id) AS authority_name,
          ${AUTHOR_MENTION_SQL} AS author_mention,
          -- The Agent Instance that wrote the program: norn-end wakes it without registration launch (XMATRIX-HUB-FJ).
          CASE WHEN p.author_kind='agent' THEN p.author_id END AS author_instance_id
        FROM data.norn_programs p WHERE p.channel_id=$1 AND p.state<>'running' AND p.reported_at IS NULL
        ORDER BY p.updated_at,p.program_id LIMIT 200`, [input.channelId, NORN_HARNESS_PREFIX], 200);
      // The Instance a request started exists for that request alone. Once the request has ended, its Run is
      // stopped if still live, and the Instance is retired if it rests: an Instance at rest outlives its Run.
      const started = (instance: string) => `LEFT JOIN LATERAL (SELECT CASE WHEN run.status IN ('starting','running') THEN run.run_id END
              AS run_id,lower(${INSTANCE_LABEL_EXPR}||':'||instance.channel_instance_id::text) AS mention
            FROM data.instances instance JOIN data.runs run ON run.run_id=instance.run_id
              -- A registration removed since does not keep its Instance here.
              ${INSTANCE_REG_JOIN_SQL}
            WHERE instance.instance_id=${instance} LIMIT 1) started ON TRUE`;
      const releases = await queryRows<QueryResultRow>(tx, "norn_channel_releases_v8", `SELECT r.program_id,r.request_id,
          r.holder,r.request_ref,r.delivery_message_id,p.authority_user_id,p.source,
          p.ledger_json->'requests'->r.request_id->'reply' AS reply_json,started.run_id,started.mention
        ${NORN_REQ_PROG_JOIN_SQL}
          ${started(requestInstance("r"))}
        WHERE r.channel_id=$1 AND ${NORN_REQUEST_UNRELEASED_SQL} ORDER BY r.settled_at,r.request_id LIMIT 200`, values, 200);
      // So is the one whose Agent delegated the request, once nothing else keeps it here.
      const delegatedAway = await queryRows<QueryResultRow>(tx, "norn_channel_delegated_away_v3", `SELECT r.program_id,
          r.request_id,p.authority_user_id,started.run_id,started.mention
        ${NORN_REQ_PROG_JOIN_SQL}
          ${started("r.delegated_away_instance_id")}
        WHERE r.channel_id=$1 AND ${NORN_DELEGATED_AWAY_SQL} ORDER BY r.created_at,r.request_id LIMIT 200`, values, 200);
      // A person's request that has ended: its card is told how, and stops waiting on them.
      const closings = await queryRows<QueryResultRow>(tx, "norn_channel_closings_v2", `SELECT r.program_id,r.request_id,
          r.holder,r.holder_user_id,r.delivery_message_id,p.source,p.ledger_json->'requests'->r.request_id->'reply' AS reply_json
        ${NORN_REQ_PROG_JOIN_SQL}
        WHERE r.channel_id=$1 AND ${NORN_REQUEST_UNCLOSED_SQL} ORDER BY r.settled_at,r.request_id LIMIT 200`, values, 200);
      const notices = await queryRows<QueryResultRow>(tx, "norn_channel_notices_v1", `SELECT n.program_id,n.notice_id,
          n.recipient,n.body,p.authority_user_id,p.page_id
        FROM data.norn_notices n JOIN data.norn_programs p ON p.space_id=n.space_id AND p.program_id=n.program_id
        WHERE n.channel_id=$1 AND n.posted_at IS NULL ORDER BY n.created_at,n.notice_id LIMIT 200`, values, 200);
      const eventDeliveries = await queryRows<QueryResultRow>(tx, "norn_channel_event_deliveries_v4", `SELECT d.space_id,
          d.program_id,d.event_id,d.payload_json,d.attempts,p.state,p.stop_reason,p.authority_user_id,p.page_id,p.page_name,
          (member.user_id IS NOT NULL) AS authority_allowed
        FROM data.norn_event_deliveries d
          JOIN data.norn_programs p ON p.space_id=d.space_id AND p.program_id=d.program_id
          LEFT JOIN data.space_members member ON member.space_id=p.space_id AND member.user_id=p.authority_user_id
            AND member.role NOT IN ('viewer','participant')
        WHERE d.channel_id=$1 AND d.delivered_at IS NULL AND d.attempts < ${NORN_EVENT_MAX_ATTEMPTS}
          AND d.next_attempt_at<=clock_timestamp()
        ORDER BY d.next_attempt_at,d.created_at,d.program_id,d.event_id LIMIT 50`, values, 50);
      return unshieldLoneSurrogatesInValue(JSON.parse(projectNornChannelWorkJson(encodeMbtSentinelJson({
        eventDeliveries, closings, notices, releases, delegatedAway, passes, deliveries, reports,
      }))));
    });
  }

  /** The delivery message of this holding was appended and its launch dispatched. */
  async delivered(input: Scope & { ledgerRequestId: string; epoch: number;
    /** The Instance the request was handed to, when it went to one already there. */
    instanceId?: string;
    /** The person the request went to. */
    holderUserId?: string;
    /** For a request a connected app holds: how long from now the host looks at it again without being told. */
    hostDueInMs?: number }): Promise<void> {
    await this.transaction(input.requestId, "delivered", tx => execQuery(tx, "norn_request_delivered_v4", `UPDATE
      data.norn_requests SET delivered_at=clock_timestamp(),instance_id=$5,holder_user_id=$6,
        host_due_at=clock_timestamp()+make_interval(secs=>$7::double precision/1000.0)
      WHERE space_id=$1 AND program_id=$2
        AND request_id=$3 AND epoch=$4 AND delivered_at IS NULL`,
    [this.placement.spaceId, input.programId, input.ledgerRequestId, input.epoch,
      input.instanceId ?? null, input.holderUserId ?? null, input.hostDueInMs ?? null]));
  }

  /**
   * A request a connected app holds, found by its reference: which program
   * and ledger request it is, and under which holding. `undefined` when it has
   * ended or is no such request.
   */
  async appRequest(input: { requestId: string; requestRef: string }) {
    return this.read(input.requestId, "app-request", async tx => {
      const row = await queryOne<QueryResultRow>(tx, "norn_request_app_v2", `SELECT r.channel_id,r.program_id,r.request_id,r.epoch,
          p.channel_id AS program_channel_id,p.page_id,p.page_name,p.authority_user_id
        ${NORN_REQ_PROG_JOIN_SQL}
        WHERE r.space_id=$1 AND r.request_ref=$2 AND r.settled_at IS NULL AND starts_with(r.holder,'app:')
        LIMIT 1`, [this.placement.spaceId, input.requestRef]);
      return row ? { channelId: String(row.channel_id), programId: String(row.program_id), ledgerRequestId: String(row.request_id),
        epoch: Number(row.epoch), ...programBranchMeta(row) } : undefined;
    });
  }

  /** The reference a ledger request of this program is known by. */
  async requestRef(input: Scope & { ledgerRequestId: string }): Promise<string | undefined> {
    return this.read(input.requestId, "request-ref", async tx => {
      const row = await queryOne<QueryResultRow>(tx, "norn_request_ref_v1",
        "SELECT r.request_ref FROM data.norn_requests r WHERE r.space_id=$1 AND r.program_id=$2 AND r.request_id=$3 LIMIT 1",
        [this.placement.spaceId, input.programId, input.ledgerRequestId]);
      return row ? String(row.request_ref) : undefined;
    });
  }

  /**
   * The people a name addresses in this conversation: each member who can
   * read it and whose name or handle is `matches`. The caller delivers only
   * when that is exactly one person.
   */
  async people(input: { requestId: string; channelId: string; matches: (name: string) => boolean }): Promise<string[]> {
    return this.read(input.requestId, "people", async tx => {
      const rows = await queryRows<QueryResultRow>(tx, "norn_channel_people_v1", `SELECT m.user_id,
          COALESCE(NULLIF(h.name,''),m.display_name,'') AS name,h.handle
        FROM data.channels c JOIN data.space_members m ON m.space_id=c.space_id LEFT JOIN control.auth_users h ON h.id=m.user_id
        WHERE c.space_id=$1 AND c.channel_id=$2 AND ${userReadsChannelSql("c", "m.user_id")}
        ORDER BY m.user_id LIMIT 10000`, [this.placement.spaceId, input.channelId], 10_000);
      return rows.filter(row => [row.name, row.handle].some(name => typeof name === "string" && name && input.matches(name)))
        .map(row => String(row.user_id));
    });
  }

  /**
   * The open request this person holds by its reference, while they can still
   * read its conversation (the same rule that delivered it to them);
   * undefined when there is none, or when that access has been withdrawn.
   */
  async personRequest(input: { requestId: string; requestRef: string; userId: string }) {
    return this.read(input.requestId, "person-request", async tx => {
      const row = await queryOne<QueryResultRow>(tx, "norn_request_person_v4", `SELECT r.channel_id,r.program_id,
          r.request_id,r.epoch,r.delivery_message_id,r.holder,p.source,p.channel_id AS program_channel_id,p.page_id,p.page_name,p.authority_user_id
        ${NORN_REQ_PROG_CHAN_JOIN_SQL}
        WHERE r.space_id=$1 AND r.request_ref=$2 AND r.holder_user_id=$3 AND r.settled_at IS NULL AND r.delivered_at IS NOT NULL
          AND ${userReadsChannelSql("c", "$3")}
        LIMIT 1`, [this.placement.spaceId, input.requestRef, input.userId]);
      return row ? { channelId: String(row.channel_id), programId: String(row.program_id), ledgerRequestId: String(row.request_id),
        epoch: Number(row.epoch), deliveryMessageId: String(row.delivery_message_id), holder: String(row.holder),
        source: String(row.source), ...programBranchMeta(row) } : undefined;
    });
  }

  /**
   * The open request this person delegated, by its reference, while they can
   * still read its conversation: what taking it back needs, and the card of a
   * person who holds it for them, which is then closed.
   */
  async delegatedRequest(input: { requestId: string; requestRef: string; userId: string }) {
    return this.read(input.requestId, "delegated-request", async tx => {
      const row = await queryOne<QueryResultRow>(tx, "norn_request_delegated_v2", `SELECT r.channel_id,r.program_id,
          r.request_id,r.holder_user_id,r.delivery_message_id,r.delivered_at,
          p.channel_id AS program_channel_id,p.page_id,p.page_name,p.authority_user_id
        ${NORN_REQ_PROG_CHAN_JOIN_SQL}
        WHERE r.space_id=$1 AND r.request_ref=$2 AND r.delegator_user_id=$3 AND r.settled_at IS NULL
          AND ${userReadsChannelSql("c", "$3")}
        LIMIT 1`, [this.placement.spaceId, input.requestRef, input.userId]);
      return row ? { channelId: String(row.channel_id), programId: String(row.program_id), ledgerRequestId: String(row.request_id),
        ...programBranchMeta(row),
        delegate: typeof row.holder_user_id === "string" && row.delivered_at !== null
          ? { userId: row.holder_user_id, cardMessageId: String(row.delivery_message_id) } : null } : undefined;
    });
  }

  /**
   * Whether a request of this program can be delegated to the Instance at
   * `address` (`@claude:2`): one in this conversation whose Run is the
   * program's authority's or the delegator's own, and which takes messages.
   */
  async instanceAt(input: Scope & { address: string; delegatorUserId: string }): Promise<boolean> {
    return this.read(input.requestId, "instance-at", async tx => Boolean(await queryOne(
      tx, "norn_instance_at_v2", `SELECT addressed.instance_id FROM data.norn_programs p
          CROSS JOIN LATERAL (SELECT $4::text AS holder,$2::text AS channel_id) asked
          CROSS JOIN LATERAL ${ADDRESSED_INSTANCE_SQL("asked", "p.authority_user_id,$5::text")} addressed
        WHERE p.space_id=$1 AND p.program_id=$3 LIMIT 1`,
      [this.placement.spaceId, input.channelId, input.programId, input.address, input.delegatorUserId])));
  }

  /** The Instance this ended request started was stopped or retired, or had already gone. */
  async released(input: Scope & { ledgerRequestId: string }): Promise<void> {
    await this.transaction(input.requestId, "released", tx => execQuery(tx, "norn_request_released_v1", `UPDATE
      data.norn_requests SET released_at=clock_timestamp() WHERE space_id=$1 AND program_id=$2 AND request_id=$3
        AND settled_at IS NOT NULL AND released_at IS NULL`, [this.placement.spaceId, input.programId, input.ledgerRequestId]));
  }

  /** The Instance a delegated request's Agent held it in was stopped or retired, or had already gone. */
  async letGoDelegatedAway(input: Scope & { ledgerRequestId: string }): Promise<void> {
    await this.transaction(input.requestId, "delegated-away", tx => execQuery(tx, "norn_request_delegated_away_v1", `UPDATE
      data.norn_requests SET delegated_away_instance_id=NULL WHERE space_id=$1 AND program_id=$2 AND request_id=$3
        AND delegated_away_instance_id IS NOT NULL`, [this.placement.spaceId, input.programId, input.ledgerRequestId]));
  }

  /** What the program said was posted to its conversation. */
  async noticed(input: Scope & { noticeId: string }): Promise<void> {
    await this.transaction(input.requestId, "noticed", tx => execQuery(tx, "norn_notice_posted_v1", `UPDATE
      data.norn_notices SET posted_at=clock_timestamp() WHERE space_id=$1 AND program_id=$2 AND notice_id=$3
        AND posted_at IS NULL`, [this.placement.spaceId, input.programId, input.noticeId]));
  }

  /** The program's end was told to the Channel. */
  async reported(input: Scope): Promise<void> {
    await this.transaction(input.requestId, "reported", tx => execQuery(tx, "norn_program_reported_v1", `UPDATE
      data.norn_programs SET reported_at=clock_timestamp() WHERE space_id=$1 AND program_id=$2 AND state<>'running'
        AND reported_at IS NULL`, [this.placement.spaceId, input.programId]));
  }

  /**
   * The open request a Run answers by its reference. The Run holds it only if
   * the request's delivery message started the Run or one of its turns, or the
   * request was handed to the Run's Instance.
   */
  async heldRequest(input: { requestId: string; channelId: string; requestRef: string; runId: string; instanceId: string }) {
    return this.read(input.requestId, "held-request", async tx => {
      const row = await queryOne<QueryResultRow>(tx, "norn_request_held_v6", `SELECT r.program_id,r.request_id,r.epoch,
          r.holder,r.delivery_message_id,r.settled_at,p.source,p.channel_id AS program_channel_id,p.page_id,p.page_name,p.authority_user_id,
          ${nornRunHoldsRequestSql("r", "$4", "$5")} AS held,
          -- The delivery started this Run for the request: it was not handed to an Instance already here.
          (r.instance_id IS DISTINCT FROM $5 AND EXISTS (SELECT 1 FROM data.agent_launches launch WHERE launch.run_id=$4
              AND launch.channel_id=r.channel_id AND launch.trigger_id=r.delivery_message_id
              AND launch.state NOT IN ('failed','cancelled'))) AS started_for
        ${NORN_REQ_PROG_JOIN_SQL}
        WHERE r.space_id=$1 AND r.channel_id=$2 AND r.request_ref=$3 LIMIT 1`,
        [this.placement.spaceId, input.channelId, input.requestRef, input.runId, input.instanceId]);
      const res = projectNornHeldRequestJson(row ? encodeMbtSentinelJson(row) : "", Boolean(row));
      if (!res.ok) throw new ControlError(res.code, res.status, res.message);
      return unshieldLoneSurrogatesInValue(JSON.parse(res.json) as {
        programId: string; requestId: string; epoch: number; holder: string; deliveryMessageId: string;
        source: string; startedFor: boolean; programChannelId: string; pageId: string | null;
        pageName: string | null; authorityUserId: string;
      });
    });
  }

  /** The open requests this Run holds, and those of the programs its Instance started. */
  async openRequests(input: { requestId: string; channelId: string; runId: string; instanceId: string }): Promise<Array<{
    requestRef: string; holder: string; programId: string; text: string; by: string | null; held: boolean; asked: boolean;
  }>> {
    return this.read(input.requestId, "open-requests", async tx => {
      const rows = (await queryRows<QueryResultRow>(
        tx, "norn_requests_open_v3", `SELECT r.request_ref,r.holder,r.program_id,
            p.ledger_json->'requests'->r.request_id->>'text' AS text,
            p.ledger_json->'requests'->r.request_id->>'by' AS by_millis,
            (p.author_kind='agent' AND p.author_id=$4) AS asked,
            ${nornRunHoldsRequestSql("r", "$3", "$4")} AS held
          ${NORN_REQ_PROG_JOIN_SQL}
          WHERE r.space_id=$1 AND r.channel_id=$2 AND r.settled_at IS NULL
          ORDER BY r.created_at,r.request_id LIMIT 200`,
        [this.placement.spaceId, input.channelId, input.runId, input.instanceId], 200))
        .map(row => ({ ...row, by_iso: row.by_millis === null ? null : new Date(Number(row.by_millis)).toISOString() }));
      return unshieldLoneSurrogatesInValue(JSON.parse(projectNornOpenRequestsJson(encodeMbtSentinelJson(rows))));
    });
  }

  /**
   * Open question cards (`ask`/`confirm`/`choose`) waiting on `holderUserId` in `channelId`,
   * grouped by the asking Agent's `instanceId`. Used on human prose replies so the asking
   * Agent can semantically settle answered cards instead of leaving zombie cards open.
   */
  async openQuestionCardsByAsker(input: {
    requestId: string;
    channelId: string;
    holderUserId: string;
  }): Promise<Record<string, { requestRef: string; text: string }[]>> {
    const rows = await this.read(input.requestId, "open-question-cards-by-asker", (tx) =>
      queryRows<QueryResultRow>(tx, "norn_open_question_cards_by_asker_v1", `SELECT r.request_ref, p.author_id AS asker_instance_id,
            p.ledger_json->'requests'->r.request_id->>'text' AS text
          ${NORN_REQ_PROG_JOIN_SQL}
          WHERE r.space_id=$1 AND r.channel_id=$2 AND r.holder_user_id=$3
            AND r.settled_at IS NULL AND p.author_kind='agent'
            AND p.program_id LIKE 'norn-ask:%'
          ORDER BY r.created_at DESC LIMIT 20`,
      [this.placement.spaceId, input.channelId, input.holderUserId], 20),
    );
    return unshieldLoneSurrogatesInValue(
      JSON.parse(groupNornOpenQuestionCardsJson(encodeMbtSentinelJson(rows))) as Record<string, { requestRef: string; text: string }[]>,
    );
  }
}

class NornSpaceError extends ControlError {
  constructor(code: string, status: number) { super(code, status, "The Space is unavailable"); }
}

/**
 * A request by its reference, as `userId` may see it: only if they can read
 * its conversation. Undefined otherwise, the same for "no such request".
 */
export async function readNornRequest(database: AuthorityDatabase, input: { requestId: string; spaceId: string; requestRef: string; userId: string }) {
  return readInActiveSpace(database, { requestId: input.requestId, operation: "norn.request", spaceId: input.spaceId }, NornSpaceError,
    async tx => {
      const row = await queryOne<QueryResultRow>(tx, "norn_request_view_v3", `SELECT r.channel_id,r.holder,r.delivery_message_id,
          (r.settled_at IS NULL AND r.delegator_user_id=$3) AS delegated_by_reader,
          p.ledger_json->'requests'->r.request_id AS request_json
        ${NORN_REQ_PROG_CHAN_JOIN_SQL}
        WHERE r.space_id=$1 AND r.request_ref=$2 AND ${userReadsChannelSql("c", "$3")} LIMIT 1`,
      [input.spaceId, input.requestRef, input.userId]);
      return row ? { channelId: String(row.channel_id), holder: String(row.holder), deliveryMessageId: String(row.delivery_message_id),
        delegatedByReader: row.delegated_by_reader === true,
        request: row.request_json as unknown } : undefined;
    });
}

/**
 * The open requests a person holds in a Space, the newest first, each as its program's ledger has it,
 * with the program's page and whoever wrote the program: only those in conversations they can still read,
 * the rule that delivered each to them. A request asked without a deadline stays open until it is
 * answered, so a person can hold many; the bound keeps the ones asked last.
 */
export async function readNornRequestsOfPerson(database: AuthorityDatabase, input: { requestId: string; spaceId: string; userId: string }): Promise<Array<{
  requestRef: string; channelId: string; deliveryMessageId: string; deliveredAt: string; programId: string;
  pageId: string | null; pageName: string | null; source: string; authorMention: string | null; request: unknown;
}>> {
  return readInActiveSpace(database, { requestId: input.requestId, operation: "norn.requests-of-person", spaceId: input.spaceId },
    NornSpaceError, async tx => {
      const rows = (await tx.query<QueryResultRow>({ name: "norn_requests_of_person_v2", text: `SELECT r.request_ref,
          r.channel_id,r.delivery_message_id,r.delivered_at,r.program_id,p.page_id,p.page_name,p.source,
          ${AUTHOR_MENTION_SQL} AS author_mention,
          p.ledger_json->'requests'->r.request_id AS request_json
        ${NORN_REQ_PROG_CHAN_JOIN_SQL}
        WHERE r.space_id=$1 AND r.holder_user_id=$2 AND r.settled_at IS NULL AND r.delivered_at IS NOT NULL
          AND ${channelCapabilityPredicate({ capability: "message_content_read", channelAlias: "c", principalKindSql: "'user'",
            principalIdSql: "$2" })}
        ORDER BY r.delivered_at DESC,r.request_id DESC LIMIT 200`, values: [input.spaceId, input.userId], maxRows: 200 }))
        .map(row => ({ ...row, delivered_at: new Date(row.delivered_at as string | Date).toISOString() }));
      return unshieldLoneSurrogatesInValue(JSON.parse(projectNornPersonRequestsJson(encodeMbtSentinelJson(rows))));
    });
}

/**
 * All programs started by a message (or a single addressed block when `programId`
 * carries `#norn:<index>`), in block order, as `userId` may see them: only if
 * they can read its conversation. Empty otherwise, the same for "no such program".
 */
export async function readMessageNornPrograms(database: AuthorityDatabase, input: { requestId: string; spaceId: string; programId: string; userId: string }) {
  const parsed = parseNornMessageProgramId(input.programId);
  const candidateIds = parsed.blockIndex > 0
    ? [input.programId]
    : Array.from({ length: MAX_MESSAGE_NORN_PROGRAMS }, (_, index) => nornMessageProgramId(parsed.messageId, index));
  return readInActiveSpace(database, { requestId: input.requestId, operation: "norn.message-programs", spaceId: input.spaceId }, NornSpaceError,
    async tx => (await queryRows<QueryResultRow>(tx, "norn_message_programs_view_v2",
      `SELECT p.program_id,p.channel_id,p.page_name,p.source,p.state,p.stop_reason,p.ledger_json
      FROM data.norn_programs p JOIN data.channels c ON c.space_id=p.space_id AND c.channel_id=p.channel_id
      WHERE p.space_id=$1 AND p.program_id=ANY($2::text[]) AND ${userReadsChannelSql("c", "$3")}
      LIMIT ${MAX_MESSAGE_NORN_PROGRAMS}`, [input.spaceId, candidateIds, input.userId], MAX_MESSAGE_NORN_PROGRAMS))
      .map(row => {
        const programId = String(row.program_id);
        return {
          programId,
          blockIndex: parseNornMessageProgramId(programId).blockIndex,
          channelId: String(row.channel_id),
          name: nullStr(row.page_name),
          source: String(row.source),
          state: String(row.state),
          stopReason: nullStr(row.stop_reason),
          ledger: row.ledger_json as unknown,
        };
      })
      .sort((a, b) => a.blockIndex - b.blockIndex));
}

/**
 * Which of these conversations were deleted. A deleted conversation's
 * identity is never used again, and the program that worked in it went with it.
 */
export async function readDeletedConversations(database: AuthorityDatabase, input: { requestId: string; spaceId: string; channelIds: string[] }) {
  return readInActiveSpace(database, { requestId: input.requestId, operation: "norn.deleted-conversations", spaceId: input.spaceId }, NornSpaceError,
    async tx => new Set((await queryRows<QueryResultRow>(tx, "norn_deleted_conversations_v1",
      "SELECT d.channel_id FROM data.channel_deletions d WHERE d.space_id=$1 AND d.channel_id=ANY($2::text[]) LIMIT 1000",
      [input.spaceId, input.channelIds.slice(0, 1000)], 1000)).map(row => String(row.channel_id))));
}

/**
 * The latest program of each named block of a Page, with its ledger. Read by
 * Space, because a Page's programs each work in a conversation of their own.
 * The caller has read the Page as whoever asks.
 */
export async function readPageNornPrograms(database: AuthorityDatabase, input: { requestId: string; spaceId: string; pageId: string }): Promise<Array<{
  name: string; programId: string; channelId: string; source: string; state: string;
  stopReason: string | null; retiredFromPageAt: string | null; runs: number; ledger: unknown;
}>> {
  return readInActiveSpace(database, { requestId: input.requestId, operation: "norn.page-programs", spaceId: input.spaceId }, NornSpaceError,
    async tx => {
      const rows = (await queryRows<QueryResultRow>(tx, "norn_page_programs_v3",
        `SELECT DISTINCT ON (p.page_name) p.page_name,p.program_id,p.channel_id,p.source,p.state,
            p.stop_reason,p.retired_from_page_at,p.ledger_json,(SELECT count(*) FROM data.norn_programs earlier WHERE earlier.space_id=p.space_id
              AND earlier.page_id=p.page_id AND earlier.page_name=p.page_name)::int AS runs
          FROM data.norn_programs p WHERE p.space_id=$1 AND p.page_id=$2
          ORDER BY p.page_name,p.created_at DESC LIMIT 200`, [input.spaceId, input.pageId], 200))
        .map(row => ({
          ...row,
          retired_from_page_at: row.retired_from_page_at == null ? null
            : row.retired_from_page_at instanceof Date ? row.retired_from_page_at.toISOString() : String(row.retired_from_page_at),
        }));
      return unshieldLoneSurrogatesInValue(JSON.parse(projectNornPageProgramsJson(encodeMbtSentinelJson(rows))));
    });
}

export async function readWaitingNornPrograms(database: AuthorityDatabase, input: {
  requestId: string; spaceId?: string; afterProgramId?: string; limit?: number;
}): Promise<Array<{
  spaceId: string; channelId: string; programId: string; pageId: string | null;
  pageName: string | null; authorityUserId: string; waits: unknown[];
}>> {
  const limit = clampNornWaitingLimit(input.limit ?? 200);
  return database.transaction({ requestId: input.requestId, operation: "norn.waiting-programs",
    statement: "single_read" }, async tx => {
    const rows = await tx.query<QueryResultRow>({ name: "norn_waiting_programs_v4", text: `SELECT p.space_id,p.channel_id,p.program_id,
        p.page_id,p.page_name,p.authority_user_id,p.waits_json
      FROM data.norn_programs p JOIN data.space_members member ON member.space_id=p.space_id
        AND member.user_id=p.authority_user_id AND member.role NOT IN ('viewer','participant')
      WHERE p.state='running' AND p.stop_reason IS NULL AND p.waits_json IS NOT NULL AND ($1::text IS NULL OR p.space_id=$1)
        AND ($2::text IS NULL OR p.program_id>$2)
      ORDER BY p.program_id LIMIT $3`, values: [input.spaceId ?? null, input.afterProgramId ?? null, limit], maxRows: limit });
    return unshieldLoneSurrogatesInValue(JSON.parse(projectNornWaitingProgramsJson(encodeMbtSentinelJson(rows))));
  });
}

export async function readHoldingNornPrograms(database: AuthorityDatabase, input: {
  requestId: string; spaceId: string; sourcePrefix: string;
}): Promise<Array<{
  channelId: string; programId: string; pageId: string | null; pageName: string | null;
  authorityUserId: string; holdKinds: string[];
}>> {
  return readInActiveSpace(database, { requestId: input.requestId, operation: "norn.holding-programs", spaceId: input.spaceId },
    NornSpaceError, async tx => {
      const rows = await queryRows<QueryResultRow>(tx, "norn_holding_programs_v2",
        `SELECT p.channel_id,p.program_id,p.page_id,p.page_name,p.authority_user_id,p.waits_json
          FROM data.norn_programs p
          JOIN data.space_members member ON member.space_id=p.space_id AND member.user_id=p.authority_user_id
            AND member.role NOT IN ('viewer','participant')
          WHERE p.space_id=$1 AND p.state='running' AND p.stop_reason IS NULL AND p.waits_json IS NOT NULL
            AND EXISTS (SELECT 1 FROM jsonb_array_elements(p.waits_json) w
              WHERE w->>'type'='hold' AND starts_with(COALESCE(w->>'kind',''), $2))
          ORDER BY p.program_id LIMIT 200`, [input.spaceId, input.sourcePrefix], 200);
      return unshieldLoneSurrogatesInValue(JSON.parse(
        projectNornHoldingProgramsJson(encodeMbtSentinelJson(rows), input.sourcePrefix),
      ));
    });
}

/** Completed one-shot page Norn candidates for deterministic fence retirement. */
export interface RetirableCompletedPageNorn {
  readonly spaceId: string;
  readonly pageId: string;
  readonly pageName: string;
  readonly programId: string;
  readonly channelId: string;
  readonly source: string;
  readonly authorityUserId: string;
  readonly updatedAt: string;
  readonly stopReason: string | null;
  readonly endedError: string | null;
  readonly governance: boolean;
  readonly agentSuggestOnly: boolean;
}

/**
 * Completed page programs on this shard whose fences may be auto-retired after
 * `graceMs` (default 24h). Skips rows already watermarked, superseded by a newer
 * run of the same page name, unreported endings, or ledger end errors.
 * Caller still re-checks live source match and Z3 gate.
 */
export async function listRetirableCompletedPageNorns(database: AuthorityDatabase, input: {
  readonly requestId: string;
  readonly shardId: string;
  readonly limit?: number;
  readonly graceMs?: number;
  readonly after?: { readonly updatedAt: string; readonly spaceId: string; readonly pageId: string; readonly pageName: string };
}): Promise<RetirableCompletedPageNorn[]> {
  const limit = Math.max(1, Math.min(50, Math.trunc(input.limit ?? 20)));
  const graceSecs = Math.max(60, Math.trunc((input.graceMs ?? 24 * 60 * 60 * 1000) / 1000));
  return database.transaction(
    { requestId: input.requestId, operation: "norn.retirable-completed-page", statement: "single_read" },
    async (tx) => {
      const rows = await queryRows<QueryResultRow & {
      space_id: string; page_id: string; page_name: string; program_id: string; channel_id: string;
      source: string; authority_user_id: string; updated_at: Date | string;
      stop_reason: string | null; ended_error: string | null;
      is_governance: boolean | null; agent_suggest_only: boolean | null;
    }>(tx, "norn_retirable_completed_page_v4", `SELECT p.space_id, p.page_id, p.page_name, p.program_id, p.channel_id, p.source,
            p.authority_user_id, p.updated_at, p.stop_reason,
            NULLIF(COALESCE(p.ledger_json->'ended'->>'error', ''), '') AS ended_error,
            COALESCE(p.page_id = (s.metadata_json->>'governancePageId'), false) AS is_governance,
            pg.agent_suggest_only
          FROM data.norn_programs p
          JOIN control.space_placement sp ON sp.space_id=p.space_id
            AND sp.state='active' AND sp.target_shard_id IS NULL AND sp.shard_id=$1
          JOIN data.pages pg ON pg.space_id=p.space_id AND pg.page_id=p.page_id
          LEFT JOIN data.spaces s ON s.space_id=p.space_id
          WHERE p.page_id IS NOT NULL
            AND p.page_name IS NOT NULL
            AND p.state='completed'
            AND p.stop_reason IS NULL
            AND p.reported_at IS NOT NULL
            AND p.retired_from_page_at IS NULL
            AND COALESCE(p.ledger_json->'ended'->>'error', '') = ''
            AND COALESCE(p.page_id = (s.metadata_json->>'governancePageId'), false) = false
            AND COALESCE(pg.agent_suggest_only, false) = false
            AND p.updated_at <= now() - make_interval(secs => $2::double precision)
            AND ($4::timestamptz IS NULL OR (p.updated_at, p.space_id, p.page_id, p.page_name) > ($4::timestamptz, $5::text, $6::text, $7::text))
            AND NOT EXISTS (
              SELECT 1 FROM data.norn_programs newer
              WHERE newer.space_id=p.space_id
                AND newer.page_id=p.page_id
                AND newer.page_name=p.page_name
                AND newer.created_at > p.created_at
            )
          ORDER BY p.updated_at ASC, p.space_id, p.page_id, p.page_name
          LIMIT $3`,
        [
          input.shardId,
          graceSecs,
          limit,
          input.after?.updatedAt ?? null,
          input.after?.spaceId ?? null,
          input.after?.pageId ?? null,
          input.after?.pageName ?? null,
        ],
        limit);
      const normalized = rows.map((row) => ({
        ...row,
        updated_at: row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at),
      }));
      return unshieldLoneSurrogatesInValue(
        JSON.parse(projectNornRetirablePageProgramsJson(encodeMbtSentinelJson(normalized))) as RetirableCompletedPageNorn[],
      );
    },
  );
}

/** Marks completed page programs so the retirement pass never rescans them. */
export async function markNornProgramsRetiredFromPage(database: AuthorityDatabase, input: {
  readonly requestId: string;
  readonly spaceId: string;
  readonly programIds: readonly string[];
}): Promise<number> {
  if (!input.programIds.length) return 0;
  return database.transaction(
    { requestId: input.requestId, operation: "norn.mark-retired-from-page" },
    async (tx) => (await queryRows<QueryResultRow>(tx, "norn_mark_retired_from_page_v1", `UPDATE data.norn_programs
          SET retired_from_page_at=clock_timestamp(), updated_at=clock_timestamp()
          WHERE space_id=$1
            AND program_id = ANY($2::text[])
            AND retired_from_page_at IS NULL
          RETURNING program_id`, [input.spaceId, [...input.programIds]], input.programIds.length)).length,
  );
}

/**
 * Record durable per-program outside-event delivery obligations at ingress.
 * Duplicate `(space_id, program_id, event_id)` rows are ignored so webhook
 * retries remain idempotent.
 */
export async function enqueueNornEventDeliveries(database: AuthorityDatabase, input: {
  requestId: string;
  deliveries: ReadonlyArray<{ spaceId: string; channelId: string; programId: string; eventId: string; payload: unknown }>;
}): Promise<number> {
  if (!input.deliveries.length) return 0;
  const rows = await database.transaction({ requestId: input.requestId.slice(0, 200),
    operation: "norn.enqueue-event-deliveries" }, tx => queryRows<QueryResultRow>(tx, "norn_event_deliveries_enqueue_v2",
    `INSERT INTO data.norn_event_deliveries
        (space_id,channel_id,program_id,event_id,payload_json)
      SELECT entry.space_id,entry.channel_id,entry.program_id,entry.event_id,entry.payload_json
      FROM jsonb_to_recordset($1::jsonb) AS entry(space_id text,channel_id text,program_id text,event_id text,payload_json jsonb)
        JOIN data.norn_programs p ON p.space_id=entry.space_id AND p.program_id=entry.program_id AND p.state='running' AND p.stop_reason IS NULL
      ON CONFLICT (space_id,program_id,event_id) DO NOTHING
      RETURNING program_id`,
    [JSON.stringify(unshieldLoneSurrogatesInValue(JSON.parse(
      prepareNornEventDeliveriesEnqueueJson(encodeMbtSentinelJson(input.deliveries)),
    )))], 200));
  return rows.length;
}
