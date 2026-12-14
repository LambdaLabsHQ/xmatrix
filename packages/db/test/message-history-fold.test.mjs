import assert from "node:assert/strict";
import { test } from "node:test";

import {
  resolveFoldAwareScanLimit,
  selectFoldAwareHistoryRows,
} from "../dist/message-history-fold.js";

test("resolveFoldAwareScanLimit expands only backward position-order reads and rejects out-of-range bounds", () => {
  assert.equal(
    resolveFoldAwareScanLimit({ limit: 10, order: "position", forward: false, expandFoldedTo: 100 }),
    100,
  );
  assert.equal(
    resolveFoldAwareScanLimit({ limit: 10, order: "position", forward: true, expandFoldedTo: 100 }),
    10,
  );
  assert.equal(
    resolveFoldAwareScanLimit({ limit: 10, order: "sequence", forward: false, expandFoldedTo: 100 }),
    10,
  );
  assert.throws(
    () => resolveFoldAwareScanLimit({ limit: 10, order: "position", forward: false, expandFoldedTo: 101 }),
    /fold scan limit/i,
  );
});

test("selectFoldAwareHistoryRows scans past trailing connector calls while keeping exact prose page sizes", () => {
  const agent = { kind: "agent", identityId: "agent:antigravity", instanceId: "ins-8" };
  // Input rows arrive newest-first from SQL `ORDER BY eff_pos DESC LIMIT scanLimit + 1`.
  const connectorRowsNewestFirst = [
    ...Array.from({ length: 20 }, (_, i) => ({
      id: `call-${20 - i}`,
      body: "@cloudflare:query_database:62f1e0f5/agent-router SELECT 1",
      from: agent,
    })),
    ...Array.from({ length: 15 }, (_, i) => ({
      id: `prose-${15 - i}`,
      body: `Update ${15 - i}`,
      from: agent,
    })),
  ];

  const expanded = selectFoldAwareHistoryRows({
    pageRows: connectorRowsNewestFirst,
    limit: 10,
    scanLimit: 100,
    forward: false,
    classifyRow: (row) => ({ messageId: row.id, body: row.body, from: row.from }),
  });

  // 20 trailing connector calls count as 1 visible block + 9 prose rows = 10 visible blocks (29 raw rows).
  assert.equal(expanded.page.length, 29);
  assert.equal(expanded.page[0].id, "prose-7");
  assert.equal(expanded.page.at(-1).id, "call-20");
  assert.equal(expanded.hasMore, true);

  const proseRowsNewestFirst = Array.from({ length: 15 }, (_, i) => ({
    id: `p-${15 - i}`,
    body: `Prose ${15 - i}`,
    from: agent,
  }));
  const plain = selectFoldAwareHistoryRows({
    pageRows: proseRowsNewestFirst,
    limit: 10,
    scanLimit: 100,
    forward: false,
    classifyRow: (row) => ({ messageId: row.id, body: row.body, from: row.from }),
  });
  assert.equal(plain.page.length, 10);
  assert.equal(plain.page[0].id, "p-6");
  assert.equal(plain.page.at(-1).id, "p-15");
  assert.equal(plain.hasMore, true);
});
