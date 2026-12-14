/**
 * Minimal zero-dependency Cloudflare Workers Versions & Deployments REST client.
 *
 * Replaces repeated `pnpm exec wrangler` CLI cold-starts (~4–5s each) during
 * Hub canary deployments with direct HTTPS calls (~200ms) while preserving the
 * exact version-binding precheck, percentage split, promotion, and rollback
 * semantics. Only the single bundle/upload step stays in Wrangler.
 */

import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";

import { argumentValue, runCliMain } from "./cli-entrypoint.mjs";

const DEFAULT_API_BASE = "https://api.cloudflare.com/client/v4";
const REQUEST_TIMEOUT_MS = 15_000;
const UPLOAD_TIMEOUT_MS = 60_000;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

function moduleContentType(fileName) {
  if (fileName.endsWith(".js") || fileName.endsWith(".mjs")) return "application/javascript+module";
  if (fileName.endsWith(".wasm")) return "application/wasm";
  if (fileName.endsWith(".md") || fileName.endsWith(".txt")) return "text/plain";
  return "application/octet-stream";
}

function collectBundleFiles(dir, prefix = "") {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectBundleFiles(full, rel));
    } else if (entry.isFile() && !entry.name.endsWith(".map")) {
      out.push({ name: rel, full });
    }
  }
  return out;
}

/** Builds the Cloudflare Workers v4 `/versions` multipart `metadata` JSON from rendered Wrangler config + secrets. */
export function buildWorkerVersionMetadata({
  config,
  secrets = {},
  tag,
  message,
  mainModule = "index.js",
}) {
  const bindings = [];
  for (const [name, value] of Object.entries(config?.vars ?? {})) {
    bindings.push({ type: "plain_text", name, text: String(value) });
  }
  for (const [name, value] of Object.entries(secrets ?? {})) {
    bindings.push({ type: "secret_text", name, text: String(value) });
  }
  for (const entry of config?.durable_objects?.bindings ?? []) {
    bindings.push({
      type: "durable_object_namespace",
      name: entry.name,
      class_name: entry.class_name,
      ...(entry.script_name ? { script_name: entry.script_name } : {}),
    });
  }
  for (const entry of config?.r2_buckets ?? []) {
    bindings.push({ type: "r2_bucket", name: entry.binding, bucket_name: entry.bucket_name });
  }
  for (const entry of config?.hyperdrive ?? []) {
    bindings.push({ type: "hyperdrive", name: entry.binding, id: entry.id });
  }
  for (const entry of config?.analytics_engine_datasets ?? []) {
    bindings.push({ type: "analytics_engine", name: entry.binding, dataset: entry.dataset });
  }
  for (const entry of config?.send_email ?? []) {
    bindings.push({
      type: "send_email",
      name: entry.name,
      ...(entry.destination_address ? { destination_address: entry.destination_address } : {}),
      ...(entry.allowed_destination_addresses ? { allowed_destination_addresses: entry.allowed_destination_addresses } : {}),
    });
  }
  for (const entry of config?.services ?? []) {
    bindings.push({
      type: "service",
      name: entry.binding,
      service: entry.service,
      ...(entry.environment ? { environment: entry.environment } : {}),
    });
  }
  if (config?.version_metadata?.binding) {
    bindings.push({ type: "version_metadata", name: config.version_metadata.binding });
  }
  const annotations = {
    ...(tag ? { "workers/tag": tag } : {}),
    ...(message ? { "workers/message": message } : {}),
  };
  return {
    main_module: mainModule,
    ...(config?.compatibility_date ? { compatibility_date: config.compatibility_date } : {}),
    ...(Array.isArray(config?.compatibility_flags) ? { compatibility_flags: config.compatibility_flags } : {}),
    ...(config?.placement ? { placement: config.placement } : {}),
    keep_bindings: ["secret_text", "secret_key"],
    bindings,
    ...(Object.keys(annotations).length ? { annotations } : {}),
  };
}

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
  const accountBase = `${baseUrl.replace(/\/+$/u, "")}/accounts/${encodeURIComponent(accountId)}`;
  const scriptBase = `${accountBase}/workers/scripts/${encodeURIComponent(workerName)}`;

  async function parseResponse(response, method, suffix) {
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

  async function requestUrl(method, url, suffix, body = undefined) {
    const response = await fetchImpl(url, {
      method,
      headers: {
        authorization: `Bearer ${apiToken}`,
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    return parseResponse(response, method, suffix);
  }

  function request(method, suffix, body = undefined) {
    return requestUrl(method, `${scriptBase}${suffix}`, suffix, body);
  }

  async function readLiveMigrationTag() {
    try {
      const service = await requestUrl("GET", `${accountBase}/workers/services/${encodeURIComponent(workerName)}`, "/workers/services");
      const tag = service?.default_environment?.script?.migration_tag;
      if (typeof tag === "string" && tag.length > 0) return tag;
    } catch {
      // Fall back to listing scripts (matches Wrangler's non-service-environment path).
    }
    const scripts = await requestUrl("GET", `${accountBase}/workers/scripts`, "/workers/scripts");
    const match = Array.isArray(scripts) ? scripts.find((entry) => entry?.id === workerName) : null;
    return typeof match?.migration_tag === "string" && match.migration_tag.length > 0 ? match.migration_tag : null;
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

    async getScriptMigrationTag() {
      return readLiveMigrationTag();
    },

    async uploadVersion({ bundleDir, config, secrets = {}, tag, message, mainModule = "index.js" }) {
      const latestMigration = Array.isArray(config?.migrations) && config.migrations.length > 0
        ? config.migrations.at(-1)?.tag
        : null;
      if (latestMigration) {
        const liveMigration = await readLiveMigrationTag();
        if (liveMigration !== latestMigration) {
          throw new Error(
            `Durable Object migration ${latestMigration} differs from live ${liveMigration ?? "none"}; falling back to full deploy`,
          );
        }
      }
      const metadata = buildWorkerVersionMetadata({ config, secrets, tag, message, mainModule });
      const files = collectBundleFiles(bundleDir);
      if (!files.some((f) => f.name === mainModule)) {
        throw new Error(`Prebuilt bundle at ${bundleDir} is missing main module ${mainModule}`);
      }
      const form = new FormData();
      form.append("metadata", JSON.stringify(metadata));
      for (const file of files) {
        const bytes = readFileSync(file.full);
        form.append(file.name, new Blob([bytes], { type: moduleContentType(file.name) }), file.name);
      }
      const response = await fetchImpl(`${scriptBase}/versions`, {
        method: "POST",
        headers: { authorization: `Bearer ${apiToken}` },
        body: form,
        signal: AbortSignal.timeout(Math.max(timeoutMs, UPLOAD_TIMEOUT_MS)),
      });
      return parseResponse(response, "POST", "/versions");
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
