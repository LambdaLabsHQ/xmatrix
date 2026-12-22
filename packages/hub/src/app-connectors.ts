import * as coreMbt from "#mbt/connectors_and_product_core";
import * as mbt from "#mbt/routes_orchestration";
import { ControlError } from "@xmatrix/db";
import {
  CONNECTOR_MANIFESTS_BY_ID,
  type AppConnectorCompletionDynamicSource, type AppConnectorCompletionOption, type AppConnectorExecutionStatus,
  type AppConnectorProviderManifest, type ChannelAppMention, type ChannelMessage, type LaunchTargetRepo, type PageGitHubFile,
} from "@xmatrix/protocol";
import { githubRepositoryIsPublic } from "./github-subscription-domain";
import { shieldJson, shieldText, unshieldValue } from "./mbt-json";
import { base64DecodeBytes, base64UrlEncodeValue } from "./relay-v2-primitives";
import type { Env } from "./types";

export type AppConnectorEnv = Pick<Env, "GITHUB_API_BASE_URL" | "GITHUB_APP_ID" | "GITHUB_APP_PRIVATE_KEY" | "HUB_URL">;
export interface AppConnectorConnectionView {
  id: string; providerId: string; providerName: string; status: "configured" | "disconnected" | "error";
  scopes?: string[]; capabilities?: string[]; metadata?: Record<string, unknown>; version?: number;
  githubLinks?: Array<{ installationId: string; githubUserId: number }>;
}
export interface GitHubRepositoryRef { owner: string; repo: string; htmlUrl: string }
type GitHubInstallationRepository = { id: string; owner: string; ownerUserId?: number; name: string; private: boolean; archived: boolean; description?: string; activityAtMs: number };
interface GitHubIssueRef { owner: string; repo: string; issueNumber: number; htmlUrl: string }
interface GitHubInstallationAuth { token: string; capabilities: string[]; expiresAt?: string; repositories?: string[] }
type GitHubPermissionRequest = Record<string, "read" | "write">;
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
  | { type: "github_comment_created"; issue: GitHubIssueSnapshot; capabilities: string[]; comment: { author?: string; body?: string; htmlUrl?: string; createdAt?: string } }
  | { type: "github_pull_request_review_submitted"; issue: GitHubIssueSnapshot; capabilities: string[]; review: { author?: string; body?: string; htmlUrl?: string; submittedAt?: string; state?: string } }
  | { type: "github_pull_request_merged"; issue: GitHubIssueSnapshot; capabilities: string[]; merge: { merged: boolean; sha?: string; message?: string; method?: "merge" | "squash" | "rebase" } }
  | { type: "github_actions_failed_jobs_rerun"; repository: GitHubRepositoryRef; capabilities: string[]; runId: number }
  | { type: "github_workflow_dispatched"; repository: GitHubRepositoryRef; capabilities: string[]; workflowId: string; ref: string; inputs: Record<string, GitHubWorkflowInputValue> }
  | { type: "terminal"; status: Exclude<AppConnectorExecutionStatus, "queued" | "completed">; reason: string; repository?: { owner: string; repo: string } };
export interface AppConnectorProviderExecutionContext { env: AppConnectorEnv; mention: ChannelAppMention; message: ChannelMessage; connection: AppConnectorConnectionView }
export interface GitHubInstallationAccount { installationId: string; login: string; type: string; avatarUrl?: string; repositorySelection?: string }
export type GitHubCommitCheckVerdict = { state: "pending" } | { state: "passed" | "failed"; failed: Array<{ name: string; url?: string }>; settledAt: string };
export interface GitHubRepositoryTokenGrant { token: string; expiresAt?: string; capabilities: string[]; repository: { owner: string; repo: string } }
export interface GitHubRepositoryForImport {
  repository: string; description: string; readme: string; documents: Array<{ path: string; text: string }>;
  openIssues: Array<{ number: number; title: string; url: string; pullRequest: boolean; labels: string[]; excerpt: string }>;
}
export type GitHubFileContent = PageGitHubFile;
export class GitHubFileError extends ControlError {
  constructor(code: "github_repository_not_covered" | "github_file_not_found" | "github_file_not_a_file" | "github_read_failed", status: 403 | 404 | 422 | 502) { super(code, status, code); }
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
export interface GitHubWorkflowRunListed extends GitHubWorkflowRunState { id: number }

const AGENT_GIT_WRITE_PERMS: GitHubPermissionRequest = { contents: "write", metadata: "read" };
const AGENT_GIT_READ_PERMS: GitHubPermissionRequest = { contents: "read", metadata: "read" };
const COMMENT_PAGE_SIZE = 100, COMMENT_PAGE_LIMIT = 20, REPO_PAGE_SIZE = 100, REPO_PAGE_LIMIT = 10;
const ADMIN_REPO_PAGES = 10, DELEGATED_CATALOG_LIMIT = 200, DELEGATION_CONCURRENCY = 8, IMPORT_TEXT_BUDGET = 120_000;
const REPO_CACHE_SECONDS = 300, REPO_CACHE_NAME = "xmatrix-space-launch-repositories";

const ghRepoPath = (owner: string, repo: string) => coreMbt.appConnRepoPath(owner, repo);
const asObj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const nonEmptyStr = (v: unknown): string | undefined => (typeof v === "string" && v.trim() ? v.trim() : undefined);
const decodeMbt = <T>(raw: string, shielded: boolean): T => unshieldValue(JSON.parse(raw) as T, shielded);
const isApi404 = (e: unknown): boolean => e instanceof Error && e.message === "github_api_404";

export const getAppConnectorProvider = (providerId: string): AppConnectorProviderManifest | undefined =>
  CONNECTOR_MANIFESTS_BY_ID.get(providerId.trim().toLowerCase());

export function appConnectorMessageSenderSnapshot(providerId: string): Record<string, unknown> {
  const provider = getAppConnectorProvider(providerId);
  if (!provider) throw new TypeError("app connector message provider is unsupported");
  return JSON.parse(coreMbt.appConnSenderSnapshotJson(provider.id, provider.name)) as Record<string, unknown>;
}

export async function buildGitHubAppInstallUrl(
  env: AppConnectorEnv, options: { appSlug: string; state: string; mode?: "add" | "manage" | "install"; installationId?: string },
): Promise<{ url: string; mode: "add" | "manage" | "install" }> {
  const plan = JSON.parse(mbt.buildGitHubInstallUrlPlanJson(options.appSlug, options.state, options.mode ?? "", options.installationId ?? "")) as {
    ok: boolean; error?: string; baseUrl?: string; mode?: "add" | "manage" | "install"; needsTargetLookup?: boolean; installationId?: string;
  };
  if (!plan.ok) throw new Error(plan.error ?? "github_install_url_invalid");
  const installUrl = new URL(plan.baseUrl!);
  if (plan.needsTargetLookup && plan.installationId) {
    try {
      const payload = await fetchGitHubJson(env, `/app/installations/${encodeURIComponent(plan.installationId)}`, await configuredGitHubAppJwt(env));
      const targetId = coreMbt.appConnExtractTargetId(shieldJson(payload).json);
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
  const s = shieldJson(value), raw = mbt.normalizeGitHubInstallationAccountJson(s.json);
  return raw ? decodeMbt<GitHubInstallationAccount>(raw, s.shielded) : undefined;
}

export async function describeGitHubInstallation(env: AppConnectorEnv, installationId: string): Promise<GitHubInstallationAccount | undefined> {
  const payload = await fetchGitHubJson(env, `/app/installations/${encodeURIComponent(installationId)}`, await configuredGitHubAppJwt(env)).catch(() => undefined);
  return payload ? githubInstallationAccount(payload) : undefined;
}

export async function listGitHubUserInstallations(env: AppConnectorEnv, userToken: string): Promise<GitHubInstallationAccount[]> {
  const accounts: GitHubInstallationAccount[] = [];
  for (let page = 1; page <= 10; page += 1) {
    const rawList = asObj(await fetchGitHubJson(env, `/user/installations?per_page=100&page=${page}`, userToken)).installations;
    const installations = Array.isArray(rawList) ? rawList : [];
    for (const inst of installations) { const acc = githubInstallationAccount(inst); if (acc) accounts.push(acc); }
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
  const link = connection.githubLinks?.find(c => c.installationId === installationId);
  if (!link) return undefined;
  const login = nonEmptyStr(asObj(await fetchGitHubJson(env, `/user/${link.githubUserId}`, token).catch((e: unknown) => (isApi404(e) ? {} : Promise.reject(e)))).login);
  return login ? { githubUserId: link.githubUserId, login } : undefined;
}

async function githubUserAdministers(env: AppConnectorEnv, token: string, linker: { githubUserId: number; login: string }, owner: string, repo: string) {
  const perm = await fetchGitHubJson(env, `${ghRepoPath(owner, repo)}/collaborators/${encodeURIComponent(linker.login)}/permission`, token)
    .catch((e: unknown) => (isApi404(e) ? {} : Promise.reject(e)));
  return coreMbt.appConnCheckLinkerAdmin(shieldJson(perm).json, linker.githubUserId);
}

async function githubLinkerAdministers(env: AppConnectorEnv, connection: AppConnectorConnectionView, installationId: string, owner: string, repo: string, token: string) {
  const linker = await githubLinker(env, connection, installationId, token);
  return Boolean(linker && await githubUserAdministers(env, token, linker, owner, repo));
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
      const idx = next++, repo = repositories[idx]!;
      if (!repo.archived) answers[idx] = repo.ownerUserId === linker.githubUserId || await githubUserAdministers(env, token, linker, repo.owner, repo.name).catch(e => { failed = true; throw e; });
    }
  }));
  const failure = workers.find(r => r.status === "rejected");
  if (failure?.status === "rejected") throw failure.reason;
  return repositories.filter((_, idx) => answers[idx]);
}

export async function githubRepositoryDelegated(
  env: AppConnectorEnv, connection: AppConnectorConnectionView, installationId: string, owner: string, repo: string, readScope?: "code-scanning",
): Promise<boolean> {
  if (!githubConnectionHasInstallation(connection, installationId)) return false;
  try {
    const permissions = JSON.parse(coreMbt.appConnBuildDelegatedPermsJson(readScope ?? "")) as GitHubPermissionRequest;
    const auth = await githubInstallationAuthForId(env, installationId, { repositories: [repo], permissions });
    if (readScope === "code-scanning" && !auth.capabilities.includes("github.code_scanning.read")) return false;
    return await githubLinkerAdministers(env, connection, installationId, owner, repo, auth.token);
  } catch { return false; }
}

async function githubAdministersEveryRepository(env: AppConnectorEnv, userToken: string, installationId: string) {
  const installation = await githubInstallationAuthForId(env, installationId);
  const coveredRaw = asObj(await fetchGitHubJson(env, "/installation/repositories?per_page=1", installation.token)).total_count;
  const covered = typeof coveredRaw === "number" && Number.isFinite(coveredRaw) ? coveredRaw : -1;
  if (covered < 1 || covered > ADMIN_REPO_PAGES * 100) return false;
  const administered = new Set<number>();
  for (let page = 1; page <= ADMIN_REPO_PAGES; page += 1) {
    const checked = JSON.parse(coreMbt.appConnCheckAdminReposPageJson(shieldJson(await fetchGitHubJson(env, `/user/installations/${encodeURIComponent(installationId)}/repositories?per_page=100&page=${page}`, userToken)).json)) as { ok: boolean; count?: number; ids?: number[] };
    if (!checked.ok) return false;
    for (const rid of checked.ids!) administered.add(rid);
    if (checked.count! < 100) break;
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

export async function githubCommitCheckVerdict(env: AppConnectorEnv, installationId: string, owner: string, repo: string, sha: string, number: number): Promise<GitHubCommitCheckVerdict> {
  const auth = await githubInstallationAuthForId(env, installationId, { repositories: [repo] });
  const repoPath = ghRepoPath(owner, repo), commitPath = `${repoPath}/commits/${encodeURIComponent(sha)}`;
  const [pull, suites] = await Promise.all([fetchGitHubJson(env, `${repoPath}/pulls/${number}`, auth.token), fetchGitHubJson(env, `${commitPath}/check-suites?per_page=100`, auth.token)]);
  const sPull = shieldJson(pull), sSuites = shieldJson(suites), suiteEvalRaw = mbt.evaluateGitHubCommitCheckSuitesJson(sha, sPull.json, sSuites.json);
  const suiteEval = JSON.parse(suiteEvalRaw) as { state: string; lookupSuites?: Array<{ suiteId: number }> };
  if (suiteEval.state === "pending") return { state: "pending" };
  const suiteRunsById: Record<string, unknown> = {};
  for (const lookup of suiteEval.lookupSuites ?? []) {
    try { suiteRunsById[String(lookup.suiteId)] = await fetchGitHubJson(env, `${repoPath}/actions/runs?check_suite_id=${lookup.suiteId}&per_page=10`, auth.token); } catch { /* generic empty-suite failure */ }
  }
  const sSuiteRuns = shieldJson(suiteRunsById), sRuns = shieldJson(await fetchGitHubJson(env, `${commitPath}/check-runs?filter=latest&per_page=100`, auth.token));
  return decodeMbt<GitHubCommitCheckVerdict>(mbt.evaluateGitHubCommitCheckVerdictJson(suiteEvalRaw, sSuiteRuns.json, sRuns.json), sPull.shielded || sSuites.shielded || sSuiteRuns.shielded || sRuns.shielded);
}

export async function mintGitHubRepositoryToken(env: AppConnectorEnv, connection: AppConnectorConnectionView, owner: string, repo: string): Promise<GitHubRepositoryTokenGrant> {
  if (connection.providerId !== "github") throw new Error("github_connection_required");
  let auth: GitHubInstallationAuth;
  try { auth = await githubInstallationAuthForRepository(env, connection, owner, repo, AGENT_GIT_WRITE_PERMS); } catch (e) {
    if (!(e instanceof Error) || e.message !== "github_api_422") throw e;
    auth = await githubInstallationAuthForRepository(env, connection, owner, repo, AGENT_GIT_READ_PERMS);
  }
  return { token: auth.token, expiresAt: auth.expiresAt, capabilities: auth.capabilities, repository: { owner, repo } };
}

const githubBase64 = (v: unknown): string => {
  const encoded = typeof v === "string" ? v.replace(/\s/gu, "") : "";
  return encoded ? new TextDecoder().decode(Uint8Array.from(atob(encoded), c => c.charCodeAt(0))) : "";
};

export async function readGitHubRepositoryForImport(env: AppConnectorEnv, connection: AppConnectorConnectionView, repository: { owner: string; repo: string }): Promise<GitHubRepositoryForImport> {
  const auth = await githubInstallationAuthWithCapability(env, connection, "github.contents.read", repository), repoPath = ghRepoPath(repository.owner, repository.repo);
  const repoFacts = JSON.parse(coreMbt.appConnExtractPrFactsJson(shieldJson(await fetchGitHubJson(env, repoPath, auth.token)).json)) as { defaultBranch: string; description: string };
  const [readme, tree, issues] = await Promise.all([
    fetchGitHubJson(env, `${repoPath}/readme`, auth.token).catch((e: unknown) => (isApi404(e) ? {} : Promise.reject(e))),
    fetchGitHubJson(env, `${repoPath}/git/trees/${encodeURIComponent(repoFacts.defaultBranch)}?recursive=1`, auth.token),
    fetchGitHubJson(env, `${repoPath}/issues?state=open&per_page=100`, auth.token),
  ]);
  let budget = IMPORT_TEXT_BUDGET;
  const take = (text: string) => { const kept = text.slice(0, Math.max(0, budget)); budget -= kept.length; return kept; };
  const readmeObj = asObj(readme), readmeText = take(githubBase64(readmeObj.content)), sTree = shieldJson(tree);
  const paths = unshieldValue(mbt.selectGitHubImportMarkdownPaths(sTree.json, shieldText(nonEmptyStr(readmeObj.path) || "").text), sTree.shielded);
  const documents: GitHubRepositoryForImport["documents"] = [];
  for (const docPath of paths) {
    if (budget <= 0) break;
    const file = asObj(await fetchGitHubJson(env, coreMbt.appConnContentsPath(repository.owner, repository.repo, docPath, true, repoFacts.defaultBranch), auth.token));
    documents.push({ path: docPath, text: take(githubBase64(file.content)) });
  }
  const sIssues = shieldJson(issues);
  return {
    repository: `${repository.owner}/${repository.repo}`, description: repoFacts.description, readme: readmeText, documents,
    openIssues: decodeMbt<GitHubRepositoryForImport["openIssues"]>(mbt.normalizeGitHubImportOpenIssuesJson(sIssues.json), sIssues.shielded),
  };
}

export async function readGitHubFile(env: AppConnectorEnv, connection: AppConnectorConnectionView, file: { owner: string; repo: string; path: string; ref: string | null }): Promise<GitHubFileContent> {
  let auth: GitHubInstallationAuth;
  try { auth = await githubInstallationAuthWithCapability(env, connection, "github.contents.read", { owner: file.owner, repo: file.repo }); } catch (e) {
    const code = e instanceof Error ? mbt.classifyGitHubFileAuthError(e.message) : "github_read_failed";
    throw new GitHubFileError(code === "github_repository_not_covered" ? "github_repository_not_covered" : "github_read_failed", code === "github_repository_not_covered" ? 403 : 502);
  }
  let payload: unknown;
  try { payload = await fetchGitHubJson(env, coreMbt.appConnContentsPath(file.owner, file.repo, file.path, file.ref !== null, file.ref ?? ""), auth.token); } catch (e) {
    throw new GitHubFileError(isApi404(e) ? "github_file_not_found" : "github_read_failed", isApi404(e) ? 404 : 502);
  }
  const item = asObj(payload), encoded = !Array.isArray(payload) && item.type === "file" && item.encoding === "base64" && typeof item.content === "string" ? item.content.replace(/\s/gu, "") : "";
  let text: string | null = null;
  if (encoded) {
    const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
    try { text = bytes.includes(0) ? null : new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { text = null; }
  }
  const sPayload = shieldJson(payload), sText = text !== null ? shieldText(text) : { text: "", shielded: false };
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
  const sN = shieldText(check.name), sT = shieldText(check.title), sS = shieldText(check.summary);
  const payload = decodeMbt<Record<string, unknown>>(mbt.buildGitHubCheckRunPayloadJson(sN.text, check.headSha, check.conclusion, sT.text, sS.text, check.detailsUrl ?? ""), sN.shielded || sT.shielded || sS.shielded);
  await fetchGitHubJson(env, `${ghRepoPath(repository.owner, repository.repo)}/check-runs`, auth.token, { method: "POST", body: JSON.stringify(payload) });
}

export async function readGitHubPullRequestForReview(env: AppConnectorEnv, connection: AppConnectorConnectionView, repository: { owner: string; repo: string }, number: number): Promise<GitHubPullRequestForReview> {
  const auth = await githubInstallationAuthWithCapability(env, connection, "github.pull_requests.read", repository), repoPath = ghRepoPath(repository.owner, repository.repo);
  const pull = asObj(await fetchGitHubJson(env, `${repoPath}/pulls/${number}`, auth.token));
  const { headSha } = JSON.parse(coreMbt.appConnExtractPrFactsJson(shieldJson(pull).json)) as { headSha: string };
  const [files, checks, open] = await Promise.all([
    fetchGitHubJson(env, `${repoPath}/pulls/${number}/files?per_page=100`, auth.token),
    fetchGitHubJson(env, `${repoPath}/commits/${encodeURIComponent(headSha)}/check-runs?per_page=100`, auth.token),
    fetchGitHubJson(env, `${repoPath}/pulls?state=open&per_page=50`, auth.token),
  ]);
  const sP = shieldJson(pull), sF = shieldJson(files), sC = shieldJson(checks), sO = shieldJson(open);
  return decodeMbt<GitHubPullRequestForReview>(
    mbt.normalizeGitHubPullRequestForReviewJson(number, sP.json, sF.json, sC.json, sO.json, githubRepositoryIsPublic(asObj(pull.base).repo)),
    sP.shielded || sF.shielded || sC.shielded || sO.shielded,
  );
}

async function readGitHubPullRequestFacts(env: AppConnectorEnv, connection: AppConnectorConnectionView, repository: { owner: string; repo: string }, number: number) {
  const auth = await githubInstallationAuthWithCapability(env, connection, "github.pull_requests.read", repository);
  const s = shieldJson(await fetchGitHubJson(env, `${ghRepoPath(repository.owner, repository.repo)}/pulls/${number}`, auth.token));
  return decodeMbt<{ headSha: string; title: string; isOpen: boolean }>(coreMbt.appConnExtractPrFactsJson(s.json), s.shielded);
}
export async function readGitHubPullRequestHead(...pull: Parameters<typeof readGitHubPullRequestFacts>): Promise<string> {
  const { headSha } = await readGitHubPullRequestFacts(...pull);
  if (!headSha) throw new Error("github_pull_request_head_missing");
  return headSha;
}
export const readGitHubPullRequestTitle = async (...pull: Parameters<typeof readGitHubPullRequestFacts>): Promise<string> => (await readGitHubPullRequestFacts(...pull)).title;
export const readGitHubPullRequestOpen = async (...pull: Parameters<typeof readGitHubPullRequestFacts>): Promise<boolean> => (await readGitHubPullRequestFacts(...pull)).isOpen;

export async function readGitHubWorkflowRun(env: AppConnectorEnv, connection: AppConnectorConnectionView, repository: { owner: string; repo: string }, runId: number): Promise<GitHubWorkflowRunState> {
  const auth = await githubInstallationAuthWithCapability(env, connection, "github.actions.read", repository);
  const s = shieldJson(await fetchGitHubJson(env, `${ghRepoPath(repository.owner, repository.repo)}/actions/runs/${runId}`, auth.token));
  return decodeMbt<GitHubWorkflowRunState>(mbt.normalizeGitHubWorkflowRunJson(s.json), s.shielded);
}

export async function listGitHubWorkflowRuns(env: AppConnectorEnv, connection: AppConnectorConnectionView, repository: { owner: string; repo: string }, workflow: { workflowId: number; branch: string }): Promise<GitHubWorkflowRunListed[]> {
  const auth = await githubInstallationAuthWithCapability(env, connection, "github.actions.read", repository);
  const s = shieldJson(await fetchGitHubJson(env, `${ghRepoPath(repository.owner, repository.repo)}/actions/workflows/${workflow.workflowId}/runs?branch=${encodeURIComponent(workflow.branch)}&per_page=30`, auth.token));
  return decodeMbt<GitHubWorkflowRunListed[]>(mbt.normalizeGitHubWorkflowRunsListJson(s.json), s.shielded);
}

export async function checkAppConnectorProviderConnection(env: AppConnectorEnv, connection: AppConnectorConnectionView): Promise<void> {
  if (connection.providerId !== "github") return;
  const installationIds = githubConnectionInstallationIds(connection);
  if (installationIds.length === 0) throw new Error("github_installation_missing");
  let lastError: unknown, anyOk = false;
  for (const id of installationIds) { try { await githubInstallationAuthForId(env, id); anyOk = true; } catch (e) { lastError = e; } }
  if (!anyOk) throw lastError instanceof Error ? lastError : new Error("github_installation_token_missing");
}

export async function resolveAppConnectorCompletionOptions(env: AppConnectorEnv, connection: AppConnectorConnectionView, source: AppConnectorCompletionDynamicSource, parent?: string): Promise<AppConnectorCompletionOption[]> {
  const err = coreMbt.appConnValidateCompletionSource(connection.providerId, source, parent ?? "");
  if (err) throw new Error(err);
  const sRepos = shieldJson(await fetchGitHubInstallationRepositories(env, connection));
  return decodeMbt<AppConnectorCompletionOption[]>(mbt.projectGitHubRepositoriesJson(sRepos.json, source, shieldText(parent ?? "").text), sRepos.shielded);
}

export async function spaceLaunchTargetRepositories(env: AppConnectorEnv, connection: AppConnectorConnectionView): Promise<LaunchTargetRepo[]> {
  if (connection.providerId !== "github") throw new Error("github_connection_required");
  const url = mbt.buildSpaceLaunchRepoCacheKeyUrl(env.HUB_URL ?? "", connection.id, shieldJson(connection.metadata ?? {}).json, shieldJson(connection.githubLinks ?? []).json, connection.version ?? 0);
  const key = url ? new Request(url) : undefined;
  if (key) {
    try { const hit = await (await caches.open(REPO_CACHE_NAME)).match(key); if (hit) { const val = await hit.json(); if (Array.isArray(val)) return val as LaunchTargetRepo[]; } } catch { /* fall through */ }
  }
  const sRepos = shieldJson(await fetchGitHubInstallationRepositories(env, connection));
  const targets = decodeMbt<LaunchTargetRepo[]>(mbt.projectGitHubRepositoriesJson(sRepos.json, "launch-targets", ""), sRepos.shielded);
  if (key) {
    try { await (await caches.open(REPO_CACHE_NAME)).put(key, new Response(JSON.stringify(targets), { headers: { "cache-control": `max-age=${REPO_CACHE_SECONDS}`, "content-type": "application/json" } })); } catch { /* ignore */ }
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
  const sPlan = shieldJson({ hasProvider: Boolean(provider), providerStatus: provider?.status ?? "", providerId: provider?.id ?? "", appId: context.mention.appId, actionId: context.mention.actionId ?? "", messageBody: context.message.body ?? "", connection: context.connection });
  const planRaw = mbt.planGitHubConnectorActionJson(sPlan.json), plan = decodeMbt<PlannedConnectorAction>(planRaw, sPlan.shielded);
  if (plan.kind === "terminal") return { type: "terminal", status: plan.status, reason: plan.reason };
  const errorRepo: { owner: string; repo: string } | undefined = "repository" in plan ? plan.repository : plan.kind === "unsubscribe_issue" ? undefined : plan.issueRef;
  const callHttp = async (auth: GitHubInstallationAuth) => {
    const spec = decodeMbt<{ method: "POST" | "PATCH" | "PUT"; path: string; body?: string }>(coreMbt.appConnBuildActionHttpJson(planRaw), sPlan.shielded);
    return fetchGitHubJson(context.env, spec.path, auth.token, { method: spec.method, ...(spec.body !== undefined ? { body: spec.body } : {}) });
  };
  const specCap = () => (JSON.parse(coreMbt.appConnBuildActionHttpJson(planRaw)) as { capability?: string }).capability!;
  try {
    switch (plan.kind) {
      case "create_issue": {
        const auth = await githubInstallationAuthWithCapability(context.env, context.connection, specCap(), plan.repository);
        const sP = shieldJson(await callHttp(auth)), sT = shieldText(plan.title);
        const norm = decodeMbt<{ issue?: GitHubIssueSnapshot; error?: string }>(mbt.normalizeGitHubCreatedIssueJson(plan.repository.owner, plan.repository.repo, sT.text, sP.json), sP.shielded || sT.shielded);
        if (norm.error || !norm.issue) throw new Error(norm.error ?? "github_issue_create_missing_number");
        return { type: "github_issue_created", issue: norm.issue, capabilities: auth.capabilities };
      }
      case "rerun_failed_jobs": {
        const auth = await githubInstallationAuthWithCapability(context.env, context.connection, specCap(), plan.repository);
        await callHttp(auth);
        return { type: "github_actions_failed_jobs_rerun", repository: plan.repository, capabilities: auth.capabilities, runId: plan.runId };
      }
      case "dispatch_workflow": {
        const auth = await githubInstallationAuthWithCapability(context.env, context.connection, specCap(), plan.repository);
        await callHttp(auth);
        return { type: "github_workflow_dispatched", repository: plan.repository, workflowId: plan.workflowId, ref: plan.ref, inputs: plan.inputs, capabilities: auth.capabilities };
      }
      case "subscribe_repository":
      case "unsubscribe_repository": {
        const auth = await githubInstallationAuthForRepository(context.env, context.connection, plan.repository.owner, plan.repository.repo);
        return { type: plan.kind === "subscribe_repository" ? "github_subscribe_repository" : "github_unsubscribe_repository", repository: plan.repository, capabilities: auth.capabilities };
      }
      case "unsubscribe_issue":
        return { type: "github_unsubscribe_issue", issue: { ref: plan.issueRef, kind: "issue", title: "", state: "unknown", htmlUrl: plan.issueRef.htmlUrl, labels: [], comments: [] }, capabilities: [] };
      case "merge":
      case "review": {
        const fetched = await fetchGitHubIssueSnapshot(context.env, context.connection, plan.issueRef);
        if (fetched.issue.kind !== "pull_request") throw new Error(plan.kind === "merge" ? "github_merge_target_not_pull_request" : "github_review_target_not_pull_request");
        const auth = await githubInstallationAuthWithCapability(context.env, context.connection, specCap(), plan.issueRef);
        const sP = shieldJson(await callHttp(auth));
        if (plan.kind === "review") return { type: "github_pull_request_review_submitted", issue: fetched.issue, capabilities: auth.capabilities, review: decodeMbt(mbt.normalizeGitHubReviewJson(sP.json), sP.shielded) };
        const sF = shieldJson(fetched.issue);
        const norm = decodeMbt<{ issue?: GitHubIssueSnapshot; merge?: { merged: boolean; sha?: string; message?: string; method?: "merge" | "squash" | "rebase" }; error?: string }>(
          mbt.normalizeGitHubMergeJson(sF.json, plan.method ?? "", sP.json), sF.shielded || sP.shielded,
        );
        if (norm.error || !norm.issue || !norm.merge) throw new Error(norm.error ?? "github_pull_request_not_merged");
        return { type: "github_pull_request_merged", issue: norm.issue, capabilities: auth.capabilities, merge: norm.merge };
      }
      case "update_issue_state":
      case "comment": {
        const { auth, fetched } = await githubIssueWriteAuth(context.env, context.connection, plan.issueRef);
        const sP = shieldJson(await callHttp(auth));
        if (plan.kind === "comment") return { type: "github_comment_created", issue: fetched.issue, capabilities: auth.capabilities, comment: decodeMbt(mbt.normalizeGitHubCommentJson(sP.json), sP.shielded) };
        const sF = shieldJson(fetched.issue);
        return { type: "github_issue_state_changed", capabilities: auth.capabilities, issue: decodeMbt(mbt.normalizeGitHubUpdatedIssueJson(sF.json, plan.state, sP.json), sF.shielded || sP.shielded) };
      }
      case "fetch_issue": {
        const fetched = await fetchGitHubIssueSnapshot(context.env, context.connection, plan.issueRef);
        return { type: plan.resultType, issue: fetched.issue, capabilities: fetched.capabilities };
      }
    }
  } catch (error) {
    const isErr = error instanceof Error, sMsg = shieldText(isErr ? error.message : "");
    return decodeMbt<AppConnectorProviderExecutionResult>(mbt.githubConnectorTerminalFailureJson(sMsg.text, isErr, Boolean(errorRepo), errorRepo?.owner ?? "", errorRepo?.repo ?? ""), sMsg.shielded);
  }
}

async function fetchGitHubIssueSnapshot(env: AppConnectorEnv, connection: AppConnectorConnectionView, ref: GitHubIssueRef): Promise<{ issue: GitHubIssueSnapshot; capabilities: string[] }> {
  const issuePath = `${ghRepoPath(ref.owner, ref.repo)}/issues/${ref.issueNumber}`, auth = await githubInstallationAuthForRepository(env, connection, ref.owner, ref.repo);
  if (!githubAuthHasCapability(auth, connection, "github.issues.read") && !githubAuthHasCapability(auth, connection, "github.pull_requests.read")) throw new Error("missing_capabilities:github.issues.read");
  const issue = await fetchGitHubJson(env, issuePath, auth.token);
  const { isPullRequest } = JSON.parse(coreMbt.appConnExtractPrFactsJson(shieldJson(issue).json)) as { isPullRequest: boolean };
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
  const sR = shieldJson(ref), sI = shieldJson(issue), sP = shieldJson(pullPayload), sF = shieldJson(pullFiles), sC = shieldJson(comments);
  return { issue: decodeMbt<GitHubIssueSnapshot>(mbt.normalizeGitHubIssueSnapshotJson(sR.json, sI.json, sP.json, sF.json, sC.json), sR.shielded || sI.shielded || sP.shielded || sF.shielded || sC.shielded), capabilities: auth.capabilities };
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

async function githubInstallationAuthForRepository(env: AppConnectorEnv, connection: AppConnectorConnectionView, owner: string, repo: string, permissions?: GitHubPermissionRequest): Promise<GitHubInstallationAuth> {
  const allowed = githubConnectionInstallationIds(connection);
  if (allowed.length === 0) throw new Error("github_installation_missing");
  const scope = { repositories: [repo], ...(permissions ? { permissions } : {}) };
  let resolvedId: string | undefined, lookupError: unknown;
  try { resolvedId = await resolveGitHubRepositoryInstallationId(env, owner, repo); } catch (e) {
    if (isApi404(e)) throw new Error("github_repository_not_installed");
    lookupError = e;
  }
  if (resolvedId !== undefined && !allowed.includes(resolvedId)) throw new Error("github_installation_not_linked_to_space");
  const installed = resolvedId !== undefined
    ? { installationId: resolvedId, auth: await githubInstallationAuthForId(env, resolvedId, scope) }
    : await (async () => {
      let lastError: unknown = lookupError;
      for (const installationId of allowed) {
        try {
          const auth = await githubInstallationAuthForId(env, installationId, scope);
          let list = auth.repositories;
          if (!list) {
            const rawRepos = asObj(await fetchGitHubJson(env, "/installation/repositories?per_page=100", auth.token)).repositories;
            list = Array.isArray(rawRepos) ? rawRepos.map(i => nonEmptyStr(asObj(i).full_name)).filter((n): n is string => Boolean(n)) : [];
          }
          if (coreMbt.appConnCheckRepoProbeMatch(JSON.stringify(list), owner, repo)) return { installationId, auth };
          lastError = new Error("github_installation_not_linked_to_space");
        } catch (e) { lastError = e; }
      }
      throw lastError instanceof Error ? lastError : new Error("github_installation_token_missing");
    })();
  if (!await githubLinkerAdministers(env, connection, installed.installationId, owner, repo, installed.auth.token)) throw new Error("github_repository_not_delegated");
  return installed.auth;
}

async function resolveGitHubRepositoryInstallationId(env: AppConnectorEnv, owner: string, repo: string): Promise<string> {
  const id = coreMbt.appConnExtractInstallationId(shieldJson(await fetchGitHubJson(env, `${ghRepoPath(owner, repo)}/installation`, await configuredGitHubAppJwt(env))).json);
  if (!id) throw new Error("github_installation_missing");
  return id;
}

async function githubInstallationAuthForId(env: AppConnectorEnv, installationId: string, scope?: { repositories?: string[]; permissions?: GitHubPermissionRequest }): Promise<GitHubInstallationAuth> {
  const body = coreMbt.appConnBuildTokenRequestJson(JSON.stringify(scope?.repositories ?? []), JSON.stringify(scope?.permissions ?? {}));
  const s = shieldJson(await fetchGitHubJson(env, `/app/installations/${encodeURIComponent(installationId)}/access_tokens`, await configuredGitHubAppJwt(env), { method: "POST", ...(body ? { body } : {}) }));
  const parsed = decodeMbt<{ ok: boolean; token?: string; expiresAt?: string; repositories?: string[]; error?: string }>(coreMbt.appConnParseAccessTokenJson(s.json), s.shielded);
  if (!parsed.ok || !parsed.token) throw new Error(parsed.error ?? "github_installation_token_missing");
  return { token: parsed.token, capabilities: mbt.githubInstallationCapabilities(s.json), expiresAt: parsed.expiresAt, ...(parsed.repositories ? { repositories: parsed.repositories } : {}) };
}

async function fetchGitHubInstallationRepositories(env: AppConnectorEnv, connection: AppConnectorConnectionView): Promise<GitHubInstallationRepository[]> {
  const installationIds = githubConnectionInstallationIds(connection);
  if (installationIds.length === 0) throw new Error("github_installation_missing");
  const results = await Promise.allSettled(installationIds.map(async installationId => {
    const auth = await githubInstallationAuthForId(env, installationId), listed = new Map<string, GitHubInstallationRepository>();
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
  if (succeededLists.length === 0) throw lastError instanceof Error ? lastError : new Error("github_installation_token_missing");
  const sLists = shieldJson(succeededLists);
  return decodeMbt<GitHubInstallationRepository[]>(mbt.mergeGitHubInstallationReposJson(sLists.json), sLists.shielded);
}

async function configuredGitHubAppJwt(env: AppConnectorEnv): Promise<string> {
  const appId = env.GITHUB_APP_ID?.trim(), privateKey = env.GITHUB_APP_PRIVATE_KEY?.trim();
  if (!appId || !privateKey) throw new Error("github_app_not_configured");
  const parts = JSON.parse(coreMbt.appConnBuildJwtPartsJson(appId, Math.floor(Date.now() / 1000))) as { header: string; payload: string };
  const signingInput = `${base64UrlEncodeValue(parts.header)}.${base64UrlEncodeValue(parts.payload)}`;
  const keySpec = JSON.parse(mbt.extractPemKeySpecJson(privateKey)) as { kind: "pkcs8" | "pkcs1" | "invalid"; body?: string };
  if (keySpec.kind === "invalid" || !keySpec.body) throw new Error("github_private_key_invalid_format");
  const keyBytes = keySpec.kind === "pkcs8" ? base64DecodeBytes(keySpec.body) : mbt.wrapPkcs1RsaPrivateKeyInPkcs8(base64DecodeBytes(keySpec.body));
  const key = await crypto.subtle.importKey("pkcs8", new Uint8Array(keyBytes), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  return `${signingInput}.${base64UrlEncodeValue(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(signingInput)))}`;
}

async function fetchGitHubJson(env: AppConnectorEnv, path: string, bearerToken?: string, init?: { method?: "GET" | "POST" | "PATCH" | "PUT"; body?: BodyInit }): Promise<unknown> {
  const headers = new Headers({ accept: "application/vnd.github+json", "user-agent": "xmatrix-app-connector", "x-github-api-version": "2022-11-28" });
  if (bearerToken) headers.set("authorization", `Bearer ${bearerToken}`);
  if (init?.body) headers.set("content-type", "application/json");
  const response = await fetch(coreMbt.appConnBuildFetchUrl(env.GITHUB_API_BASE_URL ?? "", path), { method: init?.method || "GET", headers, body: init?.body });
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
