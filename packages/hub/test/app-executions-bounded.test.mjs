import assert from "node:assert/strict";
import test from "node:test";
import { Hono } from "hono";
import { compileCommonJsSourceModule } from "./support/commonjs-source-module.mjs";

const loadApps = await compileCommonJsSourceModule(new URL("../src/apps.ts", import.meta.url));
const loadRoutes = await compileCommonJsSourceModule(
  new URL("../src/index-routes-auth-space-management.ts", import.meta.url),
);

test("GET /api/spaces/:spaceId/app-executions reads one bounded page and validates limit", async () => {
  const queries = [];
  const apps = loadApps((name) => ({
    "@xmatrix/db": {
      AppControlError: class AppControlError extends Error {},
      PostgresAppRepository: class {
        async listExecutions(input) {
          queries.push(input);
          return {
            executions: [{ id: "exec-1", providerId: "sentry" }],
            // Non-null cursor verifies the route never loops through the full history.
            cursor: JSON.stringify(["2026-12-15T00:00:00.000Z", "exec-1"]),
          };
        }
      },
    },
    "./postgres-authority-http": {
      postgresAuthorityDatabase: () => ({}),
    },
  })[name] ?? {});

  const app = new Hono();
  loadRoutes((name) => ({
    "./apps": apps,
    "./index-shared": {
      requireAuth: async () => ({ id: "user-1" }),
      jsonErrors: async (_c, fn) => fn(),
    },
  })[name] ?? {}).registerIndexRoutesAuthSpaceManagement(app);

  // Default bounded page (200), single query even when cursor is non-null.
  const defaultRes = await app.request("/api/spaces/space-1/app-executions", {}, {});
  assert.equal(defaultRes.status, 200);
  assert.deepEqual(await defaultRes.json(), { executions: [{ id: "exec-1", providerId: "sentry" }] });
  assert.equal(queries.length, 1);
  assert.equal(queries[0].spaceId, "space-1");
  assert.equal(queries[0].actorUserId, "user-1");
  assert.equal(queries[0].cursor, null);
  assert.equal(queries[0].limit, 200);

  // Explicit limit is clamped at MAX_RECENT_APP_EXECUTIONS (500).
  const clampedRes = await app.request("/api/spaces/space-1/app-executions?limit=9999", {}, {});
  assert.equal(clampedRes.status, 200);
  assert.equal(queries.length, 2);
  assert.equal(queries[1].limit, 500);

  // Valid smaller limit is honored.
  const smallRes = await app.request("/api/spaces/space-1/app-executions?limit=25", {}, {});
  assert.equal(smallRes.status, 200);
  assert.equal(queries.length, 3);
  assert.equal(queries[2].limit, 25);

  // Invalid limits are refused with 400 without querying PostgreSQL.
  for (const bad of ["0", "-5", "abc", "1.5"]) {
    const res = await app.request(`/api/spaces/space-1/app-executions?limit=${bad}`, {}, {});
    assert.equal(res.status, 400, `expected 400 for limit=${bad}`);
  }
  assert.equal(queries.length, 3);
});
