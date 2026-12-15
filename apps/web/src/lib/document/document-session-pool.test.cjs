const assert = require("node:assert/strict");
const test = require("node:test");

require("../../components/dashboard/typescript-require.cjs").installTypeScriptRequire();

const { DocumentSessionPool } = require("./document-session-pool.ts");

const USER = { id: "u-1", name: "Daniel", color: "#123456" };

function makeFakeSession(input) {
  const listeners = new Set();
  return {
    input,
    spaceId: input.spaceId,
    pageId: input.pageId,
    token: input.token,
    user: input.user,
    parked: Boolean(input.startParked),
    destroyed: false,
    synced: true,
    connected: true,
    canEdit: true,
    headRevision: 7,
    parkCalls: 0,
    resumeCalls: 0,
    setTokenCalls: [],
    healthy: true,
    canPark() {
      return this.healthy && !this.destroyed;
    },
    park() {
      this.parked = true;
      this.parkCalls += 1;
    },
    resume(nextUser) {
      this.parked = false;
      if (nextUser) this.user = nextUser;
      this.resumeCalls += 1;
    },
    setToken(nextToken) {
      this.token = nextToken;
      this.setTokenCalls.push(nextToken);
    },
    destroy() {
      this.destroyed = true;
    },
    on(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    emit(event) {
      for (const listener of Array.from(listeners)) listener(event);
    },
  };
}

function createTestPool(overrides = {}) {
  const created = [];
  const pool = new DocumentSessionPool({
    maxParked: 4,
    idleTtlMs: 60_000,
    ...overrides,
    createSession: (input) => {
      const session = makeFakeSession(input);
      created.push(session);
      return session;
    },
  });
  const docInput = (pageId, token = "tok-1", spaceId = "s-1") => ({
    spaceId,
    pageId,
    userId: "u-1",
    token,
    user: USER,
  });
  return { pool, created, docInput };
}

test("prewarm starts parked and acquire reuses warm session with resume", () => {
  const { pool, created, docInput } = createTestPool();

  pool.prewarm(docInput("p-1"));
  assert.equal(created.length, 1);
  assert.equal(created[0].parked, true);
  assert.equal(pool.parkedSize, 1);
  assert.equal(pool.activeSize, 0);

  const acquired = pool.acquire(docInput("p-1"));
  assert.equal(acquired.reused, true);
  assert.equal(acquired.session, created[0]);
  assert.equal(created[0].parked, false);
  assert.equal(created[0].resumeCalls, 1);
  assert.equal(pool.parkedSize, 0);
  assert.equal(pool.activeSize, 1);

  pool.release("s-1", "p-1", acquired.session);
  assert.equal(created[0].parkCalls, 1);
  assert.equal(created[0].destroyed, false);
  assert.equal(pool.parkedSize, 1);
  assert.equal(pool.activeSize, 0);

  const reacquired = pool.acquire(docInput("p-1"));
  assert.equal(reacquired.reused, true);
  assert.equal(reacquired.session, created[0]);
  assert.equal(created[0].resumeCalls, 2);

  pool.destroyAll();
  assert.equal(pool.parkedSize, 0);
});

test("LRU eviction destroys oldest parked document when exceeding maxParked", () => {
  const { pool, created, docInput } = createTestPool({ maxParked: 2 });

  pool.prewarm(docInput("p-1"));
  pool.prewarm(docInput("p-2"));
  // Touch p-1 so p-2 becomes the LRU victim
  pool.prewarm(docInput("p-1"));
  pool.prewarm(docInput("p-3"));

  assert.equal(pool.parkedSize, 2);
  assert.equal(created[0].destroyed, false, "p-1 was touched and stays warm");
  assert.equal(created[1].destroyed, true, "p-2 was evicted as LRU");
  assert.equal(created[2].destroyed, false, "p-3 stays warm");

  pool.destroyAll();
});

test("token rotation updates sessions in place while Space or user change clears pool", () => {
  const { pool, created, docInput } = createTestPool();

  pool.prewarm(docInput("p-1", "tok-1"));
  pool.setScope("s-1", "u-1", "tok-2");
  assert.equal(pool.parkedSize, 1);
  assert.equal(created[0].destroyed, false);
  assert.deepEqual(created[0].setTokenCalls, ["tok-2"]);

  // Switching Space destroys both parked and active sessions
  const active1 = pool.acquire(docInput("p-active", "tok-2"));
  assert.equal(pool.activeSize, 1);
  pool.setScope("s-2", "u-1", "tok-2");
  assert.equal(pool.parkedSize, 0);
  assert.equal(pool.activeSize, 0);
  assert.equal(created[0].destroyed, true);
  assert.equal(active1.session.destroyed, true);

  // Clearing scope or destroying all also destroys active sessions
  const active2 = pool.acquire(docInput("p-active-2", "tok-2", "s-2"));
  assert.equal(pool.activeSize, 1);
  pool.setScope(null, null, null);
  assert.equal(pool.activeSize, 0);
  assert.equal(active2.session.destroyed, true);

  const active3 = pool.acquire(docInput("p-active-3", "tok-2", "s-2"));
  assert.equal(pool.activeSize, 1);
  pool.destroyAll();
  assert.equal(pool.activeSize, 0);
  assert.equal(active3.session.destroyed, true);
});

test("concurrent acquire for the same active document reuses the session via ref-counting without duplicate sockets", () => {
  const { pool, created, docInput } = createTestPool();

  const first = pool.acquire(docInput("p-shared"));
  assert.equal(first.reused, false);
  assert.equal(created.length, 1);
  assert.equal(pool.activeSize, 1);

  const second = pool.acquire(docInput("p-shared", "tok-2"));
  assert.equal(second.reused, true);
  assert.equal(second.session, first.session);
  assert.equal(created.length, 1, "must not open a duplicate socket while already active");
  assert.equal(first.session.token, "tok-2");

  // Releasing one borrower keeps the shared session active (not parked or destroyed).
  pool.release("s-1", "p-shared", first.session);
  assert.equal(pool.activeSize, 1);
  assert.equal(pool.parkedSize, 0);
  assert.equal(first.session.parked, false);
  assert.equal(first.session.destroyed, false);

  // Releasing the final borrower parks it cleanly.
  pool.release("s-1", "p-shared", second.session);
  assert.equal(pool.activeSize, 0);
  assert.equal(pool.parkedSize, 1);
  assert.equal(first.session.parked, true);
  assert.equal(first.session.destroyed, false);

  pool.destroyAll();
  assert.equal(first.session.destroyed, true);
});

test("access revocation, session-reset, and explicit evict remove and destroy parked session", () => {
  const { pool, created, docInput } = createTestPool();

  pool.prewarm(docInput("p-1"));
  pool.prewarm(docInput("p-2"));
  pool.prewarm(docInput("p-3"));

  created[0].emit({ type: "access", canRead: false });
  assert.equal(created[0].destroyed, true);
  assert.equal(pool.parkedSize, 2);

  created[1].emit({ type: "session-reset", reason: "crdt_lineage_mismatch" });
  assert.equal(created[1].destroyed, true);
  assert.equal(pool.parkedSize, 1);

  pool.evict("s-1", "p-3");
  assert.equal(created[2].destroyed, true);
  assert.equal(pool.parkedSize, 0);

  pool.destroyAll();
});

test("idle TTL evicts untouched parked sessions automatically", async () => {
  const { pool, created, docInput } = createTestPool({ idleTtlMs: 1_000 });
  pool.prewarm(docInput("p-1"));
  assert.equal(pool.parkedSize, 1);
  await new Promise((resolve) => setTimeout(resolve, 1_050));
  assert.equal(pool.parkedSize, 0);
  assert.equal(created[0].destroyed, true);
});

test("warmSessionPoolBudget caps mobile/coarse-pointer parked WebSockets tightly", () => {
  const { warmSessionPoolBudget } = require("./warm-session-lru-pool.ts");
  const prevWindow = globalThis.window;
  try {
    globalThis.window = {
      matchMedia: (query) => ({ matches: query.includes("max-width: 767px") }),
    };
    assert.deepEqual(warmSessionPoolBudget(), { maxParked: 2, idleTtlMs: 30_000 });

    globalThis.window = {
      matchMedia: (query) => ({ matches: query.includes("pointer: coarse") }),
    };
    assert.deepEqual(warmSessionPoolBudget(), { maxParked: 2, idleTtlMs: 30_000 });

    globalThis.window = {
      matchMedia: () => ({ matches: false }),
    };
    assert.deepEqual(warmSessionPoolBudget(), { maxParked: 6, idleTtlMs: 120_000 });
  } finally {
    globalThis.window = prevWindow;
  }
});

test("revision diffs reuse both exact endpoints and never substitute a stale document", () => {
  const { pool } = createTestPool();
  pool.setScope("s-1", "u-1", "tok-1");
  const base = { body: "first" };
  const next = { body: "second" };
  const other = { body: "other" };
  let calls = 0;
  const compute = (before, after) => {
    calls++;
    return before === after ? [] : [{ before, after }];
  };
  const diff = (from, to) => pool.getRevisionDiff(from, to, compute);
  const expected = diff(base, next);
  assert.deepEqual(expected, [{ before: "first", after: "second" }]);
  assert.equal(diff(base, next), expected);
  assert.equal(calls, 1);
  assert.deepEqual(diff(other, next), [{ before: "other", after: "second" }]);
  assert.deepEqual(diff(next, base), [{ before: "second", after: "first" }]);
  assert.notEqual(diff(base, { ...next }), expected);
  assert.equal(diff(base, next), expected);
  base.body = "corrected";
  assert.deepEqual(diff(base, next), [{ before: "corrected", after: "second" }]);
  next.body = "corrected";
  const empty = diff(base, next);
  assert.deepEqual(empty, []);
  assert.equal(diff(base, next), empty);
  assert.equal(calls, 6);
});

test("revision diffs are released with their reader, Space, or document pool", () => {
  const { pool } = createTestPool();
  const before = { body: "" };
  const after = { body: "first revision" };
  const read = () => pool.getRevisionDiff(before, after, () => []);
  pool.setScope("s-1", "u-1", "tok-1");
  const first = read();
  pool.setScope("s-1", "u-1", "renewed");
  assert.equal(read(), first);
  pool.setScope("s-2", "u-1", "renewed");
  const moved = read();
  assert.notEqual(moved, first);
  pool.setScope("s-2", "u-2", "tok-2");
  const switched = read();
  assert.notEqual(switched, moved);
  pool.destroyAll();
  assert.notEqual(read(), switched);
});
