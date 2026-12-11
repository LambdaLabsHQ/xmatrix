import type { Context, Hono } from "hono";
import {
  PostgresChannelSharingRepository,
  SpaceControlError,
  type ChannelReaderMeta,
} from "@xmatrix/db";
import {
  CHANNEL_DOCUMENT_SEPARATOR,
  parseSupersededBlock,
  unifiedSharePath,
  type PublicPage,
  type SharedPageRead,
} from "@xmatrix/protocol";
import { isVisibleDocumentChunk } from "./channel-document-adapter";
import { appOrigin, shareSiteOrigin } from "./deployment-origins";
import { pageDatabaseOptions } from "./index-routes-pages";
import { jsonErrors, requireAuth, requireHumanAuth } from "./index-shared";
import { sendPageShareEmails } from "./page-share-email";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import { postgresCachedMessageRoute } from "./postgres-message-authority";
import {
  decodeRelayV2MessagePayloadBundle,
  relayV2MessageRichFieldsFromBundle,
} from "./relay-v2-message-record";
import { base64UrlDecodeBytes } from "./relay-v2-primitives";
import { jsonBody } from "./route-json";
import { etagMatchesHeader, publicShareHeadResponse, publicShareHeaders } from "./public-share-http";
import type { AuthUser } from "./auth";
import type { Env } from "./types";

const NO_STORE = { "cache-control": "private, no-store" };

function sharingRepo(env: Env): PostgresChannelSharingRepository {
  return new PostgresChannelSharingRepository(createPostgresAuthorityDatabase(env, pageDatabaseOptions));
}

/** Projects a channel's decoded visible blocks into a `PublicPage` payload for `/f/<space>/<channel>`. */
export function buildPublicChannelDocument(meta: ChannelReaderMeta): PublicPage {
  const parts: string[] = [];
  const seenAuthors = new Map<string, { kind: "user" | "agent"; label: string }>();

  for (const row of meta.blocks) {
    try {
      const bundle = decodeRelayV2MessagePayloadBundle(base64UrlDecodeBytes(row.payloadBundleBase64));
      const rich = relayV2MessageRichFieldsFromBundle(bundle);
      if (!isVisibleDocumentChunk({
        messageId: row.messageId,
        sequence: row.sequence,
        position: row.position,
        body: bundle.body,
        metadata: rich.appMetadata ?? null,
      })) {
        continue;
      }
      if (!bundle.body.trim()) continue;
      if (parseSupersededBlock(bundle.body)) continue;
      parts.push(bundle.body);
      const kind: "user" | "agent" = row.authorKind === "agent" ? "agent" : "user";
      const snapshotName = typeof bundle.senderSnapshot?.name === "string" ? bundle.senderSnapshot.name.trim() : "";
      const label = snapshotName || row.authorId;
      seenAuthors.set(`${kind}:${label}`, { kind, label });
    } catch {
      // Skip unreadable archived/corrupt payload rows in public projection.
    }
  }

  if (meta.truncated) {
    parts.push("> *This Flow exceeds the single-page public view limit. Open it in xMatrix to read the remaining content.*");
  }

  return {
    spaceId: meta.spaceId,
    spaceName: meta.spaceName,
    pageId: meta.channelId,
    publicId: meta.publicId ?? null,
    publicSlug: meta.publicSlug ?? null,
    title: meta.title,
    body: parts.join(CHANNEL_DOCUMENT_SEPARATOR),
    headRevision: Math.max(1, parts.length),
    updatedAt: meta.updatedAt,
    authors: [...seenAuthors.values()],
    children: [],
    openToJoin: false,
  };
}

interface ResolvedChannelShareCall {
  readonly authUser: AuthUser;
  readonly spaceId: string;
  readonly channelId: string;
  readonly repo: PostgresChannelSharingRepository;
  readonly requestId: string;
}

function handleChannelSharing(
  c: Context<{ Bindings: Env }>,
  work: (call: ResolvedChannelShareCall) => Promise<Record<string, unknown>>,
): Promise<Response> {
  return jsonErrors(c, async () => {
    const authUser = requireHumanAuth(await requireAuth(c.req.raw, c.env));
    const channelId = c.req.param("channelId") ?? "";
    const route = await postgresCachedMessageRoute(c.env, channelId, crypto.randomUUID());
    const spaceId = route?.placement.spaceId;
    if (!spaceId) return c.json({ error: "Channel not found", code: "channel_not_found" }, 404);
    try {
      const payload = await work({
        authUser,
        spaceId,
        channelId,
        repo: sharingRepo(c.env),
        requestId: crypto.randomUUID(),
      });
      return c.json(payload, 200, NO_STORE);
    } catch (error) {
      if (error instanceof SpaceControlError) {
        return c.json({ error: error.message, code: error.code }, error.status as 400 | 403 | 404 | 409);
      }
      throw error;
    }
  });
}

/**
 * Flow sharing, public publication (`/f/<space>/<channel>`), external guests,
 * and Agent suggest-only governance routes (M3B).
 */
export function registerChannelSharingRoutes(app: Hono<{ Bindings: Env }>): void {
  app.get("/api/channels/:channelId/sharing", (c) =>
    handleChannelSharing(c, async ({ authUser, spaceId, channelId, repo, requestId }) => ({
      sharing: await repo.sharing({ requestId, spaceId, channelId, actorUserId: authUser.id }),
    })),
  );

  app.put("/api/channels/:channelId/publication", (c) =>
    handleChannelSharing(c, async ({ authUser, spaceId, channelId, repo, requestId }) => {
      const body = await jsonBody(c);
      const published = typeof body.published === "boolean" ? body.published : undefined;
      const publicSlug = "publicSlug" in body
        ? (typeof body.publicSlug === "string" || body.publicSlug === null ? body.publicSlug : undefined)
        : undefined;
      if (published === undefined && publicSlug === undefined) {
        throw new SpaceControlError("invalid_request", 400, "published or publicSlug is required");
      }
      return {
        sharing: await repo.setPublication({
          requestId,
          spaceId,
          channelId,
          actorUserId: authUser.id,
          ...(published !== undefined ? { published } : {}),
          ...(publicSlug !== undefined ? { publicSlug } : {}),
        }),
      };
    }),
  );

  app.put("/api/channels/:channelId/suggest-only", (c) =>
    handleChannelSharing(c, async ({ authUser, spaceId, channelId, repo, requestId }) => {
      const body = await jsonBody(c);
      return {
        sharing: await repo.setAgentSuggestOnly({
          requestId, spaceId, channelId, actorUserId: authUser.id, agentSuggestOnly: body.agentSuggestOnly === true,
        }),
      };
    }),
  );

  app.post("/api/channels/:channelId/guests", (c) =>
    handleChannelSharing(c, async ({ authUser, spaceId, channelId, repo, requestId }) => {
      const body = await jsonBody(c);
      const emails = Array.isArray(body.emails)
        ? body.emails.filter((entry): entry is string => typeof entry === "string")
        : [];
      const shared = await repo.addGuests({
        requestId, spaceId, channelId, actorUserId: authUser.id, emails,
      });
      const url = shared.sharing.publicId
        ? `${shareSiteOrigin(c.env)}${unifiedSharePath("channel", {
            publicId: shared.sharing.publicId,
            publicSlug: shared.sharing.publicSlug,
            title: shared.title,
            published: shared.sharing.published,
          })}`
        : `${appOrigin(c.env)}/f/${encodeURIComponent(spaceId)}/${encodeURIComponent(channelId)}`;
      const told = shared.added.length > 0
        ? await sendPageShareEmails(c.env, [...shared.added], {
            sharedBy: authUser.name?.trim() || authUser.email,
            spaceName: shared.spaceName,
            title: shared.title,
            url,
          })
        : { sent: [], failed: [] };
      return { sharing: shared.sharing, sent: told.sent, failed: told.failed };
    }),
  );

  app.delete("/api/channels/:channelId/guests/:email", (c) =>
    handleChannelSharing(c, async ({ authUser, spaceId, channelId, repo, requestId }) => ({
      sharing: await repo.removeGuest({
        requestId,
        spaceId,
        channelId,
        actorUserId: authUser.id,
        email: decodeURIComponent(c.req.param("email")),
      }),
    })),
  );

  // Anonymous public read-only view for published open Flows (`/f/<space>/<channel>` and `/f/<slug>-<publicId>`).
  const servePublicChannel = (
    route: string,
    loadMeta: (c: Context<{ Bindings: Env }>) => Promise<ChannelReaderMeta | null>,
    handleHead?: (c: Context<{ Bindings: Env }>, startedAt: number) => Promise<Response>,
  ) => app.get(route, (c) => jsonErrors(c, async () => {
    const startedAt = Date.now();
    // Hono dispatches `HEAD` through `app.get` handlers; branch here so edge revalidation
    // stays metadata-only without decoding channel message payloads.
    if (handleHead && c.req.method === "HEAD") {
      return handleHead(c, startedAt);
    }
    const meta = await loadMeta(c);
    if (!meta) return c.json({ error: "Channel not found", code: "channel_not_found" }, 404, NO_STORE);
    const headers = publicShareHeaders({
      etag: meta.etag,
      canonicalSegment: meta.canonicalSegment,
      stage: "hub-read",
      startedAt,
    });
    if (meta.etag && etagMatchesHeader(c.req.raw.headers.get("if-none-match"), meta.etag)) {
      return new Response(null, { status: 304, headers });
    }
    return c.json({ page: buildPublicChannelDocument(meta), present: [] }, 200, headers);
  }));

  servePublicChannel("/api/public/spaces/:spaceId/channels/:channelId", (c) =>
    sharingRepo(c.env).readPublicMeta({
      requestId: crypto.randomUUID(),
      spaceId: c.req.param("spaceId") ?? "",
      channelId: c.req.param("channelId") ?? "",
    }),
  );

  servePublicChannel(
    "/api/public/channels/:publicId",
    (c) =>
      sharingRepo(c.env).readPublicMetaByPublicId({
        requestId: crypto.randomUUID(),
        publicId: c.req.param("publicId") ?? "",
      }),
    async (c, startedAt) => {
      const head = await sharingRepo(c.env).readPublicHeadByPublicId({
        requestId: crypto.randomUUID(),
        publicId: c.req.param("publicId") ?? "",
      });
      if (!head) return new Response(null, { status: 404, headers: NO_STORE });
      return publicShareHeadResponse(c.req.raw.headers.get("if-none-match"), {
        etag: head.etag,
        canonicalSegment: head.canonicalSegment,
        startedAt,
      });
    },
  );

  const respondSharedChannelReader = (c: Context<{ Bindings: Env }>, meta: ChannelReaderMeta | null) => {
    if (!meta) return c.json({ error: "Channel not found", code: "channel_not_found" }, 404, NO_STORE);
    const response: SharedPageRead & { present: [] } = {
      page: buildPublicChannelDocument(meta),
      audience: meta.role,
      present: [],
    };
    return c.json(response, 200, NO_STORE);
  };

  // Signed-in reader view for Space members or invited email guests (`/f/<space>/<channel>`).
  app.get("/api/spaces/:spaceId/channels/:channelId/reader", (c) => jsonErrors(c, async () => {
    const authUser = requireHumanAuth(await requireAuth(c.req.raw, c.env));
    const meta = await sharingRepo(c.env).readSharedMeta({
      requestId: crypto.randomUUID(),
      spaceId: c.req.param("spaceId"),
      channelId: c.req.param("channelId"),
      userId: authUser.id,
      email: authUser.email,
    });
    return respondSharedChannelReader(c, meta);
  }));

  // Authorized short-ID resolution for `/f/<seg>` links (humans and Agent Runs).
  // Missing and unauthorized targets both answer 404 so existence is never leaked.
  app.get("/api/share/resolve/channel/:publicId", (c) => jsonErrors(c, async () => {
    const authUser = await requireAuth(c.req.raw, c.env);
    const run = authUser.agentRun;
    const principalKind = run ? "agent" : "user";
    const principalId = run ? (run.instanceId ?? "") : authUser.id;
    const target = principalId
      ? await sharingRepo(c.env).resolveByPublicId({
          requestId: crypto.randomUUID(),
          publicId: c.req.param("publicId") ?? "",
          principalKind,
          principalId,
          email: authUser.email,
        })
      : null;
    if (!target) return c.json({ error: "Channel not found", code: "channel_not_found" }, 404, NO_STORE);
    return c.json({ target }, 200, NO_STORE);
  }));

  // Signed-in reader view by opaque 12-char `publicId` (`/f/<seg>`).
  app.get("/api/channels/:publicId/reader", (c) => jsonErrors(c, async () => {
    const authUser = requireHumanAuth(await requireAuth(c.req.raw, c.env));
    const meta = await sharingRepo(c.env).readSharedMetaByPublicId({
      requestId: crypto.randomUUID(),
      publicId: c.req.param("publicId") ?? "",
      userId: authUser.id,
      email: authUser.email,
    });
    return respondSharedChannelReader(c, meta);
  }));
}
