import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  buildWorkerVersionMetadata,
  createCloudflareWorkersApi,
  extractUploadedVersionId,
} from "./cloudflare-workers-api.mjs";

test("extractUploadedVersionId parses Worker Version ID from wrangler upload output", () => {
  const id = "3501810e-5a59-406b-ba73-19daa2e380c3";
  assert.equal(
    extractUploadedVersionId(`Total Upload: 17298 KiB\nWorker Version ID: ${id}\n`),
    id,
  );
  assert.equal(extractUploadedVersionId("no version printed"), null);
  assert.equal(extractUploadedVersionId("Worker Version ID: not-a-uuid"), null);
});

test("createCloudflareWorkersApi returns null when credentials are absent and talks v4 REST when present", async () => {
  assert.equal(createCloudflareWorkersApi({ accountId: "", apiToken: "tok", workerName: "xmatrix-hub" }), null);

  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, method: init.method, auth: init.headers.authorization, body: init.body ? JSON.parse(init.body) : null });
    if (url.endsWith("/deployments") && init.method === "GET") {
      return new Response(JSON.stringify({
        success: true,
        result: { deployments: [{ id: "dep-1", versions: [{ version_id: "prev-id", percentage: 100 }] }] },
      }));
    }
    if (url.endsWith("/versions") && init.method === "GET") {
      return new Response(JSON.stringify({
        success: true,
        result: { items: [{ id: "next-id", annotations: { "workers/tag": "a".repeat(40) } }] },
      }));
    }
    if (url.endsWith("/versions/next-id")) {
      return new Response(JSON.stringify({
        success: true,
        result: { id: "next-id", resources: { bindings: [{ type: "secret_text", name: "XMATRIX_SECRET_CATALOG_KEY" }] } },
      }));
    }
    if (url.endsWith("/secrets") && init.method === "GET") {
      return new Response(JSON.stringify({
        success: true,
        result: [{ name: "XMATRIX_SECRET_CATALOG_KEY", type: "secret_text" }],
      }));
    }
    if (url.endsWith("/deployments") && init.method === "POST") {
      return new Response(JSON.stringify({ success: true, result: { id: "dep-2" } }));
    }
    return new Response(JSON.stringify({
      success: false,
      errors: [{ code: 100146, message: "The requested Worker version could not be found" }],
    }), { status: 404 });
  };

  const api = createCloudflareWorkersApi({
    accountId: "acct123",
    apiToken: "cf-token",
    workerName: "xmatrix-hub",
    fetchImpl,
  });

  const current = await api.getCurrentDeployment();
  assert.deepEqual(current.versions, [{ version_id: "prev-id", percentage: 100 }]);
  assert.equal((await api.listVersions())[0].id, "next-id");
  assert.equal((await api.viewVersion("next-id")).resources.bindings[0].name, "XMATRIX_SECRET_CATALOG_KEY");
  assert.deepEqual(await api.listSecrets(), [{ name: "XMATRIX_SECRET_CATALOG_KEY", type: "secret_text" }]);

  await api.createDeployment({
    versions: [{ versionId: "next-id", percentage: 10 }, { versionId: "prev-id", percentage: 90 }],
    message: "canary test",
  });
  const post = calls.at(-1);
  assert.equal(post.method, "POST");
  assert.equal(post.auth, "Bearer cf-token");
  assert.deepEqual(post.body, {
    strategy: "percentage",
    versions: [{ version_id: "next-id", percentage: 10 }, { version_id: "prev-id", percentage: 90 }],
    annotations: { "workers/message": "canary test" },
  });

  await assert.rejects(
    () => api.viewVersion("missing-id"),
    /code: 100146/u,
  );
});

test("buildWorkerVersionMetadata preserves existing secrets and uploadVersion posts multipart modules without sourcemaps", async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "xmatrix-cf-upload-"));
  try {
    writeFileSync(path.join(dir, "index.js"), "export default { fetch() { return new Response('ok'); } };\n");
    writeFileSync(path.join(dir, "index.js.map"), "{\"version\":3}\n");
    writeFileSync(path.join(dir, "prompt.md"), "# Prompt\n");

    const config = {
      compatibility_date: "2024-12-01",
      compatibility_flags: ["nodejs_compat"],
      placement: { mode: "smart" },
      observability: { enabled: true },
      vars: { HUB_URL: "https://hub.example", XMATRIX_SENTRY_RELEASE: "xmatrix-v4.16.1-beta.421" },
      durable_objects: { bindings: [{ name: "RELAY", class_name: "Relay" }] },
      r2_buckets: [{ binding: "FILES", bucket_name: "bkt" }],
      hyperdrive: [{ binding: "DB", id: "hd-1" }],
      analytics_engine_datasets: [{ binding: "AE", dataset: "ds" }],
      send_email: [{ name: "MAIL" }],
      version_metadata: { binding: "CF_VERSION_METADATA" },
      migrations: [{ tag: "v45", new_sqlite_classes: ["Relay"] }],
    };

    const metadata = buildWorkerVersionMetadata({
      config,
      secrets: { XMATRIX_SECRET_CATALOG_KEY: "secret-val" },
      tag: "a".repeat(40),
      message: "release test",
    });
    assert.deepEqual(metadata.keep_bindings, ["secret_text", "secret_key"]);
    assert.equal("observability" in metadata, false);
    assert.equal(metadata.bindings.some((b) => b.type === "secret_text" && b.name === "XMATRIX_SECRET_CATALOG_KEY"), true);
    assert.equal(metadata.bindings.some((b) => b.type === "plain_text" && b.name === "XMATRIX_SENTRY_RELEASE"), true);

    let uploadedForm = null;
    let liveMigration = "v45";
    const api = createCloudflareWorkersApi({
      accountId: "acct123",
      apiToken: "cf-token",
      workerName: "xmatrix-hub",
      fetchImpl: async (url, init) => {
        if (url.endsWith("/workers/services/xmatrix-hub") && init.method === "GET") {
          return new Response(JSON.stringify({
            success: true,
            result: { default_environment: { script: { migration_tag: liveMigration } } },
          }));
        }
        if (url.endsWith("/versions") && init.method === "POST") {
          uploadedForm = init.body;
          return new Response(JSON.stringify({ success: true, result: { id: "ver-123" } }));
        }
        throw new Error(`unexpected request ${init.method} ${url}`);
      },
    });

    const uploaded = await api.uploadVersion({
      bundleDir: dir,
      config,
      secrets: { XMATRIX_SECRET_CATALOG_KEY: "secret-val" },
      tag: "a".repeat(40),
      message: "release test",
    });
    assert.equal(uploaded.id, "ver-123");
    assert.ok(uploadedForm instanceof FormData);
    assert.equal(uploadedForm.has("metadata"), true);
    assert.equal(uploadedForm.has("index.js"), true);
    assert.equal(uploadedForm.has("prompt.md"), true);
    assert.equal(uploadedForm.has("index.js.map"), false);

    liveMigration = "v44";
    await assert.rejects(
      () => api.uploadVersion({ bundleDir: dir, config, secrets: {}, tag: "a".repeat(40) }),
      /Durable Object migration v45 differs from live v44/u,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
