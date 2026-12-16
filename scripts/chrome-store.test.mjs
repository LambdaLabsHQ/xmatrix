import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { parse } from "yaml";
import { submitChrome, verifyPackage } from "./chrome-store.mjs";

const itemId = "kaickfjmldmlelnfijaahialjpnebnak";
const name = `publishers/example/items/${itemId}`;
const version = "5.1.22";
const revision = (state, crxVersion) => ({ state, distributionChannels: [{ crxVersion }] });
const live = { publishedItemRevisionStatus: revision("PUBLISHED", "1.1.8") };
const pending = (v) => ({ ...live, submittedItemRevisionStatus: revision("PENDING_REVIEW", v) });
const uploaded = { uploadState: "SUCCEEDED", crxVersion: version };
const bytes = Buffer.from("test archive");

function store(...responses) {
  const calls = [];
  return {
    calls,
    submit: (overrides = {}) => submitChrome({
      version, publisher: "example", token: "test", bytes, wait: async () => {},
      request: async (url, options) => {
        calls.push({ url, ...options });
        const data = responses.shift();
        assert.ok(data, "unexpected store request");
        return data instanceof Response ? data : Response.json({ name, itemId, ...data });
      },
      ...overrides,
    }),
  };
}

test("only the stable Web train with a successful receipt may obtain the store identity", () => {
  const { jobs } = parse(readFileSync(new URL("../.github/workflows/production-release.yml", import.meta.url), "utf8"));
  const build = jobs["chrome-package"];
  const publish = jobs["chrome-store"];
  assert.deepEqual(build.permissions, { contents: "read" });
  assert.match(build.if, /needs\.preflight\.outputs\.channel == 'stable' &&/u);
  assert.match(build.if, /needs\.preflight\.outputs\.scope\), ',web,'\)/u);
  assert.match(build.if, /vars\.CHROME_STORE_PUBLISHER_ID != ''/u);
  assert.equal(publish.environment, "production");
  assert.deepEqual(publish.needs, ["preflight", "chrome-package", "deployment-receipt"]);
  assert.match(publish.if, /needs\.chrome-package\.result == 'success' && needs\.deployment-receipt\.result == 'success'/u);
  assert.equal(publish.permissions["id-token"], "write");
  const auth = publish.steps.find((step) => step.uses?.startsWith("google-github-actions/auth@"));
  assert.equal(auth.with.access_token_scopes, "https://www.googleapis.com/auth/chromewebstore");
  assert.equal(auth.with.create_credentials_file, false);
});

test("the digest, root manifest and tagged stable version must all match before upload", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "chrome-submission-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const archive = join(dir, "store.zip");
  const pack = (extra) => {
    writeFileSync(join(dir, "manifest.json"), JSON.stringify({ manifest_version: 3, version, version_name: version,
      host_permissions: ["https://xmatrix-hub.xmatrix.sh/*"], ...extra }));
    execFileSync("zip", ["-q", archive, "manifest.json"], { cwd: dir });
    return { archive, digest: createHash("sha256").update(readFileSync(archive)).digest("hex"), tag: `xmatrix-v${version}+wave.2`, version };
  };
  const valid = pack({});
  assert.deepEqual(verifyPackage(valid), readFileSync(archive));
  assert.throws(() => verifyPackage({ ...valid, tag: "xmatrix-v5.1.22-beta.1" }), /stable tag/u);
  assert.throws(() => verifyPackage({ ...valid, version: "5.1.21" }), /stable tag/u);
  assert.throws(() => verifyPackage({ ...valid, digest: "bad" }), /digest/u);
  for (const field of [{ key: "unpacked" }, { version_name: "5.1.22-preview.1" }, { host_permissions: ["http://localhost/*"] }]) {
    assert.throws(() => verifyPackage(pack(field)), /production Chrome/u);
  }
});

test("upload the verified ZIP, request normal review and confirm the version even if status lags", async () => {
  const api = store(live, uploaded, { state: "PENDING_REVIEW" }, live, pending(version));
  assert.equal(await api.submit(), "PENDING_REVIEW");
  const base = `https://chromewebstore.googleapis.com/v2/${name}`;
  assert.deepEqual(api.calls.map(({ method, url }) => [method, url]), [
    ["GET", base + ":fetchStatus"], ["POST", `https://chromewebstore.googleapis.com/upload/v2/${name}:upload`],
    ["POST", base + ":publish"], ["GET", base + ":fetchStatus"], ["GET", base + ":fetchStatus"],
  ]);
  assert.equal(api.calls[1].body, bytes);
  assert.deepEqual(JSON.parse(api.calls[2].body), { publishType: "DEFAULT_PUBLISH", skipReview: false, blockOnWarnings: true });
  assert.ok(api.calls.every((call) => call.redirect === "error" && call.headers.Authorization === "Bearer test"));
});

test("async uploads must complete before publishing, then the store can already be live", async () => {
  const api = store(live, { uploadState: "IN_PROGRESS" }, { ...live, lastAsyncUploadState: "IN_PROGRESS" },
    { ...live, lastAsyncUploadState: "SUCCEEDED" }, { state: "PUBLISHED" }, { publishedItemRevisionStatus: revision("PUBLISHED", version) });
  assert.equal(await api.submit(), "PUBLISHED");
  assert.equal(api.calls.findIndex(({ url }) => url.endsWith(":publish")), 4);
});

test("replaying a release or encountering an active review leaves the listing alone", async () => {
  for (const [status, expected] of [
    [pending(version), "PENDING_REVIEW"], [pending("5.1.21"), "DEFERRED"],
    [{ publishedItemRevisionStatus: revision("PUBLISHED", version) }, "PUBLISHED"],
    [{ publishedItemRevisionStatus: revision("PUBLISHED", "5.1.100") }, "SUPERSEDED"],
  ]) {
    const api = store(status);
    assert.equal(await api.submit(), expected);
    assert.equal(api.calls.length, 1);
  }
});

test("ambiguous, staged, rejected or mismatched listings never get modified", async () => {
  for (const status of [{}, { ...live, warned: true }, { ...live, takenDown: true }, { ...live, itemId: "other" },
    { ...live, lastAsyncUploadState: "IN_PROGRESS" }, { ...live, submittedItemRevisionStatus: revision("STAGED", version) },
    { ...live, submittedItemRevisionStatus: revision("REJECTED", version) }]) {
    const api = store(status);
    await assert.rejects(api.submit(), /Chrome|submission/u);
    assert.deepEqual(api.calls.map((call) => call.method), ["GET"]);
  }
});

test("an unconfirmed upload or a lost response cannot cause a second mutation", async () => {
  for (const responses of [
    [{ ...uploaded, crxVersion: "5.1.21" }], [{ uploadState: "FAILED" }],
    [{ uploadState: "IN_PROGRESS" }, { ...live, lastAsyncUploadState: "FAILED" }],
    [new Response("private error details", { status: 503 })],
  ]) {
    const api = store(live, ...responses);
    await assert.rejects(api.submit(), /Chrome upload/u);
    assert.equal(api.calls.filter((call) => call.method === "POST").length, 1);
  }
  const api = store(live, uploaded, { state: "PENDING_REVIEW" }, pending("5.1.20"));
  await assert.rejects(api.submit(), /confirm/u);
  assert.equal(api.calls.length, 4);
});
