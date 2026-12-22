import assert from "node:assert/strict";
import { test } from "node:test";
import {
  RelayR2PrivateApiError,
  handleRelayV2MessageAttachmentProductMedia,
  handleRelayV2MessageAttachmentProductMediaStream,
  handleRelayV2MessageAttachmentProductMediaStreamTicket,
} from "../src/relay-r2-private-api.ts";

const SIGNING_SECRET = "0123456789abcdef0123456789abcdef";
const NOW_MS = Date.UTC(2026, 11, 9, 13, 0, 0);

function postMedia(path, channelId = "channel-1", attachmentId = "attachment-1", headers = {}) {
  return new Request(`https://hub.example${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify({ channelId, messageId: "message-1", attachmentId }),
  });
}

function streamReq(ticket, { method = "GET", query = "", headers = {} } = {}) {
  return new Request(
    `https://hub.example/api/relay-v2/message-attachments/product-media/stream?ticket=${encodeURIComponent(ticket)}${query}`,
    { method, headers },
  );
}

function makeAuthority({
  channelId = "channel-1", id = "attachment-1", mimeType = "video/mp4",
  name = "clip.mp4", contentHash, size, onCall,
}) {
  return async (input) => {
    onCall?.(input);
    return Response.json({
      channelId, messageId: "message-1", visibilityScopeId: "space:space-1",
      attachment: { id, mimeType, name, size, version: 1 },
      object: { checksum: contentHash, contentHash, encodedBytes: size, objectKey: `objects/${contentHash}` },
    });
  };
}

function makeBucket({ contentHash, bytes, size = bytes?.byteLength ?? 0, customMetadata = { sha256: contentHash }, etag = "etag-1", onGet }) {
  const fullBody = bytes ?? new Uint8Array(size);
  return {
    async head(objectKey) {
      assert.equal(objectKey, `objects/${contentHash}`);
      return { size, checksums: {}, customMetadata, etag };
    },
    async get(objectKey, options) {
      assert.equal(objectKey, `objects/${contentHash}`);
      const rangeHeader = options?.range?.get("range");
      const custom = onGet?.(objectKey, options, rangeHeader);
      if (custom) return custom;
      return { body: fullBody, size, checksums: {}, customMetadata, etag };
    },
  };
}

test("Agent product-media read enforces birth-Channel re-scoping, serves thread-root/owner bytes, and handles multipart Range", async () => {
  let seen;
  await assert.rejects(
    handleRelayV2MessageAttachmentProductMedia({
      request: postMedia("/api/relay-v2/message-attachments/product-media", "channel-other"),
      userId: "owner-1",
      requiredChannelId: "channel-1",
      attachmentAuthority: async (input) => { seen = input; return Response.json({ error: "Message attachment is not available" }, { status: 404 }); },
      bucket: { async get() { throw new Error("R2 must not be reached"); } },
    }),
    (err) => err instanceof RelayR2PrivateApiError && err.code === "not_authorized" && err.status === 403,
  );
  assert.deepEqual({ ch: seen.channelId, msg: seen.messageId }, { ch: "channel-1", msg: "message-1" });

  // Thread-root attachment through birth Channel + direct owner ACL read.
  const pngBytes = new Uint8Array([137, 80, 78]);
  for (const [requested, requiredChannelId, boundChannelId, hashChar] of [
    ["channel-parent", "thread-1", "thread-1", "b"],
    ["channel-1", "channel-1", "channel-1", "a"],
  ]) {
    const contentHash = hashChar.repeat(64);
    let reqSeen;
    const res = await handleRelayV2MessageAttachmentProductMedia({
      request: postMedia("/api/relay-v2/message-attachments/product-media", requested),
      userId: "owner-1",
      requiredChannelId,
      attachmentAuthority: makeAuthority({ channelId: boundChannelId, mimeType: "image/png", name: "screen.png", contentHash, size: pngBytes.byteLength, onCall: (i) => { reqSeen = i; } }),
      bucket: makeBucket({ contentHash, bytes: pngBytes }),
    });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("content-type"), "image/png");
    assert.equal(res.headers.get("content-length"), String(pngBytes.byteLength));
    assert.deepEqual(new Uint8Array(await res.arrayBuffer()), pngBytes);
    assert.deepEqual(reqSeen, { channelId: boundChannelId, messageId: "message-1", attachmentId: "attachment-1", principal: { kind: "user", id: "owner-1" } });
  }

  // Range read of multipart-published object carrying xmatrix-content-hash metadata.
  const contentHash = "c".repeat(64);
  const size = 10_000;
  const ranged = await handleRelayV2MessageAttachmentProductMedia({
    request: postMedia("/api/relay-v2/message-attachments/product-media", "channel-1", "attachment-1", { range: "bytes=100-199" }),
    userId: "owner-1",
    attachmentAuthority: makeAuthority({ contentHash, size }),
    bucket: makeBucket({
      contentHash, size, customMetadata: { "xmatrix-content-hash": contentHash },
      onGet: (_key, _opts, rangeHeader) => {
        assert.equal(rangeHeader, "bytes=100-199");
        return { body: new Uint8Array(100), size, range: { offset: 100, length: 100 }, checksums: {}, customMetadata: { "xmatrix-content-hash": contentHash }, etag: "etag-1" };
      },
    }),
  });
  assert.equal(ranged.status, 206);
  assert.equal(ranged.headers.get("content-range"), `bytes 100-199/${size}`);
  assert.equal(ranged.headers.get("content-length"), "100");
  assert.equal(ranged.headers.get("x-xmatrix-attachment-size"), String(size));
});

test("stream-ticket mints signed URL supporting Range, 304 ETag, HEAD download=1, and fail-closed rejection", async () => {
  const contentHash = "d".repeat(64);
  const size = 40_000;
  const bucket = makeBucket({
    contentHash, size, etag: "etag-stream",
    onGet: (_key, _opts, rangeHeader) => rangeHeader === "bytes=0-1023"
      ? { body: new Uint8Array(1024), size, range: { offset: 0, length: 1024 }, checksums: {}, customMetadata: { sha256: contentHash }, etag: "etag-stream" }
      : null,
  });

  const ticketRes = await handleRelayV2MessageAttachmentProductMediaStreamTicket({
    request: postMedia("/api/relay-v2/message-attachments/product-media/stream-ticket", "channel-1", "video-1"),
    userId: "owner-1",
    signingSecret: SIGNING_SECRET,
    nowMs: NOW_MS,
    attachmentAuthority: makeAuthority({ id: "video-1", name: "demo 演示.mp4", contentHash, size }),
    bucket,
  });
  assert.equal(ticketRes.status, 200);
  const minted = await ticketRes.json();
  assert.equal(minted.attachment.id, "video-1");
  assert.ok(minted.ticket);

  const rangedRes = await handleRelayV2MessageAttachmentProductMediaStream({
    request: streamReq(minted.ticket, { headers: { range: "bytes=0-1023" } }),
    bucket, signingSecret: SIGNING_SECRET, isAccountRevoked: async () => false, nowMs: NOW_MS + 60_000,
  });
  assert.equal(rangedRes.status, 206);
  assert.equal(rangedRes.headers.get("accept-ranges"), "bytes");
  assert.equal(rangedRes.headers.get("content-range"), `bytes 0-1023/${size}`);
  assert.equal(rangedRes.headers.get("content-length"), "1024");
  assert.equal(rangedRes.headers.get("referrer-policy"), "no-referrer");
  assert.equal(rangedRes.headers.get("content-security-policy"), "default-src 'none'; sandbox");
  assert.equal(rangedRes.headers.get("content-disposition"), null);
  assert.equal(rangedRes.headers.get("etag"), `"${contentHash}"`);
  assert.equal(rangedRes.headers.get("cache-control"), "private, max-age=300, immutable");

  let r2GetCalls = 0;
  const notModified = await handleRelayV2MessageAttachmentProductMediaStream({
    request: streamReq(minted.ticket, { headers: { "if-none-match": `"${contentHash}"` } }),
    bucket: { async get() { r2GetCalls += 1; throw new Error("R2 should not be read on 304"); } },
    signingSecret: SIGNING_SECRET, isAccountRevoked: async () => false, nowMs: NOW_MS + 60_000,
  });
  assert.equal(notModified.status, 304);
  assert.equal(r2GetCalls, 0);

  const headRes = await handleRelayV2MessageAttachmentProductMediaStream({
    request: streamReq(minted.ticket, { method: "HEAD", query: "&download=1" }),
    bucket, signingSecret: SIGNING_SECRET, nowMs: NOW_MS + 60_000,
  });
  assert.equal(headRes.status, 200);
  assert.equal(headRes.body, null);
  assert.equal(headRes.headers.get("content-length"), String(size));
  assert.equal(headRes.headers.get("cache-control"), "private, no-store");
  assert.match(headRes.headers.get("content-disposition") ?? "", /^attachment; filename="demo __\.mp4"; filename\*=UTF-8''demo%20/u);

  // Fail-closed matrix: short secret, expired ticket, tampered ticket, revoked account, R2 hash mismatch.
  await assert.rejects(
    handleRelayV2MessageAttachmentProductMediaStreamTicket({
      request: postMedia("/api/relay-v2/message-attachments/product-media/stream-ticket"),
      userId: "owner-1", signingSecret: "too-short",
      attachmentAuthority: async () => { throw new Error("authority must not run without secret"); },
      bucket,
    }),
    (err) => err instanceof RelayR2PrivateApiError && err.code === "capability_security_unavailable" && err.status === 503,
  );
  const badHashBucket = {
    async get() { return { body: new Uint8Array(size), size, checksums: {}, customMetadata: { sha256: "f".repeat(64) }, etag: "etag-bad" }; },
  };
  for (const [opts, code, status] of [
    [{ request: streamReq(minted.ticket), bucket, nowMs: NOW_MS + 16 * 60_000 }, "not_authenticated", 401],
    [{ request: streamReq(`${minted.ticket}x`), bucket, nowMs: NOW_MS + 1_000 }, "not_authenticated", 401],
    [{ request: streamReq(minted.ticket), bucket, isAccountRevoked: async (u) => u === "owner-1", nowMs: NOW_MS + 1_000 }, "not_authenticated", 401],
    [{ request: streamReq(minted.ticket), bucket: badHashBucket, nowMs: NOW_MS + 1_000 }, "private_storage_unavailable", 503],
  ]) {
    await assert.rejects(
      handleRelayV2MessageAttachmentProductMediaStream({ ...opts, signingSecret: SIGNING_SECRET }),
      (err) => err instanceof RelayR2PrivateApiError && err.code === code && err.status === status,
    );
  }
});

test("product-media and stream endpoints neutralize active document MIME types with sandbox CSP and attachment disposition", async () => {
  const cases = [
    ["text/html", "report.html", "application/octet-stream", true],
    ["text/html; charset=utf-8", "page.htm", "application/octet-stream", true],
    ["image/svg+xml", "vector.svg", "application/octet-stream", true],
    ["application/xhtml+xml", "doc.xhtml", "application/octet-stream", true],
    ["text/xml", "feed.xml", "application/octet-stream", true],
    ["text/javascript", "app.js", "application/octet-stream", true],
    ["text/markdown", "notes.md", "text/markdown", true],
    ["application/pdf", "spec.pdf", "application/pdf", true],
    ["image/png", "photo.png", "image/png", false],
  ];
  const bytes = new TextEncoder().encode("placeholder-bytes");

  for (let i = 0; i < cases.length; i += 1) {
    const [mimeType, name, expectedType, expectAttachment] = cases[i];
    const contentHash = String(i).padStart(2, "0").repeat(32);
    const attachmentAuthority = makeAuthority({ id: `att-${i}`, mimeType, name, contentHash, size: bytes.byteLength });
    const bucket = makeBucket({ contentHash, bytes, etag: `etag-${i}` });

    const assertHardened = (res, requireNoStore) => {
      assert.equal(res.status, 200);
      assert.equal(res.headers.get("content-type"), expectedType);
      assert.equal(res.headers.get("content-security-policy"), "default-src 'none'; sandbox");
      assert.equal(res.headers.get("x-content-type-options"), "nosniff");
      if (expectAttachment) {
        assert.match(res.headers.get("content-disposition") ?? "", /^attachment; filename=/u);
        if (requireNoStore) assert.equal(res.headers.get("cache-control"), "private, no-store");
      } else {
        assert.equal(res.headers.get("content-disposition"), null);
      }
    };

    const postRes = await handleRelayV2MessageAttachmentProductMedia({
      request: postMedia("/api/relay-v2/message-attachments/product-media", "channel-1", `att-${i}`),
      userId: "owner-1", attachmentAuthority, bucket,
    });
    assertHardened(postRes, false);

    const ticketRes = await handleRelayV2MessageAttachmentProductMediaStreamTicket({
      request: postMedia("/api/relay-v2/message-attachments/product-media/stream-ticket", "channel-1", `att-${i}`),
      userId: "owner-1", signingSecret: SIGNING_SECRET, nowMs: NOW_MS, attachmentAuthority, bucket,
    });
    const { ticket } = await ticketRes.json();
    const streamRes = await handleRelayV2MessageAttachmentProductMediaStream({
      request: streamReq(ticket), bucket, signingSecret: SIGNING_SECRET, nowMs: NOW_MS + 1_000,
    });
    assertHardened(streamRes, true);
  }
});
