import assert from "node:assert/strict";
import test from "node:test";
import { ControlError } from "@xmatrix/db";
import { ProviderRequestError } from "../src/connectors/http.ts";
import {
  callWithNotionRetry,
  downloadNotionHostedMedia,
  isAllowedNotionMediaUrl,
  storeNotionMigrationAttachment,
} from "../src/notion-migration-media.ts";

test("isAllowedNotionMediaUrl permits Notion/S3 HTTPS URLs and blocks SSRF/non-HTTPS targets", () => {
  assert.equal(isAllowedNotionMediaUrl("https://prod-files-secure.s3.us-west-2.amazonaws.com/abc/image.png"), true);
  assert.equal(isAllowedNotionMediaUrl("https://file.notion.so/f/s/abc/report.pdf"), true);
  assert.equal(isAllowedNotionMediaUrl("https://www.notion.so/image/foo.jpg"), true);

  assert.equal(isAllowedNotionMediaUrl("http://prod-files-secure.s3.us-west-2.amazonaws.com/abc/image.png"), false);
  assert.equal(isAllowedNotionMediaUrl("https://127.0.0.1/secret"), false);
  assert.equal(isAllowedNotionMediaUrl("https://169.254.169.254/latest/meta-data/"), false);
  assert.equal(isAllowedNotionMediaUrl("https://localhost/admin"), false);
  assert.equal(isAllowedNotionMediaUrl("https://evil.example.com/file.png"), false);
  assert.equal(isAllowedNotionMediaUrl("https://user:pass@file.notion.so/a.png"), false);
});

test("downloadNotionHostedMedia follows allowed redirects and blocks disallowed redirect targets", async () => {
  const bytes = new Uint8Array([137, 80, 78, 71]);
  const ok = await downloadNotionHostedMedia("https://file.notion.so/f/s/test.png", async (url) => {
    if (String(url) === "https://file.notion.so/f/s/test.png") {
      return new Response(null, {
        status: 302,
        headers: { location: "https://prod-files-secure.s3.us-west-2.amazonaws.com/test.png" },
      });
    }
    return new Response(bytes, { status: 200, headers: { "content-type": "image/png" } });
  });
  assert.equal(ok.mimeType, "image/png");
  assert.deepEqual(ok.bytes, bytes);

  await assert.rejects(
    () =>
      downloadNotionHostedMedia("https://file.notion.so/f/s/redirect-evil.png", async () =>
        new Response(null, { status: 302, headers: { location: "https://169.254.169.254/latest" } }),
      ),
    /disallowed host/iu,
  );
});

test("storeNotionMigrationAttachment reuses committed refs on repeat uploads without 409", async () => {
  const pngBytes = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  ]);
  const storedObjects = new Map();
  const committedRefs = new Map();
  const seenCommands = new Set();
  let createIntentCalls = 0;
  let commitRefCalls = 0;

  const bucket = {
    async put(key, value) {
      if (!storedObjects.has(key)) {
        storedObjects.set(key, new Uint8Array(value));
      }
      return null;
    },
  };
  const content = {
    async readRef({ refId }) {
      const existing = committedRefs.get(refId);
      if (!existing) throw new ControlError("blob_ref_not_found", 404, "not found");
      return existing;
    },
    async createIntent(input) {
      if (seenCommands.has(input.commandId)) throw new ControlError("command_reused", 409, "reused");
      seenCommands.add(input.commandId);
      createIntentCalls++;
      return { intentId: input.intentId, version: 1 };
    },
    async commitRef(input) {
      if (seenCommands.has(input.commandId)) throw new ControlError("command_reused", 409, "reused");
      seenCommands.add(input.commandId);
      commitRefCalls++;
      const ref = {
        refId: input.refId,
        objectKey: input.objectKey,
        checksum: input.checksum,
        encodedBytes: input.encodedBytes,
      };
      committedRefs.set(input.refId, ref);
      return ref;
    },
  };

  const env = { RELAY_PAYLOAD_BUCKET: bucket };
  const input = {
    spaceId: "11111111-1111-5111-8111-111111111111",
    pageId: "22222222-2222-5222-8222-222222222222",
    actorUserId: "user-1",
    bytes: pngBytes,
    mimeType: "image/png",
    filename: "shot.png",
    content,
  };

  const first = await storeNotionMigrationAttachment(env, input);
  const second = await storeNotionMigrationAttachment(env, input);

  assert.equal(first.url, second.url);
  assert.equal(first.inlineImage, true);
  assert.equal(createIntentCalls, 1);
  assert.equal(commitRefCalls, 1);
  assert.equal(storedObjects.size, 1);
  const [savedBytes] = [...storedObjects.values()];
  assert.deepEqual(savedBytes, pngBytes);
});

test("callWithNotionRetry retries Notion 429 honoring Retry-After and stops after ceiling", async () => {
  const slept = [];
  let calls = 0;
  const recovered = await callWithNotionRetry(
    async () => {
      calls++;
      if (calls === 1) {
        throw new ProviderRequestError(429, "rate limited", "http_status", 1_500);
      }
      return { ok: true };
    },
    async (ms) => {
      slept.push(ms);
    },
  );
  assert.deepEqual(recovered, { ok: true });
  assert.equal(calls, 2);
  assert.deepEqual(slept, [1_500]);

  const sleptPersistent = [];
  let persistentCalls = 0;
  await assert.rejects(
    () =>
      callWithNotionRetry(
        async () => {
          persistentCalls++;
          throw new ProviderRequestError(429, "still rate limited", "http_status", 200);
        },
        async (ms) => {
          sleptPersistent.push(ms);
        },
      ),
    /still rate limited/u,
  );
  assert.equal(persistentCalls, 4);
  assert.deepEqual(sleptPersistent, [200, 200, 200]);
});
