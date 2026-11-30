const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const { createScope } = require("../../lib/lifecycle/scope.ts");
const {
  boundedConcurrency,
  createAttachmentUploadRegistry,
  planAttachmentIntake,
} = require("./composer-attachment-intake.ts");

let idCounter = 0;

function plan(overrides = {}) {
  idCounter = 0;
  return planAttachmentIntake({
    candidates: [],
    attachmentsEnabled: true,
    maxBytes: 64_000_000,
    maxBytesLabel: "64 MB",
    kindOf: (file) => (file.type?.startsWith("image/") ? "image" : "file"),
    nameOf: (kind) => (kind === "image" ? "image" : "attachment"),
    makeId: () => `id-${(idCounter += 1)}`,
    ...overrides,
  });
}

function candidate(name, size, extra = {}) {
  return { file: { name, size, type: extra.type || "application/pdf" }, ...extra };
}

test("every accepted file gets a row before anything can await", () => {
  const result = plan({
    candidates: [candidate("a.pdf", 10), candidate("b.png", 20, { type: "image/png" })],
  });

  assert.equal(result.error, null);
  assert.deepEqual(
    result.entries.map((entry) => [entry.id, entry.name, entry.kind, entry.rejection]),
    [
      ["id-1", "a.pdf", "file", null],
      ["id-2", "b.png", "image", null],
    ],
    "planning is synchronous and total: the caller can render rows with no await in between"
  );
});

test("a rejected file still gets a row that says why", () => {
  const result = plan({
    candidates: [
      candidate("photos", 0, { isDirectory: true }),
      candidate("empty.txt", 0),
      candidate("huge.mov", 99_000_000, { type: "video/quicktime" }),
    ],
  });

  assert.deepEqual(
    result.entries.map((entry) => entry.rejection),
    ["Folders can't be attached — zip it first.", "This file is empty.", "File must be 64 MB or smaller."],
    "a file that can never upload must explain itself on screen instead of vanishing"
  );
});

test("a dropped folder is named as a folder, not as an empty file", () => {
  const [entry] = plan({ candidates: [candidate("src", 0, { isDirectory: true })] }).entries;
  assert.match(entry.rejection, /Folders/, "the OS hands a folder over as a zero-byte file");
});

test("a batch of any size is taken whole", () => {
  const result = plan({
    candidates: Array.from({ length: 40 }, (_, index) => candidate(`f${index}.pdf`, 10)),
  });

  assert.equal(result.entries.length, 40);
  assert.equal(result.error, null);
});

test("intake before attachments are ready reports the thread, not silence", () => {
  const result = plan({ candidates: [candidate("a.pdf", 1)], attachmentsEnabled: false });
  assert.deepEqual(result.entries, []);
  assert.match(result.error, /Preparing the thread/);
});

test("an empty drop is a no-op rather than an error", () => {
  const result = plan({ candidates: [], attachmentsEnabled: false });
  assert.deepEqual(result.entries, []);
  assert.equal(result.error, null);
});

test("a queued task cancelled before it starts never becomes live", () => {
  const scope = createScope("visit", "test-queued");
  const registry = createAttachmentUploadRegistry(scope);
  registry.begin("a");

  registry.cancel("a"); // still waiting behind the concurrency gate: no request exists
  assert.equal(registry.isLive("a"), false);
  assert.equal(scope.liveResourceCount(), 0);
  scope.dispose();
});

test("a task cancelled while compressing never becomes live", () => {
  const scope = createScope("visit", "test-compress");
  const registry = createAttachmentUploadRegistry(scope);
  registry.begin("a");
  assert.equal(registry.isLive("a"), true, "compression has started");

  registry.cancel("a"); // no XHR yet — compression is pure main-thread work
  assert.equal(registry.isLive("a"), false);
  scope.dispose();
});

test("a finished upload waiting its turn to commit is still cancellable", () => {
  const scope = createScope("visit", "test-commit-wait");
  const registry = createAttachmentUploadRegistry(scope);
  const aborts = [];
  registry.begin("a");
  registry.trackRequest("a", { abort: () => aborts.push("a") });

  // Upload done, waiting for an earlier file in the batch to commit first.
  registry.cancel("a");

  assert.equal(registry.isLive("a"), false, "a removed card must not land in the draft");
  assert.deepEqual(aborts, ["a"]);
  scope.dispose();
});

test("leaving and returning to a channel (A->B->A) disposes the first visit Scope and cannot revive its uploads", () => {
  const baseScopes = createScope.activeScopeCount();
  const baseResources = createScope.activeResourceCount();
  const visitA1 = createScope("visit", "ch-a-1");
  const regA1 = createAttachmentUploadRegistry(visitA1);
  regA1.begin("a");

  visitA1.dispose(); // A → B
  const visitA2 = createScope("visit", "ch-a-2");
  const regA2 = createAttachmentUploadRegistry(visitA2); // B → A

  assert.equal(regA1.isLive("a"), false, "disposing visit A1 kills its uploads permanently");
  assert.equal(regA1.begin("late"), false, "dead visit Scope refuses new uploads");

  assert.equal(regA2.begin("b"), true);
  assert.equal(regA2.isLive("b"), true, "work started after the return is live");
  visitA2.dispose();
  assert.equal(createScope.activeScopeCount(), baseScopes);
  assert.equal(createScope.activeResourceCount(), baseResources);
});

test("a request handed to a dead task is refused, not merely aborted", () => {
  const scope = createScope("visit", "test-refuse");
  const registry = createAttachmentUploadRegistry(scope);
  const aborts = [];
  registry.begin("a");
  registry.cancel("a");

  const live = registry.trackRequest("a", { abort: () => aborts.push("late") });

  assert.equal(
    live,
    false,
    "an unsent request ignores abort(), so the caller has to be told not to send it"
  );
  assert.deepEqual(aborts, ["late"]);
  scope.dispose();
});

test("a live task accepts its request", () => {
  const scope = createScope("visit", "test-accept");
  const registry = createAttachmentUploadRegistry(scope);
  registry.begin("a");
  assert.equal(registry.trackRequest("a", { abort: () => {} }), true);
  scope.dispose();
});

test("disposing the visit Scope aborts everything in flight with zero leaked resources", () => {
  const baseResources = createScope.activeResourceCount();
  const scope = createScope("visit", "test-dispose");
  const registry = createAttachmentUploadRegistry(scope);
  const aborts = [];
  registry.begin("a");
  registry.begin("b");
  registry.trackRequest("a", { abort: () => aborts.push("a") });
  registry.trackRequest("b", { abort: () => aborts.push("b") });

  scope.dispose();
  assert.deepEqual(aborts.sort(), ["a", "b"]);
  assert.equal(createScope.activeResourceCount(), baseResources);
});

test("a task sent with its message outlives visit Scope disposal until cancelled, and reattaching to a dead Scope cancels it", () => {
  const scope = createScope("visit", "test-detach");
  const registry = createAttachmentUploadRegistry(scope);
  const aborts = [];
  registry.begin("sent");
  registry.begin("draft");
  registry.begin("takeback");
  registry.trackRequest("sent", { abort: () => aborts.push("sent") });
  registry.trackRequest("draft", { abort: () => aborts.push("draft") });
  registry.trackRequest("takeback", { abort: () => aborts.push("takeback") });
  assert.equal(registry.detach("sent"), true);
  assert.equal(registry.detach("takeback"), true);

  scope.dispose();
  assert.deepEqual(aborts, ["draft"]);
  assert.equal(registry.isLive("sent"), true, "the message still waits for it");
  assert.equal(registry.isLive("draft"), false);

  // Reattaching into an already-disposed visit Scope cancels immediately.
  assert.equal(registry.reattach("takeback"), false);
  assert.deepEqual(aborts, ["draft", "takeback"]);

  registry.cancel("sent");
  assert.deepEqual(aborts, ["draft", "takeback", "sent"]);
  assert.equal(registry.isLive("sent"), false);
});

test("only a live task can be handed to a message", () => {
  const scope = createScope("visit", "test-detach-dead");
  const registry = createAttachmentUploadRegistry(scope);
  registry.begin("a");
  registry.cancel("a");
  assert.equal(registry.detach("a"), false);
  assert.equal(registry.detach("never-started"), false);
  scope.dispose();
});

test("a settled task is no longer live and releases its Scope disposer", () => {
  const scope = createScope("visit", "test-settle");
  const registry = createAttachmentUploadRegistry(scope);
  registry.begin("a");
  assert.equal(scope.liveResourceCount(), 1);
  registry.settle("a");
  assert.equal(registry.isLive("a"), false, "a committed row must not be committed twice");
  assert.equal(scope.liveResourceCount(), 0);
  scope.dispose();
});

test("bounded concurrency overlaps uploads but never exceeds the limit", async () => {
  const run = boundedConcurrency(2);
  const releases = [];
  let active = 0;
  let peak = 0;

  const tasks = [0, 1, 2, 3, 4].map(() =>
    run(
      () =>
        new Promise((resolve) => {
          active += 1;
          peak = Math.max(peak, active);
          releases.push(() => {
            active -= 1;
            resolve("done");
          });
        })
    )
  );

  await Promise.resolve();
  assert.equal(peak, 2, "only the limit may run at once");

  while (releases.length > 0) {
    releases.shift()();
    await Promise.resolve();
    await Promise.resolve();
  }

  assert.deepEqual(await Promise.all(tasks), ["done", "done", "done", "done", "done"]);
  assert.equal(peak, 2, "the queue must not burst past the limit as slots free up");
});

test("a failed task frees its slot instead of wedging the queue", async () => {
  const run = boundedConcurrency(1);
  const first = run(() => Promise.reject(new Error("upload failed")));
  await assert.rejects(first, /upload failed/);
  assert.equal(await run(() => Promise.resolve("second")), "second");
});

test("a task that throws synchronously also frees its slot", async () => {
  const run = boundedConcurrency(1);
  await assert.rejects(
    run(() => {
      throw new Error("boom");
    }),
    /boom/
  );
  assert.equal(await run(() => Promise.resolve("after")), "after");
});
