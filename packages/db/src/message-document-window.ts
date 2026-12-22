import { requireAuthorizedChannel } from "./channel-capability-policy.js";
import type { AuthorityDatabase } from "./contracts.js";
import { MessageAuthorityError } from "./message-authority-error.js";
import type { MessagePrincipal } from "./message-control.js";
import { channelCapabilityInputCte, effPosSql, isoWith, runInSpaceTransaction } from "./message-control-shared.js";
import { MESSAGE_ROW_SELECT_COLUMNS_ALIASED, serializeMessageRow, type MessageRow } from "./message-row.js";
import type { SpacePlacement } from "./placement.js";

const formatIso = isoWith("corrupt_message_timestamp", "Invalid document timestamp");

const position = effPosSql("m");
const liveChannelMsg = `m.space_id = $1 AND m.channel_id = $2 AND m.container_kind = 'channel'
  AND m.deleted_at IS NULL AND m.recalled_at IS NULL`;
const visible = `${liveChannelMsg} AND m.author_kind <> 'system' AND m.message_id NOT LIKE 'xmatrix-summon:%'`;
const key = `(${position}, m.message_id COLLATE "C")`;
const sourceKey = `(src.pos, src.message_id COLLATE "C")`;
const candidates = (predicate: string, direction: "ASC" | "DESC", limit: number) =>
  `(SELECT m.message_id FROM data.messages m WHERE ${visible} AND ${predicate}
    ORDER BY ${position} ${direction}, m.message_id COLLATE "C" ${direction} LIMIT ${limit})`;

/**
 * One fenced positional read for a batch of edits, including sources whose
 * sequence is far outside the replay page. Bound each index scan separately so
 * a long group cannot hide the next top-level passage or this reader's work.
 */
export async function readChannelDocumentWindows(database: AuthorityDatabase, input: {
  requestId: string;
  spaceId: string;
  channelId: string;
  principal: MessagePrincipal;
  messageIds: readonly string[];
  resolvedPlacement: SpacePlacement;
}): Promise<Map<string, Record<string, unknown>[]>> {
  const { requestId, spaceId, channelId, principal, resolvedPlacement, messageIds } = input;
  if (messageIds.length > 8 || messageIds.some(id => !id.trim() || id.length > 300)) {
    throw new MessageAuthorityError("invalid_request", 400, "Invalid document window");
  }
  const rows = await runInSpaceTransaction(database, {
    requestId, operation: "message.document-window", spaceId, resolvedPlacement, singleRead: true,
  }, tx => tx.query<MessageRow & { authorized: boolean; source_id: string }>({
    name: "message_document_window_v2",
    text: `WITH ${channelCapabilityInputCte("window_input", "$1", "$2", "$3", "$4")},
      sources AS MATERIALIZED (
        SELECT m.message_id, ${position} AS pos, COALESCE(m.parent_message_id, m.message_id) AS root_id
        FROM data.messages m WHERE EXISTS (SELECT 1 FROM authorized_channel)
          AND ${visible} AND m.message_id = ANY($5::text[])
      ), selected AS (
        SELECT src.message_id AS source_id, nearby.message_id
        FROM sources src CROSS JOIN LATERAL (
          SELECT src.message_id
          UNION SELECT src.root_id
          UNION ${candidates(`${key} < ${sourceKey}`, "DESC", 3)}
          UNION ${candidates(`m.parent_message_id = src.root_id AND ${key} < ${sourceKey}`, "DESC", 24)}
          UNION ${candidates(`${key} > ${sourceKey}`, "ASC", 80)}
          UNION (
            SELECT m.message_id FROM data.messages m
            WHERE ${liveChannelMsg} AND m.message_id = 'xmatrix-summon:' || src.message_id LIMIT 1
          )
        ) nearby
      )
      SELECT a.authorized, s.source_id, ${MESSAGE_ROW_SELECT_COLUMNS_ALIASED}
      FROM (SELECT EXISTS (SELECT 1 FROM authorized_channel) AS authorized) a
      LEFT JOIN selected s ON a.authorized
      LEFT JOIN data.messages m ON ${liveChannelMsg} AND m.message_id = s.message_id
      ORDER BY s.source_id, ${position}, m.message_id COLLATE "C"`,
    values: [spaceId, channelId, principal.kind, principal.id, messageIds],
    maxRows: Math.max(1, messageIds.length * 110),
  }));
  requireAuthorizedChannel(rows[0]?.authorized,
    () => new MessageAuthorityError("forbidden", 403, "Channel message read is not authorized"));
  const windows = new Map<string, Record<string, unknown>[]>();
  for (const row of rows) {
    if (!row.message_id) continue;
    (windows.get(row.source_id) ?? (windows.set(row.source_id, []), windows.get(row.source_id)!))
      .push(serializeMessageRow(row, formatIso));
  }
  return windows;
}
