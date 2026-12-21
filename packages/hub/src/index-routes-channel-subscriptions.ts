import type { Context, Hono } from "hono";
import { ChannelActivityInvalid } from "@xmatrix/protocol";
import { messageMutationActor } from "./agent-run-channel-delegation";
import {
  ChannelSubscriptionNotFoundError,
  listChannelSubscriptions,
  parseChannelSubscriptionTarget,
  parsePullRequestUnsubscribeTarget,
  parseWorkflowRunUnsubscribeTarget,
  unsubscribeChannelSubscription,
  type ChannelSubscriptionKind,
} from "./channel-subscriptions";
import { record } from "./github-subscription-domain";
import { WorkflowRunUrlInvalid } from "./github-workflow-run-subscription";
import { jsonErrors, productCommandId, requireAuth } from "./index-shared";
import { getChannel } from "./space-reads";
import type { Env } from "./types";

async function resolveSubscriptionActor(
  c: Context<{ Bindings: Env }>,
  channelId: string,
): Promise<{ actorUserId: string } | Response> {
  const authUser = await requireAuth(c.req.raw, c.env);
  const actor = await messageMutationActor(c.env, authUser, channelId);
  if (actor instanceof Response) return actor;
  const actorUserId = actor.run ? actor.run.ownerUserId : authUser.id;
  if (actor.run) {
    const channel = record(
      (await getChannel(c.env, { channelId, principal: { kind: "user", id: actorUserId } })).channel,
    );
    if (typeof channel.spaceId !== "string" || channel.spaceId !== actor.run.spaceId) {
      return c.json({ error: "Channel not found", code: "channel_not_found" }, 404);
    }
  }
  return { actorUserId };
}

interface TypedUnsubscribeRoute {
  path: string;
  command: string;
  kind: ChannelSubscriptionKind;
  parse: (url: unknown) => { sourceRef: string; fields: Record<string, unknown> };
  invalid: (error: unknown) => { error: string; code: string } | undefined;
}

const TYPED_UNSUBSCRIBE_ROUTES: readonly TypedUnsubscribeRoute[] = [
  {
    path: "pull-requests",
    command: "pull-request-unsubscribe",
    kind: "issue",
    parse: (url) => {
      const parsed = parsePullRequestUnsubscribeTarget(url);
      return { sourceRef: parsed.sourceRef, fields: { repository: parsed.repository, number: parsed.number } };
    },
    invalid: (error) =>
      error instanceof ChannelActivityInvalid
        ? {
            error: "A pull request is named by its https://github.com/<owner>/<repo>/pull/<n> URL",
            code: "invalid_pull_request_url",
          }
        : undefined,
  },
  {
    path: "workflow-runs",
    command: "workflow-run-unsubscribe",
    kind: "workflow_run",
    parse: (url) => {
      const parsed = parseWorkflowRunUnsubscribeTarget(url);
      return { sourceRef: parsed.sourceRef, fields: { repository: parsed.repository, runId: parsed.runId } };
    },
    invalid: (error) =>
      error instanceof WorkflowRunUrlInvalid
        ? { error: error.message, code: "invalid_workflow_run_url" }
        : undefined,
  },
];

export function registerChannelSubscriptionRoutes(app: Hono<{ Bindings: Env }>): void {
  app.get("/api/channels/:channelId/subscriptions", (c) => jsonErrors(c, async () => {
    const channelId = c.req.param("channelId");
    const actor = await resolveSubscriptionActor(c, channelId);
    if (actor instanceof Response) return actor;
    const subscriptions = await listChannelSubscriptions(c.env, {
      channelId,
      actorUserId: actor.actorUserId,
    });
    return c.json({ subscriptions }, 200, { "cache-control": "private, no-store" });
  }));

  app.delete("/api/channels/:channelId/subscriptions/:relationId", (c) => jsonErrors(c, async () => {
    const channelId = c.req.param("channelId");
    const relationId = c.req.param("relationId")?.trim();
    if (!relationId) {
      return c.json({ error: "relationId is required", code: "invalid_subscription_target" }, 400);
    }
    const actor = await resolveSubscriptionActor(c, channelId);
    if (actor instanceof Response) return actor;
    try {
      const result = await unsubscribeChannelSubscription(c.env, {
        channelId,
        actorUserId: actor.actorUserId,
        commandId: productCommandId(c.req.raw, "channel-unsubscribe-relation", relationId),
        target: { ok: true, relationId },
        requireExisting: true,
      });
      return c.json({ ok: true, ...result });
    } catch (error) {
      if (error instanceof ChannelSubscriptionNotFoundError) {
        return c.json({ error: error.message, code: error.code }, 404);
      }
      throw error;
    }
  }));

  app.delete("/api/channels/:channelId/subscriptions", (c) => jsonErrors(c, async () => {
    const channelId = c.req.param("channelId");
    const actor = await resolveSubscriptionActor(c, channelId);
    if (actor instanceof Response) return actor;
    const body = (await c.req.json().catch(() => ({}))) as {
      relationId?: unknown;
      url?: unknown;
      source?: unknown;
      providerId?: unknown;
      kind?: unknown;
    };
    const target = parseChannelSubscriptionTarget({
      relationId: body.relationId ?? c.req.query("relationId"),
      url: body.url ?? c.req.query("url"),
      source: body.source ?? c.req.query("source"),
      providerId: body.providerId ?? c.req.query("providerId"),
      kind: body.kind ?? c.req.query("kind"),
    });
    if (!target.ok) {
      return c.json({ error: target.error, code: target.code }, 400);
    }
    const result = await unsubscribeChannelSubscription(c.env, {
      channelId,
      actorUserId: actor.actorUserId,
      commandId: productCommandId(c.req.raw, "channel-unsubscribe"),
      target,
    });
    return c.json({ ok: true, ...result });
  }));

  for (const route of TYPED_UNSUBSCRIBE_ROUTES) {
    app.delete(`/api/channels/:channelId/${route.path}`, (c) => jsonErrors(c, async () => {
      const channelId = c.req.param("channelId");
      const actor = await resolveSubscriptionActor(c, channelId);
      if (actor instanceof Response) return actor;
      const body = (await c.req.json().catch(() => ({}))) as { url?: unknown };
      let parsed: { sourceRef: string; fields: Record<string, unknown> };
      try {
        parsed = route.parse(body.url ?? c.req.query("url"));
      } catch (error) {
        const invalid = route.invalid(error);
        if (invalid) return c.json(invalid, 400);
        throw error;
      }
      const result = await unsubscribeChannelSubscription(c.env, {
        channelId,
        actorUserId: actor.actorUserId,
        commandId: productCommandId(c.req.raw, route.command),
        target: {
          ok: true,
          candidates: [{ providerId: "github", kind: route.kind, source: parsed.sourceRef }],
        },
      });
      return c.json({ ok: true, ...parsed.fields, ...result });
    }));
  }
}
