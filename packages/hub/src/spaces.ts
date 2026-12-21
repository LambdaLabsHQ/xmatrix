import {
  isReplayedSpaceControlResult,
  PostgresSpaceControlRepository,
  type AuthorityDatabase,
  type AccountSpaceClosureAuthorization,
  type PostgresChannelMutation,
  type PostgresMembershipMutation,
  type SpaceControlPrincipal,
} from "@xmatrix/db";
import { appRepository } from "./apps";

import { wakeAgentLaunchCoordinator } from "./agent-launch-coordinator-wake";
import { purgeLiveChannelDocumentSessions } from "./channel-block-session-sync";
import { wakeRegistrationChannels } from "./registration-authority-wake";
import { relayChannelCatalogPublishCommittedChanges } from "./relay-channel-catalog-notification-delivery";
import { fanoutSpaceFlowCatalogEvent, type SpaceFlowCatalogEvent } from "./space-flow-subscription";
import {
  channelCatalogAttention,
  channelCatalogPage,
  channelMetadataHistory,
  channelSpaceId,
  getChannel,
  getChannelCatalogRevision,
  getSpace,
  getSpaceInvite,
  listChannels,
  listChannelTransfers,
  listSpaceDeletions,
  listSpaceJoinRequests,
  listSpaces,
  openSpaceControl as spaces,
  personalSpaceId,
  readVisibleLiveAgentPresence,
  resolveChannelCatalog,
  type SpacesDependencies,
  type SpacesEnv,
} from "./space-reads";
import { notifyWorkspaceResource } from "./workspace-resource-notification";
import type { Env } from "./types";

export {
  channelCatalogAttention,
  channelCatalogPage,
  channelMetadataHistory,
  channelSpaceId,
  getChannel,
  getChannelCatalogRevision,
  getSpace,
  getSpaceInvite,
  listChannels,
  listChannelTransfers,
  listSpaceDeletions,
  listSpaceJoinRequests,
  listSpaces,
  personalSpaceId,
  readVisibleLiveAgentPresence,
  resolveChannelCatalog,
  type SpacesDependencies,
  type SpacesEnv,
};

type Principal = SpaceControlPrincipal;

/**
 * Tells the Spaces' live readers their Channel catalog changed. The mutation
 * has committed: realtime invalidation is an acceleration path and cannot turn
 * a successful command into a retry.
 */
async function publishCatalogChanges(env: SpacesEnv, dependencies: SpacesDependencies,
  repository: PostgresSpaceControlRepository, requestId: string, spaceIds: readonly string[],
  spaceFlowEvent?: SpaceFlowCatalogEvent): Promise<void> {
  if (dependencies.publishCatalogChanges || env.RELAY_RUNTIME) {
    try {
      const changes = await repository.channelCatalogChangeAudiences({ requestId, spaceIds });
      if (dependencies.publishCatalogChanges) await dependencies.publishCatalogChanges(changes);
      else await relayChannelCatalogPublishCommittedChanges({ env: env as Pick<Env, "RELAY_RUNTIME" |
        "XMATRIX_RUNTIME_LOCATION_HINT">, changes, ...(dependencies.runtimeSelf ? { self: dependencies.runtimeSelf } : {}) });
    } catch (error) {
      console.error("PostgreSQL Channel catalog notification failed", error);
    }
  }
  if (spaceFlowEvent && (dependencies.fanoutSpaceFlowEvent || env.RELAY_RUNTIME)) {
    try {
      if (dependencies.fanoutSpaceFlowEvent) {
        await dependencies.fanoutSpaceFlowEvent(spaceFlowEvent);
      } else {
        await fanoutSpaceFlowCatalogEvent(env as Env, appRepository(env, dependencies.directoryDatabase), { requestId, event: spaceFlowEvent });
      }
    } catch (error) {
      console.error("Space Flow subscription fanout failed", error);
    }
  }
}

/** Channels whose running executions an authority change in the Space may withdraw recheck them. */
function wakeAffectedChannels(env: SpacesEnv, dependencies: SpacesDependencies, database: AuthorityDatabase,
  spaceId: string): Promise<unknown> {
  return (dependencies.wakeAffectedChannels ??
    ((wakeDatabase, wakeSpaceId) => wakeRegistrationChannels(env, wakeDatabase, { spaceId: wakeSpaceId })))(
    database, spaceId);
}

// Spaces

export async function createSpace(env: SpacesEnv, input: {
  commandId: string; spaceId: string; ownerUserId: string; name: string; metadata?: Record<string, unknown>;
}) {
  const { repository, requestId } = spaces(env, {}, input.commandId);
  // The Spaces xMatrix made for the owner on its own, which a plan's Space
  // allowance may leave out: the personal Space, and `private:<user id>`,
  // which held a person's Channels before Spaces existed.
  const personalSpaceIds = [await personalSpaceId(input.ownerUserId), `private:${input.ownerUserId}`];
  return repository.createSpace({ requestId, ...input, personalSpaceIds });
}

interface DomainCommand { commandId: string; actorUserId: string; at: string; expectedVersion?: number }

/** Renames a Space or changes its metadata. */
export function updateSpace(env: SpacesEnv, input: DomainCommand & {
  spaceId: string; name?: string; metadata?: Record<string, unknown>;
}) {
  const { repository, requestId } = spaces(env, {}, input.commandId);
  return repository.mutateSpace({ requestId, kind: "space_update", ...input });
}

/** Deletes a Space; it stays restorable for its retention window. */
export function deleteSpace(env: SpacesEnv, input: DomainCommand & { spaceId: string; accountClosure?: AccountSpaceClosureAuthorization }) {
  const { repository, requestId } = spaces(env, {}, input.commandId);
  return repository.mutateSpace({ requestId, kind: "space_delete", ...input });
}

export function restoreSpace(env: SpacesEnv, input: DomainCommand & { spaceId: string }) {
  const { repository, requestId } = spaces(env, {}, input.commandId);
  return repository.restoreSpace({ requestId, ...input });
}

// Channels

export async function deleteChannel(env: SpacesEnv, input: {
  commandId: string; spaceId: string; channelId: string; actorUserId: string;
  name: string; at: string;
}, dependencies: SpacesDependencies = {}) {
  const { repository, requestId } = spaces(env, dependencies, input.commandId);
  const result = await repository.deleteChannel({ ...input, requestId });
  await publishCatalogChanges(env, dependencies, repository, requestId, [input.spaceId]);
  const liveEnv = env as Partial<Pick<Env, "RELAY_PAGE_SESSION" | "XMATRIX_RUNTIME_LOCATION_HINT">>;
  if (liveEnv.RELAY_PAGE_SESSION) {
    await purgeLiveChannelDocumentSessions(liveEnv, input.channelId, []).catch(() => undefined);
  }
  return result;
}

export async function createChannel(env: SpacesEnv, input: {
  commandId: string; channelId: string; spaceId: string; name: string; mode: "open" | "closed";
  principal: Principal; metadata?: Record<string, unknown>; creatorAgentInstanceId?: string;
}, dependencies: SpacesDependencies = {}) {
  const { repository, requestId } = spaces(env, dependencies, input.commandId);
  const created = await repository.createChannel({ requestId, ...input });
  const replayed = isReplayedSpaceControlResult(created);
  const spaceFlowEvent: SpaceFlowCatalogEvent | undefined = !replayed && input.mode === "open"
    ? {
        spaceId: input.spaceId,
        sourceChannelId: input.channelId,
        sourceChannelName: input.name,
        sourceChannelMode: "open",
        kind: "created",
        at: typeof created.createdAt === "string" ? created.createdAt : new Date().toISOString(),
      }
    : undefined;
  const publish = publishCatalogChanges(env, dependencies, repository, requestId, [input.spaceId], spaceFlowEvent);
  if (dependencies.scheduleBackground) dependencies.scheduleBackground(publish);
  else await publish;
  return created;
}

/**
 * Changes a Channel's name, mode, topic, summary or Space. Its mode and its
 * Space decide what the executions running in it (and in the threads a move
 * takes along) may do, so a change to either has those Channels recheck them;
 * a name, topic or summary decides nothing and wakes none (2026-10-09: every
 * About summary written rechecked each Channel of its Space). The
 * answer is the Channel as its actor now reads it.
 */
export async function configureChannel(env: SpacesEnv,
  input: Omit<PostgresChannelMutation, "requestId" | "kind">, dependencies: SpacesDependencies = {},
): Promise<Record<string, unknown> & { channel: unknown }> {
  const { repository, requestId } = spaces(env, dependencies, input.commandId);
  const mutation: PostgresChannelMutation = { ...input, requestId, kind: "channel_configure" };
  const sourceSpaceId = await repository.resolveChannelSpaceId({ requestId, channelId: input.channelId });
  const result = await repository.mutateChannel(mutation, undefined, sourceSpaceId);
  const targetSpaceId = input.spaceId?.trim() || sourceSpaceId;
  // A move changes the Channel's route; read it where it is now.
  const configured = await repository.getChannel({
    requestId, spaceId: await repository.resolveChannelSpaceId({ requestId, channelId: input.channelId }),
    channelId: input.channelId, principal: { kind: "user", id: input.actorUserId },
  });
  const configuredChannel = configured.channel && typeof configured.channel === "object" && !Array.isArray(configured.channel)
    ? configured.channel as Record<string, unknown>
    : undefined;
  const replayed = isReplayedSpaceControlResult(result);
  const spaceFlowEvent: SpaceFlowCatalogEvent | undefined =
    !replayed
    && configuredChannel
    && (input.summary !== undefined || input.name !== undefined)
    && configuredChannel.mode === "open"
    && typeof configuredChannel.spaceId === "string"
    && typeof configuredChannel.name === "string"
      ? {
          spaceId: configuredChannel.spaceId,
          sourceChannelId: input.channelId,
          sourceChannelName: configuredChannel.name,
          sourceChannelMode: "open",
          kind: input.summary !== undefined ? "summary" : "renamed",
          ...(typeof configuredChannel.summary === "string" && configuredChannel.summary.trim()
            ? { summary: configuredChannel.summary.trim() }
            : {}),
          at: input.at,
        }
      : undefined;
  await publishCatalogChanges(env, dependencies, repository, requestId,
    sourceSpaceId === targetSpaceId ? [sourceSpaceId] : [sourceSpaceId, targetSpaceId],
    spaceFlowEvent);
  if (input.mode !== undefined || targetSpaceId !== sourceSpaceId) {
    const channelIds = [input.channelId, ...(input.moveTree ?? []).map((item) => item.channelId)];
    await (dependencies.recheckChannels ?? ((ids) => Promise.all(ids.map((channelId) =>
      wakeAgentLaunchCoordinator(env, channelId, ["registrationStop"])))))(channelIds);
  }
  return { ...result, channel: configured.channel };
}

export async function createChannelTransfer(env: SpacesEnv, input: {
  proposalId: string; channelId: string; targetSpaceId: string; principal: Principal;
}) {
  const { repository, requestId } = spaces(env);
  const result = await repository.createTransferProposal({ requestId, ...input });
  await notifyTransferQueues(env, result.proposal);
  return result;
}

/** Both Spaces see a completed transfer's Channel move. */
export async function acknowledgeChannelTransfer(env: SpacesEnv, input: {
  sourceSpaceId: string; proposalId: string; role: "outbound" | "inbound"; principal: Principal;
}) {
  const { repository, requestId } = spaces(env);
  const result = await repository.acknowledgeTransferProposal({ requestId, ...input });
  const proposal = result.proposal && typeof result.proposal === "object"
    ? result.proposal as Record<string, unknown> : undefined;
  if (proposal?.status === "completed" && typeof proposal.sourceSpaceId === "string" &&
      typeof proposal.targetSpaceId === "string") {
    await publishCatalogChanges(env, {}, repository, requestId, [proposal.sourceSpaceId, proposal.targetSpaceId]);
  }
  // The queue changes on the first acknowledgement, before the move completes.
  await notifyTransferQueues(env, proposal);
  return result;
}

function notifyTransferQueues(env: SpacesEnv, proposal: unknown): Promise<void> {
  if (!proposal || typeof proposal !== "object") return Promise.resolve();
  const record = proposal as Record<string, unknown>;
  const spaceIds = [record.sourceSpaceId, record.targetSpaceId].filter((spaceId): spaceId is string =>
    typeof spaceId === "string" && spaceId.length > 0);
  if (spaceIds.length === 0) return Promise.resolve();
  return notifyWorkspaceResource(env, {
    spaceIds, resource: "channel_transfers",
    ...(typeof record.channelId === "string" ? { channelId: record.channelId } : {}),
  });
}

// Membership

export function createSpaceInvite(env: SpacesEnv, input: {
  commandId: string; spaceId: string; actorUserId: string; role: "admin" | "member" | "viewer"; admin: boolean;
  expiresInHours?: number; maxUses: number | null; requiresApproval: boolean;
}) {
  const { repository, requestId } = spaces(env, {}, input.commandId);
  return repository.createSpaceInvite({ requestId, ...input });
}

interface MemberProfile { email?: string; name?: string; avatarUrl?: string }

export async function acceptSpaceInvite(env: SpacesEnv, input: MemberProfile & {
  commandId: string; tokenHash: string; actorUserId: string;
}) {
  const { repository, requestId } = spaces(env, {}, input.commandId);
  const result = await repository.acceptSpaceInvite({ requestId, ...input });
  const joined = result.space && typeof result.space === "object" ? result.space as Record<string, unknown> : undefined;
  if (typeof joined?.id === "string") await publishCatalogChanges(env, {}, repository, requestId, [joined.id]);
  return result;
}

export async function joinOpenSpace(env: SpacesEnv, input: MemberProfile & {
  commandId: string; spaceId: string; actorUserId: string;
}) {
  const { repository, requestId } = spaces(env, {}, input.commandId);
  const result = await repository.joinOpenSpace({ requestId, ...input });
  if (result.space && typeof result.space === "object") {
    await publishCatalogChanges(env, {}, repository, requestId, [input.spaceId]);
  }
  return result;
}

export async function decideSpaceJoinRequest(env: SpacesEnv, input: {
  commandId: string; joinRequestId: string; actorUserId: string; approve: boolean;
}) {
  const { repository, requestId } = spaces(env, {}, input.commandId);
  const result = await repository.decideSpaceJoinRequest({ requestId, ...input });
  if (result.status === "approved" && typeof result.spaceId === "string") {
    await publishCatalogChanges(env, {}, repository, requestId, [result.spaceId]);
  }
  return result;
}

export function updateSpaceMemberCreationPolicy(env: SpacesEnv, input: DomainCommand & {
  spaceId: string; agentCreation?: "members" | "admins"; automationCreation?: "members" | "admins";
}) {
  const { repository, requestId } = spaces(env, {}, input.commandId);
  return repository.updateSpaceMemberCreationPolicy({ requestId, ...input });
}

type MembershipChange = PostgresMembershipMutation extends infer M
  ? M extends PostgresMembershipMutation ? Omit<M, "requestId"> : never : never;

/**
 * Puts or removes a Space member or a Channel access grant. Membership and
 * access decide what running executions may do, so the Space's Channels
 * recheck them.
 */
export async function changeMembership(env: SpacesEnv, change: MembershipChange,
  dependencies: SpacesDependencies = {}) {
  const { repository, requestId, database } = spaces(env, dependencies, change.commandId);
  const mutation = { ...change, requestId } as PostgresMembershipMutation;
  const spaceId = "spaceId" in mutation
    ? mutation.spaceId
    : await repository.resolveChannelSpaceId({ requestId, channelId: mutation.channelId });
  const result = await repository.mutateMembership(mutation);
  const stoppedProgramChannels = Array.isArray(result.stoppedProgramChannels)
    ? result.stoppedProgramChannels.filter((id): id is string => typeof id === "string")
    : [];
  const { stoppedProgramChannels: _internal, ...publicResult } = result;
  await publishCatalogChanges(env, dependencies, repository, requestId, [spaceId]);
  await wakeAffectedChannels(env, dependencies, database, spaceId);
  if (stoppedProgramChannels.length && env.RELAY_POSTGRES_AGENT_LAUNCH_CHANNEL) {
    for (const channelId of stoppedProgramChannels) {
      await wakeAgentLaunchCoordinator(env as Pick<Env, "RELAY_POSTGRES_AGENT_LAUNCH_CHANNEL">, channelId, ["norn"]);
    }
  }
  return publicResult;
}
