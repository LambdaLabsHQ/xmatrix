/**
 * Platform admin routes.
 *
 * Bounded operator surface for cross-Space reads and explicitly staged
 * migrations. Authority is the deployment-owned allowlist in
 * `admin-platform-access.ts`, re-checked here on every request; Relay authority
 * additionally fails closed unless this Worker vouches for the caller.
 */

import type { Hono } from "hono";
import {
  ADMIN_AUDIT_HUB_ROUTE,
  ADMIN_HUMAN_HANDLE_BACKFILL_HUB_ROUTE,
  ADMIN_OPERATIONS_HUB_ROUTE,
  ADMIN_OVERVIEW_HUB_ROUTE,
  ADMIN_SPACE_DETAIL_HUB_ROUTE,
  ADMIN_USER_DELETE_HUB_ROUTE,
  ADMIN_USER_DELETION_HUB_ROUTE,
  ADMIN_USER_DETAIL_HUB_ROUTE,
  adminAuditLimit,
  adminHandleBackfillLimit,
  adminOverviewActivityDays,
  adminOverviewRowLimit,
  adminOverviewUserLimit,
  type AdminAuditAction,
  type AdminPlatformOverview,
  type AdminUserDetail,
} from "@xmatrix/protocol";

import { PLATFORM_ADMIN_REQUIRED_MESSAGE, resolvePlatformAdmin } from "./admin-platform-access";
import { operatorTokenAuthorizes } from "./admin-operator-token";
import { RelayPostgresAgentLaunchCoordinatorService } from "./postgres-agent-launch-coordinator";
import { wakeAgentLaunchChannel } from "./agent-launch-coordinator-wake";
import { backfillHumanHandles } from "./human-handle-mint";
import {
  PermissionFailure,
  requireAuth,
  jsonErrors,
} from "./index-shared";
import type { Env } from "./types";
import { type AuthDirectoryAdminUsers, authDirectoryAdminUser, authDirectoryAdminUsers, authDirectoryEmails } from "./auth-authority";
import { listAdminAudit, recordAdminAudit } from "./admin-audit";
import { readPostgresAdminUserDetail } from "./postgres-admin-user-detail";
import {
  channelMessageResponse,
  repairAgentSenderSnapshots,
} from "./channel-messages";
import { getSpace } from "./space-reads";
import { readPostgresAdminOverview } from "./postgres-admin-overview";
import { withSignups } from "./admin-overview-merge";
import { readPostgresAdminSpaceDetail } from "./postgres-admin-space-detail";
import { readPostgresAdminOperations } from "./postgres-admin-operations";
import { executeAdminUserDeletion, previewAdminUserDeletion } from "./admin-user-deletion";
import { readAccountDeletionInput } from "./index-routes-account-deletion";

/** Bounded label lookup so one operator read cannot scan the whole directory. */
const MAX_DIRECTORY_LOOKUPS = 200;

/**
 * Resolve platform-admin authority for one request: the deployment allowlist,
 * or membership of the deployment-pinned admin Space.
 *
 * Membership uses the ordinary Space read authority — Relay authority answers 404
 * for a non-member — so this introduces no second authorization rule, and any
 * non-success (including an Authority failure) fails closed.
 */
export async function platformAdminForRequest(
  authUser: Parameters<typeof resolvePlatformAdmin>[0],
  env: Env,
): Promise<boolean> {
  return resolvePlatformAdmin(authUser, env, (spaceId, userId) =>
    deploymentSpaceMemberForRequest(env, spaceId, userId));
}

async function deploymentSpaceMemberForRequest(
  env: Env,
  spaceId: string,
  userId: string,
): Promise<boolean> {
  return getSpace(env, { spaceId, principal: { kind: "user", id: userId } }).then(() => true, () => false);
}

/**
 * The caller, once proven to be a platform operator.
 *
 * Every route on this surface makes the same two calls in the same order, and
 * stating them once is what keeps a later route from proving only half of it —
 * an authenticated caller who is not an operator is exactly the case a
 * hand-copied guard drops.
 */
async function requirePlatformAdmin(
  request: Request,
  env: Env,
): Promise<Awaited<ReturnType<typeof requireAuth>>> {
  const authUser = await requireAuth(request, env);
  if (!(await platformAdminForRequest(authUser, env))) {
    throw new PermissionFailure(PLATFORM_ADMIN_REQUIRED_MESSAGE);
  }
  return authUser;
}

/**
 * Prove the caller is an operator and record what they are about to read or
 * do. A request whose audit row cannot be written is refused.
 */
async function auditedPlatformAdmin(
  request: Request,
  env: Env,
  action: AdminAuditAction,
  target?: { kind: string; id: string },
): Promise<Awaited<ReturnType<typeof requireAuth>>> {
  const authUser = await requirePlatformAdmin(request, env);
  await recordAdminAudit(env, {
    actorUserId: authUser.id,
    ...(authUser.email ? { actorEmail: authUser.email } : {}),
    action,
    ...(target ? { targetKind: target.kind, targetId: target.id } : {}),
  });
  return authUser;
}

/**
 * An audited operator read: authority is proven first, then the audit row is
 * written while the read runs. The result is returned only once its audit row
 * is written; a read whose row could not be written is refused.
 */
async function auditedPlatformAdminRead<T>(
  request: Request,
  env: Env,
  action: AdminAuditAction,
  target: { kind: string; id: string } | undefined,
  read: (authUser: Awaited<ReturnType<typeof requireAuth>>) => Promise<T>,
): Promise<T> {
  const authUser = await requirePlatformAdmin(request, env);
  const [, result] = await Promise.all([
    recordAdminAudit(env, {
      actorUserId: authUser.id,
      ...(authUser.email ? { actorEmail: authUser.email } : {}),
      action,
      ...(target ? { targetKind: target.kind, targetId: target.id } : {}),
    }),
    read(authUser),
  ]);
  return result;
}

async function requirePartitionOperator(request: Request, env: Env): Promise<void> {
  if (await operatorTokenAuthorizes(request, env)) return;
  await requirePlatformAdmin(request, env);
}

export function registerIndexRoutesAdmin(app: Hono<{ Bindings: Env }>): void {
  /* The one-time handover to per-Channel coordination: wake every Channel
     with open launch work, due now or later, so each keeps its own alarm.
     Idempotent. Pass the returned `next` back until it is null. */
  app.post("/api/admin/agent-launch/handover", (c) => jsonErrors(c, async () => {
    await requirePartitionOperator(c.req.raw, c.env);
    const input = await c.req.json().catch(() => ({})) as { next?: { shard?: unknown; after?: unknown } | null };
    const cursor = input.next && Number.isSafeInteger(input.next.shard) && typeof input.next.after === "string"
      ? { shard: Number(input.next.shard), after: input.next.after } : undefined;
    const page = await new RelayPostgresAgentLaunchCoordinatorService(c.env).channelsWithWorkPage(cursor);
    const woken = await Promise.allSettled(page.channels.map(channel =>
      wakeAgentLaunchChannel(c.env.RELAY_POSTGRES_AGENT_LAUNCH_CHANNEL, channel)));
    const failed = woken.filter(result => result.status === "rejected" || !result.value.ok).length;
    // A failed page is retried with the same cursor.
    return c.json({ channels: page.channels.length, failed, next: failed ? cursor ?? { shard: 0, after: "" } : page.next },
      failed ? 503 : 200);
  }));

  app.post("/api/admin/channel-family-partitions/:channelId/repair-agent-senders", (c) => jsonErrors(c, async () => {
    const channelId = c.req.param("channelId");
    const authUser = await auditedPlatformAdmin(c.req.raw, c.env, "agent-senders.repair",
      { kind: "channel", id: channelId });
    const body = await c.req.json<Record<string, unknown>>();
    return channelMessageResponse(() => repairAgentSenderSnapshots(c.env, {
      ...body,
      channelId,
      principal: { kind: "user", id: authUser.id },
    }));
  }));

  app.get(ADMIN_OVERVIEW_HUB_ROUTE, (c) => jsonErrors(c, async () => {
    const input = {
      now: new Date().toISOString(),
      spaceLimit: adminOverviewRowLimit(c.req.query("spaceLimit")),
      userLimit: adminOverviewUserLimit(c.req.query("userLimit")),
      activityDays: adminOverviewActivityDays(c.req.query("activityDays")),
    };
    const [overview, directory] = await auditedPlatformAdminRead(c.req.raw, c.env, "overview.read", undefined,
      () => Promise.all([
        readPostgresAdminOverview(c.env, input),
        authDirectoryAdminUsers(c.env, input.now, input.userLimit).catch(() => null),
      ]));
    if (!overview) {
      return c.json({ error: "Platform overview is unavailable" }, 502);
    }

    return c.json(
      { overview: withSignups(await withDirectoryUsers(overview, c.env, directory)) },
      200,
      { "cache-control": "private, no-store" },
    );
  }));

  app.get(ADMIN_USER_DETAIL_HUB_ROUTE, (c) => jsonErrors(c, async () => {
    const userId = c.req.param("userId");
    const now = new Date().toISOString();
    const [identity, shards] = await auditedPlatformAdminRead(c.req.raw, c.env, "user.read",
      { kind: "user", id: userId }, () => Promise.all([
        authDirectoryAdminUser(c.env, userId, now),
        readPostgresAdminUserDetail(c.env, userId, now),
      ]));
    if (!identity && shards.spaces.length === 0 && shards.machines.length === 0) {
      return c.json({ error: "User not found" }, 404);
    }
    const detail: AdminUserDetail = {
      generatedAt: now,
      user: {
        ...(identity?.user ?? { userId, agentRegistrations: 0, machines: 0, messages: 0, spaces: 0, ownedSpaces: 0 }),
        spaces: shards.spaces.length,
        ownedSpaces: shards.spaces.filter((space) => space.role === "owner").length,
        agentRegistrations: shards.agents.length,
        machines: shards.machines.length,
        messages: shards.messages.total,
        ...(shards.messages.lastMessageAt ? { lastMessageAt: shards.messages.lastMessageAt } : {}),
      },
      sessions: identity?.sessions ?? [],
      ...shards,
    };
    return c.json({ detail }, 200, { "cache-control": "private, no-store" });
  }));

  app.get(ADMIN_USER_DELETION_HUB_ROUTE, (c) => jsonErrors(c, async () => {
    const userId = c.req.param("userId");
    const preview = await auditedPlatformAdminRead(c.req.raw, c.env, "user.read",
      { kind: "user", id: userId }, (authUser) => previewAdminUserDeletion(c.env, {
        actorUserId: authUser.id,
        targetUserId: userId,
        isTargetPlatformAdmin: (target) => platformAdminForRequest({ id: target.id, email: target.email ?? "" }, c.env),
      }));
    if (!preview) return c.json({ error: "User not found" }, 404);
    return c.json({ preview }, 200, { "cache-control": "private, no-store" });
  }));

  app.post(ADMIN_USER_DELETE_HUB_ROUTE, (c) => jsonErrors(c, async () => {
    const userId = c.req.param("userId");
    const authUser = await auditedPlatformAdmin(c.req.raw, c.env, "user.delete",
      { kind: "user", id: userId });
    const body = await readAccountDeletionInput(c.req.raw);
    const result = await executeAdminUserDeletion(c.env, {
      actorUserId: authUser.id,
      targetUserId: userId,
      email: typeof body.email === "string" ? body.email : "",
      confirmation: body.confirmation,
      acknowledge: body.acknowledge === true,
      isTargetPlatformAdmin: (target) => platformAdminForRequest({ id: target.id, email: target.email ?? "" }, c.env),
      waitUntil: (work) => c.executionCtx.waitUntil(work),
    });
    return c.json({ result }, result.deleted ? 200 : 202, { "cache-control": "private, no-store" });
  }));

  app.get(ADMIN_SPACE_DETAIL_HUB_ROUTE, (c) => jsonErrors(c, async () => {
    const spaceId = c.req.param("spaceId");
    const detail = await auditedPlatformAdminRead(c.req.raw, c.env, "space.read", { kind: "space", id: spaceId },
      () => readPostgresAdminSpaceDetail(c.env, spaceId, new Date().toISOString()));
    if (!detail) return c.json({ error: "Space not found" }, 404);
    if (!detail.space.ownerEmail) {
      const ownerEmail = (await directoryEmails([detail.space.ownerUserId], c.env)).get(detail.space.ownerUserId);
      if (ownerEmail) detail.space.ownerEmail = ownerEmail;
    }
    return c.json({ detail }, 200, { "cache-control": "private, no-store" });
  }));

  app.get(ADMIN_OPERATIONS_HUB_ROUTE, (c) => jsonErrors(c, async () => {
    const operations = await auditedPlatformAdminRead(c.req.raw, c.env, "operations.read", undefined,
      () => readPostgresAdminOperations(c.env, new Date().toISOString()));
    return c.json({ operations }, 200, { "cache-control": "private, no-store" });
  }));

  app.get(ADMIN_AUDIT_HUB_ROUTE, (c) => jsonErrors(c, async () => {
    // The trail shows its own read, so its row is written before it is listed.
    await auditedPlatformAdmin(c.req.raw, c.env, "audit.read");
    const events = await listAdminAudit(c.env, adminAuditLimit(c.req.query("limit")));
    return c.json({ events }, 200, { "cache-control": "private, no-store" });
  }));

  app.post(ADMIN_HUMAN_HANDLE_BACKFILL_HUB_ROUTE, (c) => jsonErrors(c, async () => {
    await auditedPlatformAdmin(c.req.raw, c.env, "handles.backfill");
    const report = await backfillHumanHandles(
      c.env,
      adminHandleBackfillLimit(c.req.query("limit")),
    );
    return c.json({ report }, 200, { "cache-control": "private, no-store" });
  }));
}

async function withDirectoryLabels(
  overview: AdminPlatformOverview,
  env: Env,
): Promise<AdminPlatformOverview> {
  const missing = new Set<string>();
  for (const space of overview.spaces) {
    if (!space.ownerEmail && space.ownerUserId) missing.add(space.ownerUserId);
  }
  for (const user of overview.users) {
    if (!user.email && user.userId) missing.add(user.userId);
  }
  if (missing.size === 0) return overview;

  const emails = await directoryEmails([...missing].slice(0, MAX_DIRECTORY_LOOKUPS), env);
  if (emails.size === 0) return overview;

  return {
    ...overview,
    spaces: overview.spaces.map((space) => space.ownerEmail
      ? space
      : { ...space, ownerEmail: emails.get(space.ownerUserId) }),
    users: overview.users.map((user) => user.email
      ? user
      : { ...user, email: emails.get(user.userId) }),
  };
}

async function withDirectoryUsers(
  overview: AdminPlatformOverview,
  env: Env,
  directory: AuthDirectoryAdminUsers | null,
): Promise<AdminPlatformOverview> {
  if (!directory ||
      (directory.access.registeredUsers === 0 && overview.totals.users > 0)) {
    return withDirectoryLabels(overview, env);
  }

  const productUsers = new Map(overview.users.map((user) => [user.userId, user]));
  const registeredUsers = directory.users.map((user) => {
    const product = productUsers.get(user.userId);
    productUsers.delete(user.userId);
    return {
      ...user,
      spaces: product?.spaces ?? 0,
      ownedSpaces: product?.ownedSpaces ?? 0,
      agentRegistrations: product?.agentRegistrations ?? 0,
      machines: product?.machines ?? 0,
      messages: product?.messages ?? 0,
      ...(product?.firstSeenAt ? { firstSeenAt: product.firstSeenAt } : {}),
      ...(product?.lastMessageAt ? { lastMessageAt: product.lastMessageAt } : {}),
      ...(product?.activeDays ? { activeDays: product.activeDays } : {}),
    };
  });
  return {
    ...overview,
    totals: { ...overview.totals, users: directory.access.registeredUsers },
    users: [...registeredUsers, ...productUsers.values()],
    userAccess: directory.access,
    truncated: {
      ...overview.truncated,
      users: directory.access.registeredUsers > registeredUsers.length,
    },
  };
}

async function directoryEmails(userIds: string[], env: Env): Promise<Map<string, string>> {
  try {
    return await authDirectoryEmails(env, userIds);
  } catch {
    // A directory that is absent or mid-migration must not fail the operator
    // read; the overview still carries every id-keyed metric.
    return new Map();
  }
}
