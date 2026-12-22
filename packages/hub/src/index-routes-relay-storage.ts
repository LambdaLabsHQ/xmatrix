import type { Hono } from "hono";
import { accountIdentityRevoked } from "./account-identity-status";
import { agentRunDelegationDenied } from "./agent-run-channel-delegation";
import { authorizeChannelMediaCommit } from "./channel-document-media";
import {
  actorUserId,
  getRelayRuntime,
  privateUploadAuthorization,
  relayChannelIdFromRequest,
  relayR2PrivateErrorResponse,
  relayVisibilityScopeIdFromRequest,
  requestErrorStatus,
  requireAdmin,
  requireAuth,
  requireBlobVisibilityScope,
  routeReportContext,
} from "./index-shared";
import { authorizePageMediaCommit } from "./page-session-client";
import { postgresMessageAttachmentAuthorityRequest } from "./postgres-message-attachment-authority";
import { relayResponse } from "./private-response";
import {
  RELAY_V2_MESSAGE_ATTACHMENT_PRODUCT_MEDIA_PATH,
  RELAY_V2_MESSAGE_ATTACHMENT_PRODUCT_MEDIA_STREAM_PATH,
  RELAY_V2_MESSAGE_ATTACHMENT_PRODUCT_MEDIA_STREAM_TICKET_PATH,
  handleRelayV2MessageAttachmentProductMedia,
  handleRelayV2MessageAttachmentProductMediaStream,
  handleRelayV2MessageAttachmentProductMediaStreamTicket,
} from "./relay-r2-private-api";
import {
  RELAY_R2_BLOB_REF_PATH,
  RELAY_R2_BLOB_REF_RELEASE_PATH,
  RELAY_R2_UPLOAD_INTENT_PATH,
  RELAY_R2_UPLOAD_PREFIX,
  handleRelayR2BlobRefCommit,
  handleRelayR2BlobRefRelease,
  handleRelayR2MultipartComplete,
  handleRelayR2MultipartPart,
  handleRelayR2MultipartStart,
  handleRelayR2UploadIntentCreate,
  handleRelayR2UploadPut,
  handleRelayR2UploadVerify,
  relayContentRepository,
} from "./relay-r2-upload-private-api";
import { NO_STORE, hubRouter, type HubContext } from "./route-helpers";
import type { Env } from "./types";

function payloadBucket(env: Env): R2Bucket {
  if (!env.RELAY_PAYLOAD_BUCKET) throw new Error("RELAY_PAYLOAD_BUCKET is not configured");
  return env.RELAY_PAYLOAD_BUCKET;
}

function scopedContent(env: Env, visibilityScopeId: string) {
  requireBlobVisibilityScope(visibilityScopeId);
  return relayContentRepository(env);
}

async function uploadAuthorization(c: HubContext, visibilityScopeId?: string) {
  return privateUploadAuthorization(c.env, await requireAuth(c.req.raw, c.env), visibilityScopeId);
}

async function scopedUploadAuthorization(c: HubContext, visibilityScopeId: string, authorizeScope: boolean) {
  const authorization = await uploadAuthorization(c, authorizeScope ? visibilityScopeId : undefined);
  return {
    ...authorization,
    expectedScopeId: authorization.expectedScopeId ?? visibilityScopeId,
    bucket: payloadBucket(c.env),
    content: scopedContent(c.env, visibilityScopeId),
  };
}

async function resolveProductMediaAccess(c: HubContext) {
  const authUser = await requireAuth(c.req.raw, c.env);
  const run = authUser.agentRun;
  const requestedChannelId = await relayChannelIdFromRequest(c.req.raw);
  const authorityChannelId = run && requestedChannelId !== run.channelId
    && await agentRunDelegationDenied(c.env, run, [requestedChannelId])
    ? run.channelId
    : requestedChannelId;
  return {
    request: c.req.raw,
    userId: actorUserId(authUser),
    ...(run ? { requiredChannelId: authorityChannelId } : {}),
    attachmentAuthority: (input: Parameters<typeof postgresMessageAttachmentAuthorityRequest>[1]) =>
      postgresMessageAttachmentAuthorityRequest(c.env, input),
    bucket: payloadBucket(c.env),
  };
}

/** Relay v2 capability, R2 storage and relay administration routes. */
export function registerRelayStorageRoutes(app: Hono<{ Bindings: Env }>): void {
  const r2Error = (c: HubContext, error: unknown) => relayR2PrivateErrorResponse(error, () => routeReportContext(c));
  const r2 = hubRouter(app, { errors: r2Error });
  const param = (c: HubContext, name: "intentId" | "visibilityScopeId" | "partNumber") => c.req.param(name) ?? "";
  const scopedAuth = (c: HubContext, authorizeScope = true) =>
    scopedUploadAuthorization(c, param(c, "visibilityScopeId"), authorizeScope);

  r2.post(RELAY_V2_MESSAGE_ATTACHMENT_PRODUCT_MEDIA_PATH, {}, async ({ c }) =>
    handleRelayV2MessageAttachmentProductMedia(await resolveProductMediaAccess(c)));
  r2.post(RELAY_V2_MESSAGE_ATTACHMENT_PRODUCT_MEDIA_STREAM_TICKET_PATH, {}, async ({ c }) =>
    handleRelayV2MessageAttachmentProductMediaStreamTicket({
      ...(await resolveProductMediaAccess(c)),
      signingSecret: c.env.RELAY_R2_CAPABILITY_HMAC_SECRET,
    }));
  app.on(["GET", "HEAD"], RELAY_V2_MESSAGE_ATTACHMENT_PRODUCT_MEDIA_STREAM_PATH, async (c) => {
    try {
      return await handleRelayV2MessageAttachmentProductMediaStream({
        request: c.req.raw,
        bucket: payloadBucket(c.env),
        signingSecret: c.env.RELAY_R2_CAPABILITY_HMAC_SECRET,
        isAccountRevoked: (userId) => accountIdentityRevoked(c.env, userId),
      });
    } catch (error) {
      return r2Error(c, error);
    }
  });
  r2.post(RELAY_R2_UPLOAD_INTENT_PATH, {}, async ({ c }) => {
    const visibilityScopeId = await relayVisibilityScopeIdFromRequest(c.req.raw);
    return handleRelayR2UploadIntentCreate({
      request: c.req.raw,
      ...(await uploadAuthorization(c, visibilityScopeId)),
      content: scopedContent(c.env, visibilityScopeId),
      bucket: payloadBucket(c.env),
    });
  });

  for (const mode of ["direct", "staging"] as const) {
    const path = `${RELAY_R2_UPLOAD_PREFIX}/:intentId${mode === "staging" ? "/staging" : ""}`;
    r2.put(path, {}, async ({ c }) => handleRelayR2UploadPut({
      request: c.req.raw, ...(await uploadAuthorization(c)), intentId: param(c, "intentId"),
      mode, now: Date.now(), bucket: payloadBucket(c.env), content: relayContentRepository(c.env),
    }));
    r2.put(`${path}/scope/:visibilityScopeId`, {}, async ({ c }) => handleRelayR2UploadPut({
      request: c.req.raw, ...(await scopedAuth(c, mode === "direct")), intentId: param(c, "intentId"),
      mode, now: Date.now(),
    }));
  }

  const multipart = `${RELAY_R2_UPLOAD_PREFIX}/:intentId/multipart`;
  r2.post(`${multipart}/scope/:visibilityScopeId`, {}, async ({ c }) => handleRelayR2MultipartStart({
    ...(await scopedAuth(c)), intentId: param(c, "intentId"), now: Date.now(),
  }));
  r2.put(`${multipart}/parts/:partNumber/scope/:visibilityScopeId`, {}, async ({ c }) => handleRelayR2MultipartPart({
    request: c.req.raw, ...(await scopedAuth(c)), intentId: param(c, "intentId"),
    partNumber: param(c, "partNumber"), now: Date.now(),
  }));
  r2.post(`${multipart}/complete/scope/:visibilityScopeId`, {}, async ({ c }) => handleRelayR2MultipartComplete({
    ...(await scopedAuth(c)), intentId: param(c, "intentId"), now: Date.now(),
  }));
  r2.post(`${RELAY_R2_UPLOAD_PREFIX}/:intentId/verify`, {}, async ({ c }) => handleRelayR2UploadVerify({
    ...(await uploadAuthorization(c)), intentId: param(c, "intentId"),
    bucket: payloadBucket(c.env), content: relayContentRepository(c.env),
  }));
  r2.post(`${RELAY_R2_UPLOAD_PREFIX}/:intentId/verify/scope/:visibilityScopeId`, {}, async ({ c }) => handleRelayR2UploadVerify({
    ...(await scopedAuth(c)), intentId: param(c, "intentId"),
  }));

  r2.post(RELAY_R2_BLOB_REF_PATH, {}, async ({ c }) => {
    const visibilityScopeId = await relayVisibilityScopeIdFromRequest(c.req.raw);
    const authUser = await requireAuth(c.req.raw, c.env);
    const commitBody = await c.req.raw.clone().json<Record<string, unknown>>();
    await authorizePageMediaCommit(c.env, authUser, commitBody);
    await authorizeChannelMediaCommit(c.env, authUser, commitBody);
    return handleRelayR2BlobRefCommit({
      request: c.req.raw, ...(await privateUploadAuthorization(c.env, authUser, visibilityScopeId)),
      now: Date.now(), bucket: payloadBucket(c.env), content: scopedContent(c.env, visibilityScopeId),
    });
  });

  r2.post(RELAY_R2_BLOB_REF_RELEASE_PATH, {}, async ({ c }) => {
    const releaseBody = await c.req.raw.clone().json<Record<string, unknown>>();
    const visibilityScopeId = typeof releaseBody.visibilityScopeId === "string" ? releaseBody.visibilityScopeId : undefined;
    const authorization = await uploadAuthorization(c, visibilityScopeId);
    return handleRelayR2BlobRefRelease({
      request: c.req.raw, ...authorization,
      expectedScopeId: authorization.expectedScopeId ?? visibilityScopeId,
      content: visibilityScopeId ? scopedContent(c.env, visibilityScopeId) : relayContentRepository(c.env),
    });
  });

  app.get("/api/admin/relay-runtime-health", async (c) => {
    try {
      requireAdmin(c.req.raw, c.env);
      const response = await getRelayRuntime(c.env).fetch(new Request(new URL("/internal/health", c.req.url), { method: "GET" }));
      return relayResponse(response, NO_STORE);
    } catch (error) {
      return c.json({ error: (error as Error).message }, requestErrorStatus(error));
    }
  });
}
