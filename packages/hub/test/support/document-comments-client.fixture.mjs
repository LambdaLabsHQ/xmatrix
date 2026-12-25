import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Hono } from "hono";
import {
  CHANNEL_DOC_YJS_FRAGMENT, CHANNEL_DOC_YJS_HEARTBEAT_PING, CHANNEL_DOC_YJS_SUBPROTOCOL_PREFIX,
  channelDocumentSessionSocketPath, classifyCrystallizeTarget, formatChannelCommentResolveMessage,
  messagePublicationEvidence, parseChannelDocumentCommentCreateRequest, parseChannelDocumentCommentPayload,
  parseChannelDocumentCommentUpdateRequest, parseChannelDocumentCursorRequest, parseChannelDocumentPatchRequest,
  parseChannelDocumentYjsTicketRequest, parseChannelInlineCommentCreateRequest, parseChannelInlineCommentCrystallizeRequest,
  parseChannelInlineCommentReplyRequest, parseChannelInlineCommentUpdateRequest, parseDocumentTransactionRequest,
  parseDocumentTransactionUndoRequest, selectCommentResolverAgent, summonMentions, withInlineCommentStatus,
} from "@xmatrix/protocol";
const protocol = {
  CHANNEL_DOC_YJS_FRAGMENT, CHANNEL_DOC_YJS_HEARTBEAT_PING, CHANNEL_DOC_YJS_SUBPROTOCOL_PREFIX, channelDocumentSessionSocketPath, classifyCrystallizeTarget, formatChannelCommentResolveMessage,
  messagePublicationEvidence, parseChannelDocumentCommentCreateRequest, parseChannelDocumentCommentPayload, parseChannelDocumentCommentUpdateRequest, parseChannelDocumentCursorRequest, parseChannelDocumentPatchRequest,
  parseChannelDocumentYjsTicketRequest, parseChannelInlineCommentCreateRequest, parseChannelInlineCommentCrystallizeRequest, parseChannelInlineCommentReplyRequest, parseChannelInlineCommentUpdateRequest,
  parseDocumentTransactionRequest, parseDocumentTransactionUndoRequest, selectCommentResolverAgent, summonMentions, withInlineCommentStatus,
};
import * as shared from "../../src/index-shared.ts";
import * as messages from "../../src/channel-messages.ts";
import * as adapter from "../../src/channel-document-adapter.ts";
import * as commentsStore from "../../src/channel-document-comments-store.ts";
import * as storageCutover from "../../src/channel-document-storage-cutover.ts";
import * as windows from "../../src/channel-document-window.ts";
import { loadCommonJsSourceModule } from "./commonjs-source-module.mjs";
import { deleteInlineComment } from "../../src/delete-inline-comment.ts";
import { messageMutationActor } from "../../src/agent-run-channel-delegation.ts";
import { statusForAnchorError } from "../../src/document-transactions.ts";
import {
  postgresCachedMessageRoute,
  postgresMessageErrorResponse,
} from "../../src/postgres-message-authority.ts";

// Exercise the real route, command IDs and database checks with a fixture user.
export async function commentClient(env, channelId, user) {
  const modules = {
    "@xmatrix/protocol": protocol,
    "@xmatrix/db": await import("@xmatrix/db"),
    "./channel-document-storage-cutover": storageCutover,
    "./index-shared": { ...shared, requireAuth: async () => user },
    "./agent-run-channel-delegation": { messageMutationActor },
    "./channel-messages": messages,
    "./delete-inline-comment": { deleteInlineComment },
    "./channel-document-window": windows,
    "./document-transactions": { statusForAnchorError },
    "./channel-document-adapter": adapter,
    "./channel-inline-comments": await import("../../src/channel-inline-comments.ts"),
    "./raw-say-marker": await import("../../src/raw-say-marker.ts"),
    "./channel-document-comments-store": commentsStore,
    "./channel-live-judgment": await import("../../src/channel-live-judgment.ts"),
    "./document-comment-delivery": await import("../../src/document-comment-delivery.ts"),
    "./postgres-message-authority": { postgresCachedMessageRoute, postgresMessageErrorResponse },
  };
  const routes = await loadCommonJsSourceModule(
    new URL("../../src/index-routes-channel-document.ts", import.meta.url),
    (name) => modules[name] ?? {},
  );
  const app = new Hono();
  routes.registerChannelDocumentRoutes(app);
  const inline = await loadCommonJsSourceModule(
    new URL("../../src/index-routes-channel-inline-comments.ts", import.meta.url),
    (name) => modules[name] ?? {},
  );
  inline.registerChannelInlineCommentRoutes(app);
  const request = async (id, payload, expected = 200, receipt = false) => {
    const response = await app.request(
      `/api/channels/${channelId}/document/comments${id ? "/" + id : ""}`,
      payload === undefined
        ? {}
        : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) },
      env,
    );
    if (id.includes("/attachments/") && response.ok) return response.text();
    const result = await response.json();
    assert.equal(response.status, expected, result.error);
    return receipt ? result : result.comment ?? result.comments;
  };
  request.inline = async (path, body, expected = 200, key = randomUUID(), method = "POST") => {
    const response = await app.request(
      `/api/channels/${channelId}/inline-comments${path}`,
      {
        method,
        headers: { "content-type": "application/json", "x-xmatrix-idempotency-key": key },
        body: JSON.stringify(body),
      },
      env,
    );
    const result = await response.json();
    assert.equal(response.status, expected, result.error);
    return result;
  };
  return request;
}
