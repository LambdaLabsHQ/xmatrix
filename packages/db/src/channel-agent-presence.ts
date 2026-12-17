import { checkedStoredIso } from "./stored-values.js";
import {
  asOpaqueFailureReason,
  LIVE_AGENT_STATUS_SQL,
  localLlmUsage,
  AGENT_INSTANCE_DURABLE_KEYS,
  definedAgentInstanceDurablePresentation,
  agentFaceUrl,
  isLiveAgentStatus,
  isAgentInstanceOfflineReason,
  type AgentInstanceRest,
  repoSummonReference,
  type ChannelMemberPresence,
  type InstanceRecord,
  type InstanceRevision,
  type PageConversation,
  mergeInstanceRecord,
  plainRecord,
  withNewestRegistrationPresentation,
  type SerializedAgentInstance,
} from "@xmatrix/protocol";
import type { QueryResultRow } from "pg";

import { channelCapabilityPredicate } from "./channel-capability-policy.js";
import type { DatabaseTransaction } from "./contracts.js";
import { DatabaseContractError } from "./errors.js";

const MAX_CHANNEL_SELECTORS = 20_200;
const MAX_ACTIVE_AGENT_INSTANCES = 512;
/** Channels with a live Instance returned by one reader-scoped list. */
const MAX_VISIBLE_LIVE_AGENT_CHANNELS = 200;
/** Resting Instances shown per Channel, newest first (docs/instance-sleep.md §5). */
export const MAX_RESTING_INSTANCES_PER_CHANNEL = 12;
const MAX_RESTING_AGENT_INSTANCES = 2_048; // the query's literal LIMIT
/** Instance ids one exact read answers for (the query's literal LIMIT). */
export const MAX_KNOWN_INSTANCE_IDS = 1_024;

/**
 * One Instance as it stands, complete in itself (protocol `InstanceRecord`),
 * with its owner's email when the Space shows it. `revision.version` is
 * `data.instances.version`, which every lifecycle write advances (launch,
 * connect, transition, rest, wake failure, reborn, handoff, stop);
 * `revision.sequence` orders one connection's reports within that version and
 * is 0 when the row holds no report made at its current version.
 */
export type AgentInstanceRecord = InstanceRecord & { email?: string };

interface InstanceRecordRow extends QueryResultRow {
  instance_id: string;
  instance_version: string | number;
  presence_version?: unknown;
  presence_sequence?: unknown;
  instance_presentation?: unknown;
  registration_space?: string | null;
  registration_display_name?: string | null;
  registration_version?: string | number | null;
  channel_id: string;
  channel_instance_id: string | number;
  status: string;
  run_status: string;
  created_at: string | Date;
  updated_at: string | Date;
  registration_owner: string;
  registration_machine: string;
  registration_harness: string;
  workspace_machine_id: string | null;
  workspace_canonical_cwd: string | null;
  run_metadata_json: Record<string, unknown> | null;
  agent_name: string;
  owner_email: string | null;
  /** Why its live connection last reported it unreachable (machine offline), as a checkpoint of that connection. */
  shown_offline_reason?: string | null;
  rest_state?: string | null;
  rest_reason?: string | null;
  waking?: boolean | null;
  launch_in_flight?: boolean | null;
}

const iso = (value: string | Date) => checkedStoredIso(value,
  () => new DatabaseContractError("Agent presence timestamp is invalid"));

function metadataText(
  metadata: Record<string, unknown>,
  key: string,
): string | undefined {
  const value = metadata[key];
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

/** The repositories a Run checked out itself (`recordRunCheckout`), as summon references. */
function checkedOutRepos(metadata: Record<string, unknown>): string[] {
  const listed = metadata.checkedOutRepos;
  if (!Array.isArray(listed)) return [];
  return listed.flatMap((value) => {
    const reference = typeof value === "string" ? repoSummonReference(value) : undefined;
    return reference ? [reference] : [];
  });
}

/**
 * The Run metadata fields a Presence entry shows. Only they leave PostgreSQL:
 * a Run's whole metadata averages 3.5 KB, and Presence is read on every live
 * fanout, so returning all of it made Presence a leading source of egress.
 */
const PRESENCE_RUN_METADATA_KEYS = ["routedAs", "clientVersion", "machineId", "hostname", "hostId",
  "hostName", "cwd", "canonicalCwd", "workspaceName", "gitBranch", "remoteRepo", "managedWorkspaceKey",
  "checkedOutRepos"] as const;
const PRESENCE_RUN_METADATA_SQL = `jsonb_strip_nulls(jsonb_build_object(${PRESENCE_RUN_METADATA_KEYS
  .map((key) => `'${key}',r.metadata_json->'${key}'`).join(",")}))`;
/**
 * The catalogs a runtime reports: what its harness offers, so the same few
 * values repeat across every Instance of one harness version. They are most of
 * a durable presentation (about 7 of its 8 KB in production), and a Channel
 * window lists dozens of Instances, so each read names a catalog by its digest
 * and ships each distinct catalog once (`sharingCatalogs`).
 */
const SHARED_CATALOG_KEYS = ["models", "commands", "parameters"] as const;
type SharedCatalogKey = typeof SHARED_CATALOG_KEYS[number];
/** A catalog the presentation holds; JSON null is no catalog, as `jsonb_strip_nulls` made it before. */
const catalogSql = (alias: string, key: SharedCatalogKey) =>
  `NULLIF(${alias}.presentation_json->'${key}','null'::jsonb)`;
/**
 * Durable presentation a list can show without the runtime snapshot: what the
 * connection persisted with the report its revision names. Activity, files,
 * intent and runtimeState are temporary work and stay off this read. Catalogs
 * travel by digest beside it.
 */
const BASE_DURABLE_PRESENTATION_SQL = `jsonb_strip_nulls(jsonb_build_object(${AGENT_INSTANCE_DURABLE_KEYS
  .filter(key => !(SHARED_CATALOG_KEYS as readonly string[]).includes(key))
  .map(key => `'${key}',i.presentation_json->'${key}'`).join(",")})) AS instance_presentation`;
const DURABLE_PRESENTATION_SQL = `${BASE_DURABLE_PRESENTATION_SQL},
        ${SHARED_CATALOG_KEYS.map(key =>
          `encode(sha256(convert_to(${catalogSql("i", key)}::text,'UTF8')),'hex') AS catalog_digest_${key}`).join(",")}`;
/** The order every Instance read answers in. */
const RECORD_ORDER_SQL = "listed.channel_id,listed.channel_instance_id,listed.instance_id";
/**
 * The read `sql` with each distinct catalog on the first row that names it and
 * on no other, in the read's own order (`withSharedCatalogs` puts it back on
 * every row). `sql` already applies its LIMIT, so the row carrying a catalog
 * is always in the answer.
 */
function sharingCatalogs(sql: string): string {
  return `SELECT listed.*,${SHARED_CATALOG_KEYS.map(key => `
        CASE WHEN listed.catalog_digest_${key} IS NOT NULL AND row_number() OVER (
          PARTITION BY listed.catalog_digest_${key} ORDER BY ${RECORD_ORDER_SQL})=1
        THEN (SELECT jsonb_strip_nulls(${catalogSql("shown", key)}) FROM data.instances shown
          WHERE shown.instance_id=listed.instance_id) END AS catalog_${key}`).join(",")}
      FROM (${sql}) listed
      ORDER BY ${RECORD_ORDER_SQL}`;
}

/** Every row with the catalogs its digests name, as one durable presentation. */
function withSharedCatalogs<Row extends InstanceRecordRow>(rows: readonly Row[]): Row[] {
  const catalogs = new Map<string, unknown>();
  for (const row of rows) {
    for (const key of SHARED_CATALOG_KEYS) {
      const catalog = row[`catalog_${key}`];
      if (catalog !== null && catalog !== undefined) catalogs.set(`${key}:${row[`catalog_digest_${key}`]}`, catalog);
    }
  }
  return rows.map((row) => {
    const presentation: Record<string, unknown> = { ...plainRecord(row.instance_presentation) };
    for (const key of SHARED_CATALOG_KEYS) {
      const digest = row[`catalog_digest_${key}`];
      if (digest === null || digest === undefined) continue;
      if (!catalogs.has(`${key}:${digest}`)) {
        throw new DatabaseContractError("Agent presence catalog is missing from its read");
      }
      presentation[key] = catalogs.get(`${key}:${digest}`);
    }
    return { ...row, instance_presentation: presentation };
  });
}
const AGENT_NAME_SQL = "COALESCE(s.display_name,r.metadata_json->>'agentName','Agent')";
const SHOWN_OFFLINE_REASON_SQL = "i.presentation_json->>'offlineReason'";
const LIVE_RECORD_FILTER_SQL = `i.status IN (${LIVE_AGENT_STATUS_SQL}) AND r.status IN ('running','stopping')`;
/** What every Instance record is made of, whichever read selects it. */
function recordColumnsSql(includeCatalogs: boolean): string {
  return `i.instance_id,i.channel_id,i.channel_instance_id,i.status,r.status AS run_status,
        i.version AS instance_version,i.presentation_json->'presenceVersion' AS presence_version,
        i.presentation_json->'presenceSequence' AS presence_sequence,
        ${SHOWN_OFFLINE_REASON_SQL} AS shown_offline_reason,
        i.created_at,i.updated_at,${includeCatalogs ? DURABLE_PRESENTATION_SQL : BASE_DURABLE_PRESENTATION_SQL},
        r.workspace_machine_id,
        r.workspace_canonical_cwd,${PRESENCE_RUN_METADATA_SQL} AS run_metadata_json,
        ${AGENT_NAME_SQL} AS agent_name,
        owner.email AS owner_email,
        b.owner_user_id AS registration_owner,b.machine_id AS registration_machine,b.harness AS registration_harness,
        s.space_id AS registration_space,s.display_name AS registration_display_name,s.version AS registration_version`;
}
const RECORD_COLUMNS_SQL = recordColumnsSql(true);
/** Why an offline Instance is still its Channel's (docs/instance-sleep.md §5). */
const REST_COLUMNS_SQL = `i.rest_state,i.rest_reason,
        (r.status='starting' OR EXISTS (SELECT 1 FROM data.agent_reborn_intents intent
          WHERE intent.source_instance_id=i.instance_id AND intent.state IN ('waiting','prepared'))) AS waking,
        EXISTS (SELECT 1 FROM data.agent_launches launch WHERE launch.instance_id=i.instance_id
          AND launch.state IN ('prepared','queued','admitted','spawned')) AS launch_in_flight`;
/** The rows a record joins, in the Space bound to `spaceSql`. */
function recordFromSql(spaceSql: string): string {
  return `FROM data.instances i
      JOIN data.runs r ON r.run_id=i.run_id AND r.channel_id=i.channel_id
      JOIN data.run_agent_registrations b ON b.run_id=r.run_id AND b.space_id=${spaceSql}
      LEFT JOIN data.space_agent_registrations s ON s.space_id=b.space_id AND s.owner_user_id=b.owner_user_id
        AND s.machine_id=b.machine_id AND s.harness=b.harness
      LEFT JOIN data.space_members owner ON owner.space_id=${spaceSql} AND owner.user_id=b.owner_user_id`;
}

function harnessAvatarUrl(harness: string): string | undefined {
  return agentFaceUrl(harness);
}

function selectedChannels(channelIds: readonly string[]): string[] {
  const selected = [...new Set(channelIds)];
  if (selected.length > MAX_CHANNEL_SELECTORS) {
    throw new DatabaseContractError("Agent presence Channel selector limit exceeded");
  }
  return selected;
}

/**
 * Every Agent Instance record the exact Channels selected by an authoritative
 * PostgreSQL catalog read show: all live Instances, and the newest few resting
 * ones. It is a bounded window, not the Channel's whole roster: an Instance
 * missing from it is unknown to the reader, never gone. Every selected Channel
 * has an entry, empty when it shows no Instance.
 */
export interface LoadChannelInstanceRecordsOptions {
  /**
   * Include harness runtime catalogs (`models`, `commands`, `parameters`).
   * `"live-only"` keeps them for active Instances while omitting them from
   * historical resting Instances on Space-wide catalog reads.
   */
  includeCatalogs?: boolean | "live-only";
}

function liveWindowSql(columns: string, channels: string): string {
  return `SELECT ${columns}
      ${recordFromSql("$1")}
      WHERE i.channel_id=${channels}
        AND ${LIVE_RECORD_FILTER_SQL}
      ORDER BY i.channel_id,i.channel_instance_id,i.instance_id
      LIMIT 513`;
}

function restingWindowSql(columns: string, channels: string, perChannel: string): string {
  // A resting Instance is offline but still the Channel's: the next message
  // wakes it (docs/instance-sleep.md §5). Newest first, a bounded few per
  // Channel; unlike live Instances, a Channel with more simply shows fewer.
  return `SELECT * FROM (SELECT *,
        row_number() OVER (PARTITION BY channel_id ORDER BY updated_at DESC,instance_id) AS rest_rank
      FROM (
        SELECT ${columns},${REST_COLUMNS_SQL}
        ${recordFromSql("$1")}
        WHERE i.channel_id=${channels} AND i.status='offline'
          AND i.rest_state IN ('sleeping','interrupted','wake_failed')
        UNION ALL
        SELECT ${columns},${REST_COLUMNS_SQL}
        ${recordFromSql("$1")}
        WHERE i.channel_id=${channels} AND i.status='offline'
          AND i.rest_state IS NULL AND r.status IN ('starting','running')
          AND EXISTS (
            SELECT 1 FROM data.agent_launches launch WHERE launch.instance_id=i.instance_id
              AND launch.state IN ('prepared','queued','admitted','spawned'))
      ) resting_candidates) resting
      WHERE resting.rest_rank<=${perChannel}
      ORDER BY resting.channel_id,resting.channel_instance_id,resting.instance_id
      LIMIT 2048`;
}

function placeLive(byChannel: Map<string, AgentInstanceRecord[]>, live: readonly InstanceRecordRow[]): void {
  if (live.length > MAX_ACTIVE_AGENT_INSTANCES) {
    throw new DatabaseContractError("Active Agent Instance presence limit exceeded");
  }
  for (const row of live) {
    const record = instanceRecord(row);
    if (!isLiveAgentStatus(record.status) && !record.offlineReason) {
      throw new DatabaseContractError("Agent presence status is invalid");
    }
    placeRecord(byChannel, record);
  }
}

function placeResting(byChannel: Map<string, AgentInstanceRecord[]>, resting: readonly InstanceRecordRow[]): void {
  for (const row of resting) {
    const record = instanceRecord(row);
    if (!record.rest) throw new DatabaseContractError("Resting Agent presence state is invalid");
    placeRecord(byChannel, record);
  }
}

export async function loadChannelInstanceRecords(
  transaction: DatabaseTransaction,
  spaceId: string,
  channelIds: readonly string[],
  options: LoadChannelInstanceRecordsOptions = {},
): Promise<Map<string, AgentInstanceRecord[]>> {
  const selected = selectedChannels(channelIds);
  const byChannel = new Map<string, AgentInstanceRecord[]>(selected.map((channelId) => [channelId, []]));
  if (selected.length === 0) return byChannel;
  const includeLiveCatalogs = options.includeCatalogs !== false;
  const includeRestingCatalogs = options.includeCatalogs === undefined || options.includeCatalogs === true;
  const liveSql = liveWindowSql(includeLiveCatalogs ? RECORD_COLUMNS_SQL : recordColumnsSql(false), "ANY($2::text[])");
  const liveRows = await transaction.query<InstanceRecordRow>({
    name: includeLiveCatalogs ? "channel_agent_presence_v13" : "channel_agent_presence_compact_v1",
    text: includeLiveCatalogs ? sharingCatalogs(liveSql) : liveSql,
    values: [spaceId, selected],
    maxRows: MAX_ACTIVE_AGENT_INSTANCES + 1,
  });
  const live = includeLiveCatalogs ? withSharedCatalogs(liveRows) : liveRows;
  placeLive(byChannel, live);
  const restingSql = restingWindowSql(includeRestingCatalogs ? RECORD_COLUMNS_SQL : recordColumnsSql(false),
    "ANY($2::text[])", "$3");
  const restingRows = await transaction.query<InstanceRecordRow>({
    name: includeRestingCatalogs ? "channel_agent_resting_presence_v10" : "channel_agent_resting_presence_compact_v2",
    text: includeRestingCatalogs ? sharingCatalogs(restingSql) : restingSql,
    values: [spaceId, selected, MAX_RESTING_INSTANCES_PER_CHANNEL],
    maxRows: MAX_RESTING_AGENT_INSTANCES,
  });
  const resting = includeRestingCatalogs ? withSharedCatalogs(restingRows) : restingRows;
  placeResting(byChannel, resting);
  return byChannel;
}

type PageLiveAgent = PageConversation["agents"][number] & { connectedAt: string };

/** The active Agents Pages display for Channels already authorized by the caller. */
export async function loadPageLiveAgents(transaction: DatabaseTransaction, spaceId: string,
  channelIds: readonly string[]): Promise<Map<string, PageLiveAgent[]>> {
  const selected = selectedChannels(channelIds);
  const byChannel = new Map<string, PageLiveAgent[]>(selected.map((channelId) => [channelId, []]));
  if (selected.length === 0) return byChannel;
  const rows = await transaction.query<Pick<InstanceRecordRow, "instance_id" | "channel_id" | "channel_instance_id" |
    "status" | "run_status" | "agent_name" | "shown_offline_reason" | "registration_harness" | "created_at">>({
    name: "page_conversation_live_agents_v1",
    text: `SELECT i.instance_id,i.channel_id,i.channel_instance_id,i.status,r.status AS run_status,
        ${AGENT_NAME_SQL} AS agent_name,${SHOWN_OFFLINE_REASON_SQL} AS shown_offline_reason,
        b.harness AS registration_harness,i.created_at
      ${recordFromSql("$1")}
      WHERE i.channel_id=ANY($2::text[]) AND ${LIVE_RECORD_FILTER_SQL}
      ORDER BY i.channel_id,i.channel_instance_id,i.instance_id
      LIMIT ${MAX_ACTIVE_AGENT_INSTANCES + 1}`,
    values: [spaceId, selected], maxRows: MAX_ACTIVE_AGENT_INSTANCES + 1,
  });
  if (rows.length > MAX_ACTIVE_AGENT_INSTANCES) {
    throw new DatabaseContractError("Active Agent Instance presence limit exceeded");
  }
  for (const row of rows) {
    const { status } = recordState(row);
    if (!isLiveAgentStatus(status)) continue;
    const agents = byChannel.get(row.channel_id);
    if (!agents) throw new DatabaseContractError("Agent presence escaped its selected Channel scope");
    agents.push({
      instanceId: row.instance_id, name: instanceLabel(row.agent_name, instanceOrdinal(row)), status,
      ...(row.registration_harness ? { harness: row.registration_harness } : {}),
      connectedAt: iso(row.created_at),
    });
  }
  return byChannel;
}

/**
 * Exactly these Instances, as they stand now, wherever they stand: live,
 * resting or gone. Only Instances of `channelIds` (Channels the caller has
 * authorized for this reader) answer; every other id, including one that no
 * longer exists, is named in `missingInstanceIds`. Unlike absence from a
 * Channel window, a missing id here is an answer: the reader holds nothing the
 * Space can still show it.
 */
export async function loadAgentInstanceRecordsById(
  transaction: DatabaseTransaction,
  spaceId: string,
  channelIds: readonly string[],
  instanceIds: readonly string[],
): Promise<{ records: AgentInstanceRecord[]; missingInstanceIds: string[] }> {
  const requested = [...new Set(instanceIds)];
  if (requested.some((id) => typeof id !== "string" || id.length === 0 || id.length > 300)) {
    throw new DatabaseContractError("Instance id is invalid");
  }
  if (requested.length > MAX_KNOWN_INSTANCE_IDS) {
    throw new DatabaseContractError("Known Instance id limit exceeded");
  }
  const channels = selectedChannels(channelIds);
  if (requested.length === 0 || channels.length === 0) return { records: [], missingInstanceIds: requested };
  const rows = withSharedCatalogs(await transaction.query<InstanceRecordRow>({
    name: "agent_instance_records_by_id_v3",
    text: sharingCatalogs(`SELECT ${RECORD_COLUMNS_SQL},${REST_COLUMNS_SQL}
      ${recordFromSql("$1")}
      WHERE i.instance_id=ANY($2::text[]) AND i.channel_id=ANY($3::text[])
      ORDER BY i.channel_id,i.channel_instance_id,i.instance_id
      LIMIT 1024`),
    values: [spaceId, requested, channels],
    maxRows: MAX_KNOWN_INSTANCE_IDS,
  }));
  const allowed = new Set(channels);
  const records = rows.map((row) => {
    if (!allowed.has(row.channel_id)) {
      throw new DatabaseContractError("Agent presence escaped its selected Channel scope");
    }
    return instanceRecord(row);
  });
  const found = new Set(records.map((record) => record.id));
  return { records, missingInstanceIds: requested.filter((id) => !found.has(id)) };
}

/** The Channel an Instance id names: stored ids are `<channelId>:<ordinal>` (0084). */
function instanceChannelId(instanceId: string): string | undefined {
  const at = instanceId.lastIndexOf(":");
  return at > 0 && /^[1-9][0-9]{0,15}$/u.test(instanceId.slice(at + 1)) ? instanceId.slice(0, at) : undefined;
}

/** A Channel read's Agent Instances, in both shapes its answer carries. */
export interface ChannelInstances {
  /** The window in the legacy member-keyed shape, for `memberPresence`. */
  readonly memberPresence: Map<string, Record<string, ChannelMemberPresence>>;
  /** Each selected Channel's records: its window and, for ids its reader holds, their exact answer. */
  readonly records: Map<string, AgentInstanceRecord[]>;
  /** Set when the reader named the ids it holds: per selected Channel, those of its ids that no longer answer. */
  readonly missing?: Map<string, string[]>;
}

/**
 * The Agent Instances of the exact Channels an authoritative catalog read
 * selected. With `knownInstanceIds` (the records its reader holds), each of
 * those Channels also answers for every one of its ids exactly, ended ones
 * included, so the reader can retire what it holds without inferring anything
 * from the window. Ids of Channels outside the selection get no answer: the
 * Channel's own absence from the read is that answer.
 */
export async function readChannelInstances(
  transaction: DatabaseTransaction,
  spaceId: string,
  channelIds: readonly string[],
  knownInstanceIds?: readonly string[],
  options?: LoadChannelInstanceRecordsOptions,
): Promise<ChannelInstances> {
  const window = await loadChannelInstanceRecords(transaction, spaceId, channelIds, options);
  const memberPresence = channelMemberPresence(window);
  if (knownInstanceIds === undefined) return { memberPresence, records: window };
  if (!Array.isArray(knownInstanceIds) || knownInstanceIds.length > MAX_KNOWN_INSTANCE_IDS) {
    throw new DatabaseContractError("Known Instance id limit exceeded");
  }
  const known = [...new Set(knownInstanceIds)].filter((id) => {
    if (typeof id !== "string" || id.length === 0 || id.length > 300) {
      throw new DatabaseContractError("Instance id is invalid");
    }
    const channelId = instanceChannelId(id);
    return channelId !== undefined && window.has(channelId);
  });
  const includeAllCatalogs = options?.includeCatalogs === undefined || options?.includeCatalogs === true;
  const loadedIds = new Set<string>();
  if (includeAllCatalogs) {
    for (const windowRecords of window.values()) {
      for (const record of windowRecords) loadedIds.add(record.id);
    }
  }
  const unresolvedKnown = includeAllCatalogs ? known.filter((id) => !loadedIds.has(id)) : known;
  const exact = unresolvedKnown.length > 0
    ? await loadAgentInstanceRecordsById(transaction, spaceId, [...window.keys()], unresolvedKnown)
    : { records: [], missingInstanceIds: [] };
  const records = new Map<string, AgentInstanceRecord[]>();
  for (const [channelId, windowRecords] of window) {
    const byId = new Map(windowRecords.map((record) => [record.id, record]));
    for (const record of exact.records) {
      if (record.channelId !== channelId) continue;
      const held = byId.get(record.id);
      // The record goes by Instance revision; its registration's name by the registration's own version.
      byId.set(record.id, withNewestRegistrationPresentation(mergeInstanceRecord(held, record), held, record) as
        AgentInstanceRecord);
    }
    records.set(channelId, [...byId.values()].sort((left, right) =>
      Number(left.channelInstanceId) - Number(right.channelInstanceId)));
  }
  const missing = new Map<string, string[]>([...window.keys()].map((channelId) => [channelId, []]));
  for (const id of exact.missingInstanceIds) missing.get(instanceChannelId(id)!)?.push(id);
  return { memberPresence, records, missing };
}

/** Put one Channel's records, and its exact misses when asked, on its serialized answer. */
export function withChannelInstanceRecords(
  channel: Record<string, unknown>,
  instances: ChannelInstances,
  channelId: string,
): Record<string, unknown> {
  channel.instanceRecords = instances.records.get(channelId) ?? [];
  if (instances.missing) channel.missingInstanceIds = instances.missing.get(channelId) ?? [];
  return channel;
}

/** The legacy member-keyed shape of Channel windows, for readers of `memberPresence`. */
export function channelMemberPresence(
  records: ReadonlyMap<string, readonly AgentInstanceRecord[]>,
): Map<string, Record<string, ChannelMemberPresence>> {
  const byChannel = new Map<string, Record<string, ChannelMemberPresence>>();
  for (const [channelId, channelRecords] of records) {
    if (channelRecords.length === 0) continue;
    const channelPresence: Record<string, ChannelMemberPresence> = {};
    for (const record of channelRecords) channelPresence[record.id] = memberPresenceEntry(record);
    byChannel.set(channelId, channelPresence);
  }
  return byChannel;
}

/**
 * The Agent Instance Presence of the exact Channels selected by an
 * authoritative PostgreSQL catalog transaction, in the legacy member-keyed
 * shape: the window `loadChannelInstanceRecords` reads.
 */
export async function loadChannelAgentPresence(
  transaction: DatabaseTransaction,
  spaceId: string,
  channelIds: readonly string[],
): Promise<Map<string, Record<string, ChannelMemberPresence>>> {
  return channelMemberPresence(await loadChannelInstanceRecords(transaction, spaceId, channelIds));
}

/** Visibility and both windows must share a snapshot, including on a fresh checkout. */
export async function loadVisibleLiveAgentPresence(
  transaction: DatabaseTransaction,
  spaceId: string,
  principal: { kind: "user" | "agent"; id: string },
): Promise<Map<string, Record<string, ChannelMemberPresence>>> {
  const visible = `SELECT c.channel_id FROM data.channels c
      WHERE c.space_id=$1
        AND ${channelCapabilityPredicate({
          capability: "catalog_read", channelAlias: "c",
          principalKindSql: "$2", principalIdSql: "$3",
        })}
        AND EXISTS (
          SELECT 1 FROM data.instances i
          JOIN data.runs r ON r.run_id=i.run_id AND r.channel_id=i.channel_id
          WHERE i.channel_id=c.channel_id
            AND i.status IN (${LIVE_AGENT_STATUS_SQL})
            AND r.status IN ('running','stopping')
        )
      ORDER BY c.channel_id
      LIMIT ${MAX_VISIBLE_LIVE_AGENT_CHANNELS}`;
  const selected = "ANY(SELECT channel_id FROM visible)";
  const windows = `SELECT live.*, NULL::text AS rest_state, NULL::text AS rest_reason,
          NULL::boolean AS waking, NULL::boolean AS launch_in_flight, NULL::bigint AS rest_rank
        FROM (${liveWindowSql(RECORD_COLUMNS_SQL, selected)}) live
        UNION ALL
        (${restingWindowSql(RECORD_COLUMNS_SQL, selected, "$4")})`;
  const rows = withSharedCatalogs(await transaction.query<InstanceRecordRow>({
    name: "visible_live_agent_presence_v1",
    text: `WITH visible AS MATERIALIZED (${visible}) ${sharingCatalogs(windows)}`,
    values: [spaceId, principal.kind, principal.id, MAX_RESTING_INSTANCES_PER_CHANNEL],
    maxRows: MAX_ACTIVE_AGENT_INSTANCES + 1 + MAX_RESTING_AGENT_INSTANCES,
  }));
  const byChannel = new Map<string, AgentInstanceRecord[]>(rows.map(row => [row.channel_id, []]));
  placeLive(byChannel, rows.filter(row => row.status !== "offline"));
  placeResting(byChannel, rows.filter(row => row.status === "offline"));
  return channelMemberPresence(byChannel);
}

/**
 * How a row stands. A live row whose Run has ended, and an offline one with
 * no rest and no first launch in flight, have left the Channel; both windows
 * and exact reads classify with this one rule.
 */
function recordState(row: Pick<InstanceRecordRow, "status" | "run_status" | "shown_offline_reason" |
  "rest_state" | "waking" | "launch_in_flight">): {
  status: SerializedAgentInstance["status"];
  rest?: AgentInstanceRest;
  offlineReason?: SerializedAgentInstance["offlineReason"];
} {
  if (isLiveAgentStatus(row.status)) {
    if (row.run_status !== "running" && row.run_status !== "stopping") return { status: "offline" };
    // Connected, but its machine is not: shown offline, and back as soon as
    // the connection's next checkpoint says the machine returned.
    return isAgentInstanceOfflineReason(row.shown_offline_reason)
      ? { status: "offline", offlineReason: row.shown_offline_reason } : { status: row.status };
  }
  if (row.status !== "offline") throw new DatabaseContractError("Agent presence status is invalid");
  if (row.rest_state === "wake_failed") return { status: "offline", rest: "wake_failed" };
  // A failed wake's successor never reached its daemon, so its Run may still
  // read `starting`; the failure, not that Run, is the Instance's state.
  if (row.rest_state === "sleeping" || row.rest_state === "interrupted") {
    return { status: "offline", rest: row.waking === true ? "waking" : row.rest_state };
  }
  // A launched Instance that has not connected yet has no rest; it is waking
  // for the first time, and the Channel shows it from the summon onwards.
  if ((row.rest_state === null || row.rest_state === undefined) && row.launch_in_flight === true &&
      (row.run_status === "starting" || row.run_status === "running")) {
    return { status: "offline", rest: "waking" };
  }
  if (row.rest_state !== null && row.rest_state !== undefined && row.rest_state !== "stopped") {
    throw new DatabaseContractError("Resting Agent presence state is invalid");
  }
  return { status: "offline" };
}

function revisionOf(row: InstanceRecordRow): InstanceRevision {
  const version = Number(row.instance_version);
  if (!Number.isSafeInteger(version) || version < 1) {
    throw new DatabaseContractError("Agent presence version is invalid");
  }
  const sequence = Number(row.presence_sequence);
  // A report made under an earlier version says nothing about this one.
  return Number(row.presence_version) === version && Number.isSafeInteger(sequence) && sequence > 0
    ? { version, sequence } : { version, sequence: 0 };
}

function instanceOrdinal(row: Pick<InstanceRecordRow, "channel_instance_id">): string {
  const ordinal = Number(row.channel_instance_id);
  if (!Number.isSafeInteger(ordinal) || ordinal < 1) {
    throw new DatabaseContractError("Agent presence ordinal is invalid");
  }
  return String(ordinal);
}

function instanceLabel(name: string, ordinal: string): string {
  return `${name}:${ordinal}`;
}

/** One Instance's record. A Run's actor is its Instance, as in runtime
 * presence and message senders; a registration is launch configuration. */
function instanceRecord(row: InstanceRecordRow): AgentInstanceRecord {
  const channelInstanceId = instanceOrdinal(row);
  const { status, rest, offlineReason: shownOffline } = recordState(row);
  const runMetadata = row.run_metadata_json ?? {};
  const remoteRepo = metadataText(runMetadata, "remoteRepo");
  const repository = remoteRepo ? repoSummonReference(remoteRepo) : undefined;
  // Started in its managed directory: nothing to name until it checks a repository out.
  const managedWorkspace = !remoteRepo && metadataText(runMetadata, "managedWorkspaceKey") !== undefined;
  const checkedOutRepositories = managedWorkspace ? checkedOutRepos(runMetadata) : [];
  const label = row.agent_name;
  const { usage: storedUsage, ...presentation } = definedAgentInstanceDurablePresentation(row.instance_presentation);
  const usage = localLlmUsage(storedUsage);
  return {
    id: row.instance_id,
    channelInstanceId,
    channelId: row.channel_id,
    label: instanceLabel(label, channelInstanceId),
    connectedAt: iso(row.created_at),
    lastSeenAt: iso(row.updated_at),
    status,
    ...(repository ? { repository } : {}),
    ...(managedWorkspace ? { managedWorkspace: true as const } : {}),
    ...(checkedOutRepositories.length ? { checkedOutRepositories } : {}),
    ...(usage ? { usage } : {}),
    ...(rest ? { rest } : {}),
    ...(rest === "wake_failed" && row.rest_reason ? { restReason: asOpaqueFailureReason(row.rest_reason) } : {}),
    // A message could not wake it: its machine is offline, and wakes it on reconnect.
    ...((rest === "sleeping" || rest === "interrupted") && isAgentInstanceOfflineReason(row.rest_reason)
      ? { offlineReason: row.rest_reason } : {}),
    ...(shownOffline ? { offlineReason: shownOffline } : {}),
    ...(metadataText(runMetadata, "clientVersion")
      ? { clientVersion: metadataText(runMetadata, "clientVersion") }
      : {}),
    ...(metadataText(runMetadata, "machineId") || row.workspace_machine_id
      ? { machineId: metadataText(runMetadata, "machineId") || row.workspace_machine_id! }
      : {}),
    ...(metadataText(runMetadata, "hostname")
      ? { hostname: metadataText(runMetadata, "hostname") }
      : {}),
    ...(metadataText(runMetadata, "hostname") || metadataText(runMetadata, "hostId")
      ? { hostId: metadataText(runMetadata, "hostname") || metadataText(runMetadata, "hostId") }
      : {}),
    ...(metadataText(runMetadata, "hostname") || metadataText(runMetadata, "hostName")
      ? { hostName: metadataText(runMetadata, "hostname") || metadataText(runMetadata, "hostName") }
      : {}),
    ...(metadataText(runMetadata, "cwd") || metadataText(runMetadata, "canonicalCwd") ||
        row.workspace_canonical_cwd
      ? { cwd: metadataText(runMetadata, "cwd") ||
          metadataText(runMetadata, "canonicalCwd") || row.workspace_canonical_cwd! }
      : {}),
    ...(metadataText(runMetadata, "workspaceName")
      ? { workspaceName: metadataText(runMetadata, "workspaceName") }
      : {}),
    // The branch the connection last reported, else the one its Run started on.
    ...(presentation.gitBranch || metadataText(runMetadata, "gitBranch")
      ? { gitBranch: presentation.gitBranch || metadataText(runMetadata, "gitBranch") }
      : {}),
    ...presentation,
    agentName: label,
    registration: { ownerUserId: row.registration_owner, machineId: row.registration_machine,
      harness: row.registration_harness },
    ...registrationPresentationOf(row),
    ...(row.owner_email ? { email: row.owner_email } : {}),
    revision: revisionOf(row),
  };
}

/**
 * How the Space names the Instance's registration, with that registration's
 * own version. It rides with the record but is another entity: a rename moves
 * this version and never the Instance revision. Absent without a Space row.
 */
function registrationPresentationOf(row: InstanceRecordRow): Pick<AgentInstanceRecord, "registrationPresentation"> {
  if (row.registration_version === null || row.registration_version === undefined) return {};
  const version = Number(row.registration_version);
  const displayName = typeof row.registration_display_name === "string" ? row.registration_display_name.trim() : undefined;
  if (!Number.isSafeInteger(version) || version < 1 || !displayName || displayName.length > 300 || !row.registration_space) {
    throw new DatabaseContractError("Agent registration presentation is invalid");
  }
  return { registrationPresentation: {
    key: { spaceId: row.registration_space, ownerUserId: row.registration_owner,
      machineId: row.registration_machine, harness: row.registration_harness },
    version, displayName,
  } };
}

function placeRecord(byChannel: Map<string, AgentInstanceRecord[]>, record: AgentInstanceRecord): void {
  const channelRecords = byChannel.get(record.channelId);
  if (!channelRecords) throw new DatabaseContractError("Agent presence escaped its selected Channel scope");
  channelRecords.push(record);
}

/** The legacy Presence entry of one record: the Instance under its registration's member. */
function memberPresenceEntry(record: AgentInstanceRecord): ChannelMemberPresence {
  const { agentName, registration, email, revision: _revision, registrationPresentation: _presentation,
    ...instance } = record;
  const avatarUrl = harnessAvatarUrl(registration.harness);
  return {
    kind: "agent",
    label: agentName,
    registration,
    ...(email ? { email } : {}),
    ...(avatarUrl ? { avatarUrl } : {}),
    lastSeenAt: instance.lastSeenAt,
    usage: instance.usage,
    instances: [instance],
  };
}
