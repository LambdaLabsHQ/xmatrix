import { HUB_ROUTES, WEB_PROXY_ROUTES, type AgentInvocationQueryPage } from "@xmatrix/protocol";
import { errorFromResponse } from "@/lib/query/api-client";
import { hubReadResponse } from "@/lib/query/hub-read";
import { InvocationAccessError, loadInvocationPages } from "./mention-invocation-query";

/** The invocation records of a conversation's messages: what each `@` in them started, and how far it got. */
export function readChannelInvocations(channelId: string, token: string, sourceMessageIds: readonly string[],
  signal: AbortSignal): Promise<AgentInvocationQueryPage> {
  return loadInvocationPages({ channelId, sourceMessageIds, signal,
    fetchPage: async (request, pageSignal) => {
      const response = await hubReadResponse({
        hubPath: HUB_ROUTES.channel_agent_launches(channelId),
        webUrl: WEB_PROXY_ROUTES.channel_agent_launches(channelId),
        token,
        method: "POST",
        body: request,
        signal: pageSignal,
      });
      if ([401, 403, 404].includes(response.status)) throw new InvocationAccessError(response.status);
      if (!response.ok) throw await errorFromResponse(response);
      return response.json();
    },
  });
}
