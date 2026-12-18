import { ControlError } from "@xmatrix/db";
import {
  ChannelActivityInvalid,
  SPACE_CONNECTOR,
  normalizeChannelActivity,
} from "@xmatrix/protocol";
import { getAppConnectorProvider } from "./app-connectors";
import { appCommand, listAppSourceRelations } from "./apps";
import { connectionCredentials } from "./connectors/connection-credentials";
import { connectorAppRepository } from "./connectors/credentials";
import { ProviderRequestError } from "./connectors/http";
import { connectorProvider } from "./connectors/registry";
import { githubIssueSourceRef } from "./github-pull-request-subscription";
import { record } from "./github-subscription-domain";
import {
  WorkflowRunUrlInvalid,
  githubWorkflowRunSourceRef,
  parseGitHubWorkflowRunUrl,
} from "./github-workflow-run-subscription";
import type { Env } from "./types";

/*
 * Single owning boundary for listing and removing Channel subscriptions across
 * all providers (GitHub repos, PRs/issues, workflow runs, Space feeds, and
 * generic event connectors such as App Store Connect / Cloudflare / Gmail).
 * Removing a subscription drops its `data.app_source_relations` row and, when
 * the Space has no remaining channels subscribed to that source, invokes the
 * provider's `subscriptions.sync(false)` hook to clean up remote webhooks.
 */

export type ChannelSubscriptionKind = "repository" | "issue" | "workflow_run";

export interface ChannelSubscriptionView {
  id: string;
  connectionId: string;
  providerId: string;
  providerName: string;
  kind: ChannelSubscriptionKind;
  source: string;
  features: string[];
  updatedAt: string;
}

export interface ChannelSubscriptionTargetInput {
  relationId?: unknown;
  url?: unknown;
  source?: unknown;
  providerId?: unknown;
  kind?: unknown;
}

export interface ChannelSubscriptionCandidate {
  providerId?: string;
  kind?: ChannelSubscriptionKind;
  source: string;
}

export type ParsedSubscriptionTarget =
  | { ok: true; relationId: string }
  | { ok: true; candidates: ChannelSubscriptionCandidate[] }
  | { ok: false; code: string; error: string };

export class ChannelSubscriptionNotFoundError extends ControlError {
  constructor(message = "Subscription not found") {
    super("subscription_not_found", 404, message);
  }
}

const GITHUB_REPO_URL =
  /^https:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/?(?:[?#].*)?$/iu;
const GITHUB_ISSUE_URL =
  /^https:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/(?:pull|issues)\/([1-9][0-9]*)(?:\/.*)?(?:[?#].*)?$/iu;
const GITHUB_ISSUE_SHORTHAND =
  /^([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+):?#([1-9][0-9]*)$/u;
const GITHUB_REPO_SHORTHAND = /^([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)$/u;

function cleanString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function parseSubscriptionKind(value: unknown): ChannelSubscriptionKind | undefined {
  const kind = cleanString(value).toLowerCase();
  if (kind === "repository" || kind === "issue" || kind === "workflow_run") return kind;
  return undefined;
}

/**
 * Pure parser normalizing any unsubscribe target (relationId, GitHub PR /
 * workflow run / repo URL, `owner/repo#N`, `space:flows`, `space:pages`, or
 * stored `provider:source` ref) into match candidates.
 */
export function parseChannelSubscriptionTarget(
  input: ChannelSubscriptionTargetInput,
): ParsedSubscriptionTarget {
  const relationId = cleanString(input.relationId);
  if (relationId) return { ok: true, relationId };

  const providerId = cleanString(input.providerId).toLowerCase() || undefined;
  const rawKind = cleanString(input.kind);
  const kind = parseSubscriptionKind(rawKind);
  if (rawKind && !kind) {
    return {
      ok: false,
      code: "invalid_subscription_kind",
      error: "kind must be repository, issue, or workflow_run",
    };
  }

  const rawTarget = cleanString(input.url) || cleanString(input.source);
  if (!rawTarget) {
    return {
      ok: false,
      code: "missing_subscription_target",
      error: "Specify relationId, url, or source to unsubscribe",
    };
  }

  const lower = rawTarget.toLowerCase();
  const candidates: ChannelSubscriptionCandidate[] = [];
  const push = (candidate: ChannelSubscriptionCandidate) => {
    const normalized = { ...candidate, source: candidate.source.toLowerCase() };
    if (!candidates.some((item) =>
      item.providerId === normalized.providerId &&
      item.kind === normalized.kind &&
      item.source === normalized.source
    )) {
      candidates.push(normalized);
    }
  };

  // Space Flows / Pages aliases
  if (lower === "space:flows" || lower === "xmatrix:flows") {
    push({ providerId: SPACE_CONNECTOR.id, kind: "repository", source: `${SPACE_CONNECTOR.id}:flows` });
    return { ok: true, candidates };
  }
  if (lower === "space:pages" || lower === "xmatrix:pages") {
    push({ providerId: SPACE_CONNECTOR.id, kind: "repository", source: `${SPACE_CONNECTOR.id}:pages` });
    return { ok: true, candidates };
  }

  // GitHub workflow run URL
  if (lower.startsWith("https://github.com/") && lower.includes("/actions/runs/")) {
    try {
      const run = parseGitHubWorkflowRunUrl(rawTarget);
      push({
        providerId: "github",
        kind: "workflow_run",
        source: githubWorkflowRunSourceRef(`${run.owner}/${run.repo}`, run.runId),
      });
      return { ok: true, candidates };
    } catch (error) {
      if (error instanceof WorkflowRunUrlInvalid) {
        return { ok: false, code: "invalid_workflow_run_url", error: error.message };
      }
      throw error;
    }
  }

  // GitHub PR / Issue URL
  const issueUrlMatch = GITHUB_ISSUE_URL.exec(rawTarget);
  if (issueUrlMatch) {
    const number = Number(issueUrlMatch[3]);
    push({
      providerId: "github",
      kind: "issue",
      source: githubIssueSourceRef(`${issueUrlMatch[1]}/${issueUrlMatch[2]}`, number),
    });
    return { ok: true, candidates };
  }

  // GitHub repository URL
  const repoUrlMatch = GITHUB_REPO_URL.exec(rawTarget);
  if (repoUrlMatch) {
    push({
      providerId: "github",
      kind: "repository",
      source: `github:repo:${repoUrlMatch[1]}/${repoUrlMatch[2]}`,
    });
    return { ok: true, candidates };
  }

  // Stored GitHub source refs (`github:issue:...`, `github:repo:...`, `github:run:...`)
  if (lower.startsWith("github:issue:")) {
    push({ providerId: "github", kind: kind ?? "issue", source: lower });
    return { ok: true, candidates };
  }
  if (lower.startsWith("github:repo:")) {
    push({ providerId: "github", kind: kind ?? "repository", source: lower });
    return { ok: true, candidates };
  }
  if (lower.startsWith("github:run:")) {
    push({ providerId: "github", kind: kind ?? "workflow_run", source: lower });
    return { ok: true, candidates };
  }

  // Shorthand GitHub issue/PR (`owner/repo#42` or `owner/repo:#42`)
  const issueShorthand = GITHUB_ISSUE_SHORTHAND.exec(rawTarget);
  if (issueShorthand && (!providerId || providerId === "github")) {
    push({
      providerId: "github",
      kind: kind ?? "issue",
      source: githubIssueSourceRef(issueShorthand[1]!, Number(issueShorthand[2]!)),
    });
  }

  // Shorthand GitHub repository (`owner/repo`)
  const repoShorthand = GITHUB_REPO_SHORTHAND.exec(rawTarget);
  if (repoShorthand && (!providerId || providerId === "github")) {
    push({
      providerId: "github",
      kind: kind ?? "repository",
      source: `github:repo:${repoShorthand[1]!}`,
    });
  }

  // Provider + bare source (`providerId="appstoreconnect", source="sh.xmatrix.app"`)
  if (providerId && !lower.startsWith(`${providerId}:`)) {
    push({ providerId, kind, source: `${providerId}:${lower}` });
  }

  // Exact stored `sourceRef` (e.g. `appstoreconnect:sh.xmatrix.app`, `cloudflare:*`)
  const colonIdx = lower.indexOf(":");
  const inferredProvider = !providerId && colonIdx > 0 ? lower.slice(0, colonIdx) : providerId;
  push({ providerId: inferredProvider, kind, source: lower });
  if (inferredProvider && !providerId) {
    // Also allow exact match without restricting providerId in case a source itself contains `:`
    push({ kind, source: lower });
  }

  return { ok: true, candidates };
}

/** Parse a GitHub PR URL strictly for `DELETE /api/channels/:channelId/pull-requests`. */
export function parsePullRequestUnsubscribeTarget(url: unknown): {
  repository: string;
  number: number;
  sourceRef: string;
} {
  const pull = normalizeChannelActivity({ kind: "pull_request", url });
  if (pull.kind !== "pull_request") throw new ChannelActivityInvalid("kind");
  return {
    repository: pull.repository,
    number: pull.number,
    sourceRef: githubIssueSourceRef(pull.repository, pull.number),
  };
}

/** Parse a GitHub workflow run URL strictly for `DELETE /api/channels/:channelId/workflow-runs`. */
export function parseWorkflowRunUnsubscribeTarget(url: unknown): {
  repository: string;
  runId: number;
  sourceRef: string;
} {
  const { owner, repo, runId } = parseGitHubWorkflowRunUrl(url);
  const repository = `${owner}/${repo}`;
  return {
    repository,
    runId,
    sourceRef: githubWorkflowRunSourceRef(repository, runId),
  };
}

function providerIdFromRelation(relation: Record<string, unknown>): string {
  const spaceId = cleanString(relation.spaceId);
  const connectionId = cleanString(relation.connectionId);
  if (spaceId && connectionId.startsWith(`${spaceId}:`)) {
    return connectionId.slice(spaceId.length + 1).toLowerCase();
  }
  const source = cleanString(relation.source).toLowerCase();
  const idx = source.indexOf(":");
  return idx > 0 ? source.slice(0, idx) : "";
}

function relationToView(raw: Record<string, unknown>): ChannelSubscriptionView | undefined {
  const id = cleanString(raw.id);
  const connectionId = cleanString(raw.connectionId);
  const kind = parseSubscriptionKind(raw.kind);
  const source = cleanString(raw.source);
  if (!id || !connectionId || !kind || !source) return undefined;
  const providerId = providerIdFromRelation(raw);
  const providerName = getAppConnectorProvider(providerId)?.name ?? providerId;
  const features = Array.isArray(raw.features)
    ? raw.features.filter((value): value is string => typeof value === "string")
    : [];
  return {
    id,
    connectionId,
    providerId,
    providerName,
    kind,
    source,
    features,
    updatedAt: cleanString(raw.updatedAt),
  };
}

export interface ChannelSubscriptionDependencies {
  listRelations: typeof listAppSourceRelations;
  command: typeof appCommand;
  providerFor: typeof connectorProvider;
  readCredentials: typeof connectionCredentials;
  remainingRoutes: (
    env: Env,
    input: { connectionId: string; sourceRef: string },
  ) => Promise<number>;
}

const defaultRemainingRoutes: ChannelSubscriptionDependencies["remainingRoutes"] = async (
  env,
  { connectionId, sourceRef },
) => {
  const routes = await connectorAppRepository(env).connectorEventRoutes({
    requestId: crypto.randomUUID(),
    connectionId,
    sourceRef,
    limit: 1,
  });
  return routes.length;
};

/** List every active subscription of a Channel. */
export async function listChannelSubscriptions(
  env: Env,
  input: { channelId: string; actorUserId: string },
  dependencies: Partial<Pick<ChannelSubscriptionDependencies, "listRelations">> = {},
): Promise<ChannelSubscriptionView[]> {
  const rows = await (dependencies.listRelations ?? listAppSourceRelations)(env, {
    channelId: input.channelId,
    principal: { kind: "user", id: input.actorUserId },
  });
  return rows
    .map((row) => relationToView(record(row)))
    .filter((item): item is ChannelSubscriptionView => item !== undefined);
}

export interface UnsubscribeChannelResult {
  removed: boolean;
  subscription: "unsubscribed";
  relationId?: string;
  providerId?: string;
  kind?: ChannelSubscriptionKind;
  source?: string;
  warning?: string;
}

/**
 * Remove one subscription from a Channel and clean up the provider's remote
 * webhook/policy when no other Channel in the Space remains subscribed to it.
 */
export async function unsubscribeChannelSubscription(
  env: Env,
  input: {
    channelId: string;
    actorUserId: string;
    commandId: string;
    target: Exclude<ParsedSubscriptionTarget, { ok: false }>;
    requireExisting?: boolean;
  },
  dependencies: Partial<ChannelSubscriptionDependencies> = {},
): Promise<UnsubscribeChannelResult> {
  const principal = { kind: "user" as const, id: input.actorUserId };
  const rows = await (dependencies.listRelations ?? listAppSourceRelations)(env, {
    channelId: input.channelId,
    principal,
  });

  const matched = rows.map(record).find((row) => {
    if (cleanString(row.channelId) && cleanString(row.channelId) !== input.channelId) return false;
    if ("relationId" in input.target) {
      return cleanString(row.id) === input.target.relationId;
    }
    const rowProviderId = providerIdFromRelation(row);
    const rowKind = parseSubscriptionKind(row.kind);
    const rowSource = cleanString(row.source).toLowerCase();
    return input.target.candidates.some((candidate) =>
      rowSource === candidate.source &&
      (!candidate.providerId || rowProviderId === candidate.providerId) &&
      (!candidate.kind || rowKind === candidate.kind)
    );
  });

  if (!matched) {
    if (input.requireExisting) {
      throw new ChannelSubscriptionNotFoundError();
    }
    return { removed: false, subscription: "unsubscribed" };
  }

  const relationId = cleanString(matched.id);
  const connectionId = cleanString(matched.connectionId);
  const spaceId = cleanString(matched.spaceId);
  const sourceRef = cleanString(matched.source);
  const kind = parseSubscriptionKind(matched.kind);
  const providerId = providerIdFromRelation(matched);

  await (dependencies.command ?? appCommand)(env, "remove-relation", {
    commandId: `product:subscription-remove:${input.commandId}:${relationId}`.slice(0, 200),
    relationId,
    principal,
  });

  let warning: string | undefined;
  const provider = providerId ? (dependencies.providerFor ?? connectorProvider)(providerId) : undefined;
  const sync = provider?.subscriptions?.sync;
  if (sync && spaceId && connectionId) {
    const remaining = await (dependencies.remainingRoutes ?? defaultRemainingRoutes)(env, {
      connectionId,
      sourceRef,
    });
    if (remaining === 0) {
      const providerSource = sourceRef.toLowerCase().startsWith(`${providerId}:`)
        ? sourceRef.slice(providerId.length + 1)
        : sourceRef;
      try {
        const credentials = await (dependencies.readCredentials ?? connectionCredentials)(
          env,
          spaceId,
          providerId,
        );
        const refused = await sync({
          env,
          spaceId,
          credentials,
          source: providerSource,
          subscribed: false,
          actorUserId: input.actorUserId,
        });
        if (refused) warning = refused;
      } catch (error) {
        if (error instanceof ProviderRequestError) {
          const manifestName = getAppConnectorProvider(providerId)?.name ?? providerId;
          warning = `${manifestName} refused cleanup: ${error.message}`;
        } else {
          warning = error instanceof Error ? error.message : "Remote provider cleanup failed";
        }
      }
    }
  }

  return {
    removed: true,
    subscription: "unsubscribed",
    relationId,
    providerId: providerId || undefined,
    kind,
    source: sourceRef,
    ...(warning ? { warning } : {}),
  };
}
