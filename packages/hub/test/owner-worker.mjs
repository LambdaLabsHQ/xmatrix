import assert from "node:assert/strict";
import http from "node:http";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { createFileScopedHubWorker } from "./e2e-utils.mjs";
import { startPgHubWorker } from "./agent-launch-postgres.fixture.mjs";

const TEST_HUB_ISSUER = "https://xmatrix-hub.test";

export async function startJwtPgHubWorker(extraVars = {}, onStop = undefined) {
  const { publicKey, privateKey } = await generateKeyPair("ES256");
  const publicJwk = { ...(await exportJWK(publicKey)), use: "sig", alg: "ES256" };
  const jwksBody = JSON.stringify({ keys: [publicJwk] });
  const server = http.createServer((_req, res) => {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(jwksBody);
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  const jwksUrl = `http://127.0.0.1:${address.port}/jwks`;
  let worker;
  try {
    worker = await startPgHubWorker({ vars: { ...extraVars, BETTER_AUTH_JWKS_URL: jwksUrl } });
  } catch (error) {
    server.close();
    throw error;
  }
  const origStop = worker.stop.bind(worker);
  Object.defineProperty(worker, "stop", {
    configurable: true,
    value: async (...args) => {
      try {
        return await origStop(...args);
      } finally {
        server.closeAllConnections?.();
        await new Promise((resolve) => server.close(() => resolve()));
        if (onStop) await onStop();
      }
    },
  });
  worker._ownerSignKey = privateKey;
  return worker;
}

export async function signTestOwnerJwt(worker, { userId, email = `${userId}@example.com`, name }) {
  return new SignJWT({
    email,
    user_metadata: { name },
  })
    .setProtectedHeader({ alg: "ES256", typ: "JWT" })
    .setSubject(userId)
    .setIssuer(TEST_HUB_ISSUER)
    .setAudience(TEST_HUB_ISSUER)
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(worker._ownerSignKey);
}

const fileWorker = createFileScopedHubWorker({}, () => startJwtPgHubWorker());

/**
 * A Hub worker whose session is one signed-in owner (real ES256 Better Auth JWT),
 * shared across tests in the same file while giving each call a distinct user id.
 * `call` returns status and parsed JSON; a call with `{ anonymous: true }` sends
 * no session, as a terminal before sign-in does. `name` may be a function of
 * the owner's user id.
 */
export async function withOwnerWorker(name, check) {
  const worker = await fileWorker.get();
  const userId = `owner-user-${crypto.randomUUID()}`;
  const displayName = typeof name === "function" ? name(userId) : name;
  const token = await signTestOwnerJwt(worker, { userId, name: displayName });
  const headers = { Authorization: `Bearer ${token}`, "content-type": "application/json" };
  const call = async (path, { method = "GET", body, bearer, anonymous = false } = {}) => {
    const response = await worker.fetch(path, {
      method,
      headers: anonymous ? { "content-type": "application/json" }
        : bearer ? { ...headers, Authorization: `Bearer ${bearer}` } : headers,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { status: response.status, body: await response.json().catch(() => null) };
  };
  await check({ worker, token, headers, call });
}

/** The caller's personal Space, made on its first call; `null` once the caller has any Space. */
export async function personalSpace(call) {
  const { status, body } = await call("/api/personal-space", { method: "POST" });
  assert.equal(status, 200, JSON.stringify(body));
  return body.space;
}
