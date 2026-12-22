import { spaceAgentRunChannelCreateAllowed, spaceAgentRunChannelMoveAllowed } from "@xmatrix/core-mbt";
import * as mbt from "#mbt/http_routes_core";
import { shieldJson, shieldText, unshieldValue } from "./mbt-json";
import { registerChannelMetadataRoutes } from "./index-routes-channel-metadata.js";
import { ControlError, PostgresAgentChannelAccessRepository } from "@xmatrix/db";
import { acceptSpaceInvite, changeMembership, configureChannel, createChannel, getChannel, getSpaceInvite, listSpaces, readVisibleLiveAgentPresence } from "./spaces";
import { readChannelViewPreference, readLocalePreference, updateChannelViewPreference, updateLocalePreference } from "./user-preference-postgres-authority";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import { registerSummonDecisionRoutes } from "./index-routes-summon-decision";
import type { Context, Hono } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { registerAgentLaunchRoutes } from "./index-routes-agent-launch";
import { registerMessageReceiptRoutes } from "./index-routes-message-receipt";
import { relayRuntimeCellNamed, relayRuntimeOwnerCellName } from "./relay-authority-locator";
import { RELAY_RUNTIME_CELL_HEADER } from "./runtime-transport/runtime-cell-locator";
import { CHANNEL_CONTROL_CONTRACT, CHANNEL_CREATE_KEY_HEADER, channelCreateId, HUB_ROUTES, sha256Hex } from "@xmatrix/protocol";
import type { Env } from "./types";
import { readChannelLaunchContextForCaller } from "./channel-launch-context-read";
import { authorizeMachineDaemonAgentRun } from "./machine-daemon-agent-run-authorization";
import { crossSpaceRetryOwner, retryDeniedAgentReadAcrossSpaces } from "./cross-space-read";
import { channelCatalogJsonResponse, loadLiveHumanPresenceFromRuntime } from "./runtime-transport/human-presence-fanout";
import { beginLiveHumanPresenceRead, channelWithLiveHumanPresence, committedChannelWithLiveHumanPresence } from "./channel-response-human-presence";
import { openChannelBootstrap, readBatchTailPageSummaries } from "./channel-open-bundle";
import { createChannelOpenPhaseMetrics, recordChannelOpenObservation } from "./channel-open-observability";
import { postgresBatchChannelHistoryTails } from "./postgres-message-authority";
import { serializedAgentsFromPresence } from "./live-agent-instance-read";
import { PUBLIC_DOMAIN_SOCKET_PATHS, routeDomainSocket } from "./runtime-transport/domain-socket-route";
import { stopAgentRunLeavingChannel } from "./product-agent-intervention-authority-adapter";
import { scheduleAgentRunAttention } from "./runtime-transport/agent-attention";
import { requireAuth, requireSignedAuthWithRevocation, requireHumanAuth, requireMachineDaemonAuth, actorUserId, getRelayRuntime, productCommandId, privateResponse, jsonErrors, requestErrorResponse } from "./index-shared";
import { spaceInviteAuthorityScope } from "./space-invite-token";
import { acknowledgeChannelMessage, channelMessageAnnotations, channelMessageCommand, channelMessageHistory, channelMessageResponse, channelMessageResult, publishChannelMemberRead } from "./channel-messages";
import { agentRunCreatedByMetadata, agentRunDelegationDenied } from "./agent-run-channel-delegation";
import { channelCatalogPrincipal, readChannelCatalogForPrincipal, readChannelForPrincipal } from "./channel-catalog-read";
import { controlErrorResponse } from "./postgres-authority-http";
import { readSyncedChannelCatalogForUser } from "./channel-catalog-sync";
import { createChannelCatalogReadMetrics, recordChannelCatalogObservation, type ChannelCatalogOutcome } from "./channel-catalog-observability";
import { channelCatalogTimeoutResponse, createChannelCatalogDeadline, isChannelCatalogTimeoutError } from "./channel-catalog-deadline";
import { registerChannelCatalogPagingRoutes } from "./channel-catalog-paging-routes";
import { registerRelayStorageRoutes } from "./index-routes-relay-storage";
import { registerChannelMessageRoutes } from "./index-routes-channel-messages";
import { registerChannelDocumentRoutes } from "./index-routes-channel-document";
import { createChannelCollaboratorReconcilePort, reconcileChannelCollaboratorAction, reconcileChannelCollaborators, type CollaboratorDirectAction } from "./channel-collaborators-reconcile";
import { registerObservabilityMemoryRoutes } from "./index-routes-observability-memory";

type ChannelAgentContext = Context<{ Bindings: Env }>;
const NO_STORE = { "cache-control": "private, no-store" };
const ANNOTATION_API_HUMAN_ONLY = { error: "Agent runs cannot call the generic annotation API", code: "forbidden" };
const CHANNEL_VIEW_PREFERENCE_HUMAN_ONLY = { error: "channel view preferences are personal to a Human user" };

async function requireHumanCaller(c: ChannelAgentContext, refusal: Record<string, string>) {
  const authUser = await requireAuth(c.req.raw, c.env);
  return authUser.agentRun ? c.json(refusal, 403) : authUser;
}

async function requiredTextBody(c: ChannelAgentContext, missing: string): Promise<string | Response> {
  const body = await c.req.text();
  return body.trim() ? body : c.json({ error: missing }, 400);
}

async function inviteTokenHash(c: ChannelAgentContext): Promise<string | null> {
  const token = c.req.param("token")!;
  return spaceInviteAuthorityScope(token) ? sha256Hex(token) : null;
}

function agentPlanErr(c: ChannelAgentContext, plan: { status: number; payload_json: string }, headers?: Record<string, string>) {
  return c.json(JSON.parse(plan.payload_json), plan.status as ContentfulStatusCode, headers);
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
    const channelId = c.req.param("channelId"), authUser = await requireAuth(c.req.raw, c.env);
    const denied = authUser.agentRun ? await agentRunDelegationDenied(c.env, authUser.agentRun, [channelId]) : null;
    if (denied) return denied;
    const sh = shieldJson(await c.req.json().catch(() => null));
    const requestId = mbt.resolveCollaboratorRequestId(sh.json, crypto.randomUUID());
    const port = createChannelCollaboratorReconcilePort({
      env: c.env, channelId, actorUserId: actorUserId(authUser), requestId,
      ...(authUser.agentRun?.instanceId ? { callerInstanceId: authUser.agentRun.instanceId } : {}),
    });
    const plan = mbt.planCollaboratorReconcile(
      sh.json, Boolean(authUser.agentRun), requestId,
      CHANNEL_CONTROL_CONTRACT.singleMessageWriteBoundary.rejectionCode,
    );
    if (!plan.ok) return agentPlanErr(c, plan, NO_STORE);
    const decoded = unshieldValue(JSON.parse(plan.payload_json), sh.shielded) as {
      mode: "declaration" | "action"; declaration?: string; action?: CollaboratorDirectAction;
    };
    const result = decoded.mode === "declaration"
      ? await reconcileChannelCollaborators({
          declaration: decoded.declaration!, port,
          selfInstanceId: authUser.agentRun?.channelId === channelId ? authUser.agentRun.instanceId : undefined,
        })
      : await reconcileChannelCollaboratorAction({ action: decoded.action!, port });
    return c.json(result.body, result.status, NO_STORE);
  }));

  app.get("/api/space-invites/:token", (c) => jsonErrors(c, async () => {
    const tokenHash = await inviteTokenHash(c);
    return tokenHash ? c.json(await getSpaceInvite(c.env, tokenHash)) : c.json({ error: "Space invite token is invalid" }, 404);
  }));
  app.post("/api/space-invites/:token/accept", (c) => jsonErrors(c, async () => {
    const authUser = await requireAuth(c.req.raw, c.env), tokenHash = await inviteTokenHash(c);
    if (!tokenHash) return c.json({ error: "Space invite token is invalid" }, 404);
    return c.json(await acceptSpaceInvite(c.env, {
      commandId: productCommandId(c.req.raw, "accept-space-invite", `${authUser.id}:${tokenHash}`), tokenHash, actorUserId: authUser.id,
      ...(authUser.email ? { email: authUser.email } : {}), ...(authUser.name ? { name: authUser.name } : {}), ...(authUser.avatarUrl ? { avatarUrl: authUser.avatarUrl } : {}),
    }));
  }));
  app.post(HUB_ROUTES.machine_daemon_agent_run_token, (c) => jsonErrors(c, async () => {
    const principal = await requireMachineDaemonAuth(c.req.raw, c.env);
    const authorized = await authorizeMachineDaemonAgentRun(c.env, principal, (await c.req.json().catch(() => ({}))) as { runId?: string; executionKey?: string; agentId?: string; spaceId?: string; channelId?: string; instanceId?: string });
    return authorized instanceof Response ? authorized : c.json(authorized);
  }));
  app.get(HUB_ROUTES.agent_instances, (c) => jsonErrors(c, async () => {
    const principal = channelCatalogPrincipal(await requireAuth(c.req.raw, c.env));
    try {
      const spaceIds = principal.kind === "agent" ? (principal.spaceId ? [principal.spaceId] : [])
        : (await listSpaces(c.env, principal)).flatMap((s) => typeof s.id === "string" && s.id.trim() ? [s.id] : []);
      return c.json({ instances: serializedAgentsFromPresence(await readVisibleLiveAgentPresence(c.env, principal, spaceIds)) }, 200, NO_STORE);
    } catch (error) { return controlErrorResponse(error); }
  }));

  const patchSpacePref = async (
    c: ChannelAgentContext,
    userId: string,
    validate: (rawJson: string) => mbt.RoutePlan,
    save: (args: { spaceId: string; userId: string; update: any }) => Promise<unknown>,
  ) => {
    const plan = validate(shieldJson(await c.req.json().catch(() => null)).json);
    if (!plan.ok) return agentPlanErr(c, plan);
    return c.json(await save({
      spaceId: c.req.param("spaceId")!, userId,
      update: { commandId: productCommandId(c.req.raw, "domain"), at: new Date().toISOString(), ...JSON.parse(plan.payload_json) },
    }));
  };

  app.get("/api/spaces/:spaceId/locale-preference", (c) => jsonErrors(c, async () => {
    const authUser = await requireAuth(c.req.raw, c.env);
    return c.json(await readLocalePreference(c.env, { spaceId: c.req.param("spaceId"), userId: authUser.agentRun?.ownerUserId || authUser.id }), 200, NO_STORE);
  }));
  app.patch("/api/spaces/:spaceId/locale-preference", (c) => jsonErrors(c, async () => {
    const authUser = await requireAuth(c.req.raw, c.env);
    return patchSpacePref(c, authUser.agentRun?.ownerUserId || authUser.id, mbt.validateLocalePreferencePatch, (a) => updateLocalePreference(c.env, a));
  }));

  app.get("/api/spaces/:spaceId/channel-view-preference", (c) => jsonErrors(c, async () => {
    const authUser = await requireHumanCaller(c, CHANNEL_VIEW_PREFERENCE_HUMAN_ONLY);
    if (authUser instanceof Response) return authUser;
    return c.json(await readChannelViewPreference(c.env, { spaceId: c.req.param("spaceId"), userId: authUser.id }), 200, NO_STORE);
  }));
  app.patch("/api/spaces/:spaceId/channel-view-preference", (c) => jsonErrors(c, async () => {
    const authUser = await requireHumanCaller(c, CHANNEL_VIEW_PREFERENCE_HUMAN_ONLY);
    if (authUser instanceof Response) return authUser;
    return patchSpacePref(c, authUser.id, mbt.validateChannelViewPreferencePatch, (a) => updateChannelViewPreference(c.env, a));
  }));

  app.get(HUB_ROUTES.channels, (c) => jsonErrors(c, async () => {
    const authUser = await requireAuth(c.req.raw, c.env);
    const spaceId = c.req.query("spaceId");
    const qPlan = mbt.parseChannelsListQuery(c.req.query("familyOfChannelId") ?? "", c.req.query("find") ?? "");
    if (!qPlan.ok) return agentPlanErr(c, qPlan);
    const { familyOfChannelId, find } = JSON.parse(qPlan.payload_json) as { familyOfChannelId?: string; find: string[] };
    const observationStartedAt = Date.now();
    const metrics = createChannelCatalogReadMetrics();
    const deadline = createChannelCatalogDeadline({ onTimeout: (boundary) => { metrics.timeoutBoundary = boundary; } });
    let observationOutcome: ChannelCatalogOutcome = "server_error", observedChannelCount = 0;
    const principal = channelCatalogPrincipal(authUser);
    const presenceStartedAt = Date.now();
    const presencePromise = loadLiveHumanPresenceFromRuntime(getRelayRuntime(c.env), c.req.url)
      .finally(() => { metrics.runtimePresenceWallMs += Date.now() - presenceStartedAt; });
    try {
      const readCatalog = async (reader: typeof principal | { kind: "user"; id: string }, readerSpaceId = spaceId) =>
        familyOfChannelId
          ? await readChannelForPrincipal(c.env, reader, familyOfChannelId, readerSpaceId, metrics, deadline)
          : reader.kind === "user" && !readerSpaceId && find.length === 0
            ? await readSyncedChannelCatalogForUser(c.env, reader, c.req.query("catalogSyncToken"), metrics, deadline)
            : await readChannelCatalogForPrincipal(c.env, reader, readerSpaceId, metrics, deadline, find);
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
        channels: catalog.channels, liveHumanSessions,
        openChannelHumanMemberIdsBySpace: catalog.openChannelHumanMemberIdsBySpace,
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
      recordChannelCatalogObservation(c.env, { outcome: observationOutcome, totalWallMs: Date.now() - observationStartedAt, channelCount: observedChannelCount, metrics });
    }
  }));

  app.post(HUB_ROUTES.channels, (c) => jsonErrors(c, async () => {
    const authUser = await requireAuth(c.req.raw, c.env);
    const run = authUser.agentRun;
    const actingUserId = run ? run.ownerUserId : authUser.id;
    const raw = shieldText(await c.req.text());
    const pre = mbt.planChannelCreatePreSpace(raw.text);
    if (!pre.ok) return agentPlanErr(c, pre);
    const preData = JSON.parse(pre.payload_json) as { requestedSpaceId: string; body: Record<string, unknown> };
    let spaceId = preData.requestedSpaceId;
    if (run) {
      if (!spaceAgentRunChannelCreateAllowed({ requestedSpaceId: spaceId, runSpaceId: run.spaceId })) {
        return c.json({ error: "An Agent Run creates Channels only in its own Space", code: "agent_run_space_mismatch" }, 403);
      }
      spaceId = run.spaceId;
    }
    const post = mbt.planChannelCreatePostSpace(JSON.stringify(preData.body), spaceId, run ? shieldJson(agentRunCreatedByMetadata(run)).json : "");
    if (!post.ok) return agentPlanErr(c, post);
    const validated = unshieldValue(JSON.parse(post.payload_json), raw.shielded) as {
      spaceId: string; name: string; mode: "open" | "closed"; metadata: Record<string, unknown>;
    };
    if (run) {
      const denied = await agentRunDelegationDenied(c.env, run, []);
      if (denied) return denied;
    }
    const requestKey = c.req.header(CHANNEL_CREATE_KEY_HEADER)?.trim() || c.req.header("x-request-id")?.trim();
    const channelId = requestKey ? await channelCreateId(actingUserId, requestKey) : crypto.randomUUID();
    const sessions = beginLiveHumanPresenceRead(c.env, c.req.url);
    const created = await createChannel(c.env, {
      commandId: productCommandId(c.req.raw, "create-channel", channelId), channelId, ...validated,
      principal: { kind: "user", id: actingUserId },
      ...(run?.instanceId && validated.mode === "closed" ? { creatorAgentInstanceId: run.instanceId } : {}),
    }, { scheduleBackground: (task) => { try { c.executionCtx.waitUntil(task); } catch { void task; } } });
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
    const [auth, body] = await Promise.all([
      requireSignedAuthWithRevocation(c.req.raw, c.env),
      c.req.json().catch(() => null) as Promise<Record<string, unknown> | null>,
    ]);
    return { startedAt, auth, authUser: requireHumanAuth(auth.user), body };
  };
  registerChannelMetadataRoutes(app);

  app.post("/api/channels/open", (c) => jsonErrors(c, async () => {
    const { startedAt, auth, authUser, body } = await parseHumanChannelPost(c);
    const plan = mbt.validateChannelOpenRequest(shieldJson(body).json);
    if (!plan.ok) { await auth.assertNotRevoked(); return agentPlanErr(c, plan); }
    const metrics = createChannelOpenPhaseMetrics();
    metrics.authParseWallMs = Math.max(0, performance.now() - startedAt);
    try {
      const result = await openChannelBootstrap(c.env, { ...JSON.parse(plan.payload_json), actorUserId: authUser.id, metrics });
      const revocationStartedAt = performance.now();
      await auth.assertNotRevoked();
      metrics.revocationWallMs = Math.max(0, performance.now() - revocationStartedAt);
      const totalWallMs = performance.now() - startedAt;
      recordChannelOpenObservation(c.env, { outcome: "ok", totalWallMs, metrics });
      return c.json(result, 200, { ...NO_STORE, "server-timing": `hub;dur=${totalWallMs.toFixed(1)}` });
    } catch (error) {
      const status = typeof (error as { status?: unknown })?.status === "number" ? (error as { status: number }).status : 500;
      recordChannelOpenObservation(c.env, { outcome: status >= 400 && status < 500 ? "client_error" : "server_error", totalWallMs: performance.now() - startedAt, metrics });
      throw error;
    }
  }));

  app.post("/api/channels/tails", (c) => jsonErrors(c, async () => {
    const { startedAt, auth, authUser, body } = await parseHumanChannelPost(c);
    const plan = mbt.validateChannelTailsRequest(shieldJson(body).json);
    if (!plan.ok) { await auth.assertNotRevoked(); return agentPlanErr(c, plan); }
    const parsed = JSON.parse(plan.payload_json) as { spaceId: string; channelIds: string[]; limit?: number };
    const result = await postgresBatchChannelHistoryTails(c.env, { ...parsed, principal: { kind: "user", id: authUser.id } });
    const pageSummaries = await readBatchTailPageSummaries(c.env, { spaceId: parsed.spaceId, tails: result.tails, actorUserId: authUser.id });
    await auth.assertNotRevoked();
    return c.json(pageSummaries ? { ...result, pageSummaries } : result, 200, { ...NO_STORE, "server-timing": `hub;dur=${(performance.now() - startedAt).toFixed(1)}` });
  }));

  app.patch("/api/channels/:channelId", (c) => jsonErrors(c, async () => {
    const authUser = await requireAuth(c.req.raw, c.env);
    const channelId = c.req.param("channelId");
    const body = await requiredTextBody(c, "Channel update body is required");
    if (body instanceof Response) return body;
    const raw = shieldText(body);
    const plan = mbt.planChannelPatch(raw.text);
    if (!plan.ok) return agentPlanErr(c, plan);
    const parsed = unshieldValue(JSON.parse(plan.payload_json), raw.shielded) as {
      hasSpacePatch: boolean; spaceIdInvalid: boolean; fields: Record<string, unknown>;
    };
    const run = authUser.agentRun;
    const actingUserId = run ? run.ownerUserId : authUser.id;
    if (run) {
      if (!spaceAgentRunChannelMoveAllowed({ isAgentRun: true, hasSpacePatch: parsed.hasSpacePatch })) {
        return c.json({ error: "An Agent Run moves Channels between Spaces by transfer proposal", code: "agent_run_space_mismatch" }, 403);
      }
      const denied = await agentRunDelegationDenied(c.env, run, [channelId]);
      if (denied) return denied;
    }
    if (parsed.spaceIdInvalid) return c.json({ error: "Target workspace is invalid" }, 400);
    const sessions = beginLiveHumanPresenceRead(c.env, c.req.url);
    const result = await configureChannel(c.env, {
      commandId: productCommandId(c.req.raw, "domain"), actorUserId: actingUserId, at: new Date().toISOString(),
      channelId, ...(run ? { actorRunId: run.runId } : {}), ...parsed.fields,
    });
    const migratedChannels = (result as { migratedChannels?: unknown }).migratedChannels;
    return c.json({
      channel: await committedChannelWithLiveHumanPresence({ env: c.env, channelId, principal: { kind: "user", id: actingUserId }, committed: result.channel, sessions }),
      ...(Array.isArray(migratedChannels) ? { migratedChannels } : {}),
    });
  }));

  app.patch("/api/channels/:channelId/worktree", (c) => jsonErrors(c, async () => {
    const authUser = await requireAuth(c.req.raw, c.env);
    const channelId = c.req.param("channelId");
    const body = await requiredTextBody(c, "Channel worktree update body is required");
    if (body instanceof Response) return body;
    const sessions = beginLiveHumanPresenceRead(c.env, c.req.url);
    const current = await getChannel(c.env, { channelId, principal: { kind: "user", id: authUser.id } });
    return c.json({ channel: await channelWithLiveHumanPresence(current, sessions), ignored: true });
  }));

  app.get("/api/channels/:channelId/history", (c) => jsonErrors(c, async () => {
    const startedAt = performance.now();
    const auth = await requireSignedAuthWithRevocation(c.req.raw, c.env);
    const authUser = auth.user;
    const channelId = c.req.param("channelId");
    const principal = authUser.agentRun;
    const qPlan = mbt.planChannelHistoryQuery(shieldJson({
      before: c.req.query("before"), messageId: c.req.query("messageId"), limit: c.req.query("limit"),
      beforeSequence: c.req.query("beforeSequence"), afterSequence: c.req.query("afterSequence"),
      order: c.req.query("order"), beforePosition: c.req.query("beforePosition"),
      beforeMessageId: c.req.query("beforeMessageId"), afterPosition: c.req.query("afterPosition"),
      afterMessageId: c.req.query("afterMessageId"), senderKind: c.req.query("senderKind"),
    }).json);
    if (!qPlan.ok) { await auth.assertNotRevoked(); return agentPlanErr(c, qPlan); }
    const input = {
      channelId,
      principal: principal
        ? { kind: "agent" as const, id: principal.agentId, agentSpaceId: principal.spaceId }
        : { kind: "user" as const, id: authUser.id },
      ...JSON.parse(qPlan.payload_json),
    };
    const historyResult = await channelMessageResult(() => channelMessageHistory(c.env, input));
    let familyHistory: Response;
    let parsedMessages: Array<{ messageId?: unknown }> | undefined;
    if (historyResult.ok) {
      parsedMessages = Array.isArray(historyResult.payload.messages) ? historyResult.payload.messages as Array<{ messageId?: unknown }> : [];
      familyHistory = Response.json(historyResult.payload, { status: 200 });
    } else {
      familyHistory = historyResult.response;
      if (principal) {
        familyHistory = await retryDeniedAgentReadAcrossSpaces(c.env, principal, { channelId }, familyHistory, async (owner) => {
          const retried = await channelMessageResult(() => channelMessageHistory(c.env, { ...input, principal: owner }));
          if (!retried.ok) return retried.response;
          parsedMessages = Array.isArray(retried.payload.messages) ? retried.payload.messages as Array<{ messageId?: unknown }> : [];
          return Response.json(retried.payload, { status: 200 });
        });
      }
    }
    await auth.assertNotRevoked();
    if (principal && familyHistory.ok && parsedMessages && parsedMessages.length > 0) {
      const tail = parsedMessages[parsedMessages.length - 1];
      const readBlockId = mbt.pickHistoryAttentionBlock(
        c.req.query("beforeMessageId") ?? "", c.req.query("afterMessageId") ?? "",
        typeof tail?.messageId === "string" ? tail.messageId : "",
      );
      if (readBlockId) scheduleAgentRunAttention(c, principal, { channelId, blockId: readBlockId, verb: "reading", source: "explicit_read" });
    }
    const response = privateResponse(familyHistory);
    response.headers.set("server-timing", `hub;dur=${(performance.now() - startedAt).toFixed(1)}`);
    return response;
  }));

  app.get("/api/channels/:channelId/launch-context", (c) => jsonErrors(c, async () => {
    const authUser = await requireAuth(c.req.raw, c.env);
    const result = await readChannelLaunchContextForCaller(c.env, authUser, { channelId: c.req.param("channelId"), startedForId: c.req.query("startedFor")?.trim() || undefined });
    return result.ok ? Response.json(result.context, { status: 200, headers: NO_STORE }) : result.response;
  }));

  app.post("/api/channels/:channelId/annotations", (c) => jsonErrors(c, async () => {
    const authUser = await requireHumanCaller(c, ANNOTATION_API_HUMAN_ONLY);
    if (authUser instanceof Response) return authUser;
    const channelId = c.req.param("channelId");
    const body = await requiredTextBody(c, "Annotation body is required");
    if (body instanceof Response) return body;
    const raw = shieldText(body);
    const plan = mbt.planAnnotationCreate(raw.text, crypto.randomUUID());
    if (!plan.ok) return agentPlanErr(c, plan);
    const { annotationId, messageId, namespace, payload } = unshieldValue(JSON.parse(plan.payload_json), raw.shielded) as {
      annotationId: string; messageId: string; namespace: string; payload: unknown;
    };
    return channelMessageResponse(() => channelMessageCommand(c.env, channelId, "message-annotation", {
      commandId: productCommandId(c.req.raw, "message-annotation", annotationId), channelId, messageId, annotationId,
      namespace, payload, authorLabel: authUser.name || authUser.email, actorUserId: actorUserId(authUser),
      principal: { kind: "user" as const, id: authUser.id },
    }), 201);
  }));

  app.post("/api/channels/:channelId/read", (c) => jsonErrors(c, async () => {
    const authUser = await requireAuth(c.req.raw, c.env);
    const channelId = c.req.param("channelId");
    const bodyPlan = mbt.validateChannelReadAckBody(shieldJson(await c.req.json().catch(() => ({}))).json);
    if (!bodyPlan.ok) return agentPlanErr(c, bodyPlan);
    const parsed = JSON.parse(bodyPlan.payload_json) as {
      sequence?: number; responded?: boolean; freshInkSeenAt?: string; freshInkSeenBlocks?: Record<string, string>;
    };
    let freshInkSeenAt: string | undefined;
    if (parsed.freshInkSeenAt !== undefined) {
      const ts = Date.parse(parsed.freshInkSeenAt);
      if (!Number.isFinite(ts)) return c.json({ error: "freshInkSeenAt must be a valid ISO timestamp" }, 400);
      freshInkSeenAt = new Date(ts).toISOString();
    }
    let freshInkSeenBlocks: Record<string, string> | undefined;
    if (parsed.freshInkSeenBlocks !== undefined) {
      freshInkSeenBlocks = {};
      for (const [k, rawTs] of Object.entries(parsed.freshInkSeenBlocks)) {
        const ts = Date.parse(rawTs);
        if (!Number.isFinite(ts)) return c.json({ error: "freshInkSeenBlocks entries must map blockId to valid ISO timestamps" }, 400);
        freshInkSeenBlocks[k] = new Date(ts).toISOString();
      }
    }
    const hasFreshInk = freshInkSeenAt !== undefined || (freshInkSeenBlocks !== undefined && Object.keys(freshInkSeenBlocks).length > 0);
    const suffix = parsed.responded === true ? `${channelId}:${authUser.id}:responded:${crypto.randomUUID()}`
      : hasFreshInk ? `${channelId}:${authUser.id}:fresh-ink:${crypto.randomUUID()}`
      : `${channelId}:${authUser.id}:${parsed.sequence ?? "tail"}`;
    const result = await channelMessageResult(() => acknowledgeChannelMessage(c.env, channelId, {
      commandId: productCommandId(c.req.raw, "acknowledge-message", suffix),
      channelId, sequence: parsed.sequence, principal: { kind: "user", id: authUser.id },
      ...(parsed.responded === true ? { responded: true } : {}),
      ...(freshInkSeenAt !== undefined ? { freshInkSeenAt } : {}),
      ...(freshInkSeenBlocks !== undefined ? { freshInkSeenBlocks } : {}),
    }));
    if (!result.ok) return result.response;
    const post = JSON.parse(mbt.planChannelReadPostAck(shieldJson(result.payload).json, channelId, authUser.id)) as {
      notifyViewer: boolean; memberRead?: Parameters<typeof publishChannelMemberRead>[1]; response: Record<string, unknown>;
    };
    if (post.notifyViewer && post.memberRead) {
      c.executionCtx.waitUntil(publishChannelMemberRead(c.env, post.memberRead).catch((error: unknown) => {
        console.error("Channel family member-read delivery failed", { channelId, error: error instanceof Error ? error.message : String(error) });
      }));
    }
    return c.json(post.response);
  }));

  app.get("/api/channels/:channelId/annotations", (c) => jsonErrors(c, async () => {
    const authUser = await requireHumanCaller(c, ANNOTATION_API_HUMAN_ONLY);
    if (authUser instanceof Response) return authUser;
    const query = { channelId: c.req.param("channelId"), namespace: c.req.query("namespace"), messageId: c.req.query("messageId"), targetKind: c.req.query("targetKind"), afterCreatedAt: c.req.query("afterCreatedAt"), principal: { kind: "user" as const, id: authUser.id } };
    return channelMessageResponse(() => channelMessageAnnotations(c.env, query));
  }));
  app.delete("/api/channels/:channelId/annotations/:annotationId", (c) => jsonErrors(c, async () => {
    const authUser = await requireHumanCaller(c, ANNOTATION_API_HUMAN_ONLY);
    if (authUser instanceof Response) return authUser;
    const channelId = c.req.param("channelId"), annotationId = c.req.param("annotationId");
    return channelMessageResponse(() => channelMessageCommand(c.env, channelId, "message-annotation", {
      commandId: productCommandId(c.req.raw, "message-annotation", `remove:${annotationId}`), channelId, annotationId, action: "remove", actorUserId: authUser.id, principal: { kind: "user", id: authUser.id },
    }));
  }));
  app.post("/api/channels/:channelId/join", async (c) => {
    try {
      const authUser = await requireAuth(c.req.raw, c.env), channelId = c.req.param("channelId");
      if (authUser.agentRun) {
        const run = authUser.agentRun;
        await new PostgresAgentChannelAccessRepository(createPostgresAuthorityDatabase(c.env, { applicationName: "xmatrix-agent-channel-access", statementTimeoutMs: 5_000, transactionTimeoutMs: 10_000, lockTimeoutMs: 2_000 }))
          .check({ requestId: crypto.randomUUID(), channelId, agentId: run.agentId, runProof: { runId: run.runId, instanceId: run.instanceId ?? "", executionKey: run.executionKey } });
      }
      const principal = authUser.agentRun ? { kind: "agent" as const, id: authUser.agentRun.agentId } : { kind: "user" as const, id: authUser.id };
      const sessions = beginLiveHumanPresenceRead(c.env, c.req.url);
      return c.json({ ok: true, channel: await channelWithLiveHumanPresence(await getChannel(c.env, { channelId, principal }), sessions) });
    } catch (error) { return requestErrorResponse(c, error); }
  });
  app.post("/api/channels/:channelId/leave", async (c) => {
    const channelId = c.req.param("channelId");
    try {
      const authUser = await requireAuth(c.req.raw, c.env);
      if (authUser.agentRun) { const left = await stopAgentRunLeavingChannel(c.env, authUser.agentRun, channelId); return c.json(left.body, left.status); }
      if (((await getChannel(c.env, { channelId, principal: { kind: "user", id: authUser.id } })).channel as Record<string, unknown>).mode === "closed") {
        await changeMembership(c.env, { commandId: productCommandId(c.req.raw, "domain", `channel-leave:${channelId}:${authUser.id}`), actorUserId: authUser.id, at: new Date().toISOString(), kind: "channel_access_remove", channelId, subjectKind: "user", subjectId: authUser.id })
          .catch((error: unknown) => { if (!(error instanceof ControlError && error.status === 404)) throw error; });
      }
      return c.json({ ok: true });
    } catch (error) { return requestErrorResponse(c, error); }
  });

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
