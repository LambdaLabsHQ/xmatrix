import { describePageConversations, MAX_PAGE_CONVERSATIONS, PageControlError, pageTitle,
  renamedPageBody, type DatabaseTransaction, type PagePrincipal } from "@xmatrix/db";
import { pageSectionEditGate } from "@xmatrix/core-mbt";
import * as mbt from "#mbt/http_routes_core";
import { shieldJson, shieldText, unshieldValue } from "./mbt-json";
import { ServiceUnavailable } from "./error-contract";
import { relayResponse } from "./private-response";
import type { Context, Hono } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { authorityFailure, runPrincipalOf } from "./run-principal";
import { requireAuth } from "./index-shared";
import { readAgentChannelAnchor, scheduleAgentRunAttention } from "./runtime-transport/agent-attention";
import { appOrigin } from "./deployment-origins";
import { publishPreReviewVerdict } from "./github-pre-review";
import {
  classifyCrystallizeTarget, formatPageCommentResolveMessage, formatPageDiscussionResolveMessage,
  immutableContentObjectKey, pageFileEntry, pageFileReferences, pageLineDiff, pageMediaFile,
  pageMediaReferences, pageOutline, pageSection, parsePageCommentCrystallizeRequest,
  parsePageDiscussionCrystallizeRequest, replacePageSection, selectPageDiscussionResolver,
  spaceVisibilityScope, type PageAwareness, type PageBlame, type PageChanges,
  type PageConversation, type PageLink, type PageLinkAnchor, type PageTreeActivity, type PublicPage,
} from "@xmatrix/protocol";
import { canonicalPageMarkdown } from "@xmatrix/protocol/page-document";
import type { AuthUser } from "./auth";
import { PAGE_SESSION_HEARTBEAT_PING, PAGE_SESSION_SUBPROTOCOL_PREFIX } from "./page-session-do";
import { PAGE_DOCUMENT_FRAGMENT, pageFragmentMarkdown, type PageSessionPresent } from "./page-session";
import {
  authorizePageMediaCommit, linkedPages, pageDatabaseOptions, pageRepository as repository,
  pageSessionStub as pageSession, recordMemoryCursorTrail, sessionCall, sessionPrincipal,
} from "./page-session-client";
export { authorizePageMediaCommit, linkedPages, pageDatabaseOptions, recordMemoryCursorTrail, sessionCall, sessionPrincipal };
import { base64DecodeBytes, base64UrlEncodeBytes } from "./relay-v2-primitives";
import * as Y from "yjs";
import { pageConversation, pageTreeDiscussions, workingBySection } from "./page-conversations";
import { evictCachedMessageRoute, postgresCachedMessageRoute } from "./postgres-message-authority";
import { nornBlocks, nornFactBlocks } from "./norn-host";
import { syncPageFacts } from "./norn-facts";
import { syncPagePrograms } from "./norn-page-programs";
import { tellPageCoWriter } from "./page-co-write-instruction";
import { embeddedGitHubFileRouteResponse } from "./embedded-github-file";
import { briefingTimeZone, pageBriefing } from "./page-briefing";
import { applySpaceDreamProposal, markSpaceDreamProposal, readSpaceDream, setSpaceDreamRulesPage, triggerSpaceDream } from "./space-dream";
import { initializeSpaceLiveOverview, readSpaceLiveOverview, rotateSpaceLiveOverview, updateSpaceLiveOverview } from "./space-live-overview";
import type { Env } from "./types";
import { relayContentRepository } from "./relay-r2-upload-private-api";
import { r2ObjectResponse, readR2Object } from "./r2-range-response";
import { parsePageAssistantOutput, PAGE_ASSISTANT_OUTPUT_PATH } from "./page-assistant-output";
import { deliverSharedGuestEmails, etagMatchesHeader, parsePublicationPatch, publicShareHeadResponse, publicShareHeaders, schedulePublicShareIndexNow } from "./public-share-http";
import { hubRouter, integerValue as integer, NO_STORE, PUBLIC_HISTORY_HEADERS, readJsonObject as json, stringList, waitUntilSafe } from "./route-helpers";
import { relayRuntimeCellNamed, relayRuntimeOwnerCellName } from "./relay-authority-locator";
import { RELAY_RUNTIME_CELL_HEADER } from "./runtime-transport/runtime-cell-locator";
import { messageMutationActor } from "./agent-run-channel-delegation";
import { evaluateCrystallizePlan, pickPageCommentCrystallizeChannel, resolvePageCommentAnchor } from "./channel-inline-comments";
import { commitCrystallizeTriggerMessage, loadChannelResolverInstances } from "./index-routes-channel-inline-comments";
import { notifyWorkspaceResource } from "./workspace-resource-notification";
import { getChannel } from "./space-reads";

type PageCtx = Context<{ Bindings: Env }>;

function throwPagePlan(plan: { ok: boolean; code: string; status: number; error: string }): void {
  if (!plan.ok) throw new PageControlError(plan.code || "invalid_request", plan.status, plan.error || undefined);
}

function linkedConversations(spaceId: string) {
  return async (tx: DatabaseTransaction, userId: string, links: readonly PageLink[]): Promise<PageConversation[]> => {
    const conversationIds = [...new Set(links.map((link) => link.conversationId))].slice(0, MAX_PAGE_CONVERSATIONS);
    return (await describePageConversations(tx, spaceId, userId, conversationIds)).map(pageConversation);
  };
}

function failure(c: PageCtx, error: unknown): Response {
  return authorityFailure(c, error, error instanceof PageControlError ? error.detail : undefined);
}

async function pageErrorFromResponse(response: Response): Promise<PageControlError> {
  const payload = await response.clone().json().catch(() => null);
  const parsed = mbt.parsePageErrorPayload(shieldJson(payload).json, response.status || 400);
  return new PageControlError(parsed.code, parsed.status, parsed.error || undefined);
}

async function requireCrystallizeAudienceContainment(
  env: Env,
  input: { spaceId: string; pageId: string; channelId: string; pagePrincipal: PagePrincipal; channelPrincipal: Parameters<typeof getChannel>[1]["principal"] },
): Promise<void> {
  const access = await repository(env).access({ requestId: crypto.randomUUID(), spaceId: input.spaceId, pageId: input.pageId, principal: input.pagePrincipal });
  const pre = mbt.checkCrystallizeAudienceContainment(access.effectivelyRestricted !== undefined, access.effectivelyRestricted === true, access.accessMode, "");
  if (!JSON.parse(pre.payload_json).restricted) return;
  const { channel } = await getChannel(env, { channelId: input.channelId, spaceId: input.spaceId, principal: input.channelPrincipal, includeQuota: false });
  const mode = typeof (channel as Record<string, unknown>).mode === "string" ? String((channel as Record<string, unknown>).mode) : "open";
  throwPagePlan(mbt.checkCrystallizeAudienceContainment(true, true, access.accessMode, mode));
}

function noSuchSection(sectionId: string): PageControlError {
  return new PageControlError("page_section_not_found", 404,
    `The page has no section \`${sectionId.slice(0, 200)}\` at that revision; read its outline for the sections it has`);
}

async function accessAsCaller(c: PageCtx) {
  const spaceId = c.req.param("spaceId")!, pageId = c.req.param("pageId")!;
  const authUser = await requireAuth(c.req.raw, c.env);
  const page = await repository(c.env).access({ requestId: crypto.randomUUID(), spaceId, pageId, principal: runPrincipalOf(authUser) });
  return { spaceId, pageId, authUser, page };
}

async function readAsCaller(c: PageCtx) {
  const spaceId = c.req.param("spaceId")!, pageId = c.req.param("pageId")!;
  const authUser = await requireAuth(c.req.raw, c.env);
  const { page } = await repository(c.env).read({ requestId: crypto.randomUUID(), spaceId, pageId, principal: runPrincipalOf(authUser) });
  return { spaceId, pageId, authUser, page };
}

async function readPageR2Asset(c: PageCtx, spaceId: string, contentHash: string, missingMsg: string) {
  const bucket = c.env.RELAY_PAYLOAD_BUCKET;
  if (!bucket) throw new ServiceUnavailable("private_storage_unavailable", missingMsg);
  return readR2Object(bucket, immutableContentObjectKey(spaceVisibilityScope(spaceId), contentHash), c.req.raw.headers);
}

async function pageMediaResponse(c: PageCtx, input: { spaceId: string; pageId: string; body: string; unsaved: boolean; cacheControl: string }): Promise<Response> {
  const media = pageMediaFile(c.req.param("file") ?? "");
  if (!media) return c.json({ error: "Not a file pages show", code: "invalid_request" }, 400);
  const notShown = () => c.json({ error: "The page does not show this file", code: "page_media_not_found" }, 404, NO_STORE);
  const referenced = pageMediaReferences(input.body).includes(media.file);
  if (!referenced && !input.unsaved) return notShown();
  const holding = await relayContentRepository(c.env).pageMediaHolding({ requestId: crypto.randomUUID(), spaceId: input.spaceId, pageId: input.pageId, contentHash: media.contentHash });
  if (!mbt.checkPageMediaHolding(referenced, input.unsaved, holding.heldForPage, holding.heldByOpenPage)) return notShown();
  const etag = `"${media.contentHash}"`;
  if (mbt.etagMatchesIfNoneMatch(c.req.raw.headers.has("range"), c.req.raw.headers.get("if-none-match") ?? "", media.contentHash)) {
    return new Response(null, { status: 304, headers: { "cache-control": input.cacheControl, "x-content-type-options": "nosniff", etag } });
  }
  const { object, ranged } = await readPageR2Asset(c, input.spaceId, media.contentHash, "Page media is unavailable");
  return object ? r2ObjectResponse(object, ranged, new Headers({ "content-type": media.mimeType, "cache-control": input.cacheControl, "x-content-type-options": "nosniff", etag })) : notShown();
}

async function pageFileResponse(c: PageCtx, input: { spaceId: string; pageId: string; body: string; cacheControl: string }): Promise<Response> {
  const entry = pageFileEntry(c.req.param("file") ?? "");
  if (!entry) return c.json({ error: "Not a supported page file attachment", code: "invalid_request" }, 400);
  const notFound = () => c.json({ error: "The page does not hold this file", code: "page_file_not_found" }, 404, NO_STORE);
  if (!pageFileReferences(input.body).includes(entry.file)) return notFound();
  const holding = await relayContentRepository(c.env).pageMediaHolding({ requestId: crypto.randomUUID(), spaceId: input.spaceId, pageId: input.pageId, contentHash: entry.contentHash });
  if (!(holding.heldForPage || holding.heldByOpenPage)) return notFound();
  const { object, ranged } = await readPageR2Asset(c, input.spaceId, entry.contentHash, "Page attachments are unavailable");
  if (!object) return notFound();
  const qName = c.req.query("name");
  return r2ObjectResponse(object, ranged, new Headers(JSON.parse(mbt.buildPageFileHeadersJson(entry.file, entry.mimeType, entry.contentHash, qName !== undefined, qName ?? "", input.cacheControl)) as Record<string, string>));
}

export async function createProductPage(env: Env, input: {
  readonly spaceId: string;
  readonly authUser: AuthUser;
  readonly title: string;
  readonly body?: string;
  readonly parentPageId?: string | null;
}) {
  const created = await repository(env).create({
    requestId: crypto.randomUUID(),
    spaceId: input.spaceId,
    principal: runPrincipalOf(input.authUser),
    title: input.title,
    ...(input.body !== undefined ? { body: input.body } : {}),
    ...(input.parentPageId !== undefined ? { parentPageId: input.parentPageId } : {}),
  });
  if (typeof input.body === "string") {
    if (nornBlocks(input.body).length > 0) {
      await syncPagePrograms(env, {
        spaceId: input.spaceId,
        pageId: created.page.pageId,
        userId: input.authUser.agentRun?.ownerUserId ?? input.authUser.id,
      });
    }
    if (nornFactBlocks(input.body).length > 0) {
      await syncPageFacts(env, {
        spaceId: input.spaceId,
        pageId: created.page.pageId,
        ...(input.authUser.agentRun?.channelId ? { editorConversationId: input.authUser.agentRun.channelId } : {}),
      });
    }
  }
  return created;
}

const MAX_STARTED_DOCUMENT_BYTES = 1024 * 1024;
function startedDocument(encoded: string): { update: Uint8Array; markdown: string } {
  const invalid = () => new PageControlError("invalid_page_document", 400, "document is a page's Yjs document state");
  let bytes: Uint8Array;
  try { bytes = base64DecodeBytes(encoded); } catch { throw invalid(); }
  if (bytes.length > MAX_STARTED_DOCUMENT_BYTES) throw invalid();
  const doc = new Y.Doc();
  try {
    Y.applyUpdate(doc, bytes);
    if (doc.store.pendingStructs || doc.store.pendingDs || [...doc.share.keys()].some((name) => name !== PAGE_DOCUMENT_FRAGMENT)) throw invalid();
    return { update: Y.encodeStateAsUpdate(doc), markdown: pageFragmentMarkdown(doc.getXmlFragment(PAGE_DOCUMENT_FRAGMENT)) };
  } catch (error) { throw error instanceof PageControlError ? error : invalid(); }
  finally { doc.destroy(); }
}

async function renamePage(env: Env, spaceId: string, pageId: string, authUser: AuthUser, title: string): Promise<void> {
  const name = pageTitle(title);
  for (let attempt = 0; attempt < 2; attempt++) {
    const { page } = await repository(env).read({ requestId: crypto.randomUUID(), spaceId, pageId, principal: runPrincipalOf(authUser) });
    if (page.title === name) return;
    const response = await sessionCall(env, spaceId, pageId, "/internal/edit", {
      principal: sessionPrincipal(authUser), baseRevision: page.headRevision, body: renamedPageBody(page.body, name), conversationIds: [],
    });
    if (response.ok) return;
    if (response.status === 409 && attempt === 0) continue;
    const refusal = await response.json().catch(() => ({})) as { error?: string; code?: string };
    throw new PageControlError(refusal.code ?? "page_rename_failed", response.status, refusal.error ?? "The page could not be renamed");
  }
}

async function refreshSession(env: Env, spaceId: string, pageId: string, authUser: AuthUser,
  settings: { agentSuggestOnly?: boolean; redact?: { needle: string; replacement: string }; replace?: boolean } = {}): Promise<void> {
  if (env.RELAY_PAGE_SESSION) await sessionCall(env, spaceId, pageId, "/internal/reload", { principal: sessionPrincipal(authUser), ...settings });
}

async function sessionResponse(c: PageCtx, work: () => Promise<Response>): Promise<Response> {
  try { return relayResponse(await work(), { "content-type": "application/json", ...NO_STORE }); }
  catch (error) { return failure(c, error); }
}

async function sessionPresent(env: Env, spaceId: string, pageId: string): Promise<PageSessionPresent[]> {
  if (!env.RELAY_PAGE_SESSION) return [];
  return pageSession(env, spaceId, pageId).fetch(new Request("https://page-session/internal/presence"))
    .then((response) => response.ok ? response.json() as Promise<{ present: PageSessionPresent[] }> : { present: [] })
    .then((result) => result.present, () => []);
}

const PUBLIC_SESSION_PRESENCE_TIMEOUT_MS = 120;
async function sessionPresentBounded(env: Env, spaceId: string, pageId: string): Promise<PageSessionPresent[]> {
  if (!env.RELAY_PAGE_SESSION) return [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      sessionPresent(env, spaceId, pageId),
      new Promise<PageSessionPresent[]>((resolve) => { timer = setTimeout(() => resolve([]), PUBLIC_SESSION_PRESENCE_TIMEOUT_MS); }),
    ]);
  } finally { if (timer !== undefined) clearTimeout(timer); }
}

export function registerPageRoutes(app: Hono<{ Bindings: Env }>): void {
  const base = "/api/spaces/:spaceId/pages";
  const r = hubRouter(app, { errors: "authority", headers: NO_STORE });
  const spaceArgs = (c: PageCtx, principal: PagePrincipal) => ({ requestId: crypto.randomUUID(), spaceId: c.req.param("spaceId")!, principal });
  const pageArgs = (c: PageCtx, principal: PagePrincipal) => ({ ...spaceArgs(c, principal), pageId: c.req.param("pageId")! });
  const overviewHuman = (who: PagePrincipal) => {
    if (who.kind !== "user") throw new PageControlError("page_overview_human_only", 403);
    return who.id;
  };
  const notifyAgentPageReading = (c: PageCtx, authUser: AuthUser, spaceId: string, pageId: string, blockId: string, conversationId?: string) => {
    if (!authUser.agentRun) return;
    scheduleAgentRunAttention(c, authUser.agentRun, { containerKind: "page", containerId: pageId, blockId: blockId || pageId, verb: "reading", source: "explicit_read" });
    if (c.env.RELAY_PAGE_SESSION) {
      waitUntilSafe(c, sessionCall(c.env, spaceId, pageId, "/internal/view", { principal: sessionPrincipal(authUser, conversationId), blockId }));
    }
  };
  const withCachedChannelRoute = async <T>(env: Env, channelId: string, tag: string, execute: (requestId: string, spaceId?: string) => Promise<T>): Promise<T> => {
    const requestId = crypto.randomUUID();
    const { placement, fromCache } = await postgresCachedMessageRoute(env, channelId, `${tag}:${requestId}`);
    try { return await execute(requestId, placement.spaceId); }
    catch (error) {
      if (fromCache && error instanceof PageControlError && error.status === 404) {
        evictCachedMessageRoute(env, channelId);
        return execute(crypto.randomUUID(), undefined);
      }
      throw error;
    }
  };

  r.post("/api/channels/:channelId/page-output", { auth: "any" }, async ({ c, user: auth }) => {
    const bound = auth.agentRun;
    const raw = shieldText(await c.req.text());
    const plan = mbt.validatePageOutputRequest(Boolean(bound), bound?.instanceId ?? "", bound?.channelId ?? "", c.req.param("channelId"), raw.text);
    if (!plan.ok) return c.json(JSON.parse(plan.payload_json), plan.status as ContentfulStatusCode, NO_STORE);
    const input = parsePageAssistantOutput(unshieldValue(JSON.parse(plan.payload_json), raw.shielded));
    const ownerCell = relayRuntimeOwnerCellName(bound!.ownerUserId);
    if (!input || !ownerCell) return c.json({ error: "Invalid assistant output" }, 400, NO_STORE);
    const response = await relayRuntimeCellNamed(c.env, ownerCell).fetch(new Request(`https://runtime${PAGE_ASSISTANT_OUTPUT_PATH}`, {
      method: "POST", headers: { "content-type": "application/json", [RELAY_RUNTIME_CELL_HEADER]: ownerCell },
      body: JSON.stringify({ spaceId: bound!.spaceId, principal: sessionPrincipal(auth), input }),
    }));
    if (response.ok && input.type === "text" && input.target?.page) {
      scheduleAgentRunAttention(c, bound!, { containerKind: "page", containerId: input.target.page, blockId: input.target.page, verb: "writing", source: "explicit_write" });
    }
    return relayResponse(response, NO_STORE);
  });

  const claimsRemoved = (c: PageCtx) => c.json({
    code: "page_claims_removed",
    error: "Page claims were removed: nothing is claimed, released or settled any more. Carry on with the work, and update the page when your work changes what it says.",
  }, 410, NO_STORE);
  app.on(["GET", "POST"], `${base}/:pageId/claims`, claimsRemoved);
  app.delete(`${base}/:pageId/claims/:claimId`, claimsRemoved);
  app.post("/api/channels/:channelId/page-writeback", claimsRemoved);

  r.get("/api/channels/:channelId/page-space", { auth: "principal" }, ({ c, principal }) =>
    repository(c.env).spaceOfConversation({ requestId: crypto.randomUUID(), conversationId: c.req.param("channelId"), principal }));
  r.get(base, { auth: "principal" }, ({ c, principal }) => repository(c.env).tree(spaceArgs(c, principal)));

  r.get(`${base}/search`, { auth: "principal" }, async ({ c, user: authUser, principal }) => {
    const query = c.req.query("query") ?? "";
    const result = await repository(c.env).search({ ...spaceArgs(c, principal), query });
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
    return repository(c.env).recentChanges({ ...spaceArgs(c, principal), ...(limit ? { limit: Number(limit) } : {}) });
  });
  r.get(`${base}/overview`, { auth: "principal" }, ({ c, principal }) => repository(c.env).overview(spaceArgs(c, principal)));
  r.post(`${base}/overview/briefing`, { auth: "principal" }, async ({ c, principal }) => {
    const userId = overviewHuman(principal), body = await json(c);
    const parsed = JSON.parse(mbt.validateOverviewBriefingBody(shieldJson(body).json)) as { offsetMinutes: number; from: string; to: string };
    return pageBriefing(c.env, { spaceId: c.req.param("spaceId"), userId, timeZone: briefingTimeZone(body.timeZone), ...parsed });
  });
  r.put(`${base}/overview/seen`, { auth: "principal" }, async ({ c, principal }) => {
    const body = await json(c);
    return repository(c.env).markOverviewSeen({ ...spaceArgs(c, principal), through: typeof body.through === "string" ? body.through : "" });
  });
  r.put(`${base}/overview/handled`, { auth: "principal" }, async ({ c, principal }) => {
    const body = await json(c);
    return repository(c.env).markResultHandled({
      ...spaceArgs(c, principal), pageId: typeof body.pageId === "string" ? body.pageId : "",
      revision: integer(body.revision), ...(typeof body.conversationId === "string" ? { conversationId: body.conversationId } : {}),
    });
  });

  r.get(`${base}/overview/dream`, { auth: "principal" }, ({ c, principal }) => readSpaceDream(c.env, { spaceId: c.req.param("spaceId"), userId: overviewHuman(principal) }));
  r.post(`${base}/overview/dream/run`, { auth: "principal" }, async ({ c, principal }) => (await triggerSpaceDream(c.env, { spaceId: c.req.param("spaceId"), userId: overviewHuman(principal), triggerKind: "manual" })).read);
  r.put(`${base}/overview/dream/rules`, { auth: "principal" }, async ({ c, principal }) => {
    const userId = overviewHuman(principal);
    const plan = mbt.validateDreamRulesBody(shieldJson(await json(c)).json);
    throwPagePlan(plan);
    return setSpaceDreamRulesPage(c.env, { spaceId: c.req.param("spaceId"), userId, pageId: JSON.parse(plan.payload_json).pageId });
  });
  r.post(`${base}/overview/dream/:dreamId/proposals/:proposalId/apply`, { auth: "any" }, ({ c, user: authUser }) =>
    applySpaceDreamProposal(c.env, { spaceId: c.req.param("spaceId"), dreamId: c.req.param("dreamId"), proposalId: c.req.param("proposalId"), authUser }));
  r.put(`${base}/overview/dream/:dreamId/proposals/:proposalId/state`, { auth: "principal" }, async ({ c, principal }) => {
    const userId = overviewHuman(principal), sh = shieldJson(await json(c));
    const plan = mbt.validateDreamProposalStateBody(sh.json);
    throwPagePlan(plan);
    return markSpaceDreamProposal(c.env, {
      spaceId: c.req.param("spaceId"), dreamId: c.req.param("dreamId"), proposalId: c.req.param("proposalId"), userId,
      ...unshieldValue(JSON.parse(plan.payload_json), sh.shielded),
    });
  });

  r.get(`${base}/overview/live`, { auth: "principal" }, ({ c, principal }) => readSpaceLiveOverview(c.env, { spaceId: c.req.param("spaceId"), userId: overviewHuman(principal) }));
  r.put(`${base}/overview/live`, { auth: "principal" }, async ({ c, principal }) => {
    const userId = overviewHuman(principal), plan = mbt.validateLiveOverviewPutBody(shieldJson(await json(c)).json);
    throwPagePlan(plan);
    return updateSpaceLiveOverview(c.env, { spaceId: c.req.param("spaceId"), userId, ...JSON.parse(plan.payload_json) });
  });
  r.post(`${base}/overview/live/initialize`, { auth: "principal" }, async ({ c, principal }) => {
    const userId = overviewHuman(principal), plan = mbt.validateLiveOverviewInitBody(shieldJson(await json(c)).json);
    throwPagePlan(plan);
    return initializeSpaceLiveOverview(c.env, { spaceId: c.req.param("spaceId"), userId, ...JSON.parse(plan.payload_json) });
  });
  r.post(`${base}/overview/live/rotate`, { auth: "principal" }, ({ c, principal }) => rotateSpaceLiveOverview(c.env, { spaceId: c.req.param("spaceId"), userId: overviewHuman(principal) }));

  r.post(base, { auth: "principal" }, async ({ c, user: authUser, principal }) => {
    const body = await json(c), spaceId = c.req.param("spaceId");
    const started = typeof body.document === "string" ? startedDocument(body.document) : null;
    const created = await repository(c.env).create({
      requestId: crypto.randomUUID(), spaceId, principal,
      ...(started ? { body: started.markdown } : { title: body.title as string, ...(typeof body.body === "string" ? { body: body.body } : {}) }),
      ...(body.parentPageId !== undefined ? { parentPageId: body.parentPageId as string | null } : {}),
      ...(body.afterPageId !== undefined ? { afterPageId: body.afterPageId as string | null } : {}),
      ...(body.accessMode !== undefined ? { accessMode: body.accessMode as "open" | "restricted" } : {}),
    });
    if (!started && typeof body.body === "string") {
      if (nornBlocks(body.body).length > 0) await syncPagePrograms(c.env, { spaceId, pageId: created.page.pageId, userId: authUser.agentRun?.ownerUserId ?? authUser.id });
      if (nornFactBlocks(body.body).length > 0) await syncPageFacts(c.env, { spaceId, pageId: created.page.pageId, ...(authUser.agentRun?.channelId ? { editorConversationId: authUser.agentRun.channelId } : {}) });
    }
    if (!started) return created;
    let seeded = false;
    try {
      const response = await sessionCall(c.env, spaceId, created.page.pageId, "/internal/seed", { principal: sessionPrincipal(authUser), document: base64UrlEncodeBytes(started.update) });
      seeded = response.ok && (await response.json() as { seeded?: boolean }).seeded === true;
    } catch { /* Unseeded, the session loads the page from its markdown, and the editor opens it afresh. */ }
    return { ...created, seeded };
  });

  r.get(`${base}/:pageId`, { auth: "principal" }, async ({ c, user: authUser, principal }) => {
    const spaceId = c.req.param("spaceId"), pageId = c.req.param("pageId");
    const q = JSON.parse(mbt.planPageGetQuery(shieldJson({
      revision: c.req.query("revision"), outline: c.req.query("outline"), section: c.req.query("section"),
      blockId: c.req.query("blockId"), conversationId: c.req.query("conversationId"),
    }).json, authUser.agentRun?.channelId ?? "")) as {
      revision?: number; outline: boolean; hasSection: boolean; sectionId: string; effectiveBlockId: string;
      trailConversationId?: string; skipImplicitLink: boolean; cursorScope: "outline" | "section" | "full";
    };
    const result = await repository(c.env).read({
      requestId: crypto.randomUUID(), spaceId, pageId, principal,
      ...(q.revision !== undefined ? { revision: q.revision } : {}),
      ...(q.trailConversationId ? { conversationId: q.trailConversationId } : {}),
      ...(q.effectiveBlockId ? { blockId: q.effectiveBlockId } : {}),
      ...(q.skipImplicitLink ? { skipImplicitLink: true } : {}),
      cursorScope: q.cursorScope,
    });
    notifyAgentPageReading(c, authUser, spaceId, pageId, q.effectiveBlockId, q.trailConversationId);
    if (q.outline) return { page: { ...result.page, body: "" }, outline: pageOutline(result.page.body) };
    if (q.hasSection) {
      const section = pageSection(result.page.body, q.sectionId);
      if (!section) throw noSuchSection(q.sectionId);
      return { page: { ...result.page, body: result.page.body.slice(section.start, section.end) }, section: { id: q.sectionId, title: section.title } };
    }
    return result;
  });

  app.put(`${base}/:pageId`, async (c) => sessionResponse(c, async () => {
    const body = await json(c);
    const { spaceId, pageId, authUser } = await accessAsCaller(c);
    const conversationIds = stringList(body.conversationIds), removePrograms = stringList(body.removePrograms);
    const baseRevision = integer(body.baseRevision);
    let text = typeof body.body === "string" ? body.body : "";
    if (typeof body.sectionId === "string") {
      const hasSectionId = body.sectionId.length > 0;
      const hasHeadingLine = /^ {0,3}#{1,6}(?:[ \t]|$)/mu.test(text.trimStart().split("\n", 1)[0] ?? "");
      if (pageSectionEditGate({ hasSectionId, hasHeadingLine, sectionFound: true }) === "deny_heading_required") {
        throw new PageControlError("invalid_request", 400, "A section's text starts with its heading line; nothing was written");
      }
      const { page } = await repository(c.env).read({ requestId: crypto.randomUUID(), spaceId, pageId, principal: runPrincipalOf(authUser), revision: baseRevision });
      const written = replacePageSection(page.body, body.sectionId, text);
      if (pageSectionEditGate({ hasSectionId, hasHeadingLine, sectionFound: written !== null }) !== "allow") throw noSuchSection(body.sectionId);
      text = written!;
    }
    const anchorChannelId = authUser.agentRun ? (conversationIds[0] || authUser.agentRun.channelId) : undefined;
    const cursorAnchor = authUser.agentRun && anchorChannelId && authUser.agentRun.instanceId
      ? await readAgentChannelAnchor(c.env, { ownerUserId: authUser.agentRun.ownerUserId, instanceId: authUser.agentRun.instanceId, channelId: anchorChannelId })
      : undefined;
    const editResponse = await sessionCall(c.env, spaceId, pageId, "/internal/edit", {
      principal: sessionPrincipal(authUser, conversationIds[0]), baseRevision, body: text, conversationIds,
      ...(cursorAnchor ? { cursorAnchor } : {}), ...(removePrograms.length ? { removePrograms } : {}),
    });
    if (authUser.agentRun && editResponse.ok) {
      scheduleAgentRunAttention(c, authUser.agentRun, { containerKind: "page", containerId: pageId, blockId: (typeof body.sectionId === "string" && body.sectionId.trim()) || pageId, verb: "editing", source: "explicit_write" });
    }
    return editResponse;
  }));

  r.put(`${base}/:pageId/publication`, { auth: "principal" }, async ({ c, principal }) => {
    const patch = parsePublicationPatch(await json(c));
    if (!patch) throw new PageControlError("invalid_request", 400, "published, publicSlug, or publicHistoryEnabled is required");
    const result = await repository(c.env).publish({ requestId: crypto.randomUUID(), spaceId: c.req.param("spaceId"), pageId: c.req.param("pageId"), principal, ...patch });
    if (result.page.publishedAt && result.page.publicId) {
      schedulePublicShareIndexNow(c, "page", { publicId: result.page.publicId, publicSlug: result.page.publicSlug, title: result.page.title });
    }
    return result;
  });

  r.get(`${base}/:pageId/sharing`, { auth: "principal" }, ({ c, principal }) => repository(c.env).sharing(pageArgs(c, principal)));
  r.post(`${base}/:pageId/guests`, { auth: "human" }, async ({ c, user: authUser }) => {
    const body = await json(c), spaceId = c.req.param("spaceId"), pageId = c.req.param("pageId");
    const shared = await repository(c.env).addGuests({ ...pageArgs(c, runPrincipalOf(authUser)), emails: stringList(body.emails) });
    const told = await deliverSharedGuestEmails(c, "page", authUser, shared, `${appOrigin(c.env)}/p/${encodeURIComponent(spaceId)}/${encodeURIComponent(pageId)}`);
    return { sharing: shared.sharing, sent: told.sent, failed: told.failed };
  });
  r.delete(`${base}/:pageId/guests/:email`, { auth: "principal" }, ({ c, principal }) =>
    repository(c.env).removeGuest({ ...pageArgs(c, principal), email: decodeURIComponent(c.req.param("email")) }));

  const mapPublicPresent = (items: PageSessionPresent[]) => items.map(({ name, color, kind, activity }) => ({ name, color, kind, activity }));
  r.get(`${base}/:pageId/reader`, { auth: "human" }, async ({ c, user: authUser }) => {
    const spaceId = c.req.param("spaceId"), pageId = c.req.param("pageId");
    const read = await repository(c.env).sharedRead({ requestId: crypto.randomUUID(), spaceId, pageId, userId: authUser.id, email: authUser.email });
    return { ...read, present: mapPublicPresent(await sessionPresent(c.env, spaceId, pageId)) };
  });
  r.get(`${base}/:pageId/reader/media/:file`, { auth: "human" }, async ({ c, user: authUser }) => {
    const spaceId = c.req.param("spaceId"), pageId = c.req.param("pageId");
    const { page } = await repository(c.env).sharedRead({ requestId: crypto.randomUUID(), spaceId, pageId, userId: authUser.id, email: authUser.email, record: false });
    return pageMediaResponse(c, { spaceId, pageId, body: page.body, unsaved: false, cacheControl: "private, max-age=300" });
  });
  r.get("/api/share/resolve/page/:publicId", { auth: "principal" }, async ({ c, user: authUser, principal }) => ({
    target: await repository(c.env).resolveByPublicId({ requestId: crypto.randomUUID(), publicId: c.req.param("publicId"), principal, email: authUser.email }),
  }));
  r.get("/api/pages/:publicId/reader", { auth: "human" }, async ({ c, user: authUser }) => {
    const read = await repository(c.env).sharedReadByPublicId({ requestId: crypto.randomUUID(), publicId: c.req.param("publicId"), userId: authUser.id, email: authUser.email });
    return { ...read, present: mapPublicPresent(await sessionPresent(c.env, read.page.spaceId, read.page.pageId)) };
  });
  r.get("/api/pages/:publicId/reader/media/:file", { auth: "human" }, async ({ c, user: authUser }) => {
    const { page } = await repository(c.env).sharedReadByPublicId({ requestId: crypto.randomUUID(), publicId: c.req.param("publicId"), userId: authUser.id, email: authUser.email, record: false });
    return pageMediaResponse(c, { spaceId: page.spaceId, pageId: page.pageId, body: page.body, unsaved: false, cacheControl: "private, max-age=300" });
  });

  r.get(`${base}/:pageId/awareness`, { auth: "principal" }, async ({ c, principal: caller }): Promise<PageAwareness> => {
    const spaceId = c.req.param("spaceId"), pageId = c.req.param("pageId"), scope = c.req.query("scope") ?? "";
    if (scope === "sections") {
      const { headRevision, order, updates } = await repository(c.env).blockUpdates({ requestId: crypto.randomUUID(), spaceId, pageId, principal: caller });
      const uSh = shieldJson(Object.fromEntries(updates));
      return unshieldValue(JSON.parse(mbt.buildPageAwarenessJson(pageId, headRevision, "sections", shieldJson(order).json, uSh.json, "[]", "[]", "{}")), uSh.shielded);
    }
    const [[{ headRevision, order, updates }, present], [links, conversations]] = await Promise.all([
      repository(c.env).blockUpdates({ requestId: crypto.randomUUID(), spaceId, pageId, principal: caller }).then(async (read) => [read, await sessionPresent(c.env, spaceId, pageId)] as const),
      repository(c.env).links({ requestId: crypto.randomUUID(), spaceId, pageId, principal: caller, describe: linkedConversations(spaceId) }).then(({ links, described }) => [links, described ?? []] as const),
    ]);
    const uSh = shieldJson(Object.fromEntries(updates)), pSh = shieldJson(present), lSh = shieldJson(links), wSh = shieldJson(Object.fromEntries(workingBySection(links, conversations)));
    return unshieldValue(JSON.parse(mbt.buildPageAwarenessJson(pageId, headRevision, "", shieldJson(order).json, uSh.json, pSh.json, lSh.json, wSh.json)), uSh.shielded || pSh.shielded || lSh.shielded || wSh.shielded);
  });

  r.get(`${base}/:pageId/read`, { auth: "principal" }, ({ c, principal }) => repository(c.env).readState(pageArgs(c, principal)));
  r.put(`${base}/:pageId/read`, { auth: "principal" }, async ({ c, principal }) =>
    repository(c.env).markRead({ ...pageArgs(c, principal), revision: integer((await json(c)).revision) }));

  r.post(`${base}/:pageId/co-writing`, { auth: "principal" }, async ({ c, user: authUser, principal }) => {
    const body = await json(c);
    const at = { spaceId: c.req.param("spaceId"), pageId: c.req.param("pageId"), conversationId: typeof body.conversationId === "string" ? body.conversationId : "" };
    const started = await repository(c.env).startCoWriting({ requestId: crypto.randomUUID(), ...at, principal });
    if (body.live === true) await tellPageCoWriter(c.env, { ...at, userId: authUser.id, active: true });
    return started;
  });
  r.delete(`${base}/:pageId/co-writing/:conversationId`, { auth: "principal" }, async ({ c, user: authUser, principal }) => {
    const at = { spaceId: c.req.param("spaceId"), pageId: c.req.param("pageId"), conversationId: c.req.param("conversationId") };
    const ended = await repository(c.env).endCoWriting({ requestId: crypto.randomUUID(), ...at, principal });
    if (ended.ended) await tellPageCoWriter(c.env, { ...at, userId: authUser.id, active: false });
    return ended;
  });
  r.post(`${base}/:pageId/co-writing/:conversationId/undo`, {}, async ({ c }) => {
    const { spaceId, pageId, authUser, page } = await accessAsCaller(c);
    if (authUser.agentRun || !page.canEdit) throw new PageControlError("page_co_writing_human_only", 403, "Only a person who may edit the page takes back an Agent's change");
    return sessionResponse(c, () => sessionCall(c.env, spaceId, pageId, "/internal/co-write-undo", { principal: sessionPrincipal(authUser), conversationId: c.req.param("conversationId") }));
  });
  r.get(`${base}/:pageId/suggestions`, { auth: "principal" }, ({ c, principal }) => repository(c.env).suggestions(pageArgs(c, principal)));
  r.post(`${base}/:pageId/suggestions/review`, { auth: "principal" }, async ({ c, principal }) =>
    repository(c.env).reviewSuggestions({ ...pageArgs(c, principal), through: integer((await json(c)).through) }));
  r.put(`${base}/:pageId/summary`, { auth: "principal" }, async ({ c, principal }) => {
    const body = await json(c);
    return repository(c.env).setSummary({ ...pageArgs(c, principal), baseRevision: integer(body.baseRevision), summary: body.summary as string });
  });

  r.post("/api/channels/:channelId/pre-review", { auth: "any" }, async ({ c, user: authUser }) => {
    const channelId = c.req.param("channelId"), run = authUser.agentRun;
    const sh = shieldJson(await json(c));
    const plan = mbt.validatePreReviewRequest(Boolean(run && run.channelId === channelId), sh.json);
    if (!plan.ok) return c.json(JSON.parse(plan.payload_json), plan.status as ContentfulStatusCode);
    const { verdict, summary } = unshieldValue(JSON.parse(plan.payload_json), sh.shielded) as { verdict: "pass" | "changes"; summary: string };
    return publishPreReviewVerdict(c.env, { channelId, actorUserId: run!.ownerUserId, runId: run!.runId, verdict, summary });
  });

  type LoadedPublicPage = { page: PublicPage; etag: string; canonicalSegment: string; presence?: Promise<PageSessionPresent[]> };
  const servePublicPage = (
    route: string, loadPage: (c: PageCtx) => Promise<LoadedPublicPage>,
    answer: (c: PageCtx, loaded: LoadedPublicPage, startedAt: number) => Promise<Response>,
    handleHead?: (c: PageCtx, startedAt: number) => Promise<Response>,
  ) => app.get(route, async (c) => {
    const startedAt = Date.now();
    try {
      if (handleHead && c.req.method === "HEAD") return await handleHead(c, startedAt);
      return await answer(c, await loadPage(c), startedAt);
    } catch (error) {
      if (error instanceof PageControlError && error.status === 404) {
        return c.req.method === "HEAD" ? new Response(null, { status: 404, headers: NO_STORE }) : c.json({ error: "Page not found", code: "page_not_found" }, 404, NO_STORE);
      }
      return failure(c, error);
    }
  });
  const handleShortIdPublicPageHead = async (c: PageCtx, startedAt: number) => {
    const head = await repository(c.env).publicHeadByPublicId({ requestId: crypto.randomUUID(), publicId: c.req.param("publicId")! });
    return publicShareHeadResponse(c.req.raw.headers.get("if-none-match"), { etag: head.etag, canonicalSegment: head.canonicalSegment, startedAt });
  };
  const publicPageDocument = async (c: PageCtx, loaded: LoadedPublicPage, startedAt: number) => {
    const headers = publicShareHeaders({ etag: loaded.etag, canonicalSegment: loaded.canonicalSegment, stage: "hub-read", startedAt });
    if (etagMatchesHeader(c.req.raw.headers.get("if-none-match"), loaded.etag)) return new Response(null, { status: 304, headers });
    return c.json({ page: loaded.page, present: mapPublicPresent(await (loaded.presence ?? sessionPresentBounded(c.env, loaded.page.spaceId, loaded.page.pageId))) }, 200, headers);
  };
  const publicPageMedia = (c: PageCtx, loaded: LoadedPublicPage) =>
    pageMediaResponse(c, { spaceId: loaded.page.spaceId, pageId: loaded.page.pageId, body: loaded.page.body, unsaved: false, cacheControl: "public, max-age=300" });
  const loadLegacyPublicPage = async (c: PageCtx, includePresence: boolean): Promise<LoadedPublicPage> => {
    const spaceId = c.req.param("spaceId")!, pageId = c.req.param("pageId")!;
    const presence = includePresence ? sessionPresentBounded(c.env, spaceId, pageId) : undefined;
    return { ...(await repository(c.env).publicRead({ requestId: crypto.randomUUID(), spaceId, pageId })), ...(presence ? { presence } : {}) };
  };
  const loadShortIdPublicPage = async (c: PageCtx, includePresence: boolean): Promise<LoadedPublicPage> => {
    let presence: Promise<PageSessionPresent[]> | undefined;
    const loaded = await repository(c.env).publicReadByPublicId({
      requestId: crypto.randomUUID(), publicId: c.req.param("publicId")!,
      ...(includePresence ? { onResolved: (route) => { presence = sessionPresentBounded(c.env, route.spaceId, route.targetId); } } : {}),
    });
    return { ...loaded, ...(presence ? { presence } : {}) };
  };
  servePublicPage("/api/public/spaces/:spaceId/pages/:pageId", (c) => loadLegacyPublicPage(c, true), publicPageDocument);
  servePublicPage("/api/public/spaces/:spaceId/pages/:pageId/media/:file", (c) => loadLegacyPublicPage(c, false), publicPageMedia);
  servePublicPage("/api/public/pages/:publicId", (c) => loadShortIdPublicPage(c, true), publicPageDocument, handleShortIdPublicPageHead);
  servePublicPage("/api/public/pages/:publicId/media/:file", (c) => loadShortIdPublicPage(c, false), publicPageMedia);
  r.get("/api/public/sitemap", { headers: { "cache-control": "public, max-age=300, stale-while-revalidate=600" } }, async ({ c }) => ({
    entries: await repository(c.env).listPublicSitemap({ requestId: crypto.randomUUID(), limit: 1000 }),
  }));
  const servePublicPageHistory = (route: string, load: (c: PageCtx) => Promise<Record<string, unknown>>) => app.get(route, async (c) => {
    try { return c.json(await load(c), 200, PUBLIC_HISTORY_HEADERS); }
    catch (error) { return error instanceof PageControlError && error.status === 404 ? c.json({ error: error.message, code: error.code }, 404, PUBLIC_HISTORY_HEADERS) : failure(c, error); }
  });
  const parseRevisionParam = (raw: string | undefined): number => { const p = mbt.parsePositiveRevisionParam(raw ?? ""); throwPagePlan(p); return JSON.parse(p.payload_json).revision; };
  const publicHistoryQuery = (c: PageCtx) => ({ requestId: crypto.randomUUID(), ...(c.req.query("before") ? { before: Number(c.req.query("before")) } : {}), ...(c.req.query("limit") ? { limit: Number(c.req.query("limit")) } : {}) });
  servePublicPageHistory("/api/public/pages/:publicId/history", (c) => repository(c.env).publicHistoryByPublicId({ ...publicHistoryQuery(c), publicId: c.req.param("publicId")! }));
  servePublicPageHistory("/api/public/pages/:publicId/revisions/:revision", (c) => repository(c.env).publicRevisionByPublicId({ requestId: crypto.randomUUID(), publicId: c.req.param("publicId")!, revision: parseRevisionParam(c.req.param("revision")) }));
  servePublicPageHistory("/api/public/spaces/:spaceId/pages/:pageId/history", (c) => repository(c.env).publicHistory({ ...publicHistoryQuery(c), spaceId: c.req.param("spaceId")!, pageId: c.req.param("pageId")! }));
  servePublicPageHistory("/api/public/spaces/:spaceId/pages/:pageId/revisions/:revision", (c) => repository(c.env).publicRevision({ requestId: crypto.randomUUID(), spaceId: c.req.param("spaceId")!, pageId: c.req.param("pageId")!, revision: parseRevisionParam(c.req.param("revision")) }));
  r.get(`${base}/:pageId/media/:file`, {}, async ({ c }) => { const { spaceId, pageId, page } = await readAsCaller(c); return pageMediaResponse(c, { spaceId, pageId, body: page.body, unsaved: true, cacheControl: "private, max-age=3600" }); });
  r.get(`${base}/:pageId/files/:file`, {}, async ({ c }) => { const { spaceId, pageId, page } = await readAsCaller(c); return pageFileResponse(c, { spaceId, pageId, body: page.body, cacheControl: "private, max-age=3600" }); });

  r.post(`${base}/:pageId/live`, {}, async ({ c }) => {
    const request = await json(c), reqSh = shieldJson(request);
    if (request.document !== PAGE_DOCUMENT_FRAGMENT) {
      return c.json({ error: "This page editor is out of date; reload to keep editing", code: "page_client_outdated" }, 409, NO_STORE);
    }
    const { spaceId, pageId, authUser, page } = await accessAsCaller(c);
    const plan = mbt.planPageLiveTicketRequest(reqSh.json, Boolean(authUser.agentRun), page.canEdit, page.agentSuggestOnly, PAGE_DOCUMENT_FRAGMENT);
    throwPagePlan(plan);
    const ticket = `${crypto.randomUUID()}${crypto.randomUUID()}`.replaceAll("-", "");
    const flags = unshieldValue(JSON.parse(plan.payload_json), reqSh.shielded) as Record<string, unknown>;
    const registered = await sessionCall(c.env, spaceId, pageId, "/internal/ticket", { ticket, principal: sessionPrincipal(authUser), canEdit: page.canEdit, ...flags });
    if (!registered.ok) throw new ServiceUnavailable("page_session_unavailable", "Page session is unavailable");
    return { protocol: `${PAGE_SESSION_SUBPROTOCOL_PREFIX}${ticket}`, socketPath: `/ws/pages/${encodeURIComponent(spaceId)}/${encodeURIComponent(pageId)}`, canEdit: page.canEdit, headRevision: page.headRevision, heartbeat: PAGE_SESSION_HEARTBEAT_PING };
  });

  r.get("/ws/pages/:spaceId/:pageId", {}, ({ c }) => {
    const wsPlan = mbt.validatePageWsUpgrade(c.req.header("Upgrade") ?? "", c.req.header("sec-websocket-protocol") ?? "", PAGE_SESSION_SUBPROTOCOL_PREFIX);
    if (!wsPlan.ok) return c.json(JSON.parse(wsPlan.payload_json), wsPlan.status as ContentfulStatusCode);
    const headers = new Headers(c.req.raw.headers);
    headers.set("x-xmatrix-page-ticket", JSON.parse(wsPlan.payload_json).ticket);
    return pageSession(c.env, c.req.param("spaceId"), c.req.param("pageId")).fetch(new Request("https://page-session/ws", { headers }));
  });

  r.patch(`${base}/:pageId`, { auth: "principal" }, async ({ c, user: authUser, principal }) => {
    const sh = shieldJson(await json(c)), spaceId = c.req.param("spaceId"), pageId = c.req.param("pageId");
    const plan = unshieldValue(JSON.parse(mbt.planPagePatchBody(sh.json)), sh.shielded) as {
      title?: string; structural: boolean; update: Record<string, unknown>;
      hasAgentSuggestOnly: boolean; agentSuggestOnly: boolean; needsRevalidate: boolean; needsSubtree: boolean;
    };
    if (plan.title !== undefined) await renamePage(c.env, spaceId, pageId, authUser, plan.title);
    if (!plan.structural) return repository(c.env).read({ requestId: crypto.randomUUID(), spaceId, pageId, principal });
    const result = await repository(c.env).update({ requestId: crypto.randomUUID(), spaceId, pageId, principal, ...plan.update });
    if (plan.hasAgentSuggestOnly) await refreshSession(c.env, spaceId, pageId, authUser, { agentSuggestOnly: plan.agentSuggestOnly });
    if (plan.needsRevalidate) {
      let targetPageIds: readonly string[] = [pageId];
      if (plan.needsSubtree) {
        const tree = await repository(c.env).tree({ requestId: crypto.randomUUID(), spaceId, principal: runPrincipalOf(authUser) }).catch(() => null);
        if (tree) targetPageIds = mbt.collectPageSubtreeIds(pageId, shieldJson(tree.pages).json);
      }
      await Promise.all(targetPageIds.map((id) => sessionCall(c.env, spaceId, id, "/internal/revalidate", {}).catch(() => undefined)));
    }
    return result;
  });

  app.delete(`${base}/:pageId`, async (c) => sessionResponse(c, async () => {
    const authUser = await requireAuth(c.req.raw, c.env);
    return sessionCall(c.env, c.req.param("spaceId"), c.req.param("pageId"), "/internal/remove", { principal: sessionPrincipal(authUser) });
  }));

  r.get(`${base}/:pageId/changes`, { auth: "principal" }, async ({ c, user: authUser, principal: caller }): Promise<PageChanges> => {
    const plan = mbt.validatePageChangesQuery(c.req.query("since") ?? "");
    throwPagePlan(plan);
    const since = (JSON.parse(plan.payload_json) as { since: number }).since;
    const spaceId = c.req.param("spaceId"), pageId = c.req.param("pageId");
    const read = (revision?: number) => repository(c.env).read({ requestId: crypto.randomUUID(), spaceId, pageId, principal: caller, ...(revision ? { revision } : {}) }).then((res) => res.page);
    const [head, before] = await Promise.all([read(), read(since)]);
    const { revisions } = await repository(c.env).history({ requestId: crypto.randomUUID(), spaceId, pageId, principal: caller, limit: 50 });
    if (authUser.agentRun) {
      notifyAgentPageReading(c, authUser, spaceId, pageId, "");
      const conversationId = c.req.query("conversationId")?.trim() || authUser.agentRun.channelId;
      if (conversationId) {
        waitUntilSafe(c, repository(c.env).recordCursorTrail({
          requestId: crypto.randomUUID(), spaceId, conversationId, principal: caller,
          entries: [{ pageId, blockId: "", verb: "reading", scope: "changes", revision: head.headRevision, baseRevision: since }],
        }));
      }
    }
    const revSh = shieldJson(revisions);
    return {
      pageId, since, headRevision: head.headRevision,
      revisions: unshieldValue(JSON.parse(mbt.filterSortPageChangesRevisions(revSh.json, since)), revSh.shielded),
      diff: pageLineDiff(canonicalPageMarkdown(before.body), canonicalPageMarkdown(head.body)),
    };
  });

  r.get(`${base}/:pageId/blame`, { auth: "principal" }, ({ c, principal }): Promise<PageBlame> => repository(c.env).blame(pageArgs(c, principal)));
  r.get(`${base}/:pageId/revisions/:revision/moment`, { auth: "principal" }, async ({ c, principal }) => {
    const plan = mbt.validateRevisionMomentQuery(c.req.param("revision"), c.req.query("conversation") ?? "");
    throwPagePlan(plan);
    const { revision, conversationId } = JSON.parse(plan.payload_json) as { revision: number; conversationId: string };
    return { moment: await repository(c.env).revisionMoment({ ...pageArgs(c, principal), revision, conversationId }) };
  });
  const feedOpts = (c: PageCtx, principal: PagePrincipal) => {
    const before = c.req.query("before"), limit = c.req.query("limit");
    return { ...pageArgs(c, principal), ...(before ? { before: Number(before) } : {}), ...(limit ? { limit: Number(limit) } : {}) };
  };
  r.get(`${base}/:pageId/history`, { auth: "principal" }, ({ c, principal }) => repository(c.env).history(feedOpts(c, principal)));
  r.get(`${base}/:pageId/recent-changes`, { auth: "principal" }, ({ c, principal }) => repository(c.env).pageRecentChanges(feedOpts(c, principal)));
  r.get(`${base}/:pageId/github-file`, {}, async ({ c }) => {
    const { spaceId, authUser, page } = await readAsCaller(c);
    return embeddedGitHubFileRouteResponse(c, { spaceId, actorUserId: authUser.agentRun?.ownerUserId ?? authUser.id, documentBody: page.body, containerLabel: "page" });
  });
  r.post(`${base}/:pageId/revisions/:revision/promote`, { auth: "principal" }, async ({ c, user: authUser, principal }) => {
    const body = await json(c), spaceId = c.req.param("spaceId"), pageId = c.req.param("pageId");
    const result = await repository(c.env).promote({ ...pageArgs(c, principal), revision: Number(c.req.param("revision")), baseRevision: integer(body.baseRevision) });
    await syncPagePrograms(c.env, { spaceId, pageId, userId: authUser.agentRun?.ownerUserId ?? authUser.id });
    await refreshSession(c.env, spaceId, pageId, authUser, { replace: true });
    if (result.reanchoredCommentCount && result.reanchoredCommentCount > 0) waitUntilSafe(c, notifyWorkspaceResource(c.env, { spaceId, resource: "page_comments" }));
    return { page: result.page, revision: result.revision };
  });
  r.post(`${base}/:pageId/purge`, { auth: "principal" }, async ({ c, user: authUser, principal }) => {
    const body = await json(c), spaceId = c.req.param("spaceId"), pageId = c.req.param("pageId");
    const result = await repository(c.env).purge({ ...pageArgs(c, principal), needle: body.needle as string, ...(typeof body.replacement === "string" ? { replacement: body.replacement } : {}) });
    await refreshSession(c.env, spaceId, pageId, authUser, { redact: { needle: body.needle as string, replacement: typeof body.replacement === "string" ? body.replacement : "[redacted]" } });
    return result;
  });

  const pageCommentTarget = (c: PageCtx, authUser: AuthUser, principal: PagePrincipal) => ({
    requestId: crypto.randomUUID(), spaceId: c.req.param("spaceId")!, pageId: c.req.param("pageId")!, authUser, principal,
  });
  const recordAgentPageCommentAttention = (c: PageCtx, target: { spaceId: string; pageId: string; authUser: AuthUser }, input: { verb: "reading" | "writing" | "editing"; blockId?: string; commentId?: string }) => {
    const runPrincipal = target.authUser.agentRun;
    if (!runPrincipal) return;
    scheduleAgentRunAttention(c, runPrincipal, {
      containerKind: "page", containerId: target.pageId, blockId: input.commentId?.trim() || input.blockId?.trim() || target.pageId,
      verb: input.verb, source: input.verb === "reading" ? "explicit_read" : "explicit_write", object: "评论",
    });
    if (c.env.RELAY_PAGE_SESSION) {
      waitUntilSafe(c, sessionCall(c.env, target.spaceId, target.pageId, "/internal/view", {
        principal: sessionPrincipal(target.authUser, runPrincipal.channelId), blockId: input.blockId?.trim() ?? "",
        activity: input.verb === "reading" ? "viewing" : input.verb, ...(input.commentId?.trim() ? { commentId: input.commentId.trim() } : {}),
      }));
    }
  };
  const runPageCommentMutation = async <T extends { comment: { blockId: string; commentId: string } }>(
    c: PageCtx, target: ReturnType<typeof pageCommentTarget>, verb: "writing" | "editing",
    execute: (target: ReturnType<typeof pageCommentTarget>) => Promise<T>,
  ): Promise<T> => {
    const result = await execute(target);
    recordAgentPageCommentAttention(c, target, { verb, blockId: result.comment.blockId, commentId: result.comment.commentId });
    waitUntilSafe(c, notifyWorkspaceResource(c.env, { spaceId: target.spaceId, resource: "page_comments" }));
    return result;
  };

  r.get(`${base}/:pageId/comments`, { auth: "principal" }, async ({ c, user: authUser, principal }) => {
    const rawInclude = c.req.query("includeResolved"), target = pageCommentTarget(c, authUser, principal);
    const result = await repository(c.env).listComments({ requestId: target.requestId, spaceId: target.spaceId, pageId: target.pageId, principal: target.principal, includeResolved: rawInclude === "true" || rawInclude === "1" });
    const firstOpen = result.comments.find((item) => item.status !== "resolved") ?? result.comments[0];
    recordAgentPageCommentAttention(c, target, { verb: "reading", ...(firstOpen?.blockId ? { blockId: firstOpen.blockId } : {}), ...(firstOpen?.commentId ? { commentId: firstOpen.commentId } : {}) });
    return result;
  });

  r.post(`${base}/:pageId/comments`, { auth: "principal" }, async ({ c, user: authUser, principal }) => {
    const body = await json(c), target = pageCommentTarget(c, authUser, principal);
    return runPageCommentMutation(c, target, "writing", async (t) => {
      const sh = shieldJson(body);
      const info = unshieldValue(JSON.parse(mbt.analyzePageCommentCreateAnchor(sh.json)), sh.shielded) as {
        hasBlockId: boolean; blockId: string; rawQuote: string; hasYjsPositions: boolean; hasRange: boolean; needsPageRead: boolean;
      };
      let resolvedBlockId = info.hasBlockId ? info.blockId : undefined;
      let resolvedAnchor = body.anchor && typeof body.anchor === "object" && !Array.isArray(body.anchor) ? (body.anchor as Partial<PageLinkAnchor>) : undefined;
      if (info.needsPageRead && resolvedAnchor?.passage?.kind !== "detached") {
        const read = await repository(c.env).read({ requestId: t.requestId, spaceId: t.spaceId, pageId: t.pageId, principal: t.principal });
        const located = resolvePageCommentAnchor(read.page.body, {
          ...(resolvedBlockId ? { blockId: resolvedBlockId } : {}), quote: info.rawQuote,
          ...(typeof body.contextBefore === "string" ? { contextBefore: body.contextBefore } : {}),
          ...(typeof body.contextAfter === "string" ? { contextAfter: body.contextAfter } : {}),
        });
        if (!located.ok) {
          if (!info.hasYjsPositions || !resolvedBlockId) throw new PageControlError(located.code, located.status, located.error);
        } else {
          resolvedBlockId = resolvedBlockId || located.blockId;
          const locSh = shieldJson(located), exSh = shieldJson(resolvedAnchor ?? {});
          resolvedAnchor = unshieldValue(JSON.parse(mbt.mergePageCommentAnchorJson(exSh.json, locSh.json, info.hasYjsPositions, info.hasRange)), locSh.shielded || exSh.shielded);
        }
      }
      return repository(c.env).createComment({
        requestId: t.requestId, spaceId: t.spaceId, pageId: t.pageId, principal: t.principal,
        ...(resolvedBlockId !== undefined ? { blockId: resolvedBlockId } : {}),
        ...(resolvedAnchor ? { anchor: resolvedAnchor as PageLinkAnchor } : {}), body: body.body,
      });
    });
  });

  r.post(`${base}/:pageId/comments/:commentId/replies`, { auth: "principal" }, async ({ c, user: authUser, principal }) => {
    const body = await json(c), commentId = c.req.param("commentId");
    return runPageCommentMutation(c, pageCommentTarget(c, authUser, principal), "writing", (t) =>
      repository(c.env).replyComment({ requestId: t.requestId, spaceId: t.spaceId, pageId: t.pageId, principal: t.principal, commentId, body: body.body }));
  });

  r.patch(`${base}/:pageId/comments/:commentId`, { auth: "principal" }, async ({ c, user: authUser, principal }) => {
    const plan = mbt.validatePageCommentPatch(shieldJson(await json(c)).json);
    throwPagePlan(plan);
    const commentId = c.req.param("commentId");
    return runPageCommentMutation(c, pageCommentTarget(c, authUser, principal), "editing", (t) =>
      repository(c.env).updateComment({ requestId: t.requestId, spaceId: t.spaceId, pageId: t.pageId, principal: t.principal, commentId, ...JSON.parse(plan.payload_json) }));
  });

  const dispatchPageCrystallize = async (
    c: PageCtx,
    opts: {
      readonly authUser: AuthUser; readonly actor: Exclude<Awaited<ReturnType<typeof messageMutationActor>>, Response>;
      readonly channelId: string; readonly body: string; readonly plan: { readonly resolverAgentName: string | null; readonly effectiveLaunch: boolean };
      readonly input: { readonly wait?: boolean; readonly finalForExecutionId?: string }; readonly commandPrefix: string; readonly onFailure?: () => Promise<void>;
    },
  ) => {
    const committed = await commitCrystallizeTriggerMessage(c, {
      authUser: opts.authUser, actor: opts.actor, channelId: opts.channelId, body: opts.body,
      effectiveLaunch: opts.plan.effectiveLaunch, wait: opts.input.wait,
      finalForExecutionId: opts.input.finalForExecutionId, commandPrefix: opts.commandPrefix, onFailure: opts.onFailure,
    });
    if (!committed.ok) throw await pageErrorFromResponse(committed.response);
    return { resolver: opts.plan.resolverAgentName ?? "auto", launch: opts.plan.effectiveLaunch, triggerMessage: { messageId: committed.messageId, sequence: committed.sequence } };
  };

  r.post(`${base}/:pageId/comments/:commentId/crystallize`, { auth: "principal" }, async ({ c, user: authUser, principal }) => {
    const input = parsePageCommentCrystallizeRequest(await json(c));
    if (!input) throw new PageControlError("invalid_request", 400, "Invalid page comment crystallize request");
    const targetSpec = classifyCrystallizeTarget(input.to);
    if (!targetSpec.ok) throw new PageControlError("invalid_request", 400, targetSpec.error);
    const target = pageCommentTarget(c, authUser, principal), commentId = c.req.param("commentId");
    const listed = await repository(c.env).listComments({ requestId: target.requestId, spaceId: target.spaceId, pageId: target.pageId, principal: target.principal, includeResolved: true });
    const comment = listed.comments.find((item) => item.commentId === commentId);
    if (!comment) throw new PageControlError("comment_not_found", 404, `Page comment ${commentId} was not found.`);
    let targetChannelId: string | null = null;
    if (targetSpec.mode !== "self_crystallize") {
      const callerChannelId = authUser.agentRun?.spaceId === target.spaceId ? authUser.agentRun.channelId : null;
      targetChannelId = pickPageCommentCrystallizeChannel({ explicitChannelId: input.channelId ?? null, promotedConversationId: comment.promotedConversationId, callerChannelId, blockId: comment.blockId });
      if (!targetChannelId) {
        const { links } = await repository(c.env).links({ requestId: crypto.randomUUID(), spaceId: target.spaceId, principal: target.principal, pageId: target.pageId });
        targetChannelId = pickPageCommentCrystallizeChannel({ blockId: comment.blockId, pageLinks: links });
      }
    }
    let channelActor: Exclude<Awaited<ReturnType<typeof messageMutationActor>>, Response> | null = null;
    let peerResolver: string | null = null;
    if (targetSpec.mode !== "self_crystallize" && targetChannelId) {
      const resolvedActor = await messageMutationActor(c.env, authUser, targetChannelId);
      if (resolvedActor instanceof Response) throw await pageErrorFromResponse(resolvedActor);
      await requireCrystallizeAudienceContainment(c.env, { spaceId: target.spaceId, pageId: target.pageId, channelId: targetChannelId, pagePrincipal: target.principal, channelPrincipal: resolvedActor.principal });
      channelActor = resolvedActor;
      if (targetSpec.mode === "auto_delegate") {
        peerResolver = selectPageDiscussionResolver({ instances: await loadChannelResolverInstances(c.env, targetChannelId, resolvedActor.principal), excludeInstanceId: authUser.agentRun?.instanceId ?? null });
      }
    }
    const plan = evaluateCrystallizePlan({ currentStatus: comment.status, callerIsAgent: Boolean(authUser.agentRun), targetSpec, peerResolver, hasTargetChannel: targetChannelId !== null, explicitLaunch: input.launch });
    if (!plan.ok) throw new PageControlError(plan.code, plan.status, plan.error);
    const updated = await runPageCommentMutation(c, target, "editing", (m) =>
      repository(c.env).updateComment({ requestId: crypto.randomUUID(), spaceId: m.spaceId, pageId: m.pageId, principal: m.principal, commentId, status: "resolving" }));
    if (!plan.decision.postsTriggerMessage) return { ok: true, mode: "self" as const, comment: updated.comment };
    const rollbackPageComment = async () => {
      await runPageCommentMutation(c, target, "editing", (m) =>
        repository(c.env).updateComment({ requestId: crypto.randomUUID(), spaceId: m.spaceId, pageId: m.pageId, principal: m.principal, commentId, status: "open" })).catch(() => undefined);
    };
    const dispatched = await dispatchPageCrystallize(c, {
      authUser, actor: channelActor!, channelId: targetChannelId!, plan, input, commandPrefix: "page-comment-crystallize", onFailure: rollbackPageComment,
      body: formatPageCommentResolveMessage({ pageId: target.pageId, blockId: comment.blockId || null, quote: comment.anchor?.quote ?? null, commentId: comment.commentId, body: comment.body, replies: comment.replies, resolverAgentName: plan.resolverAgentName, ...(input.note ? { note: input.note } : {}) }),
    });
    return { ok: true, mode: "delegated" as const, channelId: targetChannelId!, comment: updated.comment, ...dispatched };
  });

  r.get("/api/spaces/:spaceId/page-links", { auth: "principal" }, async ({ c, principal }) => {
    const pageId = c.req.query("pageId"), conversationId = c.req.query("conversationId"), spaceId = c.req.param("spaceId");
    const { links, described } = await repository(c.env).links({ ...spaceArgs(c, principal), ...(pageId ? { pageId, describe: linkedConversations(spaceId) } : {}), ...(conversationId ? { conversationId } : {}) });
    return pageId ? { links, conversations: described ?? [] } : { links };
  });
  r.get("/api/spaces/:spaceId/page-links/agents", { auth: "principal" }, async ({ c, principal }) => {
    const spaceId = c.req.param("spaceId");
    const { pages, described } = await repository(c.env).agentsOnPages({ ...spaceArgs(c, principal), describe: (tx, userId, discussions) => describePageConversations(tx, spaceId, userId, discussions.slice(0, MAX_PAGE_CONVERSATIONS), { includeAgents: false }) });
    const conversations = new Map((described ?? []).map((record) => [record.conversationId, pageConversation(record)]));
    return { pages: pages.map(({ discussions, ...page }): PageTreeActivity => ({ ...page, discussions: pageTreeDiscussions(discussions, conversations) })) };
  });
  r.post("/api/spaces/:spaceId/page-links", { auth: "principal" }, async ({ c, principal: who }) => {
    const body = await json(c), source = who.kind === "agent" ? "reference" : body.source === "reference" ? "reference" : "manual";
    return repository(c.env).link({ ...spaceArgs(c, who), conversationId: body.conversationId as string, pageId: body.pageId as string, ...(typeof body.blockId === "string" ? { blockId: body.blockId } : {}), source, ...(body.anchor && typeof body.anchor === "object" ? { anchor: body.anchor as PageLinkAnchor } : {}) });
  });
  r.put("/api/spaces/:spaceId/page-links/:linkId/resolution", { auth: "principal" }, async ({ c, principal }) =>
    repository(c.env).resolveLink({ ...spaceArgs(c, principal), linkId: c.req.param("linkId"), resolved: (await json(c)).resolved !== false }));

  r.post("/api/spaces/:spaceId/page-links/:linkId/crystallize", { auth: "principal" }, async ({ c, user: authUser, principal: who }) => {
    const input = parsePageDiscussionCrystallizeRequest(await json(c));
    if (!input) throw new PageControlError("invalid_request", 400, "Invalid page discussion crystallize request");
    const targetSpec = classifyCrystallizeTarget(input.to);
    if (!targetSpec.ok || targetSpec.mode === "self_crystallize") {
      throw new PageControlError("invalid_request", 400, targetSpec.ok ? "Target 'self' is not supported for Page discussions." : targetSpec.error);
    }
    const { link } = await repository(c.env).getLink({ requestId: crypto.randomUUID(), spaceId: c.req.param("spaceId"), principal: who, linkId: c.req.param("linkId"), requireEdit: true });
    if (link.resolvedAt) throw new PageControlError("already_resolved", 409, "Page discussion is already resolved; reopen it before initiating crystallization.");
    const channelActor = await messageMutationActor(c.env, authUser, link.conversationId);
    if (channelActor instanceof Response) throw await pageErrorFromResponse(channelActor);
    await requireCrystallizeAudienceContainment(c.env, { spaceId: c.req.param("spaceId"), pageId: link.pageId, channelId: link.conversationId, pagePrincipal: who, channelPrincipal: channelActor.principal });
    let peerResolver: string | null = null;
    if (targetSpec.mode === "auto_delegate") {
      peerResolver = selectPageDiscussionResolver({ instances: await loadChannelResolverInstances(c.env, link.conversationId, channelActor.principal), excludeInstanceId: authUser.agentRun?.instanceId ?? null });
    }
    const plan = evaluateCrystallizePlan({ currentStatus: "open", callerIsAgent: Boolean(authUser.agentRun), targetSpec, peerResolver, hasTargetChannel: true, explicitLaunch: input.launch });
    if (!plan.ok) throw new PageControlError(plan.code, plan.status, plan.error);
    const dispatched = await dispatchPageCrystallize(c, {
      authUser, actor: channelActor, channelId: link.conversationId, plan, input, commandPrefix: "page-discussion-crystallize",
      body: formatPageDiscussionResolveMessage({ pageId: link.pageId, blockId: link.blockId || null, quote: link.anchor?.quote ?? null, linkId: link.linkId, resolverAgentName: plan.resolverAgentName, ...(input.note ? { note: input.note } : {}) }),
    });
    return { ok: true, linkId: link.linkId, pageId: link.pageId, channelId: link.conversationId, ...dispatched };
  });

  r.delete("/api/spaces/:spaceId/page-links", { auth: "principal" }, ({ c, principal }) => {
    const pageId = c.req.query("pageId") ?? "", conversationId = c.req.query("conversationId") ?? "";
    throwPagePlan(mbt.validateUnlinkPageQuery(pageId, conversationId));
    return repository(c.env).unlinkPage({ requestId: crypto.randomUUID(), spaceId: c.req.param("spaceId"), principal, pageId, conversationId });
  });
  r.delete("/api/spaces/:spaceId/page-links/:linkId", { auth: "principal" }, ({ c, principal }) =>
    repository(c.env).unlink({ requestId: crypto.randomUUID(), spaceId: c.req.param("spaceId"), principal, linkId: c.req.param("linkId") }));

  r.get("/api/channels/:channelId/pages", { auth: "principal" }, ({ c, principal }) => linkedPages(c.env, c.req.param("channelId"), principal));
  r.post("/api/channels/:channelId/page-edits/query", { auth: "principal" }, async ({ c, principal: actor }) => {
    const plan = mbt.validatePageEditsQuery(shieldJson(await json(c)).json);
    throwPagePlan(plan);
    const channelId = c.req.param("channelId");
    return withCachedChannelRoute(c.env, channelId, "page-edits-route", (requestId, spaceId) =>
      repository(c.env).conversationPageEdits({ requestId, conversationId: channelId, ...(spaceId ? { spaceId } : {}), messageIds: JSON.parse(plan.payload_json).messageIds, principal: actor }));
  });
  r.get("/api/channels/:channelId/memory-cursor-trail", { auth: "principal" }, ({ c, principal: actor }) => {
    const channelId = c.req.param("channelId"), parsedLimit = mbt.parseMemoryCursorTrailLimit(c.req.query("limit") ?? "");
    return withCachedChannelRoute(c.env, channelId, "memory-cursor-trail", (requestId, spaceId) =>
      repository(c.env).conversationCursorTrail({ requestId, conversationId: channelId, ...(spaceId ? { spaceId } : {}), principal: actor, ...(parsedLimit >= 0 ? { limit: parsedLimit } : {}) }));
  });
  r.get("/api/machine-daemon/channels/:channelId/pages", { auth: "machine" }, ({ c, principal }) =>
    linkedPages(c.env, c.req.param("channelId"), { kind: "user", id: principal.ownerUserId }));
  r.get("/api/machine-daemon/spaces/:spaceId/pages", { auth: "machine" }, ({ c, principal }) =>
    repository(c.env).tree({ requestId: crypto.randomUUID(), spaceId: c.req.param("spaceId"), principal: { kind: "user", id: principal.ownerUserId } }));
  r.get("/api/machine-daemon/spaces/:spaceId/pages/:pageId", { auth: "machine" }, ({ c, principal }) =>
    repository(c.env).read({ requestId: crypto.randomUUID(), spaceId: c.req.param("spaceId"), pageId: c.req.param("pageId"), principal: { kind: "user", id: principal.ownerUserId } }));
}
