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

export { GITHUB_REPOSITORY_FEATURES, githubRequiredCapabilities };
export type { GitHubRepositoryFeature };

export function githubIssueSourceRef(repository: string, number: number): string {
  return `github:issue:${repository}#${number}`.toLowerCase();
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
  const visibility = text(value.visibility).toLowerCase();
  return value.private === false && (visibility === "" || visibility === "public");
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
  const owner = text(ownerObject.login) || text(ownerObject.name);
  const repo = text(repository.name);
  if (!owner || !repo) return undefined;
  return {
    owner,
    repo,
    sourceRef: `github:repo:${owner}/${repo}`.toLowerCase(),
    url: text(repository.html_url) || `https://github.com/${owner}/${repo}`,
  };
}

/**
 * `except:<login>` after a subscription's target names a GitHub account whose
 * activity it leaves out: issues and pull requests that account opened, and
 * any other event it caused. It is stored beside the features.
 */
const GITHUB_EXCEPT_PREFIX = "except:";
const GITHUB_SUBSCRIBER_PREFIX = "subscriber:";
const GITHUB_ANCHOR_UNDER_PREFIX = "anchor:under:";
const GITHUB_ANCHOR_AFTER_PREFIX = "anchor:after:";
const GITHUB_LOGIN = /^[a-z0-9](?:[a-z0-9-]{0,38})(?:\[bot\])?$/u;

export interface GitHubSubscriptionPlacement {
  readonly underMessageId?: string;
  readonly afterMessageId?: string;
}

export interface GitHubSubscriptionSelection {
  features: GitHubRepositoryFeature[];
  /** Lowercase GitHub logins the subscription leaves out. */
  exceptions: string[];
}

function githubException(token: string): string | undefined {
  const normalized = token.trim().toLowerCase().replace(/^except:@?/u, GITHUB_EXCEPT_PREFIX);
  if (!normalized.startsWith(GITHUB_EXCEPT_PREFIX)) return undefined;
  const login = normalized.slice(GITHUB_EXCEPT_PREFIX.length);
  return GITHUB_LOGIN.test(login) ? login : undefined;
}

/** The features and excepted accounts a subscribe or unsubscribe command names. */
export function githubSubscriptionSelectionFromCommand(body: string): GitHubSubscriptionSelection {
  const match = body.match(
    /(?:^|\s)[@＠][\u200B-\u200D\uFEFF]*github:(?:subscribe|unsubscribe):[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\b([\s\S]*)$/iu,
  );
  const features: GitHubRepositoryFeature[] = [];
  const exceptions: string[] = [];
  for (const token of (match?.[1] || "").split(/[\s,]+/u)) {
    const normalized = token.trim().toLowerCase();
    if (!normalized) continue;
    if (normalized === "all") {
      features.push(...GITHUB_REPOSITORY_FEATURES);
      continue;
    }
    const exception = githubException(normalized);
    if (exception) {
      exceptions.push(exception);
      continue;
    }
    if (!(GITHUB_REPOSITORY_FEATURES as readonly string[]).includes(normalized)) break;
    features.push(normalized as GitHubRepositoryFeature);
  }
  return {
    // Naming only exceptions changes them and leaves the features as they are.
    features: features.length > 0 ? [...new Set(features)]
      : exceptions.length > 0 ? [] : [...GITHUB_DEFAULT_REPOSITORY_FEATURES],
    exceptions: [...new Set(exceptions)].sort(),
  };
}

/**
 * The features an issue/PR unsubscribe command drops. Naming none (or `all`)
 * drops every feature so the issue/PR subscription is removed completely.
 */
export function githubIssueUnsubscribeFeaturesFromCommand(body: string): GitHubRepositoryFeature[] {
  const afterTarget =
    body.match(/(?:^|\s)[@＠][\u200B-\u200D\uFEFF]*github:unsubscribe:[^:\s]+:#?[1-9][0-9]*\b([\s\S]*)$/iu)?.[1] ??
    body.match(/https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/(?:issues|pull)\/[1-9][0-9]*\b([\s\S]*)$/iu)?.[1] ??
    body.match(/\b[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+#[1-9][0-9]*\b([\s\S]*)$/iu)?.[1] ??
    "";
  const features: GitHubRepositoryFeature[] = [];
  for (const token of afterTarget.split(/[\s,]+/u)) {
    const normalized = token.trim().toLowerCase();
    if (!normalized) continue;
    if (normalized === "all") return [...GITHUB_REPOSITORY_FEATURES];
    if (!(GITHUB_REPOSITORY_FEATURES as readonly string[]).includes(normalized)) break;
    features.push(normalized as GitHubRepositoryFeature);
  }
  return features.length > 0 ? [...new Set(features)] : [...GITHUB_REPOSITORY_FEATURES];
}

/** The excepted logins a stored relation's features carry. */
export function githubSubscriptionExceptions(stored: unknown): string[] {
  if (!Array.isArray(stored)) return [];
  return stored.flatMap((value) => typeof value === "string" ? [githubException(value)] : [])
    .filter((value): value is string => value !== undefined);
}

/** Encode a subscribing Agent Instance ID as a feature-list tag (no DB migration required). */
export function githubSubscriptionSubscriberToken(instanceId: string | undefined): string | undefined {
  const trimmed = typeof instanceId === "string" ? instanceId.trim() : "";
  if (!trimmed || trimmed.length > 200) return undefined;
  return `${GITHUB_SUBSCRIBER_PREFIX}${trimmed}`;
}

/** The subscribing Agent Instance IDs stored alongside a relation's features. */
export function githubSubscriptionSubscribers(stored: unknown): string[] {
  if (!Array.isArray(stored)) return [];
  const ids = new Set<string>();
  for (const value of stored) {
    if (typeof value !== "string" || !value.startsWith(GITHUB_SUBSCRIBER_PREFIX)) continue;
    const id = value.slice(GITHUB_SUBSCRIBER_PREFIX.length).trim();
    if (id && id.length <= 200) ids.add(id);
  }
  return [...ids];
}

/** Combine relation features with optional subscribing Agent Instance IDs. */
export function withGitHubSubscriptionSubscribers(
  features: readonly string[],
  instanceIds: readonly (string | undefined)[],
): string[] {
  const tokens = instanceIds
    .map((id) => githubSubscriptionSubscriberToken(id))
    .filter((token): token is string => token !== undefined);
  return tokens.length > 0 ? [...new Set([...features, ...tokens])] : [...features];
}

/** Encode an optional upfront block placement anchor (`under` or `after`) in relation features (zero DB migration). */
export function githubSubscriptionAnchorToken(
  placement: GitHubSubscriptionPlacement | undefined,
): string | undefined {
  if (!placement) return undefined;
  const under = typeof placement.underMessageId === "string" ? placement.underMessageId.trim() : "";
  if (under && under.length <= 300) return `${GITHUB_ANCHOR_UNDER_PREFIX}${under}`;
  const after = typeof placement.afterMessageId === "string" ? placement.afterMessageId.trim() : "";
  if (after && after.length <= 300) return `${GITHUB_ANCHOR_AFTER_PREFIX}${after}`;
  return undefined;
}

/** Read an optional upfront placement anchor stored alongside a relation's features. */
export function githubSubscriptionAnchor(stored: unknown): GitHubSubscriptionPlacement | undefined {
  if (!Array.isArray(stored)) return undefined;
  for (const value of stored) {
    if (typeof value !== "string") continue;
    if (value.startsWith(GITHUB_ANCHOR_UNDER_PREFIX)) {
      const id = value.slice(GITHUB_ANCHOR_UNDER_PREFIX.length).trim();
      if (id && id.length <= 300) return { underMessageId: id };
    } else if (value.startsWith(GITHUB_ANCHOR_AFTER_PREFIX)) {
      const id = value.slice(GITHUB_ANCHOR_AFTER_PREFIX.length).trim();
      if (id && id.length <= 300) return { afterMessageId: id };
    }
  }
  return undefined;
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
  const token = githubSubscriptionAnchorToken(placement);
  if (!token) return [...features];
  const cleaned = features.filter(
    (item) => !item.startsWith(GITHUB_ANCHOR_UNDER_PREFIX) && !item.startsWith(GITHUB_ANCHOR_AFTER_PREFIX),
  );
  return [...new Set([...cleaned, token])];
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
  const existing = new Set(
    Array.isArray(current)
      ? current.filter((value): value is GitHubRepositoryFeature =>
          typeof value === "string" &&
          (GITHUB_REPOSITORY_FEATURES as readonly string[]).includes(value))
      : [],
  );
  const exceptions = new Set(githubSubscriptionExceptions(current));
  for (const feature of requested) {
    if (action === "subscribe") existing.add(feature);
    else existing.delete(feature);
  }
  for (const login of requestedExceptions) {
    if (action === "subscribe") exceptions.add(login);
    else exceptions.delete(login);
  }
  const features = GITHUB_REPOSITORY_FEATURES.filter((feature) => existing.has(feature));
  if (features.length === 0) return [];
  return [...features, ...[...exceptions].sort().map((login) => `${GITHUB_EXCEPT_PREFIX}${login}`)];
}

/**
 * Whether a subscription that excepts these logins leaves this delivery out:
 * an issue or pull request event (comments and reviews included) by the
 * subject's opener, any other event by its sender.
 */
export function githubDeliveryExcepted(payload: Record<string, unknown>, exceptions: readonly string[]): boolean {
  if (exceptions.length === 0) return false;
  const pull = record(payload.pull_request);
  const subject = Object.keys(pull).length > 0 ? pull : record(payload.issue);
  const actor = Object.keys(subject).length > 0
    ? text(record(subject.user).login)
    : text(record(payload.sender).login);
  return actor !== "" && exceptions.includes(actor.toLowerCase());
}

export function githubFeatureForWebhookEvent(
  event: string,
  payload: Record<string, unknown>,
): GitHubRepositoryFeature | undefined {
  if (event === "push") return "commits";
  if (event === "issues") return "issues";
  if (event === "pull_request") return "pulls";
  if (event === "issue_comment" || event === "pull_request_review_comment") return "comments";
  if (event === "pull_request_review" || event === "pull_request_review_thread") return "reviews";
  if (event === "check_run" || event === "check_suite") return "checks";
  if (event === "release") return "releases";
  if (event === "code_scanning_alert") return "code-scanning";
  if (["status", "workflow_run", "deployment", "deployment_status"].includes(event)) return "status";
  if (event === "create" || event === "delete") {
    return text(payload.ref_type) === "repository" ? undefined : "commits";
  }
  return undefined;
}

function issueLine(
  event: string,
  payload: Record<string, unknown>,
  repository: { owner: string; repo: string },
): string {
  const issue = record(payload.issue);
  const pull = record(payload.pull_request);
  const subject = Object.keys(pull).length > 0 ? pull : issue;
  const number = text(subject.number);
  const title = text(subject.title) || `${repository.owner}/${repository.repo}${number ? `#${number}` : ""}`;
  const url = text(subject.html_url) || `https://github.com/${repository.owner}/${repository.repo}`;
  const action = text(payload.action) || "updated";
  const sender = text(record(payload.sender).login) || "GitHub";
  const body = text(record(payload.comment).body) || text(record(payload.review).body);
  const kind = Object.keys(pull).length > 0 || event.startsWith("pull_request")
    ? "pull request"
    : "issue";
  return [
    `${sender} ${action} ${kind} [${repository.owner}/${repository.repo}${number ? `#${number}` : ""}](${url}): ${title}`,
    body || undefined,
  ].filter(Boolean).join("\n\n");
}

function pushLine(payload: Record<string, unknown>, repository: {
  owner: string; repo: string; url: string;
}): string {
  const sender = text(record(payload.pusher).name) || text(record(payload.sender).login) || repository.owner;
  const ref = text(payload.ref).replace(/^refs\/(?:heads|tags)\//u, "") || "repository";
  const commits = Array.isArray(payload.commits) ? payload.commits.slice(0, 8).map(record) : [];
  const count = Number(payload.distinct_size ?? payload.size);
  const total = Number.isSafeInteger(count) && count >= 0 ? count : commits.length;
  const compare = text(payload.compare);
  const lines = [
    `${sender} pushed ${total} ${total === 1 ? "commit" : "commits"} to ${compare ? `[${ref}](${compare})` : ref} in [${repository.owner}/${repository.repo}](${repository.url})`,
  ];
  for (const commit of commits) {
    const id = text(commit.id) || text(commit.sha) || "unknown";
    const message = (text(commit.message) || "Commit").split(/\r?\n/u, 1)[0]!.slice(0, 300);
    const url = text(commit.url);
    lines.push(`- ${url ? `[${id.slice(0, 7)}](${url})` : id.slice(0, 7)} ${message}`);
  }
  if (total > commits.length) lines.push(`- ... ${total - commits.length} more commits omitted`);
  return lines.join("\n");
}

function operationalEventObject(event: string, payload: Record<string, unknown>): Record<string, unknown> {
  return record(
    event === "check_run" ? payload.check_run
      : event === "check_suite" ? payload.check_suite
      : event === "workflow_run" ? payload.workflow_run
      : event === "deployment_status" ? payload.deployment_status
      : event === "deployment" ? payload.deployment
      : event === "release" ? payload.release
      : payload,
  );
}

function operationalLine(
  event: string,
  payload: Record<string, unknown>,
  repository: { owner: string; repo: string; url: string },
): string {
  const eventObject = operationalEventObject(event, payload);
  const name = text(eventObject.name) || text(eventObject.context) || text(eventObject.tag_name) ||
    event.replace(/_/gu, " ");
  const state = text(eventObject.conclusion) || text(eventObject.state) || text(eventObject.status) ||
    text(payload.action) || "updated";
  const url = text(eventObject.html_url) || text(eventObject.target_url) || text(eventObject.environment_url);
  return `GitHub ${event.replace(/_/gu, " ")} ${name} in [${repository.owner}/${repository.repo}](${repository.url}): ${state}${url ? ` ([details](${url}))` : ""}.`;
}

export function githubWebhookMessageBody(
  event: string,
  payload: Record<string, unknown>,
  repository: { owner: string; repo: string; url: string },
): string {
  if (event === "code_scanning_alert") {
    const number = record(payload.alert).number;
    const action = text(payload.action);
    if (!Number.isSafeInteger(number) || Number(number) < 1 || ![
      "created", "reopened", "reopened_by_user", "appeared_in_branch", "fixed", "closed_by_user",
    ].includes(action)) return "";
    // The alert reference is enough to retrieve its details with the reader's
    // own grant; SARIF messages, rule text and source snippets stay on GitHub.
    const url = `${repository.url}/security/code-scanning/${number}`;
    return `GitHub code scanning alert [${repository.owner}/${repository.repo}#${number}](${url}): ${action}.`;
  }
  if (event === "push") return pushLine(payload, repository);
  if (["issues", "pull_request", "issue_comment", "pull_request_review",
    "pull_request_review_comment", "pull_request_review_thread"].includes(event)) {
    return issueLine(event, payload, repository);
  }
  return operationalLine(event, payload, repository);
}

const CODE_SCANNING_ACTION_RANKS: Readonly<Record<string, number>> = {
  created: 10,
  appeared_in_branch: 10,
  reopened: 20,
  reopened_by_user: 20,
  fixed: 30,
  closed_by_user: 30,
};

const OPERATIONAL_STATUS_RANKS: Readonly<Record<string, number>> = {
  created: 10,
  requested: 10,
  rerequested: 10,
  queued: 10,
  pending: 10,
  waiting: 10,
  in_progress: 20,
  completed: 30,
  success: 30,
  failure: 30,
  error: 30,
  cancelled: 30,
  canceled: 30,
  timed_out: 30,
  skipped: 30,
  neutral: 30,
  inactive: 30,
  action_required: 30,
};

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
  const body = githubWebhookMessageBody(event, payload, repository);
  if (!body) return undefined;
  const repoFull = `${repository.owner}/${repository.repo}`;
  const repoKey = repoFull.toLowerCase();
  const providerLabel = `GitHub · ${repoFull}`;
  const feature = githubFeatureForWebhookEvent(event, payload);

  if (event === "code_scanning_alert") {
    const number = Number(record(payload.alert).number);
    const action = text(payload.action);
    const url = `${repository.url}/security/code-scanning/${number}`;
    const resolved = action === "fixed" || action === "closed_by_user";
    return {
      body,
      factKey: `code_scanning_alert:${repoKey}:${number}`,
      ...(CODE_SCANNING_ACTION_RANKS[action] !== undefined ? { factRank: CODE_SCANNING_ACTION_RANKS[action] } : {}),
      card: genericConnectorEventCard({
        providerId: "github",
        providerLabel,
        feature: resolved ? "resolved" : "alert",
        title: `Code scanning alert #${number} · ${action.replace(/_/gu, " ")}`,
        url,
      }),
    };
  }

  if (event === "release") {
    const release = record(payload.release);
    const releaseId = text(release.id);
    const tag = text(release.tag_name);
    const name = text(release.name) || tag || "release";
    const action = text(payload.action) || "updated";
    const url = text(release.html_url) || repository.url;
    const stableId = releaseId || (tag && !tag.startsWith("untagged-") ? tag.toLowerCase() : name.toLowerCase());
    const cleanTag = tag && !tag.startsWith("untagged-") && tag !== name ? `Tag: ${tag}` : undefined;
    const factRank = GITHUB_RELEASE_ACTION_RANKS[action.toLowerCase()];
    return {
      body,
      ...(stableId ? { factKey: `release:${repoKey}:${stableId}` } : {}),
      ...(factRank !== undefined ? { factRank } : {}),
      card: genericConnectorEventCard({
        providerId: "github",
        providerLabel,
        feature,
        title: `Release ${name} · ${action.replace(/_/gu, " ")}`,
        url,
        ...(cleanTag ? { details: [cleanTag] } : {}),
      }),
    };
  }

  if (event === "push") {
    const sender = text(record(payload.pusher).name) || text(record(payload.sender).login) || repository.owner;
    const ref = text(payload.ref).replace(/^refs\/(?:heads|tags)\//u, "") || "repository";
    const commits = Array.isArray(payload.commits) ? payload.commits.slice(0, 8).map(record) : [];
    const count = Number(payload.distinct_size ?? payload.size);
    const total = Number.isSafeInteger(count) && count >= 0 ? count : commits.length;
    const compare = text(payload.compare);
    const commitDetails = commits.map((commit) => {
      const id = text(commit.id) || text(commit.sha) || "unknown";
      const message = (text(commit.message) || "Commit").split(/\r?\n/u, 1)[0]!.slice(0, 200);
      return `- ${id.slice(0, 7)} ${message}`;
    });
    if (total > commits.length) commitDetails.push(`- ... ${total - commits.length} more commits omitted`);
    return {
      body,
      card: genericConnectorEventCard({
        providerId: "github",
        providerLabel,
        feature,
        title: `${sender} pushed ${total} ${total === 1 ? "commit" : "commits"} to ${ref}`,
        url: compare || repository.url,
        ...(commitDetails.length > 0 ? { details: commitDetails } : {}),
      }),
    };
  }

  if (["issues", "pull_request", "issue_comment", "pull_request_review",
    "pull_request_review_comment", "pull_request_review_thread"].includes(event)) {
    const issue = record(payload.issue);
    const pull = record(payload.pull_request);
    const subject = Object.keys(pull).length > 0 ? pull : issue;
    const number = text(subject.number);
    const title = text(subject.title) || `${repoFull}${number ? `#${number}` : ""}`;
    const url = text(subject.html_url) || repository.url;
    const action = text(payload.action) || "updated";
    const sender = text(record(payload.sender).login) || "GitHub";
    const commentBody = text(record(payload.comment).body) || text(record(payload.review).body);
    const kind = Object.keys(pull).length > 0 || event.startsWith("pull_request") ? "pull request" : "issue";
    return {
      body,
      card: genericConnectorEventCard({
        providerId: "github",
        providerLabel: number ? `GitHub · ${repoFull}#${number}` : providerLabel,
        feature,
        title: `${sender} ${action} ${kind} — ${title}`,
        url,
        ...(commentBody ? { excerpt: commentBody.slice(0, 600) } : {}),
      }),
    };
  }

  const eventObject = operationalEventObject(event, payload);
  const name = text(eventObject.name) || text(eventObject.context) || text(eventObject.tag_name)
    || event.replace(/_/gu, " ");
  const state = text(eventObject.conclusion) || text(eventObject.state) || text(eventObject.status)
    || text(payload.action) || "updated";
  const url = text(eventObject.html_url) || text(eventObject.target_url) || text(eventObject.environment_url) || repository.url;
  const statefulId = event === "deployment_status"
    ? text(record(payload.deployment).id) || text(eventObject.id)
    : ["workflow_run", "check_run", "check_suite", "deployment"].includes(event)
      ? text(eventObject.id)
      : "";
  const factEntity = event === "deployment_status" ? "deployment" : event;
  const factKey = statefulId ? `${factEntity}:${repoKey}:${statefulId}` : undefined;
  const factRank = factKey ? OPERATIONAL_STATUS_RANKS[state.toLowerCase()] : undefined;

  return {
    body,
    ...(factKey ? { factKey } : {}),
    ...(factRank !== undefined ? { factRank } : {}),
    card: genericConnectorEventCard({
      providerId: "github",
      providerLabel,
      feature,
      title: `${event.replace(/_/gu, " ")} ${name} · ${state.replace(/_/gu, " ")}`,
      url,
    }),
  };
}
