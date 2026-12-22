import {
  githubDeliveryExcepted as mbtGithubDeliveryExcepted,
  githubFeatureForWebhookEvent as mbtGithubFeatureForWebhookEvent,
  githubIssueSourceRef as mbtGithubIssueSourceRef,
  githubIssueUnsubscribeFeaturesFromCommand as mbtGithubIssueUnsubscribeFeaturesFromCommand,
  githubRepositoryIsPublic as mbtGithubRepositoryIsPublic,
  githubRepositoryWebhookEventSpec as mbtGithubRepositoryWebhookEventSpec,
  githubSubscriptionAnchor as mbtGithubSubscriptionAnchor,
  githubSubscriptionExceptions as mbtGithubSubscriptionExceptions,
  githubSubscriptionSelectionFromCommand as mbtGithubSubscriptionSelectionFromCommand,
  githubSubscriptionSubscribers as mbtGithubSubscriptionSubscribers,
  githubWebhookMessageBody as mbtGithubWebhookMessageBody,
  githubWebhookRepositoryIdentity as mbtGithubWebhookRepositoryIdentity,
  nextGitHubRepositoryFeatures as mbtNextGitHubRepositoryFeatures,
  withGitHubSubscriptionAnchor as mbtWithGitHubSubscriptionAnchor,
  withGitHubSubscriptionSubscribers as mbtWithGitHubSubscriptionSubscribers,
} from "#mbt/domain_policies";
import {
  genericConnectorEventCard,
  GITHUB_DEFAULT_REPOSITORY_FEATURES,
  GITHUB_RELEASE_ACTION_RANKS,
  GITHUB_REPOSITORY_FEATURES,
  githubRequiredCapabilities,
  plainRecord,
  type EventCard,
  type GitHubRepositoryFeature,
} from "@xmatrix/protocol";
import { shieldJson, unshieldText } from "./mbt-json";

export { GITHUB_REPOSITORY_FEATURES, githubRequiredCapabilities };
export type { GitHubRepositoryFeature };

function shieldPayloadJson(payload: Record<string, unknown>): { json: string; shielded: boolean } {
  return shieldJson(payload, "{}");
}

function unshieldStr(s: string, shielded: boolean): string {
  return unshieldText(s, shielded);
}

function storedStrings(stored: unknown): string[] {
  if (!Array.isArray(stored)) return [];
  const out: string[] = [];
  for (const v of stored) {
    if (typeof v === "string") out.push(v);
  }
  return out;
}

export function githubIssueSourceRef(repository: string, number: number): string {
  return mbtGithubIssueSourceRef(repository, number);
}

export function record(value: unknown): Record<string, unknown> {
  return plainRecord(value) ?? {};
}

export function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : typeof value === "number" ? String(value) : "";
}

/** A repository counts as public only when GitHub says so; private, internal or unstated is not. */
export function githubRepositoryIsPublic(repository: unknown): boolean {
  const value = record(repository);
  const hasPrivate = typeof value.private === "boolean";
  return mbtGithubRepositoryIsPublic(hasPrivate, value.private === true, text(value.visibility));
}

export interface GitHubWebhookRepositoryIdentity {
  owner: string;
  repo: string;
  sourceRef: string;
  url: string;
}

export function githubWebhookRepositoryIdentity(
  payload: Record<string, unknown>,
): GitHubWebhookRepositoryIdentity | undefined {
  const repository = record(payload.repository);
  const ownerObject = record(repository.owner);
  const res = mbtGithubWebhookRepositoryIdentity(
    text(ownerObject.login),
    text(ownerObject.name),
    text(repository.name),
    text(repository.html_url),
  );
  return res ? { owner: res.owner, repo: res.repo, sourceRef: res.sourceRef, url: res.url } : undefined;
}

export interface GitHubSubscriptionPlacement {
  readonly underMessageId?: string;
  readonly afterMessageId?: string;
}

export interface GitHubSubscriptionSelection {
  features: GitHubRepositoryFeature[];
  /** Lowercase GitHub logins the subscription leaves out. */
  exceptions: string[];
}

/** The features and excepted accounts a subscribe or unsubscribe command names. */
export function githubSubscriptionSelectionFromCommand(body: string): GitHubSubscriptionSelection {
  const res = mbtGithubSubscriptionSelectionFromCommand(body);
  const features = res.features.length > 0
    ? (res.features as GitHubRepositoryFeature[])
    : res.exceptions.length > 0
      ? []
      : [...GITHUB_DEFAULT_REPOSITORY_FEATURES];
  return {
    features,
    exceptions: res.exceptions,
  };
}

/**
 * The features an issue/PR unsubscribe command drops. Naming none (or `all`)
 * drops every feature so the issue/PR subscription is removed completely.
 */
export function githubIssueUnsubscribeFeaturesFromCommand(body: string): GitHubRepositoryFeature[] {
  return mbtGithubIssueUnsubscribeFeaturesFromCommand(body) as GitHubRepositoryFeature[];
}

/** The excepted logins a stored relation's features carry. */
export function githubSubscriptionExceptions(stored: unknown): string[] {
  return mbtGithubSubscriptionExceptions(storedStrings(stored));
}

/** The subscribing Agent Instance IDs stored alongside a relation's features. */
export function githubSubscriptionSubscribers(stored: unknown): string[] {
  return mbtGithubSubscriptionSubscribers(storedStrings(stored));
}

/** Combine relation features with optional subscribing Agent Instance IDs. */
export function withGitHubSubscriptionSubscribers(
  features: readonly string[],
  instanceIds: readonly (string | undefined)[],
): string[] {
  const ids = instanceIds.map((id) => (typeof id === "string" ? id : ""));
  return mbtWithGitHubSubscriptionSubscribers(features, ids);
}

/** Read an optional upfront placement anchor stored alongside a relation's features. */
export function githubSubscriptionAnchor(stored: unknown): GitHubSubscriptionPlacement | undefined {
  const res = mbtGithubSubscriptionAnchor(storedStrings(stored));
  if (!res) return undefined;
  return {
    ...(res.underMessageId !== undefined ? { underMessageId: res.underMessageId } : {}),
    ...(res.afterMessageId !== undefined ? { afterMessageId: res.afterMessageId } : {}),
  };
}

/** Spread-friendly placement fields for Hub fact upserts and subscribe responses. */
export function githubSubscriptionPlacementFields(
  placement: GitHubSubscriptionPlacement | undefined,
): { underMessageId?: string; afterMessageId?: string } {
  return {
    ...(placement?.underMessageId ? { underMessageId: placement.underMessageId } : {}),
    ...(placement?.afterMessageId ? { afterMessageId: placement.afterMessageId } : {}),
  };
}

/** Attach an optional placement anchor token to relation features (replacing any stale anchor token). */
export function withGitHubSubscriptionAnchor(
  features: readonly string[],
  placement: GitHubSubscriptionPlacement | undefined,
): string[] {
  return mbtWithGitHubSubscriptionAnchor(
    features,
    typeof placement?.underMessageId === "string" ? placement.underMessageId : undefined,
    typeof placement?.afterMessageId === "string" ? placement.afterMessageId : undefined,
  );
}

/**
 * A relation's next stored features: its kinds of event, then an
 * `except:<login>` entry per excepted account. A relation left with no kind
 * of event is empty, whatever it excepted.
 */
export function nextGitHubRepositoryFeatures(
  current: unknown,
  requested: GitHubRepositoryFeature[],
  action: "subscribe" | "unsubscribe",
  requestedExceptions: readonly string[] = [],
): string[] {
  return mbtNextGitHubRepositoryFeatures(
    storedStrings(current),
    requested,
    action,
    requestedExceptions,
  );
}

/**
 * Whether a subscription that excepts these logins leaves this delivery out:
 * an issue or pull request event (comments and reviews included) by the
 * subject's opener, any other event by its sender.
 */
export function githubDeliveryExcepted(payload: Record<string, unknown>, exceptions: readonly string[]): boolean {
  if (exceptions.length === 0) return false;
  const { json } = shieldPayloadJson(payload);
  return mbtGithubDeliveryExcepted(json, exceptions);
}

export function githubFeatureForWebhookEvent(
  event: string,
  payload: Record<string, unknown>,
): GitHubRepositoryFeature | undefined {
  return mbtGithubFeatureForWebhookEvent(event, text(payload.ref_type)) as GitHubRepositoryFeature | undefined;
}

/** @testonly */
export function githubWebhookMessageBody(
  event: string,
  payload: Record<string, unknown>,
  repository: { owner: string; repo: string; url: string },
): string {
  const { json, shielded } = shieldPayloadJson(payload);
  return unshieldStr(mbtGithubWebhookMessageBody(event, json, repository.owner, repository.repo, repository.url), shielded);
}

export interface GitHubRepositoryWebhookEvent {
  readonly body: string;
  readonly card: EventCard;
  readonly factKey?: string;
  readonly factRank?: number;
}

/**
 * Normalizes a repository-level GitHub webhook delivery into the same unified
 * `EventCard` + optional entity `factKey`/`factRank` shape used by every other
 * connector, while preserving `body` verbatim for Agents, search and notifications.
 */
export function githubRepositoryWebhookEvent(
  event: string,
  payload: Record<string, unknown>,
  repository: { owner: string; repo: string; url: string },
): GitHubRepositoryWebhookEvent | undefined {
  const { json, shielded } = shieldPayloadJson(payload);
  const spec = mbtGithubRepositoryWebhookEventSpec(event, json, repository.owner, repository.repo, repository.url);
  if (!spec) return undefined;
  const details = spec.details.map((d) => unshieldStr(d, shielded));
  const excerpt = spec.excerpt !== undefined ? unshieldStr(spec.excerpt, shielded) : undefined;
  const releaseRank = event === "release"
    ? GITHUB_RELEASE_ACTION_RANKS[text(payload.action).toLowerCase()]
    : undefined;
  const factRank = spec.hasFactRank ? spec.factRank : releaseRank;
  return {
    body: unshieldStr(spec.body, shielded),
    ...(spec.factKey !== undefined ? { factKey: unshieldStr(spec.factKey, shielded) } : {}),
    ...(factRank !== undefined ? { factRank } : {}),
    card: genericConnectorEventCard({
      providerId: "github",
      providerLabel: unshieldStr(spec.providerLabel, shielded),
      feature: spec.feature,
      title: unshieldStr(spec.title, shielded),
      url: unshieldStr(spec.url, shielded),
      ...(details.length > 0 ? { details } : {}),
      ...(excerpt !== undefined ? { excerpt } : {}),
    }),
  };
}
