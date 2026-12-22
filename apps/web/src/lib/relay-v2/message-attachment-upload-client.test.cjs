"use strict";

const assert = require("node:assert/strict");
const cryptoModule = require("node:crypto");
const test = require("node:test");
const { ResumableSha256, SHA256_INITIAL_STATE } = require("@xmatrix/protocol");
const {
  RELAY_V2_BLOB_UPLOAD_PART_STATE_HEADER,
} = require("@xmatrix/protocol/relay-v2/message-attachment");
const {
  installTypeScriptRequire,
  loadTypeScriptModule,
} = require("../../components/dashboard/typescript-require.cjs");

let fetchImpl;
let direct = null;
let id = 0;
let requests = [];

class FakeXHR {
  constructor() {
    this.readyState = 0;
    this.sent = false;
    this.aborted = false;
    this.upload = {};
    requests.push(this);
  }
  open(method, url) {
    this.readyState = 1;
    this.method = method;
    this.url = url;
  }
  setRequestHeader(name, value) {
    (this.headers ??= {})[name] = value;
  }
  send(body) {
    this.sent = true;
    this.body = body;
    this.readyState = 2;
  }
  progress(loaded, total) {
    this.upload.onprogress?.({ lengthComputable: true, loaded, total });
  }
  finish(status = 200, body = "{}") {
    this.status = status;
    this.responseText = typeof body === "string" ? body : JSON.stringify(body);
    this.onload?.();
  }
  abort() {
    this.aborted = true;
    if (this.sent) this.onabort?.();
  }
}

installTypeScriptRequire();
const transport = loadTypeScriptModule(`${__dirname}/../query/api-client.ts`, {
  globals: {
    Error, DOMException, JSON, Math, Number, Date, Set, Object, Headers, Request,
    fetch: (...args) => fetchImpl(...args),
  },
  fallbackRequire: (spec) => require(spec.startsWith(".") ? `../query/${spec}` : spec),
});

const {
  commitMessageAttachmentRefs,
  prepareMessageAttachmentUpload,
  sha256Blob,
} = loadTypeScriptModule(`${__dirname}/message-attachment-upload-client.ts`, {
  globals: {
    Blob, Error, JSON, Response, AbortController, DOMException, ReadableStream,
    clearTimeout, setTimeout,
    XMLHttpRequest: FakeXHR,
    crypto: { randomUUID: () => `id-${++id}` },
    fetch: (...args) => fetchImpl(...args),
  },
  mocks: {
    "@noble/hashes/sha2.js": {
      sha256: {
        create() {
          const hash = cryptoModule.createHash("sha256");
          return {
            update(bytes) { hash.update(bytes); return this; },
            digest: () => new Uint8Array(hash.digest()),
          };
        },
      },
    },
    "../query/api-client": transport,
    "../query/hub-read": { directHubRequest: () => direct },
  },
  fallbackRequire: require,
});

const uploadInput = (extra = {}) => ({
  file: new Blob([new Uint8Array([1, 2, 3])]),
  token: "human-token",
  visibilityScopeId: "space:space-1",
  mimeType: "image/png",
  ...extra,
});

const attachment = {
  attachmentId: "attachment-1",
  intentId: "intent-1",
  visibilityScopeId: "space:space-1",
  objectKey: `objects/${"a".repeat(64)}`,
  contentHash: "a".repeat(64),
  encodedBytes: 3,
  mimeType: "image/png",
  name: "image.png",
};

function admittedUpload(_url, init, extra = {}) {
  const { intentId, visibilityScopeId } = JSON.parse(init.body);
  const finalPath =
    `/api/relay-v2/private-r2/uploads/${encodeURIComponent(intentId)}` +
    `/scope/${encodeURIComponent(visibilityScopeId)}`;
  return Response.json({ upload: { finalPath, ...extra } });
}

async function sentReq(index) {
  for (let i = 0; i < 50 && !requests[index]?.sent; i += 1) {
    await new Promise((r) => setTimeout(r, 0));
  }
  assert.ok(requests[index]?.sent, `request ${index} not sent`);
  return requests[index];
}

test("sha256Blob hashes incrementally and honours AbortSignal", async () => {
  const sample = new Uint8Array([1, 2, 3]);
  assert.equal(
    await sha256Blob(new Blob([sample])),
    cryptoModule.createHash("sha256").update(sample).digest("hex"),
  );
  const ctrl = new AbortController();
  ctrl.abort();
  await assert.rejects(
    sha256Blob(new Blob([sample]), undefined, ctrl.signal),
    (err) => err instanceof DOMException && err.name === "AbortError",
  );
});

test("prepareMessageAttachmentUpload covers handover, cancel, path guard, alreadyUploaded, and deadlines", async () => {
  fetchImpl = admittedUpload;
  requests = [];
  let handed = null;
  const live = prepareMessageAttachmentUpload(
    uploadInput({ onRequest: (r) => { handed = [r.readyState, Boolean(r.onabort)]; } }),
  );
  await sentReq(0);
  assert.deepEqual(handed, [1, true]);
  assert.equal(requests[0].url, "/api/xmatrix/relay-v2/private-r2/uploads/id-1/scope/space%3Aspace-1");
  requests[0].onload = null;
  requests[0].abort();
  await assert.rejects(live, /Upload cancelled/u);

  // Pre-send cancel disarms watchdog; invalid Hub path fails before XHR; alreadyUploaded skips PUT
  requests = [];
  await assert.rejects(
    prepareMessageAttachmentUpload(uploadInput({ stallDeadlineMs: 20, onRequest: () => false })),
    /cancelled/u,
  );
  await new Promise((r) => setTimeout(r, 35));
  assert.equal(requests[0].sent, false);
  assert.equal(requests[0].aborted, false);

  fetchImpl = async () => Response.json({ upload: { finalPath: "/api/relay-v2/private-r2/uploads/id-1" } });
  requests = [];
  await assert.rejects(prepareMessageAttachmentUpload(uploadInput()), /invalid path/u);
  assert.equal(requests.length, 0);

  direct = { origin: "https://hub.example", headers: { "x-xmatrix-client-component": "web" } };
  fetchImpl = async (u, init) => admittedUpload(u, init, { partBytes: 8 * 1024 * 1024, alreadyUploaded: true });
  requests = [];
  try {
    assert.equal((await prepareMessageAttachmentUpload(uploadInput())).encodedBytes, 3);
    assert.equal(requests.length, 0);
  } finally {
    direct = null;
  }

  // Stall watchdogs & control-plane/body deadlines
  fetchImpl = admittedUpload;
  requests = [];
  await assert.rejects(prepareMessageAttachmentUpload(uploadInput({ stallDeadlineMs: 20 })), /stalled/u);
  assert.equal(requests[0].aborted, true);

  requests = [];
  const slow = prepareMessageAttachmentUpload(uploadInput({ stallDeadlineMs: 60 }));
  await sentReq(0);
  for (let i = 1; i <= 3; i += 1) {
    await new Promise((r) => setTimeout(r, 15));
    requests[0].progress(i, 3);
  }
  requests[0].finish(200);
  assert.equal((await slow).encodedBytes, 3);

  const hanging = (_u, init) =>
    new Promise((_r, rej) => init.signal.addEventListener("abort", () => rej(init.signal.reason)));
  const stalledBody = (_u, init) => {
    let ctrl;
    const body = new ReadableStream({ start(c) { ctrl = c; } });
    init.signal.addEventListener("abort", () => ctrl.error(init.signal.reason));
    return Promise.resolve(new Response(body, { status: 200, headers: { "content-type": "application/json" } }));
  };
  for (const stub of [hanging, stalledBody]) {
    fetchImpl = stub;
    await assert.rejects(prepareMessageAttachmentUpload(uploadInput({ controlDeadlineMs: 20 })), /timed out/u);
    await assert.rejects(
      commitMessageAttachmentRefs({ token: "t", messageId: "m1", attachments: [attachment], controlDeadlineMs: 20 }),
      /timed out/u,
    );
  }
});

test("prepareMessageAttachmentUpload covers direct Hub fallback, multipart resume/parallel, and commit refs", async () => {
  fetchImpl = admittedUpload;
  direct = { origin: "https://hub.example", headers: { "x-xmatrix-client-component": "web" } };
  try {
    requests = [];
    let pending = prepareMessageAttachmentUpload(uploadInput());
    (await sentReq(0)).finish(200);
    await pending;
    assert.match(requests[0].url, /^https:\/\/hub\.example\/api\/relay-v2\/private-r2\/uploads\//u);

    for (const fail of [(r) => r.finish(401, { error: "Unauthorized" }), (r) => r.onerror()]) {
      requests = [];
      pending = prepareMessageAttachmentUpload(uploadInput());
      fail(await sentReq(0));
      const viaWeb = await sentReq(1);
      assert.match(viaWeb.url, /^\/api\/xmatrix\/relay-v2\/private-r2\/uploads\//u);
      viaWeb.finish(200);
      await pending;
    }

    requests = [];
    pending = prepareMessageAttachmentUpload(uploadInput());
    (await sentReq(0)).finish(403, { error: "checksum mismatch", code: "not_authorized" });
    await assert.rejects(pending, /checksum mismatch/u);
    assert.equal(requests.length, 1);
  } finally {
    direct = null;
  }

  // Sequential resume, abort during backoff, and parallel SHA-256 chain multipart
  const mockMp = (partBytes, state) => async (url, init) => {
    if (String(url).endsWith("/upload-intents")) return admittedUpload(url, init, { partBytes, ...state.intent });
    if (/\/multipart\/scope\//u.test(String(url))) return Response.json({ partBytes, complete: false, ...state.status });
    return Response.json({ disposition: "created" });
  };
  fetchImpl = mockMp(4, { status: { partCount: 3, uploadedParts: 1 } });
  requests = [];
  let pending = prepareMessageAttachmentUpload(
    uploadInput({ file: new Blob([new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])]), retryDelayMs: () => 0 }),
  );
  (await sentReq(0)).onerror();
  (await sentReq(1)).finish(200);
  (await sentReq(2)).finish(200);
  await pending;

  fetchImpl = mockMp(4, { status: { partCount: 2, uploadedParts: 0 } });
  requests = [];
  const ctrl = new AbortController();
  pending = prepareMessageAttachmentUpload(
    uploadInput({ file: new Blob([new Uint8Array([1, 2, 3, 4, 5, 6])]), signal: ctrl.signal, retryDelayMs: () => 60_000 }),
  );
  (await sentReq(0)).onerror();
  await new Promise((r) => setTimeout(r, 10));
  ctrl.abort();
  await assert.rejects(pending, (err) => err instanceof DOMException && err.name === "AbortError");

  const partBytes = 64;
  const bytes = new Uint8Array(partBytes * 3 + 12);
  for (let i = 0; i < bytes.length; i += 1) bytes[i] = (i * 17) & 0xff;
  const digest = new ResumableSha256();
  const partStates = [];
  for (let off = 0; off + partBytes < bytes.length; off += partBytes) {
    digest.update(bytes.subarray(off, off + partBytes));
    partStates.push(digest.save());
  }
  digest.update(bytes.subarray(partBytes * 3));
  const contentHash = digest.digest();

  fetchImpl = mockMp(partBytes, {
    intent: { parallelParts: true },
    status: { partCount: 4, uploadedParts: 0, uploadedPartNumbers: [2], parallelParts: true },
  });
  requests = [];
  pending = prepareMessageAttachmentUpload(
    uploadInput({ file: new Blob([bytes]), precomputedHash: { contentHash, partBytes, partStates }, retryDelayMs: () => 0 }),
  );
  await sentReq(2);
  const byPart = new Map(requests.map((r) => [Number(/\/multipart\/parts\/(\d+)\//u.exec(r.url)[1]), r]));
  assert.equal(byPart.get(1).headers[RELAY_V2_BLOB_UPLOAD_PART_STATE_HEADER], SHA256_INITIAL_STATE);
  assert.equal(byPart.get(3).headers[RELAY_V2_BLOB_UPLOAD_PART_STATE_HEADER], partStates[1]);
  for (const n of [4, 1, 3]) byPart.get(n).finish(200);
  assert.equal((await pending).contentHash, contentHash);

  // commitMessageAttachmentRefs: 503 replay with same requestId, dedupe, 403 fail-fast
  const bodies = [];
  fetchImpl = async (_u, init) => {
    bodies.push(init.body);
    return bodies.length === 1
      ? Response.json({ error: "busy", code: "authority_unavailable", retryable: true }, { status: 503 })
      : Response.json({ refId: "ref-held" });
  };
  const committed = await commitMessageAttachmentRefs({
    token: "human-token",
    messageId: "m1",
    visibilityScopeId: "channel:closed-1",
    attachments: [attachment, { ...attachment, attachmentId: "a2", intentId: "i2", name: "copy.png" }],
    retryDelayMs: () => 0,
  });
  const intent1 = bodies.filter((b) => JSON.parse(b).intentId === "intent-1");
  assert.equal(intent1.length, 2);
  assert.equal(intent1[0], intent1[1]);
  assert.equal(committed.length, 1);

  fetchImpl = async () => Response.json({ error: "denied", code: "not_authorized", retryable: false }, { status: 403 });
  await assert.rejects(
    commitMessageAttachmentRefs({ token: "t", messageId: "m1", visibilityScopeId: "channel:c", attachments: [attachment] }),
    { status: 403, code: "not_authorized" },
  );
});
