import type { QueryResultRow } from "pg";
import {
  digestCanonicalCloneCborV1,
  type SerializedMessageAsk,
} from "@xmatrix/protocol";
import { RegistrationAccessError } from "./agent-registration-errors.js";
import { requireChannelCapability } from "./channel-capability-policy.js";
import type { DatabasePlacementContext } from "./context.js";
import type { AuthorityDatabase, DatabaseTransaction } from "./contracts.js";
import { runControlCommand } from "./control-command.js";
import { ControlError } from "./control-error.js";
import { requireRoutableHarness } from "./first-message-launch-choice.js";
import {
  MESSAGE_ASK_LIVE_SQL,
  MESSAGE_ASK_OTHER_STARTUP_SQL,
  MESSAGE_ASK_RECEIVER_SQL,
  messageAsksSelectSql,
  recordMessageAskAtAppend,
  serializeMessageAsk,
} from "./message-ask-sql.js";

export { recordMessageAskAtAppend };

export class PostgresMessageAskRepository {
  constructor(private readonly database: AuthorityDatabase, private readonly placement: DatabasePlacementContext) {}

  private transaction<T>(requestId: string, operation: string, channelId: string, actorUserId: string,
    callback: (tx: DatabaseTransaction) => Promise<T>) {
    return runControlCommand(
      this.database,
      { context: { requestId, operation, placement: this.placement }, retry: false },
      async (tx) => {
        await requireChannelCapability(tx, { spaceId: this.placement.spaceId, channelId,
          principal: { kind: "user", id: actorUserId }, capability: "runtime_new_work",
          error: failure => new RegistrationAccessError(failure.code, failure.status) });
        return callback(tx);
      },
    );
  }

  /** An explicit Human selection claims the SAME per-message decision as Jev.
   * The Channel lock, source lock and unique decision serialize edits, grant
   * changes, two devices, and a delayed first-message reader. */
  async claim(input: { requestId: string; channelId: string; messageId: string; actorUserId: string;
    body: string; harness: string }): Promise<void> {
    if (!/^[a-z0-9][a-z0-9._-]{0,63}$/u.test(input.harness)) throw new RegistrationAccessError("invalid_launch_choice", 400);
    const hash = await digestCanonicalCloneCborV1(input.body);
    await this.transaction(input.requestId, "message-ask.claim", input.channelId, input.actorUserId, async tx => {
      const [source] = await tx.query<QueryResultRow>({ name: "message_ask_claim_source_v4", text: `SELECT ask.input_version
        FROM data.message_asks ask JOIN data.messages m USING (space_id,channel_id,message_id)
        JOIN data.channels c USING (space_id,channel_id)
        WHERE ask.space_id=$1 AND ask.channel_id=$2 AND ask.message_id=$3 AND ask.author_user_id=$4
          AND m.author_id=$4 AND m.body_hash=$5 AND ${MESSAGE_ASK_LIVE_SQL}
          AND NOT (${MESSAGE_ASK_RECEIVER_SQL}) AND NOT (${MESSAGE_ASK_OTHER_STARTUP_SQL}) FOR SHARE OF m`,
      values: [this.placement.spaceId, input.channelId, input.messageId, input.actorUserId, hash], maxRows: 1 });
      // A replay may happen after admission made a receiver. Its exact choice
      // is reconciled below, but a stale/withdrawn source still fails closed.
      if (!source) {
        if (await this.replay(tx, input, hash)) return;
        throw new ControlError("message_ask_unavailable", 409, "This block changed or already has an Agent. Refresh the conversation before choosing again.");
      }
      await requireRoutableHarness(tx, this.placement.spaceId, input.harness);
      await tx.query({ name: "message_ask_choice_open_v1", text: `INSERT INTO data.first_message_launch_choices
        (space_id,channel_id,message_id,author_user_id,deadline_at,created_at,updated_at)
        VALUES ($1,$2,$3,$4,clock_timestamp(),clock_timestamp(),clock_timestamp())
        ON CONFLICT (channel_id,message_id) DO NOTHING`,
      values: [this.placement.spaceId, input.channelId, input.messageId, input.actorUserId], maxRows: 0 });
      await tx.query({ name: "message_ask_choice_claim_v1", text: `UPDATE data.first_message_launch_choices
        SET choice='start',chosen_harness=$5,chosen_by='author',chosen_at=clock_timestamp(),failure_code=NULL,preview_until=NULL,preview_machines=NULL,
          updated_at=clock_timestamp(),source_input_version=$6,source_body_hash=$7
        WHERE space_id=$1 AND channel_id=$2 AND message_id=$3 AND author_user_id=$4 AND choice IS NULL
          AND (failure_code IS NOT NULL OR recommendation IS NULL)`,
      values: [this.placement.spaceId, input.channelId, input.messageId, input.actorUserId, input.harness, source.input_version, hash], maxRows: 0 });
      if (!await this.replay(tx, input, hash)) throw new ControlError("launch_choice_taken", 409, "This block already has a decision. Refresh the conversation to see it.");
    });
  }

  private async replay(tx: DatabaseTransaction, input: { channelId: string; messageId: string; actorUserId: string; harness: string }, hash: string) {
    const rows = await tx.query({ name: "message_ask_choice_replay_v2", text: `SELECT 1 FROM data.first_message_launch_choices choice
      JOIN data.message_asks ask USING (space_id,channel_id,message_id)
      JOIN data.messages m USING (space_id,channel_id,message_id)
      WHERE choice.space_id=$1 AND choice.channel_id=$2 AND choice.message_id=$3 AND choice.author_user_id=$4
        AND choice.choice='start' AND choice.chosen_by='author' AND choice.chosen_harness=$5 AND choice.failure_code IS NULL
        AND m.author_id=$4 AND m.body_hash=$6 AND ${MESSAGE_ASK_LIVE_SQL} FOR SHARE OF m`,
    values: [this.placement.spaceId, input.channelId, input.messageId, input.actorUserId, input.harness, hash], maxRows: 1 });
    return !!rows.length;
  }
}

/**
 * @testonly
 * Caller authorized history. No evidence means unknown. Only the author gets
 * an action, and a later recipient or settled decision removes it.
 */
export async function readMessageAsks(tx: DatabaseTransaction, channelId: string, messageIds: readonly string[], actorUserId: string): Promise<SerializedMessageAsk[]> {
  if (!messageIds.length) return [];
  const rows = await tx.query<QueryResultRow>({
    name: "message_ask_read_v4",
    text: messageAsksSelectSql("$1", "$2", "$3"),
    values: [channelId, messageIds, actorUserId],
    maxRows: 100,
  });
  return rows.map((row) => serializeMessageAsk(channelId, row));
}
