#!/usr/bin/env node
/**
 * Zero-GitHub-API R2 readiness barrier between `hub / deploy` and `web / deploy`.
 *
 * Allows `web / deploy` to prepare its VM, checkout, install Wrangler, reverify
 * the request, and download the Web bundle in parallel with `hub / deploy`,
 * while still strictly gating Web's `wrangler deploy` on Hub's verified 100%
 * promotion (and failing immediately if Hub aborts/rolls back).
 */
import { Readable } from "node:stream";
import process from "node:process";

import { argumentValue, runCliMain } from "./cli-entrypoint.mjs";
import { NativeGetObjectCommand, NativeR2S3Client, NativeR2Upload } from "./r2-sigv4.mjs";

const SHA_RE = /^[0-9a-f]{40}$/u;
const INT_RE = /^\d+$/u;

export function hubLiveKey({ runId, attempt, sha }) {
  if (!INT_RE.test(String(runId ?? "")) || !INT_RE.test(String(attempt ?? ""))) {
    throw new Error("hub-live-signal requires numeric runId and attempt");
  }
  if (!SHA_RE.test(sha ?? "")) {
    throw new Error("hub-live-signal requires a 40-character lowercase git SHA");
  }
  return `handoffs/hub-live/${runId}/${attempt}/${sha}.json`;
}

function createR2ClientFromEnv(env = process.env) {
  const accountId = env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const accessKeyId = env.R2_RELEASE_ACCESS_KEY_ID?.trim();
  const secretAccessKey = env.R2_RELEASE_SECRET_ACCESS_KEY?.trim();
  if (!accountId || !accessKeyId || !secretAccessKey) {
    throw new Error("CLOUDFLARE_ACCOUNT_ID, R2_RELEASE_ACCESS_KEY_ID, and R2_RELEASE_SECRET_ACCESS_KEY are required");
  }
  return new NativeR2S3Client({
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    region: "auto",
    credentials: { accessKeyId, secretAccessKey },
  });
}

export async function writeHubLiveSignal({ client, bucket, runId, attempt, sha, status }) {
  if (status !== "live" && status !== "failed") {
    throw new Error(`Invalid hub-live status: ${status}`);
  }
  const key = hubLiveKey({ runId, attempt, sha });
  const body = Buffer.from(JSON.stringify({
    schemaVersion: 1,
    runId: String(runId),
    attempt: String(attempt),
    deploySha: sha,
    status,
    recordedAt: new Date().toISOString(),
  }));
  const upload = new NativeR2Upload({
    client,
    params: { Bucket: bucket, Key: key, Body: Readable.from([body]), ContentType: "application/json" },
  });
  await upload.done();
  return key;
}

async function readBodyText(body) {
  if (!body) return "";
  if (typeof body.transformToString === "function") return body.transformToString();
  const chunks = [];
  for await (const chunk of body) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString("utf8");
}

export async function waitForHubLiveSignal({
  client,
  bucket,
  runId,
  attempt,
  sha,
  timeoutMs = 10 * 60_000,
  pollMs = 1_000,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  now = () => Date.now(),
}) {
  const key = hubLiveKey({ runId, attempt, sha });
  const deadline = now() + timeoutMs;
  for (;;) {
    try {
      const response = await client.send(new NativeGetObjectCommand({ Bucket: bucket, Key: key }));
      const payload = JSON.parse(await readBodyText(response.Body));
      if (payload.runId !== String(runId) || payload.attempt !== String(attempt) || payload.deploySha !== sha) {
        throw new Error(`Hub readiness signal at ${key} does not match expected run/SHA`);
      }
      if (payload.status === "live") return payload;
      throw new Error(`Hub deploy for ${sha} reported failure; aborting Web deploy`);
    } catch (error) {
      if (error?.name !== "NoSuchKey" && error?.$metadata?.httpStatusCode !== 404) {
        throw error;
      }
    }
    if (now() >= deadline) {
      throw new Error(`Timed out waiting for Hub live signal at ${key}`);
    }
    await sleep(pollMs);
  }
}

async function main(argv = process.argv.slice(2)) {
  const [command, ...rest] = argv;
  const bucket = argumentValue(rest, "--bucket", "xmatrix-release-assets");
  const runId = argumentValue(rest, "--run-id");
  const attempt = argumentValue(rest, "--attempt");
  const sha = argumentValue(rest, "--sha");
  const client = createR2ClientFromEnv();
  if (command === "write") {
    const status = argumentValue(rest, "--status");
    const key = await writeHubLiveSignal({ client, bucket, runId, attempt, sha, status });
    console.log(`[hub-live-signal] wrote ${status} -> ${bucket}/${key}`);
    return;
  }
  if (command === "wait") {
    const timeoutSeconds = Number(argumentValue(rest, "--timeout-seconds", "600"));
    const pollMs = Number(argumentValue(rest, "--poll-ms", "1000"));
    const payload = await waitForHubLiveSignal({
      client, bucket, runId, attempt, sha, timeoutMs: timeoutSeconds * 1000, pollMs,
    });
    console.log(`[hub-live-signal] confirmed Hub live for ${payload.deploySha}`);
    return;
  }
  throw new Error("Usage: hub-live-signal.mjs write|wait --run-id <id> --attempt <n> --sha <sha> [--status live|failed]");
}

runCliMain(import.meta.url, main);
