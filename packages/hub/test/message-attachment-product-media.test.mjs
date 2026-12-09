import assert from "node:assert/strict";
import { test } from "node:test";

import {
  RelayR2PrivateApiError,
  handleRelayV2MessageAttachmentProductMedia,
  handleRelayV2MessageAttachmentProductMediaStream,
  handleRelayV2MessageAttachmentProductMediaStreamTicket,
} from "../src/relay-r2-private-api.ts";

function request(channelId = "channel-1") {
  return new Request(
    "https://hub.example/api/relay-v2/message-attachments/product-media",
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        channelId,
        messageId: "message-1",
        attachmentId: "attachment-1",
      }),
    },
  );
}

/**
 * Read attachment-1 of message-1 as owner-1's Agent bound to `requiredChannelId`:
 * the Authority grants it on `boundChannelId` and R2 holds its immutable PNG
 * bytes. Returns the response and the request the Authority received.
 */
async function readGrantedPng({ requested, requiredChannelId, boundChannelId, contentHash }) {
  const bytes = new Uint8Array([137, 80, 78]);
  let authorityRequest;
  const response = await handleRelayV2MessageAttachmentProductMedia({
    request: request(requested),
    userId: "owner-1",
    requiredChannelId,
    async attachmentAuthority(input) {
        authorityRequest = input;
        return Response.json({
          channelId: boundChannelId,
          messageId: "message-1",
          visibilityScopeId: "space:space-1",
          attachment: {
            id: "attachment-1",
            mimeType: "image/png",
            name: "screen.png",
            size: bytes.byteLength,
            version: 1,
          },
          object: {
            checksum: contentHash,
            contentHash,
            encodedBytes: bytes.byteLength,
            objectKey: `objects/${contentHash}`,
          },
        });
    },
    bucket: {
      async get(objectKey) {
        assert.equal(objectKey, `objects/${contentHash}`);
        return {
          body: bytes,
          size: bytes.byteLength,
          customMetadata: { sha256: contentHash },
          checksums: {},
          etag: "etag-1",
        };
      },
    },
  });
  return { response, authorityRequest, bytes };
}

test("Agent product-media read re-scopes an outside channel to the run birth Channel", async () => {
  let authorityRequest;
  await assert.rejects(
    handleRelayV2MessageAttachmentProductMedia({
      request: request("channel-other"),
      userId: "owner-1",
      requiredChannelId: "channel-1",
      // Authority sees only the birth Channel, so a message that is not readable
      // through it (thread root or otherwise) stays fail-closed.
      async attachmentAuthority(input) {
        authorityRequest = input;
        return Response.json(
          { error: "Message attachment is not available" },
          { status: 404 },
        );
      },
      bucket: {
        async get() {
          throw new Error("R2 must not be reached");
        },
      },
    }),
    (error) => {
      assert.ok(error instanceof RelayR2PrivateApiError);
      assert.equal(error.code, "not_authorized");
      assert.equal(error.status, 403);
      return true;
    },
  );
  assert.equal(authorityRequest.channelId, "channel-1");
  assert.equal(authorityRequest.messageId, "message-1");
});

test("Agent product-media read serves a thread-root attachment through the birth Channel", async () => {
  // Authority resolves the birth thread's parent-channel root message and
  // answers with a binding on the requested (birth) channel.
  const { response, authorityRequest, bytes } = await readGrantedPng({ requested: "channel-parent",
    requiredChannelId: "thread-1", boundChannelId: "thread-1", contentHash: "b".repeat(64) });

  assert.equal(authorityRequest.channelId, "thread-1");
  assert.equal(response.status, 200);
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), bytes);
});

test("Agent product-media read uses owner ACL authority and streams immutable bytes", async () => {
  const { response, authorityRequest, bytes } = await readGrantedPng({ requiredChannelId: "channel-1",
    boundChannelId: "channel-1", contentHash: "a".repeat(64) });

  assert.deepEqual(authorityRequest, {
    channelId: "channel-1",
    messageId: "message-1",
    attachmentId: "attachment-1",
    principal: { kind: "user", id: "owner-1" },
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "image/png");
  assert.equal(response.headers.get("content-length"), String(bytes.byteLength));
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), bytes);
});

function videoAuthorityResponse({ id = "attachment-1", name = "clip.mp4", contentHash, size }) {
  return Response.json({
    channelId: "channel-1",
    messageId: "message-1",
    visibilityScopeId: "space:space-1",
    attachment: { id, mimeType: "video/mp4", name, size, version: 1 },
    object: { checksum: contentHash, contentHash, encodedBytes: size, objectKey: `objects/${contentHash}` },
  });
}

test("a Range read of a multipart-published attachment answers just that part", async () => {
  const contentHash = "c".repeat(64);
  const size = 10_000;
  const ranged = request();
  const withRange = new Request(ranged, { headers: { ...Object.fromEntries(ranged.headers), range: "bytes=100-199" } });
  const response = await handleRelayV2MessageAttachmentProductMedia({
    request: withRange,
    userId: "owner-1",
    attachmentAuthority: async () => videoAuthorityResponse({ contentHash, size }),
    bucket: {
      async get(objectKey, options) {
        assert.equal(objectKey, `objects/${contentHash}`);
        assert.equal(options.range.get("range"), "bytes=100-199");
        // A multipart object carries no native SHA-256, only the hash the Hub verified.
        return { body: new Uint8Array(100), size, range: { offset: 100, length: 100 }, checksums: {},
          customMetadata: { "xmatrix-content-hash": contentHash }, etag: "etag-1" };
      },
    },
  });
  assert.equal(response.status, 206);
  assert.equal(response.headers.get("content-range"), `bytes 100-199/${size}`);
  assert.equal(response.headers.get("content-length"), "100");
  assert.equal(response.headers.get("x-xmatrix-attachment-size"), String(size));
});

const TEST_SIGNING_SECRET = "0123456789abcdef0123456789abcdef";

test("stream-ticket mints a short-lived signed URL that answers GET Range, HEAD, and download=1", async () => {
  const contentHash = "d".repeat(64);
  const size = 40_000;
  const nowMs = Date.UTC(2026, 11, 9, 13, 0, 0);
  const bucket = {
    async head(objectKey) {
      assert.equal(objectKey, `objects/${contentHash}`);
      return { size, checksums: {}, customMetadata: { sha256: contentHash }, etag: "etag-stream" };
    },
    async get(objectKey, options) {
      assert.equal(objectKey, `objects/${contentHash}`);
      const rangeHeader = options?.range?.get("range");
      if (rangeHeader === "bytes=0-1023") {
        return {
          body: new Uint8Array(1024),
          size,
          range: { offset: 0, length: 1024 },
          checksums: {},
          customMetadata: { sha256: contentHash },
          etag: "etag-stream",
        };
      }
      return {
        body: new Uint8Array(size),
        size,
        checksums: {},
        customMetadata: { sha256: contentHash },
        etag: "etag-stream",
      };
    },
  };
  const ticketRes = await handleRelayV2MessageAttachmentProductMediaStreamTicket({
    request: new Request("https://hub.example/api/relay-v2/message-attachments/product-media/stream-ticket", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ channelId: "channel-1", messageId: "message-1", attachmentId: "video-1" }),
    }),
    userId: "owner-1",
    signingSecret: TEST_SIGNING_SECRET,
    nowMs,
    attachmentAuthority: async () => videoAuthorityResponse({ id: "video-1", name: "demo 演示.mp4", contentHash, size }),
    bucket,
  });
  assert.equal(ticketRes.status, 200);
  const minted = await ticketRes.json();
  assert.equal(minted.attachment.id, "video-1");
  assert.ok(minted.ticket);

  const rangedRes = await handleRelayV2MessageAttachmentProductMediaStream({
    request: new Request(
      `https://hub.example/api/relay-v2/message-attachments/product-media/stream?ticket=${encodeURIComponent(minted.ticket)}`,
      { method: "GET", headers: { range: "bytes=0-1023" } },
    ),
    bucket,
    signingSecret: TEST_SIGNING_SECRET,
    isAccountRevoked: async () => false,
    nowMs: nowMs + 60_000,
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

  // Conditional revalidation answers 304 without reading R2 when ETag matches.
  let r2GetCalls = 0;
  const notModifiedRes = await handleRelayV2MessageAttachmentProductMediaStream({
    request: new Request(
      `https://hub.example/api/relay-v2/message-attachments/product-media/stream?ticket=${encodeURIComponent(minted.ticket)}`,
      { method: "GET", headers: { "if-none-match": `"${contentHash}"` } },
    ),
    bucket: {
      async get() {
        r2GetCalls += 1;
        throw new Error("R2 should not be read on 304 ETag hit");
      },
    },
    signingSecret: TEST_SIGNING_SECRET,
    isAccountRevoked: async () => false,
    nowMs: nowMs + 60_000,
  });
  assert.equal(notModifiedRes.status, 304);
  assert.equal(r2GetCalls, 0);

  const headRes = await handleRelayV2MessageAttachmentProductMediaStream({
    request: new Request(
      `https://hub.example/api/relay-v2/message-attachments/product-media/stream?ticket=${encodeURIComponent(minted.ticket)}&download=1`,
      { method: "HEAD" },
    ),
    bucket,
    signingSecret: TEST_SIGNING_SECRET,
    nowMs: nowMs + 60_000,
  });
  assert.equal(headRes.status, 200);
  assert.equal(headRes.body, null);
  assert.equal(headRes.headers.get("content-length"), String(size));
  assert.equal(headRes.headers.get("cache-control"), "private, no-store");
  assert.match(headRes.headers.get("content-disposition") ?? "", /^attachment; filename="demo __\.mp4"; filename\*=UTF-8''demo%20/u);
});

test("stream endpoint fails closed on missing secret, expired/tampered ticket, revoked account, and R2 mismatch", async () => {
  const contentHash = "e".repeat(64);
  const size = 2048;
  const nowMs = Date.UTC(2026, 11, 9, 13, 0, 0);
  const validBucket = {
    async head() {
      return { size, checksums: {}, customMetadata: { sha256: contentHash }, etag: "etag-1" };
    },
    async get() {
      return { body: new Uint8Array(size), size, checksums: {}, customMetadata: { sha256: contentHash }, etag: "etag-1" };
    },
  };

  await assert.rejects(
    handleRelayV2MessageAttachmentProductMediaStreamTicket({
      request: request(),
      userId: "owner-1",
      signingSecret: "too-short",
      attachmentAuthority: async () => { throw new Error("authority must not run without signing secret"); },
      bucket: validBucket,
    }),
    (error) => error instanceof RelayR2PrivateApiError && error.code === "capability_security_unavailable" && error.status === 503,
  );

  const ticketRes = await handleRelayV2MessageAttachmentProductMediaStreamTicket({
    request: request(),
    userId: "owner-1",
    signingSecret: TEST_SIGNING_SECRET,
    nowMs,
    attachmentAuthority: async () => videoAuthorityResponse({ contentHash, size }),
    bucket: validBucket,
  });
  const { ticket } = await ticketRes.json();

  // Expired after 15 minutes
  await assert.rejects(
    handleRelayV2MessageAttachmentProductMediaStream({
      request: new Request(`https://hub.example/api/relay-v2/message-attachments/product-media/stream?ticket=${encodeURIComponent(ticket)}`),
      bucket: validBucket,
      signingSecret: TEST_SIGNING_SECRET,
      nowMs: nowMs + 16 * 60_000,
    }),
    (error) => error instanceof RelayR2PrivateApiError && error.code === "not_authenticated" && error.status === 401,
  );

  // Tampered ticket
  await assert.rejects(
    handleRelayV2MessageAttachmentProductMediaStream({
      request: new Request(`https://hub.example/api/relay-v2/message-attachments/product-media/stream?ticket=${encodeURIComponent(`${ticket}x`)}`),
      bucket: validBucket,
      signingSecret: TEST_SIGNING_SECRET,
      nowMs: nowMs + 1_000,
    }),
    (error) => error instanceof RelayR2PrivateApiError && error.code === "not_authenticated" && error.status === 401,
  );

  // Revoked account
  await assert.rejects(
    handleRelayV2MessageAttachmentProductMediaStream({
      request: new Request(`https://hub.example/api/relay-v2/message-attachments/product-media/stream?ticket=${encodeURIComponent(ticket)}`),
      bucket: validBucket,
      signingSecret: TEST_SIGNING_SECRET,
      isAccountRevoked: async (userId) => userId === "owner-1",
      nowMs: nowMs + 1_000,
    }),
    (error) => error instanceof RelayR2PrivateApiError && error.code === "not_authenticated" && error.status === 401,
  );

  // R2 object hash mismatch
  await assert.rejects(
    handleRelayV2MessageAttachmentProductMediaStream({
      request: new Request(`https://hub.example/api/relay-v2/message-attachments/product-media/stream?ticket=${encodeURIComponent(ticket)}`),
      bucket: {
        async get() {
          return { body: new Uint8Array(size), size, checksums: {}, customMetadata: { sha256: "f".repeat(64) }, etag: "etag-bad" };
        },
      },
      signingSecret: TEST_SIGNING_SECRET,
      nowMs: nowMs + 1_000,
    }),
    (error) => error instanceof RelayR2PrivateApiError && error.code === "private_storage_unavailable" && error.status === 503,
  );
});

test("product-media and stream endpoints neutralize active document MIME types with sandbox CSP and attachment disposition", async () => {
  const nowMs = Date.UTC(2026, 11, 9, 13, 0, 0);
  const cases = [
    { mimeType: "text/html", name: "report.html", expectedType: "application/octet-stream", expectAttachment: true },
    { mimeType: "text/html; charset=utf-8", name: "page.htm", expectedType: "application/octet-stream", expectAttachment: true },
    { mimeType: "image/svg+xml", name: "vector.svg", expectedType: "application/octet-stream", expectAttachment: true },
    { mimeType: "application/xhtml+xml", name: "doc.xhtml", expectedType: "application/octet-stream", expectAttachment: true },
    { mimeType: "text/xml", name: "feed.xml", expectedType: "application/octet-stream", expectAttachment: true },
    { mimeType: "text/javascript", name: "app.js", expectedType: "application/octet-stream", expectAttachment: true },
    { mimeType: "text/markdown", name: "notes.md", expectedType: "text/markdown", expectAttachment: true },
    { mimeType: "application/pdf", name: "spec.pdf", expectedType: "application/pdf", expectAttachment: true },
    { mimeType: "image/png", name: "photo.png", expectedType: "image/png", expectAttachment: false },
  ];

  for (let index = 0; index < cases.length; index += 1) {
    const entry = cases[index];
    const contentHash = String(index).padStart(2, "0").repeat(32);
    const bytes = new TextEncoder().encode("placeholder-bytes");
    const size = bytes.byteLength;
    const attachmentAuthority = async () => Response.json({
      channelId: "channel-1",
      messageId: "message-1",
      visibilityScopeId: "space:space-1",
      attachment: { id: `att-${index}`, mimeType: entry.mimeType, name: entry.name, size, version: 1 },
      object: { checksum: contentHash, contentHash, encodedBytes: size, objectKey: `objects/${contentHash}` },
    });
    const bucket = {
      async head() {
        return { size, checksums: {}, customMetadata: { sha256: contentHash }, etag: `etag-${index}` };
      },
      async get() {
        return { body: bytes, size, checksums: {}, customMetadata: { sha256: contentHash }, etag: `etag-${index}` };
      },
    };

    const postRes = await handleRelayV2MessageAttachmentProductMedia({
      request: new Request("https://hub.example/api/relay-v2/message-attachments/product-media", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ channelId: "channel-1", messageId: "message-1", attachmentId: `att-${index}` }),
      }),
      userId: "owner-1",
      attachmentAuthority,
      bucket,
    });
    assert.equal(postRes.status, 200);
    assert.equal(postRes.headers.get("content-type"), entry.expectedType);
    assert.equal(postRes.headers.get("content-security-policy"), "default-src 'none'; sandbox");
    assert.equal(postRes.headers.get("x-content-type-options"), "nosniff");
    if (entry.expectAttachment) {
      assert.match(postRes.headers.get("content-disposition") ?? "", /^attachment; filename=/u);
    } else {
      assert.equal(postRes.headers.get("content-disposition"), null);
    }

    const ticketRes = await handleRelayV2MessageAttachmentProductMediaStreamTicket({
      request: new Request("https://hub.example/api/relay-v2/message-attachments/product-media/stream-ticket", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ channelId: "channel-1", messageId: "message-1", attachmentId: `att-${index}` }),
      }),
      userId: "owner-1",
      signingSecret: TEST_SIGNING_SECRET,
      nowMs,
      attachmentAuthority,
      bucket,
    });
    const { ticket } = await ticketRes.json();

    // Direct top-level GET without ?download=1 must still neutralize active types.
    const streamRes = await handleRelayV2MessageAttachmentProductMediaStream({
      request: new Request(`https://hub.example/api/relay-v2/message-attachments/product-media/stream?ticket=${encodeURIComponent(ticket)}`),
      bucket,
      signingSecret: TEST_SIGNING_SECRET,
      nowMs: nowMs + 1_000,
    });
    assert.equal(streamRes.status, 200);
    assert.equal(streamRes.headers.get("content-type"), entry.expectedType);
    assert.equal(streamRes.headers.get("content-security-policy"), "default-src 'none'; sandbox");
    assert.equal(streamRes.headers.get("x-content-type-options"), "nosniff");
    if (entry.expectAttachment) {
      assert.match(streamRes.headers.get("content-disposition") ?? "", /^attachment; filename=/u);
      assert.equal(streamRes.headers.get("cache-control"), "private, no-store");
    } else {
      assert.equal(streamRes.headers.get("content-disposition"), null);
    }
  }
});
