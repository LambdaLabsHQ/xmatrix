#!/usr/bin/env node
import { createSign } from "node:crypto";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

/**
 * Create a branch on `LambdaLabsHQ/xmatrix` directly at the current default branch
 * commit via the `xmatrix-branch-creator` GitHub App, avoiding GitHub Actions
 * queue wait while keeping the branch creation ruleset enforced for
 * all ordinary pushes.
 *
 * Usage:
 *   xmatrix secret exec --secret XMATRIX_BRANCH_CREATOR_PRIVATE_KEY -- \
 *     node scripts/new-branch.mjs <branch>
 */
export const DEFAULT_REPOSITORY = "LambdaLabsHQ/xmatrix";
export const DEFAULT_APP_ID = "5214926";
const DEFAULT_API_BASE = "https://api.github.com";
const HANDOFF_BRANCH_PREFIX = "xmatrix/handoff/";

function base64Url(input) {
  return Buffer.from(input).toString("base64url");
}

function defaultCheckRefFormat(name) {
  try {
    execFileSync("git", ["check-ref-format", "--branch", name], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

export function normalizePrivateKeyPem(raw) {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed) {
    throw new Error("XMATRIX_BRANCH_CREATOR_PRIVATE_KEY is required");
  }
  const normalized = trimmed.includes("\n") ? trimmed : trimmed.replaceAll("\\n", "\n");
  if (!/-----BEGIN [A-Z ]*PRIVATE KEY-----/u.test(normalized)) {
    throw new Error("XMATRIX_BRANCH_CREATOR_PRIVATE_KEY is not a valid PEM private key");
  }
  return normalized;
}

export function validateBranchName(name, checkRefFormat = defaultCheckRefFormat) {
  const trimmed = String(name ?? "").trim();
  if (
    !trimmed
    || trimmed !== name
    || ["main", "beta", "stable"].includes(trimmed)
    || trimmed.startsWith("refs/")
    || trimmed.startsWith(HANDOFF_BRANCH_PREFIX)
    || !checkRefFormat(trimmed)
  ) {
    throw new Error(`not a branch name this script creates: ${name}`);
  }
  return trimmed;
}

export function signGitHubAppJwt({ appId = DEFAULT_APP_ID, privateKeyPem, nowSeconds = Math.floor(Date.now() / 1000) }) {
  const pem = normalizePrivateKeyPem(privateKeyPem);
  const header = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = base64Url(JSON.stringify({
    iat: nowSeconds - 60,
    exp: nowSeconds + 300,
    iss: String(appId),
  }));
  const signingInput = `${header}.${payload}`;
  const signer = createSign("RSA-SHA256");
  signer.update(signingInput);
  signer.end();
  const signature = signer.sign(pem).toString("base64url");
  return `${signingInput}.${signature}`;
}

function encodeRefPath(branch) {
  return branch.split("/").map(encodeURIComponent).join("/");
}

async function githubJson(fetchImpl, url, { method = "GET", token, body } = {}) {
  const response = await fetchImpl(url, {
    method,
    headers: {
      accept: "application/vnd.github+json",
      authorization: `Bearer ${token}`,
      "user-agent": "xmatrix-new-branch",
      "x-github-api-version": "2022-11-28",
      ...(body ? { "content-type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const text = await response.text();
  let json = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
  }
  return { ok: response.ok, status: response.status, json, text };
}

function formatApiError(step, result) {
  const detail = result.json?.message || result.text.slice(0, 200) || "empty response";
  return new Error(`GitHub API failed during ${step} (HTTP ${result.status}): ${detail}`);
}

export async function createBranchAtDefault({
  name,
  repository = DEFAULT_REPOSITORY,
  appId = DEFAULT_APP_ID,
  privateKeyPem,
  apiBase = DEFAULT_API_BASE,
  fetchImpl = globalThis.fetch,
  checkRefFormat = defaultCheckRefFormat,
  nowSeconds,
}) {
  const branch = validateBranchName(name, checkRefFormat);
  const [owner, repo, extra] = String(repository).split("/");
  if (!owner || !repo || extra !== undefined) {
    throw new Error(`invalid repository (expected owner/repo): ${repository}`);
  }
  const jwt = signGitHubAppJwt({ appId, privateKeyPem, nowSeconds });
  const base = apiBase.replace(/\/+$/u, "");

  const installation = await githubJson(fetchImpl, `${base}/repos/${owner}/${repo}/installation`, { token: jwt });
  if (!installation.ok || !installation.json?.id) {
    throw formatApiError("app installation lookup", installation);
  }

  const tokenRes = await githubJson(fetchImpl, `${base}/app/installations/${installation.json.id}/access_tokens`, {
    method: "POST",
    token: jwt,
    body: { repositories: [repo], permissions: { contents: "write" } },
  });
  if (!tokenRes.ok || !tokenRes.json?.token) {
    throw formatApiError("installation token mint", tokenRes);
  }
  const token = tokenRes.json.token;

  const repoUrl = `${base}/repos/${owner}/${repo}`;
  const info = await githubJson(fetchImpl, repoUrl, { token });
  if (!info.ok) throw formatApiError("repository lookup", info);
  const defaultBranch = info.json?.default_branch;
  if (!["main", "beta"].includes(defaultBranch)) throw new Error("Unexpected development branch");
  const tip = await githubJson(fetchImpl, `${repoUrl}/git/ref/heads/${defaultBranch}`, { token });
  const sha = tip.json?.object?.sha;
  if (!tip.ok || !/^[0-9a-f]{40}$/u.test(sha ?? "")) {
    throw formatApiError("default branch lookup", tip);
  }

  const created = await githubJson(fetchImpl, `${base}/repos/${owner}/${repo}/git/refs`, {
    method: "POST",
    token,
    body: { ref: `refs/heads/${branch}`, sha },
  });
  if (created.ok) {
    return { status: "created", branch, sha };
  }

  if (created.status === 422) {
    const existing = await githubJson(fetchImpl, `${base}/repos/${owner}/${repo}/git/ref/heads/${encodeRefPath(branch)}`, { token });
    const existingSha = existing.json?.object?.sha;
    if (existing.ok && existingSha === sha) {
      return { status: "already_at_default", branch, sha };
    }
    if (existing.ok && typeof existingSha === "string") {
      throw new Error(`${branch} already exists at ${existingSha}, not at ${defaultBranch} ${sha}; choose another name`);
    }
  }

  throw formatApiError("branch creation", created);
}

export function parseArgs(argv) {
  let name = "";
  let repository = DEFAULT_REPOSITORY;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--repo" || arg === "-R") {
      repository = argv[++i] ?? "";
    } else if (arg.startsWith("--repo=")) {
      repository = arg.slice("--repo=".length);
    } else if (!arg.startsWith("-") && !name) {
      name = arg;
    } else {
      throw new Error(`unexpected argument: ${arg}`);
    }
  }
  if (!name) {
    throw new Error("usage: node scripts/new-branch.mjs <branch> [--repo owner/repo]");
  }
  return { name, repository };
}

async function runCli() {
  const { name, repository } = parseArgs(process.argv.slice(2));
  const result = await createBranchAtDefault({
    name,
    repository,
    appId: process.env.XMATRIX_BRANCH_CREATOR_APP_ID || DEFAULT_APP_ID,
    privateKeyPem: process.env.XMATRIX_BRANCH_CREATOR_PRIVATE_KEY,
  });
  if (result.status === "created") {
    console.log(`created ${result.branch} at ${result.sha}`);
  } else {
    console.log(`${result.branch} already exists at the default branch tip ${result.sha}`);
  }
  console.log(`next: git fetch origin ${result.branch} && git switch ${result.branch}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runCli().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}
