import type { BlockRevisionRecord } from "@xmatrix/db";
import type { Context, Hono } from "hono";
import { messageMutationActor } from "./agent-run-channel-delegation";
import {
  channelBlockHistory,
  channelBlockUndo,
  channelMessageResult,
} from "./channel-messages";
import { jsonErrors, productCommandId, requireAuth } from "./index-shared";
import { recordChannelBlockAttention } from "./runtime-transport/agent-attention";
import type { Env } from "./types";

const REDACTED_REVISION_KINDS = new Set<string>(["recall", "delete", "purge"]);
const MAX_REVISION_LIMIT = 50;

export interface SanitizedBlockRevision {
  revision: number;
  kind: BlockRevisionRecord["kind"];
  basedOnRevision: number | null;
  authors: BlockRevisionRecord["authors"];
  body: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BlockRevisionHistoryResponse {
  blockId: string;
  channelId: string;
  homeContainerId: string;
  currentVersion: number;
  recalledAt: string | null;
  revisions: SanitizedBlockRevision[];
}

export interface BlockRevisionRouteDependencies {
  requireAuth?: typeof requireAuth;
  mutationActor?: typeof messageMutationActor;
  history?: typeof channelBlockHistory;
  undo?: typeof channelBlockUndo;
}

/**
 * Strips raw payload bundles and enforces recall/delete tombstone redaction
 * before returning per-block revision history to HTTP callers.
 */
export function sanitizeBlockRevisionHistory(
  result: Awaited<ReturnType<typeof channelBlockHistory>>,
): BlockRevisionHistoryResponse {
  const redactedCeiling = result.revisions.reduce(
    (highest, entry) => (REDACTED_REVISION_KINDS.has(entry.kind) ? Math.max(highest, entry.revision) : highest),
    -1,
  );
  const concealBody = (rev: BlockRevisionRecord) =>
    result.recalledAt !== null || rev.revision <= redactedCeiling;
  return {
    blockId: result.blockId,
    channelId: result.channelId,
    homeContainerId: result.homeContainerId,
    currentVersion: result.currentVersion,
    recalledAt: result.recalledAt,
    revisions: result.revisions.map((rev) => ({
      revision: rev.revision,
      kind: rev.kind,
      basedOnRevision: rev.basedOnRevision ?? null,
      authors: rev.authors,
      body: concealBody(rev) ? null : (rev.body ?? null),
      createdAt: rev.createdAt,
      updatedAt: rev.updatedAt,
    })),
  };
}

function parsePositiveInt(value: unknown, max?: number): number | undefined | null {
  if (value === undefined) return undefined;
  const parsed =
    typeof value === "number"
      ? value
      : typeof value === "string" && /^\d+$/u.test(value.trim())
        ? Number.parseInt(value.trim(), 10)
        : Number.NaN;
  if (!Number.isSafeInteger(parsed) || parsed < 1) return null;
  return max !== undefined ? Math.min(parsed, max) : parsed;
}

type RevisionRouteContext = Context<{ Bindings: Env }, "/api/channels/:channelId/messages/:messageId/*">;

async function resolveRevisionActor(
  c: RevisionRouteContext,
  deps: BlockRevisionRouteDependencies,
) {
  const channelId = c.req.param("channelId");
  const messageId = c.req.param("messageId");
  const authUser = await (deps.requireAuth ?? requireAuth)(c.req.raw, c.env);
  const actor = await (deps.mutationActor ?? messageMutationActor)(c.env, authUser, channelId);
  if (actor instanceof Response) return actor;
  return { ...actor, authUser, channelId, messageId };
}

/**
 * Per-block revision history & one-click undo HTTP routes backed by
 * `data.block_revisions` (`channelBlockHistory` / `channelBlockUndo`).
 */
export function registerBlockRevisionRoutes(
  app: Hono<{ Bindings: Env }>,
  deps: BlockRevisionRouteDependencies = {},
): void {
  const readHistory = deps.history ?? channelBlockHistory;
  const runUndo = deps.undo ?? channelBlockUndo;

  app.get("/api/channels/:channelId/messages/:messageId/revisions", (c) => jsonErrors(c, async () => {
    const resolved = await resolveRevisionActor(c, deps);
    if (resolved instanceof Response) return resolved;
    const { channelId, messageId, principal } = resolved;
    const limitParam = c.req.query("limit");
    const limit = parsePositiveInt(limitParam, MAX_REVISION_LIMIT);
    if (limit === null) {
      return c.json({ error: "limit must be a positive integer" }, 400);
    }
    const result = await channelMessageResult(async () => ({
      ...sanitizeBlockRevisionHistory(
        await readHistory(c.env, {
          channelId,
          blockId: messageId,
          principal,
          ...(limit !== undefined ? { limit } : {}),
        }),
      ),
    }));
    if (!result.ok) return result.response;
    recordChannelBlockAttention(c, resolved.run, channelId, messageId, "reading");
    return c.json(result.payload, 200, { "cache-control": "private, no-store" });
  }));

  app.post("/api/channels/:channelId/messages/:messageId/undo", (c) => jsonErrors(c, async () => {
    const resolved = await resolveRevisionActor(c, deps);
    if (resolved instanceof Response) return resolved;
    const { channelId, messageId, principal } = resolved;
    const rawBody = await c.req.json().catch(() => ({}));
    if (rawBody !== null && (typeof rawBody !== "object" || Array.isArray(rawBody))) {
      return c.json({ error: "Undo request must be a JSON object" }, 400);
    }
    const body = (rawBody ?? {}) as {
      targetRevision?: unknown;
      expectedEntityVersion?: unknown;
    };
    const targetRevision = parsePositiveInt(body.targetRevision);
    if (targetRevision === null) {
      return c.json({ error: "targetRevision must be a positive integer" }, 400);
    }
    const expectedEntityVersion = parsePositiveInt(body.expectedEntityVersion);
    if (expectedEntityVersion === null) {
      return c.json({ error: "expectedEntityVersion must be a positive integer" }, 400);
    }
    const result = await channelMessageResult(() =>
      runUndo(c.env, channelId, {
        commandId: productCommandId(c.req.raw, "block-undo"),
        channelId,
        blockId: messageId,
        principal,
        ...(targetRevision !== undefined ? { targetRevision } : {}),
        ...(expectedEntityVersion !== undefined ? { expectedEntityVersion } : {}),
      }),
    );
    if (!result.ok) return result.response;
    recordChannelBlockAttention(c, resolved.run, channelId, messageId, "editing");
    return c.json({ ok: true, ...result.payload });
  }));
}
