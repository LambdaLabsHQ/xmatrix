const assert = require("node:assert/strict");
const test = require("node:test");

const SCOPE = {
  channelId: "channel-1",
  viewerId: "user-1",
  authenticated: true,
};

async function loadStore() {
  return await import("./message-attachment-media-store.ts");
}

async function withRevokedUrls(run) {
  const revoked = [];
  const originalRevoke = URL.revokeObjectURL;
  URL.revokeObjectURL = value => revoked.push(value);
  try { await run(revoked); } finally { URL.revokeObjectURL = originalRevoke; }
}

test("releasing a store revokes every object URL it handed out", async () => {
  const {
    createMessageAttachmentMediaStore,
    activateMessageAttachmentMediaStore,
    deactivateMessageAttachmentMediaStore,
    releaseMessageAttachmentMediaStore,
  } = await loadStore();
  await withRevokedUrls(async revoked => {
    const store = createMessageAttachmentMediaStore(SCOPE);
    store.objectUrls.add("blob:one");
    store.objectUrls.add("blob:two");
    store.resolved.set("identity-1", { id: "a" });
    store.failures.set("identity-1", "unavailable");
    store.loads.set("identity-2", Promise.resolve({ id: "b" }));

    deactivateMessageAttachmentMediaStore(store);
    assert.equal(store.active, false);
    activateMessageAttachmentMediaStore(store);
    assert.equal(store.active, true);

    releaseMessageAttachmentMediaStore(store);

    assert.deepEqual(revoked.sort(), ["blob:one", "blob:two"]);
    assert.equal(store.active, false);
    assert.equal(store.released, true);
    activateMessageAttachmentMediaStore(store);
    assert.equal(store.active, false, "a final release cannot be reactivated");
    assert.equal(store.objectUrls.size, 0);
    assert.equal(store.resolved.size, 0);
    assert.equal(store.loads.size, 0);
    assert.equal(store.failures.size, 0);
  });
});

test("a store keeps resolved media across the rows that come and go above it", async () => {
  const { createMessageAttachmentMediaStore } = await loadStore();
  const store = createMessageAttachmentMediaStore(SCOPE);
  // A row resolves media, then unmounts because it scrolled out of the
  // virtualized window. Nothing about that unmount may touch the store.
  store.resolved.set("identity-1", { id: "a", url: "blob:one" });
  store.objectUrls.add("blob:one");

  assert.equal(store.resolved.get("identity-1").url, "blob:one");
  assert.equal(store.objectUrls.has("blob:one"), true);
});

test("a read finishing after deactivation cannot leak or commit its object URL", async () => {
  const {
    commitMessageAttachmentMedia,
    createMessageAttachmentMediaStore,
    deactivateMessageAttachmentMediaStore,
  } = await loadStore();
  await withRevokedUrls(async revoked => {
    const store = createMessageAttachmentMediaStore(SCOPE);
    deactivateMessageAttachmentMediaStore(store);

    assert.equal(
      commitMessageAttachmentMedia(store, "identity-1", { id: "a" }, "blob:late"),
      false,
    );
    assert.deepEqual(revoked, ["blob:late"]);
    assert.equal(store.objectUrls.size, 0);
    assert.equal(store.resolved.size, 0);
  });
});

test("a store records the scope its media was authorized for", async () => {
  const { createMessageAttachmentMediaStore } = await loadStore();
  const store = createMessageAttachmentMediaStore(SCOPE);
  assert.deepEqual(store.scope, SCOPE);
  // Copied, so a later mutation of the caller's object cannot silently widen
  // what this store claims to be authorized for.
  SCOPE.channelId = "channel-2";
  assert.equal(store.scope.channelId, "channel-1");
  SCOPE.channelId = "channel-1";
});

test("reopening a recent channel gets its store back with the media it loaded", async () => {
  const {
    commitMessageAttachmentMedia,
    holdMessageAttachmentMediaStore,
    letGoMessageAttachmentMediaStore,
    messageAttachmentMediaStoreFor,
    releaseMessageAttachmentMediaStores,
  } = await loadStore();
  await withRevokedUrls(async revoked => {
    const first = messageAttachmentMediaStoreFor(SCOPE);
    holdMessageAttachmentMediaStore(first);
    commitMessageAttachmentMedia(first, "identity-1", { id: "a" }, "blob:one", 10);
    letGoMessageAttachmentMediaStore(first);

    const other = messageAttachmentMediaStoreFor({ ...SCOPE, channelId: "channel-2" });
    holdMessageAttachmentMediaStore(other);
    letGoMessageAttachmentMediaStore(other);

    const again = messageAttachmentMediaStoreFor(SCOPE);
    assert.equal(again, first);
    assert.equal(again.resolved.get("identity-1").id, "a");
    assert.deepEqual(revoked, []);
    releaseMessageAttachmentMediaStores();
    assert.deepEqual(revoked, ["blob:one"]);
    assert.equal(first.released, true);
  });
});

test("only unused stores beyond the recent set are released, oldest first", async () => {
  const {
    holdMessageAttachmentMediaStore,
    letGoMessageAttachmentMediaStore,
    messageAttachmentMediaStoreFor,
    releaseMessageAttachmentMediaStores,
  } = await loadStore();
  const open = messageAttachmentMediaStoreFor({ ...SCOPE, channelId: "open" });
  holdMessageAttachmentMediaStore(open);
  const visited = [];
  for (let index = 0; index < 9; index += 1) {
    const store = messageAttachmentMediaStoreFor({ ...SCOPE, channelId: `channel-${index}` });
    holdMessageAttachmentMediaStore(store);
    letGoMessageAttachmentMediaStore(store);
    visited.push(store);
  }
  assert.equal(open.released, false, "a mounted view keeps its store");
  // Eight recent stores, the open one among them.
  assert.equal(visited[0].released, true);
  assert.equal(visited[1].released, true);
  assert.equal(visited[2].released, false);
  assert.equal(visited.at(-1).released, false);
  releaseMessageAttachmentMediaStores();
});

test("a new viewer releases the stores the previous one left behind", async () => {
  const {
    holdMessageAttachmentMediaStore,
    letGoMessageAttachmentMediaStore,
    messageAttachmentMediaStoreFor,
    releaseMessageAttachmentMediaStores,
  } = await loadStore();
  const before = messageAttachmentMediaStoreFor(SCOPE);
  holdMessageAttachmentMediaStore(before);
  const after = messageAttachmentMediaStoreFor({ ...SCOPE, viewerId: "user-2" });
  assert.notEqual(after, before);
  assert.equal(before.released, false, "still on screen until its view goes");
  letGoMessageAttachmentMediaStore(before);
  assert.equal(before.released, true);
  releaseMessageAttachmentMediaStores();
});

test("progress redraws views once per visible step and stops after release", async () => {
  const {
    createMessageAttachmentMediaStore,
    noteMessageAttachmentMediaProgress,
    clearMessageAttachmentMediaProgress,
    releaseMessageAttachmentMediaStore,
  } = await loadStore();
  const store = createMessageAttachmentMediaStore(SCOPE);
  let redraws = 0;
  store.progressListeners.add(() => { redraws += 1; });
  noteMessageAttachmentMediaProgress(store, "a", 0, 1000);
  noteMessageAttachmentMediaProgress(store, "a", 5, 1000);
  noteMessageAttachmentMediaProgress(store, "a", 10, 1000);
  noteMessageAttachmentMediaProgress(store, "a", 500, 1000);
  assert.equal(redraws, 3);
  assert.deepEqual(store.progress.get("a"), { received: 500, total: 1000 });
  clearMessageAttachmentMediaProgress(store, "a");
  assert.equal(store.progress.has("a"), false);
  releaseMessageAttachmentMediaStore(store);
  noteMessageAttachmentMediaProgress(store, "a", 1000, 1000);
  assert.equal(store.progress.size, 0);
  assert.equal(redraws, 3);
});

test("seedChannelAttachmentMedia pre-seeds local blob & video dimensions under server Relay v2 identity with zero network reload", async () => {
  const {
    messageAttachmentMediaStoreFor,
    releaseMessageAttachmentMediaStores,
    seedChannelAttachmentMedia,
  } = await loadStore();
  const hash = "a".repeat(64);
  const localAttachment = {
    id: "att-1",
    kind: "video",
    name: "clip.mp4",
    mimeType: "video/mp4",
    size: 2048,
    url: "blob:local-clip",
    objectKey: `objects/${hash}`,
    contentHash: hash,
    width: 1080,
    height: 1920,
  };
  const serverAttachment = {
    id: "att-1",
    kind: "video",
    name: "clip.mp4",
    mimeType: "video/mp4",
    size: 2048,
    version: 1,
    objectKey: `objects/${hash}`,
    contentHash: hash,
  };
  seedChannelAttachmentMedia(SCOPE, [localAttachment], [serverAttachment]);
  const store = messageAttachmentMediaStoreFor(SCOPE);
  const identity = JSON.stringify(["att-1", 1, hash, 2048]);
  const resolved = store.resolved.get(identity);
  assert.ok(resolved, "server identity resolves synchronously from seeded local media");
  assert.equal(resolved.url, "blob:local-clip");
  assert.equal(resolved.width, 1080);
  assert.equal(resolved.height, 1920);
  assert.deepEqual(store.videoDimensions.get("blob:local-clip"), { width: 1080, height: 1920 });
  releaseMessageAttachmentMediaStores();
});

test("stream URLs track expiry margin, invalidate cleanly, and do not revoke HTTP URLs on release", async () => {
  const {
    commitMessageAttachmentStreamUrl,
    createMessageAttachmentMediaStore,
    invalidateMessageAttachmentStreamUrl,
    releaseMessageAttachmentMediaStore,
    resolvedMessageAttachmentMedia,
  } = await loadStore();
  await withRevokedUrls(async revoked => {
    const store = createMessageAttachmentMediaStore(SCOPE);
    const now = 1_700_000_000_000;
    const url = "https://xmatrix-hub.example/api/relay-v2/message-attachments/product-media/stream?ticket=t1";
    assert.equal(commitMessageAttachmentStreamUrl(store, "vid-id", { id: "v1", url }, now + 120_000), true);
    assert.equal(store.bytes, 0);
    assert.equal(resolvedMessageAttachmentMedia(store, "vid-id", now)?.url, url);
    // Inside the refresh margin new opens mint a fresh ticket, but a re-render keeps the current decoder.
    assert.equal(resolvedMessageAttachmentMedia(store, "vid-id", now + 70_000), undefined);
    assert.equal(store.resolved.get("vid-id")?.url, url);
    // Recommit and test explicit invalidation & release.
    commitMessageAttachmentStreamUrl(store, "vid-id", { id: "v1", url }, now + 900_000);
    invalidateMessageAttachmentStreamUrl(store, "vid-id");
    assert.equal(resolvedMessageAttachmentMedia(store, "vid-id", now), undefined);
    commitMessageAttachmentStreamUrl(store, "vid-id", { id: "v1", url }, now + 900_000);
    releaseMessageAttachmentMediaStore(store);
    assert.deepEqual(revoked, []);
    assert.equal(store.streamExpiresAt.size, 0);
  });
});

test("video/audio resolve via signed stream URL without full-blob download, generic files skip eager load, and fallback/recovery work", async () => {
  require("./typescript-require.cjs").installTypeScriptRequire();
  const {
    recoverChannelAttachmentStreamMedia,
    resolveChannelAttachmentDownload,
    resolveChannelAttachmentMedia,
    shouldEagerlyResolveMessageAttachment,
  } = require("./message-attachment-media-loader.ts");
  const { createMessageAttachmentMediaStore } = await loadStore();
  const hash = "a".repeat(64);
  const video = {
    id: "vid-1", kind: "video", name: "demo.mp4", mimeType: "video/mp4",
    size: 40_000_000, version: 1, contentHash: hash, objectKey: `objects/${hash}`,
  };
  const archive = {
    id: "zip-1", kind: "file", name: "bundle.zip", mimeType: "application/zip",
    size: 80_000_000, version: 1, contentHash: hash, objectKey: `objects/${hash}`,
  };
  assert.equal(shouldEagerlyResolveMessageAttachment(video), true);
  assert.equal(shouldEagerlyResolveMessageAttachment(archive), false);

  const store = createMessageAttachmentMediaStore(SCOPE);
  let streamCalls = 0;
  let blobCalls = 0;
  const client = {
    async requestMediaStreamUrl(_token, ref) {
      streamCalls += 1;
      return {
        kind: "message_attachment_stream",
        attachment: { id: ref.attachmentId, name: ref.attachmentId === "vid-1" ? "demo.mp4" : "bundle.zip", mimeType: ref.attachmentId === "vid-1" ? "video/mp4" : "application/zip", size: 40_000_000, version: 1 },
        url: `https://xmatrix-hub.example/api/relay-v2/message-attachments/product-media/stream?ticket=t-${streamCalls}`,
        expiresAt: Date.now() + 900_000,
      };
    },
    async loadMessageAttachment() {
      blobCalls += 1;
      throw new Error("should not download full video blob when stream ticket succeeds");
    },
  };
  const ctx = { client, mediaStore: store, token: "tok", channelId: "ch-1", messageId: "msg-1", onUpdate: () => {} };

  const resolved = await resolveChannelAttachmentMedia(ctx, video);
  assert.equal(streamCalls, 1);
  assert.equal(blobCalls, 0);
  assert.match(resolved.url, /stream\?ticket=t-1$/u);

  // Recovery invalidates the stale ticket and mints a fresh one.
  const recovered = await recoverChannelAttachmentStreamMedia(ctx, video);
  assert.equal(streamCalls, 2);
  assert.match(recovered.url, /stream\?ticket=t-2$/u);

  // The inline decoder can fail on the same expired URL after the lightbox has already recovered.
  assert.equal((await recoverChannelAttachmentStreamMedia(ctx, resolved)).url, recovered.url);
  assert.equal(streamCalls, 2);

  // Download for a generic file mints a ?download=1 stream URL without downloading the blob.
  const download = await resolveChannelAttachmentDownload(ctx, archive);
  assert.equal(blobCalls, 0);
  assert.match(download.href, /stream\?ticket=t-3&download=1$/u);

  // Switching viewers while a fresh URL is being issued must not trigger the download.
  const pending = resolveChannelAttachmentDownload(ctx, archive);
  store.active = false;
  assert.equal(await pending, null);
});
