import { detectHarnessInventoryAccountChanges, HARNESS_ACTION_SETTLE_MS, MACHINE_HARNESS_RELEASE_CAPABILITY,
  parseHarnessActionRequest, parseHarnessActionResult, parseHarnessInventory,
  type HarnessActionResult, type HarnessActionStatus, type HarnessInventory } from "@xmatrix/protocol";
import type { QueryResultRow } from "pg";
import { runControlCommand } from "./control-command.js";
import type { AuthorityDatabase, DatabaseTransaction } from "./contracts.js";
import { clearRegistrationQuotaForAccountChange, clearUngrantedRegistrationQuota, ungrantedHarnesses } from "./agent-registration-quota-probe.js";
import { compact, optIso } from "./row-codec.js";
import { execQuery, queryOne, queryRows } from "./space-members.js";

const ERROR_MAX = 256;

/**
 * Fold a completed action's re-probe into the Machine's inventory. A refresh
 * replaces the whole observation unless a fresher one is stored; a single
 * re-probed preset replaces only its own item in an existing observation and
 * records when it was observed, so a setting asked for after an earlier
 * sign-in is met only by a later one (settings-domain-harness). Answers how
 * many quota pools lost a reading the harness's grant no longer covers.
 */
export async function recordHarnessActionInventory(tx: DatabaseTransaction, input: {
  ownerUserId: string; machineId: string; hostId: string; result: HarnessActionResult; at: string;
}): Promise<{ quotaCleared: number; quotaProbeHarness?: string; quotaProbeHarnesses?: string[] }> {
  const { ownerUserId, machineId, result } = input;
  const signedIn = result.status === "succeeded"
    && result.action === "login_finish"
    && result.login?.state === "signed_in";
  // After redeeming (or failing to redeem, e.g. noCredit/nothingToReset) a reset credit,
  // re-probe this harness immediately so windows and remaining reset credits stay current.
  const quotaResetProbed = result.action === "quota_reset"
    && (result.status === "succeeded" || result.status === "failed");
  // A reset changes quota, not identity. Keep the observation and billing
  // holds until the provider answers the fresh probe.
  const accountChanged = signedIn || (result.status === "succeeded" && result.action === "logout");
  if (signedIn && result.presetId === "opencode") {
    // The same Hub timestamp dates the new inventory item and invalidates
    // session reports made by the previous account, across Spaces.
    await execQuery(tx, "machine_opencode_login_v1", `UPDATE data.machine_daemons
      SET metadata_json=jsonb_set(metadata_json,'{opencodeSignedInAt}',to_jsonb($3::text))
      WHERE owner_user_id=$1 AND machine_id=$2`, [ownerUserId, machineId, new Date(input.at).toISOString()]);
  }
  const folded = await foldHarnessActionInventory(tx, input);
  const detected = folded?.next
    ? detectHarnessInventoryAccountChanges(folded.previous, folded.next)
    : { accountChangedHarnesses: [], probeHarnesses: [] };
  const changedHarnesses = [...new Set([
    ...(accountChanged ? [result.presetId] : []),
    ...detected.accountChangedHarnesses,
  ])];
  const probeHarnesses = [...new Set([
    ...(signedIn || quotaResetProbed ? [result.presetId] : []),
    ...detected.probeHarnesses,
  ])];
  let quotaCleared = changedHarnesses.length
    ? await clearRegistrationQuotaForAccountChange(tx, { ownerUserId, machineId, harnesses: changedHarnesses })
    : 0;
  // A harness whose owner revoked (or never gave) the grant to read its
  // sign-in keeps no reading taken under one.
  quotaCleared += await clearUngrantedRegistrationQuota(tx, { ownerUserId, machineId,
    harnesses: ungrantedHarnesses(result.inventory?.items ?? (result.item ? [result.item] : [])) });
  return compact({
    quotaCleared,
    quotaProbeHarness: probeHarnesses[0],
    quotaProbeHarnesses: probeHarnesses.length > 1 ? probeHarnesses : undefined,
  });
}

async function foldHarnessActionInventory(tx: DatabaseTransaction, input: {
  ownerUserId: string; machineId: string; result: HarnessActionResult; at: string;
}): Promise<{ previous?: HarnessInventory; next?: HarnessInventory } | undefined> {
  const { ownerUserId, machineId, result } = input;
  if (result.inventory) {
    const locked = await queryOne(tx, "machine_harness_action_inventory_lock_v1",
      "SELECT metadata_json->'harnesses' AS harnesses FROM data.machine_daemons WHERE owner_user_id=$1 AND machine_id=$2 FOR UPDATE",
      [ownerUserId, machineId]);
    const previous = parseHarnessInventory(locked?.harnesses);
    if (previous && Date.parse(previous.capturedAt) >= Date.parse(result.inventory.capturedAt)) return undefined;
    await execQuery(tx, "machine_harness_action_inventory_v2", `UPDATE data.machine_daemons
      SET metadata_json=jsonb_set(metadata_json,'{harnesses}',$3::jsonb)
      WHERE owner_user_id=$1 AND machine_id=$2
        AND (metadata_json->'harnesses'->>'capturedAt' IS NULL
          OR (metadata_json->'harnesses'->>'capturedAt')::timestamptz<$4::timestamptz)`,
      [ownerUserId, machineId, JSON.stringify(result.inventory), result.inventory.capturedAt]);
    return { previous, next: result.inventory };
  }
  // The item was probed when its action finished: that, not the inventory's
  // capture, is how old its sign-in answer is.
  const observedAt = new Date(input.at).toISOString();
  const item = result.item && { ...result.item, observedAt };
  if (!item) return undefined;
  const locked = await queryOne(tx, "machine_harness_action_item_lock_v2",
    "SELECT metadata_json->'harnesses' AS harnesses FROM data.machine_daemons WHERE owner_user_id=$1 AND machine_id=$2 FOR UPDATE",
    [ownerUserId, machineId]);
  const current = parseHarnessInventory(locked?.harnesses);
  // Without a full observation there is nothing an item can stand beside yet.
  if (!current) return undefined;
  const items = current.items.some(entry => entry.id === item.id)
    ? current.items.map(entry => entry.id === item.id ? item : entry)
    : [...current.items, item];
  const next = parseHarnessInventory({ ...current, items });
  if (!next) return undefined;
  await execQuery(tx, "machine_harness_action_item_v2", `UPDATE data.machine_daemons
    SET metadata_json=jsonb_set(metadata_json,'{harnesses}',$3::jsonb) WHERE owner_user_id=$1 AND machine_id=$2`,
    [ownerUserId, machineId, JSON.stringify(next)]);
  return { previous: current, next };
}

/**
 * Columns a status is read from. `abandoned` is a claimed action whose lease
 * lapsed and that is older than HARNESS_ACTION_SETTLE_MS: no daemon can still
 * be running it, so it reads as expired instead of running forever. A late
 * result still completes the command and replaces this reading.
 */
export function statusColumns(settleParameter: number): string {
  return `payload_json,status,result_json,created_at,completed_at,expires_at<=clock_timestamp() AS expired,
    (status='leased' AND lease_until<=clock_timestamp()
      AND created_at<=clock_timestamp()-($${settleParameter}::integer*interval '1 millisecond')) AS abandoned`;
}

/** When a Machine action was requested and, if it was, completed. */
export function actionTimes(row: QueryResultRow): { requestedAt?: string; completedAt?: string } {
  return compact({ requestedAt: optIso(row.created_at), completedAt: optIso(row.completed_at) });
}

/** Shared owner-scoped reader for a single `machine_daemon_commands` action row. */
export function readMachineCommandRow(database: AuthorityDatabase, input: {
  requestId: string; ownerUserId: string; controlId: string;
  operation: string; queryName: string; commandType: string; settleMs: number; singleRead?: boolean;
}): Promise<QueryResultRow | undefined> {
  return runControlCommand(database, {
    context: { requestId: input.requestId, operation: input.operation }, retry: false, singleRead: input.singleRead,
  }, (tx) => queryOne(tx, input.queryName, `SELECT command_id,${statusColumns(3)}
      FROM data.machine_daemon_commands WHERE command_id=$1 AND owner_user_id=$2
        AND command_type='${input.commandType}' LIMIT 1`,
    [input.controlId, input.ownerUserId, input.settleMs]));
}

/** Reads an owner-scoped Machine command, handling missing/unsettled states uniformly. */
export async function readSettledMachineCommand<T>(database: AuthorityDatabase, input: {
  requestId: string; ownerUserId: string; controlId: string;
  operation: string; queryName: string; commandType: string; settleMs: number;
  singleRead?: boolean; recheck: string;
  onCompleted: (row: QueryResultRow, times: { requestedAt?: string; completedAt?: string }) => T;
}): Promise<T | { controlId: string; status: "missing" }> {
  const row = await readMachineCommandRow(database, input);
  if (!row) return { controlId: input.controlId, status: "missing" };
  const times = actionTimes(row);
  if (row.status !== "completed") {
    return compact({ controlId: input.controlId, requestedAt: times.requestedAt, ...unsettledActionStatus(row, input.recheck) }) as T;
  }
  return input.onCompleted(row, times);
}

function harnessActionStatus(row: QueryResultRow): HarnessActionStatus {
  const issued = parseHarnessActionRequest(row.payload_json);
  const { requestedAt, completedAt } = actionTimes(row);
  const base = compact({ controlId: String(row.command_id), presetId: issued.presetId, action: issued.action, requestedAt });
  if (row.status === "completed") {
    const result = parseHarnessActionResult((row.result_json as Record<string, unknown>)?.result, issued);
    return compact({
      ...base, status: result.status, result, completedAt,
      error: result.status === "succeeded" ? undefined : boundedError(result),
    });
  }
  return { ...base, ...unsettledActionStatus(row, "check the inventory to see what changed") };
}

/**
 * A Machine action that has no completed result: failed delivery, expired
 * before a daemon claimed it, abandoned by a daemon that stopped answering,
 * or still queued or running. `recheck` tells the owner how to see what an
 * abandoned action changed.
 */
export function unsettledActionStatus(row: QueryResultRow, recheck: string): {
  status: "failed" | "expired" | "running" | "queued"; error?: string; completedAt?: string;
} {
  const { completedAt } = actionTimes(row);
  if (row.status === "failed") return compact({ status: "failed" as const, error: "The daemon could not run the action", completedAt });
  if (row.status === "pending" && row.expired === true) return { status: "expired",
    error: "The machine did not pick up the action within 10 minutes, so it was not run" };
  if (row.abandoned === true) return { status: "expired",
    error: `The machine stopped responding before it reported a result; ${recheck}` };
  return { status: row.status === "leased" ? "running" : "queued" };
}

/** The owner's view of one harness action; anything else reads as missing. */
export async function readHarnessActionStatus(database: AuthorityDatabase, input: {
  requestId: string; ownerUserId: string; controlId: string;
}): Promise<HarnessActionStatus | { controlId: string; status: "missing" }> {
  const row = await readMachineCommandRow(database, {
    ...input, operation: "machine-control.harness-action-status",
    queryName: "machine_harness_action_status_v2", commandType: "harness_action", settleMs: HARNESS_ACTION_SETTLE_MS,
  });
  return row ? harnessActionStatus(row) : { controlId: input.controlId, status: "missing" };
}

/** Actions the owner asks for from Machines; Hub's own `release` notices and sign-ins are not listed. */
const LISTED_ACTIONS = ["install", "update", "uninstall", "auto_update_on", "auto_update_off", "refresh"];
const RECENT_WINDOW_MS = 24 * 60 * 60_000;
const RECENT_LIMIT = 64;

/**
 * The latest owner-requested action per preset on one Machine in the last day,
 * so a page opened later still shows what became of it. Read-only: the same
 * settlement as {@link readHarnessActionStatus}, never a new fact.
 */
export async function readRecentHarnessActions(database: AuthorityDatabase, input: {
  requestId: string; ownerUserId: string; machineId: string;
}): Promise<HarnessActionStatus[]> {
  return runControlCommand(database, {
    context: { requestId: input.requestId, operation: "machine-control.harness-action-recent" },
    retry: false, singleRead: true,
  }, async (tx) => (await queryRows(tx, "machine_harness_action_recent_v2", `SELECT
      DISTINCT ON (payload_json->>'presetId') command_id,${statusColumns(6)}
      FROM data.machine_daemon_commands WHERE owner_user_id=$1 AND machine_id=$2
        AND command_type='harness_action' AND payload_json->>'action'=ANY($3::text[])
        AND created_at>now()-($4::integer*interval '1 millisecond')
      ORDER BY payload_json->>'presetId',created_at DESC,command_id DESC LIMIT $5`,
    [input.ownerUserId, input.machineId, LISTED_ACTIONS, RECENT_WINDOW_MS, RECENT_LIMIT,
      HARNESS_ACTION_SETTLE_MS], RECENT_LIMIT)).map(harnessActionStatus));
}

/** A preset's registry version, or none for a preset without a registry. */
export interface HarnessRelease { presetId: string; version?: string }

export interface HarnessReleaseTarget {
  presetId: string; ownerUserId: string; ownerEmail: string; machineId: string; hostId: string; daemonId: string;
}

/** A release is told again to the same Machine at most this often until it
 * is installed, so a daemon that cannot update yet is not asked every minute. */
const RELEASE_REPEAT_INTERVAL = "30 minutes";
/** A preset without a registry has no version to compare; its update command
 * is run this often and decides for itself. */
const UNVERSIONED_REPEAT_INTERVAL = "24 hours";
/** Rows one target read may return, within the database client's result bound. */
const RELEASE_TARGET_ROWS = 5_000;

/**
 * The release-target statement. Its repeat window compares `created_at` with
 * `now()`, which is stable within the statement, so the window is an index
 * condition on machine_daemon_commands_harness_release_idx; the volatile
 * `clock_timestamp()` could only filter, and each probe then read every
 * release notice the Machine ever stored for the preset (XMATRIX-HUB-BD).
 * A single_read runs in its own implicit transaction, so `now()` is the read's
 * own start time.
 */
export const HARNESS_RELEASE_TARGETS_SQL = `SELECT
        release.preset_id,target.owner_user_id,target.owner_email,target.machine_id,target.hostname,target.daemon_id
        FROM unnest($2::text[],$3::text[]) WITH ORDINALITY AS release(preset_id,version,position)
        CROSS JOIN LATERAL (SELECT
          daemon.owner_user_id,daemon.owner_email,daemon.machine_id,daemon.hostname,daemon.daemon_id
          FROM data.machine_daemons daemon
          WHERE daemon.status='online' AND daemon.capabilities_json ? $1
            AND EXISTS (SELECT 1 FROM jsonb_array_elements(
                CASE WHEN jsonb_typeof(daemon.metadata_json->'harnesses'->'items')='array'
                  THEN daemon.metadata_json->'harnesses'->'items' ELSE '[]'::jsonb END) item
              WHERE item->>'id'=release.preset_id AND item->'installed'='true'::jsonb
                AND item->>'autoUpdate'='enabled'
                AND (release.version='' OR item->>'version' IS DISTINCT FROM release.version))
            AND NOT EXISTS (SELECT 1 FROM data.machine_daemon_commands command
              WHERE command.owner_user_id=daemon.owner_user_id AND command.machine_id=daemon.machine_id
                AND command.command_type='harness_action' AND command.payload_json->>'presetId'=release.preset_id
                AND command.payload_json->>'action'='release'
                AND command.created_at>now()-
                  (CASE WHEN release.version='' THEN $6 ELSE $4 END)::interval)
          ORDER BY daemon.daemon_id LIMIT $5) target
        ORDER BY release.position,target.daemon_id`;

/**
 * For each preset's latest version: online, capable daemons whose reported
 * inventory has the preset installed with its automatic-update switch on and
 * another version installed, and that were not told about this preset
 * recently. The daemon's own inventory is the only state: once it reports the
 * latest version installed it is no longer a target. A release without a
 * version (a preset without a registry) targets every such daemon daily. Every
 * preset is read in one statement, so a pass costs one transaction however
 * many presets are watched. That statement is a single read, which the client
 * only retries and never bounds with a server statement timeout, so its
 * anti-join must stay a bounded index probe: 0233 adds the partial index over
 * release notices that keeps it from scanning a Machine's command history.
 */
export async function readHarnessReleaseTargets(database: AuthorityDatabase, input: {
  requestId: string; releases: readonly HarnessRelease[]; limit?: number;
}): Promise<HarnessReleaseTarget[]> {
  if (input.releases.length === 0) return [];
  // One statement returns at most RELEASE_TARGET_ROWS; each preset gets an
  // equal share, and a daemon past it is told on a later pass.
  const limit = Math.max(1, Math.min(input.limit ?? 500, 500,
    Math.floor(RELEASE_TARGET_ROWS / input.releases.length)));
  return runControlCommand(database, {
    context: { requestId: input.requestId, operation: "machine-control.harness-release-targets" },
    retry: false, singleRead: true,
  }, async (tx) => (await queryRows(tx, "machine_harness_release_targets_v5", HARNESS_RELEASE_TARGETS_SQL,
    [MACHINE_HARNESS_RELEASE_CAPABILITY, input.releases.map(release => release.presetId),
      input.releases.map(release => release.version ?? ""), RELEASE_REPEAT_INTERVAL, limit,
      UNVERSIONED_REPEAT_INTERVAL], limit * input.releases.length))
    .map(row => ({ presetId: String(row.preset_id), ownerUserId: String(row.owner_user_id),
      ownerEmail: String(row.owner_email), machineId: String(row.machine_id), hostId: String(row.hostname ?? ""),
      daemonId: String(row.daemon_id) })));
}

const NODE_VERSION_FOOTER = /^Node\.js v\d+(?:\.\d+)*(?:-[^\s]+)?$/u;
const STACK_OR_OBJECT_NOISE = /^(?:\s+\S.*|[{}],?)$/u;

function errorSummaryLine(outputTail: string | undefined): string | undefined {
  const lines = outputTail?.replace(/\r\n?/gu, "\n").split("\n") ?? [];
  let end = lines.length - 1;
  while (end >= 0 && !lines[end]?.trim()) end--;
  if (end < 0) return undefined;
  const last = lines[end]!.trim();
  if (!NODE_VERSION_FOOTER.test(last)) return last;
  for (let i = end - 1; i >= 0; i--) {
    const raw = lines[i]!;
    if (!raw.trim() || STACK_OR_OBJECT_NOISE.test(raw)) continue;
    return raw.trim();
  }
  return last;
}

function boundedError(result: HarnessActionResult): string {
  if (result.status === "unsupported") return "This harness has no official recipe for that action on this platform";
  const last = errorSummaryLine(result.outputTail);
  if (result.action === "login_start" || result.action === "login_start_account") {
    const timeout = last?.match(/^\[?no sign-in link after (\d+) seconds\]?\.?$/iu);
    if (timeout) return `The sign-in command did not print a sign-in link within ${timeout[1]} seconds.`;
    if (result.exitCode === 0 || result.outputTail?.includes("Commands available in print mode:") ||
        (!last && result.exitCode === undefined)) {
      return "The sign-in command exited without printing a sign-in link.";
    }
  }
  const message = `${result.exitCode === undefined ? "Failed" : `Exited with code ${result.exitCode}`}${last ? `: ${last}` : ""}`;
  return message.length > ERROR_MAX ? `${message.slice(0, ERROR_MAX - 1)}…` : message;
}
