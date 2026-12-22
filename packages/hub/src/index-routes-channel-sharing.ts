import {
  PostgresChannelSharingRepository,
  SpaceControlError,
  type ChannelPublicHistoryData,
  type ChannelReaderMeta,
} from "@xmatrix/db";
import { CHANNEL_DOCUMENT_SEPARATOR, type PublicPage, type SharedPageRead } from "@xmatrix/protocol";
import type { AuthUser } from "./auth";
import { isVisibleDocumentChunk } from "./channel-document-adapter";
import {
  buildChannelDocumentHistory,
  type ChannelBlockRevisionInput,
  type ChannelDocumentHistoryMessage,
} from "./channel-document-history";
import { appOrigin } from "./deployment-origins";
import { requestErrorResponse } from "./index-shared";
import { pageDatabaseOptions } from "./page-session-client";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import { postgresCachedMessageRoute } from "./postgres-message-authority";
import {
  deliverSharedGuestEmails,
  etagMatchesHeader,
  parsePublicationPatch,
  publicShareHeadResponse,
  publicShareHeaders,
  schedulePublicShareIndexNow,
} from "./public-share-http";
import { decodeRelayV2MessagePayloadBundle, relayV2MessageRichFieldsFromBundle } from "./relay-v2-message-record";
import { base64UrlDecodeBytes } from "./relay-v2-primitives";
import {
  hubRouter,
  optionalPositiveInt,
  PRIVATE_NO_STORE as NO_STORE,
  PUBLIC_HISTORY_HEADERS,
  readJsonObject,
  stringList,
  type HubApp,
  type HubContext,
} from "./route-helpers";
import type { Env } from "./types";

function sharingRepo(env: Env): PostgresChannelSharingRepository {
  return new PostgresChannelSharingRepository(createPostgresAuthorityDatabase(env, pageDatabaseOptions));
}

function decodeVisiblePublicBlock(
  row: ChannelReaderMeta["blocks"][number],
  fallbackAuthorLabel: (kind: "user" | "agent") => string,
) {
  try {
    const bundle = decodeRelayV2MessagePayloadBundle(base64UrlDecodeBytes(row.payloadBundleBase64));
    const metadata = relayV2MessageRichFieldsFromBundle(bundle).appMetadata ?? null;
    if (!bundle.body.trim() || !isVisibleDocumentChunk({
      messageId: row.messageId, sequence: row.sequence, position: row.position, body: bundle.body, metadata,
    })) return null;
    const kind: "user" | "agent" = row.authorKind === "agent" ? "agent" : "user";
    const snapshotName = typeof bundle.senderSnapshot?.name === "string" ? bundle.senderSnapshot.name.trim() : "";
    return { body: bundle.body, metadata, kind, label: snapshotName || fallbackAuthorLabel(kind) };
  } catch {
    return null;
  }
}

export function buildPublicChannelDocument(meta: ChannelReaderMeta): PublicPage {
  const parts: string[] = [];
  const seenAuthors = new Map<string, { kind: "user" | "agent"; label: string }>();
  for (const row of meta.blocks) {
    const decoded = decodeVisiblePublicBlock(row, () => row.authorId);
    if (!decoded) continue;
    parts.push(decoded.body);
    seenAuthors.set(`${decoded.kind}:${decoded.label}`, { kind: decoded.kind, label: decoded.label });
  }
  if (meta.truncated) {
    parts.push("> *This Flow exceeds the single-page public view limit. Open it in xMatrix to read the remaining content.*");
  }
  return {
    spaceId: meta.spaceId, spaceName: meta.spaceName, pageId: meta.channelId,
    publicId: meta.publicId ?? null, publicSlug: meta.publicSlug ?? null,
    publicHistoryEnabled: meta.publicHistoryEnabled === true, title: meta.title,
    body: parts.join(CHANNEL_DOCUMENT_SEPARATOR), headRevision: Math.max(1, parts.length),
    publishedAt: meta.publishedAt, updatedAt: meta.updatedAt,
    authors: [...seenAuthors.values()], children: [], openToJoin: false,
  };
}

function buildPublicChannelHistory(data: ChannelPublicHistoryData) {
  const messages: ChannelDocumentHistoryMessage[] = [];
  const blockRevisions = new Map<string, readonly ChannelBlockRevisionInput[]>();
  for (const row of data.blocks) {
    const decoded = decodeVisiblePublicBlock(row, (kind) => (kind === "agent" ? "Agent" : "Member"));
    if (!decoded) continue;
    messages.push({
      messageId: row.messageId, sequence: row.sequence, position: row.position, body: decoded.body,
      metadata: decoded.metadata, sentAt: row.sentAt,
      editedAt: row.updatedAt && row.updatedAt !== row.sentAt ? row.updatedAt : null,
      entityVersion: row.entityVersion ?? 1,
      from: { kind: decoded.kind, id: `${decoded.kind}:${decoded.label}`, name: decoded.label },
    });
    const rawRevs = data.blockRevisionsByMessageId.get(row.messageId);
    if (rawRevs?.length) {
      blockRevisions.set(row.messageId, rawRevs.map((rev) => ({
        revision: rev.revision, kind: rev.kind, body: rev.body, createdAt: rev.createdAt, updatedAt: rev.updatedAt,
        authors: rev.authors.map((author) => {
          const authorKind = author.kind === "agent" ? "agent" : "user";
          const authorLabel = (author.label || decoded.label).trim() || decoded.label;
          return { kind: authorKind, id: `${authorKind}:${authorLabel}`, label: authorLabel };
        }),
      })));
    }
  }
  return buildChannelDocumentHistory(messages, blockRevisions);
}

interface ResolvedChannelShareCall {
  readonly authUser: AuthUser;
  readonly spaceId: string;
  readonly channelId: string;
  readonly repo: PostgresChannelSharingRepository;
  readonly requestId: string;
}

export function registerChannelSharingRoutes(app: HubApp): void {
  const r = hubRouter(app, { headers: NO_STORE });
  const sr = hubRouter(app, {
    headers: NO_STORE,
    errors: (c, error) => error instanceof SpaceControlError
      ? c.json({ error: error.message, code: error.code }, error.status as 400 | 403 | 404 | 409)
      : requestErrorResponse(c, error),
  });
  const sharingRoute = (
    method: "get" | "put" | "post" | "delete",
    path: string,
    work: (call: ResolvedChannelShareCall, c: HubContext) => Promise<Record<string, unknown>>,
  ) => sr[method](path, { auth: "human" }, async ({ c, user }) => {
    const channelId = c.req.param("channelId") ?? "";
    const route = await postgresCachedMessageRoute(c.env, channelId, crypto.randomUUID());
    const spaceId = route?.placement.spaceId;
    if (!spaceId) return c.json({ error: "Channel not found", code: "channel_not_found" }, 404);
    return work({ authUser: user, spaceId, channelId, repo: sharingRepo(c.env), requestId: crypto.randomUUID() }, c);
  });

  sharingRoute("get", "/api/channels/:channelId/sharing", async ({ authUser, spaceId, channelId, repo, requestId }) => ({
    sharing: await repo.sharing({ requestId, spaceId, channelId, actorUserId: authUser.id }),
  }));

  sharingRoute("put", "/api/channels/:channelId/publication", async ({ authUser, spaceId, channelId, repo, requestId }, c) => {
    const patch = parsePublicationPatch(await readJsonObject(c));
    if (!patch) throw new SpaceControlError("invalid_request", 400, "published, publicSlug, or publicHistoryEnabled is required");
    const sharing = await repo.setPublication({ requestId, spaceId, channelId, actorUserId: authUser.id, ...patch });
    if (sharing.published && sharing.publicId) {
      schedulePublicShareIndexNow(c, "channel", { publicId: sharing.publicId, publicSlug: sharing.publicSlug });
    }
    return { sharing };
  });

  sharingRoute("put", "/api/channels/:channelId/suggest-only", async ({ authUser, spaceId, channelId, repo, requestId }, c) => ({
    sharing: await repo.setAgentSuggestOnly({
      requestId, spaceId, channelId, actorUserId: authUser.id, agentSuggestOnly: (await readJsonObject(c)).agentSuggestOnly === true,
    }),
  }));

  sharingRoute("post", "/api/channels/:channelId/guests", async ({ authUser, spaceId, channelId, repo, requestId }, c) => {
    const shared = await repo.addGuests({
      requestId, spaceId, channelId, actorUserId: authUser.id, emails: stringList((await readJsonObject(c)).emails),
    });
    const fallbackUrl = `${appOrigin(c.env)}/f/${encodeURIComponent(spaceId)}/${encodeURIComponent(channelId)}`;
    const told = await deliverSharedGuestEmails(c, "channel", authUser, shared, fallbackUrl);
    return { sharing: shared.sharing, sent: told.sent, failed: told.failed };
  });

  sharingRoute("delete", "/api/channels/:channelId/guests/:email", async ({ authUser, spaceId, channelId, repo, requestId }, c) => ({
    sharing: await repo.removeGuest({
      requestId, spaceId, channelId, actorUserId: authUser.id, email: decodeURIComponent(c.req.param("email") ?? ""),
    }),
  }));

  const notFound = (c: HubContext, headers: Record<string, string> = NO_STORE) =>
    c.json({ error: "Channel not found", code: "channel_not_found" }, 404, headers);

  const servePublicChannel = (
    route: string,
    loadMeta: (c: HubContext) => Promise<ChannelReaderMeta | null>,
    handleHead?: (c: HubContext, startedAt: number) => Promise<Response>,
  ) => r.get(route, {}, async ({ c }) => {
    const startedAt = Date.now();
    if (handleHead && c.req.method === "HEAD") return handleHead(c, startedAt);
    const meta = await loadMeta(c);
    if (!meta) return notFound(c);
    const headers = publicShareHeaders({ etag: meta.etag, canonicalSegment: meta.canonicalSegment, stage: "hub-read", startedAt });
    if (meta.etag && etagMatchesHeader(c.req.raw.headers.get("if-none-match"), meta.etag)) {
      return new Response(null, { status: 304, headers });
    }
    return c.json({ page: buildPublicChannelDocument(meta), present: [] }, 200, headers);
  });

  servePublicChannel("/api/public/spaces/:spaceId/channels/:channelId", (c) =>
    sharingRepo(c.env).readPublicMeta({ requestId: crypto.randomUUID(), spaceId: c.req.param("spaceId") ?? "", channelId: c.req.param("channelId") ?? "" }));
  servePublicChannel(
    "/api/public/channels/:publicId",
    (c) => sharingRepo(c.env).readPublicMetaByPublicId({ requestId: crypto.randomUUID(), publicId: c.req.param("publicId") ?? "" }),
    async (c, startedAt) => {
      const head = await sharingRepo(c.env).readPublicHeadByPublicId({ requestId: crypto.randomUUID(), publicId: c.req.param("publicId") ?? "" });
      return head
        ? publicShareHeadResponse(c.req.raw.headers.get("if-none-match"), { etag: head.etag, canonicalSegment: head.canonicalSegment, startedAt })
        : new Response(null, { status: 404, headers: NO_STORE });
    },
  );

  const hr = hubRouter(app, { headers: PUBLIC_HISTORY_HEADERS });
  const servePublicChannelHistory = (prefix: string, loadData: (c: HubContext) => Promise<ChannelPublicHistoryData | null>) => {
    hr.get(`${prefix}/history`, {}, async ({ c }) => {
      const data = await loadData(c);
      if (!data) return notFound(c, PUBLIC_HISTORY_HEADERS);
      const history = buildPublicChannelHistory(data);
      return { headRevision: history.headRevision, revisions: history.revisions };
    });
    hr.get(`${prefix}/revisions/:revision`, {}, async ({ c }) => {
      const revision = optionalPositiveInt(c.req.param("revision"));
      if (revision === undefined) return c.json({ error: "revision must be a positive integer", code: "invalid_request" }, 400, PUBLIC_HISTORY_HEADERS);
      const data = await loadData(c);
      if (!data) return notFound(c, PUBLIC_HISTORY_HEADERS);
      const snapshot = buildPublicChannelHistory(data).snapshotBody(revision);
      return snapshot
        ? { revision, body: snapshot.body, createdAt: snapshot.createdAt }
        : c.json({ error: "Revision not found", code: "revision_not_found" }, 404, PUBLIC_HISTORY_HEADERS);
    });
  };
  servePublicChannelHistory("/api/public/channels/:publicId", (c) =>
    sharingRepo(c.env).readPublicHistoryDataByPublicId({ requestId: crypto.randomUUID(), publicId: c.req.param("publicId") ?? "" }));
  servePublicChannelHistory("/api/public/spaces/:spaceId/channels/:channelId", (c) =>
    sharingRepo(c.env).readPublicHistoryData({
      requestId: crypto.randomUUID(), spaceId: c.req.param("spaceId") ?? "", channelId: c.req.param("channelId") ?? "",
    }));

  const respondSharedChannelReader = (c: HubContext, meta: ChannelReaderMeta | null) =>
    meta ? ({ page: buildPublicChannelDocument(meta), audience: meta.role, present: [] } satisfies SharedPageRead & { present: [] }) : notFound(c);

  r.get("/api/spaces/:spaceId/channels/:channelId/reader", { auth: "human" }, async ({ c, user }) =>
    respondSharedChannelReader(c, await sharingRepo(c.env).readSharedMeta({
      requestId: crypto.randomUUID(), spaceId: c.req.param("spaceId"), channelId: c.req.param("channelId"), userId: user.id, email: user.email,
    })));
  r.get("/api/share/resolve/channel/:publicId", { auth: "any" }, async ({ c, user }) => {
    const run = user.agentRun;
    const principalId = run ? (run.instanceId ?? "") : user.id;
    const target = principalId
      ? await sharingRepo(c.env).resolveByPublicId({
          requestId: crypto.randomUUID(), publicId: c.req.param("publicId") ?? "",
          principalKind: run ? "agent" : "user", principalId, email: user.email,
        })
      : null;
    return target ? { target } : notFound(c);
  });
  r.get("/api/channels/:publicId/reader", { auth: "human" }, async ({ c, user }) =>
    respondSharedChannelReader(c, await sharingRepo(c.env).readSharedMetaByPublicId({
      requestId: crypto.randomUUID(), publicId: c.req.param("publicId") ?? "", userId: user.id, email: user.email,
    })));
}
