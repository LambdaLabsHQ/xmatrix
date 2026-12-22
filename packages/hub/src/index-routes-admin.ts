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
import type { Hono } from "hono";
import { listAdminAudit, recordAdminAudit } from "./admin-audit";
import { operatorTokenAuthorizes } from "./admin-operator-token";
import { withSignups } from "./admin-overview-merge";
import { PLATFORM_ADMIN_REQUIRED_MESSAGE, resolvePlatformAdmin } from "./admin-platform-access";
import { executeAdminUserDeletion, previewAdminUserDeletion } from "./admin-user-deletion";
import { wakeAgentLaunchChannel } from "./agent-launch-coordinator-wake";
import {
  authDirectoryAdminUser,
  authDirectoryAdminUsers,
  authDirectoryEmails,
  type AuthDirectoryAdminUsers,
} from "./auth-authority";
import { channelMessageResponse, repairAgentSenderSnapshots } from "./channel-messages";
import { backfillHumanHandles } from "./human-handle-mint";
import { readAccountDeletionInput } from "./index-routes-account-deletion";
import { PermissionFailure, requireAuth } from "./index-shared";
import { readPostgresAdminOperations } from "./postgres-admin-operations";
import { readPostgresAdminOverview } from "./postgres-admin-overview";
import { readPostgresAdminSpaceDetail } from "./postgres-admin-space-detail";
import { readPostgresAdminUserDetail } from "./postgres-admin-user-detail";
import { RelayPostgresAgentLaunchCoordinatorService } from "./postgres-agent-launch-coordinator";
import { hubRouter, PRIVATE_NO_STORE, readJsonObject } from "./route-helpers";
import { getSpace } from "./space-reads";
import type { Env } from "./types";

const MAX_DIRECTORY_LOOKUPS = 200;

export async function platformAdminForRequest(authUser: Parameters<typeof resolvePlatformAdmin>[0], env: Env): Promise<boolean> {
  return resolvePlatformAdmin(authUser, env, (spaceId, userId) =>
    getSpace(env, { spaceId, principal: { kind: "user", id: userId } }).then(() => true, () => false));
}

async function requirePlatformAdmin(request: Request, env: Env) {
  const authUser = await requireAuth(request, env);
  if (!(await platformAdminForRequest(authUser, env))) throw new PermissionFailure(PLATFORM_ADMIN_REQUIRED_MESSAGE);
  return authUser;
}

function writeAudit(env: Env, authUser: { id: string; email?: string }, action: AdminAuditAction, target?: { kind: string; id: string }) {
  return recordAdminAudit(env, {
    actorUserId: authUser.id,
    ...(authUser.email ? { actorEmail: authUser.email } : {}),
    action,
    ...(target ? { targetKind: target.kind, targetId: target.id } : {}),
  });
}

async function auditedPlatformAdmin(request: Request, env: Env, action: AdminAuditAction, target?: { kind: string; id: string }) {
  const authUser = await requirePlatformAdmin(request, env);
  await writeAudit(env, authUser, action, target);
  return authUser;
}

async function auditedPlatformAdminRead<T>(
  request: Request,
  env: Env,
  action: AdminAuditAction,
  target: { kind: string; id: string } | undefined,
  read: (authUser: Awaited<ReturnType<typeof requireAuth>>) => Promise<T>,
): Promise<T> {
  const authUser = await requirePlatformAdmin(request, env);
  const [, result] = await Promise.all([writeAudit(env, authUser, action, target), read(authUser)]);
  return result;
}

async function directoryEmails(userIds: string[], env: Env): Promise<Map<string, string>> {
  return authDirectoryEmails(env, userIds).catch(() => new Map());
}

export function registerIndexRoutesAdmin(app: Hono<{ Bindings: Env }>): void {
  const r = hubRouter(app, { headers: PRIVATE_NO_STORE });
  const isTargetAdmin = (env: Env) => (target: { id: string; email?: string | null }) =>
    platformAdminForRequest({ id: target.id, email: target.email ?? "" }, env);

  r.post("/api/admin/agent-launch/handover", {}, async ({ c }) => {
    if (!(await operatorTokenAuthorizes(c.req.raw, c.env))) await requirePlatformAdmin(c.req.raw, c.env);
    const input = (await readJsonObject(c)) as { next?: { shard?: unknown; after?: unknown } | null };
    const cursor = input.next && Number.isSafeInteger(input.next.shard) && typeof input.next.after === "string"
      ? { shard: Number(input.next.shard), after: input.next.after } : undefined;
    const page = await new RelayPostgresAgentLaunchCoordinatorService(c.env).channelsWithWorkPage(cursor);
    const woken = await Promise.allSettled(page.channels.map((ch) =>
      wakeAgentLaunchChannel(c.env.RELAY_POSTGRES_AGENT_LAUNCH_CHANNEL, ch)));
    const failed = woken.filter((result) => result.status === "rejected" || !result.value.ok).length;
    return c.json({ channels: page.channels.length, failed, next: failed ? cursor ?? { shard: 0, after: "" } : page.next }, failed ? 503 : 200);
  });

  r.post("/api/admin/channel-family-partitions/:channelId/repair-agent-senders", {}, async ({ c }) => {
    const channelId = c.req.param("channelId");
    const authUser = await auditedPlatformAdmin(c.req.raw, c.env, "agent-senders.repair", { kind: "channel", id: channelId });
    const body = await c.req.json<Record<string, unknown>>();
    return channelMessageResponse(() => repairAgentSenderSnapshots(c.env, { ...body, channelId, principal: { kind: "user", id: authUser.id } }));
  });

  r.get(ADMIN_OVERVIEW_HUB_ROUTE, {}, async ({ c }) => {
    const input = {
      now: new Date().toISOString(),
      spaceLimit: adminOverviewRowLimit(c.req.query("spaceLimit")),
      userLimit: adminOverviewUserLimit(c.req.query("userLimit")),
      activityDays: adminOverviewActivityDays(c.req.query("activityDays")),
    };
    const [overview, directory] = await auditedPlatformAdminRead(c.req.raw, c.env, "overview.read", undefined, () =>
      Promise.all([readPostgresAdminOverview(c.env, input), authDirectoryAdminUsers(c.env, input.now, input.userLimit).catch(() => null)]));
    if (!overview) return c.json({ error: "Platform overview is unavailable" }, 502);
    return { overview: withSignups(await withDirectoryUsers(overview, c.env, directory)) };
  });

  r.get(ADMIN_USER_DETAIL_HUB_ROUTE, {}, async ({ c }) => {
    const userId = c.req.param("userId");
    const now = new Date().toISOString();
    const [identity, shards] = await auditedPlatformAdminRead(c.req.raw, c.env, "user.read", { kind: "user", id: userId }, () =>
      Promise.all([authDirectoryAdminUser(c.env, userId, now), readPostgresAdminUserDetail(c.env, userId, now)]));
    if (!identity && shards.spaces.length === 0 && shards.machines.length === 0) return c.json({ error: "User not found" }, 404);
    const detail: AdminUserDetail = {
      generatedAt: now,
      user: {
        ...(identity?.user ?? { userId, agentRegistrations: 0, machines: 0, messages: 0, spaces: 0, ownedSpaces: 0 }),
        spaces: shards.spaces.length, ownedSpaces: shards.spaces.filter((s) => s.role === "owner").length,
        agentRegistrations: shards.agents.length, machines: shards.machines.length, messages: shards.messages.total,
        ...(shards.messages.lastMessageAt ? { lastMessageAt: shards.messages.lastMessageAt } : {}),
      },
      sessions: identity?.sessions ?? [], ...shards,
    };
    return { detail };
  });

  r.get(ADMIN_USER_DELETION_HUB_ROUTE, {}, async ({ c }) => {
    const userId = c.req.param("userId");
    const preview = await auditedPlatformAdminRead(c.req.raw, c.env, "user.read", { kind: "user", id: userId }, (authUser) =>
      previewAdminUserDeletion(c.env, { actorUserId: authUser.id, targetUserId: userId, isTargetPlatformAdmin: isTargetAdmin(c.env) }));
    return preview ? { preview } : c.json({ error: "User not found" }, 404);
  });

  r.post(ADMIN_USER_DELETE_HUB_ROUTE, {}, async ({ c }) => {
    const userId = c.req.param("userId");
    const authUser = await auditedPlatformAdmin(c.req.raw, c.env, "user.delete", { kind: "user", id: userId });
    const body = await readAccountDeletionInput(c.req.raw);
    const result = await executeAdminUserDeletion(c.env, {
      actorUserId: authUser.id, targetUserId: userId, email: typeof body.email === "string" ? body.email : "",
      confirmation: body.confirmation, acknowledge: body.acknowledge === true,
      isTargetPlatformAdmin: isTargetAdmin(c.env), waitUntil: (work) => c.executionCtx.waitUntil(work),
    });
    return c.json({ result }, result.deleted ? 200 : 202, PRIVATE_NO_STORE);
  });

  r.get(ADMIN_SPACE_DETAIL_HUB_ROUTE, {}, async ({ c }) => {
    const spaceId = c.req.param("spaceId");
    const detail = await auditedPlatformAdminRead(c.req.raw, c.env, "space.read", { kind: "space", id: spaceId }, () =>
      readPostgresAdminSpaceDetail(c.env, spaceId, new Date().toISOString()));
    if (!detail) return c.json({ error: "Space not found" }, 404);
    if (!detail.space.ownerEmail) {
      const ownerEmail = (await directoryEmails([detail.space.ownerUserId], c.env)).get(detail.space.ownerUserId);
      if (ownerEmail) detail.space.ownerEmail = ownerEmail;
    }
    return { detail };
  });

  r.get(ADMIN_OPERATIONS_HUB_ROUTE, {}, async ({ c }) => ({
    operations: await auditedPlatformAdminRead(c.req.raw, c.env, "operations.read", undefined, () =>
      readPostgresAdminOperations(c.env, new Date().toISOString())),
  }));

  r.get(ADMIN_AUDIT_HUB_ROUTE, {}, async ({ c }) => {
    await auditedPlatformAdmin(c.req.raw, c.env, "audit.read");
    return { events: await listAdminAudit(c.env, adminAuditLimit(c.req.query("limit"))) };
  });

  r.post(ADMIN_HUMAN_HANDLE_BACKFILL_HUB_ROUTE, {}, async ({ c }) => {
    await auditedPlatformAdmin(c.req.raw, c.env, "handles.backfill");
    return { report: await backfillHumanHandles(c.env, adminHandleBackfillLimit(c.req.query("limit"))) };
  });
}

async function withDirectoryLabels(overview: AdminPlatformOverview, env: Env): Promise<AdminPlatformOverview> {
  const missing = new Set<string>();
  for (const space of overview.spaces) if (!space.ownerEmail && space.ownerUserId) missing.add(space.ownerUserId);
  for (const user of overview.users) if (!user.email && user.userId) missing.add(user.userId);
  if (missing.size === 0) return overview;
  const emails = await directoryEmails([...missing].slice(0, MAX_DIRECTORY_LOOKUPS), env);
  if (emails.size === 0) return overview;
  return {
    ...overview,
    spaces: overview.spaces.map((s) => (s.ownerEmail ? s : { ...s, ownerEmail: emails.get(s.ownerUserId) })),
    users: overview.users.map((u) => (u.email ? u : { ...u, email: emails.get(u.userId) })),
  };
}

async function withDirectoryUsers(overview: AdminPlatformOverview, env: Env, directory: AuthDirectoryAdminUsers | null): Promise<AdminPlatformOverview> {
  if (!directory || (directory.access.registeredUsers === 0 && overview.totals.users > 0)) return withDirectoryLabels(overview, env);
  const productUsers = new Map(overview.users.map((user) => [user.userId, user]));
  const registeredUsers = directory.users.map((user) => {
    const product = productUsers.get(user.userId);
    productUsers.delete(user.userId);
    return {
      ...user,
      spaces: product?.spaces ?? 0, ownedSpaces: product?.ownedSpaces ?? 0,
      agentRegistrations: product?.agentRegistrations ?? 0, machines: product?.machines ?? 0, messages: product?.messages ?? 0,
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
    truncated: { ...overview.truncated, users: directory.access.registeredUsers > registeredUsers.length },
  };
}
