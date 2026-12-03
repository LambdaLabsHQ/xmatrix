import assert from "node:assert/strict";
import test from "node:test";
import {
  compareBlockOrder,
  compareBytewise,
  defaultMessagePosition,
  effectiveBlockPosition,
  messagePositionBetween,
  resolveBlockPlacementInMemory,
  resolveReplyPlacementIntent,
  resolveVisualInsertAnchorId,
} from "../dist/index.js";

/**
 * Executable model checker for xMatrix's unified living-document block ordering
 * protocol (core invariants proved by Z3 in `packages/core-mbt/mbt/block_placement.mbt`).
 *
 * Exhaustively explores reachable 1-level document topologies and multi-step
 * stream -> commit / edit / insert / move / attention-shift transitions against
 * an independent reference model of PostgreSQL `resolveBlockPlacement` SQL
 * (`packages/db/src/message-move.ts`).
 */

/**
 * Independent reference implementation of PostgreSQL `message_block_position_anchor_v2`
 * (`packages/db/src/message-move.ts`), operating directly on an unsorted row set
 * exactly as PostgreSQL evaluates the CTEs.
 */
function referenceSqlResolvePlacement(rows, mode, targetId, excludeIds = new Set()) {
  const target = rows.find((r) => r.messageId === targetId && !excludeIds.has(r.messageId));
  if (!target) return undefined;
  const eff = (r) => r.position ?? defaultMessagePosition(r.sequence);
  const targetEff = eff(target);
  const subtreeParent = mode === "under"
    ? (target.parentMessageId ?? target.messageId)
    : (target.parentMessageId == null ? target.messageId : null);

  let lastChildEff = null;
  if (subtreeParent !== null) {
    const children = rows
      .filter((r) => !excludeIds.has(r.messageId) && r.parentMessageId === subtreeParent)
      .sort((a, b) => compareBytewise(eff(b), eff(a)) || compareBytewise(b.messageId, a.messageId));
    if (children.length > 0) lastChildEff = eff(children[0]);
  }

  const resolvedParentId = mode === "under"
    ? (target.parentMessageId ?? target.messageId)
    : (target.parentMessageId ?? null);

  const lo = lastChildEff !== null && compareBytewise(lastChildEff, targetEff) > 0
    ? lastChildEff
    : targetEff;

  const afterLo = rows
    .filter((r) => !excludeIds.has(r.messageId) && compareBytewise(eff(r), lo) > 0)
    .sort((a, b) => compareBytewise(eff(a), eff(b)) || compareBytewise(a.messageId, b.messageId));
  const hi = afterLo.length > 0 ? eff(afterLo[0]) : null;

  let storedPosition = null;
  if (hi !== null) {
    storedPosition = compareBytewise(lo, hi) < 0 ? messagePositionBetween(lo, hi).position : lo;
  }
  return { resolvedParentId, lo, hi, storedPosition };
}

function sqlSortedOrder(rows) {
  return [...rows].sort(compareBlockOrder);
}

function assertOneLevelContiguousSubtrees(ordered, label) {
  const indexById = new Map(ordered.map((b, i) => [b.messageId, i]));
  assert.equal(indexById.size, ordered.length, `duplicate block id: ${label}`);
  for (let i = 0; i < ordered.length; i += 1) {
    const b = ordered[i];
    if (!b.parentMessageId) continue;
    const pIdx = indexById.get(b.parentMessageId);
    assert.ok(pIdx !== undefined && pIdx < i && (ordered[pIdx].parentMessageId ?? null) === null, `invalid parent chain: ${label}`);
    for (let j = pIdx + 1; j < i; j += 1) {
      assert.equal(ordered[j].parentMessageId, b.parentMessageId, `non-contiguous subtree: ${label}`);
    }
  }
}

function stateSignature(ordered) {
  return ordered.map((b) => `${b.messageId}:${b.parentMessageId ?? "-"}`).join("|");
}

test("SQL-isomorphism check (I1-I6): exhaustive 4-block topology BFS verifies stream-to-commit rank invariance, SQL CTE parity, edit immutability, and 1-level subtree contiguity", () => {
  const MAX_BLOCKS = 4;
  const visited = new Set();
  const queue = [{ rows: [], nextSeq: 1, clock: 1 }];
  visited.add("");

  let statesChecked = 0;
  let transitionsChecked = 0;

  while (queue.length > 0) {
    const state = queue.shift();
    const ordered = sqlSortedOrder(state.rows);
    statesChecked += 1;

    assertOneLevelContiguousSubtrees(ordered, `state#${statesChecked}`);

    // In-place edit never mutates document order (Invariant I3).
    const beforeIds = ordered.map((b) => b.messageId);
    for (const block of ordered) {
      const editedRows = state.rows.map((r) =>
        r.messageId === block.messageId ? { ...r, body: `${r.body}!`, editedAt: new Date((state.clock + 10) * 1000).toISOString() } : r,
      );
      assert.deepEqual(sqlSortedOrder(editedRows).map((b) => b.messageId), beforeIds);
    }

    if (state.rows.length >= MAX_BLOCKS) continue;

    const newId = `b${state.nextSeq}`;
    const candidateIntents = [{ kind: "append" }];
    for (const target of ordered) {
      candidateIntents.push({ kind: "insert", mode: "after", targetId: target.messageId });
      candidateIntents.push({ kind: "insert", mode: "under", targetId: target.messageId });
    }

    for (const intent of candidateIntents) {
      transitionsChecked += 1;
      const trace = `${stateSignature(ordered)} --${intent.kind}:${intent.mode ?? ""}:${intent.targetId ?? ""}--> ${newId}`;

      // 1. Live / streaming placement via @xmatrix/protocol algebra
      const liveResolved = resolveBlockPlacementInMemory(ordered, intent);
      assert.ok(liveResolved, `expected resolved placement for ${trace}`);

      // Build live-overlaid document order (streaming reply row with syntheticPosition or tail writing)
      const liveRow = {
        messageId: newId,
        ...(liveResolved.syntheticPosition ? { position: liveResolved.syntheticPosition } : {}),
        ...(liveResolved.resolvedParentId ? { parentMessageId: liveResolved.resolvedParentId } : {}),
        sentAt: new Date((state.clock + 1) * 1000).toISOString(),
        writing: true,
      };
      const liveOrder = sqlSortedOrder([...ordered, liveRow]).map((b) => b.messageId);

      // 2. Visual inline-insert anchor (`LiveBlockEditor` / `RemoteLiveInsertBlock`)
      if (intent.kind === "insert") {
        const anchorParam = intent.mode === "under"
          ? { underBlockId: intent.targetId }
          : { afterBlockId: intent.targetId };
        const visualAnchorId = resolveVisualInsertAnchorId(ordered, anchorParam);
        const visualIdx = visualAnchorId === undefined
          ? ordered.length
          : ordered.findIndex((b) => b.messageId === visualAnchorId) + 1;
        const visualOrder = ordered.map((b) => b.messageId);
        visualOrder.splice(visualIdx, 0, newId);
        assert.deepEqual(visualOrder, liveOrder, `visual inline insert order != live stream order on ${trace}`);
      }

      // 3. Committed placement via independent PostgreSQL SQL reference model
      let committedBlock;
      if (intent.kind === "append") {
        committedBlock = {
          messageId: newId,
          sequence: state.nextSeq,
          position: null,
          parentMessageId: null,
          sentAt: new Date((state.clock + 2) * 1000).toISOString(),
          body: newId,
        };
      } else {
        const sqlRef = referenceSqlResolvePlacement(state.rows, intent.mode, intent.targetId);
        assert.ok(sqlRef, `SQL reference failed for ${trace}`);
        // Invariant I1: exact protocol-to-SQL isomorphism
        assert.equal(liveResolved.resolvedParentId ?? null, sqlRef.resolvedParentId, `parent mismatch on ${trace}`);
        assert.equal(liveResolved.loPosition, sqlRef.lo, `lo mismatch on ${trace}`);
        assert.equal(liveResolved.hiPosition ?? null, sqlRef.hi, `hi mismatch on ${trace}`);
        assert.equal(liveResolved.syntheticPosition ?? null, sqlRef.storedPosition, `position mismatch on ${trace}`);

        committedBlock = {
          messageId: newId,
          sequence: state.nextSeq,
          position: sqlRef.storedPosition,
          parentMessageId: sqlRef.resolvedParentId,
          sentAt: new Date((state.clock + 2) * 1000).toISOString(),
          body: newId,
        };
      }

      const nextRows = [...state.rows, committedBlock];
      const committedOrdered = sqlSortedOrder(nextRows);
      const committedOrder = committedOrdered.map((b) => b.messageId);

      // Invariant I2: Stream-to-commit rank invariance (zero teleport!)
      assert.deepEqual(committedOrder, liveOrder, `stream order != committed order on ${trace}`);
      assert.equal(
        committedOrder.indexOf(newId),
        liveResolved.insertIndex,
        `committed rank != resolved insertIndex on ${trace}`,
      );
      assertOneLevelContiguousSubtrees(committedOrdered, trace);

      // Dedup by structural topology + parent shape so BFS covers every reachable tree exhaustively
      const sig = stateSignature(committedOrdered);
      if (!visited.has(sig)) {
        visited.add(sig);
        queue.push({ rows: nextRows, nextSeq: state.nextSeq + 1, clock: state.clock + 2 });
      }
    }
  }

  assert.ok(statesChecked >= 10 && transitionsChecked >= 25);
});

test("Reply placement intent contract (precedence proved by Z3 in block_placement.mbt)", () => {
  assert.deepEqual(resolveReplyPlacementIntent({ editMessageId: "e1", afterMessageId: "a1", defaultUnderMessageId: "d1" }), { kind: "edit", blockId: "e1", editMode: "replace" });
  assert.deepEqual(resolveReplyPlacementIntent({ coalescedTargetId: "p1", defaultUnderMessageId: "d1" }), { kind: "edit", blockId: "p1", editMode: "append" });
  assert.deepEqual(resolveReplyPlacementIntent({ afterMessageId: "a1", defaultUnderMessageId: "d1" }), { kind: "insert", mode: "after", targetId: "a1" });
  assert.deepEqual(resolveReplyPlacementIntent({ underMessageId: "u1", defaultUnderMessageId: "d1" }), { kind: "insert", mode: "under", targetId: "u1" });
  assert.deepEqual(resolveReplyPlacementIntent({ defaultUnderMessageId: "d1" }), { kind: "insert", mode: "under", targetId: "d1" });
  assert.deepEqual(resolveReplyPlacementIntent({}), { kind: "append" });
});

test("Formal Model Check: chained concurrent live insertions at the same anchor maintain monotonic order without collapsing", () => {
  const ordered = [
    { messageId: "a", sequence: 1, parentMessageId: null, sentAt: "2026-12-02T00:00:01.000Z" },
    { messageId: "a1", sequence: 2, position: "00000000000000000011", parentMessageId: "a", sentAt: "2026-12-02T00:00:02.000Z" },
    { messageId: "b", sequence: 3, parentMessageId: null, sentAt: "2026-12-02T00:00:03.000Z" },
  ];

  // Two concurrent streams both targeting `under:a` chain strictly between `a1` and `b`.
  const first = resolveBlockPlacementInMemory(ordered, { kind: "insert", mode: "under", targetId: "a" });
  const second = resolveBlockPlacementInMemory(
    ordered,
    { kind: "insert", mode: "under", targetId: "a" },
    { loPositionOverride: first.syntheticPosition },
  );
  assert.ok(first.syntheticPosition && second.syntheticPosition);
  assert.ok(compareBytewise(effectiveBlockPosition(ordered[1]), first.syntheticPosition) < 0);
  assert.ok(compareBytewise(first.syntheticPosition, second.syntheticPosition) < 0);
  assert.ok(compareBytewise(second.syntheticPosition, effectiveBlockPosition(ordered[2])) < 0);
});
