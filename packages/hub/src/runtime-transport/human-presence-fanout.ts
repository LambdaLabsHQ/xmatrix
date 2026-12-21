import { SpaceControlError } from "@xmatrix/db";
import type {
  ChannelAttentionSnapshot,
  ChannelCatalogSyncMetadata,
  ChannelProjectionCacheManifest,
  SerializedChannel,
} from "@xmatrix/protocol";
import { getChannel, type SpacesEnv } from "../space-reads";
import {
  createChannelHumanPresenceOverlayer,
  type OpenChannelHumanMemberIdsBySpace,
  type LiveHumanSessionSnapshot,
} from "./human-live-presence";
import {
  loadRuntimePresenceSnapshotEntries,
  tryLoadRuntimePresenceSnapshotEntries,
  type RuntimePresenceSnapshotOptions,
} from "./runtime-presence-snapshot";

export const RELAY_RUNTIME_HUMAN_PRESENCE_PATH = "/internal/human-presence";

export async function loadLiveHumanPresenceFromRuntime(
  runtime: { fetch(request: Request): Promise<Response> },
  requestUrl: string,
): Promise<LiveHumanSessionSnapshot[]> {
  const entries = await loadRuntimePresenceSnapshotEntries(
    runtime,
    new URL(RELAY_RUNTIME_HUMAN_PRESENCE_PATH, requestUrl),
  );
  return parseHumanPresence(entries);
}

export async function tryLoadLiveHumanPresenceFromRuntime(
  runtime: { fetch(request: Request): Promise<Response> },
  requestUrl: string,
  timeoutMs: number,
  options?: RuntimePresenceSnapshotOptions,
): Promise<LiveHumanSessionSnapshot[] | null> {
  const entries = await tryLoadRuntimePresenceSnapshotEntries(runtime,
    new URL(RELAY_RUNTIME_HUMAN_PRESENCE_PATH, requestUrl), timeoutMs, options);
  return entries === null ? null : parseHumanPresence(entries);
}

function parseHumanPresence(entries: unknown[]): LiveHumanSessionSnapshot[] {
  return entries.flatMap((entry) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return [];
    const record = entry as Record<string, unknown>;
    if (typeof record.userId !== "string" || !record.userId.trim()) return [];
    if (typeof record.lastSeenAt !== "string" || !record.lastSeenAt.trim()) return [];
    if (!(record.focusedChannelId === null || typeof record.focusedChannelId === "string")) return [];
    return [{
      userId: record.userId,
      ...(typeof record.email === "string" ? { email: record.email } : {}),
      ...(typeof record.name === "string" ? { name: record.name } : {}),
      ...(typeof record.avatarUrl === "string" ? { avatarUrl: record.avatarUrl } : {}),
      lastSeenAt: record.lastSeenAt,
      focusedChannelId: record.focusedChannelId,
      ...(typeof record.deviceClient === "string" ? { deviceClient: record.deviceClient } : {}),
      ...(typeof record.deviceLabel === "string" ? { deviceLabel: record.deviceLabel } : {}),
      ...(typeof record.platform === "string" ? { platform: record.platform } : {}),
    } satisfies LiveHumanSessionSnapshot];
  });
}

export function overlayChannelsWithLiveHumanPresence(
  channels: readonly unknown[],
  sessions: readonly LiveHumanSessionSnapshot[],
  openChannelHumanMemberIdsBySpace: OpenChannelHumanMemberIdsBySpace,
): unknown[] {
  const overlayChannel = createChannelHumanPresenceOverlayer(
    sessions,
    openChannelHumanMemberIdsBySpace,
  );
  return channels.map(overlayChannel);
}

const CATALOG_STREAM_BATCH_SIZE = 64;

/**
 * Stream the complete `/api/channels` JSON body in bounded batches so
 * overlaying live Humans and stringifying thousands of Channels never
 * allocates a second full array or a single multi-megabyte UTF-16 string
 * inside a 128 MB Worker.
 */
export function channelCatalogJsonResponse(input: {
  channels: readonly unknown[];
  liveHumanSessions: readonly LiveHumanSessionSnapshot[];
  openChannelHumanMemberIdsBySpace: OpenChannelHumanMemberIdsBySpace;
  projectionCacheManifest?: ChannelProjectionCacheManifest;
  catalogSync?: ChannelCatalogSyncMetadata;
  attentionSnapshot?: ChannelAttentionSnapshot;
}): Response {
  const overlayChannel = createChannelHumanPresenceOverlayer(
    input.liveHumanSessions,
    input.openChannelHumanMemberIdsBySpace,
  );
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
        for (; index < end; index += 1) {
          if (index > 0) chunk += ",";
          chunk += JSON.stringify(overlayChannel(input.channels[index]));
        }
        controller.enqueue(encoder.encode(chunk));
        if (index >= input.channels.length) phase = "tail";
        return;
      }
      if (phase === "tail") {
        let tail = "]";
        if (input.projectionCacheManifest) {
          tail += `,"projectionCacheManifest":${JSON.stringify(input.projectionCacheManifest)}`;
        }
        if (input.catalogSync) {
          tail += `,"catalogSync":${JSON.stringify(input.catalogSync)}`;
        }
        if (input.attentionSnapshot) {
          tail += `,"attentionSnapshot":${JSON.stringify(input.attentionSnapshot)}`;
        }
        tail += "}";
        controller.enqueue(encoder.encode(tail));
        phase = "done";
        controller.close();
      }
    },
  });
  return new Response(stream, {
    status: 200,
    headers: { "content-type": "application/json; charset=UTF-8" },
  });
}

/** Which live fanout reads a Channel; it names the read in database observation. */
export type HumanFanoutPurpose = "agent-presence" | "live-output";

/**
 * A Channel as one Human reads it, with the hint naming an open Channel's
 * Human members; undefined when that Human cannot read it. A caller that
 * knows the Channel's Space names it, and the read skips the directory.
 */
export type HumanFanoutChannelReader = (channelId: string, userId: string, purpose: HumanFanoutPurpose,
  spaceId?: string, knownInstanceIds?: readonly string[]) => Promise<{
  channel: SerializedChannel;
  openChannelHumanMemberIdsBySpace: OpenChannelHumanMemberIdsBySpace;
  /** Whether `userId` holds Channel write capability (`message_active_command_preflight`). */
  canWrite?: boolean;
} | undefined>;

/** Fanout is best effort: a Channel that cannot be read is skipped, never fatal. */
export function humanFanoutChannelReader(env: SpacesEnv): HumanFanoutChannelReader {
  const read = async (channelId: string, userId: string, purpose: HumanFanoutPurpose, spaceId?: string,
    knownInstanceIds?: readonly string[]) => {
    const result = await getChannel(env, { channelId, principal: { kind: "user", id: userId },
      purpose: `fanout.${purpose}`, ...(spaceId ? { spaceId } : {}), ...(knownInstanceIds ? { knownInstanceIds } : {}) }) as {
      channel?: SerializedChannel;
      openChannelHumanMemberIdsBySpace?: OpenChannelHumanMemberIdsBySpace;
      canWrite?: boolean;
    };
    if (!result.channel || typeof result.channel.id !== "string") return undefined;
    return {
      channel: result.channel,
      openChannelHumanMemberIdsBySpace: result.openChannelHumanMemberIdsBySpace || {},
      ...(typeof result.canWrite === "boolean" ? { canWrite: result.canWrite } : {}),
    };
  };
  return async (channelId, userId, purpose, spaceId, knownInstanceIds) => {
    try {
      return await read(channelId, userId, purpose, spaceId, knownInstanceIds);
    } catch (error) {
      // A Channel that left the Space it was named in is read where it is now.
      if (!spaceId || !(error instanceof SpaceControlError) || error.code !== "channel_not_found") return undefined;
      return read(channelId, userId, purpose, undefined, knownInstanceIds).catch(() => undefined);
    }
  };
}
