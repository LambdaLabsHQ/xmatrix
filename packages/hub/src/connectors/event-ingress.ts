import { getAppConnectorProvider } from "../app-connectors";
import { readBoundedRequestBody } from "../request-body";
import { connectorEventArrived } from "../outside-events";
import { dispatchProductMessageAppend } from "../product-message-append";
import type { Env } from "../types";
import { connectorAppRepository, connectorCredentialRepository, INGRESS_KEY_FIELD } from "./credentials";
import { EVENT_CARD_METADATA_KEY, timingSafeEqual } from "@xmatrix/protocol";
import type { ConnectorDeliveryResult, ConnectorEvent, ConnectorProvider } from "./provider";
import { trimmedConnectorEnv } from "./connector-env";
import { oauthClient } from "./oauth";
import { parseJsonObject } from "./event-format";
import { spaceLanguage } from "../space-language";
import { linearEventVisible } from "./linear-visibility";
import { slackRetirement } from "./slack-events";

/*
 * Per-connection event ingress (docs/design/connector-platform.md §3.3):
 * `POST /api/connectors/:providerId/events/:spaceId/:ingressKey`. The ingress
 * key authenticates the sender to one connection; the provider module then
 * verifies its own signature and normalizes the delivery. Every event is
 * posted, as the provider, to each Channel subscribed to its source and
 * feature, with a message id derived from the event so a redelivery is a no-op.
 */

const MAX_DELIVERY_BYTES = 256 * 1024;
const MAX_EVENTS_PER_DELIVERY = 20;
const MAX_ROUTES_PER_EVENT = 1_000;
const APPEND_BATCH = 8;
const MAX_OAUTH_CONNECTIONS = 50;
const SAFE_DELIVERY_CODE = /^[a-z][a-z0-9_.]{0,79}$/u;
// Codes emitted by `postgresMessageFailure` after it already captured its
// structured database/conflict diagnostic to Sentry (XMATRIX-HUB-JK / HUB-7G).
const ALREADY_REPORTED_CHANNEL_CODES = new Set([
  "postgres_message_authority_unavailable",
  "postgres_message_authority_internal_error",
  "transaction_conflict",
]);

/** Typed failure for connector Channel delivery that keeps bounded status/code without leaking payloads. */
export class ConnectorChannelDeliveryError extends Error {
  readonly code: string;
  readonly channelStatus?: number;
  readonly retryable: boolean;
  readonly alreadyReported: boolean;
  constructor(input: { channelStatus?: number; responseCode?: string; retryable?: boolean; cause?: unknown }) {
    super("Connector Channel delivery failed", input.cause !== undefined ? { cause: input.cause } : undefined);
    this.name = "ConnectorChannelDeliveryError";
    const channelStatus = typeof input.channelStatus === "number" && Number.isInteger(input.channelStatus)
      && input.channelStatus >= 100 && input.channelStatus <= 599
      ? input.channelStatus : undefined;
    const responseCode = typeof input.responseCode === "string" && SAFE_DELIVERY_CODE.test(input.responseCode)
      ? input.responseCode : undefined;
    this.channelStatus = channelStatus;
    this.code = responseCode ?? (channelStatus !== undefined ? `http_${channelStatus}` : "delivery_failed");
    this.retryable = input.retryable === true || channelStatus === 429 || channelStatus === 502 || channelStatus === 503 || channelStatus === 504;
    this.alreadyReported = responseCode !== undefined && ALREADY_REPORTED_CHANNEL_CODES.has(responseCode);
  }
}

export interface ConnectorIngressDependencies {
  credentials: typeof connectorCredentialRepository;
  apps: typeof connectorAppRepository;
  append: typeof dispatchProductMessageAppend;
  events?: typeof connectorEventArrived;
  /** Whether a Space's own Linear grant reads what an event is about. */
  linearVisible?: typeof linearEventVisible;
}

/** Shared Channel append and outside-event effects; provider authentication stays separate. */
export const CONNECTOR_DELIVERY_EFFECTS = { append: dispatchProductMessageAppend, events: connectorEventArrived };

const DEFAULT_DEPENDENCIES: ConnectorIngressDependencies = {
  credentials: connectorCredentialRepository,
  apps: connectorAppRepository,
  ...CONNECTOR_DELIVERY_EFFECTS,
};

/* An unknown provider, connection or key all look the same to the caller. */
const NOT_FOUND = () => Response.json({ error: "Connector ingress not found" }, { status: 404 });
const TOO_LARGE = () => Response.json({ error: "Connector delivery is too large" }, { status: 413 });

/** Read one signed provider body, or the response the caller should return. */
export async function readSignedProviderDelivery(request: Request,
  receive: (delivery: { rawBody: string; headers: Headers; url: URL; credentials: Readonly<Record<string, string>> }) => Promise<ConnectorDeliveryResult>,
  credentials: Readonly<Record<string, string>>): Promise<{ rawBody: string; received: Extract<ConnectorDeliveryResult, { ok: true }> } | { response: Response }> {
  const bytes = await readBoundedRequestBody(request, MAX_DELIVERY_BYTES);
  if (!bytes) return { response: TOO_LARGE() };
  const rawBody = new TextDecoder().decode(bytes);
  const received = await receive({ rawBody, headers: request.headers, url: new URL(request.url), credentials });
  if (received.ok === "respond") return { response: received.response };
  if (!received.ok) return { response: Response.json({ error: received.error }, { status: received.status }) };
  return { rawBody, received };
}

/** The shared application callback. No caller-supplied Space id or per-Space secret. */
export async function handleAppConnectorDelivery(input: { env: Env; request: Request;
  provider: ConnectorProvider | undefined }, dependencies: ConnectorIngressDependencies = DEFAULT_DEPENDENCIES): Promise<Response> {
  const { env, request, provider } = input;
  if (!provider?.events || !["slack", "linear"].includes(provider.id)) return NOT_FOUND();
  const events = provider.events;
  const client = oauthClient(env, provider.id);
  const signingSecret = trimmedConnectorEnv(env, `CONNECTOR_${provider.id.toUpperCase()}_SIGNING_SECRET`);
  if (!client || !signingSecret) return NOT_FOUND();
  // The provider verifies signature and freshness before any workspace is trusted.
  const signed = await readSignedProviderDelivery(request, (delivery) => events.receive(delivery), { signingSecret });
  if ("response" in signed) return signed.response;
  const { rawBody, received: result } = signed;
  const payload = parseJsonObject(rawBody)!;
  const installationId = provider.id === "slack" ? payload.team_id : payload.organizationId;
  const apps = dependencies.apps(env);
  // Slack retired the grant: the bindings made before that disconnect, and a
  // Connect after Slack's event is not retired by it. Only an uninstall frees
  // the workspace for another Space; a revoked token leaves its bot in place.
  const retirement = provider.id === "slack" ? slackRetirement(payload) : undefined;
  if (retirement) {
    if (typeof installationId !== "string" || !/^[A-Za-z0-9_-]{1,128}$/u.test(installationId)) {
      return Response.json({ error: "Missing provider workspace" }, { status: 400 });
    }
    // Without Slack's own event time it cannot be ordered against a newer Connect: it retires nothing.
    const retired = retirement.eventAt === undefined ? 0 : await apps.retireSlackWorkspace({ requestId: crypto.randomUUID(),
      appClientId: client.clientId, installationId, at: new Date().toISOString(),
      eventAt: new Date(retirement.eventAt).toISOString(), limit: MAX_OAUTH_CONNECTIONS,
      uninstalled: retirement.uninstalled });
    return Response.json({ ok: true, events: 0, delivered: 0, retired });
  }
  if (result.events.length === 0) return Response.json({ ok: true, events: 0, delivered: 0 });
  if (result.events.length > MAX_EVENTS_PER_DELIVERY) return Response.json({ error: "Too many connector events" }, { status: 413 });
  if (typeof installationId !== "string" || !/^[A-Za-z0-9_-]{1,128}$/u.test(installationId)) {
    return Response.json({ error: "Missing provider workspace" }, { status: 400 });
  }
  // A Slack workspace's bot changes hands only through an uninstall, so each
  // delivery is fenced by Slack's own (signed) event time to the claim current
  // then: content from before an uninstall never reaches the next claimant.
  const eventSeconds = payload.event_time;
  const eventAt = provider.id === "slack" && typeof eventSeconds === "number" && Number.isSafeInteger(eventSeconds) && eventSeconds > 0
    ? new Date(eventSeconds * 1000).toISOString() : undefined;
  const binding = { providerId: provider.id, appClientId: client.clientId, installationId, ...(eventAt ? { eventAt } : {}) };
  const query = () => apps.oauthEventConnections({ requestId: crypto.randomUUID(), ...binding, limit: MAX_OAUTH_CONNECTIONS });
  const connections = await query();
  const visible = dependencies.linearVisible ?? linearEventVisible;
  let delivered = 0;
  for (const connection of connections) {
    for (const event of result.events) {
      // One Linear delivery serves every Space that connected the organization;
      // each takes only what its own grant reads (private teams stay private),
      // and only while that grant is current: a Connect since the read is a
      // different grant, so routes, the final append and the programs it reaches are
      // fenced to the credential version that read it.
      const proof = provider.id === "linear" ? await visible(env, connection.spaceId, event) : undefined;
      if (provider.id === "linear" && !proof) continue;
      const current = async () => (await query()).some(candidate => candidate.connectionId === connection.connectionId &&
        (!proof || (candidate.credentialVersion === proof.credentialVersion &&
          candidate.grantGeneration === proof.grantGeneration)));
      // The final append rechecks the grant (Linear) or the workspace's claim (Slack) it was routed by.
      const append = proof || provider.id === "slack" ? currentConnectorAppend(dependencies.append, current) : dependencies.append;
      delivered += await deliverEvent(env, apps, append, provider.id, connection.connectionId, event, proof
        ? { ...binding, credentialVersion: proof.credentialVersion, ...(proof.grantGeneration ? { grantGeneration: proof.grantGeneration } : {}) }
        : binding);
      // Reauthorization can change the workspace between the first lookup and dispatch.
      if (dependencies.events && await current()) {
        await dependencies.events(env, { spaceId: connection.spaceId, provider: provider.id, event })
          .catch(() => console.error("Connector event did not reach its programs", provider.id));
      }
    }
  }
  return Response.json({ ok: true, events: result.events.length, delivered });
}

export async function handleConnectorDelivery(input: {
  env: Env;
  request: Request;
  provider: ConnectorProvider | undefined;
  spaceId: string;
  ingressKey: string;
}, dependencies: ConnectorIngressDependencies = DEFAULT_DEPENDENCIES): Promise<Response> {
  const { env, request, provider } = input;
  const manifest = provider ? getAppConnectorProvider(provider.id) : undefined;
  if (!provider?.events || !manifest || manifest.status !== "available") return NOT_FOUND();
  const bytes = await readBoundedRequestBody(request, MAX_DELIVERY_BYTES);
  if (!bytes) return Response.json({ error: "Connector delivery is too large" }, { status: 413 });
  const resolved = await dependencies.credentials(env).resolve({ requestId: crypto.randomUUID(),
    spaceId: input.spaceId, providerId: provider.id });
  const expected = resolved?.values[INGRESS_KEY_FIELD];
  if (!resolved || resolved.status !== "configured" || !expected || !timingSafeEqual(expected, input.ingressKey)) {
    return NOT_FOUND();
  }
  const result = await provider.events.receive({
    rawBody: new TextDecoder().decode(bytes),
    headers: request.headers,
    url: new URL(request.url),
    credentials: resolved.values,
  });
  if (result.ok === "respond") return result.response;
  if (!result.ok) return Response.json({ error: result.error }, { status: result.status });
  const apps = dependencies.apps(env);
  let delivered = 0;
  for (const event of result.events.slice(0, MAX_EVENTS_PER_DELIVERY)) {
    delivered += await deliverEvent(env, apps, dependencies.append, provider.id, resolved.connectionId, event);
    /* The Norn programs that wait for this event; a failure must not lose the Channel delivery. */
    await dependencies.events?.(env, { spaceId: resolved.spaceId, provider: provider.id, event })
      .catch((error: unknown) => console.error("Connector event did not reach its programs",
        error instanceof Error ? error.message : "unknown"));
  }
  return Response.json({ ok: true, events: result.events.length, delivered });
}

export async function deliverEvent(
  env: Env,
  apps: ReturnType<typeof connectorAppRepository>,
  append: typeof dispatchProductMessageAppend,
  providerId: string,
  connectionId: string,
  event: ConnectorEvent,
  oauthBinding?: { providerId: string; appClientId: string; installationId: string; credentialVersion?: number; grantGeneration?: string; eventAt?: string },
  googleChatBinding?: { appIdentity: string; chatSpace: string; grantGeneration: string },
  feishuBinding?: { appIdentity: string; chatSpace: string; grantGeneration: string },
  telegramBinding?: { appIdentity: string; chatSpace: string; grantGeneration: string },
  wecomBinding?: { appIdentity: string; companyDigest: string; grantGeneration: string },
  teamsBinding?: { appIdentity: string; chatSpace: string; grantGeneration: string },
): Promise<number> {
  const roomBinding = teamsBinding || googleChatBinding || feishuBinding || telegramBinding || wecomBinding;
  /* A Channel subscribed to the source and to `*` still gets the event once. */
  const routes = new Map<string, Awaited<ReturnType<typeof apps.connectorEventRoutes>>[number]>();
  const routeGroups = await Promise.all([event.sourceRef, `${providerId}:*`].map(sourceRef =>
    apps.connectorEventRoutes({ requestId: crypto.randomUUID(), connectionId,
      sourceRef, limit: roomBinding ? 32 : providerId === "sentry" ? 128 : MAX_ROUTES_PER_EVENT,
      ...(oauthBinding ? { oauthBinding } : {}), ...(googleChatBinding ? { googleChatBinding } : {}), ...(feishuBinding ? { feishuBinding } : {}), ...(telegramBinding ? { telegramBinding } : {}), ...(wecomBinding ? { wecomBinding } : {}), ...(teamsBinding ? { teamsBinding } : {}) })));
  for (const group of routeGroups) {
    for (const route of group) {
      if (route.features.includes(event.feature) && !routes.has(route.channelId)) routes.set(route.channelId, route);
    }
  }
  if (roomBinding && routes.size > 32) throw new Error("Google Chat delivery exceeds its route bound");
  return appendToRoutes(env, append, providerId, event, [...routes.values()]);
}

/** The Channel message one connector event becomes in one route. */
export function connectorEventMessageId(providerId: string, eventId: string, channelId: string): string {
  return `app:${providerId}:${eventId}:${channelId}`.slice(0, 200);
}

/** The stable Channel fact block id for a stateful connector entity updated in place. */
export function connectorFactMessageId(providerId: string, factKey: string, channelId: string): string {
  return `app:${providerId}:fact:${factKey}:${channelId}`.slice(0, 200);
}

export async function appendToRoutes(
  env: Env,
  append: typeof dispatchProductMessageAppend,
  providerId: string,
  event: ConnectorEvent,
  /** `spaceMetadata` carries the Space's language setting: a localized event is posted in it. */
  routes: { channelId: string; authorityRootUserId: string; spaceMetadata?: unknown }[],
  /** Hub-written facts about the event the Web draws from, e.g. its private result's owner. */
  appMetadata?: Record<string, unknown>,
): Promise<number> {
  let delivered = 0;
  for (let offset = 0; offset < routes.length; offset += APPEND_BATCH) {
    const results = await Promise.all(routes.slice(offset, offset + APPEND_BATCH).map(async (route) => {
      const key = `${providerId}:${event.eventId}:${route.channelId}`;
      const isFactUpsert = Boolean(event.factKey);
      const messageId = event.factKey
        ? connectorFactMessageId(providerId, event.factKey, route.channelId)
        : connectorEventMessageId(providerId, event.eventId, route.channelId);
      const mergedMetadata: Record<string, unknown> = {
        ...appMetadata,
        ...(event.card ? { [EVENT_CARD_METADATA_KEY]: event.card } : {}),
        ...(event.factKey ? {
          xmatrixFactKey: event.factKey,
          xmatrixFactEventId: event.eventId,
          ...(event.factRank !== undefined ? { xmatrixFactRank: event.factRank } : {}),
        } : {}),
      };
      const hasMetadata = Object.keys(mergedMetadata).length > 0;
      let response: Response | undefined;
      let thrown: unknown;
      try {
        response = await append(env, route.channelId, {
          commandId: `product:connector-event:${key}`.slice(0, 200),
          messageId,
          channelId: route.channelId,
          body: (spaceLanguage(route.spaceMetadata) === "zh" ? event.localizedBody?.zh : undefined) ?? event.body,
          principal: { kind: "user", id: route.authorityRootUserId },
          appAuthorId: providerId,
          ...(isFactUpsert ? { upsertFact: true } : {}),
          ...(hasMetadata ? { residual: { appMetadata: mergedMetadata } } : {}),
        });
      } catch (error) {
        thrown = error;
      }
      if (response?.ok) return { ok: true as const };
      let responseCode: string | undefined;
      let retryable = false;
      if (response) {
        const body = await response.clone().json().catch(() => null) as Record<string, unknown> | null;
        if (body && typeof body === "object") {
          if (typeof body.code === "string" && SAFE_DELIVERY_CODE.test(body.code)) responseCode = body.code;
          if (body.retryable === true) retryable = true;
        }
      }
      return { ok: false as const, status: response?.status, responseCode, retryable, cause: thrown };
    }));
    delivered += results.reduce<number>((sum, value) => sum + (value.ok ? 1 : 0), 0);
    const failed = results.filter((value): value is Exclude<typeof value, { ok: true }> => !value.ok);
    if (failed.length > 0) {
      const first = failed.find(item => !(item.responseCode && ALREADY_REPORTED_CHANNEL_CODES.has(item.responseCode))) ?? failed[0]!;
      throw new ConnectorChannelDeliveryError({
        channelStatus: first.status,
        responseCode: first.responseCode,
        retryable: failed.every(item => item.retryable || item.status === 429 || item.status === 502 || item.status === 503 || item.status === 504),
        cause: first.cause,
      });
    }
  }
  return delivered;
}

/** Native app effects use the same current-grant fence at the last local append boundary. */
export function currentConnectorAppend(append: typeof dispatchProductMessageAppend, current: () => Promise<boolean>): typeof dispatchProductMessageAppend {
  return async (...args) => await current() ? append(...args) : new Response(null, { status: 503 });
}

/** Room app endpoints share primary-grant fences, durable append and event ordering. */
export async function deliverConnectorRoom<App, Input extends { app: App },
  Binding extends { connectionId: string; spaceId: string; chatSpace: string; grantGeneration: string }>(
  env: Env, rooms: { route: (input: Input) => Promise<Binding | null | undefined>;
    current: (input: { requestId: string; app: App; binding: Binding }) => Promise<boolean> },
  input: Input, event: ConnectorEvent,
  scope: { provider: "teams" | "googlechat" | "feishu" | "telegram"; appIdentity: string; bestEffortEvents?: boolean },
  effects: typeof CONNECTOR_DELIVERY_EFFECTS & { apps: typeof connectorAppRepository; deliver: typeof deliverEvent }) {
  const binding = await rooms.route(input);
  if (!binding) return;
  const current = () => rooms.current({ requestId: crypto.randomUUID(), app: input.app, binding });
  if (!await current()) return;
  const grant = { appIdentity: scope.appIdentity, chatSpace: binding.chatSpace, grantGeneration: binding.grantGeneration };
  await effects.deliver(env, effects.apps(env), currentConnectorAppend(effects.append, current), scope.provider,
    binding.connectionId, event, undefined, scope.provider === "googlechat" ? grant : undefined,
    scope.provider === "feishu" ? grant : undefined, scope.provider === "telegram" ? grant : undefined,
    undefined, scope.provider === "teams" ? grant : undefined);
  if (await current()) {
    const publish = effects.events(env, { spaceId: binding.spaceId, provider: scope.provider, event });
    await (scope.bestEffortEvents === false ? publish
      : publish.catch(() => console.error("Connector event did not reach its programs", scope.provider)));
  }
}
