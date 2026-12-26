import {
  ActiveInstanceLimitError,
  loadChannelInstanceRecords,
  type AgentInstanceRecord,
} from "./channel-agent-presence.js";
import type { AuthorityDatabase } from "./contracts.js";
import {
  liveChannelAudience,
  liveRecipientUserIds,
  PostgresMessageRepositoryCore,
  type ChannelLiveAudience,
} from "./message-control-shared.js";
import { PostgresChannelSpaceDirectory } from "./placement.js";

class PageEditTargetsRunner extends PostgresMessageRepositoryCore {
  async read(requestId: string, channelIds: readonly string[]) {
    const routes = await new PostgresChannelSpaceDirectory(this.database).resolveMany(
      { requestId, operation: "channel.resolve-space.page-edit" }, channelIds);
    const groups = new Map<string, string[]>();
    for (const { spaceId, channelId } of routes.values()) {
      const ids = groups.get(spaceId) ?? [];
      ids.push(channelId);
      groups.set(spaceId, ids);
    }
    const targets = new Map<string, ChannelLiveAudience & { instanceRecords: AgentInstanceRecord[] }>();
    await Promise.all([...groups].map(([spaceId, ids]) =>
      this.inSpaceSingleReadStatements(requestId, "message.page-edit-targets", spaceId, async (tx) => {
        // A combined window can exceed the live Instance bound even if each Channel fits.
        const windows = await loadChannelInstanceRecords(tx, spaceId, ids).catch((error) => {
          if (ids.length > 1 && error instanceof ActiveInstanceLimitError) return undefined;
          throw error;
        });
        for (const id of ids) {
          const records = windows ?? await loadChannelInstanceRecords(tx, spaceId, [id]).catch(() => undefined);
          const instanceRecords = records?.get(id);
          if (!instanceRecords) continue;
          const audience = await liveChannelAudience(tx, spaceId, id).catch(() => undefined);
          // Resting wakes still need reader evidence when live owners are unavailable.
          const recipientUserIds = audience?.recipientUserIds ?? await liveRecipientUserIds(tx, spaceId, id).catch(() => undefined);
          if (recipientUserIds) {
            targets.set(id, { recipientUserIds, instanceRecords, instanceOwnerUserIds: audience?.instanceOwnerUserIds ?? [] });
          }
        }
      }).catch(() => undefined)));
    return targets;
  }
}

export function readMessagePageEditTargets(
  database: AuthorityDatabase,
  requestId: string,
  channelIds: readonly string[],
  ownsRequestSession = false,
): Promise<Map<string, ChannelLiveAudience & { instanceRecords: AgentInstanceRecord[] }>> {
  return new PageEditTargetsRunner(database, ownsRequestSession).read(requestId, channelIds);
}
