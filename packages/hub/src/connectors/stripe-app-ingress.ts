import type { Env } from "../types";
import { connectorAppRepository, connectorCredentialRepository, connectorStripeAccountRepository } from "./credentials";
import type { PostgresStripeAccountRepository } from "@xmatrix/db";
import { trimmedConnectorEnv } from "./connector-env";
import { CONNECTOR_DELIVERY_EFFECTS, currentConnectorAppend, deliverEvent, readSignedProviderDelivery,
  type ConnectorIngressDependencies } from "./event-ingress";
import { parseJsonObject } from "./event-format";
import { oauthClient } from "./oauth";
import { connectorProvider } from "./registry";
import { STRIPE_ACCOUNT_ID } from "./stripe-oauth";
import type { ConnectorEvent } from "./provider";

export type StripeIngressDependencies = ConnectorIngressDependencies & {
  accounts: (env: Env) => Pick<PostgresStripeAccountRepository, "eventConnections" | "retireAccount">;
};
const DEPENDENCIES: StripeIngressDependencies = {
  apps: connectorAppRepository, credentials: connectorCredentialRepository,
  accounts: connectorStripeAccountRepository, ...CONNECTOR_DELIVERY_EFFECTS,
};
const MAX_CONNECTIONS = 50;

export async function handleStripeAppDelivery(input: { env: Env; request: Request },
  dependencies: StripeIngressDependencies = DEPENDENCIES): Promise<Response> {
  const { env, request } = input, client = oauthClient(env, "stripe"), provider = connectorProvider("stripe");
  const secret = trimmedConnectorEnv(env, "CONNECTOR_STRIPE_SIGNING_SECRET");
  if (!client || !provider?.events || !secret) return Response.json({ error: "Connector ingress not found" }, { status: 404 });
  const signed = await readSignedProviderDelivery(request, d => provider.events!.receive(d), { signingSecret: secret });
  if ("response" in signed) return signed.response;
  const payload = parseJsonObject(signed.rawBody)!, account = payload.account;
  if (account === undefined || account === null || account === "") return Response.json({ ok: true, events: 0, delivered: 0 });
  if (typeof account !== "string" || !STRIPE_ACCOUNT_ID.test(account)) return Response.json({ error: "Missing Stripe account" }, { status: 400 });
  if (payload.type === "account.application.deauthorized") {
    const created = payload.created;
    if (typeof created !== "number" || !Number.isSafeInteger(created) || created <= 0) return Response.json({ error: "Missing Stripe event time" },
      { status: 400 });
    const retired = await dependencies.accounts(env).retireAccount({
      appClientId: client.clientId, accountId: account, eventAt: new Date(created * 1_000).toISOString(), limit: MAX_CONNECTIONS,
    });
    return Response.json({ ok: true, events: 0, delivered: 0, retired });
  }
  if (!signed.received.events.length) return Response.json({ ok: true, events: 0, delivered: 0 });
  const delivered = await deliverStripeAccountEvents(env, dependencies, client.clientId, account, signed.received.events);
  return Response.json({ ok: true, events: signed.received.events.length, delivered });
}

type StripeEventConnection = Awaited<ReturnType<PostgresStripeAccountRepository["eventConnections"]>>[number];

export async function deliverStripeAccountEvents(
  env: Env, dependencies: StripeIngressDependencies, appClientId: string, accountId: string,
  events: ConnectorEvent[], confirm?: (connection: StripeEventConnection) => Promise<ConnectorEvent[]>,
): Promise<number> {
  const apps = dependencies.apps(env), binding = { providerId: "stripe", appClientId, installationId: accountId };
  const query = () => dependencies.accounts(env).eventConnections({ appClientId, accountId, limit: MAX_CONNECTIONS });
  let delivered = 0;
  for (const connection of await query()) {
    const confirmed = confirm ? await confirm(connection) : events;
    const current = async () => (await query()).some(c => c.connectionId === connection.connectionId && c.grantGeneration === connection.grantGeneration);
    for (const event of confirmed) {
      if (!await current()) continue;
      delivered += await deliverEvent(
        env, apps, currentConnectorAppend(dependencies.append, current), "stripe", connection.connectionId, event,
        { ...binding, grantGeneration: connection.grantGeneration },
      );
      if (dependencies.events && await current()) {
        await dependencies.events(env, { spaceId: connection.spaceId, provider: "stripe", event })
          .catch(() => console.error("Connector event did not reach its programs", "stripe"));
      }
    }
  }
  return delivered;
}
