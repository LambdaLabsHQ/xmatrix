import type { QueryResultRow } from "pg";
import { CHANNEL_ACTIVITY_MESSAGE_KIND, CHANNEL_QUIET_MESSAGE_KIND } from "@xmatrix/protocol";
import { validateActiveMessagePlacement } from "#mbt/content_and_mutations";
import { channelCapabilityCte, requireAuthorizedChannel } from "./channel-capability-policy.js";
import { commandFields } from "./command-fields.js";
import type { AuthorityDatabase } from "./contracts.js";
import { MessageAuthorityError } from "./message-authority-error.js";
import type { MessageOutlineCandidate, MessageOutlineCandidatesInput } from "./message-control-shared.js";
import { PostgresSpacePlacementDirectory, type SpacePlacement } from "./placement.js";

const MAX_OUTLINE_CANDIDATE_SCAN = 2_000;
const { text: bounded } = commandFields((field) =>
  new MessageAuthorityError("invalid_command", 400, `${field} is invalid`),
);
const capabilityError = (failure: { code: "channel_not_found"; status: 404; message: string }) =>
  new MessageAuthorityError(failure.code, failure.status, failure.message);

function resolveActivePlacement(spaceId: string, placement: SpacePlacement): SpacePlacement {
  const res = validateActiveMessagePlacement(spaceId, placement.spaceId, placement.state, placement.shardId ?? undefined);
  if (!res.ok) throw new MessageAuthorityError(res.code, res.status, res.message, res.retryable ?? false);
  return placement;
}

async function readOutlineInSession(
  database: AuthorityDatabase,
  input: MessageOutlineCandidatesInput,
): Promise<MessageOutlineCandidate[]> {
  if (input.principal.kind !== "user" && input.principal.kind !== "agent") {
    throw new MessageAuthorityError("invalid_principal", 400, "principal is invalid");
  }
  const requestId = bounded(input.requestId, "requestId", 200);
  const spaceId = bounded(input.spaceId, "spaceId");
  const channelId = bounded(input.channelId, "channelId");
  const principalId = bounded(input.principal.id, "principal.id");
  const limit = Math.min(input.limit ?? MAX_OUTLINE_CANDIDATE_SCAN, MAX_OUTLINE_CANDIDATE_SCAN);
  if (!Number.isSafeInteger(limit) || limit < 1) {
    throw new MessageAuthorityError("invalid_request", 400, "Outline limit is invalid");
  }
  const placement = input.resolvedPlacement
    ? resolveActivePlacement(spaceId, input.resolvedPlacement)
    : resolveActivePlacement(spaceId, await new PostgresSpacePlacementDirectory(database).resolve({
        requestId, operation: "message.outline",
      }, spaceId));
  const effPos = `(COALESCE(position, lpad(timeline_sequence::text, 19, '0')) COLLATE "C")`;
  const rows = await database.transaction({
    requestId,
    operation: "message.outline",
    statement: "single_read",
    placement: { spaceId, shardId: placement.shardId!, placementEpoch: placement.placementEpoch },
  }, (tx) => tx.query<QueryResultRow>({
    name: "message_outline_candidates_v2",
    text: `WITH outline_input AS (
        SELECT $1::text AS space_id, $2::text AS channel_id, $3::text AS principal_kind, $4::text AS principal_id
      ), ${channelCapabilityCte({ capability: "message_content_read", inputCte: "outline_input" })},
      outline_meta AS MATERIALIZED (
        SELECT COALESCE(granted.authorized, FALSE) AS outline_authorized FROM (SELECT 1) one LEFT JOIN authorized_channel granted ON TRUE
      ),
      outline_rows AS MATERIALIZED (
        SELECT message_id, timeline_sequence, position, author_kind, message_kind, payload_bundle_base64, legacy_body
        FROM data.messages WHERE EXISTS (SELECT 1 FROM authorized_channel) AND space_id = $1 AND channel_id = $2
          AND deleted_at IS NULL AND recalled_at IS NULL AND author_kind <> 'system'
          AND message_kind NOT IN ('${CHANNEL_ACTIVITY_MESSAGE_KIND}', '${CHANNEL_QUIET_MESSAGE_KIND}', 'event')
        ORDER BY ${effPos} ASC, (message_id COLLATE "C") ASC LIMIT $5
      )
      SELECT meta.outline_authorized, r.message_id, r.timeline_sequence, r.position, r.author_kind, r.message_kind, r.payload_bundle_base64, r.legacy_body
      FROM outline_meta meta LEFT JOIN outline_rows r ON meta.outline_authorized
      ORDER BY (COALESCE(r.position, lpad(r.timeline_sequence::text, 19, '0')) COLLATE "C") ASC, (r.message_id COLLATE "C") ASC`,
    values: [spaceId, channelId, input.principal.kind, principalId, limit],
    maxRows: limit + 1,
  }));
  requireAuthorizedChannel(rows[0]?.outline_authorized, capabilityError);
  return rows.flatMap((r) => r.message_id == null ? [] : [{
    messageId: String(r.message_id),
    timelineSequence: Number(r.timeline_sequence),
    position: typeof r.position === "string" && r.position.length > 0 ? r.position : null,
    authorKind: String(r.author_kind),
    messageKind: String(r.message_kind),
    payloadBundleBase64: typeof r.payload_bundle_base64 === "string" ? r.payload_bundle_base64 : null,
    legacyBody: typeof r.legacy_body === "string" ? r.legacy_body : null,
  }]);
}

export async function readChannelOutlineCandidates(
  database: AuthorityDatabase,
  input: MessageOutlineCandidatesInput,
  ownsRequestSession = false,
): Promise<MessageOutlineCandidate[]> {
  if (ownsRequestSession) return readOutlineInSession(database, input);
  const session = database.openSession();
  try {
    return await readOutlineInSession(session, input);
  } finally {
    await session.close();
  }
}
