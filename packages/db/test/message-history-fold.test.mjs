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
      body: "@cloudflare:query_database:acct-123/demo-db SELECT 1",
      from: agent,
    })),
    ...Array.from({ length: 15 }, (_, i) => ({
      id: `prose-${15 - i}`,
      body: `Update ${15 - i}`,
      from: agent,
    })),
  ];

  const selectTailRows = (pageRows) => selectFoldAwareHistoryRows({
    pageRows,
    limit: 10,
    scanLimit: 100,
    forward: false,
    classifyRow: (row) => ({ messageId: row.id, body: row.body, from: row.from }),
  });

  // 20 trailing connector calls count as 1 visible block + 9 prose rows = 10 visible blocks (29 raw rows).
  const expanded = selectTailRows(connectorRowsNewestFirst);
  assert.deepEqual(
    [expanded.page.length, expanded.page[0].id, expanded.page.at(-1).id, expanded.hasMore],
    [29, "prose-7", "call-20", true],
  );

  const plain = selectTailRows(Array.from({ length: 15 }, (_, i) => ({
    id: `p-${15 - i}`,
    body: `Prose ${15 - i}`,
    from: agent,
  })));
  assert.deepEqual(
    [plain.page.length, plain.page[0].id, plain.page.at(-1).id, plain.hasMore],
    [10, "p-6", "p-15", true],
  );
});
