import { DurableObject } from "cloudflare:workers";
import { deviceApproveGateStatus, deviceWaitingRequestStatus, setupIntentAttachStatus } from "@xmatrix/core-mbt";
import { ControlError } from "@xmatrix/db";
import { deriveHumanConnectionUrl, type AuthUser } from "@xmatrix/protocol";
import {
  buildDeviceDescribeJson, buildDeviceTokenApprovedJson, buildSetupIntentReadJson,
  computeDeclinedExpiryMsMbt, formatUserCodeFromBytesMbt, isValidHexIdMbt,
  normalizeDeviceUserCodeMbt, planAppSignInAnswerJson, planAppSignInAuthorizeJson,
  planAppSignInStartJson, planAttemptAdmitJson, planDeviceApproveGateResponseJson,
  planDeviceAuthRouteMbt, planDeviceStartResponseJson, planDeviceStartSessionJson,
  planDeviceTokenStepJson, planIntentMachineValidationMbt, planPruneDeviceAuthKeysJson,
  planSetupIntentAttachErrorJson, planSetupIntentCreateJson, planWaitingRequestErrorJson,
  stripSetupIntentDeviceCodeJson, trimHubOriginMbt,
} from "#mbt/runtime_transport_tail";
import { appOrigin } from "./deployment-origins";
import type { Env } from "./types";
import { type AuthSession, InvalidAuthTokenError, mockAuthUserForToken, readBearerToken, verifyAuthToken } from "./auth";
import { ATTEMPT_WINDOW_MS, chargeAttempt, MAX_ATTEMPT_WINDOW_MS, type AttemptLimit } from "./auth-attempt-limit";
import { countAuthMetricsIn, logAuthMetric } from "./auth-observability";
import { postgresControlErrorResponse } from "./postgres-authority-http";
import { transientError } from "./error-contract";
import { SESSION_EXCHANGE_USER_MISMATCH } from "./auth-errors";
import { accessTokenSessionAlive, createBetterAuthSessionForUser } from "./better-auth";
import { SESSION_LABELS, sessionLabel } from "./auth-sessions";
import { APP_SIGN_IN_CODE_TTL_MS, APP_SIGN_IN_FLOW_TTL_MS, CHROME_EXTENSION_CALLBACK, isAppSignInState, isPkceChallenge, pkceVerifierMatches } from "./app-sign-in";
import { boundedRedemptionExpiry, DEVICE_AUTH_PRUNE_INTERVAL_MS, DeviceAuthRedemptionCoordinator, shouldPruneDeviceAuth, type DeviceAuthRedemptionResult } from "./device-auth-redemption";
import { shieldJson, unshieldValue } from "./mbt-json";

const DEVICE_AUTH_TTL_MS = 10 * 60 * 1000;
const DEVICE_AUTH_REDEMPTION_REPLAY_MS = 2 * 60 * 1000;
const DEVICE_TOKEN_RATE_LIMIT = 120;
const SETUP_INTENT_TTL_MS = 30 * 60 * 1000;
const NO_STORE = { headers: { "cache-control": "no-store" } } as const;

interface DeviceAuthSession {
  deviceCode: string; userCode: string; status: "pending" | "approved";
  createdAt: string; expiresAt: string; interval: number;
  token?: string; user?: AuthUser; approvedAt?: string; lastPolledAt?: string;
  issuedSession?: AuthSession; issuedAt?: string; setupIntentId?: string;
  hostname?: string; platform?: string; requestedFrom?: string; declinedAt?: string;
}

interface AppSignInFlow {
  flowId: string; challenge: string; redirectUri: string; state: string;
  createdAt: string; expiresAt: string; answeredAt?: string;
  code?: string; user?: AuthUser; sessionLabel?: string; issuedSession?: AuthSession; issuedAt?: string;
}

export interface SetupIntent {
  intentId: string; ownerUserId: string; spaceId: string;
  createdAt: string; expiresAt: string; deviceCode?: string; machineId?: string;
}

export interface SetupIntentRead {
  intent: Omit<SetupIntent, "deviceCode">;
  terminal?: { userCode: string; hostname?: string; platform?: string; approved: boolean; signedIn: boolean };
}

export class DeviceAuthBroker extends DurableObject<Env> {
  private readonly redemptionCoordinator = new DeviceAuthRedemptionCoordinator();
  private attemptPruneCursor: string | undefined;
  private lastPrunedAt = 0;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    countAuthMetricsIn(env.DIAGNOSTICS_AE);
  }

  async fetch(request: Request): Promise<Response> {
    const now = Date.now();
    if (shouldPruneDeviceAuth(this.lastPrunedAt, now, DEVICE_AUTH_PRUNE_INTERVAL_MS)) {
      await this.pruneExpiredSessions(now);
      this.lastPrunedAt = now;
    }
    const route = planDeviceAuthRouteMbt(request.method, new URL(request.url).pathname);
    if (route.action === "error") return Response.json({ error: route.error }, { status: route.status });
    if (route.rateScope && await this.isRateLimited(route.rateScope, clientKey(request), route.rateLimit)) {
      if (route.rateMetricRouteGroup) await logAuthMetric({ routeGroup: route.rateMetricRouteGroup, status: 429, outcome: "rate_limited" });
      return Response.json({ error: route.rateError }, { status: 429 });
    }
    const handlers: Record<string, () => Promise<Response>> = {
      device_start: () => this.handleStart(request),
      intent_create: () => this.handleIntentCreate(request),
      intent_read: () => this.handleIntentRead(request),
      intent_approve: () => this.handleIntentApprove(request),
      intent_decline: () => this.handleIntentDecline(request),
      intent_machine: () => this.handleIntentMachine(request),
      device_approve: () => this.handleApprove(request),
      device_describe: () => this.handleDescribe(request),
      device_decline: () => this.handleDecline(request),
      device_token: () => this.handleToken(request),
      attempts_admit: () => this.handleAttemptAdmit(request),
      app_sign_in_start: () => this.handleAppSignInStart(request),
      app_sign_in_answer: () => this.handleAppSignInAnswer(request),
      app_sign_in_authorize: () => this.handleAppSignInAuthorize(request),
      app_sign_in_redeem: () => this.handleAppSignInRedeem(request),
    };
    return (handlers[route.action] ?? (() => Promise.resolve(Response.json({ error: "Not found" }, { status: 404 }))))();
  }

  private async handleAttemptAdmit(request: Request): Promise<Response> {
    const body = (await request.json().catch(() => ({}))) as { limits?: unknown };
    const plan = JSON.parse(planAttemptAdmitJson(JSON.stringify(body), ATTEMPT_WINDOW_MS, MAX_ATTEMPT_WINDOW_MS)) as
      | { ok: false; status: number; error: string } | { ok: true; keys: string[] };
    if (!plan.ok) return Response.json({ error: plan.error }, { status: plan.status });
    const stored = await this.ctx.storage.get<number[]>(plan.keys);
    const { admitted, next } = chargeAttempt(plan.keys.map((key) => stored.get(key) ?? []), body.limits as AttemptLimit[], Date.now());
    await this.ctx.storage.put(Object.fromEntries(plan.keys.map((key, i) => [key, next[i]])));
    return Response.json({ admitted });
  }

  private async handleStart(request: Request): Promise<Response> {
    const deviceCode = `${crypto.randomUUID().replace(/-/g, "")}${crypto.randomUUID().replace(/-/g, "")}`;
    const userCode = formatUserCodeFromBytesMbt([...crypto.getRandomValues(new Uint8Array(8))]);
    const now = Date.now();
    const enc = shieldJson((await request.json().catch(() => ({}))) ?? {});
    const planned = unshieldValue(
      JSON.parse(planDeviceStartSessionJson(
        enc.json, request.headers.get("x-client-location") ?? "", deviceCode, userCode,
        new Date(now).toISOString(), new Date(now + DEVICE_AUTH_TTL_MS).toISOString(),
      )) as { session: DeviceAuthSession; hasSetupIntentField: boolean; setupIntentId: string; expiresIn: number; interval: number },
      enc.shielded,
    );
    if (planned.hasSetupIntentField) {
      const intent = planned.setupIntentId ? await this.loadIntent(planned.setupIntentId) : null;
      const attached = intent?.deviceCode ? await this.loadSession(intent.deviceCode) : null;
      const attachErr = JSON.parse(planSetupIntentAttachErrorJson(setupIntentAttachStatus({
        intentExists: Boolean(intent),
        hasPendingTerminal: Boolean(attached && !this.isExpired(attached) && attached.status === "pending"),
      }))) as { blocked: false } | { blocked: true; status: number; outcome: string; code: string; error: string };
      if (attachErr.blocked || !intent) {
        const status = attachErr.blocked ? attachErr.status : 404;
        await logAuthMetric({ routeGroup: "device_start", status, outcome: attachErr.blocked ? attachErr.outcome : "unknown_setup_intent" });
        return Response.json({
          error: attachErr.blocked ? attachErr.error : "This setup command has expired. Copy a fresh one from xMatrix.",
          code: attachErr.blocked ? attachErr.code : "setup_intent_expired",
        }, { status });
      }
      planned.session.setupIntentId = intent.intentId;
      await this.ctx.storage.put(this.intentKey(intent.intentId), { ...intent, deviceCode });
    }
    await this.ctx.storage.put(this.sessionKey(deviceCode), planned.session);
    await logAuthMetric({ routeGroup: "device_start", status: 200, outcome: "created" });
    const verificationUri = new URL("/login", appOrigin(this.env));
    const complete = new URL(verificationUri);
    complete.searchParams.set("device_code", deviceCode);
    complete.searchParams.set("user_code", userCode);
    return Response.json(JSON.parse(planDeviceStartResponseJson(
      deviceCode, userCode, verificationUri.toString(), complete.toString(), planned.expiresIn, planned.interval,
    )), NO_STORE);
  }

  private async handleDescribe(request: Request): Promise<Response> {
    const waiting = await this.waitingRequest(request);
    if (waiting instanceof Response) return waiting;
    const enc = shieldJson(waiting.session);
    return Response.json(unshieldValue(JSON.parse(buildDeviceDescribeJson(enc.json)), enc.shielded), NO_STORE);
  }

  private async handleDecline(request: Request): Promise<Response> {
    const waiting = await this.waitingRequest(request);
    if (waiting instanceof Response) return waiting;
    const { deviceCode, session } = waiting;
    const intent = session.setupIntentId ? await this.loadIntent(session.setupIntentId) : null;
    if (intent?.deviceCode === deviceCode) await this.ctx.storage.put(this.intentKey(intent.intentId), publicIntent(intent));
    const now = Date.now();
    await this.ctx.storage.put(this.sessionKey(deviceCode), {
      ...session, declinedAt: new Date(now).toISOString(),
      expiresAt: new Date(computeDeclinedExpiryMsMbt(Date.parse(session.expiresAt), now)).toISOString(),
    } satisfies DeviceAuthSession);
    await logAuthMetric({ routeGroup: "device_decline", status: 200, outcome: "declined" });
    return Response.json({ ok: true }, NO_STORE);
  }

  private async waitingRequest(request: Request): Promise<Response | { deviceCode: string; session: DeviceAuthSession }> {
    const { deviceCode, userCode } = (await request.json().catch(() => ({}))) as { deviceCode?: unknown; userCode?: unknown };
    if (typeof deviceCode !== "string" || !deviceCode || typeof userCode !== "string" || !userCode) {
      return Response.json({ error: "deviceCode and userCode are required" }, { status: 400 });
    }
    const session = await this.loadSession(deviceCode);
    const err = JSON.parse(planWaitingRequestErrorJson(deviceWaitingRequestStatus({
      exists: Boolean(session), expired: session ? this.isExpired(session) : false,
      codeMatches: session ? normalizeDeviceUserCodeMbt(userCode) === normalizeDeviceUserCodeMbt(session.userCode) : false,
      isPending: session ? session.status === "pending" : false,
    }))) as { blocked: false } | { blocked: true; status: number; code: string; error: string };
    if (err.blocked || !session) {
      return Response.json(
        { error: err.blocked ? err.error : "Unknown device code", code: err.blocked ? err.code : "unknown_device_code" },
        { status: err.blocked ? err.status : 404 },
      );
    }
    return { deviceCode, session };
  }

  private async handleApprove(request: Request): Promise<Response> {
    const token = readBearerToken(request.headers.get("authorization"));
    if (!token) {
      await logAuthMetric({ routeGroup: "device_approve", status: 401, outcome: "missing_token" });
      return Response.json({ error: "Missing bearer token" }, { status: 401 });
    }
    const { deviceCode, userCode } = (await request.json().catch(() => ({}))) as { deviceCode?: string; userCode?: string };
    if (!deviceCode || !userCode) {
      await logAuthMetric({ routeGroup: "device_approve", status: 400, outcome: "bad_request" });
      return Response.json({ error: "deviceCode and userCode are required" }, { status: 400 });
    }
    return this.approveDevice(token, deviceCode, userCode);
  }

  private async approveDevice(token: string, deviceCode: string, userCode: string, requiredUserId?: string): Promise<Response> {
    const pending = await this.pendingSession(deviceCode, "device_approve");
    if (pending instanceof Response) return pending;
    const { session } = pending;
    const preResp = JSON.parse(planDeviceApproveGateResponseJson("pre", deviceApproveGateStatus({
      exists: true, expired: pending.expired,
      codeMatches: normalizeDeviceUserCodeMbt(userCode) === normalizeDeviceUserCodeMbt(session.userCode),
      ownerMatches: true, otherUserApproved: false,
    }), Boolean(session.declinedAt))) as { blocked: false } | { blocked: true; status: number; outcome: string; error: string };
    if (preResp.blocked) {
      await logAuthMetric({ routeGroup: "device_approve", status: preResp.status, outcome: preResp.outcome });
      return Response.json({ error: preResp.error }, { status: preResp.status });
    }
    let user: AuthUser;
    try {
      user = await verifyAuthToken(token, this.env);
      if (!await accessTokenSessionAlive(this.env, token)) throw new InvalidAuthTokenError();
    } catch (error) {
      if (!(error instanceof InvalidAuthTokenError)) {
        await logAuthMetric({ routeGroup: "device_approve", status: 503, outcome: "verification_unavailable" });
        return postgresControlErrorResponse(new ControlError("auth_verification_unavailable", 503,
          "Sign-in could not be checked right now. Try again.",
          error instanceof ControlError ? error.retryable : transientError(error)));
      }
      await logAuthMetric({ routeGroup: "device_approve", status: 401, outcome: "invalid_token" });
      return Response.json({ error: (error as Error).message || "Invalid or expired auth token" }, { status: 401 });
    }
    const postResp = JSON.parse(planDeviceApproveGateResponseJson("post", deviceApproveGateStatus({
      exists: true, expired: false, codeMatches: true,
      ownerMatches: !requiredUserId || user.id === requiredUserId,
      otherUserApproved: Boolean(session.status === "approved" && session.user && session.user.id !== user.id),
    }), false)) as { blocked: false } | { blocked: true; status: number; outcome: string; error: string };
    if (postResp.blocked) {
      await logAuthMetric({
        routeGroup: "device_approve", status: postResp.status, outcome: postResp.outcome,
        ...(postResp.status === 409 ? { userId: user.id } : {}),
      });
      return Response.json({ error: postResp.error }, { status: postResp.status });
    }
    const nextSession: DeviceAuthSession = { ...session, status: "approved", token, user, approvedAt: new Date().toISOString() };
    await this.ctx.storage.put(this.sessionKey(deviceCode), nextSession);
    await logAuthMetric({ routeGroup: "device_approve", status: 200, outcome: "approved", userId: user.id });
    return Response.json({ ok: true, user, expiresAt: nextSession.expiresAt }, NO_STORE);
  }

  private async handleToken(request: Request): Promise<Response> {
    const { deviceCode } = (await request.json().catch(() => ({}))) as { deviceCode?: string };
    const rateLimited = Boolean(deviceCode) && await this.isRateLimited("token", deviceCode!, DEVICE_TOKEN_RATE_LIMIT);
    const session = deviceCode && !rateLimited ? await this.loadSession(deviceCode) : null;
    const expired = session ? this.isExpired(session) : false;
    const sEnc = shieldJson(session ?? {});
    const step = unshieldValue(
      JSON.parse(planDeviceTokenStepJson(
        Boolean(deviceCode), rateLimited, Boolean(session), expired, Boolean(session?.declinedAt), sEnc.json, new Date().toISOString(),
      )) as
        | { kind: "response"; status: number; noStore: boolean; deleteSession?: boolean; metricRoute: string; metricOutcome: string; body: Record<string, unknown> }
        | { kind: "pending"; nextSession: DeviceAuthSession; status: number; noStore: boolean; metricRoute: string; metricOutcome: string; body: Record<string, unknown> }
        | { kind: "redeem"; nextSession: DeviceAuthSession },
      sEnc.shielded,
    );
    if (step.kind === "response") {
      if (step.deleteSession && deviceCode) await this.ctx.storage.delete(this.sessionKey(deviceCode));
      await logAuthMetric({ routeGroup: step.metricRoute, status: step.status, outcome: step.metricOutcome });
      return Response.json(step.body, step.noStore ? NO_STORE : { status: step.status });
    }
    await this.ctx.storage.put(this.sessionKey(deviceCode!), step.nextSession);
    if (step.kind === "pending") {
      await logAuthMetric({ routeGroup: step.metricRoute, status: step.status, outcome: step.metricOutcome });
      return Response.json(step.body, NO_STORE);
    }
    const nextSession = step.nextSession;
    const hubUrl = hubOrigin(request.url, this.env.HUB_URL);
    let redemption: DeviceAuthRedemptionResult;
    try {
      redemption = await this.redemptionCoordinator.redeem({
        deviceCode: deviceCode!, session: nextSession, issue: () => this.issueDeviceSession(nextSession),
        persist: async (issuedSession, issuedAt) => {
          await this.ctx.storage.put(this.sessionKey(deviceCode!), {
            ...nextSession, issuedSession, issuedAt,
            expiresAt: boundedRedemptionExpiry(nextSession.expiresAt, issuedAt, DEVICE_AUTH_REDEMPTION_REPLAY_MS),
          });
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to create device session";
      console.error("Failed to create device auth session", { routeGroup: "device_token", error: message });
      const mismatch = message === SESSION_EXCHANGE_USER_MISMATCH;
      await logAuthMetric({
        routeGroup: "device_token", status: mismatch ? 409 : 500,
        outcome: mismatch ? "session_exchange_user_mismatch" : "session_create_failed", userId: nextSession.user!.id,
      });
      return Response.json({ error: mismatch ? message : "Failed to create device session" }, { status: mismatch ? 409 : 500 });
    }
    const { issuedSession, replayed } = redemption;
    if (!replayed) {
      await logAuthMetric({ routeGroup: "session_created", status: 200, outcome: "device_token", authProvider: issuedSession.authProvider, userId: issuedSession.user.id });
    }
    await logAuthMetric({
      routeGroup: "device_token_approved", status: 200, outcome: replayed ? "replayed" : "approved",
      authProvider: issuedSession.authProvider, userId: issuedSession.user.id,
    });
    const issEnc = shieldJson(issuedSession);
    return Response.json(unshieldValue(JSON.parse(buildDeviceTokenApprovedJson(issEnc.json, hubUrl, deriveHumanConnectionUrl(hubUrl))), issEnc.shielded), NO_STORE);
  }

  private async persistAppFlowPlan(
    rawPlan: string,
    shielded: boolean,
    responseBody: (flow: AppSignInFlow) => Record<string, unknown>,
    code?: string,
  ): Promise<Response> {
    const plan = unshieldValue(
      JSON.parse(rawPlan) as { ok: false; status: number; error: string } | { ok: true; flow: AppSignInFlow },
      shielded,
    );
    if (!plan.ok) return Response.json({ error: plan.error }, { status: plan.status });
    await this.ctx.storage.put(this.appFlowKey(plan.flow.flowId), plan.flow);
    if (code) await this.ctx.storage.put(this.appCodeKey(code), plan.flow.flowId);
    return Response.json(responseBody(plan.flow), NO_STORE);
  }

  private async handleAppSignInStart(request: Request): Promise<Response> {
    const now = Date.now();
    const enc = shieldJson((await request.json().catch(() => ({}))) ?? {});
    return this.persistAppFlowPlan(
      planAppSignInStartJson(
        enc.json, crypto.randomUUID().replace(/-/g, ""), new Date(now).toISOString(), new Date(now + APP_SIGN_IN_FLOW_TTL_MS).toISOString(),
      ),
      enc.shielded,
      (flow) => ({ flowId: flow.flowId }),
    );
  }

  private async handleAppSignInAnswer(request: Request): Promise<Response> {
    const { flowId, user } = (await request.json().catch(() => ({}))) as { flowId?: unknown; user?: AuthUser };
    const flow = typeof flowId === "string" && isValidHexIdMbt(flowId, 32)
      ? await this.ctx.storage.get<AppSignInFlow>(this.appFlowKey(flowId)) : undefined;
    const now = Date.now();
    const fEnc = shieldJson(flow ?? {});
    const uEnc = shieldJson(user ?? {});
    const plan = unshieldValue(
      JSON.parse(planAppSignInAnswerJson(
        Boolean(flow), fEnc.json, flow ? Date.parse(flow.expiresAt) : 0, now, new Date(now).toISOString(),
        new Date(now + APP_SIGN_IN_CODE_TTL_MS).toISOString(), Boolean(user), uEnc.json,
        `${crypto.randomUUID()}${crypto.randomUUID()}`.replace(/-/g, ""),
      )) as { ok: false; status: number; code: string; error: string } | { ok: true; answered: AppSignInFlow; code: string; response: Record<string, unknown> },
      fEnc.shielded || uEnc.shielded,
    );
    if (!plan.ok) return Response.json({ error: plan.error, code: plan.code }, { status: plan.status });
    await this.ctx.storage.put(this.appFlowKey(plan.answered.flowId), plan.answered);
    if (plan.code) await this.ctx.storage.put(this.appCodeKey(plan.code), plan.answered.flowId);
    return Response.json(plan.response, NO_STORE);
  }

  private async handleAppSignInAuthorize(request: Request): Promise<Response> {
    const body = (await request.json().catch(() => ({}))) as { challenge?: unknown; state?: unknown; user?: AuthUser; sessionLabel?: unknown };
    const challenge = typeof body.challenge === "string" ? body.challenge : "";
    const state = typeof body.state === "string" ? body.state : "";
    const now = Date.now();
    const code = `${crypto.randomUUID()}${crypto.randomUUID()}`.replace(/-/g, "");
    const enc = shieldJson(body.user ?? null);
    return this.persistAppFlowPlan(
      planAppSignInAuthorizeJson(
        isPkceChallenge(challenge || undefined), isAppSignInState(state || undefined), challenge, state, enc.json,
        typeof body.sessionLabel === "string" ? body.sessionLabel : "", SESSION_LABELS.extension, SESSION_LABELS.app,
        CHROME_EXTENSION_CALLBACK, crypto.randomUUID().replace(/-/g, ""), code, new Date(now).toISOString(),
        new Date(now + APP_SIGN_IN_CODE_TTL_MS).toISOString(),
      ),
      enc.shielded,
      () => ({ code, state }),
      code,
    );
  }

  private async handleAppSignInRedeem(request: Request): Promise<Response> {
    const { code, codeVerifier } = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const flowId = typeof code === "string" && isValidHexIdMbt(code, 64) ? await this.ctx.storage.get<string>(this.appCodeKey(code)) : undefined;
    const flow = flowId ? await this.ctx.storage.get<AppSignInFlow>(this.appFlowKey(flowId)) : undefined;
    if (!flow?.user || flow.code !== code || Date.parse(flow.expiresAt) <= Date.now()
      || typeof codeVerifier !== "string" || !await pkceVerifierMatches(codeVerifier, flow.challenge)) {
      await logAuthMetric({ routeGroup: "app_sign_in_token", status: 400, outcome: "invalid_grant" });
      return Response.json({ error: "This sign-in code is not valid. Start the sign-in again.", code: "invalid_grant" }, { status: 400 });
    }
    const user = flow.user;
    const redemption = await this.redemptionCoordinator.redeem({
      deviceCode: `app:${flow.flowId}`, session: flow,
      issue: async () => {
        const issued = await createBetterAuthSessionForUser(this.env, user, flow.sessionLabel || SESSION_LABELS.app);
        if (issued.user.id !== user.id) throw new Error(SESSION_EXCHANGE_USER_MISMATCH);
        return issued;
      },
      persist: async (issuedSession, issuedAt) => { await this.ctx.storage.put(this.appFlowKey(flow.flowId), { ...flow, issuedSession, issuedAt }); },
    });
    await logAuthMetric({ routeGroup: "app_sign_in_token", status: 200, outcome: redemption.replayed ? "replayed" : "issued", userId: user.id });
    return Response.json(redemption.issuedSession, NO_STORE);
  }

  private appFlowKey(flowId: string): string { return `app-sign-in:${flowId}`; }
  private appCodeKey(code: string): string { return `app-sign-in-code:${code}`; }

  private async handleIntentCreate(request: Request): Promise<Response> {
    const now = Date.now();
    const plan = JSON.parse(planSetupIntentCreateJson(
      JSON.stringify((await request.json().catch(() => ({}))) ?? {}), crypto.randomUUID().replace(/-/g, ""),
      new Date(now).toISOString(), new Date(now + SETUP_INTENT_TTL_MS).toISOString(),
    )) as { ok: false; status: number; error: string } | { ok: true; intent: SetupIntent };
    if (!plan.ok) return Response.json({ error: plan.error }, { status: plan.status });
    await this.ctx.storage.put(this.intentKey(plan.intent.intentId), plan.intent);
    return Response.json({ intent: publicIntent(plan.intent) }, NO_STORE);
  }

  private async handleIntentRead(request: Request): Promise<Response> {
    const owned = await this.ownedIntent(request);
    if (owned instanceof Response) return owned;
    const active = Boolean(owned.terminal && !this.isExpired(owned.terminal));
    const enc = shieldJson({ intent: owned.intent, terminal: active ? owned.terminal : null });
    const parsed = JSON.parse(enc.json) as { intent: unknown; terminal: unknown };
    return Response.json(unshieldValue(
      JSON.parse(buildSetupIntentReadJson(JSON.stringify(parsed.intent), active, JSON.stringify(parsed.terminal ?? {}))) as SetupIntentRead,
      enc.shielded,
    ), NO_STORE);
  }

  private async handleIntentApprove(request: Request): Promise<Response> {
    const token = readBearerToken(request.headers.get("authorization"));
    if (!token) return Response.json({ error: "Missing bearer token" }, { status: 401 });
    const owned = await this.ownedIntent(request);
    if (owned instanceof Response) return owned;
    if (!owned.intent.deviceCode) return Response.json({ error: "No terminal is waiting for approval" }, { status: 409 });
    if (typeof owned.body.userCode !== "string" || !owned.body.userCode) return Response.json({ error: "userCode is required" }, { status: 400 });
    return this.approveDevice(token, owned.intent.deviceCode, owned.body.userCode, owned.intent.ownerUserId);
  }

  private async handleIntentDecline(request: Request): Promise<Response> {
    const owned = await this.ownedIntent(request);
    if (owned instanceof Response) return owned;
    if (owned.intent.deviceCode && owned.terminal?.status === "pending") {
      await this.ctx.storage.delete(this.sessionKey(owned.intent.deviceCode));
      await this.ctx.storage.put(this.intentKey(owned.intent.intentId), publicIntent(owned.intent));
    }
    return Response.json({ ok: true }, NO_STORE);
  }

  private async handleIntentMachine(request: Request): Promise<Response> {
    const owned = await this.ownedIntent(request);
    if (owned instanceof Response) return owned;
    const check = JSON.parse(planIntentMachineValidationMbt(
      typeof owned.body.machineId === "string", typeof owned.body.machineId === "string" ? owned.body.machineId : "",
      owned.terminal?.status === "approved",
    )) as { ok: true } | { ok: false; status: number; error: string };
    if (!check.ok) return Response.json({ error: check.error }, { status: check.status });
    const next = { ...owned.intent, machineId: owned.body.machineId as string };
    await this.ctx.storage.put(this.intentKey(owned.intent.intentId), next);
    return Response.json({ intent: publicIntent(next) }, NO_STORE);
  }

  private async ownedIntent(request: Request): Promise<Response | { intent: SetupIntent; body: Record<string, unknown>; terminal: DeviceAuthSession | null }> {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const intent = typeof body.intentId === "string" ? await this.loadIntent(body.intentId) : null;
    if (!intent || intent.ownerUserId !== body.ownerUserId) {
      return Response.json({ error: "Setup request not found", code: "setup_intent_not_found" }, { status: 404 });
    }
    return { intent, body, terminal: intent.deviceCode ? await this.loadSession(intent.deviceCode) : null };
  }

  private async loadIntent(intentId: string): Promise<SetupIntent | null> {
    if (!isValidHexIdMbt(intentId, 32)) return null;
    const intent = await this.ctx.storage.get<SetupIntent>(this.intentKey(intentId));
    if (!intent) return null;
    if (Date.parse(intent.expiresAt) <= Date.now()) { await this.ctx.storage.delete(this.intentKey(intentId)); return null; }
    return intent;
  }

  private intentKey(intentId: string): string { return `setup-intent:${intentId}`; }

  private async pendingSession(deviceCode: string, routeGroup: string): Promise<Response | { session: DeviceAuthSession; expired: boolean }> {
    const session = await this.loadSession(deviceCode);
    if (!session) {
      await logAuthMetric({ routeGroup, status: 404, outcome: "unknown_code" });
      return Response.json({ error: "Unknown device code", code: "unknown_device_code" }, { status: 404 });
    }
    const expired = this.isExpired(session);
    if (expired && !session.declinedAt) await this.ctx.storage.delete(this.sessionKey(deviceCode));
    return { session, expired };
  }

  private async loadSession(deviceCode: string): Promise<DeviceAuthSession | null> {
    return (await this.ctx.storage.get<DeviceAuthSession>(this.sessionKey(deviceCode))) ?? null;
  }

  private async pruneExpiredSessions(now = Date.now()): Promise<void> {
    const [sessions, intents, appFlows, attempts, legacyCounters] = await Promise.all([
      this.ctx.storage.list<DeviceAuthSession>({ prefix: "device-auth:" }),
      this.ctx.storage.list<SetupIntent>({ prefix: "setup-intent:" }),
      this.ctx.storage.list<AppSignInFlow>({ prefix: "app-sign-in:" }),
      this.ctx.storage.list<number[]>({ prefix: "attempts:", limit: 128, startAfter: this.attemptPruneCursor }),
      this.ctx.storage.list({ prefix: "rate:", limit: 128 }),
    ]);
    const plan = JSON.parse(planPruneDeviceAuthKeysJson(JSON.stringify({
      nowMs: now, defaultWindowMs: ATTEMPT_WINDOW_MS, maxWindowMs: MAX_ATTEMPT_WINDOW_MS,
      expirableEntries: [
        ...[...sessions.entries()].map(([key, s]) => ({ key, expiresAtMs: Date.parse(s.expiresAt) })),
        ...[...intents.entries()].map(([key, i]) => ({ key, expiresAtMs: Date.parse(i.expiresAt) })),
        ...[...appFlows.entries()].map(([key, f]) => ({ key, expiresAtMs: Date.parse(f.expiresAt), ...(f.code ? { extraKey: this.appCodeKey(f.code) } : {}) })),
      ],
      attemptEntries: [...attempts.entries()].map(([key, times]) => ({ key, lastAttemptMs: times.at(-1) ?? 0 })),
      legacyKeys: [...legacyCounters.keys()],
    }))) as { expiredKeys: string[]; hasNextCursor: boolean; nextCursor: string };
    this.attemptPruneCursor = plan.hasNextCursor ? plan.nextCursor : undefined;
    if (plan.expiredKeys.length > 0) await Promise.all(plan.expiredKeys.map((key) => this.ctx.storage.delete(key)));
  }

  private isExpired(session: DeviceAuthSession): boolean {
    return Boolean(session.declinedAt) || Date.parse(session.expiresAt) <= Date.now();
  }
  private sessionKey(deviceCode: string): string { return `device-auth:${deviceCode}`; }

  private async isRateLimited(scope: string, key: string, maxAttempts: number): Promise<boolean> {
    const storageKey = `attempts:device-${scope}:${key}`;
    const { admitted, next } = chargeAttempt([(await this.ctx.storage.get<number[]>(storageKey)) ?? []], [{ key: storageKey, max: maxAttempts }], Date.now());
    await this.ctx.storage.put(storageKey, next[0]);
    return !admitted;
  }

  private async issueDeviceSession(session: DeviceAuthSession): Promise<AuthSession> {
    if (!session.user) throw new Error("Device login was approved without a user");
    if (session.token && mockAuthUserForToken(session.token, this.env)) return { token: session.token, authProvider: "mock", user: session.user };
    const issued = await createBetterAuthSessionForUser(
      this.env, session.user, sessionLabel(SESSION_LABELS.device, [session.hostname, session.platform].filter(Boolean).join(" ")),
    );
    if (issued.user.id !== session.user.id) throw new Error(SESSION_EXCHANGE_USER_MISMATCH);
    return { token: issued.token, refreshToken: issued.refreshToken, authProvider: issued.authProvider, user: issued.user };
  }
}

function hubOrigin(input: string, configuredHubUrl?: string): string {
  const configured = trimHubOriginMbt(configuredHubUrl ?? "");
  if (configured) return configured;
  const url = new URL(input);
  return `${url.protocol}//${url.host}`;
}

function clientKey(request: Request): string { return request.headers.get("x-client-key")?.trim() || "unknown"; }
function publicIntent(intent: SetupIntent): Omit<SetupIntent, "deviceCode"> {
  return JSON.parse(stripSetupIntentDeviceCodeJson(JSON.stringify(intent))) as Omit<SetupIntent, "deviceCode">;
}
