import { ControlError, expireOfflinePreview, reserveOfflinePreview, firstMessageSummonId, readDueFirstMessageSummons, type AuthorityDatabase, type PendingFirstMessageSummon } from "@xmatrix/db";

import { postgresMessageExists, postgresReadCollaborativeChannelBlock } from "./postgres-message-authority";
import { publishLaunchRejectionNotices, startNewConversation, summonFirstMessageHarness } from "./product-message-post-commit";
import { readFirstMessageBody } from "./registration-launch-dispatch";
import type { Env } from "./types";

interface FirstMessageSummonPorts {
  rejected?: typeof publishLaunchRejectionNotices;
  summon: typeof summonFirstMessageHarness;
  start: typeof startNewConversation;
  readBody: typeof readFirstMessageBody;
  exists: typeof postgresMessageExists;
  readSummon: typeof postgresReadCollaborativeChannelBlock;
}

const PORTS: FirstMessageSummonPorts = { summon: summonFirstMessageHarness, start: startNewConversation,
  readBody: readFirstMessageBody, exists: postgresMessageExists, readSummon: postgresReadCollaborativeChannelBlock };

/**
 * Finish the first messages of this Channel whose summon no request finished.
 * The request that sent one runs its decision and summon in a background
 * budget that can end first, and then nothing else would. A decided harness
 * is summoned; an undecided message is decided again (the decision is written
 * once, so this never starts a second Agent) and then summoned. Every step is
 * idempotent by the first message's id; a summon that dispatched is marked,
 * and one that fails stays due for the next pass.
 */
export async function reconcileFirstMessageSummons(env: Env, database: AuthorityDatabase, channelId: string,
  ports: FirstMessageSummonPorts = PORTS): Promise<void> {
  const due = await database.transaction({ requestId: `first-message-summon:${channelId}`.slice(0, 200),
    operation: "first-message-summon.due" }, tx => readDueFirstMessageSummons(tx, channelId));
  for (const pending of due) {
    try {
      await finish(env, database, channelId, pending, ports);
    } catch (error) {
      console.warn("Opening block summon could not be finished", { channelId, messageId: pending.messageId,
        error: error instanceof Error ? error.message : String(error) });
    }
  }
}

async function finish(env: Env, database: AuthorityDatabase, channelId: string, pending: PendingFirstMessageSummon, ports: FirstMessageSummonPorts) {
  if (pending.harness) {
    // Retain the exact selection even if the worker died before append.
    // A committed block is authoritative, including older declarations.
    const messageId = firstMessageSummonId(pending.messageId);
    const principal = { kind: "user" as const, id: pending.authorUserId };
    // Existence includes tombstones. Only a never-written summon can
    // fall back to the bare harness. Never reinterpret an edited block.
    const written = await ports.exists(env, { channelId, messageId, principal });
    const committed = written ? await ports.readSummon(env, { channelId, blockId: messageId, principal }) : undefined;
    if (written && (!committed || committed.entityVersion !== 1)) return;
    const declaration = committed?.body ?? pending.declaration;
    await ports.summon({ env, channelId, messageId: pending.messageId, actorUserId: pending.authorUserId,
      harness: pending.harness, ...(declaration ? { declaration } : {}) });
    return;
  }
  if (pending.preview) {
    const { inputVersion, expired } = pending.preview;
    const reserved = await database.transaction({ requestId: `preview:${pending.messageId}`.slice(0, 200),
      operation: "first-message-summon.reserve" }, tx => reserveOfflinePreview(tx, channelId, pending.messageId, inputVersion, expired));
    if (!reserved) return;
  }
  const source = await ports.readBody(env, { channelId, messageId: pending.messageId, authorUserId: pending.authorUserId,
    ...(pending.preview ? { sequence: pending.preview.sequence } : {}) }).catch(error => {
    // An inaccessible source must not keep an alarm alive forever or
    // publish a notice on behalf of a principal who can no longer read it.
    if (pending.preview?.expired && error instanceof ControlError && [403, 404].includes(error.status)) return undefined;
    throw error;
  });
  if (pending.preview?.expired) {
    // The cutoff also fences a concurrent preview at the claim. Publish with
    // the same receipt identity on recovery if the acknowledgement was lost.
    if (source) await (ports.rejected ?? publishLaunchRejectionNotices)({ env, channelId, messageId: pending.messageId,
      body: source.body, senderKind: source.authorKind, actorUserId: pending.authorUserId },
      [{ code: "registration_daemon_offline", offline: pending.preview.offline }]);
    const { inputVersion } = pending.preview;
    await database.transaction({ requestId: `expire:${pending.messageId}`.slice(0, 200),
      operation: "first-message-summon.expire" }, tx => expireOfflinePreview(tx, channelId, pending.messageId, inputVersion));
    return;
  }
  if (!source) return;
  await ports.start({ env, channelId, messageId: pending.messageId, body: source.body,
    actorUserId: pending.authorUserId, senderKind: source.authorKind,
    ...(pending.preview ? { inputVersion: pending.preview.inputVersion } : {}) });
}
