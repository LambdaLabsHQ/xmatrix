import { describePageConversations, MAX_PAGE_CONVERSATIONS, PageControlError, PostgresPageRepository, pageTitle,
  renamedPageBody, type DatabaseTransaction, type PagePrincipal } from "@xmatrix/db";
import { pageSectionEditGate } from "@xmatrix/core-mbt";
import { ServiceUnavailable } from "./error-contract";
import { relayResponse } from "./private-response";
import type { Context, Hono } from "hono";
import { authorityFailure, requestPrincipal, runPrincipalOf } from "./run-principal";
import { requireAuth, requireHumanAuth } from "./index-shared";
import { readAgentChannelAnchor, scheduleAgentRunAttention } from "./runtime-transport/agent-attention";
import { appOrigin, shareSiteOrigin } from "./deployment-origins";
import { sendPageShareEmails } from "./page-share-email";
import { publishPreReviewVerdict } from "./github-pre-review";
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
  unifiedSharePath,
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
import type { AuthUser } from "./auth";
import { PAGE_SESSION_HEARTBEAT_PING, PAGE_SESSION_SUBPROTOCOL_PREFIX, pageSessionId } from "./page-session-do";
import { PAGE_DOCUMENT_FRAGMENT, pageFragmentMarkdown, type PageSessionPresent, type PageSessionPrincipal } from "./page-session";
import { base64DecodeBytes, base64UrlEncodeBytes } from "./relay-v2-primitives";
import * as Y from "yjs";
import { pageConversation, pageTreeDiscussions, workingBySection } from "./page-conversations";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import { POSTGRES_MESSAGE_CONNECT_TIMEOUT_MS } from "./postgres-message-database-policy";
import { evictCachedMessageRoute, postgresCachedMessageRoute } from "./postgres-message-authority";
import { requireMachineDaemonAuth } from "./index-shared";
import { nornBlocks, nornFactBlocks } from "./norn-host";
import { syncPageFacts } from "./norn-facts";
import { syncPagePrograms } from "./norn-page-programs";
import { tellPageCoWriter } from "./page-co-write-instruction";
import { findAppConnection } from "./apps";
import { readEmbeddedGitHubFile } from "./embedded-github-file";
import { briefingTimeZone, pageBriefing } from "./page-briefing";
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
import type { Env } from "./types";
import { pageRepositoryOptions } from "./page-blocks-flag";
import { relayContentRepository } from "./relay-r2-upload-private-api";
import { r2ObjectResponse, readR2Object } from "./r2-range-response";
import { parsePageAssistantOutput, PAGE_ASSISTANT_OUTPUT_PATH } from "./page-assistant-output";
import { etagMatchesHeader, notifyPublicShareIndexNow, publicShareHeadResponse, publicShareHeaders } from "./public-share-http";
import { relayRuntimeCellNamed, relayRuntimeOwnerCellName } from "./relay-authority-locator";
import { RELAY_RUNTIME_CELL_HEADER } from "./runtime-transport/runtime-cell-locator";
import { messageMutationActor } from "./agent-run-channel-delegation";
import {
  evaluateCrystallizePlan,
  pickPageCommentCrystallizeChannel,
  resolvePageCommentAnchor,
} from "./channel-inline-comments";
import {
  commitCrystallizeTriggerMessage,
  loadChannelResolverInstances,
} from "./index-routes-channel-inline-comments";
import { notifyWorkspaceResource } from "./workspace-resource-notification";

/**
 * Pages (docs/design/pages-and-conversations.md): the Space's markdown page
 * tree, its revisions and conversation links. Every route
 * only names the principal; authorization lives in the page repository.
 */
/**
 * Page checkout waits as long as a message checkout. The 3s driver default
 * dies under Hyperdrive contention and is then reported as a database outage.
 * The statement, transaction and lock budgets stay where they are.
 */
export const pageDatabaseOptions = {
  applicationName: "xmatrix-pages",
  connectTimeoutMs: POSTGRES_MESSAGE_CONNECT_TIMEOUT_MS,
  statementTimeoutMs: 5_000,
  transactionTimeoutMs: 10_000,
  lockTimeoutMs: 2_000,
} as const;

function database(env: Env) {
  return createPostgresAuthorityDatabase(env, pageDatabaseOptions);
}

function repository(env: Env): PostgresPageRepository {
  return new PostgresPageRepository(database(env), pageRepositoryOptions(env));
}

/** The pages a conversation is linked to, whole, as `reader` may open them. A new Run reads them at launch. */
export function linkedPages(env: Env, conversationId: string, reader: PagePrincipal) {
  return repository(env).conversationPages({ requestId: crypto.randomUUID(), conversationId, principal: reader });
}

/** Records bounded Memory cursor trail visits at a Hub read/write authority boundary. */
export function recordMemoryCursorTrail(
  env: Env,
  input: Parameters<PostgresPageRepository["recordCursorTrail"]>[0],
) {
  return repository(env).recordCursorTrail(input);
}

/** A private media ref may only be bound by a writer of its target Page. */
export async function authorizePageMediaCommit(env: Env, authUser: AuthUser, value: Record<string, unknown>): Promise<void> {
  if (value.ownerKind !== "page_media") return;
  const spaceId = typeof value.visibilityScopeId === "string" && value.visibilityScopeId.startsWith("space:")
    ? value.visibilityScopeId.slice("space:".length) : "";
  const pageId = typeof value.ownerId === "string" ? value.ownerId : "";
  if (!spaceId || !pageId || typeof value.refId !== "string" ||
      !value.refId.startsWith(`page-media:${pageId}:`) ||
      !/^[0-9a-f]{64}$/u.test(value.refId.slice(`page-media:${pageId}:`.length))) {
    throw new PageControlError("invalid_request", 400, "Page media requires its canonical Page and Space reference");
  }
  const page = await repository(env).access({ requestId: crypto.randomUUID(), spaceId, pageId,
    principal: runPrincipalOf(authUser), write: true });
  if (!page.canEdit) throw new PageControlError("page_edit_forbidden", 403);
}

/**
 * The conversations a page's links name, as the caller sees them beside the
 * page (pages-live-document.md §4.4); the most recently linked first.
 */
function linkedConversations(spaceId: string) {
  return async (tx: DatabaseTransaction, userId: string, links: readonly PageLink[]): Promise<PageConversation[]> => {
    const conversationIds = [...new Set(links.map((link) => link.conversationId))].slice(0, MAX_PAGE_CONVERSATIONS);
    // Read in the links' own transaction, as the reader it found.
    return (await describePageConversations(tx, spaceId, userId, conversationIds)).map(pageConversation);
  };
}

const principal = requestPrincipal;

function failure(c: Context<{ Bindings: Env }>, error: unknown): Response {
  return authorityFailure(c, error, error instanceof PageControlError ? error.detail : undefined);
}

async function pageErrorFromResponse(response: Response): Promise<PageControlError> {
  const payload = await response.clone().json().catch(() => null) as { error?: unknown; code?: unknown } | null;
  const code = typeof payload?.code === "string" && payload.code.trim() ? payload.code.trim() : "channel_dispatch_failed";
  const detail = typeof payload?.error === "string" && payload.error.trim() ? payload.error.trim() : undefined;
  return new PageControlError(code, response.status || 400, detail);
}

async function json(c: Context<{ Bindings: Env }>): Promise<Record<string, unknown>> {
  return c.req.json<Record<string, unknown>>().catch(() => ({} as Record<string, unknown>));
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function integer(value: unknown): number {
  return typeof value === "number" ? value : typeof value === "string" ? Number(value) : Number.NaN;
}

const NO_STORE = { "cache-control": "no-store" } as const;

/**
 * Files read for page embeds in the last minute, per Space connection, so a
 * busy page does not spend GitHub's rate limit. A failed read is not kept.
 */

/** The page named by the route, read as the caller, which is also its access check. */
/** The caller's access to the page and its head, without its text. */
function noSuchSection(sectionId: string): PageControlError {
  return new PageControlError("page_section_not_found", 404,
    `The page has no section \`${sectionId.slice(0, 200)}\` at that revision; read its outline for the sections it has`);
}

async function accessAsCaller(c: Context<{ Bindings: Env }>) {
  const spaceId = c.req.param("spaceId")!;
  const pageId = c.req.param("pageId")!;
  const authUser = await requireAuth(c.req.raw, c.env);
  const page = await repository(c.env).access({ requestId: crypto.randomUUID(), spaceId, pageId,
    principal: runPrincipalOf(authUser) });
  return { spaceId, pageId, authUser, page };
}

async function readAsCaller(c: Context<{ Bindings: Env }>) {
  const spaceId = c.req.param("spaceId")!;
  const pageId = c.req.param("pageId")!;
  const authUser = await requireAuth(c.req.raw, c.env);
  const { page } = await repository(c.env).read({ requestId: crypto.randomUUID(), spaceId, pageId,
    principal: runPrincipalOf(authUser) });
  return { spaceId, pageId, authUser, page };
}

/**
 * A file pasted into a page (`xmatrix:page-media/<sha-256>.<ext>`), for a
 * caller already allowed to read the page: only a file the page's saved text
 * shows, or one pasted into this very page and not saved yet, and only bytes
 * the Space holds as page media. A `Range` request is answered in part, so a
 * video plays from where it is sought.
 */
async function pageMediaResponse(c: Context<{ Bindings: Env }>, input: { spaceId: string; pageId: string;
  body: string; unsaved: boolean; cacheControl: string }): Promise<Response> {
  const media = pageMediaFile(c.req.param("file") ?? "");
  if (!media) return c.json({ error: "Not a file pages show", code: "invalid_request" }, 400);
  const notShown = () => c.json({ error: "The page does not show this file", code: "page_media_not_found" }, 404, NO_STORE);
  const referenced = pageMediaReferences(input.body).includes(media.file);
  if (!referenced && !input.unsaved) return notShown();
  const holding = await relayContentRepository(c.env).pageMediaHolding({ requestId: crypto.randomUUID(),
    spaceId: input.spaceId, pageId: input.pageId, contentHash: media.contentHash });
  if (!(referenced ? holding.held : holding.heldForPage)) return notShown();
  const bucket = c.env.RELAY_PAYLOAD_BUCKET;
  if (!bucket) throw new ServiceUnavailable("private_storage_unavailable", "Page media is unavailable");
  const etag = `"${media.contentHash}"`;
  const ifNoneMatch = c.req.raw.headers.get("if-none-match");
  if (
    !c.req.raw.headers.has("range") &&
    ifNoneMatch &&
    ifNoneMatch.split(",").some((token) => {
      const trimmed = token.trim();
      return trimmed === "*" || trimmed === etag || trimmed === `W/${etag}`;
    })
  ) {
    return new Response(null, {
      status: 304,
      headers: {
        "cache-control": input.cacheControl,
        "x-content-type-options": "nosniff",
        etag,
      },
    });
  }
  const key = immutableContentObjectKey(spaceVisibilityScope(input.spaceId), media.contentHash);
  const { object, ranged } = await readR2Object(bucket, key, c.req.raw.headers);
  if (!object) return notShown();
  return r2ObjectResponse(object, ranged, new Headers({ "content-type": media.mimeType,
    "cache-control": input.cacheControl, "x-content-type-options": "nosniff", etag }));
}

/**
 * A downloadable file attachment held for a page (`xmatrix:page-file/<sha-256>.<ext>`).
 * Always served as `Content-Disposition: attachment` with `sandbox` CSP and `nosniff`,
 * and only when the page's saved markdown references it and the Space holds its bytes.
 */
async function pageFileResponse(c: Context<{ Bindings: Env }>, input: { spaceId: string; pageId: string;
  body: string; cacheControl: string }): Promise<Response> {
  const entry = pageFileEntry(c.req.param("file") ?? "");
  if (!entry) return c.json({ error: "Not a supported page file attachment", code: "invalid_request" }, 400);
  const notFound = () => c.json({ error: "The page does not hold this file", code: "page_file_not_found" }, 404, NO_STORE);
  if (!pageFileReferences(input.body).includes(entry.file)) return notFound();
  const holding = await relayContentRepository(c.env).pageMediaHolding({ requestId: crypto.randomUUID(),
    spaceId: input.spaceId, pageId: input.pageId, contentHash: entry.contentHash });
  if (!holding.held) return notFound();
  const bucket = c.env.RELAY_PAYLOAD_BUCKET;
  if (!bucket) throw new ServiceUnavailable("private_storage_unavailable", "Page attachments are unavailable");
  const key = immutableContentObjectKey(spaceVisibilityScope(input.spaceId), entry.contentHash);
  const { object, ranged } = await readR2Object(bucket, key, c.req.raw.headers);
  if (!object) return notFound();
  const baseName = (c.req.query("name") ?? entry.file).replace(/[\r\n"/\\]/gu, "_").trim().slice(0, 180) || entry.file;
  const dotIndex = entry.file.lastIndexOf(".");
  const dotExt = dotIndex >= 0 ? entry.file.slice(dotIndex) : "";
  const rawName = dotExt && !baseName.toLowerCase().endsWith(dotExt) ? `${baseName}${dotExt}` : baseName;
  const asciiName = rawName.replace(/[^\x20-\x7e]/gu, "_") || entry.file;
  const encodedName = encodeURIComponent(rawName);
  return r2ObjectResponse(object, ranged, new Headers({
    "content-type": entry.mimeType,
    "content-disposition": `attachment; filename="${asciiName}"; filename*=UTF-8''${encodedName}`,
    "content-security-policy": "default-src 'none'; sandbox",
    "cache-control": input.cacheControl,
    "x-content-type-options": "nosniff",
    etag: `"${entry.contentHash}"`,
  }));
}

/** A started page's document is at most this much Yjs state. */
const MAX_STARTED_DOCUMENT_BYTES = 1024 * 1024;

/**
 * The document a person started writing a new page in, as the page's session will hold it: only the
 * page's own document, complete, and only what the page schema reads (anything else is dropped).
 */
function startedDocument(encoded: string): { update: Uint8Array; markdown: string } {
  const invalid = () => new PageControlError("invalid_page_document", 400, "document is a page's Yjs document state");
  let bytes: Uint8Array;
  try {
    bytes = base64DecodeBytes(encoded);
  } catch {
    throw invalid();
  }
  if (bytes.length > MAX_STARTED_DOCUMENT_BYTES) throw invalid();
  const doc = new Y.Doc();
  try {
    Y.applyUpdate(doc, bytes);
    if (doc.store.pendingStructs || doc.store.pendingDs) throw invalid();
    if ([...doc.share.keys()].some((name) => name !== PAGE_DOCUMENT_FRAGMENT)) throw invalid();
    const markdown = pageFragmentMarkdown(doc.getXmlFragment(PAGE_DOCUMENT_FRAGMENT));
    return { update: Y.encodeStateAsUpdate(doc), markdown };
  } catch (error) {
    throw error instanceof PageControlError ? error : invalid();
  } finally {
    doc.destroy();
  }
}

export function sessionPrincipal(authUser: AuthUser, conversationId?: string): PageSessionPrincipal {
  const run = authUser.agentRun;
  if (!run) return { kind: "user", id: authUser.id, label: authUser.name || authUser.email,
    ...(authUser.mcpApplication ? { application: authUser.mcpApplication } : {}) };
  return { kind: "agent", id: run.agentId, label: run.agentName || run.agentId, ownerUserId: run.ownerUserId,
    runProof: { runId: run.runId, instanceId: run.instanceId ?? "", executionKey: run.executionKey },
    conversationId: conversationId ?? run.channelId };
}

/**
 * A page is named by its document's first top-level heading (pages-live-document.md §4.1), so a
 * rename edits that line where it stands, through the live session like any edit: people on the page
 * see it at once, and what they are typing elsewhere stays. A head that moves meanwhile is read again once.
 */
async function renamePage(env: Env, spaceId: string, pageId: string, authUser: AuthUser, title: string): Promise<void> {
  const name = pageTitle(title);
  for (let attempt = 0; attempt < 2; attempt++) {
    const { page } = await repository(env).read({ requestId: crypto.randomUUID(), spaceId, pageId,
      principal: runPrincipalOf(authUser) });
    if (page.title === name) return;
    const response = await sessionCall(env, spaceId, pageId, "/internal/edit", { principal: sessionPrincipal(authUser),
      baseRevision: page.headRevision, body: renamedPageBody(page.body, name), conversationIds: [] });
    if (response.ok) return;
    if (response.status === 409 && attempt === 0) continue;
    const refusal = await response.json().catch(() => ({})) as { error?: string; code?: string };
    throw new PageControlError(refusal.code ?? "page_rename_failed", response.status,
      refusal.error ?? "The page could not be renamed");
  }
}

/** Tells a live session that the head or its settings changed outside it. */
async function refreshSession(env: Env, spaceId: string, pageId: string, authUser: AuthUser,
  settings: { agentSuggestOnly?: boolean; redact?: { needle: string; replacement: string } } = {}): Promise<void> {
  if (!env.RELAY_PAGE_SESSION) return;
  await sessionCall(env, spaceId, pageId, "/internal/reload", { principal: sessionPrincipal(authUser), ...settings });
}

function pageSession(env: Env, spaceId: string, pageId: string): DurableObjectStub {
  const namespace = env.RELAY_PAGE_SESSION;
  if (!namespace) throw new PageControlError("page_session_unavailable", 503, "Live page sessions are unavailable");
  return namespace.get(namespace.idFromName(pageSessionId(spaceId, pageId)));
}

export async function sessionCall(env: Env, spaceId: string, pageId: string, path: string,
  body: Record<string, unknown>): Promise<Response> {
  return pageSession(env, spaceId, pageId).fetch(new Request(`https://page-session${path}`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ spaceId, pageId, ...body }),
  }));
}

async function sessionResponse(c: Context<{ Bindings: Env }>, work: () => Promise<Response>): Promise<Response> {
  try {
    return relayResponse(await work(), { "content-type": "application/json", ...NO_STORE });
  } catch (error) {
    return failure(c, error);
  }
}

/** Who is on the page right now, from its live session; nobody when it has none. */
async function sessionPresent(env: Env, spaceId: string, pageId: string): Promise<PageSessionPresent[]> {
  if (!env.RELAY_PAGE_SESSION) return [];
  return pageSession(env, spaceId, pageId).fetch(new Request("https://page-session/internal/presence"))
    .then((response) => response.ok ? response.json() as Promise<{ present: PageSessionPresent[] }> : { present: [] })
    .then((result) => result.present, () => []);
}

const PUBLIC_SESSION_PRESENCE_TIMEOUT_MS = 120;

/**
 * Presence lookup for anonymous public reads, capped at 120ms so a hibernating/cold
 * Durable Object (where nobody is actively editing anyway) never stalls public page TTFB.
 */
async function sessionPresentBounded(env: Env, spaceId: string, pageId: string): Promise<PageSessionPresent[]> {
  if (!env.RELAY_PAGE_SESSION) return [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      sessionPresent(env, spaceId, pageId),
      new Promise<PageSessionPresent[]>((resolve) => {
        timer = setTimeout(() => resolve([]), PUBLIC_SESSION_PRESENCE_TIMEOUT_MS);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

export function registerPageRoutes(app: Hono<{ Bindings: Env }>): void {
  const base = "/api/spaces/:spaceId/pages";
  const run = <T>(c: Context<{ Bindings: Env }>, work: () => Promise<T>) =>
    work().then((result) => c.json(result as Record<string, unknown>, 200, NO_STORE), (error) => failure(c, error));
  const waitUntilSafe = (c: Context<{ Bindings: Env }>, task: Promise<unknown>) => {
    const guarded = task.then(() => undefined, () => undefined);
    try {
      c.executionCtx.waitUntil(guarded);
    } catch {
      // Unit tests often invoke Hono routes without an executionCtx.
    }
  };
  const notifyAgentPageReading = (
    c: Context<{ Bindings: Env }>,
    authUser: AuthUser,
    spaceId: string,
    pageId: string,
    blockId: string,
    conversationId?: string,
  ) => {
    if (!authUser.agentRun) return;
    scheduleAgentRunAttention(c, authUser.agentRun, {
      containerKind: "page",
      containerId: pageId,
      blockId: blockId || pageId,
      verb: "reading",
      source: "explicit_read",
    });
    if (c.env.RELAY_PAGE_SESSION) {
      waitUntilSafe(c, sessionCall(c.env, spaceId, pageId, "/internal/view", {
        principal: sessionPrincipal(authUser, conversationId),
        blockId,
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

  app.post("/api/channels/:channelId/page-output", async (c) => {
    try {
      const auth = await requireAuth(c.req.raw, c.env);
      const bound = auth.agentRun;
      if (!bound?.instanceId || bound.channelId !== c.req.param("channelId")) {
        return c.json({ error: "Assistant output requires this Channel's exact Run" }, 403, NO_STORE);
      }
      // Bound before decoding. A diagnostic trace or transcript is not an input
      // to this endpoint, and the only accepted event is adapter assistant text.
      const raw = await c.req.text();
      if (raw.length > 32_768) return c.json({ error: "Assistant output is too large" }, 413, NO_STORE);
      let value: unknown;
      try { value = JSON.parse(raw); }
      catch { return c.json({ error: "Invalid assistant output JSON" }, 400, NO_STORE); }
      const input = parsePageAssistantOutput(value);
      const ownerCell = relayRuntimeOwnerCellName(bound.ownerUserId);
      if (!input || !ownerCell) return c.json({ error: "Invalid assistant output" }, 400, NO_STORE);
      const response = await relayRuntimeCellNamed(c.env, ownerCell).fetch(new Request(`https://runtime${PAGE_ASSISTANT_OUTPUT_PATH}`, {
        method: "POST", headers: { "content-type": "application/json", [RELAY_RUNTIME_CELL_HEADER]: ownerCell },
        body: JSON.stringify({ spaceId: bound.spaceId, principal: sessionPrincipal(auth), input }),
      }));
      if (response.ok && input.type === "text" && input.target?.page) {
        scheduleAgentRunAttention(c, bound, {
          containerKind: "page",
          containerId: input.target.page,
          blockId: input.target.page,
          verb: "writing",
          source: "explicit_write",
        });
      }
      return relayResponse(response, NO_STORE);
    } catch (error) { return failure(c, error); }
  });

  // Page claims and owed updates are gone: coordination is lock-free. A CLI released before that still
  // claims, releases and settles; it is told so, and its Run carries on. Remove once the stable CLI has
  // no `page claim`, `page release` or `page done`.
  const claimsRemoved = (c: Context<{ Bindings: Env }>) => c.json({ code: "page_claims_removed",
    error: "Page claims were removed: nothing is claimed, released or settled any more. Carry on with the work, and update the page when your work changes what it says." },
  410, NO_STORE);
  app.on(["GET", "POST"], `${base}/:pageId/claims`, claimsRemoved);
  app.delete(`${base}/:pageId/claims/:claimId`, claimsRemoved);
  app.post("/api/channels/:channelId/page-writeback", claimsRemoved);

  // A Run knows its conversation, not its Space: resolve the Space it may read pages in.
  app.get("/api/channels/:channelId/page-space", async (c) => run(c, async () => repository(c.env)
    .spaceOfConversation({ requestId: crypto.randomUUID(), conversationId: c.req.param("channelId"),
      principal: await principal(c) })));

  app.get(base, async (c) => run(c, async () => repository(c.env).tree({
    requestId: crypto.randomUUID(), spaceId: c.req.param("spaceId"), principal: await principal(c),
  })));

  // Ctrl+F: title and current text of every page the caller can read.
  app.get(`${base}/search`, async (c) => run(c, async () => {
    const spaceId = c.req.param("spaceId");
    const query = c.req.query("query") ?? "";
    const authUser = await requireAuth(c.req.raw, c.env);
    const caller = runPrincipalOf(authUser);
    const result = await repository(c.env).search({
      requestId: crypto.randomUUID(), spaceId, principal: caller, query,
    });
    if (authUser.agentRun && result.results.length > 0) {
      const top = result.results[0]!;
      const topBlockId = top.blockId.trim() || top.pageId;
      scheduleAgentRunAttention(c, authUser.agentRun, {
        containerKind: "page",
        containerId: top.pageId,
        blockId: topBlockId,
        verb: "reading",
        source: "explicit_read",
        object: query.trim().slice(0, 120) || undefined,
      });
    }
    return result;
  }));

  // The Pages list's Recent changes: the pages that changed last and what each change was.
  app.get(`${base}/recent-changes`, async (c) => run(c, async () => {
    const limit = c.req.query("limit");
    return repository(c.env).recentChanges({
      requestId: crypto.randomUUID(), spaceId: c.req.param("spaceId"), principal: await principal(c),
      ...(limit ? { limit: Number(limit) } : {}),
    });
  }));

  // The Overview: what changes to the reader's pages resulted in over the last week, how far they have
  // seen that, and which results they have handled. Registered before the routes that take a page id.
  app.get(`${base}/overview`, async (c) => run(c, async () => repository(c.env).overview({
    requestId: crypto.randomUUID(), spaceId: c.req.param("spaceId"), principal: await principal(c) })));
  // The briefing of a stretch of time as it is written so far. It is written in the background; asking for it
  // begins one only for a reader who has none of that stretch yet.
  app.post(`${base}/overview/briefing`, async (c) => run(c, async () => {
    const [body, who] = [await json(c), await principal(c)];
    if (who.kind !== "user") throw new PageControlError("page_overview_human_only", 403);
    // The reader's clock, minutes east of UTC: the writer is told the stretch and the present in their time.
    const offset = Number.isSafeInteger(body.offsetMinutes) && Math.abs(body.offsetMinutes as number) <= 14 * 60
      ? body.offsetMinutes as number : 0;
    // Where the reader's days begin and end: the background writes their days by it.
    return pageBriefing(c.env, { spaceId: c.req.param("spaceId"), userId: who.id, offsetMinutes: offset,
      timeZone: briefingTimeZone(body.timeZone),
      from: typeof body.from === "string" ? body.from : "", to: typeof body.to === "string" ? body.to : "" });
  }));
  app.put(`${base}/overview/seen`, async (c) => run(c, async () => {
    const body = await json(c);
    return repository(c.env).markOverviewSeen({ requestId: crypto.randomUUID(), spaceId: c.req.param("spaceId"),
      principal: await principal(c), through: typeof body.through === "string" ? body.through : "" });
  }));
  app.put(`${base}/overview/handled`, async (c) => run(c, async () => {
    const body = await json(c);
    return repository(c.env).markResultHandled({ requestId: crypto.randomUUID(), spaceId: c.req.param("spaceId"),
      principal: await principal(c), pageId: typeof body.pageId === "string" ? body.pageId : "",
      revision: integer(body.revision),
      ...(typeof body.conversationId === "string" ? { conversationId: body.conversationId } : {}) });
  }));
  // Space-level Memory Dream: holistic Memory -> Memory consolidation report, manual trigger,
  // direct Z3-guarded proposal apply, and proposal delegation/dismissal.
  app.get(`${base}/overview/dream`, async (c) => run(c, async () => {
    const who = await principal(c);
    if (who.kind !== "user") throw new PageControlError("page_overview_human_only", 403);
    return readSpaceDream(c.env, { spaceId: c.req.param("spaceId"), userId: who.id });
  }));
  app.post(`${base}/overview/dream/run`, async (c) => run(c, async () => {
    const who = await principal(c);
    if (who.kind !== "user") throw new PageControlError("page_overview_human_only", 403);
    return (await triggerSpaceDream(c.env, { spaceId: c.req.param("spaceId"), userId: who.id, triggerKind: "manual" })).read;
  }));
  app.put(`${base}/overview/dream/rules`, async (c) => run(c, async () => {
    const [body, who] = [await json(c), await principal(c)];
    if (who.kind !== "user") throw new PageControlError("page_overview_human_only", 403);
    if (body.pageId !== null && typeof body.pageId !== "string") {
      throw new PageControlError("invalid_request", 400, "pageId must be a string or null");
    }
    return setSpaceDreamRulesPage(c.env, {
      spaceId: c.req.param("spaceId"),
      userId: who.id,
      pageId: body.pageId,
    });
  }));
  app.post(`${base}/overview/dream/:dreamId/proposals/:proposalId/apply`, async (c) => run(c, async () => {
    const authUser = await requireAuth(c.req.raw, c.env);
    return applySpaceDreamProposal(c.env, {
      spaceId: c.req.param("spaceId"),
      dreamId: c.req.param("dreamId"),
      proposalId: c.req.param("proposalId"),
      authUser,
    });
  }));
  app.put(`${base}/overview/dream/:dreamId/proposals/:proposalId/state`, async (c) => run(c, async () => {
    const [body, who] = [await json(c), await principal(c)];
    if (who.kind !== "user") throw new PageControlError("page_overview_human_only", 403);
    const status = body.status === "delegated" || body.status === "dismissed" ? body.status : null;
    if (!status) throw new PageControlError("invalid_request", 400, "status must be delegated or dismissed");
    return markSpaceDreamProposal(c.env, {
      spaceId: c.req.param("spaceId"),
      dreamId: c.req.param("dreamId"),
      proposalId: c.req.param("proposalId"),
      userId: who.id,
      status,
      ...(typeof body.conversationId === "string" ? { conversationId: body.conversationId } : {}),
      ...(typeof body.note === "string" ? { note: body.note } : {}),
    });
  }));
  // Space-level Live Overview: opt-in live executive Flow binding, mobile digest,
  // official baseline + custom rules page, managed init/rotation, and per-reader restricted overlay.
  app.get(`${base}/overview/live`, async (c) => run(c, async () => {
    const who = await principal(c);
    if (who.kind !== "user") throw new PageControlError("page_overview_human_only", 403);
    return readSpaceLiveOverview(c.env, { spaceId: c.req.param("spaceId"), userId: who.id });
  }));
  app.put(`${base}/overview/live`, async (c) => run(c, async () => {
    const [body, who] = [await json(c), await principal(c)];
    if (who.kind !== "user") throw new PageControlError("page_overview_human_only", 403);
    if (body.enabled !== undefined && typeof body.enabled !== "boolean") {
      throw new PageControlError("invalid_request", 400, "enabled must be a boolean");
    }
    if (body.channelId !== undefined && body.channelId !== null && typeof body.channelId !== "string") {
      throw new PageControlError("invalid_request", 400, "channelId must be a string or null");
    }
    if (body.rulesPageId !== undefined && body.rulesPageId !== null && typeof body.rulesPageId !== "string") {
      throw new PageControlError("invalid_request", 400, "rulesPageId must be a string or null");
    }
    return updateSpaceLiveOverview(c.env, {
      spaceId: c.req.param("spaceId"),
      userId: who.id,
      ...(body.enabled !== undefined ? { enabled: body.enabled } : {}),
      ...(body.channelId !== undefined ? { channelId: body.channelId } : {}),
      ...(body.rulesPageId !== undefined ? { rulesPageId: body.rulesPageId } : {}),
    });
  }));
  app.post(`${base}/overview/live/initialize`, async (c) => run(c, async () => {
    const [body, who] = [await json(c), await principal(c)];
    if (who.kind !== "user") throw new PageControlError("page_overview_human_only", 403);
    if (body.channelId !== undefined && body.channelId !== null && typeof body.channelId !== "string") {
      throw new PageControlError("invalid_request", 400, "channelId must be a string or null");
    }
    if (body.launchAgent !== undefined && typeof body.launchAgent !== "boolean") {
      throw new PageControlError("invalid_request", 400, "launchAgent must be a boolean");
    }
    return initializeSpaceLiveOverview(c.env, {
      spaceId: c.req.param("spaceId"),
      userId: who.id,
      ...(body.channelId !== undefined ? { channelId: body.channelId } : {}),
      ...(body.launchAgent !== undefined ? { launchAgent: body.launchAgent } : {}),
    });
  }));
  app.post(`${base}/overview/live/rotate`, async (c) => run(c, async () => {
    const who = await principal(c);
    if (who.kind !== "user") throw new PageControlError("page_overview_human_only", 403);
    return rotateSpaceLiveOverview(c.env, { spaceId: c.req.param("spaceId"), userId: who.id });
  }));

  // A page is made with a name and markdown, or, when a person starts writing a new page, from the
  // document they are writing (pages-live-document.md §7): the session starts from that document,
  // and their editor goes on syncing into it.
  app.post(base, async (c) => run(c, async () => {
    const body = await json(c);
    const spaceId = c.req.param("spaceId");
    const authUser = await requireAuth(c.req.raw, c.env);
    const started = typeof body.document === "string" ? startedDocument(body.document) : null;
    const created = await repository(c.env).create({
      requestId: crypto.randomUUID(), spaceId, principal: runPrincipalOf(authUser),
      ...(started ? { body: started.markdown } : {
        title: body.title as string, ...(typeof body.body === "string" ? { body: body.body } : {}) }),
      ...(body.parentPageId !== undefined ? { parentPageId: body.parentPageId as string | null } : {}),
      ...(body.afterPageId !== undefined ? { afterPageId: body.afterPageId as string | null } : {}),
      ...(body.accessMode !== undefined ? { accessMode: body.accessMode as "open" | "restricted" } : {}),
    });
    if (!started && typeof body.body === "string") {
      if (nornBlocks(body.body).length > 0) {
        await syncPagePrograms(c.env, { spaceId, pageId: created.page.pageId, userId: authUser.agentRun?.ownerUserId ?? authUser.id });
      }
      if (nornFactBlocks(body.body).length > 0) {
        await syncPageFacts(c.env, {
          spaceId,
          pageId: created.page.pageId,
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
    } catch {
      // Unseeded, the session loads the page from its markdown, and the editor opens it afresh.
    }
    return { ...created, seeded };
  }));

  app.get(`${base}/:pageId`, async (c) => run(c, async () => {
    const revision = c.req.query("revision");
    const outline = Boolean(c.req.query("outline"));
    const sectionId = c.req.query("section");
    const rawBlockId = c.req.query("blockId");
    const effectiveBlockId = rawBlockId?.trim() || sectionId?.trim() || "";
    const spaceId = c.req.param("spaceId");
    const pageId = c.req.param("pageId");
    const authUser = await requireAuth(c.req.raw, c.env);
    const conversationId = c.req.query("conversationId")?.trim() || undefined;
    const trailConversationId = conversationId ?? authUser.agentRun?.channelId;
    const cursorScope = outline ? "outline" : effectiveBlockId ? "section" : "full";
    const result = await repository(c.env).read({
      requestId: crypto.randomUUID(), spaceId, pageId, principal: runPrincipalOf(authUser),
      ...(revision ? { revision: Number(revision) } : {}),
      ...(trailConversationId ? { conversationId: trailConversationId } : {}),
      ...(effectiveBlockId ? { blockId: effectiveBlockId } : {}),
      ...(outline || !conversationId ? { skipImplicitLink: true } : {}),
      cursorScope,
    });
    // An Agent reading a page shows on it, where someone has it open, and moves
    // its single-stream attention trace away from any previous Channel.
    notifyAgentPageReading(c, authUser, spaceId, pageId, effectiveBlockId, trailConversationId);
    // A large page is read a level at a time: its headings and their sizes, then the one section the
    // work is in. Neither is the page, so neither can be written back as it: a section goes back
    // through the edit's `sectionId`.
    if (outline) {
      return { page: { ...result.page, body: "" }, outline: pageOutline(result.page.body) };
    }
    if (sectionId !== undefined) {
      const section = pageSection(result.page.body, sectionId);
      if (!section) throw noSuchSection(sectionId);
      return { page: { ...result.page, body: result.page.body.slice(section.start, section.end) },
        section: { id: sectionId, title: section.title } };
    }
    return result;
  }));

  // Every content edit goes through the page's live session, which merges it
  // with concurrent edits, streams it to readers under the editor's cursor and
  // commits it. Co-authors come only from the session, never from a client.
  app.put(`${base}/:pageId`, async (c) => sessionResponse(c, async () => {
    const body = await json(c);
    // The caller's access to the page authorizes them before the session
    // shows them anything, including the current text of a conflict.
    const { spaceId, pageId, authUser } = await accessAsCaller(c);
    const conversationIds = stringList(body.conversationIds);
    const removePrograms = stringList(body.removePrograms);
    const baseRevision = integer(body.baseRevision);
    let text = typeof body.body === "string" ? body.body : "";
    // An edit of one section is the revision it was read from with that section rewritten; it then
    // goes the way of any edit, so what others changed elsewhere on the page since is merged in.
    if (typeof body.sectionId === "string") {
      const hasSectionId = body.sectionId.length > 0;
      const hasHeadingLine = /^ {0,3}#{1,6}(?:[ \t]|$)/mu.test(text.trimStart().split("\n", 1)[0] ?? "");
      if (pageSectionEditGate({ hasSectionId, hasHeadingLine, sectionFound: true }) === "deny_heading_required") {
        throw new PageControlError("invalid_request", 400,
          "A section's text starts with its heading line; nothing was written");
      }
      const { page } = await repository(c.env).read({ requestId: crypto.randomUUID(), spaceId, pageId,
        principal: runPrincipalOf(authUser), revision: baseRevision });
      const written = replacePageSection(page.body, body.sectionId, text);
      if (pageSectionEditGate({ hasSectionId, hasHeadingLine, sectionFound: written !== null }) !== "allow") {
        throw noSuchSection(body.sectionId);
      }
      text = written!;
    }
    const anchorChannelId = authUser.agentRun
      ? (conversationIds[0] || authUser.agentRun.channelId)
      : undefined;
    const cursorAnchor = authUser.agentRun && anchorChannelId && authUser.agentRun.instanceId
      ? await readAgentChannelAnchor(c.env, {
          ownerUserId: authUser.agentRun.ownerUserId,
          instanceId: authUser.agentRun.instanceId,
          channelId: anchorChannelId,
        })
      : undefined;
    const editResponse = await sessionCall(c.env, spaceId, pageId, "/internal/edit", {
      principal: sessionPrincipal(authUser, conversationIds[0]), baseRevision, body: text, conversationIds,
      ...(cursorAnchor ? { cursorAnchor } : {}),
      ...(removePrograms.length ? { removePrograms } : {}),
    });
    if (authUser.agentRun && editResponse.ok) {
      const focusBlockId = (typeof body.sectionId === "string" && body.sectionId.trim()) || pageId;
      scheduleAgentRunAttention(c, authUser.agentRun, {
        containerKind: "page",
        containerId: pageId,
        blockId: focusBlockId,
        verb: "editing",
        source: "explicit_write",
      });
    }
    return editResponse;
  }));

  // Publishing is a Space owner's or admin's own act; the repository refuses
  // Agents and pages that are not open to every member.
  app.put(`${base}/:pageId/publication`, async (c) => run(c, async () => {
    const body = await json(c);
    const published = typeof body.published === "boolean" ? body.published : undefined;
    const publicSlug = "publicSlug" in body
      ? (typeof body.publicSlug === "string" || body.publicSlug === null ? body.publicSlug : undefined)
      : undefined;
    const publicHistoryEnabled = typeof body.publicHistoryEnabled === "boolean" ? body.publicHistoryEnabled : undefined;
    if (published === undefined && publicSlug === undefined && publicHistoryEnabled === undefined) {
      throw new PageControlError("invalid_request", 400, "published, publicSlug, or publicHistoryEnabled is required");
    }
    const result = await repository(c.env).publish({
      requestId: crypto.randomUUID(),
      spaceId: c.req.param("spaceId"),
      pageId: c.req.param("pageId"),
      principal: await principal(c),
      ...(published !== undefined ? { published } : {}),
      ...(publicSlug !== undefined ? { publicSlug } : {}),
      ...(publicHistoryEnabled !== undefined ? { publicHistoryEnabled } : {}),
    });
    if (result.page.publishedAt && result.page.publicId) {
      const canonicalPath = unifiedSharePath("page", {
        publicId: result.page.publicId,
        publicSlug: result.page.publicSlug ?? null,
        title: result.page.title,
        published: true,
      });
      const ping = notifyPublicShareIndexNow({
        siteOrigin: shareSiteOrigin(c.env),
        canonicalPath,
      });
      try {
        c.executionCtx?.waitUntil?.(ping);
      } catch {
        void ping;
      }
    }
    return result;
  }));

  // Who reads a page (pages-and-conversations.md §5.5): its Share panel, a Space owner's or admin's.
  app.get(`${base}/:pageId/sharing`, async (c) => run(c, async () => repository(c.env).sharing({
    requestId: crypto.randomUUID(), spaceId: c.req.param("spaceId"), pageId: c.req.param("pageId"),
    principal: await principal(c) })));

  // Shares a page with addresses, and tells each new one where to read it and which address to sign in with.
  app.post(`${base}/:pageId/guests`, async (c) => run(c, async () => {
    const authUser = requireHumanAuth(await requireAuth(c.req.raw, c.env));
    const body = await json(c);
    const spaceId = c.req.param("spaceId");
    const pageId = c.req.param("pageId");
    const shared = await repository(c.env).addGuests({ requestId: crypto.randomUUID(), spaceId, pageId,
      principal: await principal(c), emails: stringList(body.emails) });
    const url = shared.sharing.publicId
      ? `${shareSiteOrigin(c.env)}${unifiedSharePath("page", {
          publicId: shared.sharing.publicId,
          publicSlug: shared.sharing.publicSlug,
          title: shared.title,
          published: shared.sharing.published,
        })}`
      : `${appOrigin(c.env)}/p/${encodeURIComponent(spaceId)}/${encodeURIComponent(pageId)}`;
    const told = shared.added.length ? await sendPageShareEmails(c.env, shared.added, {
      sharedBy: authUser.name?.trim() || authUser.email, spaceName: shared.spaceName, title: shared.title, url,
    }) : { sent: [], failed: [] };
    return { sharing: shared.sharing, sent: told.sent, failed: told.failed };
  }));

  app.delete(`${base}/:pageId/guests/:email`, async (c) => run(c, async () => repository(c.env).removeGuest({
    requestId: crypto.randomUUID(), spaceId: c.req.param("spaceId"), pageId: c.req.param("pageId"),
    principal: await principal(c), email: decodeURIComponent(c.req.param("email")) })));

  // A page at its reader address for someone signed in: public, theirs as a member, or shared with their address.
  // Anything else is not found, whatever the reason.
  app.get(`${base}/:pageId/reader`, async (c) => run(c, async () => {
    const authUser = requireHumanAuth(await requireAuth(c.req.raw, c.env));
    const spaceId = c.req.param("spaceId");
    const pageId = c.req.param("pageId");
    const read = await repository(c.env).sharedRead({ requestId: crypto.randomUUID(), spaceId, pageId,
      userId: authUser.id, email: authUser.email });
    const present = (await sessionPresent(c.env, spaceId, pageId))
      .map(({ name, color, kind, activity }) => ({ name, color, kind, activity }));
    return { ...read, present };
  }));

  // A file the page shows, for whoever reads it at its reader address: only what its saved text shows.
  app.get(`${base}/:pageId/reader/media/:file`, async (c) => {
    try {
      const authUser = requireHumanAuth(await requireAuth(c.req.raw, c.env));
      const spaceId = c.req.param("spaceId")!;
      const pageId = c.req.param("pageId")!;
      const { page } = await repository(c.env).sharedRead({ requestId: crypto.randomUUID(), spaceId, pageId,
        userId: authUser.id, email: authUser.email, record: false });
      return await pageMediaResponse(c, { spaceId, pageId, body: page.body, unsaved: false,
        cacheControl: "private, max-age=300" });
    } catch (error) {
      return failure(c, error);
    }
  });

  // Authorized short-ID resolution for `/p/<seg>` links (humans and Agent Runs).
  // Missing and unauthorized targets both answer 404 so existence is never leaked.
  app.get("/api/share/resolve/page/:publicId", async (c) => run(c, async () => {
    const authUser = await requireAuth(c.req.raw, c.env);
    const target = await repository(c.env).resolveByPublicId({
      requestId: crypto.randomUUID(),
      publicId: c.req.param("publicId")!,
      principal: runPrincipalOf(authUser),
      email: authUser.email,
    });
    return { target };
  }));

  // Signed-in reader view by opaque 12-char `publicId` (`/p/<seg>`).
  app.get("/api/pages/:publicId/reader", async (c) => run(c, async () => {
    const authUser = requireHumanAuth(await requireAuth(c.req.raw, c.env));
    const read = await repository(c.env).sharedReadByPublicId({
      requestId: crypto.randomUUID(),
      publicId: c.req.param("publicId")!,
      userId: authUser.id,
      email: authUser.email,
    });
    const present = (await sessionPresent(c.env, read.page.spaceId, read.page.pageId))
      .map(({ name, color, kind, activity }) => ({ name, color, kind, activity }));
    return { ...read, present };
  }));

  app.get("/api/pages/:publicId/reader/media/:file", async (c) => {
    try {
      const authUser = requireHumanAuth(await requireAuth(c.req.raw, c.env));
      const { page } = await repository(c.env).sharedReadByPublicId({
        requestId: crypto.randomUUID(),
        publicId: c.req.param("publicId")!,
        userId: authUser.id,
        email: authUser.email,
        record: false,
      });
      return await pageMediaResponse(c, {
        spaceId: page.spaceId,
        pageId: page.pageId,
        body: page.body,
        unsaved: false,
        cacheControl: "private, max-age=300",
      });
    } catch (error) {
      return failure(c, error);
    }
  });

  // What a reader of each section should know besides its text
  // (pages-live-document.md §3): when and where it last changed, and who is
  // on it now. People see it on the page; Agents read it with the page.
  app.get(`${base}/:pageId/awareness`, async (c) => run(c, async (): Promise<PageAwareness> => {
    const spaceId = c.req.param("spaceId");
    const pageId = c.req.param("pageId");
    const caller = await principal(c);
    // `?scope=sections` is when and where each section last changed, alone: a page in the Web reads its
    // discussions and who is on it on their own, live.
    if (c.req.query("scope") === "sections") {
      const { headRevision, order, updates } = await repository(c.env).blockUpdates({
        requestId: crypto.randomUUID(), spaceId, pageId, principal: caller });
      return { pageId, headRevision, blocks: order.map((blockId) => ({
        blockId, updated: updates.get(blockId) ?? null, present: [], discussions: [], working: [] })) };
    }
    // Each read checks on its own that the caller may read the page, so they run side by side; the page's
    // live session is asked who is on it only once the updates' check has passed.
    const [[{ headRevision, order, updates }, present], [links, conversations]] = await Promise.all([
      repository(c.env).blockUpdates({ requestId: crypto.randomUUID(), spaceId, pageId, principal: caller })
        .then((read) => Promise.all([read, sessionPresent(c.env, spaceId, pageId)] as const)),
      repository(c.env).links({ requestId: crypto.randomUUID(), spaceId, pageId, principal: caller,
        describe: linkedConversations(spaceId) }).then(({ links, described }) => [links, described ?? []] as const),
    ]);
    const discussions = links.filter((link) => link.anchor && !link.resolvedAt);
    const working = workingBySection(links, conversations);
    // In the page's order; a person on a section that is gone comes last.
    const blockIds = new Set([...order, ...discussions.map((link) => link.blockId),
      ...present.map((person) => person.blockId ?? ""), ...working.keys()]);
    return { pageId, headRevision, blocks: [...blockIds].map((blockId) => ({
      blockId, updated: updates.get(blockId) ?? null,
      present: present.filter((person) => (person.blockId ?? "") === blockId)
        .map(({ name, kind, activity, conversationId }) => ({ name, kind, activity, blockId, conversationId })),
      discussions: discussions.filter((link) => link.blockId === blockId)
        .map((link) => ({ linkId: link.linkId, conversationId: link.conversationId, quote: link.anchor!.quote })),
      working: working.get(blockId) ?? [],
    })) };
  }));

  // How far the caller has read the page: History shows first what changed
  // after it when they come to the page again (pages-live-document.md §3.2).
  app.get(`${base}/:pageId/read`, async (c) => run(c, async () => repository(c.env).readState({
    requestId: crypto.randomUUID(), spaceId: c.req.param("spaceId"), pageId: c.req.param("pageId"),
    principal: await principal(c) })));
  app.put(`${base}/:pageId/read`, async (c) => run(c, async () => {
    const body = await json(c);
    return repository(c.env).markRead({ requestId: crypto.randomUUID(), spaceId: c.req.param("spaceId"),
      pageId: c.req.param("pageId"), principal: await principal(c), revision: integer(body.revision) });
  }));

  // Co-writing (docs/design/pages-live-document.md §4.2): a person starts it from the page for a
  // conversation linked to it. Live, the Agent there joins the page's session and writes into it as
  // its words come; otherwise its edits wait as suggestions until reviewed.
  app.post(`${base}/:pageId/co-writing`, async (c) => run(c, async () => {
    const body = await json(c);
    const authUser = await requireAuth(c.req.raw, c.env);
    const at = { spaceId: c.req.param("spaceId"), pageId: c.req.param("pageId"),
      conversationId: typeof body.conversationId === "string" ? body.conversationId : "" };
    const started = await repository(c.env).startCoWriting({ requestId: crypto.randomUUID(), ...at,
      principal: runPrincipalOf(authUser) });
    if (body.live === true) await tellPageCoWriter(c.env, { ...at, userId: authUser.id, active: true });
    return started;
  }));
  app.delete(`${base}/:pageId/co-writing/:conversationId`, async (c) => run(c, async () => {
    const authUser = await requireAuth(c.req.raw, c.env);
    const at = { spaceId: c.req.param("spaceId"), pageId: c.req.param("pageId"),
      conversationId: c.req.param("conversationId") };
    const ended = await repository(c.env).endCoWriting({ requestId: crypto.randomUUID(), ...at,
      principal: runPrincipalOf(authUser) });
    // A live co-writer leaves the page too; one that never joined has nothing to leave.
    if (ended.ended) await tellPageCoWriter(c.env, { ...at, userId: authUser.id, active: false });
    return ended;
  }));
  // A person takes back what an Agent co-writing the page live last wrote (page-co-writer.ts).
  app.post(`${base}/:pageId/co-writing/:conversationId/undo`, async (c) => {
    try {
      const { spaceId, pageId, authUser, page } = await accessAsCaller(c);
      if (authUser.agentRun || !page.canEdit) {
        throw new PageControlError("page_co_writing_human_only", 403, "Only a person who may edit the page takes back an Agent's change");
      }
      return await sessionResponse(c, () => sessionCall(c.env, spaceId, pageId, "/internal/co-write-undo",
        { principal: sessionPrincipal(authUser), conversationId: c.req.param("conversationId") }));
    } catch (error) {
      return failure(c, error);
    }
  });
  app.get(`${base}/:pageId/suggestions`, async (c) => run(c, async () => repository(c.env).suggestions({
    requestId: crypto.randomUUID(), spaceId: c.req.param("spaceId"), pageId: c.req.param("pageId"),
    principal: await principal(c) })));
  app.post(`${base}/:pageId/suggestions/review`, async (c) => run(c, async () => {
    const body = await json(c);
    return repository(c.env).reviewSuggestions({ requestId: crypto.randomUUID(), spaceId: c.req.param("spaceId"),
      pageId: c.req.param("pageId"), principal: await principal(c), through: integer(body.through) });
  }));

  // A page's summary, written for the revision its writer read.
  app.put(`${base}/:pageId/summary`, async (c) => run(c, async () => {
    const body = await json(c);
    return repository(c.env).setSummary({ requestId: crypto.randomUUID(), spaceId: c.req.param("spaceId"),
      pageId: c.req.param("pageId"), principal: await principal(c), baseRevision: integer(body.baseRevision),
      summary: body.summary as string });
  }));

  // A pull request's review conversation records its pre-review verdict, as
  // the Agent reviewing it there, on the head commit that Run reviewed.
  app.post("/api/channels/:channelId/pre-review", async (c) => {
    try {
      const authUser = await requireAuth(c.req.raw, c.env);
      const channelId = c.req.param("channelId");
      const run = authUser.agentRun;
      if (!run || run.channelId !== channelId) {
        return c.json({ error: "Only the Agent reviewing in this conversation records its verdict",
          code: "pre_review_agent_only" }, 403);
      }
      const body = await json(c);
      if (body.verdict !== "pass" && body.verdict !== "changes") {
        return c.json({ error: "verdict is pass or changes", code: "invalid_request" }, 400);
      }
      const summary = typeof body.summary === "string" ? body.summary.trim() : "";
      if (!summary || summary.length > 4_000) {
        return c.json({ error: "summary is 1-4000 characters", code: "invalid_request" }, 400);
      }
      return c.json(await publishPreReviewVerdict(c.env, { channelId, actorUserId: run.ownerUserId,
        runId: run.runId, verdict: body.verdict, summary }), 200, NO_STORE);
    } catch (error) {
      return failure(c, error);
    }
  });

  // A public page for anyone, signed in or not. A page that is not public is not found, whatever the reason.
  type LoadedPublicPage = {
    page: PublicPage;
    etag: string;
    canonicalSegment: string;
    presence?: Promise<PageSessionPresent[]>;
  };

  const servePublicPage = (
    route: string,
    loadPage: (c: Context<{ Bindings: Env }>) => Promise<LoadedPublicPage>,
    answer: (c: Context<{ Bindings: Env }>, loaded: LoadedPublicPage, startedAt: number) => Promise<Response>,
    handleHead?: (c: Context<{ Bindings: Env }>, startedAt: number) => Promise<Response>,
  ) => app.get(route, async (c) => {
    const startedAt = Date.now();
    try {
      // Hono dispatches `HEAD` through `app.get` handlers rather than separate `app.on("HEAD")`
      // routes; branch here so edge revalidation stays metadata-only (no body read, no DO call).
      if (handleHead && c.req.method === "HEAD") {
        return await handleHead(c, startedAt);
      }
      const loaded = await loadPage(c);
      return await answer(c, loaded, startedAt);
    } catch (error) {
      // Not public, missing, or in no such Space: all the same to a reader.
      if (error instanceof PageControlError && error.status === 404) {
        return c.req.method === "HEAD"
          ? new Response(null, { status: 404, headers: NO_STORE })
          : c.json({ error: "Page not found", code: "page_not_found" }, 404, NO_STORE);
      }
      return failure(c, error);
    }
  });

  const handleShortIdPublicPageHead = async (c: Context<{ Bindings: Env }>, startedAt: number) => {
    const head = await repository(c.env).publicHeadByPublicId({
      requestId: crypto.randomUUID(),
      publicId: c.req.param("publicId")!,
    });
    return publicShareHeadResponse(c.req.raw.headers.get("if-none-match"), {
      etag: head.etag,
      canonicalSegment: head.canonicalSegment,
      startedAt,
    });
  };

  const publicPageDocument = async (
    c: Context<{ Bindings: Env }>,
    loaded: LoadedPublicPage,
    startedAt: number,
  ) => {
    const headers = publicShareHeaders({
      etag: loaded.etag,
      canonicalSegment: loaded.canonicalSegment,
      stage: "hub-read",
      startedAt,
    });
    if (etagMatchesHeader(c.req.raw.headers.get("if-none-match"), loaded.etag)) {
      return new Response(null, { status: 304, headers });
    }
    // Names and what they are doing; never their conversations or where they are.
    const rawPresent = await (loaded.presence ?? sessionPresentBounded(c.env, loaded.page.spaceId, loaded.page.pageId));
    const present = rawPresent.map(({ name, color, kind, activity }) => ({ name, color, kind, activity }));
    return c.json({ page: loaded.page, present }, 200, headers);
  };

  const publicPageMedia = (c: Context<{ Bindings: Env }>, loaded: LoadedPublicPage) =>
    pageMediaResponse(c, {
      spaceId: loaded.page.spaceId,
      pageId: loaded.page.pageId,
      body: loaded.page.body,
      unsaved: false,
      cacheControl: "public, max-age=300",
    });

  const loadLegacyPublicPage = async (c: Context<{ Bindings: Env }>, includePresence: boolean): Promise<LoadedPublicPage> => {
    const spaceId = c.req.param("spaceId")!;
    const pageId = c.req.param("pageId")!;
    const presence = includePresence ? sessionPresentBounded(c.env, spaceId, pageId) : undefined;
    const loaded = await repository(c.env).publicRead({
      requestId: crypto.randomUUID(),
      spaceId,
      pageId,
    });
    return { ...loaded, ...(presence ? { presence } : {}) };
  };

  const loadShortIdPublicPage = async (c: Context<{ Bindings: Env }>, includePresence: boolean): Promise<LoadedPublicPage> => {
    let presence: Promise<PageSessionPresent[]> | undefined;
    const loaded = await repository(c.env).publicReadByPublicId({
      requestId: crypto.randomUUID(),
      publicId: c.req.param("publicId")!,
      ...(includePresence
        ? {
            onResolved: (route) => {
              presence = sessionPresentBounded(c.env, route.spaceId, route.targetId);
            },
          }
        : {}),
    });
    return { ...loaded, ...(presence ? { presence } : {}) };
  };

  servePublicPage("/api/public/spaces/:spaceId/pages/:pageId", (c) => loadLegacyPublicPage(c, true), publicPageDocument);
  servePublicPage("/api/public/spaces/:spaceId/pages/:pageId/media/:file", (c) => loadLegacyPublicPage(c, false), publicPageMedia);
  servePublicPage(
    "/api/public/pages/:publicId",
    (c) => loadShortIdPublicPage(c, true),
    publicPageDocument,
    handleShortIdPublicPageHead,
  );
  servePublicPage("/api/public/pages/:publicId/media/:file", (c) => loadShortIdPublicPage(c, false), publicPageMedia);

  app.get("/api/public/sitemap", async (c) => {
    try {
      const entries = await repository(c.env).listPublicSitemap({
        requestId: crypto.randomUUID(),
        limit: 1000,
      });
      return c.json(
        { entries },
        200,
        { "cache-control": "public, max-age=300, stale-while-revalidate=600" },
      );
    } catch (error) {
      return failure(c, error);
    }
  });

  const publicHistoryHeaders = { "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow" };
  const servePublicPageHistory = (
    route: string,
    load: (c: Context<{ Bindings: Env }>) => Promise<Record<string, unknown>>,
  ) => app.get(route, async (c) => {
    try {
      return c.json(await load(c), 200, publicHistoryHeaders);
    } catch (error) {
      if (error instanceof PageControlError && error.status === 404) {
        return c.json({ error: error.message, code: error.code }, 404, publicHistoryHeaders);
      }
      return failure(c, error);
    }
  });
  const parseRevisionParam = (raw: string | undefined): number => {
    const rev = Number.parseInt(raw ?? "", 10);
    if (!Number.isSafeInteger(rev) || rev < 1) {
      throw new PageControlError("invalid_request", 400, "revision must be a positive integer");
    }
    return rev;
  };
  const publicHistoryQuery = (c: Context<{ Bindings: Env }>) => {
    const before = c.req.query("before");
    const limit = c.req.query("limit");
    return {
      requestId: crypto.randomUUID(),
      ...(before ? { before: Number(before) } : {}),
      ...(limit ? { limit: Number(limit) } : {}),
    };
  };
  servePublicPageHistory("/api/public/pages/:publicId/history", (c) =>
    repository(c.env).publicHistoryByPublicId({
      ...publicHistoryQuery(c),
      publicId: c.req.param("publicId")!,
    }));
  servePublicPageHistory("/api/public/pages/:publicId/revisions/:revision", (c) =>
    repository(c.env).publicRevisionByPublicId({
      requestId: crypto.randomUUID(),
      publicId: c.req.param("publicId")!,
      revision: parseRevisionParam(c.req.param("revision")),
    }));
  servePublicPageHistory("/api/public/spaces/:spaceId/pages/:pageId/history", (c) =>
    repository(c.env).publicHistory({
      ...publicHistoryQuery(c),
      spaceId: c.req.param("spaceId")!,
      pageId: c.req.param("pageId")!,
    }));
  servePublicPageHistory("/api/public/spaces/:spaceId/pages/:pageId/revisions/:revision", (c) =>
    repository(c.env).publicRevision({
      requestId: crypto.randomUUID(),
      spaceId: c.req.param("spaceId")!,
      pageId: c.req.param("pageId")!,
      revision: parseRevisionParam(c.req.param("revision")),
    }));

  app.get(`${base}/:pageId/media/:file`, async (c) => {
    try {
      const { spaceId, pageId, page } = await readAsCaller(c);
      return await pageMediaResponse(c, { spaceId, pageId, body: page.body, unsaved: true,
        cacheControl: "private, max-age=3600" });
    } catch (error) {
      return failure(c, error);
    }
  });

  app.get(`${base}/:pageId/files/:file`, async (c) => {
    try {
      const { spaceId, pageId, page } = await readAsCaller(c);
      return await pageFileResponse(c, { spaceId, pageId, body: page.body,
        cacheControl: "private, max-age=3600" });
    } catch (error) {
      return failure(c, error);
    }
  });

  // A live session: the caller's access is checked now and re-checked by the session.
  app.post(`${base}/:pageId/live`, async (c) => {
    try {
      // A page is a document now (pages-live-document.md §4.1). A client that
      // still edits it as markdown text would write where nobody reads, so it
      // is told to reload instead of joining.
      const request = await json(c);
      if (request.document !== PAGE_DOCUMENT_FRAGMENT) {
        return c.json({ error: "This page editor is out of date; reload to keep editing", code: "page_client_outdated" },
          409, NO_STORE);
      }
      // The session reads the text itself when it loads: the ticket needs the caller's access alone.
      const { spaceId, pageId, authUser, page } = await accessAsCaller(c);
      // An Agent's runtime joins to co-write the page live (page-co-writer.ts): its Run writes, so it must
      // be able to edit, and a page that takes Agent edits only as suggestions is not written live.
      const coWriter = request.coWrite === true;
      // A runtime streaming what its Agent writes from a conversation opens its turns itself.
      const streams = coWriter && request.stream === true;
      if (request.initialInput !== undefined && (!coWriter || streams || request.acknowledged !== true ||
          typeof request.initialInput !== "string" || !request.initialInput.trim() || utf8ByteLength(request.initialInput) > 262_144)) {
        throw new PageControlError("page_initial_input_invalid", 400, "Invalid initial co-writing input");
      }
      if (authUser.agentRun && !coWriter) {
        throw new PageControlError("page_co_writing_required", 403, "An Agent joins only as a page co-writer");
      }
      if (coWriter && (!authUser.agentRun || !page.canEdit)) {
        throw new PageControlError("page_co_writing_forbidden", 403, "Only an Agent that may edit the page co-writes it");
      }
      if (coWriter && page.agentSuggestOnly) {
        throw new PageControlError("page_co_writing_suggest_only", 409,
          "This page takes Agent edits as suggestions, so it is not co-written live");
      }
      const ticket = `${crypto.randomUUID()}${crypto.randomUUID()}`.replaceAll("-", "");
      const registered = await sessionCall(c.env, spaceId, pageId, "/internal/ticket", {
        ticket, principal: sessionPrincipal(authUser), canEdit: page.canEdit, ...(coWriter ? { coWriter: true } : {}),
        ...(streams ? { streams: true } : {}),
        ...(coWriter && !streams && request.acknowledged === true ? { acknowledged: true } : {}),
        ...(coWriter && !streams && request.reportsStart === true ? { reportsStart: true } : {}),
        ...(typeof request.initialInput === "string" ? { initialInput: request.initialInput } : {}),
      });
      if (!registered.ok) throw new ServiceUnavailable("page_session_unavailable", "Page session is unavailable");
      return c.json({ protocol: `${PAGE_SESSION_SUBPROTOCOL_PREFIX}${ticket}`,
        socketPath: `/ws/pages/${encodeURIComponent(spaceId)}/${encodeURIComponent(pageId)}`,
        canEdit: page.canEdit, headRevision: page.headRevision, heartbeat: PAGE_SESSION_HEARTBEAT_PING }, 200, NO_STORE);
    } catch (error) {
      return failure(c, error);
    }
  });

  app.get("/ws/pages/:spaceId/:pageId", async (c) => {
    try {
      const protocol = c.req.header("sec-websocket-protocol")?.split(",")[0]?.trim() ?? "";
      if (c.req.header("Upgrade") !== "websocket" || !protocol.startsWith(PAGE_SESSION_SUBPROTOCOL_PREFIX)) {
        return c.json({ error: "Expected a page session WebSocket" }, 426);
      }
      const headers = new Headers(c.req.raw.headers);
      headers.set("x-xmatrix-page-ticket", protocol.slice(PAGE_SESSION_SUBPROTOCOL_PREFIX.length));
      return await pageSession(c.env, c.req.param("spaceId"), c.req.param("pageId"))
        .fetch(new Request("https://page-session/ws", { headers }));
    } catch (error) {
      return failure(c, error);
    }
  });

  app.patch(`${base}/:pageId`, async (c) => run(c, async () => {
    const body = await json(c);
    const authUser = await requireAuth(c.req.raw, c.env);
    if (typeof body.title === "string") await renamePage(c.env, c.req.param("spaceId"), c.req.param("pageId"), authUser, body.title);
    const structural = ["parentPageId", "afterPageId", "accessMode", "agentSuggestOnly", "access"]
      .some((field) => body[field] !== undefined) || typeof body.beforePageId === "string";
    if (!structural) {
      return repository(c.env).read({ requestId: crypto.randomUUID(), spaceId: c.req.param("spaceId"),
        pageId: c.req.param("pageId"), principal: runPrincipalOf(authUser) });
    }
    const result = await repository(c.env).update({
      requestId: crypto.randomUUID(), spaceId: c.req.param("spaceId"), pageId: c.req.param("pageId"),
      principal: runPrincipalOf(authUser),
      ...(body.parentPageId !== undefined ? { parentPageId: body.parentPageId as string | null } : {}),
      ...(body.afterPageId !== undefined ? { afterPageId: body.afterPageId as string | null } : {}),
      ...(typeof body.beforePageId === "string" ? { beforePageId: body.beforePageId } : {}),
      ...(body.accessMode !== undefined ? { accessMode: body.accessMode as "open" | "restricted" } : {}),
      ...(typeof body.agentSuggestOnly === "boolean" ? { agentSuggestOnly: body.agentSuggestOnly } : {}),
      ...(Array.isArray(body.access) ? { access: body.access as Array<{ userId: string; access: "read" | "edit" }> } : {}),
    });
    if (typeof body.agentSuggestOnly === "boolean") {
      await refreshSession(c.env, c.req.param("spaceId"), c.req.param("pageId"), authUser,
        { agentSuggestOnly: body.agentSuggestOnly });
    }
    return result;
  }));

  // Removal goes through the page's session, so it is ordered after any write in flight.
  app.delete(`${base}/:pageId`, async (c) => sessionResponse(c, async () => {
    const authUser = await requireAuth(c.req.raw, c.env);
    return sessionCall(c.env, c.req.param("spaceId"), c.req.param("pageId"), "/internal/remove",
      { principal: sessionPrincipal(authUser) });
  }));

  // What changed since a revision the caller read (`xmatrix page read --since`):
  // the revisions after it and their diff, compared as documents so a change
  // of markdown style is no change (pages-live-document.md §3.1).
  app.get(`${base}/:pageId/changes`, async (c) => run(c, async (): Promise<PageChanges> => {
    const since = Number(c.req.query("since"));
    if (!Number.isSafeInteger(since) || since < 1) throw new PageControlError("invalid_request", 400, "since is a revision");
    const spaceId = c.req.param("spaceId");
    const pageId = c.req.param("pageId");
    const authUser = await requireAuth(c.req.raw, c.env);
    const caller = runPrincipalOf(authUser);
    const read = (revision?: number) => repository(c.env).read({ requestId: crypto.randomUUID(), spaceId, pageId,
      principal: caller, ...(revision ? { revision } : {}) }).then((result) => result.page);
    const [head, before] = await Promise.all([read(), read(since)]);
    const { revisions } = await repository(c.env).history({ requestId: crypto.randomUUID(), spaceId, pageId,
      principal: caller, limit: 50 });
    if (authUser.agentRun) {
      notifyAgentPageReading(c, authUser, spaceId, pageId, "");
      const conversationId = c.req.query("conversationId")?.trim() || authUser.agentRun.channelId;
      if (conversationId) {
        waitUntilSafe(c, repository(c.env).recordCursorTrail({
          requestId: crypto.randomUUID(),
          spaceId,
          conversationId,
          principal: caller,
          entries: [{
            pageId,
            blockId: "",
            verb: "reading",
            scope: "changes",
            revision: head.headRevision,
            baseRevision: since,
          }],
        }));
      }
    }
    return {
      pageId, since, headRevision: head.headRevision,
      revisions: revisions.filter((revision) => revision.revision > since && revision.kind !== "suggestion")
        .sort((a, b) => a.revision - b.revision),
      diff: pageLineDiff(canonicalPageMarkdown(before.body), canonicalPageMarkdown(head.body)),
    };
  }));

  // Who wrote each piece of the head (pages-live-document.md §3, Facts), and the message a revision's
  // conversation was at when it was written, to open it there.
  app.get(`${base}/:pageId/blame`, async (c) => run(c, async (): Promise<PageBlame> =>
    repository(c.env).blame({ requestId: crypto.randomUUID(), spaceId: c.req.param("spaceId"),
      pageId: c.req.param("pageId"), principal: await principal(c) })));

  app.get(`${base}/:pageId/revisions/:revision/moment`, async (c) => run(c, async () => {
    const revision = Number(c.req.param("revision"));
    const conversationId = c.req.query("conversation") ?? "";
    if (!Number.isSafeInteger(revision) || revision < 1 || !conversationId) {
      throw new PageControlError("invalid_request", 400, "a revision and its conversation are required");
    }
    return { moment: await repository(c.env).revisionMoment({ requestId: crypto.randomUUID(),
      spaceId: c.req.param("spaceId"), pageId: c.req.param("pageId"), principal: await principal(c), revision,
      conversationId }) };
  }));

  const readRevisionFeed = async <T>(
    c: Parameters<typeof principal>[0],
    spaceId: string,
    pageId: string,
    load: (input: { requestId: string; spaceId: string; pageId: string; principal: PagePrincipal; before?: number; limit?: number }) => Promise<T>,
  ) => {
    const before = c.req.query("before");
    const limit = c.req.query("limit");
    return load({
      requestId: crypto.randomUUID(),
      spaceId,
      pageId,
      principal: await principal(c),
      ...(before ? { before: Number(before) } : {}),
      ...(limit ? { limit: Number(limit) } : {}),
    });
  };

  app.get(`${base}/:pageId/history`, async (c) => run(c, () =>
    readRevisionFeed(c, c.req.param("spaceId"), c.req.param("pageId"), (input) => repository(c.env).history(input))));

  app.get(`${base}/:pageId/recent-changes`, async (c) => run(c, () =>
    readRevisionFeed(c, c.req.param("spaceId"), c.req.param("pageId"), (input) => repository(c.env).pageRecentChanges(input))));

  // A GitHub file the page embeds (pages-live-document.md §6.5), read through
  // as the caller: only a file the page's head text references, only through
  // this Space's GitHub connection, and never stored.
  app.get(`${base}/:pageId/github-file`, async (c) => {
    try {
      const { spaceId, authUser, page } = await readAsCaller(c);
      const outcome = await readEmbeddedGitHubFile(c.env, {
        spaceId,
        actorUserId: authUser.agentRun?.ownerUserId ?? authUser.id,
        documentBody: page.body,
        rawHref: c.req.query("href") ?? "",
        containerLabel: "page",
      }, { findAppConnection });
      if (!outcome.ok) {
        return c.json({ error: outcome.error, code: outcome.code }, outcome.status);
      }
      return c.json(outcome.file as unknown as Record<string, unknown>, 200, NO_STORE);
    } catch (error) {
      return failure(c, error);
    }
  });

  app.post(`${base}/:pageId/revisions/:revision/promote`, async (c) => run(c, async () => {
    const body = await json(c);
    const authUser = await requireAuth(c.req.raw, c.env);
    const result = await repository(c.env).promote({
      requestId: crypto.randomUUID(), spaceId: c.req.param("spaceId"), pageId: c.req.param("pageId"),
      principal: runPrincipalOf(authUser), revision: Number(c.req.param("revision")),
      baseRevision: integer(body.baseRevision),
    });
    await syncPagePrograms(c.env, { spaceId: c.req.param("spaceId"), pageId: c.req.param("pageId"),
      userId: authUser.agentRun?.ownerUserId ?? authUser.id });
    await refreshSession(c.env, c.req.param("spaceId"), c.req.param("pageId"), authUser);
    if (result.reanchoredCommentCount && result.reanchoredCommentCount > 0) {
      const notify = notifyWorkspaceResource(c.env, {
        spaceId: c.req.param("spaceId")!,
        resource: "page_comments",
      }).catch(() => undefined);
      try {
        c.executionCtx.waitUntil(notify);
      } catch {
        // Unit tests often invoke Hono routes without an executionCtx.
      }
    }
    return { page: result.page, revision: result.revision };
  }));

  // Redaction also replaces the text of a live session, whose CRDT then drops the deleted content.
  app.post(`${base}/:pageId/purge`, async (c) => run(c, async () => {
    const body = await json(c);
    const authUser = await requireAuth(c.req.raw, c.env);
    const result = await repository(c.env).purge({
      requestId: crypto.randomUUID(), spaceId: c.req.param("spaceId"), pageId: c.req.param("pageId"),
      principal: runPrincipalOf(authUser), needle: body.needle as string,
      ...(typeof body.replacement === "string" ? { replacement: body.replacement } : {}),
    });
    await refreshSession(c.env, c.req.param("spaceId"), c.req.param("pageId"), authUser, { redact: {
      needle: body.needle as string,
      replacement: typeof body.replacement === "string" ? body.replacement : "[redacted]",
    } });
    return result;
  }));

  const pageCommentTarget = async (c: Context<{ Bindings: Env }>) => {
    const authUser = await requireAuth(c.req.raw, c.env);
    return {
      requestId: crypto.randomUUID(),
      spaceId: c.req.param("spaceId")!,
      pageId: c.req.param("pageId")!,
      authUser,
      principal: runPrincipalOf(authUser),
    };
  };

  const recordAgentPageCommentAttention = (
    c: Context<{ Bindings: Env }>,
    target: { spaceId: string; pageId: string; authUser: AuthUser },
    input: { verb: "reading" | "writing" | "editing"; blockId?: string; commentId?: string },
  ) => {
    const runPrincipal = target.authUser.agentRun;
    if (!runPrincipal) return;
    const focusBlockId = input.commentId?.trim() || input.blockId?.trim() || target.pageId;
    scheduleAgentRunAttention(c, runPrincipal, {
      containerKind: "page",
      containerId: target.pageId,
      blockId: focusBlockId,
      verb: input.verb,
      source: input.verb === "reading" ? "explicit_read" : "explicit_write",
      object: "评论",
    });
    if (c.env.RELAY_PAGE_SESSION) {
      const activity = input.verb === "reading" ? "viewing" : input.verb;
      const notify = sessionCall(c.env, target.spaceId, target.pageId, "/internal/view", {
        principal: sessionPrincipal(target.authUser, runPrincipal.channelId),
        blockId: input.blockId?.trim() ?? "",
        activity,
        ...(input.commentId?.trim() ? { commentId: input.commentId.trim() } : {}),
      }).then(() => undefined, () => undefined);
      try {
        c.executionCtx.waitUntil(notify);
      } catch {
        // Unit tests often invoke Hono routes without an executionCtx.
      }
    }
  };

  const runPageCommentMutation = async <T extends { comment: { blockId: string; commentId: string } }>(
    c: Context<{ Bindings: Env }>,
    verb: "writing" | "editing",
    execute: (target: Awaited<ReturnType<typeof pageCommentTarget>>) => Promise<T>,
  ): Promise<T> => {
    const target = await pageCommentTarget(c);
    const result = await execute(target);
    recordAgentPageCommentAttention(c, target, {
      verb,
      blockId: result.comment.blockId,
      commentId: result.comment.commentId,
    });
    const notify = notifyWorkspaceResource(c.env, {
      spaceId: target.spaceId,
      resource: "page_comments",
    }).catch(() => undefined);
    try {
      c.executionCtx.waitUntil(notify);
    } catch {
      // Unit tests often invoke Hono routes without an executionCtx.
    }
    return result;
  };

  app.get(`${base}/:pageId/comments`, async (c) => run(c, async () => {
    const rawInclude = c.req.query("includeResolved");
    const target = await pageCommentTarget(c);
    const result = await repository(c.env).listComments({
      requestId: target.requestId,
      spaceId: target.spaceId,
      pageId: target.pageId,
      principal: target.principal,
      includeResolved: rawInclude === "true" || rawInclude === "1",
    });
    const firstOpen = result.comments.find((item) => item.status !== "resolved") ?? result.comments[0];
    recordAgentPageCommentAttention(c, target, {
      verb: "reading",
      ...(firstOpen?.blockId ? { blockId: firstOpen.blockId } : {}),
      ...(firstOpen?.commentId ? { commentId: firstOpen.commentId } : {}),
    });
    return result;
  }));

  app.post(`${base}/:pageId/comments`, async (c) => run(c, async () => {
    const body = await json(c);
    return runPageCommentMutation(c, "writing", async (target) => {
      let resolvedBlockId = typeof body.blockId === "string" ? body.blockId.trim() : undefined;
      let resolvedAnchor = body.anchor && typeof body.anchor === "object" && !Array.isArray(body.anchor)
        ? (body.anchor as Partial<PageLinkAnchor>)
        : undefined;
      const topQuote = typeof body.quote === "string" ? body.quote : undefined;
      const rawQuote = typeof resolvedAnchor?.quote === "string" ? resolvedAnchor.quote : topQuote;
      const hasYjsPositions = Boolean(
        resolvedAnchor
        && resolvedAnchor.from !== null && typeof resolvedAnchor.from === "object" && !Array.isArray(resolvedAnchor.from)
        && resolvedAnchor.to !== null && typeof resolvedAnchor.to === "object" && !Array.isArray(resolvedAnchor.to),
      );
      const hasRange = Boolean(
        resolvedAnchor?.range
        && Number.isSafeInteger(resolvedAnchor.range.start)
        && Number.isSafeInteger(resolvedAnchor.range.end)
        && resolvedAnchor.range.start >= 0
        && resolvedAnchor.range.end > resolvedAnchor.range.start,
      );
      if (rawQuote && (!hasYjsPositions || !resolvedBlockId || !hasRange)) {
        const read = await repository(c.env).read({
          requestId: target.requestId,
          spaceId: target.spaceId,
          pageId: target.pageId,
          principal: target.principal,
        });
        const located = resolvePageCommentAnchor(read.page.body, {
          ...(resolvedBlockId ? { blockId: resolvedBlockId } : {}),
          quote: rawQuote,
          ...(typeof body.contextBefore === "string" ? { contextBefore: body.contextBefore } : {}),
          ...(typeof body.contextAfter === "string" ? { contextAfter: body.contextAfter } : {}),
        });
        if (!located.ok) {
          if (!hasYjsPositions || !resolvedBlockId) {
            throw new PageControlError(located.code, located.status, located.error);
          }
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
      return repository(c.env).createComment({
        requestId: target.requestId,
        spaceId: target.spaceId,
        pageId: target.pageId,
        principal: target.principal,
        ...(resolvedBlockId !== undefined ? { blockId: resolvedBlockId } : {}),
        ...(resolvedAnchor ? { anchor: resolvedAnchor as PageLinkAnchor } : {}),
        body: body.body,
      });
    });
  }));

  app.post(`${base}/:pageId/comments/:commentId/replies`, async (c) => run(c, async () => {
    const body = await json(c);
    const commentId = c.req.param("commentId");
    return runPageCommentMutation(c, "writing", (target) => repository(c.env).replyComment({
      requestId: target.requestId,
      spaceId: target.spaceId,
      pageId: target.pageId,
      principal: target.principal,
      commentId,
      body: body.body,
    }));
  }));

  app.patch(`${base}/:pageId/comments/:commentId`, async (c) => run(c, async () => {
    const body = await json(c);
    const status = body.status === "open" || body.status === "resolving" || body.status === "resolved"
      ? (body.status as PageCommentStatus)
      : undefined;
    if (body.status !== undefined && !status) {
      throw new PageControlError("invalid_request", 400, "Invalid comment status");
    }
    const commentId = c.req.param("commentId");
    return runPageCommentMutation(c, "editing", (target) => repository(c.env).updateComment({
      requestId: target.requestId,
      spaceId: target.spaceId,
      pageId: target.pageId,
      principal: target.principal,
      commentId,
      ...(status !== undefined ? { status } : {}),
      ...(typeof body.promotedConversationId === "string" ? { promotedConversationId: body.promotedConversationId } : {}),
    }));
  }));

  const dispatchPageCrystallize = async (
    c: Context<{ Bindings: Env }>,
    opts: {
      readonly authUser: AuthUser;
      readonly actor: Exclude<Awaited<ReturnType<typeof messageMutationActor>>, Response>;
      readonly channelId: string;
      readonly body: string;
      readonly plan: { readonly resolverAgentName: string | null; readonly effectiveLaunch: boolean };
      readonly input: { readonly wait?: boolean; readonly finalForExecutionId?: string };
      readonly commandPrefix: string;
      readonly onFailure?: () => Promise<void>;
    },
  ) => {
    const committed = await commitCrystallizeTriggerMessage(c, {
      authUser: opts.authUser,
      actor: opts.actor,
      channelId: opts.channelId,
      body: opts.body,
      effectiveLaunch: opts.plan.effectiveLaunch,
      wait: opts.input.wait,
      finalForExecutionId: opts.input.finalForExecutionId,
      commandPrefix: opts.commandPrefix,
      onFailure: opts.onFailure,
    });
    if (!committed.ok) {
      throw await pageErrorFromResponse(committed.response);
    }
    return {
      resolver: opts.plan.resolverAgentName ?? "auto",
      launch: opts.plan.effectiveLaunch,
      triggerMessage: { messageId: committed.messageId, sequence: committed.sequence },
    };
  };

  app.post(`${base}/:pageId/comments/:commentId/crystallize`, async (c) => run(c, async () => {
    const rawBody = await json(c);
    const input = parsePageCommentCrystallizeRequest(rawBody);
    if (!input) {
      throw new PageControlError("invalid_request", 400, "Invalid page comment crystallize request");
    }
    const targetSpec = classifyCrystallizeTarget(input.to);
    if (!targetSpec.ok) {
      throw new PageControlError("invalid_request", 400, targetSpec.error);
    }

    const target = await pageCommentTarget(c);
    const commentId = c.req.param("commentId");
    const listed = await repository(c.env).listComments({
      requestId: target.requestId,
      spaceId: target.spaceId,
      pageId: target.pageId,
      principal: target.principal,
      includeResolved: true,
    });
    const comment = listed.comments.find((item) => item.commentId === commentId);
    if (!comment) {
      throw new PageControlError("comment_not_found", 404, `Page comment ${commentId} was not found.`);
    }

    let targetChannelId: string | null = null;
    if (targetSpec.mode !== "self_crystallize") {
      const callerChannelId = target.authUser.agentRun?.spaceId === target.spaceId
        ? target.authUser.agentRun.channelId
        : null;
      const directChannelId = pickPageCommentCrystallizeChannel({
        explicitChannelId: input.channelId ?? null,
        promotedConversationId: comment.promotedConversationId,
        callerChannelId,
        blockId: comment.blockId,
      });
      if (directChannelId) {
        targetChannelId = directChannelId;
      } else {
        const { links } = await repository(c.env).links({
          requestId: crypto.randomUUID(),
          spaceId: target.spaceId,
          principal: target.principal,
          pageId: target.pageId,
        });
        targetChannelId = pickPageCommentCrystallizeChannel({
          blockId: comment.blockId,
          pageLinks: links,
        });
      }
    }

    let channelActor: Exclude<Awaited<ReturnType<typeof messageMutationActor>>, Response> | null = null;
    let peerResolver: string | null = null;
    if (targetSpec.mode !== "self_crystallize" && targetChannelId) {
      const resolvedActor = await messageMutationActor(c.env, target.authUser, targetChannelId);
      if (resolvedActor instanceof Response) {
        throw await pageErrorFromResponse(resolvedActor);
      }
      channelActor = resolvedActor;
      if (targetSpec.mode === "auto_delegate") {
        const instances = await loadChannelResolverInstances(c.env, targetChannelId, resolvedActor.principal);
        peerResolver = selectPageDiscussionResolver({
          instances,
          excludeInstanceId: target.authUser.agentRun?.instanceId ?? null,
        });
      }
    }

    const plan = evaluateCrystallizePlan({
      currentStatus: comment.status,
      callerIsAgent: Boolean(target.authUser.agentRun),
      targetSpec,
      peerResolver,
      hasTargetChannel: targetChannelId !== null,
      explicitLaunch: input.launch,
    });
    if (!plan.ok) {
      throw new PageControlError(plan.code, plan.status, plan.error);
    }

    const updated = await runPageCommentMutation(c, "editing", (mutTarget) =>
      repository(c.env).updateComment({
        requestId: mutTarget.requestId,
        spaceId: mutTarget.spaceId,
        pageId: mutTarget.pageId,
        principal: mutTarget.principal,
        commentId,
        status: "resolving",
      }),
    );

    if (!plan.decision.postsTriggerMessage) {
      return {
        ok: true,
        mode: "self" as const,
        comment: updated.comment,
      };
    }

    const rollbackPageComment = async () => {
      await runPageCommentMutation(c, "editing", (mutTarget) =>
        repository(c.env).updateComment({
          requestId: crypto.randomUUID(),
          spaceId: mutTarget.spaceId,
          pageId: mutTarget.pageId,
          principal: mutTarget.principal,
          commentId,
          status: "open",
        }),
      ).catch(() => undefined);
    };

    const dispatched = await dispatchPageCrystallize(c, {
      authUser: target.authUser,
      actor: channelActor!,
      channelId: targetChannelId!,
      body: formatPageCommentResolveMessage({
        pageId: target.pageId,
        blockId: comment.blockId || null,
        quote: comment.anchor?.quote ?? null,
        commentId: comment.commentId,
        body: comment.body,
        replies: comment.replies,
        resolverAgentName: plan.resolverAgentName,
        ...(input.note ? { note: input.note } : {}),
      }),
      plan,
      input,
      commandPrefix: "page-comment-crystallize",
      onFailure: rollbackPageComment,
    });
    return {
      ok: true,
      mode: "delegated" as const,
      channelId: targetChannelId!,
      comment: updated.comment,
      ...dispatched,
    };
  }));

  app.get("/api/spaces/:spaceId/page-links", async (c) => run(c, async () => {
    const pageId = c.req.query("pageId");
    const conversationId = c.req.query("conversationId");
    const spaceId = c.req.param("spaceId");
    const caller = await principal(c);
    // A page's links come with what the page shows beside each conversation.
    const { links, described } = await repository(c.env).links({
      requestId: crypto.randomUUID(), spaceId, principal: caller,
      ...(pageId ? { pageId, describe: linkedConversations(spaceId) } : {}),
      ...(conversationId ? { conversationId } : {}),
    });
    return pageId ? { links, conversations: described ?? [] } : { links };
  }));

  // The page tree's activity: who is reading or editing each page from a live
  // Run, and its open discussions, with what this reader has not read there.
  app.get("/api/spaces/:spaceId/page-links/agents", async (c) => run(c, async () => {
    const spaceId = c.req.param("spaceId");
    const caller = await principal(c);
    // Newest first, so a Space with more open discussions than are read describes the recent ones.
    const { pages, described } = await repository(c.env).agentsOnPages({ requestId: crypto.randomUUID(), spaceId,
      principal: caller, describe: (tx, userId, discussions) =>
        describePageConversations(tx, spaceId, userId, discussions.slice(0, MAX_PAGE_CONVERSATIONS), { includeAgents: false }) });
    const conversations = new Map((described ?? []).map((record) => [record.conversationId, pageConversation(record)]));
    return { pages: pages.map(({ discussions, ...page }): PageTreeActivity =>
      ({ ...page, discussions: pageTreeDiscussions(discussions, conversations) })) };
  }));

  app.post("/api/spaces/:spaceId/page-links", async (c) => run(c, async () => {
    const body = await json(c);
    const who = await principal(c);
    // Agents link by reference; humans may also correct links by hand.
    const source = who.kind === "agent" ? "reference"
      : body.source === "reference" ? "reference" : "manual";
    return repository(c.env).link({
      requestId: crypto.randomUUID(), spaceId: c.req.param("spaceId"), principal: who,
      conversationId: body.conversationId as string, pageId: body.pageId as string,
      ...(typeof body.blockId === "string" ? { blockId: body.blockId } : {}), source,
      // A discussion started on a range of text (pages-live-document.md §4.3).
      ...(body.anchor && typeof body.anchor === "object" ? { anchor: body.anchor as PageLinkAnchor } : {}),
    });
  }));

  // A discussion is resolved once its outcome is in the page; people and Agents who edit the page do it.
  app.put("/api/spaces/:spaceId/page-links/:linkId/resolution", async (c) => run(c, async () => {
    const body = await json(c);
    return repository(c.env).resolveLink({ requestId: crypto.randomUUID(), spaceId: c.req.param("spaceId"),
      principal: await principal(c), linkId: c.req.param("linkId"), resolved: body.resolved !== false });
  }));

  // Initiates AI summarization and crystallization for an open Page discussion link.
  app.post("/api/spaces/:spaceId/page-links/:linkId/crystallize", async (c) => run(c, async () => {
    const rawBody = await json(c);
    const input = parsePageDiscussionCrystallizeRequest(rawBody);
    if (!input) {
      throw new PageControlError("invalid_request", 400, "Invalid page discussion crystallize request");
    }
    const targetSpec = classifyCrystallizeTarget(input.to);
    if (!targetSpec.ok || targetSpec.mode === "self_crystallize") {
      throw new PageControlError("invalid_request", 400, targetSpec.ok ? "Target 'self' is not supported for Page discussions." : targetSpec.error);
    }

    const authUser = await requireAuth(c.req.raw, c.env);
    const who = runPrincipalOf(authUser);
    const spaceId = c.req.param("spaceId");
    const linkId = c.req.param("linkId");
    const { link } = await repository(c.env).getLink({
      requestId: crypto.randomUUID(),
      spaceId,
      principal: who,
      linkId,
      requireEdit: true,
    });
    if (link.resolvedAt) {
      throw new PageControlError("already_resolved", 409, "Page discussion is already resolved; reopen it before initiating crystallization.");
    }

    const channelActor = await messageMutationActor(c.env, authUser, link.conversationId);
    if (channelActor instanceof Response) {
      throw await pageErrorFromResponse(channelActor);
    }

    let peerResolver: string | null = null;
    if (targetSpec.mode === "auto_delegate") {
      const instances = await loadChannelResolverInstances(c.env, link.conversationId, channelActor.principal);
      peerResolver = selectPageDiscussionResolver({
        instances,
        excludeInstanceId: authUser.agentRun?.instanceId ?? null,
      });
    }

    const plan = evaluateCrystallizePlan({
      currentStatus: "open",
      callerIsAgent: Boolean(authUser.agentRun),
      targetSpec,
      peerResolver,
      hasTargetChannel: true,
      explicitLaunch: input.launch,
    });
    if (!plan.ok) {
      throw new PageControlError(plan.code, plan.status, plan.error);
    }

    const dispatched = await dispatchPageCrystallize(c, {
      authUser,
      actor: channelActor,
      channelId: link.conversationId,
      body: formatPageDiscussionResolveMessage({
        pageId: link.pageId,
        blockId: link.blockId || null,
        quote: link.anchor?.quote ?? null,
        linkId: link.linkId,
        resolverAgentName: plan.resolverAgentName,
        ...(input.note ? { note: input.note } : {}),
      }),
      plan,
      input,
      commandPrefix: "page-discussion-crystallize",
    });

    return {
      ok: true,
      linkId: link.linkId,
      pageId: link.pageId,
      channelId: link.conversationId,
      ...dispatched,
    };
  }));

  // Unlinks a page from a conversation for good: implicit links (reads, edits, mentions) stop until it is linked again.
  app.delete("/api/spaces/:spaceId/page-links", async (c) => run(c, async () => {
    const pageId = c.req.query("pageId");
    const conversationId = c.req.query("conversationId");
    if (!pageId || !conversationId) {
      throw new PageControlError("invalid_request", 400, "name both pageId and conversationId");
    }
    return repository(c.env).unlinkPage({ requestId: crypto.randomUUID(), spaceId: c.req.param("spaceId"),
      principal: await principal(c), pageId, conversationId });
  }));

  app.delete("/api/spaces/:spaceId/page-links/:linkId", async (c) => run(c, async () => repository(c.env).unlink({
    requestId: crypto.randomUUID(), spaceId: c.req.param("spaceId"), principal: await principal(c),
    linkId: c.req.param("linkId"),
  })));

  // The pages a conversation is linked to, whole: as the caller, or through the
  // Machine Daemon as the Machine's owner.

  app.get("/api/channels/:channelId/pages", async (c) => run(c, async () =>
    linkedPages(c.env, c.req.param("channelId"), await principal(c))));

  // What the Agent messages a reader is shown changed on pages, each drawn with its message.
  app.post("/api/channels/:channelId/page-edits/query", async (c) => run(c, async () => {
    const body = await c.req.json().catch(() => ({})) as { messageIds?: unknown };
    if (!Array.isArray(body.messageIds) || body.messageIds.some((id) => typeof id !== "string")) {
      throw new PageControlError("invalid_request", 400, "messageIds must list message ids");
    }
    const channelId = c.req.param("channelId");
    const actor = await principal(c);
    return withCachedChannelRoute(c.env, channelId, "page-edits-route", (requestId, spaceId) =>
      repository(c.env).conversationPageEdits({
        requestId,
        conversationId: channelId,
        ...(spaceId ? { spaceId } : {}),
        messageIds: body.messageIds as string[],
        principal: actor,
      }),
    );
  }));

  // Durable Memory cursor trail for a Flow: every authorized read/edit visit to a Memory page/section.
  app.get("/api/channels/:channelId/memory-cursor-trail", async (c) => run(c, async () => {
    const channelId = c.req.param("channelId");
    const rawLimit = c.req.query("limit");
    const limit = rawLimit !== undefined && /^\d+$/u.test(rawLimit) ? Number(rawLimit) : undefined;
    const actor = await principal(c);
    return withCachedChannelRoute(c.env, channelId, "memory-cursor-trail", (requestId, spaceId) =>
      repository(c.env).conversationCursorTrail({
        requestId,
        conversationId: channelId,
        ...(spaceId ? { spaceId } : {}),
        principal: actor,
        ...(limit !== undefined ? { limit } : {}),
      }),
    );
  }));

  const daemonRead = <T>(c: Context<{ Bindings: Env }>, read: (caller: PagePrincipal) => Promise<T>) =>
    run(c, async () => {
      const machine = await requireMachineDaemonAuth(c.req.raw, c.env);
      return read({ kind: "user", id: machine.ownerUserId });
    });

  app.get("/api/machine-daemon/channels/:channelId/pages", async (c) => daemonRead(c, (caller) =>
    linkedPages(c.env, c.req.param("channelId"), caller)));

  // The daemon renders the page tree into the mirror its Runs read, as the Machine's owner.
  app.get("/api/machine-daemon/spaces/:spaceId/pages", async (c) => daemonRead(c, (caller) =>
    repository(c.env).tree({ requestId: crypto.randomUUID(), spaceId: c.req.param("spaceId"), principal: caller })));

  app.get("/api/machine-daemon/spaces/:spaceId/pages/:pageId", async (c) => daemonRead(c, (caller) =>
    repository(c.env).read({ requestId: crypto.randomUUID(), spaceId: c.req.param("spaceId"),
      pageId: c.req.param("pageId"), principal: caller })));
}
