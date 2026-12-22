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
function notice(job: GmailRoutingJob, eventId: string, body: string): ConnectorEvent {
  return {
    eventId,
    sourceRef: `gmail:${job.selection.address}`,
    feature: "notice",
    summary: body,
    body,
    card: genericConnectorEventCard({
      providerId: "gmail",
      providerLabel: `Gmail · ${job.selection.address}`,
      feature: "notice",
      title: body,
    }),
  };
}
/** One message per new mail and Channel: the notification, carrying the connector's own read as its private result. */
async function deliver(env: Env, job: GmailRoutingJob, id: string, read: { credentials: Readonly<Record<string, string>>; mailbox: GmailMailbox }) {
  const repository = gmailRoutingRepository(env);
  // A Gmail read can outlast the claim lease; keep the lease this pass already holds.
  await repository.heartbeat(job);
  if (!await repository.current(job)) throw new ProviderRequestError(409,"Mailbox access changed");
  const eventId = `${job.id}:${id}`, feature = "message.received", sourceRef = `gmail:${job.selection.address}`;
  const targets = await routes(env, job, feature);
  const nornListening = await hasWaitingNornProgram(env, {
    spaceId: job.spaceId,
    matches: stream => appStream("gmail", feature)(stream) || eventsStream("gmail", feature, sourceRef)(stream),
    allowed: async program => program.authorityUserId === job.userId,
  });
  const autoRead = (targets.length || nornListening) ? await autoReadGmailMessage(env, { job, id, ...read }) : undefined;
  // Ownership can change while Gmail answers; a stale read is never stored or announced.
  if (!await repository.current(job)) throw new ProviderRequestError(409,"Mailbox access changed");
  // When an authorized Norn program listens for Gmail events, require structured headers before marking delivered so transient read failures retry cleanly.
  if (nornListening && (!autoRead || "unread" in autoRead)) {
    throw new ProviderRequestError(503, "Gmail message metadata could not be read for Norn listener; retry pending");
  }
  const privateRead = autoRead && "detail" in autoRead ? autoRead.detail : undefined;
  // Every copy is stored before any notification names it, so a retry never posts one without its result.
  if (privateRead !== undefined) await Promise.all(targets.map(route => writeConnectorPrivateResult(env, { channelId: route.channelId,
    spaceId: job.spaceId, ownerUserId: job.userId, messageId: connectorEventMessageId("gmail", eventId, route.channelId), detail: privateRead })));
  const body = `A new Gmail message is available in ${job.selection.address}. Read it with @gmail:read:${id}.`;
  const finalBody = autoRead && "unread" in autoRead ? `${body} ${autoRead.unread}` : body;
  const event: ConnectorEvent = {
    eventId,
    sourceRef,
    feature,
    summary: "A new Gmail message is available",
    body: finalBody,
    card: genericConnectorEventCard({
      providerId: "gmail",
      providerLabel: `Gmail · ${job.selection.address}`,
      feature,
      title: "New message",
      details: [autoRead && "unread" in autoRead ? autoRead.unread : `Message ID: ${id}`],
    }),
  };
  await post(env, job, event, feature, targets, privateRead === undefined ? undefined : { xmatrixPrivateConnectorResultOwner: job.userId });
  if (!await repository.current(job)) throw new ProviderRequestError(409,"Mailbox access changed");
  await connectorEventArrived(env, {
    spaceId: job.spaceId,
    provider: "gmail",
    event: { ...event, data: extractGmailEventData(id, job.selection.address, privateRead) },
    authorizedUserId: job.userId,
  }).catch(() => console.error("Connector event did not reach its programs", "gmail"));
  await repository.delivered(job,id);
}
async function process(env: Env, job: GmailRoutingJob) {
  const repository = gmailRoutingRepository(env);
  if (!await repository.current(job)) return "blocked" as const;
  const grant = await connectorCredentialRepository(env).resolve({ requestId: crypto.randomUUID(), spaceId: job.spaceId, providerId: "gmail" });
  const mailbox = grant?.values.mailboxes ? parseMailboxes(grant.values.mailboxes).find(row => row.account === job.selection.account &&
    row.address === job.selection.address && row.owner === job.selection.owner && row.owner === `user:${job.userId}`) : undefined;
  if (!grant || grant.version !== job.credentialVersion || grant.connectionGeneration !== job.generation || !mailbox) return "blocked" as const;
  if (!job.selection.refreshToken) return "blocked" as const;
  let accessToken="";
  if(job.mode==="poll") {
    if(job.selection.appIdentity!==await gmailPollIdentity(env))return "blocked" as const;
    let token=job.selection.pollToken;
    if(!token || token.expiresAt<Date.now()+120000) {
      const refreshed=await gmailPollToken(env,{grant_type:"refresh_token",refresh_token:job.selection.refreshToken},false);
      token={accessToken:refreshed.accessToken,expiresAt:refreshed.expiresAt};
      await repository.cachePollToken(job,token,refreshed.refreshToken);
    }
    await repository.polled(job,await gmailInboxFingerprint(token.accessToken));
    if(!job.pendingWake && !job.pageToken && job.nextSearchAt && Date.parse(job.nextSearchAt)>Date.now())return "done" as const;
  } else {
    if(job.selection.appIdentity!==await gmailWatchIdentity(env))return "blocked" as const;
    const token=await gmailWatchToken(env,{grant_type:"refresh_token",refresh_token:job.selection.refreshToken},false);
    accessToken=token.accessToken;
    if(job.renewAt && Date.parse(job.renewAt)<=Date.now()) {
      await verifyGmailWatchMailbox(accessToken,job.selection.address);
      const renewal=await renewGmailWatch(env,accessToken);
      await repository.renewed(job,renewal.expiresAt);
      // The new watch head never overwrites the last consumed history cursor.
    }
    if(!job.pendingWake)return "done" as const;
  }
  for (const id of await repository.pending(job)) await deliver(env,job,id,{credentials:grant.values,mailbox});
  let change: Awaited<ReturnType<typeof gmailIncomingChanges>>;
  try {change=await gmailIncomingChanges(accessToken,job.historyId,job.pageToken,job.mode==="poll" ?
    query=>gmailComposioNotificationGet(env,job.selection.account,job.spaceId,"/history",query) : undefined);}
  catch(error) {
    if(!(error instanceof ProviderRequestError) || error.status!==404)throw error;
    // Expired history cannot safely identify missed mail. Establish a fresh baseline,
    // explicitly disclose the gap, and never replay older emails as new events.
    const fresh=job.mode==="poll" ? {historyId:await gmailComposioBaseline(env,job.selection.account,job.spaceId,job.selection.address)} :
      await renewGmailWatch(env,accessToken);
    if(!await repository.current(job))return "blocked" as const;
    await post(env,job,notice(job,`gap:${job.id}:${job.historyId}`,`${job.selection.address}: Gmail notification history expired. Listening has resumed; some emails during the gap may not have triggered a notification. Search the mailbox to review them.`));
    if(!await repository.current(job))return "blocked" as const;
    await repository.stage(job,[],fresh.historyId);
    if("expiresAt" in fresh)await repository.renewed(job,fresh.expiresAt);
    else await repository.searched(job);
    return "done" as const;
  }
  if (!await repository.current(job)) return "blocked" as const;
  await repository.stage(job, change.messages, change.historyId, change.pageToken);
  for (const id of await repository.pending(job)) await deliver(env,job,id,{credentials:grant.values,mailbox});
  // Keep paging/retrying durably; do not advance the start cursor until the final page.
  if(change.pageToken || (await repository.pending(job)).length)return "continue" as const;
  if(job.mode==="poll")await repository.searched(job);
  return "done" as const;
}
function isDatabaseUnavailableError(error: unknown): boolean {
  return error instanceof DatabaseCircuitOpenError ||
    capacityRejectedAtStart(error) ||
    databaseReplayExhausted(error) ||
    lostBeforeCommit(error);
}

/** A bounded pass runs after a receipt, and the existing cron recovers unfinished durable work. */
export async function drainGmailNotifications(env: Env) {
  if (!env.GMAIL_WATCH_TOPIC && !gmailPollConfig(env)) return;
  const repository = gmailRoutingRepository(env);
  await repository.cleanup();
  const jobs=await repository.claim();
  let dbUnavailable = false;
  const run=async(job:GmailRoutingJob)=>{
    try { await repository.finish(job, await process(env,job)); }
    catch (error) {
      // 403 may be Gmail quota throttling; lease loss and delivery conflicts also retry.
      // Only definitive authorization failure retires the native grant.
      const revoked=error instanceof ProviderRequestError && error.status===401;
      // The mailbox fence only: this pass's own 409, or the routing repository's
      // gmail_routing_unavailable. It is an expected stop, not a failure to report.
      const fenced=(error instanceof ProviderRequestError && error.status===409) ||
        (!!error && typeof error==="object" && "code" in error && (error as {code:unknown}).code==="gmail_routing_unavailable");
      const unavailable = isDatabaseUnavailableError(error);
      if (unavailable) dbUnavailable = true;
      // XMATRIX-HUB-DP: a single transient upstream TimeoutError on the first durable
      // attempt is already scheduled for automatic retry; warn locally and escalate to
      // Sentry if a subsequent retry attempt still times out so persistent stalls surface.
      const firstAttemptTimeout = !unavailable && error instanceof Error && error.name === "TimeoutError" && job.attempts === 1;
      if (firstAttemptTimeout) {
        console.warn("Gmail notification pass timed out on first attempt; retry scheduled", { attempt: job.attempts });
      } else if (!revoked && !fenced) {
        reportGmailNotificationFailure(error, { attempt: job.attempts });
      }
      if(revoked && await repository.current(job)) {
        try {await post(env,job,notice(job,`stopped:${job.id}`,`${job.selection.address}: Gmail notifications need attention. Turn notifications on again in Apps → Gmail; existing search, read and reply remain available.`));}
        catch {await repository.finish(job,"retry");return;}
      }
      // XMATRIX-HUB-JX: when PG is already unavailable, let a failed retry-release
      // fall back to lease expiry instead of throwing a duplicate pass error.
      if (unavailable) {
        await repository.finish(job, "retry").catch((finishError: unknown) => {
          if (!isDatabaseUnavailableError(finishError)) throw finishError;
        });
      } else {
        await repository.finish(job, revoked ? "blocked" : "retry");
      }
    }
  };
  for(let offset=0;offset<jobs.length;offset+=4) {
    if (dbUnavailable) break;
    await Promise.all(jobs.slice(offset,offset+4).map(run));
  }
}
