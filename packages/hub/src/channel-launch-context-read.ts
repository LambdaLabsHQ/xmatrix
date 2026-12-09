import { NORN_DELIVERY_PREFIX } from "@xmatrix/db";
import type { ChannelMessage, ChannelSummarySource, InstanceRecord } from "@xmatrix/protocol";
import { utf8ByteLength } from "@xmatrix/protocol";

import type { AuthUser } from "./auth";

import { channelPeerInstances, readLaunchContext, type LaunchContext } from "./agent-launch-context";
import { channelMessageHistory, channelMessageResult } from "./channel-messages";
import { retryDeniedAgentReadAcrossSpaces } from "./cross-space-read";
import { linkedPages, recordMemoryCursorTrail } from "./index-routes-pages";
import { runPrincipalOf } from "./run-principal";
import { getChannel } from "./spaces";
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
  input: { channelId: string; startedForId?: string; spaceId?: string },
): Promise<ChannelLaunchContextResult> {
  const { channelId, startedForId, spaceId } = input;
  const run = authUser.agentRun;
  const read = async (principal: { kind: "user" | "agent"; id: string; agentSpaceId?: string }): Promise<ChannelLaunchContextResult> => {
    let channelRead: Promise<Awaited<ReturnType<typeof getChannel>>> | undefined;
    const loadChannel = () => (channelRead ??= getChannel(env, {
      channelId, principal, purpose: "launch-context", includeQuota: false,
      ...(spaceId ? { spaceId } : {}),
    }));
    const result = await channelMessageResult(async () => ({ ...await readLaunchContext({
      channelId, startedForId, readAt: new Date().toISOString().replace(/\.\d{3}Z$/u, "Z"),
      reader: run ? { agentId: run.agentId, instanceId: run.instanceId ?? undefined } : undefined,
      history: async (page) => {
        const history = await channelMessageHistory(env, { channelId, principal, ...page });
        // A Run started for a Norn request reads that request and the linked pages, not the conversation
        // behind it: the request carries what the program gives it, and a program that repeats would
        // otherwise hand each new Run a longer history than the last.
        if (startedForId?.startsWith(NORN_DELIVERY_PREFIX)) {
          return { messages: (history.messages as ChannelMessage[]).filter((message) => message.messageId === startedForId), hasMore: false };
        }
        return { messages: history.messages as ChannelMessage[], hasMore: history.hasMore === true };
      },
      about: async () => {
        const { channel } = await loadChannel();
        return channel as { summary?: string; summarySource?: ChannelSummarySource };
      },
      // As the caller itself; a Run's read through its owner's cross-Space grant goes without pages.
      pages: async () => {
        if (run && principal.kind !== "agent") return { pages: [] };
        const loaded = await linkedPages(env, channelId, runPrincipalOf(authUser));
        if (run && loaded.pages.length > 0) {
          void recordMemoryCursorTrail(env, {
            requestId: crypto.randomUUID(),
            spaceId: loaded.spaceId,
            conversationId: channelId,
            principal: runPrincipalOf(authUser),
            entries: loaded.pages.slice(0, 12).map((page) => ({
              pageId: page.pageId,
              blockId: "",
              verb: "reading" as const,
              scope: "injected" as const,
              revision: page.headRevision,
            })),
          }).catch(() => undefined);
        }
        return loaded;
      },
      peers: async () => {
        const { channel } = await loadChannel();
        const records = (channel as { instanceRecords?: InstanceRecord[] }).instanceRecords;
        return channelPeerInstances(records, run?.instanceId ?? undefined);
      },
    }) }));
    return result.ok ? { ok: true, context: result.payload as LaunchContext } : { ok: false, response: result.response };
  };
  const initial = await read(run
    ? { kind: "agent", id: run.agentId, agentSpaceId: run.spaceId }
    : { kind: "user", id: authUser.id });
  if (initial.ok || !run) return initial;
  let retried: ChannelLaunchContextResult | undefined;
  const finalResponse = await retryDeniedAgentReadAcrossSpaces(env, run, { channelId }, initial.response, async (owner) => {
    const attempt = await read(owner);
    retried = attempt;
    return attempt.ok
      ? Response.json(attempt.context, { status: 200, headers: { "cache-control": "private, no-store" } })
      : attempt.response;
  });
  if (retried?.ok) return retried;
  return { ok: false, response: finalResponse };
}

/** Returns `context` only when its JSON wire encoding fits within the push-frame budget. */
export function boundedInlineLaunchContext(
  context: LaunchContext,
  maxBytes = MAX_INLINE_LAUNCH_CONTEXT_BYTES,
): LaunchContext | undefined {
  return utf8ByteLength(JSON.stringify(context)) <= maxBytes ? context : undefined;
}
