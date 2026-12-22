import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { ControlError } from "@xmatrix/db";
import { immutableContentObjectKey, ResumableSha256, SHA256_INITIAL_STATE } from "@xmatrix/protocol";
import { RELAY_V2_BLOB_UPLOAD_PART_STATE_HEADER } from "@xmatrix/protocol/relay-v2/message-attachment";

import { bingRelay, serve } from "../../../deploy/bing-relay/server.mjs";
import {
  RELAY_RUNTIME_SINGLE_CELL_NAME,
  relayRuntimeCellNamed,
  relayRuntimeSingleCell,
} from "../src/relay-authority-locator.ts";
import { RelayPostgresChannelCoordinatorStore } from "../src/relay-postgres-channel-coordinator.ts";
import {
  completeRelayR2Multipart,
  startRelayR2Multipart,
  uploadRelayR2MultipartPart,
} from "../src/relay-r2-upload-gateway.ts";
import {
  cloudflareRelayPrivateR2UploadPort,
  handleRelayR2BlobRefCommit,
  handleRelayR2UploadIntentCreate,
  handleRelayR2UploadVerify,
} from "../src/relay-r2-upload-private-api.ts";
import {
  base64DecodeBytes,
  base64UrlDecodeBytes,
  base64UrlEncodeValue,
  sha256Sync,
} from "../src/relay-v2-primitives.ts";
import { hubTypeScriptFiles } from "./support/hub-source.mjs";
import { forAll } from "./support/property.mjs";
import { sqliteStorage } from "./support/sqlite-storage.mjs";

const PART = 128;
const SCOPE = "space:space-1";
const HASH = "ab".repeat(32);
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

function memoryBucket() {
  const objects = new Map(), uploads = new Map();
  let next = 0;
  const meta = (o) => ({ size: o.bytes.byteLength, checksumSha256: o.customMetadata["xmatrix-content-hash"], etag: o.etag, customMetadata: o.customMetadata });
  return {
    objects, uploads,
    head: async (k) => (objects.has(k) ? meta(objects.get(k)) : null),
    createMultipart: async (key, customMetadata) => { const id = `upload-${++next}`; uploads.set(id, { key, customMetadata: { ...customMetadata }, parts: new Map() }); return id; },
    async uploadPart(key, uploadId, partNumber, body, length) {
      const u = uploads.get(uploadId);
      assert.equal(u?.key, key);
      const bytes = new Uint8Array(await new Response(body).arrayBuffer());
      assert.equal(bytes.byteLength, length);
      const etag = createHash("md5").update(bytes).digest("hex");
      u.parts.set(partNumber, { etag, bytes });
      return etag;
    },
    async completeMultipart(key, uploadId, etags) {
      const u = uploads.get(uploadId);
      assert.equal(u?.key, key);
      const parts = etags.map((etag, i) => { const p = u.parts.get(i + 1); if (p?.etag !== etag) throw new Error("InvalidPart"); return p.bytes; });
      uploads.delete(uploadId);
      const obj = { bytes: Buffer.concat(parts), customMetadata: u.customMetadata, etag: `multipart-${uploadId}` };
      objects.set(key, obj);
      return meta(obj);
    },
    abortMultipart: async (_k, id) => { if (!uploads.delete(id)) throw new Error("NoSuchUpload"); },
  };
}

function makeUploader(bytes, contentHash = sha256(bytes)) {
  const intent = {
    intentId: "intent-1", visibilityScopeId: SCOPE, contentHash, checksumSha256: contentHash,
    encodedSize: bytes.byteLength, finalKey: immutableContentObjectKey(SCOPE, contentHash),
    expiresAt: Date.now() + 60_000, state: "pending", allowStaging: true,
  };
  const bucket = memoryBucket();
  const progress = {
    begin: async (uploadId, partBytes) => (intent.multipart ??= { uploadId, partBytes, etags: [], sha256State: null }),
    record: async (uploadId, partNumber, etag, sha256State, inState) => {
      assert.equal(intent.multipart.uploadId, uploadId);
      if (inState !== undefined) {
        intent.multipart = { ...intent.multipart, parts: { ...intent.multipart.parts, [String(partNumber)]: { etag, inState, outState: sha256State } } };
      } else {
        assert.equal(intent.multipart.etags.length, partNumber - 1);
        intent.multipart = { ...intent.multipart, etags: [...intent.multipart.etags, etag], sha256State };
      }
      return intent.multipart;
    },
    reset: async (id) => { if (intent.multipart?.uploadId === id) delete intent.multipart; },
  };
  const common = () => ({ now: Date.now(), visibilityScopeId: SCOPE, intent, bucket, progress });
  return {
    intent, bucket,
    start: () => startRelayR2Multipart({ ...common(), partBytes: PART }),
    part: (n, body = bytes.subarray((n - 1) * PART, n * PART), inState) => uploadRelayR2MultipartPart({
      ...common(), partNumber: n,
      request: new Request("https://hub.example/part", {
        method: "PUT", body, duplex: "half",
        headers: { "content-length": String(body.byteLength), ...(inState !== undefined ? { [RELAY_V2_BLOB_UPLOAD_PART_STATE_HEADER]: inState } : {}) },
      }),
    }),
    complete: () => completeRelayR2Multipart(common()),
  };
}

function partBoundaryStates(bytes, partBytes) {
  const digest = new ResumableSha256();
  const states = [SHA256_INITIAL_STATE];
  for (let off = 0; off + partBytes < bytes.byteLength; off += partBytes) {
    digest.update(bytes.subarray(off, off + partBytes));
    states.push(digest.save());
  }
  return states;
}

test("R2 multipart uploads support sequential/parallel SHA-256 induction, dedup, length checks, and abort on tamper", async () => {
  // 1. Sequential multipart, replay, conflict, completion, and dedup.
  const bytes = randomBytes(PART * 2 + 44);
  const u = makeUploader(bytes);
  assert.deepEqual(await u.start(), { partBytes: PART, partCount: 3, uploadedParts: 0, uploadedPartNumbers: [], parallelParts: true, complete: false });
  assert.equal((await u.part(1)).uploadedParts, 1);
  assert.equal((await u.part(1)).uploadedParts, 1);
  await assert.rejects(u.part(3), { code: "multipart_part_conflict", status: 409 });
  await assert.rejects(u.complete(), { code: "multipart_part_conflict" });
  await u.part(2);
  assert.equal(await u.bucket.head(u.intent.finalKey), null);
  await u.part(3);
  const done = await u.complete();
  assert.equal(done.disposition, "created");
  assert.deepEqual(u.bucket.objects.get(u.intent.finalKey).bytes, bytes);
  assert.equal((await u.complete()).disposition, "existing");

  // Already-stored bytes short-circuit.
  const uDup = makeUploader(bytes);
  uDup.bucket.objects.set(uDup.intent.finalKey, u.bucket.objects.get(u.intent.finalKey));
  assert.equal((await uDup.start()).complete, true);
  assert.equal(uDup.bucket.uploads.size, 0);

  // Content mismatch aborts R2 upload; wrong part lengths rejected before write.
  const bad = makeUploader(randomBytes(PART + 10), sha256(Buffer.from("other")));
  await bad.start();
  await bad.part(1);
  await assert.rejects(bad.part(2), { code: "content_mismatch", status: 409 });
  assert.equal(bad.bucket.uploads.size, 0);
  await assert.rejects(bad.complete(), { code: "multipart_required" });

  const len = makeUploader(randomBytes(PART + 10));
  await len.start();
  await assert.rejects(len.part(1, Buffer.alloc(PART - 1)), { code: "invalid_request", status: 400 });
  await assert.rejects(len.part(2, Buffer.alloc(PART)), { code: "invalid_request", status: 400 });

  // ResumableSha256 across uneven boundaries.
  const rBytes = randomBytes(64 * 41 + 17);
  for (const boundary of [0, 64, 64 * 20, 64 * 41]) {
    const first = new ResumableSha256();
    for (let o = 0; o < boundary; o += 37) first.update(rBytes.subarray(o, Math.min(boundary, o + 37)));
    const resumed = boundary === 0 ? first : new ResumableSha256({ state: first.save(), processedBytes: boundary });
    for (let o = boundary; o < rBytes.byteLength; o += 1000) resumed.update(rBytes.subarray(o, Math.min(rBytes.byteLength, o + 1000)));
    assert.equal(resumed.digest(), sha256(rBytes));
  }
  assert.equal(new ResumableSha256().digest(), sha256(Buffer.alloc(0)));

  // Parallel out-of-order upload + tampered chain failure.
  const pBytes = randomBytes(PART * 3 + 29);
  const pStates = partBoundaryStates(pBytes, PART);
  const pUp = makeUploader(pBytes);
  await pUp.start();
  assert.deepEqual((await pUp.part(4, undefined, pStates[3])).uploadedPartNumbers, [4]);
  assert.deepEqual((await pUp.part(2, undefined, pStates[1])).uploadedPartNumbers, [2, 4]);
  assert.deepEqual((await pUp.start()).uploadedPartNumbers, [2, 4]);
  await assert.rejects(pUp.complete(), { code: "multipart_part_conflict", status: 409 });
  await assert.rejects(pUp.part(1, undefined, pStates[1]), { code: "invalid_request", status: 400 });
  await pUp.part(1, undefined, pStates[0]);
  await pUp.part(3, undefined, pStates[2]);
  assert.equal((await pUp.complete()).disposition, "created");

  const tBytes = randomBytes(PART * 2 + 19);
  const tStates = partBoundaryStates(tBytes, PART);
  const tUp = makeUploader(tBytes);
  await tUp.start();
  const tampered = Buffer.from(tBytes.subarray(0, PART));
  tampered[0] ^= 0xff;
  await tUp.part(1, tampered, tStates[0]);
  await tUp.part(2, undefined, tStates[1]);
  await tUp.part(3, undefined, tStates[2]);
  await assert.rejects(tUp.complete(), { code: "content_mismatch", status: 409 });
  assert.equal(tUp.bucket.uploads.size, 0);
});

test("R2 private upload API enforces conditional putIfAbsent, scope isolation, ownerKind fences, outage 503, and dedup", async (t) => {
  const storedObject = (etag = "created-etag") => ({
    size: 3, etag, checksums: { sha256: Uint8Array.from({ length: 32 }, () => 0xab).buffer },
    customMetadata: { "xmatrix-content-hash": HASH, "xmatrix-encoded-size": "3" },
  });
  const uploadIn = { contentLength: 3, checksumSha256: HASH, customMetadata: { "xmatrix-content-hash": HASH, "xmatrix-encoded-size": "3" } };

  let heads = 0, puts = 0;
  const pCreated = cloudflareRelayPrivateR2UploadPort({ head: async () => (++heads, null), put: async (_k, _b, o) => (++puts, assert.deepEqual(o.onlyIf, { etagDoesNotMatch: "*" }), storedObject()) });
  assert.equal((await pCreated.putIfAbsent("objects/test", new Uint8Array([1, 2, 3]).buffer, uploadIn)).outcome, "created");
  assert.deepEqual([puts, heads], [1, 0]);
  const pExists = cloudflareRelayPrivateR2UploadPort({ head: async () => (++heads, storedObject("winner")), put: async () => null });
  const rExists = await pExists.putIfAbsent("objects/test", new Uint8Array([1, 2, 3]).buffer, uploadIn);
  assert.deepEqual([rExists.outcome, rExists.metadata.etag], ["exists", "winner"]);

  // Scope isolation on verify.
  const origScope = "channel-user:channel:user-one", origKey = immutableContentObjectKey(origScope, HASH);
  const verify = (scope) => handleRelayR2UploadVerify({
    principal: { kind: "user", id: "user-one" }, intentId: "intent-one",
    bucket: { head: async (k) => (k === origKey ? storedObject() : null) },
    content: { readIntent: async () => ({ intentId: "intent-one", scopeId: scope, contentHash: HASH, checksum: HASH, objectKey: immutableContentObjectKey(scope, HASH), encodedBytes: 3, expiresAt: new Date(Date.now() + 60_000).toISOString(), state: "pending", version: 1 }) },
  });
  assert.equal((await verify(origScope)).status, 200);
  for (const s of ["channel:channel", "channel-user:channel:user-two"]) await assert.rejects(verify(s), (e) => e.code === "object_not_verified");

  // Forged ownerKind / purpose rejected before touching content authority.
  const unreachable = new Proxy({}, { get: () => async () => assert.fail("unreachable") });
  for (const ownerKind of ["summon_decision", "connector_result"]) {
    await assert.rejects(handleRelayR2BlobRefCommit({
      request: new Request("https://internal/commit", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ requestId: "r", intentId: "i", refId: "ref", ownerKind, ownerId: "s", visibilityScopeId: origScope }) }),
      principal: { kind: "user", id: "user" }, now: Date.now(), bucket: {}, content: unreachable,
    }), (e) => e.code === "not_authorized");
  }
  await assert.rejects(handleRelayR2UploadIntentCreate({
    request: new Request("https://internal/intent", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ requestId: "r", intentId: "i", visibilityScopeId: origScope, contentHash: HASH, encodedSize: 3, expiresAt: Date.now() + 60_000, purpose: "summon_decision" }) }),
    principal: { kind: "user", id: "user" }, now: Date.now(), content: unreachable,
  }), (e) => e.code === "invalid_request");

  // Space-scope upload referenced into Channel; cross-channel refused.
  const commit = async (intentScope, refScope) => {
    const committed = [];
    await handleRelayR2BlobRefCommit({
      request: new Request("https://internal/commit", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ requestId: "r", intentId: "i", refId: "ref", ownerKind: "message_attachment", ownerId: "m", visibilityScopeId: refScope }) }),
      principal: { kind: "user", id: "user" }, now: Date.now(), bucket: { head: async () => storedObject() },
      content: {
        readRef: async () => { throw new ControlError("blob_ref_not_found", 404, "not found"); },
        readIntent: async () => ({ intentId: "i", scopeId: intentScope, contentHash: HASH, checksum: HASH, objectKey: immutableContentObjectKey(intentScope, HASH), encodedBytes: 3, expiresAt: new Date(Date.now() + 60_000).toISOString(), state: "pending", version: 1 }),
        commitRef: async (b) => (committed.push(b), { refId: "ref", scopeId: b.scopeId }),
      },
    });
    return committed;
  };
  assert.deepEqual((await commit("space:space", "channel:closed")).map(({ scopeId, objectKey }) => ({ scopeId, objectKey })), [{ scopeId: "channel:closed", objectKey: `objects/${HASH}` }]);
  for (const [a, b] of [["channel:closed", "space:space"], ["channel:closed", "channel:other"]]) await assert.rejects(commit(a, b), (e) => e.code === "not_authorized");

  // Outage 503 vs deterministic defect + 8 MiB part advertisement & alreadyUploaded dedup.
  t.mock.method(console, "error", () => {});
  const intentReq = (scope = SCOPE) => new Request("https://internal/intent", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ requestId: "r", intentId: "i", visibilityScopeId: scope, contentHash: HASH, encodedSize: 3, expiresAt: new Date(Date.now() + 60_000).toISOString() }) });
  await assert.rejects(handleRelayR2UploadIntentCreate({ request: intentReq(), principal: { kind: "user", id: "u" }, now: Date.now(), content: { createIntent: async () => { throw Object.assign(new Error("reset"), { code: "ECONNRESET" }); } } }), (e) => e.code === "authority_unavailable" && e.status === 503 && e.retryable);
  const defect = new Error('relation "x" does not exist');
  await assert.rejects(handleRelayR2UploadIntentCreate({ request: intentReq(), principal: { kind: "user", id: "u" }, now: Date.now(), content: { createIntent: async () => { throw defect; } } }), (e) => e === defect);

  const objectKey = immutableContentObjectKey(SCOPE, HASH);
  const mkIntent = (bucket) => handleRelayR2UploadIntentCreate({
    request: intentReq(), principal: { kind: "user", id: "u" }, bucket,
    content: { createIntent: async () => ({ intentId: "i", scopeId: SCOPE, contentHash: HASH, checksum: HASH, objectKey, encodedBytes: 3, expiresAt: new Date(Date.now() + 60_000).toISOString(), state: "pending", version: 1 }) },
  });
  const fresh = await (await mkIntent({ head: async () => null })).json();
  assert.deepEqual([fresh.upload.partBytes, fresh.upload.parallelParts, fresh.upload.alreadyUploaded], [8 * 1024 * 1024, true, false]);
  assert.equal((await (await mkIntent({ head: async () => storedObject() })).json()).upload.alreadyUploaded, true);
});

test("relay-v2 primitives (base64, base64url, sha256Sync) satisfy test vectors and deterministic property round-trips", async () => {
  const enc = new TextEncoder();
  const toHex = (b) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  for (const [input, digest] of [
    ["", "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"],
    ["abc", "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"],
    ["abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq", "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1"],
  ]) assert.equal(toHex(sha256Sync(enc.encode(input))), digest);

  const large = Uint8Array.from({ length: 160 * 1024 }, (_, i) => (i * 31) & 255);
  assert.deepEqual(base64DecodeBytes(Buffer.from(large).toString("base64")), large);
  assert.deepEqual(base64UrlDecodeBytes(base64UrlEncodeValue(large)), large);
  assert.throws(() => base64DecodeBytes("not base64!"));
  assert.throws(() => base64UrlDecodeBytes("a+b"), TypeError);
  assert.throws(() => base64UrlDecodeBytes("a"), TypeError);

  await forAll(0x52651a71, 60, (rng) => {
    const len = rng.int(0, 260);
    const bytes = Uint8Array.from({ length: len }, () => rng.int(0, 255));
    assert.deepEqual(base64DecodeBytes(Buffer.from(bytes).toString("base64")), bytes);
    assert.deepEqual(base64UrlDecodeBytes(base64UrlEncodeValue(bytes)), bytes);
    assert.equal(toHex(sha256Sync(bytes)), sha256(bytes));
  });
});

test("relay authority locator, PostgreSQL Channel coordinator store, and Bing egress relay enforce boundaries", async () => {
  // 1. Runtime locator & source boundary scan.
  const resolved = [];
  const RELAY_RUNTIME = { idFromName: (name) => ({ name }), get: (id, options) => (resolved.push({ name: id.name, ...(options ? { options } : {}) }), { stubFor: id.name }) };
  assert.deepEqual(relayRuntimeSingleCell({ RELAY_RUNTIME }), { stubFor: RELAY_RUNTIME_SINGLE_CELL_NAME });
  relayRuntimeSingleCell({ RELAY_RUNTIME, XMATRIX_RUNTIME_LOCATION_HINT: "apac" });
  relayRuntimeCellNamed({ RELAY_RUNTIME, XMATRIX_RUNTIME_LOCATION_HINT: "apac" }, "cell-v1-03");
  assert.deepEqual(resolved.slice(1), [{ name: "cell-0@apac", options: { locationHint: "apac" } }, { name: "cell-v1-03@apac", options: { locationHint: "apac" } }]);
  assert.throws(() => relayRuntimeSingleCell({ RELAY_RUNTIME, XMATRIX_RUNTIME_LOCATION_HINT: "singapore" }), /location hint/u);

  const srcRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "src");
  const offenders = [];
  for (const p of hubTypeScriptFiles(srcRoot)) {
    if (p.endsWith("/relay-authority-locator.ts")) continue;
    const src = readFileSync(p, "utf8");
    if (/RELAY_CORE\s*\.\s*(?:idFromName|get)\(|RELAY_AUTHORITY_SINGLE_AUTHORITY_NAME|relayAuthorityAuthority(?:Name)?\(|idFromName\(\s*"cell-0"\s*\)/u.test(src)) {
      offenders.push(relative(srcRoot, p));
    }
  }
  assert.deepEqual(offenders, []);

  // 2. RelayPostgresChannelCoordinatorStore reservations, earliest alarm, bounded cleanup, and drift rejection.
  const db = new DatabaseSync(":memory:");
  const alarms = [];
  let alarm = null;
  const store = new RelayPostgresChannelCoordinatorStore({
    storage: { ...sqliteStorage(db), getAlarm: async () => alarm, setAlarm: async (v) => { alarm = typeof v === "number" ? v : v.getTime(); alarms.push(alarm); } },
  });
  const r1 = await store.reserve({ channelId: "ch-1", commandId: "c-1", observedPostgresHead: 5, now: "2026-08-29T00:00:00.000Z" });
  assert.deepEqual(r1, { channelId: "ch-1", commandId: "c-1", sequence: 6, state: "reserved" });
  assert.deepEqual(await store.reserve({ channelId: "ch-1", commandId: "c-1", observedPostgresHead: 99, now: "2026-08-29T00:01:00.000Z" }), r1);
  assert.equal((await store.reserve({ channelId: "ch-1", commandId: "c-2", observedPostgresHead: 5, now: "2026-08-30T00:00:00.000Z" })).sequence, 7);
  assert.deepEqual(alarms, [Date.parse("2026-09-28T00:00:00.000Z")]);
  assert.equal(store.confirm({ channelId: "ch-1", commandId: "c-1", sequence: 6, factDigest: "a".repeat(64) }).state, "committed");
  await assert.rejects(store.reserve({ channelId: "ch-2", commandId: "c-3", observedPostgresHead: 0 }), /identity mismatch/u);
  assert.throws(() => store.confirm({ channelId: "ch-1", commandId: "c-1", sequence: 2, factDigest: "a".repeat(64) }), /reservation differs/u);

  const ins = db.prepare("INSERT INTO sequence_reservations (command_id,sequence,state,fact_digest,created_at,updated_at,expires_at) VALUES (?,?,'committed',?,?,?,?)");
  for (let i = 0; i < 600; i += 1) ins.run(`old-${i}`, i + 10, "a".repeat(64), "2026-01-01T00:00:00.000Z", "2026-01-01T00:00:00.000Z", "2026-02-01T00:00:00.000Z");
  assert.deepEqual([(await store.alarm()).deleted, (await store.alarm()).deleted, (await store.alarm()).deleted], [256, 256, 90]);

  // 3. Bing egress relay auth, forwarding, refusal, and HTTP body limit.
  const token = "relay_token_0123456789abcdef0123456789";
  const tokenSha256 = sha256(token);
  const apiKey = "0123456789abcdef0123456789abcdef";
  const method = "https://relay.test/webmaster/api.svc/json/GetUserSites?siteUrl=https%3A%2F%2Fexample.com%2F";
  const calls = [];
  const handler = bingRelay({ tokenSha256, fetch: async (u, i) => (calls.push({ url: String(u), init: i }), Response.json({ d: [] })) });
  const auth = (extra = {}) => ({ authorization: `Bearer ${token}`, "x-bing-apikey": apiKey, ...extra });
  assert.equal((await handler(new Request(method, { headers: auth() }))).status, 200);
  assert.equal(new URL(calls[0].url).searchParams.get("apikey"), apiKey);
  assert.equal((await handler(new Request(method, { headers: { authorization: `Bearer ${token}`, "x-bing-authorization": "Bearer access-abc" } }))).status, 200);
  assert.equal(calls[1].init.headers.authorization, "Bearer access-abc");
  for (const [req, status] of [
    [new Request(method, { headers: { "x-bing-apikey": apiKey } }), 401],
    [new Request("https://relay.test/other/GetUserSites", { headers: auth() }), 404],
    [new Request(method, { method: "DELETE", headers: auth() }), 404],
    [new Request(`${method}&apikey=${apiKey}`, { headers: auth() }), 400],
    [new Request(method, { headers: { ...auth(), "x-bing-authorization": "Bearer access-abc" } }), 400],
  ]) assert.equal((await handler(req)).status, status);
  assert.throws(() => bingRelay({ tokenSha256: "" }), /BING_RELAY_TOKEN_SHA256/u);

  const server = serve(handler, 0);
  await new Promise((r) => server.once("listening", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    assert.equal((await fetch(`${base}/health`)).status, 200);
    const large = await fetch(`${base}/webmaster/api.svc/json/SubmitUrlBatch`, { method: "POST", headers: auth(), body: "x".repeat(1024 * 1024 + 1) }).then((r) => r.status, () => 413);
    assert.equal(large, 413);
  } finally { server.close(); }
});
