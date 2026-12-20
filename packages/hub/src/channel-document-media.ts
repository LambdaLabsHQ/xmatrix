import type { Context } from "hono";
import {
  CHANNEL_FILE_SCHEME,
  CHANNEL_MEDIA_OWNER_KIND,
  CHANNEL_MEDIA_SCHEME,
  channelFileReferences,
  channelMediaRefId,
  channelMediaReferences,
  immutableContentObjectKey,
  parseChannelFile,
  parseChannelMedia,
  spaceVisibilityScope,
} from "@xmatrix/protocol";
import { MessageAuthorityError } from "@xmatrix/db";
import type { AuthUser } from "./auth";
import { messageMutationActor } from "./agent-run-channel-delegation";
import { ServiceUnavailable } from "./error-contract";
import { postgresCachedMessageRoute } from "./postgres-message-authority";
import { r2ObjectResponse, readR2Object } from "./r2-range-response";
import { relayContentRepository } from "./relay-r2-upload-private-api";
import type { Env } from "./types";

const NO_STORE = { "cache-control": "private, no-store" } as const;
const PRIVATE_MEDIA_CACHE = "private, max-age=31536000, immutable";

/**
 * A private channel media ref (`ownerKind: "channel_media"`) may only be bound
 * by an authorized writer of its target Channel and within its Channel's Space
 * or Channel visibility scope.
 */
export async function authorizeChannelMediaCommit(
  env: Env,
  authUser: AuthUser,
  value: Record<string, unknown>,
): Promise<void> {
  if (value.ownerKind !== CHANNEL_MEDIA_OWNER_KIND) return;
  const channelId = typeof value.ownerId === "string" ? value.ownerId.trim() : "";
  const refId = typeof value.refId === "string" ? value.refId.trim() : "";
  const visibilityScopeId = typeof value.visibilityScopeId === "string" ? value.visibilityScopeId.trim() : "";
  const prefix = `channel-media:${channelId}:`;
  if (!channelId || !refId.startsWith(prefix) || !/^[0-9a-f]{64}$/u.test(refId.slice(prefix.length))) {
    throw new MessageAuthorityError("invalid_command", 400, "Channel media requires its canonical Channel reference");
  }
  const actor = await messageMutationActor(env, authUser, channelId);
  if (actor instanceof Response) {
    throw new MessageAuthorityError("forbidden", 403, "Caller cannot bind media for this Channel");
  }
  const route = await postgresCachedMessageRoute(env, channelId, `channel-media-auth:${crypto.randomUUID()}`);
  const expectedSpaceScope = spaceVisibilityScope(route.placement.spaceId);
  const expectedChannelScope = `channel:${channelId}`;
  if (visibilityScopeId !== expectedSpaceScope && visibilityScopeId !== expectedChannelScope) {
    throw new MessageAuthorityError(
      "forbidden",
      403,
      "Channel media visibilityScopeId must match the Channel or its owning Space",
    );
  }
  if (refId !== channelMediaRefId(channelId, refId.slice(prefix.length))) {
    throw new MessageAuthorityError("invalid_command", 400, "Invalid channel media reference ID");
  }
}

async function serveChannelR2Object(
  c: Context<{ Bindings: Env }>,
  input: {
    readonly spaceId: string;
    readonly channelId: string;
    readonly contentHash: string;
    readonly mimeType: string;
    readonly referenced: boolean;
    readonly allowUnsaved: boolean;
    readonly dispositionFilename?: string;
  },
): Promise<Response> {
  const notFound = () =>
    c.json({ error: "The document does not hold this media resource", code: "channel_media_not_found" }, 404, NO_STORE);
  if (!input.referenced && !input.allowUnsaved) return notFound();
  const holding = await relayContentRepository(c.env).channelMediaHolding({
    requestId: crypto.randomUUID(),
    spaceId: input.spaceId,
    channelId: input.channelId,
    contentHash: input.contentHash,
  });
  if (!(input.referenced ? holding.held : holding.heldForChannel)) return notFound();
  const bucket = c.env.RELAY_PAYLOAD_BUCKET;
  if (!bucket) throw new ServiceUnavailable("private_storage_unavailable", "Channel media storage is unavailable");

  const etag = `"${input.contentHash}"`;
  const ifNoneMatch = !c.req.raw.headers.has("range") ? c.req.raw.headers.get("if-none-match") : null;
  if (ifNoneMatch?.split(",").some((t) => { const v = t.trim(); return v === "*" || v === etag || v === `W/${etag}`; })) {
    return new Response(null, {
      status: 304,
      headers: { "cache-control": PRIVATE_MEDIA_CACHE, "x-content-type-options": "nosniff", etag },
    });
  }

  const key = immutableContentObjectKey(spaceVisibilityScope(input.spaceId), input.contentHash);
  const { object, ranged } = await readR2Object(bucket, key, c.req.raw.headers);
  if (!object) return notFound();
  const headers = new Headers({
    "content-type": input.mimeType,
    "cache-control": PRIVATE_MEDIA_CACHE,
    "x-content-type-options": "nosniff",
    etag,
  });
  if (input.dispositionFilename) {
    headers.set("content-disposition", `attachment; filename="${input.dispositionFilename}"`);
    headers.set("content-security-policy", "sandbox");
  }
  return r2ObjectResponse(object, ranged, headers);
}

export async function channelDocumentMediaResponse(
  c: Context<{ Bindings: Env }>,
  input: { readonly spaceId: string; readonly channelId: string; readonly documentText: string },
): Promise<Response> {
  const media = parseChannelMedia(`${CHANNEL_MEDIA_SCHEME}${c.req.param("file") ?? ""}`);
  if (!media) return c.json({ error: "Not a supported inline document media file", code: "invalid_request" }, 400);
  const referenced = channelMediaReferences(input.documentText).includes(media.file);
  return serveChannelR2Object(c, {
    spaceId: input.spaceId,
    channelId: input.channelId,
    contentHash: media.contentHash,
    mimeType: media.mimeType,
    referenced,
    allowUnsaved: true,
  });
}

export async function channelDocumentFileResponse(
  c: Context<{ Bindings: Env }>,
  input: { readonly spaceId: string; readonly channelId: string; readonly documentText: string },
): Promise<Response> {
  const entry = parseChannelFile(`${CHANNEL_FILE_SCHEME}${c.req.param("file") ?? ""}`);
  if (!entry) return c.json({ error: "Not a supported document file attachment", code: "invalid_request" }, 400);
  const referenced = channelFileReferences(input.documentText).includes(entry.file);
  return serveChannelR2Object(c, {
    spaceId: input.spaceId,
    channelId: input.channelId,
    contentHash: entry.contentHash,
    mimeType: entry.mimeType,
    referenced,
    allowUnsaved: false,
    dispositionFilename: entry.file,
  });
}
