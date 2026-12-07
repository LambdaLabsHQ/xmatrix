/**
 * Minimal zero-dependency Cloudflare Workers Versions & Deployments REST client.
 *
 * Replaces repeated `pnpm exec wrangler` CLI cold-starts (~4–5s each) during
 * Hub canary deployments with direct HTTPS calls (~200ms) while preserving the
 * exact version-binding precheck, percentage split, promotion, and rollback
 * semantics. Only the single bundle/upload step stays in Wrangler.
 */

import process from "node:process";

import { argumentValue, runCliMain } from "./cli-entrypoint.mjs";

const DEFAULT_API_BASE = "https://api.cloudflare.com/client/v4";
const REQUEST_TIMEOUT_MS = 15_000;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

/** Extracts the Worker Version UUID printed by `wrangler versions upload`. */
export function extractUploadedVersionId(stdout) {
  const match = /Worker Version ID:\s*([0-9a-f-]{36})\b/iu.exec(stdout ?? "");
  return match && UUID_RE.test(match[1]) ? match[1].toLowerCase() : null;
}

function formatCloudflareErrors(payload, status) {
  const errors = Array.isArray(payload?.errors) ? payload.errors : [];
  if (errors.length === 0) return `Cloudflare API HTTP ${status}`;
  return errors
    .map((entry) => `${entry?.message ?? "error"}${entry?.code ? ` [code: ${entry.code}]` : ""}`)
    .join("; ");
}

export function createCloudflareWorkersApi({
  accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim(),
  apiToken = process.env.CLOUDFLARE_API_TOKEN?.trim(),
  workerName,
  fetchImpl = globalThis.fetch,
  baseUrl = DEFAULT_API_BASE,
  timeoutMs = REQUEST_TIMEOUT_MS,
} = {}) {
  if (!accountId || !apiToken || !workerName) return null;
  const scriptBase = `${baseUrl.replace(/\/+$/u, "")}/accounts/${encodeURIComponent(accountId)}/workers/scripts/${encodeURIComponent(workerName)}`;

  async function request(method, suffix, body = undefined) {
    const response = await fetchImpl(`${scriptBase}${suffix}`, {
      method,
      headers: {
        authorization: `Bearer ${apiToken}`,
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const text = await response.text();
    let payload = null;
    try {
      payload = text ? JSON.parse(text) : null;
    } catch {
      payload = null;
    }
    if (!response.ok || payload?.success === false) {
      const detail = formatCloudflareErrors(payload, response.status);
      const error = new Error(`Cloudflare ${method} ${suffix} failed (Response code ${response.status}): ${detail}`);
      error.status = response.status;
      error.stderr = detail;
      throw error;
    }
    return payload?.result ?? null;
  }

  return {
    async getCurrentDeployment() {
      try {
        const result = await request("GET", "/deployments");
        const list = Array.isArray(result?.deployments) ? result.deployments : [];
        return list[0] ?? null;
      } catch (error) {
        if (error?.status === 404) return null;
        throw error;
      }
    },

    async listVersions() {
      const result = await request("GET", "/versions");
      return Array.isArray(result?.items) ? result.items : [];
    },

    async viewVersion(versionId) {
      return request("GET", `/versions/${encodeURIComponent(versionId)}`);
    },

    async listSecrets() {
      const result = await request("GET", "/secrets");
      return Array.isArray(result) ? result : [];
    },

    async createDeployment({ versions, message }) {
      return request("POST", "/deployments", {
        strategy: "percentage",
        versions: versions.map(({ versionId, percentage }) => ({
          version_id: versionId,
          percentage,
        })),
        annotations: message ? { "workers/message": message } : undefined,
      });
    },
  };
}

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8");
}

async function main(argv = process.argv.slice(2)) {
  const [command, ...rest] = argv;
  if (command === "extract-version-id") {
    const id = extractUploadedVersionId(await readStdin());
    if (!id) throw new Error("No Worker Version ID found in wrangler versions upload output");
    process.stdout.write(`${id}\n`);
    return;
  }
  if (command === "list-secrets" || command === "deploy-version") {
    const workerName = argumentValue(rest, "--worker");
    const api = createCloudflareWorkersApi({ workerName });
    if (!api) throw new Error("CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN, and --worker are required");
    if (command === "list-secrets") {
      const secrets = await api.listSecrets();
      process.stdout.write(`${JSON.stringify(secrets)}\n`);
      return;
    }
    const versionId = argumentValue(rest, "--version-id");
    const message = argumentValue(rest, "--message") || undefined;
    if (!versionId) throw new Error("--version-id is required for deploy-version");
    const result = await api.createDeployment({
      versions: [{ versionId, percentage: 100 }],
      message,
    });
    process.stdout.write(`${JSON.stringify(result)}\n`);
    return;
  }
  throw new Error("Usage: cloudflare-workers-api.mjs <list-secrets|deploy-version|extract-version-id> ...");
}

runCliMain(import.meta.url, main);
