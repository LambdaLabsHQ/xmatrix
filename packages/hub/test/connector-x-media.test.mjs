import assert from "node:assert/strict";
import { test } from "node:test";

import { X_ACTIONS } from "../src/connectors/actions/x.ts";
import { createXArticleActions } from "../src/connectors/actions/x-article.ts";
import { createXMediaActions } from "../src/connectors/actions/x-media.ts";
import { compileXArticleMarkdown } from "../src/connectors/x-article.ts";
import { createXMediaCapability } from "../src/connectors/x-media.ts";
import { XUploadExecutor } from "../src/connectors/x-upload-executor.ts";
import { assertNoSecretLeak } from "./support/connector-contract.mjs";

const account = { id: "101", username: "company", generation: "grant-1" };
const sourceRef = { messageId: "message-1", attachmentId: "video-1" };
const secret = "dedicated-test-signing-material-32-bytes";
const CHUNK = 1024 * 1024;
const validReceipt = `xm1.eyJ2ZXJzaW9uIjoxfQ.${"a".repeat(64)}`;

function mediaFixture(options = {}) {
  const bytes = options.bytes ?? new Uint8Array(CHUNK * 2 + 13).map((_, i) => i % 251);
  const state = { allowed: true, writeAllowed: true, connected: [account], name: "video.mp4", size: bytes.length, mimeType: "video/mp4",
    hash: "a".repeat(64), r2Hash: "a".repeat(64), version: 1, processing: { state: "pending", check_after_secs: 2 }, providerId: "303", expires: 3600,
    errorAt: undefined, revokeAt: undefined, ...options };
  const calls = [], authorityCalls = [], writes = [], billing = [];
  const dependencies = {
    spaceId: "space-1", channelId: "channel-1", actorUserId: "user-1", receiptSecret: secret,
    authorizeWrite: async () => { writes.push("write"); if (!state.writeAllowed) throw new Error("Channel policy revoked"); },
    x: {
      accounts: async () => state.connected,
      reserveMedia: async (maximum) => { billing.push({ maximum, beforeCalls: calls.length }); return async () => { billing.push({ settledAfter: calls.length }); }; },
      async request(selected, method, path, body) {
        calls.push({ account: selected, method, path, body });
        if (path === state.errorAt) throw new TypeError("response lost after sending");
        if (path === state.revokeAt) state.allowed = false;
        if (path.endsWith("/initialize")) return { data: { id: "303", expires_after_secs: state.expires } };
        if (path.endsWith("/append")) return { data: { expires_at: 123 } };
        return { data: { id: state.providerId, expires_after_secs: state.expires, ...(state.processing ? { processing_info: state.processing } : {}) } };
      },
    },
    async attachmentAuthority(req) {
      authorityCalls.push(req);
      if (!state.allowed) return Response.json({ error: "denied" }, { status: 403 });
      return Response.json({ channelId: req.channelId, messageId: req.messageId, visibilityScopeId: "space:space-1",
        attachment: { id: req.attachmentId, name: state.name, mimeType: state.mimeType, size: state.size, version: state.version },
        object: { checksum: state.hash, contentHash: state.hash, encodedBytes: state.size, objectKey: `objects/${state.hash}` } });
    },
    bucket: { async get() { return { body: new ReadableStream({ start(c) { c.enqueue(bytes); c.close(); } }), size: state.size, customMetadata: { sha256: state.r2Hash }, checksums: {}, etag: "etag" }; } },
  };
  return { media: createXMediaCapability(dependencies), dependencies, state, calls, authorityCalls, writes, bytes, billing };
}

function publishingFixture(options = {}) {
  const f = mediaFixture(options);
  const posts = [], pauses = [];
  const actions = createXMediaActions({
    prepareAccount: async (_c, input) => ({ ...input, accountId: account.id, accountGeneration: account.generation, accountUsername: account.username }),
    frozenAccount: async () => account,
    postText: (v) => typeof v === "string" && v.trim().length > 0 && v.length <= 280,
    publish: async (_c, selected, post) => { posts.push({ account: selected, ...post }); return { id: "909", url: "https://x.com/company/status/909" }; },
    pause: async (ms) => { pauses.push(ms); options.afterPause?.(f.state, pauses.length); },
  });
  return { ...f, actions, context: { authorizeWrite: f.dependencies.authorizeWrite, xMedia: f.media }, posts, pauses };
}

/* --- X Media Capability, Receipts, Publish Video/Media & Threads --- */

test("X media upload streams exact v2 chunks, enforces ACL/metadata/receipt bounds, and stops on timeout/revocation", async (t) => {
  const f = mediaFixture();
  const prepared = await f.media.prepareUpload(account, sourceRef);
  assert.equal(f.calls.length, 0);
  const result = await f.media.upload(account, prepared);
  assert.deepEqual(f.billing, [{ maximum: 5, beforeCalls: 0 }, { settledAfter: 5 }]);
  const appended = f.calls.filter((c) => c.path.endsWith("/append"));
  assert.deepEqual(Buffer.concat(appended.map((c) => Buffer.from(c.body.media, "base64"))), Buffer.from(f.bytes));
  assertNoSecretLeak(result.receipt, [secret]);
  f.state.processing = { state: "succeeded" };
  assert.equal(await f.media.ready(account, result.receipt), "303");

  // Changed metadata/ACL/revoked write policy fails before mutation.
  for (const mutate of [(s) => { s.name = "new.mp4"; }, (s) => { s.version = 2; }, (s) => { s.size += 1; }, (s) => { s.r2Hash = "b".repeat(64); }, (s) => { s.connected = [{ ...account, generation: "g2" }]; }, (s) => { s.allowed = false; }, (s) => { s.writeAllowed = false; }]) {
    const g = mediaFixture({ bytes: new Uint8Array([1, 2]) });
    const p = await g.media.prepareUpload(account, sourceRef);
    mutate(g.state);
    await assert.rejects(g.media.upload(account, p));
    assert.equal(g.calls.length, 0);
  }
  await assert.rejects(mediaFixture().media.prepareUpload(account, { messageId: "m1", attachmentId: "../../secret" }), /message ID and attachment ID/u);
  await assert.rejects(mediaFixture({ mimeType: "image/png" }).media.prepareUpload(account, sourceRef), /MP4 or MOV/u);

  // Receipts fail closed across accounts/channels/tampering/expiry; processing errors fail closed.
  const rf = mediaFixture({ bytes: new Uint8Array([1, 2]), processing: undefined });
  const { receipt } = await rf.media.upload(account, await rf.media.prepareUpload(account, sourceRef));
  rf.calls.length = 0;
  await assert.rejects(rf.media.status({ ...account, id: "202" }, receipt), /different Channel or X account/u);
  await assert.rejects(createXMediaCapability({ ...rf.dependencies, channelId: "ch-2" }).status(account, receipt), /different Channel or X account/u);
  await assert.rejects(rf.media.status(account, receipt.slice(0, -1) + (receipt.endsWith("0") ? "1" : "0")), /unmodified video receipt/u);
  for (const [proc, pat] of [[{ state: "pending", check_after_secs: 2 }, /still processing/u], [{ state: "failed" }, /processing failed/u], [{ state: "bad" }, /valid video processing state/u]]) {
    rf.state.processing = proc;
    await assert.rejects(rf.media.ready(account, receipt), pat);
  }
  rf.state.processing = { state: "succeeded" }; rf.state.providerId = "404";
  await assert.rejects(rf.media.ready(account, receipt), /different or invalid media ID/u);

  // Mid-upload error, revocation, storage truncation, and deadline timeout stop without finalizing.
  for (const opts of [{ errorAt: "/2/media/upload/303/append" }, { revokeAt: "/2/media/upload/303/append" }, { bytes: new Uint8Array([1, 2]), size: 3 }]) {
    const u = mediaFixture(opts);
    await assert.rejects(u.media.upload(account, await u.media.prepareUpload(account, sourceRef)));
    assert.ok(!u.calls.some((c) => c.path.endsWith("/finalize")));
  }
  let now = Date.now();
  const clock = t.mock.method(Date, "now", () => now);
  try {
    const slow = mediaFixture();
    const orig = slow.dependencies.x.request;
    slow.dependencies.x.request = async (...args) => { const r = await orig(...args); if (args[2].endsWith("/append")) now += 120_001; return r; };
    await assert.rejects(slow.media.upload(account, await slow.media.prepareUpload(account, sourceRef)), (e) => e.status === 504);
  } finally { clock.mock.restore(); }

  // Static images, GIFs, MOVs, and size limits.
  const png = mediaFixture({ name: "chart.png", mimeType: "image/png", bytes: new Uint8Array([137, 80, 78, 71]), processing: undefined });
  const pngUp = await png.media.upload(account, await png.media.prepareUpload(account, { messageId: "m1", attachmentId: "img1" }, { allow: "any" }));
  assert.deepEqual([pngUp.kind, pngUp.mediaCategory, pngUp.state], ["image", "tweet_image", "succeeded"]);
  const beforeReady = png.calls.length;
  assert.deepEqual(await png.media.readyInfo(account, pngUp.receipt), { mediaId: "303", kind: "image", mediaCategory: "tweet_image" });
  assert.equal(png.calls.length, beforeReady);
  const gif = mediaFixture({ name: "demo.gif", mimeType: "image/gif", bytes: new Uint8Array([71, 73, 70, 56]), processing: { state: "succeeded" } });
  assert.equal((await gif.media.upload(account, await gif.media.prepareUpload(account, { messageId: "m1", attachmentId: "g1" }, { allow: "gif" }))).mediaCategory, "tweet_gif");
  const mov = mediaFixture({ name: "clip.mov", mimeType: "video/quicktime", bytes: new Uint8Array([0, 0, 0, 20]), processing: { state: "succeeded" } });
  assert.equal((await mov.media.upload(account, await mov.media.prepareUpload(account, { messageId: "m1", attachmentId: "v1" }, { allow: "video" }))).mediaCategory, "tweet_video");
  await assert.rejects(mediaFixture({ name: "big.png", mimeType: "image/png", size: 5 * 1024 * 1024 + 1 }).media.prepareUpload(account, sourceRef, { allow: "any" }), /PNG\/JPEG\/WebP/u);
  await assert.rejects(mediaFixture({ name: "big.gif", mimeType: "image/gif", size: 15 * 1024 * 1024 + 1 }).media.prepareUpload(account, sourceRef, { allow: "any" }), /GIF/u);
});

test("X publish_video, publish_media, and thread actions enforce atomic media readiness and partial-failure reporting", async (t) => {
  const stmt = { target: "@company", text: JSON.stringify({ text: "Stop pasting keys.", video: "message-1/video-1" }) };
  const pv = publishingFixture({ afterPause: (s, n) => { s.processing = n < 2 ? { state: "in_progress", check_after_secs: 30 } : { state: "succeeded" }; } });
  const pvRes = await pv.actions.publish_video.execute(pv.context, await pv.actions.publish_video.prepare(pv.context, pv.actions.publish_video.parse(stmt)));
  assert.deepEqual(pv.pauses, [2_000, 10_000]);
  assert.deepEqual(pv.posts, [{ account, text: "Stop pasting keys.", mediaId: "303" }]);
  assert.equal(pvRes.url, "https://x.com/company/status/909");

  const failed = publishingFixture({ afterPause: (s) => { s.processing = { state: "failed" }; } });
  await assert.rejects(failed.actions.publish_video.execute(failed.context, await failed.actions.publish_video.prepare(failed.context, failed.actions.publish_video.parse(stmt))), (e) => e.status === 422);
  assert.equal(failed.posts.length, 0);

  const timers = t.mock.timers;
  timers.enable({ apis: ["Date"], now: 1_000_000 });
  try {
    const slow = publishingFixture({ afterPause: () => timers.tick(60_000) });
    await assert.rejects(slow.actions.publish_video.execute(slow.context, await slow.actions.publish_video.prepare(slow.context, slow.actions.publish_video.parse(stmt))), (e) => e.status === 504);
  } finally { timers.reset(); }

  // publish_media (2 images + replyTo + mixed media refusal at prepare)
  const pm = publishingFixture({ name: "shot.png", mimeType: "image/png", bytes: new Uint8Array([1, 2, 3, 4]), processing: undefined });
  let seq = 500;
  const origReq = pm.dependencies.x.request;
  pm.dependencies.x.request = async (sel, m, p, b) => p.endsWith("/initialize") ? { data: { id: (pm.state.providerId = String(++seq)), expires_after_secs: 3600 } } : origReq(sel, m, p, b);
  await pm.actions.publish_media.execute(pm.context, await pm.actions.publish_media.prepare(pm.context, pm.actions.publish_media.parse({ target: "@company", text: JSON.stringify({ text: "Two shots", media: ["m1/img1", "m1/img2"], replyTo: "888" }) })));
  assert.deepEqual(pm.posts, [{ account, text: "Two shots", mediaIds: ["501", "502"], replyToPostId: "888" }]);

  const mixed = publishingFixture({ name: "shot.png", mimeType: "image/png", bytes: new Uint8Array([1, 2]) });
  const origAuth = mixed.dependencies.attachmentAuthority;
  mixed.dependencies.attachmentAuthority = async (req) => { mixed.state.mimeType = req.attachmentId === "vid1" ? "video/mp4" : "image/png"; return origAuth(req); };
  await assert.rejects(mixed.actions.publish_media.prepare(mixed.context, mixed.actions.publish_media.parse({ target: "@company", text: JSON.stringify({ text: "Mix", media: ["m1/img1", "m1/vid1"] }) })), /cannot be mixed/u);

  // thread: chains replyTo IDs & reports partial posts on mid-thread failure.
  const tf = publishingFixture({ name: "c.png", mimeType: "image/png", bytes: new Uint8Array([1, 2]), processing: undefined });
  let pSeq = 1000, failAt = 0;
  const threadActions = createXMediaActions({
    prepareAccount: async (_c, i) => ({ ...i, accountId: account.id, accountGeneration: account.generation, accountUsername: account.username }),
    frozenAccount: async () => account, postText: (v) => v.trim().length > 0, pause: async () => {},
    publish: async (_c, sel, post) => { if (tf.posts.length + 1 === failAt) throw new Error("rate limit"); const id = String(++pSeq); tf.posts.push({ account: sel, ...post }); return { id, url: `https://x.com/company/status/${id}` }; },
  });
  const tPrep = await threadActions.thread.prepare(tf.context, threadActions.thread.parse({ target: "@company", text: JSON.stringify({ posts: [{ text: "Post 1", media: ["m1/c1"] }, { text: "Post 2" }] }) }));
  const tDone = await threadActions.thread.execute(tf.context, tPrep);
  assert.equal(tf.posts[1].replyToPostId, "1001");
  assert.match(tDone.summary, /Published thread \(2 posts\)/u);
  tf.posts.length = 0; failAt = 2;
  await assert.rejects(threadActions.thread.execute(tf.context, tPrep), /Already published: #1 1003/u);
});

/* --- X Articles: Markdown/LaTeX/Media Compiler + Draft/Publish Actions --- */

test("X Articles: markdown/UTF-16/LaTeX/media compilation, async video/GIF polling, and draft/publish lifecycle", async () => {
  const compiled = compileXArticleMarkdown({
    title: "Deep Dive", coverMediaId: "700", imageMediaIds: { arch: "701" },
    markdown: ["# Main", "", "🚀 **Bold** and *italic* with ~~old~~ and [docs](https://xmatrix.page).", "", "### Sub", "", "- Item", "1. One", "> Quote", "", "---", "", "```ts\nconst ok = true;\n```", "", "| A | B |\n| --- | --- |\n| 1 | 2 |", "", "![Arch](image:arch)", "![Post](post:1234567890)"].join("\n"),
  });
  assert.equal(compiled.error, undefined);
  assert.deepEqual(compiled.payload.content_state.blocks[1].inline_style_ranges, [{ offset: 3, length: 4, style: "bold" }, { offset: 12, length: 6, style: "italic" }, { offset: 24, length: 3, style: "strikethrough" }]);
  assert.deepEqual(compiled.payload.content_state.entities.map((e) => e.value.type), ["link", "divider", "markdown", "markdown", "image", "post"]);

  const mediaMd = compileXArticleMarkdown({
    title: "Math & Media", coverMedia: { mediaId: "700", mediaCategory: "tweet_image" },
    mediaItems: { demo: { mediaId: "701", mediaCategory: "tweet_video" }, loop: { mediaId: "702", mediaCategory: "tweet_gif" }, anyclip: { mediaId: "703", mediaCategory: "tweet_video" } },
    markdown: "# Notes\n\n$$E = mc^2$$\n\n$$\n\\int_0^\\infty\n$$\n\n![Clip](video:demo)\n![Loop](gif:loop)\n![Any](media:anyclip)",
  });
  assert.deepEqual(mediaMd.referencedMedia, { demo: "video", loop: "gif", anyclip: "media" });
  assert.equal(mediaMd.payload.content_state.entities[0].value.type, "latex");
  assert.equal(mediaMd.payload.content_state.entities[2].value.data.media_items[0].media_category, "tweet_video");

  for (const [opts, pat] of [
    [{ title: "T", markdown: "![x](image:missing)", declaredImageKeys: [] }, /undeclared image:missing/u],
    [{ title: "T", markdown: "![x](https://evil.example/a.png)" }, /not external URLs/u],
    [{ title: "T", markdown: "```js\nx" }, /unclosed fenced code block/u],
    [{ title: "T", markdown: "$$\nE = mc^2" }, /unclosed LaTeX block/u],
    [{ title: "T", markdown: "![a](video:clip)", mediaItems: { clip: { mediaId: "1", mediaCategory: "tweet_image" } } }, /expected tweet_video/u],
  ]) assert.match(compileXArticleMarkdown(opts).error, pat);

  // Draft & publish actions with async MOV/GIF polling, receipts, legacy frozenImages, and partial publish recovery.
  const calls = [], pauses = [];
  let nextMedia = 900, statusChecks = 0, failPublish = false;
  const mediaTypes = { cover: { mime: "image/png", kind: "image", cat: "tweet_image" }, clip: { mime: "video/quicktime", kind: "video", cat: "tweet_video" }, anim: { mime: "image/gif", kind: "gif", cat: "tweet_gif" }, fig1: { mime: "image/png", kind: "image", cat: "tweet_image" } };
  const actions = createXArticleActions({
    capability: (c) => c.x, prepareAccount: async (_c, i) => ({ ...i, accountId: account.id, accountGeneration: account.generation, accountUsername: account.username }),
    frozenAccount: async () => account, pause: async (ms) => { pauses.push(ms); },
  });
  const ctx = {
    authorizeWrite: async () => {},
    x: { accounts: async () => [account], request: async (a, m, p, b) => { calls.push({ a, m, p, b }); if (p.endsWith("/publish")) { if (failPublish) throw new Error("X Premium required"); return { data: { post_id: "9002" } }; } return { data: { id: "9501", title: "T" } }; } },
    xMedia: {
      prepareUpload: async (_a, ref) => ({ messageId: ref.messageId, attachmentId: ref.attachmentId, sourceName: `${ref.attachmentId}.bin`, sourceSize: "1024", sourceHash: "a".repeat(64), sourceVersion: "1", sourceMimeType: mediaTypes[ref.attachmentId].mime }),
      upload: async (_a, p) => { const m = mediaTypes[p.attachmentId]; const id = String(++nextMedia); return { mediaId: id, state: m.kind === "image" ? "succeeded" : "pending", ...(m.kind === "image" ? {} : { checkAfterSeconds: 2 }), kind: m.kind, mediaCategory: m.cat, receipt: `xm1.r${id}.${"c".repeat(64)}` }; },
      status: async () => ({ mediaId: "902", state: ++statusChecks === 1 ? "in_progress" : "succeeded", checkAfterSeconds: 1 }),
      readyInfo: async () => ({ mediaId: "999", kind: "video", mediaCategory: "tweet_video" }),
    },
  };
  const body = JSON.stringify({ title: "Video + GIF", markdown: "# Demo\n\n![MOV](video:clip)\n![GIF](gif:anim)\n![Pre](video:pre)", coverImage: "m1/cover", media: { clip: "m1/clip", anim: "m1/anim", pre: validReceipt } });
  const prep = await actions.draft_article.prepare(ctx, actions.draft_article.parse({ target: "@company", text: body }));
  const drafted = await actions.draft_article.execute(ctx, prep);
  assert.match(drafted.summary, /Created X Article draft 9501/u);
  assert.deepEqual(pauses, [2_000, 1_000, 2_000]);

  // Publish by ID + partial publish recovery + legacy frozenImages
  failPublish = true;
  await assert.rejects(actions.publish_article.execute(ctx, await actions.publish_article.prepare(ctx, actions.publish_article.parse({ target: "@company", text: JSON.stringify({ title: "T", markdown: "Hi" }) }))), /Created X Article draft 9501.*publish_article:101\/9501/u);
  failPublish = false;
  const pubById = await actions.publish_article.execute(ctx, await actions.publish_article.prepare(ctx, actions.publish_article.parse({ target: "@company/9501", text: "" })));
  assert.equal(pubById.url, "https://x.com/company/status/9002");
  const legacyRes = await X_ACTIONS.draft_article.execute(ctx, { account: "@company", accountId: account.id, accountGeneration: account.generation, accountUsername: account.username, title: "Legacy", markdown: "![Chart](image:fig1)",
    frozenImages: JSON.stringify({ inline: { fig1: { messageId: "m1", attachmentId: "fig1", sourceName: "fig1.png", sourceSize: "1024", sourceHash: "a".repeat(64), sourceVersion: "1", sourceMimeType: "image/png" } } }) });
  assert.match(legacyRes.summary, /Created X Article draft 9501/u);
});

/* --- XUploadExecutor Durable Alarm State Machine --- */

test("XUploadExecutor: scoped admission, single-execution alarm, restart uncertainty, backoff retries, and concurrency", async (t) => {
  const ref = { requestId: "upload-request-1", spaceId: "space-1", channelId: "channel-1" };
  const result = { status: "completed", receipt: "private-media-receipt" };
  const canonical = { request: { ...ref, connectionId: "space-1:x", providerId: "x", actionId: "upload_video", requestedBy: "owner" },
    payload: { messageId: "cmd-1", senderKind: "agent", senderId: "a1", statement: { target: "101", text: "m/v" }, prepared: { accountId: "101", accountGeneration: "g1", sourceName: "private-source.mp4" }, preview: {} } };

  const makeExec = () => {
    let job, alarmAt = null, clock = 1000, outcome = null, executing = canonical;
    const calls = { execution: [], settlement: [], publication: [], clear: [] };
    const storage = {
      async get() { return structuredClone(job); }, async put(_k, v) { job = structuredClone(v); },
      async setAlarm(at) { alarmAt = at; }, async deleteAlarm() { alarmAt = null; },
      async transaction(op) {
        let staged = structuredClone(job), nextAlarm = alarmAt;
        const val = await op({ async get() { return structuredClone(staged); }, async put(_k, v) { staged = structuredClone(v); }, async setAlarm(at) { nextAlarm = at; }, async deleteAlarm() { nextAlarm = null; } });
        job = staged; alarmAt = nextAlarm; return val;
      },
    };
    const operations = {
      async executingUpload() { return executing; },
      async settleUpload(input) { calls.settlement.push(input); executing = null; outcome = { request: canonical.request, payload: { messageId: "cmd-1", senderKind: "agent", senderId: "a1" }, status: input.status, receipt: input.receipt }; return { stored: true }; },
      async uploadOutcome() { return outcome; },
      async clearUploadOutcome(input) { calls.clear.push(input); outcome = null; },
      async execute(input) { calls.execution.push(input); return result; },
      async publish(input) { calls.publication.push(input); },
    };
    return { storage, operations, calls, create: () => new XUploadExecutor(storage, operations, () => clock), job: () => structuredClone(job), alarm: () => alarmAt, advance: (ms) => { clock += ms; }, setExecuting: (v) => { executing = v; }, setOutcome: (v) => { outcome = v; } };
  };

  // Admission strips secrets, validates ref, and runs provider once.
  const f = makeExec();
  await f.create().enqueue({ ...ref, accessToken: "secret", payload: canonical.payload });
  assert.deepEqual(f.job(), { ...ref, phase: "queued", attempts: 0 });
  await assert.rejects(f.create().enqueue({ ...ref, spaceId: "other" }), /reference mismatch/u);
  await assert.rejects(f.create().enqueue({ ...ref, spaceId: "" }), /Invalid X upload reference/u);
  await f.create().alarm();
  await f.create().enqueue(ref);
  await f.create().alarm();
  assert.deepEqual([f.calls.execution.length, f.calls.publication.length, f.calls.clear.length, f.job().phase], [1, 1, 1, "done"]);
  assertNoSecretLeak(f.job(), [/private-source|private-media-receipt|token/iu]);

  // Restart in "started" with no outcome publishes uncertainty without re-executing.
  const r = makeExec();
  await r.create().enqueue(ref);
  await r.storage.put("job:v1", { ...ref, phase: "started", attempts: 0 });
  await r.create().alarm();
  assert.deepEqual([r.calls.execution.length, r.calls.settlement[0].status, r.job().phase], [0, "failed", "done"]);

  // Failed publish retries with backoff, clears only on success; capped at 12 attempts + manual wake.
  const b = makeExec();
  await b.create().enqueue(ref);
  await b.storage.put("job:v1", { ...ref, phase: "started", attempts: 0 });
  b.setOutcome({ request: canonical.request, payload: { messageId: "cmd-1", senderKind: "agent", senderId: "a1" }, ...result });
  const origPub = b.operations.publish;
  b.operations.publish = async (v) => { b.calls.publication.push(v); throw new Error("private-delivery-diagnostic"); };
  const warn = t.mock.method(console, "warn", () => {});
  for (let i = 1; i <= 12; i++) { await b.create().alarm(); if (i < 12) b.advance(60_000); }
  assert.deepEqual([b.alarm(), b.calls.clear.length, warn.mock.callCount()], [null, 0, 1]);
  assertNoSecretLeak(warn.mock.calls, ["private-delivery-diagnostic", "private-media-receipt"]);
  b.operations.publish = origPub;
  await b.create().enqueue(ref);
  await b.create().alarm();
  assert.deepEqual([b.calls.execution.length, b.calls.clear.length, b.job().phase], [0, 1, "done"]);

  // Concurrent alarm deliveries execute provider at most once.
  const c = makeExec();
  const ex = c.create();
  await ex.enqueue(ref);
  let release, entered, reads = 0;
  const gate = new Promise((res) => { release = res; });
  const first = new Promise((res) => { entered = res; });
  const origLook = c.operations.executingUpload;
  c.operations.executingUpload = async () => { const v = await origLook(); if (++reads === 1) { entered(); await gate; } return v; };
  const stale = ex.alarm();
  await first;
  await c.create().alarm();
  release();
  await stale;
  assert.deepEqual([c.calls.execution.length, c.calls.publication.length, c.job().phase], [1, 1, "done"]);
});
