import { PageControlError, PostgresPageRepository, type PagePrincipal } from "@xmatrix/db";
import type { AuthUser } from "./auth";
import { pageRepositoryOptions } from "./page-blocks-flag";
import type { PageSessionPrincipal } from "./page-session";
import { pageSessionId } from "./page-session-id";
import { relayRuntimeLocationHint } from "./relay-authority-locator";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import { POSTGRES_MESSAGE_CONNECT_TIMEOUT_MS } from "./postgres-message-database-policy";
import { runPrincipalOf } from "./run-principal";
import type { Env } from "./types";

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

export function pageDatabase(env: Env) {
  return createPostgresAuthorityDatabase(env, pageDatabaseOptions);
}

export function pageRepository(env: Env): PostgresPageRepository {
  return new PostgresPageRepository(pageDatabase(env), pageRepositoryOptions(env));
}

/** The pages a conversation is linked to, whole, as `reader` may open them. A new Run reads them at launch. */
export function linkedPages(env: Env, conversationId: string, reader: PagePrincipal) {
  return pageRepository(env).conversationPages({ requestId: crypto.randomUUID(), conversationId, principal: reader });
}

/** Records bounded Memory cursor trail visits at a Hub read/write authority boundary. */
export function recordMemoryCursorTrail(
  env: Env,
  input: Parameters<PostgresPageRepository["recordCursorTrail"]>[0],
) {
  return pageRepository(env).recordCursorTrail(input);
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
  const page = await pageRepository(env).access({ requestId: crypto.randomUUID(), spaceId, pageId,
    principal: runPrincipalOf(authUser), write: true });
  if (!page.canEdit) throw new PageControlError("page_edit_forbidden", 403);
}

export function sessionPrincipal(authUser: AuthUser, conversationId?: string): PageSessionPrincipal {
  const run = authUser.agentRun;
  if (!run) return { kind: "user", id: authUser.id, label: authUser.name || authUser.email,
    ...(authUser.mcpApplication ? { application: authUser.mcpApplication } : {}) };
  return { kind: "agent", id: run.agentId, label: run.agentName || run.agentId, ownerUserId: run.ownerUserId,
    runProof: { runId: run.runId, instanceId: run.instanceId ?? "", executionKey: run.executionKey },
    conversationId: conversationId ?? run.channelId };
}

export function pageSessionStub(env: Env, spaceId: string, pageId: string): DurableObjectStub {
  const namespace = env.RELAY_PAGE_SESSION;
  if (!namespace) throw new PageControlError("page_session_unavailable", 503, "Live page sessions are unavailable");
  const locationHint = relayRuntimeLocationHint(env.XMATRIX_RUNTIME_LOCATION_HINT);
  const id = namespace.idFromName(pageSessionId(spaceId, pageId));
  return locationHint ? namespace.get(id, { locationHint }) : namespace.get(id);
}

export async function sessionCall(env: Env, spaceId: string, pageId: string, path: string,
  body: Record<string, unknown>): Promise<Response> {
  return pageSessionStub(env, spaceId, pageId).fetch(new Request(`https://page-session${path}`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ spaceId, pageId, ...body }),
  }));
}

/**
 * Purges persisted Durable Object storage for Pages owned by a Space being
 * permanently erased (best-effort, bounded concurrency).
 */
export async function purgeLivePageSessions(
  env: Pick<Env, "RELAY_PAGE_SESSION" | "XMATRIX_RUNTIME_LOCATION_HINT">,
  spaceId: string,
  pageIds: readonly string[],
): Promise<void> {
  if (!env.RELAY_PAGE_SESSION || pageIds.length === 0) return;
  const batchSize = 16;
  for (let i = 0; i < pageIds.length; i += batchSize) {
    const slice = pageIds.slice(i, i + batchSize);
    await Promise.allSettled(slice.map((pageId) =>
      pageSessionStub(env as Env, spaceId, pageId).fetch(
        new Request("https://page-session/internal/purge", { method: "POST" }),
      )));
  }
}
