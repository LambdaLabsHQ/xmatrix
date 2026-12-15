import assert from "node:assert/strict";
import { createVerify, generateKeyPairSync } from "node:crypto";
import test from "node:test";

import {
  createBranchAtDefault,
  normalizePrivateKeyPem,
  parseArgs,
  signGitHubAppJwt,
  validateBranchName,
} from "./new-branch.mjs";

const { privateKey, publicKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs1", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" },
});

function jsonResponse(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async text() {
      return JSON.stringify(body);
    },
  };
}

test("signGitHubAppJwt produces a verifiable RS256 token and normalizes escaped newlines", () => {
  const escaped = privateKey.replaceAll("\n", "\\n");
  assert.equal(normalizePrivateKeyPem(escaped).includes("\n"), true);

  const jwt = signGitHubAppJwt({ appId: "5214926", privateKeyPem: escaped, nowSeconds: 1_700_000_000 });
  const [headerB64, payloadB64, sigB64] = jwt.split(".");
  const header = JSON.parse(Buffer.from(headerB64, "base64url").toString("utf8"));
  const payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
  assert.deepEqual(header, { alg: "RS256", typ: "JWT" });
  assert.deepEqual(payload, { iat: 1_699_999_940, exp: 1_700_000_300, iss: "5214926" });

  const verifier = createVerify("RSA-SHA256");
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  assert.equal(verifier.verify(publicKey, Buffer.from(sigB64, "base64url")), true);
});

test("validateBranchName refuses release lines, refs/, handoff namespace, and invalid git refs", () => {
  assert.equal(validateBranchName("feat/fast-branch"), "feat/fast-branch");
  for (const bad of ["", "main", "beta", "stable", "refs/heads/foo", "xmatrix/handoff/abc", "feat/foo..bar", " feat/a"]) {
    assert.throws(() => validateBranchName(bad), /not a branch name/u, bad);
  }
});

test("createBranchAtDefault mints a repo-scoped token and creates the branch at the current beta tip", async () => {
  const calls = [];
  const tipSha = "1111111111111111111111111111111111111111";
  const fetchImpl = async (url, init) => {
    calls.push({ url, method: init.method, body: init.body ? JSON.parse(init.body) : undefined });
    if (url.endsWith("/repos/LambdaLabsHQ/xmatrix/installation")) return jsonResponse(200, { id: 168616264 });
    if (url.endsWith("/app/installations/168616264/access_tokens")) return jsonResponse(201, { token: "inst-tok" });
    if (url.endsWith("/repos/LambdaLabsHQ/xmatrix")) return jsonResponse(200, { default_branch: "beta" });
    if (url.endsWith("/git/ref/heads/beta")) return jsonResponse(200, { object: { sha: tipSha } });
    if (url.endsWith("/repos/LambdaLabsHQ/xmatrix/git/refs")) return jsonResponse(201, { ref: "refs/heads/fix/demo" });
    throw new Error(`unexpected url: ${url}`);
  };

  const result = await createBranchAtDefault({
    name: "fix/demo",
    privateKeyPem: privateKey,
    fetchImpl,
  });
  assert.deepEqual(result, { status: "created", branch: "fix/demo", sha: tipSha });
  assert.deepEqual(calls[1].body, { repositories: ["xmatrix"], permissions: { contents: "write" } });
  assert.deepEqual(calls[4].body, { ref: "refs/heads/fix/demo", sha: tipSha });
});

test("createBranchAtDefault is idempotent when the branch already sits at main and fails if it diverged", async () => {
  const tipSha = "2222222222222222222222222222222222222222";
  const makeFetch = (existingSha, defaultBranch = "main") => async (url) => {
    if (url.endsWith("/installation")) return jsonResponse(200, { id: 99 });
    if (url.endsWith("/access_tokens")) return jsonResponse(201, { token: "inst-tok" });
    if (url.endsWith("/repos/LambdaLabsHQ/xmatrix")) return jsonResponse(200, { default_branch: defaultBranch });
    if (url.endsWith("/git/ref/heads/main")) return jsonResponse(200, { object: { sha: tipSha } });
    if (url.endsWith("/git/refs")) return jsonResponse(422, { message: "Reference already exists" });
    if (url.endsWith("/git/ref/heads/fix/existing")) return jsonResponse(200, { object: { sha: existingSha } });
    throw new Error(`unexpected url: ${url}`);
  };

  await assert.rejects(createBranchAtDefault({
    name: "fix/existing", privateKeyPem: privateKey, fetchImpl: makeFetch(tipSha, "stable"),
  }), /Unexpected development branch/u);
  const same = await createBranchAtDefault({
    name: "fix/existing",
    privateKeyPem: privateKey,
    fetchImpl: makeFetch(tipSha),
  });
  assert.deepEqual(same, { status: "already_at_default", branch: "fix/existing", sha: tipSha });

  await assert.rejects(
    () => createBranchAtDefault({
      name: "fix/existing",
      privateKeyPem: privateKey,
      fetchImpl: makeFetch("3333333333333333333333333333333333333333"),
    }),
    /already exists at 3333333333333333333333333333333333333333, not at main 2222222222222222222222222222222222222222/u,
  );
});

test("parseArgs parses branch and optional repository flag", () => {
  assert.deepEqual(parseArgs(["feat/a"]), { name: "feat/a", repository: "LambdaLabsHQ/xmatrix" });
  assert.deepEqual(parseArgs(["feat/b", "--repo", "org/repo"]), { name: "feat/b", repository: "org/repo" });
  assert.throws(() => parseArgs([]), /usage:/u);
});
