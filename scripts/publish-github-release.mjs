import { spawnSync } from "node:child_process";
import { createReadStream, statSync } from "node:fs";
import { basename } from "node:path";

import {
  pgrBuildCurlApiArgsJson,
  pgrFindMissingAssets,
  pgrIsAlreadyExists422,
  pgrIsUpdateManifestAsset,
  pgrParseCurlStatusResponseJson,
  pgrParseEnvConfigJson,
  pgrShouldRetryError,
  pgrShouldRetryStatus,
} from "./generated/scripts_bundle.js";
import { isGithubRateLimitBody } from "./github-rate-limit.mjs";
import {
  DEFAULT_STALL_SPEED_LIMIT_BYTES,
  DEFAULT_STALL_SPEED_TIME_SECONDS,
  DEFAULT_UPLOAD_TIMEOUT_MS,
  buildCurlUploadArgs,
} from "./publish-github-release-upload.mjs";
import {
  assertAnnotatedTagTargetsCommit,
  assertImmutableReleaseTransaction,
  assertImmutableTagCanBeUsed,
  assertReleaseTransactionId,
  isImmutableVersionTag,
  releaseNotesWithTransaction,
} from "./release-publication-policy.mjs";

const RETRY_ATTEMPTS = Number(process.env.GITHUB_RELEASE_RETRY_ATTEMPTS ?? "6");
const RETRY_BASE_MS = Number(process.env.GITHUB_RELEASE_RETRY_BASE_MS ?? "1500");
const RETRY_MAX_MS = Number(process.env.GITHUB_RELEASE_RETRY_MAX_MS ?? "30000");
const API_TIMEOUT_MS = Number(process.env.GITHUB_RELEASE_API_TIMEOUT_MS ?? "60000");
const UPLOAD_TIMEOUT_MS = Number(process.env.GITHUB_RELEASE_UPLOAD_TIMEOUT_MS ?? String(DEFAULT_UPLOAD_TIMEOUT_MS));
const STALL_SPEED_LIMIT_BYTES = Number(process.env.GITHUB_RELEASE_STALL_SPEED_LIMIT ?? String(DEFAULT_STALL_SPEED_LIMIT_BYTES));
const STALL_SPEED_TIME_SECONDS = Number(process.env.GITHUB_RELEASE_STALL_SPEED_TIME ?? String(DEFAULT_STALL_SPEED_TIME_SECONDS));

const envMap = Object.fromEntries(Object.entries(process.env).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)]));
const parsedCfg = JSON.parse(
  pgrParseEnvConfigJson(JSON.stringify(envMap), process.platform === "win32", isImmutableVersionTag(process.env.RELEASE_TAG ?? "")),
);
if (!parsedCfg.ok) throw new Error(parsedCfg.error);

const {
  owner, repo, tag, assetPaths, requiredAssetNames: reqAssetsArr, deleteAssetNames: delAssetsArr,
  forceTag, keepStaleAssets, draftRelease, immutableVersion, releaseTransactionId, updateMetadata, publishAfterUpload,
} = parsedCfg.value;
const token = process.env.GITHUB_TOKEN;
const expectedAssetNames = new Set(assetPaths.map((p) => basename(p)));
const requiredAssetNames = new Set(reqAssetsArr);
const deleteAssetNames = new Set(delAssetsArr);
if (immutableVersion) assertReleaseTransactionId(releaseTransactionId);

class RetryableHttpError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "RetryableHttpError";
    this.status = status;
    this.retryable = true;
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const retryDelay = (attempt) => Math.min(RETRY_MAX_MS, RETRY_BASE_MS * 2 ** (attempt - 1) + Math.floor(Math.random() * RETRY_BASE_MS));
const shouldRetryResponse = (status, text) => pgrShouldRetryStatus(status) || isGithubRateLimitBody(status, text);
const shouldRetryError = (err) => pgrShouldRetryError(
  Boolean(err?.retryable),
  String(err?.name ?? ""),
  String(err?.code ?? err?.cause?.code ?? err?.cause?.cause?.code ?? ""),
  err instanceof TypeError,
  String(err?.message ?? ""),
);

async function withRetry(label, fn) {
  let lastError;
  for (let attempt = 1; attempt <= RETRY_ATTEMPTS; attempt += 1) {
    try {
      return await fn(attempt);
    } catch (error) {
      lastError = error;
      if (attempt >= RETRY_ATTEMPTS || !shouldRetryError(error)) throw error;
      const delay = retryDelay(attempt);
      console.warn(`${label} failed on attempt ${attempt}/${RETRY_ATTEMPTS}: ${error.message}\nRetrying ${label} in ${delay}ms...`);
      await sleep(delay);
    }
  }
  throw lastError;
}

function hasCommand(command) {
  return spawnSync(command, ["--version"], { stdio: "ignore" }).status === 0;
}

function fetchTextWithCurl(url, options = {}) {
  const method = options.method ?? "GET";
  const args = JSON.parse(pgrBuildCurlApiArgsJson(
    url, method, Math.max(1, Math.ceil(API_TIMEOUT_MS / 1000)),
    JSON.stringify(options.headers ?? {}), options.body != null, options.body != null ? String(options.body) : "",
  ));
  const result = spawnSync("curl", args, { encoding: "utf8", maxBuffer: 10 * 1024 * 1024 });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    const error = new Error(`curl ${method} ${url} failed with exit code ${result.status}: ${result.stderr.trim()}`);
    error.retryable = true;
    throw error;
  }
  const parsed = JSON.parse(pgrParseCurlStatusResponseJson(result.stdout));
  if (!parsed.ok) throw new Error(`curl ${method} ${url} returned an invalid status`);
  const { status, ok, text } = parsed.value;
  return { response: { ok, status, statusText: String(status) }, text };
}

async function fetchText(url, options) {
  try {
    const response = await fetch(url, { ...options, signal: options?.signal ?? AbortSignal.timeout(API_TIMEOUT_MS) });
    return { response, text: response.status === 204 ? "" : await response.text() };
  } catch (error) {
    if ((options?.body == null || typeof options.body === "string") && hasCommand("curl") && shouldRetryError(error)) {
      console.warn(`fetch failed (${error.message}); retrying ${url} via curl`);
      return fetchTextWithCurl(url, options);
    }
    throw error;
  }
}

const apiHeaders = (extra = {}) => ({
  Accept: "application/vnd.github+json",
  Authorization: `Bearer ${token}`,
  "X-GitHub-Api-Version": "2022-11-28",
  ...extra,
});

async function github(apiPath, options = {}) {
  const method = options.method ?? "GET";
  const { response, text } = await withRetry(`${method} ${apiPath}`, async () => {
    const res = await fetchText(`https://api.github.com${apiPath}`, { ...options, headers: apiHeaders(options.headers) });
    if (!res.response.ok && shouldRetryResponse(res.response.status, res.text)) {
      throw new RetryableHttpError(`${method} ${apiPath} failed: ${res.response.status} ${res.text}`, res.response.status);
    }
    return res;
  });
  if (response.status === 204) return null;
  const body = text ? JSON.parse(text) : null;
  if (!response.ok) throw new Error(`${method} ${apiPath} failed: ${response.status} ${text}`);
  return body;
}

async function deleteExistingAssetByName(releaseId, name) {
  const rel = await github(`/repos/${owner}/${repo}/releases/${releaseId}`);
  const existing = rel.assets?.find((a) => a.name === name);
  if (!existing) return false;
  await github(`/repos/${owner}/${repo}/releases/assets/${existing.id}`, { method: "DELETE" });
  console.log(`Deleted existing ${name} before retry`);
  return true;
}

async function handleUploadResponse(releaseId, uploadName, status, body) {
  if (status >= 200 && status < 300) {
    console.log(`Uploaded ${uploadName}`);
    return JSON.parse(body);
  }
  if (pgrIsAlreadyExists422(status, body)) {
    await deleteExistingAssetByName(releaseId, uploadName);
    throw new RetryableHttpError(`Upload ${uploadName} hit an existing asset name after a partial attempt`, status);
  }
  if (shouldRetryResponse(status, body)) throw new RetryableHttpError(`Upload ${uploadName} failed: ${status} ${body}`, status);
  throw new Error(`Upload ${uploadName} failed: ${status} ${body}`);
}

async function uploadAsset(releaseId, assetPath, uploadName = basename(assetPath)) {
  const size = statSync(assetPath).size;
  console.log(`Uploading ${uploadName} (${size} bytes)`);
  const uploadUrl = `https://uploads.github.com/repos/${owner}/${repo}/releases/${releaseId}/assets?name=${encodeURIComponent(uploadName)}`;
  const canUseCurl = process.env.GITHUB_RELEASE_UPLOAD_TRANSPORT !== "fetch" && hasCommand("curl");
  return await withRetry(`Upload ${uploadName}`, async () => {
    if (canUseCurl) {
      const result = spawnSync(
        "curl",
        buildCurlUploadArgs({
          uploadUrl, assetPath, token, size,
          timeoutSeconds: Math.max(1, Math.ceil(UPLOAD_TIMEOUT_MS / 1000)),
          speedLimitBytes: STALL_SPEED_LIMIT_BYTES,
          speedTimeSeconds: STALL_SPEED_TIME_SECONDS,
        }),
        { encoding: "utf8", maxBuffer: 10 * 1024 * 1024 },
      );
      if (result.error) throw result.error;
      if (result.status !== 0) {
        const err = new Error(`curl upload failed with exit code ${result.status}${result.signal ? ` signal=${result.signal}` : ""}: ${result.stderr.trim()}`);
        err.retryable = true;
        throw err;
      }
      const parsed = JSON.parse(pgrParseCurlStatusResponseJson(result.stdout));
      if (!parsed.ok) throw new Error(`Upload ${uploadName} returned an invalid status`);
      return handleUploadResponse(releaseId, uploadName, parsed.value.status, parsed.value.text);
    }
    const { response, text } = await fetchText(uploadUrl, {
      method: "POST",
      headers: apiHeaders({ "Content-Length": String(size), "Content-Type": "application/octet-stream" }),
      body: createReadStream(assetPath),
      duplex: "half",
      signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS),
    });
    return handleUploadResponse(releaseId, uploadName, response.status, text);
  });
}

function temporaryAssetName(name) {
  const runPart = process.env.GITHUB_RUN_ID ? `run-${process.env.GITHUB_RUN_ID}` : `pid-${process.pid}`;
  const attemptPart = process.env.GITHUB_RUN_ATTEMPT ? `attempt-${process.env.GITHUB_RUN_ATTEMPT}` : Date.now().toString(36);
  return `${name}.uploading-${runPart}-${attemptPart}`;
}

async function getOptionalGitHubResource(url, description) {
  return withRetry(description, async () => {
    const res = await fetchText(url, { headers: apiHeaders() });
    if (res.response.status !== 404 && !res.response.ok && shouldRetryResponse(res.response.status, res.text)) {
      throw new RetryableHttpError(`${description} failed: ${res.response.status} ${res.text}`, res.response.status);
    }
    return res;
  });
}

async function findRelease() {
  const { response, text } = await getOptionalGitHubResource(`https://api.github.com/repos/${owner}/${repo}/releases/tags/${encodeURIComponent(tag)}`, `GET release ${tag}`);
  if (response.status === 404) {
    const releases = await github(`/repos/${owner}/${repo}/releases?per_page=100`);
    return releases.find((item) => item.tag_name === tag) ?? null;
  }
  if (!response.ok) throw new Error(`GET release ${tag} failed: ${response.status} ${text}`);
  return JSON.parse(text);
}

async function ensureTagRef(release) {
  const getRefPath = `/repos/${owner}/${repo}/git/ref/tags/${encodeURIComponent(tag)}`;
  const { response, text } = await getOptionalGitHubResource(`https://api.github.com${getRefPath}`, `GET tag ${tag}`);
  if (response.status === 404) {
    await github(`/repos/${owner}/${repo}/git/refs`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ref: `refs/tags/${tag}`, sha: process.env.GITHUB_SHA }),
    });
    console.log(`Created tag ${tag}`);
    return;
  }
  if (!response.ok) throw new Error(`GET tag ${tag} failed: ${response.status} ${text}`);
  const existingRef = JSON.parse(text);
  if (immutableVersion) {
    assertImmutableTagCanBeUsed({ release, tag, tagExists: true, transactionId: releaseTransactionId });
    if (existingRef?.object?.type === "tag") {
      const tagObjectSha = existingRef.object.sha;
      if (!/^[0-9a-f]{40}$/iu.test(tagObjectSha ?? "")) throw new Error(`Annotated tag ${tag} returned an invalid Git tag object id.`);
      const tagObject = await github(`/repos/${owner}/${repo}/git/tags/${encodeURIComponent(tagObjectSha)}`);
      assertAnnotatedTagTargetsCommit({ tag, expectedSha: process.env.GITHUB_SHA, tagObject });
      console.log(`Preserved annotated tag ${tag} at ${process.env.GITHUB_SHA}`);
      return;
    }
  }
  const retargetUnpublished = immutableVersion && (!release || release.draft === true);
  if (forceTag || retargetUnpublished) {
    await github(`/repos/${owner}/${repo}/git/refs/tags/${encodeURIComponent(tag)}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sha: process.env.GITHUB_SHA, force: true }),
    });
    console.log(retargetUnpublished && !forceTag ? `Retargeted unpublished tag ${tag} to ${process.env.GITHUB_SHA}` : `Updated tag ${tag}`);
  }
}

function assertAssetsPresent(rel, names, context = "") {
  if (names.length === 0) return;
  const missing = pgrFindMissingAssets(names, (rel.assets ?? []).map((a) => a.name));
  if (missing.length > 0) {
    throw new Error(`Release ${tag} is missing expected assets${context ? ` ${context}` : ""}: ${missing.join(", ")}`);
  }
}

let release = await findRelease();
if (immutableVersion) assertImmutableReleaseTransaction({ release, tag, transactionId: releaseTransactionId });
if (updateMetadata || forceTag) await ensureTagRef(release);

const releaseBody = {
  tag_name: tag,
  target_commitish: process.env.GITHUB_SHA,
  name: process.env.RELEASE_TITLE,
  body: immutableVersion ? releaseNotesWithTransaction(process.env.RELEASE_NOTES, releaseTransactionId) : process.env.RELEASE_NOTES,
  draft: draftRelease || publishAfterUpload,
  prerelease: process.env.RELEASE_PRERELEASE === "true",
};

if (release) {
  if (updateMetadata) {
    release = await github(`/repos/${owner}/${repo}/releases/${release.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(releaseBody) });
    console.log(`Updated release ${tag}`);
  }
} else {
  if (!updateMetadata) throw new Error(`Release not found: ${tag}`);
  release = await github(`/repos/${owner}/${repo}/releases`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(releaseBody) });
  console.log(`Created release ${tag}`);
}

for (const asset of release.assets ?? []) {
  if (deleteAssetNames.has(asset.name)) {
    await github(`/repos/${owner}/${repo}/releases/assets/${asset.id}`, { method: "DELETE" });
    console.log(`Deleted requested ${asset.name}`);
  }
}
if (deleteAssetNames.size > 0 || !release.assets) release = await github(`/repos/${owner}/${repo}/releases/${release.id}`);
const existingAssetsByName = new Map((release.assets ?? []).map((a) => [a.name, a]));

async function uploadAssets(paths) {
  const replacements = [];
  for (const assetPath of paths) {
    const name = basename(assetPath);
    const existing = existingAssetsByName.get(name);
    if (!existing) {
      await uploadAsset(release.id, assetPath, name);
      continue;
    }
    const temporaryName = temporaryAssetName(name);
    replacements.push({ existing, temporaryAsset: await uploadAsset(release.id, assetPath, temporaryName), temporaryName, name });
  }
  for (const r of replacements) {
    await github(`/repos/${owner}/${repo}/releases/assets/${r.existing.id}`, { method: "DELETE" });
    console.log(`Deleted previous ${r.name}`);
    await github(`/repos/${owner}/${repo}/releases/assets/${r.temporaryAsset.id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: r.name }),
    });
    console.log(`Renamed ${r.temporaryName} to ${r.name}`);
  }
}

const manifestAssetPaths = assetPaths.filter((p) => pgrIsUpdateManifestAsset(basename(p)));
const binaryAssetPaths = assetPaths.filter((p) => !pgrIsUpdateManifestAsset(basename(p)));
await uploadAssets(binaryAssetPaths);
assertAssetsPresent(await github(`/repos/${owner}/${repo}/releases/${release.id}`), binaryAssetPaths.map((p) => basename(p)), "before uploading the update manifest");
await uploadAssets(manifestAssetPaths);

if (!keepStaleAssets) {
  release = await github(`/repos/${owner}/${repo}/releases/${release.id}`);
  for (const asset of release.assets ?? []) {
    if (!expectedAssetNames.has(asset.name)) {
      await github(`/repos/${owner}/${repo}/releases/assets/${asset.id}`, { method: "DELETE" });
      console.log(`Deleted stale ${asset.name}`);
    }
  }
}

release = await github(`/repos/${owner}/${repo}/releases/${release.id}`);
assertAssetsPresent(release, [...expectedAssetNames]);

if (publishAfterUpload) {
  assertAssetsPresent(release, requiredAssetNames.size > 0 ? [...requiredAssetNames] : [...expectedAssetNames], "before publishing");
  release = await github(`/repos/${owner}/${repo}/releases/${release.id}`, {
    method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...releaseBody, draft: false }),
  });
  console.log(`Published release ${tag} after asset verification`);
}
