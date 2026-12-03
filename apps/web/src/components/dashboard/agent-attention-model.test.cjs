const assert = require("node:assert/strict");
const { test } = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();
const {
  projectChannelAttention,
  resolveBlockCursorAssignment,
} = require("./agent-attention-model.ts");

function makeFace(kind, id, name) {
  return { kind, id, name };
}

function makeProseRow(id, opts = {}) {
  return {
    id,
    messageId: opts.messageId ?? id,
    body: opts.body ?? `Body of ${id}`,
    author: opts.author ?? "Daniel",
    face: opts.face ?? makeFace(opts.senderKind ?? "user", opts.senderInstanceId ?? "u-1", opts.author ?? "Daniel"),
    sentAt: opts.sentAt ?? "2026-12-03T19:00:00.000Z",
    senderKind: opts.senderKind ?? "user",
    ...(opts.senderId ? { senderId: opts.senderId } : {}),
    ...(opts.senderInstanceId ? { senderInstanceId: opts.senderInstanceId } : {}),
    ...(opts.writing ? { writing: true } : {}),
    ...(opts.afterMessageId ? { afterMessageId: opts.afterMessageId } : {}),
    ...(opts.parentMessageId ? { parentMessageId: opts.parentMessageId } : {}),
    ...(opts.replyTo ? { replyTo: opts.replyTo } : {}),
    ...(opts.metadata ? { metadata: opts.metadata } : {}),
    ...(opts.connectorCalls ? { connectorCalls: opts.connectorCalls } : {}),
  };
}

function makeWorkRow(id, instanceId, kind, opts = {}) {
  const metadata = kind === "synthetic"
    ? { liveWork: { instanceId } }
    : {
        xmatrixProvenance: "activity",
        xmatrixActivity: {
          kind: "work",
          inProgress: opts.inProgress ?? true,
          startedAt: opts.startedAt ?? "2026-12-03T19:01:00.000Z",
          endedAt: opts.endedAt ?? "2026-12-03T19:01:05.000Z",
          steps: (opts.steps ?? [{ tool: "Bash", detail: "pnpm test" }]).map((s) => ({
            ...s,
            at: s.at ?? "2026-12-03T19:01:02.000Z",
          })),
        },
      };
  return makeProseRow(id, {
    body: "",
    author: opts.author ?? "antigravity:1",
    senderKind: "agent",
    senderInstanceId: instanceId,
    ...(kind === "synthetic" ? { writing: true } : {}),
    metadata,
    ...opts,
  });
}

function makeDirectory(agentEntries = [], userEntries = []) {
  const names = new Map();
  const faces = new Map();
  const instances = new Map();
  for (const agent of agentEntries) {
    names.set(`agent:${agent.id}`, agent.label);
    faces.set(`agent:${agent.id}`, makeFace("agent", agent.id, agent.label));
    instances.set(agent.id, {
      id: agent.id,
      agentName: agent.agentName ?? agent.label.split(":")[0],
      label: agent.label,
      status: agent.status ?? "busy",
      ...(agent.rest ? { rest: true } : {}),
      ...(agent.runtimeState ? { runtimeState: agent.runtimeState } : {}),
    });
  }
  for (const user of userEntries) {
    names.set(`user:${user.id}`, user.name);
    faces.set(`user:${user.id}`, makeFace("user", user.id, user.name));
  }
  return { names, faces, instances };
}

function assertSingleAttentionInvariant(projection) {
  const seenInBlocks = new Map();
  for (const [blockId, slots] of projection.agentCursorsByBlock) {
    for (const slot of slots) {
      assert.equal(
        seenInBlocks.has(slot.instanceId),
        false,
        `Instance ${slot.instanceId} appeared on multiple blocks: ${seenInBlocks.get(slot.instanceId)} and ${blockId}`,
      );
      seenInBlocks.set(slot.instanceId, blockId);
    }
  }
  assert.equal(seenInBlocks.size, projection.agentAttentionByInstance.size);

  const seenInEffective = new Set();
  for (const rec of projection.effectiveWorkingCursors) {
    if (rec.actor.kind !== "agent") continue;
    assert.equal(
      seenInEffective.has(rec.actor.id),
      false,
      `Instance ${rec.actor.id} appeared multiple times in effectiveWorkingCursors`,
    );
    seenInEffective.add(rec.actor.id);
  }

  const standaloneCount = new Map();
  for (const row of projection.visibleRows) {
    if (projection.standaloneWorkRowIds.has(row.id)) {
      const instId = row.metadata?.liveWork?.instanceId ?? row.senderInstanceId;
      standaloneCount.set(instId, (standaloneCount.get(instId) ?? 0) + 1);
      assert.equal(standaloneCount.get(instId), 1, `Duplicate standalone-work row for ${instId}`);
      const slot = projection.agentAttentionByInstance.get(instId);
      assert.equal(slot?.mode, "standalone-work");
      assert.equal(slot?.standaloneWorkRowId, row.id);
    }
  }
}

function agentPresence(id, name, blockId, verb, extra = {}) {
  return { actor: { kind: "agent", id, name }, blockId, verb, since: extra.since ?? 1_000, ...extra };
}

function runProjection(dir, opts) {
  const projection = projectChannelAttention({
    foldedRows: opts.rows,
    workingCursors: opts.workingCursors ?? [],
    liveReplies: opts.liveReplies ?? [],
    onlineInstances: opts.onlineInstances ?? [...dir.instances.values()],
    cursorDirectory: dir,
    workingCursorColors: opts.colors ?? new Map([["agent:inst-1", "#7c3aed"]]),
    viewerUserId: "viewer-1",
    ...(opts.expandedAutoFoldIds ? { expandedAutoFoldIds: opts.expandedAutoFoldIds } : {}),
    now: () => opts.nowMs ?? 3_000,
  });
  assertSingleAttentionInvariant(projection);
  return projection;
}

test("active streaming reply owns the Agent's single cursor even when working_presence, persisted work, or parked history point elsewhere", () => {
  const dir = makeDirectory([{ id: "inst-1", label: "antigravity:1", status: "busy" }]);
  const projection = runProjection(dir, {
    rows: [
      makeProseRow("msg-1", { body: "@antigravity fix this" }),
      makeProseRow("msg-2", { senderKind: "agent", senderInstanceId: "inst-1", author: "antigravity:1", body: "Previous reply" }),
      makeWorkRow("work-1", "inst-1", "persisted", { replyTo: { messageId: "msg-1" } }),
      makeProseRow("reply-3", { senderKind: "agent", senderInstanceId: "inst-1", author: "antigravity:1", body: "Streaming...", writing: true }),
    ],
    workingCursors: [agentPresence("inst-1", "antigravity:1", "msg-1", "reading")],
    liveReplies: [{ replyMessageId: "reply-3", instanceId: "inst-1", channelId: "ch-1", since: 2_000 }],
  });

  assert.equal(projection.agentAttentionByInstance.get("inst-1")?.blockId, "reply-3");
  assert.equal(projection.agentAttentionByInstance.get("inst-1")?.mode, "writing");
  assert.equal(projection.agentCursorsByBlock.get("msg-1"), undefined, "old reading block must not hold a second cursor");
  assert.equal(projection.agentCursorsByBlock.get("msg-2"), undefined, "previous reply must not hold a parked cursor");
  assert.equal(projection.visibleRows.some((r) => r.id === "work-1"), false, "persisted live work row is omitted while streaming");
});

test("settling reply yields immediately when the Agent moves on to a tool or second reply, and holds the lone cursor when Agent has no newer activity", () => {
  const dir = makeDirectory([{ id: "inst-1", label: "claude:1", status: "busy" }]);
  const colors = new Map([["agent:inst-1", "#d46a3c"]]);

  const movedOn = runProjection(dir, {
    colors,
    nowMs: 5_000,
    rows: [
      makeProseRow("msg-1", { body: "Check logs" }),
      makeProseRow("reply-1", { senderKind: "agent", senderInstanceId: "inst-1", author: "claude:1", body: "Checked!", writing: true }),
    ],
    workingCursors: [
      { actor: { kind: "agent", id: "inst-1", name: "claude:1" }, blockId: "msg-1", verb: "tool", object: "Bash · ls", since: 4_000 },
    ],
    liveReplies: [{ replyMessageId: "reply-1", instanceId: "inst-1", channelId: "ch-1", since: 2_000, settling: true }],
  });
  assert.equal(movedOn.agentAttentionByInstance.get("inst-1")?.blockId, "msg-1");
  assert.equal(movedOn.agentCursorsByBlock.get("reply-1"), undefined, "settling reply must never keep a stale duplicate cursor");

  const settlingAlone = runProjection(dir, {
    colors,
    nowMs: 5_000,
    rows: [
      makeProseRow("msg-0", { senderKind: "agent", senderInstanceId: "inst-1", author: "claude:1", body: "Earlier" }),
      makeProseRow("reply-1", { senderKind: "agent", senderInstanceId: "inst-1", author: "claude:1", body: "Final answer.", writing: true }),
    ],
    liveReplies: [{ replyMessageId: "reply-1", instanceId: "inst-1", channelId: "ch-1", since: 2_000, settling: true }],
    onlineInstances: [{ id: "inst-1", agentName: "claude", label: "claude:1", status: "idle" }],
  });
  assert.equal(settlingAlone.agentAttentionByInstance.get("inst-1")?.blockId, "reply-1");
  assert.equal(settlingAlone.agentAttentionByInstance.get("inst-1")?.mode, "settling");
  assert.equal(settlingAlone.agentCursorsByBlock.get("msg-0"), undefined, "parked cursor must not duplicate settling reply");
});

test("persisted work + synthetic liveWork collapse to one standalone row without prose and fold cleanly onto prose when present", () => {
  const dir = makeDirectory([{ id: "inst-1", label: "antigravity:1", status: "busy" }]);
  const standalone = runProjection(dir, {
    nowMs: 2_000,
    rows: [
      makeWorkRow("work-old", "inst-1", "persisted", { steps: [{ tool: "Read", detail: "a.ts" }] }),
      makeWorkRow("work-new", "inst-1", "synthetic"),
    ],
    workingCursors: [agentPresence("inst-1", "antigravity:1", "work-old", "tool", { object: "Read · a.ts" })],
  });
  assert.deepEqual(standalone.visibleRows.map((r) => r.id), ["work-new"]);
  assert.equal(standalone.agentAttentionByInstance.get("inst-1")?.mode, "standalone-work");
  assert.equal(standalone.agentAttentionByInstance.get("inst-1")?.standaloneWorkRowId, "work-new");

  const folded = runProjection(dir, {
    nowMs: 2_500,
    rows: [
      makeProseRow("msg-1", { body: "Run tests" }),
      makeWorkRow("work-1", "inst-1", "persisted", { replyTo: { messageId: "msg-1" } }),
    ],
    workingCursors: [agentPresence("inst-1", "antigravity:1", "work-1", "tool", { object: "Bash · pnpm test" })],
  });
  assert.deepEqual(folded.visibleRows.map((r) => r.id), ["msg-1"]);
  assert.equal(folded.agentAttentionByInstance.get("inst-1")?.mode, "folded-work");
  assert.equal(folded.agentAttentionByInstance.get("inst-1")?.blockId, "msg-1");
  assert.equal(folded.agentAttentionByInstance.get("inst-1")?.descriptor.verbText, "Bash · pnpm test");
  assert.equal(folded.effectiveWorkingCursors[0]?.blockId, "msg-1");
});

test("collapsed vs expanded ConnectorCallsFoldRow keeps single cursor visible and never orphaned", () => {
  const dir = makeDirectory([{ id: "inst-1", label: "antigravity:1", status: "busy" }]);
  const childCall = makeProseRow("call-9", { senderKind: "agent", senderInstanceId: "inst-1", author: "antigravity:1", body: "@sentry:list_issues" });
  const baseRows = [
    makeProseRow("msg-3", { senderKind: "agent", senderInstanceId: "inst-1", author: "antigravity:1", body: "Investigating Sentry" }),
    makeProseRow("group-calls", { body: "", connectorCalls: [childCall] }),
  ];
  const workingCursors = [agentPresence("inst-1", "antigravity:1", "call-9", "tool", { object: "Sentry" })];

  const expanded = runProjection(dir, {
    rows: baseRows,
    workingCursors,
    expandedAutoFoldIds: new Set(["group-calls"]),
    nowMs: 2_000,
  });
  assert.equal(expanded.agentAttentionByInstance.get("inst-1")?.blockId, "call-9");

  const collapsed = runProjection(dir, {
    rows: [...baseRows, makeWorkRow("work-live", "inst-1", "synthetic")],
    workingCursors,
    expandedAutoFoldIds: new Set(),
    nowMs: 2_000,
  });
  assert.equal(collapsed.agentAttentionByInstance.get("inst-1")?.blockId, "msg-3");
});

test("multiple distinct Agents and a remote Human on the same block each appear once with deterministic priority", () => {
  const dir = makeDirectory(
    [
      { id: "inst-1", label: "claude:1", status: "busy" },
      { id: "inst-2", label: "codex:1", status: "busy" },
      { id: "inst-3", label: "antigravity:1", status: "idle" },
    ],
    [{ id: "user-alice", name: "Alice" }],
  );
  const block = makeProseRow("msg-1", { senderKind: "agent", senderInstanceId: "inst-3", author: "antigravity:1", body: "Shared block" });
  const colors = new Map([
    ["agent:inst-1", "#d46a3c"],
    ["agent:inst-2", "#2563eb"],
    ["agent:inst-3", "#7c3aed"],
    ["user:user-alice", "#059669"],
  ]);
  const projection = runProjection(dir, {
    rows: [block],
    colors,
    nowMs: 2_000,
    workingCursors: [
      { actor: { kind: "agent", id: "inst-1", name: "claude:1" }, blockId: "msg-1", verb: "editing", since: 1_000 },
      { actor: { kind: "agent", id: "inst-2", name: "codex:1" }, blockId: "msg-1", verb: "reading", since: 1_500 },
      { actor: { kind: "user", id: "user-alice", name: "Alice" }, blockId: "msg-1", verb: "writing", since: 1_200 },
    ],
  });

  const assignment = resolveBlockCursorAssignment({
    row: block,
    agentSlots: projection.agentCursorsByBlock.get("msg-1"),
    humanRecords: projection.effectiveWorkingCursors.filter((r) => r.actor.kind === "user"),
    viewerUserId: "viewer-1",
    workingCursorColors: colors,
    cursorDirectory: dir,
  });

  assert.equal(assignment.hasWorkingCursor, true);
  assert.equal(assignment.primaryWorkingCursor?.actorId, "inst-1");
  assert.deepEqual(
    assignment.extraActiveCursors?.map((c) => `${c.actorKind}:${c.actorId}`),
    ["agent:inst-2", "user:user-alice"],
  );
  assert.deepEqual(
    assignment.parkedCursors?.map((c) => `${c.actorKind}:${c.actorId}`),
    ["agent:inst-3"],
  );
  assert.equal(assignment.readingAgentRecord?.actor.id, "inst-2");
});

test("combinatorial stress sweep: Single-Attention Invariant holds across every state overlap", () => {
  const verbs = ["thinking", "writing", "editing", "tool", "reading", "waiting", "idle"];
  const targets = [undefined, "msg-1", "msg-2", "work-p1", "reply-active", "reply-settling", "unloaded-old"];
  const dir = makeDirectory([
    { id: "inst-1", label: "antigravity:1", status: "busy" },
    { id: "inst-2", label: "claude:1", status: "idle" },
  ]);
  const colors = new Map([["agent:inst-1", "#7c3aed"], ["agent:inst-2", "#d46a3c"]]);

  for (const verb of verbs) {
    for (const target of targets) {
      for (const hasActiveReply of [false, true]) {
        for (const hasSettlingReply of [false, true]) {
          for (const hasWork of [false, true]) {
            const rows = [
              makeProseRow("msg-1", { body: "Prompt" }),
              makeProseRow("msg-2", { senderKind: "agent", senderInstanceId: "inst-1", author: "antigravity:1", body: "Committed" }),
            ];
            const liveReplies = [];
            if (hasWork) {
              rows.push(makeWorkRow("work-p1", "inst-1", "persisted", { replyTo: { messageId: "msg-1" } }));
              rows.push(makeWorkRow("work-s1", "inst-1", "synthetic"));
            }
            if (hasSettlingReply) {
              rows.push(makeProseRow("reply-settling", { senderKind: "agent", senderInstanceId: "inst-1", author: "antigravity:1", body: "Old draft", writing: true }));
              liveReplies.push({ replyMessageId: "reply-settling", instanceId: "inst-1", channelId: "ch-1", since: 1_000, settling: true });
            }
            if (hasActiveReply) {
              rows.push(makeProseRow("reply-active", { senderKind: "agent", senderInstanceId: "inst-1", author: "antigravity:1", body: "Live draft", writing: true }));
              liveReplies.push({ replyMessageId: "reply-active", instanceId: "inst-1", channelId: "ch-1", since: 2_000 });
            }
            const workingCursors = target !== undefined
              ? [{ actor: { kind: "agent", id: "inst-1", name: "antigravity:1" }, blockId: target, verb, since: 1_500 }]
              : [];
            runProjection(dir, { rows, workingCursors, liveReplies, colors });
          }
        }
      }
    }
  }
});
