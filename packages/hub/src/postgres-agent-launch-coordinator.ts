import { publishChannelInvocationsChanged } from "./channel-live-judgment";
import { reconcileIdleSleeps } from "./instance-idle-sleep";
import { reconcileAgentTurnRetries } from "./agent-turn-retry";
import { reconcileQuotaRetries } from "./agent-quota-retry";
import { reconcileReborn } from "./reborn-reconcile";
import { finalizeMachineRunTerminalReports } from "./machine-run-terminal-finalizer";
import { reconcileRegistrationRevocations } from "./registration-revocation-reconcile";
import { reconcileFirstMessageSummons } from "./first-message-summon-reconcile";
import { reconcileMessageSummonDispatches } from "./message-summon-reconcile";
import { reconcileNornPrograms } from "./norn-programs";
import { reconcileChannelAbout } from "./channel-about";
import { dispatchProductMessagePostCommit } from "./product-message-post-commit";
import { reconcileRegistrationPreparationCancellations } from "@xmatrix/db";
import { TERMINAL_RUN_STATUS_SQL } from "@xmatrix/protocol";
import { PostgresChannelSpaceDirectory, retryTransactionBeforeCommit, type AuthorityDatabase,
  CHANNEL_ABOUT_CHANNELS_WITH_WORK_SQL, CHANNEL_ABOUT_DUE_SQL,
  FIRST_MESSAGE_SUMMON_DUE_AT_SQL, FIRST_MESSAGE_SUMMON_PENDING_SQL,
  MESSAGE_SUMMON_DUE_AT_SQL, MESSAGE_SUMMON_PENDING_SQL,
  NORN_CHANNEL_DUE_SQL, NORN_PROGRAM_OPEN_SQL } from "@xmatrix/db";

import { createPostgresAuthorityFleet } from "./postgres-authority-fleet";
import {
  ACTIVE_LAUNCH_SQL, CLAIMABLE_LAUNCH_SQL, claim, claimAndPublishAgentLaunches, columnMs,
  machineSpawnCommand, publishClaimedAgentLaunches, reconnectWaitUntil,
  type AgentLaunchCoordinatorEnv, type AgentLaunchPublicationPort, type AgentLaunchWakeTarget,
  type ClaimedAgentLaunch, type LaunchRow, type LaunchSettlement,
} from "./postgres-agent-launch-publish";
import type { Env } from "./types";
import type { ScheduledStep, StepDue } from "./postgres-agent-launch-schedule";

export {
  claim, machineSpawnCommand, publishClaimedAgentLaunches, reconnectWaitUntil,
  type AgentLaunchCoordinatorEnv, type AgentLaunchPublicationPort, type AgentLaunchWakeTarget,
  type ClaimedAgentLaunch, type LaunchRow, type LaunchSettlement,
};

/** What one coordinator pass runs; see `runChannel`. */
export interface CoordinatorPassPlan {
  steps?: ReadonlySet<ScheduledStep>;
  includeParked: boolean;
}

export async function reconcileRunlessLaunches(database: AuthorityDatabase, shardId: string, channelId: string): Promise<void> {
  // A launch whose Run no longer exists can never be claimed or spawned. Settle
  // it as failed so it neither lingers as pending nor is mistaken for work.
  await retryTransactionBeforeCommit(database, { requestId: `runless-launch:${shardId}`,
    operation: "launch.coordinator.runless" }, (tx) => tx.query({
      name: "agent_launch_coordinator_runless_v2", text: `WITH runless AS MATERIALIZED (
          SELECT launch.launch_id FROM data.agent_launches launch
          WHERE launch.channel_id=$1 AND launch.state IN ('prepared','queued','admitted','spawned')
            AND NOT EXISTS (SELECT 1 FROM data.runs run WHERE run.run_id=launch.run_id)
            AND (launch.lease_until IS NULL OR launch.lease_until<clock_timestamp())
          ORDER BY launch.next_attempt_at,launch.launch_id LIMIT 100 FOR UPDATE OF launch SKIP LOCKED
        ) UPDATE data.agent_launches launch SET state='failed',retryable=FALSE,
          error_stage='run_missing',error_code='launch_run_missing',
          error_message='The launch no longer has a Run to start',
          version=launch.version+1,updated_at=clock_timestamp(),
          finished_at=COALESCE(launch.finished_at,clock_timestamp())
        FROM runless WHERE launch.launch_id=runless.launch_id`,
    values: [channelId], maxRows: 0,
  }));
}

export async function reconcileEndedRunLaunches(database: AuthorityDatabase, shardId: string, channelId: string): Promise<void> {
  // A Run can end before its Instance ever connects (a wrapper that fails at
  // startup). Its Launch would then stay spawned for good. Settle it.
  await retryTransactionBeforeCommit(database, { requestId: `ended-run-launch:${shardId}`,
    operation: "launch.coordinator.ended-run" }, (tx) => tx.query({
      name: "agent_launch_coordinator_ended_run_v2", text: `WITH ended AS MATERIALIZED (
          SELECT launch.launch_id FROM data.agent_launches launch
          JOIN data.runs run ON run.run_id=launch.run_id
          WHERE launch.channel_id=$1 AND launch.state IN ('prepared','queued','admitted','spawned')
            AND run.status IN (${TERMINAL_RUN_STATUS_SQL})
            AND (launch.lease_until IS NULL OR launch.lease_until<clock_timestamp())
          ORDER BY launch.next_attempt_at,launch.launch_id LIMIT 100 FOR UPDATE OF launch SKIP LOCKED
        ) UPDATE data.agent_launches launch SET state='failed',retryable=FALSE,
          error_stage='run_ended',error_code='launch_run_ended',
          error_message='The Run ended before its Instance connected',
          version=launch.version+1,updated_at=clock_timestamp(),
          finished_at=COALESCE(launch.finished_at,clock_timestamp())
        FROM ended WHERE launch.launch_id=ended.launch_id`,
    values: [channelId], maxRows: 0,
  }));
}

/** How long one reconciliation step may hold its round. A step past it keeps
 * running on its own but the round moves on, and the next round skips that
 * step until it settles, so one slow dependency cannot stall the rest. */
export const RECONCILE_STEP_DEADLINE_MS = 20_000;

const attemptAt = (row: string) => `GREATEST(${row}.next_attempt_at, COALESCE(${row}.lease_until, ${row}.next_attempt_at))`;

/** One page of the Channels on a shard with any open coordinated work, due now
 *  or later, in channel_id order: the cutover hands each of them to its own
 *  coordinator, which then keeps its own alarm. */
export async function channelsWithWork(database: AuthorityDatabase, shardId: string,
  afterChannelId: string, limit: number): Promise<string[]> {
  return database.transaction({ requestId: `agent-launch:channels-with-work:${shardId}`,
    operation: "launch.coordinator.channels-with-work", statement: "single_read" }, async (tx) =>
    (await tx.query<{ channel_id: string }>({ name: "agent_launch_channels_with_work_v10", text: `SELECT channel_id FROM (
        SELECT launch.channel_id FROM data.agent_launches launch
          WHERE ${ACTIVE_LAUNCH_SQL} AND ${CLAIMABLE_LAUNCH_SQL.replace("$3", "$1")}
        UNION SELECT intent.channel_id FROM data.agent_reborn_intents intent
          WHERE intent.state IN ('waiting','prepared') OR (intent.state='failed' AND intent.failure_notified_at IS NULL)
        UNION SELECT retry.channel_id FROM data.runs retry WHERE retry.capacity_retry_at IS NOT NULL
        UNION SELECT quota.channel_id FROM data.agent_quota_retries quota WHERE quota.next_check_at IS NOT NULL
        UNION SELECT idle.channel_id FROM data.runs idle WHERE idle.idle_sleep_at IS NOT NULL
        UNION SELECT report.channel_id FROM data.machine_run_terminal_reports report
        UNION SELECT stop.channel_id FROM data.registration_stop_intents stop WHERE stop.state='pending'
        UNION SELECT choice.channel_id FROM data.first_message_launch_choices choice WHERE ${FIRST_MESSAGE_SUMMON_PENDING_SQL}
        UNION SELECT summon.channel_id FROM data.message_summon_dispatches summon WHERE ${MESSAGE_SUMMON_PENDING_SQL}
        UNION SELECT p.channel_id FROM data.norn_programs p WHERE ${NORN_PROGRAM_OPEN_SQL}
        UNION SELECT r.channel_id FROM data.norn_requests r
          WHERE r.settled_at IS NULL OR r.released_at IS NULL OR r.delegated_away_instance_id IS NOT NULL
        UNION ${CHANNEL_ABOUT_CHANNELS_WITH_WORK_SQL}
        UNION SELECT prep.channel_id FROM data.registration_launch_intents prep
          WHERE prep.state='preparing' OR (prep.state='aborted' AND prep.cancellation_completed=FALSE)
        UNION SELECT u.channel_id FROM (
            SELECT run.run_id, run.channel_id, b.space_id
            FROM data.runs run
            JOIN data.run_agent_registrations b ON b.run_id=run.run_id AND b.owner_user_id=run.owner_user_id
            WHERE run.status IN (${TERMINAL_RUN_STATUS_SQL})
              AND NOT EXISTS (SELECT 1 FROM data.registration_stop_intents s WHERE s.run_id=run.run_id)
            OFFSET 0
          ) u
          JOIN data.channels c ON c.channel_id=u.channel_id AND c.space_id=u.space_id
          LEFT JOIN data.instances i ON i.run_id=u.run_id AND i.channel_id=u.channel_id
          LEFT JOIN data.agent_launches l ON l.run_id=u.run_id AND l.channel_id=u.channel_id
          WHERE i.run_id IS NOT NULL OR l.run_id IS NOT NULL
      ) work WHERE channel_id>$2 ORDER BY channel_id LIMIT $3`,
      values: [shardId, afterChannelId, limit], maxRows: limit })).map(row => String(row.channel_id)));
}

/**
 * When one Channel next has coordinated work, across every kind it owns. Each
 * term mirrors the exact predicate its `run` step selects on, so a due time is
 * always actionable: a term that could fire without its step being able to act
 * would spin the Channel's alarm.
 */
/** The coordinated work one pass can do, each run by its own step. */
export type CoordinatorStep = "registrationPreparation" | "registrationStop" | "runTerminal" | "reborn" | "messageSummon" | "launch" | "turnRetry" |
  "idleSleep" | "firstMessageSummon" | "quotaRetry" | "norn" | "channelAbout";

function dueTime(value: string | Date | null | undefined): number | undefined {
  const due = columnMs(value);
  return Number.isFinite(due) ? due : undefined;
}

/** One read of when each kind of this Channel's work is next due, so a pass runs only the steps that have work. */
export async function nextChannelStepDue(database: AuthorityDatabase, shardId: string, channelId: string): Promise<StepDue> {
  return database.transaction({ requestId: `agent-launch:next-due:${channelId}`,
    operation: "launch.coordinator.next-due", statement: "single_read" }, async (tx) => {
    const rows = await tx.query<Record<"launch_due" | "reborn_due" | "report_due" | "preparation_due" | "stop_due"
      | "retry_due" | "quota_due" | "idle_sleep_due" | "summon_due" | "message_summon_due" | "norn_due" | "about_due", string | Date | null>>({
      name: "agent_launch_channel_step_due_v11",
      text: `SELECT LEAST(
        (SELECT MIN(${attemptAt("launch")}) FROM data.agent_launches launch
          WHERE launch.channel_id=$1 AND ${ACTIVE_LAUNCH_SQL} AND ${CLAIMABLE_LAUNCH_SQL.replace("$3", "$2")}),
        -- A Launch whose Run is gone or ended is settled by the runless and
        -- ended-run steps, which a timed pass runs as Launch work.
        (SELECT MIN(COALESCE(launch.lease_until, launch.next_attempt_at)) FROM data.agent_launches launch
          WHERE launch.channel_id=$1 AND launch.state IN ('prepared','queued','admitted','spawned')
            AND NOT EXISTS (SELECT 1 FROM data.runs run WHERE run.run_id=launch.run_id
              AND run.status NOT IN (${TERMINAL_RUN_STATUS_SQL})))) AS launch_due,
        (SELECT MIN(CASE WHEN intent.state IN ('waiting','prepared')
            THEN LEAST(intent.expires_at, ${attemptAt("intent")}) ELSE ${attemptAt("intent")} END)
          FROM data.agent_reborn_intents intent WHERE intent.channel_id=$1
            AND (intent.state IN ('waiting','prepared') OR (intent.state='failed' AND intent.failure_notified_at IS NULL))) AS reborn_due,
        LEAST((SELECT MIN(${attemptAt("report")}) FROM data.machine_run_terminal_reports report
          WHERE report.channel_id=$1 AND report.state='pending'),
        (SELECT MIN(report.finalized_at)+interval '7 days' FROM data.machine_run_terminal_reports report
          WHERE report.channel_id=$1 AND report.state='finalized')) AS report_due,
        LEAST((SELECT MIN(prep.next_check_at) FROM data.registration_launch_intents prep
          WHERE prep.channel_id=$1 AND prep.state='preparing'),
        (SELECT MIN(prep.updated_at) FROM data.registration_launch_intents prep
          WHERE prep.channel_id=$1 AND prep.state='aborted' AND prep.cancellation_completed=FALSE
            AND NOT EXISTS (SELECT 1 FROM data.runs run WHERE run.run_id=prep.run_id))) AS preparation_due,
        LEAST((SELECT MIN(${attemptAt("stop")}) FROM data.registration_stop_intents stop
          WHERE stop.channel_id=$1 AND stop.state='pending'),
        (SELECT MIN(u.updated_at) FROM (
            SELECT run.run_id, run.channel_id, run.owner_user_id, run.updated_at
            FROM data.runs run
            WHERE run.channel_id=$1 AND run.status IN (${TERMINAL_RUN_STATUS_SQL})
              AND NOT EXISTS (SELECT 1 FROM data.registration_stop_intents s WHERE s.run_id=run.run_id)
            OFFSET 0
          ) u
          JOIN data.run_agent_registrations b ON b.run_id=u.run_id AND b.owner_user_id=u.owner_user_id
          JOIN data.channels c ON c.channel_id=u.channel_id AND c.space_id=b.space_id
          WHERE EXISTS (SELECT 1 FROM data.instances i WHERE i.run_id=u.run_id AND i.channel_id=$1)
            OR EXISTS (SELECT 1 FROM data.agent_launches l WHERE l.run_id=u.run_id AND l.channel_id=$1))) AS stop_due,
        (SELECT MIN(capacity_retry_at) FROM data.runs WHERE channel_id=$1 AND capacity_retry_at IS NOT NULL) AS retry_due,
        (SELECT MIN(next_check_at) FROM data.agent_quota_retries WHERE channel_id=$1 AND next_check_at IS NOT NULL) AS quota_due,
        (SELECT MIN(idle_sleep_at) FROM data.runs WHERE channel_id=$1 AND idle_sleep_at IS NOT NULL) AS idle_sleep_due,
        (SELECT MIN(${FIRST_MESSAGE_SUMMON_DUE_AT_SQL}) FROM data.first_message_launch_choices choice
          WHERE choice.channel_id=$1 AND ${FIRST_MESSAGE_SUMMON_PENDING_SQL}) AS summon_due,
        (SELECT MIN(${MESSAGE_SUMMON_DUE_AT_SQL}) FROM data.message_summon_dispatches summon
          WHERE summon.channel_id=$1 AND ${MESSAGE_SUMMON_PENDING_SQL}) AS message_summon_due,
        ${NORN_CHANNEL_DUE_SQL} AS norn_due,
        ${CHANNEL_ABOUT_DUE_SQL} AS about_due`,
      values: [channelId, shardId], maxRows: 1 });
    const row = rows[0];
    const due: StepDue = {};
    const set = (step: ScheduledStep, value: string | Date | null | undefined) => {
      const time = dueTime(value);
      if (time !== undefined) due[step] = time;
    };
    set("launch", row?.launch_due); set("reborn", row?.reborn_due); set("runTerminal", row?.report_due);
    set("registrationPreparation", row?.preparation_due); set("registrationStop", row?.stop_due);
    set("turnRetry", row?.retry_due); set("idleSleep", row?.idle_sleep_due);
    set("firstMessageSummon", row?.summon_due);
    set("messageSummon", row?.message_summon_due);
    set("quotaRetry", row?.quota_due); set("norn", row?.norn_due); set("channelAbout", row?.about_due);
    return due;
  });
}

/** How long a resolved Channel route serves later passes before it is read again. */
const LOCATED_ROUTE_TTL_MS = 60_000;

/** Channels one handover page wakes. */
export const HANDOVER_PAGE_LIMIT = 200;

/** Stateless publisher: PostgreSQL Launch rows remain the only business facts. */
export class RelayPostgresAgentLaunchCoordinatorService {
  /** Reconciliation steps still running past their deadline. */
  private readonly overdue = new Set<string>();
  /** Channel routes this coordinator resolved recently. */
  private readonly located = new Map<string, { shardId: string; until: number }>();

  constructor(private readonly env: AgentLaunchCoordinatorEnv,
    private readonly stepDeadlineMs = RECONCILE_STEP_DEADLINE_MS) {}

  enabled(): boolean {
    return true;
  }

  private fleet() {
    return createPostgresAuthorityFleet(this.env, {
      applicationName: "xmatrix-agent-launch-coordinator", statementTimeoutMs: 5_000,
      transactionTimeoutMs: 10_000, lockTimeoutMs: 2_000,
    });
  }

  /** One reconciliation step under the round's deadline. */
  async boundedStep(name: string, work: () => Promise<unknown>, stepMs: Record<string, number>): Promise<void> {
    if (this.overdue.has(name)) { stepMs[name] = -1; return; }
    const startedAt = performance.now();
    // A failed step leaves its work due, so the next pass retries it; the
    // failure itself is logged rather than swallowed, or nobody learns of it.
    const running = Promise.resolve().then(work).then(() => undefined, (error: unknown) => {
      console.warn("PostgreSQL Agent Launch reconciliation step failed", { step: name,
        errorCode: error && typeof error === "object" && "code" in error && typeof error.code === "string"
          ? error.code : error instanceof Error ? error.name : "unknown" });
    });
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = await Promise.race([running.then(() => false),
      new Promise<boolean>(resolve => { timer = setTimeout(() => resolve(true), this.stepDeadlineMs); })]);
    clearTimeout(timer);
    stepMs[name] = Math.round(performance.now() - startedAt);
    if (!late) return;
    this.overdue.add(name);
    console.warn("PostgreSQL Agent Launch reconciliation step overran its deadline", { step: name,
      deadlineMs: this.stepDeadlineMs });
    void running.finally(() => this.overdue.delete(name));
  }

  /**
   * One Channel's coordinated work, in dependency order: registration
   * preparations, terminal reports (a stopped predecessor unblocks its reborn),
   * reborns, launch repair, routing retries, then claiming and publishing its
   * Launches. Every step reads only this Channel and runs under the deadline.
   */
  /**
   * `plan.steps`: the kinds of work this pass runs — those due and those an
   * event named; undefined runs every kind (the Channel's due times could not
   * be read). `plan.includeParked`: an event may have moved a stop parked on
   * its host, so the stop step looks at parked stops too.
   */
  async runChannel(route: { channelId: string; shardId?: string }, plan: CoordinatorPassPlan): Promise<number> {
    if (!this.enabled()) return 0;
    const startedAt = performance.now();
    const fleet = this.fleet();
    const shard = await this.shardFor(fleet, route);
    const { channelId } = route;
    const stepMs: Record<string, number> = {};
    const runs = (name: ScheduledStep) => !plan.steps || plan.steps.has(name);
    const step = (name: CoordinatorStep | "endedRun" | "runless",
      kind: CoordinatorStep, work: () => Promise<unknown>) =>
      runs(kind) ? this.boundedStep(`${name}:${channelId}`, work, stepMs) : Promise.resolve();
    await step("registrationPreparation", "registrationPreparation", () => reconcileRegistrationPreparationCancellations(
      shard.database, fleet.directoryDatabase, channelId));
    // An authority change or a Run ending woke this Channel: re-check its
    // registration Runs, then deliver and confirm their stops.
    await step("registrationStop", "registrationStop", () => reconcileRegistrationRevocations(
      shard.database, fleet.directoryDatabase, shard.shardId, this.env, channelId, plan.includeParked));
    await step("runTerminal", "runTerminal", () => finalizeMachineRunTerminalReports(this.env as Env, fleet.directoryDatabase, channelId));
    await step("turnRetry", "turnRetry", () => reconcileAgentTurnRetries(this.env as Env, shard.database, channelId));
    await step("quotaRetry", "quotaRetry", () => reconcileQuotaRetries(this.env as Env, shard.database, channelId));
    await step("idleSleep", "idleSleep", () => reconcileIdleSleeps(this.env as Env, shard.database, channelId));
    // A first message decided (or due to be) whose summon its request never finished.
    await step("firstMessageSummon", "firstMessageSummon", () => reconcileFirstMessageSummons(this.env as Env,
      shard.database, channelId));
    // Durable per-summon dispatches whose append/edit fast path hit live-typing races or budget cutoffs.
    await step("messageSummon", "messageSummon", () => reconcileMessageSummonDispatches(this.env as Env,
      shard.database, channelId));
    // Programs read what the steps above settled: a Run that ended, a launch that failed.
    await step("norn", "norn", () => reconcileNornPrograms(this.env as Env, channelId, dispatchProductMessagePostCommit));
    await step("channelAbout", "channelAbout", () => reconcileChannelAbout(this.env as Env, shard.database, channelId));
    await step("reborn", "reborn", () => reconcileReborn(shard.database, shard.shardId, this.env, fleet.directoryDatabase, channelId));
    await step("endedRun", "launch", () => reconcileEndedRunLaunches(shard.database, shard.shardId, channelId));
    await step("runless", "launch", () => reconcileRunlessLaunches(shard.database, shard.shardId, channelId));
    const claimed = runs("launch")
      ? await this.claimAndPublish({ channelId, shardId: shard.shardId, launchIds: [] }) : 0;
    // A pass settles launches, reborns, stops and first-message choices: the
    // Channel's chips read what it left.
    await publishChannelInvocationsChanged(this.env as Env, channelId);
    const elapsedMs = performance.now() - startedAt;
    if (elapsedMs > 5_000) console.log("PostgreSQL Agent Launch Channel pass was slow", {
      channelId, elapsedMs: Math.round(elapsedMs), stepMs });
    return claimed;
  }

  /** One handover page: Channels with open work on the cursor's shard, then
   *  the next shard. `next` is null once every shard is exhausted. */
  async channelsWithWorkPage(cursor?: { shard: number; after: string }): Promise<{
    channels: Array<{ channelId: string; shardId: string }>; next: { shard: number; after: string } | null }> {
    if (!this.enabled()) return { channels: [], next: null };
    const shards = this.fleet().physicalShards;
    let index = cursor?.shard ?? 0, after = cursor?.after ?? "";
    while (index < shards.length) {
      const shard = shards[index]!;
      const page = await channelsWithWork(shard.database, shard.shardId, after, HANDOVER_PAGE_LIMIT);
      if (page.length === HANDOVER_PAGE_LIMIT) return { channels: page.map(channelId => ({ channelId, shardId: shard.shardId })),
        next: { shard: index, after: page.at(-1)! } };
      if (page.length) return { channels: page.map(channelId => ({ channelId, shardId: shard.shardId })),
        next: index + 1 < shards.length ? { shard: index + 1, after: "" } : null };
      index += 1; after = "";
    }
    return { channels: [], next: null };
  }

  /** When each kind of this Channel's work is next due, in one read; empty when it has none. */
  async nextDue(target: { channelId: string; shardId?: string }): Promise<StepDue> {
    if (!this.enabled()) return {};
    const fleet = this.fleet();
    const shard = await this.shardFor(fleet, target);
    return nextChannelStepDue(shard.database, shard.shardId, target.channelId);
  }

  private async shardFor(fleet: ReturnType<RelayPostgresAgentLaunchCoordinatorService["fleet"]>,
    target: { channelId: string; shardId?: string }) {
    if (target.shardId) {
      const shard = fleet.physicalShards.find((candidate) => candidate.shardId === target.shardId);
      if (!shard) throw new Error("Agent Launch wake shard is not configured");
      return shard;
    }
    // A pass and its rescheduling both need the route; one directory read
    // serves them both, and a Channel that moves is read again a minute on.
    const cached = this.located.get(target.channelId);
    const shardId = cached && cached.until > Date.now() ? cached.shardId : await (async () => {
      const route = await new PostgresChannelSpaceDirectory(fleet.directoryDatabase).resolve({
        requestId: `agent-launch:wake:${target.channelId}`,
        operation: "launch.coordinator.target-locate",
      }, target.channelId);
      if (!route) throw new Error("Agent Launch wake Channel route is unavailable");
      this.located.set(target.channelId, { shardId: route.shardId, until: Date.now() + LOCATED_ROUTE_TTL_MS });
      return route.shardId;
    })();
    const shard = fleet.physicalShards.find((candidate) => candidate.shardId === shardId);
    if (!shard) throw new Error("Agent Launch wake shard is not configured");
    return shard;
  }

  /** Claim due Launches (all, or one wake's exact targets) and publish them to their machines. */
  async claimAndPublish(target?: AgentLaunchWakeTarget): Promise<number> {
    if (!this.enabled()) return 0;
    return claimAndPublishAgentLaunches(this.env, target, {
      fleet: this.fleet(),
      locateShard: (fleet, route) => this.shardFor(fleet, route),
    });
  }
}
