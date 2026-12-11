import assert from "node:assert/strict";
import test from "node:test";
import { listRetirableCompletedPageNorns } from "../dist/norn-programs.js";
import { withProgram } from "./space-admission-policy-postgres.fixture.mjs";
import { connectionString } from "./space-secret-postgres.fixture.mjs";

const integration = connectionString || process.env.XMATRIX_REQUIRE_POSTGRES_TEST === "true" ? test : test.skip;

test("XMATRIX-HUB-G2: listRetirableCompletedPageNorns derives governance from data.spaces metadata rather than nonexistent pg.governance", async () => {
  const captured = [];
  const db = {
    async transaction(meta, fn) {
      assert.equal(meta.operation, "norn.retirable-completed-page");
      assert.equal(meta.statement, "single_read");
      return fn({
        async query(spec) {
          captured.push(spec);
          return [{
            space_id: "sp-1",
            page_id: "pg-1",
            page_name: "patrol",
            program_id: "prog-1",
            channel_id: "ch-1",
            source: "after(2026-12-01T00:00Z)->wait",
            authority_user_id: "u-1",
            updated_at: new Date("2026-12-09T00:00:00.000Z"),
            stop_reason: null,
            ended_error: null,
            is_governance: false,
            agent_suggest_only: false,
          }];
        },
      });
    },
  };

  const rows = await listRetirableCompletedPageNorns(db, {
    requestId: "req-g2",
    shardId: "shard-0",
    limit: 10,
    graceMs: 24 * 60 * 60 * 1000,
  });
  assert.equal(captured.length, 1);
  assert.equal(captured[0].name, "norn_retirable_completed_page_v3");
  assert.doesNotMatch(captured[0].text, /\bpg\.governance\b/, "data.pages has no governance column");
  assert.match(captured[0].text, /LEFT JOIN data\.spaces s ON s\.space_id=p\.space_id/);
  assert.match(captured[0].text, /s\.metadata_json->>'governancePageId'/);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].governance, false);
  assert.equal(rows[0].agentSuggestOnly, false);
  assert.equal(rows[0].programId, "prog-1");
});

integration("XMATRIX-HUB-G2: listRetirableCompletedPageNorns runs against real PostgreSQL schema and skips governance and suggest-only pages", () => withProgram(async (f) => {
  await f.client.query(
    `UPDATE data.norn_programs
        SET state='completed', stop_reason=NULL, reported_at=now() - interval '25 hours',
            retired_from_page_at=NULL, updated_at=now() - interval '25 hours'
      WHERE space_id=$1 AND program_id=$2`,
    [f.ids.space, f.program],
  );

  const normal = await listRetirableCompletedPageNorns(f.database, {
    requestId: "req-g2-pg-normal",
    shardId: "shard-0",
    limit: 50,
    graceMs: 24 * 60 * 60 * 1000,
  });
  assert.ok(
    normal.some((row) => row.spaceId === f.ids.space && row.programId === f.program && !row.governance && !row.agentSuggestOnly),
    "completed reported one-shot program past grace on a normal page should be returned",
  );

  // Governance page (stored in data.spaces.metadata_json->>'governancePageId') must be skipped.
  await f.client.query(
    `UPDATE data.spaces SET metadata_json = jsonb_set(COALESCE(metadata_json, '{}'::jsonb), '{governancePageId}', to_jsonb($2::text))
      WHERE space_id=$1`,
    [f.ids.space, f.page],
  );
  const governance = await listRetirableCompletedPageNorns(f.database, {
    requestId: "req-g2-pg-governance",
    shardId: "shard-0",
    limit: 50,
    graceMs: 24 * 60 * 60 * 1000,
  });
  assert.equal(
    governance.some((row) => row.spaceId === f.ids.space && row.programId === f.program),
    false,
    "governance page program must be skipped",
  );

  // Clear governance, enable agent_suggest_only: must also be skipped.
  await f.client.query(`UPDATE data.spaces SET metadata_json='{}'::jsonb WHERE space_id=$1`, [f.ids.space]);
  await f.client.query(`UPDATE data.pages SET agent_suggest_only=true WHERE space_id=$1 AND page_id=$2`, [f.ids.space, f.page]);
  const suggestOnly = await listRetirableCompletedPageNorns(f.database, {
    requestId: "req-g2-pg-suggest",
    shardId: "shard-0",
    limit: 50,
    graceMs: 24 * 60 * 60 * 1000,
  });
  assert.equal(
    suggestOnly.some((row) => row.spaceId === f.ids.space && row.programId === f.program),
    false,
    "agent_suggest_only page program must be skipped",
  );
}));
