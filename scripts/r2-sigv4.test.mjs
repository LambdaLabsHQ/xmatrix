import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { Readable } from "node:stream";
import test from "node:test";

import {
  NativeGetObjectCommand,
  NativeR2S3Client,
  NativeR2Upload,
  canonicalQueryString,
  encodeS3Path,
  parseXmlTag,
  signAwsV4,
} from "./r2-sigv4.mjs";

test("AWS SigV4 canonicalizes paths, query strings, and produces deterministic signatures", () => {
  assert.equal(encodeS3Path("my-bucket", "a/b c/d!e.tar.gz"), "/my-bucket/a/b%20c/d%21e.tar.gz");
  assert.equal(canonicalQueryString({ uploadId: "abc/1", partNumber: "2" }), "partNumber=2&uploadId=abc%2F1");
  assert.equal(parseXmlTag("<InitiateMultipartUploadResult><UploadId>u-42</UploadId></InitiateMultipartUploadResult>", "UploadId"), "u-42");

  const signed = signAwsV4({
    method: "GET",
    url: "https://acct.r2.cloudflarestorage.com/xmatrix-release-assets/releases/cli-v1.0.0/xmatrix",
    credentials: { accessKeyId: "AKIDEXAMPLE", secretAccessKey: "SECRETEXAMPLE" },
    region: "auto",
    now: new Date("2026-12-06T12:00:00Z"),
  });
  assert.equal(signed["x-amz-date"], "20261206T120000Z");
  assert.equal(signed["x-amz-content-sha256"], "UNSIGNED-PAYLOAD");
  assert.match(
    signed.Authorization,
    /^AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE\/20261206\/auto\/s3\/aws4_request, SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature=[0-9a-f]{64}$/u,
  );
  // Deterministic for identical inputs.
  const second = signAwsV4({
    method: "GET",
    url: "https://acct.r2.cloudflarestorage.com/xmatrix-release-assets/releases/cli-v1.0.0/xmatrix",
    credentials: { accessKeyId: "AKIDEXAMPLE", secretAccessKey: "SECRETEXAMPLE" },
    region: "auto",
    now: new Date("2026-12-06T12:00:00Z"),
  });
  assert.equal(signed.Authorization, second.Authorization);
});

async function startMockS3(t, handler) {
  const server = createServer(handler);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  });
  return {
    endpoint: `http://127.0.0.1:${server.address().port}`,
    region: "auto",
    credentials: { accessKeyId: "access", secretAccessKey: "secret" },
    maxAttempts: 2,
  };
}

test("NativeR2Upload sends a single PUT for payloads within one part and retries transient 503", async (t) => {
  const received = [];
  let attempts = 0;
  const configuration = await startMockS3(t, (req, res) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      attempts += 1;
      received.push({ method: req.method, url: req.url, auth: req.headers.authorization, body: Buffer.concat(chunks) });
      if (attempts === 1) {
        res.writeHead(503);
        res.end("<Error><Code>ServiceUnavailable</Code><Message>retry</Message></Error>");
        return;
      }
      res.writeHead(200, { ETag: '"etag-single"' });
      res.end();
    });
  });
  const client = new NativeR2S3Client(configuration);
  const payload = Buffer.from("hello release artifact");
  const upload = new NativeR2Upload({
    client,
    params: { Bucket: "bucket", Key: "prefix/file.json", Body: Readable.from([payload]), ContentType: "application/json" },
    partSize: 1024,
  });
  await upload.done();
  assert.equal(attempts, 2);
  assert.equal(received[1].method, "PUT");
  assert.equal(received[1].url, "/bucket/prefix/file.json");
  assert.match(received[1].auth, /^AWS4-HMAC-SHA256 /u);
  assert.deepEqual(received[1].body, payload);
});

test("NativeR2Upload runs S3 multipart upload when stream exceeds partSize and aborts on failure", async (t) => {
  const parts = new Map();
  let completedXml = "";
  let abortedId = null;
  let failPart2 = false;

  const configuration = await startMockS3(t, (req, res) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const body = Buffer.concat(chunks);
      const parsed = new URL(req.url, "http://localhost");
      if (req.method === "POST" && parsed.searchParams.has("uploads")) {
        res.writeHead(200, { "Content-Type": "application/xml" });
        res.end("<InitiateMultipartUploadResult><UploadId>up-99</UploadId></InitiateMultipartUploadResult>");
        return;
      }
      if (req.method === "PUT" && parsed.searchParams.get("uploadId") === "up-99") {
        const num = Number(parsed.searchParams.get("partNumber"));
        if (failPart2 && num === 2) {
          res.writeHead(400);
          res.end("<Error><Code>BadDigest</Code><Message>bad part</Message></Error>");
          return;
        }
        parts.set(num, body);
        res.writeHead(200, { ETag: `"etag-${num}"` });
        res.end();
        return;
      }
      if (req.method === "POST" && parsed.searchParams.get("uploadId") === "up-99") {
        completedXml = body.toString("utf8");
        res.writeHead(200);
        res.end("<CompleteMultipartUploadResult/>");
        return;
      }
      if (req.method === "DELETE" && parsed.searchParams.get("uploadId") === "up-99") {
        abortedId = "up-99";
        res.writeHead(204);
        res.end();
        return;
      }
      res.writeHead(404);
      res.end();
    });
  });

  const client = new NativeR2S3Client({ ...configuration, maxAttempts: 1 });
  const data = Buffer.alloc(25, 0x61);
  const upload = new NativeR2Upload({
    client,
    params: { Bucket: "bucket", Key: "big.bin", Body: Readable.from([data]), ContentType: "application/octet-stream" },
    partSize: 10,
    queueSize: 2,
    leavePartsOnError: false,
  });
  await upload.done();
  assert.deepEqual([...parts.keys()].sort((a, b) => a - b), [1, 2, 3]);
  assert.deepEqual(Buffer.concat([parts.get(1), parts.get(2), parts.get(3)]), data);
  assert.match(completedXml, /<PartNumber>1<\/PartNumber><ETag>&quot;etag-1&quot;<\/ETag>/u);
  assert.match(completedXml, /<PartNumber>3<\/PartNumber><ETag>&quot;etag-3&quot;<\/ETag>/u);

  // Now verify failure aborts the multipart upload cleanly.
  failPart2 = true;
  const failing = new NativeR2Upload({
    client,
    params: { Bucket: "bucket", Key: "big.bin", Body: Readable.from([data]), ContentType: "application/octet-stream" },
    partSize: 10,
    queueSize: 2,
    leavePartsOnError: false,
  });
  await assert.rejects(() => failing.done(), /BadDigest/u);
  assert.equal(abortedId, "up-99");
});

test("NativeR2S3Client throws explicit NoSuchKey on 404 GetObject", async (t) => {
  const configuration = await startMockS3(t, (_req, res) => {
    res.writeHead(404, { "Content-Type": "application/xml" });
    res.end("<Error><Code>NoSuchKey</Code><Message>not found</Message></Error>");
  });
  const client = new NativeR2S3Client({ ...configuration, maxAttempts: 1 });
  await assert.rejects(
    () => client.send(new NativeGetObjectCommand({ Bucket: "bucket", Key: "missing" })),
    (error) => error.name === "NoSuchKey" && error.$metadata?.httpStatusCode === 404,
  );
});
