import assert from "node:assert/strict";
import test from "node:test";
import {
  computeEditCursorSpan,
  createAgentAttentionStream,
  filterRecords,
  isActiveWorkingPresenceVerb,
  pipeValue,
  upsertByKey,
  workingPresenceActorKey,
} from "../dist/index.js";

/**
 * Wiring & stream-composition contract tests for `createAgentAttentionStream`.
 * Universal single-container exclusivity, atomic eviction, soft-read non-downgrade,
 * and continuous-since laws are Z3-proved in `packages/core-mbt/mbt/attention.mbt`.
 */

const ACTOR = { kind: "agent", id: "inst-1", name: "claude:1" };
const CH_A = { kind: "channel", id: "ch-a" };
const CH_B = { kind: "channel", id: "ch-b" };
const PAGE_P = { kind: "page", id: "page-p" };

function collectStreamEvents(inputs) {
  const out = [];
  const stream = createAgentAttentionStream((event) => out.push(event));
  for (const input of inputs) stream.push(input);
  return { events: out, current: stream.current() };
}

test("Atomic cross-container eviction emits evict(prev) strictly before focus(next) and keeps <= 1 cursor", () => {
  const views = new Map();
  const events = [];
  const stream = createAgentAttentionStream((event) => {
    events.push(event);
    const key = `${event.container.kind}:${event.container.id}`;
    const keep = isActiveWorkingPresenceVerb(event.record.verb) || Boolean(event.record.blockId);
    const next = upsertByKey(views.get(key) ?? [], (r) => workingPresenceActorKey(r.actor), event.record, keep);
    if (next.length === 0) views.delete(key);
    else views.set(key, next);
    const total = [...views.values()].reduce((n, list) => n + list.filter((r) => r.actor.id === ACTOR.id).length, 0);
    assert.ok(total <= 1);
  });

  stream.push({ kind: "focus", actor: ACTOR, container: CH_A, blockId: "b-1", verb: "writing", at: 1_000 });
  stream.push({ kind: "focus", actor: ACTOR, container: PAGE_P, blockId: "sec-1", verb: "editing", at: 2_000 });
  stream.push({ kind: "focus", actor: ACTOR, container: CH_B, blockId: "b-2", verb: "reading", at: 3_000 });

  assert.equal(events.length, 5);
  assert.deepEqual([events[1].container, events[1].record.verb, events[1].record.blockId], [CH_A, "idle", undefined]);
  assert.deepEqual([events[2].container, events[2].record.verb], [PAGE_P, "editing"]);
  assert.deepEqual([events[3].container, events[3].record.verb, events[3].record.blockId], [PAGE_P, "idle", undefined]);
  assert.deepEqual([events[4].container, events[4].record.verb], [CH_B, "reading"]);
});

test("Dedup suppresses token bursts, soft-read preserves busy block, rest/leave clean up", () => {
  const burst = Array.from({ length: 20 }, (_, i) => ({
    kind: "focus", actor: ACTOR, container: CH_A, blockId: "reply-1", verb: "writing", at: 1_000 + i * 20,
  }));
  const deduped = collectStreamEvents(burst);
  assert.equal(deduped.events.length, 1);
  assert.equal(deduped.events[0].record.since, 1_000);

  const soft = collectStreamEvents([
    { kind: "focus", actor: ACTOR, container: CH_A, blockId: "b-1", verb: "writing", at: 1_000 },
    { kind: "focus", actor: ACTOR, container: CH_A, blockId: "b-1", verb: "reading", softRead: true, at: 1_100 },
    { kind: "focus", actor: ACTOR, container: CH_A, blockId: "b-2", verb: "reading", softRead: true, at: 1_200 },
  ]);
  assert.equal(soft.events.length, 2);
  assert.equal(soft.events[1].record.blockId, "b-2");

  const anchored = collectStreamEvents([
    { kind: "focus", actor: ACTOR, container: CH_A, blockId: "b-1", verb: "writing", at: 1_000 },
    { kind: "rest", at: 2_000 },
    { kind: "leave", at: 3_000 },
  ]);
  assert.deepEqual([anchored.events[1].record.verb, anchored.events[1].record.blockId], ["idle", "b-1"]);
  assert.deepEqual([anchored.events[2].record.verb, anchored.events[2].record.blockId, anchored.current], ["idle", undefined, null]);

  const unanchored = collectStreamEvents([
    { kind: "focus", actor: ACTOR, container: CH_A, verb: "thinking", at: 1_000 },
    { kind: "rest", at: 2_000 },
  ]);
  assert.deepEqual([unanchored.events[1].record.blockId, unanchored.current], [undefined, null]);
});

test("Independent pipes never interfere and pure pipe helpers preserve identity/uniqueness", () => {
  const outA = [];
  const outB = [];
  const streamA = createAgentAttentionStream((e) => outA.push(e));
  const streamB = createAgentAttentionStream((e) => outB.push(e));
  streamA.push({ kind: "focus", actor: { kind: "agent", id: "inst-a" }, container: CH_A, blockId: "b-1", verb: "writing", at: 100 });
  streamB.push({ kind: "focus", actor: { kind: "agent", id: "inst-b" }, container: CH_B, blockId: "b-2", verb: "tool", at: 110 });
  streamA.push({ kind: "leave", at: 120 });
  assert.deepEqual([outA.length, outB.length, outB[0].record.actor.id], [2, 1, "inst-b"]);

  const seed = [{ id: "a", v: 1 }, { id: "b", v: 2 }];
  assert.equal(filterRecords(seed, () => true), seed);
  assert.deepEqual(
    pipeValue(seed, (xs) => upsertByKey(xs, (x) => x.id, { id: "a", v: 9 }, true), (xs) => upsertByKey(xs, (x) => x.id, { id: "b", v: 0 }, false)),
    [{ id: "a", v: 9 }],
  );

  const { current } = collectStreamEvents([
    { kind: "focus", actor: ACTOR, container: CH_A, blockId: "b-7", verb: "reading", at: 10 },
    { kind: "focus", actor: ACTOR, container: CH_A, verb: "tool", object: "Bash", fallbackBlockId: "b-old", at: 20 },
  ]);
  assert.deepEqual([current?.blockId, current?.since], ["b-7", 20]);

  // Phase clock resets on verb change and tool switch, preserves on same-tool enrichment, and clamps skew.
  const phaseFlow = collectStreamEvents([
    { kind: "focus", actor: ACTOR, container: CH_A, blockId: "b-1", verb: "reading", at: 100 },
    { kind: "focus", actor: ACTOR, container: CH_A, verb: "thinking", at: 1_000 },
    { kind: "focus", actor: ACTOR, container: CH_A, verb: "tool", object: "Read", at: 2_000 },
    { kind: "focus", actor: ACTOR, container: CH_A, verb: "tool", object: "Read · a.ts", at: 2_500 },
    { kind: "focus", actor: ACTOR, container: CH_A, verb: "tool", object: "Bash · pnpm test", at: 3_000 },
    { kind: "focus", actor: ACTOR, container: CH_A, verb: "thinking", at: 9_000 },
  ]);
  assert.deepEqual(
    phaseFlow.events.map((e) => [e.record.verb, e.record.object ?? null, e.record.since]),
    [
      ["reading", null, 100],
      ["thinking", null, 1_000],
      ["tool", "Read", 2_000],
      ["tool", "Read · a.ts", 2_000],
      ["tool", "Bash · pnpm test", 3_000],
      ["thinking", null, 9_000],
    ],
  );
});

test("computeEditCursorSpan and resolveLocusCharSpan keep cursor at exact diff end and clear stale upper offset on offset-less writes", () => {
  // Append at bottom -> parks at end of block.
  assert.deepEqual(
    computeEditCursorSpan("Header\nBody line 1", "Header\nBody line 1\nProgress step 2"),
    { charOffset: 34, charEnd: 34 },
  );
  // Mid-block edit -> parks at end of modified middle span.
  assert.deepEqual(
    computeEditCursorSpan("Alpha beta gamma delta", "Alpha BETA-UPDATED gamma delta"),
    { charOffset: 18, charEnd: 18 },
  );
  // Identical or new block -> parks at end.
  assert.deepEqual(
    computeEditCursorSpan(undefined, "Fresh block"),
    { charOffset: 11, charEnd: 11 },
  );

  // Offset-less write/edit on same block clears stale upper charOffset; thinking/tool/rest preserve latest offset.
  const { events } = collectStreamEvents([
    { kind: "focus", actor: ACTOR, container: CH_A, blockId: "b-2", charOffset: 20, charEnd: 20, verb: "reading", at: 100 },
    { kind: "focus", actor: ACTOR, container: CH_A, blockId: "b-2", verb: "editing", at: 200 },
    { kind: "focus", actor: ACTOR, container: CH_A, blockId: "b-2", charOffset: 1200, charEnd: 1200, verb: "editing", at: 300 },
    { kind: "focus", actor: ACTOR, container: CH_A, blockId: "b-2", verb: "tool", object: "Bash", at: 400 },
    { kind: "rest", container: CH_A, at: 500 },
  ]);
  assert.deepEqual(
    events.map((e) => [e.record.verb, e.record.charOffset ?? null, e.record.charEnd ?? null]),
    [
      ["reading", 20, 20],
      ["editing", null, null],
      ["editing", 1200, 1200],
      ["tool", 1200, 1200],
      ["idle", 1200, 1200],
    ],
  );
});
