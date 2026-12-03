import { channelBlockSessionId } from "./page-session-id";
import type { Env } from "./types";

/**
 * Helpers for addressing a Channel block's on-demand per-block Y.Doc DO
 * (hosted inside the existing `RELAY_PAGE_SESSION` namespace under a disjoint
 * `channel-block\0<channelId>\0<blockId>` key — zero DO migration needed).
 */

export function channelBlockSessionStub(
  env: Env,
  channelId: string,
  blockId: string,
): DurableObjectStub | null {
  const namespace = env.RELAY_PAGE_SESSION;
  if (!namespace) return null;
  return namespace.get(namespace.idFromName(channelBlockSessionId(channelId, blockId)));
}

async function postChannelBlockInternal(
  env: Env,
  channelId: string,
  blockId: string,
  path: string,
  payload: Record<string, unknown>,
): Promise<void> {
  const stub = channelBlockSessionStub(env, channelId, blockId);
  if (!stub) return;
  await stub
    .fetch(
      new Request(`https://page-session${path}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      }),
    )
    .catch(() => {
      /* best-effort live CRDT notification; PostgreSQL remains authoritative */
    });
}

/**
 * Best-effort sync of an external edit (e.g. Agent `PATCH /messages/:id` or
 * non-Yjs HTTP edit) back into a live per-block `Y.Doc` session so human
 * keystrokes and Agent edits merge without LWW overwrites.
 */
export function syncLiveChannelBlockEdit(
  env: Env,
  input: {
    channelId: string;
    blockId: string;
    entityVersion: number;
    body: string;
    authorLabel: string;
    authorId?: string;
  },
): Promise<void> {
  return postChannelBlockInternal(
    env,
    input.channelId,
    input.blockId,
    "/internal/channel-block/sync",
    input,
  );
}

/** Best-effort close of an active per-block Y.Doc session when its block is recalled or deleted. */
export function closeLiveChannelBlockSession(
  env: Env,
  input: {
    channelId: string;
    blockId: string;
    reason: "recalled" | "deleted";
  },
): Promise<void> {
  return postChannelBlockInternal(
    env,
    input.channelId,
    input.blockId,
    "/internal/channel-block/close",
    input,
  );
}
