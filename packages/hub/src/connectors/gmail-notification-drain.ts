import {
  DatabaseCircuitOpenError, capacityRejectedAtStart, databaseReplayExhausted, lostBeforeCommit,
  type GmailRoutingJob,
} from "@xmatrix/db";
import { genericConnectorEventCard } from "@xmatrix/protocol";
import type { Env } from "../types";
import { dispatchProductMessageAppend } from "../product-message-append";
import { connectorEventArrived } from "../outside-events";
import { hasWaitingNornProgram } from "../norn-events";
import { appStream, eventsStream } from "../norn-host";
import { extractGmailEventData } from "../norn-libraries";
import { connectorAppRepository, connectorCredentialRepository, gmailRoutingRepository } from "./credentials";
import { appendToRoutes, connectorEventMessageId } from "./event-ingress";
import type { ConnectorEvent } from "./provider";
import { parseMailboxes, type GmailMailbox } from "./gmail-mailboxes";
import { autoReadGmailMessage } from "./gmail-auto-read";
import { writeConnectorPrivateResult } from "./private-result-content";
import { gmailWatchIdentity,gmailWatchToken,renewGmailWatch,verifyGmailWatchMailbox } from "./gmail-watch-client";
import { gmailIncomingChanges } from "./gmail-notification-api";
import { ProviderRequestError } from "./http";
import { reportGmailNotificationFailure } from "./gmail-read-failure";
import { gmailPollConfig,gmailPollIdentity,gmailPollToken,gmailInboxFingerprint,
  gmailComposioBaseline,gmailComposioNotificationGet } from "./gmail-poll-client";

/* Like any connector event, a notification goes to the Channels subscribed to
   its mailbox (`@gmail:subscribe:<mailbox>` or `*`). A mailbox is private to its
   member, so only subscriptions that member or their Agents made receive it. */
async function routes(env: Env, job: GmailRoutingJob, feature?: string) {
  const apps = connectorAppRepository(env);
  const groups = await Promise.all([`gmail:${job.selection.address}`, "gmail:*"].map(sourceRef => apps.connectorEventRoutes({
    requestId: crypto.randomUUID(), connectionId: job.connectionId, sourceRef, limit: 100 })));
  const routes = new Map<string, (typeof groups)[number][number]>();
  for (const route of groups.flat()) {
    if (route.authorityRootUserId === job.userId && (!feature || route.features.includes(feature)) && !routes.has(route.channelId))
      routes.set(route.channelId, route);
  }
  return [...routes.values()];
}
async function post(env: Env, job: GmailRoutingJob, event: ConnectorEvent, feature?: string,
  deliverTo?: Awaited<ReturnType<typeof routes>>, appMetadata?: Record<string, unknown>) {
  const targets = deliverTo ?? await routes(env, job, feature);
  try { await appendToRoutes(env, dispatchProductMessageAppend, "gmail", event, targets, appMetadata); }
  catch { throw new ProviderRequestError(503, "Notification delivery failed"); }
  return targets;
}
const gmailCard = (job: GmailRoutingJob, feature: string, title: string, details?: string[]) =>
  genericConnectorEventCard({
    providerId: "gmail", providerLabel: `Gmail · ${job.selection.address}`, feature, title, ...(details ? { details } : {}),
  });

const notice = (job: GmailRoutingJob, eventId: string, body: string): ConnectorEvent => ({
  eventId, sourceRef: `gmail:${job.selection.address}`, feature: "notice", summary: body, body, card: gmailCard(job, "notice", body),
});

/** One message per new mail and Channel: the notification, carrying the connector's own read as its private result. */
async function deliver(env: Env, job: GmailRoutingJob, id: string, read: { credentials: Readonly<Record<string, string>>; mailbox: GmailMailbox }) {
  const repository = gmailRoutingRepository(env);
  const assertCurrent = async () => {
    if (!await repository.current(job)) throw new ProviderRequestError(409, "Mailbox access changed");
  };
  await repository.heartbeat(job);
  await assertCurrent();
  const eventId = `${job.id}:${id}`, feature = "message.received", sourceRef = `gmail:${job.selection.address}`;
  const targets = await routes(env, job, feature);
  const nornListening = await hasWaitingNornProgram(env, {
    spaceId: job.spaceId,
    matches: stream => appStream("gmail", feature)(stream) || eventsStream("gmail", feature, sourceRef)(stream),
    allowed: async program => program.authorityUserId === job.userId,
  });
  const autoRead = (targets.length || nornListening) ? await autoReadGmailMessage(env, { job, id, ...read }) : undefined;
  await assertCurrent();
  if (nornListening && (!autoRead || "unread" in autoRead)) {
    throw new ProviderRequestError(503, "Gmail message metadata could not be read for Norn listener; retry pending");
  }
  const privateRead = autoRead && "detail" in autoRead ? autoRead.detail : undefined;
  if (privateRead !== undefined) {
    await Promise.all(targets.map(route => writeConnectorPrivateResult(env, {
      channelId: route.channelId, spaceId: job.spaceId, ownerUserId: job.userId,
      messageId: connectorEventMessageId("gmail", eventId, route.channelId), detail: privateRead,
    })));
  }
  const body = `A new Gmail message is available in ${job.selection.address}. Read it with @gmail:read:${id}.`;
  const unread = autoRead && "unread" in autoRead ? autoRead.unread : undefined;
  const event: ConnectorEvent = {
    eventId, sourceRef, feature, summary: "A new Gmail message is available",
    body: unread ? `${body} ${unread}` : body,
    card: gmailCard(job, feature, "New message", [unread ?? `Message ID: ${id}`]),
  };
  await post(env, job, event, feature, targets, privateRead === undefined ? undefined : { xmatrixPrivateConnectorResultOwner: job.userId });
  await assertCurrent();
  await connectorEventArrived(env, {
    spaceId: job.spaceId, provider: "gmail", authorizedUserId: job.userId,
    event: { ...event, data: extractGmailEventData(id, job.selection.address, privateRead) },
  }).catch(() => console.error("Connector event did not reach its programs", "gmail"));
  await repository.delivered(job, id);
}

async function process(env: Env, job: GmailRoutingJob) {
  const repository = gmailRoutingRepository(env);
  if (!await repository.current(job)) return "blocked" as const;
  const grant = await connectorCredentialRepository(env).resolve({ requestId: crypto.randomUUID(), spaceId: job.spaceId, providerId: "gmail" });
  const mailbox = grant?.values.mailboxes ? parseMailboxes(grant.values.mailboxes).find(row =>
    row.account === job.selection.account && row.address === job.selection.address
    && row.owner === job.selection.owner && row.owner === `user:${job.userId}`) : undefined;
  if (!grant || grant.version !== job.credentialVersion || grant.connectionGeneration !== job.generation || !mailbox || !job.selection.refreshToken) {
    return "blocked" as const;
  }
  let accessToken = "";
  if (job.mode === "poll") {
    if (job.selection.appIdentity !== await gmailPollIdentity(env)) return "blocked" as const;
    let token = job.selection.pollToken;
    if (!token || token.expiresAt < Date.now() + 120_000) {
      const refreshed = await gmailPollToken(env, { grant_type: "refresh_token", refresh_token: job.selection.refreshToken }, false);
      token = { accessToken: refreshed.accessToken, expiresAt: refreshed.expiresAt };
      await repository.cachePollToken(job, token, refreshed.refreshToken);
    }
    await repository.polled(job, await gmailInboxFingerprint(token.accessToken));
    if (!job.pendingWake && !job.pageToken && job.nextSearchAt && Date.parse(job.nextSearchAt) > Date.now()) return "done" as const;
  } else {
    if (job.selection.appIdentity !== await gmailWatchIdentity(env)) return "blocked" as const;
    accessToken = (await gmailWatchToken(env, { grant_type: "refresh_token", refresh_token: job.selection.refreshToken }, false)).accessToken;
    if (job.renewAt && Date.parse(job.renewAt) <= Date.now()) {
      await verifyGmailWatchMailbox(accessToken, job.selection.address);
      await repository.renewed(job, (await renewGmailWatch(env, accessToken)).expiresAt);
    }
    if (!job.pendingWake) return "done" as const;
  }
  const deliverPending = async () => {
    for (const id of await repository.pending(job)) await deliver(env, job, id, { credentials: grant.values, mailbox });
  };
  await deliverPending();
  let change: Awaited<ReturnType<typeof gmailIncomingChanges>>;
  try {
    change = await gmailIncomingChanges(accessToken, job.historyId, job.pageToken,
      job.mode === "poll" ? query => gmailComposioNotificationGet(env, job.selection.account, job.spaceId, "/history", query) : undefined);
  } catch (error) {
    if (!(error instanceof ProviderRequestError) || error.status !== 404) throw error;
    const fresh = job.mode === "poll"
      ? { historyId: await gmailComposioBaseline(env, job.selection.account, job.spaceId, job.selection.address) }
      : await renewGmailWatch(env, accessToken);
    if (!await repository.current(job)) return "blocked" as const;
    await post(env, job, notice(job, `gap:${job.id}:${job.historyId}`,
      `${job.selection.address}: Gmail notification history expired. Listening has resumed; some emails during the gap `
        + `may not have triggered a notification. Search the mailbox to review them.`));
    if (!await repository.current(job)) return "blocked" as const;
    await repository.stage(job, [], fresh.historyId);
    if ("expiresAt" in fresh) await repository.renewed(job, fresh.expiresAt);
    else await repository.searched(job);
    return "done" as const;
  }
  if (!await repository.current(job)) return "blocked" as const;
  await repository.stage(job, change.messages, change.historyId, change.pageToken);
  await deliverPending();
  if (change.pageToken || (await repository.pending(job)).length) return "continue" as const;
  if (job.mode === "poll") await repository.searched(job);
  return "done" as const;
}

const isDatabaseUnavailableError = (error: unknown): boolean =>
  error instanceof DatabaseCircuitOpenError || capacityRejectedAtStart(error) || databaseReplayExhausted(error) || lostBeforeCommit(error);

/** A bounded pass runs after a receipt, and the existing cron recovers unfinished durable work. */
export async function drainGmailNotifications(env: Env) {
  if (!env.GMAIL_WATCH_TOPIC && !gmailPollConfig(env)) return;
  const repository = gmailRoutingRepository(env);
  await repository.cleanup();
  const jobs = await repository.claim();
  let dbUnavailable = false;
  const run = async (job: GmailRoutingJob) => {
    try { await repository.finish(job, await process(env, job)); }
    catch (error) {
      const revoked = error instanceof ProviderRequestError && error.status === 401;
      const fenced = (error instanceof ProviderRequestError && error.status === 409)
        || (!!error && typeof error === "object" && "code" in error && (error as { code: unknown }).code === "gmail_routing_unavailable");
      const unavailable = isDatabaseUnavailableError(error);
      if (unavailable) dbUnavailable = true;
      if (!unavailable && error instanceof Error && error.name === "TimeoutError" && job.attempts === 1) {
        console.warn("Gmail notification pass timed out on first attempt; retry scheduled", { attempt: job.attempts });
      } else if (!revoked && !fenced) {
        reportGmailNotificationFailure(error, { attempt: job.attempts });
      }
      if (revoked && await repository.current(job)) {
        try {
          await post(env, job, notice(job, `stopped:${job.id}`,
            `${job.selection.address}: Gmail notifications need attention. Turn notifications on again in Apps → Gmail; `
              + `existing search, read and reply remain available.`));
        } catch {
          await repository.finish(job, "retry");
          return;
        }
      }
      if (unavailable) {
        await repository.finish(job, "retry").catch((finishError: unknown) => {
          if (!isDatabaseUnavailableError(finishError)) throw finishError;
        });
      } else {
        await repository.finish(job, revoked ? "blocked" : "retry");
      }
    }
  };
  for (let offset = 0; offset < jobs.length && !dbUnavailable; offset += 4) {
    await Promise.all(jobs.slice(offset, offset + 4).map(run));
  }
}
