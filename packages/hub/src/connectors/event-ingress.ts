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

const MAX_DELIVERY_BYTES = 256 * 1024, MAX_EVENTS_PER_DELIVERY = 20, MAX_ROUTES_PER_EVENT = 1_000, APPEND_BATCH = 8, MAX_OAUTH_CONNECTIONS = 50;
const SAFE_DELIVERY_CODE = /^[a-z][a-z0-9_.]{0,79}$/u;
const WORKSPACE_ID = /^[A-Za-z0-9_-]{1,128}$/u;
const RETRYABLE_STATUSES = new Set([429, 502, 503, 504]);
const ALREADY_REPORTED_CHANNEL_CODES = new Set([
  "postgres_message_authority_unavailable", "postgres_message_authority_internal_error", "transaction_conflict",
]);

export class ConnectorChannelDeliveryError extends Error {
  readonly code: string;
  readonly channelStatus?: number;
  readonly retryable: boolean;
  readonly alreadyReported: boolean;
  constructor(input: { channelStatus?: number; responseCode?: string; retryable?: boolean; cause?: unknown }) {
    super("Connector Channel delivery failed", input.cause !== undefined ? { cause: input.cause } : undefined);
    this.name = "ConnectorChannelDeliveryError";
    const status = typeof input.channelStatus === "number" && Number.isInteger(input.channelStatus)
      && input.channelStatus >= 100 && input.channelStatus <= 599 ? input.channelStatus : undefined;
    const responseCode = typeof input.responseCode === "string" && SAFE_DELIVERY_CODE.test(input.responseCode) ? input.responseCode : undefined;
    this.channelStatus = status;
    this.code = responseCode ?? (status !== undefined ? `http_${status}` : "delivery_failed");
    this.retryable = input.retryable === true || (status !== undefined && RETRYABLE_STATUSES.has(status));
    this.alreadyReported = responseCode !== undefined && ALREADY_REPORTED_CHANNEL_CODES.has(responseCode);
  }
}

export interface ConnectorIngressDependencies {
  credentials: typeof connectorCredentialRepository;
  apps: typeof connectorAppRepository;
  append: typeof dispatchProductMessageAppend;
  events?: typeof connectorEventArrived;
  linearVisible?: typeof linearEventVisible;
}

export const CONNECTOR_DELIVERY_EFFECTS = { append: dispatchProductMessageAppend, events: connectorEventArrived };
const DEFAULT_DEPENDENCIES: ConnectorIngressDependencies = {
  credentials: connectorCredentialRepository, apps: connectorAppRepository, ...CONNECTOR_DELIVERY_EFFECTS,
};
const NOT_FOUND = () => Response.json({ error: "Connector ingress not found" }, { status: 404 });
const TOO_LARGE = () => Response.json({ error: "Connector delivery is too large" }, { status: 413 });

type SignedDeliveryOk = Extract<ConnectorDeliveryResult, { ok: true }>;

export async function readSignedProviderDelivery(
  request: Request,
  receive: (delivery: { rawBody: string; headers: Headers; url: URL; credentials: Readonly<Record<string, string>> }) => Promise<ConnectorDeliveryResult>,
  credentials: Readonly<Record<string, string>>,
): Promise<{ rawBody: string; received: SignedDeliveryOk } | { response: Response }> {
  const bytes = await readBoundedRequestBody(request, MAX_DELIVERY_BYTES);
  if (!bytes) return { response: TOO_LARGE() };
  const rawBody = new TextDecoder().decode(bytes);
  const received = await receive({ rawBody, headers: request.headers, url: new URL(request.url), credentials });
  if (received.ok === "respond") return { response: received.response };
  if (!received.ok) return { response: Response.json({ error: received.error }, { status: received.status }) };
  return { rawBody, received };
}

export async function handleAppConnectorDelivery(
  input: { env: Env; request: Request; provider: ConnectorProvider | undefined },
  dependencies: ConnectorIngressDependencies = DEFAULT_DEPENDENCIES,
): Promise<Response> {
  const { env, request, provider } = input;
  if (!provider?.events || !["slack", "linear"].includes(provider.id)) return NOT_FOUND();
  const events = provider.events, client = oauthClient(env, provider.id);
  const signingSecret = trimmedConnectorEnv(env, `CONNECTOR_${provider.id.toUpperCase()}_SIGNING_SECRET`);
  if (!client || !signingSecret) return NOT_FOUND();
  const signed = await readSignedProviderDelivery(request, d => events.receive(d), { signingSecret });
  if ("response" in signed) return signed.response;
  const payload = parseJsonObject(signed.rawBody)!, apps = dependencies.apps(env);
  const installationId = provider.id === "slack" ? payload.team_id : payload.organizationId;
  const retirement = provider.id === "slack" ? slackRetirement(payload) : undefined;
  if (retirement) {
    if (typeof installationId !== "string" || !WORKSPACE_ID.test(installationId)) {
      return Response.json({ error: "Missing provider workspace" }, { status: 400 });
    }
    const retired = retirement.eventAt === undefined ? 0 : await apps.retireSlackWorkspace({
      requestId: crypto.randomUUID(), appClientId: client.clientId, installationId,
      at: new Date().toISOString(), eventAt: new Date(retirement.eventAt).toISOString(),
      limit: MAX_OAUTH_CONNECTIONS, uninstalled: retirement.uninstalled,
    });
    return Response.json({ ok: true, events: 0, delivered: 0, retired });
  }
  const { received: result } = signed;
  if (!result.events.length) return Response.json({ ok: true, events: 0, delivered: 0 });
  if (result.events.length > MAX_EVENTS_PER_DELIVERY) return Response.json({ error: "Too many connector events" }, { status: 413 });
  if (typeof installationId !== "string" || !WORKSPACE_ID.test(installationId)) {
    return Response.json({ error: "Missing provider workspace" }, { status: 400 });
  }
  const eventSeconds = payload.event_time;
  const eventAt = provider.id === "slack" && typeof eventSeconds === "number" && Number.isSafeInteger(eventSeconds) && eventSeconds > 0
    ? new Date(eventSeconds * 1000).toISOString() : undefined;
  const binding = { providerId: provider.id, appClientId: client.clientId, installationId, ...(eventAt ? { eventAt } : {}) };
  const query = () => apps.oauthEventConnections({ requestId: crypto.randomUUID(), ...binding, limit: MAX_OAUTH_CONNECTIONS });
  const visible = dependencies.linearVisible ?? linearEventVisible;
  let delivered = 0;
  for (const connection of await query()) {
    for (const event of result.events) {
      const proof = provider.id === "linear" ? await visible(env, connection.spaceId, event) : undefined;
      if (provider.id === "linear" && !proof) continue;
      const current = async () => (await query()).some(c =>
        c.connectionId === connection.connectionId
        && (!proof || (c.credentialVersion === proof.credentialVersion && c.grantGeneration === proof.grantGeneration)),
      );
      const append = proof || provider.id === "slack" ? currentConnectorAppend(dependencies.append, current) : dependencies.append;
      const scopedBinding = proof
        ? { ...binding, credentialVersion: proof.credentialVersion, ...(proof.grantGeneration ? { grantGeneration: proof.grantGeneration } : {}) }
        : binding;
      delivered += await deliverEvent(env, apps, append, provider.id, connection.connectionId, event, scopedBinding);
      if (dependencies.events && await current()) {
        await dependencies.events(env, { spaceId: connection.spaceId, provider: provider.id, event })
          .catch(() => console.error("Connector event did not reach its programs", provider.id));
      }
    }
  }
  return Response.json({ ok: true, events: result.events.length, delivered });
}

export async function handleConnectorDelivery(
  input: { env: Env; request: Request; provider: ConnectorProvider | undefined; spaceId: string; ingressKey: string },
  dependencies: ConnectorIngressDependencies = DEFAULT_DEPENDENCIES,
): Promise<Response> {
  const { env, request, provider } = input, manifest = provider ? getAppConnectorProvider(provider.id) : undefined;
  if (!provider?.events || !manifest || manifest.status !== "available") return NOT_FOUND();
  const bytes = await readBoundedRequestBody(request, MAX_DELIVERY_BYTES);
  if (!bytes) return TOO_LARGE();
  const resolved = await dependencies.credentials(env).resolve({ requestId: crypto.randomUUID(), spaceId: input.spaceId, providerId: provider.id });
  const expected = resolved?.values[INGRESS_KEY_FIELD];
  if (!resolved || resolved.status !== "configured" || !expected || !timingSafeEqual(expected, input.ingressKey)) return NOT_FOUND();
  const result = await provider.events.receive({
    rawBody: new TextDecoder().decode(bytes), headers: request.headers, url: new URL(request.url), credentials: resolved.values,
  });
  if (result.ok === "respond") return result.response;
  if (!result.ok) return Response.json({ error: result.error }, { status: result.status });
  const apps = dependencies.apps(env);
  let delivered = 0;
  for (const event of result.events.slice(0, MAX_EVENTS_PER_DELIVERY)) {
    delivered += await deliverEvent(env, apps, dependencies.append, provider.id, resolved.connectionId, event);
    await dependencies.events?.(env, { spaceId: resolved.spaceId, provider: provider.id, event })
      .catch((error: unknown) => console.error("Connector event did not reach its programs", error instanceof Error ? error.message : "unknown"));
  }
  return Response.json({ ok: true, events: result.events.length, delivered });
}

type RoomGrant = { appIdentity: string; chatSpace: string; grantGeneration: string };

export async function deliverEvent(
  env: Env, apps: ReturnType<typeof connectorAppRepository>, append: typeof dispatchProductMessageAppend,
  providerId: string, connectionId: string, event: ConnectorEvent,
  oauthBinding?: { providerId: string; appClientId: string; installationId: string; credentialVersion?: number; grantGeneration?: string; eventAt?: string },
  googleChatBinding?: RoomGrant, feishuBinding?: RoomGrant, telegramBinding?: RoomGrant,
  wecomBinding?: { appIdentity: string; companyDigest: string; grantGeneration: string }, teamsBinding?: RoomGrant,
): Promise<number> {
  const roomBinding = teamsBinding || googleChatBinding || feishuBinding || telegramBinding || wecomBinding;
  const bindingFields = {
    ...(oauthBinding ? { oauthBinding } : {}), ...(googleChatBinding ? { googleChatBinding } : {}),
    ...(feishuBinding ? { feishuBinding } : {}), ...(telegramBinding ? { telegramBinding } : {}),
    ...(wecomBinding ? { wecomBinding } : {}), ...(teamsBinding ? { teamsBinding } : {}),
  };
  const limit = roomBinding ? 32 : providerId === "sentry" ? 128 : MAX_ROUTES_PER_EVENT;
  const routes = new Map<string, Awaited<ReturnType<typeof apps.connectorEventRoutes>>[number]>();
  const routeGroups = await Promise.all([event.sourceRef, `${providerId}:*`].map(sourceRef =>
    apps.connectorEventRoutes({ requestId: crypto.randomUUID(), connectionId, sourceRef, limit, ...bindingFields }),
  ));
  for (const group of routeGroups) {
    for (const route of group) if (route.features.includes(event.feature) && !routes.has(route.channelId)) routes.set(route.channelId, route);
  }
  if (roomBinding && routes.size > 32) throw new Error("Google Chat delivery exceeds its route bound");
  return appendToRoutes(env, append, providerId, event, [...routes.values()]);
}

export const connectorEventMessageId = (providerId: string, eventId: string, channelId: string): string =>
  `app:${providerId}:${eventId}:${channelId}`.slice(0, 200);
export const connectorFactMessageId = (providerId: string, factKey: string, channelId: string): string =>
  `app:${providerId}:fact:${factKey}:${channelId}`.slice(0, 200);

export async function appendToRoutes(
  env: Env, append: typeof dispatchProductMessageAppend, providerId: string, event: ConnectorEvent,
  routes: { channelId: string; authorityRootUserId: string; spaceMetadata?: unknown }[], appMetadata?: Record<string, unknown>,
): Promise<number> {
  let delivered = 0;
  for (let offset = 0; offset < routes.length; offset += APPEND_BATCH) {
    const results = await Promise.all(routes.slice(offset, offset + APPEND_BATCH).map(async (route) => {
      const key = `${providerId}:${event.eventId}:${route.channelId}`;
      const messageId = event.factKey
        ? connectorFactMessageId(providerId, event.factKey, route.channelId)
        : connectorEventMessageId(providerId, event.eventId, route.channelId);
      const mergedMetadata: Record<string, unknown> = {
        ...appMetadata, ...(event.card ? { [EVENT_CARD_METADATA_KEY]: event.card } : {}),
        ...(event.factKey ? {
          xmatrixFactKey: event.factKey, xmatrixFactEventId: event.eventId,
          ...(event.factRank !== undefined ? { xmatrixFactRank: event.factRank } : {}),
        } : {}),
      };
      let response: Response | undefined, thrown: unknown;
      try {
        response = await append(env, route.channelId, {
          commandId: `product:connector-event:${key}`.slice(0, 200), messageId, channelId: route.channelId,
          body: (spaceLanguage(route.spaceMetadata) === "zh" ? event.localizedBody?.zh : undefined) ?? event.body,
          principal: { kind: "user", id: route.authorityRootUserId }, appAuthorId: providerId,
          ...(event.factKey ? { upsertFact: true } : {}),
          ...(Object.keys(mergedMetadata).length ? { residual: { appMetadata: mergedMetadata } } : {}),
        });
      } catch (error) { thrown = error; }
      if (response?.ok) return { ok: true as const };
      const body = response ? await response.clone().json().catch(() => null) as Record<string, unknown> | null : null;
      const responseCode = body && typeof body.code === "string" && SAFE_DELIVERY_CODE.test(body.code) ? body.code : undefined;
      return { ok: false as const, status: response?.status, responseCode, retryable: body?.retryable === true, cause: thrown };
    }));
    delivered += results.filter(r => r.ok).length;
    const failed = results.filter((v): v is Exclude<typeof v, { ok: true }> => !v.ok);
    if (failed.length) {
      const first = failed.find(item => !(item.responseCode && ALREADY_REPORTED_CHANNEL_CODES.has(item.responseCode))) ?? failed[0]!;
      throw new ConnectorChannelDeliveryError({
        channelStatus: first.status, responseCode: first.responseCode, cause: first.cause,
        retryable: failed.every(item => item.retryable || (item.status !== undefined && RETRYABLE_STATUSES.has(item.status))),
      });
    }
  }
  return delivered;
}

export const currentConnectorAppend = (
  append: typeof dispatchProductMessageAppend, current: () => Promise<boolean>,
): typeof dispatchProductMessageAppend =>
  async (...args) => (await current() ? append(...args) : new Response(null, { status: 503 }));

export async function deliverConnectorRoom<
  App, Input extends { app: App }, Binding extends { connectionId: string; spaceId: string; chatSpace: string; grantGeneration: string },
>(
  env: Env,
  rooms: {
    route: (input: Input) => Promise<Binding | null | undefined>;
    current: (input: { requestId: string; app: App; binding: Binding }) => Promise<boolean>;
  },
  input: Input, event: ConnectorEvent,
  scope: { provider: "teams" | "googlechat" | "feishu" | "telegram"; appIdentity: string; bestEffortEvents?: boolean },
  effects: typeof CONNECTOR_DELIVERY_EFFECTS & { apps: typeof connectorAppRepository; deliver: typeof deliverEvent },
) {
  const binding = await rooms.route(input);
  if (!binding) return;
  const current = () => rooms.current({ requestId: crypto.randomUUID(), app: input.app, binding });
  if (!await current()) return;
  const grant = { appIdentity: scope.appIdentity, chatSpace: binding.chatSpace, grantGeneration: binding.grantGeneration };
  await effects.deliver(
    env, effects.apps(env), currentConnectorAppend(effects.append, current), scope.provider, binding.connectionId, event,
    undefined,
    scope.provider === "googlechat" ? grant : undefined, scope.provider === "feishu" ? grant : undefined,
    scope.provider === "telegram" ? grant : undefined, undefined, scope.provider === "teams" ? grant : undefined,
  );
  if (await current()) {
    const publish = effects.events(env, { spaceId: binding.spaceId, provider: scope.provider, event });
    await (scope.bestEffortEvents === false
      ? publish : publish.catch(() => console.error("Connector event did not reach its programs", scope.provider)));
  }
}
