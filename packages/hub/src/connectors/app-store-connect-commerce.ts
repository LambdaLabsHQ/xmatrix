import type { AppleCommerceState, AppleCommerceJob, AppleCommerceChange } from "@xmatrix/db";
import { linkDatabaseFailures } from "@xmatrix/db";
import { appStoreConnectEventCard } from "@xmatrix/protocol";
import type { Env } from "../types";
import { dispatchProductMessageAppend } from "../product-message-append";
import { connectorEventArrived } from "../outside-events";
import { appStoreConnect, appleApp, type AppStoreConnectApi, type AppleResource } from "./app-store-connect-api";
import { appleCommerceRepository, connectorCredentialRepository } from "./credentials";
import { appendToRoutes } from "./event-ingress";
import { connectorEvent, text } from "./event-format";
import { appOnly } from "./app-store-connect-web";
import type { ConnectorAction } from "./provider";
import { ProviderRequestError } from "./http";
import { appleCommerceWatchPhase, classifyAppleCommerceWatchFailure, markAppleCommerceWatchPhase,
  recordAppleCommerceWatchFailure, type AppleCommerceWatchEvidence } from "./apple-commerce-watch-failure";

/** A complete bounded collection, never the truncated result of a page cap. */
async function collection(api: AppStoreConnectApi, path: string, type: string) {
  const { rows } = await api.listComplete(path, {}, { pages: 3, incompleteMessage: "Apple commerce history exceeds its page bound; snapshot unchanged" });
  if (rows.length > 600 || rows.some(row => row.type !== type || !/^[A-Za-z0-9-]{1,100}$/u.test(row.id))) {
    throw new ProviderRequestError(502, "Apple omitted commerce resource identity");
  }
  return rows;
}

/** Public product states are the account's current commerce review state. */
export async function readAppleCommerceStates(api: AppStoreConnectApi, appId: string): Promise<AppleCommerceState[]> {
  const root = `/v1/apps/${encodeURIComponent(appId)}`;
  const groups = await collection(api, `${root}/subscriptionGroups?fields[subscriptionGroups]=referenceName&limit=200`, "subscriptionGroups");
  if (groups.length > 20) throw new ProviderRequestError(502, "Commerce polling supports at most 20 subscription groups per app");
  const result: AppleCommerceState[] = [], seen = new Set<string>();
  const add = (kind: AppleCommerceState["kind"], rows: AppleResource[]) => {
    for (const row of rows) {
      const state = text(row.attributes.state), id = `${kind}:${row.id}`;
      if (!/^[A-Z][A-Z0-9_]{0,63}$/u.test(state) || seen.has(id)) throw new ProviderRequestError(502, "Ambiguous Apple commerce state");
      seen.add(id); result.push({ kind, id: row.id, state });
      if (result.length > 500) throw new ProviderRequestError(502, "Commerce polling exceeds 500 products; snapshot unchanged");
    }
  };
  for (const group of groups) add("subscription", await collection(api,
    `/v1/subscriptionGroups/${encodeURIComponent(group.id)}/subscriptions?fields[subscriptions]=state&limit=200`, "subscriptions"));
  add("inAppPurchase", await collection(api, `${root}/inAppPurchasesV2?fields[inAppPurchases]=state&limit=200`, "inAppPurchases"));
  return result;
}
function event(job: AppleCommerceJob, change: AppleCommerceChange) {
  const bundle = job.sourceRef.slice("appstoreconnect:".length);
  return connectorEvent({ eventId: `commerce:${job.watchId}:${change.sequence}`,
    factKey: `commerce:${change.kind}:${change.id}`, sourceRef: job.sourceRef,
    feature: "commerce", summary: `${bundle}: ${change.kind} ${change.id} ${change.previous} → ${change.state}`,
    provider: `App Store Connect · ${bundle}`, title: `${change.kind} review state ${change.previous} → ${change.state}`,
    details: [`Apple product id: ${change.id}. Read subscriptions or in_app_purchases for product names.`],
    card: appStoreConnectEventCard({
      kind: "commerce",
      app: bundle,
      productKind: change.kind,
      previous: change.previous,
      next: change.state,
      productId: change.id,
    }),
  });
}
async function process(env: Env, job: AppleCommerceJob) {
  const repository = appleCommerceRepository(env);
  let phase: AppleCommerceWatchEvidence["phase"] = "current";
  try {
    if (!await repository.current(job)) return;
    phase = "grant";
    const grant = await connectorCredentialRepository(env).resolve({ requestId: crypto.randomUUID(), spaceId: job.spaceId, providerId: "appstoreconnect" });
    if (!grant || grant.version !== job.credentialVersion || grant.connectionGeneration !== job.generation) return;
    let pending = job.pending;
    if (!pending.length) {
      phase = "app";
      const api = appStoreConnect(grant.values), app = await appleApp(api, job.sourceRef.slice("appstoreconnect:".length));
      phase = "snapshot";
      const states = await readAppleCommerceStates(api, app.id);
      phase = "stage";
      pending = await repository.stage(job, states);
    }
    for (const change of pending.slice(0, 10)) {
      phase = "current";
      if (!await repository.current(job)) return;
      phase = "route";
      const route = await repository.route(job);
      if (!route) return;
      phase = "deliver";
      const notice = event(job,change);
      await appendToRoutes(env,dispatchProductMessageAppend,"appstoreconnect",notice,[route]);
      phase = "current";
      if (!await repository.current(job)) return;
      phase = "automation";
      await connectorEventArrived(env,{ spaceId: job.spaceId,provider:"appstoreconnect",event:notice,authorizedUserId:job.userId })
        .catch(() => console.error("Connector event did not reach its programs", "appstoreconnect"));
      phase = "delivered";
      await repository.delivered(job,change.sequence);
    }
    return pending.length > 10;
  } catch (error) {
    markAppleCommerceWatchPhase(error, phase);
    throw error;
  }
}

/** Independent cron invocation keeps provider polling out of the maintenance invocation's connection budget. */
export async function drainAppleCommerce(env: Env) {
  const repository = appleCommerceRepository(env), jobs = await repository.claim();
  const captured: { error: unknown; phase: AppleCommerceWatchEvidence["phase"]; retryRecorded: boolean }[] = [];
  let failures = 0;
  for (let offset = 0; offset < jobs.length; offset += 4) {
    const results = await Promise.allSettled(jobs.slice(offset,offset+4).map(async job => {
      let retry = true, failure: unknown;
      try { retry = Boolean(await process(env,job)); }
      catch (error) { failure = error; }
      let finishError: unknown;
      try { await repository.finish(job,retry); }
      catch (error) { finishError = error; }
      return { failure, finishError };
    }));
    for (const result of results) {
      if (result.status === "rejected") {
        failures += 1;
        captured.push({ error: result.reason, phase: "unknown", retryRecorded: false });
        continue;
      }
      const { failure, finishError } = result.value;
      if (!failure && finishError === undefined) continue;
      failures += 1;
      if (failure) captured.push({ error: failure, phase: appleCommerceWatchPhase(failure), retryRecorded: finishError === undefined });
      if (finishError !== undefined) captured.push({ error: finishError, phase: "finish", retryRecorded: false });
    }
  }
  if (!failures) return;
  const reported = new ProviderRequestError(503,`${failures} Apple commerce watches will retry; no snapshot or pending event was discarded`);
  recordAppleCommerceWatchFailure(reported, captured.slice(0, 8).map(row =>
    classifyAppleCommerceWatchFailure(row.error, row.phase, row.retryRecorded)));
  linkDatabaseFailures(reported, new AggregateError(captured.map(row => row.error)));
  throw reported;
}

export function appleCommerceStatusCapability(env:Env,scope:{spaceId:string;channelId:string;userId:string}) {
  return { async status(bundleId:string) {
    const state=await appleCommerceRepository(env).status({...scope,sourceRef:`appstoreconnect:${bundleId.toLowerCase()}`});
    if(!state)return `${bundleId}: commerce notifications are not active in this Channel. Subscribe with the commerce feature to enable them.`;
    return `${bundleId}: commerce notifications enabled; ${state.observedAt ? `last observed ${state.observedAt}, ${state.products} products` : "initial baseline pending"}; `+
      `${state.pending} pending changes${state.retrying ? "; retry/work pending":""}. Next eligible observation ${state.nextPollAt ?? "next scheduled pass"}; backlog can delay it.`;
  } };
}
export const APP_STORE_CONNECT_COMMERCE_ACTIONS:Record<string,ConnectorAction>={
  commerce_status:{effect:"read",requires:[],parse:appOnly,async execute(context,input){
    if(!context.appleCommerce)throw new ProviderRequestError(503,"Commerce notification status is unavailable");
    return {summary:await context.appleCommerce.status(input.app!)};
  }},
};
