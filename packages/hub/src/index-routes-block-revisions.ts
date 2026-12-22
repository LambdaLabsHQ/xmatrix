import type { BlockRevisionRecord } from "@xmatrix/db";
import type { Hono } from "hono";
import { messageMutationActor } from "./agent-run-channel-delegation";
import { channelBlockHistory, channelBlockUndo, channelMessageResult } from "./channel-messages";
import { productCommandId, requireAuth } from "./index-shared";
import { hubRouter, optionalPositiveInt, PRIVATE_NO_STORE } from "./route-helpers";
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

export function sanitizeBlockRevisionHistory(
  result: Awaited<ReturnType<typeof channelBlockHistory>>,
): BlockRevisionHistoryResponse {
  const redactedCeiling = result.revisions.reduce(
    (highest, entry) => (REDACTED_REVISION_KINDS.has(entry.kind) ? Math.max(highest, entry.revision) : highest),
    -1,
  );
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
      body: result.recalledAt !== null || rev.revision <= redactedCeiling ? null : (rev.body ?? null),
      createdAt: rev.createdAt,
      updatedAt: rev.updatedAt,
    })),
  };
}

function strictPositiveInt(value: unknown, max?: number): number | undefined | null {
  if (value === undefined) return undefined;
  const parsed = optionalPositiveInt(value, max);
  return parsed ?? null;
}

export function registerBlockRevisionRoutes(
  app: Hono<{ Bindings: Env }>,
  deps: BlockRevisionRouteDependencies = {},
): void {
  const readHistory = deps.history ?? channelBlockHistory;
  const runUndo = deps.undo ?? channelBlockUndo;
  const r = hubRouter(app);

  const resolveActor = async (c: { req: { raw: Request; param: (k: string) => string }; env: Env }) => {
    const channelId = c.req.param("channelId");
    const messageId = c.req.param("messageId");
    const authUser = await (deps.requireAuth ?? requireAuth)(c.req.raw, c.env);
    const actor = await (deps.mutationActor ?? messageMutationActor)(c.env, authUser, channelId);
    return actor instanceof Response ? actor : { ...actor, authUser, channelId, messageId };
  };

  r.get("/api/channels/:channelId/messages/:messageId/revisions", { headers: PRIVATE_NO_STORE }, async ({ c }) => {
    const resolved = await resolveActor(c);
    if (resolved instanceof Response) return resolved;
    const { channelId, messageId, principal } = resolved;
    const limit = strictPositiveInt(c.req.query("limit"), MAX_REVISION_LIMIT);
    if (limit === null) return c.json({ error: "limit must be a positive integer" }, 400);
    const result = await channelMessageResult(async () => ({
      ...sanitizeBlockRevisionHistory(
        await readHistory(c.env, { channelId, blockId: messageId, principal, ...(limit !== undefined ? { limit } : {}) }),
      ),
    }));
    if (!result.ok) return result.response;
    recordChannelBlockAttention(c, resolved.run, channelId, messageId, "reading");
    return result.payload;
  });

  r.post("/api/channels/:channelId/messages/:messageId/undo", {}, async ({ c }) => {
    const resolved = await resolveActor(c);
    if (resolved instanceof Response) return resolved;
    const { channelId, messageId, principal } = resolved;
    const rawBody = await c.req.json().catch(() => ({}));
    if (rawBody !== null && (typeof rawBody !== "object" || Array.isArray(rawBody))) {
      return c.json({ error: "Undo request must be a JSON object" }, 400);
    }
    const body = (rawBody ?? {}) as { targetRevision?: unknown; expectedEntityVersion?: unknown };
    const targetRevision = strictPositiveInt(body.targetRevision);
    if (targetRevision === null) return c.json({ error: "targetRevision must be a positive integer" }, 400);
    const expectedEntityVersion = strictPositiveInt(body.expectedEntityVersion);
    if (expectedEntityVersion === null) return c.json({ error: "expectedEntityVersion must be a positive integer" }, 400);
    const result = await channelMessageResult(() =>
      runUndo(c.env, channelId, {
        commandId: productCommandId(c.req.raw, "block-undo"),
        channelId, blockId: messageId, principal,
        ...(targetRevision !== undefined ? { targetRevision } : {}),
        ...(expectedEntityVersion !== undefined ? { expectedEntityVersion } : {}),
      }),
    );
    if (!result.ok) return result.response;
    recordChannelBlockAttention(c, resolved.run, channelId, messageId, "editing");
    return { ok: true, ...result.payload };
  });
}
