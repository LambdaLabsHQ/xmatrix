import assert from "node:assert/strict";
import { Client } from "pg";
import { integration, isolatedPostgres } from "./postgres-database.fixture.mjs";
import { createAuthorityDatabase, databaseFailureEvidence } from "../dist/index.js";

// HUB-B0/F1/F3/F4: each read must opt in to origin sampling independently. A
// successful read must still use one connection, and a timeout may retry once.
for (const [operation, name] of [
  ["channel-catalog.page", "channel_catalog_page_flat_all_v14"],
  ["auth.jwks.read", "auth_jwks_read_v1"],
  ["channel.resolve-space", "channel_space_directory_resolve_placed_v1"],
  ["transfer.list", "transfer_list_v2"],
  ["space.get", "space_get_v5"],
]) {
  integration(`${operation} timeouts retain each attempt's live source activity without private data`, async () => {
    const isolated = await isolatedPostgres("read_activity", { migrate: false, runtimeRole: false });
    let samples = 0;
    const database = createAuthorityDatabase({ connectionString: isolated.url.toString(), shardId: `read-activity-${operation}`,
      statementTimeoutMs: 400, clientFactory: config => {
        if (config.application_name === "xmatrix-lock-diagnostic") samples++;
        return new Client(config);
      } });
    try {
      await assert.rejects(database.transaction({ requestId: "private-request", operation,
        statement: "single_read" }, tx => tx.query({ name,
        text: "SELECT pg_sleep(0.75),$1::text AS private_value", values: ["private-parameter"], maxRows: 1 })), error => {
        assert.match(error.message, /Query read timeout/u);
        const attempts = databaseFailureEvidence(error);
        assert.equal(attempts.length, 2, "the existing fresh-connection retry stays bounded");
        for (const attempt of attempts) {
          assert.equal(attempt.code, "QUERY_READ_TIMEOUT");
          assert.equal(attempt.queryWait?.status, "sampled");
          assert.equal(attempt.queryWait.waiter.state, "active");
          assert.equal(attempt.queryWait.waiter.wait, "Timeout");
          assert.ok(attempt.queryWait.waiter.ageMs < 400, "each sample identifies its own attempt");
          assert.deepEqual(attempt.queryWait.blockers, []);
        }
        assert.doesNotMatch(JSON.stringify(attempts), /private-|SELECT|pg_sleep|xmatrix-read|postgres:\/\//u);
        return true;
      });
      assert.equal(samples, 2);
      const fast = createAuthorityDatabase({ connectionString: isolated.url.toString(), shardId: "read-fast",
        clientFactory: config => {
          assert.notEqual(config.application_name, "xmatrix-lock-diagnostic");
          return new Client(config);
        } });
      assert.deepEqual(await fast.transaction({ requestId: "fast", operation, statement: "single_read" },
        tx => tx.query({ name, text: "SELECT 1 AS ok", maxRows: 1 })), [{ ok: 1 }]);
    } finally { await isolated.close(); }
  });
}
