import { firstMessageSummonId, readDueFirstMessageSummons, type AuthorityDatabase, type PendingFirstMessageSummon } from "@xmatrix/db";

import { postgresMessageExists, postgresReadCollaborativeChannelBlock } from "./postgres-message-authority";
import { startNewConversation, summonFirstMessageHarness } from "./product-message-post-commit";
import { readFirstMessageBody } from "./registration-launch-dispatch";
import type { Env } from "./types";

interface FirstMessageSummonPorts {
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
      await finish(env, channelId, pending, ports);
    } catch (error) {
      console.warn("First message summon could not be finished", { channelId, messageId: pending.messageId,
        error: error instanceof Error ? error.message : String(error) });
    }
  }
}

async function finish(env: Env, channelId: string, pending: PendingFirstMessageSummon, ports: FirstMessageSummonPorts) {
  if (pending.harness) {
    // The decision stores only the harness. If the request committed its
    // summon before it died, replay the same declaration (machine, model,
    // effort and workspace included) through the original idempotency check.
    const messageId = firstMessageSummonId(pending.messageId);
    const principal = { kind: "user" as const, id: pending.authorUserId };
    // Existence includes tombstones. Only a never-written summon can
    // fall back to the bare harness. Never reinterpret an edited block.
    const written = await ports.exists(env, { channelId, messageId, principal });
    const committed = written ? await ports.readSummon(env, { channelId, blockId: messageId, principal }) : undefined;
    if (committed && committed.entityVersion !== 1) return;
    await ports.summon({ env, channelId, messageId: pending.messageId, actorUserId: pending.authorUserId,
      harness: pending.harness, ...(committed ? { declaration: committed.body } : {}) });
    return;
  }
  const source = await ports.readBody(env, { channelId, messageId: pending.messageId, authorUserId: pending.authorUserId });
  if (!source) return;
  await ports.start({ env, channelId, messageId: pending.messageId, body: source.body,
    actorUserId: pending.authorUserId, senderKind: source.authorKind });
}
