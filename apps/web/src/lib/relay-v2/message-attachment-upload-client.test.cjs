const assert = require("node:assert/strict");
const cryptoModule = require("node:crypto");
const test = require("node:test");
const {
  installTypeScriptRequire,
  loadTypeScriptModule,
} = require("../../components/dashboard/typescript-require.cjs");

let fetchImpl;
/** Where the page asks the Hub straight; null asks through the Web. */
let direct = null;
let id = 0;
let requests = [];

/**
 * Models the part of XMLHttpRequest this file depends on: `abort()` before
 * `send()` does nothing at all. A spy that just records the call would hide the
 * bug where a cancelled upload was aborted while still UNSENT and went out anyway.
 */
class FakeXMLHttpRequest {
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
  /** Drive the upload progress the stall watchdog listens to. */
  progress(loaded, total) {
    this.upload.onprogress?.({ lengthComputable: true, loaded, total });
  }
  abort() {
    this.aborted = true;
    if (!this.sent) return; // UNSENT/OPENED abort is a no-op in the real thing
    this.onabort?.();
  }
}

/** The real transport, run against this file's fetch stub. */
installTypeScriptRequire();
const transport = loadTypeScriptModule(`${__dirname}/../query/api-client.ts`, {
  globals: {
    Error, DOMException, JSON, Math, Number, Date, Set, Object, Headers, Request,
    fetch: (...args) => fetchImpl(...args),
  },
  fallbackRequire: (specifier) => require(specifier.startsWith(".") ? `../query/${specifier}` : specifier),
});

const {
  commitMessageAttachmentRefs,
  prepareMessageAttachmentUpload,
  sha256Blob,
} = loadTypeScriptModule(`${__dirname}/message-attachment-upload-client.ts`, {
  globals: {
    Blob,
    Error,
    JSON,
    Response,
    XMLHttpRequest: FakeXMLHttpRequest,
    // Request deadlines are timer-driven, so the sandbox has to expose timers,
    // cancellation and the DOMException used to mark a deadline abort. Keeping
    // this whitelist explicit is what makes a new global dependency visible.
    AbortController,
    DOMException,
    ReadableStream,
    clearTimeout,
    setTimeout,
    crypto: { randomUUID: () => `id-${++id}` },
    fetch: (...args) => fetchImpl(...args),
  },
  mocks: {
    "@noble/hashes/sha2.js": {
      sha256: {
        create() {
          const hash = cryptoModule.createHash("sha256");
          return {
            update(bytes) {
              hash.update(bytes);
              return this;
            },
            digest() {
              return new Uint8Array(hash.digest());
            },
          };
        },
      },
    },
    "../query/api-client": transport,
    "../query/hub-read": { directHubRequest: () => direct },
  },
  fallbackRequire: require,
});

function uploadInput(overrides) {
  return {
    file: new Blob([new Uint8Array([1, 2, 3])]),
    token: "human-token",
    visibilityScopeId: "space:space-1",
    mimeType: "image/png",
    ...overrides,
  };
}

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

function admittedUploadResponse(_url, init, extra = {}) {
  const { intentId, visibilityScopeId } = JSON.parse(init.body);
  return Response.json({
    upload: {
      finalPath: `/api/relay-v2/private-r2/uploads/${encodeURIComponent(intentId)}` +
        `/scope/${encodeURIComponent(visibilityScopeId)}`,
      ...extra,
    },
  });
}

async function assertCommitDeadline() {
  await assert.rejects(commitMessageAttachmentRefs({
    token: "human-token", messageId: "message-1", attachments: [attachment], controlDeadlineMs: 20,
  }), /timed out/u);
}

test("attachment hashing is incremental and produces lowercase SHA-256", async () => {
  assert.equal(
    await sha256Blob(new Blob([new Uint8Array([1, 2, 3])])),
    cryptoModule.createHash("sha256").update(new Uint8Array([1, 2, 3])).digest("hex"),
  );
});

test("the request is handed over only once aborting it can do something", async () => {
  fetchImpl = admittedUploadResponse;
  requests = [];
  let stateWhenHandedOver = null;

  const pending = prepareMessageAttachmentUpload(
    uploadInput({
      onRequest: (request) => {
        stateWhenHandedOver = { readyState: request.readyState, hasAbortHandler: !!request.onabort };
      },
    })
  );
  await new Promise((resolve) => setTimeout(resolve, 0));

  assert.equal(stateWhenHandedOver.readyState, 1, "onRequest must run after open(), not on a fresh request");
  assert.equal(stateWhenHandedOver.hasAbortHandler, true, "aborting before onabort exists would reject nothing");
  assert.equal(requests[0].sent, true, "a live upload still gets sent");
  assert.equal(
    requests[0].url,
    "/api/xmatrix/relay-v2/private-r2/uploads/id-1/scope/space%3Aspace-1",
    "the body must use the scoped authority path admitted by the Hub",
  );

  requests[0].onload = null;
  requests[0].abort();
  await assert.rejects(pending, /Upload cancelled/u);
});

test("an upload cancelled before it is sent never reaches the network", async () => {
  fetchImpl = admittedUploadResponse;
  requests = [];

  await assert.rejects(
    prepareMessageAttachmentUpload(uploadInput({ onRequest: () => false })),
    /Upload cancelled/u,
  );

  assert.equal(
    requests[0].sent,
    false,
    "abort() cannot stop an unsent request, so a cancelled upload must not be sent at all"
  );
});

test("an upload rejects a Hub path that does not match its intent and visibility scope", async () => {
  fetchImpl = async () => Response.json({
    upload: { finalPath: "/api/relay-v2/private-r2/uploads/id-1" },
  });
  requests = [];

  await assert.rejects(
    prepareMessageAttachmentUpload(uploadInput()),
    /invalid path/u,
  );
  assert.equal(requests.length, 0, "an unscoped or redirected body path must never be opened");
});

test("commit creates only a verified message-owned ref, visible as the message's Channel is", async () => {
  const calls = [];
  fetchImpl = async (url, init) => {
    calls.push({ url, init });
    return Response.json({ ok: true });
  };
  // The file was uploaded to the Space; the closed Channel it is sent in sets who sees it.
  await commitMessageAttachmentRefs({
    token: "human-token",
    messageId: "message-1",
    visibilityScopeId: "channel:closed-1",
    attachments: [attachment],
  });
  assert.equal(calls[0].url, "/api/xmatrix/relay-v2/private-r2/blob-refs");
  const body = JSON.parse(calls[0].init.body);
  assert.equal(body.refId, "attachment-1");
  assert.equal(body.ownerKind, "message_attachment");
  assert.equal(body.ownerId, "message-1");
  assert.equal(body.visibilityScopeId, "channel:closed-1");
  assert.equal(/dataUrl|url|accessToken|objectKey/u.test(calls[0].init.body), false);
});

// --- request deadlines -------------------------------------------------------
// Every hop used to be unbounded, so a stalled link left the composer on
// "uploading" with no timeout at all. Each hop now fails distinguishably.

test("a body transfer that never advances fails as stalled, not as cancelled", async () => {
  fetchImpl = admittedUploadResponse;
  requests = [];
  const pending = prepareMessageAttachmentUpload(uploadInput({ stallDeadlineMs: 20 }));
  await assert.rejects(pending, /stalled/u);
  assert.equal(requests[0].aborted, true, "a stalled transfer must be aborted, not left open");
});

test("progress rearms the stall watchdog so a slow upload is not cancelled", async () => {
  fetchImpl = admittedUploadResponse;
  requests = [];
  const pending = prepareMessageAttachmentUpload(uploadInput({ stallDeadlineMs: 60 }));
  // Beat faster than the deadline for longer than the deadline, then complete.
  for (let tick = 1; tick <= 5; tick += 1) {
    await new Promise((resolve) => setTimeout(resolve, 20));
    requests[0].progress(tick, 5);
  }
  requests[0].status = 200;
  requests[0].responseText = "{}";
  requests[0].onload();
  const prepared = await pending;
  assert.equal(prepared.encodedBytes, 3);
  assert.equal(requests[0].aborted, false, "a transfer that keeps advancing must not be aborted");
});

test("an unanswered control-plane hop times out instead of hanging", async () => {
  fetchImpl = (_url, init) => new Promise((_resolve, reject) => {
    init.signal.addEventListener("abort", () => reject(init.signal.reason));
  });
  requests = [];
  await assert.rejects(
    prepareMessageAttachmentUpload(uploadInput({ controlDeadlineMs: 20 })),
    /timed out/u,
  );
  assert.equal(requests.length, 0, "the body must not be sent when the intent never came back");

  await assertCommitDeadline();
});

test("a response whose body never finishes still hits the deadline", async () => {
  // Headers arrive, so `fetch` resolves; the body then stalls. Clearing the
  // timer once `fetch` resolved would leave this hop unbounded.
  // A real Response over a stream that never closes, with the signal wired to
  // error the stream the way fetch ties a body to its abort signal. A plain
  // object with a hanging `json()` would not exercise streaming at all.
  fetchImpl = (_url, init) => {
    let controller;
    const body = new ReadableStream({ start(c) { controller = c; } });
    init.signal.addEventListener("abort", () => controller.error(init.signal.reason));
    return Promise.resolve(
      new Response(body, { status: 200, headers: { "content-type": "application/json" } }),
    );
  };
  requests = [];
  await assert.rejects(
    prepareMessageAttachmentUpload(uploadInput({ controlDeadlineMs: 20 })),
    /timed out/u,
    "the deadline must cover reading the response body, not just its headers",
  );
  assert.equal(requests.length, 0, "the body must not be sent when the intent never completed");

  await assertCommitDeadline();
});

test("progress events that do not advance loaded still count as stalled", async () => {
  fetchImpl = admittedUploadResponse;
  requests = [];
  const pending = prepareMessageAttachmentUpload(uploadInput({ stallDeadlineMs: 60 }));
  await new Promise((resolve) => setTimeout(resolve, 0));
  // Heartbeat faster than the deadline, but never move a byte.
  const beat = setInterval(() => requests[0]?.progress(7, 100), 15);
  try {
    await assert.rejects(
      pending,
      /stalled/u,
      "repeating the same loaded value must not keep the watchdog alive",
    );
  } finally {
    clearInterval(beat);
  }
});

test("a pre-send cancellation disarms the stall watchdog", async () => {
  fetchImpl = admittedUploadResponse;
  requests = [];
  // `onRequest` returning false cancels before the body is sent. The watchdog
  // is armed by then, and leaving it running would outlive the request.
  await assert.rejects(
    prepareMessageAttachmentUpload(uploadInput({
      stallDeadlineMs: 20,
      onRequest: () => false,
    })),
    /cancelled/u,
  );
  assert.equal(requests[0].sent, false, "a cancelled upload must never be sent");
  // If the watchdog were still armed it would fire here and abort a request
  // that no longer has an owner.
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(requests[0].aborted, false, "no watchdog may survive the cancellation");
});

test("a brief storage outage while committing is replayed under the same request id", async () => {
  const bodies = [];
  fetchImpl = async (_url, init) => {
    bodies.push(init.body);
    return bodies.length === 1
      ? Response.json({ error: "Attachments are briefly unavailable; try again", code: "authority_unavailable", retryable: true },
        { status: 503, headers: { "retry-after": "0.01" } })
      : Response.json({ ok: true });
  };
  await commitMessageAttachmentRefs({
    token: "human-token", messageId: "message-1", visibilityScopeId: "channel:closed-1", attachments: [attachment],
    retryDelayMs: () => 0,
  });
  assert.equal(bodies.length, 2);
  assert.equal(bodies[0], bodies[1], "a replay must carry the same requestId");
});

test("a commit adopts the owner's existing ref and keeps one slot for the same bytes", async () => {
  fetchImpl = async () => Response.json({ refId: "ref-held" });
  const committed = await commitMessageAttachmentRefs({
    token: "human-token",
    messageId: "message-1",
    visibilityScopeId: "channel:closed-1",
    attachments: [attachment, { ...attachment, attachmentId: "attachment-2", intentId: "intent-2", name: "copy.png" }],
  });
  assert.equal(committed.length, 1);
  assert.equal(committed[0].attachmentId, "ref-held");
  assert.equal(committed[0].name, "image.png");
});

test("a refused commit is not replayed", async () => {
  let calls = 0;
  fetchImpl = async () => {
    calls += 1;
    return Response.json({ error: "not allowed", code: "not_authorized", retryable: false }, { status: 403 });
  };
  await assert.rejects(commitMessageAttachmentRefs({
    token: "human-token", messageId: "message-1", visibilityScopeId: "channel:closed-1", attachments: [attachment],
  }), { status: 403, code: "not_authorized" });
  assert.equal(calls, 1);
});

/** Waits for the next upload request to be sent. */
async function sentRequest(index) {
  for (let turn = 0; turn < 50 && !requests[index]?.sent; turn += 1) await new Promise((resolve) => setTimeout(resolve, 0));
  assert.ok(requests[index]?.sent, `upload request ${index} was not sent`);
  return requests[index];
}

test("the body goes to the Hub straight, not through the Web's Worker that would hold all of it first", async () => {
  fetchImpl = admittedUploadResponse;
  requests = [];
  direct = { origin: "https://hub.example", headers: { "x-xmatrix-client-component": "web" } };
  try {
    const pending = prepareMessageAttachmentUpload(uploadInput());
    const request = await sentRequest(0);
    assert.match(request.url, /^https:\/\/hub\.example\/api\/relay-v2\/private-r2\/uploads\/id-\d+\/scope\/space%3Aspace-1$/u);
    assert.equal(request.headers.Authorization, "Bearer human-token");
    assert.equal(request.headers["x-xmatrix-client-component"], "web");
    assert.equal(request.headers["x-xmatrix-content-sha256"].length, 64);
    request.status = 200;
    request.responseText = "{}";
    request.onload();
    await pending;
    assert.equal(requests.length, 1, "an upload the Hub took is sent once");
  } finally {
    direct = null;
  }
});

for (const [refusal, answer] of [
  ["a token the Hub does not take from here", (request) => {
    request.status = 401;
    request.responseText = JSON.stringify({ error: "Unauthorized" });
    request.onload();
  }],
  ["no answer across origins", (request) => request.onerror()],
]) {
  test(`an upload goes through the Web on ${refusal}`, async () => {
    fetchImpl = admittedUploadResponse;
    requests = [];
    direct = { origin: "https://hub.example", headers: {} };
    try {
      const pending = prepareMessageAttachmentUpload(uploadInput());
      answer(await sentRequest(0));
      const viaWeb = await sentRequest(1);
      assert.match(viaWeb.url, /^\/api\/xmatrix\/relay-v2\/private-r2\/uploads\/id-\d+\/scope\/space%3Aspace-1$/u);
      viaWeb.status = 200;
      viaWeb.responseText = "{}";
      viaWeb.onload();
      await pending;
    } finally {
      direct = null;
    }
  });
}

test("an upload the Hub refuses for itself is not sent again through the Web", async () => {
  fetchImpl = admittedUploadResponse;
  requests = [];
  direct = { origin: "https://hub.example", headers: {} };
  try {
    const pending = prepareMessageAttachmentUpload(uploadInput());
    const request = await sentRequest(0);
    request.status = 403;
    request.responseText = JSON.stringify({ error: "checksum does not match intent", code: "not_authorized" });
    request.onload();
    await assert.rejects(pending, /checksum does not match intent/u);
    assert.equal(requests.length, 1);
  } finally {
    direct = null;
  }
});

test("a file larger than one request resumes in parts, sends a dropped part again, then publishes", async () => {
  const calls = [];
  fetchImpl = async (url, init) => {
    calls.push(url);
    if (url.endsWith("/upload-intents")) {
      const { intentId, visibilityScopeId } = JSON.parse(init.body);
      return Response.json({ upload: {
        finalPath: `/api/relay-v2/private-r2/uploads/${encodeURIComponent(intentId)}/scope/${encodeURIComponent(visibilityScopeId)}`,
        partBytes: 4,
      } });
    }
    // The Hub already holds part 1 from an earlier attempt.
    if (/\/multipart\/scope\//u.test(url)) return Response.json({ partBytes: 4, partCount: 3, uploadedParts: 1, complete: false });
    return Response.json({ disposition: "created" });
  };
  requests = [];
  const file = new Blob([new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])]);
  const progress = [];
  const pending = prepareMessageAttachmentUpload(uploadInput({
    file,
    onProgress: (value) => progress.push(value),
    retryDelayMs: () => 0,
  }));
  const answer = async (index, status) => {
    const request = await sentRequest(index);
    if (status === 0) return request.onerror();
    request.status = status;
    request.responseText = "{}";
    request.onload();
    return request;
  };
  const sentBody = async (request) => [...new Uint8Array(await request.body.arrayBuffer())];
  await answer(0, 0);
  const second = await answer(1, 200);
  const third = await answer(2, 200);
  await pending;
  assert.match(requests[0].url, /^\/api\/xmatrix\/relay-v2\/private-r2\/uploads\/id-\d+\/multipart\/parts\/2\/scope\/space%3Aspace-1$/u);
  assert.equal(second.url, requests[0].url, "only the dropped part is sent again");
  assert.deepEqual(await sentBody(second), [5, 6, 7, 8]);
  assert.match(third.url, /\/multipart\/parts\/3\//u);
  assert.deepEqual(await sentBody(third), [9, 10]);
  assert.equal(requests.length, 3);
  assert.match(calls.at(-1), /\/multipart\/complete\/scope\/space%3Aspace-1$/u);
  assert.equal(progress.at(-1), 100);
});

test("sha256Blob stops immediately when its AbortSignal is aborted", async () => {
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    sha256Blob(new Blob([new Uint8Array([1, 2, 3])]), undefined, controller.signal),
    (error) => error instanceof DOMException && error.name === "AbortError",
  );
});

test("prepareMessageAttachmentUpload aborts multipart retry backoff immediately when caller signal aborts", async () => {
  fetchImpl = async (url, init) => {
    if (url.endsWith("/upload-intents")) {
      return admittedUploadResponse(url, init, { partBytes: 4 });
    }
    if (/\/multipart\/scope\//u.test(url)) {
      return Response.json({ partBytes: 4, partCount: 2, uploadedParts: 0, complete: false });
    }
    return Response.json({ disposition: "created" });
  };
  requests = [];
  const controller = new AbortController();
  const file = new Blob([new Uint8Array([1, 2, 3, 4, 5, 6])]);
  const pending = prepareMessageAttachmentUpload(uploadInput({
    file,
    signal: controller.signal,
    retryDelayMs: () => 60_000,
  }));
  const first = await sentRequest(0);
  // Fail part 1 transiently so uploadInParts enters a 60s retry backoff sleep.
  first.onerror();
  await new Promise((resolve) => setTimeout(resolve, 10));
  controller.abort();
  await assert.rejects(
    pending,
    (error) => error instanceof DOMException && error.name === "AbortError",
    "aborting during retry backoff must reject immediately instead of retrying in the background",
  );
  assert.equal(requests.length, 1, "no further part request may be sent after abort");
});

test("prepareMessageAttachmentUpload skips body transfer when upload-intents reports alreadyUploaded", async () => {
  const controlUrls = [];
  direct = { origin: "https://hub.example", headers: { "x-xmatrix-client-component": "web" } };
  fetchImpl = async (url, init) => {
    controlUrls.push(String(url));
    return admittedUploadResponse(url, init, { partBytes: 8 * 1024 * 1024, alreadyUploaded: true });
  };
  requests = [];
  const progress = [];
  try {
    const prepared = await prepareMessageAttachmentUpload(uploadInput({
      onProgress: (value) => progress.push(value),
    }));
    assert.equal(requests.length, 0, "no PUT should be sent when bytes already exist in R2");
    assert.equal(progress.at(-1), 100);
    assert.equal(prepared.encodedBytes, 3);
    assert.equal(controlUrls[0], "https://hub.example/api/relay-v2/private-r2/upload-intents");
  } finally {
    direct = null;
  }
});

test("prepareMessageAttachmentUpload uploads parallel multipart parts concurrently with SHA-256 chain headers", async () => {
  const { ResumableSha256, SHA256_INITIAL_STATE } = require("@xmatrix/protocol");
  const { RELAY_V2_BLOB_UPLOAD_PART_STATE_HEADER } = require("@xmatrix/protocol/relay-v2/message-attachment");
  const partBytes = 64;
  const bytes = new Uint8Array(partBytes * 3 + 12);
  for (let i = 0; i < bytes.length; i += 1) bytes[i] = (i * 17) & 0xff;
  const digest = new ResumableSha256();
  const partStates = [];
  for (let offset = 0; offset + partBytes < bytes.length; offset += partBytes) {
    digest.update(bytes.subarray(offset, offset + partBytes));
    partStates.push(digest.save());
  }
  digest.update(bytes.subarray(partBytes * 3));
  const contentHash = digest.digest();

  fetchImpl = async (url, init) => {
    if (String(url).endsWith("/upload-intents")) {
      return admittedUploadResponse(url, init, { partBytes, parallelParts: true });
    }
    if (/\/multipart\/scope\//u.test(String(url))) {
      // Simulate part 2 already recorded on resume (sparse uploadedPartNumbers).
      return Response.json({
        partBytes,
        partCount: 4,
        uploadedParts: 0,
        uploadedPartNumbers: [2],
        parallelParts: true,
        complete: false,
      });
    }
    return Response.json({ disposition: "created" });
  };
  requests = [];
  const pending = prepareMessageAttachmentUpload(uploadInput({
    file: new Blob([bytes]),
    precomputedHash: { contentHash, partBytes, partStates },
    retryDelayMs: () => 0,
  }));

  // Parts 1, 3, and 4 should all be dispatched concurrently (part 2 skipped).
  await sentRequest(2);
  assert.equal(requests.length, 3);
  const byPart = new Map();
  for (const req of requests) {
    const match = /\/multipart\/parts\/(\d+)\//u.exec(req.url);
    assert.ok(match);
    byPart.set(Number(match[1]), req);
  }
  assert.deepEqual([...byPart.keys()].sort((a, b) => a - b), [1, 3, 4]);
  assert.equal(byPart.get(1).headers[RELAY_V2_BLOB_UPLOAD_PART_STATE_HEADER], SHA256_INITIAL_STATE);
  assert.equal(byPart.get(3).headers[RELAY_V2_BLOB_UPLOAD_PART_STATE_HEADER], partStates[1]);
  assert.equal(byPart.get(4).headers[RELAY_V2_BLOB_UPLOAD_PART_STATE_HEADER], partStates[2]);

  // Complete out of order (4, 1, 3).
  for (const num of [4, 1, 3]) {
    const req = byPart.get(num);
    req.status = 200;
    req.responseText = "{}";
    req.onload();
  }
  const result = await pending;
  assert.equal(result.contentHash, contentHash);
  assert.equal(result.encodedBytes, bytes.length);
});
