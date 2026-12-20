import { MessageAuthorityError, PostgresMessageRepository } from "@xmatrix/db";
import { effectiveBlockPosition, sha256Hex, type ChannelDocumentCommentUpdateRequest } from "@xmatrix/protocol";
import type { StorageChunkInput } from "./channel-document-adapter";
import { resolveInlineCommentThread } from "./channel-inline-comments";
import { MAX_DOCUMENT_WINDOW_CHUNKS, type HistoryPayload } from "./channel-document-window";
import { channelMessageHistory, deliverDocumentPatchBatchSideEffects } from "./channel-messages";
import type { DocumentWriteActor } from "./document-transactions";
import {
  postgresCachedMessageRoute,
  postgresPrepareAndCommitDocumentPatchInTx,
  withPostgresMessageRequestScope,
} from "./postgres-message-authority";
import { dispatchProductMessageTombstonePostCommit } from "./product-message-post-commit";
import type { Env } from "./types";

// A reply is an independent block. Recalling just the root would expose its
// replies as ordinary prose. Resolve membership on the server, then recall
// the confirmed set under one revision lock, including per-block write checks.
export async function deleteInlineComment(env: Env, input: {
  channelId: string;
  commentId: string;
  commandId: string;
  actor: DocumentWriteActor;
  before: readonly StorageChunkInput[];
  revision?: number;
  entries: Extract<ChannelDocumentCommentUpdateRequest, { source: "message" }>["entries"];
}) {
  const { channelId, commentId, commandId, actor: { principal }, entries, before, revision } = input;
  const read = { channelId, principal, order: "position" as const, limit: MAX_DOCUMENT_WINDOW_CHUNKS };
  const root = before.at(-1);
  if (!root || root.messageId !== commentId || root.recalledAt) {
    throw new MessageAuthorityError("comment_not_found", 404, "Comment not found");
  }
  const position = effectiveBlockPosition(root);
  const changed = () => new MessageAuthorityError("revision_conflict", 409, "Comment changed. Refresh and retry.");
  if (!position || revision === undefined) throw changed();
  const after: HistoryPayload = await channelMessageHistory(env, {
    ...read, afterPosition: position, afterMessageId: commentId,
  });
  if (after.contentAuthority?.contentRevision !== revision) throw changed();
  const rows = [...before, ...(after.messages ?? [])];
  const thread = resolveInlineCommentThread(rows, commentId);
  if (!thread.ok || thread.root.messageId !== commentId) throw changed();
  const ids = [commentId, ...thread.replies.map(reply => reply.messageId)];
  const expected = new Map(entries.map(entry => [entry.id, entry.version]));
  if (entries[0]?.id !== commentId || ids.length !== entries.length || ids.includes(thread.parsed.targetMessageId)
    || ids.some(id => !expected.has(id))) throw changed();

  return withPostgresMessageRequestScope(env, async scope => {
    const db = scope.recoveryDatabase;
    const requestId = crypto.randomUUID();
    const { placement } = await postgresCachedMessageRoute(env, channelId, requestId, { database: db });
    const requestDigest = await sha256Hex(JSON.stringify({ channelId, commentId, principal, entries }));
    const result = await db.transaction({ requestId, operation: "document.transaction", placement }, tx =>
      postgresPrepareAndCommitDocumentPatchInTx(env, tx, {
        requestId, commandId, requestDigest, spaceId: placement.spaceId, channelId, actor: principal,
        messages: new PostgresMessageRepository(db),
      }, {
        channelId, principal, expectedContentRevision: revision, forceRecordBlockRevision: true,
        operations: ids.map(chunkId => ({ kind: "recall", chunkId, expectedEntityVersion: expected.get(chunkId) })),
      }));
    if (!result.reused) {
      await deliverDocumentPatchBatchSideEffects(env, channelId, result, principal, scope);
      await Promise.all(ids.map(messageId => dispatchProductMessageTombstonePostCommit({
        env, channelId, messageId, actorUserId: principal.id,
        ...(typeof result.committedAt === "string" ? { committedAt: result.committedAt } : {}),
      }).catch(() => undefined)));
    }
    return { ok: true, removed: true };
  });
}
