import { spaceAgentRunChannelCreateAllowed, spaceAgentRunChannelMoveAllowed } from "@xmatrix/core-mbt";
import { ControlError, PostgresAgentChannelAccessRepository } from "@xmatrix/db";
import {
  CHANNEL_CONTROL_CONTRACT,
  CHANNEL_CREATE_KEY_HEADER,
  HUB_ROUTES,
  channelCreateId,
  sha256Hex,
  type ChannelAttentionSummary,
  type ChannelFreshInkReadState,
} from "@xmatrix/protocol";
import type { Context, Hono } from "hono";
import { agentRunCreatedByMetadata, agentRunDelegationDenied } from "./agent-run-channel-delegation";
import { channelCatalogTimeoutResponse, createChannelCatalogDeadline, isChannelCatalogTimeoutError } from "./channel-catalog-deadline";
import { createChannelCatalogReadMetrics, recordChannelCatalogObservation, type ChannelCatalogOutcome } from "./channel-catalog-observability";
import { registerChannelCatalogPagingRoutes } from "./channel-catalog-paging-routes";
import { channelCatalogPrincipal, readChannelCatalogForPrincipal, readChannelForPrincipal } from "./channel-catalog-read";
import { readSyncedChannelCatalogForUser } from "./channel-catalog-sync";
import {
  createChannelCollaboratorReconcilePort,
  reconcileChannelCollaboratorAction,
  reconcileChannelCollaborators,
  type CollaboratorDirectAction,
} from "./channel-collaborators-reconcile";
import { readChannelLaunchContextForCaller } from "./channel-launch-context-read";
import {
  acknowledgeChannelMessage,
  channelMessageAnnotations,
  channelMessageCommand,
  channelMessageHistory,
  channelMessageResponse,
  channelMessageResult,
  publishChannelMemberRead,
} from "./channel-messages";
import { openChannelBootstrap, readBatchTailPageSummaries } from "./channel-open-bundle";
import { createChannelOpenPhaseMetrics, recordChannelOpenObservation } from "./channel-open-observability";
import { beginLiveHumanPresenceRead, channelWithLiveHumanPresence, committedChannelWithLiveHumanPresence } from "./channel-response-human-presence";
import { crossSpaceRetryOwner, retryDeniedAgentReadAcrossSpaces } from "./cross-space-read";
import { registerAgentLaunchRoutes } from "./index-routes-agent-launch";
import { registerChannelDocumentRoutes } from "./index-routes-channel-document";
import { registerChannelMessageRoutes } from "./index-routes-channel-messages";
import { registerChannelMetadataRoutes } from "./index-routes-channel-metadata.js";
import { registerMessageReceiptRoutes } from "./index-routes-message-receipt";
import { registerObservabilityMemoryRoutes } from "./index-routes-observability-memory";
import { registerRelayStorageRoutes } from "./index-routes-relay-storage";
import { registerSummonDecisionRoutes } from "./index-routes-summon-decision";
import {
  actorUserId,
  getRelayRuntime,
  hasMeaningfulProductField,
  jsonErrors,
  privateResponse,
  productCommandId,
  requireAuth,
  requireHumanAuth,
  requireMachineDaemonAuth,
  requireSignedAuthWithRevocation,
} from "./index-shared";
import { serializedAgentsFromPresence } from "./live-agent-instance-read";
import { authorizeMachineDaemonAgentRun } from "./machine-daemon-agent-run-authorization";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import { controlErrorResponse } from "./postgres-authority-http";
import { postgresBatchChannelHistoryTails } from "./postgres-message-authority";
import { stopAgentRunLeavingChannel } from "./product-agent-intervention-authority-adapter";
import { relayRuntimeCellNamed, relayRuntimeOwnerCellName } from "./relay-authority-locator";
import { scheduleAgentRunAttention } from "./runtime-transport/agent-attention";
import { PUBLIC_DOMAIN_SOCKET_PATHS, routeDomainSocket } from "./runtime-transport/domain-socket-route";
import { channelCatalogJsonResponse, loadLiveHumanPresenceFromRuntime } from "./runtime-transport/human-presence-fanout";
import { RELAY_RUNTIME_CELL_HEADER } from "./runtime-transport/runtime-cell-locator";
import { spaceInviteAuthorityScope } from "./space-invite-token";
import {
  acceptSpaceInvite,
  changeMembership,
  configureChannel,
  createChannel,
  getChannel,
  getSpaceInvite,
  listSpaces,
  readVisibleLiveAgentPresence,
} from "./spaces";
import type { Env } from "./types";
import {
  readChannelViewPreference,
  readLocalePreference,
  updateChannelViewPreference,
  updateLocalePreference,
} from "./user-preference-postgres-authority";

const CHANNEL_HIERARCHY_RETIRED = {
  error: "Channels no longer nest or archive. Organize work on a page, and move a conversation between Spaces with a transfer proposal.",
  code: "channel_hierarchy_retired",
};
const ANNOTATION_API_HUMAN_ONLY = { error: "Agent runs cannot call the generic annotation API", code: "forbidden" };
const CHANNEL_VIEW_PREFERENCE_HUMAN_ONLY = { error: "channel view preferences are personal to a Human user" };
const NO_STORE = { "cache-control": "private, no-store" };

type ChannelAgentContext = Context<{ Bindings: Env }>;
type SignedAuth = Awaited<ReturnType<typeof requireSignedAuthWithRevocation>>;

function err(c: ChannelAgentContext, error: string, status: 400 | 403 | 404 | 410 | 502 = 400, code?: string) {
  return c.json({ error, ...(code ? { code } : {}) }, status);
}

function serverTimingHeaders(startedAt: number) {
  return { ...NO_STORE, "server-timing": `hub;dur=${(performance.now() - startedAt).toFixed(1)}` };
}

function humanOnlyRoute(
  app: Hono<{ Bindings: Env }>,
  method: "get" | "post" | "patch" | "delete",
  path: string,
  refusal: Record<string, string>,
  handler: (c: ChannelAgentContext, authUser: Awaited<ReturnType<typeof requireAuth>>) => Promise<Response>,
) {
  app[method](path, (c) => jsonErrors(c, async () => {
    const authUser = await requireAuth(c.req.raw, c.env);
    return authUser.agentRun ? c.json(refusal, 403) : handler(c, authUser);
  }));
}

async function requiredTextBody(c: ChannelAgentContext, missing: string): Promise<string | Response> {
  const body = await c.req.text();
  return body.trim() ? body : c.json({ error: missing }, 400);
}

async function inviteTokenHash(c: ChannelAgentContext): Promise<string | null> {
  const token = c.req.param("token")!;
  return spaceInviteAuthorityScope(token) ? sha256Hex(token) : null;
}

function parseIsoTimestamp(value: unknown): string | null {
  if (typeof value !== "string" || !Number.isFinite(Date.parse(value))) return null;
  return new Date(Date.parse(value)).toISOString();
}

function plainObject(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;
}

async function refuseAfterRevocation(c: ChannelAgentContext, auth: SignedAuth, error: string): Promise<Response> {
  await auth.assertNotRevoked();
  return c.json({ error }, 400);
}

function optionalBoundedInt(value: unknown, min: number, max?: number): number | undefined | null {
  if (value === undefined) return undefined;
  const n = Number(value);
  return Number.isSafeInteger(n) && n >= min && (max === undefined || n <= max) ? n : null;
}

export function registerIndexRoutesChannelAgent(app: Hono<{ Bindings: Env }>): void {
  registerAgentLaunchRoutes(app);
  registerMessageReceiptRoutes(app);
  registerSummonDecisionRoutes(app);
  registerChannelCatalogPagingRoutes(app);
  registerRelayStorageRoutes(app);
  registerChannelMessageRoutes(app);
  registerChannelDocumentRoutes(app);
  registerObservabilityMemoryRoutes(app);

  app.post("/api/channels/:channelId/collaborators/reconcile", (c) => jsonErrors(c, async () => {
    const channelId = c.req.param("channelId");
    const authUser = await requireAuth(c.req.raw, c.env);
    const denied = authUser.agentRun ? await agentRunDelegationDenied(c.env, authUser.agentRun, [channelId]) : null;
    if (denied) return denied;
    const body = (await c.req.json().catch(() => null)) as { declaration?: unknown; action?: unknown; requestId?: unknown } | null;
    const requestId = typeof body?.requestId === "string" && body.requestId.trim() && body.requestId.length <= 128
      ? body.requestId.trim() : crypto.randomUUID();
    const port = createChannelCollaboratorReconcilePort({
      env: c.env, channelId, actorUserId: actorUserId(authUser), requestId,
      ...(authUser.agentRun?.instanceId ? { callerInstanceId: authUser.agentRun.instanceId } : {}),
    });
    if (body && typeof body.declaration === "string") {
      const result = await reconcileChannelCollaborators({
        declaration: body.declaration, port,
        selfInstanceId: authUser.agentRun?.channelId === channelId ? authUser.agentRun.instanceId : undefined,
      });
      return c.json(result.body, result.status, NO_STORE);
    }
    const rawAction = plainObject(body?.action);
    if (rawAction) {
      if (authUser.agentRun) {
        return c.json({
          ok: false, applied: [],
          error: "Agent runs must reconcile collaborators declaratively via `declaration`, never imperative action verbs.",
          code: CHANNEL_CONTROL_CONTRACT.singleMessageWriteBoundary.rejectionCode,
        }, 403, NO_STORE);
      }
      const { kind } = rawAction;
      if (kind === "stop_all" || (
        (kind === "stop" || kind === "interrupt" || kind === "reborn" || kind === "handoff" || kind === "reconfigure")
        && typeof rawAction.target === "string"
      )) {
        const result = await reconcileChannelCollaboratorAction({ action: rawAction as unknown as CollaboratorDirectAction, port });
        return c.json(result.body, result.status, NO_STORE);
      }
      return c.json({ ok: false, applied: [], error: "Invalid collaborator action payload" }, 400, NO_STORE);
    }
    return c.json({ ok: false, applied: [], error: "declaration text or action object is required" }, 400, NO_STORE);
  }));

  app.get("/api/space-invites/:token", (c) => jsonErrors(c, async () => {
    const tokenHash = await inviteTokenHash(c);
    return tokenHash ? c.json(await getSpaceInvite(c.env, tokenHash)) : err(c, "Space invite token is invalid", 404);
  }));

  app.post("/api/space-invites/:token/accept", (c) => jsonErrors(c, async () => {
    const authUser = await requireAuth(c.req.raw, c.env);
    const tokenHash = await inviteTokenHash(c);
    if (!tokenHash) return err(c, "Space invite token is invalid", 404);
    return c.json(await acceptSpaceInvite(c.env, {
      commandId: productCommandId(c.req.raw, "accept-space-invite", `${authUser.id}:${tokenHash}`),
      tokenHash, actorUserId: authUser.id,
      ...(authUser.email ? { email: authUser.email } : {}),
      ...(authUser.name ? { name: authUser.name } : {}),
      ...(authUser.avatarUrl ? { avatarUrl: authUser.avatarUrl } : {}),
    }));
  }));

  app.post(HUB_ROUTES.machine_daemon_agent_run_token, (c) => jsonErrors(c, async () => {
    const principal = await requireMachineDaemonAuth(c.req.raw, c.env);
    const body = (await c.req.json().catch(() => ({}))) as {
      runId?: string; executionKey?: string; agentId?: string; spaceId?: string; channelId?: string; instanceId?: string;
    };
    const authorized = await authorizeMachineDaemonAgentRun(c.env, principal, body);
    return authorized instanceof Response ? authorized : c.json(authorized);
  }));

  app.get(HUB_ROUTES.agent_instances, (c) => jsonErrors(c, async () => {
    const principal = channelCatalogPrincipal(await requireAuth(c.req.raw, c.env));
    try {
      const spaceIds = principal.kind === "agent"
        ? (principal.spaceId ? [principal.spaceId] : [])
        : (await listSpaces(c.env, principal)).flatMap((s) => (typeof s.id === "string" && s.id.trim() ? [s.id] : []));
      const presence = await readVisibleLiveAgentPresence(c.env, principal, spaceIds);
      return c.json({ instances: serializedAgentsFromPresence(presence) }, 200, NO_STORE);
    } catch (error) {
      return controlErrorResponse(error);
    }
  }));

  app.get("/api/spaces/:spaceId/locale-preference", (c) => jsonErrors(c, async () => {
    const authUser = await requireAuth(c.req.raw, c.env);
    return c.json(await readLocalePreference(c.env, {
      spaceId: c.req.param("spaceId"), userId: authUser.agentRun?.ownerUserId || authUser.id,
    }), 200, NO_STORE);
  }));
  app.patch("/api/spaces/:spaceId/locale-preference", (c) => jsonErrors(c, async () => {
    const authUser = await requireAuth(c.req.raw, c.env);
    const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || Object.keys(body).some((k) => k !== "expectedVersion" && k !== "displayLocale" && k !== "editingLocale")
      || !Number.isSafeInteger(body.expectedVersion)
      || (body.displayLocale !== undefined && body.displayLocale !== null && typeof body.displayLocale !== "string")
      || (body.editingLocale !== undefined && body.editingLocale !== null && typeof body.editingLocale !== "string")) {
      return c.json({ error: "A version and one or more locale preferences are required" }, 400);
    }
    if (body.displayLocale === undefined && body.editingLocale === undefined) {
      return c.json({ error: "One or more locale preferences are required" }, 400);
    }
    return c.json(await updateLocalePreference(c.env, {
      spaceId: c.req.param("spaceId"), userId: authUser.agentRun?.ownerUserId || authUser.id,
      update: {
        commandId: productCommandId(c.req.raw, "domain"), at: new Date().toISOString(), expectedVersion: Number(body.expectedVersion),
        ...(body.displayLocale === undefined ? {} : { displayLocale: body.displayLocale as string | null }),
        ...(body.editingLocale === undefined ? {} : { editingLocale: body.editingLocale as string | null }),
      },
    }));
  }));

  humanOnlyRoute(app, "get", "/api/spaces/:spaceId/channel-view-preference", CHANNEL_VIEW_PREFERENCE_HUMAN_ONLY, async (c, authUser) =>
    c.json(await readChannelViewPreference(c.env, { spaceId: c.req.param("spaceId")!, userId: authUser.id }), 200, NO_STORE),
  );
  humanOnlyRoute(app, "patch", "/api/spaces/:spaceId/channel-view-preference", CHANNEL_VIEW_PREFERENCE_HUMAN_ONLY, async (c, authUser) => {
    const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || Object.keys(body).some((k) => k !== "expectedVersion" && k !== "followUpReviewSchedule" && k !== "pinnedChannelIds")
      || !Number.isSafeInteger(body.expectedVersion)
      || (body.followUpReviewSchedule !== undefined && typeof body.followUpReviewSchedule !== "string")
      || (body.pinnedChannelIds !== undefined && !Array.isArray(body.pinnedChannelIds))
      || (body.followUpReviewSchedule === undefined && body.pinnedChannelIds === undefined)) {
      return c.json({ error: "A version and one or more channel view preferences are required" }, 400);
    }
    return c.json(await updateChannelViewPreference(c.env, {
      spaceId: c.req.param("spaceId")!, userId: authUser.id,
      update: {
        commandId: productCommandId(c.req.raw, "domain"), at: new Date().toISOString(), expectedVersion: Number(body.expectedVersion),
        ...(body.followUpReviewSchedule === undefined ? {} : {
          followUpReviewSchedule: body.followUpReviewSchedule as "off" | "daily" | "weekdays" | "weekly",
        }),
        ...(body.pinnedChannelIds === undefined ? {} : { pinnedChannelIds: body.pinnedChannelIds as string[] }),
      },
    }));
  });

  app.get(HUB_ROUTES.channels, (c) => jsonErrors(c, async () => {
    const authUser = await requireAuth(c.req.raw, c.env);
    const spaceId = c.req.query("spaceId");
    const familyOfChannelId = c.req.query("familyOfChannelId")?.trim() || undefined;
    const find = (c.req.query("find") ?? "").split(/\s+/u).filter(Boolean);
    if (find.length > 20 || find.some((word) => word.length > 200)) {
      return c.json({ error: "find holds too many or too long words" }, 400);
    }
    const observationStartedAt = Date.now();
    const metrics = createChannelCatalogReadMetrics();
    const deadline = createChannelCatalogDeadline({ onTimeout: (boundary) => { metrics.timeoutBoundary = boundary; } });
    let observationOutcome: ChannelCatalogOutcome = "server_error";
    let observedChannelCount = 0;
    const principal = channelCatalogPrincipal(authUser);
    const presenceStartedAt = Date.now();
    const presencePromise = loadLiveHumanPresenceFromRuntime(getRelayRuntime(c.env), c.req.url)
      .finally(() => { metrics.runtimePresenceWallMs += Date.now() - presenceStartedAt; });
    try {
      const readCatalog = (reader: typeof principal | { kind: "user"; id: string }, readerSpaceId = spaceId) =>
        familyOfChannelId
          ? readChannelForPrincipal(c.env, reader, familyOfChannelId, readerSpaceId, metrics, deadline)
          : reader.kind === "user" && !readerSpaceId && find.length === 0
            ? readSyncedChannelCatalogForUser(c.env, reader, c.req.query("catalogSyncToken"), metrics, deadline)
            : readChannelCatalogForPrincipal(c.env, reader, readerSpaceId, metrics, deadline, find);
      let catalog = await readCatalog(principal);
      if (!catalog.ok && authUser.agentRun && (familyOfChannelId || spaceId)) {
        const granted = familyOfChannelId
          ? await crossSpaceRetryOwner(c.env, authUser.agentRun, { channelId: familyOfChannelId }, catalog.response, "messages", true)
          : await crossSpaceRetryOwner(c.env, authUser.agentRun, { spaceId: spaceId! }, catalog.response);
        catalog = granted instanceof Response ? { ok: false, response: granted } : await readCatalog(granted.owner, granted.spaceId);
      }
      if (!catalog.ok) {
        observationOutcome = catalog.response.status >= 500 ? "server_error" : "client_error";
        void presencePromise.catch(() => undefined);
        return catalog.response;
      }
      const liveHumanSessions = await deadline.wait("runtime_presence", presencePromise);
      observedChannelCount = catalog.channels.length;
      observationOutcome = "ok";
      return channelCatalogJsonResponse({
        channels: catalog.channels, liveHumanSessions, openChannelHumanMemberIdsBySpace: catalog.openChannelHumanMemberIdsBySpace,
        ...(catalog.projectionCacheManifest ? { projectionCacheManifest: catalog.projectionCacheManifest } : {}),
        ...(catalog.catalogSync ? { catalogSync: catalog.catalogSync } : {}),
        ...(catalog.attentionSnapshot ? { attentionSnapshot: catalog.attentionSnapshot } : {}),
      });
    } catch (error) {
      if (isChannelCatalogTimeoutError(error)) {
        observationOutcome = "server_error";
        void presencePromise.catch(() => undefined);
        return channelCatalogTimeoutResponse(error);
      }
      throw error;
    } finally {
      recordChannelCatalogObservation(c.env, {
        outcome: observationOutcome, totalWallMs: Date.now() - observationStartedAt, channelCount: observedChannelCount, metrics,
      });
    }
  }));

  app.post(HUB_ROUTES.channels, (c) => jsonErrors(c, async () => {
    const authUser = await requireAuth(c.req.raw, c.env);
    const run = authUser.agentRun;
    const actingUserId = run ? run.ownerUserId : authUser.id;
    const bodyText = await requiredTextBody(c, "Channel create body is required");
    if (bodyText instanceof Response) return bodyText;
    let parsed: unknown;
    try { parsed = JSON.parse(bodyText); }
    catch { return err(c, "Channel create body must be valid JSON"); }
    const body = plainObject(parsed);
    if (!body) return err(c, "Channel create body must be a JSON object");
    const requestedMetadata = plainObject(body.metadata);
    if (Object.prototype.hasOwnProperty.call(body, "summary")
        || (requestedMetadata && Object.prototype.hasOwnProperty.call(requestedMetadata, "summary"))) {
      return err(c, "Channel Summary is maintained by xMatrix", 403, "channel_summary_ai_managed");
    }
    let spaceId = typeof body.spaceId === "string" ? body.spaceId.trim() : "";
    if (run) {
      if (!spaceAgentRunChannelCreateAllowed({ requestedSpaceId: spaceId, runSpaceId: run.spaceId })) {
        return err(c, "An Agent Run creates Channels only in its own Space", 403, "agent_run_space_mismatch");
      }
      spaceId = run.spaceId;
    }
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!spaceId || !name) return err(c, "spaceId and name are required");
    const unsupported = ["members", "senderAgentId", "senderAgentName", "senderAgentInstanceId", "senderRunId", "senderExecutionKey"]
      .filter((field) => hasMeaningfulProductField(body, field));
    if (unsupported.length > 0) {
      return err(c, `Legacy channel creation fields retired at Authority cutover: ${unsupported.join(", ")}`, 410, "legacy_channel_fields_retired");
    }
    const mode = body.mode === undefined ? "open" : body.mode;
    if (mode !== "open" && mode !== "closed") return err(c, "channel mode must be open or closed");
    if (Array.isArray(body.access) && body.access.some((entry) => typeof entry === "string" && entry.trim())) {
      return err(c, "Channel access is granted after the Channel is created");
    }
    const metadata: Record<string, unknown> = {
      ...requestedMetadata,
      ...(typeof body.topic === "string" && body.topic.trim() ? { topic: body.topic.trim() } : {}),
      ...(run ? agentRunCreatedByMetadata(run) : {}),
    };
    if (body.parentChannelId !== undefined || metadata.kind === "thread") return c.json(CHANNEL_HIERARCHY_RETIRED, 410);
    if (run) {
      const denied = await agentRunDelegationDenied(c.env, run, []);
      if (denied) return denied;
    }
    const requestKey = c.req.header(CHANNEL_CREATE_KEY_HEADER)?.trim() || c.req.header("x-request-id")?.trim();
    const channelId = requestKey ? await channelCreateId(actingUserId, requestKey) : crypto.randomUUID();
    const sessions = beginLiveHumanPresenceRead(c.env, c.req.url);
    const created = await createChannel(c.env, {
      commandId: productCommandId(c.req.raw, "create-channel", channelId),
      channelId, spaceId, name, mode, metadata, principal: { kind: "user", id: actingUserId },
      ...(run?.instanceId && mode === "closed" ? { creatorAgentInstanceId: run.instanceId } : {}),
    }, {
      scheduleBackground: (task) => { try { c.executionCtx.waitUntil(task); } catch { void task; } },
    });
    if (created.channel && typeof created.channel === "object") {
      const committedId = (created.channel as { id?: unknown }).id;
      return c.json({
        channel: await committedChannelWithLiveHumanPresence({
          env: c.env, channelId: typeof committedId === "string" && committedId ? committedId : channelId,
          principal: { kind: "user", id: actingUserId }, committed: created.channel, sessions,
        }),
        created: created.reused !== true,
      });
    }
    return c.json({ error: "Channel authority returned no committed Channel", code: "channel_create_result_invalid" }, 502);
  }));

  const parseHumanChannelPost = async (c: ChannelAgentContext) => {
    const startedAt = performance.now();
    const auth = await requireSignedAuthWithRevocation(c.req.raw, c.env);
    return { startedAt, auth, authUser: requireHumanAuth(auth.user), body: (await c.req.json().catch(() => null)) as Record<string, unknown> | null };
  };

  registerChannelMetadataRoutes(app);

  app.post("/api/channels/open", (c) => jsonErrors(c, async () => {
    const { startedAt, auth, authUser, body } = await parseHumanChannelPost(c);
    const channelId = typeof body?.channelId === "string" ? body.channelId.trim() : "";
    if (!channelId || channelId.length > 180) return refuseAfterRevocation(c, auth, "channelId is required");
    const historyLimit = optionalBoundedInt(body?.historyLimit, 1, 50);
    if (historyLimit === null) return refuseAfterRevocation(c, auth, "historyLimit must be between 1 and 50");
    const order = body?.order === undefined ? undefined : body.order === "sequence" || body.order === "position" ? body.order : null;
    if (order === null) return refuseAfterRevocation(c, auth, "order must be sequence or position");
    const afterSequence = optionalBoundedInt(body?.afterSequence, 0);
    if (afterSequence === null) return refuseAfterRevocation(c, auth, "afterSequence must be a non-negative integer");
    const ifContentRevision = optionalBoundedInt(body?.ifContentRevision, 0);
    if (ifContentRevision === null) return refuseAfterRevocation(c, auth, "ifContentRevision must be a non-negative integer");
    const beforePosition = typeof body?.beforePosition === "string" && body.beforePosition.trim() ? body.beforePosition.trim() : undefined;
    const beforeMessageId = typeof body?.beforeMessageId === "string" && body.beforeMessageId.trim() ? body.beforeMessageId.trim() : undefined;
    const metrics = createChannelOpenPhaseMetrics();
    metrics.authParseWallMs = Math.max(0, performance.now() - startedAt);
    try {
      const result = await openChannelBootstrap(c.env, {
        channelId, actorUserId: authUser.id,
        ...(historyLimit !== undefined ? { historyLimit } : {}),
        ...(order !== undefined ? { order } : {}),
        ...(afterSequence !== undefined ? { afterSequence } : {}),
        ...(ifContentRevision !== undefined ? { ifContentRevision } : {}),
        ...(beforePosition ? { beforePosition } : {}),
        ...(beforeMessageId ? { beforeMessageId } : {}),
        includeOpenBundle: body?.includeOpenBundle !== false,
        includeOutline: body?.includeOutline === true,
        metrics,
      });
      const revocationStartedAt = performance.now();
      await auth.assertNotRevoked();
      metrics.revocationWallMs = Math.max(0, performance.now() - revocationStartedAt);
      const totalWallMs = performance.now() - startedAt;
      recordChannelOpenObservation(c.env, { outcome: "ok", totalWallMs, metrics });
      return c.json(result, 200, serverTimingHeaders(startedAt));
    } catch (error) {
      const status = typeof (error as { status?: unknown })?.status === "number" ? (error as { status: number }).status : 500;
      recordChannelOpenObservation(c.env, {
        outcome: status >= 400 && status < 500 ? "client_error" : "server_error",
        totalWallMs: performance.now() - startedAt, metrics,
      });
      throw error;
    }
  }));

  app.post("/api/channels/tails", (c) => jsonErrors(c, async () => {
    const { startedAt, auth, authUser, body } = await parseHumanChannelPost(c);
    const spaceId = typeof body?.spaceId === "string" ? body.spaceId.trim() : "";
    if (!spaceId || spaceId.length > 180) return refuseAfterRevocation(c, auth, "spaceId is required");
    if (!Array.isArray(body?.channelIds) || body.channelIds.length === 0 || body.channelIds.length > 32
        || body.channelIds.some((id) => typeof id !== "string" || !id.trim() || id.length > 180)) {
      return refuseAfterRevocation(c, auth, "channelIds must contain between 1 and 32 channel ids");
    }
    const limit = optionalBoundedInt(body?.limit, 1, 40);
    if (limit === null) return refuseAfterRevocation(c, auth, "limit must be between 1 and 40");
    const result = await postgresBatchChannelHistoryTails(c.env, {
      spaceId, channelIds: body.channelIds as string[],
      ...(limit !== undefined ? { limit } : {}), principal: { kind: "user", id: authUser.id },
    });
    const pageSummaries = await readBatchTailPageSummaries(c.env, { spaceId, tails: result.tails, actorUserId: authUser.id });
    await auth.assertNotRevoked();
    return c.json(pageSummaries ? { ...result, pageSummaries } : result, 200, serverTimingHeaders(startedAt));
  }));

  app.patch("/api/channels/:channelId", (c) => jsonErrors(c, async () => {
    const authUser = await requireAuth(c.req.raw, c.env);
    const channelId = c.req.param("channelId");
    const body = await requiredTextBody(c, "Channel update body is required");
    if (body instanceof Response) return body;
    let patch: Record<string, unknown>;
    try { patch = JSON.parse(body) as Record<string, unknown>; }
    catch { return err(c, "Invalid JSON body"); }
    if (["parentChannelId", "archived", "archiveReason"].some((f) => Object.prototype.hasOwnProperty.call(patch, f))) {
      return c.json(CHANNEL_HIERARCHY_RETIRED, 410);
    }
    const run = authUser.agentRun;
    if (Object.prototype.hasOwnProperty.call(patch, "summary")) {
      return err(c, "Channel Summary is maintained by xMatrix", 403, "channel_summary_ai_managed");
    }
    if (patch.expectedRevision !== undefined && (!Number.isSafeInteger(patch.expectedRevision) || Number(patch.expectedRevision) < 0)) {
      return err(c, "expectedRevision must be a non-negative safe integer");
    }
    const actingUserId = run ? run.ownerUserId : authUser.id;
    if (run) {
      if (!spaceAgentRunChannelMoveAllowed({ isAgentRun: true, hasSpacePatch: Object.prototype.hasOwnProperty.call(patch, "spaceId") })) {
        return err(c, "An Agent Run moves Channels between Spaces by transfer proposal", 403, "agent_run_space_mismatch");
      }
      const denied = await agentRunDelegationDenied(c.env, run, [channelId]);
      if (denied) return denied;
    }
    if (Object.prototype.hasOwnProperty.call(patch, "spaceId") && typeof patch.spaceId !== "string") {
      return err(c, "Target workspace is invalid");
    }
    const sessions = beginLiveHumanPresenceRead(c.env, c.req.url);
    const result = await configureChannel(c.env, {
      commandId: productCommandId(c.req.raw, "domain"), actorUserId: actingUserId, at: new Date().toISOString(), channelId,
      ...(run ? { actorRunId: run.runId } : {}),
      ...(typeof patch.expectedRevision === "number" ? { expectedRevision: patch.expectedRevision } : {}),
      ...(typeof patch.name === "string" ? { name: patch.name } : {}),
      ...(patch.mode === "open" || patch.mode === "closed" ? { mode: patch.mode } : {}),
      ...(typeof patch.spaceId === "string" ? { spaceId: patch.spaceId } : {}),
    });
    const migratedChannels = (result as { migratedChannels?: unknown }).migratedChannels;
    return c.json({
      channel: await committedChannelWithLiveHumanPresence({
        env: c.env, channelId, principal: { kind: "user", id: actingUserId }, committed: result.channel, sessions,
      }),
      ...(Array.isArray(migratedChannels) ? { migratedChannels } : {}),
    });
  }));

  app.patch("/api/channels/:channelId/worktree", (c) => jsonErrors(c, async () => {
    const authUser = await requireAuth(c.req.raw, c.env);
    const body = await requiredTextBody(c, "Channel worktree update body is required");
    if (body instanceof Response) return body;
    const sessions = beginLiveHumanPresenceRead(c.env, c.req.url);
    const current = await getChannel(c.env, { channelId: c.req.param("channelId"), principal: { kind: "user", id: authUser.id } });
    return c.json({ channel: await channelWithLiveHumanPresence(current, sessions), ignored: true });
  }));

  app.get("/api/channels/:channelId/history", (c) => jsonErrors(c, async () => {
    const startedAt = performance.now();
    const auth = await requireSignedAuthWithRevocation(c.req.raw, c.env);
    const authUser = auth.user;
    const channelId = c.req.param("channelId");
    const principal = authUser.agentRun;
    if (c.req.query("before")) {
      await auth.assertNotRevoked();
      return c.json({ error: "Channel family history pages by sequence; use beforeSequence", code: "invalid_request" }, 400);
    }
    const input: Record<string, unknown> = {
      channelId,
      principal: principal ? { kind: "agent", id: principal.agentId, agentSpaceId: principal.spaceId } : { kind: "user", id: authUser.id },
    };
    const queryMessageId = c.req.query("messageId");
    if (queryMessageId !== undefined) input.messageId = queryMessageId;
    for (const key of ["limit", "beforeSequence", "afterSequence"] as const) {
      const value = c.req.query(key);
      if (value) input[key] = Number(value);
    }
    for (const key of ["order", "beforePosition", "beforeMessageId", "afterPosition", "afterMessageId", "senderKind"] as const) {
      const value = c.req.query(key);
      if (value) input[key] = value;
    }
    type HistoryInput = Parameters<typeof channelMessageHistory>[1];
    let parsedMessages: Array<{ messageId?: unknown }> | undefined;
    const executeHistory = async (readerInput: Record<string, unknown>) => {
      const res = await channelMessageResult(() => channelMessageHistory(c.env, readerInput as HistoryInput));
      if (!res.ok) return res.response;
      parsedMessages = Array.isArray(res.payload.messages) ? (res.payload.messages as Array<{ messageId?: unknown }>) : [];
      return Response.json(res.payload, { status: 200 });
    };
    let familyHistory = await executeHistory(input);
    if (!familyHistory.ok && principal) {
      familyHistory = await retryDeniedAgentReadAcrossSpaces(c.env, principal, { channelId }, familyHistory, (owner) =>
        executeHistory({ ...input, principal: owner }),
      );
    }
    await auth.assertNotRevoked();
    if (principal && familyHistory.ok && parsedMessages?.length) {
      const explicitAnchor = c.req.query("beforeMessageId")?.trim() || c.req.query("afterMessageId")?.trim() || "";
      const tail = parsedMessages[parsedMessages.length - 1];
      const readBlockId = explicitAnchor || (typeof tail?.messageId === "string" ? tail.messageId.trim() : "");
      if (readBlockId) {
        scheduleAgentRunAttention(c, principal, { channelId, blockId: readBlockId, verb: "reading", source: "explicit_read" });
      }
    }
    const response = privateResponse(familyHistory);
    response.headers.set("server-timing", `hub;dur=${(performance.now() - startedAt).toFixed(1)}`);
    return response;
  }));

  app.get("/api/channels/:channelId/launch-context", (c) => jsonErrors(c, async () => {
    const authUser = await requireAuth(c.req.raw, c.env);
    const result = await readChannelLaunchContextForCaller(c.env, authUser, {
      channelId: c.req.param("channelId"),
      startedForId: c.req.query("startedFor")?.trim() || undefined,
    });
    return result.ok ? Response.json(result.context, { status: 200, headers: NO_STORE }) : result.response;
  }));

  humanOnlyRoute(app, "post", "/api/channels/:channelId/annotations", ANNOTATION_API_HUMAN_ONLY, async (c, authUser) => {
    const channelId = c.req.param("channelId")!;
    const body = await requiredTextBody(c, "Annotation body is required");
    if (body instanceof Response) return body;
    let annotation: Record<string, any>;
    try { annotation = JSON.parse(body) as Record<string, any>; }
    catch { return err(c, "Annotation body must be valid JSON"); }
    if (!annotation.namespace || typeof annotation.namespace !== "string") return err(c, "namespace required");
    if (annotation.target?.kind !== "message" || typeof annotation.target?.messageId !== "string") {
      return err(c, "Channel and message-range annotations retired at Authority cutover; use a message target", 410, "legacy_annotation_target_retired");
    }
    const annotationId = typeof annotation.id === "string" && annotation.id.trim() ? annotation.id.trim() : crypto.randomUUID();
    return channelMessageResponse(() => channelMessageCommand(c.env, channelId, "message-annotation", {
      commandId: productCommandId(c.req.raw, "message-annotation", annotationId), channelId,
      messageId: annotation.target.messageId, annotationId, namespace: annotation.namespace,
      payload: Object.prototype.hasOwnProperty.call(annotation, "payload") ? annotation.payload : {},
      authorLabel: authUser.name || authUser.email, actorUserId: actorUserId(authUser), principal: { kind: "user", id: authUser.id },
    }), 201);
  });

  app.post("/api/channels/:channelId/read", (c) => jsonErrors(c, async () => {
    const authUser = await requireAuth(c.req.raw, c.env);
    const channelId = c.req.param("channelId");
    const body = (await c.req.json().catch(() => ({}))) as {
      sequence?: number; responded?: boolean; freshInkSeenAt?: unknown; freshInkSeenBlocks?: unknown;
    };
    if (body.sequence !== undefined && (!Number.isSafeInteger(body.sequence) || body.sequence < 0)) {
      return err(c, "sequence must be a non-negative safe integer");
    }
    let freshInkSeenAt: string | undefined;
    if (body.freshInkSeenAt !== undefined) {
      const parsed = parseIsoTimestamp(body.freshInkSeenAt);
      if (!parsed) return err(c, "freshInkSeenAt must be a valid ISO timestamp");
      freshInkSeenAt = parsed;
    }
    let freshInkSeenBlocks: Record<string, string> | undefined;
    if (body.freshInkSeenBlocks !== undefined) {
      const blocksObj = plainObject(body.freshInkSeenBlocks);
      if (!blocksObj) return err(c, "freshInkSeenBlocks must be an object");
      const entries = Object.entries(blocksObj);
      if (entries.length > 64) return err(c, "freshInkSeenBlocks cannot exceed 64 entries");
      freshInkSeenBlocks = {};
      for (const [blockId, rawSeenAt] of entries) {
        const key = blockId.trim();
        const parsed = parseIsoTimestamp(rawSeenAt);
        if (!key || key.length > 300 || !parsed) {
          return err(c, "freshInkSeenBlocks entries must map blockId to valid ISO timestamps");
        }
        freshInkSeenBlocks[key] = parsed;
      }
    }
    const hasFreshInkUpdate = freshInkSeenAt !== undefined || (freshInkSeenBlocks !== undefined && Object.keys(freshInkSeenBlocks).length > 0);
    const ackKey = body.responded === true
      ? `${channelId}:${authUser.id}:responded:${crypto.randomUUID()}`
      : hasFreshInkUpdate
        ? `${channelId}:${authUser.id}:fresh-ink:${crypto.randomUUID()}`
        : `${channelId}:${authUser.id}:${body.sequence ?? "tail"}`;
    const result = await channelMessageResult(() => acknowledgeChannelMessage(c.env, channelId, {
      commandId: productCommandId(c.req.raw, "acknowledge-message", ackKey),
      channelId, sequence: body.sequence, principal: { kind: "user", id: authUser.id },
      ...(body.responded === true ? { responded: true } : {}),
      ...(freshInkSeenAt !== undefined ? { freshInkSeenAt } : {}),
      ...(freshInkSeenBlocks !== undefined ? { freshInkSeenBlocks } : {}),
    }));
    if (!result.ok) return result.response;
    const ackedSequence = Number(result.payload.ackedSequence);
    const attention = plainObject(result.payload.attention) as ChannelAttentionSummary | undefined;
    const freshInkReadState = plainObject(result.payload.freshInkReadState) as ChannelFreshInkReadState | undefined;
    const notifyOthers = result.payload.advanced === true || result.payload.responded === true;
    if (notifyOthers || result.payload.freshInkUpdated === true) {
      c.executionCtx.waitUntil(publishChannelMemberRead(c.env, {
        channelId, subjectId: `user:${authUser.id}`, readSequence: ackedSequence, actorUserId: authUser.id,
        ...(attention ? { attention } : {}),
        ...(freshInkReadState ? { freshInkReadState } : {}),
        ...(!notifyOthers ? { viewerOnly: true } : {}),
      }).catch((error: unknown) => {
        console.error("Channel family member-read delivery failed", { channelId, error: error instanceof Error ? error.message : String(error) });
      }));
    }
    return c.json({ ok: true, readSequence: ackedSequence, ...(attention ? { attention } : {}), ...(freshInkReadState ? { freshInkReadState } : {}) });
  }));

  humanOnlyRoute(app, "get", "/api/channels/:channelId/annotations", ANNOTATION_API_HUMAN_ONLY, async (c, authUser) => {
    const query = {
      channelId: c.req.param("channelId")!, namespace: c.req.query("namespace"), messageId: c.req.query("messageId"),
      targetKind: c.req.query("targetKind"), afterCreatedAt: c.req.query("afterCreatedAt"),
      principal: { kind: "user" as const, id: authUser.id },
    };
    return channelMessageResponse(() => channelMessageAnnotations(c.env, query));
  });

  humanOnlyRoute(app, "delete", "/api/channels/:channelId/annotations/:annotationId", ANNOTATION_API_HUMAN_ONLY, async (c, authUser) => {
    const channelId = c.req.param("channelId")!;
    const annotationId = c.req.param("annotationId")!;
    return channelMessageResponse(() => channelMessageCommand(c.env, channelId, "message-annotation", {
      commandId: productCommandId(c.req.raw, "message-annotation", `remove:${annotationId}`), channelId,
      annotationId, action: "remove", actorUserId: authUser.id, principal: { kind: "user", id: authUser.id },
    }));
  });

  app.post("/api/channels/:channelId/join", (c) => jsonErrors(c, async () => {
    const authUser = await requireAuth(c.req.raw, c.env);
    const channelId = c.req.param("channelId");
    if (authUser.agentRun) {
      const run = authUser.agentRun;
      await new PostgresAgentChannelAccessRepository(createPostgresAuthorityDatabase(c.env, {
        applicationName: "xmatrix-agent-channel-access", statementTimeoutMs: 5_000, transactionTimeoutMs: 10_000, lockTimeoutMs: 2_000,
      })).check({
        requestId: crypto.randomUUID(), channelId, agentId: run.agentId,
        runProof: { runId: run.runId, instanceId: run.instanceId ?? "", executionKey: run.executionKey },
      });
    }
    const principal = authUser.agentRun ? { kind: "agent" as const, id: authUser.agentRun.agentId } : { kind: "user" as const, id: authUser.id };
    const sessions = beginLiveHumanPresenceRead(c.env, c.req.url);
    const current = await getChannel(c.env, { channelId, principal });
    return c.json({ ok: true, channel: await channelWithLiveHumanPresence(current, sessions) });
  }));

  app.post("/api/channels/:channelId/leave", (c) => jsonErrors(c, async () => {
    const channelId = c.req.param("channelId");
    const authUser = await requireAuth(c.req.raw, c.env);
    if (authUser.agentRun) {
      const left = await stopAgentRunLeavingChannel(c.env, authUser.agentRun, channelId);
      return c.json(left.body, left.status);
    }
    const read = await getChannel(c.env, { channelId, principal: { kind: "user", id: authUser.id } });
    if ((read.channel as Record<string, unknown>).mode === "closed") {
      await changeMembership(c.env, {
        commandId: productCommandId(c.req.raw, "domain", `channel-leave:${channelId}:${authUser.id}`),
        actorUserId: authUser.id, at: new Date().toISOString(), kind: "channel_access_remove", channelId,
        subjectKind: "user", subjectId: authUser.id,
      }).catch((error: unknown) => {
        if (!(error instanceof ControlError && error.status === 404)) throw error;
      });
    }
    return c.json({ ok: true });
  }));

  for (const connectionPath of PUBLIC_DOMAIN_SOCKET_PATHS) {
    app.get(connectionPath, async (c) => {
      if (c.req.header("Upgrade") !== "websocket") return c.text("Expected WebSocket upgrade", 426);
      const ownerCell = relayRuntimeOwnerCellName(new URL(c.req.url).searchParams.get("owner") ?? "");
      const upgrade = new Request(c.req.raw);
      upgrade.headers.delete(RELAY_RUNTIME_CELL_HEADER);
      if (ownerCell) upgrade.headers.set(RELAY_RUNTIME_CELL_HEADER, ownerCell);
      return routeDomainSocket(upgrade, connectionPath, ownerCell ? relayRuntimeCellNamed(c.env, ownerCell) : getRelayRuntime(c.env));
    });
  }
}
