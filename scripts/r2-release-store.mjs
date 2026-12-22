#!/usr/bin/env node
/**
 * R2 release artifact store CLI & library (thin S3/Wrangler/FS I/O shell;
 * prefix/object validation, MIME mapping, redaction, S3 config validation,
 * manifest & channel publication checks, checksums, and CLI parsing live in
 * `scripts/mbt/ci_and_gates_core`).
 */
import { spawn } from "node:child_process";
import { createReadStream, createWriteStream, existsSync } from "node:fs";
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import process from "node:process";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import { createGzip } from "node:zlib";

import { digestFile } from "./file-digests.mjs";
import {
  r2BuildChecksumsText,
  r2ContentType,
  r2FormatDownloadFailure,
  r2IsMissingObjectOutput,
  r2NormalizePrefixJson,
  r2NormalizeRelativeObjectNameJson,
  r2ParseCliArgsJson,
  r2RedactReleaseEvidence,
  r2ReleaseChannelOf,
  r2ReleasePartPrefixJson,
  r2ResolveS3ConfigJson,
  r2UploadTimeoutMs,
  r2ValidateChannelPublishJson,
  r2ValidateManifestJson,
} from "./generated/scripts_bundle.js";
import {
  NativeGetObjectCommand as GetObjectCommand,
  NativeR2S3Client as S3Client,
  NativeR2Upload as Upload,
} from "./r2-sigv4.mjs";

export const R2_RELEASE_MANIFEST = "xmatrix-r2-manifest.json";
const MANIFEST_SCHEMA_VERSION = 1;
const DEFAULT_ATTEMPTS = 3;
const DEFAULT_WRANGLER_TIMEOUT_MS = 180_000;
const LARGE_WRANGLER_TIMEOUT_MS = 600_000;
export const R2_MULTIPART_THRESHOLD_BYTES = 32 * 1024 * 1024;
export const R2_MULTIPART_PART_SIZE_BYTES = 16 * 1024 * 1024;
export const R2_MULTIPART_QUEUE_SIZE = 2;
const R2_TRANSFER_CONCURRENCY = 2;
const WRANGLER_VERSION = "4.79.0";
const LOCAL_WRANGLER_CLI = fileURLToPath(new URL("../node_modules/wrangler/bin/wrangler.js", import.meta.url));

function fail(message) {
  throw new Error(message);
}

function unwrapMbt(raw) {
  const res = JSON.parse(raw);
  if (!res.ok) fail(res.error);
  return res.value;
}

function required(value, name) {
  if (typeof value !== "string" || value.trim().length === 0) fail(`Missing ${name}`);
  return value.trim();
}

function normalizePrefix(value) {
  return unwrapMbt(r2NormalizePrefixJson(typeof value === "string" ? value : ""));
}

export function normalizeRelativeObjectName(value) {
  return unwrapMbt(r2NormalizeRelativeObjectNameJson(typeof value === "string" ? value : ""));
}

async function sha256(filePath) {
  return (await digestFile(filePath, ["sha256"])).sha256.toString("hex");
}

export async function mapWithConcurrency(items, concurrency, operation) {
  if (!Number.isSafeInteger(concurrency) || concurrency <= 0) fail(`Invalid concurrency: ${concurrency}`);
  const results = Array.from({ length: items.length });
  let nextIndex = 0;
  let failure;
  async function worker() {
    while (!failure) {
      const index = nextIndex++;
      if (index >= items.length) return;
      try {
        results[index] = await operation(items[index], index);
      } catch (error) {
        failure ??= error;
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  if (failure) throw failure;
  return results;
}

async function walkFiles(root, directory = root) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, entry.name);
    if (entry.isSymbolicLink()) fail(`Release storage refuses symlink: ${absolute}`);
    if (entry.isDirectory()) files.push(...(await walkFiles(root, absolute)));
    else if (entry.isFile()) {
      const name = normalizeRelativeObjectName(path.relative(root, absolute).split(path.sep).join("/"));
      if (name !== R2_RELEASE_MANIFEST) files.push({ name, absolute });
    }
  }
  return files.sort((a, b) => a.name.localeCompare(b.name));
}

export function wranglerInvocation(
  args,
  {
    customCommand = process.env.XMATRIX_WRANGLER_COMMAND,
    platform = process.platform,
    nodeExecutable = process.execPath,
    localWranglerCli = LOCAL_WRANGLER_CLI,
    npxCli,
    fileExists = existsSync,
  } = {},
) {
  if (customCommand) {
    return /\.[cm]?js$/iu.test(customCommand)
      ? { command: process.execPath, args: [customCommand, ...args] }
      : { command: customCommand, args };
  }
  if (localWranglerCli && fileExists(localWranglerCli)) {
    return { command: nodeExecutable, args: [localWranglerCli, ...args] };
  }
  const dirs = [path.dirname(nodeExecutable), ...(process.env.PATH || "").split(path.delimiter).filter(Boolean)];
  const candidates = npxCli
    ? [npxCli]
    : dirs.map((d) =>
        platform === "win32"
          ? path.join(d, "node_modules", "npm", "bin", "npx-cli.js")
          : path.resolve(d, "../lib/node_modules/npm/bin/npx-cli.js"),
      );
  const resolved = candidates.find((c) => npxCli || fileExists(c));
  if (!resolved) fail(`Could not locate the Node-provided npx CLI beside ${nodeExecutable}`);
  return { command: nodeExecutable, args: [resolved, "--yes", `wrangler@${WRANGLER_VERSION}`, ...args] };
}

export async function runWrangler(args, { capture = false, timeoutMs = DEFAULT_WRANGLER_TIMEOUT_MS } = {}) {
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0) fail(`Invalid Wrangler timeout: ${timeoutMs}`);
  return await new Promise((resolve) => {
    const inv = wranglerInvocation(args);
    const child = spawn(inv.command, inv.args, { env: process.env, stdio: capture ? ["ignore", "pipe", "pipe"] : "inherit", windowsHide: true });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let settled = false;
    const finish = (res) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      resolve(res);
    };
    const timeout = setTimeout(() => {
      timedOut = true;
      child.kill("SIGTERM");
      setTimeout(() => child.kill("SIGKILL"), 5_000).unref();
    }, timeoutMs);
    if (capture) {
      child.stdout.setEncoding("utf8");
      child.stderr.setEncoding("utf8");
      child.stdout.on("data", (c) => { stdout += c; });
      child.stderr.on("data", (c) => { stderr += c; });
    }
    child.on("error", (err) => finish({ code: -1, stdout, stderr: `${stderr}${err.message}` }));
    child.on("close", (code) => finish({
      code: timedOut ? -1 : (code ?? -1),
      stdout,
      stderr: timedOut ? `${stderr}Wrangler timed out after ${timeoutMs}ms` : stderr,
    }));
  });
}

async function withRetries(label, operation, attempts = DEFAULT_ATTEMPTS) {
  let last;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    last = await operation();
    if (last.code === 0) return last;
    if (attempt < attempts) await new Promise((r) => setTimeout(r, attempt * 2_000));
  }
  fail(`${label} failed after ${attempts} attempts: ${last?.stderr || last?.stdout || "unknown error"}`);
}

export function resolveR2S3Configuration(env = process.env) {
  return unwrapMbt(
    r2ResolveS3ConfigJson(
      env.CLOUDFLARE_ACCOUNT_ID ?? "",
      env.R2_RELEASE_ACCESS_KEY_ID ?? "",
      env.R2_RELEASE_SECRET_ACCESS_KEY ?? "",
    ),
  );
}

export function requireR2S3Configuration(configuration = resolveR2S3Configuration()) {
  if (!configuration) fail("Required R2 S3 upload credentials are unavailable");
  return configuration;
}

export function shouldUseR2Multipart(size, configuration = resolveR2S3Configuration()) {
  if (!Number.isSafeInteger(size) || size < 0) fail(`Invalid release object size: ${size}`);
  requireR2S3Configuration(configuration);
  return true;
}

export function uploadTimeoutMs(size) {
  const ms = typeof size === "number" ? r2UploadTimeoutMs(size) : -1;
  if (ms < 0) fail(`Invalid release object size: ${size}`);
  return ms;
}

export async function uploadObjectMultipart(
  { bucket, key, source, expected, configuration = resolveR2S3Configuration(), timeoutMs = uploadTimeoutMs(expected.size) },
  { S3ClientClass = S3Client, UploadClass = Upload, createReadStreamFunction = createReadStream } = {},
) {
  if (!configuration) fail("R2 multipart configuration is unavailable");
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0) fail(`Invalid R2 upload timeout: ${timeoutMs}`);
  const client = new S3ClientClass(configuration);
  const upload = new UploadClass({
    client,
    params: { Bucket: bucket, Key: key, Body: createReadStreamFunction(source), ContentType: r2ContentType(expected.name) },
    partSize: R2_MULTIPART_PART_SIZE_BYTES,
    queueSize: R2_MULTIPART_QUEUE_SIZE,
    leavePartsOnError: false,
  });
  let deadline;
  const timedOut = new Promise((_, reject) => {
    deadline = setTimeout(() => {
      reject(new Error(`R2 upload ${bucket}/${key} timed out after ${timeoutMs}ms`));
      Promise.resolve(upload.abort?.()).catch(() => {});
    }, timeoutMs);
  });
  const startedAt = Date.now();
  process.stderr.write(`R2 upload ${bucket}/${key} (${expected.size} bytes) started\n`);
  try {
    await Promise.race([upload.done(), timedOut]);
    process.stderr.write(`R2 upload ${bucket}/${key} finished in ${Date.now() - startedAt}ms\n`);
  } finally {
    clearTimeout(deadline);
    client.destroy?.();
  }
}

export async function uploadObject(bucket, key, source, expected, {
  configuration = resolveR2S3Configuration(),
  uploadS3 = uploadObjectMultipart,
} = {}) {
  if (shouldUseR2Multipart(expected.size, configuration)) {
    try {
      await uploadS3({ bucket, key, source, expected, configuration });
      return { code: 0, stdout: "", stderr: "" };
    } catch (error) {
      return { code: -1, stdout: "", stderr: `R2 multipart upload failed: ${error instanceof Error ? error.message : String(error)}` };
    }
  }
}

export async function downloadObjectS3(
  { bucket, key, destination, allowMissing = false, timeoutMs = DEFAULT_WRANGLER_TIMEOUT_MS, configuration = resolveR2S3Configuration() },
  { S3ClientClass = S3Client } = {},
) {
  if (!configuration) fail("Required R2 S3 download credentials are unavailable");
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0) fail(`Invalid R2 download timeout: ${timeoutMs}`);
  await mkdir(path.dirname(destination), { recursive: true });
  const client = new S3ClientClass(configuration);
  const controller = new AbortController();
  const deadline = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }), { abortSignal: controller.signal });
    if (!response.Body) fail("R2 S3 download omitted its body");
    await pipeline(response.Body, createWriteStream(destination), { signal: controller.signal });
    return true;
  } catch (error) {
    await rm(destination, { force: true });
    if (controller.signal.aborted) {
      fail(`R2 S3 download timed out after ${timeoutMs}ms: ${r2RedactReleaseEvidence(error instanceof Error ? error.message : "")}`);
    }
    if (allowMissing && error?.name === "NoSuchKey" && error?.$metadata?.httpStatusCode === 404) return false;
    throw error;
  } finally {
    clearTimeout(deadline);
    client.destroy();
  }
}

async function getObject(bucket, key, destination, { allowMissing = false, timeoutMs = DEFAULT_WRANGLER_TIMEOUT_MS, phase = "download", S3ClientClass } = {}) {
  await mkdir(path.dirname(destination), { recursive: true });
  const configuration = resolveR2S3Configuration();
  let result;
  for (let attempt = 1; attempt <= DEFAULT_ATTEMPTS; attempt += 1) {
    if (configuration) {
      try {
        return await downloadObjectS3({ bucket, key, destination, allowMissing, timeoutMs, configuration }, S3ClientClass ? { S3ClientClass } : {});
      } catch (error) {
        result = { code: -1, stdout: "", stderr: error instanceof Error ? error.message : String(error) };
      }
    } else {
      result = await runWrangler(["r2", "object", "get", `${bucket}/${key}`, "--remote", "--file", destination], { capture: true, timeoutMs });
    }
    if (result.code === 0) return true;
    await rm(destination, { force: true });
    if (!configuration && allowMissing && r2IsMissingObjectOutput(result.stdout, result.stderr)) return false;
    if (attempt < DEFAULT_ATTEMPTS) await new Promise((r) => setTimeout(r, attempt * 2_000));
  }
  fail(r2FormatDownloadFailure(phase, bucket, key, result?.stdout ?? "", result?.stderr ?? ""));
}

async function verifyDownloaded(filePath, expected, label) {
  const fileStat = await stat(filePath);
  if (fileStat.size !== expected.size) fail(`${label} size mismatch: ${fileStat.size} != ${expected.size}`);
  const digest = await sha256(filePath);
  if (digest !== expected.sha256) fail(`${label} SHA-256 mismatch: ${digest} != ${expected.sha256}`);
}

async function putObjectIdempotently(bucket, key, source, expected, uploadOptions) {
  const probeRoot = await mkdtemp(path.join(tmpdir(), "xmatrix-r2-probe-"));
  const probe = path.join(probeRoot, "object");
  try {
    const override = uploadOptions.verificationTimeoutMs;
    if (override !== undefined && (!Number.isSafeInteger(override) || override <= 0)) fail(`Invalid R2 download timeout: ${override}`);
    const timeoutMs = override ?? (expected.size >= R2_MULTIPART_THRESHOLD_BYTES ? LARGE_WRANGLER_TIMEOUT_MS : DEFAULT_WRANGLER_TIMEOUT_MS);
    const probeOpts = { allowMissing: true, timeoutMs, phase: "probe", S3ClientClass: uploadOptions.S3ClientClass };
    if (await getObject(bucket, key, probe, probeOpts)) {
      await verifyDownloaded(probe, expected, `${bucket}/${key}`);
      return;
    }
    const uploaded = await uploadObject(bucket, key, source, expected, uploadOptions);
    if (uploaded.code !== 0 && !(await getObject(bucket, key, probe, probeOpts))) {
      await withRetries(`R2 upload ${bucket}/${key}`, () => uploadObject(bucket, key, source, expected, uploadOptions));
    }
    await getObject(bucket, key, probe, { timeoutMs, phase: "readback", S3ClientClass: uploadOptions.S3ClientClass });
    await verifyDownloaded(probe, expected, `${bucket}/${key}`);
  } finally {
    await rm(probeRoot, { recursive: true, force: true });
  }
}

export async function buildManifest({ bucket, prefix, directory }) {
  const files = await mapWithConcurrency(await walkFiles(directory), R2_TRANSFER_CONCURRENCY, async (entry) => ({
    name: entry.name,
    key: `${prefix}/${entry.name}`,
    size: (await stat(entry.absolute)).size,
    sha256: await sha256(entry.absolute),
    contentType: r2ContentType(entry.name),
  }));
  if (files.length === 0) fail(`Release directory is empty: ${directory}`);
  const ch = r2ReleaseChannelOf(process.env.XMATRIX_RELEASE_TAG ?? "");
  return {
    schemaVersion: MANIFEST_SCHEMA_VERSION,
    bucket,
    prefix,
    releaseTag: process.env.XMATRIX_RELEASE_TAG || null,
    component: process.env.XMATRIX_RELEASE_COMPONENT || null,
    channel: ch || null,
    commitSha: process.env.XMATRIX_RELEASE_SHA || process.env.GITHUB_SHA || null,
    runId: process.env.GITHUB_RUN_ID || null,
    files,
  };
}

export function releasePartPrefix(prefix, part, runId, attempt) {
  return unwrapMbt(
    r2ReleasePartPrefixJson(
      typeof prefix === "string" ? prefix : "",
      typeof part === "string" ? part : "",
      String(runId ?? ""),
      String(attempt ?? ""),
    ),
  );
}

function validateManifest(manifest, bucket, prefix) {
  unwrapMbt(r2ValidateManifestJson(JSON.stringify(manifest ?? null), bucket, prefix));
  return manifest;
}

export async function uploadDirectory({ bucket, prefix, directory }, uploadOptions = {}) {
  requireR2S3Configuration(uploadOptions.configuration);
  bucket = required(bucket, "--bucket");
  prefix = normalizePrefix(prefix);
  directory = path.resolve(required(directory, "--directory"));
  const manifest = await buildManifest({ bucket, prefix, directory });
  await mapWithConcurrency(manifest.files, R2_TRANSFER_CONCURRENCY, async (file) => {
    await putObjectIdempotently(bucket, file.key, path.join(directory, ...file.name.split("/")), file, uploadOptions);
  });
  const manifestPath = path.join(directory, R2_RELEASE_MANIFEST);
  await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, { mode: 0o600 });
  const manifestEntry = { name: R2_RELEASE_MANIFEST, size: (await stat(manifestPath)).size, sha256: await sha256(manifestPath) };
  await putObjectIdempotently(bucket, `${prefix}/${R2_RELEASE_MANIFEST}`, manifestPath, manifestEntry, uploadOptions);
  process.stdout.write(`${JSON.stringify(manifest)}\n`);
  return manifest;
}

async function fetchManifest({ bucket, prefix, destination, allowMissing = false }) {
  const manifestPath = path.join(destination, R2_RELEASE_MANIFEST);
  if (!(await getObject(bucket, `${prefix}/${R2_RELEASE_MANIFEST}`, manifestPath, { allowMissing }))) return null;
  return validateManifest(JSON.parse(await readFile(manifestPath, "utf8")), bucket, prefix);
}

export async function downloadDirectory({ bucket, prefix, directory, allowMissing = false, excludeManifest = false, only }) {
  bucket = required(bucket, "--bucket");
  prefix = normalizePrefix(prefix);
  directory = path.resolve(required(directory, "--directory"));
  await rm(directory, { recursive: true, force: true });
  await mkdir(directory, { recursive: true });
  const manifest = await fetchManifest({ bucket, prefix, destination: directory, allowMissing });
  if (!manifest) {
    await rm(directory, { recursive: true, force: true });
    return null;
  }
  const files = only === undefined ? manifest.files : manifest.files.filter((f) => f.name === only);
  if (only !== undefined && files.length === 0) fail(`${bucket}/${prefix} names no file ${only}`);
  await mapWithConcurrency(files, R2_TRANSFER_CONCURRENCY, async (file) => {
    const dst = path.join(directory, ...file.name.split("/"));
    await getObject(bucket, file.key, dst, {
      timeoutMs: file.size >= R2_MULTIPART_THRESHOLD_BYTES ? LARGE_WRANGLER_TIMEOUT_MS : DEFAULT_WRANGLER_TIMEOUT_MS,
    });
    await verifyDownloaded(dst, file, `${bucket}/${file.key}`);
  });
  if (excludeManifest) await rm(path.join(directory, R2_RELEASE_MANIFEST), { force: true });
  process.stdout.write(`${JSON.stringify(manifest)}\n`);
  return manifest;
}

export async function downloadLatestAttempt({ bucket, prefix, suffix, attempt, directory, excludeManifest = false }) {
  bucket = required(bucket, "--bucket");
  prefix = normalizePrefix(prefix);
  suffix = normalizeRelativeObjectName(required(suffix, "--suffix"));
  const maximumAttempt = Number(attempt);
  if (!Number.isSafeInteger(maximumAttempt) || maximumAttempt < 1) fail(`Invalid --attempt: ${attempt}`);
  for (let cand = maximumAttempt; cand >= 1; cand -= 1) {
    const candidatePrefix = `${prefix}/${cand}/${suffix}`;
    const manifest = await downloadDirectory({ bucket, prefix: candidatePrefix, directory, allowMissing: true, excludeManifest });
    if (manifest) {
      const selected = { attempt: cand, prefix: candidatePrefix, manifest };
      process.stdout.write(`${JSON.stringify(selected)}\n`);
      return selected;
    }
  }
  fail(`No complete ${suffix} handoff exists through run attempt ${maximumAttempt} under ${prefix}`);
}

export async function uploadReleasePart(
  { bucket, prefix, part, directory, runId = process.env.GITHUB_RUN_ID, attempt = process.env.GITHUB_RUN_ATTEMPT },
  uploadOptions = {},
) {
  return uploadDirectory({ bucket, prefix: releasePartPrefix(prefix, part, runId, attempt), directory }, uploadOptions);
}

export async function sealRelease(
  { bucket, prefix, parts, checksums = false, runId = process.env.GITHUB_RUN_ID, attempt = process.env.GITHUB_RUN_ATTEMPT },
  uploadOptions = {},
) {
  requireR2S3Configuration(uploadOptions.configuration);
  bucket = required(bucket, "--bucket");
  prefix = normalizePrefix(prefix);
  const partNames = required(parts, "--parts").split(",").map((p) => p.trim()).filter(Boolean);
  if (partNames.length === 0 || new Set(partNames).size !== partNames.length) fail(`Invalid --parts: ${parts}`);
  const staging = await mkdtemp(path.join(tmpdir(), "xmatrix-r2-seal-"));
  try {
    const sealed = await fetchManifest({ bucket, prefix, destination: staging, allowMissing: true });
    if (sealed) {
      process.stdout.write(`${JSON.stringify(sealed)}\n`);
      return sealed;
    }
    const files = [];
    for (const part of partNames) {
      let found = null;
      for (let cand = Number(attempt); cand >= 1; cand -= 1) {
        const dst = path.join(staging, `${part}-${cand}`);
        await mkdir(dst, { recursive: true });
        found = await fetchManifest({ bucket, prefix: releasePartPrefix(prefix, part, runId, cand), destination: dst, allowMissing: true });
        if (found) break;
      }
      if (!found) fail(`No complete ${part} release part exists through run attempt ${Number(attempt)} under ${prefix}`);
      files.push(...found.files);
    }
    if (checksums) {
      const checksumDir = path.join(staging, "checksums");
      await mkdir(checksumDir, { recursive: true });
      await writeFile(path.join(checksumDir, "checksums.txt"), r2BuildChecksumsText(JSON.stringify(files)));
      files.push(...(await uploadReleasePart({ bucket, prefix, part: "checksums", directory: checksumDir, runId, attempt }, uploadOptions)).files);
    }
    const seen = new Set();
    for (const f of files) {
      if (seen.has(f.name)) fail(`Release ${prefix} has two parts that provide ${f.name}`);
      seen.add(f.name);
    }
    files.sort((a, b) => a.name.localeCompare(b.name));
    const ch = r2ReleaseChannelOf(process.env.XMATRIX_RELEASE_TAG ?? "");
    const manifest = validateManifest({
      schemaVersion: MANIFEST_SCHEMA_VERSION, bucket, prefix,
      releaseTag: process.env.XMATRIX_RELEASE_TAG || null,
      component: process.env.XMATRIX_RELEASE_COMPONENT || null,
      channel: ch || null,
      commitSha: process.env.XMATRIX_RELEASE_SHA || process.env.GITHUB_SHA || null,
      runId: runId || null,
      files,
    }, bucket, prefix);
    const manifestPath = path.join(staging, R2_RELEASE_MANIFEST);
    await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, { mode: 0o600 });
    await putObjectIdempotently(bucket, `${prefix}/${R2_RELEASE_MANIFEST}`, manifestPath, {
      name: R2_RELEASE_MANIFEST, size: (await stat(manifestPath)).size, sha256: await sha256(manifestPath),
    }, uploadOptions);
    process.stdout.write(`${JSON.stringify(manifest)}\n`);
    return manifest;
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}

export async function publishChannel({ bucket, component, channel, prefix }, uploadOptions = {}) {
  shouldUseR2Multipart(0, uploadOptions.configuration);
  bucket = required(bucket, "--bucket");
  component = normalizeRelativeObjectName(required(component, "--component"));
  channel = normalizeRelativeObjectName(required(channel, "--channel"));
  prefix = normalizePrefix(prefix);
  const staging = await mkdtemp(path.join(tmpdir(), "xmatrix-r2-channel-"));
  try {
    const manifest = await fetchManifest({ bucket, prefix, destination: staging });
    const channelKey = `channels/${component}/${channel}.json`;
    const currentPath = path.join(staging, "current.json");
    const hasCurrent = await getObject(bucket, channelKey, currentPath, { allowMissing: true });
    const current = hasCurrent ? JSON.parse(await readFile(currentPath, "utf8")) : null;
    unwrapMbt(
      r2ValidateChannelPublishJson(
        manifest.component ?? "",
        manifest.releaseTag ?? "",
        component,
        channel,
        Boolean(hasCurrent),
        current?.releaseTag ?? "",
      ),
    );
    const pointer = {
      schemaVersion: 1, component, channel, releaseTag: manifest.releaseTag, prefix,
      manifestKey: `${prefix}/${R2_RELEASE_MANIFEST}`, commitSha: manifest.commitSha,
      runId: manifest.runId, files: manifest.files, publishedAt: new Date().toISOString(),
    };
    const pointerPath = path.join(staging, "channel.json");
    await writeFile(pointerPath, `${JSON.stringify(pointer, null, 2)}\n`, { mode: 0o600 });
    await withRetries(`R2 channel publish ${component}/${channel}`, async () =>
      uploadObject(bucket, channelKey, pointerPath, { name: "channel.json", size: (await stat(pointerPath)).size }, uploadOptions),
    );
    process.stdout.write(`${JSON.stringify(pointer)}\n`);
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}

async function main() {
  const { command, options } = unwrapMbt(r2ParseCliArgsJson(process.argv.slice(2)));
  if (command === "upload-directory") await uploadDirectory(options);
  else if (command === "download-directory") {
    const result = await downloadDirectory(options);
    if (!result && options.allowMissing) process.stdout.write('{"exists":false}\n');
  } else if (command === "download-latest-attempt") await downloadLatestAttempt(options);
  else if (command === "upload-release-part") await uploadReleasePart(options);
  else if (command === "seal-release") await sealRelease(options);
  else if (command === "publish-channel") await publishChannel(options);
  else if (command === "gzip-file") {
    await pipeline(createReadStream(required(options.input, "--input")), createGzip({ level: 9 }), createWriteStream(required(options.output, "--output")));
  } else {
    fail("Usage: r2-release-store.mjs <upload-directory|upload-release-part|seal-release|download-directory|download-latest-attempt|publish-channel|gzip-file> --bucket <bucket> --prefix <prefix> --directory <directory>");
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
