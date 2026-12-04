const assert = require("node:assert/strict");
const test = require("node:test");

require("../../components/dashboard/typescript-require.cjs").installTypeScriptRequire();
const { createScope } = require("./scope.ts");
const activeScopeCount = () => createScope.activeScopeCount();
const activeScopeResourceCount = () => createScope.activeResourceCount();

test("Scope disposes children and defers in strict LIFO order and is idempotent", () => {
  const baselineScopes = activeScopeCount();
  const baselineResources = activeScopeResourceCount();
  const events = [];

  const root = createScope("app", "root");
  root.defer(() => events.push("root-1"));
  root.defer(() => events.push("root-2"));

  const childA = root.child("account", "child-a");
  childA.defer(() => events.push("a-1"));
  childA.defer(() => events.push("a-2"));

  const childB = root.child("space", "child-b");
  childB.defer(() => events.push("b-1"));

  assert.equal(root.alive, true);
  assert.equal(root.signal.aborted, false);
  assert.equal(root.liveResourceCount(), 5);
  assert.equal(activeScopeCount(), baselineScopes + 3);
  assert.equal(activeScopeResourceCount(), baselineResources + 5);

  root.dispose();
  root.dispose(); // idempotent second call

  assert.equal(root.alive, false);
  assert.equal(root.signal.aborted, true);
  assert.equal(childA.alive, false);
  assert.equal(childB.alive, false);
  assert.deepEqual(events, ["b-1", "a-2", "a-1", "root-2", "root-1"]);
  assert.equal(root.liveResourceCount(), 0);
  assert.equal(activeScopeCount(), baselineScopes);
  assert.equal(activeScopeResourceCount(), baselineResources);
});

test("defer on an already-disposed scope runs immediately and leaks nothing", () => {
  const baselineResources = activeScopeResourceCount();
  const scope = createScope("visit", "dead");
  scope.dispose();

  let ran = 0;
  const cancel = scope.defer(() => {
    ran += 1;
  });
  cancel();
  assert.equal(ran, 1);
  assert.equal(scope.liveResourceCount(), 0);
  assert.equal(activeScopeResourceCount(), baselineResources);
});

test("timeout, interval, raf and listen auto-clean on dispose and deregister on natural firing", async () => {
  const baselineResources = activeScopeResourceCount();
  const scope = createScope("visit", "timers");
  const target = new EventTarget();

  let firedTimeout = 0;
  let cancelledTimeout = 0;
  let firedInterval = 0;
  let firedRaf = 0;
  let receivedEvents = 0;

  scope.timeout(() => {
    firedTimeout += 1;
  }, 5);
  scope.timeout(() => {
    cancelledTimeout += 1;
  }, 60_000);
  scope.interval(() => {
    firedInterval += 1;
  }, 60_000);
  scope.raf(() => {
    firedRaf += 1;
  });
  scope.listen(target, "ping", () => {
    receivedEvents += 1;
  });

  target.dispatchEvent(new Event("ping"));
  assert.equal(receivedEvents, 1);

  await new Promise((resolve) => setTimeout(resolve, 25));
  assert.equal(firedTimeout, 1);
  assert.equal(firedRaf, 1);
  // Fired one-shot timeout & raf must have auto-deregistered (3 remain: long timeout, interval, listener).
  assert.equal(scope.liveResourceCount(), 3);

  scope.dispose();
  target.dispatchEvent(new Event("ping"));
  assert.equal(receivedEvents, 1);
  assert.equal(cancelledTimeout, 0);
  assert.equal(firedInterval, 0);
  assert.equal(scope.liveResourceCount(), 0);
  assert.equal(activeScopeResourceCount(), baselineResources);
});

test("objectUrl supports ownership transfer via moveTo without double-revoking", () => {
  const baselineResources = activeScopeResourceCount();
  const revoked = [];
  const origCreate = URL.createObjectURL;
  const origRevoke = URL.revokeObjectURL;
  let nextId = 0;
  URL.createObjectURL = () => `blob:test-${++nextId}`;
  URL.revokeObjectURL = (url) => {
    revoked.push(url);
  };

  try {
    const scopeA = createScope("visit", "a");
    const scopeB = createScope("task", "b");

    const handle = scopeA.objectUrl(new Blob(["hello"]));
    assert.equal(handle.url, "blob:test-1");
    assert.equal(scopeA.liveResourceCount(), 1);
    assert.equal(scopeB.liveResourceCount(), 0);

    handle.moveTo(scopeB);
    assert.equal(scopeA.liveResourceCount(), 0);
    assert.equal(scopeB.liveResourceCount(), 1);

    // Disposing the original scope must NOT revoke the transferred URL.
    scopeA.dispose();
    assert.deepEqual(revoked, []);

    // Disposing the destination scope revokes it exactly once.
    scopeB.dispose();
    assert.deepEqual(revoked, ["blob:test-1"]);

    // Moving to an already-disposed scope revokes immediately.
    const scopeC = createScope("visit", "c");
    const handle2 = scopeC.objectUrl(new Blob(["world"]));
    handle2.moveTo(scopeB);
    assert.deepEqual(revoked, ["blob:test-1", "blob:test-2"]);
    scopeC.dispose();
    assert.deepEqual(revoked, ["blob:test-1", "blob:test-2"]);
    assert.equal(activeScopeResourceCount(), baselineResources);
  } finally {
    URL.createObjectURL = origCreate;
    URL.revokeObjectURL = origRevoke;
  }
});

test("run cancels via AbortSignal and suppresses abort when scope disposes", async () => {
  const scope = createScope("task", "async");
  let sawAbort = false;
  const pending = scope.run(
    (signal) =>
      new Promise((_resolve, reject) => {
        signal.addEventListener("abort", () => {
          sawAbort = true;
          const err = new Error("Aborted");
          err.name = "AbortError";
          reject(err);
        });
      }),
  );

  scope.dispose();
  const result = await pending;
  assert.equal(sawAbort, true);
  assert.equal(result, undefined);
});

test("randomized open/close/nest/transfer/resource sequence leaves zero leaked resources after root dispose", () => {
  const baselineScopes = activeScopeCount();
  const baselineResources = activeScopeResourceCount();

  // Deterministic PRNG (Mulberry32) so failures are 100% reproducible.
  let seed = 0x5c0be123;
  const nextInt = (max) => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (((t ^ (t >>> 14)) >>> 0) % max);
  };

  const origCreate = URL.createObjectURL;
  const origRevoke = URL.revokeObjectURL;
  const liveUrls = new Set();
  let urlSeq = 0;
  URL.createObjectURL = () => {
    const id = `blob:rand-${++urlSeq}`;
    liveUrls.add(id);
    return id;
  };
  URL.revokeObjectURL = (url) => {
    assert.equal(liveUrls.has(url), true, `double-revoked URL ${url}`);
    liveUrls.delete(url);
  };

  try {
    const root = createScope("app", "rand-root");
    const scopes = [root];
    const cancels = [];
    const urls = [];
    const target = new EventTarget();
    const kinds = ["account", "space", "visit", "task"];

    for (let step = 0; step < 500; step += 1) {
      const op = nextInt(9);
      const targetScope = scopes[nextInt(scopes.length)];
      if (op === 0 && scopes.length < 40) {
        scopes.push(targetScope.child(kinds[nextInt(kinds.length)], `s-${step}`));
      } else if (op === 1) {
        cancels.push(targetScope.defer(() => {}));
      } else if (op === 2) {
        cancels.push(targetScope.timeout(() => {}, 60_000));
      } else if (op === 3) {
        cancels.push(targetScope.interval(() => {}, 60_000));
      } else if (op === 4) {
        cancels.push(targetScope.listen(target, "tick", () => {}));
      } else if (op === 5) {
        urls.push(targetScope.objectUrl(new Blob(["x"])));
      } else if (op === 6 && urls.length > 0) {
        urls[nextInt(urls.length)].moveTo(targetScope);
      } else if (op === 7 && cancels.length > 0) {
        cancels[nextInt(cancels.length)]();
      } else if (op === 8 && scopes.length > 1) {
        const idx = 1 + nextInt(scopes.length - 1);
        scopes[idx].dispose();
        scopes.splice(idx, 1);
      }
    }

    root.dispose();

    assert.equal(root.liveResourceCount(), 0);
    assert.equal(liveUrls.size, 0, "every created object URL must be revoked once");
    assert.equal(activeScopeCount(), baselineScopes);
    assert.equal(activeScopeResourceCount(), baselineResources);
  } finally {
    URL.createObjectURL = origCreate;
    URL.revokeObjectURL = origRevoke;
  }
});

test("Scope allocates AbortController lazily and returns an aborted signal after dispose", () => {
  const baselineScopes = activeScopeCount();
  const baselineResources = activeScopeResourceCount();

  const untouched = createScope("visit", "lazy-untouched");
  untouched.dispose();
  assert.equal(untouched.alive, false);
  // Accessing .signal after dispose still returns a valid aborted AbortSignal.
  assert.equal(untouched.signal.aborted, true);
  assert.equal(untouched.signal, untouched.signal);

  const observed = createScope("visit", "lazy-observed");
  const sig = observed.signal;
  assert.equal(sig.aborted, false);
  let abortEvents = 0;
  sig.addEventListener("abort", () => {
    abortEvents += 1;
  });
  observed.dispose();
  assert.equal(sig.aborted, true);
  assert.equal(abortEvents, 1);

  assert.equal(activeScopeCount(), baselineScopes);
  assert.equal(activeScopeResourceCount(), baselineResources);
});
