import { pageSectionEditGate } from "@xmatrix/core-mbt";
import {
  describePageConversations,
  MAX_PAGE_CONVERSATIONS,
  PageControlError,
  pageTitle,
  renamedPageBody,
  type DatabaseTransaction,
  type PagePrincipal,
} from "@xmatrix/db";
import {
  classifyCrystallizeTarget,
  formatPageCommentResolveMessage,
  formatPageDiscussionResolveMessage,
  immutableContentObjectKey,
  pageFileEntry,
  pageFileReferences,
  pageLineDiff,
  pageMediaFile,
  pageMediaReferences,
  pageOutline,
  pageSection,
  parsePageCommentCrystallizeRequest,
  parsePageDiscussionCrystallizeRequest,
  replacePageSection,
  selectPageDiscussionResolver,
  spaceVisibilityScope,
  utf8ByteLength,
  type PageAwareness,
  type PageBlame,
  type PageChanges,
  type PageCommentStatus,
  type PageConversation,
  type PageLink,
  type PageLinkAnchor,
  type PageTreeActivity,
  type PublicPage,
} from "@xmatrix/protocol";
import { canonicalPageMarkdown } from "@xmatrix/protocol/page-document";
import type { Hono } from "hono";
import * as Y from "yjs";
import { messageMutationActor } from "./agent-run-channel-delegation";
import type { AuthUser } from "./auth";
import {
  evaluateCrystallizePlan,
  pickPageCommentCrystallizeChannel,
  resolvePageCommentAnchor,
} from "./channel-inline-comments";
import { appOrigin } from "./deployment-origins";
import { embeddedGitHubFileRouteResponse } from "./embedded-github-file";
import { ServiceUnavailable } from "./error-contract";
import { publishPreReviewVerdict } from "./github-pre-review";
import { commitCrystallizeTriggerMessage, loadChannelResolverInstances } from "./index-routes-channel-inline-comments";
import { requireAuth } from "./index-shared";
import { syncPageFacts } from "./norn-facts";
import { nornBlocks, nornFactBlocks } from "./norn-host";
import { syncPagePrograms } from "./norn-page-programs";
import { PAGE_ASSISTANT_OUTPUT_PATH, parsePageAssistantOutput } from "./page-assistant-output";
import { briefingTimeZone, pageBriefing } from "./page-briefing";
import { tellPageCoWriter } from "./page-co-write-instruction";
import { pageConversation, pageTreeDiscussions, workingBySection } from "./page-conversations";
import { PAGE_DOCUMENT_FRAGMENT, pageFragmentMarkdown, type PageSessionPresent } from "./page-session";
import {
  authorizePageMediaCommit,
  linkedPages,
  pageDatabaseOptions,
  pageRepository as repository,
  pageSessionStub as pageSession,
  recordMemoryCursorTrail,
  sessionCall,
  sessionPrincipal,
} from "./page-session-client";
import { PAGE_SESSION_HEARTBEAT_PING, PAGE_SESSION_SUBPROTOCOL_PREFIX } from "./page-session-do";
import { evictCachedMessageRoute, postgresCachedMessageRoute } from "./postgres-message-authority";
import { relayResponse } from "./private-response";
import {
  deliverSharedGuestEmails,
  etagMatchesHeader,
  parsePublicationPatch,
  publicShareHeadResponse,
  publicShareHeaders,
  schedulePublicShareIndexNow,
} from "./public-share-http";
import { r2ObjectResponse, readR2Object } from "./r2-range-response";
import { relayRuntimeCellNamed, relayRuntimeOwnerCellName } from "./relay-authority-locator";
import { relayContentRepository } from "./relay-r2-upload-private-api";
import { base64DecodeBytes, base64UrlEncodeBytes } from "./relay-v2-primitives";
import {
  hubRouter,
  integerValue as integer,
  NO_STORE,
  optionalPositiveInt,
  ownerUserIdOf,
  plainObject,
  PUBLIC_HISTORY_HEADERS,
  readJsonObject as json,
  stringList,
  trimmedString,
  waitUntilSafe,
  wsTicketHeaders,
  type ChannelMutationActor,
  type HubContext,
} from "./route-helpers";
import { authorityFailure, runPrincipalOf } from "./run-principal";
import { readAgentChannelAnchor, scheduleAgentRunAttention } from "./runtime-transport/agent-attention";
import { RELAY_RUNTIME_CELL_HEADER } from "./runtime-transport/runtime-cell-locator";
import {
  applySpaceDreamProposal,
  markSpaceDreamProposal,
  readSpaceDream,
  setSpaceDreamRulesPage,
  triggerSpaceDream,
} from "./space-dream";
import {
  initializeSpaceLiveOverview,
  readSpaceLiveOverview,
  rotateSpaceLiveOverview,
  updateSpaceLiveOverview,
} from "./space-live-overview";
import { getChannel } from "./space-reads";
import type { Env } from "./types";
import { notifyWorkspaceResource } from "./workspace-resource-notification";

export {
  authorizePageMediaCommit,
  linkedPages,
  pageDatabaseOptions,
  recordMemoryCursorTrail,
  sessionCall,
  sessionPrincipal,
};

const MAX_STARTED_DOCUMENT_BYTES = 1024 * 1024;
const PUBLIC_SESSION_PRESENCE_TIMEOUT_MS = 120;

function linkedConversations(spaceId: string) {
  return async (tx: DatabaseTransaction, userId: string, links: readonly PageLink[]): Promise<PageConversation[]> => {
    const conversationIds = [...new Set(links.map((link) => link.conversationId))].slice(0, MAX_PAGE_CONVERSATIONS);
    return (await describePageConversations(tx, spaceId, userId, conversationIds)).map(pageConversation);
  };
}

function failure(c: HubContext, error: unknown): Response {
  return authorityFailure(c, error, error instanceof PageControlError ? error.detail : undefined);
}

async function pageErrorFromResponse(response: Response): Promise<PageControlError> {
  const payload = await response.clone().json().catch(() => null) as { error?: unknown; code?: unknown } | null;
  return new PageControlError(
    trimmedString(payload?.code) ?? "channel_dispatch_failed",
    response.status || 400,
    trimmedString(payload?.error),
  );
}

function noSuchSection(sectionId: string): PageControlError {
  return new PageControlError(
    "page_section_not_found",
    404,
    `The page has no section \`${sectionId.slice(0, 200)}\` at that revision; read its outline for the sections it has`,
  );
}

function presentSummary(list: PageSessionPresent[]) {
  return list.map(({ name, color, kind, activity }) => ({ name, color, kind, activity }));
}

function assertNullableString(value: unknown, field: string): void {
  if (value !== undefined && value !== null && typeof value !== "string") {
    throw new PageControlError("invalid_request", 400, `${field} must be a string or null`);
  }
}

function assertOptionalBoolean(value: unknown, field: string): void {
  if (value !== undefined && typeof value !== "boolean") {
    throw new PageControlError("invalid_request", 400, `${field} must be a boolean`);
  }
}

async function requireCrystallizeAudienceContainment(
  env: Env,
  input: {
    spaceId: string;
    pageId: string;
    channelId: string;
    pagePrincipal: PagePrincipal;
    channelPrincipal: Parameters<typeof getChannel>[1]["principal"];
  },
): Promise<void> {
  const access = await repository(env).access({
    requestId: crypto.randomUUID(),
    spaceId: input.spaceId,
    pageId: input.pageId,
    principal: input.pagePrincipal,
  });
  if (!(access.effectivelyRestricted ?? access.accessMode === "restricted")) return;
  const { channel } = await getChannel(env, {
    channelId: input.channelId,
    spaceId: input.spaceId,
    principal: input.channelPrincipal,
    includeQuota: false,
  });
  const mode = typeof (channel as Record<string, unknown>).mode === "string"
    ? String((channel as Record<string, unknown>).mode) : "open";
  if (mode !== "closed") {
    throw new PageControlError("restricted_page_channel_mismatch", 403, "A restricted page cannot be crystallized into an open channel.");
  }
}

async function callerPageContext(c: HubContext) {
  const spaceId = c.req.param("spaceId")!;
  const pageId = c.req.param("pageId")!;
  const authUser = await requireAuth(c.req.raw, c.env);
  return {
    spaceId, pageId, authUser,
    req: { requestId: crypto.randomUUID(), spaceId, pageId, principal: runPrincipalOf(authUser) },
  };
}

async function accessAsCaller(c: HubContext) {
  const { spaceId, pageId, authUser, req } = await callerPageContext(c);
  return { spaceId, pageId, authUser, page: await repository(c.env).access(req) };
}

async function readAsCaller(c: HubContext) {
  const { spaceId, pageId, authUser, req } = await callerPageContext(c);
  return { spaceId, pageId, authUser, page: (await repository(c.env).read(req)).page };
}

async function readHeldPageAsset(
  c: HubContext,
  input: {
    spaceId: string;
    pageId: string;
    contentHash: string;
    referenced: boolean;
    allowUnsaved: boolean;
    notFoundError: string;
    notFoundCode: string;
    unavailableError: string;
    cacheControl: string;
    checkNotModified?: boolean;
  },
) {
  const notFound = () => c.json({ error: input.notFoundError, code: input.notFoundCode }, 404, NO_STORE);
  if (!input.referenced && !input.allowUnsaved) return notFound();
  const holding = await relayContentRepository(c.env).pageMediaHolding({
    requestId: crypto.randomUUID(), spaceId: input.spaceId, pageId: input.pageId, contentHash: input.contentHash,
  });
  if (!(input.referenced ? (holding.heldForPage || holding.heldByOpenPage) : holding.heldForPage)) return notFound();
  const bucket = c.env.RELAY_PAYLOAD_BUCKET;
  if (!bucket) throw new ServiceUnavailable("private_storage_unavailable", input.unavailableError);
  const etag = `"${input.contentHash}"`;
  if (input.checkNotModified && !c.req.raw.headers.has("range") && etagMatchesHeader(c.req.raw.headers.get("if-none-match"), etag)) {
    return new Response(null, {
      status: 304,
      headers: { "cache-control": input.cacheControl, "x-content-type-options": "nosniff", etag },
    });
  }
  const key = immutableContentObjectKey(spaceVisibilityScope(input.spaceId), input.contentHash);
  const { object, ranged } = await readR2Object(bucket, key, c.req.raw.headers);
  return object ? { object, ranged, etag } : notFound();
}

async function pageMediaResponse(
  c: HubContext,
  input: { spaceId: string; pageId: string; body: string; unsaved: boolean; cacheControl: string },
): Promise<Response> {
  const media = pageMediaFile(c.req.param("file") ?? "");
  if (!media) return c.json({ error: "Not a file pages show", code: "invalid_request" }, 400);
  const asset = await readHeldPageAsset(c, {
    spaceId: input.spaceId, pageId: input.pageId, contentHash: media.contentHash,
    referenced: pageMediaReferences(input.body).includes(media.file), allowUnsaved: input.unsaved,
    notFoundError: "The page does not show this file", notFoundCode: "page_media_not_found",
    unavailableError: "Page media is unavailable", cacheControl: input.cacheControl, checkNotModified: true,
  });
  if (asset instanceof Response) return asset;
  return r2ObjectResponse(asset.object, asset.ranged, new Headers({
    "content-type": media.mimeType, "cache-control": input.cacheControl,
    "x-content-type-options": "nosniff", etag: asset.etag,
  }));
}

async function pageFileResponse(
  c: HubContext,
  input: { spaceId: string; pageId: string; body: string; cacheControl: string },
): Promise<Response> {
  const entry = pageFileEntry(c.req.param("file") ?? "");
  if (!entry) return c.json({ error: "Not a supported page file attachment", code: "invalid_request" }, 400);
  const asset = await readHeldPageAsset(c, {
    spaceId: input.spaceId, pageId: input.pageId, contentHash: entry.contentHash,
    referenced: pageFileReferences(input.body).includes(entry.file), allowUnsaved: false,
    notFoundError: "The page does not hold this file", notFoundCode: "page_file_not_found",
    unavailableError: "Page attachments are unavailable", cacheControl: input.cacheControl,
  });
  if (asset instanceof Response) return asset;
  const baseName = (c.req.query("name") ?? entry.file).replace(/[\r\n"/\\]/gu, "_").trim().slice(0, 180) || entry.file;
  const dotIndex = entry.file.lastIndexOf(".");
  const dotExt = dotIndex >= 0 ? entry.file.slice(dotIndex) : "";
  const rawName = dotExt && !baseName.toLowerCase().endsWith(dotExt) ? `${baseName}${dotExt}` : baseName;
  const asciiName = rawName.replace(/[^\x20-\x7e]/gu, "_") || entry.file;
  return r2ObjectResponse(asset.object, asset.ranged, new Headers({
    "content-type": entry.mimeType,
    "content-disposition": `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(rawName)}`,
    "content-security-policy": "default-src 'none'; sandbox",
    "cache-control": input.cacheControl,
    "x-content-type-options": "nosniff",
    etag: asset.etag,
  }));
}

function startedDocument(encoded: string): { update: Uint8Array; markdown: string } {
  const invalid = () => new PageControlError("invalid_page_document", 400, "document is a page's Yjs document state");
  let bytes: Uint8Array;
  try { bytes = base64DecodeBytes(encoded); }
  catch { throw invalid(); }
  if (bytes.length > MAX_STARTED_DOCUMENT_BYTES) throw invalid();
  const doc = new Y.Doc();
  try {
    Y.applyUpdate(doc, bytes);
    if (doc.store.pendingStructs || doc.store.pendingDs) throw invalid();
    if ([...doc.share.keys()].some((name) => name !== PAGE_DOCUMENT_FRAGMENT)) throw invalid();
    return { update: Y.encodeStateAsUpdate(doc), markdown: pageFragmentMarkdown(doc.getXmlFragment(PAGE_DOCUMENT_FRAGMENT)) };
  } catch (error) {
    throw error instanceof PageControlError ? error : invalid();
  } finally {
    doc.destroy();
  }
}

async function renamePage(env: Env, spaceId: string, pageId: string, authUser: AuthUser, title: string): Promise<void> {
  const name = pageTitle(title);
  for (let attempt = 0; attempt < 2; attempt++) {
    const { page } = await repository(env).read({
      requestId: crypto.randomUUID(), spaceId, pageId, principal: runPrincipalOf(authUser),
    });
    if (page.title === name) return;
    const response = await sessionCall(env, spaceId, pageId, "/internal/edit", {
      principal: sessionPrincipal(authUser), baseRevision: page.headRevision,
      body: renamedPageBody(page.body, name), conversationIds: [],
    });
    if (response.ok) return;
    if (response.status === 409 && attempt === 0) continue;
    const refusal = await response.json().catch(() => ({})) as { error?: string; code?: string };
    throw new PageControlError(refusal.code ?? "page_rename_failed", response.status, refusal.error ?? "The page could not be renamed");
  }
}

async function refreshSession(
  env: Env,
  spaceId: string,
  pageId: string,
  authUser: AuthUser,
  settings: { agentSuggestOnly?: boolean; redact?: { needle: string; replacement: string }; replace?: boolean } = {},
): Promise<void> {
  if (!env.RELAY_PAGE_SESSION) return;
  await sessionCall(env, spaceId, pageId, "/internal/reload", { principal: sessionPrincipal(authUser), ...settings });
}

async function sessionResponse(c: HubContext, work: () => Promise<Response>): Promise<Response> {
  try {
    return relayResponse(await work(), { "content-type": "application/json", ...NO_STORE });
  } catch (error) {
    return failure(c, error);
  }
}

async function sessionPresent(env: Env, spaceId: string, pageId: string): Promise<PageSessionPresent[]> {
  if (!env.RELAY_PAGE_SESSION) return [];
  return pageSession(env, spaceId, pageId).fetch(new Request("https://page-session/internal/presence"))
    .then((response) => (response.ok ? (response.json() as Promise<{ present: PageSessionPresent[] }>) : { present: [] }))
    .then((result) => result.present, () => []);
}

async function sessionPresentBounded(env: Env, spaceId: string, pageId: string): Promise<PageSessionPresent[]> {
  if (!env.RELAY_PAGE_SESSION) return [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      sessionPresent(env, spaceId, pageId),
      new Promise<PageSessionPresent[]>((resolve) => { timer = setTimeout(() => resolve([]), PUBLIC_SESSION_PRESENCE_TIMEOUT_MS); }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

export function registerPageRoutes(app: Hono<{ Bindings: Env }>): void {
  const base = "/api/spaces/:spaceId/pages";
  const r = hubRouter(app, { errors: "authority", headers: NO_STORE });
  const repo = (c: HubContext) => repository(c.env);
  const spaceIdOf = (c: HubContext) => c.req.param("spaceId")!;
  const pageIdOf = (c: HubContext) => c.req.param("pageId")!;
  const invalid = (detail: string) => new PageControlError("invalid_request", 400, detail);
  const spaceReq = (c: HubContext, principal: PagePrincipal) => ({
    requestId: crypto.randomUUID(), spaceId: spaceIdOf(c), principal,
  });
  const pageReq = (c: HubContext, principal: PagePrincipal) => ({
    ...spaceReq(c, principal), pageId: pageIdOf(c),
  });
  const overviewHuman = (who: PagePrincipal) => {
    if (who.kind !== "user") throw new PageControlError("page_overview_human_only", 403);
    return who.id;
  };
  const notifyAgentPageView = (
    c: HubContext,
    authUser: AuthUser,
    spaceId: string,
    pageId: string,
    opts: {
      blockId?: string;
      commentId?: string;
      verb?: "reading" | "writing" | "editing";
      conversationId?: string;
      object?: string;
      includeActivity?: boolean;
    },
  ) => {
    const run = authUser.agentRun;
    if (!run) return;
    const verb = opts.verb ?? "reading";
    const trimmedBlock = opts.blockId?.trim() ?? "";
    const trimmedComment = opts.commentId?.trim() ?? "";
    scheduleAgentRunAttention(c, run, {
      containerKind: "page",
      containerId: pageId,
      blockId: trimmedComment || trimmedBlock || pageId,
      verb,
      source: verb === "reading" ? "explicit_read" : "explicit_write",
      ...(opts.object ? { object: opts.object } : {}),
    });
    if (c.env.RELAY_PAGE_SESSION) {
      waitUntilSafe(c, sessionCall(c.env, spaceId, pageId, "/internal/view", {
        principal: sessionPrincipal(authUser, opts.conversationId ?? run.channelId),
        blockId: trimmedBlock,
        ...(opts.includeActivity ? { activity: verb === "reading" ? "viewing" : verb } : {}),
        ...(trimmedComment ? { commentId: trimmedComment } : {}),
      }));
    }
  };
  const withCachedChannelRoute = async <T>(
    env: Env,
    channelId: string,
    tag: string,
    execute: (requestId: string, spaceId?: string) => Promise<T>,
  ): Promise<T> => {
    const requestId = crypto.randomUUID();
    const { placement, fromCache } = await postgresCachedMessageRoute(env, channelId, `${tag}:${requestId}`);
    try {
      return await execute(requestId, placement.spaceId);
    } catch (error) {
      if (fromCache && error instanceof PageControlError && error.status === 404) {
        evictCachedMessageRoute(env, channelId);
        return execute(crypto.randomUUID(), undefined);
      }
      throw error;
    }
  };

  r.post("/api/channels/:channelId/page-output", { auth: "any" }, async ({ c, user: auth }) => {
    const bound = auth.agentRun;
    if (!bound?.instanceId || bound.channelId !== c.req.param("channelId")) {
      return c.json({ error: "Assistant output requires this Channel's exact Run" }, 403, NO_STORE);
    }
    const raw = await c.req.text();
    if (raw.length > 32_768) return c.json({ error: "Assistant output is too large" }, 413, NO_STORE);
    let value: unknown;
    try { value = JSON.parse(raw); }
    catch { return c.json({ error: "Invalid assistant output JSON" }, 400, NO_STORE); }
    const input = parsePageAssistantOutput(value);
    const ownerCell = relayRuntimeOwnerCellName(bound.ownerUserId);
    if (!input || !ownerCell) return c.json({ error: "Invalid assistant output" }, 400, NO_STORE);
    const response = await relayRuntimeCellNamed(c.env, ownerCell).fetch(new Request(`https://runtime${PAGE_ASSISTANT_OUTPUT_PATH}`, {
      method: "POST",
      headers: { "content-type": "application/json", [RELAY_RUNTIME_CELL_HEADER]: ownerCell },
      body: JSON.stringify({ spaceId: bound.spaceId, principal: sessionPrincipal(auth), input }),
    }));
    if (response.ok && input.type === "text" && input.target?.page) {
      scheduleAgentRunAttention(c, bound, {
        containerKind: "page", containerId: input.target.page, blockId: input.target.page,
        verb: "writing", source: "explicit_write",
      });
    }
    return relayResponse(response, NO_STORE);
  });

  const claimsRemoved = (c: HubContext) => c.json({
    code: "page_claims_removed",
    error: "Page claims were removed: nothing is claimed, released or settled any more. "
      + "Carry on with the work, and update the page when your work changes what it says.",
  }, 410, NO_STORE);
  app.on(["GET", "POST"], `${base}/:pageId/claims`, claimsRemoved);
  app.delete(`${base}/:pageId/claims/:claimId`, claimsRemoved);
  app.post("/api/channels/:channelId/page-writeback", claimsRemoved);

  r.get("/api/channels/:channelId/page-space", { auth: "principal" }, ({ c, principal }) =>
    repo(c).spaceOfConversation({ requestId: crypto.randomUUID(), conversationId: c.req.param("channelId"), principal }));

  r.get(base, { auth: "principal" }, ({ c, principal }) => repo(c).tree(spaceReq(c, principal)));

  r.get(`${base}/search`, { auth: "principal" }, async ({ c, user: authUser, principal }) => {
    const query = c.req.query("query") ?? "";
    const result = await repo(c).search({ ...spaceReq(c, principal), query });
    if (authUser.agentRun && result.results.length > 0) {
      const top = result.results[0]!;
      scheduleAgentRunAttention(c, authUser.agentRun, {
        containerKind: "page", containerId: top.pageId, blockId: top.blockId.trim() || top.pageId,
        verb: "reading", source: "explicit_read", object: query.trim().slice(0, 120) || undefined,
      });
    }
    return result;
  });

  r.get(`${base}/recent-changes`, { auth: "principal" }, ({ c, principal }) => {
    const limit = c.req.query("limit");
    return repo(c).recentChanges({ ...spaceReq(c, principal), ...(limit ? { limit: Number(limit) } : {}) });
  });

  r.get(`${base}/overview`, { auth: "principal" }, ({ c, principal }) => repo(c).overview(spaceReq(c, principal)));
  const overviewSpace = (c: HubContext, principal: PagePrincipal) => ({ spaceId: spaceIdOf(c), userId: overviewHuman(principal) });
  r.post(`${base}/overview/briefing`, { auth: "principal" }, async ({ c, principal }) => {
    const body = await json(c);
    const offset = Number.isSafeInteger(body.offsetMinutes) && Math.abs(body.offsetMinutes as number) <= 14 * 60
      ? (body.offsetMinutes as number) : 0;
    return pageBriefing(c.env, {
      ...overviewSpace(c, principal), offsetMinutes: offset, timeZone: briefingTimeZone(body.timeZone),
      from: typeof body.from === "string" ? body.from : "", to: typeof body.to === "string" ? body.to : "",
    });
  });
  r.put(`${base}/overview/seen`, { auth: "principal" }, async ({ c, principal }) => {
    const body = await json(c);
    return repo(c).markOverviewSeen({ ...spaceReq(c, principal), through: typeof body.through === "string" ? body.through : "" });
  });
  r.put(`${base}/overview/handled`, { auth: "principal" }, async ({ c, principal }) => {
    const body = await json(c);
    return repo(c).markResultHandled({
      ...spaceReq(c, principal),
      pageId: typeof body.pageId === "string" ? body.pageId : "",
      revision: integer(body.revision),
      ...(typeof body.conversationId === "string" ? { conversationId: body.conversationId } : {}),
    });
  });

  r.get(`${base}/overview/dream`, { auth: "principal" }, ({ c, principal }) => readSpaceDream(c.env, overviewSpace(c, principal)));
  r.post(`${base}/overview/dream/run`, { auth: "principal" }, async ({ c, principal }) =>
    (await triggerSpaceDream(c.env, { ...overviewSpace(c, principal), triggerKind: "manual" })).read);
  r.put(`${base}/overview/dream/rules`, { auth: "principal" }, async ({ c, principal }) => {
    const target = overviewSpace(c, principal);
    const body = await json(c);
    if (body.pageId !== null && typeof body.pageId !== "string") throw invalid("pageId must be a string or null");
    return setSpaceDreamRulesPage(c.env, { ...target, pageId: body.pageId });
  });
  r.post(`${base}/overview/dream/:dreamId/proposals/:proposalId/apply`, { auth: "any" }, ({ c, user: authUser }) =>
    applySpaceDreamProposal(c.env, {
      spaceId: spaceIdOf(c), dreamId: c.req.param("dreamId"), proposalId: c.req.param("proposalId"), authUser,
    }));
  r.put(`${base}/overview/dream/:dreamId/proposals/:proposalId/state`, { auth: "principal" }, async ({ c, principal }) => {
    const target = overviewSpace(c, principal);
    const body = await json(c);
    const status = body.status === "delegated" || body.status === "dismissed" ? body.status : null;
    if (!status) throw invalid("status must be delegated or dismissed");
    return markSpaceDreamProposal(c.env, {
      ...target, dreamId: c.req.param("dreamId"), proposalId: c.req.param("proposalId"), status,
      ...(typeof body.conversationId === "string" ? { conversationId: body.conversationId } : {}),
      ...(typeof body.note === "string" ? { note: body.note } : {}),
    });
  });

  r.get(`${base}/overview/live`, { auth: "principal" }, ({ c, principal }) => readSpaceLiveOverview(c.env, overviewSpace(c, principal)));
  r.put(`${base}/overview/live`, { auth: "principal" }, async ({ c, principal }) => {
    const target = overviewSpace(c, principal);
    const body = await json(c);
    assertOptionalBoolean(body.enabled, "enabled");
    assertNullableString(body.channelId, "channelId");
    assertNullableString(body.rulesPageId, "rulesPageId");
    return updateSpaceLiveOverview(c.env, {
      ...target,
      ...(body.enabled !== undefined ? { enabled: body.enabled as boolean } : {}),
      ...(body.channelId !== undefined ? { channelId: body.channelId as string | null } : {}),
      ...(body.rulesPageId !== undefined ? { rulesPageId: body.rulesPageId as string | null } : {}),
    });
  });
  r.post(`${base}/overview/live/initialize`, { auth: "principal" }, async ({ c, principal }) => {
    const target = overviewSpace(c, principal);
    const body = await json(c);
    assertNullableString(body.channelId, "channelId");
    assertOptionalBoolean(body.launchAgent, "launchAgent");
    return initializeSpaceLiveOverview(c.env, {
      ...target,
      ...(body.channelId !== undefined ? { channelId: body.channelId as string | null } : {}),
      ...(body.launchAgent !== undefined ? { launchAgent: body.launchAgent as boolean } : {}),
    });
  });
  r.post(`${base}/overview/live/rotate`, { auth: "principal" }, ({ c, principal }) => rotateSpaceLiveOverview(c.env, overviewSpace(c, principal)));

  r.post(base, { auth: "principal" }, async ({ c, user: authUser, principal }) => {
    const body = await json(c);
    const spaceId = spaceIdOf(c);
    const started = typeof body.document === "string" ? startedDocument(body.document) : null;
    const created = await repo(c).create({
      ...spaceReq(c, principal),
      ...(started ? { body: started.markdown } : { title: body.title as string, ...(typeof body.body === "string" ? { body: body.body } : {}) }),
      ...(body.parentPageId !== undefined ? { parentPageId: body.parentPageId as string | null } : {}),
      ...(body.afterPageId !== undefined ? { afterPageId: body.afterPageId as string | null } : {}),
      ...(body.accessMode !== undefined ? { accessMode: body.accessMode as "open" | "restricted" } : {}),
    });
    if (!started && typeof body.body === "string") {
      if (nornBlocks(body.body).length > 0) {
        await syncPagePrograms(c.env, { spaceId, pageId: created.page.pageId, userId: ownerUserIdOf(authUser) });
      }
      if (nornFactBlocks(body.body).length > 0) {
        await syncPageFacts(c.env, {
          spaceId, pageId: created.page.pageId,
          ...(authUser.agentRun?.channelId ? { editorConversationId: authUser.agentRun.channelId } : {}),
        });
      }
    }
    if (!started) return created;
    let seeded = false;
    try {
      const response = await sessionCall(c.env, spaceId, created.page.pageId, "/internal/seed", {
        principal: sessionPrincipal(authUser), document: base64UrlEncodeBytes(started.update),
      });
      seeded = response.ok && (await response.json() as { seeded?: boolean }).seeded === true;
    } catch { /* unseeded session loads from markdown */ }
    return { ...created, seeded };
  });

  r.get(`${base}/:pageId`, { auth: "principal" }, async ({ c, user: authUser, principal }) => {
    const revision = c.req.query("revision");
    const outline = Boolean(c.req.query("outline"));
    const sectionId = c.req.query("section");
    const effectiveBlockId = c.req.query("blockId")?.trim() || sectionId?.trim() || "";
    const conversationId = trimmedString(c.req.query("conversationId"));
    const trailConversationId = conversationId ?? authUser.agentRun?.channelId;
    const result = await repo(c).read({
      ...pageReq(c, principal),
      ...(revision ? { revision: Number(revision) } : {}),
      ...(trailConversationId ? { conversationId: trailConversationId } : {}),
      ...(effectiveBlockId ? { blockId: effectiveBlockId } : {}),
      ...(outline || !conversationId ? { skipImplicitLink: true } : {}),
      cursorScope: outline ? "outline" : effectiveBlockId ? "section" : "full",
    });
    notifyAgentPageView(c, authUser, spaceIdOf(c), pageIdOf(c), { blockId: effectiveBlockId, conversationId: trailConversationId });
    if (outline) return { page: { ...result.page, body: "" }, outline: pageOutline(result.page.body) };
    if (sectionId !== undefined) {
      const section = pageSection(result.page.body, sectionId);
      if (!section) throw noSuchSection(sectionId);
      return { page: { ...result.page, body: result.page.body.slice(section.start, section.end) }, section: { id: sectionId, title: section.title } };
    }
    return result;
  });

  app.put(`${base}/:pageId`, (c) => sessionResponse(c, async () => {
    const body = await json(c);
    const { spaceId, pageId, authUser } = await accessAsCaller(c);
    const conversationIds = stringList(body.conversationIds);
    const removePrograms = stringList(body.removePrograms);
    const baseRevision = integer(body.baseRevision);
    let text = typeof body.body === "string" ? body.body : "";
    if (typeof body.sectionId === "string") {
      const hasSectionId = body.sectionId.length > 0;
      const hasHeadingLine = /^ {0,3}#{1,6}(?:[ \t]|$)/mu.test(text.trimStart().split("\n", 1)[0] ?? "");
      if (pageSectionEditGate({ hasSectionId, hasHeadingLine, sectionFound: true }) === "deny_heading_required") {
        throw invalid("A section's text starts with its heading line; nothing was written");
      }
      const { page } = await repo(c).read({
        requestId: crypto.randomUUID(), spaceId, pageId, principal: runPrincipalOf(authUser), revision: baseRevision,
      });
      const written = replacePageSection(page.body, body.sectionId, text);
      if (pageSectionEditGate({ hasSectionId, hasHeadingLine, sectionFound: written !== null }) !== "allow") {
        throw noSuchSection(body.sectionId);
      }
      text = written!;
    }
    const anchorChannelId = authUser.agentRun ? (conversationIds[0] || authUser.agentRun.channelId) : undefined;
    const cursorAnchor = authUser.agentRun && anchorChannelId && authUser.agentRun.instanceId
      ? await readAgentChannelAnchor(c.env, {
          ownerUserId: authUser.agentRun.ownerUserId, instanceId: authUser.agentRun.instanceId, channelId: anchorChannelId,
        })
      : undefined;
    const editResponse = await sessionCall(c.env, spaceId, pageId, "/internal/edit", {
      principal: sessionPrincipal(authUser, conversationIds[0]), baseRevision, body: text, conversationIds,
      ...(cursorAnchor ? { cursorAnchor } : {}),
      ...(removePrograms.length ? { removePrograms } : {}),
    });
    if (authUser.agentRun && editResponse.ok) {
      scheduleAgentRunAttention(c, authUser.agentRun, {
        containerKind: "page", containerId: pageId,
        blockId: (typeof body.sectionId === "string" && body.sectionId.trim()) || pageId,
        verb: "editing", source: "explicit_write",
      });
    }
    return editResponse;
  }));

  r.put(`${base}/:pageId/publication`, { auth: "principal" }, async ({ c, principal }) => {
    const patch = parsePublicationPatch(await json(c));
    if (!patch) throw invalid("published, publicSlug, or publicHistoryEnabled is required");
    const result = await repo(c).publish({ ...pageReq(c, principal), ...patch });
    if (result.page.publishedAt && result.page.publicId) {
      schedulePublicShareIndexNow(c, "page", {
        publicId: result.page.publicId, publicSlug: result.page.publicSlug, title: result.page.title,
      });
    }
    return result;
  });

  r.get(`${base}/:pageId/sharing`, { auth: "principal" }, ({ c, principal }) => repo(c).sharing(pageReq(c, principal)));

  r.post(`${base}/:pageId/guests`, { auth: "human" }, async ({ c, user: authUser }) => {
    const shared = await repo(c).addGuests({
      ...pageReq(c, runPrincipalOf(authUser)), emails: stringList((await json(c)).emails),
    });
    const fallbackUrl = `${appOrigin(c.env)}/p/${encodeURIComponent(spaceIdOf(c))}/${encodeURIComponent(pageIdOf(c))}`;
    const told = await deliverSharedGuestEmails(c, "page", authUser, shared, fallbackUrl);
    return { sharing: shared.sharing, sent: told.sent, failed: told.failed };
  });

  r.delete(`${base}/:pageId/guests/:email`, { auth: "principal" }, ({ c, principal }) =>
    repo(c).removeGuest({ ...pageReq(c, principal), email: decodeURIComponent(c.req.param("email")) }));

  const readerBySpace = (c: HubContext, authUser: AuthUser, record?: boolean) =>
    repo(c).sharedRead({
      requestId: crypto.randomUUID(), spaceId: spaceIdOf(c), pageId: pageIdOf(c),
      userId: authUser.id, email: authUser.email, ...(record === false ? { record: false } : {}),
    });
  const readerByPublicId = (c: HubContext, authUser: AuthUser, record?: boolean) =>
    repo(c).sharedReadByPublicId({
      requestId: crypto.randomUUID(), publicId: c.req.param("publicId")!,
      userId: authUser.id, email: authUser.email, ...(record === false ? { record: false } : {}),
    });
  const serveSharedReader = (
    prefix: string,
    load: (c: HubContext, user: AuthUser, record?: boolean) => Promise<Awaited<ReturnType<typeof readerBySpace>>>,
  ) => {
    r.get(prefix, { auth: "human" }, async ({ c, user }) => {
      const read = await load(c, user);
      return { ...read, present: presentSummary(await sessionPresent(c.env, read.page.spaceId, read.page.pageId)) };
    });
    r.get(`${prefix}/media/:file`, { auth: "human" }, async ({ c, user }) => {
      const { page } = await load(c, user, false);
      return pageMediaResponse(c, {
        spaceId: page.spaceId, pageId: page.pageId, body: page.body, unsaved: false, cacheControl: "private, max-age=300",
      });
    });
  };
  serveSharedReader(`${base}/:pageId/reader`, readerBySpace);
  serveSharedReader("/api/pages/:publicId/reader", readerByPublicId);

  r.get("/api/share/resolve/page/:publicId", { auth: "principal" }, async ({ c, user: authUser, principal }) => ({
    target: await repo(c).resolveByPublicId({
      requestId: crypto.randomUUID(), publicId: c.req.param("publicId"), principal, email: authUser.email,
    }),
  }));

  r.get(`${base}/:pageId/awareness`, { auth: "principal" }, async ({ c, principal }): Promise<PageAwareness> => {
    const spaceId = spaceIdOf(c);
    const pageId = pageIdOf(c);
    if (c.req.query("scope") === "sections") {
      const { headRevision, order, updates } = await repo(c).blockUpdates(pageReq(c, principal));
      return {
        pageId, headRevision,
        blocks: order.map((blockId) => ({ blockId, updated: updates.get(blockId) ?? null, present: [], discussions: [], working: [] })),
      };
    }
    const [[{ headRevision, order, updates }, present], [links, conversations]] = await Promise.all([
      repo(c).blockUpdates(pageReq(c, principal))
        .then(async (read) => [read, await sessionPresent(c.env, spaceId, pageId)] as const),
      repo(c).links({ ...pageReq(c, principal), describe: linkedConversations(spaceId) })
        .then(({ links: list, described }) => [list, described ?? []] as const),
    ]);
    const discussions = links.filter((link) => link.anchor && !link.resolvedAt);
    const working = workingBySection(links, conversations);
    const blockIds = new Set([
      ...order, ...discussions.map((link) => link.blockId),
      ...present.map((person) => person.blockId ?? ""), ...working.keys(),
    ]);
    return {
      pageId, headRevision,
      blocks: [...blockIds].map((blockId) => ({
        blockId, updated: updates.get(blockId) ?? null,
        present: present.filter((person) => (person.blockId ?? "") === blockId)
          .map(({ name, kind, activity, conversationId }) => ({ name, kind, activity, blockId, conversationId })),
        discussions: discussions.filter((link) => link.blockId === blockId)
          .map((link) => ({ linkId: link.linkId, conversationId: link.conversationId, quote: link.anchor!.quote })),
        working: working.get(blockId) ?? [],
      })),
    };
  });

  r.get(`${base}/:pageId/read`, { auth: "principal" }, ({ c, principal }) => repo(c).readState(pageReq(c, principal)));
  r.put(`${base}/:pageId/read`, { auth: "principal" }, async ({ c, principal }) =>
    repo(c).markRead({ ...pageReq(c, principal), revision: integer((await json(c)).revision) }));

  r.post(`${base}/:pageId/co-writing`, { auth: "principal" }, async ({ c, user: authUser, principal }) => {
    const body = await json(c);
    const at = {
      spaceId: spaceIdOf(c), pageId: pageIdOf(c),
      conversationId: typeof body.conversationId === "string" ? body.conversationId : "",
    };
    const started = await repo(c).startCoWriting({ requestId: crypto.randomUUID(), ...at, principal });
    if (body.live === true) await tellPageCoWriter(c.env, { ...at, userId: authUser.id, active: true });
    return started;
  });
  r.delete(`${base}/:pageId/co-writing/:conversationId`, { auth: "principal" }, async ({ c, user: authUser, principal }) => {
    const at = { spaceId: spaceIdOf(c), pageId: pageIdOf(c), conversationId: c.req.param("conversationId") };
    const ended = await repo(c).endCoWriting({ requestId: crypto.randomUUID(), ...at, principal });
    if (ended.ended) await tellPageCoWriter(c.env, { ...at, userId: authUser.id, active: false });
    return ended;
  });
  r.post(`${base}/:pageId/co-writing/:conversationId/undo`, {}, async ({ c }) => {
    const { spaceId, pageId, authUser, page } = await accessAsCaller(c);
    if (authUser.agentRun || !page.canEdit) {
      throw new PageControlError("page_co_writing_human_only", 403, "Only a person who may edit the page takes back an Agent's change");
    }
    return sessionResponse(c, () => sessionCall(c.env, spaceId, pageId, "/internal/co-write-undo", {
      principal: sessionPrincipal(authUser), conversationId: c.req.param("conversationId"),
    }));
  });
  r.get(`${base}/:pageId/suggestions`, { auth: "principal" }, ({ c, principal }) => repo(c).suggestions(pageReq(c, principal)));
  r.post(`${base}/:pageId/suggestions/review`, { auth: "principal" }, async ({ c, principal }) =>
    repo(c).reviewSuggestions({ ...pageReq(c, principal), through: integer((await json(c)).through) }));
  r.put(`${base}/:pageId/summary`, { auth: "principal" }, async ({ c, principal }) => {
    const body = await json(c);
    return repo(c).setSummary({ ...pageReq(c, principal), baseRevision: integer(body.baseRevision), summary: body.summary as string });
  });

  r.post("/api/channels/:channelId/pre-review", { auth: "any" }, async ({ c, user: authUser }) => {
    const channelId = c.req.param("channelId");
    const run = authUser.agentRun;
    if (!run || run.channelId !== channelId) {
      return c.json({ error: "Only the Agent reviewing in this conversation records its verdict", code: "pre_review_agent_only" }, 403);
    }
    const body = await json(c);
    if (body.verdict !== "pass" && body.verdict !== "changes") {
      return c.json({ error: "verdict is pass or changes", code: "invalid_request" }, 400);
    }
    const summary = trimmedString(body.summary, 4_000);
    if (!summary) return c.json({ error: "summary is 1-4000 characters", code: "invalid_request" }, 400);
    return publishPreReviewVerdict(c.env, { channelId, actorUserId: run.ownerUserId, runId: run.runId, verdict: body.verdict, summary });
  });

  type LoadedPublicPage = { page: PublicPage; etag: string; canonicalSegment: string; presence?: Promise<PageSessionPresent[]> };
  const servePublicPage = (
    route: string,
    loadPage: (c: HubContext) => Promise<LoadedPublicPage>,
    answer: (c: HubContext, loaded: LoadedPublicPage, startedAt: number) => Promise<Response>,
    handleHead?: (c: HubContext, startedAt: number) => Promise<Response>,
  ) => app.get(route, async (c) => {
    const startedAt = Date.now();
    try {
      if (handleHead && c.req.method === "HEAD") return await handleHead(c, startedAt);
      return await answer(c, await loadPage(c), startedAt);
    } catch (error) {
      if (error instanceof PageControlError && error.status === 404) {
        return c.req.method === "HEAD"
          ? new Response(null, { status: 404, headers: NO_STORE })
          : c.json({ error: "Page not found", code: "page_not_found" }, 404, NO_STORE);
      }
      return failure(c, error);
    }
  });
  const publicPageDocument = async (c: HubContext, loaded: LoadedPublicPage, startedAt: number) => {
    const headers = publicShareHeaders({ etag: loaded.etag, canonicalSegment: loaded.canonicalSegment, stage: "hub-read", startedAt });
    if (etagMatchesHeader(c.req.raw.headers.get("if-none-match"), loaded.etag)) return new Response(null, { status: 304, headers });
    const present = presentSummary(await (loaded.presence ?? sessionPresentBounded(c.env, loaded.page.spaceId, loaded.page.pageId)));
    return c.json({ page: loaded.page, present }, 200, headers);
  };
  const publicPageMedia = (c: HubContext, loaded: LoadedPublicPage) =>
    pageMediaResponse(c, {
      spaceId: loaded.page.spaceId, pageId: loaded.page.pageId, body: loaded.page.body, unsaved: false, cacheControl: "public, max-age=300",
    });
  const loadLegacyPublicPage = async (c: HubContext, includePresence: boolean): Promise<LoadedPublicPage> => {
    const spaceId = spaceIdOf(c);
    const pageId = pageIdOf(c);
    const presence = includePresence ? sessionPresentBounded(c.env, spaceId, pageId) : undefined;
    const loaded = await repo(c).publicRead({ requestId: crypto.randomUUID(), spaceId, pageId });
    return { ...loaded, ...(presence ? { presence } : {}) };
  };
  const loadShortIdPublicPage = async (c: HubContext, includePresence: boolean): Promise<LoadedPublicPage> => {
    let presence: Promise<PageSessionPresent[]> | undefined;
    const loaded = await repo(c).publicReadByPublicId({
      requestId: crypto.randomUUID(), publicId: c.req.param("publicId")!,
      ...(includePresence ? { onResolved: (route) => { presence = sessionPresentBounded(c.env, route.spaceId, route.targetId); } } : {}),
    });
    return { ...loaded, ...(presence ? { presence } : {}) };
  };

  servePublicPage("/api/public/spaces/:spaceId/pages/:pageId", (c) => loadLegacyPublicPage(c, true), publicPageDocument);
  servePublicPage("/api/public/spaces/:spaceId/pages/:pageId/media/:file", (c) => loadLegacyPublicPage(c, false), publicPageMedia);
  servePublicPage("/api/public/pages/:publicId", (c) => loadShortIdPublicPage(c, true), publicPageDocument, async (c, startedAt) => {
    const head = await repo(c).publicHeadByPublicId({ requestId: crypto.randomUUID(), publicId: c.req.param("publicId")! });
    return publicShareHeadResponse(c.req.raw.headers.get("if-none-match"), { etag: head.etag, canonicalSegment: head.canonicalSegment, startedAt });
  });
  servePublicPage("/api/public/pages/:publicId/media/:file", (c) => loadShortIdPublicPage(c, false), publicPageMedia);

  r.get("/api/public/sitemap", { headers: { "cache-control": "public, max-age=300, stale-while-revalidate=600" } }, async ({ c }) => ({
    entries: await repo(c).listPublicSitemap({ requestId: crypto.randomUUID(), limit: 1000 }),
  }));

  const servePublicPageHistory = (route: string, load: (c: HubContext) => Promise<Record<string, unknown>>) =>
    app.get(route, async (c) => {
      try { return c.json(await load(c), 200, PUBLIC_HISTORY_HEADERS); }
      catch (error) {
        if (error instanceof PageControlError && error.status === 404) {
          return c.json({ error: error.message, code: error.code }, 404, PUBLIC_HISTORY_HEADERS);
        }
        return failure(c, error);
      }
    });
  const servePublicHistoryPair = (
    prefix: string,
    loadHistory: (c: HubContext, q: { requestId: string; before?: number; limit?: number }) => Promise<Record<string, unknown>>,
    loadRevision: (c: HubContext, revision: number) => Promise<Record<string, unknown>>,
  ) => {
    servePublicPageHistory(`${prefix}/history`, (c) => {
      const before = c.req.query("before");
      const limit = c.req.query("limit");
      return loadHistory(c, {
        requestId: crypto.randomUUID(), ...(before ? { before: Number(before) } : {}), ...(limit ? { limit: Number(limit) } : {}),
      });
    });
    servePublicPageHistory(`${prefix}/revisions/:revision`, (c) => {
      const rev = optionalPositiveInt(c.req.param("revision"));
      if (rev === undefined) throw invalid("revision must be a positive integer");
      return loadRevision(c, rev);
    });
  };
  servePublicHistoryPair(
    "/api/public/pages/:publicId",
    (c, q) => repo(c).publicHistoryByPublicId({ ...q, publicId: c.req.param("publicId")! }),
    (c, revision) => repo(c).publicRevisionByPublicId({ requestId: crypto.randomUUID(), publicId: c.req.param("publicId")!, revision }),
  );
  servePublicHistoryPair(
    "/api/public/spaces/:spaceId/pages/:pageId",
    (c, q) => repo(c).publicHistory({ ...q, spaceId: c.req.param("spaceId")!, pageId: c.req.param("pageId")! }),
    (c, revision) => repo(c).publicRevision({
      requestId: crypto.randomUUID(), spaceId: c.req.param("spaceId")!, pageId: c.req.param("pageId")!, revision,
    }),
  );

  r.get(`${base}/:pageId/media/:file`, {}, async ({ c }) => {
    const { spaceId, pageId, page } = await readAsCaller(c);
    return pageMediaResponse(c, { spaceId, pageId, body: page.body, unsaved: true, cacheControl: "private, max-age=3600" });
  });
  r.get(`${base}/:pageId/files/:file`, {}, async ({ c }) => {
    const { spaceId, pageId, page } = await readAsCaller(c);
    return pageFileResponse(c, { spaceId, pageId, body: page.body, cacheControl: "private, max-age=3600" });
  });

  r.post(`${base}/:pageId/live`, {}, async ({ c }) => {
    const request = await json(c);
    if (request.document !== PAGE_DOCUMENT_FRAGMENT) {
      return c.json({ error: "This page editor is out of date; reload to keep editing", code: "page_client_outdated" }, 409, NO_STORE);
    }
    const { spaceId, pageId, authUser, page } = await accessAsCaller(c);
    const coWriter = request.coWrite === true;
    const streams = coWriter && request.stream === true;
    if (request.initialInput !== undefined && (!coWriter || streams || request.acknowledged !== true
        || typeof request.initialInput !== "string" || !request.initialInput.trim() || utf8ByteLength(request.initialInput) > 262_144)) {
      throw new PageControlError("page_initial_input_invalid", 400, "Invalid initial co-writing input");
    }
    if (authUser.agentRun && !coWriter) {
      throw new PageControlError("page_co_writing_required", 403, "An Agent joins only as a page co-writer");
    }
    if (coWriter && (!authUser.agentRun || !page.canEdit)) {
      throw new PageControlError("page_co_writing_forbidden", 403, "Only an Agent that may edit the page co-writes it");
    }
    if (coWriter && page.agentSuggestOnly) {
      throw new PageControlError("page_co_writing_suggest_only", 409, "This page takes Agent edits as suggestions, so it is not co-written live");
    }
    const ticket = `${crypto.randomUUID()}${crypto.randomUUID()}`.replaceAll("-", "");
    const registered = await sessionCall(c.env, spaceId, pageId, "/internal/ticket", {
      ticket, principal: sessionPrincipal(authUser), canEdit: page.canEdit,
      ...(coWriter ? { coWriter: true } : {}),
      ...(streams ? { streams: true } : {}),
      ...(coWriter && !streams && request.acknowledged === true ? { acknowledged: true } : {}),
      ...(coWriter && !streams && request.reportsStart === true ? { reportsStart: true } : {}),
      ...(typeof request.initialInput === "string" ? { initialInput: request.initialInput } : {}),
    });
    if (!registered.ok) throw new ServiceUnavailable("page_session_unavailable", "Page session is unavailable");
    return {
      protocol: `${PAGE_SESSION_SUBPROTOCOL_PREFIX}${ticket}`,
      socketPath: `/ws/pages/${encodeURIComponent(spaceId)}/${encodeURIComponent(pageId)}`,
      canEdit: page.canEdit, headRevision: page.headRevision, heartbeat: PAGE_SESSION_HEARTBEAT_PING,
    };
  });

  r.get("/ws/pages/:spaceId/:pageId", {}, ({ c }) => {
    const headers = wsTicketHeaders(c, PAGE_SESSION_SUBPROTOCOL_PREFIX, "Expected a page session WebSocket", "x-xmatrix-page-ticket");
    if (headers instanceof Response) return headers;
    return pageSession(c.env, spaceIdOf(c), pageIdOf(c)).fetch(new Request("https://page-session/ws", { headers }));
  });

  r.patch(`${base}/:pageId`, { auth: "principal" }, async ({ c, user: authUser, principal }) => {
    const body = await json(c);
    const spaceId = spaceIdOf(c);
    const pageId = pageIdOf(c);
    if (typeof body.title === "string") await renamePage(c.env, spaceId, pageId, authUser, body.title);
    const structural = ["parentPageId", "afterPageId", "accessMode", "agentSuggestOnly", "access"]
      .some((field) => body[field] !== undefined) || typeof body.beforePageId === "string";
    if (!structural) return repo(c).read(pageReq(c, principal));
    const result = await repo(c).update({
      ...pageReq(c, principal),
      ...(body.parentPageId !== undefined ? { parentPageId: body.parentPageId as string | null } : {}),
      ...(body.afterPageId !== undefined ? { afterPageId: body.afterPageId as string | null } : {}),
      ...(typeof body.beforePageId === "string" ? { beforePageId: body.beforePageId } : {}),
      ...(body.accessMode !== undefined ? { accessMode: body.accessMode as "open" | "restricted" } : {}),
      ...(typeof body.agentSuggestOnly === "boolean" ? { agentSuggestOnly: body.agentSuggestOnly } : {}),
      ...(Array.isArray(body.access) ? { access: body.access as Array<{ userId: string; access: "read" | "edit" }> } : {}),
    });
    if (typeof body.agentSuggestOnly === "boolean") {
      await refreshSession(c.env, spaceId, pageId, authUser, { agentSuggestOnly: body.agentSuggestOnly });
    }
    if (body.accessMode !== undefined || Array.isArray(body.access) || body.parentPageId !== undefined) {
      const targetPageIds = new Set<string>([pageId]);
      if (body.accessMode !== undefined || body.parentPageId !== undefined) {
        const tree = await repo(c).tree(spaceReq(c, principal)).catch(() => null);
        if (tree) {
          const childrenByParent = new Map<string, string[]>();
          for (const page of tree.pages) {
            if (!page.parentPageId) continue;
            const list = childrenByParent.get(page.parentPageId) ?? [];
            list.push(page.pageId);
            childrenByParent.set(page.parentPageId, list);
          }
          for (const queue = [pageId]; queue.length > 0 && targetPageIds.size < 256;) {
            for (const childId of childrenByParent.get(queue.shift()!) ?? []) {
              if (!targetPageIds.has(childId)) { targetPageIds.add(childId); queue.push(childId); }
            }
          }
        }
      }
      await Promise.all([...targetPageIds].map((id) =>
        sessionCall(c.env, spaceId, id, "/internal/revalidate", {}).catch(() => undefined)));
    }
    return result;
  });

  app.delete(`${base}/:pageId`, (c) => sessionResponse(c, async () => {
    const authUser = await requireAuth(c.req.raw, c.env);
    return sessionCall(c.env, spaceIdOf(c), pageIdOf(c), "/internal/remove", { principal: sessionPrincipal(authUser) });
  }));

  r.get(`${base}/:pageId/changes`, { auth: "principal" }, async ({ c, user: authUser, principal }): Promise<PageChanges> => {
    const since = Number(c.req.query("since"));
    if (!Number.isSafeInteger(since) || since < 1) throw invalid("since is a revision");
    const spaceId = spaceIdOf(c);
    const pageId = pageIdOf(c);
    const read = (revision?: number) => repo(c).read({ ...pageReq(c, principal), ...(revision ? { revision } : {}) }).then((res) => res.page);
    const [head, before] = await Promise.all([read(), read(since)]);
    const { revisions } = await repo(c).history({ ...pageReq(c, principal), limit: 50 });
    if (authUser.agentRun) {
      notifyAgentPageView(c, authUser, spaceId, pageId, { blockId: "" });
      const conversationId = c.req.query("conversationId")?.trim() || authUser.agentRun.channelId;
      if (conversationId) {
        waitUntilSafe(c, repo(c).recordCursorTrail({
          ...spaceReq(c, principal), conversationId,
          entries: [{ pageId, blockId: "", verb: "reading", scope: "changes", revision: head.headRevision, baseRevision: since }],
        }));
      }
    }
    return {
      pageId, since, headRevision: head.headRevision,
      revisions: revisions.filter((rev) => rev.revision > since && rev.kind !== "suggestion").sort((a, b) => a.revision - b.revision),
      diff: pageLineDiff(canonicalPageMarkdown(before.body), canonicalPageMarkdown(head.body)),
    };
  });

  r.get(`${base}/:pageId/blame`, { auth: "principal" }, ({ c, principal }): Promise<PageBlame> => repo(c).blame(pageReq(c, principal)));

  r.get(`${base}/:pageId/revisions/:revision/moment`, { auth: "principal" }, async ({ c, principal }) => {
    const revision = Number(c.req.param("revision"));
    const conversationId = c.req.query("conversation") ?? "";
    if (!Number.isSafeInteger(revision) || revision < 1 || !conversationId) {
      throw invalid("a revision and its conversation are required");
    }
    return { moment: await repo(c).revisionMoment({ ...pageReq(c, principal), revision, conversationId }) };
  });

  const readRevisionFeed = <T>(
    c: HubContext,
    principal: PagePrincipal,
    load: (input: { requestId: string; spaceId: string; pageId: string; principal: PagePrincipal; before?: number; limit?: number }) => Promise<T>,
  ) => {
    const before = c.req.query("before");
    const limit = c.req.query("limit");
    return load({ ...pageReq(c, principal), ...(before ? { before: Number(before) } : {}), ...(limit ? { limit: Number(limit) } : {}) });
  };
  r.get(`${base}/:pageId/history`, { auth: "principal" }, ({ c, principal }) =>
    readRevisionFeed(c, principal, (i) => repo(c).history(i)));
  r.get(`${base}/:pageId/recent-changes`, { auth: "principal" }, ({ c, principal }) =>
    readRevisionFeed(c, principal, (i) => repo(c).pageRecentChanges(i)));

  r.get(`${base}/:pageId/github-file`, {}, async ({ c }) => {
    const { spaceId, authUser, page } = await readAsCaller(c);
    return embeddedGitHubFileRouteResponse(c, {
      spaceId, actorUserId: ownerUserIdOf(authUser), documentBody: page.body, containerLabel: "page",
    });
  });

  r.post(`${base}/:pageId/revisions/:revision/promote`, { auth: "principal" }, async ({ c, user: authUser, principal }) => {
    const spaceId = spaceIdOf(c);
    const pageId = pageIdOf(c);
    const result = await repo(c).promote({
      ...pageReq(c, principal), revision: Number(c.req.param("revision")), baseRevision: integer((await json(c)).baseRevision),
    });
    await syncPagePrograms(c.env, { spaceId, pageId, userId: ownerUserIdOf(authUser) });
    await refreshSession(c.env, spaceId, pageId, authUser, { replace: true });
    if (result.reanchoredCommentCount && result.reanchoredCommentCount > 0) {
      waitUntilSafe(c, notifyWorkspaceResource(c.env, { spaceId, resource: "page_comments" }));
    }
    return { page: result.page, revision: result.revision };
  });

  r.post(`${base}/:pageId/purge`, { auth: "principal" }, async ({ c, user: authUser, principal }) => {
    const body = await json(c);
    const result = await repo(c).purge({
      ...pageReq(c, principal), needle: body.needle as string,
      ...(typeof body.replacement === "string" ? { replacement: body.replacement } : {}),
    });
    await refreshSession(c.env, spaceIdOf(c), pageIdOf(c), authUser, {
      redact: { needle: body.needle as string, replacement: typeof body.replacement === "string" ? body.replacement : "[redacted]" },
    });
    return result;
  });

  const runPageCommentMutation = async <T extends { comment: { blockId: string; commentId: string } }>(
    c: HubContext,
    authUser: AuthUser,
    verb: "writing" | "editing",
    execute: () => Promise<T>,
  ): Promise<T> => {
    const result = await execute();
    const spaceId = spaceIdOf(c);
    notifyAgentPageView(c, authUser, spaceId, pageIdOf(c), {
      verb, blockId: result.comment.blockId, commentId: result.comment.commentId, object: "评论", includeActivity: true,
    });
    waitUntilSafe(c, notifyWorkspaceResource(c.env, { spaceId, resource: "page_comments" }));
    return result;
  };

  r.get(`${base}/:pageId/comments`, { auth: "principal" }, async ({ c, user: authUser, principal }) => {
    const rawInclude = c.req.query("includeResolved");
    const result = await repo(c).listComments({
      ...pageReq(c, principal), includeResolved: rawInclude === "true" || rawInclude === "1",
    });
    const firstOpen = result.comments.find((item) => item.status !== "resolved") ?? result.comments[0];
    notifyAgentPageView(c, authUser, spaceIdOf(c), pageIdOf(c), {
      verb: "reading", blockId: firstOpen?.blockId, commentId: firstOpen?.commentId, object: "评论", includeActivity: true,
    });
    return result;
  });

  r.post(`${base}/:pageId/comments`, { auth: "principal" }, async ({ c, user: authUser, principal }) => {
    const body = await json(c);
    return runPageCommentMutation(c, authUser, "writing", async () => {
      const req = pageReq(c, principal);
      let resolvedBlockId = typeof body.blockId === "string" ? body.blockId.trim() : undefined;
      let resolvedAnchor = plainObject(body.anchor) as Partial<PageLinkAnchor> | undefined;
      const rawQuote = typeof resolvedAnchor?.quote === "string" ? resolvedAnchor.quote : (typeof body.quote === "string" ? body.quote : undefined);
      const hasYjsPositions = Boolean(resolvedAnchor && plainObject(resolvedAnchor.from) && plainObject(resolvedAnchor.to));
      const hasRange = Boolean(
        resolvedAnchor?.range && Number.isSafeInteger(resolvedAnchor.range.start) && Number.isSafeInteger(resolvedAnchor.range.end)
        && resolvedAnchor.range.start >= 0 && resolvedAnchor.range.end > resolvedAnchor.range.start,
      );
      if (rawQuote && (!hasYjsPositions || !resolvedBlockId || !hasRange)) {
        const read = await repo(c).read(req);
        const located = resolvePageCommentAnchor(read.page.body, {
          ...(resolvedBlockId ? { blockId: resolvedBlockId } : {}), quote: rawQuote,
          ...(typeof body.contextBefore === "string" ? { contextBefore: body.contextBefore } : {}),
          ...(typeof body.contextAfter === "string" ? { contextAfter: body.contextAfter } : {}),
        });
        if (!located.ok) {
          if (!hasYjsPositions || !resolvedBlockId) throw new PageControlError(located.code, located.status, located.error);
        } else {
          resolvedBlockId = resolvedBlockId || located.blockId;
          resolvedAnchor = {
            quote: hasYjsPositions && resolvedAnchor?.quote ? resolvedAnchor.quote : located.quote,
            from: hasYjsPositions ? resolvedAnchor!.from : {},
            to: hasYjsPositions ? resolvedAnchor!.to : {},
            range: hasRange ? resolvedAnchor!.range : located.range,
          };
        }
      }
      return repo(c).createComment({
        ...req,
        ...(resolvedBlockId !== undefined ? { blockId: resolvedBlockId } : {}),
        ...(resolvedAnchor ? { anchor: resolvedAnchor as PageLinkAnchor } : {}),
        body: body.body,
      });
    });
  });

  r.post(`${base}/:pageId/comments/:commentId/replies`, { auth: "principal" }, async ({ c, user: authUser, principal }) => {
    const body = await json(c);
    return runPageCommentMutation(c, authUser, "writing", () =>
      repo(c).replyComment({ ...pageReq(c, principal), commentId: c.req.param("commentId"), body: body.body }));
  });

  r.patch(`${base}/:pageId/comments/:commentId`, { auth: "principal" }, async ({ c, user: authUser, principal }) => {
    const body = await json(c);
    const status = body.status === "open" || body.status === "resolving" || body.status === "resolved"
      ? (body.status as PageCommentStatus) : undefined;
    if (body.status !== undefined && !status) throw invalid("Invalid comment status");
    return runPageCommentMutation(c, authUser, "editing", () =>
      repo(c).updateComment({
        ...pageReq(c, principal), commentId: c.req.param("commentId"),
        ...(status !== undefined ? { status } : {}),
        ...(typeof body.promotedConversationId === "string" ? { promotedConversationId: body.promotedConversationId } : {}),
      }));
  });

  const resolveCrystallizeChannelActor = async (
    env: Env,
    opts: {
      authUser: AuthUser;
      spaceId: string;
      pageId: string;
      channelId: string;
      pagePrincipal: PagePrincipal;
      autoDelegate: boolean;
    },
  ): Promise<{ actor: ChannelMutationActor; peerResolver: string | null }> => {
    const actor = await messageMutationActor(env, opts.authUser, opts.channelId);
    if (actor instanceof Response) throw await pageErrorFromResponse(actor);
    await requireCrystallizeAudienceContainment(env, {
      spaceId: opts.spaceId, pageId: opts.pageId, channelId: opts.channelId,
      pagePrincipal: opts.pagePrincipal, channelPrincipal: actor.principal,
    });
    const peerResolver = opts.autoDelegate
      ? selectPageDiscussionResolver({
          instances: await loadChannelResolverInstances(env, opts.channelId, actor.principal),
          excludeInstanceId: opts.authUser.agentRun?.instanceId ?? null,
        })
      : null;
    return { actor, peerResolver };
  };

  const dispatchPageCrystallize = async (
    c: HubContext,
    opts: {
      readonly authUser: AuthUser;
      readonly actor: ChannelMutationActor;
      readonly channelId: string;
      readonly body: string;
      readonly plan: { readonly resolverAgentName: string | null; readonly effectiveLaunch: boolean };
      readonly input: { readonly wait?: boolean; readonly finalForExecutionId?: string };
      readonly commandPrefix: string;
      readonly onFailure?: () => Promise<void>;
    },
  ) => {
    const committed = await commitCrystallizeTriggerMessage(c, {
      authUser: opts.authUser, actor: opts.actor, channelId: opts.channelId, body: opts.body,
      effectiveLaunch: opts.plan.effectiveLaunch, wait: opts.input.wait,
      finalForExecutionId: opts.input.finalForExecutionId, commandPrefix: opts.commandPrefix, onFailure: opts.onFailure,
    });
    if (!committed.ok) throw await pageErrorFromResponse(committed.response);
    return {
      resolver: opts.plan.resolverAgentName ?? "auto",
      launch: opts.plan.effectiveLaunch,
      triggerMessage: { messageId: committed.messageId, sequence: committed.sequence },
    };
  };

  r.post(`${base}/:pageId/comments/:commentId/crystallize`, { auth: "principal" }, async ({ c, user: authUser, principal }) => {
    const input = parsePageCommentCrystallizeRequest(await json(c));
    if (!input) throw invalid("Invalid page comment crystallize request");
    const targetSpec = classifyCrystallizeTarget(input.to);
    if (!targetSpec.ok) throw invalid(targetSpec.error);

    const spaceId = c.req.param("spaceId");
    const pageId = c.req.param("pageId");
    const commentId = c.req.param("commentId");
    const listed = await repo(c).listComments({ ...pageReq(c, principal), includeResolved: true });
    const comment = listed.comments.find((item) => item.commentId === commentId);
    if (!comment) throw new PageControlError("comment_not_found", 404, `Page comment ${commentId} was not found.`);

    let targetChannelId: string | null = null;
    if (targetSpec.mode !== "self_crystallize") {
      const directChannelId = pickPageCommentCrystallizeChannel({
        explicitChannelId: input.channelId ?? null,
        promotedConversationId: comment.promotedConversationId,
        callerChannelId: authUser.agentRun?.spaceId === spaceId ? authUser.agentRun.channelId : null,
        blockId: comment.blockId,
      });
      targetChannelId = directChannelId ?? pickPageCommentCrystallizeChannel({
        blockId: comment.blockId,
        pageLinks: (await repo(c).links(pageReq(c, principal))).links,
      });
    }

    const resolved = targetSpec.mode !== "self_crystallize" && targetChannelId
      ? await resolveCrystallizeChannelActor(c.env, {
          authUser, spaceId, pageId, channelId: targetChannelId, pagePrincipal: principal,
          autoDelegate: targetSpec.mode === "auto_delegate",
        })
      : null;

    const plan = evaluateCrystallizePlan({
      currentStatus: comment.status, callerIsAgent: Boolean(authUser.agentRun), targetSpec,
      peerResolver: resolved?.peerResolver ?? null, hasTargetChannel: targetChannelId !== null, explicitLaunch: input.launch,
    });
    if (!plan.ok) throw new PageControlError(plan.code, plan.status, plan.error);

    const setStatus = (status: PageCommentStatus) => runPageCommentMutation(c, authUser, "editing", () =>
      repo(c).updateComment({ ...pageReq(c, principal), commentId, status }));
    const updated = await setStatus("resolving");
    if (!plan.decision.postsTriggerMessage) return { ok: true, mode: "self" as const, comment: updated.comment };

    const dispatched = await dispatchPageCrystallize(c, {
      authUser, actor: resolved!.actor, channelId: targetChannelId!,
      body: formatPageCommentResolveMessage({
        pageId, blockId: comment.blockId || null, quote: comment.anchor?.quote ?? null,
        commentId: comment.commentId, body: comment.body, replies: comment.replies,
        resolverAgentName: plan.resolverAgentName, ...(input.note ? { note: input.note } : {}),
      }),
      plan, input, commandPrefix: "page-comment-crystallize",
      onFailure: async () => { await setStatus("open").catch(() => undefined); },
    });
    return { ok: true, mode: "delegated" as const, channelId: targetChannelId!, comment: updated.comment, ...dispatched };
  });

  r.get("/api/spaces/:spaceId/page-links", { auth: "principal" }, async ({ c, principal }) => {
    const pageId = c.req.query("pageId");
    const conversationId = c.req.query("conversationId");
    const spaceId = c.req.param("spaceId");
    const { links, described } = await repo(c).links({
      ...spaceReq(c, principal),
      ...(pageId ? { pageId, describe: linkedConversations(spaceId) } : {}),
      ...(conversationId ? { conversationId } : {}),
    });
    return pageId ? { links, conversations: described ?? [] } : { links };
  });

  r.get("/api/spaces/:spaceId/page-links/agents", { auth: "principal" }, async ({ c, principal }) => {
    const spaceId = c.req.param("spaceId");
    const { pages, described } = await repo(c).agentsOnPages({
      ...spaceReq(c, principal),
      describe: (tx, userId, discussions) =>
        describePageConversations(tx, spaceId, userId, discussions.slice(0, MAX_PAGE_CONVERSATIONS), { includeAgents: false }),
    });
    const conversations = new Map((described ?? []).map((record) => [record.conversationId, pageConversation(record)]));
    return {
      pages: pages.map(({ discussions, ...page }): PageTreeActivity =>
        ({ ...page, discussions: pageTreeDiscussions(discussions, conversations) })),
    };
  });

  r.post("/api/spaces/:spaceId/page-links", { auth: "principal" }, async ({ c, principal }) => {
    const body = await json(c);
    const source = principal.kind === "agent" ? "reference" : body.source === "reference" ? "reference" : "manual";
    return repo(c).link({
      ...spaceReq(c, principal), conversationId: body.conversationId as string, pageId: body.pageId as string, source,
      ...(typeof body.blockId === "string" ? { blockId: body.blockId } : {}),
      ...(body.anchor && typeof body.anchor === "object" ? { anchor: body.anchor as PageLinkAnchor } : {}),
    });
  });

  r.put("/api/spaces/:spaceId/page-links/:linkId/resolution", { auth: "principal" }, async ({ c, principal }) => {
    const body = await json(c);
    return repo(c).resolveLink({
      ...spaceReq(c, principal), linkId: c.req.param("linkId"), resolved: body.resolved !== false,
    });
  });

  r.post("/api/spaces/:spaceId/page-links/:linkId/crystallize", { auth: "principal" }, async ({ c, user: authUser, principal }) => {
    const input = parsePageDiscussionCrystallizeRequest(await json(c));
    if (!input) throw invalid("Invalid page discussion crystallize request");
    const targetSpec = classifyCrystallizeTarget(input.to);
    if (!targetSpec.ok || targetSpec.mode === "self_crystallize") {
      throw invalid(targetSpec.ok ? "Target 'self' is not supported for Page discussions." : targetSpec.error);
    }

    const spaceId = c.req.param("spaceId");
    const { link } = await repo(c).getLink({ ...spaceReq(c, principal), linkId: c.req.param("linkId"), requireEdit: true });
    if (link.resolvedAt) {
      throw new PageControlError("already_resolved", 409, "Page discussion is already resolved; reopen it before initiating crystallization.");
    }

    const { actor, peerResolver } = await resolveCrystallizeChannelActor(c.env, {
      authUser, spaceId, pageId: link.pageId, channelId: link.conversationId, pagePrincipal: principal,
      autoDelegate: targetSpec.mode === "auto_delegate",
    });
    const plan = evaluateCrystallizePlan({
      currentStatus: "open", callerIsAgent: Boolean(authUser.agentRun), targetSpec,
      peerResolver, hasTargetChannel: true, explicitLaunch: input.launch,
    });
    if (!plan.ok) throw new PageControlError(plan.code, plan.status, plan.error);

    const dispatched = await dispatchPageCrystallize(c, {
      authUser, actor, channelId: link.conversationId,
      body: formatPageDiscussionResolveMessage({
        pageId: link.pageId, blockId: link.blockId || null, quote: link.anchor?.quote ?? null,
        linkId: link.linkId, resolverAgentName: plan.resolverAgentName, ...(input.note ? { note: input.note } : {}),
      }),
      plan, input, commandPrefix: "page-discussion-crystallize",
    });
    return { ok: true, linkId: link.linkId, pageId: link.pageId, channelId: link.conversationId, ...dispatched };
  });

  r.delete("/api/spaces/:spaceId/page-links", { auth: "principal" }, ({ c, principal }) => {
    const pageId = c.req.query("pageId");
    const conversationId = c.req.query("conversationId");
    if (!pageId || !conversationId) throw invalid("name both pageId and conversationId");
    return repo(c).unlinkPage({ ...spaceReq(c, principal), pageId, conversationId });
  });

  r.delete("/api/spaces/:spaceId/page-links/:linkId", { auth: "principal" }, ({ c, principal }) =>
    repo(c).unlink({ ...spaceReq(c, principal), linkId: c.req.param("linkId") }));

  r.get("/api/channels/:channelId/pages", { auth: "principal" }, ({ c, principal }) =>
    linkedPages(c.env, c.req.param("channelId"), principal));

  r.post("/api/channels/:channelId/page-edits/query", { auth: "principal" }, async ({ c, principal }) => {
    const body = await json(c);
    if (!Array.isArray(body.messageIds) || body.messageIds.some((id) => typeof id !== "string")) {
      throw invalid("messageIds must list message ids");
    }
    const channelId = c.req.param("channelId");
    return withCachedChannelRoute(c.env, channelId, "page-edits-route", (requestId, spaceId) =>
      repo(c).conversationPageEdits({
        requestId, conversationId: channelId, ...(spaceId ? { spaceId } : {}),
        messageIds: body.messageIds as string[], principal,
      }));
  });

  r.get("/api/channels/:channelId/memory-cursor-trail", { auth: "principal" }, ({ c, principal }) => {
    const channelId = c.req.param("channelId");
    const rawLimit = c.req.query("limit");
    const limit = rawLimit !== undefined && /^\d+$/u.test(rawLimit) ? Number(rawLimit) : undefined;
    return withCachedChannelRoute(c.env, channelId, "memory-cursor-trail", (requestId, spaceId) =>
      repo(c).conversationCursorTrail({
        requestId, conversationId: channelId, ...(spaceId ? { spaceId } : {}),
        principal, ...(limit !== undefined ? { limit } : {}),
      }));
  });

  r.get("/api/machine-daemon/channels/:channelId/pages", { auth: "machine" }, ({ c, principal }) =>
    linkedPages(c.env, c.req.param("channelId"), { kind: "user", id: principal.ownerUserId }));
  r.get("/api/machine-daemon/spaces/:spaceId/pages", { auth: "machine" }, ({ c, principal }) =>
    repo(c).tree(spaceReq(c, { kind: "user", id: principal.ownerUserId })));
  r.get("/api/machine-daemon/spaces/:spaceId/pages/:pageId", { auth: "machine" }, ({ c, principal }) =>
    repo(c).read(pageReq(c, { kind: "user", id: principal.ownerUserId })));
}
