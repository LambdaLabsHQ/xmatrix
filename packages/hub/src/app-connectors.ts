import { ControlError } from "@xmatrix/db";
import { base64DecodeBytes, base64UrlEncodeValue } from "./relay-v2-primitives";
import {
  CONNECTOR_MANIFESTS_BY_ID, trimEnd,
  type AppConnectorCompletionDynamicSource, type AppConnectorCompletionOption, type AppConnectorExecutionStatus,
  type AppConnectorProviderManifest, type ChannelMessage, type ChannelAppMention, type LaunchTargetRepo, type PageGitHubFile,
} from "@xmatrix/protocol";
import * as mbt from "#mbt/routes_orchestration";
import { githubRepositoryIsPublic } from "./github-subscription-domain";
import { shieldJson, shieldText, unshieldValue } from "./mbt-json";
import type { Env } from "./types";

export type AppConnectorEnv = Pick<Env, "GITHUB_API_BASE_URL" | "GITHUB_APP_ID" | "GITHUB_APP_PRIVATE_KEY" | "HUB_URL">;
export interface AppConnectorConnectionView {
  id: string; providerId: string; providerName: string; status: "configured" | "disconnected" | "error";
  scopes?: string[]; capabilities?: string[]; metadata?: Record<string, unknown>; version?: number;
  githubLinks?: Array<{ installationId: string; githubUserId: number }>;
}
export interface GitHubRepositoryRef { owner: string; repo: string; htmlUrl: string; }
type GitHubInstallationRepository = {
  id: string; owner: string; ownerUserId?: number; name: string; private: boolean; archived: boolean; description?: string; activityAtMs: number;
};
interface GitHubIssueRef { owner: string; repo: string; issueNumber: number; htmlUrl: string; }
interface GitHubInstallationAuth { token: string; capabilities: string[]; expiresAt?: string; repositories?: string[]; }
type GitHubPermissionRequest = Record<string, "read" | "write">;
const AGENT_GIT_TOKEN_PERMISSIONS: GitHubPermissionRequest = { contents: "write", metadata: "read" };
const AGENT_GIT_TOKEN_READ_PERMISSIONS: GitHubPermissionRequest = { contents: "read", metadata: "read" };
interface GitHubIssueFetchResult { issue: GitHubIssueSnapshot; capabilities: string[]; }
interface GitHubIssueCommentEntry { author?: string; body?: string; htmlUrl?: string; createdAt?: string; }
type GitHubWorkflowInputValue = string | number | boolean;

export interface GitHubIssueSnapshot {
  ref: GitHubIssueRef; kind: "issue" | "pull_request"; title: string; state: string; author?: string; body?: string; htmlUrl: string; labels: string[];
  pullRequest?: {
    baseRef?: string; baseSha?: string; headRef?: string; headSha?: string; draft?: boolean; merged?: boolean; mergeable?: boolean;
    additions?: number; deletions?: number; changedFiles?: number; commits?: number;
    files: Array<{ filename: string; status?: string; additions?: number; deletions?: number; changes?: number; blobUrl?: string }>;
  };
  comments: Array<{ author?: string; body?: string; htmlUrl?: string; createdAt?: string }>;
}
export type AppConnectorProviderExecutionResult =
  | { type: "github_issue_to_channel" | "github_issue_to_thread" | "github_subscribe_issue" | "github_unsubscribe_issue" | "github_issue_created" | "github_issue_state_changed"; issue: GitHubIssueSnapshot; capabilities: string[] }
  | { type: "github_subscribe_repository" | "github_unsubscribe_repository"; repository: GitHubRepositoryRef; capabilities: string[] }
  | { type: "github_comment_created"; issue: GitHubIssueSnapshot; capabilities: string[]; comment: GitHubIssueCommentEntry }
  | { type: "github_pull_request_review_submitted"; issue: GitHubIssueSnapshot; capabilities: string[]; review: { author?: string; body?: string; htmlUrl?: string; submittedAt?: string; state?: string } }
  | { type: "github_pull_request_merged"; issue: GitHubIssueSnapshot; capabilities: string[]; merge: { merged: boolean; sha?: string; message?: string; method?: "merge" | "squash" | "rebase" } }
  | { type: "github_actions_failed_jobs_rerun"; repository: GitHubRepositoryRef; capabilities: string[]; runId: number }
  | { type: "github_workflow_dispatched"; repository: GitHubRepositoryRef; capabilities: string[]; workflowId: string; ref: string; inputs: Record<string, GitHubWorkflowInputValue> }
  | { type: "terminal"; status: Exclude<AppConnectorExecutionStatus, "queued" | "completed">; reason: string; repository?: { owner: string; repo: string } };
export interface AppConnectorProviderExecutionContext { env: AppConnectorEnv; mention: ChannelAppMention; message: ChannelMessage; connection: AppConnectorConnectionView; }
export interface GitHubInstallationAccount { installationId: string; login: string; type: string; avatarUrl?: string; repositorySelection?: string; }
export type GitHubCommitCheckVerdict = { state: "pending" } | { state: "passed" | "failed"; failed: Array<{ name: string; url?: string }>; settledAt: string };
export interface GitHubRepositoryTokenGrant { token: string; expiresAt?: string; capabilities: string[]; repository: { owner: string; repo: string }; }
export interface GitHubRepositoryForImport {
  repository: string; description: string; readme: string; documents: Array<{ path: string; text: string }>;
  openIssues: Array<{ number: number; title: string; url: string; pullRequest: boolean; labels: string[]; excerpt: string }>;
}
export type GitHubFileContent = PageGitHubFile;
export class GitHubFileError extends ControlError {
  constructor(code: "github_repository_not_covered" | "github_file_not_found" | "github_file_not_a_file" | "github_read_failed", status: 403 | 404 | 422 | 502) {
    super(code, status, code);
  }
}
export const GITHUB_FILE_TEXT_LIMIT = 256 * 1024;
export interface GitHubPullRequestForReview {
  number: number; title: string; body: string; draft: boolean; headSha: string; repositoryPublic: boolean; author: string;
  files: Array<{ filename: string; status: string; additions: number; deletions: number; patch: string }>;
  checks: Array<{ name: string; status: string; conclusion: string | null }>;
  openPullRequests: Array<{ number: number; title: string; url: string }>;
}
export interface GitHubWorkflowRunState {
  attempt?: number; status: string; conclusion: string; name: string; runNumber: number; url: string;
  headSha?: string; headBranch?: string; event?: string; pullRequestNumbers?: number[]; startedAt?: string;
}
export interface GitHubWorkflowRunListed extends GitHubWorkflowRunState { id: number; }

const COMMENT_PAGE_SIZE = 100, COMMENT_PAGE_LIMIT = 20, REPO_PAGE_SIZE = 100, REPO_PAGE_LIMIT = 10;
const ADMIN_REPO_PAGES = 10, DELEGATED_CATALOG_LIMIT = 200, DELEGATION_CONCURRENCY = 8, IMPORT_TEXT_BUDGET = 120_000;
const REPO_CACHE_SECONDS = 300, REPO_CACHE_NAME = "xmatrix-space-launch-repositories";

const ghRepoPath = (owner: string, repo: string) => `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
const asObj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const nonEmptyStr = (v: unknown): string | undefined => (typeof v === "string" && v.trim() ? v.trim() : undefined);
const finiteNum = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
const decodeMbt = <T>(raw: string, shielded: boolean): T => unshieldValue(JSON.parse(raw) as T, shielded);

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
  const plan = JSON.parse(mbt.buildGitHubInstallUrlPlanJson(options.appSlug, options.state, options.mode ?? "", options.installationId ?? "")) as {
    ok: boolean; error?: string; baseUrl?: string; mode?: "add" | "manage" | "install"; needsTargetLookup?: boolean; installationId?: string;
  };
  if (!plan.ok) throw new Error(plan.error ?? "github_install_url_invalid");
  const installUrl = new URL(plan.baseUrl!);
  if (plan.needsTargetLookup && plan.installationId) {
    try {
      const targetId = await fetchGitHubInstallationTargetId(env, plan.installationId);
      if (targetId) installUrl.searchParams.set("target_id", targetId);
    } catch { /* fallback to generic install picker */ }
  }
  return { url: installUrl.toString(), mode: plan.mode! };
}

export function githubConnectionInstallationIds(connection: Pick<AppConnectorConnectionView, "metadata"> | { metadata?: Record<string, unknown> }): string[] {
  const s = shieldJson(connection.metadata ?? {});
  return unshieldValue(mbt.githubConnectionInstallationIds(s.json), s.shielded);
}

function githubInstallationAccount(value: unknown): GitHubInstallationAccount | undefined {
  const s = shieldJson(value);
  const raw = mbt.normalizeGitHubInstallationAccountJson(s.json);
  return raw ? decodeMbt<GitHubInstallationAccount>(raw, s.shielded) : undefined;
}

export async function describeGitHubInstallation(env: AppConnectorEnv, installationId: string): Promise<GitHubInstallationAccount | undefined> {
  const jwt = await configuredGitHubAppJwt(env);
  const payload = await fetchGitHubJson(env, `/app/installations/${encodeURIComponent(installationId)}`, jwt).catch(() => undefined);
  return payload ? githubInstallationAccount(payload) : undefined;
}

export async function listGitHubUserInstallations(env: AppConnectorEnv, userToken: string): Promise<GitHubInstallationAccount[]> {
  const accounts: GitHubInstallationAccount[] = [];
  for (let page = 1; page <= 10; page += 1) {
    const payload = await fetchGitHubJson(env, `/user/installations?per_page=100&page=${page}`, userToken) as { installations?: unknown[] };
    const installations = Array.isArray(payload?.installations) ? payload.installations : [];
    for (const installation of installations) {
      const account = githubInstallationAccount(installation);
      if (account) accounts.push(account);
    }
    if (installations.length < 100) break;
  }
  return accounts;
}

export async function githubAdministeredInstallations(
  env: AppConnectorEnv, userToken: string, accounts: readonly GitHubInstallationAccount[],
): Promise<{ githubUserId: number; installationIds: string[] }> {
  const user = await fetchGitHubJson(env, "/user", userToken);
  const plan = JSON.parse(mbt.planGitHubAdministeredAccountsJson(shieldJson(user).json, shieldJson(accounts).json)) as {
    ok: boolean; githubUserId?: number; userInstallationIds?: string[]; orgInstallationIds?: string[];
  };
  if (!plan.ok || !plan.githubUserId) throw new Error("github_user_unavailable");
  const administered = [...(plan.userInstallationIds ?? [])];
  for (const orgId of plan.orgInstallationIds ?? []) {
    if (await githubAdministersEveryRepository(env, userToken, orgId).catch(() => false)) administered.push(orgId);
  }
  return { githubUserId: plan.githubUserId, installationIds: administered };
}

async function githubLinker(env: AppConnectorEnv, connection: AppConnectorConnectionView, installationId: string, token: string) {
  const link = connection.githubLinks?.find((c) => c.installationId === installationId);
  if (!link) return undefined;
  const login = nonEmptyStr(asObj(await fetchGitHubJson(env, `/user/${link.githubUserId}`, token).catch((e: unknown) => {
    if (e instanceof Error && e.message === "github_api_404") return {};
    throw e;
  })).login);
  return login ? { githubUserId: link.githubUserId, login } : undefined;
}

async function githubUserAdministers(env: AppConnectorEnv, token: string, linker: { githubUserId: number; login: string }, owner: string, repo: string) {
  const perm = asObj(await fetchGitHubJson(env, `${ghRepoPath(owner, repo)}/collaborators/${encodeURIComponent(linker.login)}/permission`, token).catch((e: unknown) => {
    if (e instanceof Error && e.message === "github_api_404") return {};
    throw e;
  }));
  return finiteNum(asObj(perm.user).id) === linker.githubUserId && perm.permission === "admin";
}

async function githubLinkerAdministers(env: AppConnectorEnv, connection: AppConnectorConnectionView, installationId: string, owner: string, repo: string, token: string) {
  const linker = await githubLinker(env, connection, installationId, token);
  return !!linker && await githubUserAdministers(env, token, linker, owner, repo);
}

async function githubDelegatedRepositories(
  env: AppConnectorEnv, connection: AppConnectorConnectionView, installationId: string, repositories: GitHubInstallationRepository[], token: string,
): Promise<GitHubInstallationRepository[]> {
  if (repositories.length > DELEGATED_CATALOG_LIMIT) throw new Error("github_repository_catalog_too_large");
  const linker = await githubLinker(env, connection, installationId, token);
  if (!linker) throw new Error("github_repository_not_delegated");
  const answers = Array.from({ length: repositories.length }, () => false);
  let next = 0, failed = false;
  const workers = await Promise.allSettled(Array.from({ length: Math.min(DELEGATION_CONCURRENCY, repositories.length) }, async () => {
    while (!failed && next < repositories.length) {
      const idx = next++;
      const repo = repositories[idx]!;
      if (repo.archived) continue;
      answers[idx] = repo.ownerUserId === linker.githubUserId ||
        await githubUserAdministers(env, token, linker, repo.owner, repo.name).catch((e) => { failed = true; throw e; });
    }
  }));
  const failure = workers.find((r) => r.status === "rejected");
  if (failure?.status === "rejected") throw failure.reason;
  return repositories.filter((_, idx) => answers[idx]);
}

export async function githubRepositoryDelegated(
  env: AppConnectorEnv, connection: AppConnectorConnectionView, installationId: string, owner: string, repo: string, readScope?: "code-scanning",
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
  const id = encodeURIComponent(installationId);
  const installation = await githubInstallationAuthForId(env, installationId);
  const covered = finiteNum(asObj(await fetchGitHubJson(env, "/installation/repositories?per_page=1", installation.token)).total_count);
  if (typeof covered !== "number" || covered < 1 || covered > ADMIN_REPO_PAGES * 100) return false;
  const administered = new Set<number>();
  for (let page = 1; page <= ADMIN_REPO_PAGES; page += 1) {
    const payload = asObj(await fetchGitHubJson(env, `/user/installations/${id}/repositories?per_page=100&page=${page}`, userToken));
    const repos = Array.isArray(payload.repositories) ? payload.repositories.map(asObj) : [];
    for (const r of repos) {
      const rid = finiteNum(r.id);
      if (typeof rid !== "number" || asObj(r.permissions).admin !== true) return false;
      administered.add(rid);
    }
    if (repos.length < 100) break;
  }
  return administered.size === covered;
}

export function githubConnectionHasInstallation(connection: Pick<AppConnectorConnectionView, "metadata"> | { metadata?: Record<string, unknown> }, installationId: string): boolean {
  return mbt.githubConnectionHasInstallation(shieldJson(connection.metadata ?? {}).json, shieldText(installationId).text);
}

export async function githubConnectionInstallationFor(env: AppConnectorEnv, connection: Pick<AppConnectorConnectionView, "metadata">, owner: string, repo: string): Promise<string> {
  const installationId = await resolveGitHubRepositoryInstallationId(env, owner, repo);
  if (!githubConnectionHasInstallation(connection, installationId)) throw new Error("github_installation_not_linked_to_space");
  return installationId;
}

export async function githubCommitCheckVerdict(
  env: AppConnectorEnv, installationId: string, owner: string, repo: string, sha: string, number: number,
): Promise<GitHubCommitCheckVerdict> {
  const auth = await githubInstallationAuthForId(env, installationId, { repositories: [repo] });
  const repoPath = ghRepoPath(owner, repo);
  const pull = await fetchGitHubJson(env, `${repoPath}/pulls/${number}`, auth.token);
  const commitPath = `${repoPath}/commits/${encodeURIComponent(sha)}`;
  const suites = await fetchGitHubJson(env, `${commitPath}/check-suites?per_page=100`, auth.token);
  const sPull = shieldJson(pull), sSuites = shieldJson(suites);
  const suiteEvalRaw = mbt.evaluateGitHubCommitCheckSuitesJson(sha, sPull.json, sSuites.json);
  const suiteEval = JSON.parse(suiteEvalRaw) as { state: string; lookupSuites?: Array<{ suiteId: number }> };
  if (suiteEval.state === "pending") return { state: "pending" };
  const suiteRunsById: Record<string, unknown> = {};
  for (const lookup of suiteEval.lookupSuites ?? []) {
    try { suiteRunsById[String(lookup.suiteId)] = await fetchGitHubJson(env, `${repoPath}/actions/runs?check_suite_id=${lookup.suiteId}&per_page=10`, auth.token); }
    catch { /* retain generic empty-suite failure */ }
  }
  const runs = await fetchGitHubJson(env, `${commitPath}/check-runs?filter=latest&per_page=100`, auth.token);
  const sSuiteRuns = shieldJson(suiteRunsById), sRuns = shieldJson(runs);
  return decodeMbt<GitHubCommitCheckVerdict>(
    mbt.evaluateGitHubCommitCheckVerdictJson(suiteEvalRaw, sSuiteRuns.json, sRuns.json),
    sPull.shielded || sSuites.shielded || sSuiteRuns.shielded || sRuns.shielded,
  );
}

export async function mintGitHubRepositoryToken(env: AppConnectorEnv, connection: AppConnectorConnectionView, owner: string, repo: string): Promise<GitHubRepositoryTokenGrant> {
  if (connection.providerId !== "github") throw new Error("github_connection_required");
  let auth: GitHubInstallationAuth;
  try { auth = await githubInstallationAuthForRepository(env, connection, owner, repo, AGENT_GIT_TOKEN_PERMISSIONS); } catch (e) {
    if (!(e instanceof Error) || e.message !== "github_api_422") throw e;
    auth = await githubInstallationAuthForRepository(env, connection, owner, repo, AGENT_GIT_TOKEN_READ_PERMISSIONS);
  }
  return { token: auth.token, expiresAt: auth.expiresAt, capabilities: auth.capabilities, repository: { owner, repo } };
}

function githubBase64(value: unknown): string {
  const encoded = typeof value === "string" ? value.replace(/\s/gu, "") : "";
  return encoded ? new TextDecoder().decode(Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0))) : "";
}

export async function readGitHubRepositoryForImport(env: AppConnectorEnv, connection: AppConnectorConnectionView, repository: { owner: string; repo: string }): Promise<GitHubRepositoryForImport> {
  const auth = await githubInstallationAuthWithCapability(env, connection, "github.contents.read", repository);
  const repoPath = ghRepoPath(repository.owner, repository.repo);
  const repo = asObj(await fetchGitHubJson(env, repoPath, auth.token));
  const branch = nonEmptyStr(repo.default_branch) || "main";
  const [readme, tree, issues] = await Promise.all([
    fetchGitHubJson(env, `${repoPath}/readme`, auth.token).catch((e: unknown) => {
      if (e instanceof Error && e.message === "github_api_404") return {};
      throw e;
    }),
    fetchGitHubJson(env, `${repoPath}/git/trees/${encodeURIComponent(branch)}?recursive=1`, auth.token),
    fetchGitHubJson(env, `${repoPath}/issues?state=open&per_page=100`, auth.token),
  ]);
  let budget = IMPORT_TEXT_BUDGET;
  const take = (text: string) => { const kept = text.slice(0, Math.max(0, budget)); budget -= kept.length; return kept; };
  const readmeObj = asObj(readme);
  const readmeText = take(githubBase64(readmeObj.content));
  const sTree = shieldJson(tree);
  const paths = unshieldValue(mbt.selectGitHubImportMarkdownPaths(sTree.json, shieldText(nonEmptyStr(readmeObj.path) || "").text), sTree.shielded);
  const documents: GitHubRepositoryForImport["documents"] = [];
  for (const docPath of paths) {
    if (budget <= 0) break;
    const file = asObj(await fetchGitHubJson(env, `${repoPath}/contents/${docPath.split("/").map(encodeURIComponent).join("/")}?ref=${encodeURIComponent(branch)}`, auth.token));
    documents.push({ path: docPath, text: take(githubBase64(file.content)) });
  }
  const sIssues = shieldJson(issues);
  return {
    repository: `${repository.owner}/${repository.repo}`, description: nonEmptyStr(repo.description) || "", readme: readmeText, documents,
    openIssues: decodeMbt<GitHubRepositoryForImport["openIssues"]>(mbt.normalizeGitHubImportOpenIssuesJson(sIssues.json), sIssues.shielded),
  };
}

export async function readGitHubFile(env: AppConnectorEnv, connection: AppConnectorConnectionView, file: { owner: string; repo: string; path: string; ref: string | null }): Promise<GitHubFileContent> {
  let auth: GitHubInstallationAuth;
  try { auth = await githubInstallationAuthWithCapability(env, connection, "github.contents.read", { owner: file.owner, repo: file.repo }); } catch (e) {
    const code = e instanceof Error ? mbt.classifyGitHubFileAuthError(e.message) : "github_read_failed";
    throw new GitHubFileError(code === "github_repository_not_covered" ? "github_repository_not_covered" : "github_read_failed", code === "github_repository_not_covered" ? 403 : 502);
  }
  const contents = `${ghRepoPath(file.owner, file.repo)}/contents/${file.path.split("/").map(encodeURIComponent).join("/")}${file.ref ? `?ref=${encodeURIComponent(file.ref)}` : ""}`;
  let payload: unknown;
  try { payload = await fetchGitHubJson(env, contents, auth.token); } catch (e) {
    if (e instanceof Error && e.message === "github_api_404") throw new GitHubFileError("github_file_not_found", 404);
    throw new GitHubFileError("github_read_failed", 502);
  }
  const item = asObj(payload);
  const encoded = !Array.isArray(payload) && item.type === "file" && item.encoding === "base64" && typeof item.content === "string"
    ? item.content.replace(/\s/gu, "") : "";
  let text: string | null = null;
  if (encoded) {
    const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
    try { text = bytes.includes(0) ? null : new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { text = null; }
  }
  const sPayload = shieldJson(payload);
  const sText = text !== null ? shieldText(text) : { text: "", shielded: false };
  const parsed = decodeMbt<{ file?: GitHubFileContent; error?: string }>(
    mbt.normalizeGitHubFileResponseJson(file.owner, file.repo, file.path, file.ref !== null, file.ref ?? "", sPayload.json, text !== null, sText.text, GITHUB_FILE_TEXT_LIMIT),
    sPayload.shielded || sText.shielded,
  );
  if (parsed.error || !parsed.file) throw new GitHubFileError("github_file_not_a_file", 422);
  return parsed.file;
}

export async function publishGitHubCheckRun(
  env: AppConnectorEnv, connection: AppConnectorConnectionView, repository: { owner: string; repo: string },
  check: { name: string; headSha: string; conclusion: "success" | "failure"; title: string; summary: string; detailsUrl?: string },
): Promise<void> {
  const auth = await githubInstallationAuthWithCapability(env, connection, "github.checks.write", repository);
  const sName = shieldText(check.name), sTitle = shieldText(check.title), sSummary = shieldText(check.summary);
  const payload = decodeMbt<Record<string, unknown>>(
    mbt.buildGitHubCheckRunPayloadJson(sName.text, check.headSha, check.conclusion, sTitle.text, sSummary.text, check.detailsUrl ?? ""),
    sName.shielded || sTitle.shielded || sSummary.shielded,
  );
  await fetchGitHubJson(env, `${ghRepoPath(repository.owner, repository.repo)}/check-runs`, auth.token, { method: "POST", body: JSON.stringify(payload) });
}

export async function readGitHubPullRequestForReview(
  env: AppConnectorEnv, connection: AppConnectorConnectionView, repository: { owner: string; repo: string }, number: number,
): Promise<GitHubPullRequestForReview> {
  const auth = await githubInstallationAuthWithCapability(env, connection, "github.pull_requests.read", repository);
  const repoPath = ghRepoPath(repository.owner, repository.repo);
  const pull = asObj(await fetchGitHubJson(env, `${repoPath}/pulls/${number}`, auth.token));
  const headSha = nonEmptyStr(asObj(pull.head).sha) || "";
  const [files, checks, open] = await Promise.all([
    fetchGitHubJson(env, `${repoPath}/pulls/${number}/files?per_page=100`, auth.token),
    fetchGitHubJson(env, `${repoPath}/commits/${encodeURIComponent(headSha)}/check-runs?per_page=100`, auth.token),
    fetchGitHubJson(env, `${repoPath}/pulls?state=open&per_page=50`, auth.token),
  ]);
  const sPull = shieldJson(pull), sFiles = shieldJson(files), sChecks = shieldJson(checks), sOpen = shieldJson(open);
  return decodeMbt<GitHubPullRequestForReview>(
    mbt.normalizeGitHubPullRequestForReviewJson(number, sPull.json, sFiles.json, sChecks.json, sOpen.json, githubRepositoryIsPublic(asObj(pull.base).repo)),
    sPull.shielded || sFiles.shielded || sChecks.shielded || sOpen.shielded,
  );
}

async function readGitHubPullRequest(env: AppConnectorEnv, connection: AppConnectorConnectionView, repository: { owner: string; repo: string }, number: number) {
  const auth = await githubInstallationAuthWithCapability(env, connection, "github.pull_requests.read", repository);
  return asObj(await fetchGitHubJson(env, `${ghRepoPath(repository.owner, repository.repo)}/pulls/${number}`, auth.token));
}

export async function readGitHubPullRequestHead(...pull: Parameters<typeof readGitHubPullRequest>): Promise<string> {
  const sha = nonEmptyStr(asObj((await readGitHubPullRequest(...pull)).head).sha);
  if (!sha) throw new Error("github_pull_request_head_missing");
  return sha;
}

export async function readGitHubPullRequestTitle(...pull: Parameters<typeof readGitHubPullRequest>): Promise<string> {
  return nonEmptyStr((await readGitHubPullRequest(...pull)).title) ?? "";
}

export async function readGitHubPullRequestOpen(...pull: Parameters<typeof readGitHubPullRequest>): Promise<boolean> {
  return nonEmptyStr((await readGitHubPullRequest(...pull)).state) === "open";
}

export async function readGitHubWorkflowRun(env: AppConnectorEnv, connection: AppConnectorConnectionView, repository: { owner: string; repo: string }, runId: number): Promise<GitHubWorkflowRunState> {
  const auth = await githubInstallationAuthWithCapability(env, connection, "github.actions.read", repository);
  const sRun = shieldJson(await fetchGitHubJson(env, `${ghRepoPath(repository.owner, repository.repo)}/actions/runs/${runId}`, auth.token));
  return decodeMbt<GitHubWorkflowRunState>(mbt.normalizeGitHubWorkflowRunJson(sRun.json), sRun.shielded);
}

export async function listGitHubWorkflowRuns(
  env: AppConnectorEnv, connection: AppConnectorConnectionView, repository: { owner: string; repo: string }, workflow: { workflowId: number; branch: string },
): Promise<GitHubWorkflowRunListed[]> {
  const auth = await githubInstallationAuthWithCapability(env, connection, "github.actions.read", repository);
  const sListed = shieldJson(await fetchGitHubJson(
    env, `${ghRepoPath(repository.owner, repository.repo)}/actions/workflows/${workflow.workflowId}/runs?branch=${encodeURIComponent(workflow.branch)}&per_page=30`, auth.token,
  ));
  return decodeMbt<GitHubWorkflowRunListed[]>(mbt.normalizeGitHubWorkflowRunsListJson(sListed.json), sListed.shielded);
}

export async function checkAppConnectorProviderConnection(env: AppConnectorEnv, connection: AppConnectorConnectionView): Promise<void> {
  if (connection.providerId !== "github") return;
  const installationIds = githubConnectionInstallationIds(connection);
  if (installationIds.length === 0) throw new Error("github_installation_missing");
  let lastError: unknown, anyOk = false;
  for (const installationId of installationIds) {
    try { await githubInstallationAuthForId(env, installationId); anyOk = true; } catch (e) { lastError = e; }
  }
  if (!anyOk) {
    if (lastError instanceof Error) throw lastError;
    throw new Error("github_installation_token_missing");
  }
}

export async function resolveAppConnectorCompletionOptions(
  env: AppConnectorEnv, connection: AppConnectorConnectionView, source: AppConnectorCompletionDynamicSource, parent?: string,
): Promise<AppConnectorCompletionOption[]> {
  if (connection.providerId !== "github" || (source !== "github-organizations" && source !== "github-repositories")) {
    throw new Error("connector_completion_source_unsupported");
  }
  if (source === "github-repositories" && !parent?.trim()) throw new Error("connector_completion_parent_required");
  const sRepos = shieldJson(await fetchGitHubInstallationRepositories(env, connection));
  return decodeMbt<AppConnectorCompletionOption[]>(mbt.projectGitHubRepositoriesJson(sRepos.json, source, shieldText(parent ?? "").text), sRepos.shielded);
}

export async function spaceLaunchTargetRepositories(env: AppConnectorEnv, connection: AppConnectorConnectionView): Promise<LaunchTargetRepo[]> {
  if (connection.providerId !== "github") throw new Error("github_connection_required");
  const url = mbt.buildSpaceLaunchRepoCacheKeyUrl(
    env.HUB_URL ?? "", connection.id, shieldJson(connection.metadata ?? {}).json, shieldJson(connection.githubLinks ?? []).json, connection.version ?? 0,
  );
  const key = url ? new Request(url) : undefined;
  if (key) {
    try {
      const hit = await (await caches.open(REPO_CACHE_NAME)).match(key);
      if (hit) { const val = await hit.json(); if (Array.isArray(val)) return val as LaunchTargetRepo[]; }
    } catch { /* fall through to GitHub */ }
  }
  const sRepos = shieldJson(await fetchGitHubInstallationRepositories(env, connection));
  const targets = decodeMbt<LaunchTargetRepo[]>(mbt.projectGitHubRepositoriesJson(sRepos.json, "launch-targets", ""), sRepos.shielded);
  if (key) {
    try {
      await (await caches.open(REPO_CACHE_NAME)).put(key, new Response(JSON.stringify(targets), {
        headers: { "cache-control": `max-age=${REPO_CACHE_SECONDS}`, "content-type": "application/json" },
      }));
    } catch { /* ignore cache write failure */ }
  }
  return targets;
}

type PlannedConnectorAction =
  | { kind: "terminal"; status: Exclude<AppConnectorExecutionStatus, "queued" | "completed">; reason: string }
  | { kind: "create_issue"; repository: GitHubRepositoryRef; title: string; body?: string }
  | { kind: "rerun_failed_jobs"; repository: GitHubRepositoryRef; runId: number }
  | { kind: "dispatch_workflow"; repository: GitHubRepositoryRef; workflowId: string; ref: string; inputs: Record<string, GitHubWorkflowInputValue> }
  | { kind: "subscribe_repository" | "unsubscribe_repository"; repository: GitHubRepositoryRef }
  | { kind: "unsubscribe_issue"; issueRef: GitHubIssueRef }
  | { kind: "merge"; issueRef: GitHubIssueRef; method?: "merge" | "squash" | "rebase" }
  | { kind: "review"; issueRef: GitHubIssueRef; event: "APPROVE" | "REQUEST_CHANGES" | "COMMENT"; body?: string }
  | { kind: "update_issue_state"; issueRef: GitHubIssueRef; state: "closed" | "open" }
  | { kind: "comment"; issueRef: GitHubIssueRef; commentBody: string }
  | { kind: "fetch_issue"; issueRef: GitHubIssueRef; resultType: "github_subscribe_issue" | "github_issue_to_thread" | "github_issue_to_channel" };

export async function executeAppConnectorProviderAction(context: AppConnectorProviderExecutionContext): Promise<AppConnectorProviderExecutionResult> {
  const provider = getAppConnectorProvider(context.mention.appId);
  const sPlan = shieldJson({
    hasProvider: Boolean(provider), providerStatus: provider?.status ?? "", providerId: provider?.id ?? "",
    appId: context.mention.appId, actionId: context.mention.actionId ?? "", messageBody: context.message.body ?? "", connection: context.connection,
  });
  const plan = decodeMbt<PlannedConnectorAction>(mbt.planGitHubConnectorActionJson(sPlan.json), sPlan.shielded);
  if (plan.kind === "terminal") return { type: "terminal", status: plan.status, reason: plan.reason };

  let errorRepo: { owner: string; repo: string } | undefined;
  try {
    switch (plan.kind) {
      case "create_issue": {
        errorRepo = plan.repository;
        const auth = await githubInstallationAuthWithCapability(context.env, context.connection, "github.issues.write", plan.repository);
        const sPayload = shieldJson(await fetchGitHubJson(context.env, `${ghRepoPath(plan.repository.owner, plan.repository.repo)}/issues`, auth.token, {
          method: "POST", body: JSON.stringify({ title: plan.title, ...(plan.body ? { body: plan.body } : {}) }),
        }));
        const sTitle = shieldText(plan.title);
        const norm = decodeMbt<{ issue?: GitHubIssueSnapshot; error?: string }>(
          mbt.normalizeGitHubCreatedIssueJson(plan.repository.owner, plan.repository.repo, sTitle.text, sPayload.json), sPayload.shielded || sTitle.shielded,
        );
        if (norm.error || !norm.issue) throw new Error(norm.error ?? "github_issue_create_missing_number");
        return { type: "github_issue_created", issue: norm.issue, capabilities: auth.capabilities };
      }
      case "rerun_failed_jobs": {
        errorRepo = plan.repository;
        const auth = await githubInstallationAuthWithCapability(context.env, context.connection, "github.actions.write", plan.repository);
        await fetchGitHubJson(context.env, `${ghRepoPath(plan.repository.owner, plan.repository.repo)}/actions/runs/${plan.runId}/rerun-failed-jobs`, auth.token, { method: "POST" });
        return { type: "github_actions_failed_jobs_rerun", repository: plan.repository, capabilities: auth.capabilities, runId: plan.runId };
      }
      case "dispatch_workflow": {
        errorRepo = plan.repository;
        const auth = await githubInstallationAuthWithCapability(context.env, context.connection, "github.actions.write", plan.repository);
        await fetchGitHubJson(context.env, `${ghRepoPath(plan.repository.owner, plan.repository.repo)}/actions/workflows/${encodeURIComponent(plan.workflowId)}/dispatches`, auth.token, {
          method: "POST", body: JSON.stringify({ ref: plan.ref, ...(Object.keys(plan.inputs).length > 0 ? { inputs: plan.inputs } : {}) }),
        });
        return { type: "github_workflow_dispatched", repository: plan.repository, workflowId: plan.workflowId, ref: plan.ref, inputs: plan.inputs, capabilities: auth.capabilities };
      }
      case "subscribe_repository":
      case "unsubscribe_repository": {
        errorRepo = plan.repository;
        const auth = await githubInstallationAuthForRepository(context.env, context.connection, plan.repository.owner, plan.repository.repo);
        return { type: plan.kind === "subscribe_repository" ? "github_subscribe_repository" : "github_unsubscribe_repository", repository: plan.repository, capabilities: auth.capabilities };
      }
      case "unsubscribe_issue":
        return { type: "github_unsubscribe_issue", issue: { ref: plan.issueRef, kind: "issue", title: "", state: "unknown", htmlUrl: plan.issueRef.htmlUrl, labels: [], comments: [] }, capabilities: [] };
      case "merge": {
        errorRepo = plan.issueRef;
        const fetched = await fetchGitHubIssueSnapshot(context.env, context.connection, plan.issueRef);
        if (fetched.issue.kind !== "pull_request") throw new Error("github_merge_target_not_pull_request");
        const auth = await githubInstallationAuthWithCapability(context.env, context.connection, "github.pull_requests.write", plan.issueRef);
        const sFetched = shieldJson(fetched.issue), sPayload = shieldJson(await fetchGitHubJson(
          context.env, `${ghRepoPath(plan.issueRef.owner, plan.issueRef.repo)}/pulls/${plan.issueRef.issueNumber}/merge`, auth.token,
          { method: "PUT", body: JSON.stringify(plan.method ? { merge_method: plan.method } : {}) },
        ));
        const norm = decodeMbt<{ issue?: GitHubIssueSnapshot; merge?: { merged: boolean; sha?: string; message?: string; method?: "merge" | "squash" | "rebase" }; error?: string }>(
          mbt.normalizeGitHubMergeJson(sFetched.json, plan.method ?? "", sPayload.json), sFetched.shielded || sPayload.shielded,
        );
        if (norm.error || !norm.issue || !norm.merge) throw new Error(norm.error ?? "github_pull_request_not_merged");
        return { type: "github_pull_request_merged", issue: norm.issue, capabilities: auth.capabilities, merge: norm.merge };
      }
      case "review": {
        errorRepo = plan.issueRef;
        const fetched = await fetchGitHubIssueSnapshot(context.env, context.connection, plan.issueRef);
        if (fetched.issue.kind !== "pull_request") throw new Error("github_review_target_not_pull_request");
        const auth = await githubInstallationAuthWithCapability(context.env, context.connection, "github.pull_requests.write", plan.issueRef);
        const sPayload = shieldJson(await fetchGitHubJson(
          context.env, `${ghRepoPath(plan.issueRef.owner, plan.issueRef.repo)}/pulls/${plan.issueRef.issueNumber}/reviews`, auth.token,
          { method: "POST", body: JSON.stringify({ event: plan.event, ...(plan.body ? { body: plan.body } : {}) }) },
        ));
        return {
          type: "github_pull_request_review_submitted", issue: fetched.issue, capabilities: auth.capabilities,
          review: decodeMbt(mbt.normalizeGitHubReviewJson(sPayload.json), sPayload.shielded),
        };
      }
      case "update_issue_state": {
        errorRepo = plan.issueRef;
        const { auth, fetched } = await githubIssueWriteAuth(context.env, context.connection, plan.issueRef);
        const sFetched = shieldJson(fetched.issue), sPayload = shieldJson(await fetchGitHubJson(
          context.env, `${ghRepoPath(plan.issueRef.owner, plan.issueRef.repo)}/issues/${plan.issueRef.issueNumber}`, auth.token,
          { method: "PATCH", body: JSON.stringify({ state: plan.state }) },
        ));
        return {
          type: "github_issue_state_changed", capabilities: auth.capabilities,
          issue: decodeMbt(mbt.normalizeGitHubUpdatedIssueJson(sFetched.json, plan.state, sPayload.json), sFetched.shielded || sPayload.shielded),
        };
      }
      case "comment": {
        errorRepo = plan.issueRef;
        const { auth, fetched } = await githubIssueWriteAuth(context.env, context.connection, plan.issueRef);
        const sPayload = shieldJson(await fetchGitHubJson(
          context.env, `${ghRepoPath(plan.issueRef.owner, plan.issueRef.repo)}/issues/${plan.issueRef.issueNumber}/comments`, auth.token,
          { method: "POST", body: JSON.stringify({ body: plan.commentBody }) },
        ));
        return {
          type: "github_comment_created", issue: fetched.issue, capabilities: auth.capabilities,
          comment: decodeMbt(mbt.normalizeGitHubCommentJson(sPayload.json), sPayload.shielded),
        };
      }
      case "fetch_issue": {
        errorRepo = plan.issueRef;
        const fetched = await fetchGitHubIssueSnapshot(context.env, context.connection, plan.issueRef);
        return { type: plan.resultType, issue: fetched.issue, capabilities: fetched.capabilities };
      }
    }
  } catch (error) {
    const isErr = error instanceof Error, sMsg = shieldText(isErr ? error.message : "");
    return decodeMbt<AppConnectorProviderExecutionResult>(
      mbt.githubConnectorTerminalFailureJson(sMsg.text, isErr, Boolean(errorRepo), errorRepo?.owner ?? "", errorRepo?.repo ?? ""),
      sMsg.shielded,
    );
  }
}

async function fetchGitHubIssueSnapshot(env: AppConnectorEnv, connection: AppConnectorConnectionView, ref: GitHubIssueRef): Promise<GitHubIssueFetchResult> {
  const issuePath = `${ghRepoPath(ref.owner, ref.repo)}/issues/${ref.issueNumber}`;
  const auth = await githubInstallationAuthForRepository(env, connection, ref.owner, ref.repo);
  if (!githubAuthHasCapability(auth, connection, "github.issues.read") && !githubAuthHasCapability(auth, connection, "github.pull_requests.read")) {
    throw new Error("missing_capabilities:github.issues.read");
  }
  const issue = await fetchGitHubJson(env, issuePath, auth.token);
  const isPullRequest = Object.keys(asObj(asObj(issue).pull_request)).length > 0;
  if (isPullRequest && !githubAuthHasCapability(auth, connection, "github.pull_requests.read")) throw new Error("missing_capabilities:github.pull_requests.read");
  let pullPayload: unknown = {}, pullFiles: unknown[] = [];
  if (isPullRequest) {
    const pullPath = `${ghRepoPath(ref.owner, ref.repo)}/pulls/${ref.issueNumber}`;
    pullPayload = await fetchGitHubJson(env, pullPath, auth.token);
    try { const fp = await fetchGitHubJson(env, `${pullPath}/files?per_page=20`, auth.token); pullFiles = Array.isArray(fp) ? fp.slice(0, 20) : []; } catch { pullFiles = []; }
  }
  const comments: unknown[] = [];
  try {
    for (let page = 1; page <= COMMENT_PAGE_LIMIT; page += 1) {
      const payload = await fetchGitHubJson(env, `${issuePath}/comments?per_page=${COMMENT_PAGE_SIZE}&page=${page}`, auth.token);
      if (!Array.isArray(payload) || payload.length === 0) break;
      comments.push(...payload);
      if (payload.length < COMMENT_PAGE_SIZE) break;
    }
  } catch { comments.length = 0; }
  const sRef = shieldJson(ref), sIssue = shieldJson(issue), sPull = shieldJson(pullPayload), sFiles = shieldJson(pullFiles), sComments = shieldJson(comments);
  return {
    issue: decodeMbt<GitHubIssueSnapshot>(
      mbt.normalizeGitHubIssueSnapshotJson(sRef.json, sIssue.json, sPull.json, sFiles.json, sComments.json),
      sRef.shielded || sIssue.shielded || sPull.shielded || sFiles.shielded || sComments.shielded,
    ),
    capabilities: auth.capabilities,
  };
}

async function githubIssueWriteAuth(env: AppConnectorEnv, connection: AppConnectorConnectionView, ref: GitHubIssueRef) {
  const fetched = await fetchGitHubIssueSnapshot(env, connection, ref);
  const cap = fetched.issue.kind === "pull_request" ? "github.pull_requests.write" : "github.issues.write";
  if (!githubAuthHasCapability({ token: "", capabilities: fetched.capabilities }, connection, cap)) throw new Error(`missing_capabilities:${cap}`);
  return { auth: await githubInstallationAuthWithCapability(env, connection, cap, { owner: ref.owner, repo: ref.repo }), fetched };
}

const githubAuthHasCapability = (auth: GitHubInstallationAuth, connection: AppConnectorConnectionView, capability: string) =>
  mbt.githubAuthHasCapability(auth.capabilities, connection.capabilities ?? [], connection.scopes ?? [], capability);

async function githubInstallationAuthWithCapability(env: AppConnectorEnv, connection: AppConnectorConnectionView, capability: string, repository: { owner: string; repo: string }) {
  const auth = await githubInstallationAuthForRepository(env, connection, repository.owner, repository.repo);
  if (!githubAuthHasCapability(auth, connection, capability)) throw new Error(`missing_capabilities:${capability}`);
  return auth;
}

async function githubInstallationAuthForRepository(
  env: AppConnectorEnv, connection: AppConnectorConnectionView, owner: string, repo: string, permissions?: GitHubPermissionRequest,
): Promise<GitHubInstallationAuth> {
  const allowed = githubConnectionInstallationIds(connection);
  if (allowed.length === 0) throw new Error("github_installation_missing");
  const scope = { repositories: [repo], ...(permissions ? { permissions } : {}) };
  let resolvedId: string | undefined, lookupError: unknown;
  try { resolvedId = await resolveGitHubRepositoryInstallationId(env, owner, repo); } catch (e) {
    if (e instanceof Error && e.message === "github_api_404") throw new Error("github_repository_not_installed");
    lookupError = e;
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
  for (const installationId of allowed) {
    try {
      const auth = await githubInstallationAuthForId(env, installationId, scope);
      const covered = auth.repositories ?? githubRepositoryFullNames(asObj(await fetchGitHubJson(env, "/installation/repositories?per_page=100", auth.token)).repositories);
      if (covered.some((fullName) => fullName.toLowerCase() === `${owner}/${repo}`.toLowerCase())) return { installationId, auth };
      lastError = new Error("github_installation_not_linked_to_space");
    } catch (e) { lastError = e; }
  }
  if (lastError instanceof Error) throw lastError;
  throw new Error("github_installation_token_missing");
}

const githubRepositoryFullNames = (value: unknown): string[] =>
  Array.isArray(value) ? value.map((i) => nonEmptyStr(asObj(i).full_name)).filter((n): n is string => Boolean(n)) : [];

async function resolveGitHubRepositoryInstallationId(env: AppConnectorEnv, owner: string, repo: string): Promise<string> {
  const payload = asObj(await fetchGitHubJson(env, `${ghRepoPath(owner, repo)}/installation`, await configuredGitHubAppJwt(env)));
  const id = nonEmptyStr(payload.id) || (typeof payload.id === "number" && Number.isFinite(payload.id) ? String(payload.id) : undefined);
  if (!id) throw new Error("github_installation_missing");
  return id;
}

async function githubInstallationAuthForId(env: AppConnectorEnv, installationId: string, scope?: { repositories?: string[]; permissions?: GitHubPermissionRequest }): Promise<GitHubInstallationAuth> {
  const repositories = scope?.repositories?.filter((n) => n.length > 0);
  const request = { ...(repositories?.length ? { repositories } : {}), ...(scope?.permissions ? { permissions: scope.permissions } : {}) };
  const payload = await fetchGitHubJson(env, `/app/installations/${encodeURIComponent(installationId)}/access_tokens`, await configuredGitHubAppJwt(env), {
    method: "POST", ...(Object.keys(request).length ? { body: JSON.stringify(request) } : {}),
  });
  const obj = asObj(payload), token = nonEmptyStr(obj.token);
  if (!token) throw new Error("github_installation_token_missing");
  return {
    token, capabilities: mbt.githubInstallationCapabilities(shieldJson(payload).json), expiresAt: nonEmptyStr(obj.expires_at),
    ...(Array.isArray(obj.repositories) ? { repositories: githubRepositoryFullNames(obj.repositories) } : {}),
  };
}

async function fetchGitHubInstallationTargetId(env: AppConnectorEnv, installationId: string): Promise<string | undefined> {
  const targetId = finiteNum(asObj(asObj(await fetchGitHubJson(env, `/app/installations/${encodeURIComponent(installationId)}`, await configuredGitHubAppJwt(env))).account).id);
  return typeof targetId === "number" ? String(targetId) : undefined;
}

async function fetchGitHubInstallationRepositories(env: AppConnectorEnv, connection: AppConnectorConnectionView): Promise<GitHubInstallationRepository[]> {
  const installationIds = githubConnectionInstallationIds(connection);
  if (installationIds.length === 0) throw new Error("github_installation_missing");
  const results = await Promise.allSettled(installationIds.map(async (installationId) => {
    const auth = await githubInstallationAuthForId(env, installationId);
    const listed = new Map<string, GitHubInstallationRepository>();
    for (let page = 1; page <= REPO_PAGE_LIMIT; page += 1) {
      const sPage = shieldJson(await fetchGitHubJson(env, `/installation/repositories?per_page=${REPO_PAGE_SIZE}&page=${page}`, auth.token));
      const parsed = decodeMbt<{ rawCount: number; repositories: GitHubInstallationRepository[] }>(mbt.normalizeGitHubInstallationReposPageJson(sPage.json), sPage.shielded);
      for (const r of parsed.repositories) listed.set(r.id, r);
      if (parsed.rawCount < REPO_PAGE_SIZE) break;
    }
    return githubDelegatedRepositories(env, connection, installationId, [...listed.values()], auth.token);
  }));
  const succeededLists: GitHubInstallationRepository[][] = [];
  let lastError: unknown;
  for (const r of results) { if (r.status === "fulfilled") succeededLists.push(r.value); else lastError = r.reason; }
  if (succeededLists.length === 0) {
    if (lastError instanceof Error) throw lastError;
    throw new Error("github_installation_token_missing");
  }
  const sLists = shieldJson(succeededLists);
  return decodeMbt<GitHubInstallationRepository[]>(mbt.mergeGitHubInstallationReposJson(sLists.json), sLists.shielded);
}

async function configuredGitHubAppJwt(env: AppConnectorEnv): Promise<string> {
  const appId = env.GITHUB_APP_ID?.trim(), privateKey = env.GITHUB_APP_PRIVATE_KEY?.trim();
  if (!appId || !privateKey) throw new Error("github_app_not_configured");
  const now = Math.floor(Date.now() / 1000);
  const signingInput = `${base64UrlEncodeValue(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${base64UrlEncodeValue(JSON.stringify({ iat: now - 60, exp: now + 540, iss: appId }))}`;
  const keySpec = JSON.parse(mbt.extractPemKeySpecJson(privateKey)) as { kind: "pkcs8" | "pkcs1" | "invalid"; body?: string };
  if (keySpec.kind === "invalid" || !keySpec.body) throw new Error("github_private_key_invalid_format");
  const keyBytes = keySpec.kind === "pkcs8" ? base64DecodeBytes(keySpec.body) : mbt.wrapPkcs1RsaPrivateKeyInPkcs8(base64DecodeBytes(keySpec.body));
  const key = await crypto.subtle.importKey("pkcs8", new Uint8Array(keyBytes), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(signingInput));
  return `${signingInput}.${base64UrlEncodeValue(signature)}`;
}

async function fetchGitHubJson(env: AppConnectorEnv, path: string, bearerToken?: string, init?: { method?: "GET" | "POST" | "PATCH" | "PUT"; body?: BodyInit }): Promise<unknown> {
  const base = trimEnd(env.GITHUB_API_BASE_URL || "https://api.github.com", "/");
  const url = path.startsWith("http") ? path : `${base}${path.startsWith("/") ? path : `/${path}`}`;
  const headers = new Headers({ accept: "application/vnd.github+json", "user-agent": "xmatrix-app-connector", "x-github-api-version": "2022-11-28" });
  if (bearerToken) headers.set("authorization", `Bearer ${bearerToken}`);
  if (init?.body) headers.set("content-type", "application/json");
  const response = await fetch(url, { method: init?.method || "GET", headers, body: init?.body });
  if (!response.ok) {
    if (response.status === 403) {
      const remaining = response.headers.get("x-ratelimit-remaining") ?? "", hasRetryAfter = response.headers.has("retry-after");
      const text = remaining === "0" || hasRetryAfter ? "" : await response.text().catch(() => "");
      if (mbt.isGitHubRateLimited(remaining, hasRetryAfter, text)) throw new Error("github_api_429");
    }
    throw new Error(`github_api_${response.status}`);
  }
  if (response.status === 204) return {};
  const responseText = await response.text();
  return responseText ? JSON.parse(responseText) : {};
}
