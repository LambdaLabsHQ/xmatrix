// Zero-dependency AWS Signature Version 4 S3 client for Cloudflare R2.
//
// Release jobs (receipts, client publish, CLI builds on Linux/macOS/Windows)
// upload and verify release objects with `scripts/r2-release-store.mjs`.
// Keeping the S3 transport on Node 22 built-ins eliminates installing workspace
// node_modules on every release runner solely to reach R2.
import { createHash, createHmac } from "node:crypto";
import { Readable } from "node:stream";

const UNSIGNED_PAYLOAD = "UNSIGNED-PAYLOAD";
const SERVICE = "s3";

function sha256Hex(data) {
  return createHash("sha256").update(data).digest("hex");
}

function hmac(key, data) {
  return createHmac("sha256", key).update(data).digest();
}

export function encodeRfc3986(value) {
  return encodeURIComponent(value).replace(
    /[!'()*]/gu,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

export function encodeS3Path(bucket, key) {
  const segments = [bucket, ...String(key).split("/")].map(encodeRfc3986);
  return `/${segments.join("/")}`;
}

export function canonicalQueryString(params) {
  const entries = Object.entries(params ?? {})
    .filter(([, value]) => value !== undefined && value !== null)
    .map(([key, value]) => [encodeRfc3986(key), encodeRfc3986(String(value))])
    .sort((left, right) => left[0].localeCompare(right[0]) || left[1].localeCompare(right[1]));
  return entries.map(([key, value]) => `${key}=${value}`).join("&");
}

export function formatAmzDate(date = new Date()) {
  return date.toISOString().replace(/[:-]|\.\d{3}/gu, "");
}

export function signAwsV4({
  method,
  url,
  headers = {},
  payloadHash = UNSIGNED_PAYLOAD,
  credentials,
  region = "auto",
  service = SERVICE,
  now = new Date(),
}) {
  const parsed = new URL(url);
  const amzDate = formatAmzDate(now);
  const dateStamp = amzDate.slice(0, 8);
  const canonicalHeadersMap = new Map();
  for (const [key, value] of Object.entries(headers)) {
    if (value === undefined || value === null) continue;
    canonicalHeadersMap.set(key.toLowerCase(), String(value).trim().replace(/\s+/gu, " "));
  }
  canonicalHeadersMap.set("host", parsed.host);
  canonicalHeadersMap.set("x-amz-content-sha256", payloadHash);
  canonicalHeadersMap.set("x-amz-date", amzDate);

  const sortedHeaderNames = [...canonicalHeadersMap.keys()].sort();
  const canonicalHeaders = `${sortedHeaderNames.map((name) => `${name}:${canonicalHeadersMap.get(name)}`).join("\n")}\n`;
  const signedHeaders = sortedHeaderNames.join(";");

  const queryParams = {};
  for (const [key, value] of parsed.searchParams.entries()) {
    queryParams[key] = value;
  }
  const canonicalRequest = [
    method.toUpperCase(),
    parsed.pathname,
    canonicalQueryString(queryParams),
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const kDate = hmac(`AWS4${credentials.secretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, service);
  const kSigning = hmac(kService, "aws4_request");
  const signature = createHmac("sha256", kSigning).update(stringToSign).digest("hex");

  return {
    ...headers,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
    Authorization:
      `AWS4-HMAC-SHA256 Credential=${credentials.accessKeyId}/${credentialScope}, ` +
      `SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
}

export function parseXmlTag(xml, tag) {
  const match = new RegExp(`<${tag}>([^<]*)</${tag}>`, "u").exec(String(xml ?? ""));
  return match ? match[1] : null;
}

function isRetryableStatus(status) {
  return status === 408 || status === 429 || (status >= 500 && status < 600);
}

function isRetryableError(error) {
  if (!error || error.name === "AbortError") return false;
  if (typeof error.$metadata?.httpStatusCode === "number") {
    return isRetryableStatus(error.$metadata.httpStatusCode);
  }
  return error instanceof TypeError || /ECONNRESET|ETIMEDOUT|EAI_AGAIN|socket hang up|fetch failed/iu.test(String(error.message ?? ""));
}

async function parseS3Error(response) {
  const text = await response.text().catch(() => "");
  const code = parseXmlTag(text, "Code") || `HTTP_${response.status}`;
  const message = parseXmlTag(text, "Message") || response.statusText || `HTTP ${response.status}`;
  const error = new Error(`S3 ${code} (${response.status}): ${message}`);
  error.name = code;
  error.$metadata = { httpStatusCode: response.status };
  return error;
}

export class NativeGetObjectCommand {
  constructor(input) {
    this.input = input;
  }
}

export class NativeR2S3Client {
  constructor(configuration) {
    this.configuration = configuration;
    this.fetchImpl = configuration?.fetchImpl ?? globalThis.fetch;
  }

  urlFor(bucket, key, query = {}) {
    const endpoint = String(this.configuration.endpoint ?? "").replace(/\/+$/u, "");
    const qs = canonicalQueryString(query);
    return `${endpoint}${encodeS3Path(bucket, key)}${qs ? `?${qs}` : ""}`;
  }

  async request({ method, bucket, key, query = {}, headers = {}, body, payloadHash, signal }) {
    const url = this.urlFor(bucket, key, query);
    const maxAttempts = Math.max(1, Number(this.configuration?.maxAttempts ?? 1));
    const computedHash = payloadHash ?? (body === undefined ? sha256Hex("") : sha256Hex(body));

    for (let attempt = 1; ; attempt += 1) {
      const signedHeaders = signAwsV4({
        method,
        url,
        headers,
        payloadHash: computedHash,
        credentials: this.configuration.credentials,
        region: this.configuration.region || "auto",
      });
      try {
        const response = await this.fetchImpl(url, {
          method,
          headers: signedHeaders,
          body,
          signal,
        });
        if (response.ok) return response;
        const error = await parseS3Error(response);
        if (attempt >= maxAttempts || !isRetryableStatus(response.status) || signal?.aborted) {
          throw error;
        }
      } catch (error) {
        if (attempt >= maxAttempts || !isRetryableError(error) || signal?.aborted) {
          throw error;
        }
      }
      await new Promise((resolve) => setTimeout(resolve, Math.min(1000 * attempt, 5000)));
    }
  }

  async send(command, { abortSignal } = {}) {
    if (!(command instanceof NativeGetObjectCommand)) {
      throw new Error(`Unsupported native S3 command: ${command?.constructor?.name ?? typeof command}`);
    }
    const { Bucket, Key } = command.input;
    const response = await this.request({
      method: "GET",
      bucket: Bucket,
      key: Key,
      payloadHash: UNSIGNED_PAYLOAD,
      signal: abortSignal,
    });
    return {
      Body: response.body ? Readable.fromWeb(response.body) : null,
      ContentLength: response.headers.get("content-length"),
    };
  }

  destroy() {}
}

function escapeXml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

async function* chunkReadable(readable, partSize) {
  let chunks = [];
  let buffered = 0;
  for await (const raw of readable) {
    const chunk = Buffer.isBuffer(raw) ? raw : Buffer.from(raw);
    chunks.push(chunk);
    buffered += chunk.length;
    while (buffered >= partSize) {
      const combined = chunks.length === 1 ? chunks[0] : Buffer.concat(chunks, buffered);
      yield combined.subarray(0, partSize);
      const rest = combined.subarray(partSize);
      chunks = rest.length > 0 ? [rest] : [];
      buffered = rest.length;
    }
  }
  if (buffered > 0) {
    yield chunks.length === 1 ? chunks[0] : Buffer.concat(chunks, buffered);
  }
}

export class NativeR2Upload {
  constructor({ client, params, partSize = 16 * 1024 * 1024, queueSize = 2, leavePartsOnError = false }) {
    this.client = client;
    this.params = params;
    this.partSize = partSize;
    this.queueSize = Math.max(1, queueSize);
    this.leavePartsOnError = leavePartsOnError;
    this.controller = new AbortController();
    this.uploadId = null;
  }

  async abort() {
    this.controller.abort();
    if (this.uploadId && !this.leavePartsOnError) {
      const id = this.uploadId;
      this.uploadId = null;
      await this.client.request({
        method: "DELETE",
        bucket: this.params.Bucket,
        key: this.params.Key,
        query: { uploadId: id },
      }).catch(() => {});
    }
  }

  async done() {
    const { Bucket, Key, Body, ContentType } = this.params;
    const signal = this.controller.signal;
    const iterator = chunkReadable(Body, this.partSize)[Symbol.asyncIterator]();
    const first = await iterator.next();
    if (first.done) {
      await this.client.request({
        method: "PUT",
        bucket: Bucket,
        key: Key,
        headers: ContentType ? { "content-type": ContentType } : {},
        body: Buffer.alloc(0),
        signal,
      });
      return;
    }
    const second = await iterator.next();
    if (second.done) {
      await this.client.request({
        method: "PUT",
        bucket: Bucket,
        key: Key,
        headers: ContentType ? { "content-type": ContentType } : {},
        body: first.value,
        signal,
      });
      return;
    }

    // Stream exceeds one part: use S3 multipart upload with bounded concurrency.
    const initiated = await this.client.request({
      method: "POST",
      bucket: Bucket,
      key: Key,
      query: { uploads: "" },
      headers: ContentType ? { "content-type": ContentType } : {},
      body: Buffer.alloc(0),
      signal,
    });
    const initXml = await initiated.text();
    const uploadId = parseXmlTag(initXml, "UploadId");
    if (!uploadId) throw new Error("S3 CreateMultipartUpload returned no UploadId");
    this.uploadId = uploadId;

    const completedParts = [];
    const inFlight = new Set();
    let partNumber = 0;

    const uploadPart = async (num, buffer) => {
      const res = await this.client.request({
        method: "PUT",
        bucket: Bucket,
        key: Key,
        query: { partNumber: String(num), uploadId },
        body: buffer,
        signal,
      });
      const etag = res.headers.get("etag");
      if (!etag) throw new Error(`S3 UploadPart ${num} returned no ETag`);
      completedParts.push({ partNumber: num, etag });
    };

    const schedulePart = async (buffer) => {
      while (inFlight.size >= this.queueSize) {
        await Promise.race(inFlight);
      }
      partNumber += 1;
      const promise = uploadPart(partNumber, buffer);
      const tracked = promise.finally(() => inFlight.delete(tracked));
      inFlight.add(tracked);
    };

    try {
      await schedulePart(first.value);
      await schedulePart(second.value);
      for (;;) {
        const next = await iterator.next();
        if (next.done) break;
        await schedulePart(next.value);
      }
      await Promise.all(inFlight);
      completedParts.sort((left, right) => left.partNumber - right.partNumber);
      const xmlBody = Buffer.from(
        `<CompleteMultipartUpload>${completedParts
          .map((part) => `<Part><PartNumber>${part.partNumber}</PartNumber><ETag>${escapeXml(part.etag)}</ETag></Part>`)
          .join("")}</CompleteMultipartUpload>`,
        "utf8",
      );
      await this.client.request({
        method: "POST",
        bucket: Bucket,
        key: Key,
        query: { uploadId },
        headers: { "content-type": "application/xml" },
        body: xmlBody,
        signal,
      });
      this.uploadId = null;
    } catch (error) {
      await Promise.allSettled(inFlight);
      await this.abort();
      throw error;
    }
  }
}
