import { NORN_DELIVERY_PREFIX, recordRunLaunchContextWatermark } from "@xmatrix/db";
import type { ChannelMessage, ChannelSummarySource, InstanceRecord } from "@xmatrix/protocol";
import { utf8ByteLength } from "@xmatrix/protocol";

import type { AuthUser } from "./auth";

import { currentInboxCoWrite } from "./agent-inbox";
import { channelPeerInstances, parseLaunchCoWrite, readLaunchContext, type LaunchContext } from "./agent-launch-context";
import { channelMessageHistory, channelMessageResult } from "./channel-messages";
import { retryDeniedAgentReadAcrossSpaces } from "./cross-space-read";
import { linkedPages } from "./page-session-client";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import { captureServerErrorDiagnostic } from "./server-error-diagnostic";
import { runPrincipalOf } from "./run-principal";
import { postgresDocumentWindows, withPostgresMessageRequestScope } from "./postgres-message-authority";
import { getChannel } from "./space-reads";
import type { Env } from "./types";

/**
 * Upper bound on launch context inlined onto a WebSocket spawn push frame.
 * Kept well below Cloudflare Workers' 1 MiB WebSocket message limit while
 * fitting active multilingual channels with linked pages.
 */
export const MAX_INLINE_LAUNCH_CONTEXT_BYTES = 512 * 1024;

export type ChannelLaunchContextResult =
  | { ok: true; context: LaunchContext }
  | { ok: false; response: Response };

/**
 * Shared authoritative reader for what a newly launched Run reads before its
 * first turn (`GET /api/channels/:channelId/launch-context` and inline spawn
 * push enrichment). Uses the exact caller principal and cross-Space grant rules
 * as `/history`.
 */
export async function readChannelLaunchContextForCaller(
  env: Env,
  authUser: AuthUser,
  input: { channelId: string; startedForId?: string; spaceId?: string; runId?: string },
): Promise<ChannelLaunchContextResult> {
  const { channelId, startedForId, spaceId } = input;
  const run = authUser.agentRun;
  const targetRunId = input.runId ?? run?.runId;
  const targetSpaceId = spaceId ?? run?.spaceId;
  const persistWatermark = async (result: ChannelLaunchContextResult): Promise<ChannelLaunchContextResult> => {
    if (!result.ok || !targetRunId || !targetSpaceId || !result.context.snapshotAt) return result;
    const watermark = {
      snapshotAt: result.context.snapshotAt,
      ...(result.context.contentRevision !== undefined ? { contentRevision: result.context.contentRevision } : {}),
      ...(result.context.snapshotFromSequence !== undefined ? { snapshotFromSequence: result.context.snapshotFromSequence } : {}),
      ...(result.context.editedVersions ? { editedVersions: result.context.editedVersions } : {}),
    };
    let lastError: unknown;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        await recordRunLaunchContextWatermark(
          createPostgresAuthorityDatabase(env, {
            applicationName: "xmatrix-launch-context-watermark",
            statementTimeoutMs: 3_000,
            transactionTimeoutMs: 5_000,
            lockTimeoutMs: 1_000,
          }),
          {
            requestId: `launch-watermark:${targetRunId}:a${attempt}`.slice(0, 200),
            spaceId: targetSpaceId,
            runId: targetRunId,
            watermark,
          },
        );
        return result;
      } catch (error) {
        lastError = error;
        if (attempt === 0) await new Promise<void>((resolve) => setTimeout(resolve, 100));
      }
    }
    captureServerErrorDiagnostic("launch_context.watermark_persist_failed", lastError, {
      channelId,
      runId: targetRunId,
      spaceId: targetSpaceId,
    });
    return result;
  };
  const read = async (principal: { kind: "user" | "agent"; id: string; agentSpaceId?: string }): Promise<ChannelLaunchContextResult> => {
    let channelRead: Promise<Awaited<ReturnType<typeof getChannel>>> | undefined;
    const loadChannel = () => (channelRead ??= getChannel(env, {
      channelId, principal, purpose: "launch-context", includeQuota: false,
      ...(spaceId ? { spaceId } : {}),
    }));
    const result = await channelMessageResult(async () => ({ ...await readLaunchContext({
      channelId, startedForId, readAt: new Date().toISOString().replace(/\.\d{3}Z$/u, "Z"),
      reader: run ? { agentId: run.agentId, instanceId: run.instanceId ?? undefined } : undefined,
      documentWindow: async id => {
        if (id.startsWith(NORN_DELIVERY_PREFIX)) return undefined;
        const windows = await withPostgresMessageRequestScope(env,
          scope => postgresDocumentWindows(env, { channelId, principal, messageIds: [id] }, scope));
        return windows.get(id);
      },
      history: async (page) => {
        const history = await channelMessageHistory(env, { channelId, principal, ...page });
        const rawContentRevision = (history.contentAuthority as { contentRevision?: unknown } | undefined)?.contentRevision;
        const contentRevision = typeof rawContentRevision === "number" && Number.isSafeInteger(rawContentRevision) && rawContentRevision >= 0
          ? rawContentRevision
          : undefined;
        // A Run started for a Norn request reads that request and the linked pages, not the conversation
        // behind it: the request carries what the program gives it, and a program that repeats would
        // otherwise hand each new Run a longer history than the last.
        if (startedForId?.startsWith(NORN_DELIVERY_PREFIX)) {
          return {
            messages: (history.messages as ChannelMessage[]).filter((message) => message.messageId === startedForId),
            hasMore: false,
            ...(contentRevision !== undefined ? { contentRevision } : {}),
          };
        }
        return {
          messages: history.messages as ChannelMessage[],
          hasMore: history.hasMore === true,
          ...(contentRevision !== undefined ? { contentRevision } : {}),
        };
      },
      about: async () => {
        const { channel } = await loadChannel();
        return channel as { summary?: string; summarySource?: ChannelSummarySource };
      },
      // As the caller itself; a Run's read through its owner's cross-Space grant goes without pages.
      pages: async () => {
        if (run && principal.kind !== "agent") return { pages: [] };
        return linkedPages(env, channelId, runPrincipalOf(authUser));
      },
      peers: async () => {
        const { channel } = await loadChannel();
        const records = (channel as { instanceRecords?: InstanceRecord[] }).instanceRecords;
        return channelPeerInstances(records, run?.instanceId ?? undefined);
      },
    }) }));
    if (!result.ok) return { ok: false, response: result.response };
    const context = result.payload as LaunchContext;
    // Also covers a live co-writing session started before its first Instance.
    const coWrite = parseLaunchCoWrite(await currentInboxCoWrite(env, channelId));
    return { ok: true, context: coWrite ? { ...context, coWrite } : context };
  };
  const initial = await read(run
    ? { kind: "agent", id: run.agentId, agentSpaceId: run.spaceId }
    : { kind: "user", id: authUser.id });
  if (initial.ok || !run) return persistWatermark(initial);
  let retried: ChannelLaunchContextResult | undefined;
  const finalResponse = await retryDeniedAgentReadAcrossSpaces(env, run, { channelId }, initial.response, async (owner) => {
    const attempt = await read(owner);
    retried = attempt;
    return attempt.ok
      ? Response.json(attempt.context, { status: 200, headers: { "cache-control": "private, no-store" } })
      : attempt.response;
  });
  if (retried?.ok) return persistWatermark(retried);
  return { ok: false, response: finalResponse };
}

/** Returns `context` only when its JSON wire encoding fits within the push-frame budget. */
export function boundedInlineLaunchContext(
  context: LaunchContext,
  maxBytes = MAX_INLINE_LAUNCH_CONTEXT_BYTES,
): LaunchContext | undefined {
  return utf8ByteLength(JSON.stringify(context)) <= maxBytes ? context : undefined;
}
