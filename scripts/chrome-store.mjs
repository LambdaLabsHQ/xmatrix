// Chrome Web Store API v2, called only by the stable Web train after its
// deployment receipt. No package dependencies run in the publishing job.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, readFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { compareSemver, parseReleaseTag, releaseChannel } from "./release-version-order.mjs";

const itemId = "kaickfjmldmlelnfijaahialjpnebnak";
const api = "https://chromewebstore.googleapis.com";

export function verifyPackage({ archive, digest, tag, version }) {
  const release = parseReleaseTag(tag);
  if (release.channel !== "stable" || release.version !== version) throw new Error("Expected the stamped stable tag");
  const bytes = readFileSync(archive);
  if (createHash("sha256").update(bytes).digest("hex") !== digest) throw new Error("Chrome archive digest mismatch");
  const manifest = JSON.parse(execFileSync("unzip", ["-p", archive, "manifest.json"], { env: { PATH: process.env.PATH } }));
  if (manifest.version !== version || manifest.version_name !== version || manifest.manifest_version !== 3 ||
      manifest.key !== undefined || manifest.update_url !== undefined ||
      manifest.host_permissions?.length !== 1 || manifest.host_permissions[0] !== "https://xmatrix-hub.xmatrix.sh/*") {
    throw new Error("Expected the production Chrome store manifest for this stable version");
  }
  return bytes;
}

function channelVersion(revision) {
  const channels = revision?.distributionChannels;
  if (channels?.length !== 1 || releaseChannel(channels[0].crxVersion) !== "stable") {
    throw new Error("Expected one unambiguous Chrome store version");
  }
  return channels[0].crxVersion;
}

// A different submission belongs to the reviewer. Never cancel, replace,
// or release it. A later stable Web train will include intervening changes.
function inspect(status, version) {
  const { publishedItemRevisionStatus: live, submittedItemRevisionStatus: pending } = status;
  if (status.takenDown || status.warned || live?.state !== "PUBLISHED") {
    throw new Error("Check Chrome store policy and listing status before submitting");
  }
  const published = channelVersion(live);
  if (published === version) return "PUBLISHED";
  if (compareSemver(published, version) > 0) return "SUPERSEDED";
  if (!pending) return "READY";
  if (pending.state !== "PENDING_REVIEW") throw new Error("Resolve the existing submission in the Chrome dashboard");
  return channelVersion(pending) === version ? "PENDING_REVIEW" : "DEFERRED";
}

export async function submitChrome({ publisher, token, version, bytes, request = fetch, wait = delay }) {
  if (!/^[a-zA-Z0-9_-]+$/u.test(publisher ?? "") || !token || releaseChannel(version) !== "stable") {
    throw new Error("Expected Chrome publisher, authorization and a stable version");
  }
  const name = `publishers/${publisher}/items/${itemId}`;
  async function call(method, body) {
    const upload = method === "upload";
    const url = `${api}${upload ? "/upload" : ""}/v2/${name}:${method}`;
    const response = await request(url, {
      method: body ? "POST" : "GET", redirect: "error", signal: AbortSignal.timeout(60_000),
      headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": upload ? "application/zip" : "application/json" } : {}) },
      body,
    });
    if (!response.ok) throw new Error(`Chrome ${method} failed (HTTP ${response.status}). Check the developer dashboard.`);
    const data = await response.json();
    if (data.name !== name || data.itemId !== itemId) throw new Error("Chrome store item mismatch");
    return data;
  }

  const current = await call("fetchStatus");
  const state = inspect(current, version);
  if (state !== "READY") return state;
  if (current.lastAsyncUploadState === "IN_PROGRESS") throw new Error("Existing Chrome upload in progress");

  const uploaded = await call("upload", bytes);
  if (uploaded.uploadState === "IN_PROGRESS") {
    // The async API exposes no draft version. The train is the sole writer,
    // so require completion here and read back the exact version after publish.
    for (let attempt = 0; attempt < 24; attempt++) {
      await wait(5000);
      const status = await call("fetchStatus");
      if (inspect(status, version) !== "READY") throw new Error("Chrome submission changed during upload");
      if (status.lastAsyncUploadState === "SUCCEEDED") break;
      if (status.lastAsyncUploadState !== "IN_PROGRESS" || attempt === 23) throw new Error("Chrome upload not confirmed");
    }
  } else if (uploaded.uploadState !== "SUCCEEDED" || uploaded.crxVersion !== version) {
    throw new Error("Chrome upload failed or returned a different version");
  }

  // No blind retry on either POST. On a lost response the next attempt
  // starts with fetchStatus, including when the store already accepted it.
  const result = await call("publish", JSON.stringify({ publishType: "DEFAULT_PUBLISH", skipReview: false, blockOnWarnings: true }));
  if (!["PENDING_REVIEW", "PUBLISHED"].includes(result.state)) throw new Error("Unexpected Chrome submission state");
  for (let attempt = 0; attempt < 6; attempt++) {
    if (attempt) await wait(3000);
    const confirmed = inspect(await call("fetchStatus"), version);
    if (confirmed === "PENDING_REVIEW" || confirmed === "PUBLISHED") return confirmed;
    if (confirmed !== "READY") break;
  }
  throw new Error("Chrome did not confirm the submitted version");
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const { version } = JSON.parse(readFileSync("version.json", "utf8"));
  const bytes = verifyPackage({ archive: process.argv[2], digest: process.env.CHROME_STORE_SHA256, tag: process.env.GITHUB_REF_NAME, version });
  const result = await submitChrome({
    publisher: process.env.CHROME_STORE_PUBLISHER_ID, token: process.env.CHROME_STORE_TOKEN, version, bytes,
  });
  const summary = `Chrome Web Store ${itemId} · ${version} · ${result} · SHA-256 ${process.env.CHROME_STORE_SHA256}`;
  console.log(summary);
  if (result === "DEFERRED") console.log("::warning::Another version is in review. The next stable Web train will try again.");
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary + "\n");
}
