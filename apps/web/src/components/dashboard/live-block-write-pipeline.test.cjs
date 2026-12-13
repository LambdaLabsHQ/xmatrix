const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const {
  coalesceLiveBlockCommitRequest,
  createLiveBlockWriteLoop,
  planLiveBlockCommit,
  questionPauseMs,
} = require("./live-block-write-pipeline.ts");

function basePlanInput(overrides = {}) {
  return {
    mode: "edit",
    isBoundInsert: false,
    committedOnce: false,
    reason: "pause",
    closeAfter: false,
    settleAutoSummon: false,
    rawMd: "Updated prose",
    baselineMarkdown: "Initial prose",
    landedMarkdown: "Initial prose",
    hasUserDocChange: true,
    initialDirty: false,
    totalAttachmentCount: 0,
    pendingAttachmentCount: 0,
    pendingAutoSummonSettle: false,
    isZeroAgentChannel: false,
    isAutoSummonCandidate: false,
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
    isAutoSummonCandidate: true,
  }));
  assert.equal(shortcutPlan.kind, "commit");
  assert.equal(shortcutPlan.suppressAutoSummon, false);
  assert.equal(shortcutPlan.deferAutoSummon, false);
  assert.equal(shortcutPlan.notifyAgents, true);
  assert.equal(shortcutPlan.landsInPlace, true);

  // Pause in a zero-agent channel defers auto-summon and arms settle flush.
  const pauseZeroAgent = planLiveBlockCommit(basePlanInput({
    reason: "pause",
    rawMd: "Please help investigate",
    baselineMarkdown: "",
    landedMarkdown: "",
    isZeroAgentChannel: true,
    isAutoSummonCandidate: true,
  }));
  assert.equal(pauseZeroAgent.kind, "commit");
  assert.equal(pauseZeroAgent.deferAutoSummon, true);
  assert.equal(pauseZeroAgent.nextPendingAutoSummonSettle, true);
  assert.equal(pauseZeroAgent.notifyAgents, false);
});

test("planLiveBlockCommit defers Agent wake on existing-block pause and notifies on calm settle or blur/shortcut", () => {
  // 450ms pause while focused inside an edited block persists silently (`notifyAgents: false`)
  // and arms the calm edit-notify settle timer.
  const silentPause = planLiveBlockCommit(basePlanInput({
    mode: "edit",
    reason: "pause",
    rawMd: "Updated prose with mid-sentence",
    baselineMarkdown: "Initial prose",
    landedMarkdown: "Initial prose",
    hasUserDocChange: true,
    pendingEditNotifySettle: false,
  }));
  assert.equal(silentPause.kind, "commit");
  assert.equal(silentPause.deferEditNotify, true);
  assert.equal(silentPause.nextPendingEditNotifySettle, true);
  assert.equal(silentPause.notifyAgents, false);
  assert.equal(silentPause.settleFlush, false);

  // Calm settle flush after 3.5s with no further text changes wakes Agents once.
  const calmSettle = planLiveBlockCommit(basePlanInput({
    mode: "edit",
    reason: "pause",
    settleEditNotify: true,
    rawMd: "Updated prose with complete sentence.",
    baselineMarkdown: "Updated prose with complete sentence.",
    landedMarkdown: "Updated prose with complete sentence.",
    hasUserDocChange: false,
    pendingEditNotifySettle: true,
  }));
  assert.equal(calmSettle.kind, "commit");
  assert.equal(calmSettle.deferEditNotify, false);
  assert.equal(calmSettle.nextPendingEditNotifySettle, false);
  assert.equal(calmSettle.notifyAgents, true);
  assert.equal(calmSettle.settleFlush, true);

  // Blurring out of the edited block before the 3.5s settle fires wakes Agents immediately.
  const blurNotify = planLiveBlockCommit(basePlanInput({
    mode: "edit",
    reason: "blur",
    closeAfter: true,
    rawMd: "Updated prose with complete sentence.",
    baselineMarkdown: "Updated prose with complete sentence.",
    landedMarkdown: "Updated prose with complete sentence.",
    hasUserDocChange: false,
    pendingEditNotifySettle: true,
  }));
  assert.equal(blurNotify.kind, "commit");
  assert.equal(blurNotify.deferEditNotify, false);
  assert.equal(blurNotify.nextPendingEditNotifySettle, false);
  assert.equal(blurNotify.notifyAgents, true);
  assert.equal(blurNotify.settleFlush, true);

  // Explicit Cmd+Enter shortcut inside an edited block wakes Agents immediately without waiting.
  const shortcutNotify = planLiveBlockCommit(basePlanInput({
    mode: "edit",
    reason: "shortcut",
    closeAfter: false,
    rawMd: "Updated prose immediately",
    baselineMarkdown: "Initial prose",
    landedMarkdown: "Initial prose",
    hasUserDocChange: true,
    pendingEditNotifySettle: false,
  }));
  assert.equal(shortcutNotify.kind, "commit");
  assert.equal(shortcutNotify.deferEditNotify, false);
  assert.equal(shortcutNotify.notifyAgents, true);

  // New-block insert mode is unaffected by edit-notify deferral.
  const insertPause = planLiveBlockCommit(basePlanInput({
    mode: "insert",
    reason: "pause",
    rawMd: "Brand new message",
    baselineMarkdown: "",
    landedMarkdown: "",
    hasUserDocChange: true,
  }));
  assert.equal(insertPause.kind, "commit");
  assert.equal(insertPause.deferEditNotify, false);
  assert.equal(insertPause.notifyAgents, true);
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

test("createLiveBlockWriteLoop aborts debounce and settle timers cleanly on stop()", async () => {
  let fired = 0;
  const loop = createLiveBlockWriteLoop({
    execute: () => {
      fired += 1;
      return true;
    },
    onIdle: () => {},
  });

  loop.scheduleDebounce(15, () => {
    fired += 1;
  });
  loop.scheduleSettle(15, () => {
    fired += 1;
  });
  loop.stop();

  await new Promise((resolve) => setTimeout(resolve, 35));
  assert.equal(fired, 0);
  assert.equal(loop.submit({ reason: "pause", closeAfter: false }), false);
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

test("createLiveBlockWriteLoop preserves armed settle timers across no-op submits and synchronous re-arms", async () => {
  let settleFired = 0;
  let commitMode = "silent_crdt";
  const loop = createLiveBlockWriteLoop({
    execute: (req) => {
      if (commitMode === "silent_crdt" && req.reason === "pause" && !req.settleEditNotify) {
        commitMode = "noop";
        // Simulate Stage 1 synchronous CRDT flush arming the 3.5s settle timer inside execute().
        loop.scheduleSettle(20, () => {
          settleFired += 1;
        });
        return true;
      }
      // Simulate OS-window blur firing `commitIfDirty("pause", false)` when body is already saved -> noop (false).
      return false;
    },
    onIdle: () => {},
  });

  // 1) Stage 1 synchronous flush arms settle timer; submit() must NOT cancel the newly armed timer.
  assert.equal(loop.submit({ reason: "pause", closeAfter: false }), true);
  // 2) No-op pause submit (e.g. OS-window blur / voice dictation HUD) must NOT kill the armed settle timer.
  assert.equal(loop.submit({ reason: "pause", closeAfter: false }), false);

  await new Promise((resolve) => setTimeout(resolve, 40));
  assert.equal(settleFired, 1, "armed edit-notify settle timer must survive synchronous arming and subsequent no-op submits");
  loop.stop();
});

test("the first settled question notifies once, including a follow-up after a partial save", () => {
  for (const rawMd of ["潮水为什么会退去？", "Why?", "能省略这一步吗", "> 原文\n\n— [来源](https://example.org)\n\n这两段矛盾吗？"]) {
    for (const mode of ["insert", "edit"]) {
      const request = basePlanInput({
        mode, rawMd, isAutoSummonCandidate: true, isZeroAgentChannel: true,
        pendingAutoSummonSettle: true, pendingEditNotifySettle: true,
      });
      const first = planLiveBlockCommit(request);
      assert.equal(first.kind, "commit");
      assert.equal(first.notifyAgents, true);
      assert.equal(first.nextPendingAutoSummonSettle, false);
      assert.equal(first.nextPendingEditNotifySettle, false);
      const stale = planLiveBlockCommit({
        ...request, baselineMarkdown: rawMd, landedMarkdown: rawMd, settleAutoSummon: true,
        pendingAutoSummonSettle: first.nextPendingAutoSummonSettle,
        pendingEditNotifySettle: first.nextPendingEditNotifySettle,
      });
      assert.equal(stale.kind, "noop");
    }
  }
});

test("only completing deferred prose can accelerate edits in a channel with an Agent", () => {
  const request = basePlanInput({
    mode: "edit", reason: "pause", isZeroAgentChannel: false, isAutoSummonCandidate: true,
    rawMd: "How deep is this pool?", baselineMarkdown: "How deep", landedMarkdown: "How deep",
    hasUserDocChange: true, pendingEditNotifySettle: true,
  });
  const complete = planLiveBlockCommit(request);
  assert.equal(complete.notifyAgents, true);
  assert.equal(complete.nextPendingEditNotifySettle, false);
  assert.equal(planLiveBlockCommit({ ...request, pendingEditNotifySettle: false }).notifyAgents, false);
  assert.equal(planLiveBlockCommit({ ...request, baselineMarkdown: "How deep?" }).notifyAgents, false);
});

test("jitter, quote-only questions, code and forced keepup writes keep the normal settle window", () => {
  for (const rawMd of ["帮我比较一下", "> Is that true?", "请看 https://example.org/path?", "~~~js\nwhy?", "？？"]) {
    const decision = planLiveBlockCommit(basePlanInput({
      mode: "insert", rawMd, isZeroAgentChannel: true, isAutoSummonCandidate: true,
    }));
    assert.equal(decision.notifyAgents, false, rawMd);
    assert.equal(decision.nextPendingAutoSummonSettle, true);
  }
  const keepup = planLiveBlockCommit(basePlanInput({
    mode: "insert", reason: "keepup", rawMd: "Is this right?", isZeroAgentChannel: true, isAutoSummonCandidate: true,
  }));
  assert.equal(keepup.notifyAgents, false);
});

test("only direct question marks accelerate a first pause and ordinary keys do not serialize", () => {
  assert.equal(questionPauseMs("？", () => "为什么？"), 200);
  assert.equal(questionPauseMs("why?", () => "> 引文\n\nwhy?"), 200);
  assert.equal(questionPauseMs("word", () => assert.fail("eager serialization")), 450);
  for (const body of ["为什么", "是吗", "> 引文？", "https://example.org/a?", "???", "@codex explain?", "/help?"]) {
    assert.equal(questionPauseMs(body, () => body), 450, body);
  }
});
