import assert from "node:assert/strict";
import { test } from "node:test";
import { createXMediaCapability } from "../src/connectors/x-media.ts";
import { createXMediaActions } from "../src/connectors/actions/x-media.ts";

const account = { id: "101", username: "company", generation: "grant-1" };
const sourceRef = { messageId: "message-1", attachmentId: "video-1" };
const secret = "dedicated-test-signing-material-32-bytes";
const CHUNK = 1024 * 1024;

function fixture(options = {}) {
  const bytes = options.bytes ?? new Uint8Array(CHUNK * 2 + 13).map((_, index) => index % 251);
  const state = { allowed: true, writeAllowed: true, connected: [account], name: "video.mp4", size: bytes.length,
    mimeType: "video/mp4", hash: "a".repeat(64), r2Hash: "a".repeat(64), version: 1,
    processing: { state: "pending", check_after_secs: 2 }, providerId: "303", expires: 3600,
    errorAt: undefined, revokeAt: undefined, ...options };
  const calls = [], authorityCalls = [], writes = [], billing = [];
  const dependencies = { spaceId: "space-1", channelId: "channel-1", actorUserId: "user-1", receiptSecret: secret,
    authorizeWrite: async () => {
      writes.push("write");
      if (!state.writeAllowed) throw new Error("Channel policy revoked");
    },
    x: {
      accounts: async () => state.connected,
      reserveMedia: async maximum => {
        billing.push({ maximum, beforeCalls: calls.length });
        return async () => { billing.push({ settledAfter: calls.length }); };
      },
      async request(selected, method, path, body) {
        calls.push({ account: selected, method, path, body });
        if (path === state.errorAt) throw new TypeError("response lost after sending");
        if (path === state.revokeAt) state.allowed = false;
        if (path.endsWith("/initialize")) return { data: { id: "303", expires_after_secs: state.expires } };
        if (path.endsWith("/append")) return { data: { expires_at: 123 } };
        return { data: { id: state.providerId, expires_after_secs: state.expires,
          ...(state.processing ? { processing_info: state.processing } : {}) } };
      },
    },
    async attachmentAuthority(request) {
      authorityCalls.push(request);
      if (!state.allowed) return Response.json({ error: "attachment denied" }, { status: 403 });
      return Response.json({ channelId: request.channelId, messageId: request.messageId, visibilityScopeId: "space:space-1",
        attachment: { id: request.attachmentId, name: state.name, mimeType: state.mimeType, size: state.size, version: state.version },
        object: { checksum: state.hash, contentHash: state.hash, encodedBytes: state.size, objectKey: `objects/${state.hash}` } });
    },
    bucket: { async get() {
      return { body: new ReadableStream({ start(controller) { controller.enqueue(bytes); controller.close(); } }), size: state.size,
        customMetadata: { sha256: state.r2Hash }, checksums: {}, etag: "immutable-etag" };
    } },
  };
  const media = createXMediaCapability(dependencies);
  return { media, dependencies, state, calls, authorityCalls, writes, bytes, billing };
}

// These tests own the outbound media boundary: the provider must see only an
// approved immutable attachment, and a receipt must not move it across grants.
// Existing product-media tests own basic attachment reads; existing generic
// approval tests own consume-once scheduling, rather than repeating either here.
test("X video upload streams exact ordered chunks using the official v2 JSON protocol", async () => {
  const f = fixture();
  const prepared = await f.media.prepareUpload(account, sourceRef);
  assert.deepEqual(prepared, { ...sourceRef, sourceName: "video.mp4", sourceSize: String(f.bytes.length),
    sourceHash: "a".repeat(64), sourceVersion: "1" });
  assert.equal(f.calls.length, 0, "preparing approval cannot create provider media");
  assert.equal(f.billing.length, 0, "asking for approval never reserves credits");
  const result = await f.media.upload(account, prepared);
  assert.deepEqual(f.billing, [{ maximum: 5, beforeCalls: 0 }, { settledAfter: 5 }],
    "the entire immutable chunk bound is reserved before initialize and settled after finalize");
  assert.equal(result.mediaId, "303");
  assert.equal(result.state, "pending");
  assert.equal(result.checkAfterSeconds, 2);
  assert.deepEqual(f.calls[0], { account, method: "POST", path: "/2/media/upload/initialize",
    body: { media_type: "video/mp4", media_category: "tweet_video", total_bytes: f.bytes.length } });
  const appended = f.calls.filter(call => call.path.endsWith("/append"));
  assert.deepEqual(appended.map(call => call.body.segment_index), [0, 1, 2]);
  assert.deepEqual(appended.map(call => Buffer.from(call.body.media, "base64").length), [CHUNK, CHUNK, 13]);
  assert.deepEqual(Buffer.concat(appended.map(call => Buffer.from(call.body.media, "base64"))), Buffer.from(f.bytes));
  assert.deepEqual(f.calls.at(-1), { account, method: "POST", path: "/2/media/upload/303/finalize", body: undefined });
  assert.equal(f.writes.length, 5, "each provider mutation rechecks Channel write policy");
  assert.ok(f.authorityCalls.length >= 5, "source authority is rechecked during the upload");
  for (const call of f.authorityCalls) assert.deepEqual(call,
    { channelId: "channel-1", ...sourceRef, principal: { kind: "user", id: "user-1" } });
  assert.match(result.receipt, /^xm1\.[A-Za-z0-9_-]+\.[a-f0-9]{64}$/u);
  assert.doesNotMatch(result.receipt, /dedicated-test-signing-material/u);
  assert.ok(result.receipt.length <= 4096);
  f.state.processing = { state: "succeeded" };
  assert.equal(await f.media.ready(account, result.receipt), "303");
  assert.equal(f.calls.at(-1).path, "/2/media/upload?command=STATUS&media_id=303");
});

test("X video approval rejects changed source metadata, removed accounts, and revoked source ACL before mutation", async () => {
  for (const change of [
    state => { state.name = "replacement.mp4"; }, state => { state.version = 2; },
    state => { state.size += 1; }, state => { state.hash = state.r2Hash = "b".repeat(64); },
    state => { state.connected = [{ ...account, generation: "grant-2" }]; }, state => { state.allowed = false; },
    state => { state.r2Hash = "b".repeat(64); },
  ]) {
    const f = fixture({ bytes: new Uint8Array([1, 2, 3]) });
    const prepared = await f.media.prepareUpload(account, sourceRef);
    change(f.state);
    await assert.rejects(f.media.upload(account, prepared));
    assert.equal(f.calls.length, 0);
  }
  const f = fixture({ bytes: new Uint8Array([1]) });
  const prepared = await f.media.prepareUpload(account, sourceRef);
  f.state.writeAllowed = false;
  await assert.rejects(f.media.upload(account, prepared), /Channel policy revoked/u);
  assert.equal(f.calls.length, 0);
});

test("X video source is an explicitly scoped bounded MP4 attachment, never an arbitrary URL or path", async () => {
  for (const source of [
    { messageId: "https://evil.example/file.mp4", attachmentId: "video-1" },
    { messageId: "message-1", attachmentId: "../../secret" }, { messageId: "", attachmentId: "video-1" },
  ]) {
    const f = fixture();
    await assert.rejects(f.media.prepareUpload(account, source), /message ID and attachment ID/u);
    assert.equal(f.authorityCalls.length, 0);
    assert.equal(f.calls.length, 0);
  }
  const f = fixture();
  await f.media.prepareUpload(account, { ...sourceRef, channelId: "outside-channel" });
  assert.equal(f.authorityCalls[0].channelId, "channel-1", "untyped metadata cannot replace the server scope");
  for (const change of [ { mimeType: "image/png" }, { size: 64 * 1024 * 1024 + 1 }, { name: "x".repeat(256) } ]) {
    const bad = fixture(change);
    await assert.rejects(bad.media.prepareUpload(account, sourceRef), /MP4 or MOV Channel attachment/u);
    assert.equal(bad.calls.length, 0);
  }
  const unsigned = fixture();
  unsigned.dependencies.receiptSecret = "";
  await assert.rejects(unsigned.media.prepareUpload(account, sourceRef), /receipt security/u);
});

test("X video receipts fail closed across account generations, principals, Spaces, Channels, tampering and expiry", async t => {
  const f = fixture({ bytes: new Uint8Array([1, 2]), processing: undefined });
  const prepared = await f.media.prepareUpload(account, sourceRef);
  const { receipt } = await f.media.upload(account, prepared);
  f.calls.length = 0;
  for (const selected of [{ ...account, id: "202" }, { ...account, generation: "grant-2" }]) {
    await assert.rejects(f.media.status(selected, receipt), /different Channel or X account/u);
  }
  for (const changed of [{ spaceId: "space-2" }, { channelId: "channel-2" }, { actorUserId: "user-2" }]) {
    const other = createXMediaCapability({ ...f.dependencies, ...changed });
    await assert.rejects(other.status(account, receipt), /different Channel or X account/u);
  }
  await assert.rejects(f.media.status(account, receipt.slice(0, -1) + (receipt.endsWith("0") ? "1" : "0")), /unmodified video receipt/u);
  await assert.rejects(f.media.status(account, "303"), /unmodified video receipt/u);
  f.state.connected = [{ ...account, generation: "grant-2" }];
  await assert.rejects(f.media.status(account, receipt), /approved X account changed/u);
  f.state.connected = [account];
  f.state.allowed = false;
  await assert.rejects(f.media.status(account, receipt), /not available/u);
  f.state.allowed = true;
  const future = Date.now() + 3600_001;
  t.mock.method(Date, "now", () => future);
  await assert.rejects(f.media.status(account, receipt), /expired/u);
  assert.equal(f.calls.length, 0, "invalid references must never cause a provider status request");
});

test("X video ready checks live provider processing once and never treats pending, failed or mismatched media as attachable", async () => {
  const f = fixture({ bytes: new Uint8Array([1]) });
  const { receipt } = await f.media.upload(account, await f.media.prepareUpload(account, sourceRef));
  for (const [processing, reason] of [
    [{ state: "pending", check_after_secs: 2 }, /still processing.*after 2 seconds/u],
    [{ state: "in_progress" }, /still processing/u], [{ state: "failed" }, /processing failed/u],
    [{ state: "invented" }, /valid video processing state/u], [{ state: "pending", check_after_secs: -1 }, /valid video processing state/u],
  ]) {
    f.state.processing = processing;
    const before = f.calls.length;
    await assert.rejects(f.media.ready(account, receipt), reason);
    assert.equal(f.calls.length, before + 1, "status checks do not start an unbounded polling loop");
  }
  f.state.processing = { state: "succeeded" };
  f.state.providerId = "404";
  await assert.rejects(f.media.ready(account, receipt), /different or invalid media ID/u);
});

test("X video upload never retries an uncertain mutation, stops after mid-upload revocation, and refuses storage truncation", async () => {
  const uncertain = fixture({ errorAt: "/2/media/upload/303/append" });
  await assert.rejects(uncertain.media.upload(account, await uncertain.media.prepareUpload(account, sourceRef)), /response lost/u);
  assert.equal(uncertain.calls.filter(call => call.path.endsWith("/append")).length, 1);
  assert.ok(!uncertain.calls.some(call => call.path.endsWith("/finalize")));
  const revoked = fixture({ revokeAt: "/2/media/upload/303/append" });
  await assert.rejects(revoked.media.upload(account, await revoked.media.prepareUpload(account, sourceRef)), /not available/u);
  assert.equal(revoked.calls.filter(call => call.path.endsWith("/append")).length, 1);
  assert.ok(!revoked.calls.some(call => call.path.endsWith("/finalize")));
  for (const size of [1, 3]) {
    const corrupt = fixture({ bytes: new Uint8Array([1, 2]), size });
    const prepared = await corrupt.media.prepareUpload(account, sourceRef);
    await assert.rejects(corrupt.media.upload(account, prepared), /size failed immutable storage verification/u);
    assert.ok(!corrupt.calls.some(call => call.path.endsWith("/finalize")));
  }
});

test("X video deadline stops after the first slow segment without sending another segment or finalizing", async t => {
  let now = Date.now();
  const clock = t.mock.method(Date, "now", () => now);
  try {
    const f = fixture();
    const request = f.dependencies.x.request;
    f.dependencies.x.request = async (...args) => {
      const response = await request(...args);
      if (args[2].endsWith("/append")) now += 120_001;
      return response;
    };
    const prepared = await f.media.prepareUpload(account, sourceRef);
    await assert.rejects(f.media.upload(account, prepared), error => error.status === 504 && /upload timed out/u.test(error.message));
    assert.deepEqual(f.calls.map(call => call.path), ["/2/media/upload/initialize", "/2/media/upload/303/append"],
      "the upload deadline is shorter than the still-valid one-hour media receipt");
  } finally { clock.mock.restore(); }
});

test("X media command parsers reject unscoped sources and raw media IDs", () => {
  const actions = createXMediaActions({});
  for (const target of ["*", "company", "@company/path"]) {
    assert.equal(typeof actions.upload_video.parse({ target, text: "message-1/video-1" }), "string");
  }
  for (const text of ["https://example.com/video.mp4", "/home/user/video.mp4", "message/video/extra", "message/video extra"]) {
    assert.equal(typeof actions.upload_video.parse({ target: "@company", text }), "string");
  }
  assert.deepEqual(actions.upload_video.parse({ target: "@company", text: "message-1/video-1" }),
    { account: "@company", messageId: "message-1", attachmentId: "video-1" });
  assert.equal(typeof actions.media_status.parse({ target: "101", text: "303" }), "string");
});

// publish_video owns the gap between an approval and its post: the upload happens when the post is published, so
// what was approved is the attachment and the text, and nothing is posted unless X finished that very upload.
function publishing(options = {}) {
  const f = fixture(options);
  const posts = [], pauses = [];
  const actions = createXMediaActions({
    prepareAccount: async (_context, input) => ({ ...input, accountId: account.id, accountGeneration: account.generation, accountUsername: account.username }),
    frozenAccount: async () => account,
    postText: value => typeof value === "string" && value.trim().length > 0 && value.length <= 280,
    publish: async (_context, selected, post) => {
      posts.push({ account: selected, ...post });
      if (options.postLost) throw new TypeError("response lost after sending");
      return { id: "909", url: "https://x.com/company/status/909" };
    },
    pause: async milliseconds => { pauses.push(milliseconds); options.afterPause?.(f.state, pauses.length); },
  });
  const context = { authorizeWrite: f.dependencies.authorizeWrite, xMedia: f.media };
  return { ...f, actions, context, posts, pauses };
}
const publishStatement = { target: "@company", text: JSON.stringify({ text: "Stop pasting API keys.", video: "message-1/video-1" }) };

test("X publish_video uploads the approved attachment at publish time and posts once X finished processing it", async () => {
  const f = publishing({ afterPause: (state, count) => { state.processing = count < 2 ? { state: "in_progress", check_after_secs: 30 } : { state: "succeeded" }; } });
  const parsed = f.actions.publish_video.parse(publishStatement);
  assert.deepEqual(parsed, { account: "@company", text: "Stop pasting API keys.", messageId: "message-1", attachmentId: "video-1" });
  const prepared = await f.actions.publish_video.prepare(f.context, parsed);
  assert.deepEqual(prepared, { ...parsed, accountId: "101", accountGeneration: "grant-1", accountUsername: "company",
    sourceName: "video.mp4", sourceSize: String(f.bytes.length), sourceHash: "a".repeat(64), sourceVersion: "1" });
  assert.equal(f.calls.length, 0, "an approval request uploads nothing");

  const result = await f.actions.publish_video.execute(f.context, prepared);
  assert.deepEqual(f.calls.map(call => call.path.replace(/^\/2\/media\/upload/u, "")),
    ["/initialize", "/303/append", "/303/append", "/303/append", "/303/finalize", "?command=STATUS&media_id=303", "?command=STATUS&media_id=303"]);
  assert.deepEqual(f.pauses, [2_000, 10_000], "the wait follows X's hint, at most ten seconds at a time");
  assert.deepEqual(f.posts, [{ account, text: "Stop pasting API keys.", mediaId: "303" }]);
  assert.equal(result.url, "https://x.com/company/status/909");
  assert.match(result.summary, /^Posted with video as @company \(X account 101\): 909\nApproved source: message-1\/video-1; \d+ bytes; SHA-256 a{64}\.$/u);
});

test("X publish_video posts nothing when the attachment changed, processing failed or ran out of time", async t => {
  const changed = publishing();
  const prepared = await changed.actions.publish_video.prepare(changed.context, changed.actions.publish_video.parse(publishStatement));
  changed.state.hash = changed.state.r2Hash = "b".repeat(64);
  await assert.rejects(changed.actions.publish_video.execute(changed.context, prepared), error => error.status === 409);
  assert.equal(changed.calls.length, 0, "a changed attachment is never uploaded");
  assert.equal(changed.posts.length, 0);

  const failed = publishing({ afterPause: state => { state.processing = { state: "failed" }; } });
  await assert.rejects(failed.actions.publish_video.execute(failed.context,
    await failed.actions.publish_video.prepare(failed.context, failed.actions.publish_video.parse(publishStatement))),
  error => error.status === 422 && /nothing was posted/u.test(error.message));
  assert.equal(failed.posts.length, 0);

  const clock = t.mock.timers;
  clock.enable({ apis: ["Date"], now: 1_000_000 });
  try {
    const slow = publishing({ afterPause: () => clock.tick(60_000) });
    await assert.rejects(slow.actions.publish_video.execute(slow.context,
      await slow.actions.publish_video.prepare(slow.context, slow.actions.publish_video.parse(publishStatement))),
    error => error.status === 504 && /nothing was posted/u.test(error.message));
    assert.equal(slow.posts.length, 0, "past the bound the post is not attempted");
  } finally { clock.reset(); }
});

test("X publish_video takes one account, one exact text and one attachment of this Channel", () => {
  const { actions } = publishing();
  const parse = (target, body) => actions.publish_video.parse({ target, text: typeof body === "string" ? body : JSON.stringify(body) });
  for (const target of ["*", "company", "@company/1"]) assert.equal(typeof parse(target, { text: "Hello", video: "message-1/video-1" }), "string");
  for (const body of ["Hello", { text: "Hello" }, { video: "message-1/video-1" }, { text: "", video: "message-1/video-1" },
    { text: "Hello", video: "https://example.com/video.mp4" }, { text: "Hello", video: "message-1/video-1", mediaId: "303" },
    { text: "Hello", video: "message-1/video-1", replyTo: "not-a-number" },
    { text: "x".repeat(281), video: "message-1/video-1" }]) {
    assert.equal(typeof parse("@company", body), "string", JSON.stringify(body));
  }
  assert.deepEqual(parse("@company", { text: "Hello", video: "message-1/video-1", replyTo: "777" }),
    { account: "@company", text: "Hello", messageId: "message-1", attachmentId: "video-1", replyTo: "777" });
});

test("X upload_media supports PNG/JPEG/WebP images and GIFs with category-specific size limits and synchronous image readiness", async () => {
  const png = fixture({ name: "chart.png", mimeType: "image/png", bytes: new Uint8Array([137, 80, 78, 71]), processing: undefined });
  const prepared = await png.media.prepareUpload(account, { messageId: "m1", attachmentId: "img1" }, { allow: "any" });
  assert.equal(prepared.sourceMimeType, "image/png");
  const uploaded = await png.media.upload(account, prepared);
  assert.equal(uploaded.kind, "image");
  assert.equal(uploaded.mediaCategory, "tweet_image");
  assert.equal(uploaded.state, "succeeded");
  assert.deepEqual(png.calls[0].body, { media_type: "image/png", media_category: "tweet_image", total_bytes: 4 });
  const callsBeforeReady = png.calls.length;
  const info = await png.media.readyInfo(account, uploaded.receipt);
  assert.deepEqual(info, { mediaId: "303", kind: "image", mediaCategory: "tweet_image" });
  assert.equal(png.calls.length, callsBeforeReady, "static images finalize synchronously without polling command=STATUS");

  const gif = fixture({ name: "demo.gif", mimeType: "image/gif", bytes: new Uint8Array([71, 73, 70, 56]), processing: { state: "succeeded" } });
  const gifPrepared = await gif.media.prepareUpload(account, { messageId: "m1", attachmentId: "gif1" }, { allow: "gif" });
  const gifUploaded = await gif.media.upload(account, gifPrepared);
  assert.equal(gifUploaded.kind, "gif");
  assert.equal(gifUploaded.mediaCategory, "tweet_gif");
  assert.deepEqual(gif.calls[0].body, { media_type: "image/gif", media_category: "tweet_gif", total_bytes: 4 });
  await assert.rejects(png.media.prepareUpload(account, sourceRef, { allow: "gif" }), /GIF Channel attachment/u);

  const mov = fixture({ name: "clip.mov", mimeType: "video/quicktime", bytes: new Uint8Array([0, 0, 0, 20]), processing: { state: "succeeded" } });
  const movPrepared = await mov.media.prepareUpload(account, { messageId: "m1", attachmentId: "mov1" }, { allow: "video" });
  assert.equal(movPrepared.sourceMimeType, "video/quicktime");
  const movUploaded = await mov.media.upload(account, movPrepared);
  assert.equal(movUploaded.kind, "video");
  assert.equal(movUploaded.mediaCategory, "tweet_video");
  assert.deepEqual(mov.calls[0].body, { media_type: "video/quicktime", media_category: "tweet_video", total_bytes: 4 });

  const bigPng = fixture({ name: "huge.png", mimeType: "image/png", size: 5 * 1024 * 1024 + 1 });
  await assert.rejects(bigPng.media.prepareUpload(account, sourceRef, { allow: "any" }), /PNG\/JPEG\/WebP/u);
  const bigGif = fixture({ name: "huge.gif", mimeType: "image/gif", size: 15 * 1024 * 1024 + 1 });
  await assert.rejects(bigGif.media.prepareUpload(account, sourceRef, { allow: "any" }), /GIF/u);
});

test("X publish_media uploads up to 4 images with optional replyTo and rejects mixed media at prepare time", async () => {
  const f = publishing({ name: "shot.png", mimeType: "image/png", bytes: new Uint8Array([1, 2, 3, 4]), processing: undefined });
  let nextMediaId = 500;
  const origRequest = f.dependencies.x.request;
  f.dependencies.x.request = async (selected, method, path, body) => {
    if (path.endsWith("/initialize")) {
      const id = String(++nextMediaId);
      f.state.providerId = id;
      f.calls.push({ account: selected, method, path, body });
      return { data: { id, expires_after_secs: 3600 } };
    }
    return origRequest(selected, method, path, body);
  };
  const parsed = f.actions.publish_media.parse({
    target: "@company",
    text: JSON.stringify({ text: "Two architecture screenshots", media: ["m1/img1", "m1/img2"], replyTo: "888" }),
  });
  const prepared = await f.actions.publish_media.prepare(f.context, parsed);
  assert.equal(prepared.mediaCount, "2");
  const result = await f.actions.publish_media.execute(f.context, prepared);
  assert.deepEqual(f.posts, [{ account, text: "Two architecture screenshots", mediaIds: ["501", "502"], replyToPostId: "888" }]);
  assert.match(result.summary, /Posted with 2 media attachments as @company/u);
  assert.equal(result.url, "https://x.com/company/status/909");

  // Mixing image + MP4 fails closed at prepare time before any approval is created
  const mixed = publishing({ name: "shot.png", mimeType: "image/png", bytes: new Uint8Array([1, 2]) });
  const origAuth = mixed.dependencies.attachmentAuthority;
  mixed.dependencies.attachmentAuthority = async req => {
    mixed.state.mimeType = req.attachmentId === "vid1" ? "video/mp4" : "image/png";
    mixed.state.name = req.attachmentId === "vid1" ? "clip.mp4" : "shot.png";
    return origAuth(req);
  };
  const mixedParsed = mixed.actions.publish_media.parse({
    target: "@company",
    text: JSON.stringify({ text: "Mixed", media: ["m1/img1", "m1/vid1"] }),
  });
  await assert.rejects(mixed.actions.publish_media.prepare(mixed.context, mixedParsed), /cannot be mixed/u);
});

test("X thread uploads all media before post #1, chains replyTo IDs, and reports partial posts on mid-thread failure", async () => {
  const f = publishing({ name: "chart.png", mimeType: "image/png", bytes: new Uint8Array([1, 2, 3]), processing: undefined });
  let postSeq = 1000;
  let failOnPost = 0;
  const actions = createXMediaActions({
    prepareAccount: async (_ctx, input) => ({ ...input, accountId: account.id, accountGeneration: account.generation, accountUsername: account.username }),
    frozenAccount: async () => account,
    postText: value => typeof value === "string" && value.trim().length > 0 && value.length <= 25_000,
    publish: async (_ctx, selected, post) => {
      const idx = f.posts.length + 1;
      if (idx === failOnPost) throw new Error("X rate limit exceeded");
      const id = String(++postSeq);
      f.posts.push({ account: selected, ...post });
      return { id, url: `https://x.com/company/status/${id}` };
    },
    pause: async () => undefined,
  });

  const parsed = actions.thread.parse({
    target: "@company",
    text: JSON.stringify({
      posts: [
        { text: "Main post with chart", media: ["m1/chart1"] },
        { text: "Reference link: https://example.com" },
      ],
    }),
  });
  const prepared = await actions.thread.prepare(f.context, parsed);
  const done = await actions.thread.execute(f.context, prepared);
  assert.equal(f.posts.length, 2);
  assert.deepEqual(f.posts[0], { account, text: "Main post with chart", mediaIds: ["303"] });
  assert.deepEqual(f.posts[1], { account, text: "Reference link: https://example.com", replyToPostId: "1001" });
  assert.equal(done.url, "https://x.com/company/status/1001");
  assert.match(done.summary, /Published thread \(2 posts\)/u);

  // If post #2 fails after post #1 succeeded, error reports post #1 ID/URL and does not retry
  f.posts.length = 0;
  failOnPost = 2;
  await assert.rejects(actions.thread.execute(f.context, prepared),
    error => /Thread stopped at post #2.*Already published: #1 1003/u.test(error.message));
  assert.equal(f.posts.length, 1);

  // If media fails before post #1, zero posts are created
  f.posts.length = 0;
  failOnPost = 0;
  f.state.allowed = false;
  await assert.rejects(actions.thread.execute(f.context, prepared));
  assert.equal(f.posts.length, 0);
});
