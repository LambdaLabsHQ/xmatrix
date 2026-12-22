import { ControlError } from "@xmatrix/db";
import {
  CONNECTOR_MANIFESTS_BY_ID,
  type AppConnectorCompletionDynamicSource,
  type AppConnectorCompletionOption,
  type AppConnectorExecutionStatus,
  type AppConnectorProviderManifest,
  type ChannelAppMention,
  type ChannelMessage,
  type LaunchTargetRepo,
  type PageGitHubFile,
  trimEnd,
} from "@xmatrix/protocol";
import { githubRepositoryIsPublic } from "./github-subscription-domain";
import { base64DecodeBytes, base64UrlEncodeValue } from "./relay-v2-primitives";
import type { Env } from "./types";

export type AppConnectorEnv = Pick<Env, "GITHUB_API_BASE_URL" | "GITHUB_APP_ID" | "GITHUB_APP_PRIVATE_KEY" | "HUB_URL">;

export interface AppConnectorConnectionView {
  id: string;
  providerId: string;
  providerName: string;
  status: "configured" | "disconnected" | "error";
  scopes?: string[];
  capabilities?: string[];
  metadata?: Record<string, unknown>;
  version?: number;
  githubLinks?: Array<{ installationId: string; githubUserId: number }>;
}

export interface GitHubRepositoryRef {
  owner: string;
  repo: string;
  htmlUrl: string;
}

type Conn = AppConnectorConnectionView;
type RepoSlug = { owner: string; repo: string };
type GitHubPermissionRequest = Record<string, "read" | "write">;
type GitHubWorkflowInputValue = string | number | boolean;

interface GitHubInstallationRepository {
  id: string; owner: string; ownerUserId?: number; name: string;
  private: boolean; archived: boolean; description?: string; activityAtMs: number;
}

interface GitHubIssueRef extends GitHubRepositoryRef { issueNumber: number }
interface GitHubInstallationAuth { token: string; capabilities: string[]; expiresAt?: string; repositories?: string[] }
interface GitHubIssueCommentEntry { author?: string; body?: string; htmlUrl?: string; createdAt?: string }

export interface GitHubIssueSnapshot {
  ref: GitHubIssueRef; kind: "issue" | "pull_request"; title: string; state: string;
  author?: string; body?: string; htmlUrl: string; labels: string[];
  pullRequest?: {
    baseRef?: string; baseSha?: string; headRef?: string; headSha?: string;
    draft?: boolean; merged?: boolean; mergeable?: boolean;
    additions?: number; deletions?: number; changedFiles?: number; commits?: number;
    files: Array<{ filename: string; status?: string; additions?: number; deletions?: number; changes?: number; blobUrl?: string }>;
  };
  comments: GitHubIssueCommentEntry[];
}

type IssueActionResult<T extends string, Extra = object> = { type: T; issue: GitHubIssueSnapshot; capabilities: string[] } & Extra;
type RepoActionResult<T extends string, Extra = object> = { type: T; repository: GitHubRepositoryRef; capabilities: string[] } & Extra;

export type AppConnectorProviderExecutionResult =
  | IssueActionResult<"github_issue_to_channel" | "github_issue_to_thread" | "github_subscribe_issue" | "github_unsubscribe_issue"
      | "github_issue_created" | "github_issue_state_changed">
  | RepoActionResult<"github_subscribe_repository" | "github_unsubscribe_repository">
  | IssueActionResult<"github_comment_created", { comment: GitHubIssueCommentEntry }>
  | IssueActionResult<"github_pull_request_review_submitted", {
      review: { author?: string; body?: string; htmlUrl?: string; submittedAt?: string; state?: string };
    }>
  | IssueActionResult<"github_pull_request_merged", {
      merge: { merged: boolean; sha?: string; message?: string; method?: "merge" | "squash" | "rebase" };
    }>
  | RepoActionResult<"github_actions_failed_jobs_rerun", { runId: number }>
  | RepoActionResult<"github_workflow_dispatched", {
      workflowId: string;
      ref: string;
      inputs: Record<string, GitHubWorkflowInputValue>;
    }>
  | {
      type: "terminal";
      status: Exclude<AppConnectorExecutionStatus, "queued" | "completed">;
      reason: string;
      repository?: RepoSlug;
    };

export interface AppConnectorProviderExecutionContext {
  env: AppConnectorEnv; mention: ChannelAppMention; message: ChannelMessage; connection: Conn;
}

export interface GitHubInstallationAccount {
  installationId: string; login: string; type: string; avatarUrl?: string; repositorySelection?: string;
}

export type GitHubCommitCheckVerdict =
  | { state: "pending" }
  | { state: "passed" | "failed"; failed: Array<{ name: string; url?: string }>; settledAt: string };

export interface GitHubRepositoryTokenGrant {
  token: string; expiresAt?: string; capabilities: string[]; repository: RepoSlug;
}

export interface GitHubRepositoryForImport {
  repository: string; description: string; readme: string;
  documents: Array<{ path: string; text: string }>;
  openIssues: Array<{ number: number; title: string; url: string; pullRequest: boolean; labels: string[]; excerpt: string }>;
}

export type GitHubFileContent = PageGitHubFile;

export class GitHubFileError extends ControlError {
  constructor(
    code: "github_repository_not_covered" | "github_file_not_found" | "github_file_not_a_file" | "github_read_failed",
    status: 403 | 404 | 422 | 502,
  ) {
    super(code, status, code);
  }
}

export interface GitHubPullRequestForReview {
  number: number; title: string; body: string; draft: boolean; headSha: string;
  repositoryPublic: boolean; author: string;
  files: Array<{ filename: string; status: string; additions: number; deletions: number; patch: string }>;
  checks: Array<{ name: string; status: string; conclusion: string | null }>;
  openPullRequests: Array<{ number: number; title: string; url: string }>;
}

export interface GitHubWorkflowRunState {
  attempt?: number; status: string; conclusion: string; name: string; runNumber: number; url: string;
  headSha?: string; headBranch?: string; event?: string; pullRequestNumbers?: number[]; startedAt?: string;
}

export interface GitHubWorkflowRunListed extends GitHubWorkflowRunState { id: number }

/** Git token permissions: fetch/push + metadata only, never workflows/secrets/PRs. */
const AGENT_GIT_TOKEN_PERMISSIONS: GitHubPermissionRequest = { contents: "write", metadata: "read" };
const AGENT_GIT_TOKEN_READ_PERMISSIONS: GitHubPermissionRequest = { contents: "read", metadata: "read" };
const ADMINISTERED_INSTALLATION_LIMIT = 30;
const ADMINISTERED_REPOSITORY_PAGES = 10;
const DELEGATED_CATALOG_LIMIT = 200;
const DELEGATION_CHECKS_AT_ONCE = 8;
const FAILED_CHECK_CONCLUSIONS = new Set(["failure", "timed_out", "cancelled", "action_required", "startup_failure"]);
const PASSED_CHECK_CONCLUSIONS = new Set(["success", "neutral", "skipped"]);
const IMPORT_TEXT_BUDGET = 120_000;
const IMPORT_DOCUMENTS = 40;
const REVIEW_PATCH_BUDGET = 60_000;
export const GITHUB_FILE_TEXT_LIMIT = 256 * 1024;
const GITHUB_REPOSITORY_NOT_COVERED = /^(?:github_installation_missing|github_repository_not_installed|github_installation_not_linked_to_space|missing_capabilities:.*)$/u;
const SPACE_LAUNCH_REPOSITORY_CACHE_SECONDS = 300;
const SPACE_LAUNCH_REPOSITORY_CACHE = "xmatrix-space-launch-repositories";
const DEFAULT_LAUNCH_REPOSITORY_CACHE_ORIGIN = "https://xmatrix-hub.xmatrix.sh";
const SUPPORTED_GITHUB_ACTIONS = new Set([
  "issue_to_channel", "issue_to_thread", "subscribe", "unsubscribe", "comment",
  "create_issue", "close_issue", "reopen_issue", "review", "merge",
  "rerun_failed_jobs", "dispatch_workflow",
]);
const WORKFLOW_ID_PATTERN = /^(?:[1-9][0-9]*|[A-Za-z0-9_.-]+\.ya?ml)$/;
const REPO_SLUG_PATTERN = /^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/;
const GH_MENTION_PREFIX = String.raw`(?:^|\s)[@＠][\u200B-\u200D\uFEFF]*github:`;
const GH_REPO_TOKEN = String.raw`[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)?`;

const GITHUB_PERMISSION_CAPABILITIES: ReadonlyArray<readonly [string, "read" | "write", string]> = ([
  ["metadata", "read"], ["contents", "read"], ["contents", "write"],
  ["issues", "read"], ["issues", "write"], ["pull_requests", "read"], ["pull_requests", "write"],
  ["checks", "read"], ["checks", "write"], ["security_events", "read", "github.code_scanning.read"],
  ["actions", "read"], ["actions", "write"], ["workflows", "write"],
] as const).map(([key, level, cap]) => [key, level, cap ?? `github.${key}.${level}`]);

const LEGACY_GITHUB_CAPABILITY_SCOPES: Readonly<Record<string, string>> = Object.fromEntries(
  ["metadata:read", "issues:read", "issues:write", "pull_requests:read", "pull_requests:write", "checks:read"]
    .map((scope) => [`github.${scope.replace(":", ".")}`, scope]),
);

const RSA_PKCS8_PREFIX = new Uint8Array([
  0x02, 0x01, 0x00, 0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00,
]);

type GitHubInit = { method?: "GET" | "POST" | "PATCH" | "PUT"; json?: unknown };
const githubRepoPath = (owner: string, repo: string) => `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
const githubRepoUrl = (owner: string, repo: string) => `https://github.com/${owner}/${repo}`;
const githubRepoRef = (r: RepoSlug): GitHubRepositoryRef => ({ ...r, htmlUrl: githubRepoUrl(r.owner, r.repo) });
const asObj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const asArr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const asStr = (v: unknown): string | undefined => (typeof v === "string" && v.trim() ? v.trim() : undefined);
const asNum = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
const asBool = (v: unknown): boolean | undefined => (typeof v === "boolean" ? v : undefined);
const asLogin = (v: unknown): string | undefined => asStr(asObj(v).login);
const ignore404 = (error: unknown): Record<string, unknown> => {
  if (error instanceof Error && error.message === "github_api_404") return {};
  throw error;
};
const encodeRepoFilePath = (path: string) => path.split("/").map(encodeURIComponent).join("/");
const decodeBase64 = (value: unknown): Uint8Array | undefined => {
  const encoded = typeof value === "string" ? value.replace(/\s/gu, "") : "";
  return encoded ? Uint8Array.from(atob(encoded), (ch) => ch.charCodeAt(0)) : undefined;
};
const githubBase64 = (value: unknown): string => {
  const bytes = decodeBase64(value);
  return bytes ? new TextDecoder().decode(bytes) : "";
};
const githubAppJson = async (env: AppConnectorEnv, path: string, init?: GitHubInit) =>
  fetchGitHubJson(env, path, await configuredGitHubAppJwt(env), init);
const repoJson = (env: AppConnectorEnv, r: RepoSlug, suffix: string, token: string, init?: GitHubInit) =>
  fetchGitHubJson(env, `${githubRepoPath(r.owner, r.repo)}${suffix}`, token, init);
const repoCapabilityCall = async (
  env: AppConnectorEnv, connection: Conn, capability: string, repository: RepoSlug, suffix: string, init?: GitHubInit,
) => {
  const auth = await githubInstallationAuthWithCapability(env, connection, capability, repository);
  return { auth, payload: await repoJson(env, repository, suffix, auth.token, init) };
};

export function getAppConnectorProvider(providerId: string): AppConnectorProviderManifest | undefined {
  return CONNECTOR_MANIFESTS_BY_ID.get(providerId.trim().toLowerCase());
}

export function appConnectorMessageSenderSnapshot(providerId: string): Record<string, unknown> {
  const provider = getAppConnectorProvider(providerId);
  if (!provider) throw new TypeError("app connector message provider is unsupported");
  return {
    identityId: `app:${provider.id}`, kind: "app", label: provider.name, name: provider.name,
    userId: "", email: "", avatarUrl: `/app-connectors/${encodeURIComponent(provider.id)}.svg`,
  };
}

export async function buildGitHubAppInstallUrl(
  env: AppConnectorEnv,
  options: { appSlug: string; state: string; mode?: "add" | "manage" | "install"; installationId?: string },
): Promise<{ url: string; mode: "add" | "manage" | "install" }> {
  const appSlug = options.appSlug.trim(), state = options.state.trim();
  if (!appSlug || !state) throw new Error("github_install_url_invalid");
  const installUrl = new URL(`https://github.com/apps/${encodeURIComponent(appSlug)}/installations/new`);
  installUrl.searchParams.set("state", state);
  const installationId = options.installationId?.trim();
  const mode = options.mode === "manage" || options.mode === "add" || options.mode === "install"
    ? options.mode : installationId ? "manage" : "install";
  if (mode === "manage" && installationId) {
    try {
      const payload = await githubAppJson(env, `/app/installations/${encodeURIComponent(installationId)}`);
      const targetId = asNum(asObj(asObj(payload).account).id);
      if (typeof targetId === "number") installUrl.searchParams.set("target_id", String(targetId));
    } catch { /* Fall back to the generic install picker when installation lookup fails. */ }
  }
  return { url: installUrl.toString(), mode };
}

export function githubConnectionInstallationIds(connection: Pick<Conn, "metadata"> | { metadata?: Record<string, unknown> }): string[] {
  const ids: string[] = [], seen = new Set<string>();
  const raw = [...asArr(connection.metadata?.installationIds), connection.metadata?.installationId];
  for (const item of raw) {
    const id = typeof item === "string" ? item.trim() : "";
    if (id && id.length <= 80 && !seen.has(id)) {
      seen.add(id);
      ids.push(id);
    }
  }
  return ids.slice(0, 32);
}

function githubInstallationAccount(value: unknown): GitHubInstallationAccount | undefined {
  const installation = asObj(value), id = asNum(installation.id), account = asObj(installation.account);
  const login = asStr(account.login) || asStr(account.slug) || asStr(account.name);
  if (typeof id !== "number" || !login) return undefined;
  const avatarUrl = asStr(account.avatar_url), repositorySelection = asStr(installation.repository_selection);
  return {
    installationId: String(id),
    login: login.slice(0, 160),
    type: (asStr(account.type) || "User").slice(0, 40),
    ...(avatarUrl?.startsWith("https://") ? { avatarUrl } : {}),
    ...(repositorySelection ? { repositorySelection } : {}),
  };
}

export async function describeGitHubInstallation(env: AppConnectorEnv, installationId: string): Promise<GitHubInstallationAccount | undefined> {
  const payload = await githubAppJson(env, `/app/installations/${encodeURIComponent(installationId)}`).catch(() => undefined);
  return payload ? githubInstallationAccount(payload) : undefined;
}

export async function listGitHubUserInstallations(env: AppConnectorEnv, userToken: string): Promise<GitHubInstallationAccount[]> {
  return (await fetchGitHubPaged(env, "/user/installations", userToken, 100, 10, "installations"))
    .map(githubInstallationAccount).filter((a): a is GitHubInstallationAccount => !!a);
}

export async function githubAdministeredInstallations(
  env: AppConnectorEnv,
  userToken: string,
  accounts: readonly GitHubInstallationAccount[],
): Promise<{ githubUserId: number; installationIds: string[] }> {
  const user = asObj(await fetchGitHubJson(env, "/user", userToken));
  const viewer = asStr(user.login)?.toLowerCase(), githubUserId = asNum(user.id);
  if (!viewer || typeof githubUserId !== "number" || githubUserId < 1) throw new Error("github_user_unavailable");
  const installationIds: string[] = [];
  for (const account of accounts.slice(0, ADMINISTERED_INSTALLATION_LIMIT)) {
    const owned = account.type === "User"
      ? account.login.toLowerCase() === viewer
      : account.type === "Organization" && await githubAdministersEveryRepository(env, userToken, account.installationId).catch(() => false);
    if (owned) installationIds.push(account.installationId);
  }
  return { githubUserId, installationIds };
}

async function githubLinker(env: AppConnectorEnv, connection: Conn, installationId: string, token: string) {
  const link = connection.githubLinks?.find((c) => c.installationId === installationId);
  if (!link) return undefined;
  const login = asStr(asObj(await fetchGitHubJson(env, `/user/${link.githubUserId}`, token).catch(ignore404)).login);
  return login ? { githubUserId: link.githubUserId, login } : undefined;
}

async function githubUserAdministers(
  env: AppConnectorEnv, token: string, linker: { githubUserId: number; login: string }, owner: string, repo: string,
): Promise<boolean> {
  const permission = asObj(
    await repoJson(env, { owner, repo }, `/collaborators/${encodeURIComponent(linker.login)}/permission`, token).catch(ignore404),
  );
  return asNum(asObj(permission.user).id) === linker.githubUserId && permission.permission === "admin";
}

async function githubLinkerAdministers(env: AppConnectorEnv, connection: Conn, installationId: string, owner: string, repo: string, token: string) {
  const linker = await githubLinker(env, connection, installationId, token);
  return !!linker && githubUserAdministers(env, token, linker, owner, repo);
}

async function githubDelegatedRepositories(
  env: AppConnectorEnv, connection: Conn, installationId: string, repositories: GitHubInstallationRepository[], token: string,
): Promise<GitHubInstallationRepository[]> {
  if (repositories.length > DELEGATED_CATALOG_LIMIT) throw new Error("github_repository_catalog_too_large");
  const linker = await githubLinker(env, connection, installationId, token);
  if (!linker) throw new Error("github_repository_not_delegated");
  const answers = Array.from({ length: repositories.length }, () => false);
  let next = 0, failed = false;
  const workers = await Promise.allSettled(Array.from({ length: Math.min(DELEGATION_CHECKS_AT_ONCE, repositories.length) }, async () => {
    while (!failed && next < repositories.length) {
      const index = next++, repository = repositories[index]!;
      if (repository.archived) continue;
      answers[index] = repository.ownerUserId === linker.githubUserId ||
        await githubUserAdministers(env, token, linker, repository.owner, repository.name).catch((error) => {
          failed = true;
          throw error;
        });
    }
  }));
  const failure = workers.find((r) => r.status === "rejected");
  if (failure?.status === "rejected") throw failure.reason;
  return repositories.filter((_, i) => answers[i]);
}

export async function githubRepositoryDelegated(
  env: AppConnectorEnv, connection: Conn, installationId: string, owner: string, repo: string, readScope?: "code-scanning",
): Promise<boolean> {
  if (!githubConnectionHasInstallation(connection, installationId)) return false;
  try {
    const permissions: GitHubPermissionRequest = { metadata: "read", ...(readScope === "code-scanning" ? { security_events: "read" } : {}) };
    const auth = await githubInstallationAuthForId(env, installationId, { repositories: [repo], permissions });
    if (readScope === "code-scanning" && !auth.capabilities.includes("github.code_scanning.read")) return false;
    return await githubLinkerAdministers(env, connection, installationId, owner, repo, auth.token);
  } catch { return false; }
}

async function githubAdministersEveryRepository(env: AppConnectorEnv, userToken: string, installationId: string) {
  const installation = await githubInstallationAuthForId(env, installationId);
  const covered = asNum(asObj(await fetchGitHubJson(env, "/installation/repositories?per_page=1", installation.token)).total_count);
  if (typeof covered !== "number" || covered < 1 || covered > ADMINISTERED_REPOSITORY_PAGES * 100) return false;
  const rows = await fetchGitHubPaged(
    env, `/user/installations/${encodeURIComponent(installationId)}/repositories`, userToken, 100, ADMINISTERED_REPOSITORY_PAGES, "repositories",
  );
  const administered = new Set<number>();
  for (const raw of rows) {
    const repository = asObj(raw), repositoryId = asNum(repository.id);
    if (typeof repositoryId !== "number" || asObj(repository.permissions).admin !== true) return false;
    administered.add(repositoryId);
  }
  return administered.size === covered;
}

export function githubConnectionHasInstallation(
  connection: Pick<Conn, "metadata"> | { metadata?: Record<string, unknown> },
  installationId: string,
): boolean {
  const needle = installationId.trim();
  return !!needle && githubConnectionInstallationIds(connection).includes(needle);
}

export async function githubConnectionInstallationFor(
  env: AppConnectorEnv, connection: Pick<Conn, "metadata">, owner: string, repo: string,
): Promise<string> {
  const installationId = await resolveGitHubRepositoryInstallationId(env, owner, repo);
  if (!githubConnectionHasInstallation(connection, installationId)) throw new Error("github_installation_not_linked_to_space");
  return installationId;
}

export async function githubCommitCheckVerdict(
  env: AppConnectorEnv, installationId: string, owner: string, repo: string, sha: string, number: number,
): Promise<GitHubCommitCheckVerdict> {
  const auth = await githubInstallationAuthForId(env, installationId, { repositories: [repo] }), slug = { owner, repo };
  const get = (suffix: string) => repoJson(env, slug, suffix, auth.token);
  if (asObj(asObj(await get(`/pulls/${number}`)).head).sha !== sha) return { state: "pending" };
  const commit = `/commits/${encodeURIComponent(sha)}`;
  const completeList = (raw: unknown, key: string) => {
    const obj = asObj(raw), list = obj[key];
    return Array.isArray(list) && obj.total_count === list.length ? list.map(asObj) : undefined;
  };
  const suites = completeList(await get(`${commit}/check-suites?per_page=100`), "check_suites");
  if (!suites) return { state: "pending" };
  let settledAt = "";
  const failed: Array<{ name: string; url?: string }> = [];
  for (const suite of suites) {
    const empty = Number(suite.latest_check_runs_count) === 0;
    if (empty && asObj(suite.app).slug !== "github-actions") continue;
    if (suite.status !== "completed") return { state: "pending" };
    if (empty && FAILED_CHECK_CONCLUSIONS.has(asStr(suite.conclusion) ?? "")) {
      const suiteId = Number(suite.id);
      let name = "GitHub Actions", url = asStr(suite.html_url), ignore = false;
      if (Number.isSafeInteger(suiteId) && suiteId > 0) {
        try {
          const suiteRuns = asArr(asObj(await get(`/actions/runs?check_suite_id=${suiteId}&per_page=10`)).workflow_runs).map(asObj);
          if (suiteRuns.length) {
            if (suiteRuns.every((wf) => asStr(wf.event) === "pull_request_target")) ignore = true;
            else {
              name = asStr(suiteRuns[0]!.name) ?? name;
              url = asStr(suiteRuns[0]!.html_url) ?? url;
            }
          }
        } catch { /* Fail closed on API errors so real CI failures are never hidden. */ }
      }
      if (!ignore) failed.push({ name, ...(url ? { url } : {}) });
    }
    const updated = asStr(suite.updated_at) ?? "";
    if (updated > settledAt) settledAt = updated;
  }
  const runs = completeList(await get(`${commit}/check-runs?filter=latest&per_page=100`), "check_runs");
  if (!runs?.length || !settledAt) return { state: "pending" };
  let hasSuccess = false;
  for (const run of runs) {
    if (run.status !== "completed") return { state: "pending" };
    const conclusion = asStr(run.conclusion) ?? "";
    if (conclusion === "success") hasSuccess = true;
    if (PASSED_CHECK_CONCLUSIONS.has(conclusion)) continue;
    if (!FAILED_CHECK_CONCLUSIONS.has(conclusion)) return { state: "pending" };
    const url = asStr(run.html_url);
    failed.push({ name: asStr(run.name) ?? "check", ...(url ? { url } : {}) });
  }
  return !failed.length && !hasSuccess ? { state: "pending" } : { state: failed.length ? "failed" : "passed", failed, settledAt };
}

export async function mintGitHubRepositoryToken(
  env: AppConnectorEnv, connection: Conn, owner: string, repo: string,
): Promise<GitHubRepositoryTokenGrant> {
  if (connection.providerId !== "github") throw new Error("github_connection_required");
  let auth: GitHubInstallationAuth;
  try {
    auth = await githubInstallationAuthForRepository(env, connection, owner, repo, AGENT_GIT_TOKEN_PERMISSIONS);
  } catch (error) {
    if (!(error instanceof Error) || error.message !== "github_api_422") throw error;
    auth = await githubInstallationAuthForRepository(env, connection, owner, repo, AGENT_GIT_TOKEN_READ_PERMISSIONS);
  }
  return { token: auth.token, expiresAt: auth.expiresAt, capabilities: auth.capabilities, repository: { owner, repo } };
}

export async function readGitHubRepositoryForImport(
  env: AppConnectorEnv, connection: Conn, repository: RepoSlug,
): Promise<GitHubRepositoryForImport> {
  const { auth, payload: repoRaw } = await repoCapabilityCall(env, connection, "github.contents.read", repository, "");
  const get = (suffix: string) => repoJson(env, repository, suffix, auth.token);
  const repo = asObj(repoRaw), branch = asStr(repo.default_branch) || "main";
  const [readme, tree, issues] = await Promise.all([
    get("/readme").catch(ignore404), get(`/git/trees/${encodeURIComponent(branch)}?recursive=1`), get("/issues?state=open&per_page=100"),
  ]);
  let budget = IMPORT_TEXT_BUDGET;
  const take = (value: string) => {
    const kept = value.slice(0, Math.max(0, budget));
    budget -= kept.length;
    return kept;
  };
  const readmeObj = asObj(readme), readmeText = take(githubBase64(readmeObj.content)), readmePath = asStr(readmeObj.path) || "";
  const paths = asArr(asObj(tree).tree).map(asObj)
    .filter((e) => e.type === "blob").map((e) => asStr(e.path) || "")
    .filter((p) => /\.mdx?$/iu.test(p) && p !== readmePath && !/(^|\/)(node_modules|vendor|\.github)\//u.test(p))
    .sort((a, b) => a.split("/").length - b.split("/").length || a.localeCompare(b))
    .slice(0, IMPORT_DOCUMENTS);
  const documents: GitHubRepositoryForImport["documents"] = [];
  for (const path of paths) {
    if (budget <= 0) break;
    documents.push({ path, text: take(githubBase64(asObj(await get(`/contents/${encodeRepoFilePath(path)}?ref=${encodeURIComponent(branch)}`)).content)) });
  }
  return {
    repository: `${repository.owner}/${repository.repo}`, description: asStr(repo.description) || "", readme: readmeText, documents,
    openIssues: asArr(issues).map(asObj).map((issue) => ({
      number: asNum(issue.number) ?? 0, title: asStr(issue.title) || "", url: asStr(issue.html_url) || "",
      pullRequest: Boolean(issue.pull_request), labels: githubIssueLabels(issue.labels), excerpt: (asStr(issue.body) || "").slice(0, 300),
    })),
  };
}

export async function readGitHubFile(
  env: AppConnectorEnv, connection: Conn, file: { owner: string; repo: string; path: string; ref: string | null },
): Promise<GitHubFileContent> {
  const suffix = `/contents/${encodeRepoFilePath(file.path)}${file.ref ? `?ref=${encodeURIComponent(file.ref)}` : ""}`;
  let payload: unknown;
  try {
    ({ payload } = await repoCapabilityCall(env, connection, "github.contents.read", file, suffix));
  } catch (error) {
    if (error instanceof Error && GITHUB_REPOSITORY_NOT_COVERED.test(error.message)) throw new GitHubFileError("github_repository_not_covered", 403);
    if (error instanceof Error && error.message === "github_api_404") throw new GitHubFileError("github_file_not_found", 404);
    throw new GitHubFileError("github_read_failed", 502);
  }
  const item = asObj(payload);
  if (Array.isArray(payload) || item.type !== "file") throw new GitHubFileError("github_file_not_a_file", 422);
  const bytes = item.encoding === "base64" ? decodeBase64(item.content) : undefined;
  let text: string | null = null, truncated = false;
  if (bytes) {
    try { text = bytes.includes(0) ? null : new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { text = null; }
    if (text !== null && text.length > GITHUB_FILE_TEXT_LIMIT) {
      text = text.slice(0, GITHUB_FILE_TEXT_LIMIT);
      truncated = true;
    }
  }
  return {
    repository: `${file.owner}/${file.repo}`, path: file.path, ref: file.ref, sha: asStr(item.sha) || "",
    size: asNum(item.size) ?? 0, htmlUrl: asStr(item.html_url) || null, text, truncated,
  };
}

export async function publishGitHubCheckRun(
  env: AppConnectorEnv, connection: Conn, repository: RepoSlug,
  check: { name: string; headSha: string; conclusion: "success" | "failure"; title: string; summary: string; detailsUrl?: string },
): Promise<void> {
  await repoCapabilityCall(env, connection, "github.checks.write", repository, "/check-runs", {
    method: "POST",
    json: {
      name: check.name, head_sha: check.headSha, status: "completed", conclusion: check.conclusion,
      ...(check.detailsUrl ? { details_url: check.detailsUrl } : {}),
      output: { title: check.title.slice(0, 250), summary: check.summary.slice(0, 60_000) },
    },
  });
}

export async function readGitHubPullRequestForReview(
  env: AppConnectorEnv, connection: Conn, repository: RepoSlug, number: number,
): Promise<GitHubPullRequestForReview> {
  const { auth, payload } = await repoCapabilityCall(env, connection, "github.pull_requests.read", repository, `/pulls/${number}`);
  const get = (suffix: string) => repoJson(env, repository, suffix, auth.token), pull = asObj(payload), headSha = asStr(asObj(pull.head).sha) || "";
  const [files, checks, open] = await Promise.all([
    get(`/pulls/${number}/files?per_page=100`), get(`/commits/${encodeURIComponent(headSha)}/check-runs?per_page=100`), get("/pulls?state=open&per_page=50"),
  ]);
  let budget = REVIEW_PATCH_BUDGET;
  return {
    number, title: asStr(pull.title) || "", body: asStr(pull.body) || "", draft: asBool(pull.draft) === true, headSha,
    repositoryPublic: githubRepositoryIsPublic(asObj(pull.base).repo), author: asLogin(pull.user) || "",
    files: asArr(files).map((value) => {
      const f = asObj(value), patch = (asStr(f.patch) || "").slice(0, Math.max(0, budget));
      budget -= patch.length;
      return {
        filename: asStr(f.filename) || "", status: asStr(f.status) || "",
        additions: asNum(f.additions) ?? 0, deletions: asNum(f.deletions) ?? 0, patch,
      };
    }),
    checks: asArr(asObj(checks).check_runs).map(asObj)
      .map((run) => ({ name: asStr(run.name) || "", status: asStr(run.status) || "", conclusion: asStr(run.conclusion) ?? null }))
      .filter((run) => !run.name.startsWith("xmatrix/")),
    openPullRequests: asArr(open).map(asObj).filter((item) => asNum(item.number) !== number)
      .map((item) => ({ number: asNum(item.number) ?? 0, title: asStr(item.title) || "", url: asStr(item.html_url) || "" })),
  };
}

const readGitHubPullRequest = async (env: AppConnectorEnv, connection: Conn, repository: RepoSlug, number: number) =>
  asObj((await repoCapabilityCall(env, connection, "github.pull_requests.read", repository, `/pulls/${number}`)).payload);

export async function readGitHubPullRequestHead(...pull: Parameters<typeof readGitHubPullRequest>): Promise<string> {
  const sha = asStr(asObj((await readGitHubPullRequest(...pull)).head).sha);
  if (!sha) throw new Error("github_pull_request_head_missing");
  return sha;
}
export const readGitHubPullRequestTitle = async (...pull: Parameters<typeof readGitHubPullRequest>): Promise<string> =>
  asStr((await readGitHubPullRequest(...pull)).title) ?? "";
export const readGitHubPullRequestOpen = async (...pull: Parameters<typeof readGitHubPullRequest>): Promise<boolean> =>
  asStr((await readGitHubPullRequest(...pull)).state) === "open";

function workflowRunState(run: Record<string, unknown>): GitHubWorkflowRunState {
  const attempt = Number(run.run_attempt), headSha = asStr(run.head_sha), headBranch = asStr(run.head_branch);
  const event = asStr(run.event), startedAt = asStr(run.run_started_at) || asStr(run.created_at);
  const pullRequestNumbers = asArr(run.pull_requests).map((i) => Number(asObj(i).number)).filter((n) => Number.isSafeInteger(n) && n > 0);
  return {
    status: asStr(run.status) ?? "", conclusion: asStr(run.conclusion) ?? "",
    name: asStr(run.display_title) || asStr(run.name) || "", runNumber: Number(run.run_number) || 0, url: asStr(run.html_url) ?? "",
    ...(Number.isSafeInteger(attempt) && attempt > 1 ? { attempt } : {}), ...(headSha ? { headSha } : {}),
    ...(headBranch ? { headBranch } : {}), ...(event ? { event } : {}),
    ...(pullRequestNumbers.length > 0 ? { pullRequestNumbers } : {}), ...(startedAt ? { startedAt } : {}),
  };
}

export async function readGitHubWorkflowRun(
  env: AppConnectorEnv, connection: Conn, repository: RepoSlug, runId: number,
): Promise<GitHubWorkflowRunState> {
  return workflowRunState(asObj((await repoCapabilityCall(env, connection, "github.actions.read", repository, `/actions/runs/${runId}`)).payload));
}

export async function listGitHubWorkflowRuns(
  env: AppConnectorEnv, connection: Conn, repository: RepoSlug, workflow: { workflowId: number; branch: string },
): Promise<GitHubWorkflowRunListed[]> {
  const suffix = `/actions/workflows/${workflow.workflowId}/runs?branch=${encodeURIComponent(workflow.branch)}&per_page=30`;
  const { payload } = await repoCapabilityCall(env, connection, "github.actions.read", repository, suffix);
  return asArr(asObj(payload).workflow_runs).map((value) => {
    const run = asObj(value);
    return { id: Number(run.id) || 0, ...workflowRunState(run) };
  }).filter((run) => Number.isSafeInteger(run.id) && run.id > 0);
}

export async function checkAppConnectorProviderConnection(env: AppConnectorEnv, connection: Conn): Promise<void> {
  if (connection.providerId !== "github") return;
  const installationIds = githubConnectionInstallationIds(connection);
  if (installationIds.length === 0) throw new Error("github_installation_missing");
  let lastError: unknown;
  for (const installationId of installationIds) {
    try {
      await githubInstallationAuthForId(env, installationId);
      return;
    } catch (error) { lastError = error; }
  }
  throw lastError instanceof Error ? lastError : new Error("github_installation_token_missing");
}

export async function resolveAppConnectorCompletionOptions(
  env: AppConnectorEnv, connection: Conn, source: AppConnectorCompletionDynamicSource, parent?: string,
): Promise<AppConnectorCompletionOption[]> {
  if (connection.providerId !== "github") throw new Error("connector_completion_source_unsupported");
  const repositories = (await fetchGitHubInstallationRepositories(env, connection)).filter((r) => !r.archived);
  if (source === "github-organizations") {
    const owners = new Map<string, string>();
    for (const r of repositories) if (!owners.has(r.owner.toLowerCase())) owners.set(r.owner.toLowerCase(), r.owner);
    return [...owners.entries()].map(([id, owner]) => ({ id, value: owner, label: owner })).sort((a, b) => a.label.localeCompare(b.label));
  }
  if (source === "github-repositories") {
    const owner = parent?.trim().toLowerCase();
    if (!owner) throw new Error("connector_completion_parent_required");
    return repositories.filter((r) => r.owner.toLowerCase() === owner).sort(compareRepositoriesByRecentActivity)
      .map((r) => ({ id: r.id, value: r.name, label: r.name, description: r.private ? "Private repository" : "Repository" }));
  }
  throw new Error("connector_completion_source_unsupported");
}

export async function spaceLaunchTargetRepositories(env: AppConnectorEnv, connection: Conn): Promise<LaunchTargetRepo[]> {
  if (connection.providerId !== "github") throw new Error("github_connection_required");
  const cacheKey = spaceLaunchRepositoryCacheKey(env, connection);
  const cache = cacheKey && typeof caches !== "undefined" ? await caches.open(SPACE_LAUNCH_REPOSITORY_CACHE).catch(() => undefined) : undefined;
  if (cache && cacheKey) {
    const cached = await cache.match(cacheKey).then((hit) => hit?.json()).catch(() => undefined);
    if (Array.isArray(cached)) return cached as LaunchTargetRepo[];
  }
  const targets = (await fetchGitHubInstallationRepositories(env, connection)).filter((r) => !r.archived)
    .sort(compareRepositoriesByRecentActivity)
    .map((r) => ({ value: `${r.owner}/${r.name}`, private: r.private, ...(r.description ? { description: r.description } : {}) }));
  if (cache && cacheKey) {
    const headers = { "cache-control": `max-age=${SPACE_LAUNCH_REPOSITORY_CACHE_SECONDS}`, "content-type": "application/json" };
    await cache.put(cacheKey, new Response(JSON.stringify(targets), { headers })).catch(() => undefined);
  }
  return targets;
}

function spaceLaunchRepositoryCacheKey(env: AppConnectorEnv, connection: Conn): Request | undefined {
  const installationIds = githubConnectionInstallationIds(connection);
  if (installationIds.length === 0) return undefined;
  let origin = DEFAULT_LAUNCH_REPOSITORY_CACHE_ORIGIN;
  if (env.HUB_URL?.trim()) {
    try {
      const parsed = new URL(env.HUB_URL.trim());
      if (parsed.protocol === "https:" || parsed.protocol === "http:") origin = parsed.origin;
    } catch { /* fall through to default Hub zone origin */ }
  }
  const linkers = (connection.githubLinks ?? []).map((link) => `${link.installationId}=${link.githubUserId}`).sort();
  return new Request(
    `${origin}/__internal/launch-target-repositories/${encodeURIComponent(connection.id)}` +
    `/${encodeURIComponent(installationIds.join(","))}/${encodeURIComponent(linkers.join(","))}/${connection.version ?? 0}`,
  );
}

const COMMENT_PATTERNS = [
  new RegExp(`${GH_MENTION_PREFIX}comment:${GH_REPO_TOKEN}:#?[1-9][0-9]*\\b([\\s\\S]*)$`, "i"),
  /https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/(?:issues|pull)\/[1-9][0-9]*\b([\s\S]*)$/i,
  /\b[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+#[1-9][0-9]*\b([\s\S]*)$/i,
  /(?:^|\s)#[1-9][0-9]*\b([\s\S]*)$/i,
];
const CREATE_ISSUE_RE = new RegExp(`${GH_MENTION_PREFIX}create_issue(?::(${GH_REPO_TOKEN}))?\\b([\\s\\S]*)$`, "i");
const REVIEW_RE = new RegExp(`${GH_MENTION_PREFIX}review:${GH_REPO_TOKEN}:#?[1-9][0-9]*\\b(?:\\s+([A-Za-z_-]+))?([\\s\\S]*)$`, "i");
const MERGE_RE = new RegExp(`${GH_MENTION_PREFIX}merge:${GH_REPO_TOKEN}:#?[1-9][0-9]*\\b(?:\\s+(merge|squash|rebase))?`, "i");
const RERUN_RE = new RegExp(`${GH_MENTION_PREFIX}rerun_failed_jobs:([^:\\s]+):([1-9][0-9]*)\\s*$`, "i");
const DISPATCH_RE = new RegExp(`${GH_MENTION_PREFIX}dispatch_workflow:([^:\\s]+):([^:\\s]+):([^\\s:]+)(?:\\s+([\\s\\S]+))?$`, "i");
const ISSUE_CMD_RE = new RegExp(
  `${GH_MENTION_PREFIX}(?:subscribe|unsubscribe|comment|close_issue|reopen_issue|review|merge):([^:\\s]+):#?([1-9][0-9]*)\\b`,
  "i",
);
const REPO_CMD_RE = new RegExp(`${GH_MENTION_PREFIX}(?:subscribe|unsubscribe)(?::(${GH_REPO_TOKEN}))?(?:\\s+|$)`, "i");
const REVIEW_EVENTS: Readonly<Record<string, "APPROVE" | "REQUEST_CHANGES" | "COMMENT">> = {
  approve: "APPROVE", request_changes: "REQUEST_CHANGES", comment: "COMMENT",
};

const terminalResult = (
  status: Exclude<AppConnectorExecutionStatus, "queued" | "completed">,
  reason: string,
): AppConnectorProviderExecutionResult => ({ type: "terminal", status, reason });

export async function executeAppConnectorProviderAction(
  context: AppConnectorProviderExecutionContext,
): Promise<AppConnectorProviderExecutionResult> {
  const { env, mention, message, connection } = context;
  const provider = getAppConnectorProvider(mention.appId);
  const action = mention.appId === "github" ? (mention.actionId || "subscribe") : (mention.actionId || "default");
  if (!provider) return terminalResult("blocked", "unsupported_provider");
  if (provider.status !== "available") return terminalResult("planned", "planned_connector");
  if (provider.id !== "github" || !SUPPORTED_GITHUB_ACTIONS.has(action)) return terminalResult("blocked", "unsupported_action");

  let errorRepo: RepoSlug | undefined;
  const body = message.body || "";
  try {
    if (action === "create_issue") {
      const m = body.match(CREATE_ISSUE_RE);
      const repo = m?.[1] ? githubRepositoryRef(m[1], connection) : githubConnectionRepository(connection);
      const [firstLine = "", ...rest] = (m?.[2] || "").trim().split(/\r?\n/), title = firstLine.trim();
      if (!repo) return terminalResult("failed", "missing_github_repository");
      if (!title) return terminalResult("failed", "missing_github_issue_title");
      errorRepo = repo;
      const bodyText = rest.join("\n").trim() || undefined;
      const { auth, payload } = await repoCapabilityCall(env, connection, "github.issues.write", repo, "/issues", {
        method: "POST", json: { title, ...(bodyText ? { body: bodyText } : {}) },
      });
      const obj = asObj(payload), num = asNum(obj.number), ref = num ? githubIssueRef(repo.owner, repo.repo, String(num)) : undefined;
      if (!num) throw new Error("github_issue_create_missing_number");
      if (!ref) throw new Error("github_issue_create_invalid_ref");
      return {
        type: "github_issue_created", capabilities: auth.capabilities,
        issue: issueSnapshotFromObject(ref, obj, { kind: "issue", title, state: "open", comments: [] }),
      };
    }
    if (action === "rerun_failed_jobs") {
      const m = body.match(RERUN_RE), repo = m ? githubRepositoryRef(m[1], connection) : undefined, runId = m ? Number(m[2]) : undefined;
      if (!repo) return terminalResult("failed", "missing_github_repository");
      if (!Number.isSafeInteger(runId)) return terminalResult("failed", "invalid_github_actions_run_id");
      errorRepo = repo;
      const { auth } = await repoCapabilityCall(
        env, connection, "github.actions.write", repo, `/actions/runs/${runId}/rerun-failed-jobs`, { method: "POST" },
      );
      return { type: "github_actions_failed_jobs_rerun", repository: githubRepoRef(repo), capabilities: auth.capabilities, runId: runId! };
    }
    if (action === "dispatch_workflow") {
      const parsed = extractGitHubWorkflowDispatchInput(body, connection);
      if ("error" in parsed) return terminalResult("failed", parsed.error);
      const configured = asArr(connection.metadata?.actionsWorkflowIds)
        .filter((v): v is string => typeof v === "string" && v.length <= 128 && WORKFLOW_ID_PATTERN.test(v));
      if (![...new Set(configured)].slice(0, 32).includes(parsed.workflowId)) return terminalResult("blocked", "github_workflow_not_allowed");
      errorRepo = parsed.repository;
      const suffix = `/actions/workflows/${encodeURIComponent(parsed.workflowId)}/dispatches`;
      const { auth } = await repoCapabilityCall(env, connection, "github.actions.write", parsed.repository, suffix, {
        method: "POST", json: { ref: parsed.ref, ...(Object.keys(parsed.inputs).length ? { inputs: parsed.inputs } : {}) },
      });
      return { type: "github_workflow_dispatched", ...parsed, capabilities: auth.capabilities };
    }
    const issueRef = extractGitHubIssueRef(body, connection);
    if (!issueRef && (action === "subscribe" || action === "unsubscribe")) {
      const repository = extractGitHubRepositoryRef(body, connection);
      if (!repository) return terminalResult("failed", "missing_github_issue_or_repository");
      errorRepo = repository;
      const auth = await githubInstallationAuthForRepository(env, connection, repository.owner, repository.repo);
      return { type: action === "subscribe" ? "github_subscribe_repository" : "github_unsubscribe_repository", repository, capabilities: auth.capabilities };
    }
    if (!issueRef) return terminalResult("failed", "missing_github_issue_url");
    errorRepo = issueRef;
    if (action === "merge") {
      const methodRaw = body.match(MERGE_RE)?.[1]?.toLowerCase();
      const method = methodRaw === "merge" || methodRaw === "squash" || methodRaw === "rebase" ? methodRaw : undefined;
      const { fetched, auth } = await requirePullRequestWriteAuth(env, connection, issueRef, "github_merge_target_not_pull_request");
      const payload = asObj(await repoJson(env, issueRef, `/pulls/${issueRef.issueNumber}/merge`, auth.token,
        { method: "PUT", json: method ? { merge_method: method } : {} }));
      const merged = asBool(payload.merged) === true, msg = asStr(payload.message);
      if (!merged) throw new Error(`github_pull_request_not_merged${msg ? `:${msg}` : ""}`);
      return {
        type: "github_pull_request_merged", capabilities: auth.capabilities,
        issue: { ...fetched.issue, state: "closed", pullRequest: fetched.issue.pullRequest ? { ...fetched.issue.pullRequest, merged: true } : undefined },
        merge: { merged, sha: asStr(payload.sha), message: msg, method },
      };
    }
    if (action === "review") {
      const m = body.match(REVIEW_RE), event = REVIEW_EVENTS[(m?.[1] || "").trim().toLowerCase().replace(/-/g, "_")];
      const reviewBody = (m?.[2] || "").trim() || undefined;
      if (!event) return terminalResult("failed", "missing_github_review_event");
      if ((event === "REQUEST_CHANGES" || event === "COMMENT") && !reviewBody) return terminalResult("failed", "missing_github_review_body");
      const { fetched, auth } = await requirePullRequestWriteAuth(env, connection, issueRef, "github_review_target_not_pull_request");
      const review = asObj(await repoJson(env, issueRef, `/pulls/${issueRef.issueNumber}/reviews`, auth.token,
        { method: "POST", json: { event, ...(reviewBody ? { body: reviewBody } : {}) } }));
      return {
        type: "github_pull_request_review_submitted", issue: fetched.issue, capabilities: auth.capabilities,
        review: {
          author: asLogin(review.user), body: asStr(review.body), htmlUrl: asStr(review.html_url),
          submittedAt: asStr(review.submitted_at), state: asStr(review.state),
        },
      };
    }
    if (action === "close_issue" || action === "reopen_issue") {
      const nextState = action === "close_issue" ? "closed" : "open";
      const { auth, fetched } = await githubIssueWriteAuth(env, connection, issueRef);
      const obj = asObj(await repoJson(env, issueRef, `/issues/${issueRef.issueNumber}`, auth.token, { method: "PATCH", json: { state: nextState } }));
      return {
        type: "github_issue_state_changed", capabilities: auth.capabilities,
        issue: {
          ...fetched.issue, state: asStr(obj.state) || nextState, title: asStr(obj.title) || fetched.issue.title,
          body: asStr(obj.body) || fetched.issue.body, htmlUrl: asStr(obj.html_url) || fetched.issue.htmlUrl, labels: githubIssueLabels(obj.labels),
        },
      };
    }
    if (action === "comment") {
      const commentBody = COMMENT_PATTERNS.map(p => body.match(p)?.[1]?.trim()).find(Boolean) ?? "";
      if (!commentBody) return terminalResult("failed", "missing_github_comment_body");
      const { auth, fetched } = await githubIssueWriteAuth(env, connection, issueRef);
      const payload = await repoJson(env, issueRef, `/issues/${issueRef.issueNumber}/comments`, auth.token, { method: "POST", json: { body: commentBody } });
      return { type: "github_comment_created", issue: fetched.issue, capabilities: auth.capabilities, comment: mapComment(payload) };
    }
    if (action === "unsubscribe") {
      return {
        type: "github_unsubscribe_issue", capabilities: [],
        issue: { ref: issueRef, kind: "issue", title: "", state: "unknown", htmlUrl: issueRef.htmlUrl, labels: [], comments: [] },
      };
    }
    const fetched = await fetchGitHubIssueSnapshot(env, connection, issueRef);
    const type = action === "subscribe" ? "github_subscribe_issue" : action === "issue_to_thread" ? "github_issue_to_thread" : "github_issue_to_channel";
    return { type, ...fetched };
  } catch (error) {
    return githubConnectorTerminalFailure(error, errorRepo);
  }
}

function extractGitHubWorkflowDispatchInput(
  body: string | undefined,
  connection?: Conn,
): { error: string } | { repository: GitHubRepositoryRef; workflowId: string; ref: string; inputs: Record<string, GitHubWorkflowInputValue> } {
  const match = (body || "").trimEnd().match(DISPATCH_RE);
  if (!match) return { error: "invalid_github_workflow_dispatch" };
  const repo = githubRepositoryRef(match[1], connection);
  if (!repo) return { error: "missing_github_repository" };
  const [, , workflowId, ref, rawInputs] = match;
  if (!WORKFLOW_ID_PATTERN.test(workflowId)) return { error: "invalid_github_workflow_id" };
  if (ref.length > 200 || !/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(ref) || ref.includes("..") || ref.includes("//")
    || ref.includes("@{") || ref.endsWith("/") || ref.endsWith(".") || ref.endsWith(".lock")) {
    return { error: "invalid_github_workflow_ref" };
  }
  const inputs = rawInputs?.trim() ? parseGitHubWorkflowInputs(rawInputs.trim()) : {};
  if (!inputs) return { error: "invalid_github_workflow_inputs" };
  return { repository: githubRepoRef(repo), workflowId, ref, inputs };
}

function parseGitHubWorkflowInputs(text: string): Record<string, GitHubWorkflowInputValue> | undefined {
  if (text.length > 8 * 1024) return undefined;
  let value: unknown;
  try { value = JSON.parse(text); } catch { return undefined; }
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const entries = Object.entries(value as Record<string, unknown>);
  if (entries.length > 10) return undefined;
  const valid = (v: unknown): v is GitHubWorkflowInputValue =>
    (typeof v === "string" && v.length <= 1024) || typeof v === "boolean" || (typeof v === "number" && Number.isFinite(v));
  return entries.every(([k, v]) => /^[A-Za-z_][A-Za-z0-9_-]{0,63}$/.test(k) && valid(v))
    ? Object.fromEntries(entries) as Record<string, GitHubWorkflowInputValue> : undefined;
}

function extractGitHubIssueRef(body: string, connection?: Conn): GitHubIssueRef | undefined {
  const cmd = body.match(ISSUE_CMD_RE);
  if (cmd) {
    const repo = githubRepositoryRef(cmd[1], connection);
    if (repo) return githubIssueRef(repo.owner, repo.repo, cmd[2]);
  }
  const url = body.match(/https:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/(?:issues|pull)\/([1-9][0-9]*)\b/i);
  if (url) return githubIssueRef(url[1], url[2], url[3]);
  const full = body.match(/\b([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)#([1-9][0-9]*)\b/);
  if (full) return githubIssueRef(full[1], full[2], full[3]);
  const short = body.match(/(?:^|\s)#([1-9][0-9]*)\b/);
  const repo = short ? githubConnectionRepository(connection) : undefined;
  return short && repo ? githubIssueRef(repo.owner, repo.repo, short[1]) : undefined;
}

function extractGitHubRepositoryRef(body: string, connection?: Conn): GitHubRepositoryRef | undefined {
  const url = body.match(/https:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)(?:[\s/#?]|$)/i);
  if (url) return githubRepoRef({ owner: url[1], repo: url[2] });
  const cmd = body.match(REPO_CMD_RE);
  if (!cmd) return undefined;
  const repo = cmd[1] ? githubRepositoryRef(cmd[1], connection) : githubConnectionRepository(connection);
  return repo ? githubRepoRef(repo) : undefined;
}

function githubRepositoryRef(input: string, connection?: Conn): RepoSlug | undefined {
  const defaultRepo = input.includes("/") ? undefined : githubConnectionRepository(connection);
  const candidate = input.includes("/") ? input : defaultRepo ? `${defaultRepo.owner}/${input.trim()}` : undefined;
  const match = candidate?.match(REPO_SLUG_PATTERN);
  return match ? { owner: match[1], repo: match[2] } : undefined;
}

function githubIssueRef(ownerInput: string, repoInput: string, numberInput: string): GitHubIssueRef | undefined {
  const owner = ownerInput.trim(), repo = repoInput.trim(), issueNumber = Number.parseInt(numberInput, 10);
  return Number.isSafeInteger(issueNumber) ? { owner, repo, issueNumber, htmlUrl: `${githubRepoUrl(owner, repo)}/issues/${issueNumber}` } : undefined;
}

function githubConnectionRepository(connection?: Conn): RepoSlug | undefined {
  const metadata = connection?.metadata || {};
  const value = asStr(metadata.repository) || asStr(metadata.githubRepository) || "";
  const match = value.match(REPO_SLUG_PATTERN);
  return match ? { owner: match[1], repo: match[2] } : undefined;
}

function mapComment(raw: unknown): GitHubIssueCommentEntry {
  const obj = asObj(raw);
  return { author: asLogin(obj.user), body: asStr(obj.body), htmlUrl: asStr(obj.html_url), createdAt: asStr(obj.created_at) };
}

function issueSnapshotFromObject(
  ref: GitHubIssueRef,
  issueObject: Record<string, unknown>,
  defaults: {
    kind: "issue" | "pull_request"; title: string; state: string; htmlUrl?: string;
    pullRequest?: GitHubIssueSnapshot["pullRequest"]; comments: GitHubIssueCommentEntry[];
  },
): GitHubIssueSnapshot {
  return {
    ref, kind: defaults.kind,
    title: asStr(issueObject.title) || defaults.title,
    state: asStr(issueObject.state) || defaults.state,
    author: asLogin(issueObject.user), body: asStr(issueObject.body),
    htmlUrl: defaults.htmlUrl || asStr(issueObject.html_url) || ref.htmlUrl,
    labels: githubIssueLabels(issueObject.labels),
    ...(defaults.pullRequest ? { pullRequest: defaults.pullRequest } : {}),
    comments: defaults.comments,
  };
}

async function fetchGitHubIssueSnapshot(env: AppConnectorEnv, connection: Conn, ref: GitHubIssueRef) {
  const issuePath = `${githubRepoPath(ref.owner, ref.repo)}/issues/${ref.issueNumber}`;
  const auth = await githubInstallationAuthForRepository(env, connection, ref.owner, ref.repo);
  if (!githubAuthHasCapability(auth, connection, "github.issues.read")
    && !githubAuthHasCapability(auth, connection, "github.pull_requests.read")) {
    throw new Error("missing_capabilities:github.issues.read");
  }
  const issueObject = asObj(await fetchGitHubJson(env, issuePath, auth.token));
  const isPullRequest = Object.keys(asObj(issueObject.pull_request)).length > 0;
  if (isPullRequest && !githubAuthHasCapability(auth, connection, "github.pull_requests.read")) {
    throw new Error("missing_capabilities:github.pull_requests.read");
  }
  const pullRequest = isPullRequest ? await fetchGitHubPullRequestSnapshot(env, auth.token, ref) : undefined;
  const comments = await fetchGitHubPaged(env, `${issuePath}/comments`, auth.token, 100, 20).catch(() => []);
  return {
    issue: issueSnapshotFromObject(ref, issueObject, {
      kind: isPullRequest ? "pull_request" : "issue", title: `${ref.owner}/${ref.repo}#${ref.issueNumber}`,
      state: "unknown", htmlUrl: pullRequest?.htmlUrl, pullRequest, comments: comments.map(mapComment),
    }),
    capabilities: auth.capabilities,
  };
}

async function requirePullRequestWriteAuth(env: AppConnectorEnv, connection: Conn, ref: GitHubIssueRef, notPrError: string) {
  const fetched = await fetchGitHubIssueSnapshot(env, connection, ref);
  if (fetched.issue.kind !== "pull_request") throw new Error(notPrError);
  return { fetched, auth: await githubInstallationAuthWithCapability(env, connection, "github.pull_requests.write", ref) };
}

async function githubIssueWriteAuth(env: AppConnectorEnv, connection: Conn, ref: GitHubIssueRef) {
  const fetched = await fetchGitHubIssueSnapshot(env, connection, ref);
  const required = fetched.issue.kind === "pull_request" ? "github.pull_requests.write" : "github.issues.write";
  if (!githubAuthHasCapability({ token: "", capabilities: fetched.capabilities }, connection, required)) {
    throw new Error(`missing_capabilities:${required}`);
  }
  return { auth: await githubInstallationAuthWithCapability(env, connection, required, ref), fetched };
}

function githubAuthHasCapability(auth: GitHubInstallationAuth, connection: Conn, capability: string): boolean {
  if (auth.capabilities.includes(capability)) return true;
  if (capability === "github.actions.write") return false;
  if (connection.capabilities?.length) return connection.capabilities.includes(capability);
  const scope = LEGACY_GITHUB_CAPABILITY_SCOPES[capability];
  return scope ? Boolean(connection.scopes?.includes(scope)) : false;
}

async function githubInstallationAuthWithCapability(
  env: AppConnectorEnv, connection: Conn, capability: string, repository: RepoSlug,
): Promise<GitHubInstallationAuth> {
  const auth = await githubInstallationAuthForRepository(env, connection, repository.owner, repository.repo);
  if (!githubAuthHasCapability(auth, connection, capability)) throw new Error(`missing_capabilities:${capability}`);
  return auth;
}

async function fetchGitHubPaged(
  env: AppConnectorEnv, path: string, token: string, perPage: number, maxPages: number, key?: string,
): Promise<unknown[]> {
  const items: unknown[] = [], sep = path.includes("?") ? "&" : "?";
  for (let page = 1; page <= maxPages; page += 1) {
    const payload = await fetchGitHubJson(env, `${path}${sep}per_page=${perPage}&page=${page}`, token);
    const raw = key ? asObj(payload)[key] : payload;
    if (!Array.isArray(raw) || !raw.length) break;
    items.push(...raw);
    if (raw.length < perPage) break;
  }
  return items;
}

async function fetchGitHubPullRequestSnapshot(
  env: AppConnectorEnv, token: string, ref: GitHubIssueRef,
): Promise<GitHubIssueSnapshot["pullRequest"] & { htmlUrl?: string }> {
  const pull = asObj(await repoJson(env, ref, `/pulls/${ref.issueNumber}`, token));
  const rawFiles = await repoJson(env, ref, `/pulls/${ref.issueNumber}/files?per_page=20`, token).catch(() => []);
  const base = asObj(pull.base), head = asObj(pull.head);
  return {
    htmlUrl: asStr(pull.html_url), baseRef: asStr(base.ref), baseSha: asStr(base.sha), headRef: asStr(head.ref), headSha: asStr(head.sha),
    draft: asBool(pull.draft), merged: asBool(pull.merged), mergeable: asBool(pull.mergeable),
    additions: asNum(pull.additions), deletions: asNum(pull.deletions), changedFiles: asNum(pull.changed_files), commits: asNum(pull.commits),
    files: asArr(rawFiles).slice(0, 20).map((value) => {
      const f = asObj(value);
      return {
        filename: asStr(f.filename) || "(unknown file)", status: asStr(f.status),
        additions: asNum(f.additions), deletions: asNum(f.deletions), changes: asNum(f.changes), blobUrl: asStr(f.blob_url),
      };
    }),
  };
}

async function githubInstallationAuthForRepository(
  env: AppConnectorEnv, connection: Conn, owner: string, repo: string, permissions?: GitHubPermissionRequest,
): Promise<GitHubInstallationAuth> {
  const allowed = githubConnectionInstallationIds(connection);
  if (allowed.length === 0) throw new Error("github_installation_missing");
  const scope = { repositories: [repo], ...(permissions ? { permissions } : {}) };
  let resolvedId: string | undefined, lookupError: unknown;
  try {
    resolvedId = await resolveGitHubRepositoryInstallationId(env, owner, repo);
  } catch (error) {
    if (error instanceof Error && error.message === "github_api_404") throw new Error("github_repository_not_installed");
    lookupError = error;
  }
  if (resolvedId !== undefined && !allowed.includes(resolvedId)) throw new Error("github_installation_not_linked_to_space");
  const installed = resolvedId !== undefined
    ? { installationId: resolvedId, auth: await githubInstallationAuthForId(env, resolvedId, scope) }
    : await githubInstallationAuthByProbe(env, allowed, owner, repo, scope, lookupError);
  if (!await githubLinkerAdministers(env, connection, installed.installationId, owner, repo, installed.auth.token)) {
    throw new Error("github_repository_not_delegated");
  }
  return installed.auth;
}

async function githubInstallationAuthByProbe(
  env: AppConnectorEnv, allowed: string[], owner: string, repo: string,
  scope: { repositories: string[]; permissions?: GitHubPermissionRequest }, lookupError: unknown,
): Promise<{ installationId: string; auth: GitHubInstallationAuth }> {
  let lastError: unknown = lookupError;
  const expected = `${owner}/${repo}`.toLowerCase();
  for (const installationId of allowed) {
    try {
      const auth = await githubInstallationAuthForId(env, installationId, scope);
      const covered = auth.repositories ?? githubRepositoryFullNames(
        asObj(await fetchGitHubJson(env, "/installation/repositories?per_page=100", auth.token)).repositories,
      );
      if (covered.some((fullName) => fullName.toLowerCase() === expected)) return { installationId, auth };
      lastError = new Error("github_installation_not_linked_to_space");
    } catch (error) { lastError = error; }
  }
  throw lastError instanceof Error ? lastError : new Error("github_installation_token_missing");
}

const githubRepositoryFullNames = (value: unknown): string[] =>
  asArr(value).map((item) => asStr(asObj(item).full_name)).filter((name): name is string => !!name);

async function resolveGitHubRepositoryInstallationId(env: AppConnectorEnv, owner: string, repo: string): Promise<string> {
  const payload = asObj(await githubAppJson(env, `${githubRepoPath(owner, repo)}/installation`));
  const id = asStr(payload.id) || (typeof payload.id === "number" && Number.isFinite(payload.id) ? String(payload.id) : undefined);
  if (!id) throw new Error("github_installation_missing");
  return id;
}

async function githubInstallationAuthForId(
  env: AppConnectorEnv, installationId: string, scope?: { repositories?: string[]; permissions?: GitHubPermissionRequest },
): Promise<GitHubInstallationAuth> {
  const repositories = scope?.repositories?.filter((name) => name.length > 0);
  const requestBody = {
    ...(repositories?.length ? { repositories } : {}), ...(scope?.permissions ? { permissions: scope.permissions } : {}),
  };
  const payload = asObj(await githubAppJson(env, `/app/installations/${encodeURIComponent(installationId)}/access_tokens`, {
    method: "POST", ...(Object.keys(requestBody).length > 0 ? { json: requestBody } : {}),
  }));
  const token = asStr(payload.token);
  if (!token) throw new Error("github_installation_token_missing");
  return {
    token, capabilities: githubInstallationCapabilities(payload), expiresAt: asStr(payload.expires_at),
    ...(Array.isArray(payload.repositories) ? { repositories: githubRepositoryFullNames(payload.repositories) } : {}),
  };
}

async function fetchGitHubInstallationRepositories(env: AppConnectorEnv, connection: Conn): Promise<GitHubInstallationRepository[]> {
  const installationIds = githubConnectionInstallationIds(connection);
  if (installationIds.length === 0) throw new Error("github_installation_missing");
  const results = await Promise.allSettled(installationIds.map(async (installationId) => {
    const auth = await githubInstallationAuthForId(env, installationId), listed = new Map<string, GitHubInstallationRepository>();
    const rows = await fetchGitHubPaged(env, "/installation/repositories", auth.token, 100, 10, "repositories");
    for (const item of rows) {
      const repo = asObj(item), ownerObj = asObj(repo.owner);
      const owner = asStr(ownerObj.login)?.slice(0, 160), name = asStr(repo.name)?.slice(0, 160);
      if (!owner || !name) continue;
      const fullName = asStr(repo.full_name)?.slice(0, 321) || `${owner}/${name}`;
      const id = String(asNum(repo.id) ?? fullName.toLowerCase()), ownerId = asNum(ownerObj.id);
      listed.set(id, {
        id, owner, name, private: asBool(repo.private) === true, archived: asBool(repo.archived) === true,
        ...(ownerObj.type === "User" && Number.isSafeInteger(ownerId) && Number(ownerId) > 0 ? { ownerUserId: Number(ownerId) } : {}),
        description: asStr(repo.description)?.slice(0, 500),
        activityAtMs: githubTimestampMs(repo.pushed_at) || githubTimestampMs(repo.updated_at),
      });
    }
    return githubDelegatedRepositories(env, connection, installationId, [...listed.values()], auth.token);
  }));
  const repositories = new Map<string, GitHubInstallationRepository>();
  let lastError: unknown, succeeded = 0;
  for (const result of results) {
    if (result.status === "rejected") {
      lastError = result.reason;
      continue;
    }
    for (const repo of result.value) {
      const existing = repositories.get(repo.id);
      if (!existing || existing.activityAtMs < repo.activityAtMs) repositories.set(repo.id, repo);
    }
    succeeded += 1;
  }
  if (succeeded === 0) throw lastError instanceof Error ? lastError : new Error("github_installation_token_missing");
  return [...repositories.values()];
}

function githubInstallationCapabilities(payload: unknown): string[] {
  const permissions = asObj(asObj(payload).permissions);
  return GITHUB_PERMISSION_CAPABILITIES
    .filter(([key, level]) => permissions[key] === "write" || (level === "read" && permissions[key] === "read"))
    .map(([, , capability]) => capability);
}

async function configuredGitHubAppJwt(env: AppConnectorEnv): Promise<string> {
  const appId = env.GITHUB_APP_ID?.trim(), privateKey = env.GITHUB_APP_PRIVATE_KEY?.trim();
  if (!appId || !privateKey) throw new Error("github_app_not_configured");
  const now = Math.floor(Date.now() / 1000);
  const signingInput = `${base64UrlEncodeValue(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${
    base64UrlEncodeValue(JSON.stringify({ iat: now - 60, exp: now + 540, iss: appId }))}`;
  const key = await crypto.subtle.importKey("pkcs8", pemToArrayBuffer(privateKey), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(signingInput));
  return `${signingInput}.${base64UrlEncodeValue(signature)}`;
}

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const normalized = pem.replace(/\\n/g, "\n").trim();
  const extract = (label: string) => normalized.match(new RegExp(`-----BEGIN ${label}-----([\\s\\S]+?)-----END ${label}-----`))?.[1].replace(/\s+/g, "");
  const pkcs8 = extract("PRIVATE KEY"), pkcs1 = !pkcs8 ? extract("RSA PRIVATE KEY") : undefined;
  if (pkcs8) return base64DecodeBytes(pkcs8).buffer;
  if (!pkcs1) throw new Error("github_private_key_invalid_format");
  const der = new Uint8Array(base64DecodeBytes(pkcs1).buffer);
  const derLen = (n: number): Uint8Array => {
    if (n < 0x80) return new Uint8Array([n]);
    const b: number[] = [];
    for (let v = n; v > 0; v >>= 8) b.unshift(v & 0xff);
    return new Uint8Array([0x80 | b.length, ...b]);
  };
  const oLen = derLen(der.length), sLen = derLen(RSA_PKCS8_PREFIX.length + 1 + oLen.length + der.length);
  const parts = [new Uint8Array([0x30]), sLen, RSA_PKCS8_PREFIX, new Uint8Array([0x04]), oLen, der];
  const out = new Uint8Array(parts.reduce((t, p) => t + p.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out.buffer;
}

async function fetchGitHubJson(
  env: AppConnectorEnv, path: string, bearerToken?: string, init?: { method?: "GET" | "POST" | "PATCH" | "PUT"; json?: unknown },
): Promise<unknown> {
  const base = trimEnd(env.GITHUB_API_BASE_URL || "https://api.github.com", "/");
  const url = path.startsWith("http") ? path : `${base}${path.startsWith("/") ? path : `/${path}`}`;
  const headers = new Headers({
    accept: "application/vnd.github+json", "user-agent": "xmatrix-app-connector", "x-github-api-version": "2022-11-28",
  });
  if (bearerToken) headers.set("authorization", `Bearer ${bearerToken}`);
  if (init?.json !== undefined) headers.set("content-type", "application/json");
  const response = await fetch(url, {
    method: init?.method || "GET", headers, ...(init?.json !== undefined ? { body: JSON.stringify(init.json) } : {}),
  });
  if (!response.ok) {
    if (response.status === 403 && await githubRateLimited(response)) throw new Error("github_api_429");
    throw new Error(`github_api_${response.status}`);
  }
  if (response.status === 204) return {};
  const responseText = await response.text();
  return responseText ? JSON.parse(responseText) : {};
}

async function githubRateLimited(response: Response): Promise<boolean> {
  if (response.headers.get("x-ratelimit-remaining") === "0" || response.headers.has("retry-after")) return true;
  return /\brate limit\b/iu.test((await response.text().catch(() => "")).slice(0, 2048));
}

function githubConnectorTerminalFailure(error: unknown, repository?: RepoSlug): AppConnectorProviderExecutionResult {
  const message = error instanceof Error ? error.message : "";
  const reason = message.startsWith("missing_capabilities:") || /^github_api_\d+$/.test(message) || message.startsWith("github_")
    ? message : "github_issue_fetch_failed";
  return {
    type: "terminal", status: reason.startsWith("missing_capabilities:") ? "blocked" : "failed", reason,
    ...(repository ? { repository: { owner: repository.owner, repo: repository.repo } } : {}),
  };
}

const githubTimestampMs = (value: unknown): number => {
  const raw = asStr(value), ms = raw ? Date.parse(raw) : NaN;
  return Number.isFinite(ms) ? ms : 0;
};

const compareRepositoriesByRecentActivity = (left: GitHubInstallationRepository, right: GitHubInstallationRepository): number =>
  right.activityAtMs - left.activityAtMs || `${left.owner}/${left.name}`.localeCompare(`${right.owner}/${right.name}`);

const githubIssueLabels = (value: unknown): string[] =>
  asArr(value).map((l) => typeof l === "string" ? l.trim() : (asStr(asObj(l).name) || "")).filter(Boolean).slice(0, 20);
