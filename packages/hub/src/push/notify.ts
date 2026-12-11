import { PostgresPageRepository, PostgresPushDeviceRepository, type PushDevice } from "@xmatrix/db";
import {
  extractShareShortLinkMatches,
  messageReferenceLabels,
  pageReferencesIn,
  pageShortIdReferencesIn,
  sha256Hex,
} from "@xmatrix/protocol";

import { compactMessageBodyPreview, plainPreviewText } from "../message-body-preview";
import { createPostgresAuthorityDatabase } from "../postgres-authority-fleet";
import { POSTGRES_AUTHORITY_TIMEOUTS } from "../postgres-authority-http";
import type { Env } from "../types";
import { sendApns, type ApnsConfig } from "./apns";
import { PUSH_DELIVERY_BUDGET, withPushBudget } from "./delivery";
import { sendFcm, type FcmConfig, type FcmGrants } from "./fcm";
import type { PushOutcome } from "./outcome";
import { sendWebPush, type VapidKeys } from "./web-push";

/** What the Hub needs to push; each part is its own channel and absent parts are simply not sent on. */
export interface PushConfig {
  /** Browsers, by Web Push. */
  vapid?: VapidKeys;
  /** iPhones, by Apple's push service. */
  apns?: ApnsConfig;
  /** Android, by Firebase Cloud Messaging. */
  fcm?: FcmConfig;
}

const text = (value: unknown): string => typeof value === "string" ? value.trim() : "";
const part = (value: unknown): Record<string, unknown> | undefined =>
  value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : undefined;

function apnsConfig(raw: Record<string, unknown>): ApnsConfig {
  const config = { keyP8: text(raw.keyP8), keyId: text(raw.keyId), teamId: text(raw.teamId), topic: text(raw.topic) };
  const macTopic = text(raw.macTopic);
  const bundleId = /^[A-Za-z0-9.-]{3,200}$/u;
  if (!config.keyP8.includes("PRIVATE KEY") || !/^[A-Z0-9]{10}$/u.test(config.keyId) ||
      !/^[A-Z0-9]{10}$/u.test(config.teamId) || !bundleId.test(config.topic) || (macTopic && !bundleId.test(macTopic))) {
    throw new Error("PUSH_CONFIG.apns needs keyP8, keyId, teamId and topic");
  }
  return macTopic ? { ...config, macTopic } : config;
}

/** `fcm` is the service account's JSON key as Firebase issues it, or its three fields in camelCase. */
function fcmConfig(raw: Record<string, unknown>): FcmConfig {
  const config = { projectId: text(raw.projectId ?? raw.project_id), clientEmail: text(raw.clientEmail ?? raw.client_email),
    privateKey: text(raw.privateKey ?? raw.private_key) };
  if (!config.projectId || !config.clientEmail.includes("@") || !config.privateKey.includes("PRIVATE KEY")) {
    throw new Error("PUSH_CONFIG.fcm needs the service account's project_id, client_email and private_key");
  }
  return config;
}

/** `PUSH_CONFIG` as JSON. Unset or without a usable part: nothing is pushed, and clients are told so. */
export function pushConfig(raw: string | undefined): PushConfig {
  if (!raw?.trim()) return {};
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { throw new Error("PUSH_CONFIG is not valid JSON"); }
  const config = part(parsed) ?? {};
  const apns = part(config.apns), fcm = part(config.fcm);
  const rest = { ...(apns ? { apns: apnsConfig(apns) } : {}), ...(fcm ? { fcm: fcmConfig(fcm) } : {}) };
  const vapid = part(config.vapid);
  if (!vapid) return rest;
  const { publicKey, privateKey, subject } = vapid;
  if (typeof publicKey !== "string" || typeof privateKey !== "string" || typeof subject !== "string" ||
      !/^[A-Za-z0-9_-]{87}$/u.test(publicKey) || !/^[A-Za-z0-9_-]{43}$/u.test(privateKey) ||
      !/^(?:mailto:|https:\/\/)\S+$/u.test(subject)) {
    throw new Error("PUSH_CONFIG.vapid needs publicKey, privateKey and a mailto: or https: subject");
  }
  return { ...rest, vapid: { publicKey, privateKey, subject } };
}

export function pushDevices(env: Env): PostgresPushDeviceRepository {
  return new PostgresPushDeviceRepository(createPostgresAuthorityDatabase(env, {
    applicationName: "xmatrix-hub-push-devices", ...POSTGRES_AUTHORITY_TIMEOUTS,
  }));
}

/** What a client shows and where it goes: who wrote, what they said, and the conversation it is in. */
export interface PushNotification {
  channelId: string;
  messageId: string;
  title: string;
  body: string;
}

type DeliveryOutcome = PushOutcome | "skipped" | "expired" | "exception";
type DeliveryCounts = { sent: number; gone: number; failed: number };

// Counting, retirement and diagnostics describe the same outcome. Exception
// text is foreign data, not a diagnostic: it may carry URLs, tokens or people.
const DELIVERY_FACTS: Record<DeliveryOutcome, { counter?: keyof DeliveryCounts; reason?: string }> = {
  sent: { counter: "sent" },
  gone: { counter: "gone", reason: "the push service no longer recognizes this registration" },
  failed: { counter: "failed", reason: "refused or unanswered by its push service" },
  skipped: { reason: "the Hub holds no identity for this kind of device" },
  expired: { counter: "failed", reason: "notification delivery budget exhausted" },
  exception: { counter: "failed", reason: "delivery raised an exception" },
};

/**
 * Push one message to the devices of the people it is addressed to. Runs
 * after the message is delivered, never in its way: a failure here is logged
 * and a device its push service no longer knows is forgotten.
 */
export async function pushToPeople(input: {
  config: PushConfig;
  devices: Pick<PostgresPushDeviceRepository, "listForUsers" | "forget">;
  userIds: readonly string[];
  notification: PushNotification;
  send?: (device: PushDevice, payload: string, topic: string, signal: AbortSignal) => Promise<PushOutcome | "skipped">;
}): Promise<DeliveryCounts> {
  const result = { sent: 0, gone: 0, failed: 0 };
  const { vapid, apns, fcm } = input.config;
  if (input.userIds.length === 0 || (!vapid && !apns && !fcm)) return result;
  const requestId = crypto.randomUUID();
  const devices = await input.devices.listForUsers({ requestId, userIds: input.userIds });
  if (devices.length === 0) return result;
  const payload = JSON.stringify(input.notification);
  // A conversation's pushes collapse into its newest one; a topic is at most 32 URL-safe characters.
  const topic = (await sha256Hex(input.notification.channelId)).slice(0, 32);
  const { title, body: words, channelId, messageId } = input.notification;
  // Each device is reached on its own platform's service; one the Hub holds no identity for is skipped.
  // This batch's Android sends share one token grant while it is in flight.
  const fcmGrants: FcmGrants = new Map();
  const send = input.send ?? ((device, body, collapse, signal) => {
    if (device.platform === "webpush" && device.keys && vapid) return sendWebPush({
      vapid, subscription: { endpoint: device.token, keys: device.keys }, payload: body, topic: collapse, signal });
    const appleTopic = device.app === "mac" ? apns?.macTopic : apns?.topic;
    if (device.platform === "apns" && apns && appleTopic) return sendApns({
      config: apns, topic: appleTopic, deviceToken: device.token, title, body: words, data: { channelId, messageId }, collapseId: collapse, signal });
    if (device.platform === "fcm" && fcm) return sendFcm({
      config: fcm, deviceToken: device.token, title, body: words, data: { channelId, messageId }, collapseKey: collapse, signal,
      grants: fcmGrants });
    return Promise.resolve("skipped" as const);
  });
  const gone: string[] = [];
  const record = (device: PushDevice, outcome: DeliveryOutcome) => {
    const { counter, reason } = DELIVERY_FACTS[outcome];
    if (counter) result[counter] += 1;
    if (outcome === "gone") gone.push(device.deviceId);
    if (reason) console.warn("Push not delivered", {
      platform: device.platform, ...(device.app ? { app: device.app } : {}), reason,
    });
  };
  const deadlineAt = Date.now() + PUSH_DELIVERY_BUDGET.batchTimeoutMs;
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(devices.length, PUSH_DELIVERY_BUDGET.concurrency) }, async () => {
    while (next < devices.length) {
      const device = devices[next++];
      let outcome: DeliveryOutcome;
      try {
        const remaining = deadlineAt - Date.now();
        outcome = remaining <= 0 ? "expired" : await withPushBudget(signal => send(device, payload, topic, signal), undefined,
          Math.min(remaining, PUSH_DELIVERY_BUDGET.timeoutMs));
      } catch {
        outcome = "exception";
      }
      record(device, outcome);
    }
  }));
  if (gone.length > 0) await input.devices.forget({ requestId, deviceIds: gone });
  return result;
}

function replaceShortPageLinkLabels(
  text: string,
  shortPageTitle?: (publicId: string) => string | undefined,
  allowedOrigins?: readonly string[],
): string {
  if (!shortPageTitle) return text;
  const matches = extractShareShortLinkMatches(text, "page", allowedOrigins ? { allowedOrigins } : undefined);
  if (matches.length === 0) return text;
  let out = "";
  let cursor = 0;
  for (const match of matches) {
    if (match.start < cursor) continue;
    out += text.slice(cursor, match.start);
    const title = shortPageTitle(match.publicId)?.trim();
    out += title || match.raw;
    cursor = match.end;
  }
  out += text.slice(cursor);
  return out;
}

/**
 * The notification a delivered message becomes: its sender, and its text as a
 * list row would preview it, with each page reference drawn as `pageTitle`
 * names it for this reader ("Page" when it does not).
 */
export function messagePushNotification(channelId: string, payload: Record<string, unknown>,
  pageTitle?: (pageId: string) => string | undefined,
  shortPageTitle?: (publicId: string) => string | undefined,
  allowedOrigins?: readonly string[]): PushNotification | null {
  const messageId = typeof payload.messageId === "string" ? payload.messageId : "";
  const from = payload.from && typeof payload.from === "object" ? payload.from as Record<string, unknown> : {};
  const title = typeof from.label === "string" && from.label.trim() ? from.label.trim().slice(0, 120) : "xMatrix";
  const body = plainPreviewText(compactMessageBodyPreview(typeof payload.body === "string" ? payload.body : "",
    (text) => replaceShortPageLinkLabels(messageReferenceLabels(text, { page: pageTitle }), shortPageTitle, allowedOrigins))).slice(0, 300);
  return messageId && body ? { channelId, messageId, title, body } : null;
}

type PageTitles = Pick<PostgresPageRepository, "spaceOfConversation" | "tree">;

/**
 * Each reader's notifications, grouped by what they read: a referenced page
 * is named by its title only for a reader who can open it, as clients draw it.
 * A message without page references is one notification for everyone.
 */
export async function messagePushNotifications(input: {
  channelId: string;
  payload: Record<string, unknown>;
  userIds: readonly string[];
  pages: () => PageTitles;
  allowedOrigins?: readonly string[];
}): Promise<{ userIds: string[]; notification: PushNotification }[]> {
  const body = typeof input.payload.body === "string" ? input.payload.body : "";
  const referenced = new Set(pageReferencesIn(body));
  const shortReferenced = new Set(
    pageShortIdReferencesIn(body, input.allowedOrigins ? { allowedOrigins: input.allowedOrigins } : undefined),
  );
  const hasReferences = referenced.size > 0 || shortReferenced.size > 0;
  const pages = hasReferences ? input.pages() : undefined;
  const titlesFor = async (userId: string): Promise<{ byId: Map<string, string>; byShortId: Map<string, string> }> => {
    if (!pages) return { byId: new Map(), byShortId: new Map() };
    try {
      const principal = { kind: "user" as const, id: userId };
      const { spaceId } = await pages.spaceOfConversation({ requestId: crypto.randomUUID(),
        conversationId: input.channelId, principal });
      const { pages: tree } = await pages.tree({ requestId: crypto.randomUUID(), spaceId, principal });
      const byId = new Map<string, string>();
      const byShortId = new Map<string, string>();
      for (const page of tree) {
        if (referenced.has(page.pageId)) byId.set(page.pageId, page.title);
        if (page.publicId && shortReferenced.has(page.publicId)) byShortId.set(page.publicId, page.title);
      }
      return { byId, byShortId };
    } catch {
      // A reader whose pages cannot be read now still gets the message, its pages unnamed.
      return { byId: new Map(), byShortId: new Map() };
    }
  };
  const groups = new Map<string, { userIds: string[]; notification: PushNotification }>();
  const readers = !hasReferences ? [[...input.userIds]] : input.userIds.map((userId) => [userId]);
  for (const [index, titles] of (await Promise.all(readers.map((group) => titlesFor(group[0]!)))).entries()) {
    const notification = messagePushNotification(
      input.channelId,
      input.payload,
      (pageId) => titles.byId.get(pageId),
      (publicId) => titles.byShortId.get(publicId),
      input.allowedOrigins,
    );
    if (!notification) return [];
    const group = groups.get(notification.body) ?? { userIds: [], notification };
    group.userIds.push(...readers[index]!);
    groups.set(notification.body, group);
  }
  return [...groups.values()];
}

export function pageTitles(env: Env): PostgresPageRepository {
  return new PostgresPageRepository(createPostgresAuthorityDatabase(env, {
    applicationName: "xmatrix-hub-push-pages", ...POSTGRES_AUTHORITY_TIMEOUTS,
  }));
}
