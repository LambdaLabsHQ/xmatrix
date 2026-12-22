import { SpaceControlError } from "@xmatrix/db";
import {
  plainRecord,
  type ChannelAttentionSnapshot,
  type ChannelCatalogSyncMetadata,
  type ChannelProjectionCacheManifest,
  type SerializedChannel,
} from "@xmatrix/protocol";
import { getChannel, type SpacesEnv } from "../space-reads";
import {
  createChannelHumanPresenceOverlayer,
  type LiveHumanSessionSnapshot,
  type OpenChannelHumanMemberIdsBySpace,
} from "./human-live-presence";
import {
  loadRuntimePresenceSnapshotEntries,
  tryLoadRuntimePresenceSnapshotEntries,
  type RuntimePresenceSnapshotOptions,
} from "./runtime-presence-snapshot";
import { omitUndefined } from "./relay-socket-port-shared";

export const RELAY_RUNTIME_HUMAN_PRESENCE_PATH = "/internal/human-presence";
const CATALOG_STREAM_BATCH_SIZE = 64;

export async function loadLiveHumanPresenceFromRuntime(
  runtime: { fetch(request: Request): Promise<Response> },
  requestUrl: string,
): Promise<LiveHumanSessionSnapshot[]> {
  return parseHumanPresence(
    await loadRuntimePresenceSnapshotEntries(runtime, new URL(RELAY_RUNTIME_HUMAN_PRESENCE_PATH, requestUrl)),
  );
}

export async function tryLoadLiveHumanPresenceFromRuntime(
  runtime: { fetch(request: Request): Promise<Response> },
  requestUrl: string,
  timeoutMs: number,
  options?: RuntimePresenceSnapshotOptions,
): Promise<LiveHumanSessionSnapshot[] | null> {
  const entries = await tryLoadRuntimePresenceSnapshotEntries(
    runtime, new URL(RELAY_RUNTIME_HUMAN_PRESENCE_PATH, requestUrl), timeoutMs, options,
  );
  return entries === null ? null : parseHumanPresence(entries);
}

function parseHumanPresence(entries: unknown[]): LiveHumanSessionSnapshot[] {
  const str = (v: unknown) => typeof v === "string" ? v : undefined;
  return entries.flatMap((entry) => {
    const rec = plainRecord(entry);
    if (!rec || typeof rec.userId !== "string" || !rec.userId.trim() ||
        typeof rec.lastSeenAt !== "string" || !rec.lastSeenAt.trim() ||
        !(rec.focusedChannelId === null || typeof rec.focusedChannelId === "string")) return [];
    return [omitUndefined({
      userId: rec.userId,
      email: str(rec.email),
      name: str(rec.name),
      avatarUrl: str(rec.avatarUrl),
      lastSeenAt: rec.lastSeenAt,
      focusedChannelId: rec.focusedChannelId,
      deviceClient: str(rec.deviceClient),
      deviceLabel: str(rec.deviceLabel),
      platform: str(rec.platform),
    })];
  });
}

export function overlayChannelsWithLiveHumanPresence(
  channels: readonly unknown[],
  sessions: readonly LiveHumanSessionSnapshot[],
  openChannelHumanMemberIdsBySpace: OpenChannelHumanMemberIdsBySpace,
): unknown[] {
  return channels.map(createChannelHumanPresenceOverlayer(sessions, openChannelHumanMemberIdsBySpace));
}

export function channelCatalogJsonResponse(input: {
  channels: readonly unknown[];
  liveHumanSessions: readonly LiveHumanSessionSnapshot[];
  openChannelHumanMemberIdsBySpace: OpenChannelHumanMemberIdsBySpace;
  projectionCacheManifest?: ChannelProjectionCacheManifest;
  catalogSync?: ChannelCatalogSyncMetadata;
  attentionSnapshot?: ChannelAttentionSnapshot;
}): Response {
  const overlayChannel = createChannelHumanPresenceOverlayer(input.liveHumanSessions, input.openChannelHumanMemberIdsBySpace);
  const encoder = new TextEncoder();
  let index = 0;
  let phase: "head" | "channels" | "tail" | "done" = "head";
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (phase === "head") {
        controller.enqueue(encoder.encode('{"channels":['));
        phase = input.channels.length > 0 ? "channels" : "tail";
        return;
      }
      if (phase === "channels") {
        const end = Math.min(index + CATALOG_STREAM_BATCH_SIZE, input.channels.length);
        let chunk = "";
        for (; index < end; index += 1) chunk += (index > 0 ? "," : "") + JSON.stringify(overlayChannel(input.channels[index]));
        controller.enqueue(encoder.encode(chunk));
        if (index >= input.channels.length) phase = "tail";
        return;
      }
      if (phase === "tail") {
        let tail = "]";
        if (input.projectionCacheManifest) tail += `,"projectionCacheManifest":${JSON.stringify(input.projectionCacheManifest)}`;
        if (input.catalogSync) tail += `,"catalogSync":${JSON.stringify(input.catalogSync)}`;
        if (input.attentionSnapshot) tail += `,"attentionSnapshot":${JSON.stringify(input.attentionSnapshot)}`;
        controller.enqueue(encoder.encode(`${tail}}`));
        phase = "done";
        controller.close();
      }
    },
  });
  return new Response(stream, { status: 200, headers: { "content-type": "application/json; charset=UTF-8" } });
}

export type HumanFanoutPurpose = "agent-presence" | "live-output";

export type HumanFanoutChannelReader = (
  channelId: string,
  userId: string,
  purpose: HumanFanoutPurpose,
  spaceId?: string,
  knownInstanceIds?: readonly string[],
) => Promise<{
  channel: SerializedChannel;
  openChannelHumanMemberIdsBySpace: OpenChannelHumanMemberIdsBySpace;
  canWrite?: boolean;
} | undefined>;

export function humanFanoutChannelReader(env: SpacesEnv): HumanFanoutChannelReader {
  const read = async (
    channelId: string,
    userId: string,
    purpose: HumanFanoutPurpose,
    spaceId?: string,
    knownInstanceIds?: readonly string[],
  ) => {
    const result = await getChannel(env, omitUndefined({
      channelId,
      principal: { kind: "user" as const, id: userId },
      purpose: `fanout.${purpose}`,
      spaceId: spaceId || undefined,
      knownInstanceIds,
    })) as {
      channel?: SerializedChannel;
      openChannelHumanMemberIdsBySpace?: OpenChannelHumanMemberIdsBySpace;
      canWrite?: boolean;
    };
    if (!result.channel || typeof result.channel.id !== "string") return undefined;
    return omitUndefined({
      channel: result.channel,
      openChannelHumanMemberIdsBySpace: result.openChannelHumanMemberIdsBySpace || {},
      canWrite: typeof result.canWrite === "boolean" ? result.canWrite : undefined,
    });
  };
  return async (channelId, userId, purpose, spaceId, knownInstanceIds) => {
    try {
      return await read(channelId, userId, purpose, spaceId, knownInstanceIds);
    } catch (error) {
      if (!spaceId || !(error instanceof SpaceControlError) || error.code !== "channel_not_found") return undefined;
      return read(channelId, userId, purpose, undefined, knownInstanceIds).catch(() => undefined);
    }
  };
}
