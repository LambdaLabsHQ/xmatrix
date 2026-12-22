import type { SentryEventJob } from "@xmatrix/db";
import { sha256Hex } from "@xmatrix/protocol";
import { connectorEventArrived } from "../outside-events";
import { dispatchProductMessageAppend } from "../product-message-append";
import type { Env } from "../types";
import { connectorAppRepository, connectorCredentialRepository, connectorSentryEventRepository } from "./credentials";
import { connectionCredentials } from "./connection-credentials";
import { connectorEvent, record } from "./event-format";
import { ConnectorChannelDeliveryError, deliverEvent } from "./event-ingress";
import { providerJson, ProviderRequestError } from "./http";
import { sentryInstallationClient, validateSentryInstallationCredentials, verifySentryInstallation } from "./sentry-installation";

export interface SentryDrainDependencies {
  receipts: typeof connectorSentryEventRepository;
  credentials: typeof connectorCredentialRepository;
  refresh: typeof connectionCredentials;
  verify: typeof verifySentryInstallation;
  request: typeof providerJson;
  apps: typeof connectorAppRepository;
  append: typeof dispatchProductMessageAppend;
  events: typeof connectorEventArrived;
}
const defaults: SentryDrainDependencies = { receipts: connectorSentryEventRepository, credentials: connectorCredentialRepository,
  refresh: connectionCredentials, verify: verifySentryInstallation, request: providerJson, apps: connectorAppRepository,
  append: dispatchProductMessageAppend, events: connectorEventArrived };
const ISSUE_FEATURES: Record<string, string> = { created: "issue.created", resolved: "issue.resolved", unresolved: "issue.regressed",
  assigned: "issue.assigned", ignored: "issue.ignored", archived: "issue.ignored" };
type DrainStage = "binding" | "refresh" | "credentials" | "installation" | "project" | "channel" | "automation";

/** A short code-defined class or code, never a message that may carry private content. */
function failureClass(error: unknown): string | undefined {
  if (!error || typeof error !== "object") return undefined;
  const field = (key: "name" | "code"): string => {
    const value = (error as Record<string, unknown>)[key];
    return typeof value === "string" && /^[A-Za-z0-9_.:-]{1,60}$/u.test(value) ? value : "";
  };
  // ProviderRequestError already reports its provider status; the generic
  // Error name says nothing about what failed.
  const classified = [field("name"), field("code")]
    .filter(value => value !== "" && value !== "Error" && value !== "ProviderRequestError");
  return classified.length ? classified.join(":") : undefined;
}

const warnOnlyDrainFailure = (error: unknown): boolean =>
  (error instanceof ProviderRequestError && [429, 502, 503, 504].includes(error.status))
  || (error instanceof ConnectorChannelDeliveryError && error.alreadyReported);

/** Bounded, durable claim. Both post-commit wake and minute recovery use this same primary App owner. */
export async function drainSentryEvents(env: Env, dependencies: SentryDrainDependencies = defaults): Promise<void> {
  const client = sentryInstallationClient(env);
  if (!client) return;
  const receipts = dependencies.receipts(env);
  const jobs = await receipts.claim({ requestId: crypto.randomUUID(), appClientId: client.clientId, appUuid: client.appUuid });
  const refreshes = new Map<string, ReturnType<typeof connectionCredentials>>();
  const shared: SentryDrainDependencies = {
    ...dependencies,
    refresh: (refreshEnv, spaceId, providerId) => {
      if (!refreshes.has(spaceId)) refreshes.set(spaceId, dependencies.refresh(refreshEnv, spaceId, providerId));
      return refreshes.get(spaceId)!;
    },
  };
  await Promise.all(jobs.map(async job => {
    let outcome: "done" | "obsolete" | "retry" = "retry";
    const progress: { stage: DrainStage } = { stage: "binding" };
    try {
      outcome = await deliverSentryJob(env, job, shared, progress) ? "done" : "obsolete";
    } catch (error) {
      const classified = failureClass(error);
      const facts = {
        stage: progress.stage, ...(classified ? { errorClass: classified } : {}),
        ...(error instanceof ProviderRequestError && Number.isInteger(error.status) && error.status >= 100 && error.status <= 599
          ? { providerStatus: error.status } : {}),
        ...(error instanceof ConnectorChannelDeliveryError && error.channelStatus !== undefined
          ? { channelStatus: error.channelStatus } : {}),
      };
      (warnOnlyDrainFailure(error) ? console.warn : console.error)("Sentry event attempt failed", facts);
    }
    await receipts.finish({ ...job, requestId: crypto.randomUUID(), outcome });
  }));
}

async function deliverSentryJob(
  env: Env, job: SentryEventJob, dependencies: SentryDrainDependencies, progress: { stage: DrainStage },
): Promise<boolean> {
  const receipts = dependencies.receipts(env);
  const current = () => receipts.current({ ...job, requestId: crypto.randomUUID() });
  if (!await current()) return false;
  progress.stage = "refresh";
  await dependencies.refresh(env, job.spaceId, "sentry");
  progress.stage = "binding";
  const binding = await current();
  if (!binding) return false;
  progress.stage = "credentials";
  const resolved = await dependencies.credentials(env).resolve({ requestId: crypto.randomUUID(), spaceId: job.spaceId, providerId: "sentry" });
  if (!resolved || resolved.connectionId !== job.connectionId || resolved.status !== "configured" || resolved.version !== binding.credentialVersion) {
    throw new Error("Sentry grant changed during drain");
  }
  const fields = resolved.values;
  validateSentryInstallationCredentials(fields);
  if (fields.oauthClientId !== job.appClientId || fields.oauthAppUuid !== job.appUuid || fields.oauthInstallationId !== job.installationId) return false;
  progress.stage = "installation";
  await dependencies.verify(fields);
  const identity = job.identity, org = fields.oauthOrganization!;
  if ((identity.organizationId && identity.organizationId !== fields.oauthOrganizationId)
    || (identity.organizationSlug && identity.organizationSlug !== org)) return false;
  const projects = identity.projects ?? [identity.projectSlug!];
  for (const slug of projects) {
    progress.stage = "project";
    const project = await dependencies.request(
      `https://sentry.io/api/0/projects/${encodeURIComponent(org)}/${encodeURIComponent(slug)}/`,
      { headers: { authorization: `Bearer ${fields.oauthToken}` } },
    );
    const organization = record(project.organization);
    if (project.slug !== slug || String(organization.id) !== fields.oauthOrganizationId || organization.slug !== org
      || (identity.projectId && String(project.id) !== identity.projectId)) return false;
  }
  const checkVersion = async (err: string) => {
    progress.stage = "binding";
    const live = await current();
    if (!live) return undefined;
    if (live.credentialVersion !== resolved.version) throw new Error(err);
    return live;
  };
  const feature = identity.kind === "issue" ? ISSUE_FEATURES[identity.action]! : "alert";
  const subject = `${identity.kind === "issue" ? "Issue" : identity.kind === "event_alert" ? "Event alert" : "Metric alert"} ${identity.objectId}`;
  const url = `https://sentry.io/organizations/${org}/${identity.kind === "issue" ? `issues/${identity.objectId}/`
    : identity.kind === "event_alert" ? `issues/?project=${identity.projectId}&query=${identity.objectId}` : "alerts/"}`;
  for (const slug of projects) {
    const fresh = await checkVersion("Sentry credentials changed during provider proof");
    if (!fresh) return false;
    const event = connectorEvent({
      eventId: await sha256Hex(`${job.deliveryDigest}:${slug}`), factKey: `${identity.kind}:${identity.objectId}`,
      sourceRef: `sentry:${slug}`, feature, summary: `${subject} ${identity.action}`,
      provider: `Sentry · ${slug}`, title: `${subject} ${identity.action}`, url,
    });
    const append: typeof dispatchProductMessageAppend = async (...args) => {
      const live = await current();
      return !live || live.credentialVersion !== resolved.version ? new Response(null, { status: 503 }) : dependencies.append(...args);
    };
    progress.stage = "channel";
    await deliverEvent(env, dependencies.apps(env), append, "sentry", job.connectionId, event, {
      providerId: "sentry", appClientId: job.appClientId, installationId: job.installationId,
      credentialVersion: fresh.credentialVersion, grantGeneration: job.grantGeneration,
    });
    if (!await checkVersion("Sentry credentials changed before event delivery")) return false;
    progress.stage = "automation";
    await dependencies.events(env, { spaceId: job.spaceId, provider: "sentry", event });
  }
  return true;
}
