const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const {
  coalesceLiveBlockCommitRequest,
  createLiveBlockWriteLoop,
  planLiveBlockCommit,
  resolveLiveBlockCrdtSyncedAction,
} = require("./live-block-write-pipeline.ts");

function basePlanInput(overrides = {}) {
  return {
    mode: "edit",
    isBoundInsert: false,
    committedOnce: false,
    reason: "pause",
    closeAfter: false,
    rawMd: "Updated prose",
    baselineMarkdown: "Initial prose",
    landedMarkdown: "Initial prose",
    hasUserDocChange: true,
    initialDirty: false,
    totalAttachmentCount: 0,
    pendingAttachmentCount: 0,
    isZeroAgentChannel: false,
    ...overrides,
  };
}

test("coalesceLiveBlockCommitRequest preserves strongest reason, monotonic closeAfter, and latest shortcut body", () => {
  const first = coalesceLiveBlockCommitRequest(null, { reason: "pause", closeAfter: false });
  assert.deepEqual(first, { reason: "pause", closeAfter: false });

  const withBlur = coalesceLiveBlockCommitRequest(first, { reason: "blur", closeAfter: true });
  assert.deepEqual(withBlur, { reason: "blur", closeAfter: true });

  const withShortcut = coalesceLiveBlockCommitRequest(withBlur, {
    reason: "shortcut",
    closeAfter: false,
    shortcutBody: "@claude fix",
  });
  assert.deepEqual(withShortcut, {
    reason: "shortcut",
    closeAfter: true,
    shortcutBody: "@claude fix",
  });

  // Lower-priority pause arriving later must not downgrade shortcut or lose closeAfter/shortcutBody.
  const afterPause = coalesceLiveBlockCommitRequest(withShortcut, { reason: "pause", closeAfter: false });
  assert.deepEqual(afterPause, {
    reason: "shortcut",
    closeAfter: true,
    shortcutBody: "@claude fix",
  });
});

test("planLiveBlockCommit enforces non-Enter command holding, explicit Enter landing, and unbound-draft blur preservation", () => {
  // Unchanged unbound insert draft stays open on blur instead of dismissing.
  assert.deepEqual(
    planLiveBlockCommit(basePlanInput({
      mode: "insert",
      reason: "blur",
      closeAfter: true,
      rawMd: "Draft text",
      baselineMarkdown: "Draft text",
      landedMarkdown: "",
      hasUserDocChange: false,
    })),
    { kind: "noop", shouldDismiss: false },
  );

  // Bare trigger holds on pause.
  assert.deepEqual(
    planLiveBlockCommit(basePlanInput({
      reason: "pause",
      rawMd: "Hello @",
      baselineMarkdown: "Hello",
      landedMarkdown: "Hello",
    })),
    { kind: "hold", shouldDismiss: false },
  );

  // Explicit shortcut lands a summon in a zero-agent channel without suppressing auto-summon.
  const shortcutPlan = planLiveBlockCommit(basePlanInput({
    mode: "insert",
    reason: "shortcut",
    closeAfter: false,
    rawMd: "@claude investigate this",
    baselineMarkdown: "",
    landedMarkdown: "",
    isZeroAgentChannel: true,
  }));
  assert.equal(shortcutPlan.kind, "commit");
  assert.equal(shortcutPlan.suppressAutoSummon, false);
  assert.equal(shortcutPlan.landsInPlace, true);
});

test("a pause, blur or shortcut commits the edit once without a second notification request", () => {
  for (const reason of ["pause", "blur", "shortcut"]) {
    for (const rawMd of ["Initial prose申请发正式", "Initial  prose", "Initial prose。", "**Initial prose**"]) {
      const plan = planLiveBlockCommit(basePlanInput({ mode: "edit", reason, rawMd }));
      assert.equal(plan.kind, "commit");
      assert.equal(Object.hasOwn(plan, "notifyAgents"), false);
      const redundant = planLiveBlockCommit(basePlanInput({
        mode: "edit", reason: "blur", rawMd, baselineMarkdown: rawMd, landedMarkdown: rawMd,
      }));
      assert.equal(redundant.kind, "noop");
    }
  }
});

test("createLiveBlockWriteLoop serializes async commits, drains coalesced requests, and runs onIdle strictly after inFlight clears", async () => {
  const events = [];
  let resolveFirst;
  let commitCount = 0;

  const loop = createLiveBlockWriteLoop({
    execute: (req) => {
      commitCount += 1;
      events.push(`start:${commitCount}:${req.reason}:${req.closeAfter ? "close" : "open"}`);
      if (commitCount === 1) {
        return new Promise((resolve) => {
          resolveFirst = () => {
            events.push("end:1");
            resolve();
          };
        });
      }
      events.push(`end:${commitCount}`);
      return true;
    },
    onIdle: () => {
      events.push(`idle:inFlight=${loop.isInFlight()}`);
    },
    onQueuedShortcut: () => {
      events.push("queued-shortcut");
    },
  });

  // First commit goes in flight.
  assert.equal(loop.submit({ reason: "pause", closeAfter: false }), true);
  assert.equal(loop.isInFlight(), true);

  // Concurrent requests coalesce rather than launching parallel HTTP/CRDT writes.
  assert.equal(loop.submit({ reason: "pause", closeAfter: false }), false);
  assert.equal(loop.submit({ reason: "shortcut", closeAfter: false, shortcutBody: "@claude go" }), false);
  assert.equal(loop.queuedShortcutBody(), "@claude go");
  assert.equal(commitCount, 1);

  // Completing the first commit serially drains the coalesced shortcut, then fires onIdle with inFlight === false.
  resolveFirst();
  await new Promise((resolve) => setTimeout(resolve, 10));

  assert.deepEqual(events, [
    "start:1:pause:open",
    "queued-shortcut",
    "end:1",
    "start:2:shortcut:open",
    "end:2",
    "idle:inFlight=false",
  ]);
  assert.equal(loop.isInFlight(), false);
  assert.equal(loop.queuedShortcutBody(), null);
  loop.stop();
});

test("confirmed typing uses the next microtask, coalesces within a transaction and stops on teardown", async () => {
  const sent = [];
  let text = "查";
  const loop = createLiveBlockWriteLoop({
    execute: () => { sent.push(text); return true; },
    onIdle: () => {},
  });
  const commit = () => loop.submit({ reason: "pause", closeAfter: false });
  loop.scheduleAutoCommit(commit);
  loop.scheduleAutoCommit(commit);
  await Promise.resolve();
  assert.deepEqual(sent, ["查"]);
  text += "一下 @antigravity:37";
  loop.scheduleAutoCommit(commit);
  await Promise.resolve();
  assert.deepEqual(sent, ["查", "查一下 @antigravity:37"]);
  loop.scheduleAutoCommit(commit);
  loop.stop();
  await Promise.resolve();
  assert.equal(sent.length, 2);
  assert.equal(commit(), false);
});

test("createLiveBlockWriteLoop fires onSettled when stop() aborts during an in-flight commit", async () => {
  let resolveInFlight;
  let idleCount = 0;
  let settledCount = 0;
  const loop = createLiveBlockWriteLoop({
    execute: () => new Promise((resolve) => {
      resolveInFlight = resolve;
    }),
    onIdle: () => {
      idleCount += 1;
    },
    onSettled: () => {
      settledCount += 1;
    },
  });

  assert.equal(loop.submit({ reason: "pause", closeAfter: false }), true);
  assert.equal(loop.isInFlight(), true);
  assert.equal(loop.hasQueued(), false);

  loop.stop();
  resolveInFlight();
  await new Promise((resolve) => setTimeout(resolve, 10));

  assert.equal(loop.isInFlight(), false);
  assert.equal(idleCount, 0);
  assert.equal(settledCount, 1);
});

test("planLiveBlockCommit holds emptied co-editable blocks during pause and deletes them on explicit commit/leave", () => {
  // Emptying an existing block holds silently on pause so the user can retype.
  assert.deepEqual(
    planLiveBlockCommit(basePlanInput({
      mode: "edit",
      reason: "pause",
      closeAfter: false,
      rawMd: "   ",
      baselineMarkdown: "Cursor reply",
      landedMarkdown: "Cursor reply",
      hasUserDocChange: true,
      canDeleteEmpty: true,
    })),
    { kind: "hold", shouldDismiss: false },
  );

  // Explicit blur / shortcut / navigate tombstones the emptied block instead of reverting to stale PG text.
  for (const reason of ["blur", "shortcut", "navigate"]) {
    assert.deepEqual(
      planLiveBlockCommit(basePlanInput({
        mode: "edit",
        reason,
        closeAfter: reason !== "navigate",
        rawMd: "",
        baselineMarkdown: "Cursor reply",
        landedMarkdown: "Cursor reply",
        hasUserDocChange: true,
        canDeleteEmpty: true,
      })),
      { kind: "delete_empty", shouldCloseAfter: true },
    );
  }

  // Remaining non-inline file attachments prevent accidental deletion when caption text is cleared.
  assert.equal(
    planLiveBlockCommit(basePlanInput({
      mode: "edit",
      reason: "blur",
      closeAfter: true,
      rawMd: "",
      baselineMarkdown: "Caption",
      landedMarkdown: "Caption",
      hasUserDocChange: true,
      totalAttachmentCount: 1,
      canDeleteEmpty: true,
    })).kind,
    "commit",
  );

  // Non-deletable surfaces (e.g. Memory slices) keep noop semantics.
  assert.deepEqual(
    planLiveBlockCommit(basePlanInput({
      mode: "edit",
      reason: "blur",
      closeAfter: true,
      rawMd: "",
      baselineMarkdown: "Memory slice",
      landedMarkdown: "Memory slice",
      hasUserDocChange: true,
      canDeleteEmpty: false,
    })),
    { kind: "noop", shouldDismiss: true },
  );
});

test("planLiveBlockCommit keeps an empty new-conversation draft open on blur and shortcut while dismissing ordinary empty inserts", () => {
  for (const reason of ["blur", "shortcut"]) {
    assert.deepEqual(
      planLiveBlockCommit(basePlanInput({
        mode: "insert",
        reason,
        closeAfter: true,
        rawMd: "",
        baselineMarkdown: "",
        landedMarkdown: "",
        hasUserDocChange: false,
        startsConversation: true,
      })),
      { kind: "noop", shouldDismiss: false },
    );
  }

  // Ordinary in-channel empty tail/inline insert still dismisses on blur.
  assert.deepEqual(
    planLiveBlockCommit(basePlanInput({
      mode: "insert",
      reason: "blur",
      closeAfter: true,
      rawMd: "",
      baselineMarkdown: "",
      landedMarkdown: "",
      hasUserDocChange: false,
      startsConversation: false,
    })),
    { kind: "noop", shouldDismiss: true },
  );
});

test("createLiveBlockWriteLoop invokes onIdle for synchronous commits and recovers cleanly after async rejection", async () => {
  let idleCount = 0;
  const syncLoop = createLiveBlockWriteLoop({
    execute: () => true,
    onIdle: () => {
      idleCount += 1;
    },
  });
  assert.equal(syncLoop.submit({ reason: "pause", closeAfter: false }), true);
  assert.equal(idleCount, 1);
  syncLoop.stop();

  let asyncIdle = 0;
  const failingLoop = createLiveBlockWriteLoop({
    execute: () => Promise.reject(new Error("transient network error")),
    onIdle: () => {
      asyncIdle += 1;
    },
  });
  assert.equal(failingLoop.submit({ reason: "blur", closeAfter: true }), true);
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(failingLoop.isInFlight(), false);
  assert.equal(asyncIdle, 1);
  failingLoop.stop();
});

test("automatic first saves persist media without launching until the first caption character", () => {
  const photo = `![look.png](xmatrix:channel-media/${"a".repeat(64)}.png)`;
  const plan = (rawMd, overrides = {}) => planLiveBlockCommit(basePlanInput({
    mode: "insert", rawMd, baselineMarkdown: "", landedMarkdown: "", isZeroAgentChannel: true,
    totalAttachmentCount: 1, pendingAttachmentCount: 1, ...overrides,
  }));
  for (const md of ["", photo, photo + "\n\n" + photo]) {
    const result = plan(md);
    assert.equal(result.kind, "commit");
    assert.equal(result.suppressAutoSummon, true);
  }
  assert.equal(plan(photo + "\n\n查").suppressAutoSummon, false);
  assert.equal(plan(photo, { isZeroAgentChannel: false }).suppressAutoSummon, false);
  assert.equal(plan(photo, { reason: "shortcut" }).suppressAutoSummon, false);
});

test("first input and subsequent edits notify once without a second settle write", () => {
  for (const rawMd of ["帮", "查一下 @antigravity:37", "Why?", "> 原文\n\n答"]) {
    for (const mode of ["insert", "edit"]) {
      for (const reason of ["pause", "keepup"]) {
        const request = basePlanInput({ mode, reason, rawMd, isZeroAgentChannel: true });
        const first = planLiveBlockCommit(request);
        assert.equal(first.kind, "commit");
        assert.equal(first.body, rawMd);
        assert.equal(first.suppressAutoSummon, false);
        assert.equal(planLiveBlockCommit({
          ...request, baselineMarkdown: rawMd, landedMarkdown: rawMd,
        }).kind, "noop");
      }
    }
  }
});

test("resolveLiveBlockCrdtSyncedAction re-arms auto-commit after reconnect when already CRDT-attached with dirty edits", () => {
  assert.equal(
    resolveLiveBlockCrdtSyncedAction({
      crdtAttached: false,
      hasUserDocChange: false,
      currentMarkdown: "hello",
      lastConfirmedServerBody: "hello",
    }),
    "attach",
  );
  assert.equal(
    resolveLiveBlockCrdtSyncedAction({
      crdtAttached: true,
      hasUserDocChange: true,
      currentMarkdown: "hello world",
      lastConfirmedServerBody: "hello",
    }),
    "recommit",
  );
  assert.equal(
    resolveLiveBlockCrdtSyncedAction({
      crdtAttached: true,
      hasUserDocChange: false,
      currentMarkdown: "hello world",
      lastConfirmedServerBody: "hello",
    }),
    "noop",
  );
  assert.equal(
    resolveLiveBlockCrdtSyncedAction({
      crdtAttached: true,
      hasUserDocChange: false,
      currentMarkdown: "hello",
      lastConfirmedServerBody: "hello",
    }),
    "noop",
  );

  const viewSrc = fs.readFileSync(path.join(__dirname, "live-block-view.ts"), "utf8");
  assert.ok(
    viewSrc.includes("resolveLiveBlockCrdtSyncedAction("),
    "live-block-view must route CRDT synced events through resolveLiveBlockCrdtSyncedAction",
  );
});
