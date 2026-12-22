import {
  appStoreConnectEventCard as mbtAppStoreConnectEventCard,
  genericConnectorEventCard as mbtGenericConnectorEventCard,
  legacyConnectorEventCard as mbtLegacyConnectorEventCard,
  legacyConnectorEventFactIdentity as mbtLegacyConnectorEventFactIdentity,
  type MbtAppStoreCardInput,
} from "#mbt/feed_cards";
import { APP_CONNECTOR_PROVIDER_MANIFESTS } from "./app-connector-manifests.js";
import { blockFoldOf } from "./block-fold.js";
import { channelActivityOf } from "./channel-activity.js";
import { eventCardOf, type EventCard } from "./event-card.js";
import { githubPullRequestFactOf } from "./github-pull-request-fact.js";
import { githubWorkflowRunFactOf } from "./github-workflow-run-fact.js";
import { isSpaceLiveSourceMetadata } from "./space-flow-subscription.js";

const PROVIDER_NAMES = new Map<string, string>(
  APP_CONNECTOR_PROVIDER_MANIFESTS.map((manifest) => [manifest.id, manifest.name]),
);

function cleanPlain<T>(value: T): T {
  if (Array.isArray(value)) return value.map(cleanPlain) as T;
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) if (v !== undefined) out[k] = cleanPlain(v);
    return out as T;
  }
  return value;
}

function providerNameOfSender(senderId: string | undefined): string | undefined {
  return senderId?.startsWith("app:") ? PROVIDER_NAMES.get(senderId.slice(4)) : undefined;
}

export type AppStoreConnectCardInput =
  | { kind: "version"; app?: string; previous?: string; next: string; url?: string }
  | { kind: "build"; app?: string; next: string; url?: string }
  | { kind: "beta"; app?: string; previous?: string; next: string; url?: string }
  | {
      kind: "feedback"; app?: string; feedbackKind: "crash" | "screenshot"; feedbackId?: string;
      build?: string; device?: string; os?: string; comment?: string; screenshotCount?: number; url?: string;
    }
  | {
      kind: "commerce"; app?: string; productKind: "subscription" | "inAppPurchase";
      previous?: string; next: string; productId?: string; url?: string;
    };

export function appStoreConnectEventCard(input: AppStoreConnectCardInput): EventCard {
  return cleanPlain(mbtAppStoreConnectEventCard(input as MbtAppStoreCardInput)) as unknown as EventCard;
}

export interface GenericConnectorCardInput {
  readonly providerId?: string; readonly providerLabel: string; readonly feature?: string;
  readonly title: string; readonly url?: string; readonly details?: readonly (string | undefined)[]; readonly excerpt?: string;
}

export function genericConnectorEventCard(input: GenericConnectorCardInput): EventCard {
  const details = (input.details ?? []).filter((d): d is string => typeof d === "string");
  const providerName = input.providerId ? PROVIDER_NAMES.get(input.providerId) : undefined;
  return cleanPlain(
    mbtGenericConnectorEventCard(input.providerId, providerName, input.providerLabel, input.feature, input.title, input.url, details, input.excerpt),
  ) as unknown as EventCard;
}

export const GITHUB_RELEASE_ACTION_RANKS: Readonly<Record<string, number>> = {
  created: 10, prereleased: 20, published: 30, released: 30, edited: 35, unpublished: 40, deleted: 50,
};

export function legacyConnectorEventFactIdentity(
  senderId: string | undefined,
  body: string,
): { factKey: string; factRank?: number } | undefined {
  const res = mbtLegacyConnectorEventFactIdentity(senderId, providerNameOfSender(senderId), body);
  return res ? cleanPlain(res) : undefined;
}

export function hasValidAppMessagePresentation(metadata: unknown): boolean {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return false;
  const record = metadata as Record<string, unknown>;
  return Boolean(
    eventCardOf(record) || githubPullRequestFactOf(record) || githubWorkflowRunFactOf(record) ||
    isSpaceLiveSourceMetadata(record) || blockFoldOf(record) || channelActivityOf(record) ||
    record.xmatrixProvenance === "system_fact" ||
    (typeof record.xmatrixPrivateConnectorResultOwner === "string" && record.xmatrixPrivateConnectorResultOwner.trim().length > 0),
  );
}

export function legacyConnectorEventCard(senderId: string | undefined, body: string): EventCard | undefined {
  const res = mbtLegacyConnectorEventCard(senderId, providerNameOfSender(senderId), body);
  return res ? (cleanPlain(res) as unknown as EventCard) : undefined;
}
