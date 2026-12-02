import assert from "node:assert/strict";
import test from "node:test";
import { shouldCoalesceBlockRevision } from "../dist/index.js";

const alice = { kind: "user", id: "user-alice" };
const bob = { kind: "user", id: "user-bob" };
const agent = { kind: "agent", id: "inst-1" };

const latestOf = (overrides = {}) => ({
  revision: 2,
  kind: "edit",
  authors: [alice],
  sourceExecutionId: null,
  updatedAt: "2026-12-02T09:00:00.000Z",
  ...overrides,
});

const incomingOf = (overrides = {}) => ({
  kind: "edit",
  actor: alice,
  sourceExecutionId: null,
  occurredAt: "2026-12-02T09:00:05.000Z",
  ...overrides,
});

test("same author + same sourceExecutionId coalesces regardless of elapsed time", () => {
  assert.equal(
    shouldCoalesceBlockRevision(
      latestOf({ authors: [agent], sourceExecutionId: "exec-42" }),
      incomingOf({ actor: agent, sourceExecutionId: "exec-42", occurredAt: "2026-12-02T09:05:00.000Z" }),
    ),
    true,
  );
});

test("cross-execution edits never coalesce even within 1 second", () => {
  const prev = latestOf({ authors: [agent], sourceExecutionId: "exec-42" });
  assert.equal(
    shouldCoalesceBlockRevision(
      prev,
      incomingOf({ actor: agent, sourceExecutionId: "exec-43", occurredAt: "2026-12-02T09:00:01.000Z" }),
    ),
    false,
  );
  assert.equal(
    shouldCoalesceBlockRevision(
      prev,
      incomingOf({ actor: agent, sourceExecutionId: null, occurredAt: "2026-12-02T09:00:01.000Z" }),
    ),
    false,
  );
});

test("same author without sourceExecutionId enforces exact 60-second boundary", () => {
  const base = latestOf();
  assert.equal(shouldCoalesceBlockRevision(base, incomingOf({ occurredAt: "2026-12-02T09:01:00.000Z" })), true);
  assert.equal(shouldCoalesceBlockRevision(base, incomingOf({ occurredAt: "2026-12-02T09:01:00.001Z" })), false);
  assert.equal(shouldCoalesceBlockRevision(base, incomingOf({ occurredAt: "2026-12-02T08:59:59.999Z" })), false);
});

test("different author or non-edit kinds never coalesce", () => {
  assert.equal(shouldCoalesceBlockRevision(latestOf(), incomingOf({ actor: bob })), false);
  for (const kind of ["create", "recall", "delete", "restore"]) {
    assert.equal(shouldCoalesceBlockRevision(latestOf({ kind }), incomingOf()), false);
  }
  for (const kind of ["recall", "delete", "restore"]) {
    assert.equal(shouldCoalesceBlockRevision(latestOf(), incomingOf({ kind })), false);
  }
});
