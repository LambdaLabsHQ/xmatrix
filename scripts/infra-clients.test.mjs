import { createVerify, generateKeyPairSync } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { Readable } from "node:stream";
import { assert, test, withTempDir, writeFixtureFiles } from "./script-test-fixture.mjs";
import { buildWorkerVersionMetadata, createCloudflareWorkersApi, extractUploadedVersionId } from "./cloudflare-workers-api.mjs";
import { formatGitErrorSummary, gitRemote, gitRemoteSync, isGitLeaseConflictError, isTransientGitRemoteError } from "./git-remote.mjs";
import { canonicalQueryString, encodeS3Path, NativeGetObjectCommand, NativeR2S3Client, NativeR2Upload, parseXmlTag, signAwsV4 } from "./r2-sigv4.mjs";
import { ensureMcpEdgePolicy, verifyMcpEdgeAccess } from "./mcp-edge-policy.mjs";
import { createBranchAtDefault, normalizePrivateKeyPem, parseArgs, signGitHubAppJwt, validateBranchName } from "./new-branch.mjs";

test("cloudflare-workers-api parses uploads, talks v4 REST, builds metadata, and guards DO migrations", async () => {
  const id = "3501810e-5a59-406b-ba73-19daa2e380c3";
  assert.equal(extractUploadedVersionId(`Total Upload: 17298 KiB\nWorker Version ID: ${id}\n`), id);
  assert.equal(extractUploadedVersionId("no version printed"), null);
  assert.equal(extractUploadedVersionId("Worker Version ID: not-a-uuid"), null);
  assert.equal(createCloudflareWorkersApi({ accountId: "", apiToken: "tok", workerName: "xmatrix-hub" }), null);

  const calls = [];
  const api = createCloudflareWorkersApi({
    accountId: "acct123",
    apiToken: "cf-token",
    workerName: "xmatrix-hub",
    fetchImpl: async (url, init) => {
      calls.push({ url, method: init.method, auth: init.headers.authorization, body: init.body ? JSON.parse(init.body) : null });
      if (url.endsWith("/deployments") && init.method === "GET") return Response.json({ success: true, result: { deployments: [{ id: "dep-1", versions: [{ version_id: "prev-id", percentage: 100 }] }] } });
      if (url.endsWith("/versions") && init.method === "GET") return Response.json({ success: true, result: { items: [{ id: "next-id", annotations: { "workers/tag": "a".repeat(40) } }] } });
      if (url.endsWith("/versions/next-id")) return Response.json({ success: true, result: { id: "next-id", resources: { bindings: [{ type: "secret_text", name: "XMATRIX_SECRET_CATALOG_KEY" }] } } });
      if (url.endsWith("/secrets") && init.method === "GET") return Response.json({ success: true, result: [{ name: "XMATRIX_SECRET_CATALOG_KEY", type: "secret_text" }] });
      if (url.endsWith("/deployments") && init.method === "POST") return Response.json({ success: true, result: { id: "dep-2" } });
      return Response.json({ success: false, errors: [{ code: 100146, message: "not found" }] }, { status: 404 });
    },
  });
  assert.deepEqual((await api.getCurrentDeployment()).versions, [{ version_id: "prev-id", percentage: 100 }]);
  assert.equal((await api.listVersions())[0].id, "next-id");
  assert.equal((await api.viewVersion("next-id")).resources.bindings[0].name, "XMATRIX_SECRET_CATALOG_KEY");
  assert.deepEqual(await api.listSecrets(), [{ name: "XMATRIX_SECRET_CATALOG_KEY", type: "secret_text" }]);
  await api.createDeployment({ versions: [{ versionId: "next-id", percentage: 10 }, { versionId: "prev-id", percentage: 90 }], message: "canary test" });
  assert.equal(calls.at(-1).auth, "Bearer cf-token");
  assert.deepEqual(calls.at(-1).body, { strategy: "percentage", versions: [{ version_id: "next-id", percentage: 10 }, { version_id: "prev-id", percentage: 90 }], annotations: { "workers/message": "canary test" } });
  await assert.rejects(() => api.viewVersion("missing-id"), /code: 100146/u);

  await withTempDir("xmatrix-cf-upload-", async (dir) => {
    await writeFixtureFiles(dir, { "index.js": "export default { fetch() { return new Response('ok'); } };\n", "index.js.map": '{"version":3}\n', "prompt.md": "# Prompt\n" });
    const config = {
      compatibility_date: "2024-12-01",
      compatibility_flags: ["nodejs_compat"],
      placement: { mode: "smart" },
      observability: { enabled: true },
      vars: { HUB_URL: "https://hub.example", XMATRIX_SENTRY_RELEASE: "xmatrix-v4.16.1-beta.421" },
      durable_objects: { bindings: [{ name: "RELAY", class_name: "Relay" }] },
      r2_buckets: [{ binding: "FILES", bucket_name: "bkt" }],
      hyperdrive: [{ binding: "DB", id: "hd-1" }],
      analytics_engine_datasets: [{ binding: "AE", dataset: "ds" }],
      send_email: [{ name: "MAIL" }],
      version_metadata: { binding: "CF_VERSION_METADATA" },
      migrations: [{ tag: "v45", new_sqlite_classes: ["Relay"] }],
    };
    const meta = buildWorkerVersionMetadata({ config, secrets: { XMATRIX_SECRET_CATALOG_KEY: "secret-val" }, tag: "a".repeat(40), message: "release test" });
    assert.deepEqual(meta.keep_bindings, ["secret_text", "secret_key"]);
    assert.equal("observability" in meta, false);
    assert.ok(meta.bindings.some((b) => b.type === "secret_text" && b.name === "XMATRIX_SECRET_CATALOG_KEY"));
    assert.ok(meta.bindings.some((b) => b.type === "plain_text" && b.name === "XMATRIX_SENTRY_RELEASE"));

    let uploadedForm = null;
    let liveMigration = "v45";
    const upApi = createCloudflareWorkersApi({
      accountId: "acct123",
      apiToken: "cf-token",
      workerName: "xmatrix-hub",
      fetchImpl: async (url, init) => {
        if (url.endsWith("/workers/services/xmatrix-hub") && init.method === "GET") return Response.json({ success: true, result: { default_environment: { script: { migration_tag: liveMigration } } } });
        if (url.endsWith("/versions") && init.method === "POST") { uploadedForm = init.body; return Response.json({ success: true, result: { id: "ver-123" } }); }
        throw new Error(`unexpected ${init.method} ${url}`);
      },
    });
    assert.equal((await upApi.uploadVersion({ bundleDir: dir, config, secrets: { XMATRIX_SECRET_CATALOG_KEY: "secret-val" }, tag: "a".repeat(40), message: "release test" })).id, "ver-123");
    assert.ok(uploadedForm instanceof FormData && uploadedForm.has("metadata") && uploadedForm.has("index.js") && uploadedForm.has("prompt.md") && !uploadedForm.has("index.js.map"));
    liveMigration = "v44";
    await assert.rejects(() => upApi.uploadVersion({ bundleDir: dir, config, secrets: {}, tag: "a".repeat(40) }), /Durable Object migration v45 differs from live v44/u);
  });
});

test("git-remote classifies transient vs permanent/lease errors and retries async and sync with linear backoff", async () => {
  const err = (stderr, extra = {}) => Object.assign(new Error(`Command failed: git\n${stderr}`), { stderr, ...extra });
  for (const s of [
    err("fatal: Failed to connect to github.com port 443: Couldn't connect to server\n"),
    err("fatal: Could not resolve host: github.com\n"),
    err("fatal: The requested URL returned error: 502\n"),
    err("fatal: The requested URL returned error: 503\n"),
    err("error: RPC failed; curl 56 Recv failure: Connection reset by peer\n"),
    err("error: RPC failed; HTTP 500 curl 22\n"),
    err("fatal: OpenSSL SSL_connect: SSL_ERROR_SYSCALL\n"),
    err("fatal: SSL connection timeout\n"),
    err("fatal: HTTP/2 stream 1 was not closed cleanly: INTERNAL_ERROR\n"),
    err("fatal: the remote end hung up unexpectedly\n"),
    err("", { code: "ETIMEDOUT" }),
    err("", { killed: true, signal: "SIGTERM" }),
  ]) {
    assert.equal(isTransientGitRemoteError(s), true, formatGitErrorSummary(s));
    assert.equal(isGitLeaseConflictError(s), false);
  }
  const stale = err(" ! [rejected] abc -> refs/ci-metrics/history (stale info)\n");
  assert.equal(isGitLeaseConflictError(stale), true);
  for (const s of [err("fatal: The requested URL returned error: 403\n"), err("fatal: Authentication failed\n"), err("fatal: Repository not found.\n"), err("fatal: couldn't find remote ref refs/heads/missing\n"), stale, err(" ! [rejected] abc -> refs/heads/beta (non-fast-forward)\n")]) {
    assert.equal(isTransientGitRemoteError(s), false);
  }

  let calls = 0;
  const delays = [];
  const logs = [];
  assert.equal(
    await gitRemote(["ls-remote", "origin", "refs/ci-metrics/history"], {
      attempts: 4,
      delayMs: 100,
      sleep: async (ms) => { delays.push(ms); },
      log: (l) => { logs.push(l); },
      run: async () => (++calls < 3 ? Promise.reject(err("Couldn't connect to server\n")) : { stdout: "abc\tref\n", stderr: "" }),
    }),
    "abc\tref\n",
  );
  assert.deepEqual([calls, delays, logs.length], [3, [100, 200], 2]);
  assert.match(logs[0], /Transient git ls-remote failure \(attempt 1\/4\)/u);

  for (const permanent of [err("fatal: The requested URL returned error: 403\n"), stale]) {
    let n = 0;
    await assert.rejects(gitRemote(["push"], { attempts: 4, delayMs: 10, sleep: async () => { throw new Error("no sleep"); }, log: () => {}, run: async () => { n++; throw permanent; } }), (e) => e === permanent);
    assert.equal(n, 1);
  }
  let tCalls = 0;
  const tDelays = [];
  await assert.rejects(gitRemote(["fetch"], { attempts: 3, delayMs: 25, sleep: async (ms) => { tDelays.push(ms); }, log: () => {}, run: async () => { tCalls++; throw err("fatal: The requested URL returned error: 503\n"); } }), /503/u);
  assert.deepEqual([tCalls, tDelays], [3, [25, 50]]);

  let sCalls = 0;
  const sDelays = [];
  assert.equal(gitRemoteSync(["ls-remote"], { attempts: 4, delayMs: 50, sleep: (ms) => { sDelays.push(ms); }, log: () => {}, run: () => (++sCalls === 1 ? (() => { throw err("Couldn't connect to server\n"); })() : "ok\n") }), "ok\n");
  assert.deepEqual([sCalls, sDelays], [2, [50]]);
  let aCalls = 0;
  assert.throws(() => gitRemoteSync(["ls-remote"], { attempts: 4, delayMs: 50, sleep: () => { throw new Error("no sleep"); }, log: () => {}, run: () => { aCalls++; throw err("Authentication failed\n"); } }), /Authentication failed/u);
  assert.equal(aCalls, 1);
});

test("r2-sigv4 signs requests deterministically and handles single-PUT, multipart, abort, and NoSuchKey", async (t) => {
  assert.equal(encodeS3Path("my-bucket", "a/b c/d!e.tar.gz"), "/my-bucket/a/b%20c/d%21e.tar.gz");
  assert.equal(canonicalQueryString({ uploadId: "abc/1", partNumber: "2" }), "partNumber=2&uploadId=abc%2F1");
  assert.equal(parseXmlTag("<InitiateMultipartUploadResult><UploadId>u-42</UploadId></InitiateMultipartUploadResult>", "UploadId"), "u-42");

  const sigIn = { method: "GET", url: "https://acct.r2.cloudflarestorage.com/xmatrix-release-assets/releases/cli-v1.0.0/xmatrix", credentials: { accessKeyId: "AKIDEXAMPLE", secretAccessKey: "SECRETEXAMPLE" }, region: "auto", now: new Date("2026-12-06T12:00:00Z") };
  const signed = signAwsV4(sigIn);
  assert.equal(signed["x-amz-date"], "20261206T120000Z");
  assert.equal(signed["x-amz-content-sha256"], "UNSIGNED-PAYLOAD");
  assert.match(signed.Authorization, /^AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE\/20261206\/auto\/s3\/aws4_request, SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature=[0-9a-f]{64}$/u);
  assert.equal(signed.Authorization, signAwsV4(sigIn).Authorization);

  const mockS3 = async (handler) => {
    const server = createServer((req, res) => {
      const chunks = [];
      req.on("data", (c) => chunks.push(c));
      req.on("end", () => handler(req, res, Buffer.concat(chunks)));
    }).listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(() => { server.closeAllConnections(); server.close(); });
    return { endpoint: `http://127.0.0.1:${server.address().port}`, region: "auto", credentials: { accessKeyId: "a", secretAccessKey: "s" }, maxAttempts: 2 };
  };

  let attempts = 0;
  let lastReq;
  const cfg1 = await mockS3((req, res, body) => {
    attempts += 1;
    lastReq = { method: req.method, url: req.url, auth: req.headers.authorization, body };
    if (attempts === 1) return res.writeHead(503).end("<Error><Code>ServiceUnavailable</Code></Error>");
    res.writeHead(200, { ETag: '"etag-single"' }).end();
  });
  const payload = Buffer.from("hello release artifact");
  await new NativeR2Upload({ client: new NativeR2S3Client(cfg1), params: { Bucket: "bucket", Key: "prefix/file.json", Body: Readable.from([payload]), ContentType: "application/json" }, partSize: 1024 }).done();
  assert.equal(attempts, 2);
  assert.deepEqual([lastReq.method, lastReq.url, lastReq.body], ["PUT", "/bucket/prefix/file.json", payload]);
  assert.match(lastReq.auth, /^AWS4-HMAC-SHA256 /u);

  const parts = new Map();
  let completedXml = "";
  let abortedId = null;
  let failPart2 = false;
  const cfg2 = await mockS3((req, res, body) => {
    const p = new URL(req.url, "http://localhost");
    if (req.method === "POST" && p.searchParams.has("uploads")) return res.writeHead(200, { "Content-Type": "application/xml" }).end("<InitiateMultipartUploadResult><UploadId>up-99</UploadId></InitiateMultipartUploadResult>");
    if (req.method === "PUT" && p.searchParams.get("uploadId") === "up-99") {
      const num = Number(p.searchParams.get("partNumber"));
      if (failPart2 && num === 2) return res.writeHead(400).end("<Error><Code>BadDigest</Code></Error>");
      parts.set(num, body);
      return res.writeHead(200, { ETag: `"etag-${num}"` }).end();
    }
    if (req.method === "POST" && p.searchParams.get("uploadId") === "up-99") { completedXml = body.toString("utf8"); return res.writeHead(200).end("<CompleteMultipartUploadResult/>"); }
    if (req.method === "DELETE" && p.searchParams.get("uploadId") === "up-99") { abortedId = "up-99"; return res.writeHead(204).end(); }
    res.writeHead(404, { "Content-Type": "application/xml" }).end("<Error><Code>NoSuchKey</Code></Error>");
  });
  const c2 = new NativeR2S3Client({ ...cfg2, maxAttempts: 1 });
  const data = Buffer.alloc(25, 0x61);
  const startUp = () => new NativeR2Upload({ client: c2, params: { Bucket: "bucket", Key: "big.bin", Body: Readable.from([data]), ContentType: "application/octet-stream" }, partSize: 10, queueSize: 2, leavePartsOnError: false });
  await startUp().done();
  assert.deepEqual(Buffer.concat([parts.get(1), parts.get(2), parts.get(3)]), data);
  assert.match(completedXml, /<PartNumber>1<\/PartNumber><ETag>&quot;etag-1&quot;<\/ETag>[\s\S]*<PartNumber>3<\/PartNumber><ETag>&quot;etag-3&quot;<\/ETag>/u);
  failPart2 = true;
  await assert.rejects(() => startUp().done(), /BadDigest/u);
  assert.equal(abortedId, "up-99");
  await assert.rejects(() => c2.send(new NativeGetObjectCommand({ Bucket: "bucket", Key: "missing" })), (e) => e.name === "NoSuchKey" && e.$metadata?.httpStatusCode === 404);
});

test("mcp-edge-policy reconciles exact /mcp BIC rule idempotently, rejects drift/foreign zones, and checks OAuth challenge", async () => {
  const account = "a".repeat(32);
  const zone = "b".repeat(32);
  const ruleset = "c".repeat(32);
  const ruleId = "d".repeat(32);
  const opts = { accountId: account, token: "private-token", hubOrigin: "https://hub.example.com", appOrigin: "https://example.com" };
  const expected = { ref: "xmatrix_mcp_bic_compatibility", expression: '(http.host eq "hub.example.com" and http.request.uri.path eq "/mcp")', action: "skip", action_parameters: { products: ["bic"] }, enabled: true, logging: { enabled: true } };
  const owned = () => ({ ...structuredClone(expected), id: ruleId });
  const entry = (rules) => ({ id: ruleset, kind: "zone", phase: "http_request_firewall_custom", rules });
  const zones = () => [{ hostname: "hub.example.com", zone_name: "example.com", zone_id: zone }];
  const cf = ({ existing = null, zoneRows = zones(), lostReply = false } = {}) => {
    const calls = [];
    let cur = existing;
    return {
      calls,
      fetchImpl: async (url, init) => {
        const p = new URL(url).pathname;
        const body = init.body ? JSON.parse(init.body) : undefined;
        calls.push({ path: p, method: init.method, body });
        assert.equal(init.headers.Authorization, "Bearer private-token");
        if (p.endsWith("/domains")) return Response.json({ success: true, result: zoneRows });
        if (init.method === "GET") return cur ? Response.json({ success: true, result: cur }) : Response.json({ success: false }, { status: 404 });
        cur = p.endsWith("/rules") ? entry([...cur.rules, { ...body, id: ruleId }]) : { ...body, id: ruleset, rules: body.rules.map((r) => ({ ...r, id: ruleId })) };
        if (lostReply) throw new Error("lost after commit");
        return Response.json({ success: true, result: cur });
      },
    };
  };

  const c1 = cf({ existing: entry([{ action: "block", expression: "cf.client.bot eq false" }]) });
  await ensureMcpEdgePolicy({ ...opts, fetchImpl: c1.fetchImpl });
  await ensureMcpEdgePolicy({ ...opts, fetchImpl: c1.fetchImpl });
  const writes = c1.calls.filter((c) => c.method !== "GET");
  assert.equal(writes.length, 1);
  const { description: _d, ...rule } = writes[0].body;
  assert.deepEqual(rule, expected);

  const c2 = cf({ lostReply: true });
  assert.equal((await ensureMcpEdgePolicy({ ...opts, fetchImpl: c2.fetchImpl })).ruleId, ruleId);
  assert.equal(c2.calls.filter((c) => c.method === "POST").length, 1);

  for (const zoneRows of [[], [...zones(), ...zones()], [{ ...zones()[0], zone_name: "foreign.test" }]]) {
    const bad = cf({ zoneRows });
    await assert.rejects(ensureMcpEdgePolicy({ ...opts, fetchImpl: bad.fetchImpl }), /deployment-owned zone/u);
    assert.equal(bad.calls.some((c) => c.method !== "GET"), false);
  }
  await assert.rejects(ensureMcpEdgePolicy({ ...opts, hubOrigin: "https://hub.example.com.evil.test", fetchImpl: cf().fetchImpl }), /production Web zone/u);
  assert.equal((await ensureMcpEdgePolicy({ ...opts, appOrigin: "https://example.page", legacyOrigins: "https://example.com", fetchImpl: cf({ existing: entry([]) }).fetchImpl })).zoneId, zone);

  for (const changed of [{ ...owned(), expression: "true" }, { ...owned(), action_parameters: { products: ["bic"], phases: ["http_ratelimit"] } }, { ...owned(), enabled: false }]) {
    const bad = cf({ existing: entry([changed]) });
    await assert.rejects(ensureMcpEdgePolicy({ ...opts, fetchImpl: bad.fetchImpl }), /refusing to overwrite/u);
    assert.equal(bad.calls.some((c) => c.method !== "GET"), false);
  }
  await assert.rejects(
    ensureMcpEdgePolicy({ ...opts, fetchImpl: async () => Response.json({ success: false, errors: [{ message: "private-token" }] }, { status: 403 }) }),
    (e) => /HTTP 403/u.test(e.message) && !/private-/u.test(e.message),
  );

  await verifyMcpEdgeAccess(opts.hubOrigin, {
    fetchImpl: async (url, init) => {
      assert.equal(String(url), "https://hub.example.com/mcp");
      assert.equal(init.headers["User-Agent"], "Python-urllib/3.12");
      return new Response(null, { status: 401, headers: { "WWW-Authenticate": 'Bearer resource_metadata="https://hub.example.com/.well-known/oauth-protected-resource/mcp"' } });
    },
  });
  for (const status of [200, 403, 401]) {
    await assert.rejects(verifyMcpEdgeAccess(opts.hubOrigin, { attempts: 1, fetchImpl: async () => new Response(null, { status }) }), /OAuth challenge/u);
  }
});

test("new-branch signs RS256 JWTs, validates branch names, parses args, and creates/checks branches idempotently", async () => {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    privateKeyEncoding: { type: "pkcs1", format: "pem" },
    publicKeyEncoding: { type: "spki", format: "pem" },
  });
  const escaped = privateKey.replaceAll("\n", "\\n");
  assert.equal(normalizePrivateKeyPem(escaped).includes("\n"), true);
  const jwt = signGitHubAppJwt({ appId: "5214926", privateKeyPem: escaped, nowSeconds: 1_700_000_000 });
  const [hB64, pB64, sB64] = jwt.split(".");
  assert.deepEqual(JSON.parse(Buffer.from(hB64, "base64url").toString("utf8")), { alg: "RS256", typ: "JWT" });
  assert.deepEqual(JSON.parse(Buffer.from(pB64, "base64url").toString("utf8")), { iat: 1_699_999_940, exp: 1_700_000_300, iss: "5214926" });
  const verifier = createVerify("RSA-SHA256");
  verifier.update(`${hB64}.${pB64}`).end();
  assert.equal(verifier.verify(publicKey, Buffer.from(sB64, "base64url")), true);

  assert.equal(validateBranchName("feat/fast-branch"), "feat/fast-branch");
  for (const bad of ["", "main", "beta", "stable", "refs/heads/foo", "xmatrix/handoff/abc", "feat/foo..bar", " feat/a"]) {
    assert.throws(() => validateBranchName(bad), /not a branch name/u);
  }
  assert.deepEqual(parseArgs(["feat/a"]), { name: "feat/a", repository: "LambdaLabsHQ/xmatrix" });
  assert.deepEqual(parseArgs(["feat/b", "--repo", "org/repo"]), { name: "feat/b", repository: "org/repo" });
  assert.throws(() => parseArgs([]), /usage:/u);

  const jsonRes = (status, body) => ({ ok: status >= 200 && status < 300, status, text: async () => JSON.stringify(body) });
  const tip = "1".repeat(40);
  const calls = [];
  const res = await createBranchAtDefault({
    name: "fix/demo",
    privateKeyPem: privateKey,
    fetchImpl: async (url, init) => {
      calls.push({ url, body: init.body ? JSON.parse(init.body) : undefined });
      if (url.endsWith("/installation")) return jsonRes(200, { id: 168616264 });
      if (url.endsWith("/access_tokens")) return jsonRes(201, { token: "inst-tok" });
      if (url.endsWith("/repos/LambdaLabsHQ/xmatrix")) return jsonRes(200, { default_branch: "beta" });
      if (url.endsWith("/git/ref/heads/beta")) return jsonRes(200, { object: { sha: tip } });
      if (url.endsWith("/git/refs")) return jsonRes(201, { ref: "refs/heads/fix/demo" });
      throw new Error(`unexpected ${url}`);
    },
  });
  assert.deepEqual(res, { status: "created", branch: "fix/demo", sha: tip });
  assert.deepEqual(calls[1].body, { repositories: ["xmatrix"], permissions: { contents: "write" } });
  assert.deepEqual(calls[4].body, { ref: "refs/heads/fix/demo", sha: tip });

  const makeExistingFetch = (existingSha, defaultBranch = "main") => async (url) => {
    if (url.endsWith("/installation")) return jsonRes(200, { id: 99 });
    if (url.endsWith("/access_tokens")) return jsonRes(201, { token: "inst-tok" });
    if (url.endsWith("/repos/LambdaLabsHQ/xmatrix")) return jsonRes(200, { default_branch: defaultBranch });
    if (url.endsWith("/git/ref/heads/main")) return jsonRes(200, { object: { sha: tip } });
    if (url.endsWith("/git/refs")) return jsonRes(422, { message: "Reference already exists" });
    if (url.endsWith("/git/ref/heads/fix/existing")) return jsonRes(200, { object: { sha: existingSha } });
    throw new Error(`unexpected ${url}`);
  };
  await assert.rejects(createBranchAtDefault({ name: "fix/existing", privateKeyPem: privateKey, fetchImpl: makeExistingFetch(tip, "stable") }), /Unexpected development branch/u);
  assert.deepEqual(await createBranchAtDefault({ name: "fix/existing", privateKeyPem: privateKey, fetchImpl: makeExistingFetch(tip) }), { status: "already_at_default", branch: "fix/existing", sha: tip });
  await assert.rejects(createBranchAtDefault({ name: "fix/existing", privateKeyPem: privateKey, fetchImpl: makeExistingFetch("3".repeat(40)) }), /already exists at 3{40}, not at main 1{40}/u);
});
