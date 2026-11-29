import { startPgHubWorker as startHubWorker } from "./agent-launch-postgres.fixture.mjs";
import { assert, json, MOCK_TOKEN, randomUUID } from "./agent-mention-spawn.fixture.mjs";

export const ADMIN_EMAIL = "platform-admin-e2e@example.com";
export const OPERATOR_TOKEN = `operator-${"0123456789abcdef".repeat(4)}`;

export function adminWorkerVars(userId, { email = ADMIN_EMAIL, allowlist = ADMIN_EMAIL } = {}) {
  return {
    XMATRIX_MOCK_AUTH_TOKEN: MOCK_TOKEN,
    XMATRIX_MOCK_AUTH_USER_ID: userId,
    XMATRIX_MOCK_AUTH_EMAIL: email,
    XMATRIX_MOCK_AUTH_NAME: "Platform Admin E2E",
    ...(allowlist === null ? {} : { PLATFORM_ADMIN_EMAILS: allowlist }),
  };
}

export async function adminFixture(userId, options) {
  const worker = await startHubWorker({ vars: adminWorkerVars(userId, options) });
  const auth = { Authorization: `Bearer ${MOCK_TOKEN}` };
  return { worker, auth, jsonAuth: { ...auth, "content-type": "application/json" } };
}

export async function createOpenChannel(worker, jsonAuth, spaceId, prefix) {
  return (await json(await worker.fetch("/api/channels", {
    method: "POST",
    headers: jsonAuth,
    body: JSON.stringify({ spaceId, name: `${prefix}-${randomUUID()}`, mode: "open" }),
  }))).channel;
}

export async function assertNotPlatformAdmin(worker, auth) {
  const me = await json(await worker.fetch("/api/auth/me", { headers: auth }));
  assert.equal(me.capabilities.platformAdmin, false);
}

/**
 * Two mock principals over one Authority, so admin-Space membership can be observed
 * as the only difference between them.
 */
export function twoUserWorkerVars(adminUserId, memberUserId, adminSpaceId) {
  return {
    XMATRIX_MOCK_AUTH_USERS: JSON.stringify({
      "admin-space-token": { id: adminUserId, email: "space-admin@example.com", name: "Space Admin" },
      "outsider-token": { id: memberUserId, email: "outsider@example.com", name: "Outsider" },
    }),
    ...(adminSpaceId === null ? {} : { PLATFORM_ADMIN_SPACE_ID: adminSpaceId }),
  };
}
