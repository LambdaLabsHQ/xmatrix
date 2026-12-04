import { describe } from "node:test";
import {
  createSpace,
  startPgHubWorker as startHubWorker,
} from "./agent-launch-postgres.fixture.mjs";
import {
  assert,
  json,
  MOCK_TOKEN,
  randomUUID,
  test,
} from "./agent-mention-spawn.fixture.mjs";
import { createAuthorityDatabase, PostgresSpaceControlRepository } from "../../db/dist/index.js";
import { Client } from "pg";
import {
  ADMIN_EMAIL,
  adminFixture,
  adminWorkerVars,
  assertNotPlatformAdmin,
  OPERATOR_TOKEN,
  twoUserWorkerVars,
} from "./platform-admin-overview.fixture.mjs";

describe("platform admin overview access", { concurrency: 2 }, () => {
test("admin reads fail closed when their audit record cannot be written", async () => {
  const userId = `platform-admin-audit-failure-${randomUUID()}`;
  const { worker, auth } = await adminFixture(userId);
  try {
    await createSpace(worker, "Audit failure fixture");
    // Only this worker's disposable database is changed; the test template
    // and other workers retain their audit table.
    const client = new Client({ connectionString: worker.postgresUrl });
    await client.connect();
    try {
      await client.query("ALTER TABLE control.admin_audit_events RENAME TO unavailable_admin_audit_events");
    } finally { await client.end(); }
    for (const route of ["/api/admin/overview", `/api/admin/users/${userId}`, "/api/admin/audit",
      "/api/admin/spaces/any-space", "/api/admin/operations"]) {
      const response = await worker.fetch(route, { headers: auth });
      assert.equal(response.status, 500, `${route} must refuse an unaudited read`);
      const body = await response.json();
      assert.equal(body.overview, undefined);
      assert.equal(body.detail, undefined);
      assert.equal(body.events, undefined);
      assert.equal(body.operations, undefined);
    }
  } finally { await worker.stop(); }
});

test("a signed-in user off the allowlist cannot read the platform overview", async () => {
  const userId = `platform-admin-denied-${randomUUID()}`;
  const worker = await startHubWorker({
    vars: {
      ...adminWorkerVars(userId, {
        email: "not-an-operator@example.com",
        allowlist: `${ADMIN_EMAIL}, other-operator@example.com`,
      }),
      CONTROL_PLANE_OPERATOR_TOKEN: OPERATOR_TOKEN,
    },
  });
  try {
    const auth = { Authorization: `Bearer ${MOCK_TOKEN}` };
    await assertNotPlatformAdmin(worker, auth);

    const response = await worker.fetch("/api/admin/overview", { headers: auth });
    assert.equal(response.status, 403);
    assert.equal((await worker.fetch(`/api/admin/users/${userId}`, { headers: auth })).status, 403);
    assert.equal((await worker.fetch("/api/admin/audit", { headers: auth })).status, 403);
    assert.equal((await worker.fetch("/api/admin/spaces/any-space", { headers: auth })).status, 403);
    assert.equal((await worker.fetch("/api/admin/operations", { headers: auth })).status, 403);

    const unauthenticated = await worker.fetch("/api/admin/overview");
    assert.equal(unauthenticated.status, 401);

    // The machine operator token opens only the partition operator routes.
    const operator = await worker.fetch("/api/admin/overview",
      { headers: { Authorization: `Bearer ${OPERATOR_TOKEN}` } });
    assert.equal(operator.status, 401);
  } finally {
    await worker.stop();
  }
});

test("an unconfigured allowlist grants the platform overview to nobody", async () => {
  const userId = `platform-admin-unset-${randomUUID()}`;
  const worker = await startHubWorker({
    vars: adminWorkerVars(userId, { allowlist: null }),
  });
  try {
    const auth = { Authorization: `Bearer ${MOCK_TOKEN}` };
    await assertNotPlatformAdmin(worker, auth);
    assert.equal((await worker.fetch("/api/admin/overview", { headers: auth })).status, 403);
  } finally {
    await worker.stop();
  }
});

test("membership of the pinned admin Space grants the platform overview", async () => {
  const adminUserId = `platform-admin-space-${randomUUID()}`;
  const outsiderUserId = `platform-outsider-${randomUUID()}`;
  // The deployment pins the admin Space by id before the Space exists.
  const adminSpaceId = `platform-admin-${randomUUID()}`;
  const worker = await startHubWorker({
    vars: twoUserWorkerVars(adminUserId, outsiderUserId, adminSpaceId),
  });
  try {
    const adminAuth = { Authorization: "Bearer admin-space-token" };
    const outsiderAuth = { Authorization: "Bearer outsider-token" };
    const database = createAuthorityDatabase({ connectionString: worker.postgresUrl, shardId: "shard-0" });
    const session = database.openSession();
    try {
      await new PostgresSpaceControlRepository(session, "shard-0").createSpace({
        requestId: "admin-space", commandId: "admin-space", spaceId: adminSpaceId,
        ownerUserId: adminUserId, name: "Platform admins",
      });
    } finally { await session.close(); }
    await createSpace(worker, "Outsider's own", "outsider-token");

    const adminMe = await json(await worker.fetch("/api/auth/me", { headers: adminAuth }));
    assert.equal(adminMe.capabilities.platformAdmin, true);
    const { overview } = await json(await worker.fetch("/api/admin/overview", { headers: adminAuth }));
    assert.ok(overview.totals.users >= 2, "both principals are counted");

    // Membership of some other Space is not membership of the admin Space.
    const outsiderMe = await json(await worker.fetch("/api/auth/me", { headers: outsiderAuth }));
    assert.equal(outsiderMe.capabilities.platformAdmin, false);
    assert.equal((await worker.fetch("/api/admin/overview", { headers: outsiderAuth })).status, 403);
  } finally {
    await worker.stop();
  }
});

test("a pinned admin Space that does not exist grants nothing", async () => {
  const adminUserId = `platform-admin-missing-space-${randomUUID()}`;
  const outsiderUserId = `platform-outsider-${randomUUID()}`;
  const worker = await startHubWorker({
    vars: twoUserWorkerVars(adminUserId, outsiderUserId, `space:absent-${randomUUID()}`),
  });
  try {
    const adminAuth = { Authorization: "Bearer admin-space-token" };
    await json(await worker.fetch("/api/spaces", { headers: adminAuth }));

    const me = await json(await worker.fetch("/api/auth/me", { headers: adminAuth }));
    assert.equal(me.capabilities.platformAdmin, false);
    assert.equal((await worker.fetch("/api/admin/overview", { headers: adminAuth })).status, 403);
  } finally {
    await worker.stop();
  }
});
});
