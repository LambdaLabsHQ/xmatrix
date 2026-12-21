import type { Context, Hono } from "hono";
import {
  DatabaseContractError,
  PageControlError,
  PostgresChannelSharingRepository,
  PostgresPageRepository,
  PostgresPublicEngagementRepository,
} from "@xmatrix/db";
import { isValidPublicShareId, sha256Hex, type PublicShareKind } from "@xmatrix/protocol";
import { pageDatabaseOptions } from "./page-session-client";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import { jsonBody } from "./route-json";
import type { Env } from "./types";

const NO_STORE = { "cache-control": "private, no-store" };

function parseKind(raw: string | undefined): PublicShareKind | null {
  if (raw === "p" || raw === "page") return "page";
  if (raw === "f" || raw === "channel") return "channel";
  return null;
}

async function computeViewerHash(c: Context<{ Bindings: Env }>, publicId: string): Promise<string> {
  const ip = (c.req.header("cf-connecting-ip") || c.req.header("x-forwarded-for") || "anon").split(",")[0]?.trim() || "anon";
  const ua = (c.req.header("user-agent") || "").slice(0, 120);
  const digest = await sha256Hex(`xmatrix-public-viewer:v1:${publicId}:${ip}:${ua}`);
  return digest.slice(0, 32);
}

/** Verifies the target document is currently published & open before exposing or mutating engagement state. */
async function requireLivePublicTarget(
  env: Env,
  requestId: string,
  kind: PublicShareKind,
  publicId: string,
): Promise<boolean> {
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
  const head = await new PostgresChannelSharingRepository(db).readPublicHeadByPublicId({ requestId, publicId });
  return head !== null;
}

function engagementRepo(env: Env): PostgresPublicEngagementRepository {
  return new PostgresPublicEngagementRepository(createPostgresAuthorityDatabase(env, pageDatabaseOptions));
}

interface VerifiedTarget {
  readonly kind: PublicShareKind;
  readonly publicId: string;
  readonly requestId: string;
  readonly viewerHash: string;
  readonly repo: PostgresPublicEngagementRepository;
}

async function runVerifiedEngagement(
  c: Context<{ Bindings: Env }>,
  errorMessage: string,
  handler: (target: VerifiedTarget) => Promise<{ status?: 200 | 201; body: unknown }>,
): Promise<Response> {
  try {
    const kind = parseKind(c.req.param("kind"));
    const publicId = (c.req.param("publicId") ?? "").trim().toLowerCase();
    if (!kind || !isValidPublicShareId(publicId)) {
      return c.json({ error: "Not found" }, 404, NO_STORE);
    }
    const requestId = crypto.randomUUID();
    const isLive = await requireLivePublicTarget(c.env, requestId, kind, publicId);
    if (!isLive) {
      return c.json({ error: "Not found" }, 404, NO_STORE);
    }
    const viewerHash = await computeViewerHash(c, publicId);
    const result = await handler({
      kind,
      publicId,
      requestId,
      viewerHash,
      repo: engagementRepo(c.env),
    });
    return c.json(result.body, result.status ?? 200, NO_STORE);
  } catch (error) {
    if (error instanceof DatabaseContractError) {
      const status = /too many comments/iu.test(error.message) ? 429 : 400;
      return c.json({ error: error.message }, status, NO_STORE);
    }
    return c.json({ error: errorMessage }, 500, NO_STORE);
  }
}

export function registerPublicEngagementRoutes(app: Hono<{ Bindings: Env }>): void {
  app.get("/api/public/engagement/:kind/:publicId", (c) =>
    runVerifiedEngagement(c, "Engagement unavailable", async (t) => ({
      body: await t.repo.read({
        requestId: t.requestId,
        kind: t.kind,
        publicId: t.publicId,
        viewerHash: t.viewerHash,
      }),
    })),
  );

  app.post("/api/public/engagement/:kind/:publicId/react", (c) =>
    runVerifiedEngagement(c, "Failed to record reaction", async (t) => {
      const body = await jsonBody(c);
      const reaction = typeof body.reaction === "string" ? body.reaction.trim().toLowerCase() : "";
      return {
        body: await t.repo.toggleReaction({
          requestId: t.requestId,
          kind: t.kind,
          publicId: t.publicId,
          reaction,
          viewerHash: t.viewerHash,
        }),
      };
    }),
  );

  app.post("/api/public/engagement/:kind/:publicId/vote", (c) =>
    runVerifiedEngagement(c, "Failed to record vote", async (t) => {
      const body = await jsonBody(c);
      const pollId = typeof body.pollId === "string" ? body.pollId : "";
      const optionIndex = typeof body.optionIndex === "number" ? body.optionIndex : -1;
      await t.repo.votePoll({
        requestId: t.requestId,
        kind: t.kind,
        publicId: t.publicId,
        pollId,
        optionIndex,
        viewerHash: t.viewerHash,
      });
      return { body: { ok: true } };
    }),
  );

  app.post("/api/public/engagement/:kind/:publicId/comments", (c) =>
    runVerifiedEngagement(c, "Failed to post comment", async (t) => {
      const body = await jsonBody(c);
      const authorName = typeof body.authorName === "string" ? body.authorName : "Reader";
      const text = typeof body.body === "string" ? body.body : "";
      const comment = await t.repo.addComment({
        requestId: t.requestId,
        kind: t.kind,
        publicId: t.publicId,
        authorName,
        body: text,
        viewerHash: t.viewerHash,
      });
      return { status: 201, body: { comment } };
    }),
  );
}
