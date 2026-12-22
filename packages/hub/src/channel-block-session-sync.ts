import type {
  BlockStreamMode,
  BlockStreamPlacement,
  MessageSender,
} from "@xmatrix/protocol";
import type {
  ChannelBlockAgentStreamCloseResult,
  ChannelBlockAgentStreamStepResult,
  ChannelBlockSessionPrincipal,
} from "./channel-block-session";
import { channelBlockSessionId, channelDocumentSessionId } from "./page-session-id";
import { relayRuntimeLocationHint } from "./relay-authority-locator";
import { captureServerErrorDiagnostic } from "./server-error-diagnostic";
import type { Env } from "./types";

/**
 * Canonical DO routing scope for a Channel's live tail co-editing window.
 * Keeps all live tail editors on a single DO across tail appends and block
 * deletions (preventing per-hash DO split-brain) and provides a deterministic
 * target for external-sync notifications from REST / CLI / Agent mutations.
 */
export const CHANNEL_DOC_LIVE_SCOPE = "live";

export function channelDocumentSessionStub(
  env: Env,
  channelId: string,
  windowScopeHash: string,
): DurableObjectStub | null {
  if (!env.RELAY_PAGE_SESSION) return null;
  // XMATRIX-HUB-J9/K6/G0: Pin ChannelDocumentDoHost beside PostgreSQL via
  // locationHint and include the hint in the DO name to migrate existing remote sessions.
  const locationHint = relayRuntimeLocationHint(env.XMATRIX_RUNTIME_LOCATION_HINT);
  const baseName = channelDocumentSessionId(channelId, windowScopeHash);
  const objectName = locationHint ? `${baseName}@${locationHint}` : baseName;
  const id = env.RELAY_PAGE_SESSION.idFromName(objectName);
  return locationHint ? env.RELAY_PAGE_SESSION.get(id, { locationHint }) : env.RELAY_PAGE_SESSION.get(id);
}

/**
 * Notifies a Channel's live document co-editing DO (`CHANNEL_DOC_LIVE_SCOPE`)
 * that PG content changed externally (REST, Agent, CLI, or ChannelBlockSession).
 * Short-circuits with 0 PG reads inside the DO when no editors are attached.
 */
export async function notifyLiveChannelDocumentSessionExternalSync(
  env: Env,
  channelId: string,
  authorLabel = "external",
): Promise<void> {
  const stub = channelDocumentSessionStub(env, channelId, CHANNEL_DOC_LIVE_SCOPE);
  if (!stub) return;
  await stub.fetch(new Request("https://page-session/internal/channel-doc/external-sync", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ channelId, authorLabel, reload: true }),
  })).catch(() => undefined);
}

const PURGE_DO_BATCH_SIZE = 16;

async function purgeSessionStubs(stubs: readonly DurableObjectStub[]): Promise<void> {
  for (let i = 0; i < stubs.length; i += PURGE_DO_BATCH_SIZE) {
    const slice = stubs.slice(i, i + PURGE_DO_BATCH_SIZE);
    await Promise.allSettled(slice.map((stub) =>
      stub.fetch(new Request("https://page-session/internal/purge", { method: "POST" }))));
  }
}

/**
 * Purges persisted Durable Object storage for a deleted Channel's live document
 * session and any live-edited block sessions (best-effort).
 */
export async function purgeLiveChannelDocumentSessions(
  env: Pick<Env, "RELAY_PAGE_SESSION" | "XMATRIX_RUNTIME_LOCATION_HINT">,
  channelId: string,
  blockIds: readonly string[],
): Promise<void> {
  const stubs: DurableObjectStub[] = [];
  const docStub = channelDocumentSessionStub(env as Env, channelId, CHANNEL_DOC_LIVE_SCOPE);
  if (docStub) stubs.push(docStub);
  for (const blockId of blockIds) {
    const blockStub = channelBlockSessionStub(env as Env, channelId, blockId);
    if (blockStub) stubs.push(blockStub);
  }
  await purgeSessionStubs(stubs);
}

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
  const locationHint = relayRuntimeLocationHint(env.XMATRIX_RUNTIME_LOCATION_HINT);
  const id = namespace.idFromName(channelBlockSessionId(channelId, blockId));
  return locationHint ? namespace.get(id, { locationHint }) : namespace.get(id);
}

function channelBlockJsonRequest(path: string, payload: Record<string, unknown>): Request {
  return new Request(`https://page-session${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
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
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await stub.fetch(channelBlockJsonRequest(path, payload));
      if (response.ok) return;
      lastError = new Error(`channel block internal ${path} returned ${response.status}`);
      if (response.status < 500 && response.status !== 408 && response.status !== 429) break;
    } catch (error) {
      lastError = error;
    }
  }
  captureServerErrorDiagnostic("channel_block.internal_sync", lastError, {
    channelId,
    blockId,
    path,
  });
}

/**
 * Single-writer routing for external edits (`PATCH /messages/:id` from Agents,
 * CLI, or Web attachment/reference commits) when live Yjs editors are currently
 * connected to the block's DO. Returns `{ handled: true, receipt }` when the DO
 * serialized and committed the edit, or `{ handled: false }` when no live
 * editors are attached.
 */
export async function submitLiveChannelBlockExternalEdit(
  env: Env,
  input: {
    channelId: string;
    blockId: string;
    authorLabel: string;
    authorId?: string;
    command: Record<string, unknown>;
  },
): Promise<
  | { handled: false }
  | { handled: true; receipt: Record<string, unknown> }
  | { handled: true; error: { status: number; code: string; message: string; retryable?: boolean; detail?: unknown; details?: Record<string, unknown> } }
> {
  const stub = channelBlockSessionStub(env, input.channelId, input.blockId);
  if (!stub) return { handled: false };
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await stub.fetch(
        new Request("https://page-session/internal/channel-block/submit-edit", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(input),
        }),
      );
      if (!response.ok) {
        lastError = new Error(`channel block submit-edit returned ${response.status}`);
        if (response.status >= 500 || response.status === 408 || response.status === 429) continue;
        break;
      }
      const json = await response.json<{
        handled?: boolean;
        receipt?: Record<string, unknown>;
        error?: { status: number; code: string; message: string; retryable?: boolean; detail?: unknown; details?: Record<string, unknown> };
      }>().catch(() => null);
      if (!json || json.handled !== true) return { handled: false };
      if (json.error) return { handled: true, error: json.error };
      if (json.receipt) return { handled: true, receipt: json.receipt };
      return { handled: false };
    } catch (error) {
      lastError = error;
    }
  }
  if (lastError !== undefined) {
    captureServerErrorDiagnostic("channel_block.submit_edit", lastError, {
      channelId: input.channelId,
      blockId: input.blockId,
    });
  }
  return { handled: false };
}

/**
 * Best-effort sync of an external edit (e.g. Agent `PATCH /messages/:id` or
 * non-Yjs HTTP edit) back into a live/persisted per-block `Y.Doc` session so
 * CRDT ancestry stays continuous across hibernation.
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
    hasAttachments?: boolean;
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

/** Syncs non-body authoritative block metadata (e.g. attachment add/remove) into any live/persisted block DO. */
export function syncLiveChannelBlockMeta(
  env: Env,
  input: {
    channelId: string;
    blockId: string;
    entityVersion?: number;
    hasAttachments?: boolean;
  },
): Promise<void> {
  return postChannelBlockInternal(
    env,
    input.channelId,
    input.blockId,
    "/internal/channel-block/sync-meta",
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

export type LiveChannelBlockStreamStepResponse = ChannelBlockAgentStreamStepResult;
export type LiveChannelBlockStreamCloseResponse = ChannelBlockAgentStreamCloseResult;

async function callChannelBlockStream<T extends { readonly ok: boolean }>(
  env: Env,
  channelId: string,
  blockId: string,
  path: string,
  payload: Record<string, unknown>,
): Promise<T> {
  const stub = channelBlockSessionStub(env, channelId, blockId);
  if (!stub) {
    return { ok: false, code: "channel_block_session_unavailable", error: "Live block session DO is unavailable" } as unknown as T;
  }
  try {
    const response = await stub.fetch(channelBlockJsonRequest(path, payload));
    const json = await response.json<T>().catch(() => null);
    if (!json || typeof json.ok !== "boolean") {
      return { ok: false, code: "invalid_do_response", error: `Unexpected DO response (${response.status})` } as unknown as T;
    }
    return json;
  } catch (error) {
    return {
      ok: false,
      code: "do_request_failed",
      error: error instanceof Error ? error.message : "Failed to reach block session DO",
    } as unknown as T;
  }
}

export function openLiveChannelBlockStream(
  env: Env,
  input: {
    channelId: string;
    blockId: string;
    ownerId: string;
    authorLabel: string;
    mode: BlockStreamMode;
    initialText?: string;
    baseBody?: string;
    expectedEntityVersion?: number;
    placement?: BlockStreamPlacement;
    from?: MessageSender;
    since?: number;
    minLiveRev?: number;
    initialSeq?: number;
    principal?: ChannelBlockSessionPrincipal;
  },
): Promise<LiveChannelBlockStreamStepResponse> {
  return callChannelBlockStream<LiveChannelBlockStreamStepResponse>(
    env,
    input.channelId,
    input.blockId,
    "/internal/channel-block/stream-open",
    input,
  );
}

export function deltaLiveChannelBlockStream(
  env: Env,
  input: {
    channelId: string;
    blockId: string;
    ownerId: string;
    seq: number;
    append: string;
  },
): Promise<LiveChannelBlockStreamStepResponse> {
  return callChannelBlockStream<LiveChannelBlockStreamStepResponse>(
    env,
    input.channelId,
    input.blockId,
    "/internal/channel-block/stream-delta",
    input,
  );
}

export function closeLiveChannelBlockStream(
  env: Env,
  input: {
    channelId: string;
    blockId: string;
    ownerId: string;
    finalBody?: string;
    actorUserId?: string;
    senderInstanceId?: string;
    senderRunId?: string;
    fallbackSender?: Record<string, unknown>;
    createCommand?: Record<string, unknown>;
    editCommand?: Record<string, unknown>;
  },
): Promise<LiveChannelBlockStreamCloseResponse> {
  return callChannelBlockStream<LiveChannelBlockStreamCloseResponse>(
    env,
    input.channelId,
    input.blockId,
    "/internal/channel-block/stream-close",
    input,
  );
}

export function abortLiveChannelBlockStream(
  env: Env,
  input: {
    channelId: string;
    blockId: string;
    ownerId: string;
  },
): Promise<LiveChannelBlockStreamStepResponse> {
  return callChannelBlockStream<LiveChannelBlockStreamStepResponse>(
    env,
    input.channelId,
    input.blockId,
    "/internal/channel-block/stream-abort",
    input,
  );
}
