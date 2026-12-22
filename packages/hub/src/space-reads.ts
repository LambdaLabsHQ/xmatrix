import {
  PostgresChannelCatalogRepository,
  PostgresSpaceControlRepository,
  type AuthorityDatabase,
  type ChannelCatalogChangeAudience,
  type SpaceControlPrincipal,
} from "@xmatrix/db";

import { isBlockPlacementsEnabled, type BlockPlacementsFlagEnv } from "./block-placements-flag";
import { withChannelHeadPreview } from "./channel-head-preview";
import { deterministicConversationId } from "./deterministic-id";
import {
  createPostgresAuthorityDatabase,
  createPostgresAuthorityFleet,
  type PostgresAuthorityFleetEnv,
} from "./postgres-authority-fleet";
import { POSTGRES_AUTHORITY_TIMEOUTS, postgresAuthorityShardId } from "./postgres-authority-http";
import { projectRegistrationQuota } from "./registration-quota-presentation";
import type { SpaceFlowCatalogEvent } from "./space-flow-subscription";
import type { RuntimeLiveDeliverySelf } from "./runtime-transport/runtime-principal-delivery";
import type { Env } from "./types";

export interface SpacesEnv extends PostgresAuthorityFleetEnv, BlockPlacementsFlagEnv {
  RELAY_POSTGRES?: { connectionString: string };
  RELAY_POSTGRES_SHARD_ID?: string;
  RELAY_RUNTIME?: Env["RELAY_RUNTIME"];
  XMATRIX_RUNTIME_LOCATION_HINT?: Env["XMATRIX_RUNTIME_LOCATION_HINT"];
  RELAY_POSTGRES_AGENT_LAUNCH_CHANNEL?: DurableObjectNamespace;
}

/** Authority dependencies and the publishing Runtime's local delivery capability. */
export interface SpacesDependencies {
  runtimeSelf?: RuntimeLiveDeliverySelf;
  database?: AuthorityDatabase;
  directoryDatabase?: AuthorityDatabase;
  publishCatalogChanges?: (changes: readonly ChannelCatalogChangeAudience[]) => Promise<void>;
  /** Pushes settled open-Flow catalog changes to subscribed Flows on the same stream. */
  fanoutSpaceFlowEvent?: (event: SpaceFlowCatalogEvent) => Promise<unknown>;
  /** Tells the Channels whose running executions an authority change may withdraw. */
  wakeAffectedChannels?: (database: AuthorityDatabase, spaceId: string) => Promise<unknown>;
  /** Tells these Channels to recheck their running executions. */
  recheckChannels?: (channelIds: readonly string[]) => Promise<unknown>;
  /** Schedules post-commit realtime invalidations off the HTTP critical path when available. */
  scheduleBackground?: (task: Promise<unknown>) => void;
}

type Principal = SpaceControlPrincipal;

/** Spaces, their Channels and members live on the Space shards. */
export function openSpaceControl(env: SpacesEnv, dependencies: SpacesDependencies = {}, commandId?: string) {
  const shardId = postgresAuthorityShardId(env, "Channel catalog authority");
  const database = dependencies.database ?? createPostgresAuthorityDatabase(env, {
    applicationName: "xmatrix-hub-channel-catalog", ...POSTGRES_AUTHORITY_TIMEOUTS,
  });
  return {
    repository: new PostgresSpaceControlRepository(database, shardId),
    database,
    requestId: commandId?.trim() || crypto.randomUUID(),
  };
}

/** Registration quota shown beside the Channels' Agents. */
async function projectQuota(env: SpacesEnv, dependencies: SpacesDependencies, requestId: string,
  channels: readonly Record<string, unknown>[]): Promise<void> {
  if (!channels.some((channel) => Object.values((channel.memberPresence ?? {}) as
    Record<string, { registration?: unknown }>).some((presence) => presence.registration))) return;
  const directory = dependencies.directoryDatabase ?? dependencies.database ?? createPostgresAuthorityFleet(env, {
    applicationName: "xmatrix-hub-quota-presentation", ...POSTGRES_AUTHORITY_TIMEOUTS,
  }).directoryDatabase;
  await projectRegistrationQuota(directory, channels, requestId);
}

/** The Space xMatrix makes for an account that has none (docs/architecture/first-space.md). */
export function personalSpaceId(userId: string): Promise<string> {
  return deterministicConversationId("personal-space", userId);
}

/** The Spaces a Human deleted that can still be restored. */
export function listSpaceDeletions(env: SpacesEnv, ownerUserId: string) {
  const { repository, requestId } = openSpaceControl(env);
  const fleet = createPostgresAuthorityFleet(env, {
    applicationName: "xmatrix-hub-space-deletions", ...POSTGRES_AUTHORITY_TIMEOUTS,
  });
  return repository.listSpaceDeletions({
    requestId,
    ownerUserId,
    shards: fleet.physicalShards.map((shard) => shard.database),
  });
}

/** Project the live flag on reads, never into stored or caller-editable metadata.
 * Placement routes still check their own flag and permissions on every request. */
function withSpaceCapabilities(env: SpacesEnv, space: Record<string, unknown>): Record<string, unknown> {
  return {
    ...space,
    blockPlacementsEnabled: typeof space.id === "string" && isBlockPlacementsEnabled(env, space.id),
  };
}

/** A Space as its reader may see it. */
export async function getSpace(env: SpacesEnv, input: { spaceId: string; principal: Principal }) {
  const { repository, requestId } = openSpaceControl(env);
  return withSpaceCapabilities(env, await repository.getSpace({ requestId, ...input }));
}

/**
 * Live Agent presence in the named Spaces, read from Instance rows. Each Space
 * is its own placement; a Space the principal cannot read fails the call.
 */
export async function readVisibleLiveAgentPresence(
  env: SpacesEnv,
  principal: Principal,
  spaceIds: readonly string[],
): Promise<Map<string, Record<string, import("@xmatrix/protocol").ChannelMemberPresence>>> {
  const ids = [...new Set(spaceIds.map((spaceId) => spaceId.trim()).filter(Boolean))];
  const merged = new Map<string, Record<string, import("@xmatrix/protocol").ChannelMemberPresence>>();
  for (let offset = 0; offset < ids.length; offset += 4) {
    const page = await Promise.all(ids.slice(offset, offset + 4).map(async (spaceId) => {
      const { repository } = openSpaceControl(env);
      return repository.listLiveAgentPresence({
        requestId: crypto.randomUUID(), spaceId, principal,
      });
    }));
    for (const found of page) {
      for (const [channelId, presence] of found) merged.set(channelId, presence);
    }
  }
  return merged;
}

/** Every Space a principal belongs to, following the cursor. */
export async function listSpaces(env: SpacesEnv, principal: Principal): Promise<Record<string, unknown>[]> {
  const { repository } = openSpaceControl(env);
  const all: Record<string, unknown>[] = [];
  let cursor: string | undefined;
  do {
    const page = await repository.listSpaces({ requestId: crypto.randomUUID(), principal, limit: 200,
      ...(cursor ? { cursor } : {}) });
    for (const space of page.spaces) all.push(withSpaceCapabilities(env, space));
    cursor = typeof page.cursor === "string" && page.cursor ? page.cursor : undefined;
  } while (cursor);
  return all;
}

export function listChannelTransfers(env: SpacesEnv, input: { spaceId: string; principal: Principal; channelId?: string }) {
  const { repository, requestId } = openSpaceControl(env);
  return repository.listTransferProposals({ requestId, ...input });
}

/** The Space a Channel is in now. */
export async function channelSpaceId(env: SpacesEnv, channelId: string): Promise<string> {
  const { repository, requestId } = openSpaceControl(env);
  return repository.resolveChannelSpaceId({ requestId, channelId });
}

/**
 * A Channel as its reader may see it, in its own Space unless one is named.
 * `purpose` names a non-request read path (a live fanout) in its observation.
 */
export async function getChannel(env: SpacesEnv, input: {
  channelId: string; principal: Principal; spaceId?: string; purpose?: string;
  /** Instance ids the reader holds for this Channel: each is answered exactly, ended ones included. */
  knownInstanceIds?: readonly string[];
  /** Skip registration quota projection when the caller does not read Agent quota (e.g. launch-context). */
  includeQuota?: boolean;
}, dependencies: SpacesDependencies = {}) {
  const { repository, requestId } = openSpaceControl(env, dependencies);
  const suffix = input.purpose ? `.${input.purpose}` : "";
  const spaceId = input.spaceId ?? await repository.resolveChannelSpaceId({ requestId, channelId: input.channelId,
    operation: `channel.resolve-space${suffix}` });
  const result = await repository.getChannel({ requestId, spaceId, channelId: input.channelId,
    principal: input.principal, operation: `channel.get${suffix}`,
    ...(input.knownInstanceIds ? { knownInstanceIds: input.knownInstanceIds } : {}) });
  if (input.includeQuota !== false) {
    await projectQuota(env, dependencies, requestId, [result.channel as Record<string, unknown>]);
  }
  return result;
}

/** One page of a Space's Channels, or a Channel and its thread family. */
export async function listChannels(env: SpacesEnv, input: {
  principal: Principal; spaceId?: string; channelId?: string; familyOfChannelId?: string;
  /** Words a listed Channel's name, topic or summary must all hold. */
  find?: readonly string[];
  cursor?: string; limit?: number;
}, dependencies: SpacesDependencies = {}) {
  const { repository, requestId } = openSpaceControl(env, dependencies);
  const { spaceId: named, ...selection } = input;
  const routingChannelId = input.channelId ?? input.familyOfChannelId;
  const spaceId = named ?? (routingChannelId
    ? await repository.resolveChannelSpaceId({ requestId, channelId: routingChannelId }) : undefined);
  if (!spaceId) throw new TypeError("listChannels needs a Space or a Channel");
  const result = await repository.listChannels({ requestId, spaceId, ...selection });
  await projectQuota(env, dependencies, requestId, result.channels);
  return result;
}

type CatalogPage = Parameters<PostgresChannelCatalogRepository["page"]>[0];

/** One page of the Channel list view, search or intake as the reader sees it. */
export async function channelCatalogPage(env: SpacesEnv, input: Omit<CatalogPage, "requestId">,
  dependencies: SpacesDependencies = {}) {
  const { database, requestId } = openSpaceControl(env, dependencies);
  const page = await new PostgresChannelCatalogRepository(database).page({ requestId, ...input });
  const rows = page.rows as { channel: Record<string, unknown> }[];
  await projectQuota(env, dependencies, requestId, rows.map((row) => row.channel));
  return { ...page, rows: rows.map((row) => ({ ...row, channel: withChannelHeadPreview(row.channel) })) };
}

type CatalogResolution = Parameters<PostgresChannelCatalogRepository["resolve"]>[0];

/** The named Channels as catalog rows the reader may see. */
export async function resolveChannelCatalog(env: SpacesEnv, input: Omit<CatalogResolution, "requestId">,
  dependencies: SpacesDependencies = {}) {
  const { database, requestId } = openSpaceControl(env, dependencies);
  const resolved = await new PostgresChannelCatalogRepository(database)
    .resolve({ requestId, ...input });
  const channels = resolved.channels as Record<string, unknown>[];
  await projectQuota(env, dependencies, requestId, channels);
  return { ...resolved, channels: channels.map(withChannelHeadPreview) };
}

/**
 * What waits on the reader in each Channel of the Space they may read, as a
 * catalog row's `attention` says it; Channels with nothing waiting are absent.
 */
export async function channelCatalogAttention(env: SpacesEnv,
  input: Omit<Parameters<PostgresChannelCatalogRepository["attention"]>[0], "requestId">) {
  const { database, requestId } = openSpaceControl(env);
  const waiting = await new PostgresChannelCatalogRepository(database).attention({ requestId, ...input });
  return waiting.map((row) => withChannelHeadPreview({ ...row }).attention as Record<string, unknown>);
}

export function getChannelCatalogRevision(env: SpacesEnv, input: { spaceId: string; principal: Principal }) {
  const { repository, requestId } = openSpaceControl(env);
  return repository.getChannelCatalogRevision({ requestId, ...input });
}

export function getSpaceInvite(env: SpacesEnv, tokenHash: string) {
  const { repository, requestId } = openSpaceControl(env);
  return repository.getSpaceInvite({ requestId, tokenHash });
}

export function listSpaceJoinRequests(env: SpacesEnv, input: {
  spaceId: string; actorUserId: string; cursor?: string; limit?: number;
}) {
  const { repository, requestId } = openSpaceControl(env);
  return repository.listSpaceJoinRequests({ requestId, ...input });
}

/** Immutable metadata history is visible only to the Channel's current readers. */
export async function channelMetadataHistory(env: SpacesEnv, input: {
  channelId: string; principal: Principal; beforeRevision?: number; revision?: number; limit?: number;
}) {
  const { repository, requestId } = openSpaceControl(env);
  const spaceId = await repository.resolveChannelSpaceId({ requestId, channelId: input.channelId });
  return repository.metadataHistory({ requestId, spaceId, ...input });
}
