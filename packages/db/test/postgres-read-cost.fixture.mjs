import assert from "node:assert/strict";
import { boundedPostgresTransaction, explainPlanNodes } from "./postgres-database.fixture.mjs";

// PostgreSQL reports rounded averages per loop. Charge the loops themselves,
// all reported output rows and all discarded rows, including join filters.
// This is a reproducible work metric, not an estimate of milliseconds.
export function readPlanWork({ root, nodes }) {
  const rowWork = nodes.reduce((total, node) => total + node["Actual Loops"] * (
    1 + node["Actual Rows"] + (node["Rows Removed by Filter"] ?? 0)
    + (node["Rows Removed by Join Filter"] ?? 0) + (node["Rows Removed by Index Recheck"] ?? 0)
  ), 0);
  // BUFFERS is inclusive of children. Count only the root.
  const bufferAccesses = root["Shared Hit Blocks"] + root["Shared Read Blocks"]
    + root["Local Hit Blocks"] + root["Local Read Blocks"];
  return { rowWork, bufferAccesses };
}

// Use a dedicated client. Record every statement of the serial read, then
// replay its actual SQL and parameters outside the timed interval. Ignore
// neither added queries nor queries that return few rows after a large join.
export async function checkReadBudget(client, budget, read) {
  const tx = boundedPostgresTransaction(client);
  const statements = [];
  const cost = { trips: 0, rows: 0, receivedBytes: 0, rowWork: 0, bufferAccesses: 0 };
  const started = performance.now();
  const result = await read({
    async query(statement) {
      assert.equal(statement.name, budget.queries[statements.length], "unexpected serial SQL read");
      statements.push(statement);
      const before = client.connection.stream.bytesRead;
      const rows = await tx.query(statement);
      cost.receivedBytes += client.connection.stream.bytesRead - before;
      cost.rows += rows.length;
      return rows;
    },
  });
  const wallUs = Math.ceil((performance.now() - started) * 1_000);
  cost.trips = statements.length;
  assert.deepEqual(statements.map(s => s.name), budget.queries);
  for (const { text, values } of statements) {
    const work = readPlanWork(await explainPlanNodes(client, text, values));
    cost.rowWork += work.rowWork;
    cost.bufferAccesses += work.bufferAccesses;
  }
  for (const [metric, observed] of Object.entries(cost)) {
    const limit = metric === "trips" ? budget.queries.length : budget[metric];
    assert.ok(Number.isSafeInteger(observed) && observed >= 0 && Number.isSafeInteger(limit) && observed <= limit,
      `${budget.queries.join(" -> ")}: ${metric}=${observed} exceeds ${limit} (${JSON.stringify(cost)})`);
  }
  return { result, cost, wallUs };
}
