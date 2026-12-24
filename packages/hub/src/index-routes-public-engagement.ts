import {
  DatabaseContractError,
  PageControlError,
  PostgresChannelSharingRepository,
  PostgresPageRepository,
  PostgresPublicEngagementRepository,
} from "@xmatrix/db";
import { isValidPublicShareId, sha256Hex, type PublicShareKind } from "@xmatrix/protocol";
import type { Hono } from "hono";
import { pageDatabaseOptions } from "./page-session-client";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import { PRIVATE_NO_STORE as NO_STORE, readJsonObject, type HubContext } from "./route-helpers";
import type { Env } from "./types";

function parseKind(raw: string | undefined): PublicShareKind | null {
  return raw === "p" || raw === "page" ? "page" : raw === "f" || raw === "channel" ? "channel" : null;
}

async function computeViewerHash(c: HubContext, publicId: string): Promise<string> {
  const ip = (c.req.header("cf-connecting-ip") || c.req.header("x-forwarded-for") || "anon").split(",")[0]?.trim() || "anon";
  const ua = (c.req.header("user-agent") || "").slice(0, 120);
  return (await sha256Hex(`xmatrix-public-viewer:v1:${publicId}:${ip}:${ua}`)).slice(0, 32);
}

async function requireLivePublicTarget(env: Env, requestId: string, kind: PublicShareKind, publicId: string): Promise<boolean> {
  const db = createPostgresAuthorityDatabase(env, pageDatabaseOptions);
  if (kind === "page") {
    try {
      await new PostgresPageRepository(db).publicHeadByPublicId({ requestId, publicId });
      return true;
    } catch (error) {
      if (error instanceof PageControlError && error.status === 404) return false;
      throw error;
    }
  }
  return (await new PostgresChannelSharingRepository(db).readPublicHeadByPublicId({ requestId, publicId })) !== null;
}

interface VerifiedTarget {
  readonly base: { requestId: string; kind: PublicShareKind; publicId: string; viewerHash: string };
  readonly repo: PostgresPublicEngagementRepository;
}

async function runVerifiedEngagement(
  c: HubContext,
  errorMessage: string,
  handler: (target: VerifiedTarget) => Promise<{ status?: 200 | 201; body: unknown }>,
): Promise<Response> {
  try {
    const kind = parseKind(c.req.param("kind"));
    const publicId = (c.req.param("publicId") ?? "").trim().toLowerCase();
    const requestId = crypto.randomUUID();
    if (!kind || !isValidPublicShareId(publicId) || !(await requireLivePublicTarget(c.env, requestId, kind, publicId))) {
      return c.json({ error: "Not found" }, 404, NO_STORE);
    }
    const result = await handler({
      base: { requestId, kind, publicId, viewerHash: await computeViewerHash(c, publicId) },
      repo: new PostgresPublicEngagementRepository(createPostgresAuthorityDatabase(c.env, pageDatabaseOptions)),
    });
    return c.json(result.body, result.status ?? 200, NO_STORE);
  } catch (error) {
    if (error instanceof DatabaseContractError) {
      return c.json({ error: error.message }, /too many comments/iu.test(error.message) ? 429 : 400, NO_STORE);
    }
    return c.json({ error: errorMessage }, 500, NO_STORE);
  }
}

export function registerPublicEngagementRoutes(app: Hono<{ Bindings: Env }>): void {
  const basePath = "/api/public/engagement/:kind/:publicId";

  app.get(basePath, (c) =>
    runVerifiedEngagement(c, "Engagement unavailable", async ({ base, repo }) => ({ body: await repo.read(base) })));

  app.post(`${basePath}/react`, (c) =>
    runVerifiedEngagement(c, "Failed to record reaction", async ({ base, repo }) => {
      const body = await readJsonObject(c);
      const reaction = typeof body.reaction === "string" ? body.reaction.trim().toLowerCase() : "";
      return { body: await repo.toggleReaction({ ...base, reaction }) };
    }));

  app.post(`${basePath}/vote`, (c) =>
    runVerifiedEngagement(c, "Failed to record vote", async ({ base, repo }) => {
      const body = await readJsonObject(c);
      await repo.votePoll({
        ...base,
        pollId: typeof body.pollId === "string" ? body.pollId : "",
        optionIndex: typeof body.optionIndex === "number" ? body.optionIndex : -1,
      });
      return { body: { ok: true } };
    }));

  app.post(`${basePath}/comments`, (c) =>
    runVerifiedEngagement(c, "Failed to post comment", async ({ base, repo }) => {
      const body = await readJsonObject(c);
      const comment = await repo.addComment({
        ...base,
        authorName: typeof body.authorName === "string" ? body.authorName : "Reader",
        body: typeof body.body === "string" ? body.body : "",
        quote: typeof body.quote === "string" ? body.quote : null,
        sectionHash: typeof body.sectionHash === "string" ? body.sectionHash : null,
      });
      return { status: 201, body: { comment } };
    }));
}
