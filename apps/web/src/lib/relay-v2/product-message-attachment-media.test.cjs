const assert = require("node:assert/strict");
const test = require("node:test");
require("../../components/dashboard/typescript-require.cjs").installTypeScriptRequire();

// Drive the real shipped client against a fake product-media endpoint.
test("ProductMessageAttachmentMediaClient hydrates blob from product media headers", async () => {
  const { ProductMessageAttachmentMediaClient } = require("./product-message-attachment-media.ts");
  const bytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const client = new ProductMessageAttachmentMediaClient(async (url, init) => {
    assert.match(String(url), /\/api\/xmatrix\/relay-v2\/message-attachments\/product-media$/u);
    assert.equal(init.method, "POST");
    assert.equal(init.headers.authorization, "Bearer test-token");
    const body = JSON.parse(init.body);
    assert.deepEqual(body, {
      channelId: "channel-1",
      messageId: "message-1",
      attachmentId: "attachment-1",
    });
    return new Response(bytes, {
      status: 200,
      headers: {
        "content-type": "image/png",
        "content-length": String(bytes.byteLength),
        "x-xmatrix-attachment-id": "attachment-1",
        "x-xmatrix-attachment-name": encodeURIComponent("shot.png"),
        "x-xmatrix-attachment-version": "1",
        "x-xmatrix-attachment-size": String(bytes.byteLength),
        "x-xmatrix-content-hash": "a".repeat(64),
      },
    });
  });
  const result = await client.loadMessageAttachment("test-token", {
    channelId: "channel-1",
    messageId: "message-1",
    attachmentId: "attachment-1",
  });
  assert.equal(result.kind, "message_attachment_ready");
  assert.equal(result.source, "network");
  assert.equal(result.retained, false);
  assert.equal(result.attachment.id, "attachment-1");
  assert.equal(result.attachment.name, "shot.png");
  assert.equal(result.attachment.mimeType, "image/png");
  assert.equal(result.attachment.size, bytes.byteLength);
  assert.equal(result.attachment.version, 1);
  assert.equal(result.body.size, bytes.byteLength);
  assert.equal(result.body.type, "image/png");
});

test("ProductMessageAttachmentMediaClient tolerates missing metadata headers when body is present", async () => {
  const { ProductMessageAttachmentMediaClient } = require("./product-message-attachment-media.ts");
  const bytes = new Uint8Array([1, 2, 3, 4]);
  const client = new ProductMessageAttachmentMediaClient(async () =>
    new Response(bytes, {
      status: 200,
      headers: { "content-type": "image/png" },
    }),
  );
  const result = await client.loadMessageAttachment("tok", {
    channelId: "c",
    messageId: "m",
    attachmentId: "a1",
  });
  assert.equal(result.attachment.id, "a1");
  assert.equal(result.attachment.size, 4);
  assert.equal(result.attachment.mimeType, "image/png");
  assert.equal(result.body.size, 4);
});

test("ProductMessageAttachmentMediaClient fails closed on non-OK product media responses", async () => {
  const { ProductMessageAttachmentMediaClient } = require("./product-message-attachment-media.ts");
  const client = new ProductMessageAttachmentMediaClient(async () =>
    new Response(JSON.stringify({ error: "message attachment is not available", code: "not_authorized" }), {
      status: 403,
      headers: { "content-type": "application/json" },
    }),
  );
  await assert.rejects(
    () => client.loadMessageAttachment("tok", {
      channelId: "c",
      messageId: "m",
      attachmentId: "a",
    }),
    (error) => error.message.includes("not available") && error.status === 403,
  );
});

test("ProductMessageAttachmentMediaClient binds native fetch (no Illegal invocation)", async () => {
  const { ProductMessageAttachmentMediaClient } = require("./product-message-attachment-media.ts");
  const originalFetch = globalThis.fetch;
  const bytes = new Uint8Array([9, 8, 7, 6]);
  let callCount = 0;
  // Mimic Chromium: native fetch rejects when called without the Window/global receiver.
  globalThis.fetch = function mockFetch(url, init) {
    callCount += 1;
    // eslint-disable-next-line no-invalid-this -- intentional receiver check for the regression
    // A bare call (no receiver) is fine; a foreign receiver is what Chromium rejects.
    if (this !== undefined && this !== globalThis) {
      throw new TypeError("Failed to execute 'fetch' on 'Window': Illegal invocation");
    }
    assert.match(String(url), /product-media$/u);
    assert.equal(init?.method, "POST");
    return Promise.resolve(new Response(bytes, {
      status: 200,
      headers: {
        "content-type": "image/png",
        "x-xmatrix-attachment-id": "a",
        "x-xmatrix-attachment-size": String(bytes.byteLength),
        "x-xmatrix-attachment-version": "1",
      },
    }));
  };
  try {
    // Default client must not store unbound globalThis.fetch.
    const client = new ProductMessageAttachmentMediaClient();
    const result = await client.loadMessageAttachment("tok", {
      channelId: "c",
      messageId: "m",
      attachmentId: "a",
    });
    assert.equal(result.body.size, bytes.byteLength);
    assert.equal(callCount, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("ProductMessageAttachmentMediaClient retains bodies and reuses them on later loads", async () => {
  const { ProductMessageAttachmentMediaClient } = require("./product-message-attachment-media.ts");
  const bytes = new Uint8Array([1, 2, 3, 4, 5]);
  let fetches = 0;
  const stored = new Map();
  const cache = {
    async match(request) {
      return stored.get(request)?.clone();
    },
    async put(request, response) {
      stored.set(request, response.clone());
    },
  };
  const client = new ProductMessageAttachmentMediaClient(async () => {
    fetches += 1;
    return new Response(bytes, {
      status: 200,
      headers: {
        "content-type": "application/pdf",
        "x-xmatrix-attachment-id": "att-1",
        "x-xmatrix-attachment-name": encodeURIComponent("notes.pdf"),
        "x-xmatrix-attachment-version": "1",
        "x-xmatrix-attachment-size": String(bytes.byteLength),
      },
    });
  }, cache);
  const ref = { channelId: "c", messageId: "m", attachmentId: "att-1" };
  const first = await client.loadMessageAttachment("tok", ref);
  assert.equal(first.source, "network");
  assert.equal(first.retained, true);
  assert.equal(first.attachment.mimeType, "application/pdf");
  const second = await client.loadMessageAttachment("tok", ref);
  assert.equal(second.source, "cache");
  assert.equal(second.retained, true);
  assert.equal(second.body.size, bytes.byteLength);
  assert.equal(fetches, 1);
});

test("ProductMessageAttachmentMediaClient reports download progress against the declared size", async () => {
  const { ProductMessageAttachmentMediaClient } = require("./product-message-attachment-media.ts");
  const chunks = [new Uint8Array([1, 2, 3]), new Uint8Array([4, 5])];
  const client = new ProductMessageAttachmentMediaClient(async () =>
    new Response(new ReadableStream({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(chunk);
        controller.close();
      },
    }), {
      status: 200,
      headers: { "content-type": "video/mp4", "x-xmatrix-attachment-size": "5" },
    }),
  null);
  const reports = [];
  const result = await client.loadMessageAttachment(
    "tok",
    { channelId: "c", messageId: "m", attachmentId: "a" },
    (received, total) => reports.push([received, total]),
  );
  assert.deepEqual(reports, [[0, 5], [3, 5], [5, 5]]);
  assert.equal(result.body.size, 5);
});

test("ProductMessageAttachmentMediaClient prefers direct Hub for stream tickets and blob reads, falling back to proxy on 401/426", async () => {
  const { ProductMessageAttachmentMediaClient } = require("./product-message-attachment-media.ts");
  const urls = [];
  const direct = () => ({ origin: "https://xmatrix-hub.example", headers: { "x-xmatrix-client-version": "1.0.0" } });
  const directClient = new ProductMessageAttachmentMediaClient(async (url) => {
    urls.push(String(url));
    if (String(url).endsWith("/stream-ticket")) {
      return Response.json({
        ticket: "signed-ticket-1",
        expiresAt: "2026-12-09T14:00:00.000Z",
        attachment: { id: "vid-1", name: "clip.mp4", mimeType: "video/mp4", size: 40_000_000, version: 1 },
      });
    }
    return new Response(new Uint8Array([1, 2, 3]), {
      status: 200,
      headers: { "content-type": "image/png", "x-xmatrix-attachment-id": "img-1", "x-xmatrix-attachment-size": "3", "x-xmatrix-attachment-version": "1" },
    });
  }, null, direct);

  const stream = await directClient.requestMediaStreamUrl("tok", { channelId: "c", messageId: "m", attachmentId: "vid-1" });
  assert.equal(stream.url, "https://xmatrix-hub.example/api/relay-v2/message-attachments/product-media/stream?ticket=signed-ticket-1");
  const img = await directClient.loadMessageAttachment("tok", { channelId: "c", messageId: "m", attachmentId: "img-1" });
  assert.equal(img.body.size, 3);
  assert.deepEqual(urls, [
    "https://xmatrix-hub.example/api/relay-v2/message-attachments/product-media/stream-ticket",
    "https://xmatrix-hub.example/api/relay-v2/message-attachments/product-media",
  ]);

  // Direct Hub rejects with 401 -> retries via Web proxy and binds stream URL to proxy path.
  const fallbackUrls = [];
  const fallbackClient = new ProductMessageAttachmentMediaClient(async (url) => {
    fallbackUrls.push(String(url));
    if (String(url).startsWith("https://xmatrix-hub.example")) {
      return new Response("Unauthorized", { status: 401 });
    }
    return Response.json({
      ticket: "proxy-ticket-1",
      expiresAt: "2026-12-09T14:00:00.000Z",
      attachment: { id: "vid-1", name: "clip.mp4", mimeType: "video/mp4", size: 40_000_000, version: 1 },
    });
  }, null, direct);
  const fallbackStream = await fallbackClient.requestMediaStreamUrl("tok", { channelId: "c", messageId: "m", attachmentId: "vid-1" });
  assert.equal(fallbackStream.url, "/api/xmatrix/relay-v2/message-attachments/product-media/stream?ticket=proxy-ticket-1");
  assert.deepEqual(fallbackUrls, [
    "https://xmatrix-hub.example/api/relay-v2/message-attachments/product-media/stream-ticket",
    "/api/xmatrix/relay-v2/message-attachments/product-media/stream-ticket",
  ]);
});

test("ProductMessageAttachmentMediaClient downloads stream URLs across concurrent Range requests with transient retry", async () => {
  const { ProductMessageAttachmentMediaClient } = require("./product-message-attachment-media.ts");
  const payload = new Uint8Array(100);
  for (let i = 0; i < payload.length; i += 1) payload[i] = (i * 13) & 0xff;
  const seenRanges = [];
  let failedOnce = false;
  const client = new ProductMessageAttachmentMediaClient(async (_url, init) => {
    const range = init?.headers?.range;
    seenRanges.push(range);
    if (range === "bytes=32-63" && !failedOnce) {
      failedOnce = true;
      return new Response(JSON.stringify({ error: "transient" }), { status: 503 });
    }
    const match = /^bytes=(\d+)-(\d+)$/u.exec(range);
    assert.ok(match);
    const start = Number(match[1]);
    const end = Number(match[2]);
    return new Response(payload.subarray(start, end + 1), {
      status: 206,
      headers: {
        "content-type": "video/mp4",
        "content-range": `bytes ${start}-${end}/${payload.length}`,
      },
    });
  }, null);

  const progress = [];
  const blob = await client.downloadStreamUrlInParallel({
    url: "https://xmatrix-hub.example/api/relay-v2/message-attachments/product-media/stream?ticket=t-1",
    expectedSize: payload.length,
    mimeType: "video/mp4",
    chunkBytes: 32,
    concurrency: 3,
    onProgress: (received, total) => progress.push([received, total]),
  });

  assert.equal(blob.type, "video/mp4");
  assert.deepEqual(new Uint8Array(await blob.arrayBuffer()), payload);
  assert.equal(seenRanges.length, 5, "4 ranges plus 1 retry for the transient 503 chunk");
  assert.deepEqual(progress.at(-1), [100, 100]);
});

test("iOS can hand a direct Hub ticket to WKDownload without navigating to the external Hub", async (t) => {
  const { ProductMessageAttachmentMediaClient } = require("./product-message-attachment-media.ts");
  const previous = globalThis.window;
  globalThis.window = { xmatrixDesktop: { client: "ios", platform: "ios" } };
  t.after(() => { if (previous === undefined) delete globalThis.window; else globalThis.window = previous; });
  const client = new ProductMessageAttachmentMediaClient(async (url) => {
    assert.equal(new URL(url).origin, "https://xmatrix-hub.example");
    return Response.json({
      ticket: "signed+ticket",
      expiresAt: new Date(Date.now() + 900_000).toISOString(),
      attachment: { id: "movie", name: "clip.mov", mimeType: "video/quicktime", size: 42, version: 1 },
    });
  }, null, () => ({ origin: "https://xmatrix-hub.example", headers: {} }));
  const stream = await client.requestMediaStreamUrl("tok", { channelId: "c", messageId: "m", attachmentId: "movie" });
  assert.equal(stream.url, "/api/xmatrix/relay-v2/message-attachments/product-media/stream?ticket=signed%2Bticket");
});
