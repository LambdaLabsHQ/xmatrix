import {
  CHANNEL_CREATE_KEY_HEADER, HUB_ROUTES, WEB_PROXY_ROUTES, automaticConversationName, channelCreateId, type ChannelSnapshot,
} from "@xmatrix/protocol";
import { errorFromResponse, requireJson, unexpectedResponse, withAttemptTimeout } from "../../lib/query/api-client";
import { hubReadResponse } from "../../lib/query/hub-read";
import { UserFacingProblem } from "../../lib/user-facing-error";
import { runIdempotentMutationFetchWithRetry, workspaceAttemptSignal, WORKSPACE_FETCH_ATTEMPT_TIMEOUT_MS } from "./workspace-refresh-policy";

export type ConversationRequest = {
  spaceId: string;
  memberName: string;
  mode: "open" | "closed";
} & (
  | { body: string; metadata?: Record<string, string | boolean> }
  | { name: string; metadata: Record<string, string | boolean> }
);

function conversationFields(input: ConversationRequest) {
  return {
    spaceId: input.spaceId,
    name: "name" in input ? input.name.slice(0, 80) : automaticConversationName(input.body),
    mode: input.mode,
    metadata: {
      createdBy: "web",
      ...("name" in input ? input.metadata : { autoName: true, ...input.metadata }),
    },
  };
}

/**
 * Creates the conversation a first message will start, named from that
 * message until xMatrix names it from what it is about. The message itself is
 * sent like any other, so it keeps its attachments and Agent selections.
 * A conversation about something already named (a page section) passes that
 * `name` instead, with `metadata` saying where it started; a discussion of a
 * passage is named by it only until its first message names it
 * (`autoName` in its `metadata`).
 */
export async function createConversation(input: ConversationRequest & {
  token: string;
  /** Names the create, so its id is known before the Hub answers and a retry makes no second one. */
  requestKey?: string;
}): Promise<ChannelSnapshot> {
  return withAttemptTimeout(WORKSPACE_FETCH_ATTEMPT_TIMEOUT_MS, undefined, async (signal) => {
    const send = (requestSignal: AbortSignal) => hubReadResponse({
      hubPath: HUB_ROUTES.channels,
      webUrl: WEB_PROXY_ROUTES.channels,
      method: "POST",
      headers: input.requestKey ? { [CHANNEL_CREATE_KEY_HEADER]: input.requestKey } : undefined,
      body: { ...conversationFields(input), memberName: input.memberName },
      token: input.token,
      signal: requestSignal,
    });
    const response = input.requestKey
      ? await runIdempotentMutationFetchWithRetry(() => send(workspaceAttemptSignal(signal)), { signal })
      : await send(signal);
    const payload = await requireJson<{ channel?: ChannelSnapshot }>(response, signal);
    if (!payload.channel) throw unexpectedResponse("The conversation");
    return payload.channel;
  });
}

/**
 * A conversation as it will be once the Hub creates it under `requestKey`:
 * its id is the one the Hub derives, so it can open, show and take messages
 * at once, while the create is on its way (as a Google Docs comment does).
 */
export async function plannedConversation(input: ConversationRequest & { userId: string; requestKey: string }):
  Promise<ChannelSnapshot> {
  const now = new Date().toISOString();
  const { spaceId, name, mode, metadata } = conversationFields(input);
  return {
    id: await channelCreateId(input.userId, input.requestKey),
    spaceId, name, mode, metadata,
    createdBy: input.userId, createdAt: now, updatedAt: now,
    messageCount: 0, historyHeadSequence: 0, readSequence: 0,
    presence: undefined,
  };
}

/** Starts a conversation with a plain first message, for flows that compose it themselves. */
export async function startConversation(input: {
  token: string;
  spaceId: string;
  memberName: string;
  body: string;
}): Promise<ChannelSnapshot> {
  const channel = await createConversation({ ...input, mode: "open" });
  const response = await hubReadResponse({
    hubPath: HUB_ROUTES.channel_messages(channel.id),
    webUrl: WEB_PROXY_ROUTES.channel_messages(channel.id),
    method: "POST",
    body: { body: input.body, launch: true },
    token: input.token,
  });
  if (!response.ok) {
    console.warn("[xmatrix] first message not sent", await errorFromResponse(response));
    throw new UserFacingProblem("It was created, but the first message wasn't sent; open it and send the message again.");
  }
  return channel;
}
