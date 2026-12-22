import type { QueryResultRow } from "pg";
import type { DatabaseTransaction } from "./contracts.js";
import { agentInstanceRegistrationJoinSql } from "./message-control-shared.js";
import { compact, optStr, optTrimmed } from "./row-codec.js";

/**
 * A recall or delete erases the whole payload bundle, and the sender snapshot
 * travels inside it, so a tombstone keeps only its stable author id. History
 * would then name the author by that raw id. Resolve the current Space name
 * for those rows from the same shard, exactly as a send-time snapshot would:
 * a Human by their Space member name, an Agent Instance as `<name>:<ordinal>`.
 * Unresolved authors keep the id; nothing here widens what a reader can see.
 */
export async function hydrateTombstoneSenders(
  transaction: DatabaseTransaction,
  spaceId: string,
  rows: Array<{
    author_kind: string; author_id: string; payload_bundle_base64: string | null;
    tombstone_sender?: Record<string, unknown>;
  }>,
): Promise<void> {
  const tombstones = rows.filter((row) => row.payload_bundle_base64 === null &&
    (row.author_kind === "user" || row.author_kind === "agent"));
  if (tombstones.length === 0) return;
  const ids = (kind: string) => [...new Set(tombstones
    .filter((row) => row.author_kind === kind).map((row) => row.author_id))];
  const userIds = ids("user");
  const instanceIds = ids("agent");
  const found = await transaction.query<QueryResultRow>({
    name: "message_history_tombstone_senders_v2",
    text: `SELECT 'user' AS author_kind, m.user_id AS author_id, m.display_name AS label,
          profile.image AS avatar_url, NULL::text AS agent_name, NULL::bigint AS channel_instance_id
        FROM data.space_members m LEFT JOIN control.auth_users profile ON profile.id=m.user_id
        WHERE m.space_id=$1 AND m.user_id=ANY($2::text[])
      UNION ALL
      SELECT 'agent', instance.instance_id,
          registration.display_name||':'||instance.channel_instance_id::text,
          NULL::text, registration.display_name, instance.channel_instance_id
        FROM data.instances instance
        ${agentInstanceRegistrationJoinSql("instance", "binding", "registration")}
        WHERE binding.space_id=$1 AND instance.instance_id=ANY($3::text[])`,
    values: [spaceId, userIds, instanceIds],
    maxRows: userIds.length + instanceIds.length,
  });
  const byAuthor = new Map(found.flatMap((row) => {
    const label = optTrimmed(row.label);
    if (!label) return [];
    const sender = row.author_kind === "agent"
      ? {
          label, name: row.agent_name ?? label, agentName: row.agent_name,
          instanceId: row.author_id, channelInstanceId: String(row.channel_instance_id), instanceLabel: label,
        }
      : compact({ label, name: row.agent_name ?? label, userId: row.author_id, avatarUrl: optStr(row.avatar_url) });
    return [[`${row.author_kind}:${row.author_id}`, sender] as const];
  }));
  for (const row of tombstones) {
    const sender = byAuthor.get(`${row.author_kind}:${row.author_id}`);
    if (sender) row.tombstone_sender = sender;
  }
}
