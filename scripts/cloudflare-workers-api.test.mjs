import assert from "node:assert/strict";
import test from "node:test";

import {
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
